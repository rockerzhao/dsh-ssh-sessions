import * as React from 'react'
import { getTerminalSession } from './terminals.js'
import { IconAlert, IconClose, IconEdit } from './icons.jsx'

/**
 * 终端的 React 外壳：真正的 xterm 实例、DOM 与 WebSocket 由 terminals.js 常驻持有。
 * 这里只负责把常驻 DOM 挂到当前容器、通知尺寸/主题/字体变化，以及渲染状态覆盖层。
 */
export function TerminalPane({ tab, active, store, t, fontSize, highlight, onEditSession }) {
  const mountRef = React.useRef(null)
  const [themeTick, setThemeTick] = React.useState(0)
  const callbacksRef = React.useRef({ store, t })
  callbacksRef.current = { store, t }

  React.useEffect(() => {
    const observer = new MutationObserver(() => setThemeTick((value) => value + 1))
    const options = { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] }
    observer.observe(document.documentElement, options)
    if (document.body) observer.observe(document.body, options)
    return () => observer.disconnect()
  }, [])

  React.useEffect(() => {
    const session = getTerminalSession(tab.id, fontSize, highlight)
    session.setCallbacks(callbacksRef.current)
  }, [tab.id, store, t, fontSize, highlight])

  React.useEffect(() => {
    const mount = mountRef.current
    if (!mount) return undefined
    const session = getTerminalSession(tab.id, fontSize, highlight)
    session.attach(mount)
    return () => session.detach(mount)
  }, [tab.id])

  React.useEffect(() => {
    const session = getTerminalSession(tab.id, fontSize, highlight)
    if (!tab.connectionId) {
      session.closeSocket()
      return
    }
    session.connect(tab.connectionId)
  }, [tab.connectionId, tab.id])

  React.useEffect(() => {
    getTerminalSession(tab.id, fontSize, highlight).setFontSize(fontSize)
  }, [tab.id, fontSize, highlight])

  React.useEffect(() => {
    getTerminalSession(tab.id, fontSize, highlight).setHighlight(highlight)
  }, [tab.id, highlight, fontSize])

  React.useEffect(() => {
    getTerminalSession(tab.id, fontSize, highlight).refreshTheme()
  }, [themeTick, tab.id, fontSize, highlight])

  React.useEffect(() => {
    if (!active) return undefined
    const frame = window.requestAnimationFrame(() => getTerminalSession(tab.id, fontSize, highlight).refit())
    return () => window.cancelAnimationFrame(frame)
  }, [active, tab.filePanelOpen, tab.id])

  React.useEffect(() => {
    if (!active || tab.status !== 'connected') return undefined
    // 连接建立或切回标签后让终端直接接收键盘输入，用户不必先点一下屏幕。
    const frame = window.requestAnimationFrame(() => getTerminalSession(tab.id, fontSize, highlight).focus())
    return () => window.cancelAnimationFrame(frame)
  }, [active, tab.status, tab.id])

  const retry = () => {
    getTerminalSession(tab.id, fontSize, highlight).reset()
    store.retryTab(tab.id)
  }

  return (
    <div className="ssh-term-shell">
      <div ref={mountRef} className="ssh-term-mount" />
      {tab.status === 'connecting' ? (
        <div className="ssh-term-overlay">
          <div className="ssh-term-card" role="status">
            <div className="ssh-term-card-title"><span className="ssh-spinner" />{t('status.connecting')}</div>
            <div className="ssh-term-card-detail">{tab.subtitle}</div>
          </div>
        </div>
      ) : null}
      {tab.status === 'error' || tab.status === 'closed' ? (
        <div className="ssh-term-overlay">
          <div className="ssh-term-card" role="alert">
            <div className="ssh-term-card-title">
              <IconAlert size={16} />
              {tab.status === 'error' ? t('status.error') : t('status.closed')}
            </div>
            {tab.error ? <div className="ssh-term-card-detail">{tab.error}</div> : null}
            <div className="ssh-term-card-actions">
              <button type="button" className="ssh-btn ssh-btn-primary" onClick={retry}>
                {t('action.retry')}
              </button>
              {onEditSession && tab.sessionId ? (
                <button type="button" className="ssh-btn" onClick={() => onEditSession(tab.sessionId)}>
                  <IconEdit size={13} />{t('action.editSession')}
                </button>
              ) : null}
              <button type="button" className="ssh-btn" onClick={() => store.closeTab(tab.id)}>
                <IconClose size={13} />{t('action.closeTab')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {tab.status === 'connected' ? <span className="ssh-sr-only">{t('entry.label')}: {tab.title}</span> : null}
    </div>
  )
}
