import * as React from 'react'
import { buildFolderTree } from './folderTree.js'
import {
  IconAlert,
  IconChevronDown,
  IconChevronRight,
  IconEdit,
  IconFolder,
  IconFolderPlus,
  IconPlus,
  IconSearch,
  IconServer,
  IconTrash,
  IconClose,
} from './icons.jsx'

function SessionItem({ session, t, onConnect, onEdit, onDelete, onDragStart, onDragEnd, indent = 0 }) {
  return (
    <div
      className="ssh-session-item"
      role="button"
      tabIndex={0}
      draggable
      style={{ marginLeft: indent * 10 }}
      title={`${session.username}@${session.host}:${session.port}\n${t('sidebar.moveHint')}`}
      onDragStart={(event) => onDragStart(event, { kind: 'session', id: session.id })}
      onDragEnd={onDragEnd}
      onClick={() => onConnect(session)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onConnect(session)
        }
      }}
    >
      <span className="ssh-session-avatar"><IconServer size={15} /></span>
      <span className="ssh-session-text">
        <span className="ssh-session-name">{session.name}</span>
        <span className="ssh-session-sub">{session.username}@{session.host}:{session.port}</span>
      </span>
      <span className="ssh-session-actions">
        <button
          type="button"
          className="ssh-icon-btn ssh-icon-btn-sm"
          title={t('action.editSession')}
          aria-label={`${t('action.editSession')} ${session.name}`}
          onClick={(event) => {
            event.stopPropagation()
            onEdit(session)
          }}
        >
          <IconEdit size={14} />
        </button>
        <button
          type="button"
          className="ssh-icon-btn ssh-icon-btn-sm"
          title={t('action.delete')}
          aria-label={`${t('action.delete')} ${session.name}`}
          onClick={(event) => {
            event.stopPropagation()
            onDelete(session)
          }}
        >
          <IconTrash size={14} />
        </button>
      </span>
    </div>
  )
}

/**
 * 会话侧栏：搜索、可嵌套目录树、新建目录/会话，以及把目录或会话拖到目录（或根）里。
 */
