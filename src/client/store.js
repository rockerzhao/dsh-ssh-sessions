import { api, uploadWithProgress } from './api.js'
import { joinRemote, makeId } from './format.js'
import { disposeAllTerminalSessions, disposeTerminalSession, getTerminalSession } from './terminals.js'

/** 独立窗口是另一个页面，拿不到 DSH 的 CSS 变量，分离时把当前主题计算值带过去。 */
const DETACH_THEME_TOKENS = [
  '--dsw-alias-bg-base',
  '--dsw-alias-bg-layer-1',
  '--dsw-alias-bg-layer-2',
  '--dsw-alias-bg-overlay',
  '--dsw-alias-bg-mask-1',
  '--dsw-alias-border-l1',
  '--dsw-alias-border-l2',
  '--dsw-alias-border-l3',
  '--dsw-alias-border-l4',
  '--dsw-alias-brand-primary',
  '--dsw-alias-button-primary-fill',
  '--dsw-alias-button-primary-hover',
  '--dsw-alias-interactive-bg-hover',
  '--dsw-alias-label-primary',
  '--dsw-alias-label-primary-foreground',
  '--dsw-alias-label-secondary',
  '--dsw-alias-label-tertiary',
  '--dsw-alias-state-business-primary',
  '--dsw-alias-state-error-primary',
  '--dsw-alias-state-idle-primary',
  '--dsw-alias-state-success-primary',
  '--dsw-alias-state-warn-primary',
  '--dsw-elevation-prominent',
  '--dsw-mask-blur',
  '--dsw-radius-md',
  '--dsw-radius-panel',
  '--dsw-radius-sm',
  '--dsw-specific-sidebar-fill',
]

function captureDetachTheme() {
  const tokens = {}
  const elements = [document.documentElement, document.body].filter(Boolean)
  const styles = elements.map((element) => window.getComputedStyle(element))
  for (const name of DETACH_THEME_TOKENS) {
    for (const style of styles) {
      const value = style.getPropertyValue(name).trim()
      if (value) {
        tokens[name] = value
        break
      }
    }
  }
  const rootStyle = styles[0]
  const colorScheme = (rootStyle?.colorScheme || '').includes('light') && !(rootStyle?.colorScheme || '').includes('dark')
    ? 'light'
    : 'dark'
  return { tokens, colorScheme }
}

function emptyFiles() {
  return { path: '', entries: [], loading: false, error: '', loaded: false }
}

const FONT_KEY = 'dsh-ssh-sessions.fontSize'
const HIGHLIGHT_KEY = 'dsh-ssh-sessions.highlight'

function readStoredFontSize() {
  try {
    const value = Number(window.localStorage.getItem(FONT_KEY))
    if (Number.isFinite(value) && value >= 10 && value <= 24) return Math.round(value)
  } catch {}
  return 13
}

function storeFontSize(px) {
  try {
    window.localStorage.setItem(FONT_KEY, String(px))
  } catch {}
}

function readStoredHighlight() {
  try {
    return window.localStorage.getItem(HIGHLIGHT_KEY) !== '0'
  } catch {
    return true
  }
}

function storeHighlight(enabled) {
  try {
    window.localStorage.setItem(HIGHLIGHT_KEY, enabled ? '1' : '0')
  } catch {}
}

/**
 * 插件级状态仓库：
 * - 主面板被切走时 React 组件会卸载，但标签页、SSH 连接、每个标签的文件路径、
 *   传输记录与正在进行的上传都由这里持有，重新挂载后恢复。
 * - getT 提供当前语言的翻译函数，供后台完成的上传在无组件时也能弹出提示。
 */
