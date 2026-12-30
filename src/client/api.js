/**
 * 默认在 DSH 页面内使用 `api/dsh-ssh-sessions` 相对路径；
 * 独立窗口通过 configureApi 切换到 `/api/dsh-ssh-sessions/d` 并附带一次性 token。
 */
let runtime = { base: 'api/dsh-ssh-sessions', token: '', wsBase: '' }

export function configureApi(options) {
  runtime = { ...runtime, ...options }
}

function streamBase() {
  return globalThis.__DSH_TRANSPORT__?.streamBaseUrl || document.baseURI
}

function buildUrl(path, query) {
  const url = new URL(`${runtime.base}${path}`, document.baseURI)
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, value)
  }
  if (runtime.token) url.searchParams.set('token', runtime.token)
  return url
}

async function request(path, { method = 'GET', body, query } = {}) {
  const response = await fetch(buildUrl(path, query).href, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  let data = null
  try {
    data = await response.json()
  } catch {}
  if (!response.ok) throw new Error(data?.error || `请求失败（HTTP ${response.status}）`)
  return data
}

function endpoint(path, query) {
  return buildUrl(path, query).href
}

export const api = {
  listSessions: () => request('/sessions'),
  saveSession: (session, secrets) => request('/sessions/save', { method: 'POST', body: { session, ...secrets } }),
  deleteSession: (id) => request('/sessions/delete', { method: 'POST', body: { id } }),
  createFolder: (name, parentId) => request('/folders/create', { method: 'POST', body: { name, parentId } }),
  deleteFolder: (id) => request('/folders/delete', { method: 'POST', body: { id } }),
  moveItem: (kind, id, targetFolderId) => request('/tree/move', { method: 'POST', body: { kind, id, targetFolderId } }),
  connect: (payload) => request('/connect', { method: 'POST', body: payload }),
  disconnect: (connectionId) =>
    request('/disconnect', { method: 'POST', body: { connectionId } }).catch(() => ({ ok: true })),
  listFiles: (connectionId, path) =>
    request(`/sftp/list?connectionId=${encodeURIComponent(connectionId)}&path=${encodeURIComponent(path || '')}`),
  mkdir: (connectionId, path) => request('/sftp/mkdir', { method: 'POST', body: { connectionId, path } }),
  walkFiles: (connectionId, path) =>
    request(`/sftp/walk?connectionId=${encodeURIComponent(connectionId)}&path=${encodeURIComponent(path || '')}`),
  openDetached: (payload) => request('/detach/open', { method: 'POST', body: payload }),
  detachStatus: () => request('/detach/status'),
  restoreDetached: () => request('/detach/restore', { method: 'POST', body: {} }),
  detachSession: () => request('/detach/session'),
  detachSync: (payload) => request('/detach/sync', { method: 'POST', body: payload }),
  detachResult: () => request('/detach/result'),
  wsUrl(connectionId) {
    const url = new URL(`${runtime.base}/ws`, runtime.wsBase || streamBase())
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    url.searchParams.set('connectionId', connectionId)
    if (runtime.token) url.searchParams.set('token', runtime.token)
    return url.href
  },
  uploadUrl: (connectionId, dir, name) => endpoint('/sftp/upload', { connectionId, dir, name }),
  downloadUrl: (connectionId, path) => endpoint('/sftp/download', { connectionId, path }),
}

/** XHR 才有上传进度；返回 promise 与取消函数。 */
export function uploadWithProgress(url, file, onProgress) {
  const xhr = new XMLHttpRequest()
  const promise = new Promise((resolve, reject) => {
    xhr.open('POST', url)
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1)
        resolve()
        return
      }
      let message = `HTTP ${xhr.status}`
      try {
        const body = JSON.parse(xhr.responseText)
        if (body?.error) message = body.error
      } catch {}
      reject(new Error(message))
    }
    xhr.onerror = () => reject(new Error('网络错误，上传失败'))
    xhr.onabort = () => reject(Object.assign(new Error('已取消'), { canceled: true }))
    xhr.send(file)
  })
  return { promise, abort: () => xhr.abort() }
}
