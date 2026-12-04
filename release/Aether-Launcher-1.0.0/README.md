# Aether Launcher 1.0.0

A lightweight Windows Minecraft launcher focused on reliable game installation, mirror-aware downloads, and practical instance management.

## Highlights

- Download and install vanilla Minecraft releases and snapshots.
- Create Fabric and Forge instances through their official metadata and installers.
- Browse and install vanilla or Fabric modpacks from Modrinth.
- Automatic Java runtime matching with optional per-instance Java overrides.
- Official Mojang, BMCLAPI, and custom mirror download modes.
- Multi-source fallback, low-speed node recovery, HTTP Range resume, and SHA1 verification.
- Instance detail panel, launcher log viewer, quick folder access, and download-source latency testing.
- Static homepage artwork with a lightweight desktop UI.

## System Requirements

- Windows 10 or Windows 11, 64-bit.
- An internet connection for downloading game files or modpacks.
- No Node.js installation is required for the portable executable.
- Java is detected automatically. If no matching runtime is installed, the launcher can download the required Mojang runtime.

## Quick Start

1. Download `Aether-Launcher-1.0.0-portable.exe`.
2. Run the executable. It is currently unsigned, so Windows SmartScreen may display a warning. Select **More info** -> **Run anyway** only if you trust the build.
3. Open **Download Center**, select a Minecraft version, and choose Vanilla, Fabric, or Forge.
4. Set the instance name, memory allocation, and Java runtime.
5. Select **Download and Create**.
6. Open **Instances**, then select **Launch Game**.

## Download Sources

- **BMCLAPI Smart Mirror** (recommended for mainland China): version metadata and the client prefer BMCLAPI. Maven libraries use the official high-speed repository, and asset objects use the Mojang asset CDN to avoid stalled mirror nodes.
- **Mojang Official**: all metadata and files use official endpoints.
- **Custom Mirror**: provide a base URL compatible with the BMCLAPI directory layout.

Failed downloads can automatically switch to another endpoint. Interrupted downloads resume from the existing `.part` file and completed files are verified with SHA1.

## Java Support

- The launcher selects the Java major version from the Minecraft version metadata.
- Java 8, 11, 17, 21, and 25 installations are detected automatically.
- Missing runtimes can be downloaded from Mojang.
- Each instance can use automatic matching or a manually selected Java executable.
- Java 24 and 25 receive the required `--sun-misc-unsafe-memory-access=allow` flag automatically.

## Supported Loaders

| Loader | Status |
| --- | --- |
| Vanilla | Supported |
| Fabric | Supported |
| Forge | Supported through the official Forge Installer |
| NeoForge | Not yet supported |
| Quilt | Not yet supported |

Fabric and Forge installation is verified against official metadata. Forge 1.21.4 and Forge 26.3 have been tested end to end.

## Data Directory

The default game directory is:

```text
%APPDATA%\Aether Launcher\game
```

Instances are stored in `game/instances/<instance-id>/`. Shared libraries, assets, Java runtimes, and version metadata are cached under the same `game` root.

## Known Limitations

- Authentication currently uses an offline profile; Microsoft account login is not implemented.
- Fabric Loader 0.20.1 currently has an upstream Java 25 compatibility issue with Minecraft 26.3. For modded 26.3, use Forge; for Fabric, use a Java 21-compatible release such as 1.21.4.
- Forge and Fabric instances use the official installation flow and may require network access to their respective Maven repositories.
- The portable executable is unsigned and may trigger SmartScreen.

## Build From Source

```powershell
npm install
npm run check
npm run dist
```

Output:

```text
dist/Aether-Launcher-1.0.0-portable.exe
```

## Verification

The following flows have been exercised on Windows:

- Minecraft 1.20.6 / 1.21.4 / 26.3 game file downloads.
- Vanilla, Fabric, and Forge instance launches.
- Automatic Java 21 and Java 25 selection.
- Per-instance Java override.
- Forge 1.21.4 and Forge 26.3 installation.
- Modrinth modpack search and index parsing.
- Interrupted-download resume, low-speed node failover, and SHA1 validation.
- Instance detail, log viewer, and download-source latency test.

## License

MIT
