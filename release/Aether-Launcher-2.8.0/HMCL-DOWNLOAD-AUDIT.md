# HMCL and PCL download-flow audit

## Reviewed behavior

- HMCL public `DownloadProvider`, `HMCLDownloadProvider`, `FileDownloadTask`, and `FetchTask` behavior.
- PCL public documentation, runtime logs, and previously recorded download flows.
- Aether 2.6.0's previously working file-level concurrency and resume flow.

## Adopted public behavior

- One streaming connection per file, with concurrency across independent files.
- Ordered candidate sources for every transfer.
- Temporary files, SHA-1 verification, and atomic promotion of completed files.
- `Range` resume with recovery when a server ignores ranges, returns HTTP 416, or drops a connection.
- Separate source rules for metadata, clients, assets, Maven dependencies, and content files.
- Timeout, stall, and cancellation controls.
- Shared local caches reused only under integrity conditions.

## Independent implementation

Aether did not copy HMCL or PCL source code, UI markup, or private implementation details. PCL uses a custom restrictive distribution license; HMCL uses GPL-3.0 with additional terms. The download engine is an independent JavaScript implementation based on public behavior and network protocols.

## Current implementation

- The legacy `download.js` is now a compatibility facade.
- Actual transport lives in `src/main/download-engine.js`.
- Version installation uses one verified inventory for the client, libraries, natives, asset index, asset objects, and logging config, with the same exact-size, SHA-1, cache-reuse, and final-audit rules.
- The former split “libraries completed” state has been removed; the instance is committed only after the whole inventory passes.
- Source ranking and URL mapping live in `src/main/mirror.js`.
- Automatic mode tests client and asset throughput separately and switches only when a candidate is substantially faster, avoiding false decisions from short bursts.
- BMCLAPI library URLs retain both `/maven/` and `/libraries/` routes so one unavailable route cannot block the whole library phase.

## Measured result

On the same network, for the same Minecraft 1.20.1 client:

- BMCLAPI: 60.49 seconds, 0.36 MB/s average.
- Mojang: 21.64 seconds, 1.01 MB/s average.

Hard-coding BMCLAPI made this network substantially slower. Automatic mode selects Mojang here while retaining BMCLAPI as a fallback.
