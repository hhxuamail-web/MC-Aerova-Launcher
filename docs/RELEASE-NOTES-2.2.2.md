# Fengman Aerova Launcher 2.2.2 Release Notes

## Light Theme Completion

- Fixed the dark version-type filter bar in Download Center: Release, Snapshot, Beta, Alpha, and All now use a light gray container, readable text, a blue active chip, and a blue underline.
- Applied the same Light theme treatment to the create-instance version selector and to every shared `.chip-group`, including mod filters and download queue filters.
- Added explicit Light theme styling for version rows, hover states, selected states, version inspector facts, and installer loader options.
- Reduced Light theme glare across the application: the canvas is now `#e3e5e8`, primary panels are `#eef0f2`, nested cards are soft gray instead of pure white, inputs use `#e4e7eb`, and buttons use a restrained gray hierarchy.
- Updated the Light theme update dialog to the same softer palette without changing its centered layout or readable typography.

## Interface Cleanup

- Removed the long explanatory paragraph from the Settings brand card. The card now contains only the Aerova mark, **风满启动器**, and the brand line **山有风，时小满**, aligned cleanly to the right.
- Retained all 2.2.1-fixed changes: the rebuilt centered update dialog, readable 30px title and 16px release notes, two-column layout, and in-app update workflow.

## Verification

- `npm run check`
- `npm run test:ui`
- `npm run test:update-service`
- `npm run test:ui-performance`
- Captured and inspected the Light theme Download Center version filters, Settings brand card, and update dialog.
