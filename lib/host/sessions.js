import { createHash, randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { httpError } from './util.js'

const PLUGIN_ID = 'dsh-ssh-sessions'
const AUTH_TYPES = new Set(['password', 'privateKey'])

function statePaths() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const dir = path.join(home, 'state', PLUGIN_ID)
  // 密码文件与 DSH 自己的 .credentials.yaml 完全分开：DSH 对 records 的 kind
  // 只接受 api-key / grant，写入自定义 kind 会让 DSH 下次启动时校验失败。
  return { dir, file: path.join(dir, 'sessions.json'), secretsFile: path.join(dir, 'secrets.json') }
}

function emptySecrets() {
  return { passwords: {}, passphrases: {} }
}

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function legacyFolderId(name) {
  return `f-${createHash('sha1').update(name).digest('hex').slice(0, 12)}`
}

function validFolderName(value) {
  const name = text(value)
  if (!name) throw httpError(400, '目录名称不能为空')
  if (name.length > 60) throw httpError(400, '目录名称过长（最多 60 个字符）')
  if (/[\\/]/.test(name) || name === '.' || name === '..') throw httpError(400, '目录名称无效')
  return name
}

/**
 * 把磁盘数据统一成 { sessions, folders } 的新结构：
 * folders 是 { id, name, parentId } 树；session.folderId 指向目录或 null（根）。
 * 兼容早期只有 sessions 或扁平字符串目录的 sessions.json。
 */
function normalizeData(parsed) {
  let folders = []
  if (Array.isArray(parsed?.folders)) {
    for (const item of parsed.folders) {
      if (typeof item === 'string' && item) {
        if (!folders.some((folder) => folder.id === legacyFolderId(item))) {
          folders.push({ id: legacyFolderId(item), name: item, parentId: null })
        }
      } else if (item && typeof item === 'object' && typeof item.id === 'string' && typeof item.name === 'string' && item.id && item.name) {
        if (!folders.some((folder) => folder.id === item.id)) {
          folders.push({ id: item.id, name: item.name, parentId: typeof item.parentId === 'string' && item.parentId ? item.parentId : null })
        }
      }
    }
  }

  const sessions = []
  if (Array.isArray(parsed?.sessions)) {
    for (const raw of parsed.sessions) {
      if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') continue
      const session = { ...raw }
      const hasFolderId = typeof session.folderId === 'string' && session.folderId
      if (!hasFolderId) {
        const legacyName = text(session.folder)
        if (legacyName) {
          let target = folders.find((folder) => folder.parentId === null && folder.name === legacyName)
          if (!target) {
            target = { id: legacyFolderId(`legacy:${legacyName}`), name: legacyName, parentId: null }
            folders.push(target)
          }
          session.folderId = target.id
        } else {
          session.folderId = null
        }
      }
      delete session.folder
      sessions.push(session)
    }
  }

  const ids = new Set(folders.map((folder) => folder.id))
  folders = folders.map((folder) => ({
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId && ids.has(folder.parentId) && folder.parentId !== folder.id ? folder.parentId : null,
  }))
  const validIds = new Set(folders.map((folder) => folder.id))
  for (const session of sessions) {
    if (session.folderId && !validIds.has(session.folderId)) session.folderId = null
  }
  return { sessions, folders }
}

/** 校验并归一化一条保存会话；凭据字段不在此处出现。 */
function normalizeSession(input, existing) {
  if (input === null || typeof input !== 'object') throw httpError(400, '会话数据无效')

  const host = text(input.host)
  const username = text(input.username)
  if (!host) throw httpError(400, '主机不能为空')
  if (!username) throw httpError(400, '用户名不能为空')

  const port = Number.parseInt(input.port, 10)
  if (!Number.isFinite(port) || port < 1 || port > 65535) throw httpError(400, '端口必须是 1–65535 的整数')

  const authType = AUTH_TYPES.has(input.authType) ? input.authType : 'password'
  const privateKeyPath = text(input.privateKeyPath)
  if (authType === 'privateKey' && !privateKeyPath) throw httpError(400, '私钥认证需要填写私钥文件路径')

  const folderId = input.folderId === undefined ? existing?.folderId ?? null : text(input.folderId) || null
  const now = Date.now()
  return {
    id: existing?.id || randomUUID(),
    name: text(input.name) || `${username}@${host}`,
    host,
    port,
    username,
    authType,
    privateKeyPath: authType === 'privateKey' ? privateKeyPath : '',
    startDir: text(input.startDir),
    folderId,
    rememberPassword: input.rememberPassword !== false,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    lastUsedAt: existing?.lastUsedAt ?? null,
  }
}

