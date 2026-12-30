/**
 * MobaXterm 风格的日志关键字高亮。
 *
 * Moba 的 "SyntaxType=Keywords" 会给纯文本日志里的 INFO/WARN/ERROR、数字和 IP
 * 上色，而日志本身并不带 ANSI 转义码；xterm.js 只认 ANSI，因此这里在写入终端前
 * 对不含 ESC 的纯文本块做一次轻量着色，已经带颜色的输出原样放行。
 */
const COLOR = {
  info: '\x1b[38;2;0;200;200m',
  warn: '\x1b[38;2;255;190;0m',
  error: '\x1b[38;2;255;96;96m',
  debug: '\x1b[38;2;150;150;165m',
  success: '\x1b[38;2;14;210;120m',
  number: '\x1b[38;2;70;150;255m',
  reset: '\x1b[0m',
}

const KEYWORD_COLORS = {
  INFO: COLOR.info,
  NOTICE: COLOR.info,
  WARN: COLOR.warn,
  WARNING: COLOR.warn,
  ERROR: COLOR.error,
  ERR: COLOR.error,
  FATAL: COLOR.error,
  CRITICAL: COLOR.error,
  PANIC: COLOR.error,
  FAIL: COLOR.error,
  FAILED: COLOR.error,
  DEBUG: COLOR.debug,
  TRACE: COLOR.debug,
  SUCCESS: COLOR.success,
  OK: COLOR.success,
  DONE: COLOR.success,
}

/** 时间戳保持默认颜色，避免日期中的数字被当成普通数字染蓝。 */
const TIMESTAMP_PATTERN = /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?\b|\b\d{2}:\d{2}:\d{2}(?:[.,]\d+)?\b/g
/** 关键字、IPv4 或普通数字；前后不能紧贴标识符字符，避免切到单词中间。 */
const TOKEN_PATTERN = /\b(INFO|NOTICE|WARN|WARNING|ERROR|ERR|FATAL|CRITICAL|PANIC|FAILED|FAIL|DEBUG|TRACE|SUCCESS|OK|DONE)\b|(?<![A-Za-z0-9_.:-])(?:\d{1,3}\.){3}\d{1,3}(?![A-Za-z0-9_.:])|(?<![A-Za-z0-9_.:-])\d+(?:\.\d+)?(?![A-Za-z0-9_])/gi

function colorizeSegment(segment) {
  let out = ''
  let last = 0
  TOKEN_PATTERN.lastIndex = 0
  let match
  while ((match = TOKEN_PATTERN.exec(segment)) !== null) {
    const token = match[0]
    const color = /^[A-Za-z]+$/.test(token) ? KEYWORD_COLORS[token.toUpperCase()] : COLOR.number
    if (!color) continue
    out += segment.slice(last, match.index) + color + token + COLOR.reset
    last = match.index + token.length
  }
  return out + segment.slice(last)
}

/**
 * 给一段纯文本日志着色；含 ESC 的文本（已带颜色的提示符/程序输出）原样返回。
 * @param {string} text
 * @returns {string}
 */
export function highlightPlainText(text) {
  if (typeof text !== 'string' || text.length === 0) return text
  if (text.includes('\x1b')) return text
  let out = ''
  let last = 0
  TIMESTAMP_PATTERN.lastIndex = 0
  let match
  while ((match = TIMESTAMP_PATTERN.exec(text)) !== null) {
    out += colorizeSegment(text.slice(last, match.index))
    out += match[0]
    last = match.index + match[0].length
  }
  return out + colorizeSegment(text.slice(last))
}
