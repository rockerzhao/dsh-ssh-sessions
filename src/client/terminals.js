import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { api } from './api.js'
import { highlightPlainText } from './highlight.js'

const sessions = new Map()

/** 解析 #rgb / #rrggbb / #rrggbbaa 或 rgb() / rgba()，用于判断终端背景的深浅。 */
function parseColor(value) {
  const input = String(value || '').trim().toLowerCase()
  const hex = /^#([0-9a-f]{3,8})$/.exec(input)?.[1]
  if (hex) {
    const full = hex.length <= 4 ? hex.replace(/./g, (c) => c + c) : hex
    if (full.length !== 6 && full.length !== 8) return null
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
    }
  }
  const rgb = /^rgba?\(([^)]+)\)$/.exec(input)?.[1]
  if (!rgb) return null
  const parts = rgb.split(/[\s,/]+/).filter(Boolean).map(Number)
  if (parts.length < 3 || parts.slice(0, 3).some((n) => !Number.isFinite(n))) return null
  return { r: parts[0], g: parts[1], b: parts[2] }
}

/**
 * 选中高亮：DSH 的 layer-2 与终端背景几乎同色，选中后只差几个灰阶，很难看出来。
 * 深色终端照 MobaXterm 的做法反色显示（浅底深字），浅色终端用蓝底白字；
 * 失焦后的选中态也保留明显的底色块，点一下别处仍然能看清选中了什么。
 */
function selectionTheme(background, foreground) {
  const color = parseColor(background)
  const luminance = color ? 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b : 0
  if (luminance < 140) {
    return {
      selectionBackground: '#e6ecf5',
      selectionForeground: '#101318',
      selectionInactiveBackground: '#9aa4b4',
    }
  }
  return {
    selectionBackground: '#2f6fe0',
    selectionForeground: '#ffffff',
    selectionInactiveBackground: '#5b86cc',
  }
}

function readTheme(host) {
  const fallback = { background: '#14161b', foreground: '#e6e8ef', cursor: '#6aa9ff' }
  const ansi = {
    black: '#2e3436',
    red: '#ef2929',
    green: '#8ae234',
    yellow: '#fce94f',
    blue: '#729fcf',
    magenta: '#ad7fa8',
    cyan: '#34e2e2',
    white: '#eeeeec',
    brightBlack: '#8a919c',
    brightRed: '#ff5f5f',
    brightGreen: '#b6f76d',
    brightYellow: '#fff36b',
    brightBlue: '#93c5ff',
    brightMagenta: '#e0a3ff',
    brightCyan: '#7af7f7',
    brightWhite: '#ffffff',
  }
  if (!host || typeof window === 'undefined') {
    return { ...fallback, ...ansi, ...selectionTheme(fallback.background, fallback.foreground) }
  }
  const style = window.getComputedStyle(host)
  const pick = (name, value) => style.getPropertyValue(name).trim() || value
  const background = pick('--dsw-alias-bg-base', fallback.background)
  const foreground = pick('--dsw-alias-label-primary', fallback.foreground)
  const selection = selectionTheme(background, foreground)
  return {
    ...ansi,
    background,
    foreground,
    cursor: pick('--ssh-accent', fallback.cursor),
    cursorAccent: background,
    ...selection,
  }
}

/**
 * 每个标签一个常驻的 xterm 实例与 WebSocket：
 * DSH 主面板切走时 React 只卸载外壳，终端 DOM 留在内存里继续接收输出，
 * 再次进入面板直接挂回原 DOM，无需重建终端或重放历史，切换瞬间完成。
 */
class TerminalSession {
  constructor(tabId, fontSize, highlight) {
    this.tabId = tabId
    this.fontSize = fontSize
    this.highlight = highlight
    this.terminal = null
    this.fitAddon = null
    this.screenHost = null
    this.terminalOpened = false
    this.mount = null
    this.observer = null
    this.dataDisposable = null
    this.ws = null
    this.connectionId = null
    this.callbacks = { store: null, t: null }
    this.handleData = (data) => {
      this.sendInput(data)
    }
    // MobaXterm 风格：松开鼠标选中即复制；终端内右键从剪贴板粘贴。
    this.handleMouseUp = () => {
      window.setTimeout(() => {
        try {
          const selection = this.terminal?.hasSelection() ? this.terminal.getSelection() : ''
          if (selection) navigator.clipboard?.writeText?.(selection).catch(() => {})
        } catch {}
      }, 0)
    }
    this.handleContextMenu = (event) => {
      event.preventDefault()
      this.pasteFromClipboard()
    }
  }

