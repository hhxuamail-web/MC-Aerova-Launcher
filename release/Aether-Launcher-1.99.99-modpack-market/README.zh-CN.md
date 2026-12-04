# Aether Launcher 1.99.99

一个面向 Windows 的轻量 Minecraft 启动器，重点解决游戏实例下载、镜像线路不稳定、模组管理和实例运行配置问题。

## 1.99.99 新功能

- 支持手动选择 Fabric 与 Forge 加载器版本，并实时读取官方可用版本。
- 创建前检查兼容性，不再把明确不兼容的 Fabric 组合显示成“下载失败”。
- 新增启动设置弹窗，每次启动前可选择 Java、内存和 JVM 参数。
- 增加“浏览 Java”按钮，可以选择任意本地 Java 可执行文件。
- Modrinth 模组浏览升级为下载中心一级“模组库”。
- 新增完整模组预览：截图画廊、详细介绍、分类、客户端/服务端支持与目标实例兼容版本。
- 放大正文、实例信息、模组卡片、预览介绍和日志文字，提升可读性。
- 移除侧栏服务状态卡和首页静态图片卡，界面更简洁。
- 新增八套可持久化主题色：极光绿、深海蓝、星云紫、樱花粉、薄荷青、落日橙、绯红和月白。
- 模组安装显示真实下载进度、速度和字节数。
- 新增持久化下载任务日志与“查看日志”入口。
- 资源对象去重、降低并发，并增加慢节点失败后的第二轮断点重试。

## 主要功能

- 下载并安装 Minecraft 正式版与快照。
- 通过官方元数据和安装器创建 Fabric、Forge 实例。
- 搜索并安装 Modrinth 原版、Fabric 与 Forge 整合包。
- 在顶层模组库或实例内搜索、安装、启停和删除 Modrinth 模组。
- 克隆已有实例，无需重新下载游戏文件。
- 创建实例时手动选择加载器版本。
- 每次启动前选择 Java、内存和 JVM 参数。
- 按游戏版本自动匹配 Java，也可手动指定运行时。
- 支持 Mojang 官方、BMCLAPI 智能镜像和自定义镜像。
- 支持多线路回退、低速节点重连、HTTP Range 断点续传和 SHA1 校验。
- 提供实例详情、启动日志、目录快捷入口和下载源测速。

## 模组管理

1. 打开“下载中心 → 模组库”，或在实例中选择“管理模组”。
2. 选择目标 Fabric/Forge 实例，搜索兼容模组。
3. 点击“安装”。Modrinth 元数据中标记的必装前置依赖会自动安装。
4. 在“已安装”标签页中启用、停用、筛选或删除本地 JAR 模组。

模组管理适用于 Fabric 与 Forge 实例。停用模组时会在文件名后添加 `.disabled`，之后可以重新启用，无需再次下载。

## 自定义 JVM 参数

点击“启动游戏”打开启动设置，可以填写：

```text
-XX:+UseG1GC -XX:MaxGCPauseMillis=50
```

也支持带空格的引号参数：

```text
-Dexample.path="C:\My Files\cache"
```

弹窗还可以选择自动检测到的 Java、浏览本地 Java 可执行文件、调整内存，并决定是否保存为实例默认设置。

## 微软登录与账户安全

- 使用微软官方 OAuth 2.0 设备码登录。
- 完成 Xbox Live、XSTS、Minecraft Services、许可证和玩家档案验证。
- 在线启动使用正版玩家名、UUID、访问令牌、XUID 和 `msa` 类型。
- OAuth 令牌通过 Windows DPAPI 加密，保存在 `%APPDATA%\Aether Launcher\account.enc`。
- 启动器不会接收微软密码，密码只在系统浏览器中输入。
- 退出微软账号后仍可使用离线档案。

## 系统要求

- Windows 10 或 Windows 11，64 位。
- 微软登录、下载游戏、整合包或模组时需要联网。
- 便携版 EXE 不需要安装 Node.js。
- 启动器会自动检测 Java；缺少匹配运行时时可下载 Mojang 官方运行时。

## 快速开始

1. 运行 `Aether-Launcher-1.99.99-portable.exe`。当前版本未签名，Windows SmartScreen 可能提示风险；确认信任后选择“更多信息 → 仍要运行”。
2. 可按需登录微软账号。
3. 打开“下载中心”，选择 Minecraft 版本、加载器，并设置内存与 Java。
4. 点击“下载并创建”。
5. 打开“实例库”，点击“启动游戏”。

## 下载源说明

- **BMCLAPI 智能镜像**（推荐）：版本元数据和客户端优先使用 BMCLAPI；Maven 运行库使用官方高速仓库；资源对象使用 Mojang 资源 CDN，避免慢节点拖死下载。
- **Mojang 官方**：所有元数据和文件使用官方地址。
- **自定义镜像**：填写兼容 BMCLAPI 目录结构的镜像基础地址。

下载失败后会自动切换线路。中断下载会从 `.part` 文件继续，并执行 SHA1 校验。

## Java 与加载器

- 自动检测 Java 8、11、17、21、25。
- 每次启动前都可以切换 Java，也可以手动选择任意 Java 可执行文件。
- 每个实例支持自动匹配 Java、手动指定 Java，以及自定义 JVM 参数。
- 创建实例时可以选择 Fabric/Forge 加载器版本。
- Java 24/25 自动附加 `--sun-misc-unsafe-memory-access=allow`。

| 加载器 | 状态 |
| --- | --- |
| 原版 | 支持 |
| Fabric | 支持 |
| Forge | 支持，使用官方 Forge Installer |
| NeoForge | 暂未支持 |
| Quilt | 暂未支持 |

## 已知限制

- Modrinth 模组管理目前只支持 Fabric 与 Forge，不支持原版、NeoForge 或 Quilt 实例。
- Modrinth 整合包安装支持原版、Fabric 与 Forge；NeoForge 与 Quilt 整合包仍暂未支持。
- 前置依赖安装依赖 Modrinth 项目提供的元数据。
- 克隆实例共享版本 profile 与运行库缓存，但实例目录完全独立。
- 微软登录需要账户拥有 Minecraft Java 版并已创建 Xbox 档案。
- 便携版未进行数字签名，可能出现 SmartScreen 提示。

## 从源码构建

```powershell
npm install
npm run check
npm run dist
```

构建过程会编译 DPAPI 助手，输出：

```text
dist/Aether-Launcher-1.99.99-portable.exe
```

## 验证情况

以下流程已在 Windows 上完成验证：

- 原版、Fabric、Forge 实例下载与启动。
- Java 21/25 自动选择和实例级 Java 覆盖。
- 带引号自定义 JVM 参数解析及启动命令注入。
- 实例克隆包含存档与配置、排除日志。
- Fabric/Forge 加载器版本列表与自定义版本校验。
- Fabric 26.3 + Loader 0.20.1 在 Java 25 下应用系统库隔离后成功启动。
- 启动前 Java、内存和 JVM 参数覆盖。
- 顶层模组库和 Modrinth 实时搜索结果渲染。
- 模拟慢节点失败后断点续传完成 Forge 26.3 下载。
- 模组下载进度、速度和字节数正常更新。
- 下载任务日志持久化。
- 本地模组启停与删除。
- Minecraft 1.21.4 + Fabric 的 Modrinth 实时搜索。
- Sodium 兼容版本解析与 JAR 下载。
- Modrinth 必装依赖遍历。
- 断点续传、低速节点切换和 SHA1 校验。
- Microsoft 设备码授权启动。
- Windows DPAPI 账户保存与跨进程恢复。

## 许可证

MIT