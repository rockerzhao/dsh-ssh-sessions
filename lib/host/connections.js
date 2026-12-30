import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import ssh2 from 'ssh2'
import { WebSocket } from 'ws'
import { clampInt, httpError } from './util.js'

const { Client } = ssh2

const DEFAULT_COLS = 100
const DEFAULT_ROWS = 30
/** 保留最近的终端输出；WebSocket 每次附着（刷新、切回面板）都从这里重放首屏。 */
const MAX_HISTORY_BYTES = 512 * 1024
const READY_TIMEOUT_MS = 20_000
const KEEPALIVE_MS = 15_000
const SHELL_TIMEOUT_MS = 15_000
/** 页面刷新后 WebSocket 会断开，保留 SSH 连接一段时间以便重新附着，超时再回收。 */
const IDLE_DISPOSE_MS = 10 * 60 * 1000
const CLOSED_RETENTION_MS = 60 * 1000

function expandHome(filePath) {
  if (!filePath) return filePath
  if (filePath === '~') return os.homedir()
  if (filePath.startsWith('~/') || filePath.startsWith('~\\')) {
    return path.join(os.homedir(), filePath.slice(2))
  }
  return filePath
}

/** ssh2 的英文错误统一翻成界面上能看懂的一句话，原始错误留在 cause 里。 */
export function describeSshError(error) {
  const raw = error?.message || String(error)
  if (/All configured authentication methods failed/i.test(raw)) {
    return '认证失败：用户名/密码、私钥或口令不正确'
  }
  if (/Encrypted private .*key/i.test(raw) && /no passphrase|bad decrypt/i.test(raw)) {
    return '私钥已加密，请填写正确的口令'
  }
  if (/Cannot parse privateKey|Unsupported key format|bad decrypt/i.test(raw)) {
    return `私钥无效或口令错误：${raw}`
  }
  if (error?.code === 'ECONNREFUSED') return '连接被拒绝：目标端口未监听或网络不可达'
  if (error?.code === 'ENOTFOUND' || error?.code === 'EAI_AGAIN') return '无法解析主机名'
  if (error?.code === 'ETIMEDOUT' || /timed out/i.test(raw)) return '连接超时'
  if (/No matching/i.test(raw)) return `SSH 握手失败：${raw}`
  return raw || 'SSH 连接失败'
}

function friendlyError(error) {
  const wrapped = new Error(describeSshError(error))
  wrapped.cause = error
  return wrapped
}

function sendJson(ws, message) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message))
}

function sanitizeSpec(spec) {
  return {
    name: spec.name,
    host: spec.host,
    port: spec.port,
    username: spec.username,
    authType: spec.authType,
    privateKeyPath: spec.privateKeyPath,
    startDir: spec.startDir,
    id: spec.id,
  }
}

async function buildConnectConfig(spec) {
  const config = {
    host: spec.host,
    port: spec.port || 22,
    username: spec.username,
    readyTimeout: READY_TIMEOUT_MS,
    keepaliveInterval: KEEPALIVE_MS,
    keepaliveCountMax: 3,
  }
  if (spec.authType === 'privateKey') {
    const keyPath = expandHome(spec.privateKeyPath)
    let key
    try {
      key = await fs.readFile(keyPath)
    } catch (error) {
      throw new Error(`无法读取私钥文件 ${keyPath}：${error.message}`)
    }
    config.privateKey = key
    if (spec.passphrase) config.passphrase = spec.passphrase
    return config
  }
  config.password = spec.password
  config.tryKeyboard = true
  return config
}

function openShell(client, cols, rows) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('打开远端终端超时')), SHELL_TIMEOUT_MS)
    client.shell(
      { term: 'xterm-256color', cols, rows, width: 0, height: 0 },
      // 与服务端协商 24 位真彩色；服务端未接受该环境变量时仍可用 ANSI 16/256 色。
      { env: { COLORTERM: 'truecolor' } },
      (error, stream) => {
      clearTimeout(timer)
      if (error) {
        reject(new Error(`无法打开远端终端：${describeSshError(error)}`))
        return
      }
      resolve(stream)
      },
    )
  })
}

