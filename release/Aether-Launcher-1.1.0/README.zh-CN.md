# Aether Launcher 1.1.0

一个面向 Windows 的轻量 Minecraft 启动器，重点解决游戏实例下载、镜像线路不稳定、Java 运行时匹配和实例管理问题。

## 1.1.0 新功能

- 接入微软官方 OAuth 2.0 设备码登录，不接触用户密码。
- 完成 Xbox Live、XSTS、Minecraft Services、游戏许可证和玩家档案认证。
- 在线启动时使用正版玩家名、UUID、访问令牌、XUID 和 `msa` 启动类型。
- 使用加密保存的 Microsoft 刷新令牌自动续期 Minecraft 访问令牌。
- 未登录微软账号时继续支持离线档案。

## 主要功能

- 下载并安装 Minecraft 正式版与快照。
- 通过官方元数据和安装器创建 Fabric、Forge 实例。
- 搜索并安装 Modrinth 原版 / Fabric 整合包。
- 按游戏版本自动匹配 Java，也可为每个实例单独指定 Java。
- 支持 Mojang 官方、BMCLAPI 智能镜像和自定义镜像。
- 支持多线路回退、低速节点重连、HTTP Range 断点续传和 SHA1 校验。
- 提供实例详情、启动日志、模组 / 存档 / 日志目录快捷入口和下载源测速。
- 首页使用静态主视觉，界面轻量、操作路径清晰。

## 微软登录与账户安全

1. 点击侧边栏底部的账户卡片。
2. 点击“使用 Microsoft 登录”。
3. 在自动打开的微软页面中输入启动器显示的一次性代码。
4. 完成 Microsoft 与 Xbox 授权。启动器随后会验证 Minecraft Java 版许可证并读取正版档案。

启动器不会询问、接收或保存你的微软密码，密码只会在系统浏览器的微软官方页面中输入。

OAuth 令牌通过 Electron `safeStorage` 调用 Windows DPAPI 加密，保存在：

```text
%APPDATA%\Aether Launcher\account.enc
```

如果系统安全存储不可用，账号只在本次启动器运行期间有效。点击“退出账号”会删除本地账户文件，并恢复为设置中的离线档案。

## 系统要求

- Windows 10 或 Windows 11，64 位。
- 微软登录、下载游戏或整合包时需要联网。
- 便携版 EXE 不需要安装 Node.js。
- 启动器会自动检测 Java；缺少匹配运行时时可自动下载 Mojang 官方运行时。

## 快速开始

1. 运行 `Aether-Launcher-1.1.0-portable.exe`。当前版本未签名，Windows SmartScreen 可能提示风险；确认信任后选择“更多信息 → 仍要运行”。
2. 可在账户卡片中选择使用 Microsoft 登录，也可以直接使用离线档案。
3. 打开“下载中心”，选择 Minecraft 版本、加载器，并设置内存与 Java。
4. 点击“下载并创建”。
5. 打开“实例库”，点击“启动游戏”。

## 下载源说明

- **BMCLAPI 智能镜像**（推荐）：版本元数据和客户端优先使用 BMCLAPI；Maven 运行库使用官方高速仓库；资源对象使用 Mojang 资源 CDN，避免 BMCLAPI 慢节点拖死整个下载。
- **Mojang 官方**：所有元数据和文件均使用官方地址。
- **自定义镜像**：填写兼容 BMCLAPI 目录结构的镜像基础地址。

下载失败后会自动尝试其他线路。中断的下载会从已有 `.part` 文件继续，并在完成后执行 SHA1 校验。

## Java 支持

- 根据 Minecraft 版本元数据自动选择 Java 主版本。
- 自动检测 Java 8、11、17、21、25。
- 缺少运行时可从 Mojang 下载。
- 每个实例可选择“自动匹配”或手动指定 Java。
- Java 24/25 会自动附加 `--sun-misc-unsafe-memory-access=allow` 参数。

## 加载器支持

| 加载器 | 状态 |
| --- | --- |
| 原版 | 支持 |
| Fabric | 支持 |
| Forge | 支持，使用官方 Forge Installer |
| NeoForge | 暂未支持 |
| Quilt | 暂未支持 |

Fabric 和 Forge 安装均通过官方元数据完成。Forge 1.21.4 与 Forge 26.3 已完成端到端测试。

## 数据目录

默认游戏目录：

```text
%APPDATA%\Aether Launcher\game
```

实例位于 `game/instances/<实例 ID>/`。公共运行库、资源、Java 运行时和版本元数据会缓存到同一个 game 根目录。

## 已知限制

- 微软登录需要账户拥有 Minecraft Java 版并已创建 Xbox 档案。儿童账号可能需要先配置 Microsoft 家庭组。
- Fabric Loader 0.20.1 在 Minecraft 26.3 的 Java 25 环境下存在上游兼容问题。26.3 建议使用 Forge；需要 Fabric 时请使用 Java 21 可兼容的版本，例如 1.21.4。
- Forge 与 Fabric 安装依赖对应 Maven 仓库的联网访问。
- 便携版未进行数字签名，可能出现 SmartScreen 提示。

## 从源码构建

```powershell
npm install
npm run check
npm run dist
```

输出文件：

```text
dist/Aether-Launcher-1.1.0-portable.exe
```

## 验证情况

以下流程已在 Windows 上完成验证：

- Minecraft 1.20.6 / 1.21.4 / 26.3 游戏文件下载。
- 原版、Fabric、Forge 实例启动。
- Java 21、Java 25 自动选择和实例级 Java 覆盖。
- Forge 1.21.4、Forge 26.3 安装与启动。
- Modrinth 整合包搜索与索引解析。
- 断点续传、低速节点切换和 SHA1 校验。
- 实例详情、日志查看和下载源延迟测试。
- Microsoft 设备码消费者端点授权启动。

## 许可证

MIT