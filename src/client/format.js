export function formatBytes(bytes) {
  const value = Number(bytes) || 0
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10 * 1024 ? 1 : 0)} KB`
  if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`
  return `${(value / 1024 / 1024 / 1024).toFixed(1)} GB`
}

/** 2026-12-29 14:13 格式的本地时间，用于文件悬停提示（与 Moba 的 SFTP 提示一致）。 */
export function formatDateTime(ms) {
  const value = Number(ms)
  if (!Number.isFinite(value) || value <= 0) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  const pad = (number) => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function joinRemote(dir, name) {
  const base = String(dir || '').replace(/\/+$/, '')
  if (!base) return `/${name}`
  if (base === '/') return `/${name}`
  return `${base}/${name}`
}

export function parentRemote(current) {
  const normalized = String(current || '').replace(/\\/g, '/')
  if (!normalized || normalized === '/') return '/'
  const trimmed = normalized.replace(/\/+$/, '')
  if (/^[A-Za-z]:$/.test(trimmed)) return `${trimmed}/`
  if (/^[A-Za-z]:\/$/.test(normalized)) return normalized
  if (/^[A-Za-z]:\//.test(trimmed)) {
    const index = trimmed.lastIndexOf('/')
    if (index <= 2) return `${trimmed.slice(0, 2)}/`
    return trimmed.slice(0, index)
  }
  const index = trimmed.lastIndexOf('/')
  if (index <= 0) return '/'
  return trimmed.slice(0, index) || '/'
}

export function breadcrumbFor(current) {
  const normalized = String(current || '').replace(/\\/g, '/')
  if (!normalized) return []
  const parts = []
  let rest = normalized
  const drive = normalized.match(/^([A-Za-z]:)\/?/)
  if (drive) {
    parts.push({ label: `${drive[1]}/`, path: `${drive[1]}/` })
    rest = normalized.slice(drive[0].length)
  } else if (normalized.startsWith('/')) {
    parts.push({ label: '/', path: '/' })
    rest = normalized.slice(1)
  }
  let acc = parts[0]?.path || ''
  for (const segment of rest.split('/').filter(Boolean)) {
    acc = acc === '/' ? `/${segment}` : `${acc.replace(/\/+$/, '')}/${segment}`
    parts.push({ label: segment, path: acc })
  }
  return parts
}

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export { makeId }
