# Download Center architecture

## Scope

Aether's download center retrieves game files at installation time. The launcher package does not contain Minecraft clients, libraries, assets, Java runtimes, loader installers, mods, or modpacks.

## Version catalog

The catalog comes from the configured Mojang-compatible version manifest. BMCLAPI is the default source, with the official Mojang manifest as fallback. The current catalog is grouped into:

- Releases
- Snapshots
- Old Beta
- Old Alpha

Selecting a version fetches its version metadata and derives:

- Required Java major
- Client size
- Library/native size
- Asset-index size
- Estimated total download
- Existing instances using the version
- Active metadata and download source

Historical metadata without a `javaVersion` field is assigned a runtime from its version era.

## Install flow

1. Choose a version and loader.
2. Validate the loader against the selected Minecraft version.
3. Resolve the version profile and Java requirement.
4. Build a deduplicated file plan.
5. Download the client, libraries, natives, assets, and logging config.
6. Verify SHA-1 values where published.
7. Save the merged profile and create the readable instance directory.

Tasks are independent and may run concurrently. Files sharing a destination are coalesced, so two instances do not issue duplicate requests for the same library or asset.

## Download resilience

- Mirror-first URL resolution
- Official and Aliyun Maven fallback
- HTTP Range resume through `.part` files
- Stall, low-speed, and total-duration guards
- SHA-1 verification before promoting a partial file
- Invalid partial files discarded before retry
- Resumed bytes included in task progress
- Per-task active file, source, speed, bytes, and stage history

## Data sources

- `piston-meta.mojang.com`
- `bmclapi2.bangbang93.com`
- `resources.download.minecraft.net`
- `libraries.minecraft.net` and compatible Maven mirrors
- `meta.fabricmc.net`
- `maven.minecraftforge.net`
- `maven.neoforged.net`
- `api.modrinth.com`

## Tests

`node scripts/test-all-version-metadata.js` validates every current version's client, Java requirement, libraries, and download-plan construction.

`node scripts/test-concurrent-downloads.js` creates Alpha and Beta instances concurrently and verifies task isolation, current-file reporting, readable directory names, completion state, and Java 8 launch-command generation.
