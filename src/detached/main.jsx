import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { api, configureApi } from '../client/api.js'
import { createAppStore } from '../client/store.js'
import { createTranslator } from '../client/i18n.js'
import { SshSessionsPanel } from '../client/SshSessionsPanel.jsx'

const token = new URLSearchParams(window.location.search).get('token') || ''
configureApi({ base: '/api/dsh-ssh-sessions/d', token, wsBase: window.location.origin })

const root = createRoot(document.getElementById('root'))
const store = createAppStore(() => createTranslator(undefined))

const restore = async () => {
  try {
    await fetch(`/api/dsh-ssh-sessions/d/detach/restore?token=${encodeURIComponent(token)}`, { method: 'POST' })
  } catch {}
  window.close()
}

// 用户点窗口右上角关闭时，用 beacon 通知 Host 把工作区还给 DSH。
window.addEventListener('pagehide', () => {
  try {
    navigator.sendBeacon(`/api/dsh-ssh-sessions/d/detach/restore?token=${encodeURIComponent(token)}`)
  } catch {}
})

async function boot() {
  try {
    const data = await api.detachSession()
    applyTheme(data?.theme)
    store.hydrateDetached(data)
    root.render(<SshSessionsPanel store={store} locale={undefined} detached onRestore={restore} />)
  } catch (error) {
    root.render(
      <div style={{ padding: 24, color: '#e6e8ef', fontFamily: 'system-ui, sans-serif' }}>
        无法加载独立 SSH 窗口：{String(error?.message || error)}
      </div>,
    )
  }
}

/** 套用 DSH 传入的主题 token，让独立窗口的侧栏、按钮、图标与 DSH 宿主一致。 */
function applyTheme(theme) {
  if (!theme || typeof theme !== 'object') return
  const root = document.documentElement
  for (const [name, value] of Object.entries(theme.tokens || {})) {
    if (typeof value === 'string' && value) root.style.setProperty(name, value)
  }
  if (theme.colorScheme === 'light' || theme.colorScheme === 'dark') root.style.colorScheme = theme.colorScheme
}

boot()