export function SessionSidebar({ state, t, onNew, onConnect, onEdit, onDelete, onRetryLoad, onCreateFolder, onNewInFolder, onMoveItem, onDeleteFolder }) {
  const { sessions, folders: storedFolders, loading, loadError, credentialsAvailable } = state
  const [query, setQuery] = React.useState('')
  // undefined = 未在新建；null = 在根目录新建；字符串 = 在该目录下新建子目录
  const [creatingParent, setCreatingParent] = React.useState(undefined)
  const [folderName, setFolderName] = React.useState('')
  const [folderError, setFolderError] = React.useState('')
  const [busyFolder, setBusyFolder] = React.useState(false)
  const [collapsed, setCollapsed] = React.useState(() => new Set())
  const [dragItem, setDragItem] = React.useState(null)
  const [dragOverKey, setDragOverKey] = React.useState(null)
  const [treeError, setTreeError] = React.useState('')

  const folders = React.useMemo(() => (Array.isArray(storedFolders) ? storedFolders : []), [storedFolders])
  const tree = React.useMemo(() => buildFolderTree(folders), [folders])
  const folderNames = React.useMemo(() => new Map(folders.map((folder) => [folder.id, folder.name])), [folders])
  const sessionsByFolder = React.useMemo(() => {
    const map = new Map()
    map.set(null, [])
    for (const folder of folders) map.set(folder.id, [])
    for (const session of sessions) {
      const key = session.folderId && map.has(session.folderId) ? session.folderId : null
      map.get(key).push(session)
    }
    return map
  }, [sessions, folders])

  const subtreeCounts = React.useMemo(() => {
    const counts = new Map()
    const walk = (node) => {
      let total = (sessionsByFolder.get(node.id) || []).length
      for (const child of node.children) total += walk(child)
      counts.set(node.id, total)
      return total
    }
    for (const node of tree) walk(node)
    return counts
  }, [tree, sessionsByFolder])

  const normalizedQuery = query.trim().toLowerCase()
  const filtered = normalizedQuery
    ? sessions.filter((session) =>
        [
          session.name,
          session.host,
          session.username,
          session.folderId ? folderNames.get(session.folderId) || '' : '',
        ].some((value) => String(value || '').toLowerCase().includes(normalizedQuery)),
      )
    : []

  const toggleFolder = (folderId) => {
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (next.has(folderId)) next.delete(folderId)
      else next.add(folderId)
      return next
    })
  }

  const closeFolderForm = () => {
    setCreatingParent(undefined)
    setFolderName('')
    setFolderError('')
  }

  const openFolderForm = (parentId) => {
    setCreatingParent(parentId)
    setFolderName('')
    setFolderError('')
  }

  const submitFolder = async (event, parentId) => {
    event.preventDefault()
    const name = folderName.trim()
    if (!name || busyFolder) return
    setBusyFolder(true)
    setFolderError('')
    try {
      await onCreateFolder(name, parentId)
      closeFolderForm()
      if (parentId) {
        setCollapsed((previous) => {
          if (!previous.has(parentId)) return previous
          const next = new Set(previous)
          next.delete(parentId)
          return next
        })
      }
    } catch (error) {
      setFolderError(error?.message || String(error))
    } finally {
      setBusyFolder(false)
    }
  }

  const startDrag = (event, item) => {
    event.stopPropagation()
    const payload = JSON.stringify(item)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-dsh-ssh-item', payload)
    event.dataTransfer.setData('text/plain', payload)
    setDragItem(item)
    setTreeError('')
  }

  const endDrag = () => {
    setDragItem(null)
    setDragOverKey(null)
  }

  const acceptDrop = (event, targetFolderId) => {
    if (!dragItem) return
    if (dragItem.kind === 'folder' && dragItem.id === targetFolderId) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'move'
    setDragOverKey(targetFolderId === null ? '__root__' : targetFolderId)
  }

  const dropOn = async (event, targetFolderId) => {
    if (!dragItem) return
    event.preventDefault()
    event.stopPropagation()
    const item = dragItem
    setDragItem(null)
    setDragOverKey(null)
    if (item.kind === 'folder' && item.id === targetFolderId) return
    setTreeError('')
    try {
      await onMoveItem(item.kind, item.id, targetFolderId)
      if (targetFolderId) {
        setCollapsed((previous) => {
          if (!previous.has(targetFolderId)) return previous
          const next = new Set(previous)
          next.delete(targetFolderId)
          return next
        })
      }
    } catch (error) {
      setTreeError(error?.message || String(error))
    }
  }

  const renderFolderForm = (parentId, depth) => (
    <form className="ssh-folder-form" style={{ marginLeft: depth * 10 }} onSubmit={(event) => submitFolder(event, parentId)}>
      <input
        className="ssh-input ssh-input-sm"
        autoFocus
        value={folderName}
        onChange={(event) => setFolderName(event.target.value)}
        placeholder={t('sidebar.folderNamePlaceholder')}
        aria-label={t('sidebar.folderNamePlaceholder')}
        onKeyDown={(event) => {
          if (event.key === 'Escape') closeFolderForm()
        }}
      />
      {folderError ? (
        <div className="ssh-form-error" role="alert">
          <IconAlert size={13} />
          <span>{folderError}</span>
        </div>
      ) : null}
      <div className="ssh-folder-form-actions">
        <button type="button" className="ssh-btn ssh-btn-sm" onClick={closeFolderForm} disabled={busyFolder}>
          {t('dialog.cancel')}
        </button>
        <button type="submit" className="ssh-btn ssh-btn-sm ssh-btn-primary" disabled={busyFolder || !folderName.trim()}>
          {t('sidebar.create')}
        </button>
      </div>
    </form>
  )

  const renderFolder = (node, depth) => {
    const isCollapsed = collapsed.has(node.id)
    const items = sessionsByFolder.get(node.id) || []
    const isDropOver = dragOverKey === node.id
    const isCreatingHere = creatingParent === node.id
    return (
      <div key={`folder:${node.id}`} className="ssh-folder">
        <div
          className={`ssh-folder-row${isDropOver ? ' is-drop' : ''}`}
          role="button"
          tabIndex={0}
          aria-expanded={!isCollapsed}
          title={t('sidebar.moveHint')}
          draggable
          style={{ marginLeft: depth * 10 }}
          onDragStart={(event) => startDrag(event, { kind: 'folder', id: node.id })}
          onDragEnd={endDrag}
          onDragOver={(event) => acceptDrop(event, node.id)}
          onDrop={(event) => dropOn(event, node.id)}
          onClick={() => toggleFolder(node.id)}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              toggleFolder(node.id)
            }
          }}
        >
          <span className="ssh-folder-caret" aria-hidden="true">
            {isCollapsed ? <IconChevronRight size={12} /> : <IconChevronDown size={12} />}
          </span>
          <IconFolder size={15} />
          <span className="ssh-folder-name">{node.name}</span>
          <span className="ssh-folder-count">{subtreeCounts.get(node.id) ?? 0}</span>
          <span className="ssh-folder-actions">
            <button
              type="button"
              className="ssh-icon-btn ssh-icon-btn-xs"
              title={t('sidebar.newFolderHere')}
              aria-label={`${t('sidebar.newFolderHere')} ${node.name}`}
              onClick={(event) => {
                event.stopPropagation()
                openFolderForm(node.id)
              }}
            >
              <IconFolderPlus size={13} />
            </button>
            <button
              type="button"
              className="ssh-icon-btn ssh-icon-btn-xs"
              title={t('sidebar.newSessionHere')}
              aria-label={`${t('sidebar.newSessionHere')} ${node.name}`}
              onClick={(event) => {
                event.stopPropagation()
                closeFolderForm()
                onNewInFolder(node.id)
              }}
            >
              <IconPlus size={13} />
            </button>
            <button
              type="button"
              className="ssh-icon-btn ssh-icon-btn-xs ssh-folder-delete"
              title={t('sidebar.deleteFolder')}
              aria-label={`${t('sidebar.deleteFolder')} ${node.name}`}
              onClick={(event) => {
                event.stopPropagation()
                onDeleteFolder({ id: node.id, name: node.name })
              }}
            >
              <IconTrash size={13} />
            </button>
          </span>
        </div>
        {isCreatingHere ? renderFolderForm(node.id, depth + 1) : null}
        {!isCollapsed ? (
          <>
            {node.children.map((child) => renderFolder(child, depth + 1))}
            {items.map((session) => (
              <SessionItem
                key={`session:${session.id}`}
                session={session}
                t={t}
                onConnect={onConnect}
                onEdit={onEdit}
                onDelete={onDelete}
                onDragStart={startDrag}
                onDragEnd={endDrag}
                indent={depth + 1}
              />
            ))}
            {!isCreatingHere && node.children.length === 0 && items.length === 0 ? (
              <div className="ssh-folder-empty" style={{ marginLeft: (depth + 1) * 10 }}>{t('sidebar.emptyFolder')}</div>
            ) : null}
          </>
        ) : null}
      </div>
    )
  }

  const rootSessions = sessionsByFolder.get(null) || []
  const rootDropActive = dragOverKey === '__root__'

  return (
    <aside className="ssh-sidebar" aria-label={t('sidebar.title')}>
      <div className="ssh-sidebar-head">
        <div className="ssh-sidebar-title">
          <IconServer size={16} />
          <span>{t('sidebar.title')}</span>
        </div>
        <div className="ssh-sidebar-head-actions">
          <button
            type="button"
            className="ssh-icon-btn"
            title={t('sidebar.newFolder')}
            aria-label={t('sidebar.newFolder')}
            onClick={() => openFolderForm(null)}
          >
            <IconFolderPlus size={16} />
          </button>
          <button type="button" className="ssh-icon-btn" title={t('sidebar.new')} aria-label={t('sidebar.new')} onClick={onNew}>
            <IconPlus size={16} />
          </button>
        </div>
      </div>

      <div className="ssh-search">
        <IconSearch size={14} />
        <input
          className="ssh-search-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('sidebar.searchPlaceholder')}
          aria-label={t('sidebar.searchPlaceholder')}
          spellCheck={false}
        />
        {query ? (
          <button type="button" className="ssh-search-clear" title={t('dialog.cancel')} aria-label={t('dialog.cancel')} onClick={() => setQuery('')}>
            <IconClose size={12} />
          </button>
        ) : null}
      </div>

      {!credentialsAvailable && !loading ? <div className="ssh-note">{t('sidebar.noCredentials')}</div> : null}

      <div className="ssh-session-list">
        {loading && sessions.length === 0 ? <div className="ssh-muted ssh-pad">{t('sidebar.loading')}</div> : null}

        {loadError ? (
          <div className="ssh-error-row">
            <span>{t('sidebar.loadError')}: {loadError}</span>
            <button type="button" className="ssh-btn ssh-btn-sm" onClick={onRetryLoad}>{t('action.retry')}</button>
          </div>
        ) : null}

        {creatingParent === null ? renderFolderForm(null, 0) : null}

        {treeError ? (
          <div className="ssh-note ssh-note-error" role="alert">{treeError}</div>
        ) : null}

        {!normalizedQuery ? (
          <>
            {!loading && !loadError && sessions.length === 0 && folders.length === 0 && creatingParent === undefined ? (
              <div className="ssh-empty-mini">
                <IconServer size={22} />
                <strong>{t('sidebar.emptyTitle')}</strong>
                <span>{t('sidebar.emptyHint')}</span>
                <button type="button" className="ssh-btn ssh-btn-sm ssh-btn-primary" onClick={onNew}>{t('sidebar.newCta')}</button>
              </div>
            ) : null}

            {tree.map((node) => renderFolder(node, 0))}

            {folders.length > 0 && rootSessions.length > 0 ? <div className="ssh-group-label">{t('field.folderNone')}</div> : null}
            {rootSessions.map((session) => (
              <SessionItem
                key={`session:${session.id}`}
                session={session}
                t={t}
                onConnect={onConnect}
                onEdit={onEdit}
                onDelete={onDelete}
                onDragStart={startDrag}
                onDragEnd={endDrag}
              />
            ))}
          </>
        ) : (
          <>
            <div className="ssh-group-label">{t('sidebar.searchResults')}</div>
            {filtered.length === 0 ? (
              <div className="ssh-muted ssh-pad">{t('sidebar.noResults')}</div>
            ) : (
              filtered.map((session) => (
                <SessionItem
                  key={`session:${session.id}`}
                  session={session}
                  t={t}
                  onConnect={onConnect}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onDragStart={startDrag}
                  onDragEnd={endDrag}
                />
              ))
            )}
          </>
        )}
      </div>

      {dragItem ? (
        <div
          className={`ssh-root-drop${rootDropActive ? ' is-over' : ''}`}
          onDragOver={(event) => acceptDrop(event, null)}
          onDrop={(event) => dropOn(event, null)}
        >
          {t('sidebar.rootDrop')}
        </div>
      ) : null}
    </aside>
  )
}
