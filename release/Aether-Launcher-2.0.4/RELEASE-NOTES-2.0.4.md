# Aether Launcher 2.0.4 Release Notes

## About this release

Aether Launcher 2.0.4 is the stable consolidation of every 2.0.3-fixed correction. Its standard numeric version makes it recognizable as an update by older 2.0.3 clients.

## What is new

- The Download Center header keeps only the main “Download Center” title, with the English eyebrow and description removed.
- Retains the 85% global scale, refined studio UI, 16 themes, startup update prompt, and in-app installation flow.
- Correctly orders `fixed`, `hotfix`, `patch`, `rev`, and `revision` as post-release suffixes.
- `2.0.3-fixed` sorts above `2.0.3`, and `2.0.3-fixed.1` sorts above `2.0.3-fixed`.
- Standard `alpha`, `beta`, and `rc` pre-releases remain below the stable version.
- Fixed the up-to-date asset card incorrectly saying SHA-256 was missing.
- Detects GitHub APIs and installer nodes before download, verifies size and SHA-256, then launches Inno Setup.
- README files, release notes, and introduction documents are not embedded in the installer.

## Upgrade notes

- Older 2.0.3 clients can recognize this update once the GitHub Release is published as `v2.0.4`.
- Installing 2.0.4 preserves all instances, worlds, mods, accounts, and settings by default.
