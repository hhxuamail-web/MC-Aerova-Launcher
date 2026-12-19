# Launcher Updates and Publishing

Aether Launcher uses GitHub Releases directly as its update source. No separate `update.json` host is required.

- Repository: `hhxuamail-web/MC-Aerova-Launcher`
- Check endpoint: `https://api.github.com/repos/hhxuamail-web/MC-Aerova-Launcher/releases/latest`
- Compatibility fallback: `hhxuamail-web/MC-Aether-Launcher`
- Cache: `update-cache.json` inside the launcher user-data directory

## Client behavior

- Runs a background check about three seconds after startup.
- Caches results for eight hours; manual checks bypass the TTL.
- Supports GitHub `ETag` and `304 Not Modified`.
- Version comparison supports post-release suffixes such as `fixed`, `hotfix`, and `patch` while retaining standard ordering for `alpha`, `beta`, and `rc` pre-releases.
- The persistent update entry lives in **Settings → Launcher Updates**.
- When a new release is found and has not been dismissed, the update sheet opens automatically once; current version and update status are shown together in **Settings → Launcher Updates**.
- **Later** suppresses only the current release; a newer version can prompt again.
- **Download and Install** first refreshes release metadata and probes both the GitHub API and installer redirect node. It prefers the binary asset endpoint on `api.github.com`, with the browser download URL as a fallback.
- Files are downloaded to `%LOCALAPPDATA%\aether-launcher-updater` with progress, speed, cancellation, resume, and verified-file reuse.
- Installation requires an exact size and SHA-256 match before launching the Inno Setup installer.
- Setup starts with `/SILENT /CLOSEAPPLICATIONS /NORESTART`; Windows may show UAC, after which the old launcher closes automatically.

## Publishing a release

1. Update the `package.json` version, for example `2.1.0`.
2. Build the installer and calculate its SHA-256.
3. Create a GitHub Release with a semantic tag such as `v2.1.0`.
4. Attach the installer, preferably named `Fengman-Aerova-2.1.0-setup.exe`.
5. Do not mark it as a pre-release; GitHub's latest endpoint skips pre-releases.
6. Put the release summary and changes in the Release body.
7. Publish the Release.

When GitHub provides an attachment `digest: sha256:...`, the launcher displays it and uses it for verification. Without a SHA-256 digest, in-app installation is disabled, while the GitHub release page remains available for manual download.

## Verification

```powershell
npm run test:update-service
npm run test:ui
```