  sendInput(data) {
    const ws = this.ws
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'input', data }))
  }

  async pasteFromClipboard() {
    try {
      const text = await navigator.clipboard?.readText?.()
      if (text) this.sendInput(text)
    } catch {}
  }

  ensureTerminal() {
    if (this.terminal) return
    this.screenHost = document.createElement('div')
    this.screenHost.className = 'ssh-term-screen'
    const terminal = new Terminal({
      fontFamily: "'Cascadia Mono', 'JetBrains Mono', Consolas, 'Courier New', monospace",
      fontSize: this.fontSize,
      lineHeight: 1.2,
      cursorBlink: true,
      scrollback: 5000,
      theme: readTheme(this.mount),
    })
    const fitAddon = new FitAddon()
    terminal.loadAddon(fitAddon)
    this.terminal = terminal
    this.fitAddon = fitAddon
  }

  setCallbacks(callbacks) {
    this.callbacks = callbacks
  }

  attach(mount) {
    if (this.mount === mount && this.screenHost?.parentElement === mount) {
      this.refit()
      return
    }
    if (this.screenHost?.parentElement) this.screenHost.parentElement.removeChild(this.screenHost)
    this.mount = mount
    this.ensureTerminal()
    mount.appendChild(this.screenHost)
    if (!this.terminalOpened) {
      this.terminal.open(this.screenHost)
      this.terminalOpened = true
      this.dataDisposable = this.terminal.onData(this.handleData)
      this.screenHost.addEventListener('mouseup', this.handleMouseUp)
      this.screenHost.addEventListener('contextmenu', this.handleContextMenu)
    } else {
      this.terminal.options.theme = readTheme(mount)
    }
    this.terminal.options.fontSize = this.fontSize
    if (!this.observer) this.observer = new ResizeObserver(() => window.requestAnimationFrame(() => this.refit()))
    else this.observer.disconnect()
    this.observer.observe(mount)
    window.requestAnimationFrame(() => this.refit())
  }

  /** 面板切走时只摘掉 DOM，不关闭 WebSocket、不销毁终端。 */
  detach(mount) {
    if (this.mount !== mount) return
    this.observer?.disconnect()
    if (this.screenHost?.parentElement === mount) mount.removeChild(this.screenHost)
    this.mount = null
  }

  refit() {
    const terminal = this.terminal
    const mount = this.mount
    if (!terminal || !mount || !mount.isConnected) return
    const rect = mount.getBoundingClientRect()
    if (rect.width < 20 || rect.height < 20) return
    try {
      this.fitAddon.fit()
    } catch {}
    const ws = this.ws
    if (ws && ws.readyState === WebSocket.OPEN && terminal.cols > 0 && terminal.rows > 0) {
      ws.send(JSON.stringify({ type: 'resize', cols: terminal.cols, rows: terminal.rows }))
    }
  }

  connect(connectionId) {
    if (this.connectionId === connectionId && this.ws) return
    this.closeSocket()
    this.connectionId = connectionId
    const ws = new WebSocket(api.wsUrl(connectionId))
    this.ws = ws
    ws.onopen = () => this.refit()
    ws.onmessage = (event) => {
      let message
      try {
        message = JSON.parse(event.data)
      } catch {
        return
      }
      if (message.type === 'data') {
        // MobaXterm 风格的日志关键字高亮：只给不含 ANSI 的纯文本块上色。
        this.terminal?.write(this.highlight ? highlightPlainText(message.data) : message.data)
      } else if (message.type === 'ready') {
        this.refit()
      } else if (message.type === 'closed') {
        const { store, t } = this.callbacks
        store?.onTabStatus(this.tabId, 'closed', message.message || t?.('status.closed') || '连接已断开')
      }
    }
    ws.onclose = () => {
      if (this.ws !== ws) return
      this.ws = null
      const { store, t } = this.callbacks
      const current = store?.getState().tabs.find((tab) => tab.id === this.tabId)
      if (current && current.status === 'connected') {
        store.onTabStatus(this.tabId, 'closed', t?.('status.wsClosed') || '终端数据通道已断开')
      }
    }
    ws.onerror = () => {}
  }

  closeSocket() {
    const ws = this.ws
    this.ws = null
    if (!ws) return
    ws.onmessage = null
    ws.onclose = null
    ws.onopen = null
    try {
      ws.close()
    } catch {}
  }

  setFontSize(px) {
    if (this.fontSize === px) return
    this.fontSize = px
    if (this.terminal) {
      this.terminal.options.fontSize = px
      window.requestAnimationFrame(() => this.refit())
    }
  }

  setHighlight(enabled) {
    this.highlight = Boolean(enabled)
  }

  refreshTheme() {
    if (this.terminal && this.mount) this.terminal.options.theme = readTheme(this.mount)
  }

  focus() {
    this.terminal?.focus()
  }

  reset() {
    this.terminal?.reset()
  }

  dispose() {
    this.closeSocket()
    this.observer?.disconnect()
    this.observer = null
    this.dataDisposable?.dispose()
    this.dataDisposable = null
    try {
      this.terminal?.dispose()
    } catch {}
    this.terminal = null
    this.screenHost?.removeEventListener('mouseup', this.handleMouseUp)
    this.screenHost?.removeEventListener('contextmenu', this.handleContextMenu)
    if (this.screenHost?.parentElement) this.screenHost.parentElement.removeChild(this.screenHost)
    this.screenHost = null
    this.mount = null
  }
}

export function getTerminalSession(tabId, fontSize, highlight = true) {
  let session = sessions.get(tabId)
  if (!session) {
    session = new TerminalSession(tabId, fontSize, highlight)
    sessions.set(tabId, session)
  } else if (highlight !== undefined) {
    session.highlight = Boolean(highlight)
  }
  return session
}

export function disposeTerminalSession(tabId) {
  const session = sessions.get(tabId)
  if (!session) return
  sessions.delete(tabId)
  session.dispose()
}

export function disposeAllTerminalSessions() {
  for (const tabId of [...sessions.keys()]) disposeTerminalSession(tabId)
}
