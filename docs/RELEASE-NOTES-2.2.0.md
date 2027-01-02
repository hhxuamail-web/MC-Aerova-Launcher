# Fengman Aerova Launcher 2.2.0 Release Notes

## Codex-Inspired Desktop UI

- Optimized for the PC desktop only, without mobile-style stacked layouts.
- Narrowed the sidebar to 228px, reduced the title bar to 40px, and tightened page padding, section gaps, and panel radii.
- Buttons, inputs, selects, tabs, tool cards, instance cards, settings controls, and dialogs now use more compact heights and padding.
- Home, Instances, Toolbox, Settings, Download Center, and dialogs share the same compact hierarchy and neutral surface system.

## Dark / Light Dual Theme

- Removed all colored theme options and kept only **Dark** and **Light (White)**.
- Dark theme: pure black background, dark gray panels, blue primary actions and selected states, gray secondary buttons.
- Light theme: light-gray canvas, pure white panels and cards, clear borders, blue primary actions and selected states, gray secondary buttons.
- Light theme automatically uses the dark logo; the brand line receives a blue treatment in both themes.
- Restrained color remains on tool, metric, shortcut, and status icons to avoid a lifeless monochrome UI.

## Carried Forward

- Reliable in-app update installer handoff.
- Consistent spacing across every Download Center section.
- Offline HarmonyOS Sans, Seed Explorer biome fixes, aligned window controls, component Toolbox pages, and English filenames.

## Verification

- `npm run check`
- `npm run test:ui`
- `npm run test:ui-performance`
- Verified dark and light themes across Home, Settings, and desktop-density screenshots.

