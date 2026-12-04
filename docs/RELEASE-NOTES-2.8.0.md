# Aether Launcher 2.8.0 Internal Test-Build Notes

> This was an internal test build. The current official release is 1.0.0.

## Downloading and networking

- Clients, libraries, natives, asset indexes, assets, and logging files now use one verified inventory.
- Existing files require exact-size and SHA-1 validation before reuse.
- A final full-inventory audit runs before an instance is committed.
- BMCLAPI libraries try both `/maven/` and `/libraries/` before official Maven fallback.
- New instances can reuse every verified client, library, and asset from the same version.
- Proxy-specific failures automatically fall back to direct networking for manifests, mirrors, images, Microsoft sign-in, and downloads.

## Toolbox

- Safe Mode Launch moves mods aside temporarily and restores them after game exit.
- World Time Machine backs up every world and restores individual snapshots with a pre-restore safety backup.
- One-Click Server Forge downloads the official Java server and prepares Java, EULA, and launch scripts.
- Server Forge supports online/offline authentication and can switch existing servers.
- Collapsing the floating task window now hides the full window; background work remains in Download List.

## Installation and removal

- The updater offers optional deletion of all old-version user data.
- A standalone full-uninstall tool removes the program, instances, saves, mods, caches, account data, shortcuts, and uninstall registry entries.
- The full-uninstall tool relocates itself to a temporary directory before deleting the complete installation directory.

## Carried forward from 2.7.0

- Complete version catalog and PCL-inspired Mod Center.
- Fabric, Forge, NeoForge, modpack, resource-pack, shader, and data-pack support.
- Java management, instance backups, crash diagnosis, multiplayer, seed map, and Microsoft sign-in.
