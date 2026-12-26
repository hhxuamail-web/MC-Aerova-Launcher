# Fengman Aerova Launcher 2.1.0 Release Notes

## Official brand upgrade

- The Chinese product name is now **风满启动器**, with **Aerova** as the English brand.
- Introduced the **Hui Feng / Turning** folded-ribbon A mark: the left ridge folds into wind, while the shortened right leg leaves an intentionally unfinished “almost full” foot.
- The brand line “Wind on the mountain. A moment just before fullness.” now appears on Home, at the bottom of Settings, in instance setup, and in the installer wizard.
- The title bar now clearly identifies **风满启动器 / AEROVA** instead of showing only an ambiguous wordmark.

## Icon and color system

- Application icon, installer, uninstaller, and window icon now use the deep-indigo rounded tile with the reverse paper and light-teal Hui Feng mark.
- Primary: `#2D2A57`; accent: `#3E8E82`; paper: `#F7F3EA`; deep ink: `#27234C`.
- Dark surfaces use the paper main form and light-teal `#79CFC1` accent block.
- Title bar, Home, and Settings brand components use the new Hui Feng mark and no longer show the old Aether wording.
- The application background is now pure black `#000000`; radial light pools, glow shadows, colored drop shadows, and decorative luminous pseudo-elements were removed from every module.
- Cards, buttons, inputs, pagination, and dialogs now use flat surfaces, with hierarchy expressed only through borders, fills, type weight, and spacing.
- Four solid surface levels distinguish the black page, dark panels, nested cards, and inputs; stronger headings, secondary text, borders, and selected states keep the interface legible without glow.
- Fixed the missing gap between the sidebar search and Home navigation, a truncated Toolbox label, and the seed-map viewport covering its settings and masthead.

## Product and compatibility

- Executable, installation directory, release installer, and uninstaller now use the Fengman name.
- Update checks now target `hhxuamail-web/MC-Aerova-Launcher`, with the legacy repository retained as a compatibility fallback.
- Installer filename: `Fengman-Aerova-2.1.0-setup.exe`.
- The internal `%APPDATA%\Aether Launcher` data directory remains compatible so existing instances, saves, accounts, and update history are preserved.
- Retains the unified Download Center header, compact filters, active-page highlight, bottom-aligned content actions, and server suite from 2.0.6-beta.
