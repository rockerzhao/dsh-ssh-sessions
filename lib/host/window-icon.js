import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const ICON_PATH = fileURLToPath(new URL('../../detach-icon.ico', import.meta.url))
const WM_GETICON = 0x007f
const WM_SETICON = 0x0080
const ICON_SMALL = 0n
const ICON_BIG = 1n
const IMAGE_ICON = 1
const LR_LOADFROMFILE = 0x10
const SM_CXICON = 11
const SM_CXSMICON = 49
const DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4

let api

/**
 * Chrome/Edge 的 `--app` 窗口把网页 favicon 当成窗口图标，但它会先把 favicon 缩成
 * 很小的位图再放大，任务栏上明显发糊。这里用 Win32 把窗口图标换成插件自带的多尺寸
 * .ico 中对应系统 DPI 的帧（Windows 任务栏直接按该尺寸显示，不再放大 favicon）。
 * 只在 Windows 上可用；其他平台返回 null，不影响分离窗口本身。
 */
function loadWin32() {
  if (api !== undefined) return api
  api = null
  if (process.platform !== 'win32') return api
  try {
    const require = createRequire(import.meta.url)
    const koffi = require('koffi')
    const user32 = koffi.load('user32.dll')
    // 句柄统一按 uintptr_t 传递：不注册具名类型，插件热重载时不会和 koffi 的类型表冲突。
    api = {
      FindWindowExW: user32.func('uintptr_t __stdcall FindWindowExW(uintptr_t parent, uintptr_t childAfter, const char16_t *cls, const char16_t *title)'),
      GetWindowThreadProcessId: user32.func('uint32_t __stdcall GetWindowThreadProcessId(uintptr_t hwnd, _Out_ uint32_t *pid)'),
      GetWindowTextW: user32.func('int __stdcall GetWindowTextW(uintptr_t hwnd, _Out_ char16_t *buf, int max)'),
      LoadImageW: user32.func('uintptr_t __stdcall LoadImageW(uintptr_t hinst, const char16_t *name, uint32_t type, int cx, int cy, uint32_t flags)'),
      SendMessageW: user32.func('intptr_t __stdcall SendMessageW(uintptr_t hwnd, uint32_t msg, uintptr_t wparam, uintptr_t lparam)'),
      GetSystemMetrics: user32.func('int __stdcall GetSystemMetrics(int idx)'),
      SetThreadDpiAwarenessContext: user32.func('uintptr_t __stdcall SetThreadDpiAwarenessContext(intptr_t ctx)'),
    }
  } catch {
    api = null
  }
  return api
}

/** 找到属于指定浏览器进程的可见顶层窗口（Chrome 与 Edge 都是 Chrome_WidgetWin_1）。 */
function findBrowserWindow(win32, pid) {
  for (let hwnd = 0; ;) {
    hwnd = win32.FindWindowExW(0, hwnd, 'Chrome_WidgetWin_1', null)
    if (!hwnd) return null
    const owner = [0]
    win32.GetWindowThreadProcessId(hwnd, owner)
    if (owner[0] !== pid) continue
    const title = new Uint16Array(256)
    if (win32.GetWindowTextW(hwnd, title, 255) > 0) return hwnd
  }
}

/** 任务栏/标题栏需要的实际图标像素（随系统缩放变化，例如 175% 为 56 与 28）。 */
function iconSizes(win32) {
  const previous = win32.SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2)
  try {
    return {
      big: win32.GetSystemMetrics(SM_CXICON) || 32,
      small: win32.GetSystemMetrics(SM_CXSMICON) || 16,
    }
  } finally {
    win32.SetThreadDpiAwarenessContext(previous)
  }
}

const iconCache = new Map()

function loadIcons(win32, sizes) {
  const key = `${sizes.big}x${sizes.small}`
  if (iconCache.has(key)) return iconCache.get(key)
  const big = win32.LoadImageW(0, ICON_PATH, IMAGE_ICON, sizes.big, sizes.big, LR_LOADFROMFILE)
  const small = win32.LoadImageW(0, ICON_PATH, IMAGE_ICON, sizes.small, sizes.small, LR_LOADFROMFILE)
  const icons = { big, small }
  iconCache.set(key, icons)
  return icons
}

/**
 * 给分离窗口设置清晰的任务栏图标，返回是否找到了窗口。
 * 每次调用都会检查当前窗口图标；Chrome 若又换回 favicon，就重新设置。
 */
export function applyDetachedWindowIcon(pid) {
  const win32 = loadWin32()
  if (!win32 || !Number.isInteger(pid) || pid <= 0) return false
  const hwnd = findBrowserWindow(win32, pid)
  if (!hwnd) return false
  const icons = loadIcons(win32, iconSizes(win32))
  if (!icons.big) return false
  const current = Number(win32.SendMessageW(hwnd, WM_GETICON, ICON_BIG, 0))
  if (current === Number(icons.big)) return true
  win32.SendMessageW(hwnd, WM_SETICON, ICON_BIG, icons.big)
  if (icons.small) win32.SendMessageW(hwnd, WM_SETICON, ICON_SMALL, icons.small)
  return true
}
