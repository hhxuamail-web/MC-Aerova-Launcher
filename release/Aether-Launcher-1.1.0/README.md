# Aether Launcher 1.1.0

A lightweight Windows Minecraft launcher built for reliable instance installation, mirror-aware downloads, flexible Java runtimes, and practical instance management.

## What's New in 1.1.0

- Added Microsoft account sign-in through the official OAuth 2.0 device-code flow.
- Added Xbox Live, XSTS, Minecraft Services, entitlement, and player-profile authentication.
- Uses the signed-in Minecraft profile name, UUID, access token, XUID, and `msa` launch type.
- Automatically refreshes Minecraft access tokens through the encrypted Microsoft refresh token.
- Keeps offline profiles available when no Microsoft account is signed in.

## Highlights

- Download and install vanilla Minecraft releases and snapshots.
- Create Fabric and Forge instances through official metadata and installers.
- Browse and install vanilla or Fabric modpacks from Modrinth.
- Automatic Java runtime matching with optional per-instance Java overrides.
- Official Mojang, BMCLAPI, and custom mirror download modes.
- Multi-source fallback, low-speed node recovery, HTTP Range resume, and SHA1 verification.
- Instance details, launcher log viewer, folder shortcuts, and download-source latency testing.
- Static homepage artwork with a lightweight dark desktop UI.

## Microsoft Login and Account Security

1. Open the account card from the sidebar.
2. Select **Sign in with Microsoft**.
3. Enter the displayed one-time code on the Microsoft page that opens in your browser.
4. Complete Microsoft and Xbox authorization. The launcher then verifies your Minecraft Java Edition entitlement and profile.

The launcher never asks for or receives your Microsoft password. Microsoft handles authentication in the system browser.

OAuth tokens are protected with Windows DPAPI through Electron `safeStorage` and stored locally at:

```text
%APPDATA%\Aether Launcher\account.enc
```

If OS-backed encryption is unavailable, the account remains valid only for the current launcher session. Selecting **Sign out** removes the local account file. After sign-out, the launcher returns to the configured offline profile.

## System Requirements

- Windows 10 or Windows 11, 64-bit.
- Internet access for Microsoft login, game downloads, or modpacks.
- No Node.js installation is required for the portable executable.
- Java is detected automatically. If no matching runtime is installed, the launcher can download the required Mojang runtime.

## Quick Start

1. Run `Aether-Launcher-1.1.0-portable.exe`. The executable is unsigned, so Windows SmartScreen may show a warning. Select **More info** -> **Run anyway** only if you trust the build.
2. Optionally sign in with a Microsoft account from the account card.
3. Open **Download Center**, choose a Minecraft version and loader, then configure memory and Java.
4. Select **Download and Create**.
5. Open **Instances** and select **Launch Game**.

## Download Sources

- **BMCLAPI Smart Mirror** (recommended in mainland China): version metadata and client downloads prefer BMCLAPI. Maven libraries use official high-speed repositories, while asset objects use the Mojang asset CDN to avoid stalled mirror nodes.
- **Mojang Official**: metadata and files use official endpoints.
- **Custom Mirror**: provide a base URL compatible with the BMCLAPI directory layout.

Failed downloads can switch endpoints automatically. Interrupted transfers resume from existing `.part` files, and completed files are checked with SHA1.

## Java Support

- Java major version is selected from Minecraft version metadata.
- Java 8, 11, 17, 21, and 25 installations are detected automatically.
- Missing runtimes can be downloaded from Mojang.
- Each instance can use automatic matching or a manually selected Java executable.
- Java 24 and 25 receive the required `--sun-misc-unsafe-memory-access=allow` flag.

## Supported Loaders

| Loader | Status |
| --- | --- |
| Vanilla | Supported |
| Fabric | Supported |
| Forge | Supported through the official Forge Installer |
| NeoForge | Not yet supported |
| Quilt | Not yet supported |

Fabric and Forge installation is validated against official metadata. Forge 1.21.4 and Forge 26.3 have been tested end to end.

## Data Directory

The default game directory is:

```text
%APPDATA%\Aether Launcher\game
```

Instances are stored in `game/instances/<instance-id>/`. Shared libraries, assets, Java runtimes, and version metadata are cached under the same game root.

## Known Limitations

- Microsoft login can only be completed with an account that owns Minecraft Java Edition and has an Xbox profile. Child accounts may need Microsoft Family setup.
- Fabric Loader 0.20.1 currently has an upstream Java 25 compatibility issue with Minecraft 26.3. Use Forge for 26.3, or use a Java 21-compatible release such as 1.21.4 for Fabric.
- Forge and Fabric installation requires access to their respective Maven repositories.
- The portable executable is unsigned and may trigger a SmartScreen warning.

## Build From Source

```powershell
npm install
npm run check
npm run dist
```

Output:

```text
dist/Aether-Launcher-1.1.0-portable.exe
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
- Instance details, log viewer, and download-source latency test.
- Microsoft device-code authorization startup against the consumer endpoint.

## License

MIT