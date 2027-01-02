# Fengman Aerova Launcher 2.2.2-fixed

**A more complete, dependable, and practical Minecraft Java launcher**

Fengman Aerova is a Windows launcher for Minecraft Java Edition that brings verified downloads, instance management, content discovery, runtime maintenance, and server tools into one clear, modern desktop workspace. It focuses on the work that surrounds playing the game: unstable downloads, difficult mod troubleshooting, scattered content sources, unprotected worlds, and fragmented server setup.

Version 2.2.2-fixed completes Light theme coverage for every remaining component. The command palette search row and item icons, task dock and task list, account dialog cards, create-instance sidebar and footer, Seed Workbench controls, log tools, server tabs, tags, and media placeholders now have light surfaces and readable text. All 2.2.2 gray-hierarchy and typography cleanup is retained.

> Version note: 2.2.2-fixed is the final Light theme audit release of Fengman Aerova, covering the remaining component-level dark surfaces and low-contrast text.

## Highlights

### Verified downloads

- One inventory covers the client, libraries, natives, asset index, assets, and logging configuration.
- Exact size and SHA-1 verification are required before a file is reused.
- The complete inventory is audited before an instance is committed.
- Concurrent file downloads, pause/resume, cancellation, retries, and source fallback.
- BMCLAPI, Mojang, domestic Maven, and official Maven fallback chains.
- BMCLAPI libraries try both `/maven/` and `/libraries/`.
- Verified clients, libraries, assets, and Java runtimes are reused across instances.
- Automatic direct networking when the Windows system proxy fails.

### Instance management

- Vanilla, Fabric, Forge, and NeoForge.
- Multiple instances and concurrent downloads.
- Per-instance Java, memory, JVM arguments, language, and server launch settings.
- Export, import, clone, backup, restore, repair, health scan, dependency repair, recoverable quarantine, and crash diagnosis.
- Automatic matching and preparation of Minecraft Java runtimes.

### Official installer and uninstaller

- Built with Inno Setup 6.7.3 and a modern dynamic wizard.
- Branded dark wizard graphics with Simplified Chinese and English interface support.
- Selectable installation directory, desktop shortcut, Start Menu entries, and launch-after-install.
- Automatically replaces the previous NSIS test installation.
- The standard Windows Apps & Features uninstaller removes program files, shortcuts, and registry entries.
- Optional user-data deletion during uninstall; data is preserved by default.
- No second uninstall tool is installed; cleanup and registration removal are handled by the paired Inno Setup uninstaller.

### Content centers

- PCL-inspired Mod Center with target-instance compatibility, filters, sorting, details, exact versions, and dependency planning.
- Modpack market with compatible versions, loaders, target runtime, and new-instance installation.
- Resource packs, shaders, and data packs with project details and exact file-version selection.

### GitHub Releases update checks

- Checks the latest stable Release of `hhxuamail-web/MC-Aerova-Launcher` after startup and caches the result for eight hours, with the legacy repository kept as a compatibility fallback.
- The current version and update entry live together in **Settings → Launcher Updates**, without occupying the title bar or sidebar. An undismissed new release opens the update sheet automatically once after the startup check.
- The update sheet shows current and latest versions, release notes, installer name and size, plus the SHA-256 digest provided by GitHub.
- **Download and Install** first verifies connectivity to GitHub Releases and the installer node, then downloads inside the launcher with progress, speed, cancellation, and resume support.
- After download, the launcher verifies file size and SHA-256 before starting the Inno Setup installer; Windows may request administrator confirmation.
- Failed checks fall back to the previous cache and never block normal launcher use.
- See [Launcher Updates and Publishing](LAUNCHER-UPDATES.md) for the release workflow.

### Advanced toolbox

