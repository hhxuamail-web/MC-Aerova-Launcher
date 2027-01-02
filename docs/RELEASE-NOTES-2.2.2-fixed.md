# Fengman Aerova Launcher 2.2.2-fixed Release Notes

## Complete Light Theme Coverage

- Rebuilt the Light theme command palette: search row, input, item icons, selected row, tags, arrows, empty state, and footer all use light surfaces with readable dark text and blue selection.
- Fixed the task dock and download task list in Light theme: task buttons, running/paused/error cards, progress tracks, actions, and status text no longer inherit dark-only colors.
- Fixed the account dialog: identity card, Microsoft sign-in card, security note, account tags, descriptions, and kicker labels now follow the light surface hierarchy.
- Fixed the create-instance studio: sidebar, brand notes, step indicators, top bar, form labels, helper text, wizard note, review tiles, mod picker, and footer navigation now use light surfaces and readable text.
- Fixed the Seed Workbench: control labels, helper text, history/favorite controls, current seed card, toolbar, status bar, empty state, and webview backing surface now use light-theme colors.
- Fixed log tools, server-manager tabs, tool tags, mod media placeholders, instance icon placeholders, and tool/memory/seed icon tiles.
- Corrected low-contrast muted text, small labels, blue status badges, version pills, install actions, source latency labels, range marks, and common secondary text throughout the Light theme.

## Retained Improvements

- Retains the soft gray Light palette introduced in 2.2.2, including `#e3e5e8` canvas and `#eef0f2` panels.
- Retains the rebuilt centered 1000px update dialog, English filename policy, HarmonyOS Sans, and removed Settings brand paragraph.
- Adds a development-only Light surface and contrast audit used to scan major pages, dialogs, and tool views before release.

## Verification

- `npm run check`
- `npm run test:ui`
- `npm run test:update-service`
- `npm run test:ui-performance`
- Automated Light theme audits reported 0 dark-surface regressions and 0 low-contrast text issues across the audited pages and dialogs.
