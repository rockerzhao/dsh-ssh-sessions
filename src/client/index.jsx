import * as React from 'react'
import { NS, zh, en, createTranslator } from './i18n.js'
import { SshSessionsPanel } from './SshSessionsPanel.jsx'
import { createAppStore } from './store.js'
import { IconServer } from './icons.jsx'

const PANEL_ID = 'ssh-sessions'
/** 排在“自动化任务”(10) 与“笔记”(30) 之间，保证入口直接可见。 */
const PANEL_ORDER = 20

function PanelIcon({ size }) {
  return <IconServer size={size || 18} />
}

export const inject = ['slots', 'locale']

export function apply(ctx) {
  const locale = ctx.locale
  const store = createAppStore(() => createTranslator(locale))

  ctx.effect(() => {
    if (!locale?.register) return () => {}
    try {
      return locale.register(NS, { zh, en })
    } catch (error) {
      console.warn('[ssh-sessions] locale registration failed', error)
      return () => {}
    }
  }, 'ssh-sessions: locale')

  ctx.effect(() => () => store.dispose(), 'ssh-sessions: store')

  ctx.effect(() => {
    try {
      return ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          {
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: PANEL_ORDER,
            label: () => createTranslator(locale)('entry.label'),
          },
          PanelIcon,
        ),
      )
    } catch (error) {
      console.warn('[ssh-sessions] sidebar entry registration failed', error)
      return () => {}
    }
  }, 'ssh-sessions: sidebar entry')

  ctx.effect(() => {
    try {
      return ctx.slots.inject('main', () =>
        ctx.slots.register(
          {
            name: 'main',
            key: PANEL_ID,
          },
          () => <SshSessionsPanel store={store} locale={locale} />,
        ),
      )
    } catch (error) {
      console.warn('[ssh-sessions] main panel registration failed', error)
      return () => {}
    }
  }, 'ssh-sessions: main panel')
}
