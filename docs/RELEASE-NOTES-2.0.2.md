# Aether Launcher 2.0.2 Release Notes

## About this release

Aether Launcher 2.0.2 improves update delivery. It keeps the 2.0.1 GitHub Release checks, connectivity preflight, in-app download, and SHA-256 verification, while opening the update sheet directly when a new release is found.

## What is new

### 1. Startup update prompt

- Checks the latest stable Release about three seconds after launch.
- Opens the update sheet automatically for a new release that has not been dismissed.
- Shows the automatic prompt only once per version in each application session.
- **Later** suppresses the current version; a newer release can prompt again.
- Closing the sheet without choosing **Later** allows the prompt to return on the next launch.

### 2. Centered update dialog

- The update sheet is centered horizontally and vertically instead of docking to the right.
- Existing release information, package details, connectivity, progress, and install controls remain unchanged.

### 3. Retained update features

- GitHub Releases API and installer-node connectivity preflight.
- Preferred binary asset endpoint on `api.github.com` with browser URL fallback.
- In-app progress, speed, cancellation, and resume support.
- Mandatory installer size and SHA-256 verification.
- Verified handoff to Inno Setup through Windows UAC.

## Upgrade notes

- Installing 2.0.2 preserves instances, worlds, mods, accounts, and settings.
- The persistent update entry remains in **Settings → Launcher Updates**.
- README files and release notes are not embedded in the installer.