/**
 * 会话树存 `$DSH_HOME/state/dsh-ssh-sessions/sessions.json`；
 * 密码与私钥口令存同目录的 `secrets.json`（0600 权限），接口只返回 hasPassword / hasPassphrase。
 */
export class SessionStore {
  constructor(ctx) {
    this.ctx = ctx
    this.writeChain = Promise.resolve()
  }

  secretsWritable() {
    return true
  }

  async readData() {
    const { file } = statePaths()
    try {
      const parsed = JSON.parse(await fs.readFile(file, 'utf8'))
      return normalizeData(parsed)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    return { sessions: [], folders: [] }
  }

  async writeData(data) {
    const { dir, file } = statePaths()
    await fs.mkdir(dir, { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    await fs.writeFile(temp, JSON.stringify({ version: 2, sessions: data.sessions, folders: data.folders }, null, 2), 'utf8')
    await fs.rename(temp, file)
  }

  /** 串行化“读-改-写”，避免两个并发保存互相覆盖。 */
  withWriteLock(task) {
    const run = this.writeChain.then(task, task)
    this.writeChain = run.catch(() => {})
    return run
  }

  async readSecrets() {
    const { secretsFile } = statePaths()
    try {
      const parsed = JSON.parse(await fs.readFile(secretsFile, 'utf8'))
      return {
        passwords: { ...(parsed?.passwords || {}) },
        passphrases: { ...(parsed?.passphrases || {}) },
      }
    } catch (error) {
      if (error?.code === 'ENOENT') return emptySecrets()
      if (error instanceof SyntaxError) {
        // 损坏的 secrets.json 不能让会话列表不可用：改名备份后从空凭据开始。
        try {
          await fs.rename(secretsFile, `${secretsFile}.corrupt-${Date.now()}`)
        } catch {}
        return emptySecrets()
      }
      throw error
    }
  }

  async writeSecrets(next) {
    const { dir, secretsFile } = statePaths()
    await fs.mkdir(dir, { recursive: true })
    const temp = `${secretsFile}.${process.pid}.tmp`
    await fs.writeFile(
      temp,
      JSON.stringify({ version: 1, passwords: next.passwords || {}, passphrases: next.passphrases || {} }, null, 2),
      { encoding: 'utf8', mode: 0o600 },
    )
    await fs.rename(temp, secretsFile)
    try {
      await fs.chmod(secretsFile, 0o600)
    } catch {}
  }

  present(session, secrets) {
    return {
      ...session,
      hasPassword: Boolean(secrets.passwords[session.id]),
      hasPassphrase: Boolean(secrets.passphrases[session.id]),
    }
  }

  async listSessions() {
    const [data, secrets] = await Promise.all([this.readData(), this.readSecrets()])
    return {
      sessions: data.sessions.map((session) => this.present(session, secrets)),
      folders: data.folders,
      credentialsAvailable: this.secretsWritable(),
    }
  }

  async createFolder(nameInput, parentIdInput = null) {
    const name = validFolderName(nameInput)
    const parentId = text(parentIdInput) || null
    return this.withWriteLock(async () => {
      const data = await this.readData()
      if (parentId && !data.folders.some((folder) => folder.id === parentId)) {
        throw httpError(404, '上级目录不存在')
      }
      if (data.folders.some((folder) => folder.parentId === parentId && folder.name === name)) {
        throw httpError(409, `目录「${name}」已存在`)
      }
      const folder = { id: randomUUID(), name, parentId }
      const folders = [...data.folders, folder]
      await this.writeData({ ...data, folders })
      return { folder, folders }
    })
  }

  /** 删除目录及其子目录；目录内的连接不删除，统一移到被删目录的上一级。 */
  async deleteFolder(id) {
    return this.withWriteLock(async () => {
      const data = await this.readData()
      const target = data.folders.find((folder) => folder.id === id)
      if (!target) throw httpError(404, '目录不存在或已被删除')
      const removed = new Set([id])
      let grew = true
      while (grew) {
        grew = false
        for (const folder of data.folders) {
          if (folder.parentId && removed.has(folder.parentId) && !removed.has(folder.id)) {
            removed.add(folder.id)
            grew = true
          }
        }
      }
      const fallback = target.parentId && !removed.has(target.parentId) ? target.parentId : null
      let movedSessions = 0
      const sessions = data.sessions.map((session) => {
        if (!session.folderId || !removed.has(session.folderId)) return session
        movedSessions += 1
        return { ...session, folderId: fallback, updatedAt: Date.now() }
      })
      const folders = data.folders.filter((folder) => !removed.has(folder.id))
      await this.writeData({ sessions, folders })
      return { ok: true, removedFolders: removed.size, movedSessions }
    })
  }

  /** 移动会话或目录到目标目录（null 表示根）；拒绝把目录移进自己的子树。 */
  async moveItem(kind, id, targetFolderIdInput) {
    const target = text(targetFolderIdInput) || null
    return this.withWriteLock(async () => {
      const data = await this.readData()
      if (target && !data.folders.some((folder) => folder.id === target)) {
        throw httpError(404, '目标目录不存在')
      }
      if (kind === 'session') {
        const exists = data.sessions.some((session) => session.id === id)
        if (!exists) throw httpError(404, '要移动的会话不存在')
        const sessions = data.sessions.map((session) =>
          session.id === id ? { ...session, folderId: target, updatedAt: Date.now() } : session,
        )
        await this.writeData({ ...data, sessions })
        return { ok: true }
      }
      if (kind === 'folder') {
        const folder = data.folders.find((item) => item.id === id)
        if (!folder) throw httpError(404, '要移动的目录不存在')
        if (target === id) throw httpError(400, '不能把目录移动到它自己里面')
        let cursor = target
        while (cursor) {
          if (cursor === id) throw httpError(400, '不能把目录移动到它的子目录里')
          cursor = data.folders.find((item) => item.id === cursor)?.parentId || null
        }
        if (folder.parentId === target) return { ok: true }
        const folders = data.folders.map((item) => (item.id === id ? { ...item, parentId: target } : item))
        await this.writeData({ ...data, folders })
        return { ok: true }
      }
      throw httpError(400, '未知的移动类型')
    })
  }

  async saveSession(input, secretsInput = {}) {
    return this.withWriteLock(async () => {
      const data = await this.readData()
      const sessions = data.sessions
      const index = input?.id ? sessions.findIndex((item) => item.id === input.id) : -1
      const existing = index >= 0 ? sessions[index] : undefined
      if (input?.id && !existing) throw httpError(404, '要修改的会话不存在')

      const session = normalizeSession(input, existing)
      if (session.folderId && !data.folders.some((folder) => folder.id === session.folderId)) session.folderId = null
      const saved = existing ? sessions.map((item, i) => (i === index ? session : item)) : [...sessions, session]
      await this.writeData({ sessions: saved, folders: data.folders })

      const secrets = await this.readSecrets()
      const next = {
        passwords: { ...secrets.passwords },
        passphrases: { ...secrets.passphrases },
      }
      if (!session.rememberPassword) {
        delete next.passwords[session.id]
        delete next.passphrases[session.id]
      } else {
        if (typeof secretsInput.password === 'string' && secretsInput.password !== '') {
          next.passwords[session.id] = secretsInput.password
        }
        if (typeof secretsInput.passphrase === 'string' && secretsInput.passphrase !== '') {
          next.passphrases[session.id] = secretsInput.passphrase
        }
      }
      await this.writeSecrets(next)

      return this.present(session, next)
    })
  }

  async deleteSession(id) {
    return this.withWriteLock(async () => {
      const data = await this.readData()
      const kept = data.sessions.filter((item) => item.id !== id)
      await this.writeData({ sessions: kept, folders: data.folders })

      const secrets = await this.readSecrets()
      const next = {
        passwords: { ...secrets.passwords },
        passphrases: { ...secrets.passphrases },
      }
      delete next.passwords[id]
      delete next.passphrases[id]
      await this.writeSecrets(next)
      return { ok: true }
    })
  }

  async touchSession(id) {
    return this.withWriteLock(async () => {
      const data = await this.readData()
      const sessions = data.sessions.map((item) => (item.id === id ? { ...item, lastUsedAt: Date.now() } : item))
      await this.writeData({ sessions, folders: data.folders })
    })
  }

  /** 把“要连接的会话”解析成一次性的 ssh2 配置，凭据只在 Host 内存里补全。 */
  async resolveConnectInput(request) {
    let base
    if (request?.sessionId) {
      const data = await this.readData()
      const stored = data.sessions.find((item) => item.id === request.sessionId)
      if (!stored) throw httpError(404, '会话不存在或已被删除')
      base = stored
    } else if (request?.session && typeof request.session === 'object') {
      base = normalizeSession(request.session, undefined)
    } else {
      throw httpError(400, '缺少要连接的会话')
    }

    const secrets = await this.readSecrets()
    const password = typeof request.password === 'string' && request.password !== ''
      ? request.password
      : secrets.passwords[base.id]
    const passphrase = typeof request.passphrase === 'string' && request.passphrase !== ''
      ? request.passphrase
      : secrets.passphrases[base.id]

    if (base.authType === 'password' && !password) {
      throw httpError(400, '该会话还没有保存密码，请先编辑会话填写密码并保存')
    }
    if (base.authType === 'privateKey' && !base.privateKeyPath) {
      throw httpError(400, '该会话没有配置私钥文件路径')
    }
    return { ...base, password: password || undefined, passphrase: passphrase || undefined }
  }
}
