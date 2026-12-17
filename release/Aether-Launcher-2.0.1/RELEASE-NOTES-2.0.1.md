# Aether Launcher 2.0.1 Release Notes

## About this release

Aether Launcher 2.0.1 is a focused update to the launcher's own update experience. Building on the complete 2.0.0 feature set, it adds GitHub Releases checks, connectivity preflight, in-app downloads, resume and cancellation, mandatory SHA-256 verification, and a verified handoff to the Inno Setup installer.

Players can now open **Settings → Launcher Updates**, review the new release, verify that GitHub endpoints are reachable, and download the installer inside the launcher. After verification, setup launches and closes the old launcher during installation.

## What is new

### 1. GitHub Releases checks

- Checks the latest stable Release of `hhxuamail-web/MC-Aether-Launcher` six seconds after startup.
- Uses ETag, 304 support, and an eight-hour cache; manual checks bypass the cache.
- The persistent update entry lives only in **Settings → Launcher Updates** without changing the sidebar.
- The title-bar version pill receives an update dot, with one optional in-app notice.
- **Later** suppresses only the current release; a newer version can prompt again.

### 2. Connectivity preflight

- **Download and Install** first forces a fresh release and attachment lookup.
- Probes both the GitHub Releases API and installer download node before downloading.
- Prefers the binary asset endpoint on `api.github.com`, then falls back to the browser download URL.
- Network, proxy, and timeout failures are reported before the download reaches 0%.

### 3. In-app download and verification

- Shows live progress, downloaded size, total size, and speed.
- Supports cancellation and resume using `.part` files in `%LOCALAPPDATA%\aether-launcher-updater`.
- Requires exact Release asset size and GitHub SHA-256 matches before installation.
- Reuses an already downloaded and verified installer for the same version.
- Releases without a SHA-256 digest cannot install automatically, but their GitHub release page remains available.

### 4. Verified installer launch

- Launches Inno Setup with `/SILENT /CLOSEAPPLICATIONS /NORESTART`.
- Windows may show a UAC confirmation; after approval, the old launcher closes and setup upgrades the application.
- If UAC is cancelled or launching is denied, the current launcher remains open and reports the failure.
- Fixed a startup failure caused by using an invalid Electron `localAppData` path.

### 5. Other

- Redesigned the update sheet with connection, download, verification, and installation states.
- Release notes continue to load dynamically from GitHub and are not embedded in the installer.
- Existing instances, worlds, mods, accounts, settings, and download caches are preserved.

## Upgrade notes

- Installing 2.0.1 preserves all user data by default.
- Close Minecraft, the launcher, and any local server before upgrading.
- The installer is still unsigned, so Windows SmartScreen may require **More info → Run anyway**.

## Verification

- `npm run check` passed.
- `npm run test:update-service` passed with connection preflight, download, cache reuse, cancellation, SHA-256 verification, and tampered-file rejection coverage.
- UI, UI performance, task state, download integrity, proxy fallback, pause/resume, health repair, Server Control Room, and advanced-tools tests passed.
- The GitHub API asset node was tested against the real repository and returned the expected installer size and SHA-256.
