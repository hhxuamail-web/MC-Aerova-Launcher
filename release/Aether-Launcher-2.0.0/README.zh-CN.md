# Aether Launcher 2.0.0

**Command Center 界面正式版**

Aether Launcher 是一款面向 Windows 的 Minecraft Java 版启动器，重点解决下载不稳定、实例维护复杂、内容来源分散和服务器开服步骤繁琐的问题。2.0.0 完整保留 1.0.0 的功能，并以更清晰的 Command Center 界面全面重做所有主页面、弹窗、表单、卡片和任务区域。

> 版本说明：1.0.0 是首个正式公开版；2.0.0 是在该版本基础上完成的全面界面与交互升级。

## 产品特点

### 可靠下载，而不是只看进度条

- 客户端、运行库、Native、资源索引、资源和日志配置使用统一文件清单。
- 文件必须通过精确大小和 SHA-1 校验才会被认定为完成。
- 实例提交前执行完整清单审计，避免“任务完成但游戏损坏”。
- 支持并发文件下载、断点续传、暂停、继续和取消。
- BMCLAPI、Mojang 官方源和 Maven 回退链自动切换。
- BMCLAPI 运行库同时尝试 `/maven/` 和 `/libraries/`。
- 同一版本的新实例会复用已校验的客户端、运行库、资源和 Java。
- 系统代理失效时自动绕过到直连，修复 `ERR_PROXY_CONNECTION_FAILED` 导致的版本目录空白。

### 完整实例管理

- 支持原版、Fabric、Forge 和 NeoForge。
- 支持多个实例同时下载，并在实例列表中统一管理。
- 实例可设置 Java、内存、JVM 参数、语言和启动服务器地址。
- 支持实例导出、导入、克隆、备份与恢复。
- 支持崩溃日志诊断、实例体检、重复模组检测、缺失前置分析与自动修复，以及异常模组的可恢复隔离。
- 自动匹配游戏所需 Java，必要时从 Mojang 下载运行时。

### 正式安装与卸载程序

- 使用 Inno Setup 6.7.3 生成正式 Windows 安装器和标准卸载程序。
- 安装向导采用统一深色品牌侧图、现代动态向导和简体中文/英文双语界面。
- 支持选择安装目录、桌面快捷方式、开始菜单入口和安装后启动程序。
- 安装时自动识别并替换旧的 NSIS 测试版，不会额外保留旧启动器程序。
- 从 Windows“应用和功能”打开的标准卸载程序负责移除程序、快捷方式和注册信息。
- 卸载时可选择是否同时删除实例、存档、模组、账户、配置和下载缓存；默认保留用户数据。
- 不额外安装第二个卸载工具；卸载、清理和注册信息删除全部由配套卸载程序完成。

### 内容中心

- PCL 式模组中心，可按目标实例、游戏版本、加载器、分类和排序筛选。
- 支持指定模组版本安装和安装前依赖计划。
- 整合包市场支持具体版本、加载器和目标环境选择。
- 资源包、光影和数据包拥有独立详情页、版本选择和安装流程。
- 内容下载继续使用验证、回退和任务进度机制。

### 高级工具箱

- **安全模式启动**：临时移出全部模组，游戏退出后自动恢复，用于快速定位模组冲突。
- **存档时光机**：一键备份实例全部世界，并从历史快照单独回滚；回滚前自动创建保险快照。
- **一键开服**：按 Minecraft 版本下载官方服务端，自动准备 Java、EULA、服务器配置和启动脚本。
- **服务器管家**：编辑核心 server.properties 设置，并创建、回滚或删除世界与配置备份。
- **正版/离线验证切换**：离线档案使用离线验证，正版联机使用正版验证，可对已创建服务器直接切换。
- Java 环境扫描、服务器状态、日志诊断、实例体检和种子地图查询。

### 界面与体验

- 16 套主题，所有主要卡片和状态跟随主题色。
- 统一使用微软雅黑，英文装饰文字使用 Times New Roman。
- 首页、实例库、下载中心、多人游戏、工具箱与设置统一采用 Command Center 视觉系统。
- 全局命令面板支持 `Ctrl + K`，侧栏支持 `Ctrl + B` 收起，首页提供快捷启动台。
- 更大字号、更高对比度的控件，以及更清晰的卡片与页面层级。
- 实例库、下载中心、内容中心、弹窗、备份流程和任务列表全部重新设计。
- 下载浮窗支持整个窗口收起，任务继续在下载列表运行。
- 顶部直接显示实际版本，例如 `v2.0.0`。

