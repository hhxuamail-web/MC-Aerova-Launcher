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
4. Build one deduplicated verified inventory covering the client, libraries, natives, asset index, asset objects, and logging config.
5. Before networking, check exact size and SHA-1 for every existing item and mark only verified files as cached.
6. Download missing or invalid items by category. There is no independent trusted "libraries completed" state.
7. Recheck every processed file, then run a final audit over the complete inventory.
8. Revalidate expanded legacy virtual assets, save the merged profile, and create the readable instance directory.

Tasks are independent and may run concurrently. Files sharing a destination are coalesced, so two instances do not issue duplicate requests for the same library or asset.

## Download resilience

- Category-aware speed testing for clients, assets, and Maven files
- Mojang, BMCLAPI, MCIM, and domestic Maven fallback chains
- BMCLAPI library URLs test both `/maven/` and `/libraries/` so one unavailable route cannot block the library phase
- File-level concurrency with one streaming connection per file
- HTTP Range resume through `.part` files
- Stall and total-duration guards
- SHA-1 verification before promoting a partial file
- Existing files require exact size and SHA-1 before reuse; same-name/same-size corrupt caches are downloaded again
- The complete inventory must pass a final audit before the instance is committed
- Invalid partial files discarded before retry
- Resumed bytes included in task progress
- Retries do not count already-downloaded resume bytes twice
- Per-task active file, source, speed, bytes, and stage history
- Pause, resume, and cancel controls; pause preserves partial files while cancel removes unfinished instance data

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

`node scripts/test-download-integrity.js` verifies same-size/corrupt content detection, exact-size enforcement, valid cached inventory, and both BMCLAPI `/maven` and `/libraries` routes.

`node scripts/test-rebuilt-download.js` performs a real empty-directory installation and final audit. On the development network, `a1.2.6` completed all 478 files and 49,704,608 bytes at 100%. A second instance of the same version then reused all verified shared data with zero network transfer.
