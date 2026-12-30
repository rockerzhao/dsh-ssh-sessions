import path from 'node:path'
import { httpError } from './util.js'

const posix = path.posix

function describeSftpError(error) {
  const code = typeof error?.code === 'number' ? error.code : error?.sftpCode
  if (code === 2) return '文件或目录不存在'
  if (code === 3) return '没有权限'
  if (code === 4) return 'SFTP 操作失败'
  if (code === 8) return 'SFTP 服务器不支持该操作'
  return error?.message || 'SFTP 操作失败'
}

function callSftp(sftp, method, ...args) {
  return new Promise((resolve, reject) => {
    sftp[method](...args, (error, value) => {
      if (error) {
        const wrapped = new Error(describeSftpError(error))
        wrapped.sftpCode = typeof error.code === 'number' ? error.code : undefined
        wrapped.cause = error
        reject(wrapped)
        return
      }
      resolve(value)
    })
  })
}

export function normalizeRemotePath(input) {
  const raw = String(input || '').trim()
  if (!raw) return ''
  const replaced = raw.replace(/\\/g, '/')
  if (/^[A-Za-z]:$/.test(replaced)) return `${replaced}/`
  if (/^[A-Za-z]:\//.test(replaced)) return posix.normalize(replaced)
  const absolute = replaced.startsWith('/') ? replaced : `/${replaced}`
  return posix.normalize(absolute)
}

export function joinRemotePath(dir, name) {
  const base = String(dir || '').replace(/\/+$/, '')
  if (!base) return `/${name}`
  if (base === '/') return `/${name}`
  return `${base}/${name}`
}

function assertEntryName(name) {
  if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\\')) {
    throw httpError(400, '文件名无效')
  }
}

function isRootPath(remotePath) {
  return remotePath === '/' || /^[A-Za-z]:\/$/.test(remotePath)
}

const idCache = new Map()

/** 读取远端小文本文件（/etc/passwd、/etc/group），失败或超时返回空串，不影响目录展示。 */
function readRemoteText(sftp, filePath) {
  return new Promise((resolve) => {
    const chunks = []
    let bytes = 0
    let settled = false
    const done = (value) => {
      if (settled) return
      settled = true
      resolve(value)
    }
    let stream
    try {
      stream = sftp.createReadStream(filePath)
    } catch {
      done('')
      return
    }
    const timer = setTimeout(() => {
      try {
        stream.destroy()
      } catch {}
      done(Buffer.concat(chunks).toString('utf8'))
    }, 2500)
    timer.unref?.()
    stream.on('data', (chunk) => {
      if (bytes >= 256 * 1024) return
      chunks.push(chunk)
      bytes += chunk.length
    })
    stream.on('error', () => done(''))
    stream.on('end', () => {
      clearTimeout(timer)
      done(Buffer.concat(chunks).toString('utf8'))
    })
  })
}

/** uid/gid → 名称映射，按连接缓存 60 秒（Moba 的悬停提示会显示 owner/group）。 */
async function getIdMaps(sftp, connectionId) {
  const cached = idCache.get(connectionId)
  if (cached && Date.now() - cached.at < 60_000) return cached
  const [passwd, group] = await Promise.all([readRemoteText(sftp, '/etc/passwd'), readRemoteText(sftp, '/etc/group')])
  const users = new Map()
  const groups = new Map()
  for (const line of passwd.split('\n')) {
    const parts = line.split(':')
    if (parts.length >= 3 && /^\d+$/.test(parts[2])) users.set(Number(parts[2]), parts[0])
  }
  for (const line of group.split('\n')) {
    const parts = line.split(':')
    if (parts.length >= 3 && /^\d+$/.test(parts[2])) groups.set(Number(parts[2]), parts[0])
  }
  if (!users.has(0)) users.set(0, 'root')
  if (!groups.has(0)) groups.set(0, 'root')
  const maps = { users, groups, at: Date.now() }
  idCache.set(connectionId, maps)
  return maps
}

/** 把数字 mode 转成 `drwxr-xr-x` 这种 Moba 风格权限串。 */
export function formatMode(mode, typeChar) {
  const value = Number(mode) || 0
  const bits = ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx']
  let out = typeChar + bits[(value >> 6) & 7] + bits[(value >> 3) & 7] + bits[value & 7]
  if (value & 0o4000) out = out.slice(0, 3) + (out[3] === 'x' ? 's' : 'S') + out.slice(4)
  if (value & 0o2000) out = out.slice(0, 6) + (out[6] === 'x' ? 's' : 'S') + out.slice(7)
  if (value & 0o1000) out = out.slice(0, 9) + (out[9] === 'x' ? 't' : 'T') + out.slice(10)
  return out
}

