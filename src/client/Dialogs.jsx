import * as React from 'react'
import { IconAlert, IconClose } from './icons.jsx'
import { flattenFolders } from './folderTree.js'

/**
 * 弹窗键盘约定：Escape 关闭（保存/删除进行中除外）、Tab 循环限制在弹窗内，
 * 卸载时把焦点还给打开弹窗前的元素。
 */
function useModalFocus(panelRef, active, onCancel) {
  const stateRef = React.useRef({ active, onCancel })
  stateRef.current = { active, onCancel }
  React.useEffect(() => {
    const previous = document.activeElement
    const onKeyDown = (event) => {
      const panel = panelRef.current
      if (!panel) return
      if (event.key === 'Escape' && stateRef.current.active) {
        event.preventDefault()
        stateRef.current.onCancel()
        return
      }
      if (event.key !== 'Tab') return
      const items = Array.from(
        panel.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]'),
      ).filter((element) => element.getClientRects().length > 0)
      if (items.length === 0) {
        event.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const current = document.activeElement
      if (event.shiftKey) {
        if (current === first || !panel.contains(current)) {
          event.preventDefault()
          last.focus()
        }
      } else if (current === last || !panel.contains(current)) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      try {
        previous?.focus?.()
      } catch {}
    }
  }, [panelRef])
}