- **Component workbench**: Tool Overview contains six component cards — Java Runtime, Launch Log Diagnosis, Safe Mode Launch, Memory Optimization, World Time Machine, and Seed Explorer. Each opens as a standalone page rather than a dialog, with a Back to Toolbox button and `Esc` / `Alt + Left` shortcuts.
- **Seed Explorer**: recent seeds, favorites, version switching, quick biome and structure searches, zoom, copy, share link, in-app fullscreen, and open-in-browser actions.
- **Memory Optimization**: trims the idle working sets of background processes accessible to the current user without terminating programs or modifying game files, then reports before/after available memory, working-set memory trimmed, trimmed process count, and elapsed time. An optional pre-launch pass is available in Settings.
- **Safe Mode Launch**: temporarily removes mods and restores them after game exit.
- **World Time Machine**: backs up all worlds and restores individual snapshots with a safety backup.
- Online/offline server authentication switching.
- Instance health scan and repair from the Instance Library maintenance toolbar, while the Toolbox keeps Java scanning, memory optimization, log diagnosis, Safe Mode, World Time Machine, and seed maps.
- **Multiplayer → Servers** brings together **One-Click Server Forge**, **Server Control Room**, and **Server Status** for official server downloads, configuration and backup management, latency checks, and player counts.

### Interface

- Two neutral themes only: Dark (black) and Light (white), with blue primary actions, gray secondary actions, and restrained semantic colors.
- The interface and embedded map UI use bundled offline **HarmonyOS Sans** for consistent Chinese, English, and numeric typography.
- Unified Graphite Studio visual system across Home, Instance Library, Download Center, Multiplayer, Toolbox, and Settings.
- Major page headings, tool page titles, and dialog titles are reduced globally for a tighter reading rhythm.
- Fixed left navigation rail, global command palette with `Ctrl + K`, and a quick launch dashboard on the home page.
- The home page now uses time-aware greetings, an immersive launch surface, icon-led metric cards, and stronger continue-playing and discovery paths.
- The desktop layout is tighter and Codex-inspired: narrower sidebar, compact buttons and inputs, denser cards, while keeping instance artwork and status colors.
- The complete interface is scaled to 85% to show more content while keeping primary text clear.
- The Update Available dialog is rebuilt as a 1000px-class centered release panel with a two-column layout, large 30px title, 16px release notes, readably sized progress and action controls, and complete Dark / Light styling. No extra CSS zoom is applied.
- Light theme uses a soft gray hierarchy: `#e3e5e8` canvas, `#eef0f2` panels, `#f3f4f6` nested cards, and `#e4e7eb` inputs. The command palette, task dock, account dialog, create wizard, Seed Workbench, log tools, server tabs, tags, and media placeholders are fully theme-aware; automated audit results are clean for dark surfaces and low-contrast text.
- The Multiplayer section uses a balanced two-column room workspace, structured onboarding, and unified saved-server forms; the Servers tab no longer shows the Terracotta provider card.
- Every Download Center search field, select, filter label, and action bar now uses a compact height; all five data-pack filters stay on one row so results reach the first screen sooner.
- Content cards use equal-height flex layouts with Details and Install actions pinned to the bottom, while titles, authors, and download counts occupy separate lines.
- The Download Center header uses **Download Center** as the overall title and shows the current section title beside it — Game Versions, Modpacks, Mod Center, Resource Packs, Shaders, or Data Packs. Catalog stats sit under the description, while the Download List button and target-instance chip stay on the right.
- The active pagination page uses a neutral blue selected state with high-contrast text and a clear border.
- A dedicated two-column setup studio for creating instances and right-side workspace panels for dialogs.
- Larger, higher-contrast controls and clearer card hierarchy for practical daily use.
- Redesigned instance library, download center, content centers, dialogs, backup flows, and task list.
- Fully collapsible task window while background work continues in Download List.
- The title bar clearly identifies **风满启动器 / AEROVA** with the Hui Feng mark; the current version appears in **Settings → Launcher Updates** as `v2.2.2-fixed`.
- Brand colors are deep indigo `#2D2A57`, teal `#3E8E82`, paper `#F7F3EA`, and deep ink `#27234C`, with reverse and light-teal variants for dark surfaces.
- The application background is pure black `#000000`; cards, panels, buttons, dialogs, and navigation use flat surfaces with no glow, colored shadow, or radial light pools.
- Four solid surface levels separate page, panel, nested card, and input controls, with stronger secondary text, headings, borders, and selected states.
- Minimize, maximize, and close controls use their own no-drag hit regions so the window drag layer never consumes their clicks.

