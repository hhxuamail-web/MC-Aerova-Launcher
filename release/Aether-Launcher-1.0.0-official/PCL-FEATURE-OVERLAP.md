# PCL overlap audit

## Purpose

This audit maps PCL features that overlap with Aether and records the independent Aether implementation used for each area.

No PCL implementation code, XAML, assets, comments, or internal identifiers are copied.

## Feature map

| PCL area | Aether implementation | Status |
| --- | --- | --- |
| Minecraft version download | Version catalog, Java/file inspection, loader wizard, mirror fallback, concurrent task queue | Unified |
| Resource download | Modrinth-backed resource pack center with categories, sorting, details, version selection, exact install | Unified |
| Shader download | Shader center with filters, details, exact version selection and `shaderpacks/` installation | Unified |
| Data pack download | Data pack center with target-world selection and per-world `datapacks/` installation | Unified |
| Mod pack download | Version/loader/category/sort filters, full-page project detail, gallery and description, exact `.mrpack` selection, target runtime and new-instance installation | Unified |
| Mod download | Mod Center with target compatibility, categories, sorting, project details, exact version and dependency plan | Unified |
| Installed mod management | Search and enabled/disabled/update filters, import, update checks, batch update, folder access, and a single “Download new mod” handoff to Mod Center | Unified |
| Java setup | Per-instance Java compatibility check and automatic Mojang runtime preparation | Unified |
| Instance overview | Search, type filters, sorting, cards, recent instances, playtime, detail, clone, export, repair, delete, backups, diagnostics and logs | Retained and integrated |
| Instance launch setup | Per-instance Java, language, memory, JVM arguments and launch overrides | Retained and integrated |
| Microsoft/offline account | Device-code Microsoft login and offline profile | Retained and integrated |
| Global settings | Theme, Java path, game directory, memory, concurrency, source testing and launch behavior | Retained and integrated |
| Download progress | PCL-style aggregate overview, per-task current file/speed/elapsed time, pause/resume/cancel, authoritative main-process task store, revisioned snapshots and terminal-state protection | Unified |
| Instance commit | `.aether-installing` staging marker, `.aether-ready` commit marker, hidden partial instances, client fetched from the mirror, verified shared caches reused | Unified |
| Mainland acceleration | Category-aware source selection, Mojang/BMCLAPI fallback, file-level concurrency, one stream per file, `.part` resume, 429 backoff and shared caches | Replaced |

## Duplicate removal

- The legacy Modrinth search tab inside the instance mod manager was removed.
- Installed mods are managed from the instance manager.
- New mod discovery always opens the Mod Center with the correct target instance selected.
- Resource packs, shaders, and data packs now share one content-center architecture instead of separate grid implementations.

## Shared behavior

- Modrinth is the only source claimed by content centers that currently have no configured CurseForge API integration.
- Every install uses a real Modrinth version and a file compatible with the selected Minecraft version.
- SHA-1 is verified when the publisher supplies it.
- Download tasks report the current file and active source.
- Content centers do not bundle game files, mods, packs, shaders, or data packs in the installer.

## Verification

- All 927 Minecraft versions pass download-plan preflight.
- Fabric, Forge, and NeoForge mod searches pass.
- Iris Shaders installs its required Sodium dependency.
- Faithful 64x, Complementary Shaders and VeinMiner were installed through their respective centers into an isolated instance; the data pack was installed into a temporary world and all test files were removed.
- Forge 1.20.1 adventure modpack filtering returns compatible projects and versions.
- Per-instance Java preparation resolves the required Java for every test instance.
- A post-completion `running: 10%` event cannot replace a `success: 100%` task snapshot.
- A modpack installation uses one parent task; no second nested instance task remains at 10%.
- A new instance still fetched its client from the mirror while reusing verified library and asset caches, and remained hidden until completion.
- Download size remains visible even before the total size has been calculated.
- A new instance fetched only its 1,105,909-byte client and reused 47,833,553 cached bytes, completing in 3.49 seconds.
- A real 41.5 MB BMCLAPI Minecraft 26.3 client completed through one stream and passed SHA-1 validation without creating segment files.
- On the same network, the old core fetched a 23,028,853-byte client in 76.35 seconds and the current core in 48.65 seconds; network and cached bytes are reported separately, and instances commit only after completion.
- BMCLAPI HTTP 429 responses pause and back off according to `Retry-After`, then resume from the existing partial file on a fallback source.
