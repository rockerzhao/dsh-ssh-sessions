import fs from 'node:fs/promises'
import { WebSocketServer } from 'ws'
import { DetachManager } from './detach.js'
import { downloadFile, listDirectory, makeDirectory, uploadFile, walkDirectory } from './sftp.js'
import { clampInt, httpError } from './util.js'

const PREFIX = '/api/dsh-ssh-sessions'
const ASSET_DIR = new URL('../../', import.meta.url)
const MAX_JSON_BYTES = 1024 * 1024
const DEFAULT_COLS = 100
const DEFAULT_ROWS = 30

function sendJson(res, status, payload) {
  if (res.headersSent) return
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function query(req) {
  return new URL(req.url || '/', 'http://localhost').searchParams
}

async function readJson(req) {
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > MAX_JSON_BYTES) throw httpError(413, '请求体过大')
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw httpError(400, '请求体不是有效的 JSON')
  }
}

/**
 * 注册插件的 HTTP 路由与终端 WebSocket 升级路由：
 * - `/api/dsh-ssh-sessions/*` 需要 DSH 自身认证，供 DSH 面板使用；
 * - `/api/dsh-ssh-sessions/d/*` 供独立窗口使用，由一次性分离 token 授权；
 * - `detach-page` / `detach.js` 是独立窗口的静态页面与脚本。
 */
