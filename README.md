# SSH 会话（dsh-ssh-sessions）

仿 MobaXterm 的 DSH 插件：保存 SSH 会话，多标签交互终端（选中即复制、右键粘贴、日志关键字高亮），以及按需展开的 SFTP 文件面板（彩色文件图标、悬停详情、拖拽上传、带百分比进度的上传/下载）。

## 截图

> 以下截图取自插件在 DSH 中的实际运行界面。截图里的主机名/标签已打码，示例主机、文件名与日志为演示数据。

### 会话列表、多标签终端与日志高亮

![会话列表、多标签终端与日志高亮](docs/screenshots/sessions-terminal.png)

### SFTP 彩色文件图标与悬停详情

![SFTP 彩色文件图标与悬停详情](docs/screenshots/sftp.png)

### 新建 SSH 会话

<img src="docs/screenshots/new-session.png" width="420" alt="新建 SSH 会话">

### 分离为独立的 SSH 工具窗口

![分离为独立的 SSH 工具窗口](docs/screenshots/detached-window.png)

点击标签栏右上角的「分离」后，整个 SSH 工作台会搬进一个独立的 Chrome/Edge 应用窗口（标题「SSH 会话 · DSH」），可以像普通 SSH 客户端一样单独使用：窗口有系统标题栏（最小化、最大化、关闭）和独立的任务栏图标，不再占用 DSH 主窗口；里面的会话侧栏、多标签终端、SFTP 面板、字体与高亮设置全部保留。点右上角「还原到 DSH」或直接关闭该窗口，原来的 SSH 连接和标签会回到 DSH 面板，不需要重新登录；分离期间 DSH 面板只显示「SSH 界面已在独立窗口打开」和「收回窗口」。

## 功能

- **会话管理**：左侧栏「SSH 会话」入口打开主面板；保存、编辑、删除 SSH 会话（名称、主机、端口、用户名、密码或私钥认证、初始目录、所属目录）。支持按名称/主机/用户名搜索；目录可嵌套（目录行的「新建子目录」/「新建连接」按钮），目录和会话都可拖拽到其他目录或底部「移到根目录」区域；目录可删除（确认后连同子目录一起删除，目录内的连接不删除、自动移到上一级）；新建/编辑会话时可选择所属目录。
- **多标签终端**：点击会话在新标签中连接，xterm.js 渲染交互终端，支持窗口尺寸同步、自动聚焦、中键关闭、连接失败重试与编辑会话。标签页右键或「⋯」菜单支持复制标签页、关闭当前、关闭其他、关闭所有。
- **Moba 风格日志高亮**：终端默认开启日志关键字高亮——`INFO` 青色、`WARN` 黄色、`ERROR/FAIL` 红色、`DEBUG` 灰色、`OK/SUCCESS` 绿色，数字与 IP 显示蓝色，时间戳保持原色；已带 ANSI 颜色的输出原样显示。标签栏「高亮」按钮可开关并记忆。MobaXterm 的颜色来自它自带的 Keywords 语法高亮（日志文本本身没有 ANSI 码），这里是等价的终端侧着色。
- **复制粘贴**：终端内松开鼠标选中文本即复制到剪贴板；终端内右键从剪贴板粘贴。选中区域以高对比度底色显示（深色主题为 MobaXterm 风格的浅底深字反色，失去焦点后仍清晰可见）。
- **字体**：标签栏「Aa」按钮可调整终端字体大小（10–24px，记忆在本地），所有已打开终端立即生效。
- **SFTP 文件面板**：默认不显示文件列表（只连 SSH 时不触发列目录、也不读取 /etc/passwd）；点击标签栏的「SFTP」按钮才展开/收起。面板支持进入目录、返回上级、刷新、新建目录、上传按钮。文件和目录使用彩色类型图标（文件夹、脚本、Python、配置、压缩包、安装包、图片、文档等），悬停显示 Moba 风格详情卡（名称、修改时间、owner、group、权限 `drwxr-xr-x`、大小）。
- **拖拽上传**：把本地文件或文件夹拖到文件面板任意位置上传到当前目录（文件夹按相对结构自动建目录），显示每个文件的进度并支持取消；也可用工具栏的「上传」按钮选择多个文件。隐藏文件面板或切到其他 DSH 面板时上传继续，回到面板后路径与传输记录仍在。
- **下载（先选位置，再下载）**：
  - 点击文件行或目录行的下载按钮（目录也有下载按钮）。文件先弹出系统「另存为」对话框，目录先弹出文件夹选择器（选父目录，插件在其中创建同名文件夹），**选好位置后才开始传输**；在对话框点取消不会发起下载。
  - 传输中显示百分比进度条、`[已完成/总数]`（目录）、已下载/总大小（单文件有总大小时），可「取消」。
  - 完成后记录保留为 `100% 已完成` 并提示「已下载：文件名」或「已下载目录：名称（N 个文件）」；不提供「清除下载记录」按钮，传输列表随标签页关闭而清理。
  - 目录会递归拉取远端全部文件并在本地保持相对路径结构（上限 20000 个文件）；空目录会在本地创建同名空目录。
  - 性能：Host 端把文件切块并维持 12 个并发 SFTP READ 按序流式写入 HTTP 响应，客户端边收边写本地文件，不再整包进内存、也不等下载完才弹保存框。在测试主机上 64 MB 实测约 2.3 MB/s，与 ssh2 `fastGet`（约 2.4 MB/s）和远端 `cat`（约 2.3 MB/s）一致，即该链路的带宽上限。
  - 文件行仍可拖出到资源管理器（Chromium `DownloadURL`）；不支持 File System Access API 的旧环境退回浏览器直接下载并提示。
