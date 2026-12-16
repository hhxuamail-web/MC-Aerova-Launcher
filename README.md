# Aether Launcher 1.0.0

**The first official public release of Aether Launcher.**

Aether Launcher is a Windows Minecraft Java Edition launcher built around reliable downloads, practical instance maintenance, unified Modrinth content discovery, and integrated server tools.

All earlier builds using 1.x or 2.x numbers were internal test builds. The official release line now starts with **1.0.0**.

## Main features

- Exact-size and SHA-1 verified downloads with mirror fallback and resumable transfers.
- Automatic direct networking when the Windows system proxy is unavailable.
- Vanilla, Fabric, Forge, and NeoForge instance management.
- Mod Center, modpacks, resource packs, shaders, and data packs.
- Java management, backup/restore, crash diagnosis, instance health analysis, and automatic health repair.
- Safe Mode Launch and World Time Machine.
- One-Click Server Forge with online/offline authentication switching.
- Server Control Room for editing core server settings and safely backing up or rolling back worlds.
- Inno Setup installer with an optional user-data cleanup step and paired uninstaller.
- 16 themes and the Aether 2.x interface.

## Official release

```text
release/Aether-Launcher-1.0.0-official/
```

- `Aether-Launcher-1.0.0-setup.exe`
- English and Chinese README files
- English and Chinese release notes
- `SHA256.txt`

## Documentation

- [English README](docs/README.md)
- [中文 README](docs/README.zh-CN.md)
- [English release notes](docs/RELEASE-NOTES-1.0.0.md)
- [中文更新说明](docs/RELEASE-NOTES-1.0.0.zh-CN.md)
- [Download Center](docs/DOWNLOAD-CENTER.md) / [下载中心](docs/DOWNLOAD-CENTER.zh-CN.md)
- [Mod Center](docs/MOD-CENTER.md) / [模组中心](docs/MOD-CENTER.zh-CN.md)
- [Advanced Toolbox](docs/ADVANCED-TOOLS.md) / [高级工具箱](docs/ADVANCED-TOOLS.zh-CN.md)
- [Uninstall guide](docs/UNINSTALL.md) / [卸载说明](docs/UNINSTALL.zh-CN.md)

## Build

```powershell
npm install
npm run check
npm run dist
```

The launcher is not code-signed. Windows SmartScreen may require **More info → Run anyway**.

## License

MIT
