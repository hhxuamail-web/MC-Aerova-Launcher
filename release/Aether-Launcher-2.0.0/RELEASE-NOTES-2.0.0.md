# Aether Launcher 2.0.0 Release Notes

Version 2.0.0 is the Command Center UI release. It keeps the verified download engine, instance maintenance tools, content centers, multiplayer tools, and server management added in the 1.0.0 line while redesigning the complete visible interface.

## Interface overhaul

- Rebuilt the visual system from scratch as Graphite Studio: flat graphite surfaces, crisp borders, restrained accent usage, stronger contrast, and larger controls.
- Redesigned the title bar, sidebar, page headers, primary buttons, inputs, selects, tabs, cards, lists, status chips, task dock, and modals.
- Kept the left navigation sidebar layout while replacing its markup and styling with a new flat navigation rail.
- Added a global command palette with `Ctrl + K` and `/`, searchable across pages, tools, content centers, settings, actions, and installed instances.
- Added a dashboard-style home page with a quick launch card, environment metrics, recent instances, shortcuts, calendar, and pinned worlds.
- Rebuilt the instance creation flow as a two-column setup studio and converted common dialogs into right-side workspace sheets.
- Rebuilt the Microsoft account flow as a two-column account center with separate identity, security, and device-code authorization sections.
- Consolidated instance health scanning and repair into the Instance Library maintenance toolbar and removed the duplicate toolbox card.
- Reworked every main page: Home, Instance Library, Download Center, Multiplayer, Toolbox, and Settings.
- Restyled high-traffic dialogs including instance creation, health repair, Server Control Room, mod center details, backup flows, and task management.
- Fixed task-dock action wrapping, unified segmented-tab active states across pages, and corrected icon/text spacing in account and fine-print notices.
- Disabled native browser image dragging across instance cards, content cards, previews, and dialogs.
- Kept all 16 theme accents and made the new surfaces respond to each theme.

## Existing product capabilities

- Verified mirror-aware Minecraft downloads with pause, resume, cancellation, source fallback, and shared caches.
- Vanilla, Fabric, Forge, and NeoForge instances.
- Mod Center, modpacks, resource packs, shaders, and data packs.
- Instance health scan and automatic repair for missing dependencies, corrupt JARs, and duplicate mod IDs.
- Safe Mode Launch and World Time Machine.
- One-Click Server Forge and Server Control Room.
- Terracotta multiplayer and saved-server management.
- Inno Setup 2.0.0 installer with paired uninstaller and optional user-data cleanup.

## Display and performance refinements

- Batched task updates in the main process and coalesced renderer refreshes to one animation frame, avoiding repeated full-frame work during concurrent downloads.
- Rebuilt the download list as incremental task-node updates; progress changes preserve scroll position, expanded rows, and keyboard focus instead of replacing the full `innerHTML`.
- Reused existing nodes for overview metrics, the task dock, and live details; the detail timeline now rebuilds only when a new stage record arrives.
- Unified the download manager and detail sheet into single-scroll layouts and fixed the task-row default button background, duplicate multi-task byte totals, and cramped detail fields.
- Enabled off-screen render skipping for long card lists, paint containment for media frames, and lazy loading for remote card images.
- Removed backdrop blur from the continuously updating task dock and paused its loading animation while hidden.
- Unified keyboard focus outlines, scroll boundaries, and task-status colors across all 16 themes.
- Rebuilt the instance creation studio with game-style icon steps, a live instance preview card, friendlier copy, clearer version/loader controls, cleaner review cards, and custom styling for dynamically generated mod remove/clear buttons instead of browser-default gray controls.

## Upgrade notes

- Installing 2.0.0 preserves existing instances, worlds, mods, accounts, settings, and downloads by default.
- Deleting user data remains an explicit optional choice in the installer or paired uninstaller.
- Game files, Java runtimes, mods, and server files remain external downloads and are not bundled in the installer.

## Verification

- `npm run check` passed.
- `npm run test:ui-performance` passed: 240 task events rendered in one frame with zero list structure rebuilds and 100% node reuse.
- Server manager, instance health repair, advanced tools, and task-state tests passed.
- Electron visual checks covered all main pages, the left navigation, command palette, creation wizard, task dock, health repair, and server management.
- Installer version, embedded assets, and SHA-256 were verified for the 2.0.0 build.
