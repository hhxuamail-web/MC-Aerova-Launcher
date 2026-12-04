# Aether Launcher 1.2.0

A lightweight Windows Minecraft launcher built for reliable instance installation, mirror-aware downloads, mod management, flexible Java runtimes, and practical instance operations.

## What's New in 1.2.0

- Added a per-instance Modrinth mod manager with compatibility filtering for Minecraft version and Fabric/Forge loader.
- Automatically resolves and installs required Modrinth project dependencies.
- Added mod enable/disable and confirmed deletion.
- Added one-click instance cloning, including mods, worlds, resource packs, and configuration while excluding logs and runtime natives.
- Added per-instance custom JVM arguments with quoted-argument support.
- Fixed saved Microsoft accounts not being restored into the UI at startup.
- Added stable Windows DPAPI account persistence through the bundled `AetherDpapi` helper.

## Highlights

- Download and install vanilla Minecraft releases and snapshots.
- Create Fabric and Forge instances through official metadata and installers.
- Browse and install vanilla or Fabric modpacks from Modrinth.
- Search, install, enable, disable, and remove Modrinth mods inside each instance.
- Clone existing instances without re-downloading the game.
- Set custom JVM arguments per instance.
- Automatic Java runtime matching with optional per-instance overrides.
- Official Mojang, BMCLAPI, and custom mirror download modes.
- Multi-source fallback, low-speed node recovery, HTTP Range resume, and SHA1 verification.
- Instance details, launcher log viewer, folder shortcuts, and download-source latency testing.

## Mod Management

1. Open **Instances**, select an instance, then choose **Manage Mods**.
2. Open the **Modrinth** tab to search compatible mods.
3. Select **Install**. Required dependencies published in Modrinth metadata are installed automatically.
4. Open the **Installed** tab to enable, disable, filter, or delete local JAR mods.

Mod management is available for Fabric and Forge instances. A disabled mod is renamed with a `.disabled` suffix and can be enabled again without re-downloading it.

## Custom JVM Arguments

Open an instance's Java settings and enter arguments such as:

```text
-XX:+UseG1GC -XX:MaxGCPauseMillis=50
```

Quoted values are supported:

```text
-Dexample.path="C:\My Files\cache"
```

Arguments are appended to that instance's JVM command on the next launch.

## Microsoft Login and Account Security

- Microsoft OAuth 2.0 device-code authentication.
- Xbox Live, XSTS, Minecraft Services, entitlement, and player-profile validation.
- Online launches use the verified Minecraft profile name, UUID, access token, XUID, and `msa` user type.
- Refresh tokens are protected with Windows DPAPI and stored at `%APPDATA%\Aether Launcher\account.enc`.
- The launcher never receives your Microsoft password. Microsoft handles authentication in the system browser.
- Offline profiles remain available when signed out.

## System Requirements

- Windows 10 or Windows 11, 64-bit.
- Internet access for Microsoft login, game downloads, modpacks, and Modrinth mods.
- No Node.js installation is required for the portable executable.
- Java is detected automatically. Missing matching runtimes can be downloaded from Mojang.

## Quick Start

1. Run `Aether-Launcher-1.2.0-portable.exe`. The executable is unsigned, so Windows SmartScreen may show a warning. Select **More info** -> **Run anyway** only if you trust the build.
2. Optionally sign in with a Microsoft account.
3. Open **Download Center**, choose a Minecraft version and loader, then configure memory and Java.
4. Select **Download and Create**.
5. Open **Instances** and select **Launch Game**.

## Download Sources

- **BMCLAPI Smart Mirror** (recommended in mainland China): metadata and client downloads prefer BMCLAPI. Maven libraries use official high-speed repositories, while asset objects use the Mojang asset CDN to avoid stalled mirror nodes.
- **Mojang Official**: metadata and files use official endpoints.
- **Custom Mirror**: provide a base URL compatible with the BMCLAPI directory layout.

Failed downloads can switch endpoints automatically. Interrupted transfers resume from `.part` files, and completed files are checked with SHA1.

## Java and Loaders

- Java 8, 11, 17, 21, and 25 installations are detected automatically.
- Each instance supports automatic Java matching, a manual Java executable, and custom JVM arguments.
- Java 24/25 receive `--sun-misc-unsafe-memory-access=allow` automatically.

| Loader | Status |
| --- | --- |
| Vanilla | Supported |
| Fabric | Supported |
| Forge | Supported through the official Forge Installer |
| NeoForge | Not yet supported |
| Quilt | Not yet supported |

## Known Limitations

- Modrinth mod management currently supports Fabric and Forge instances, not vanilla, NeoForge, or Quilt instances.
- Dependency installation relies on dependency metadata published by Modrinth.
- Cloned instances share the same version profile and cached runtime files but have independent instance folders.
- Microsoft login requires Minecraft Java Edition ownership and an Xbox profile.
- Fabric Loader 0.20.1 has an upstream Java 25 issue with Minecraft 26.3. Use Forge for 26.3 or Fabric with a Java 21-compatible version such as 1.21.4.
- The portable executable is unsigned and may trigger SmartScreen.

## Build From Source

```powershell
npm install
npm run check
npm run dist
```

The build process compiles the DPAPI helper and outputs:

```text
dist/Aether-Launcher-1.2.0-portable.exe
```

## Verification

The following flows have been exercised on Windows:

- Vanilla, Fabric, and Forge instance downloads and launches.
- Automatic Java 21/25 selection and per-instance Java override.
- Custom quoted JVM argument parsing and launch-command insertion.
- Instance cloning with worlds/config included and logs excluded.
- Local mod enable/disable/delete operations.
- Live Modrinth mod search for Minecraft 1.21.4 + Fabric.
- Sodium compatibility resolution and JAR download.
- Modrinth required-dependency traversal.
- Interrupted-download resume, low-speed failover, and SHA1 validation.
- Microsoft device-code authorization startup.
- Windows DPAPI account save and cross-process restore.

## License

MIT