## 安装

系统要求：

- Windows 10 或 Windows 11 x64
- 可用网络连接
- 建议至少 4 GB 内存；大型整合包建议 8 GB 或更多

安装步骤：

1. 运行 `Aether-Launcher-2.0.0-setup.exe`。
2. 选择安装目录。
3. 可选择是否清理旧测试版用户数据；默认不勾选。
4. 完成安装并启动 Aether Launcher。

安装包不包含 Minecraft 客户端、运行库、资源、Java 或 Modrinth 内容，所有游戏文件均在安装实例时从外部来源下载。

## 快速开始

1. 可选：使用 Microsoft 登录；不登录时使用离线档案。
2. 打开“下载中心”，选择 Minecraft 版本和加载器。
3. 选择 Java、内存，然后加入下载列表。
4. 下载完成后从“实例库”启动游戏。
5. 排查模组问题时使用“安全模式启动”。
6. 需要联机服务器时使用“工具箱 → 一键开服”。

## 一键开服

1. 选择 Minecraft 版本、服务器名称、内存和端口。
2. 根据账号选择正版或离线验证。
3. 勾选接受 Minecraft EULA。
4. 创建完成后打开服务器目录或点击“开服”。
5. 第一启动成功后，在白名单和权限管理中加入自己的游戏名。

控制台常用命令：

```text
whitelist add 玩家名
whitelist reload
op 玩家名
save-all
stop
```

正确关闭服务器必须使用 `stop`，不要直接关闭控制台窗口。

## 数据与安全

默认数据目录：

```text
%APPDATA%\Aether Launcher
```

主要位置：

- 配置与账户：`%APPDATA%\Aether Launcher`
- 游戏根目录：`%APPDATA%\Aether Launcher\game`
- 实例：`%APPDATA%\Aether Launcher\game\instances`
- 共享运行库：`%APPDATA%\Aether Launcher\game\libraries`
- 服务器：`%APPDATA%\Aether Launcher\game\servers`
- 备份：`%APPDATA%\Aether Launcher\game\backups`

如果更改游戏目录，实例、资源、服务器与备份会保存到新目录。卸载工具会自动读取自定义游戏目录并列为单独项目。

## 更新与卸载

- 新版安装器可以选择清理旧版本用户数据。
- 用户数据清理默认关闭，执行前需要二次确认。
- 配套卸载程序能够删除程序、实例、存档、模组、缓存、账户、配置、快捷方式和卸载注册信息。

## 发布文件

正式版发布目录：

```text
release/Aether-Launcher-2.0.0
```

包含：

- `Aether-Launcher-2.0.0-setup.exe`
- `README.md`
- `README.zh-CN.md`
- `RELEASE-NOTES-2.0.0.md`
- `RELEASE-NOTES-2.0.0.zh-CN.md`
- `SHA256.txt`

## 验证

正式版发布前执行：

```powershell
npm run check
npm run test:catalog
npm run test:stable-download
npm run test:proxy-fallback
npm run test:advanced-tools
npm run dist
```

已验证下载校验、代理直连回退、安全模式恢复、世界快照回滚、服务器创建、927 项当前版本目录读取和安装包版本信息。

## 已知限制

- 当前正式版目标平台为 Windows x64。
- 安装包未进行商业代码签名，Windows SmartScreen 可能要求选择“更多信息 → 仍要运行”。
- Minecraft、BMCLAPI、Fabric、Forge、NeoForge、Modrinth 和 Terracotta 的可用性取决于第三方服务。
- 正式开服建议开启正版验证或白名单，不要在无保护状态下公开服务器端口。

## 相关文档

- [下载中心架构](DOWNLOAD-CENTER.zh-CN.md)
- [模组中心](MOD-CENTER.zh-CN.md)
- [高级工具箱](ADVANCED-TOOLS.zh-CN.md)
- [卸载程序](UNINSTALL.zh-CN.md)
- [2.0.0 更新说明](RELEASE-NOTES-2.0.0.zh-CN.md)

## 许可证

MIT
