# Launcher Updates and Publishing

Aether Launcher uses GitHub Releases directly as its update source. No separate `update.json` host is required.

- Repository: `hhxuamail-web/MC-Aether-Launcher`
- Check endpoint: `https://api.github.com/repos/hhxuamail-web/MC-Aether-Launcher/releases/latest`
- Cache: `update-cache.json` inside the launcher user-data directory

## Client behavior

- Runs a background check six seconds after startup.
- Caches results for eight hours; manual checks bypass the TTL.
- Supports GitHub `ETag` and `304 Not Modified`.
- The persistent update entry lives in **Settings → Launcher Updates**.
- The title-bar version pill receives an update dot, and a new release can produce one in-app notice.
- **Later** suppresses only the current release; a newer version can prompt again.
- Downloads are handed off to the system browser and never executed automatically.

## Publishing a release

1. Update the `package.json` version, for example `2.1.0`.
2. Build the installer and calculate its SHA-256.
3. Create a GitHub Release with a semantic tag such as `v2.1.0`.
4. Attach the installer, preferably named `Aether-Launcher-2.1.0-setup.exe`.
5. Do not mark it as a pre-release; GitHub's latest endpoint skips pre-releases.
6. Put the release summary and changes in the Release body.
7. Publish the Release.

When GitHub provides an attachment `digest: sha256:...`, the launcher displays it automatically. Downloads still work when no digest is available.

## Verification

```powershell
npm run test:update-service
npm run test:ui
```
