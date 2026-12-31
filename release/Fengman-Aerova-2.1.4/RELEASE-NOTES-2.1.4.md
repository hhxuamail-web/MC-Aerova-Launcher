# Fengman Aerova Launcher 2.1.4 Release Notes

## Component-Based Toolbox

- Rebuilt the Toolbox as six component cards with standalone feature pages, removing the duplicate secondary tab bar.
- Java Runtime, Launch Log Diagnosis, Safe Mode Launch, Memory Optimization, World Time Machine, and Seed Explorer now open as pages instead of dialogs.
- Each feature page includes a **Back to Toolbox** button in the top-right corner, with `Esc` and `Alt + Left` shortcuts.
- Added the Seed Explorer preview card to Tool Overview and routed entry points from the Instance Library, world list, command palette, and automatic crash diagnosis to the matching workbench page.

## Seed Explorer Redesign

- Reworked the control rail, map toolbar, empty/loading states, and fullscreen layout.
- Added recent seeds, favorites, share-link copying, immediate version switching, slow-loading hints, and quick biome/structure searches.
- Supports random seeds, copy, zoom, in-app fullscreen, open-in-browser, and persistent local favorites.

## Download Center Header Re-Layout

- Removed the “Smart speed-tested source” badge.
- The header now shows **Download Center** plus the current section title: Game Versions, Modpacks, Mod Center, Resource Packs, Shaders, or Data Packs.
- Moved catalog stats beneath the description and kept the Download List action and target-instance chip on the right.

## Global Heading Scale

- Reduced major heading sizes across Home, Instances, Download Center, Multiplayer, Toolbox, Settings, primary dialogs, and standalone tool pages.

## Verification

- `npm run check`
- `npm run test:ui`
- `npm run test:ui-performance`
- `npm run test:update-service`
- `npm run test:task-state`
- `npm run test:advanced-tools`
- `npm run test:health-repair`
- `npm run test:server-manager`
- `npm run test:memory-optimizer`