export function SessionDialog({ mode, session, t, credentialsAvailable, folders, defaultFolderId, onCancel, onSubmit }) {
  const [form, setForm] = React.useState(() => ({
    id: session?.id,
    name: session?.name || '',
    host: session?.host || '',
    port: String(session?.port || 22),
    username: session?.username || '',
    authType: session?.authType || 'password',
    privateKeyPath: session?.privateKeyPath || '',
    startDir: session?.startDir || '',
    folderId: session?.folderId || defaultFolderId || '',
    rememberPassword: session?.rememberPassword !== false,
    password: '',
    passphrase: '',
  }))
  const [saving, setSaving] = React.useState(null)
  const [error, setError] = React.useState('')
  const firstFieldRef = React.useRef(null)
  const panelRef = React.useRef(null)

  React.useEffect(() => {
    firstFieldRef.current?.focus()
  }, [])
  useModalFocus(panelRef, !saving, onCancel)

  const update = (key) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    setForm((previous) => ({ ...previous, [key]: value }))
  }

  const submit = async (connectAfter) => {
    if (saving) return
    setError('')
    const host = form.host.trim()
    const username = form.username.trim()
    const port = Number(form.port)
    if (!host || !username) {
      setError(t('dialog.required'))
      return
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      setError(t('dialog.badPort'))
      return
    }
    if (form.authType === 'privateKey' && !form.privateKeyPath.trim()) {
      setError(t('dialog.requiredKey'))
      return
    }
    setSaving(connectAfter ? 'connect' : 'save')
    try {
      await onSubmit(
        {
          ...form,
          host,
          username,
          port,
          name: form.name.trim(),
          privateKeyPath: form.privateKeyPath.trim(),
          startDir: form.startDir.trim(),
        },
        connectAfter,
      )
    } catch (err) {
      setError(err?.message || String(err))
      setSaving(null)
    }
  }

  const editing = mode === 'edit'
  const folderOptions = flattenFolders(folders || [])

  return (
    <div
      className="ssh-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onCancel()
      }}
    >
      <div ref={panelRef} className="ssh-modal" role="dialog" aria-modal="true" aria-labelledby="ssh-session-dialog-title">
        <div className="ssh-modal-head">
          <h2 id="ssh-session-dialog-title">{editing ? t('dialog.editTitle') : t('dialog.newTitle')}</h2>
          <button type="button" className="ssh-icon-btn ssh-icon-btn-sm" aria-label={t('dialog.cancel')} onClick={onCancel} disabled={!!saving}>
            <IconClose size={15} />
          </button>
        </div>
        <form
          className="ssh-form"
          onSubmit={(event) => {
            event.preventDefault()
            submit(false)
          }}
        >
          <label className="ssh-field">
            <span>{t('field.name')}</span>
            <input ref={firstFieldRef} className="ssh-input" value={form.name} onChange={update('name')} placeholder={t('field.namePlaceholder')} autoComplete="off" />
          </label>
          <label className="ssh-field">
            <span>{t('field.folder')}</span>
            <select className="ssh-input" value={form.folderId} onChange={update('folderId')}>
              <option value="">{t('field.folderNone')}</option>
              {folderOptions.map((folder) => (
                <option key={folder.id} value={folder.id}>{folder.label}</option>
              ))}
            </select>
          </label>
          <div className="ssh-form-row">
            <label className="ssh-field ssh-grow">
              <span>{t('field.host')}</span>
              <input className="ssh-input" value={form.host} onChange={update('host')} placeholder={t('field.hostPlaceholder')} autoComplete="off" spellCheck={false} required />
            </label>
            <label className="ssh-field ssh-port">
              <span>{t('field.port')}</span>
              <input className="ssh-input" value={form.port} onChange={update('port')} inputMode="numeric" autoComplete="off" />
            </label>
          </div>
          <label className="ssh-field">
            <span>{t('field.username')}</span>
            <input className="ssh-input" value={form.username} onChange={update('username')} autoComplete="off" spellCheck={false} required />
          </label>
          <label className="ssh-field">
            <span>{t('field.authType')}</span>
            <select className="ssh-input" value={form.authType} onChange={update('authType')}>
              <option value="password">{t('auth.password')}</option>
              <option value="privateKey">{t('auth.privateKey')}</option>
            </select>
          </label>

          {form.authType === 'password' ? (
            <label className="ssh-field">
              <span>{t('field.password')}</span>
              <input
                className="ssh-input"
                type="password"
                value={form.password}
                onChange={update('password')}
                placeholder={session?.hasPassword ? t('password.savedPlaceholder') : t('password.placeholder')}
                autoComplete="new-password"
              />
            </label>
          ) : (
            <>
              <label className="ssh-field">
                <span>{t('field.privateKeyPath')}</span>
                <input
                  className="ssh-input"
                  value={form.privateKeyPath}
                  onChange={update('privateKeyPath')}
                  placeholder={t('field.privateKeyPathPlaceholder')}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <label className="ssh-field">
                <span>{t('field.passphrase')}</span>
                <input
                  className="ssh-input"
                  type="password"
                  value={form.passphrase}
                  onChange={update('passphrase')}
                  placeholder={session?.hasPassphrase ? t('passphrase.savedPlaceholder') : t('passphrase.placeholder')}
                  autoComplete="new-password"
                />
              </label>
            </>
          )}

          <label className="ssh-field">
            <span>{t('field.startDir')}</span>
            <input className="ssh-input" value={form.startDir} onChange={update('startDir')} placeholder={t('startDir.placeholder')} autoComplete="off" spellCheck={false} />
          </label>

          <label className="ssh-check">
            <input type="checkbox" checked={form.rememberPassword} onChange={update('rememberPassword')} disabled={!credentialsAvailable} />
            <span>{t('field.remember')}</span>
          </label>

          {error ? (
            <div className="ssh-form-error" role="alert">
              <IconAlert size={14} />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="ssh-modal-foot">
            <button type="button" className="ssh-btn" onClick={onCancel} disabled={!!saving}>{t('dialog.cancel')}</button>
            <div className="ssh-modal-foot-right">
              <button type="submit" className="ssh-btn" disabled={!!saving}>
                {saving === 'save' ? t('dialog.saving') : t('dialog.save')}
              </button>
              <button type="button" className="ssh-btn ssh-btn-primary" disabled={!!saving} onClick={() => submit(true)}>
                {saving === 'connect' ? t('dialog.saving') : t('dialog.saveConnect')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

function ConfirmDialog({ title, message, confirmLabel, errorPrefix, t, onCancel, onConfirm }) {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const panelRef = React.useRef(null)
  const cancelRef = React.useRef(null)
  useModalFocus(panelRef, !busy, onCancel)

  React.useEffect(() => {
    cancelRef.current?.focus()
  }, [])

  const confirm = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onConfirm()
    } catch (err) {
      setError(err?.message || String(err))
      setBusy(false)
    }
  }

  return (
    <div
      className="ssh-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel()
      }}
    >
      <div ref={panelRef} className="ssh-modal ssh-modal-sm" role="alertdialog" aria-modal="true" aria-labelledby="ssh-delete-dialog-title">
        <div className="ssh-modal-head">
          <h2 id="ssh-delete-dialog-title">{title}</h2>
          <button type="button" className="ssh-icon-btn ssh-icon-btn-sm" aria-label={t('dialog.cancel')} onClick={onCancel} disabled={busy}>
            <IconClose size={15} />
          </button>
        </div>
        <p className="ssh-dialog-text">{message}</p>
        {error ? (
          <div className="ssh-form-error" role="alert">
            <IconAlert size={14} />
            <span>{errorPrefix}: {error}</span>
          </div>
        ) : null}
        <div className="ssh-modal-foot">
          <button ref={cancelRef} type="button" className="ssh-btn" onClick={onCancel} disabled={busy}>{t('dialog.cancel')}</button>
          <button type="button" className="ssh-btn ssh-btn-primary" onClick={confirm} disabled={busy}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}

export function ConfirmDeleteDialog({ target, t, onCancel, onConfirm }) {
  return (
    <ConfirmDialog
      title={t('delete.title')}
      message={t('delete.message', { name: target.name })}
      confirmLabel={t('delete.confirm')}
      errorPrefix={t('delete.failed')}
      t={t}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  )
}

export function ConfirmDeleteFolderDialog({ folder, t, onCancel, onConfirm }) {
  return (
    <ConfirmDialog
      title={t('deleteFolder.title')}
      message={t('deleteFolder.message', { name: folder.name })}
      confirmLabel={t('deleteFolder.confirm')}
      errorPrefix={t('delete.failed')}
      t={t}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  )
}
