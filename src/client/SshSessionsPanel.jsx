import * as React from 'react'
import { useTranslator } from './i18n.js'
import { SessionSidebar } from './SessionSidebar.jsx'
import { ConfirmDeleteDialog, ConfirmDeleteFolderDialog, SessionDialog } from './Dialogs.jsx'
import { SftpPanel } from './SftpPanel.jsx'
import { TerminalPane } from './TerminalPane.jsx'
import { IconClose, IconDetach, IconFolder, IconMore, IconPlus, IconTerminal } from './icons.jsx'
import { CSS } from './styles.js'
import xtermCss from '@xterm/xterm/css/xterm.css'

function TabMenu({ menu, tabs, store, t, onClose, allowDuplicate = true }) {
  React.useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  if (!menu) return null
  const target = tabs.find((tab) => tab.id === menu.tabId)
  if (!target) return null
  const left = Math.max(8, Math.min(menu.x, window.innerWidth - 190))
  const top = Math.max(8, Math.min(menu.y, window.innerHeight - 180))
  const run = (action) => {
    action()
    onClose()
  }
  return (
    <>
      <div className="ssh-menu-backdrop" onMouseDown={onClose} onContextMenu={(event) => { event.preventDefault(); onClose() }} />
      <div className="ssh-tab-menu" role="menu" aria-label={t('tab.menu')} style={{ left, top }}>
        {allowDuplicate ? (
          <>
            <button type="button" role="menuitem" className="ssh-menu-item" onClick={() => run(() => store.duplicateTab(target.id))}>
              {t('tab.duplicate')}
            </button>
            <div className="ssh-menu-sep" />
          </>
        ) : null}
        <button type="button" role="menuitem" className="ssh-menu-item" onClick={() => run(() => store.closeTab(target.id))}>
          {t('tab.closeCurrent')}
        </button>
        <button
          type="button"
          role="menuitem"
          className="ssh-menu-item"
          disabled={tabs.length <= 1}
          onClick={() => run(() => store.closeOtherTabs(target.id))}
        >
          {t('tab.closeOthers')}
        </button>
        <button type="button" role="menuitem" className="ssh-menu-item" onClick={() => run(() => store.closeAllTabs())}>
          {t('tab.closeAll')}
        </button>
      </div>
    </>
  )
}

function FontMenu({ anchor, fontSize, store, t, onClose }) {
  React.useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <>
      <div className="ssh-menu-backdrop" onMouseDown={onClose} />
      <div
        className="ssh-font-menu"
        role="dialog"
        aria-label={t('font.title')}
        style={{ top: anchor.top, right: anchor.right }}
      >
        <div className="ssh-font-title">
          <span>{t('font.title')}</span>
          <span className="ssh-font-value">{fontSize}px</span>
        </div>
        <div className="ssh-font-controls">
          <button
            type="button"
            className="ssh-btn ssh-btn-sm ssh-font-step"
            title={t('font.decrease')}
            aria-label={t('font.decrease')}
            disabled={fontSize <= 10}
            onClick={() => store.setFontSize(fontSize - 1)}
          >
            −
          </button>
          <span className="ssh-font-current" aria-live="polite">{fontSize}px</span>
          <button
            type="button"
            className="ssh-btn ssh-btn-sm ssh-font-step"
            title={t('font.increase')}
            aria-label={t('font.increase')}
            disabled={fontSize >= 24}
            onClick={() => store.setFontSize(fontSize + 1)}
          >
            +
          </button>
        </div>
        <button type="button" className="ssh-link-btn" onClick={() => store.setFontSize(13)}>
          {t('font.reset')}
        </button>
      </div>
    </>
  )
}

