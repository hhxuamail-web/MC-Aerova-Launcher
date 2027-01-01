# Fengman Aerova Launcher 2.1.5

**Component workbench release**

Fengman Aerova is a Windows Minecraft Java Edition launcher built around reliable external downloads, practical instance maintenance, unified Modrinth content discovery, and integrated server tools.

Version **2.1.5** fixes the in-app update installer handoff and applies consistent module spacing across every Download Center section. It retains the six-card component Toolbox, reworked Seed Explorer with history and favorites, offline HarmonyOS Sans, fixed biome search, aligned window controls, and English filenames. The installer stays lean: clients, libraries, assets, Java runtimes, mods, and server files are downloaded from external sources when requested.

## Main features

- **Graphite Studio UI** with a fixed left navigation rail, hard-edged components, stronger hierarchy, readable typography, and theme-aware surfaces.
- **Global command palette** opened with `Ctrl + K`, with searchable navigation, tools, content centers, settings, and installed instances.
- **Quick launch dashboard** on the home page and a redesigned two-column instance setup studio.
- Exact-size and SHA-1 verified downloads with mirror fallback and resumable transfers.
- Vanilla, Fabric, Forge, and NeoForge instance management.
- Mod Center, modpack market, resource packs, shaders, and data packs.
- Java management, backup/restore, crash diagnosis, instance health analysis, and automatic health repair.
- Safe memory optimization that trims idle process working sets, reports reclaimed memory, and never terminates programs or modifies game files.
- Compact 70% Update Available dialog with the full in-app update workflow preserved.
- Component-based Toolbox pages with a Back to Toolbox button and keyboard return shortcuts.
- Reworked Seed Explorer with recent seeds, favorites, map toolbar, quick structure and biome searches.
- Redesigned Download Center header with overall and per-section titles, compact stats, and download actions.
- Safe Mode Launch, World Time Machine, One-Click Server Forge, and Server Control Room.
- 16 theme accents with redesigned controls and status surfaces.
- Inno Setup installer and paired uninstaller with optional user-data cleanup.

## Official release

```text
release/Fengman-Aerova-2.1.5/
```

- `Fengman-Aerova-2.1.5-setup.exe`
- English and Chinese README files
- English and Chinese 2.1.5 release notes
- `SHA256.txt`

## Documentation

- [English README](docs/README.md)
- [中文 README](docs/README.zh-CN.md)
- [English 2.1.5 release notes](docs/RELEASE-NOTES-2.1.5.md)
- [中文 2.1.5 更新说明](docs/RELEASE-NOTES-2.1.5.zh-CN.md)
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