export function registerRoutes(ctx, { sessions, connections }) {
  const disposers = []
  const detach = new DetachManager()
  disposers.push(() => detach.dispose())

  const routes = []
  const route = (method, path, handler) => {
    routes.push({ method, path, handler })
  }

  route('GET', '/sessions', async (req, res) => {
    sendJson(res, 200, await sessions.listSessions())
  })

  route('POST', '/sessions/save', async (req, res) => {
    const body = await readJson(req)
    const saved = await sessions.saveSession(body.session, {
      password: body.password,
      passphrase: body.passphrase,
    })
    sendJson(res, 200, { session: saved })
  })

  route('POST', '/sessions/delete', async (req, res) => {
    const body = await readJson(req)
    if (typeof body.id !== 'string' || !body.id) throw httpError(400, '缺少会话 id')
    sendJson(res, 200, await sessions.deleteSession(body.id))
  })

  route('POST', '/folders/create', async (req, res) => {
    const body = await readJson(req)
    sendJson(res, 200, await sessions.createFolder(body.name, body.parentId))
  })

  route('POST', '/folders/delete', async (req, res) => {
    const body = await readJson(req)
    sendJson(res, 200, await sessions.deleteFolder(body.id))
  })

  route('POST', '/tree/move', async (req, res) => {
    const body = await readJson(req)
    sendJson(res, 200, await sessions.moveItem(body.kind, body.id, body.targetFolderId))
  })

  route('POST', '/connect', async (req, res) => {
    const body = await readJson(req)
    const spec = await sessions.resolveConnectInput(body)
    const conn = await connections.connect(spec, {
      cols: clampInt(body.cols, DEFAULT_COLS, 2, 500),
      rows: clampInt(body.rows, DEFAULT_ROWS, 1, 200),
    })
    if (spec.id) sessions.touchSession(spec.id).catch(() => {})
    sendJson(res, 200, {
      connectionId: conn.id,
      name: conn.name,
      startDir: spec.startDir || '',
    })
  })

  route('POST', '/disconnect', async (req, res) => {
    const body = await readJson(req)
    if (typeof body.connectionId !== 'string' || !body.connectionId) {
      throw httpError(400, '缺少 connectionId')
    }
    sendJson(res, 200, connections.disconnect(body.connectionId))
  })

  route('GET', '/sftp/list', async (req, res) => {
    const params = query(req)
    const connectionId = params.get('connectionId') || ''
    sendJson(res, 200, await listDirectory(connections, connectionId, params.get('path') || ''))
  })

  route('POST', '/sftp/mkdir', async (req, res) => {
    const body = await readJson(req)
    sendJson(res, 200, await makeDirectory(connections, body.connectionId, body.path))
  })

  route('GET', '/sftp/walk', async (req, res) => {
    const params = query(req)
    const connectionId = params.get('connectionId') || ''
    sendJson(res, 200, await walkDirectory(connections, connectionId, params.get('path') || ''))
  })

  route('POST', '/sftp/upload', async (req, res) => {
    const params = query(req)
    const connectionId = params.get('connectionId') || ''
    const dir = params.get('dir') || ''
    const name = params.get('name') || ''
    const result = await uploadFile(connections, connectionId, dir, name, req)
    sendJson(res, 200, result)
  })

  route('GET', '/sftp/download', async (req, res) => {
    const params = query(req)
    const connectionId = params.get('connectionId') || ''
    const remotePath = params.get('path') || ''
    await downloadFile(connections, connectionId, remotePath, res)
  })

  route('POST', '/detach/open', async (req, res) => {
    const body = await readJson(req)
    sendJson(res, 200, detach.open(body, ctx.webServer.getOrigin()))
  })

  route('GET', '/detach/status', async (req, res) => {
    sendJson(res, 200, detach.status())
  })

  route('POST', '/detach/restore', async (req, res) => {
    sendJson(res, 200, detach.restore())
  })

  route('GET', '/detach/result', async (req, res) => {
    sendJson(res, 200, { snapshot: detach.result() })
  })

  route('POST', '/detach/sync', async (req, res) => {
    const body = await readJson(req)
    sendJson(res, 200, detach.sync(query(req).get('token') || '', body))
  })

  route('GET', '/detach/session', async (req, res) => {
    const payload = detach.sessionPayload(query(req).get('token') || '')
    if (!payload) throw httpError(403, '分离窗口令牌无效或已恢复')
    sendJson(res, 200, payload)
  })

  const guard = (method, handler) => async (req, res) => {
    try {
      if (req.method !== method) {
        sendJson(res, 405, { error: `不支持 ${req.method} 方法` })
        return
      }
      await handler(req, res)
    } catch (error) {
      if (res.headersSent) {
        try {
          res.destroy()
        } catch {}
        return
      }
      const status = Number.isInteger(error?.status) ? error.status : 400
      sendJson(res, status, { error: error?.message || String(error) })
    }
  }

  const registerSet = (prefix, auth, requireToken) => {
    for (const entry of routes) {
      let handler = entry.handler
      if (requireToken) {
        const inner = handler
        handler = async (req, res) => {
          if (!detach.validToken(query(req).get('token') || '')) {
            sendJson(res, 403, { error: '分离窗口令牌无效或已恢复' })
            return
          }
          await inner(req, res)
        }
      }
      disposers.push(
        ctx.webServer.register({
          kind: 'exact',
          path: `${prefix}${entry.path}`,
          ...(auth ? { auth } : {}),
          handler: guard(entry.method, handler),
        }),
      )
    }
  }

  registerSet(PREFIX, null, false)
  registerSet(`${PREFIX}/d`, 'anonymous', true)

  const serveDetachAsset = (file, contentType) => async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'method not allowed' })
      return
    }
    try {
      const body = await fs.readFile(new URL(file, ASSET_DIR))
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': body.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      if (req.method === 'HEAD') res.end()
      else res.end(body)
    } catch {
      sendJson(res, 404, { error: 'asset not found' })
    }
  }

  disposers.push(
    ctx.webServer.register({
      kind: 'exact',
      path: `${PREFIX}/detach-page`,
      auth: 'anonymous',
      handler: async (req, res) => {
        if (!detach.validToken(query(req).get('token') || '')) {
          if (res.headersSent) return
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
          res.end('分离窗口令牌无效或已恢复')
          return
        }
        await serveDetachAsset('detach.html', 'text/html; charset=utf-8')(req, res)
      },
    }),
  )
  disposers.push(
    ctx.webServer.register({
      kind: 'exact',
      path: `${PREFIX}/detach.js`,
      auth: 'anonymous',
      handler: serveDetachAsset('detach.js', 'application/javascript; charset=utf-8'),
    }),
  )
  // 独立窗口图标：按尺寸提供 PNG，Chrome 的 --app 窗口用它作为标题栏/任务栏图标。
  for (const size of [16, 24, 32, 48, 64, 128, 256]) {
    disposers.push(
      ctx.webServer.register({
        kind: 'exact',
        path: `${PREFIX}/detach-icon-${size}.png`,
        auth: 'anonymous',
        handler: serveDetachAsset(`detach-icon-${size}.png`, 'image/png'),
      }),
    )
  }

  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 1024 * 1024 })
  const attachUpgrade = (req, socket, head) => {
    const connectionId = query(req).get('connectionId') || ''
    wss.handleUpgrade(req, socket, head, (ws) => {
      connections.attach(connectionId, ws)
    })
  }
  disposers.push(ctx.webServer.registerUpgrade({ path: `${PREFIX}/ws`, handler: attachUpgrade }))
  disposers.push(
    ctx.webServer.registerUpgrade({
      path: `${PREFIX}/d/ws`,
      auth: 'anonymous',
      handler: (req, socket, head) => {
        const params = query(req)
        if (!detach.validToken(params.get('token') || '')) {
          try {
            socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
          } catch {}
          try {
            socket.destroy()
          } catch {}
          return
        }
        const connectionId = params.get('connectionId') || ''
        wss.handleUpgrade(req, socket, head, (ws) => {
          connections.attach(connectionId, ws)
        })
      },
    }),
  )
  disposers.push(() => {
    for (const ws of wss.clients) {
      try {
        ws.close(1001, 'plugin unloaded')
      } catch {}
    }
    wss.close()
  })

  return disposers
}
