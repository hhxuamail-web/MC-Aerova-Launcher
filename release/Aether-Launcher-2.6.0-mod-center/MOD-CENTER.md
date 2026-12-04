# Mod Center

## Workflow

1. Select a Fabric, Forge, or NeoForge instance as the installation target.
2. Search Modrinth by name or gameplay description.
3. Choose a category and sort index.
4. Paginate through compatible projects.
5. Open a project detail page.
6. Select a compatible file version.
7. Review the main file and required dependencies.
8. Install the exact selected version.

The target instance determines the Minecraft version and loader used for every search and dependency lookup.

## Search

Modrinth facets always include:

- `project_type:mod`
- The target Minecraft version
- The target loader

An optional standard category facet is added when a category is selected.

Supported sort indexes:

- Relevance
- Downloads
- Followers
- Published date
- Updated date

## Detail and version selection

The detail page includes project metadata, gallery media, a plain-text project description, tags, download/follow counts, an external Modrinth link, and every version compatible with the target instance.

Users can choose an exact file instead of being limited to the latest file. The selected file name, size, version number, and release channel are shown before installation.

## Dependency planning

Before installation, Aether recursively resolves required Modrinth project dependencies against the target Minecraft version and loader.

The plan displays:

- The selected root mod
- Required dependency projects
- Compatible dependency versions
- File names and sizes
- Total download size

Installation uses the same dependency tree that was displayed. SHA-1 checks are applied when Modrinth publishes a hash.

## Sources

The current center uses Modrinth's public API. It does not claim to search CurseForge when no configured API integration is available.

## Tests

- `node scripts/test-mod-center.js` validates category search, sorting, project details, exact-version selection, and dependency plans across Fabric, Forge, and NeoForge.
- `node scripts/test-mod-center-install.js` installs a selected Iris Shaders version into an isolated Fabric test instance and verifies that required Sodium is installed with it.