async function inspectEntry(sftp, dir, item, maps) {
  let attrs = item.attrs
  const originalAttrs = item.attrs
  let type = attrs.isDirectory() ? 'dir' : 'file'
  const isSymlink = Boolean(attrs.isSymbolicLink?.())
  const fullPath = joinRemotePath(dir, item.filename)
  if (isSymlink) {
    try {
      const target = await callSftp(sftp, 'stat', fullPath)
      attrs = target
      type = target.isDirectory() ? 'dir' : 'file'
    } catch {
      // 悬空符号链接按普通文件展示，点击时由后续操作报出真实原因。
    }
  }
  const uid = Number.isFinite(attrs.uid) ? attrs.uid : Number.isFinite(originalAttrs.uid) ? originalAttrs.uid : undefined
  const gid = Number.isFinite(attrs.gid) ? attrs.gid : Number.isFinite(originalAttrs.gid) ? originalAttrs.gid : undefined
  const modeValue = originalAttrs.mode ?? attrs.mode
  const owner = uid !== undefined ? maps?.users.get(uid) ?? String(uid) : ''
  const group = gid !== undefined ? maps?.groups.get(gid) ?? String(gid) : ''
  return {
    name: item.filename,
    path: fullPath,
    type,
    isSymlink,
    size: Number(attrs.size) || 0,
    mtimeMs: (Number(attrs.mtime) || 0) * 1000,
    owner,
    group,
    permissions: modeValue !== undefined
      ? formatMode(modeValue, isSymlink ? 'l' : type === 'dir' ? 'd' : '-')
      : '',
  }
}

export async function listDirectory(manager, connectionId, requestedPath) {
  const conn = manager.requireOpen(connectionId)
  const sftp = await manager.sftpFor(conn)

  let dir = normalizeRemotePath(requestedPath) || normalizeRemotePath(conn.spec.startDir)
  if (!dir) dir = normalizeRemotePath(await callSftp(sftp, 'realpath', '.'))

  const raw = await callSftp(sftp, 'readdir', dir)
  const visible = raw.filter((item) => item.filename !== '.' && item.filename !== '..')
  const maps = await getIdMaps(sftp, connectionId)
  const entries = await Promise.all(visible.map((item) => inspectEntry(sftp, dir, item, maps)))
  entries.sort((left, right) => {
    if (left.type !== right.type) return left.type === 'dir' ? -1 : 1
    return left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: 'base' })
  })
  return { path: dir, entries }
}

/**
 * 递归列出目录内所有文件（用于整体下载）：返回相对路径、大小与总字节数。
 * 符号链接解析后若是目录会继续进入，用 realpath 防止链接成环；条数有上限。
 */
export async function walkDirectory(manager, connectionId, requestedPath) {
  const conn = manager.requireOpen(connectionId)
  const sftp = await manager.sftpFor(conn)
  const root = normalizeRemotePath(requestedPath)
  if (!root) throw httpError(400, '缺少目录路径')
  const MAX_FILES = 20000
  const files = []
  let totalBytes = 0
  const visited = new Set()

  const walk = async (dir, rel) => {
    let real
    try {
      real = await callSftp(sftp, 'realpath', dir)
    } catch {
      real = dir
    }
    if (visited.has(real)) return
    visited.add(real)
    const raw = await callSftp(sftp, 'readdir', dir)
    for (const item of raw) {
      if (item.filename === '.' || item.filename === '..') continue
      const full = joinRemotePath(dir, item.filename)
      let attrs = item.attrs
      let isDir = attrs.isDirectory()
      if (attrs.isSymbolicLink?.()) {
        try {
          const target = await callSftp(sftp, 'stat', full)
          attrs = target
          isDir = target.isDirectory()
        } catch {
          isDir = false
        }
      }
      const relPath = rel ? `${rel}/${item.filename}` : item.filename
      if (isDir) {
        await walk(full, relPath)
        continue
      }
      if (files.length >= MAX_FILES) throw httpError(400, `目录内文件超过 ${MAX_FILES} 个，请进入子目录分批下载`)
      const size = Number(attrs.size) || 0
      files.push({ path: full, relativePath: relPath, size })
      totalBytes += size
    }
  }

  await walk(root, '')
  return { path: root, name: posix.basename(root) || root, files, totalBytes, totalFiles: files.length }
}

export async function makeDirectory(manager, connectionId, requestedPath) {
  const conn = manager.requireOpen(connectionId)
  const sftp = await manager.sftpFor(conn)
  const remotePath = normalizeRemotePath(requestedPath)
  if (!remotePath || isRootPath(remotePath)) throw httpError(400, '目录路径无效')

  try {
    const attrs = await callSftp(sftp, 'stat', remotePath)
    if (attrs.isDirectory()) return { ok: true, path: remotePath }
    throw httpError(409, `已存在同名文件：${remotePath}`)
  } catch (error) {
    if (error.status) throw error
    if (error.sftpCode !== 2) throw error
  }

  try {
    await callSftp(sftp, 'mkdir', remotePath, {})
  } catch (error) {
    // 并发上传时两个请求可能同时建目录，失败后再确认一次它是否已存在。
    const attrs = await callSftp(sftp, 'stat', remotePath).catch(() => null)
    if (!attrs?.isDirectory()) throw error
  }
  return { ok: true, path: remotePath }
}