- **性能与状态**：每个标签的 xterm 实例与 WebSocket 常驻、切换 DSH 主面板只摘挂 DOM，不重放历史；文件列表按标签缓存并仅在标签激活时首次加载；路径、目录条目与传输记录都在插件级 store 中，切换 DSH 面板或隐藏 SFTP 不会中断传输。
- **分离为独立的 SSH 工具窗口**：点击标签栏的「分离」按钮，把整个 SSH 界面（左侧会话侧栏 + 全部标签 + 终端/SFTP）放进一个独立的 Chrome/Edge 应用窗口；没有打开任何标签时也能分离。这个窗口有系统标题栏（最小化/最大化/关闭）和自己的任务栏图标，可以像独立的 SSH 工具一样使用，不再占用 DSH 主窗口；与 DSH 面板布局完全一致（左侧栏 + 右侧终端），标签栏操作区有「还原到 DSH」按钮；在独立窗口中仍可新建/切换/复制/关闭标签、管理会话与目录、打开 SFTP、调字体，这些变化会同步回 Host。关闭窗口或点「还原到 DSH」后同一批 SSH 连接、标签顺序、当前标签、文件面板状态、SFTP 路径与字体大小都会恢复，不会重连掉线。分离期间 DSH 面板显示“SSH 界面已在独立窗口打开”和「收回窗口」。
- **配色一致性**：背景/边框/文字使用 DSH 主题 token；强调色（会话图标、分离/还原按钮、活动开关、进度条、链接、焦点框、终端光标）统一使用插件自己的蓝色 `--ssh-accent: #4da3ff`——因为 DSH 在深色主题下的 `brand-primary` 是近中性色，不能作为彩色强调色。分离时把 DSH 当前计算的背景/文字/边框等 token 传给独立窗口，两个窗口因此外观一致且保留蓝色强调。

## 关于连接超时（TMOUT）

- **插件本身不设置 TMOUT**。SSH 连接每 15 秒发一次 keepalive；只有浏览器/独立窗口完全脱离连接时，才在 10 分钟后回收该连接。
- 很多 Linux 主机在 `/etc/profile`、`/etc/profile.d/timeout.sh` 或 `~/.bash_profile` 里设置了 shell 级空闲超时（`TMOUT`，常见为 300～600 秒）。空闲超时后 shell 会被远端自动退出，与 MobaXterm 行为相同；SSH keepalive 不能阻止 shell 的 TMOUT。请检查远端 `echo $TMOUT`。
- 之前“感觉很快就要重连”主要是开发期间反复禁用/启用插件重载（每次重载都会关闭现有 SSH 连接）；功能稳定后不再重载。需要彻底取消远端空闲退出可在远端执行 `echo 'unset TMOUT' >> ~/.bashrc`，或在远端 `/etc/profile.d/timeout.sh` 改小/去掉超时（属于远端系统配置，插件不自动修改）。

## 安装

### 发布包安装

