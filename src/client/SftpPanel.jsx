import * as React from 'react'
import { api } from './api.js'
import { breadcrumbFor, formatBytes, formatDateTime, joinRemote, parentRemote } from './format.js'
import { collectDroppedFiles } from './drop.js'
import {
  IconAlert,
  IconArrowUp,
  IconChevronRight,
  IconClose,
  IconDownload,
  FileTypeIcon,
  IconFolder,
  IconFolderPlus,
  IconRefresh,
  IconUpload,
} from './icons.jsx'

function FileRow({ entry, connectionId, t, onOpen, onDownload, onHover, onHoverEnd }) {
  const isDir = entry.type === 'dir'
  const url = isDir ? undefined : api.downloadUrl(connectionId, entry.path)
  const onDragStart = (event) => {
    if (isDir) return
    event.dataTransfer.effectAllowed = 'copy'
    const safeName = entry.name.replace(/[:\\/]/g, '_')
    event.dataTransfer.setData('DownloadURL', `application/octet-stream:${safeName}:${url}`)
    event.dataTransfer.setData('text/uri-list', url)
    event.dataTransfer.setData('text/plain', entry.name)
  }
  return (
    <div
      className={`ssh-file-row${isDir ? ' is-dir' : ''}`}
      role={isDir ? 'button' : undefined}
      tabIndex={isDir ? 0 : undefined}
      draggable={!isDir}
      onClick={() => {
        if (isDir) onOpen(entry.path)
      }}
      onKeyDown={(event) => {
        if (isDir && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          onOpen(entry.path)
        }
      }}
      onDragStart={onDragStart}
      onMouseEnter={(event) => onHover(entry, event)}
      onMouseLeave={onHoverEnd}
    >
      <span className="ssh-file-icon"><FileTypeIcon entry={entry} size={18} /></span>
      <span className="ssh-file-name">{entry.name}{entry.isSymlink ? ' ↗' : ''}</span>
      <span className="ssh-file-size">{isDir ? '' : formatBytes(entry.size)}</span>
      <button
        type="button"
        className="ssh-icon-btn ssh-icon-btn-sm ssh-file-dl"
        title={isDir ? t('files.downloadFolder') : t('files.download')}
        aria-label={`${isDir ? t('files.downloadFolder') : t('files.download')} ${entry.name}`}
        onClick={(event) => {
          event.stopPropagation()
          onDownload(entry)
        }}
      >
        <IconDownload size={14} />
      </button>
    </div>
  )
}

/**
 * 当前标签的 SFTP 文件面板：目录浏览、拖拽/选择上传（含文件夹）、下载与拖出下载。
 * 路径、目录条目与传输记录都在插件级 store 中，组件卸载或隐藏不会中断上传。
 */
