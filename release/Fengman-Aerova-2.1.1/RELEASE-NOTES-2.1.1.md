# Fengman Aerova Launcher 2.1.1 Release Notes

## Pure black and glow-free system

- The application background is now pure black `#000000`, shared by the title bar, sidebar, and content pages.
- Removed radial light pools, glow shadows, colored drop shadows, text shadows, and decorative luminous pseudo-elements across the interface.
- Cards, panels, buttons, inputs, pagination, and dialogs now use solid flat surfaces instead of light effects for hierarchy.

## Readability and gray hierarchy

- Added four surface levels: pure-black page, dark-gray panel, mid-gray nested card, and deeper input surface.
- Increased contrast for headings, secondary copy, labels, borders, hover states, and selections.
- Balanced Download Center descriptions and increased spacing in Settings and content card grids.
- Selected states now use solid theme fills and clear borders without returning to glow effects.

## Bug fixes

- Fixed the missing gap between the sidebar search button and Home navigation.
- Fixed the truncated World Time Machine label in the Toolbox.
- Fixed the seed-map viewport covering its controls and masthead, restoring the intended settings/map/status layout.
- Fixed overlapping zoom, fullscreen, and external-open hints in the empty seed-map state.

## Updates and compatibility

- Update checks target `hhxuamail-web/MC-Aerova-Launcher`, with the legacy repository retained as a fallback.
- Installer and historical user-data compatibility behavior remain unchanged.
