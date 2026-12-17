# 启动器更新与发布

Aether Launcher 直接使用 GitHub Releases 作为更新来源，不需要额外部署 `update.json`。

- 仓库：`hhxuamail-web/MC-Aether-Launcher`
- 检查地址：`https://api.github.com/repos/hhxuamail-web/MC-Aether-Launcher/releases/latest`
- 缓存：用户数据目录下的 `update-cache.json`

## 客户端行为

- 启动完成 6 秒后后台检查一次。
- 缓存有效期 8 小时；手动检查会忽略缓存。
- 支持 GitHub `ETag` 与 `304 Not Modified`。
- 新版本持续入口位于“设置 → 启动器更新”。
- 标题栏版本号出现提示点，首次发现版本时可显示一次应用内提示。
- “稍后提醒”只对当前新版本生效；更高版本发布后仍会再次提示。
- 下载始终由系统浏览器打开 GitHub Releases 的安装包地址，不自动运行安装器。

## 发布新版本

1. 更新 `package.json` 的版本号，例如 `2.1.0`。
2. 打包安装器并计算 SHA-256。
3. 在 GitHub 创建 Release，标签必须使用可比较的语义化版本，例如 `v2.1.0`。
4. 上传安装器，文件名建议使用 `Aether-Launcher-2.1.0-setup.exe`。
5. 不要勾选 `This is a pre-release`，否则 GitHub 的 latest 接口不会返回它。
6. 在 Release 正文中填写本版本更新内容。
7. 发布 Release。

GitHub 若在 Release 附件中返回 `digest: sha256:...`，启动器会自动展示该值；没有摘要时仍可正常下载，但更新面板不会显示 SHA-256。

## 验证

```powershell
npm run test:update-service
npm run test:ui
```