function TabBar({ tabs, activeTabId, store, t, onNew, onTabMenu, onOpenFont, fontOpen, onDetach, onRestore, canDetach = false, allowNew = true, highlight = true }) {
  const tabRefs = React.useRef({})
  const activeTab = tabs.find((tab) => tab.id === activeTabId) || null

  const onKeyDown = (event, index) => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      store.setActiveTab(tabs[index].id)
      return
    }
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    let nextIndex = index
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') nextIndex = 0
    else nextIndex = tabs.length - 1
    const nextId = tabs[nextIndex].id
    store.setActiveTab(nextId)
    window.requestAnimationFrame(() => tabRefs.current[nextId]?.focus())
  }

  return (
    <div className="ssh-tabbar" role="tablist" aria-label={t('workspace.title')}>
      <div className="ssh-tabs-scroll">
        {tabs.length === 0 ? <span className="ssh-tabs-empty-label">{t('workspace.title')}</span> : null}
        {tabs.map((tab, index) => {
          const isActive = tab.id === activeTabId
          return (
            <div
              key={tab.id}
              ref={(element) => {
                tabRefs.current[tab.id] = element
              }}
              className={`ssh-tab${isActive ? ' is-active' : ''}`}
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              title={tab.subtitle}
              onClick={() => store.setActiveTab(tab.id)}
              onContextMenu={(event) => {
                event.preventDefault()
                onTabMenu(tab.id, event.clientX, event.clientY)
              }}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  event.preventDefault()
                  store.closeTab(tab.id)
                }
              }}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <span className={`ssh-status-dot is-${tab.status}`} aria-hidden="true" />
              <span className="ssh-tab-title">{tab.title}</span>
              <button
                type="button"
                className="ssh-tab-close"
                title={t('tab.close')}
                aria-label={`${t('tab.close')} ${tab.title}`}
                onClick={(event) => {
                  event.stopPropagation()
                  store.closeTab(tab.id)
                }}
              >
                <IconClose size={12} />
              </button>
            </div>
          )
        })}
      </div>
      <div className="ssh-tabbar-actions">
        {activeTab ? (
          <>
            <button
              type="button"
              className={`ssh-btn ssh-btn-sm ssh-sftp-toggle${activeTab.filePanelOpen ? ' is-on' : ''}`}
              title={t('tab.files')}
              aria-label={t('tab.files')}
              aria-pressed={activeTab.filePanelOpen}
              onClick={() => store.toggleFiles(activeTab.id)}
            >
              <IconFolder size={14} />
              SFTP
            </button>
            <button
              type="button"
              className={`ssh-btn ssh-btn-sm ssh-sftp-toggle ssh-highlight-toggle${highlight ? ' is-on' : ''}`}
              title={t('highlight.buttonTitle')}
              aria-label={t('highlight.buttonTitle')}
              aria-pressed={highlight}
              onClick={() => store.setHighlight(!highlight)}
            >
              {t('highlight.button')}
            </button>
            <button
              type="button"
              className={`ssh-icon-btn ssh-icon-btn-sm ssh-font-btn${fontOpen ? ' is-on' : ''}`}
              title={t('font.button')}
              aria-label={t('font.title')}
              aria-expanded={fontOpen}
              onClick={(event) => onOpenFont(event.currentTarget.getBoundingClientRect())}
            >
              Aa
            </button>
            <button
              type="button"
              className="ssh-icon-btn ssh-icon-btn-sm"
              title={t('tab.menu')}
              aria-label={t('tab.menu')}
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect()
                onTabMenu(activeTab.id, rect.right - 170, rect.bottom + 4)
              }}
            >
              <IconMore size={15} />
            </button>
          </>
        ) : null}
        {onDetach ? (
          <button
            type="button"
            className="ssh-btn ssh-btn-sm ssh-sftp-toggle ssh-restore-toggle"
            title={canDetach ? t('detach.buttonTitle') : t('detach.notReady')}
            aria-label={t('detach.buttonTitle')}
            disabled={!canDetach}
            onClick={onDetach}
          >
            <IconDetach size={14} />
            {t('detach.button')}
          </button>
        ) : null}
        {onRestore ? (
          <button
            type="button"
            className="ssh-btn ssh-btn-sm ssh-sftp-toggle ssh-restore-toggle"
            title={t('detach.restore')}
            aria-label={t('detach.restore')}
            onClick={onRestore}
          >
            <IconDetach size={14} />
            {t('detach.restore')}
          </button>
        ) : null}
        {allowNew ? (
          <button type="button" className="ssh-icon-btn ssh-icon-btn-sm" title={t('tab.new')} aria-label={t('tab.new')} onClick={onNew}>
            <IconPlus size={15} />
          </button>
        ) : null}
      </div>
    </div>
  )
}

/**
 * SSH 工作区。`detached` 为真时作为独立窗口的根组件渲染（完整会话侧栏 + 标签栏，
 * 标签栏操作区提供「还原到 DSH」按钮）；为假时嵌入 DSH 主面板。
 */
