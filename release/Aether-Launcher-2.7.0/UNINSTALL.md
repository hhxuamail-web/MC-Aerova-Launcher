# Aether Launcher Full Uninstaller

The release package includes `Aether-Launcher-2.7.0-full-uninstall.exe` as a standalone full-uninstall tool. After installing this version, it is also available from the Start Menu as **Aether Launcher 完整卸载工具**.

## Deletion scope

The tool scans and displays:

- Launcher program directory
- Instances, saves, mods, resource packs, shaders, and account data
- Launcher settings, logs, and default download cache
- Update cache and crash dumps
- A custom game directory stored in launcher settings
- Desktop and Start Menu shortcuts
- Uninstall registry entries

Detected items are selected by default and can be individually unchecked.

## Safety

- Administrator permission is requested so program files under `Program Files` can be removed.
- Clicking **Uninstall completely** shows every selected path and requires a second confirmation.
- Deletion cannot be undone. Back up any instances or saves that must be preserved.
- A custom game directory is read from the old configuration before that configuration is deleted and appears as a separate target.
- When launched from the installation directory, the tool copies itself to the temporary directory first, then removes the complete installation directory from that external copy.
- Shortcuts, uninstall registry entries, and the temporary copy are removed after completion.

## Usage

1. Close Aether Launcher and any running Minecraft instance.
2. Run `Aether-Launcher-2.7.0-full-uninstall.exe`.
3. Uncheck any target that should be preserved.
4. Click **Uninstall completely**.
5. Review the deletion scope and confirm.
6. Close the tool after completion.
