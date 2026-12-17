# Aether Launcher 2.0.0 Release Notes

## About this release

Aether Launcher 2.0.0 is the official Windows upgrade for Minecraft Java Edition players who want reliable downloads, practical instance maintenance, unified content discovery, and server tools in one focused desktop application.

Version 2.0.0 is more than a visual refresh. It keeps the complete 1.0.0 download engine, instance tools, content centers, multiplayer support, and server workflows while rebuilding the interface structure and the high-frequency task rendering path from the ground up.

## What is new in 2.0.0

### 1. A code-level rebuild with Graphite Studio

- Kept the familiar left navigation rail while rebuilding every primary page, dialog, form, card, list, tab, and status surface.
- Turned the home page into a quick-launch dashboard with recent instances, runtime health, shortcuts, play history, and pinned worlds.
- Added a global command palette opened with `Ctrl + K` or `/` for pages, instances, tools, content, and common actions.
- Rebuilt Microsoft sign-in as a two-column account center with identity, login status, and device-code authorization sections.
- Consolidated health scan and repair into the Instance Library maintenance toolbar and unified task, server, backup, and content-detail panels.
- Retained all 16 theme accents with Microsoft YaHei for interface text and Times New Roman for decorative English labels.

### 2. A friendlier instance creation studio

- Replaced engineering labels with icon-based steps, natural wording, and a live instance preview card.
- Separated release, snapshot, Legacy Beta, and Alpha choices from the game-version and loader fields for clearer alignment.
- Simplified the version card to the information players need: version type, Java requirement, total download size, and readiness.
- Reorganized the review step and fixed crowded fields, mod chips, and dynamically generated remove/clear buttons that previously fell back to default Windows styling.
- The launcher remains usable while installation runs in the background.

### 3. Faster and more reliable downloads

- One verification inventory covers the client, libraries, natives, asset index, assets, and logging configuration.
- Concurrent downloads, pause and resume, cancellation, retries, proxy bypass, and external mirror fallback remain built in.
- The main process batches task events and the renderer merges updates into one animation frame; 240 progress events now render in a single frame.
- The download list, task dock, and live details update existing nodes instead of rebuilding full markup, preserving scroll position, expanded rows, and keyboard focus.
- Download management and details now use single-scroll layouts with cleaner rows, timelines, and multi-task totals.
- Off-screen cards skip unnecessary rendering, remote images load lazily, and the continuously updating task dock no longer uses backdrop blur.

### 4. The complete launcher feature set remains

- Vanilla, Fabric, Forge, and NeoForge instances with multi-instance management, import/export, cloning, backup, and restore.
- Instance health scan, duplicate-mod detection, corrupt JAR quarantine, dependency repair, crash diagnosis, and Java preparation.
- Mod Center, modpacks, resource packs, shaders, and data packs with target-version compatibility filtering.
- Safe Mode Launch, World Time Machine, seed maps, one-click server creation, Server Control Room, and authentication switching.
- Terracotta multiplayer and saved-server management.

### 5. Official installer and uninstaller

- Inno Setup 6.7.3 provides a modern Simplified Chinese and English installation wizard.
- Existing instances, worlds, mods, accounts, settings, and downloads are preserved by default.
- The standard Windows uninstaller removes program files, shortcuts, and registry entries, with optional user-data cleanup.
- Minecraft, Java, mods, assets, and server files are never bundled; they are downloaded from external sources.

### 6. GitHub Releases checks, in-app download, and installation

- Checks the latest stable Release of `hhxuamail-web/MC-Aether-Launcher` after startup with ETag support and an eight-hour local cache.
- The persistent update entry lives in **Settings → Launcher Updates** without changing the sidebar; a subtle badge appears on the title-bar version number when an update is available.
- The update sheet shows version changes, release notes, installer name, size, and SHA-256, with a link to the GitHub release page.
- Before downloading, the launcher refreshes release metadata and verifies connectivity to both the GitHub API and installer download node.
- Downloads run inside the launcher with progress, speed, cancellation, resume, and cached-file reuse; size and SHA-256 verification are mandatory.
- Verified installers launch Inno Setup, which closes the old launcher during installation. Windows may still request administrator confirmation.

## Upgrade notes

- Installing 2.0.0 preserves existing user data by default.
- User-data deletion is available only through an explicit option and confirmation in the installer or paired uninstaller.
- The previous test build is replaced without keeping a second launcher installation.
- Close Minecraft, the launcher, and any local server before upgrading.

## Who this release is for

Version 2.0.0 is intended for Minecraft Java Edition players who want one clear, dependable Windows launcher for downloading versions, managing mods and instances, repairing problems, backing up worlds, and running local servers.

## Verification

- Syntax, UI structure, UI performance, task state, health repair, server manager, and advanced-tools checks passed.
- A 240-event task stress test produced one rendered frame, zero list structure rebuilds, and 100% node reuse.
- Electron visual checks covered all primary pages, 16 themes, the creation studio, task dock, live download details, health repair, and server management.
- Installer version, built-in files, and SHA-256 were verified.