/**
 * 一条 SSH 连接 = 一个交互 shell + 按需打开的 SFTP 子系统。
 * 终端输出通过 WebSocket 推给页面；WebSocket 尚未附着时先缓存在内存里。
 */
export class ConnectionManager {
  constructor() {
    this.connections = new Map()
  }

  async connect(spec, size = {}) {
    const cols = clampInt(size.cols, DEFAULT_COLS, 2, 500)
    const rows = clampInt(size.rows, DEFAULT_ROWS, 1, 200)
    const config = await buildConnectConfig(spec)
    const client = new Client()
    const conn = {
      id: randomUUID(),
      spec: sanitizeSpec(spec),
      name: spec.name || `${spec.username}@${spec.host}`,
      client,
      stream: null,
      state: 'open',
      closeReason: '',
      cols,
      rows,
      history: [],
      historyBytes: 0,
      ws: null,
      idleTimer: null,
      sftpPromise: null,
    }

    let handshakeSettled = false
    let rejectHandshake
    const ready = new Promise((resolve, reject) => {
      rejectHandshake = reject
      client.once('ready', resolve)
    })
    client.on('error', (error) => {
      if (!handshakeSettled) {
        handshakeSettled = true
        rejectHandshake(friendlyError(error))
        return
      }
      this.markClosed(conn, `连接异常：${describeSshError(error)}`)
    })
    client.on('end', () => {
      if (handshakeSettled) this.markClosed(conn, '远端已断开连接')
    })
    client.on('close', () => {
      if (handshakeSettled) this.markClosed(conn, '连接已关闭')
    })
    client.on('keyboard-interactive', (name, instructions, language, prompts, finish) => {
      finish(prompts.map(() => spec.password || ''))
    })

    try {
      client.connect(config)
      await ready
      handshakeSettled = true
      const stream = await openShell(client, cols, rows)
      if (conn.state === 'closed') {
        try {
          stream.close()
        } catch {}
        throw new Error(conn.closeReason || '连接已关闭')
      }
      conn.stream = stream
      stream.setEncoding('utf8')
      stream.on('data', (chunk) => this.pushOutput(conn, chunk))
      stream.on('error', () => this.markClosed(conn, '终端通道异常'))
      stream.on('close', () => this.markClosed(conn, '会话已结束'))
      this.connections.set(conn.id, conn)
      return conn
    } catch (error) {
      try {
        client.end()
      } catch {}
      if (conn.state === 'open') conn.state = 'closed'
      throw error instanceof Error ? error : new Error(String(error))
    }
  }

  pushOutput(conn, chunk) {
    if (conn.ws && conn.ws.readyState === WebSocket.OPEN) {
      sendJson(conn.ws, { type: 'data', data: chunk })
    }
    if (conn.state !== 'open') return
    conn.history.push(chunk)
    conn.historyBytes += Buffer.byteLength(chunk, 'utf8')
    // 不无限缓存：丢掉最旧的输出，只保留尾部用于重放。
    while (conn.historyBytes > MAX_HISTORY_BYTES && conn.history.length > 1) {
      const dropped = conn.history.shift()
      conn.historyBytes -= Buffer.byteLength(dropped, 'utf8')
    }
  }