从 [Releases](https://github.com/rockerzhao/dsh-ssh-sessions/releases) 下载 `dsh-ssh-sessions-<version>.tgz`（例如最新 `v0.2.0` 的 [dsh-ssh-sessions-0.2.0.tgz](https://github.com/rockerzhao/dsh-ssh-sessions/releases/download/v0.2.0/dsh-ssh-sessions-0.2.0.tgz)），在 DSH 的「插件」页添加该包，或用命令行安装：

```bash
dsh plugin add https://github.com/rockerzhao/dsh-ssh-sessions/releases/download/v0.2.0/dsh-ssh-sessions-0.2.0.tgz
```

当前版本见 [package.json](package.json) 的 `version` 字段与 Releases 页面。

### 从源码安装

```bash
git clone https://github.com/rockerzhao/dsh-ssh-sessions.git
cd dsh-ssh-sessions
npm install
node build.mjs
```

然后在 DSH 的「插件」页添加本地目录（选择克隆下来的目录），或调用插件管理器的 `install_bundle` 并传入该目录的绝对路径。安装前需要先构建一次（`client.js` 与 `detach.js` 已随仓库提交，可直接安装）。

## 数据与安全

- 会话元数据保存在 `$DSH_HOME/state/dsh-ssh-sessions/sessions.json`（默认 `C:\Users\<你>\.dsh\state\dsh-ssh-sessions\sessions.json`），不包含密码。
- 密码与私钥口令保存在同目录的插件私有文件 `secrets.json`（POSIX 下权限 0600；Windows 继承用户配置目录 ACL），接口只返回 `hasPassword` / `hasPassphrase` 布尔值。可在会话编辑里取消「在本机保存密码和口令」并留空保存以清除。
- **插件不读写 DSH 的 `.credentials.yaml`**。早期版本曾把 SSH 密码写成 `records` 下的 `ssh-sessions/secrets`（`kind: ssh-secrets`），而 DSH 只允许 `api-key` 或 `grant` 两种记录类型，导致 DSH 重启时报「已保存的凭据文件无效，records 中的条目 ssh-sessions/secrets 不合规」。现已改为插件私有文件，不再触碰 DSH 凭据；如果用过早期版本，请在会话编辑里重新保存一次密码以写入新的 `secrets.json`。
- 私钥认证读取本机私钥文件路径（`~` 会展开到用户目录）。
- SSH 主机密钥当前由 `ssh2` 默认行为接受（首次连接不校验 known_hosts）；仅在可信内网使用，后续可补充主机指纹固定。
- 分离窗口使用一次性随机 token 与独立的临时浏览器配置目录，不接触用户自己的 Chrome 配置；还原或关闭后 token 失效。
- 与 MobaXterm 无关，没有使用其代码或资源；所有界面按 DSH 主题 token 自绘。

## 开发

```powershell
cd D:\create\dsh-ssh-sessions
npm install
npm run build   # esbuild 打包 src/client -> client.js，以及独立窗口 -> detach.js
```

- `index.js`：Host 入口（`webServer` 路由 + `registerUpgrade` 的 WebSocket）。
- `lib/host/sessions.js`：会话/目录树存储与凭据记录读写。
- `lib/host/connections.js`：ssh2 连接、shell 通道、输出历史缓冲与 WebSocket 附着。
- `lib/host/sftp.js`：目录列举（含 owner/group/权限）、递归列举、mkdir、上传、并发流水线下载流。
- `lib/host/detach.js`：分离窗口的浏览器启动、标签快照/token 生命周期、同步与还原；`detach.html` + `detach.js` 是独立窗口的完整 SSH 界面。
- `src/client/highlight.js`：Moba 风格日志关键字高亮。
- `src/client/`：React 界面（主面板、会话侧栏、终端、SFTP 面板、弹窗）、xterm.js 与样式。

## 已知限制

- 远端递归删除目录未在界面提供（删除会话目录只影响本地会话树；SFTP 远端目录目前只能逐个文件处理）。
- 分离窗口依赖本机安装的 Chrome 或 Edge；若独立窗口被强制结束，DSH 面板轮询 1 秒内会自动收回连接。
- SSH 无自动重连；远端 TMOUT 到期或网络断开后，在标签里点「重试」建立新连接。
- 终端输出历史最多保留最近 512 KB（用于重新附着时重放）；切换 DSH 主面板不会重建终端，也不依赖重放。
- 在 Windows 上 `secrets.json` 的 POSIX 0600 权限位不生效，文件位于用户自己的 `.dsh` 目录并继承其 ACL；不要把该文件分享或同步到公共位置。
- 页面刷新或 DSH 重启后不会恢复已打开的标签页；分离窗口内已打开的标签若 DSH 页面被刷新也无法回收。
- 目录整体下载走 File System Access API（需要 Chrome/Edge 的独立窗口或安全上下文）；不支持的环境会提示无法选择目录。下载过程中的文件大小以远端 `stat` 为准，下载中远端文件被截断会按失败处理。