export function createAppStore(getT = () => (key) => key) {
  let state = {
    sessions: [],
    folders: [],
    credentialsAvailable: true,
    loading: true,
    loadError: '',
    tabs: [],
    activeTabId: null,
    toast: null,
    fontSize: readStoredFontSize(),
    highlight: readStoredHighlight(),
    detached: { active: false, token: null },
  }
  const listeners = new Set()
  const uploadAborters = new Map()
  const downloadAborters = new Map()
  const fileRequestSeq = new Map()
  const tabSecrets = new Map()
  let toastTimer = null
  let detachPollTimer = null
  let loadStarted = false
  let detachedWindow = false
  let detachSyncTimer = null
  let lastDetachSnapshot = ''

  const emit = () => {
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch {}
    }
  }
  const set = (patch) => {
    state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
    emit()
    if (detachedWindow) scheduleDetachSync()
  }

  /** 独立窗口把标签、当前标签、文件面板与字体状态回写 Host，供还原时恢复。 */
  const detachSnapshot = () => ({
    tabs: state.tabs.map((tab) => ({
      id: tab.id,
      sessionId: tab.sessionId,
      title: tab.title,
      subtitle: tab.subtitle,
      connectionId: tab.connectionId || '',
      status: tab.status,
      initialDir: tab.initialDir || '',
      filePanelOpen: Boolean(tab.filePanelOpen),
      filesPath: tab.files?.path || '',
    })),
    activeTabId: state.activeTabId,
    fontSize: state.fontSize,
  })

  function scheduleDetachSync() {
    if (!detachedWindow) return
    if (detachSyncTimer) return
    detachSyncTimer = setTimeout(async () => {
      detachSyncTimer = null
      if (!detachedWindow) return
      const payload = detachSnapshot()
      const serialized = JSON.stringify(payload)
      if (serialized === lastDetachSnapshot) return
      lastDetachSnapshot = serialized
      try {
        await api.detachSync(payload)
      } catch {}
    }, 150)
  }
  const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
  const getState = () => state
  const currentTab = (tabId) => state.tabs.find((item) => item.id === tabId)

  const showToast = (kind, text) => {
    if (toastTimer) clearTimeout(toastTimer)
    const toast = { id: makeId(), kind, text }
    set({ toast })
    toastTimer = setTimeout(() => {
      if (state.toast?.id === toast.id) set({ toast: null })
      toastTimer = null
    }, 4000)
  }

  const updateTab = (tabId, patch) => {
    set((current) => ({
      tabs: current.tabs.map((tab) => {
        if (tab.id !== tabId) return tab
        const next = typeof patch === 'function' ? patch(tab) : patch
        return next === tab ? tab : { ...tab, ...next }
      }),
    }))
  }

  const updateTransfer = (tabId, transferId, patch) => {
    updateTab(tabId, (tab) => {
      if (!tab.transfers.some((item) => item.id === transferId)) return tab
      return { transfers: tab.transfers.map((item) => (item.id === transferId ? { ...item, ...patch } : item)) }
    })
  }

  const abortTransfersForTab = (tabId) => {
    for (const aborters of [uploadAborters, downloadAborters]) {
      for (const [transferId, entry] of [...aborters.entries()]) {
        if (entry.tabId !== tabId) continue
        aborters.delete(transferId)
        try {
          entry.abort()
        } catch {}
      }
    }
  }

  const abortAllTransfers = () => {
    for (const aborters of [uploadAborters, downloadAborters]) {
      for (const entry of aborters.values()) {
        try {
          entry.abort()
        } catch {}
      }
      aborters.clear()
    }
  }

  const refreshSessions = async (options = {}) => {
    if (!options.silent) set({ loading: true, loadError: '' })
    try {
      const result = await api.listSessions()
      set({
        sessions: Array.isArray(result?.sessions) ? result.sessions : [],
        folders: Array.isArray(result?.folders) ? result.folders : [],
        credentialsAvailable: result?.credentialsAvailable !== false,
        loading: false,
        loadError: '',
      })
    } catch (error) {
      set({ loading: false, loadError: error?.message || String(error) })
    }
  }

  const ensureLoaded = () => {
    if (loadStarted) return
    loadStarted = true
    refreshSessions()
  }

  const setFontSize = (px) => {
    const next = Math.min(24, Math.max(10, Math.round(Number(px) || 13)))
    if (next === state.fontSize) return
    storeFontSize(next)
    set({ fontSize: next })
  }

  const setHighlight = (enabled) => {
    const next = Boolean(enabled)
    if (next === state.highlight) return
    storeHighlight(next)
    set({ highlight: next })
  }

  const createFolder = async (name, parentId = null) => {
    const result = await api.createFolder(name, parentId)
    await refreshSessions({ silent: true })
    return result
  }

  const deleteFolder = async (id) => {
    const result = await api.deleteFolder(id)
    await refreshSessions({ silent: true })
    return result
  }

  const moveItem = async (kind, id, targetFolderId) => {
    await api.moveItem(kind, id, targetFolderId)
    await refreshSessions({ silent: true })
  }

  /** 读取某个标签的远端目录；同一标签并发请求只采纳最后一次的结果。 */
  const loadTabFiles = async (tabId, targetPath) => {
    const tab = currentTab(tabId)
    if (!tab || !tab.connectionId) return
    const connectionId = tab.connectionId
    const seq = (fileRequestSeq.get(tabId) || 0) + 1
    fileRequestSeq.set(tabId, seq)
    const wantsCurrent = targetPath === undefined
    updateTab(tabId, (current) => ({ files: { ...current.files, loading: true, error: '' } }))
    try {
      const requestPath = wantsCurrent ? tab.files.path : targetPath
      const result = await api.listFiles(connectionId, requestPath ?? '')
      const current = currentTab(tabId)
      if (!current || current.connectionId !== connectionId || fileRequestSeq.get(tabId) !== seq) return
      updateTab(tabId, {
        files: {
          path: result.path || '',
          entries: Array.isArray(result.entries) ? result.entries : [],
          loading: false,
          error: '',
          loaded: true,
        },
      })
    } catch (error) {
      const current = currentTab(tabId)
      if (!current || current.connectionId !== connectionId || fileRequestSeq.get(tabId) !== seq) return
      updateTab(tabId, (latest) => ({ files: { ...latest.files, loading: false, error: error?.message || String(error), loaded: true } }))
    }
  }

  const ensureTabFiles = (tabId) => {
    const tab = currentTab(tabId)
    if (!tab || !tab.connectionId || tab.files.loaded || tab.files.loading) return
    loadTabFiles(tabId, '')
  }

  const connectTab = async (tabId, secrets) => {
    const tab = currentTab(tabId)
    if (!tab) return
    if (secrets && (secrets.password || secrets.passphrase)) tabSecrets.set(tabId, secrets)
    const credentials = secrets || tabSecrets.get(tabId)
    updateTab(tabId, { status: 'connecting', error: '', connectionId: null, files: emptyFiles() })
    let result
    try {
      result = await api.connect({ sessionId: tab.sessionId, cols: 100, rows: 30, ...(credentials || {}) })
    } catch (error) {
      updateTab(tabId, (current) => (current.closing ? current : { status: 'error', error: error?.message || String(error), connectionId: null }))
      return
    }
    const stillOpen = state.tabs.some((item) => item.id === tabId && !item.closing)
    if (!stillOpen) {
      api.disconnect(result.connectionId)
      return
    }
    updateTab(tabId, (current) => ({
      status: 'connected',
      error: '',
      connectionId: result.connectionId,
      initialDir: current.initialDir || result.startDir || '',
      files: emptyFiles(),
    }))
  }

  const openTab = (session, secrets) => {
    if (state.detached?.active) {
      showToast('error', getT()('detach.busy'))
      return
    }
    const tabId = makeId()
    const tab = {
      id: tabId,
      sessionId: session.id,
      title: session.name || `${session.username}@${session.host}`,
      subtitle: `${session.username}@${session.host}:${session.port}`,
      status: 'connecting',
      error: '',
      connectionId: null,
      initialDir: session.startDir || '',
      filePanelOpen: false,
      closing: false,
      files: emptyFiles(),
      transfers: [],
    }
    set((current) => ({ tabs: [...current.tabs, tab], activeTabId: tabId }))
    connectTab(tabId, secrets)
  }

  /** 复制标签页：用同一会话（及本标签临时输入的密码）新开一条连接。 */
  const duplicateTab = (tabId) => {
    const tab = currentTab(tabId)
    if (!tab) return
    const session = state.sessions.find((item) => item.id === tab.sessionId)
    if (!session) {
      showToast('error', getT()('toast.duplicateMissing'))
      return
    }
    openTab(session, tabSecrets.get(tabId))
  }

  const cleanupClosedTab = (tab) => {
    abortTransfersForTab(tab.id)
    fileRequestSeq.delete(tab.id)
    tabSecrets.delete(tab.id)
    disposeTerminalSession(tab.id)
    if (tab.connectionId) api.disconnect(tab.connectionId)
  }

  const closeTab = (tabId) => {
    const current = state
    const index = current.tabs.findIndex((tab) => tab.id === tabId)
    if (index < 0) return
    const closingTab = current.tabs[index]
    cleanupClosedTab(closingTab)
    const tabs = current.tabs.filter((tab) => tab.id !== tabId)
    let activeTabId = current.activeTabId
    if (activeTabId === tabId || !tabs.some((tab) => tab.id === activeTabId)) {
      activeTabId = tabs[Math.min(index, tabs.length - 1)]?.id ?? null
    }
    set({ tabs, activeTabId })
  }

  const closeOtherTabs = (tabId) => {
    const current = state
    if (!current.tabs.some((tab) => tab.id === tabId)) return
    for (const tab of current.tabs) {
      if (tab.id !== tabId) cleanupClosedTab(tab)
    }
    set({ tabs: current.tabs.filter((tab) => tab.id === tabId), activeTabId: tabId })
  }

  const closeAllTabs = () => {
    const current = state
    for (const tab of current.tabs) cleanupClosedTab(tab)
    set({ tabs: [], activeTabId: null })
  }

  const setActiveTab = (tabId) => {
    if (state.activeTabId === tabId) return
    set({ activeTabId: tabId })
  }

  const toggleFiles = (tabId) => {
    updateTab(tabId, (tab) => ({ filePanelOpen: !tab.filePanelOpen }))
  }

  const retryTab = (tabId) => {
    const tab = currentTab(tabId)
    if (!tab) return
    if (tab.connectionId) api.disconnect(tab.connectionId)
    connectTab(tabId)
  }

  const onTabStatus = (tabId, status, message) => {
    const tab = currentTab(tabId)
    if (!tab) return
    if (tab.status === 'closed' && status === 'closed') return
    if (tab.status === status && !message) return
    const disconnected = status === 'closed' || status === 'error'
    updateTab(tabId, {
      status,
      error: message || '',
      ...(disconnected ? { connectionId: null, files: { ...tab.files, loading: false } } : {}),
    })
    if (disconnected) abortTransfersForTab(tabId)
  }

  const startUploads = (tabId, items) => {
    const tab = currentTab(tabId)
    if (!tab || !tab.connectionId || !Array.isArray(items) || items.length === 0) return
    runUploads(tabId, tab.connectionId, tab.files.path, items)
  }

  /** 逐个文件上传；文件夹请先展开成带相对路径的条目，这里负责逐级建目录。 */
  const runUploads = async (tabId, connectionId, baseDir, items) => {
    const createdDirs = new Set([baseDir])
    let uploaded = 0
    let failed = 0
    for (const item of items) {
      const tabNow = currentTab(tabId)
      if (!tabNow || tabNow.connectionId !== connectionId) {
        failed += 1
        continue
      }
      const transferId = makeId()
      updateTab(tabId, (tab) => ({
        transfers: [{ id: transferId, kind: 'upload', name: item.relativePath, progress: 0, status: 'uploading', detail: '' }, ...tab.transfers].slice(0, 40),
      }))
      try {
        const segments = item.relativePath.split('/').filter(Boolean)
        const fileName = segments.pop()
        let targetDir = baseDir
        for (const part of segments) {
          targetDir = joinRemote(targetDir, part)
          if (!createdDirs.has(targetDir)) {
            await api.mkdir(connectionId, targetDir)
            createdDirs.add(targetDir)
          }
        }
        const task = uploadWithProgress(api.uploadUrl(connectionId, targetDir, fileName), item.file, (progress) =>
          updateTransfer(tabId, transferId, { progress }),
        )
        uploadAborters.set(transferId, { tabId, abort: task.abort })
        await task.promise
        uploadAborters.delete(transferId)
        uploaded += 1
        updateTransfer(tabId, transferId, { progress: 1, status: 'done' })
      } catch (error) {
        uploadAborters.delete(transferId)
        if (error?.canceled) {
          updateTransfer(tabId, transferId, { status: 'canceled' })
        } else {
          failed += 1
          updateTransfer(tabId, transferId, { status: 'failed', detail: error?.message || String(error) })
        }
      }
    }
    const t = getT()
    if (uploaded > 0 && failed > 0) showToast('error', t('toast.uploadedPartial', { uploaded, failed }))
    else if (uploaded > 0) showToast('success', t('toast.uploaded', { count: uploaded }))
    else if (failed > 0) showToast('error', t('toast.uploadFailed', { count: failed }))
    const tab = currentTab(tabId)
    if (tab && tab.connectionId === connectionId) await loadTabFiles(tabId, tab.files.path)
  }

  const cancelTransfer = (tabId, transferId) => {
    const entry = uploadAborters.get(transferId) || downloadAborters.get(transferId)
    if (!entry || entry.tabId !== tabId) return
    uploadAborters.delete(transferId)
    downloadAborters.delete(transferId)
    try {
      entry.abort()
    } catch {}
  }

  const describeHttpFailure = async (response) => {
    let message = `HTTP ${response.status}`
    try {
      const data = await response.json()
      if (data?.error) message = data.error
    } catch {}
    return message
  }

  /** 把响应体流式写入本地文件句柄；写入失败时中止已创建的文件，避免留下半个文件被当成成功。 */
  const streamToWritable = async (response, writable, onBytes, signal) => {
    const reader = response.body?.getReader()
    if (!reader) throw new Error('当前环境不支持流式下载')
    while (true) {
      if (signal.aborted) throw Object.assign(new Error('已取消'), { name: 'AbortError' })
      const { done, value } = await reader.read()
      if (done) break
      await writable.write(value)
      onBytes(value.byteLength)
    }
  }

  const addTransfer = (tabId, transfer) => {
    updateTab(tabId, (current) => ({ transfers: [transfer, ...current.transfers].slice(0, 60) }))
  }

  /**
   * 单个文件：先调用 showSaveFilePicker 让用户选定保存位置，再开始网络传输，
   * 期间持续按百分比更新进度；完成后保留 100% 的已完成记录并 toast 文件名。
   */
  const downloadSingleFile = async ({ tabId, connectionId, entry, handle }) => {
    const transferId = makeId()
    const total = Number(entry.size) || 0
    addTransfer(tabId, {
      id: transferId, kind: 'download', name: entry.name, progress: 0, status: 'downloading', detail: '',
      filesDone: 0, filesTotal: 1, bytesDone: 0, bytesTotal: total,
    })
    const controller = new AbortController()
    downloadAborters.set(transferId, { tabId, abort: () => controller.abort() })
    try {
      const response = await fetch(api.downloadUrl(connectionId, entry.path), { signal: controller.signal })
      if (!response.ok) throw new Error(await describeHttpFailure(response))
      const contentLength = Number(response.headers.get('content-length')) || total
      const writable = await handle.createWritable()
      let bytesDone = 0
      try {
        await streamToWritable(
          response,
          writable,
          (bytes) => {
            bytesDone += bytes
            updateTransfer(tabId, transferId, {
              bytesDone,
              bytesTotal: contentLength,
              progress: contentLength > 0 ? Math.min(0.99, bytesDone / contentLength) : 0.5,
            })
          },
          controller.signal,
        )
        await writable.close()
      } catch (error) {
        try {
          await writable.abort()
        } catch {}
        throw error
      }
      downloadAborters.delete(transferId)
      updateTransfer(tabId, transferId, { progress: 1, status: 'done', filesDone: 1 })
      showToast('success', getT()('toast.downloaded', { name: entry.name }))
    } catch (error) {
      downloadAborters.delete(transferId)
      if (error?.name === 'AbortError') {
        updateTransfer(tabId, transferId, { status: 'canceled' })
      } else {
        updateTransfer(tabId, transferId, { status: 'failed', detail: error?.message || String(error) })
        showToast('error', getT()('toast.downloadFailed', { name: entry.name }))
      }
    }
  }

  /**
   * 目录：先在用户选定的父目录下创建同名文件夹，再递归拉取远端所有文件并保持相对路径；
   * 进度按总字节数（无字节时退回文件个数）计算，记录里显示 [已完成/总数] 与百分比。
   */
  const downloadFolder = async ({ tabId, connectionId, entry, parentHandle }) => {
    const transferId = makeId()
    addTransfer(tabId, {
      id: transferId, kind: 'download', name: `${entry.name}/`, progress: 0, status: 'downloading', detail: '',
      filesDone: 0, filesTotal: 0, bytesDone: 0, bytesTotal: 0,
    })
    const controller = new AbortController()
    downloadAborters.set(transferId, { tabId, abort: () => controller.abort() })
    try {
      const listing = await api.walkFiles(connectionId, entry.path)
      const files = Array.isArray(listing?.files) ? listing.files : []
      const totalBytes = Number(listing?.totalBytes) || 0
      updateTransfer(tabId, transferId, { filesTotal: files.length, bytesTotal: totalBytes })
      const rootHandle = await parentHandle.getDirectoryHandle(entry.name, { create: true })
      if (files.length === 0) {
        downloadAborters.delete(transferId)
        updateTransfer(tabId, transferId, { progress: 1, status: 'done' })
        showToast('success', getT()('toast.downloadedFolderEmpty', { name: entry.name }))
        return
      }
      let bytesDone = 0
      let filesDone = 0
      for (const file of files) {
        if (controller.signal.aborted) throw Object.assign(new Error('已取消'), { name: 'AbortError' })
        const segments = file.relativePath.split('/').filter(Boolean)
        const fileName = segments.pop()
        let dirHandle = rootHandle
        for (const segment of segments) dirHandle = await dirHandle.getDirectoryHandle(segment, { create: true })
        const fileHandle = await dirHandle.getFileHandle(fileName, { create: true })
        const response = await fetch(api.downloadUrl(connectionId, file.path), { signal: controller.signal })
        if (!response.ok) throw new Error(`${fileName}: ${await describeHttpFailure(response)}`)
        const writable = await fileHandle.createWritable()
        try {
          await streamToWritable(
            response,
            writable,
            (bytes) => {
              bytesDone += bytes
              updateTransfer(tabId, transferId, {
                bytesDone,
                progress: totalBytes > 0 ? Math.min(0.99, bytesDone / totalBytes) : Math.min(0.99, filesDone / files.length),
              })
            },
            controller.signal,
          )
          await writable.close()
        } catch (error) {
          try {
            await writable.abort()
          } catch {}
          throw error
        }
        filesDone += 1
        updateTransfer(tabId, transferId, {
          filesDone,
          bytesDone,
          progress: Math.min(0.99, totalBytes > 0 ? bytesDone / totalBytes : filesDone / files.length),
        })
      }
      downloadAborters.delete(transferId)
      updateTransfer(tabId, transferId, { progress: 1, status: 'done' })
      showToast('success', getT()('toast.downloadedFolder', { name: entry.name, count: files.length }))
    } catch (error) {
      downloadAborters.delete(transferId)
      if (error?.name === 'AbortError') {
        updateTransfer(tabId, transferId, { status: 'canceled' })
      } else {
        updateTransfer(tabId, transferId, { status: 'failed', detail: error?.message || String(error) })
        showToast('error', getT()('toast.downloadFailed', { name: entry.name }))
      }
    }
  }

  /** 下载入口：先弹保存位置选择器，选好后才开始传输（文件/目录都支持）。 */
  const downloadRemoteFile = async (tabId, entry) => {
    const tab = currentTab(tabId)
    if (!tab || !tab.connectionId || !entry?.path) return
    const t = getT()
    const connectionId = tab.connectionId
    if (entry.type === 'dir') {
      if (typeof window.showDirectoryPicker !== 'function') {
        showToast('error', t('toast.downloadFolderUnsupported'))
        return
      }
      let parentHandle
      try {
        parentHandle = await window.showDirectoryPicker({ mode: 'readwrite' })
      } catch (error) {
        if (error?.name === 'AbortError') return
        showToast('error', `${t('toast.downloadFailed')}: ${error?.message || String(error)}`)
        return
      }
      await downloadFolder({ tabId, connectionId, entry, parentHandle })
      return
    }
    if (typeof window.showSaveFilePicker === 'function') {
      let handle
      try {
        handle = await window.showSaveFilePicker({ suggestedName: entry.name })
      } catch (error) {
        if (error?.name === 'AbortError') return
        showToast('error', `${t('toast.downloadFailed')}: ${error?.message || String(error)}`)
        return
      }
      await downloadSingleFile({ tabId, connectionId, entry, handle })
      return
    }
    // 老环境退回浏览器下载：无法先选位置也无法在页面里显示百分比。
    const anchor = document.createElement('a')
    anchor.href = api.downloadUrl(connectionId, entry.path)
    anchor.download = entry.name
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    showToast('success', t('toast.downloadStarted', { name: entry.name }))
  }

  const saveSession = async (form, connectAfter) => {
    const payload = {
      id: form.id,
      name: form.name,
      host: form.host,
      port: Number(form.port),
      username: form.username,
      authType: form.authType,
      privateKeyPath: form.privateKeyPath,
      startDir: form.startDir,
      folderId: form.folderId || null,
      rememberPassword: form.rememberPassword,
    }
    const result = await api.saveSession(payload, { password: form.password, passphrase: form.passphrase })
    await refreshSessions({ silent: true })
    // “不保存密码”或凭据库不可用时，本次连接仍需带上刚输入的密码。
    if (connectAfter) openTab(result.session, { password: form.password, passphrase: form.passphrase })
    return result.session
  }

  const deleteSession = async (session) => {
    await api.deleteSession(session.id)
    await refreshSessions({ silent: true })
  }

  const stopDetachPoll = () => {
    if (detachPollTimer) {
      clearInterval(detachPollTimer)
      detachPollTimer = null
    }
  }

  /** 独立窗口关闭或点了“还原到 DSH”后，把 DSH 面板里的终端重新附着到原连接。 */
  const finishDetachRestore = async () => {
    stopDetachPoll()
    if (!state.detached?.active) return
    let snapshot = null
    try {
      const result = await api.detachResult()
      snapshot = result?.snapshot || null
    } catch {}

    const previousTabs = state.tabs
    const oldById = new Map(previousTabs.map((tab) => [tab.id, tab]))
    // 空标签也是合法快照（在独立窗口里把所有标签都关了）；只有拿不到快照时才退回本地标签。
    const sourceTabs = snapshot ? (Array.isArray(snapshot.tabs) ? snapshot.tabs : []) : previousTabs.map((tab) => detachSnapshot().tabs.find((item) => item.id === tab.id)).filter(Boolean)
    const tabs = sourceTabs.map((raw) => {
      const old = oldById.get(raw.id)
      const connected = raw.status === 'connected' && Boolean(raw.connectionId)
      return {
        ...(old || {}),
        id: raw.id,
        sessionId: raw.sessionId,
        title: raw.title,
        subtitle: raw.subtitle,
        connectionId: raw.connectionId || null,
        status: connected ? 'connected' : 'closed',
        error: connected ? '' : (old?.error || ''),
        initialDir: raw.initialDir || old?.initialDir || '',
        filePanelOpen: Boolean(raw.filePanelOpen),
        closing: false,
        files: { ...emptyFiles(), path: raw.filesPath || '' },
        transfers: [],
      }
    })
    const keepIds = new Set(tabs.map((tab) => tab.id))
    for (const old of previousTabs) {
      if (!keepIds.has(old.id)) {
        abortTransfersForTab(old.id)
        disposeTerminalSession(old.id)
      }
    }
    const fontSize = Number.isFinite(Number(snapshot?.fontSize)) ? Math.min(24, Math.max(10, Math.round(Number(snapshot.fontSize)))) : state.fontSize
    const activeTabId = tabs.some((tab) => tab.id === snapshot?.activeTabId) ? snapshot.activeTabId : tabs[0]?.id ?? null
    set({ detached: { active: false, token: null }, tabs, activeTabId, fontSize })
    for (const tab of tabs) {
      if (tab.status !== 'connected' || !tab.connectionId) continue
      const session = getTerminalSession(tab.id, fontSize)
      session.reset()
      session.connect(tab.connectionId)
    }
    refreshSessions({ silent: true })
    showToast('success', getT()('detach.restored'))
  }

  const startDetachPoll = () => {
    stopDetachPoll()
    detachPollTimer = setInterval(async () => {
      if (!state.detached?.active) return
      try {
        const status = await api.detachStatus()
        if (!status?.active) finishDetachRestore()
      } catch {}
    }, 900)
  }

  /** 把当前所有标签交给独立窗口；先关闭 DSH 侧 WebSocket，避免两个窗口争抢同一终端。 */
  const detachWorkspace = async () => {
    const t = getT()
    if (state.detached?.active || detachedWindow) return
    const tabs = state.tabs
    // 分离针对整个工作台：没有打开任何标签也能分离；只避开正在连接中的标签（连接尚未建立、无法交接）。
    if (!tabs.every((tab) => tab.status !== 'connecting')) {
      showToast('error', t('detach.notReady'))
      return
    }
    try {
      const result = await api.openDetached({
        tabs: tabs.map((tab) => ({
          id: tab.id,
          sessionId: tab.sessionId,
          title: tab.title,
          subtitle: tab.subtitle,
          connectionId: tab.connectionId,
          status: tab.status,
          initialDir: tab.initialDir || '',
          filePanelOpen: Boolean(tab.filePanelOpen),
          filesPath: tab.files?.path || '',
        })),
        activeTabId: state.activeTabId,
        fontSize: state.fontSize,
        theme: captureDetachTheme(),
      })
      for (const tab of tabs) getTerminalSession(tab.id, state.fontSize).closeSocket()
      set({ detached: { active: true, token: result?.token || null } })
      startDetachPoll()
    } catch (error) {
      showToast('error', `${t('detach.failed')}: ${error?.message || String(error)}`)
    }
  }

  const restoreDetached = async () => {
    if (!state.detached?.active) return
    try {
      await api.restoreDetached()
      finishDetachRestore()
    } catch (error) {
      showToast('error', `${getT()('detach.failed')}: ${error?.message || String(error)}`)
    }
  }

  /** 独立窗口启动时用 Host 传来的标签快照初始化 store。 */
  const hydrateDetached = (data) => {
    detachedWindow = true
    const tabs = (Array.isArray(data?.tabs) ? data.tabs : []).map((tab) => ({
      id: tab.id,
      sessionId: tab.sessionId,
      title: tab.title,
      subtitle: tab.subtitle,
      status: tab.status === 'connected' && tab.connectionId ? 'connected' : 'closed',
      error: '',
      connectionId: tab.connectionId || null,
      initialDir: tab.initialDir || '',
      filePanelOpen: Boolean(tab.filePanelOpen),
      closing: false,
      files: { ...emptyFiles(), path: tab.filesPath || '' },
      transfers: [],
    }))
    const activeTabId = tabs.find((tab) => tab.id === data?.activeTabId)?.id ?? tabs[0]?.id ?? null
    set({
      tabs,
      activeTabId,
      fontSize: Number.isFinite(Number(data?.fontSize)) ? Math.min(24, Math.max(10, Math.round(Number(data.fontSize)))) : state.fontSize,
      loading: false,
      detached: { active: false, token: null },
    })
    lastDetachSnapshot = JSON.stringify(detachSnapshot())
  }

  const dispose = () => {
    if (toastTimer) clearTimeout(toastTimer)
    stopDetachPoll()
    abortAllTransfers()
    for (const tab of state.tabs) {
      if (tab.connectionId) api.disconnect(tab.connectionId)
    }
    disposeAllTerminalSessions()
    listeners.clear()
    detachedWindow = false
  }

  return {
    subscribe,
    getState,
    ensureLoaded,
    refreshSessions,
    loadTabFiles,
    ensureTabFiles,
    openTab,
    closeTab,
    closeOtherTabs,
    closeAllTabs,
    duplicateTab,
    setActiveTab,
    toggleFiles,
    retryTab,
    onTabStatus,
    startUploads,
    cancelTransfer,
    downloadRemoteFile,
    setFontSize,
    setHighlight,
    createFolder,
    deleteFolder,
    moveItem,
    saveSession,
    deleteSession,
    showToast,
    detachWorkspace,
    restoreDetached,
    hydrateDetached,
    dispose,
  }
}