export function SftpPanel({ tab, t, store, hidden, active }) {
  const connectionId = tab.connectionId
  const files = tab.files
  const [dropActive, setDropActive] = React.useState(false)
  const [creatingFolder, setCreatingFolder] = React.useState(false)
  const [folderName, setFolderName] = React.useState('')
  const [localError, setLocalError] = React.useState('')
  const [hover, setHover] = React.useState(null)
  const tRef = React.useRef(t)
  tRef.current = t
  const fileInputRef = React.useRef(null)

  React.useEffect(() => {
    if (connectionId && active && !hidden) store.ensureTabFiles(tab.id)
  }, [connectionId, tab.id, store, hidden, active])

  const load = (targetPath) => {
    setLocalError('')
    setHover(null)
    store.loadTabFiles(tab.id, targetPath)
  }

  /** 悬停文件/目录时在右侧显示 Moba 风格的详情卡片（名称、修改时间、owner/group、权限）。 */
  const onHoverFile = (entry, event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const width = 430
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.right + 10))
    const top = Math.max(8, Math.min(window.innerHeight - 70, rect.top + 2))
    setHover({ entry, left, top })
  }

  const onPickFiles = (event) => {
    const picked = Array.from(event.target.files || []).map((file) => ({ file, relativePath: file.name }))
    event.target.value = ''
    if (picked.length) store.startUploads(tab.id, picked)
  }

  const isFilesDrag = (event) => Array.from(event.dataTransfer?.types || []).includes('Files')

  const onDragEnter = (event) => {
    if (!connectionId || !isFilesDrag(event)) return
    event.preventDefault()
    setDropActive(true)
  }

  const onDragOver = (event) => {
    if (!connectionId || !isFilesDrag(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    if (!dropActive) setDropActive(true)
  }

  const onDragLeave = (event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return
    setDropActive(false)
  }

  const onDrop = (event) => {
    if (!connectionId) return
    if (!isFilesDrag(event)) {
      setDropActive(false)
      return
    }
    event.preventDefault()
    setDropActive(false)
    collectDroppedFiles(event.dataTransfer)
      .then((items) => {
        if (items.length) store.startUploads(tab.id, items)
      })
      .catch((error) => setLocalError(error?.message || String(error)))
  }

  const onCreateFolder = async (event) => {
    event.preventDefault()
    const name = folderName.trim()
    if (!name || !connectionId) return
    if (name.includes('/') || name.includes('\\') || name === '.' || name === '..') {
      setLocalError(tRef.current('files.badName'))
      return
    }
    try {
      await api.mkdir(connectionId, joinRemote(files.path, name))
      setCreatingFolder(false)
      setFolderName('')
      load(files.path)
    } catch (error) {
      setLocalError(error?.message || String(error))
    }
  }

  const crumbs = breadcrumbFor(files.path)
  const atRoot = !files.path || files.path === '/' || /^[A-Za-z]:\/$/.test(files.path)
  const errorText = files.error || localError
  const showEmpty = !files.loading && !errorText && files.entries.length === 0

  const transferLabel = (status) => {
    if (status === 'uploading') return t('transfer.uploading')
    if (status === 'downloading') return t('transfer.downloading')
    if (status === 'done') return t('transfer.done')
    if (status === 'failed') return t('transfer.failed')
    return t('transfer.canceled')
  }

  return (
    <section
      className={`ssh-files${dropActive ? ' is-drop' : ''}`}
      style={{ display: hidden ? 'none' : 'flex' }}
      aria-label={t('files.title')}
      aria-hidden={hidden || undefined}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div className="ssh-files-head">
        <span className="ssh-files-title">
          <IconFolder size={14} />
          {t('files.title')}
        </span>
        <span className="ssh-files-host" title={tab.subtitle}>{tab.subtitle}</span>
      </div>

      {connectionId ? (
        <>
          <div className="ssh-files-toolbar">
            <button
              type="button"
              className="ssh-icon-btn ssh-icon-btn-sm"
              title={t('files.up')}
              aria-label={t('files.up')}
              disabled={atRoot}
              onClick={() => load(parentRemote(files.path))}
            >
              <IconArrowUp size={15} />
            </button>
            <button
              type="button"
              className="ssh-icon-btn ssh-icon-btn-sm"
              title={t('files.refresh')}
              aria-label={t('files.refresh')}
              onClick={() => load(files.path)}
            >
              {files.loading ? <span className="ssh-spinner ssh-spinner-sm" /> : <IconRefresh size={15} />}
            </button>
            <span className="ssh-spacer" />
            <button
              type="button"
              className="ssh-btn ssh-btn-sm ssh-upload-btn"
              title={t('files.mkdir')}
              aria-label={t('files.mkdir')}
              onClick={() => {
                setCreatingFolder(true)
                setFolderName('')
              }}
            >
              <IconFolderPlus size={15} />
              {t('files.mkdir')}
            </button>
            <button
              type="button"
              className="ssh-btn ssh-btn-sm ssh-upload-btn"
              title={t('files.upload')}
              aria-label={t('files.upload')}
              onClick={() => fileInputRef.current?.click()}
            >
              <IconUpload size={14} />
              {t('files.upload')}
            </button>
            <input ref={fileInputRef} type="file" multiple style={{ display: 'none' }} onChange={onPickFiles} />
          </div>

          <nav className="ssh-breadcrumb" aria-label={t('files.title')}>
            {crumbs.map((crumb, index) => {
              const last = index === crumbs.length - 1
              return (
                <React.Fragment key={crumb.path}>
                  {index > 0 ? (
                    <span className="ssh-crumb-sep" aria-hidden="true">
                      <IconChevronRight size={11} />
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className={`ssh-crumb${last ? ' is-current' : ''}`}
                    disabled={last}
                    onClick={() => load(crumb.path)}
                    title={crumb.path}
                  >
                    {crumb.label}
                  </button>
                </React.Fragment>
              )
            })}
          </nav>

          {creatingFolder ? (
            <form className="ssh-newfolder" onSubmit={onCreateFolder}>
              <input
                className="ssh-input ssh-input-sm"
                autoFocus
                value={folderName}
                onChange={(event) => setFolderName(event.target.value)}
                placeholder={t('files.newFolderPlaceholder')}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setCreatingFolder(false)
                    setFolderName('')
                  }
                }}
              />
              <button type="submit" className="ssh-btn ssh-btn-sm">{t('files.create')}</button>
              <button
                type="button"
                className="ssh-btn ssh-btn-sm"
                onClick={() => {
                  setCreatingFolder(false)
                  setFolderName('')
                }}
              >
                {t('dialog.cancel')}
              </button>
            </form>
          ) : null}

          {errorText ? (
            <div className="ssh-files-error" role="alert">
              <IconAlert size={13} />
              <span>{errorText}</span>
              <button
                type="button"
                className="ssh-link-btn"
                onClick={() => {
                  setLocalError('')
                  load(files.path)
                }}
              >
                {t('files.retry')}
              </button>
            </div>
          ) : null}

          <div
            className={`ssh-file-list${files.loading ? ' is-loading' : ''}`}
            aria-busy={files.loading || undefined}
            onScroll={() => setHover(null)}
          >
            {files.loading && files.entries.length === 0 ? (
              <div className="ssh-files-empty">
                <span className="ssh-spinner" />
                {t('files.loading')}
              </div>
            ) : null}
            {showEmpty ? (
              <div className="ssh-files-empty">
                <IconFolder size={20} />
                {t('files.empty')}
              </div>
            ) : null}
            {files.entries.map((entry) => (
              <FileRow
                key={entry.path}
                entry={entry}
                connectionId={connectionId}
                t={t}
                onOpen={(target) => load(target)}
                onDownload={(file) => store.downloadRemoteFile(tab.id, file)}
                onHover={onHoverFile}
                onHoverEnd={() => setHover(null)}
              />
            ))}
          </div>

          <div className="ssh-drop-tip">{dropActive ? t('files.dropActive') : t('files.dropHint')}</div>

          {tab.transfers.length ? (
            <div className="ssh-transfers">
              <div className="ssh-transfers-head">
                <span>{t('transfer.title')}</span>
              </div>
              <div className="ssh-transfers-list">
                {tab.transfers.map((transfer) => {
                  const pct = Math.round(Math.min(1, Math.max(0, transfer.progress || 0)) * 100)
                  const active = transfer.status === 'uploading' || transfer.status === 'downloading'
                  const totalFiles = Number(transfer.filesTotal) || 0
                  const currentIndex = active ? Math.min(totalFiles, (Number(transfer.filesDone) || 0) + 1) : Number(transfer.filesDone) || 0
                  const showCount = totalFiles > 0
                  const bytesLine = active && transfer.bytesTotal > 0
                    ? `${formatBytes(transfer.bytesDone || 0)} / ${formatBytes(transfer.bytesTotal)}`
                    : ''
                  return (
                    <div key={transfer.id} className={`ssh-transfer is-${transfer.status}`}>
                      <div className="ssh-transfer-top">
                        <span className="ssh-transfer-name" title={transfer.name}>{transfer.name}</span>
                        {showCount ? <span className="ssh-transfer-count">[{currentIndex}/{totalFiles}]</span> : null}
                        <span className={`ssh-transfer-pct is-${transfer.status}`}>{pct}%</span>
                        {active ? (
                          <button
                            type="button"
                            className="ssh-btn ssh-btn-sm ssh-transfer-cancel"
                            title={t('transfer.cancel')}
                            aria-label={t('transfer.cancel')}
                            onClick={() => store.cancelTransfer(tab.id, transfer.id)}
                          >
                            {t('dialog.cancel')}
                          </button>
                        ) : (
                          <span className={`ssh-transfer-state is-${transfer.status}`}>{transferLabel(transfer.status)}</span>
                        )}
                      </div>
                      <div
                        className="ssh-progress"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct}
                      >
                        <div className="ssh-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                      {active ? (
                        <div className="ssh-transfer-sub">
                          <span>{transferLabel(transfer.status)}</span>
                          {bytesLine ? <span>{bytesLine}</span> : null}
                        </div>
                      ) : null}
                      {transfer.status === 'failed' && transfer.detail ? (
                        <div className="ssh-transfer-error" title={transfer.detail}>{transfer.detail}</div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <div className="ssh-files-empty">
          {tab.status === 'connecting' ? (
            <>
              <span className="ssh-spinner" />
              {t('status.connecting')}
            </>
          ) : (
            t('files.notConnected')
          )}
        </div>
      )}
      {hover ? (
        <div className="ssh-file-hover" role="tooltip" style={{ left: hover.left, top: hover.top }}>
          <span className="ssh-file-hover-icon"><FileTypeIcon entry={hover.entry} size={18} /></span>
          <span className="ssh-file-hover-name">{hover.entry.name}</span>
          <span className="ssh-file-hover-meta">
            {formatDateTime(hover.entry.mtimeMs)} &nbsp;{hover.entry.owner || '-'} &nbsp;{hover.entry.group || '-'} &nbsp;{hover.entry.permissions || '-'}
            {hover.entry.type === 'dir' ? '' : ` &nbsp;${formatBytes(hover.entry.size)}`}
          </span>
        </div>
      ) : null}
    </section>
  )
}
