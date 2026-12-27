# Aether Launcher 卸载程序

正式版只提供一个由 Inno Setup 安装器配套生成的卸载程序，不再附带额外的“完整卸载工具”。

## 打开卸载程序

可以通过以下任一方式打开：

1. Windows“设置 → 应用 → 已安装的应用”，找到 **Aether Launcher 1.0.0**，点击卸载。
2. 开始菜单中的 **卸载 Aether Launcher**。
3. 安装目录中的 `unins000.exe`。

## 卸载范围

标准卸载会删除：

- 启动器程序目录
- 桌面和开始菜单快捷方式
- Windows 卸载注册信息
- App Paths 注册信息

卸载过程中会询问是否同时删除用户数据。

## 用户数据选项

默认选择“否”，保留以下内容：

- 实例
- 存档
- 模组
- 资源包与光影
- 账户信息
- 启动器配置
- 下载缓存

主动选择“是”后会删除：

- `%APPDATA%\Aether Launcher`
- `%LOCALAPPDATA%\Aether Launcher`
- 更新缓存和崩溃转储
- 配置中记录的自定义游戏目录

删除用户数据无法恢复，执行前应自行备份。

## 静默卸载

```powershell
unins000.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART
```

静默卸载默认保留用户数据。