  /** WebSocket 附着到连接：回放缓存输出，然后转发双向数据。 */
  attach(connectionId, ws) {
    const conn = this.connections.get(connectionId)
    if (!conn) {
      sendJson(ws, { type: 'closed', message: '连接不存在或已过期，请重新连接' })
      ws.close(1011)
      return
    }
    if (conn.ws && conn.ws !== ws) {
      try {
        conn.ws.close(1000, 'replaced')
      } catch {}
    }
    conn.ws = ws
    if (conn.idleTimer) {
      clearTimeout(conn.idleTimer)
      conn.idleTimer = null
    }
    if (conn.state !== 'open') {
      sendJson(ws, { type: 'closed', message: conn.closeReason || '连接已关闭' })
      ws.close(1000)
      return
    }

    for (const chunk of conn.history) sendJson(ws, { type: 'data', data: chunk })

    ws.on('message', (raw) => {
      let message
      try {
        message = JSON.parse(raw.toString())
      } catch {
        return
      }
      if (message.type === 'input' && typeof message.data === 'string') {
        this.write(connectionId, message.data)
      } else if (message.type === 'resize') {
        this.resize(connectionId, message.cols, message.rows)
      }
    })
    ws.on('close', () => {
      if (conn.ws !== ws) return
      conn.ws = null
      if (conn.state === 'open') this.scheduleIdleDispose(conn)
    })
    ws.on('error', () => {})
    sendJson(ws, { type: 'ready' })
  }

  scheduleIdleDispose(conn) {
    if (conn.idleTimer) clearTimeout(conn.idleTimer)
    conn.idleTimer = setTimeout(() => this.disconnect(conn.id), IDLE_DISPOSE_MS)
    conn.idleTimer.unref?.()
  }

  write(connectionId, data) {
    const conn = this.connections.get(connectionId)
    if (!conn || conn.state !== 'open' || !conn.stream?.writable) return
    conn.stream.write(data)
  }

  resize(connectionId, cols, rows) {
    const conn = this.connections.get(connectionId)
    if (!conn || conn.state !== 'open' || !conn.stream) return
    const nextCols = clampInt(cols, conn.cols, 2, 500)
    const nextRows = clampInt(rows, conn.rows, 1, 200)
    if (nextCols === conn.cols && nextRows === conn.rows) return
    conn.cols = nextCols
    conn.rows = nextRows
    conn.stream.setWindow(nextRows, nextCols, 0, 0)
  }

  requireOpen(connectionId) {
    const conn = this.connections.get(connectionId)
    if (!conn) throw httpError(404, '连接不存在或已过期，请重新连接')
    if (conn.state !== 'open') throw httpError(410, `SSH 连接已断开：${conn.closeReason || '会话已结束'}`)
    return conn
  }

  /** SFTP 子系统按需打开并复用；通道关闭后下次调用重新打开。 */
  async sftpFor(conn) {
    if (conn.state !== 'open') throw httpError(410, 'SSH 连接已断开')
    if (!conn.sftpPromise) {
      conn.sftpPromise = new Promise((resolve, reject) => {
        conn.client.sftp((error, sftp) => {
          if (error) {
            conn.sftpPromise = null
            reject(new Error(`无法打开 SFTP 子系统：${describeSshError(error)}`))
            return
          }
          sftp.on('close', () => {
            conn.sftpPromise = null
          })
          resolve(sftp)
        })
      })
    }
    return conn.sftpPromise
  }

  disconnect(connectionId) {
    const conn = this.connections.get(connectionId)
    if (!conn) return { ok: true }
    this.markClosed(conn, '已断开连接')
    return { ok: true }
  }

  markClosed(conn, message) {
    if (conn.state === 'closed') return
    conn.state = 'closed'
    conn.closeReason = message
    if (conn.idleTimer) {
      clearTimeout(conn.idleTimer)
      conn.idleTimer = null
    }
    const ws = conn.ws
    conn.ws = null
    if (ws) {
      sendJson(ws, { type: 'closed', message })
      try {
        ws.close(1000, 'closed')
      } catch {}
    }
    if (conn.stream) {
      try {
        conn.stream.removeAllListeners('data')
        conn.stream.end()
      } catch {}
    }
    try {
      conn.client.end()
    } catch {}
    const cleanup = setTimeout(() => this.connections.delete(conn.id), CLOSED_RETENTION_MS)
    cleanup.unref?.()
  }

  disposeAll() {
    for (const conn of this.connections.values()) {
      if (conn.idleTimer) clearTimeout(conn.idleTimer)
      this.markClosed(conn, '插件已卸载')
    }
    this.connections.clear()
  }
}
