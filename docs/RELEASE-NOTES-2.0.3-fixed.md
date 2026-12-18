# Aether Launcher 2.0.3-fixed Release Notes

## Fixes

- The Download Center header now keeps only the main “Download Center” title.
- Removed the small English eyebrow above the title.
- Removed the small explanatory subtitle below it across versions, modpacks, mods, resource packs, shaders, and data packs.
- Retained the v2.0.3 premium UI refinement, 85% global scale, startup update prompt, in-app download, SHA-256 verification, and automatic installer handoff.
- README files and release notes remain outside the installer.

## Version comparison fixes

- Treat `fixed`, `hotfix`, `patch`, `rev`, and `revision` as post-release revisions instead of ordinary pre-releases.
- `2.0.3-fixed` now compares higher than `2.0.3`, and `2.0.3-fixed.1` compares higher than `2.0.3-fixed`.
- Ordinary `alpha`, `beta`, and `rc` suffixes remain below the stable version.
- Fixed the up-to-date asset card incorrectly saying SHA-256 was missing; its button now reads **Already up to date**.