export function SshSessionsPanel({ store, locale, detached = false, onRestore }) {
  const state = React.useSyncExternalStore(store.subscribe, store.getState, store.getState)
  const t = useTranslator(locale)
  const [dialog, setDialog] = React.useState(null)
  const [deleteTarget, setDeleteTarget] = React.useState(null)
  const [folderDeleteTarget, setFolderDeleteTarget] = React.useState(null)
  const [tabMenu, setTabMenu] = React.useState(null)
  const [fontMenu, setFontMenu] = React.useState(null)

  React.useEffect(() => {
    store.ensureLoaded()
  }, [store, detached])

  const { tabs, activeTabId, toast } = state
  const detachedActive = !detached && Boolean(state.detached?.active)

  const handleSave = async (form, connectAfter) => {
    await store.saveSession(form, connectAfter)
    setDialog(null)
  }

  const editSessionFromTab = (sessionId) => {
    const session = state.sessions.find((item) => item.id === sessionId)
    if (session) setDialog({ mode: 'edit', session })
  }

  return (
    <div className={`ssh-root${detached ? ' ssh-root-detached' : ''}`}>
      <SessionSidebar
        state={state}
        t={t}
        onNew={() => setDialog({ mode: 'new' })}
        onConnect={(session) => store.openTab(session)}
        onEdit={(session) => setDialog({ mode: 'edit', session })}
        onDelete={(session) => setDeleteTarget(session)}
        onRetryLoad={() => store.refreshSessions()}
        onCreateFolder={(name, parentId) => store.createFolder(name, parentId)}
        onNewInFolder={(folderId) => setDialog({ mode: 'new', defaultFolderId: folderId })}
        onMoveItem={(kind, id, targetFolderId) => store.moveItem(kind, id, targetFolderId)}
        onDeleteFolder={(folder) => setFolderDeleteTarget(folder)}
      />

      <div className="ssh-workspace">
        {!detachedActive ? (
          <TabBar
            tabs={tabs}
            activeTabId={activeTabId}
            store={store}
            t={t}
            allowNew
            onNew={() => setDialog({ mode: 'new' })}
            onDetach={detached ? null : () => store.detachWorkspace()}
            onRestore={detached ? () => onRestore?.() : null}
            canDetach={tabs.every((tab) => tab.status !== 'connecting')}
            highlight={state.highlight}
            onTabMenu={(tabId, x, y) => {
              setFontMenu(null)
              setTabMenu({ tabId, x, y })
            }}
            onOpenFont={(rect) => {
              setTabMenu(null)
              setFontMenu((previous) => (previous ? null : { top: rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right) }))
            }}
            fontOpen={!!fontMenu}
          />
        ) : null}

        <div className="ssh-workspace-body">
          {detachedActive ? (
            <div className="ssh-empty">
              <div className="ssh-empty-art">
                <IconTerminal size={30} />
              </div>
              <h2>{t('detach.title')}</h2>
              <p>{t('detach.hint')}</p>
              <button type="button" className="ssh-btn ssh-btn-primary" onClick={() => store.restoreDetached()}>
                {t('detach.restoreHere')}
              </button>
            </div>
          ) : null}

          {!detachedActive && tabs.length === 0 ? (
            <div className="ssh-empty">
              <div className="ssh-empty-art">
                <IconTerminal size={30} />
              </div>
              <h2>{t('workspace.title')}</h2>
              <p>{t('workspace.hint')}</p>
              <button type="button" className="ssh-btn ssh-btn-primary" onClick={() => setDialog({ mode: 'new' })}>
                <IconPlus size={14} />
                {t('workspace.new')}
              </button>
            </div>
          ) : null}

          {!detachedActive
            ? tabs.map((tab) => (
                <div key={tab.id} className="ssh-tab-body" style={{ display: tab.id === activeTabId ? 'flex' : 'none' }}>
                  <SftpPanel
                    tab={tab}
                    t={t}
                    store={store}
                    hidden={!tab.filePanelOpen}
                    active={tab.id === activeTabId}
                  />
                  <TerminalPane
                    tab={tab}
                    active={tab.id === activeTabId}
                    store={store}
                    t={t}
                    fontSize={state.fontSize}
                    highlight={state.highlight}
                    onEditSession={editSessionFromTab}
                  />
                </div>
              ))
            : null}
        </div>
      </div>

      {dialog ? (
        <SessionDialog
          mode={dialog.mode}
          session={dialog.session}
          t={t}
          credentialsAvailable={state.credentialsAvailable}
          folders={state.folders}
          defaultFolderId={dialog.defaultFolderId}
          onCancel={() => setDialog(null)}
          onSubmit={handleSave}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDeleteDialog
          target={deleteTarget}
          t={t}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={async () => {
            const name = deleteTarget.name
            await store.deleteSession(deleteTarget)
            setDeleteTarget(null)
            store.showToast('success', t('toast.deleted', { name }))
          }}
        />
      ) : null}

      {folderDeleteTarget ? (
        <ConfirmDeleteFolderDialog
          folder={folderDeleteTarget}
          t={t}
          onCancel={() => setFolderDeleteTarget(null)}
          onConfirm={async () => {
            const name = folderDeleteTarget.name
            await store.deleteFolder(folderDeleteTarget.id)
            setFolderDeleteTarget(null)
            store.showToast('success', t('toast.folderDeleted', { name }))
          }}
        />
      ) : null}

      {tabMenu ? (
        <TabMenu
          menu={tabMenu}
          tabs={tabs}
          store={store}
          t={t}
          allowDuplicate
          onClose={() => setTabMenu(null)}
        />
      ) : null}
      {fontMenu ? <FontMenu anchor={fontMenu} fontSize={state.fontSize} store={store} t={t} onClose={() => setFontMenu(null)} /> : null}

      {toast ? (
        <div className={`ssh-toast ssh-toast-${toast.kind}`} role="status">
          {toast.text}
        </div>
      ) : null}

      <style>{`${xtermCss}\n${CSS}`}</style>
    </div>
  )
}
