# Fengman Aerova Launcher 2.2.1 Release Notes

## Light Theme Fixes

- Fixed low contrast on minimize, maximize, and close buttons in Light theme.
- Fixed Instance Library filter bars, maintenance toolbar, and right rail still rendering as dark surfaces.
- Fixed Terracotta provider badge, room start card, and step cards showing dark backgrounds with dark text.
- Fixed overly faint Download Center catalog stats and abnormal disabled, read-only, and filter selects.
- Restored the select arrow to a crisp 5px indicator after the global background reset.
- Fixed Settings switches still using dark rails in Light theme.

## Layering and Clarity

- Light theme now uses a light-gray canvas, pure white panels and cards, light-gray inputs, and clear borders.
- Dark theme adds clearer panel top edges, blue selected states, and blue-gray navigation hierarchy.
- Primary actions and active selections use blue in both themes; secondary buttons use gray.
- The brand line is blue and Light theme automatically uses the dark logo.
- Tool, metric, shortcut, and status icons keep restrained semantic color.

## Verification

- `npm run check`
- `npm run test:ui`
- `npm run test:ui-performance`
- Audited light-theme Instances, Multiplayer, Download Center, Settings, and select controls.

