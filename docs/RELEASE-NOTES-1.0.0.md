# Aether Launcher 1.0.0 Official Release

This is the first official public release of Aether Launcher. The previous test-build numbering is closed, and the official release line starts again at 1.0.0.

## Release highlights

### Downloads

- Unified file inventory and final integrity audit.
- Exact-size and SHA-1 validation.
- Mirror-first source selection, official fallback, resumable transfers, pause, and cancellation.
- Shared client, library, asset, and Java caches.
- Automatic direct networking when the system proxy fails.

### Instances

- Vanilla, Fabric, Forge, and NeoForge.
- Java, memory, JVM arguments, language, and server launch settings.
- Import, export, clone, backup, restore, repair, and crash diagnosis.
- Health scan, disk analysis, safe cleanup, Modrinth dependency repair, Fabric API nested-module detection, and recoverable quarantine of corrupt or duplicate mods.

### Content and tools

- PCL-inspired Mod Center, modpack market, resource packs, shaders, and data packs.
- Safe Mode Launch.
- World Time Machine.
- One-Click Server Forge with online/offline authentication switching.
- Server Control Room with core settings, world-and-configuration backups, safety backups, and rollback protection while the server is running.
- Java, server, log, and seed-map tools.

### Installation and removal

- The official installer now uses Inno Setup 6.7.3 with a modern dynamic wizard, branded dark artwork, and Chinese/English UI support.
- Setup automatically replaces the previous NSIS test build and registers a standard Apps & Features uninstaller.
- User data is preserved by default; the uninstaller removes it only after explicit confirmation.
- The installer can optionally clear old test-build user data.
- The paired uninstaller removes programs, instances, saves, mods, caches, account data, shortcuts, and registry entries.
- The title bar and installer use the official 1.0.0 version.

## Upgrade notes

- Upgrading from an older test build does not automatically delete instances or saves.
- Old user data is removed only when explicitly selected in the installer.
- The official installer does not bundle Minecraft game files.

## Verification

- Version catalog loading passed.
- Download validation, rate-limit fallback, and resume passed.
- Proxy-failure direct fallback passed.
- Safe Mode automatic restoration passed.
- World-snapshot rollback and safety backup passed.
- The Windows x64 installer and paired uninstaller passed version and SHA-256 verification.
