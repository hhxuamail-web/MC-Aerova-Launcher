# 启动器更新与发布

Aether Launcher 直接使用 GitHub Releases 作为更新来源，不需要额外部署 `update.json`。

- 仓库：`hhxuamail-web/MC-Aerova-Launcher`
- 检查地址：`https://api.github.com/repos/hhxuamail-web/MC-Aerova-Launcher/releases/latest`
- 兼容回退：`hhxuamail-web/MC-Aether-Launcher`
- 缓存：用户数据目录下的 `update-cache.json`

## 客户端行为

- 启动完成约 3 秒后后台检查一次。
- 缓存有效期 8 小时；手动检查会忽略缓存。
- 支持 GitHub `ETag` 与 `304 Not Modified`。
- 版本比较支持 `fixed`、`hotfix`、`patch` 等发布后修订后缀，同时保留 `alpha`、`beta`、`rc` 的标准预发布顺序。
- 新版本持续入口位于“设置 → 启动器更新”。
- 首次发现未关闭提醒的新版本时自动弹出更新窗口；当前版本与更新状态统一在“设置 → 启动器更新”查看。
- “稍后提醒”只对当前新版本生效；更高版本发布后仍会再次提示。
- 点击“下载并安装”后，先强制刷新 GitHub Release 元数据，并探测 GitHub API 与安装包重定向节点；下载优先使用 `api.github.com` 的二进制附件接口，浏览器下载地址作为备用。
- 连接正常后下载到 `%LOCALAPPDATA%\aether-launcher-updater`；支持进度、速度、取消、断点续传和已校验文件复用。
- 下载完成后必须同时匹配 GitHub 附件大小与 SHA-256，随后启动 Inno Setup 安装器。
- 安装器以 `/SILENT /CLOSEAPPLICATIONS /NORESTART` 启动；Windows 可能显示 UAC，确认后旧启动器会自动关闭。

## 发布新版本

1. 更新 `package.json` 的版本号，例如 `2.1.0`。
2. 打包安装器并计算 SHA-256。
3. 在 GitHub 创建 Release，标签必须使用可比较的语义化版本，例如 `v2.1.0`。
4. 上传安装器，文件名建议使用 `Fengman-Aerova-2.1.0-setup.exe`。
5. 不要勾选 `This is a pre-release`，否则 GitHub 的 latest 接口不会返回它。
6. 在 Release 正文中填写本版本更新内容。
7. 发布 Release。

GitHub 若在 Release 附件中返回 `digest: sha256:...`，启动器会自动展示并使用该值完成安装包校验。没有 SHA-256 时不会允许应用内自动安装，但用户仍可打开 GitHub 发布页手动下载。

## 验证

```powershell
npm run test:update-service
npm run test:ui
```
