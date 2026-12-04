# PCL source and license audit

## Audited source

- HMCL repository: `https://github.com/HMCL-dev/HMCL`
- Repository: `https://github.com/Meloong-Git/PCL`
- Branch: `main`
- Repository description: Minecraft launcher Plain Craft Launcher (PCL)
- Relevant public modules reviewed for workflow research:
  - `Modules/Minecraft/ModDownload.vb`
  - `Modules/Base/ModNet.vb`
  - `Pages/PageDownload/*`
  - `Pages/PageDownload/Resource/PageDownloadMod.xaml`
  - `Pages/PageDownload/Resource/PageDownloadCompDetail.xaml.vb`
  - `Pages/PageDownload/PageDownloadModify.vb`

## License finding

The repository contains a root file named `LICENCE` using British spelling. GitHub's automatic detector reports `NOASSERTION` because this is a custom document rather than a standard SPDX license.

The document is titled `PCL 分发有限许可` and includes a `PCL 存储库合理使用指南`. It distinguishes light and heavy use. Reimplementing substantial PCL functionality such as Minecraft downloading is explicitly listed as heavy use. Heavy use has conditions including PCL-prefixed naming, a blue primary hue, prominent upstream attribution/sponsorship links, disclosure of source, and additional launcher behavior requirements.

This is not a permissive MIT, Apache, BSD, GPL, or other standard open-source license. Publicly visible source does not by itself grant general permission to copy or adapt the implementation.

## Aether decision

Aether Launcher does not copy PCL or HMCL source code, assets, comments, user-interface markup, or private implementation details. The separate implementation is documented in [the HMCL and PCL download-flow audit](HMCL-DOWNLOAD-AUDIT.md).

The download center is an independent implementation using:

- Mojang and BMCLAPI version metadata and file endpoints
- Fabric Meta
- Minecraft Forge Maven and promotion metadata
- NeoForge Maven and official installers
- Modrinth's public API

The following product concepts were independently implemented after reviewing the public flow:

- A version catalog separated from the download queue
- Release, snapshot, and historical-version classification
- A per-version inspector before installation
- Loader selection and runtime preparation
- File-level concurrent downloads with one streaming connection per file and a dedicated task list
- Sequential source fallback, resumable partial files, and checksum verification
- A Mod Center with target compatibility, category/sort filters, project details, exact-version selection, and pre-install dependency inspection

## References

- PCL repository: `https://github.com/Meloong-Git/PCL`
- PCL `LICENCE`: `https://raw.githubusercontent.com/Meloong-Git/PCL/main/LICENCE`
- PCL README: `https://raw.githubusercontent.com/Meloong-Git/PCL/main/README.md`

This document records an engineering/licensing decision and is not legal advice.
