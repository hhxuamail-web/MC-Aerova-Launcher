# Fengman Aerova Launcher 2.2.1-fixed Release Notes

## Rebuilt Update Dialog

- Removed the leftover `zoom: 0.7` rule that was stacked on top of the launcher's global 85% zoom, which made the update dialog render at roughly 60% and appear both tiny and blurry.
- Rebuilt the dialog as a wide, truly centered release panel: horizontal and vertical centering are enforced on the update backdrop, with a width of up to 1000 CSS pixels and responsive viewport limits.
- Enlarged the title to 30px, subtitle to 15px, release-notes body to 16px, version numbers to 23px, progress percentage to 20px, and action buttons to 40px high.
- Introduced a two-column layout: release notes occupy the left column, while the installer file, download progress, and installation guidance occupy the right column.
- Release notes are now rendered as real paragraph and bullet-list elements instead of one small preformatted text block.
- Added larger version cards for the current and latest releases, a larger status badge, larger installer metadata, a clearer progress bar, and a fixed-height footer action area.
- Added complete Dark and Light theme tokens for the dialog, including surfaces, borders, text, accent, progress, status, and button states, while keeping the flat glow-free visual language.
- Kept the update dialog readable on short windows through a compact-height responsive mode; narrow-window fallbacks stack the content without changing the desktop character.

## Compatibility

- Retains all 2.2.1 light-theme display fixes and the Dark / Light neutral theme system.
- Retains in-app update checking, GitHub connectivity check, resumable download, SHA-256 verification, installer launch, and update dismissal behavior.

## Verification

- `npm run check`
- `npm run test:ui`
- `npm run test:ui-performance`
- Captured and inspected centered update dialogs in Dark and Light themes before packaging.
