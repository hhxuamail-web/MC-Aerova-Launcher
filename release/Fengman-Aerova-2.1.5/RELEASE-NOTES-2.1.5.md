# Fengman Aerova Launcher 2.1.5 Release Notes

## Reliable In-App Update Install

- Removed `/CLOSEAPPLICATIONS` from the in-app update launch so Inno Setup no longer shows “Setup was unable to automatically close all applications”.
- The launcher now hides and exits automatically after starting the update installer.
- The installer force-closes `Fengman-Aerova.exe`, legacy `风满启动器.exe`, and legacy `Aether Launcher.exe` processes before replacing files.
- Restart Manager auto-close is disabled; exit handling is performed reliably by the launcher and installer script.

## Consistent Download Center Spacing

- Modpacks, Mod Center, Resource Packs, Shaders, and Data Packs now keep a consistent 16px gap between the filter panel and result module.
- Result headings in Mod Center and content centers no longer add duplicate top spacing.
- Game Versions keeps its existing internal filter-to-list spacing.

## Carried Forward from 2.1.4-fixed

- Offline HarmonyOS Sans typography.
- Expanded biome list and fixed biome/structure search.
- Window controls aligned to the top edge of the title bar.
- Component Toolbox pages, reworked Seed Explorer, Download Center section titles, and English filenames.

## Verification

- `npm run check`
- `npm run test:ui`
- `npm run test:ui-performance`
- Inno Setup installer script compilation passed.

