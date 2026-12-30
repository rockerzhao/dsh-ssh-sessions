import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { httpError } from './util.js'
import { applyDetachedWindowIcon } from './window-icon.js'

function browserCandidates() {
  const programFiles = process.env.ProgramFiles
  const programFiles86 = process.env['ProgramFiles(x86)']
  const localAppData = process.env.LOCALAPPDATA
  return [
    programFiles && path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    programFiles86 && path.join(programFiles86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    localAppData && path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    programFiles86 && path.join(programFiles86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    programFiles && path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean)
}

export function findBrowserExecutable() {
  for (const candidate of browserCandidates()) {
    try {
      if (existsSync(candidate)) return candidate
    } catch {}
  }
  return null
}

export function normalizeTabs(payload) {
  const tabs = Array.isArray(payload?.tabs) ? payload.tabs.slice(0, 60) : []
  return tabs
    .map((tab, index) => ({
      id: typeof tab?.id === 'string' && tab.id ? tab.id.slice(0, 120) : `tab-${index}`,
      sessionId: typeof tab?.sessionId === 'string' ? tab.sessionId.slice(0, 120) : null,
      title: typeof tab?.title === 'string' && tab.title ? tab.title.slice(0, 200) : 'SSH',
      subtitle: typeof tab?.subtitle === 'string' ? tab.subtitle.slice(0, 300) : '',
      connectionId: typeof tab?.connectionId === 'string' ? tab.connectionId.slice(0, 120) : '',
      // 只有显式标记为断开/失败才算关闭；快照未带 status 时按 connectionId 判断，
      // 否则独立窗口会在连接仍然存活时误显示“连接已断开”。
      status: tab?.status === 'closed' || tab?.status === 'error'
        ? 'closed'
        : (tab?.status === 'connected' || tab?.connectionId ? 'connected' : 'closed'),
      initialDir: typeof tab?.initialDir === 'string' ? tab.initialDir.slice(0, 500) : '',
      filePanelOpen: Boolean(tab?.filePanelOpen),
      filesPath: typeof tab?.filesPath === 'string' ? tab.filesPath.slice(0, 1000) : '',
    }))
}

export function normalizeSnapshot(payload) {
  const tabs = normalizeTabs(payload)
  const activeTabId = tabs.some((tab) => tab.id === payload?.activeTabId) ? payload.activeTabId : tabs[0]?.id ?? null
  const rawFont = Number(payload?.fontSize)
  const fontSize = Number.isFinite(rawFont) ? Math.min(24, Math.max(10, Math.round(rawFont))) : 13
  return { tabs, activeTabId, fontSize }
}

/** 只接受安全的 CSS 自定义属性名与短字符串值，避免把任意文本注入独立窗口样式。 */
function normalizeTheme(input) {
  if (!input || typeof input !== 'object' || !input.tokens || typeof input.tokens !== 'object') return null
  const tokens = {}
  let count = 0
  for (const [name, value] of Object.entries(input.tokens)) {
    if (count >= 120) break
    if (!/^--[a-z0-9-]+$/i.test(name)) continue
    if (typeof value !== 'string' || !value || value.length > 400 || /[{};]/.test(value)) continue
    tokens[name] = value
    count += 1
  }
  return { tokens, colorScheme: input.colorScheme === 'light' ? 'light' : 'dark' }
}

/**
 * 把整个 SSH 工作台（会话侧栏 + 全部标签 + 终端/SFTP）交给一个独立的
 * Chrome/Edge 应用窗口。Host 持有一次性 token 与标签快照：
 * - 独立窗口通过同步接口不断回写最新的标签、文件面板与字体状态；
 * - 点「还原到 DSH」或关闭窗口后状态变为 restored，DSH 面板轮询到后读取快照并重新附着同一批 SSH 连接。
 */
export class DetachManager {
  constructor() {
    this.session = null
  }

  isActive() {
    return this.session?.state === 'active'
  }

  validToken(token) {
    return Boolean(token && this.session && this.session.state === 'active' && this.session.token === token)
  }

  status() {
    return { active: this.isActive() }
  }

  sessionPayload(token) {
    if (!this.validToken(token)) return null
    const { tabs, activeTabId, fontSize, theme } = this.session
    return { tabs, activeTabId, fontSize, theme }
  }

  sync(token, payload) {
    if (!this.validToken(token)) return { ok: false }
    const snapshot = normalizeSnapshot(payload)
    this.session.tabs = snapshot.tabs
    this.session.activeTabId = snapshot.activeTabId
    this.session.fontSize = snapshot.fontSize
    return { ok: true }
  }

  /** DSH 面板在分离窗口结束后取回最终快照（标签、当前标签、文件面板与字体）。 */
  result() {
    if (!this.session || this.session.state === 'active') return null
    const { tabs, activeTabId, fontSize } = this.session
    return { tabs, activeTabId, fontSize }
  }

  open(payload, originInput) {
    const executable = findBrowserExecutable()
    if (!executable) throw httpError(400, '未找到 Chrome 或 Edge 浏览器，无法打开独立窗口')
    const origin = String(originInput || '').replace(/\/+$/, '')
    if (!/^https?:\/\//.test(origin)) throw httpError(400, '当前 DSH 地址不支持打开独立窗口')

    const snapshot = normalizeSnapshot(payload)
    this.restore()
    const token = randomBytes(24).toString('hex')
    const session = {
      token,
      tabs: snapshot.tabs,
      activeTabId: snapshot.activeTabId,
      fontSize: snapshot.fontSize,
      theme: normalizeTheme(payload.theme),
      state: 'active',
      child: null,
      createdAt: Date.now(),
    }
    this.session = session

    // 每次分离用独立的临时浏览器配置目录：避免 Chrome 把新窗口并入已有进程后
    // 启动进程立刻退出，被误判成“窗口已关闭”，也绝不接触用户自己的 Chrome 配置。
    const profileDir = path.join(os.tmpdir(), `dsh-ssh-detach-browser-${token.slice(0, 10)}`)
    try {
      mkdirSync(profileDir, { recursive: true })
    } catch {}
    const url = `${origin}/api/dsh-ssh-sessions/detach-page?token=${encodeURIComponent(token)}`
    const args = [
      `--app=${url}`,
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-sync',
      '--disable-extensions',
      '--disable-background-mode',
      '--window-size=1320,880',
    ]
    let child
    try {
      child = spawn(executable, args, { stdio: 'ignore', detached: false })
    } catch (error) {
      this.session = null
      throw httpError(400, `无法启动独立窗口：${error?.message || String(error)}`)
    }
    session.child = child
    session.iconTimer = watchWindowIcon(child.pid)
    const onGone = () => {
      if (this.session === session && session.state === 'active') {
        session.state = 'restored'
        session.child = null
        stopWindowIcon(session)
      }
    }
    child.on('exit', onGone)
    child.on('error', onGone)
    return { token }
  }

  restore() {
    const session = this.session
    if (!session) return { ok: true }
    session.state = 'restored'
    const child = session.child
    session.child = null
    stopWindowIcon(session)
    if (child?.pid) {
      if (process.platform === 'win32') {
        try {
          spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
        } catch {}
      }
      try {
        child.kill()
      } catch {}
    }
    return { ok: true }
  }

  restoreByToken(token) {
    if (!this.validToken(token)) return { ok: false }
    this.restore()
    return { ok: true }
  }

  dispose() {
    this.restore()
    this.session = null
  }
}

/** 窗口出现后立即换成清晰图标，之后周期性复核（Chrome 加载 favicon 后可能覆盖）。 */
function watchWindowIcon(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null
  let found = false
  let misses = 0
  const timer = setInterval(() => {
    let ok = false
    try {
      ok = applyDetachedWindowIcon(pid)
    } catch {}
    if (ok) {
      found = true
      misses = 0
      return
    }
    misses += 1
    // 窗口一直没出现（非 Windows、浏览器异常）或出现后又消失（用户关闭窗口）就停止复核。
    if ((found && misses >= 8) || (!found && misses >= 40)) stopInterval(timer)
  }, 800)
  timer.unref?.()
  return timer
}

function stopInterval(timer) {
  if (timer) clearInterval(timer)
}

function stopWindowIcon(session) {
  stopInterval(session.iconTimer)
  session.iconTimer = null
}
