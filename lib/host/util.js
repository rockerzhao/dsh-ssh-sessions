/**
 * 带 HTTP 状态码的错误；路由层用它决定响应码，其余模块只管抛出。
 * @param {number} status
 * @param {string} message
 */
export function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

export function clampInt(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, parsed))
}
