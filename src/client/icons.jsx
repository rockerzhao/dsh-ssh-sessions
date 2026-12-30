import * as React from 'react'

function Svg({ size = 16, children, viewBox = '0 0 24 24' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block', flex: '0 0 auto' }}
    >
      {children}
    </svg>
  )
}

export function IconServer({ size = 16 }) {
  return (
    <Svg size={size}>
      <rect x="3.5" y="4" width="17" height="7" rx="2" />
      <rect x="3.5" y="13" width="17" height="7" rx="2" />
      <path d="M7 7.5h.01M7 16.5h.01M11 7.5h5M11 16.5h5" />
    </Svg>
  )
}

export function IconTerminal({ size = 16 }) {
  return (
    <Svg size={size}>
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <path d="M7 9.5l3 2.5-3 2.5M12.5 14.5H17" />
    </Svg>
  )
}

export function IconFolder({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.5z" />
    </Svg>
  )
}

export function IconFolderPlus({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.5z" />
      <path d="M12 11.5v5M9.5 14h5" />
    </Svg>
  )
}

export function IconFile({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M6 3.5h7.5L18 8v12a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 20V5a1.5 1.5 0 0 1 1-1.5z" />
      <path d="M13.5 3.5V8H18" />
    </Svg>
  )
}

export function IconUpload({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M12 16V4.5M7.5 9L12 4.5 16.5 9M4.5 15.5v2.5A1.5 1.5 0 0 0 6 19.5h12a1.5 1.5 0 0 0 1.5-1.5v-2.5" />
    </Svg>
  )
}

export function IconDownload({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M12 4v11.5M7.5 11L12 15.5 16.5 11M4.5 15.5v2.5A1.5 1.5 0 0 0 6 19.5h12a1.5 1.5 0 0 0 1.5-1.5v-2.5" />
    </Svg>
  )
}

export function IconRefresh({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4" />
    </Svg>
  )
}

export function IconArrowUp({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </Svg>
  )
}

export function IconPlus({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  )
}

export function IconClose({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Svg>
  )
}

export function IconEdit({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M4 20l4.2-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20zM13.8 7.2l3 3" />
    </Svg>
  )
}

export function IconTrash({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 11.6a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7M10 11v5M14 11v5" />
    </Svg>
  )
}

export function IconChevronRight({ size = 14 }) {
  return (
    <Svg size={size}>
      <path d="M9 5l7 7-7 7" />
    </Svg>
  )
}

export function IconChevronDown({ size = 14 }) {
  return (
    <Svg size={size}>
      <path d="M5 9l7 7 7-7" />
    </Svg>
  )
}

export function IconAlert({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M12 4l9 15.5H3L12 4zM12 10v4.5M12 17.2h.01" />
    </Svg>
  )
}

export function IconCheck({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Svg>
  )
}

export function IconSearch({ size = 16 }) {
  return (
    <Svg size={size}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L20 20" />
    </Svg>
  )
}

export function IconMore({ size = 16 }) {
  return (
    <Svg size={size}>
      <circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function IconDetach({ size = 16 }) {
  return (
    <Svg size={size}>
      <rect x="3" y="8" width="12" height="12" rx="2" />
      <path d="M8 8V5.5A2.5 2.5 0 0 1 10.5 3h8A2.5 2.5 0 0 1 21 5.5v8a2.5 2.5 0 0 1-2.5 2.5H16" />
    </Svg>
  )
}

/** Moba 风格的文件类型图标：文件夹与按扩展名区分的彩色文件图标。 */
export function FileTypeIcon({ entry, size = 18 }) {
  const name = String(entry?.name || '')
  const isDir = entry?.type === 'dir'
  if (isDir) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'block', flex: '0 0 auto' }}>
        <path
          d="M2.8 6.4A1.9 1.9 0 0 1 4.7 4.5h4.5l1.9 2.1h7.2a1.9 1.9 0 0 1 1.9 1.9v9.1a1.9 1.9 0 0 1-1.9 1.9H4.7a1.9 1.9 0 0 1-1.9-1.9V6.4z"
          fill="#f2b632"
          stroke="#cf9619"
          strokeWidth="1.1"
        />
        <path d="M3 8.9h18v1.3H3z" fill="#ffd45c" />
      </svg>
    )
  }
  const ext = (name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '').toLowerCase()
  const styles = [
    { match: ['sh', 'bash', 'zsh', 'ksh', 'fish', 'ps1', 'bat', 'cmd'], label: '$_', color: '#37d67a', bg: '#e9f9ef' },
    { match: ['py', 'pyw'], label: 'PY', color: '#2f7fd6', bg: '#e8f1fc' },
    { match: ['go'], label: 'GO', color: '#00a7d0', bg: '#e4f7fb' },
    { match: ['js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx'], label: 'JS', color: '#b8860b', bg: '#fff6d6' },
    { match: ['json', 'yaml', 'yml', 'toml', 'ini', 'conf', 'cfg', 'xml', 'properties', 'env'], label: '{}', color: '#9b6df0', bg: '#f2ecfe' },
    { match: ['zip', 'tar', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar'], label: 'ZIP', color: '#e0892b', bg: '#fdf0e0' },
    { match: ['rpm', 'deb', 'msi', 'exe', 'pkg', 'apk'], label: 'PKG', color: '#b5653a', bg: '#f8e9df' },
    { match: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico'], label: 'IMG', color: '#d4558a', bg: '#fce8f0' },
    { match: ['mp4', 'mkv', 'avi', 'mov', 'flv', 'mp3', 'wav', 'flac'], label: 'MED', color: '#c25ad1', bg: '#f7e9fa' },
    { match: ['pdf'], label: 'PDF', color: '#d94848', bg: '#fdeaea' },
    { match: ['log', 'txt', 'md', 'csv', 'out'], label: 'TXT', color: '#4a8fe0', bg: '#eaf3fd' },
    { match: ['go', 'java', 'c', 'h', 'cpp', 'rs', 'rb', 'php', 'sql', 'html', 'css'], label: '</>', color: '#2a9d8f', bg: '#e3f6f3' },
  ]
  const matched = styles.find((style) => style.match.includes(ext))
  const color = matched?.color || '#8a94a6'
  const bg = matched?.bg || '#eef0f4'
  const label = matched?.label || (ext ? ext.slice(0, 3).toUpperCase() : 'FILE')
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'block', flex: '0 0 auto' }}>
      <path
        d="M5.6 2.6h7.6L18.8 8v12a1.4 1.4 0 0 1-1.4 1.4H6a1.4 1.4 0 0 1-1.4-1.4V4.4A1.8 1.8 0 0 1 5.6 2.6z"
        fill={bg}
        stroke={color}
        strokeWidth="1.2"
      />
      <path d="M13.2 2.6V8h4.9" fill="none" stroke={color} strokeWidth="1.2" />
      <text
        x="11.6"
        y="16.1"
        textAnchor="middle"
        fontSize={label.length > 3 ? 5 : label.length === 3 ? 5.8 : 7.2}
        fontWeight="700"
        fontFamily="'Segoe UI', Arial, sans-serif"
        fill={color}
      >
        {label}
      </text>
    </svg>
  )
}