## Installation

Requirements:

- Windows 10 or Windows 11 x64
- Internet access
- At least 4 GB RAM; 8 GB or more is recommended for large modpacks

1. Run `Fengman-Aerova-2.2.2-fixed-setup.exe`.
2. Choose the installation directory.
3. Optionally clear old test-build user data; this is disabled by default.
4. Finish installation and launch Fengman Aerova.

The installer does not bundle Minecraft clients, libraries, assets, Java, or Modrinth content. Game files are downloaded from external sources when an instance is installed.

## Quick start

1. Optionally sign in with Microsoft; otherwise use an offline profile.
2. Open **Download Center**, choose a Minecraft version and loader.
3. Select Java and memory, then add the installation to the Download List.
4. Launch the game from **Instances** after installation.
5. Use **Safe Mode Launch** when diagnosing mod conflicts.
6. Open **Multiplayer → Servers → One-Click Server Forge** to create a local Java server.

## Server Forge

Choose the Minecraft version, server name, memory, port, and authentication mode, then accept the Minecraft EULA.

Common console commands:

```text
whitelist add <player>
whitelist reload
op <player>
save-all
stop
```

Always stop the server with `stop`; do not close the console window directly.

## Data locations

```text
%APPDATA%\Aether Launcher
```

The legacy folder name is retained internally for compatibility. The visible product, installation folder, executable, installer, and uninstaller now use “风满启动器”.

- Settings and account data: `%APPDATA%\Aether Launcher`
- Game root: `%APPDATA%\Aether Launcher\game`
- Instances: `%APPDATA%\Aether Launcher\game\instances`
- Shared libraries: `%APPDATA%\Aether Launcher\game\libraries`
- Servers: `%APPDATA%\Aether Launcher\game\servers`
- Backups: `%APPDATA%\Aether Launcher\game\backups`

## Updates and uninstall

- The installer offers optional cleanup of old-version user data.
- Cleanup is disabled by default and requires a second confirmation.
- The paired Inno Setup uninstaller removes programs, shortcuts, and uninstall registry entries.
- User data is preserved by default and is removed only after explicit confirmation.

## Official release folder

```text
release/Fengman-Aerova-2.2.2-fixed
```

It contains:

- `Fengman-Aerova-2.2.2-fixed-setup.exe`
- English and Chinese README files
- English and Chinese 2.2.2-fixed release notes
- `SHA256.txt`

## Verification

```powershell
npm run check
npm run test:catalog
npm run test:stable-download
npm run test:proxy-fallback
npm run test:advanced-tools
npm run test:memory-optimizer
npm run dist
```

## Known limitations

- Windows x64 is the current target platform.
- The executable is unsigned; SmartScreen may require **More info → Run anyway**.
- Minecraft, BMCLAPI, Fabric, Forge, NeoForge, Modrinth, and Terracotta availability depends on third-party services.
- Public servers should use online authentication or a whitelist.

## Documentation

- [Download Center](DOWNLOAD-CENTER.md)
- [Mod Center](MOD-CENTER.md)
- [Advanced Toolbox](ADVANCED-TOOLS.md)
- [Launcher Updates and Publishing](LAUNCHER-UPDATES.md)
- [Uninstaller](UNINSTALL.md)
- [2.2.2-fixed release notes](RELEASE-NOTES-2.2.2-fixed.md)

## License

MIT
