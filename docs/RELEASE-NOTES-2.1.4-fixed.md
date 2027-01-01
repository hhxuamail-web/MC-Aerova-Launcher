# Fengman Aerova Launcher 2.1.4-fixed Release Notes

## HarmonyOS Sans Typography

- The interface and embedded map now use **HarmonyOS Sans** for Chinese, English, and numeric text.
- Font files are bundled offline so the launcher does not depend on a system installation.
- Added a font notice in Settings and included the HarmonyOS Sans license plus the font-slicing component license.

## Seed Explorer Fixes

- The biome list now expands inside the control panel with its own scrolling, instead of being clipped by the panel edge.
- Reworked the biome and structure search flow: activate the map, click the map search button or send the shortcut, wait for the input, and then enter the target name.
- Fixed biome clicks that previously opened the list but never executed a real map search.

## Window Controls

- Minimize, maximize, and close buttons now align flush with the top and right edges of the title bar.
- All three buttons share the same width and full title-bar height, removing the top gap.

## English File Names

- Renamed the repository entry script from `启动器.bat` to `Aerova.bat`.
- Changed the installed executable filename to `Fengman-Aerova.exe` while keeping the visible display name “风满启动器”.
- The installer removes the old Chinese executable filename during upgrades to avoid duplicate files.

## Carried Forward from 2.1.4

- Component-based Toolbox pages, Back to Toolbox navigation, the Seed Explorer redesign, Download Center header re-layout, and globally reduced major headings remain included.

## Verification

- `npm run check`
- `npm run test:ui`
- `npm run test:ui-performance`
- Verified that the `HarmonyOS Sans` font face is loaded and ready.
- Verified title bar and window controls all start at `top: 0` with the same 44px height.
- Verified the expanded biome list stays fully visible with internal scrolling.
- Verified tracked repository files, the main executable, and installer use English filenames.

