# Aether Advanced Toolbox

## Memory Optimization

- Opens from **Toolbox → Memory Optimize**, or search for **Memory Optimize** with `Ctrl + K`.
- Uses the same practical approach as PCL memory optimization: trims the idle working sets of background processes accessible to the current user so Windows can reclaim physical memory pages that are not currently needed.
- Never terminates processes and never modifies game files, caches, worlds, or user data.
- Reports available memory before and after optimization, working-set memory trimmed, processes trimmed, and elapsed time.
- Enable **Optimize memory before launch** under **Settings → Performance** to run the same safe pass before normal launches, multiplayer server launches, and Safe Mode launches. A failed optimization never blocks the game from starting.
- Windows only.

## Safe Mode Launch

- Temporarily moves the complete `mods` directory aside, creates an empty mods directory, and starts the selected instance.
- Useful for determining whether a startup crash is caused by a mod conflict.
- Restores the original mods automatically when the game exits.
- If the launcher closes unexpectedly, reopen the tool and select **Restore all mods**.
- Mods are never deleted. Name collisions during restoration are preserved under a recovery suffix.

## World Time Machine

- Lists worlds and historical world snapshots for the selected instance.
- Backs up every world in one operation.
- Restores one world from any individual snapshot.
- Automatically creates an extra safety snapshot of the current world before restoration.
- New snapshots contain `.aether-world.json`; older snapshots without metadata are inferred from the archive structure.

## One-Click Server Forge

- Opens from **Multiplayer → Servers**, alongside the other server management tools.
- Reads the selected version from the current Mojang manifest.
- Downloads the official `server.jar` through the external mirror pipeline; no server files are bundled in the installer.
- Uses Java matching the target version, preparing the runtime when needed.
- Requires explicit user confirmation of the Minecraft EULA.
- Generates `eula.txt`, `server.properties`, `start.bat`, and server metadata.
- Allows opening the server directory or starting it in a new console.

## Instance Health Repair

- Opens from **Instance Library → Instance Tools → Health & Repair** for the selected instance.
- Resolves missing mandatory dependencies by exact Modrinth project lookup with the target Minecraft version and loader.
- Maps Fabric API module dependencies to the compatible Fabric API release and recognizes nested Fabric API modules so repaired instances are not reported again.
- Moves unreadable JAR files and duplicate mod-ID copies into a timestamped directory under the launcher backup root; files are not permanently deleted.
- Keeps the newest duplicate mod file and records every quarantined file in the repair result.
- Leaves unmatched dependencies as explicit unresolved items instead of guessing and installing a wrong project.
- Refreshes the full health report after repair and shows installed, quarantined, unresolved, and failed actions separately.

## Server Control Room

- Opens from **Multiplayer → Servers**, next to One-Click Server Forge and Server Status.
- Edits MOTD, port, player cap, difficulty, default game mode, view distance, simulation distance, spawn protection, PvP, whitelist, online mode, and command blocks.
- Preserves all other keys in `server.properties` when saving exposed settings.
- Detects whether the server is listening on its configured port and clearly states when changes require a restart.
- Backs up the configured world together with `server.properties`, `eula.txt`, whitelist, operator list, and ban lists.
- Requires the server to be stopped before backup, restore, or deletion of a backup.
- Automatically creates a safety backup of the current server state before restoring an older backup.

## Tests

`node scripts/test-memory-optimizer.js` performs one real safe memory pass and verifies the available-memory, reclaimed-memory, process-count, elapsed-time, and timestamp fields.

`node scripts/test-advanced-tools.js` verifies safe-mode storage/restoration, world-snapshot listing, rollback, and the pre-restore safety snapshot.

`node scripts/test-server-builder.js 1.20.1` downloads the real 47,791,053-byte official server, selects Java 17, and validates EULA, the start script, and the saved server list.

`node scripts/test-health-repair.js` verifies missing-dependency matching, Fabric API nested modules, corrupt/duplicate quarantine, unresolved-dependency safety, and post-repair health results without network access.

`node scripts/test-server-manager.js` verifies server settings validation, running-server protection, backup contents, restore behavior, and pre-restore safety backups without downloading a server.