export async function uploadFile(manager, connectionId, dirInput, name, req) {
  const conn = manager.requireOpen(connectionId)
  const sftp = await manager.sftpFor(conn)
  const targetDir = normalizeRemotePath(dirInput)
  if (!targetDir) throw httpError(400, '缺少上传目标目录')
  assertEntryName(name)
  const remotePath = joinRemotePath(targetDir, name)

  await new Promise((resolve, reject) => {
    const out = sftp.createWriteStream(remotePath, { flags: 'w', mode: 0o644 })
    let settled = false
    const fail = (error) => {
      if (settled) return
      settled = true
      try {
        req.unpipe(out)
        out.destroy()
      } catch {}
      reject(error instanceof Error ? error : new Error(String(error)))
    }
    req.on('aborted', () => fail(new Error('上传已取消')))
    req.on('error', (error) => fail(error))
    out.on('error', (error) => fail(new Error(`写入远端文件 ${name} 失败：${describeSftpError(error)}`)))
    out.on('close', () => {
      if (settled) return
      settled = true
      resolve()
    })
    req.pipe(out)
  })
  return { ok: true, path: remotePath }
}

/** 读取一段区间直到填满或遇到 EOF（sftp.read 可能因服务端包大小返回短读）。 */
async function readRangeFully(sftp, handle, position, length) {
  const buffer = Buffer.allocUnsafe(length)
  let filled = 0
  while (filled < length) {
    const bytesRead = await new Promise((resolve, reject) => {
      sftp.read(handle, buffer, filled, length - filled, position + filled, (error, count) => {
        if (error) reject(error)
        else resolve(count)
      })
    })
    if (!bytesRead) break
    filled += bytesRead
  }
  return filled === length ? buffer : buffer.subarray(0, filled)
}

/** 等待 HTTP 响应可写；客户端断开时抛出以终止后续 SFTP 读取。 */
function writeChunk(res, buffer) {
  return new Promise((resolve, reject) => {
    if (res.destroyed) {
      reject(new Error('下载已取消'))
      return
    }
    const onClose = () => reject(new Error('下载已取消'))
    res.once('close', onClose)
    res.write(buffer, (error) => {
      res.removeListener('close', onClose)
      if (error) reject(error)
      else resolve()
    })
  })
}

export async function downloadFile(manager, connectionId, requestedPath, res) {
  const conn = manager.requireOpen(connectionId)
  const sftp = await manager.sftpFor(conn)
  const remotePath = normalizeRemotePath(requestedPath)
  if (!remotePath) throw httpError(400, '缺少下载路径')

  const attrs = await callSftp(sftp, 'stat', remotePath)
  if (attrs.isDirectory()) throw httpError(400, '暂不支持直接下载目录，请进入目录后下载其中的文件')

  const name = posix.basename(remotePath.replace(/\\/g, '/'))
  const asciiName = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  res.writeHead(200, {
    'Content-Type': 'application/octet-stream',
    'Content-Length': String(attrs.size),
    'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    'Cache-Control': 'no-store',
  })

  const size = Number(attrs.size) || 0
  if (size === 0) {
    res.end()
    return
  }
  // Moba 的下载之所以快，是因为同时发出多个 SFTP READ 请求而不是逐块等待往返。
  // 这里把文件切成块并维持 CONCURRENCY 个并发读取，按顺序写给 HTTP 响应；
  // 每收到一块再补发下一块，内存上限约为 CHUNK * CONCURRENCY。
  const CHUNK = 256 * 1024
  const CONCURRENCY = 12
  const totalChunks = Math.ceil(size / CHUNK)
  let handle
  try {
    handle = await callSftp(sftp, 'open', remotePath, 'r')
    const queue = []
    let nextLaunch = 0
    let received = 0
    const launchNext = () => {
      if (nextLaunch >= totalChunks) return
      const index = nextLaunch
      nextLaunch += 1
      const start = index * CHUNK
      const length = Math.min(CHUNK, size - start)
      const task = readRangeFully(sftp, handle, start, length)
      // 先挂一个空 catch 防止前一块出错时，队列中尚未 await 的后续块触发未处理拒绝。
      task.catch(() => {})
      queue.push(task)
    }
    for (let i = 0; i < Math.min(CONCURRENCY, totalChunks); i++) launchNext()
    while (queue.length > 0) {
      const buffer = await queue.shift()
      if (buffer.length > 0) {
        await writeChunk(res, buffer)
        received += buffer.length
      }
      launchNext()
    }
    if (received !== size) {
      // 远端文件在下载过程中被截断时，Content-Length 已发出，只能直接断开让客户端感知失败。
      try {
        res.destroy()
      } catch {}
      return
    }
    res.end()
  } catch (error) {
    try {
      res.destroy()
    } catch {}
    throw error
  } finally {
    if (handle) callSftp(sftp, 'close', handle).catch(() => {})
  }
}
