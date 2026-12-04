# Aether Launcher 1.99.99

A lightweight Windows Minecraft launcher built for reliable instance installation, mirror-aware downloads, mod management, flexible Java runtimes, and practical instance operations.

## What's New in 1.99.99

- Added selectable Fabric and Forge loader versions with live version discovery.
- Added preflight compatibility checks, so unsupported Minecraft + Fabric combinations are explained before downloading.
- Added a launch-time settings dialog for Java, memory, and JVM arguments.
- Added a Browse button for selecting any local Java executable.
- Promoted the Modrinth browser to a top-level Mod Library tab.
- Added full Modrinth mod previews with gallery screenshots, descriptions, categories, client/server support, and target-instance compatibility.
- Increased body, instance, mod-card, preview, and log text sizes for better readability.
- Removed the sidebar service-status card and static homepage artwork card for a cleaner layout.
- Added eight persistent accent themes: Aurora, Ocean, Nebula, Sakura, Mint, Sunset, Crimson, and Mono.
- Redesigned the modpack market with three-column cards, high-resolution full-aspect artwork, Forge/Fabric badges, and a gallery-based detail view.
- Added retry/cache-based Modrinth image loading with project-icon fallback.
- Added Modrinth Forge modpack installation alongside vanilla and Fabric.
- Added real mod-download progress, speed, and byte reporting.
- Added persistent download-task logs and a View Log action.
- Deduplicated assets, reduced resource concurrency, and added a second-chance resume pass for slow nodes.

## Highlights

- Download and install vanilla Minecraft releases and snapshots.
- Create Fabric and Forge instances through official metadata and installers.
- Browse and install vanilla, Fabric, or Forge modpacks from Modrinth.
- Search, install, enable, disable, and remove Modrinth mods from the top-level Mod Library or per instance.
- Clone existing instances without re-downloading the game.
- Choose loader versions manually during instance creation.
- Choose Java, memory, and JVM arguments before every launch.
- Automatic Java runtime matching with optional per-instance overrides.
- Official Mojang, BMCLAPI, and custom mirror download modes.
- Multi-source fallback, low-speed node recovery, HTTP Range resume, and SHA1 verification.
- Instance details, launcher log viewer, folder shortcuts, and download-source latency testing.

## Mod Management

1. Open **Download Center -> Mod Library**, or select **Manage Mods** from an instance.
2. Choose the target Fabric/Forge instance and search compatible mods.
3. Select **Install**. Required dependencies published in Modrinth metadata are installed automatically.
4. Open the **Installed** tab to enable, disable, filter, or delete local JAR mods.

Mod management is available for Fabric and Forge instances. A disabled mod is renamed with a `.disabled` suffix and can be enabled again without re-downloading it.

## Custom JVM Arguments

Choose **Launch Game** to open the launch settings dialog, then enter arguments such as:

```text
-XX:+UseG1GC -XX:MaxGCPauseMillis=50
```

Quoted values are supported:

```text
-Dexample.path="C:\My Files\cache"
```

The dialog also lets you select a detected Java runtime or browse for a custom Java executable, set memory, and optionally save the selection as the instance default.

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

1. Run `Aether-Launcher-1.99.99-portable.exe`. The executable is unsigned, so Windows SmartScreen may show a warning. Select **More info** -> **Run anyway** only if you trust the build.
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
- Java can be changed before every launch, either from detected runtimes or with a file picker.
- Each instance supports automatic Java matching, a manual Java executable, and custom JVM arguments.
- Fabric and Forge loader versions can be selected during instance creation.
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
- Modrinth modpack installation supports vanilla, Fabric, and Forge; NeoForge and Quilt modpacks remain unsupported.
- Dependency installation relies on dependency metadata published by Modrinth.
- Cloned instances share the same version profile and cached runtime files but have independent instance folders.
- Microsoft login requires Minecraft Java Edition ownership and an Xbox profile.
- The portable executable is unsigned and may trigger SmartScreen.

## Build From Source

```powershell
npm install
npm run check
npm run dist
```

The build process compiles the DPAPI helper and outputs:

```text
dist/Aether-Launcher-1.99.99-portable.exe
```

## Verification

The following flows have been exercised on Windows:

- Vanilla, Fabric, and Forge instance downloads and launches.
- Automatic Java 21/25 selection and per-instance Java override.
- Custom quoted JVM argument parsing and launch-command insertion.
- Instance cloning with worlds/config included and logs excluded.
- Fabric/Forge loader-version discovery and custom version validation.
- Fabric 26.3 + Loader 0.20.1 launched successfully with Java 25 after applying Fabric system-library isolation.
- Launch-time Java, memory, and JVM override selection.
- Top-level Mod Library rendering and live Modrinth results.
- Resume completion of a 26.3 Forge download after a simulated slow-node failure.
- Mod download progress reaching completion with speed/byte updates.
- Persistent download-task log generation.
- Local mod enable/disable/delete operations.
- Live Modrinth mod search for Minecraft 1.21.4 + Fabric.
- Sodium compatibility resolution and JAR download.
- Modrinth required-dependency traversal.
- Interrupted-download resume, low-speed failover, and SHA1 validation.
- Microsoft device-code authorization startup.
- Windows DPAPI account save and cross-process restore.

## License

MIT