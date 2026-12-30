/**
 * 插件样式：背景/边框/文字来自 DSH 主题 token（--dsw-alias-*），
 * 强调色（图标、按钮、进度、焦点）统一用插件自己的 --ssh-accent 蓝色，
 * 因为 DSH 的 brand-primary 在深色主题下是中性的近白色，不能作为彩色强调色。
 * 括号里的值只是 token 缺失时的兜底。类名统一 ssh- 前缀，避免影响宿主 UI。
 */
export const CSS = `
.ssh-root {
  --ssh-sidebar-w: 248px;
  --ssh-files-w: 292px;
  --ssh-accent: #4da3ff;
  display: flex;
  height: 100%;
  width: 100%;
  min-height: 0;
  overflow: hidden;
  position: relative;
  color: var(--dsw-alias-label-primary, #1f2328);
  background: var(--dsw-alias-bg-base, #ffffff);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.4;
}
.ssh-root *, .ssh-root *::before, .ssh-root *::after { box-sizing: border-box; }
.ssh-root button { font-family: inherit; }
.ssh-root svg { flex: 0 0 auto; }
.ssh-root-detached { width: 100%; height: 100%; }

/* ---------- 会话侧栏 ---------- */
.ssh-sidebar {
  width: var(--ssh-sidebar-w);
  flex: 0 0 var(--ssh-sidebar-w);
  display: flex;
  flex-direction: column;
  min-height: 0;
  position: relative;
  background: var(--dsw-alias-bg-layer-1, #f6f7f9);
  border-right: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
}
.ssh-sidebar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 10px 8px 14px;
}
.ssh-sidebar-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 13px;
  letter-spacing: 0.01em;
}
.ssh-session-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ssh-session-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 8px;
  border-radius: 8px;
  cursor: pointer;
  outline: none;
  border: 1px solid transparent;
  min-width: 0;
  user-select: none;
}
.ssh-session-item:hover { background: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.12)); }
.ssh-session-item:focus-visible { border-color: var(--ssh-accent, #4da3ff); }
.ssh-session-avatar {
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  background: color-mix(in srgb, var(--ssh-accent, #4da3ff) 14%, transparent);
  color: var(--ssh-accent, #4da3ff);
}
.ssh-session-text { display: flex; flex-direction: column; min-width: 0; flex: 1; gap: 1px; }
.ssh-session-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.ssh-session-sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.95));
}
.ssh-session-actions { display: flex; gap: 2px; opacity: 0.45; transition: opacity 0.12s ease; flex: 0 0 auto; }
.ssh-session-item:hover .ssh-session-actions,
.ssh-session-item:focus-within .ssh-session-actions { opacity: 1; }
.ssh-note {
  margin: 0 10px 6px;
  padding: 7px 9px;
  border-radius: 7px;
  font-size: 11.5px;
  color: var(--dsw-alias-state-warn-primary, #b7791f);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #b7791f) 10%, transparent);
}

/* ---------- 通用按钮 ---------- */
.ssh-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #667085);
  cursor: pointer;
  text-decoration: none;
  flex: 0 0 auto;
}
.ssh-icon-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.14)));
  color: var(--dsw-alias-label-primary, #1f2328);
}
.ssh-icon-btn.is-on {
  color: var(--ssh-accent, #4da3ff);
  background: color-mix(in srgb, var(--ssh-accent, #4da3ff) 12%, transparent);
}
.ssh-icon-btn:disabled { opacity: 0.4; cursor: default; }
.ssh-icon-btn-sm { width: 24px; height: 24px; }
.ssh-icon-btn-xs { width: 20px; height: 20px; }
.ssh-root button:focus-visible,
.ssh-root a:focus-visible { outline: 2px solid var(--ssh-accent, #4da3ff); outline-offset: 1px; }
.ssh-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  border-radius: 7px;
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.35));
  background: transparent;
  color: var(--dsw-alias-label-primary, #1f2328);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.ssh-btn:hover { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, #eceef2)); }
.ssh-btn:disabled { opacity: 0.55; cursor: default; }
.ssh-btn-primary {
  border-color: transparent;
  color: #ffffff;
  background: var(--ssh-accent, #4da3ff);
  font-weight: 600;
}
.ssh-btn-primary:hover {
  background: color-mix(in srgb, var(--ssh-accent, #4da3ff) 80%, #000000);
}
.ssh-btn-sm { height: 26px; padding: 0 9px; font-size: 12px; }
.ssh-link-btn {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--ssh-accent, #4da3ff);
  cursor: pointer;
  font: inherit;
  font-size: 11.5px;
  flex: 0 0 auto;
}

/* ---------- 工作区与标签栏 ---------- */
.ssh-workspace {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--dsw-alias-bg-base, #ffffff);
}
.ssh-workspace-body { flex: 1; min-height: 0; position: relative; }
.ssh-tabbar {
  display: flex;
  align-items: stretch;
  gap: 4px;
  height: 38px;
  flex: 0 0 38px;
  padding: 0 8px 0 6px;
  background: var(--dsw-alias-bg-layer-1, #f6f7f9);
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
}
.ssh-tabs-scroll {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: flex-end;
  gap: 2px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
}
.ssh-tabs-empty-label {
  align-self: center;
  padding-left: 8px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #667085);
  white-space: nowrap;
}
.ssh-tab {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  max-width: 220px;
  min-width: 96px;
  padding: 0 4px 0 10px;
  border-radius: 8px 8px 0 0;
  cursor: pointer;
  color: var(--dsw-alias-label-secondary, #667085);
  border: 1px solid transparent;
  border-bottom: none;
  flex: 0 1 auto;
  outline: none;
}
.ssh-tab:hover { color: var(--dsw-alias-label-primary, #1f2328); background: color-mix(in srgb, var(--dsw-alias-bg-base, #fff) 55%, transparent); }
.ssh-tab:focus-visible { outline: 2px solid var(--ssh-accent, #4da3ff); outline-offset: -2px; }
.ssh-tab.is-active {
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #1f2328);
  border-color: var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
  position: relative;
}
.ssh-tab.is-active::after {
  content: '';
  position: absolute;
  left: 8px;
  right: 8px;
  top: -1px;
  height: 2px;
  border-radius: 2px;
  background: var(--ssh-accent, #4da3ff);
}
.ssh-tab-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; flex: 1; min-width: 0; }
.ssh-tab-close {
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  opacity: 0.65;
  flex: 0 0 auto;
}
.ssh-tab-close:hover { opacity: 1; background: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.16)); }
.ssh-status-dot { width: 7px; height: 7px; border-radius: 50%; flex: 0 0 7px; background: var(--dsw-alias-state-idle-primary, #9aa1ad); }
.ssh-status-dot.is-connected { background: var(--dsw-alias-state-success-primary, #2f9e44); }
.ssh-status-dot.is-connecting { background: var(--dsw-alias-state-warn-primary, #b7791f); animation: ssh-pulse 1.1s ease-in-out infinite; }
.ssh-status-dot.is-error, .ssh-status-dot.is-closed { background: var(--dsw-alias-state-error-primary, #d93f3f); }
@keyframes ssh-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
.ssh-tabbar-actions { display: flex; align-items: center; gap: 2px; flex: 0 0 auto; }
.ssh-empty {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  text-align: center;
  padding: 32px;
}
.ssh-empty-art {
  width: 64px;
  height: 64px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--ssh-accent, #4da3ff) 12%, transparent);
  color: var(--ssh-accent, #4da3ff);
}
.ssh-empty h2 { margin: 0; font-size: 18px; font-weight: 600; }
.ssh-empty p { margin: 0; color: var(--dsw-alias-label-secondary, #667085); max-width: 380px; }

/* ---------- 标签内容与终端 ---------- */
.ssh-tab-body { position: absolute; inset: 0; display: flex; min-width: 0; min-height: 0; }
.ssh-term-shell { position: relative; flex: 1; min-width: 0; min-height: 0; display: flex; background: var(--dsw-alias-bg-base, #ffffff); overflow: hidden; }
.ssh-term-mount { flex: 1; min-width: 0; min-height: 0; padding: 8px 2px 6px 10px; overflow: hidden; display: flex; }
.ssh-term-screen { flex: 1; min-width: 0; min-height: 0; }
.ssh-term-screen .xterm { height: 100%; }
.ssh-term-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base, #ffffff) 78%, transparent);
  backdrop-filter: blur(2px);
  z-index: 3;
}
.ssh-term-card {
  max-width: 420px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  text-align: center;
  padding: 20px 22px;
  border-radius: 12px;
  background: var(--dsw-alias-bg-overlay, #ffffff);
  border: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
  box-shadow: 0 10px 30px color-mix(in srgb, var(--dsw-alias-label-primary, #000000) 16%, transparent);
}
.ssh-term-card-title { font-weight: 600; display: flex; align-items: center; gap: 8px; }
.ssh-term-card-detail { color: var(--dsw-alias-label-secondary, #667085); word-break: break-word; font-size: 12.5px; }
.ssh-term-card-actions { display: flex; gap: 8px; margin-top: 4px; flex-wrap: wrap; justify-content: center; }
.ssh-spinner {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid color-mix(in srgb, var(--ssh-accent, #4da3ff) 25%, transparent);
  border-top-color: var(--ssh-accent, #4da3ff);
  animation: ssh-spin 0.8s linear infinite;
  display: inline-block;
  flex: 0 0 auto;
}
.ssh-spinner-sm { width: 12px; height: 12px; border-width: 2px; }
@keyframes ssh-spin { to { transform: rotate(360deg); } }

/* ---------- SFTP 文件面板 ---------- */
.ssh-files {
  width: var(--ssh-files-w);
  flex: 0 0 var(--ssh-files-w);
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--dsw-alias-bg-layer-1, #f6f7f9);
  border-right: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
  position: relative;
}
.ssh-files.is-drop {
  box-shadow: inset 0 0 0 2px var(--ssh-accent, #4da3ff);
  background: color-mix(in srgb, var(--ssh-accent, #4da3ff) 6%, var(--dsw-alias-bg-layer-1, #f6f7f9));
}
.ssh-files-head { display: flex; align-items: center; gap: 8px; padding: 9px 10px 4px 12px; min-width: 0; }
.ssh-files-title { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 12px; flex: 0 0 auto; }
.ssh-files-host {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, #667085);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  min-width: 0;
  text-align: right;
}
.ssh-files-toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 6px 6px 8px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
}
.ssh-spacer { flex: 1; }
.ssh-upload-btn { height: 24px; padding: 0 6px; gap: 3px; font-size: 11px; }
.ssh-breadcrumb {
  display: flex;
  align-items: center;
  gap: 1px;
  padding: 6px 10px;
  overflow-x: auto;
  white-space: nowrap;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, #667085);
  scrollbar-width: thin;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
}
.ssh-crumb {
  border: none;
  background: transparent;
  padding: 2px 5px;
  border-radius: 5px;
  color: inherit;
  cursor: pointer;
  font: inherit;
  flex: 0 0 auto;
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ssh-crumb:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.14)); color: var(--dsw-alias-label-primary, #1f2328); }
.ssh-crumb.is-current { color: var(--dsw-alias-label-primary, #1f2328); font-weight: 500; cursor: default; }
.ssh-crumb-sep { opacity: 0.55; flex: 0 0 auto; display: inline-flex; }
.ssh-file-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 6px 8px;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.ssh-file-list.is-loading { opacity: 0.6; transition: opacity 0.12s ease; }
.ssh-file-row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  padding: 0 4px 0 8px;
  border-radius: 6px;
  min-width: 0;
  user-select: none;
  outline: none;
}
.ssh-file-row.is-dir { cursor: pointer; }
.ssh-file-row.is-dir:focus-visible { box-shadow: inset 0 0 0 1px var(--ssh-accent, #4da3ff); }
.ssh-file-row:hover { background: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.12)); }
.ssh-file-row[draggable="true"] { cursor: grab; }
.ssh-file-icon { display: flex; color: var(--dsw-alias-label-secondary, #667085); flex: 0 0 auto; }
.ssh-file-row.is-dir .ssh-file-icon { color: color-mix(in srgb, var(--ssh-accent, #4da3ff) 82%, var(--dsw-alias-label-secondary, #667085)); }
.ssh-file-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; }
.ssh-file-size { flex: 0 0 auto; font-size: 11px; color: var(--dsw-alias-label-secondary, #667085); font-variant-numeric: tabular-nums; margin-left: auto; }
.ssh-file-dl { opacity: 0.45; transition: opacity 0.12s ease; }
.ssh-file-row:hover .ssh-file-dl, .ssh-file-row:focus-within .ssh-file-dl { opacity: 1; }
.ssh-files-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 20px;
  color: var(--dsw-alias-label-secondary, #667085);
  font-size: 12px;
  text-align: center;
}
.ssh-drop-tip {
  margin: 0 10px 8px;
  padding: 7px 9px;
  border-radius: 7px;
  border: 1px dashed color-mix(in srgb, var(--ssh-accent, #4da3ff) 45%, transparent);
  color: var(--dsw-alias-label-secondary, #667085);
  font-size: 11px;
  text-align: center;
  background: color-mix(in srgb, var(--ssh-accent, #4da3ff) 4%, transparent);
}
.ssh-files.is-drop .ssh-drop-tip {
  color: var(--ssh-accent, #4da3ff);
  border-color: var(--ssh-accent, #4da3ff);
  background: color-mix(in srgb, var(--ssh-accent, #4da3ff) 10%, transparent);
}
.ssh-files-error {
  margin: 6px 10px;
  padding: 7px 9px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #d93f3f) 12%, transparent);
  color: var(--dsw-alias-state-error-primary, #d93f3f);
  font-size: 11.5px;
  display: flex;
  gap: 6px;
  align-items: flex-start;
  word-break: break-word;
}
.ssh-newfolder { display: flex; gap: 4px; align-items: center; padding: 6px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22)); }
.ssh-newfolder .ssh-input { flex: 1; min-width: 0; }

/* ---------- 输入框 ---------- */
.ssh-input {
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--dsw-radius-md, 7px);
  border: 0.5px solid var(--dsw-alias-border-l4, rgba(128, 128, 128, 0.35));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary, #1f2328);
  font: inherit;
  font-size: 13px;
  outline: none;
}
.ssh-input::placeholder { color: var(--dsw-alias-label-tertiary, #8a8f98); }
.ssh-input:focus {
  border-color: var(--ssh-accent, #4da3ff);
}
.ssh-input:disabled { opacity: 0.55; }
.ssh-input-sm { height: 26px; font-size: 12px; padding: 0 8px; }

/* ---------- 传输列表 ---------- */
.ssh-transfers {
  flex: 0 0 auto;
  max-height: 168px;
  overflow-y: auto;
  border-top: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
  background: var(--dsw-alias-bg-layer-1, #f6f7f9);
  padding: 6px 8px 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ssh-transfers-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary, #667085);
  padding: 0 2px;
}
.ssh-transfers-list { display: flex; flex-direction: column; gap: 7px; }
.ssh-transfer { display: flex; flex-direction: column; gap: 4px; }
.ssh-transfer-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.ssh-transfer-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; }
.ssh-transfer-count { font-size: 10.5px; color: var(--dsw-alias-label-tertiary, #8a8f98); flex: 0 0 auto; font-variant-numeric: tabular-nums; }
.ssh-transfer-pct { font-size: 11px; font-weight: 600; flex: 0 0 auto; font-variant-numeric: tabular-nums; color: var(--ssh-accent, #4da3ff); min-width: 34px; text-align: right; }
.ssh-transfer-pct.is-done { color: var(--dsw-alias-state-success-primary, #2f9e44); }
.ssh-transfer-pct.is-failed { color: var(--dsw-alias-state-error-primary, #d93f3f); }
.ssh-transfer-pct.is-canceled { color: var(--dsw-alias-label-secondary, #667085); }
.ssh-transfer-cancel { height: 20px; padding: 0 7px; font-size: 10.5px; flex: 0 0 auto; }
.ssh-transfer-sub { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 10.5px; color: var(--dsw-alias-label-secondary, #667085); font-variant-numeric: tabular-nums; }
.ssh-transfer-state { font-size: 10.5px; color: var(--dsw-alias-label-secondary, #667085); flex: 0 0 auto; }
.ssh-transfer-state.is-done { color: var(--dsw-alias-state-success-primary, #2f9e44); }
.ssh-transfer-state.is-failed { color: var(--dsw-alias-state-error-primary, #d93f3f); }
.ssh-progress { height: 4px; border-radius: 2px; background: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.18)); overflow: hidden; }
.ssh-progress-fill { height: 100%; border-radius: 2px; background: var(--ssh-accent, #4da3ff); transition: width 0.12s linear; }
.ssh-transfer.is-done .ssh-progress-fill { background: var(--dsw-alias-state-success-primary, #2f9e44); }
.ssh-transfer.is-failed .ssh-progress-fill { background: var(--dsw-alias-state-error-primary, #d93f3f); }
.ssh-transfer-error {
  font-size: 10.5px;
  color: var(--dsw-alias-state-error-primary, #d93f3f);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---------- 弹窗 ---------- */
.ssh-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.45));
  backdrop-filter: var(--dsw-mask-blur, blur(2px));
}
.ssh-modal {
  width: min(460px, 100%);
  max-height: calc(100vh - 48px);
  overflow-y: auto;
  background: var(--dsw-alias-bg-layer-2, #2b2d31);
  border: 0;
  border-radius: var(--dsw-radius-panel, 12px);
  box-shadow: var(--dsw-elevation-prominent, 0 16px 48px rgba(0, 0, 0, 0.3));
  padding: 0 0 18px;
}
.ssh-modal-sm { width: min(400px, 100%); }
.ssh-modal-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 18px 20px 10px; }
.ssh-modal-head h2 { margin: 0; font-size: 16px; line-height: 24px; font-weight: 500; }
.ssh-dialog-text { margin: 0 0 14px; padding: 0 20px; color: var(--dsw-alias-label-secondary, #667085); font-size: 13px; line-height: 1.55; }
.ssh-form { display: flex; flex-direction: column; gap: 11px; padding: 0 20px; }
.ssh-form-row { display: flex; gap: 10px; }
.ssh-grow { flex: 1; min-width: 0; }
.ssh-port { flex: 0 0 92px; }
.ssh-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.ssh-field > span { font-size: 12px; color: var(--dsw-alias-label-secondary, #667085); }
.ssh-check { display: flex; align-items: center; gap: 7px; font-size: 12px; color: var(--dsw-alias-label-secondary, #667085); cursor: pointer; }
.ssh-check input { accent-color: var(--ssh-accent, #4da3ff); }
.ssh-form-error {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  padding: 8px 10px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #d93f3f) 12%, transparent);
  color: var(--dsw-alias-state-error-primary, #d93f3f);
  font-size: 12px;
  word-break: break-word;
}
.ssh-modal-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 6px; flex-wrap: wrap; }
.ssh-modal-foot-right { display: flex; gap: 8px; margin-left: auto; }
.ssh-modal > .ssh-modal-foot { padding: 0 20px; }
.ssh-modal > .ssh-form-error { margin: 0 20px 12px; }

/* ---------- toast / 占位 ---------- */
.ssh-toast {
  position: absolute;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  z-index: 1300;
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
  background: var(--dsw-alias-bg-overlay, #ffffff);
  color: var(--dsw-alias-label-primary, #1f2328);
  font-size: 12.5px;
  box-shadow: 0 6px 20px color-mix(in srgb, var(--dsw-alias-label-primary, #000000) 18%, transparent);
  max-width: 70%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ssh-toast-error {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #d93f3f) 50%, transparent);
  color: var(--dsw-alias-state-error-primary, #d93f3f);
}
.ssh-muted { color: var(--dsw-alias-label-secondary, #667085); font-size: 12px; }
.ssh-pad { padding: 10px 8px; }
.ssh-error-row { display: flex; flex-direction: column; gap: 6px; padding: 10px 8px; color: var(--dsw-alias-state-error-primary, #d93f3f); font-size: 12px; word-break: break-word; }
.ssh-empty-mini {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
  padding: 24px 12px;
  color: var(--dsw-alias-label-secondary, #667085);
  font-size: 12px;
}
.ssh-empty-mini strong { color: var(--dsw-alias-label-primary, #1f2328); font-weight: 600; }
.ssh-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* ---------- 会话搜索与目录 ---------- */
.ssh-sidebar-head-actions { display: flex; align-items: center; gap: 2px; }
.ssh-search {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 10px 8px;
  padding: 0 8px;
  height: 30px;
  border: 0.5px solid var(--dsw-alias-border-l4, rgba(128, 128, 128, 0.3));
  border-radius: var(--dsw-radius-md, 7px);
  background: var(--dsw-alias-bg-layer-1, #f6f7f9);
  color: var(--dsw-alias-label-tertiary, #8a8f98);
}
.ssh-search:focus-within { border-color: var(--ssh-accent, #4da3ff); }
.ssh-search-input {
  flex: 1;
  min-width: 0;
  padding: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--dsw-alias-label-primary, #1f2328);
  font: inherit;
  font-size: 12px;
}
.ssh-search-input::placeholder { color: var(--dsw-alias-label-tertiary, #8a8f98); }
.ssh-search-clear {
  display: inline-flex;
  padding: 2px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.ssh-search-clear:hover { color: var(--dsw-alias-label-primary, #1f2328); }
.ssh-folder-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 4px 6px 8px;
  margin-bottom: 4px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
}
.ssh-folder-form-actions { display: flex; gap: 6px; justify-content: flex-end; }
.ssh-folder-row {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 6px 6px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-primary, #1f2328);
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  cursor: grab;
  user-select: none;
}
.ssh-folder-row:hover { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.12))); }
.ssh-folder-row.is-drop {
  background: color-mix(in srgb, var(--ssh-accent, #4da3ff) 16%, transparent);
  box-shadow: inset 0 0 0 1px var(--ssh-accent, #4da3ff);
}
.ssh-folder-actions { display: flex; gap: 1px; opacity: 0; transition: opacity 0.12s ease; flex: 0 0 auto; }
.ssh-folder-row:hover .ssh-folder-actions,
.ssh-folder-row:focus-within .ssh-folder-actions { opacity: 1; }
.ssh-folder-actions .ssh-icon-btn-xs { width: 18px; height: 18px; }
.ssh-folder-delete:hover { color: var(--dsw-alias-state-error-primary, #d93f3f); }
.ssh-folder-caret { display: inline-flex; color: var(--dsw-alias-label-tertiary, #8a8f98); }
.ssh-folder-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ssh-folder-count { font-size: 11px; color: var(--dsw-alias-label-tertiary, #8a8f98); font-variant-numeric: tabular-nums; }
.ssh-folder-empty { padding: 4px 10px 8px 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary, #667085); }
.ssh-group-label { padding: 8px 8px 4px; font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary, #667085); }
.ssh-root-drop {
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 10px;
  z-index: 5;
  padding: 8px 10px;
  border: 1px dashed var(--ssh-accent, #4da3ff);
  border-radius: 7px;
  text-align: center;
  font-size: 11.5px;
  color: var(--ssh-accent, #4da3ff);
  background: var(--dsw-alias-bg-layer-2, #2b2d31);
  box-shadow: var(--dsw-elevation-prominent, 0 6px 18px rgba(0, 0, 0, 0.25));
}
.ssh-root-drop.is-over {
  background: color-mix(in srgb, var(--ssh-accent, #4da3ff) 20%, var(--dsw-alias-bg-layer-2, #2b2d31));
}
.ssh-note-error {
  color: var(--dsw-alias-state-error-primary, #d93f3f);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #d93f3f) 12%, transparent);
}

/* ---------- Moba 风格文件悬停提示 ---------- */
.ssh-file-hover {
  position: fixed;
  z-index: 1400;
  max-width: min(520px, calc(100vw - 16px));
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: var(--dsw-radius-md, 8px);
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.35));
  background: var(--dsw-alias-bg-overlay, #f6f7f9);
  color: var(--dsw-alias-label-primary, #1f2328);
  box-shadow: var(--dsw-elevation-prominent, 0 6px 18px rgba(0, 0, 0, 0.25));
  pointer-events: none;
  white-space: nowrap;
  font-size: 12px;
  line-height: 1.5;
}
.ssh-file-hover-icon { display: inline-flex; flex: 0 0 auto; }
.ssh-file-hover-name { font-weight: 600; flex: 0 1 auto; overflow: hidden; text-overflow: ellipsis; }
.ssh-file-hover-meta {
  flex: 0 0 auto;
  color: var(--dsw-alias-label-secondary, #667085);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
}

/* ---------- 标签页菜单与字体大小 ---------- */
.ssh-menu-backdrop { position: fixed; inset: 0; z-index: 1100; background: transparent; }
.ssh-tab-menu {
  position: fixed;
  z-index: 1101;
  min-width: 170px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 1px;
  background: var(--dsw-alias-bg-layer-2, #2b2d31);
  border: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.24));
  border-radius: var(--dsw-radius-md, 10px);
  box-shadow: var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.3));
}
.ssh-menu-item {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 7px 10px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-primary, #1f2328);
  cursor: pointer;
  font: inherit;
  font-size: 12.5px;
  text-align: left;
  white-space: nowrap;
}
.ssh-menu-item:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.14)));
}
.ssh-menu-item:disabled { opacity: 0.4; cursor: default; }
.ssh-menu-sep { height: 1px; margin: 4px 6px; background: var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22)); }
.ssh-font-menu {
  position: fixed;
  z-index: 1101;
  width: 190px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--dsw-alias-bg-layer-2, #2b2d31);
  border: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.24));
  border-radius: var(--dsw-radius-md, 10px);
  box-shadow: var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.3));
}
.ssh-font-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary, #1f2328);
}
.ssh-font-value { color: var(--dsw-alias-label-secondary, #667085); font-variant-numeric: tabular-nums; }
.ssh-font-controls { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ssh-font-step { width: 32px; padding: 0; font-size: 15px; line-height: 1; }
.ssh-font-current { flex: 1; text-align: center; font-variant-numeric: tabular-nums; font-size: 13px; }
.ssh-font-btn { font-size: 11px; font-weight: 600; letter-spacing: 0; }
.ssh-sftp-toggle {
  height: 24px;
  padding: 0 8px;
  gap: 4px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
}
.ssh-sftp-toggle.is-on {
  border-color: var(--ssh-accent, #4da3ff);
  color: var(--ssh-accent, #4da3ff);
  background: color-mix(in srgb, var(--ssh-accent, #4da3ff) 12%, transparent);
}
.ssh-restore-toggle {
  border-color: var(--ssh-accent, #4da3ff);
  color: var(--ssh-accent, #4da3ff);
}

/* 窄容器适配：先收窄侧栏和文件面板，极窄时隐藏会话头像 */
@media (max-width: 900px) {
  .ssh-sidebar { width: 210px; flex-basis: 210px; }
  .ssh-files { width: 240px; flex-basis: 240px; }
}
@media (max-width: 700px) {
  .ssh-sidebar { width: 176px; flex-basis: 176px; }
  .ssh-files { width: 200px; flex-basis: 200px; }
  .ssh-session-avatar { display: none; }
  .ssh-session-item { padding: 7px 6px; gap: 6px; }
}
`
