const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const AdmZip = require('adm-zip');
const { fetchJson, fetchBuffer, downloadFile, ensureDir, fileExists, sha1File, runPool, formatBytes } = require('./download');
const { resolveDownloadUrls } = require('./mirror');

const MODRINTH_API = 'https://api.modrinth.com/v2';
const USER_AGENT = 'AetherLauncher/' + require('../../package.json').version + ' (contact: local-app)';
const CONTENT_TYPES = {
  resourcepack: { projectType: 'resourcepack', folder: 'resourcepacks', label: '资源包' },
  shader: { projectType: 'shader', folder: 'shaderpacks', label: '光影' },
  datapack: { projectType: 'datapack', folder: 'datapacks', label: '数据包' }
};
const MOD_DEPENDENCY_ALIASES = {
  architectury: 'architectury-api',
  architecturyapi: 'architectury-api',
  clothconfig: 'cloth-config',
  clothconfig2: 'cloth-config',
  cloth_config: 'cloth-config',
  forgeconfigapiport: 'forge-config-api-port',
  kotlinforforge: 'kotlin-for-forge',
  kumaapi: 'kuma-api',
  modmenu: 'modmenu',
  fabricapi: 'fabric-api'
};

function normalizedModKey(value) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isFabricApiModuleId(value) {
  return /^fabric-(?:api|biome|block|client|command|content|convention|data|dimension|entity|events|game|item|key|lifecycle|loot|message|model|networking|object|particle|recipe|registry|renderer|rendering|resource|screen|sound|tag|transfer|transitive)/i.test(String(value || ''));
}

class ModrinthService {
  constructor({ minecraft, tasks }) {
    this.minecraft = minecraft;
    this.tasks = tasks;
    this.versionCache = new Map();
  }

  fileCandidates(fileOrUrls) {
    const settings = this.minecraft.getSettings();
    const sourceUrls = typeof fileOrUrls === 'string'
      ? [fileOrUrls]
      : Array.isArray(fileOrUrls)
      ? fileOrUrls
      : [fileOrUrls?.url, ...(fileOrUrls?.urls || [])].filter(Boolean);
    return [...new Set(sourceUrls.flatMap((url) => resolveDownloadUrls(url, settings)))];
  }

  downloadTaskFile(task, url, destination, options = {}) {
    return downloadFile(url, destination, {
      ...options,
      control: this.tasks.getControl(task.id)
    });
  }

  async request(endpoint) {
    const candidates = this.fileCandidates(`${MODRINTH_API}${endpoint}`);
    return fetchJson(candidates[0], {
      fallbackUrls: candidates.slice(1),
      headers: { 'User-Agent': USER_AGENT }
    });
  }

  async searchModpacks({ query = '', gameVersion = '', loader = '', category = '', index = 'downloads', offset = 0, limit = 12 } = {}) {
    const facets = [['project_type:modpack']];
    if (gameVersion) facets.push(['versions:' + gameVersion]);
    if (loader) facets.push(['categories:' + loader]);
    if (category) facets.push(['categories:' + category]);
    const sortIndex = ['relevance', 'downloads', 'follows', 'newest', 'updated'].includes(index) ? index : 'downloads';
    const params = new URLSearchParams({
      query: String(query || ''),
      facets: JSON.stringify(facets),
      index: sortIndex,
      offset: String(Math.max(0, Number(offset) || 0)),
      limit: String(Math.max(1, Math.min(20, Number(limit) || 12)))
    });
    const data = await this.request('/search?' + params.toString());
    return {
      ...data,
      hits: data.hits.map((hit) => {
        const categories = hit.categories || [];
        const galleryUrls = [...new Set([...(hit.featured_gallery ? [hit.featured_gallery] : []), ...(hit.gallery || [])].filter(Boolean))];
        const loader = categories.find((item) => ['fabric', 'forge', 'neoforge', 'quilt'].includes(item)) || 'unknown';
        return {
          id: hit.project_id,
          slug: hit.slug,
          title: hit.title,
          description: hit.description,
          iconUrl: hit.icon_url,
          coverUrl: hit.featured_gallery || hit.gallery?.[0] || hit.icon_url,
          gallery: galleryUrls.map((url) => ({ url, featured: url === hit.featured_gallery, title: '' })),
          downloads: hit.downloads,
          follows: hit.follows,
          author: hit.author,
          categories,
          gameVersions: hit.versions || [],
          dateModified: hit.date_modified || null,
          latestVersion: hit.latest_version || null,
          loader,
          supported: loader !== 'quilt'
        };
      })
    };
  }

  async getProjectDetails(projectId, preferredGameVersion = '', preferredLoader = '') {
    const [versions, project] = await Promise.all([
      this.getVersions(projectId),
      this.request('/project/' + encodeURIComponent(projectId))
    ]);
    const projectVersions = versions
      .filter((version) => (!preferredGameVersion || version.game_versions?.includes(preferredGameVersion))
        && (!preferredLoader || preferredLoader === 'vanilla' || (version.loaders || []).includes(preferredLoader))
        && (version.files || []).some((file) => file.filename?.toLowerCase().endsWith('.mrpack')))
      .map((version) => {
        const file = version.files.find((entry) => entry.filename?.toLowerCase().endsWith('.mrpack'));
        return {
          id: version.id,
          name: version.name,
          versionNumber: version.version_number,
          versionType: version.version_type || 'release',
          publishedAt: version.date_published,
          gameVersions: version.game_versions || [],
          loaders: version.loaders || [],
          fileName: file?.filename || null,
          fileSize: Number(file?.size) || 0
        };
      });
    const latest = versions.find((version) => projectVersions.some((item) => item.id === version.id))
      || versions[0];
    const loaders = latest?.loaders || [];
    const loader = loaders.includes('fabric') ? 'fabric' : loaders.includes('forge') ? 'forge' : loaders.includes('neoforge') ? 'neoforge' : loaders.includes('quilt') ? 'quilt' : 'vanilla';
    return {
      id: project.id,
      slug: project.slug,
      title: project.title,
      body: project.body || '',
      downloads: project.downloads || 0,
      followers: project.followers || 0,
      additionalCategories: project.additional_categories || [],
      license: project.license || null,
      sourceUrl: project.source_url || null,
      projectUrl: `https://modrinth.com/modpack/${project.slug || project.id}`,
      loader,
      supported: loader === 'fabric' || loader === 'forge' || loader === 'neoforge' || loader === 'vanilla',
      gameVersions: latest?.game_versions || [],
      versionId: latest?.id,
      versionName: latest?.name,
      versions: projectVersions,
      iconUrl: project.icon_url || null,
      description: project.description || '',
      categories: project.categories || [],
      gallery: (project.gallery || []).filter((item) => item.url).map((item) => ({
        url: item.url,
        featured: Boolean(item.featured),
        title: item.title || '',
        description: item.description || ''
      }))
    };
  }
  async getVersions(projectId, force = false) {
    if (!force && this.versionCache.has(projectId)) return this.versionCache.get(projectId);
    const versions = await this.request(`/project/${encodeURIComponent(projectId)}/version`);
    this.versionCache.set(projectId, versions);
    return versions;
  }

  primaryModFile(version) {
    return (version?.files || []).find((file) => file.primary && file.filename?.toLowerCase().endsWith('.jar'))
      || (version?.files || []).find((file) => file.filename?.toLowerCase().endsWith('.jar'))
      || null;
  }

  async getCompatibleVersion(projectId, preferredGameVersion, preferredLoader) {
    const versions = await this.getVersions(projectId);
    if (!versions.length) throw new Error('该整合包没有可下载版本');
    const exact = versions.find((version) => {
      const gameMatch = !preferredGameVersion || version.game_versions.includes(preferredGameVersion);
      const loaders = version.loaders || [];
      const loaderMatch = !preferredLoader || preferredLoader === 'vanilla' || loaders.includes(preferredLoader);
      return gameMatch && loaderMatch && version.files.some((file) => file.filename.endsWith('.mrpack'));
    });
    return exact || versions.find((version) => version.files.some((file) => file.filename.endsWith('.mrpack')));
  }

  async getModDetails({ projectId, gameVersion, loader } = {}) {
    if (!projectId) throw new Error('缺少 Modrinth 项目 ID');
    const [project, allVersions] = await Promise.all([
      this.request('/project/' + encodeURIComponent(projectId)),
      this.getVersions(projectId)
    ]);
    const compatibleVersions = allVersions
      .filter((version) => (!gameVersion || version.game_versions?.includes(gameVersion))
        && (!loader || version.loaders?.includes(loader))
        && (version.files || []).some((file) => file.filename?.toLowerCase().endsWith('.jar')))
      .map((version) => {
        const file = version.files.find((candidate) => candidate.primary && candidate.filename?.toLowerCase().endsWith('.jar'))
          || version.files.find((candidate) => candidate.filename?.toLowerCase().endsWith('.jar'));
        return {
          id: version.id,
          name: version.name,
          versionNumber: version.version_number,
          versionType: version.version_type || 'release',
          publishedAt: version.date_published,
          gameVersions: version.game_versions || [],
          loaders: version.loaders || [],
          fileName: file?.filename || null,
          fileSize: file?.size || 0,
          fileSha1: file?.hashes?.sha1 || null,
          dependencies: (version.dependencies || []).map((item) => ({
            projectId: item.project_id || null,
            type: item.dependency_type,
            versionId: item.version_id || null
          }))
        };
      });
    let compatibleVersion = null;
    let compatibilityError = '';
    if (gameVersion && loader) {
      compatibleVersion = compatibleVersions[0] || null;
      if (!compatibleVersion) compatibilityError = '没有找到兼容此 Minecraft 版本和加载器的模组文件';
    }
    return {
      id: project.id,
      slug: project.slug,
      title: project.title,
      description: project.description,
      body: project.body || '',
      iconUrl: project.icon_url || null,
      downloads: project.downloads || 0,
      followers: project.followers || 0,
      categories: project.categories || [],
      additionalCategories: project.additional_categories || [],
      clientSide: project.client_side || 'unknown',
      serverSide: project.server_side || 'unknown',
      gameVersions: project.game_versions || [],
      loaders: project.loaders || [],
      license: project.license || null,
      sourceUrl: project.source_url || null,
      issuesUrl: project.issues_url || null,
      wikiUrl: project.wiki_url || null,
      discordUrl: project.discord_url || null,
      gallery: (project.gallery || []).filter((item) => item.url).map((item) => ({
        url: item.url,
        featured: Boolean(item.featured),
        title: item.title || '',
        description: item.description || ''
      })),
      versions: compatibleVersions,
      versionCount: allVersions.length,
      compatibleVersion,
      compatibilityError,
      projectUrl: (project.project_type ? `https://modrinth.com/${project.project_type}/` : 'https://modrinth.com/mod/') + (project.slug || project.id)
    };
  }

  async searchMods({ query = '', gameVersion, loader, category = '', index = 'relevance', offset = 0, limit = 12 } = {}) {
    if (!gameVersion || !loader || !['fabric', 'forge', 'neoforge'].includes(loader)) {
      throw new Error('当前实例不支持 Modrinth 模组搜索');
    }
    const facets = [
      ['project_type:mod'],
      ['versions:' + gameVersion],
      ['categories:' + loader]
    ];
    if (category) facets.push(['categories:' + category]);
    const sortIndex = ['relevance', 'downloads', 'follows', 'newest', 'updated'].includes(index) ? index : 'relevance';
    const params = new URLSearchParams({
      query: String(query || ''),
      facets: JSON.stringify(facets),
      index: sortIndex,
      offset: String(Math.max(0, Number(offset) || 0)),
      limit: String(Math.max(1, Math.min(20, Number(limit) || 12)))
    });
    const data = await this.request('/search?' + params.toString());
    return {
      ...data,
      hits: (data.hits || []).map((hit) => ({
        id: hit.project_id,
        slug: hit.slug,
        title: hit.title,
        description: hit.description,
        iconUrl: hit.icon_url,
        downloads: hit.downloads,
        follows: hit.follows,
        author: hit.author,
        categories: hit.categories || [],
        versions: hit.versions || [],
        latestVersion: hit.latest_version || null,
        clientSide: hit.client_side || 'unknown',
        serverSide: hit.server_side || 'unknown',
        dateModified: hit.date_modified || null,
        color: hit.color || null
      }))
    };
  }

  async searchContent({ type = 'resourcepack', query = '', gameVersion, category = '', index = 'relevance', offset = 0, limit = 12 } = {}) {
    const typeConfig = CONTENT_TYPES[type];
    if (!typeConfig) throw new Error('不支持的资源类型');
    if (!gameVersion) throw new Error('请选择一个 Minecraft 实例');
    const facets = [
      ['project_type:' + typeConfig.projectType],
      ['versions:' + gameVersion]
    ];
    if (category) facets.push(['categories:' + category]);
    const sortIndex = ['relevance', 'downloads', 'follows', 'newest', 'updated'].includes(index) ? index : 'relevance';
    const params = new URLSearchParams({
      query: String(query || ''),
      facets: JSON.stringify(facets),
      index: sortIndex,
      offset: String(Math.max(0, Number(offset) || 0)),
      limit: String(Math.max(1, Math.min(20, Number(limit) || 12)))
    });
    const data = await this.request('/search?' + params.toString());
    return {
      ...data,
      hits: (data.hits || []).map((hit) => ({
        id: hit.project_id,
        slug: hit.slug,
        title: hit.title,
        description: hit.description,
        iconUrl: hit.icon_url,
        downloads: hit.downloads,
        follows: hit.follows,
        author: hit.author,
        categories: hit.categories || [],
        versions: hit.versions || [],
        projectType: typeConfig.projectType,
        latestVersion: hit.latest_version || null,
        dateModified: hit.date_modified || null
      }))
    };
  }

  async getCompatibleContentVersion(projectId, gameVersion, type, requestedVersionId = null) {
    const versions = await this.getVersions(projectId);
    const compatible = requestedVersionId
      ? versions.find((version) => version.id === requestedVersionId)
      : versions.find((version) => {
        if (!version.game_versions?.includes(gameVersion)) return false;
        return (version.files || []).some((file) => file.primary && /\.zip$/i.test(file.filename || ''))
          || (version.files || []).some((file) => /\.zip$/i.test(file.filename || ''));
      });
    if (!compatible || (gameVersion && !compatible.game_versions?.includes(gameVersion))) {
      throw new Error('没有找到兼容当前 Minecraft 版本的文件');
    }
    const file = compatible.files.find((candidate) => candidate.primary && /\.zip$/i.test(candidate.filename || ''))
      || compatible.files.find((candidate) => /\.zip$/i.test(candidate.filename || ''));
    if (!file) throw new Error('该版本没有可安装的 ZIP 文件');
    return { version: compatible, file, type };
  }

  async installContent({ instanceId, projectId, type = 'resourcepack', versionId = null, worldFolder = '' } = {}) {
    const typeConfig = CONTENT_TYPES[type];
    if (!typeConfig) throw new Error('不支持的资源类型');
    const instance = await this.minecraft.getInstance(instanceId);
    let folderName = typeConfig.folder;
    let folder;
    if (type === 'datapack') {
      const safeWorld = path.basename(String(worldFolder || ''));
      if (!safeWorld || safeWorld !== worldFolder) throw new Error('请选择有效的数据包目标世界');
      const savesRoot = path.resolve(instance.folder, 'saves');
      const worldPath = path.resolve(savesRoot, safeWorld);
      if (!worldPath.startsWith(savesRoot + path.sep)) throw new Error('世界目录路径无效');
      const worlds = await this.minecraft.listInstanceWorlds(instanceId);
      if (!worlds.some((world) => world.folderName === safeWorld)) throw new Error('目标世界不存在或已被移动');
      folder = path.join(worldPath, 'datapacks');
      folderName = `saves/${safeWorld}/datapacks`;
    } else {
      folder = path.join(instance.folder, folderName);
    }
    const task = this.tasks.create(type, `安装${typeConfig.label}`);
    try {
      this.tasks.update(task, { stage: '解析兼容版本', detail: instance.mcVersion, progress: 5 }, true);
      const selected = await this.getCompatibleContentVersion(projectId, instance.mcVersion, type, versionId || null);
      const safeFile = path.basename(selected.file.filename);
      if (safeFile !== selected.file.filename || !/\.zip$/i.test(safeFile)) throw new Error('资源文件名无效');
      await ensureDir(folder);
      const target = path.join(folder, safeFile);
      let received = 0;
      const fileCandidates = this.fileCandidates(selected.file);
      await this.downloadTaskFile(task, fileCandidates[0], target, {
        expectedSize: selected.file.size,
        expectedSha1: selected.file.hashes?.sha1,
        fallbackUrls: fileCandidates.slice(1),
        timeout: 600000,
        stallTimeout: 30000,
        onSource: ({ url }) => this.tasks.update(task, { sourceUrl: url }, true),
        onProgress: (chunk, _total, info) => {
          received += chunk;
          this.tasks.update(task, {
            progress: selected.file.size ? Math.min(96, Math.round((received / selected.file.size) * 90) + 5) : 50,
            bytes: received,
            totalBytes: selected.file.size || 0,
            currentFile: safeFile,
            sourceUrl: info?.url || selected.file.url,
            detail: `${safeFile} · ${formatBytes(received)} / ${formatBytes(selected.file.size || 0)}`
          });
        },
        onSpeed: ({ speed }) => this.tasks.update(task, { speed })
      });
      this.tasks.complete(task, `${typeConfig.label}安装完成`);
      return {
        taskId: task.id,
        fileName: safeFile,
        folder: folderName,
        name: selected.version.name || selected.version.version_number || safeFile,
        versionId: selected.version.id,
        versionNumber: selected.version.version_number,
        type
      };
    } catch (error) {
      this.tasks.fail(task, error);
      throw error;
    }
  }

  async getContentDetails({ projectId, gameVersion, type = 'resourcepack' } = {}) {
    const typeConfig = CONTENT_TYPES[type];
    if (!typeConfig) throw new Error('不支持的资源类型');
    const [project, allVersions] = await Promise.all([
      this.request('/project/' + encodeURIComponent(projectId)),
      this.getVersions(projectId)
    ]);
    const versions = allVersions
      .filter((version) => (!gameVersion || version.game_versions?.includes(gameVersion))
        && (version.files || []).some((file) => /\.zip$/i.test(file.filename || '')))
      .map((version) => {
        const file = version.files.find((candidate) => candidate.primary && /\.zip$/i.test(candidate.filename || ''))
          || version.files.find((candidate) => /\.zip$/i.test(candidate.filename || ''));
        return {
          id: version.id,
          name: version.name,
          versionNumber: version.version_number,
          versionType: version.version_type || 'release',
          publishedAt: version.date_published,
          gameVersions: version.game_versions || [],
          fileName: file?.filename || null,
          fileSize: Number(file?.size) || 0
        };
      });
    const compatible = versions[0] || null;
    const compatibilityError = compatible ? '' : '没有找到兼容当前 Minecraft 版本的文件';
    return {
      id: project.id,
      slug: project.slug,
      title: project.title,
      description: project.description,
      body: project.body || '',
      iconUrl: project.icon_url || null,
      downloads: project.downloads || 0,
      followers: project.followers || 0,
      categories: project.categories || [],
      additionalCategories: project.additional_categories || [],
      gallery: (project.gallery || []).filter((item) => item.url).map((item) => ({
        url: item.url,
        featured: Boolean(item.featured),
        title: item.title || '',
        description: item.description || ''
      })),
      compatibleVersion: compatible,
      versions,
      compatibilityError,
      type,
      folder: typeConfig.folder,
      projectUrl: `https://modrinth.com/${typeConfig.projectType}/${project.slug || project.id}`
    };
  }

  async getCompatibleModVersion(projectId, gameVersion, loader) {
    const versions = await this.getVersions(projectId);
    const compatible = versions.find((version) => {
      if (!version.game_versions?.includes(gameVersion)) return false;
      if (!version.loaders?.includes(loader)) return false;
      return (version.files || []).some((file) => file.filename?.toLowerCase().endsWith('.jar'));
    });
    if (!compatible) throw new Error('没有找到兼容此 Minecraft 版本和加载器的模组文件');
    return compatible;
  }

  async resolveModTree(projectId, gameVersion, loader, requestedVersionId = null) {
    const resolved = [];
    const visited = new Set();
    const visit = async (id, requiredBy, isRoot = false) => {
      if (!id || visited.has(id)) return;
      if (visited.size >= 40) throw new Error('模组前置依赖过多，已停止解析');
      visited.add(id);
      let version;
      try {
        if (isRoot && requestedVersionId) {
          const versions = await this.getVersions(id);
          version = versions.find((candidate) => candidate.id === requestedVersionId);
          if (!version
            || !(version.game_versions || []).includes(gameVersion)
            || !(version.loaders || []).includes(loader)
            || !(version.files || []).some((file) => file.filename?.toLowerCase().endsWith('.jar'))) {
            throw new Error('所选版本与目标实例不兼容');
          }
        } else {
          version = await this.getCompatibleModVersion(id, gameVersion, loader);
        }
      } catch (error) {
        throw new Error((requiredBy ? '前置依赖安装失败：' : '') + error.message);
      }
      resolved.push({ projectId: id, version });
      for (const dependency of version.dependencies || []) {
        if (dependency.dependency_type !== 'required' || !dependency.project_id) continue;
        await visit(dependency.project_id, projectId, false);
      }
    };
    await visit(projectId, null, true);
    return resolved;
  }

  async getModDependencyPlan({ projectId, gameVersion, loader, versionId = null } = {}) {
    if (!projectId || !gameVersion || !loader) throw new Error('缺少模组安装计划参数');
    const resolved = await this.resolveModTree(projectId, gameVersion, loader, versionId || null);
    const projectIds = resolved.map((entry) => entry.projectId);
    let projects = [];
    if (projectIds.length) {
      const query = encodeURIComponent(JSON.stringify(projectIds));
      projects = await this.request('/projects?ids=' + query).catch(() => []);
    }
    const projectMap = new Map(projects.map((project) => [project.id, project]));
    const items = resolved.map((entry, index) => {
      const primary = entry.version.files.find((candidate) => candidate.primary && candidate.filename?.toLowerCase().endsWith('.jar'))
        || entry.version.files.find((candidate) => candidate.filename?.toLowerCase().endsWith('.jar'));
      const project = projectMap.get(entry.projectId);
      return {
        projectId: entry.projectId,
        title: project?.title || entry.version.name || entry.projectId,
        iconUrl: project?.icon_url || null,
        description: project?.description || '',
        fileName: primary?.filename || null,
        fileSize: Number(primary?.size) || 0,
        versionId: entry.version.id,
        versionName: entry.version.name,
        versionNumber: entry.version.version_number,
        versionType: entry.version.version_type || 'release',
        required: index > 0,
        dependencyCount: (entry.version.dependencies || []).filter((item) => item.dependency_type === 'required' && item.project_id).length
      };
    });
    return {
      items,
      totalBytes: items.reduce((sum, item) => sum + item.fileSize, 0),
      dependencyCount: Math.max(0, items.length - 1),
      versionId: items[0]?.versionId || null
    };
  }

  async checkModUpdates(instanceId) {
    const instance = await this.minecraft.getInstance(instanceId);
    if (!['fabric', 'forge', 'neoforge'].includes(instance.loader)) {
      throw new Error('当前仅支持 Fabric / Forge / NeoForge 实例检查模组更新');
    }
    const mods = await this.minecraft.listInstanceMods(instanceId);
    if (!mods.length) return { checked: 0, identified: 0, unrecognized: 0, upToDate: 0, items: [], updates: [] };
    const modsDir = path.join(instance.folder, 'mods');
    const items = [];
    let unrecognized = 0;
    await runPool(mods, 6, async (mod) => {
      try {
        const hash = await sha1File(path.join(modsDir, mod.fileName));
        let current;
        try {
          current = await this.request('/version_file/' + encodeURIComponent(hash));
        } catch (error) {
          if (/HTTP 404/.test(error.message)) {
            unrecognized += 1;
            return;
          }
          throw error;
        }
        const projectId = current.project_id;
        const versions = await this.getVersions(projectId, true);
        const compatible = versions
          .filter((version) => (version.game_versions || []).includes(instance.mcVersion))
          .filter((version) => (version.loaders || []).includes(instance.loader))
          .filter((version) => Boolean(this.primaryModFile(version)))
          .sort((a, b) => String(b.date_published || '').localeCompare(String(a.date_published || '')));
        const latest = compatible[0] || null;
        const latestFile = this.primaryModFile(latest);
        const updateAvailable = Boolean(latest && latest.id !== current.id);
        items.push({
          projectId,
          currentVersionId: current.id,
          currentName: current.name || current.version_number || mod.name,
          currentFileName: mod.fileName,
          enabled: mod.enabled,
          latestVersionId: latest?.id || null,
          latestName: latest?.name || latest?.version_number || null,
          latestFileName: latestFile?.filename || null,
          publishedAt: latest?.date_published || null,
          updateAvailable
        });
      } catch (error) {
        unrecognized += 1;
      }
    });
    const updates = items.filter((item) => item.updateAvailable).sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
    return {
      checked: mods.length,
      identified: items.length,
      unrecognized,
      upToDate: items.filter((item) => !item.updateAvailable).length,
      items,
      updates
    };
  }

  async planInstanceMigration({ sourceId, targetGameVersion, targetLoader = 'vanilla', migrateMods = true } = {}) {
    if (!sourceId || !targetGameVersion) throw new Error('缺少源实例或目标版本');
    if (!['vanilla', 'fabric', 'forge', 'neoforge'].includes(targetLoader)) throw new Error('不支持的目标加载器');
    const source = await this.minecraft.getInstance(sourceId);
    const mods = await this.minecraft.listInstanceMods(sourceId);
    const enabledMods = mods.filter((mod) => mod.enabled);
    const disabledMods = mods.filter((mod) => !mod.enabled);
    const result = {
      source: {
        id: source.id,
        name: source.name,
        mcVersion: source.mcVersion,
        loader: source.loader,
        loaderVersion: source.loaderVersion || null
      },
      target: {
        mcVersion: targetGameVersion,
        loader: targetLoader
      },
      mods: {
        total: mods.length,
        enabled: enabledMods.length,
        disabled: disabledMods.length,
        compatible: [],
        incompatible: [],
        unknown: [],
        disabledItems: disabledMods.map((mod) => ({ fileName: mod.fileName, name: mod.name }))
      }
    };
    if (!enabledMods.length) return result;
    if (targetLoader === 'vanilla') {
      result.mods.incompatible = enabledMods.map((mod) => ({
        fileName: mod.fileName,
        name: mod.name,
        reason: '目标实例为原版，不能加载模组'
      }));
      return result;
    }
    if (!migrateMods) {
      result.mods.incompatible = enabledMods.map((mod) => ({
        fileName: mod.fileName,
        name: mod.name,
        reason: '未选择迁移模组，旧模组只会保留在源实例'
      }));
      return result;
    }
    const modsDir = path.join(source.folder, 'mods');
    const seenProjects = new Set();
    await runPool(enabledMods, 6, async (mod) => {
      try {
        const hash = await sha1File(path.join(modsDir, mod.fileName));
        let current;
        try {
          current = await this.request('/version_file/' + encodeURIComponent(hash));
        } catch (error) {
          result.mods.unknown.push({
            fileName: mod.fileName,
            name: mod.name,
            reason: /HTTP 404/.test(error.message) ? 'Modrinth 无法通过文件哈希识别此模组' : error.message
          });
          return;
        }
        if (!current.project_id || seenProjects.has(current.project_id)) return;
        seenProjects.add(current.project_id);
        try {
          const targetVersion = await this.getCompatibleModVersion(current.project_id, targetGameVersion, targetLoader);
          const targetFile = this.primaryModFile(targetVersion);
          if (!targetFile) throw new Error('目标版本缺少 JAR 文件');
          result.mods.compatible.push({
            projectId: current.project_id,
            fileName: mod.fileName,
            name: current.name || current.version_number || mod.name,
            targetVersionId: targetVersion.id,
            targetVersionName: targetVersion.name || targetVersion.version_number,
            targetFileName: targetFile.filename
          });
        } catch (error) {
          result.mods.incompatible.push({
            projectId: current.project_id,
            fileName: mod.fileName,
            name: current.name || current.version_number || mod.name,
            reason: error.message
          });
        }
      } catch (error) {
        result.mods.unknown.push({ fileName: mod.fileName, name: mod.name, reason: error.message });
      }
    });
    result.mods.compatible.sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN'));
    result.mods.incompatible.sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN'));
    result.mods.unknown.sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN'));
    return result;
  }

  async migrateInstance({
    sourceId,
    targetGameVersion,
    targetLoader = 'vanilla',
    targetLoaderVersion = null,
    name,
    migrateMods = true,
    copySaves = true,
    copyResources = true,
    copyConfig = true,
    copyServers = true
  } = {}) {
    const source = await this.minecraft.getInstance(sourceId);
    if (this.minecraft.running.has(sourceId)) throw new Error('源实例正在运行，无法迁移');
    const plan = await this.planInstanceMigration({
      sourceId,
      targetGameVersion,
      targetLoader,
      migrateMods
    });
    const targetName = String(name || `${source.name} · ${targetGameVersion}`).slice(0, 48);
    let target = null;
    try {
      target = await this.minecraft.createInstance({
        name: targetName,
        mcVersion: targetGameVersion,
        loader: targetLoader,
        loaderVersion: targetLoaderVersion || null,
        memory: source.memory,
        color: source.color,
        source: 'migration'
      });
      const targetInstance = await this.minecraft.getInstance(target.id);
      const copied = await this.minecraft.copyMigrationData(sourceId, target.id, {
        copySaves,
        copyResources,
        copyConfig,
        copyServers
      });
      const installed = [];
      const failed = [];
      const projectIds = [...new Set(plan.mods.compatible.map((item) => item.projectId))];
      for (const projectId of projectIds) {
        try {
          const result = await this.installMod({ instanceId: target.id, projectId });
          installed.push(...(result.installed || []));
        } catch (error) {
          const item = plan.mods.compatible.find((entry) => entry.projectId === projectId);
          failed.push({ projectId, name: item?.name || projectId, error: error.message });
        }
      }
      const metaPath = path.join(targetInstance.folder, 'instance.json');
      const meta = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
      meta.migration = {
        sourceId,
        sourceVersion: source.mcVersion,
        sourceLoader: source.loader,
        targetVersion: targetGameVersion,
        targetLoader,
        copiedFiles: copied.copiedFiles,
        copiedBytes: copied.copiedBytes,
        compatibleMods: plan.mods.compatible.length,
        installedMods: installed.length,
        failedMods: failed.length,
        incompatibleMods: plan.mods.incompatible.length,
        unknownMods: plan.mods.unknown.length,
        completedAt: new Date().toISOString()
      };
      await fsp.writeFile(metaPath, JSON.stringify(meta, null, 2), 'utf8');
      return {
        instance: await this.minecraft.getInstance(target.id),
        plan,
        copied,
        installed,
        failed
      };
    } catch (error) {
      if (target) await this.minecraft.deleteInstance(target.id).catch(() => {});
      throw error;
    }
  }

  async updateInstalledMod({ instanceId, projectId, localFileName }) {
    const instance = await this.minecraft.getInstance(instanceId);
    if (!['fabric', 'forge', 'neoforge'].includes(instance.loader)) {
      throw new Error('当前实例不支持模组更新');
    }
    const mods = await this.minecraft.listInstanceMods(instanceId);
    const local = mods.find((mod) => mod.fileName === localFileName);
    if (!local) throw new Error('要更新的本地模组不存在');
    const latestVersion = await this.getCompatibleModVersion(projectId, instance.mcVersion, instance.loader);
    const latestFile = this.primaryModFile(latestVersion);
    if (!latestFile) throw new Error('目标模组版本缺少 JAR 文件');
    const targetName = path.basename(latestFile.filename);
    if (targetName !== latestFile.filename || !/\.jar$/i.test(targetName)) throw new Error('目标模组文件名无效');
    const modsDir = path.join(instance.folder, 'mods');
    const oldPath = path.join(modsDir, local.fileName);
    const enabledTarget = path.join(modsDir, targetName);
    const disabledTarget = enabledTarget + '.disabled';
    const finalTarget = local.enabled ? enabledTarget : disabledTarget;
    const backupPath = oldPath + '.aether-update-backup-' + crypto.randomUUID();
    let backedUp = false;
    try {
      if (oldPath === enabledTarget || oldPath === disabledTarget || await fileExists(enabledTarget, 1)) {
        await ensureDir(path.dirname(backupPath));
        await fsp.rename(oldPath, backupPath);
        backedUp = true;
      }
      const installed = await this.installMod({ instanceId, projectId });
      let newPath = path.join(modsDir, installed.primary.fileName);
      if (!await fileExists(newPath, 1)) newPath = enabledTarget;
      if (!local.enabled && await fileExists(newPath, 1)) {
        await fsp.rm(disabledTarget, { force: true }).catch(() => {});
        await fsp.rename(newPath, disabledTarget);
        newPath = disabledTarget;
      }
      if (oldPath !== newPath && await fileExists(oldPath, 1)) await fsp.rm(oldPath, { force: true });
      if (backedUp) await fsp.rm(backupPath, { force: true }).catch(() => {});
      return {
        projectId,
        previousFileName: local.fileName,
        fileName: path.basename(newPath),
        versionName: latestVersion.name || latestVersion.version_number || targetName,
        dependencies: (installed.installed || []).slice(1)
      };
    } catch (error) {
      if (backedUp && await fileExists(backupPath, 1) && !await fileExists(oldPath, 1)) {
        await fsp.rename(backupPath, oldPath).catch(() => {});
      }
      throw error;
    }
  }

  async resolveHealthDependencyProject(dependency, instance) {
    const rawId = String(dependency?.modId || '').trim();
    if (!rawId || !['fabric', 'forge', 'neoforge'].includes(instance.loader)) {
      throw new Error('当前加载器不支持自动安装该前置');
    }
    const alias = MOD_DEPENDENCY_ALIASES[normalizedModKey(rawId)];
    const candidates = [];
    if (alias) candidates.push(alias);
    if (instance.loader === 'fabric' && isFabricApiModuleId(rawId)) candidates.push('fabric-api');
    candidates.push(rawId);
    const tried = new Set();
    let lastError = '';
    const accept = async (project) => {
      if (!project?.id) throw new Error('Modrinth 项目信息不完整');
      if (project.project_type && project.project_type !== 'mod') throw new Error('匹配到的项目不是模组');
      await this.getCompatibleModVersion(project.id, instance.mcVersion, instance.loader);
      return {
        id: project.id,
        slug: project.slug || rawId,
        title: project.title || dependency?.requiredBy || rawId
      };
    };
    for (const candidate of candidates) {
      const key = String(candidate || '').trim().toLowerCase();
      if (!key || tried.has(key)) continue;
      tried.add(key);
      try {
        const project = await this.request('/project/' + encodeURIComponent(candidate));
        return await accept(project);
      } catch (error) {
        lastError = error.message;
      }
    }
    try {
      const result = await this.searchMods({
        query: rawId,
        gameVersion: instance.mcVersion,
        loader: instance.loader,
        index: 'relevance',
        offset: 0,
        limit: 10
      });
      const targetKeys = new Set([normalizedModKey(rawId), normalizedModKey(alias)].filter(Boolean));
      const exact = (result.hits || []).filter((hit) => [hit.slug, hit.id, hit.title]
        .some((value) => targetKeys.has(normalizedModKey(value))));
      for (const hit of exact) {
        try {
          return await accept({
            id: hit.id,
            slug: hit.slug,
            title: hit.title,
            project_type: 'mod'
          });
        } catch (error) {
          lastError = error.message;
        }
      }
    } catch (error) {
      lastError = error.message;
    }
    throw new Error(lastError || `Modrinth 中没有找到可匹配的前置项目：${rawId}`);
  }

  async repairInstanceHealth(instanceId) {
    const instance = await this.minecraft.getInstance(instanceId);
    if (this.minecraft.running?.has(instanceId)) throw new Error('实例正在运行，无法修复模组');
    const before = await this.minecraft.inspectInstanceHealth(instanceId);
    const artifactRepair = await this.minecraft.repairInstanceHealthArtifacts(instanceId);
    const dependencyMap = new Map();
    for (const dependency of before.mods?.missingDependencies || []) {
      const key = normalizedModKey(dependency.modId) || String(dependency.modId || '').toLowerCase();
      if (!key) continue;
      if (!dependencyMap.has(key)) {
        dependencyMap.set(key, { dependency, requiredBy: [] });
      }
      dependencyMap.get(key).requiredBy.push({
        name: dependency.requiredBy,
        fileName: dependency.fileName,
        version: dependency.version
      });
    }
    const unresolved = [];
    const projects = new Map();
    for (const entry of dependencyMap.values()) {
      try {
        const project = await this.resolveHealthDependencyProject(entry.dependency, instance);
        if (!projects.has(project.id)) projects.set(project.id, { project, requestedFor: [] });
        projects.get(project.id).requestedFor.push(...entry.requiredBy);
      } catch (error) {
        unresolved.push({
          modId: entry.dependency.modId,
          requiredBy: entry.requiredBy,
          reason: error.message
        });
      }
    }
    const installedByFile = new Map();
    const failed = [];
    for (const entry of projects.values()) {
      try {
        const result = await this.installMod({ instanceId, projectId: entry.project.id });
        for (const item of result.installed || []) {
          if (!item.fileName) continue;
          if (!installedByFile.has(item.fileName)) {
            installedByFile.set(item.fileName, {
              ...item,
              requestedFor: entry.requestedFor
            });
          }
        }
      } catch (error) {
        failed.push({
          projectId: entry.project.id,
          title: entry.project.title,
          reason: error.message
        });
      }
    }
    const after = await this.minecraft.inspectInstanceHealth(instanceId);
    return {
      instanceId,
      after,
      quarantineDir: artifactRepair.quarantineDir,
      quarantined: artifactRepair.quarantined || [],
      kept: artifactRepair.kept || [],
      installed: [...installedByFile.values()],
      unresolved,
      failed
    };
  }

  async installMod({ instanceId, projectId, versionId = null }) {
    const instance = await this.minecraft.getInstance(instanceId);
    if (!['fabric', 'forge', 'neoforge'].includes(instance.loader)) {
      throw new Error('当前仅支持为 Fabric / Forge / NeoForge 实例安装模组');
    }
    const task = this.tasks.create('mod', '安装模组');
    try {
      this.tasks.update(task, { stage: '解析兼容版本', detail: instance.mcVersion + ' · ' + instance.loader, progress: 3 }, true);
      const resolved = await this.resolveModTree(projectId, instance.mcVersion, instance.loader, versionId || null);
      this.tasks.update(task, {
        title: resolved[0]?.version.name || '安装模组',
        stage: '下载模组',
        detail: `${resolved.length} 个文件 · ${resolved[0]?.version.name || projectId}`,
        progress: 4
      }, true);
      const modsDir = path.join(instance.folder, 'mods');
      await ensureDir(modsDir);
      const installed = [];
      const totalBytes = resolved.reduce((sum, entry) => {
        const primary = entry.version.files.find((candidate) => candidate.primary && candidate.filename?.toLowerCase().endsWith('.jar'))
          || entry.version.files.find((candidate) => candidate.filename?.toLowerCase().endsWith('.jar'));
        return sum + (Number(primary?.size) || 0);
      }, 0);
      let completedBytes = 0;
      for (let index = 0; index < resolved.length; index += 1) {
        const entry = resolved[index];
        const file = entry.version.files.find((candidate) => candidate.primary && candidate.filename?.toLowerCase().endsWith('.jar'))
          || entry.version.files.find((candidate) => candidate.filename?.toLowerCase().endsWith('.jar'));
        if (!file) throw new Error('模组版本缺少 JAR 文件');
        const safeFile = path.basename(file.filename);
        if (safeFile !== file.filename || !/\.jar$/i.test(safeFile)) throw new Error('模组文件名无效');
        const target = path.join(modsDir, safeFile);
        const alreadyInstalled = await fileExists(target, file.size || 1);
        const fileBase = 5 + (index / Math.max(resolved.length, 1)) * 90;
        const fileSpan = 90 / Math.max(resolved.length, 1);
        if (!alreadyInstalled) {
          let received = 0;
          this.tasks.update(task, {
            stage: index === 0 ? '下载模组' : '安装前置依赖',
            detail: (entry.version.name || file.filename) + ' · ' + formatBytes(file.size || 0),
            currentFile: safeFile,
            sourceUrl: file.url,
            progress: Math.round(fileBase),
            bytes: completedBytes,
            totalBytes
          }, true);
          const fileCandidates = this.fileCandidates(file);
          await this.downloadTaskFile(task, fileCandidates[0], target, {
            expectedSize: file.size,
            expectedSha1: file.hashes?.sha1,
            fallbackUrls: fileCandidates.slice(1),
            timeout: 600000,
            stallTimeout: 30000,
            onSource: ({ url }) => this.tasks.update(task, { sourceUrl: url }, true),
            onProgress: (chunk, _total, info) => {
              received += chunk;
              const ratio = file.size ? Math.min(1, received / file.size) : 0;
              this.tasks.update(task, {
                progress: Math.round(fileBase + ratio * fileSpan),
                bytes: completedBytes + received,
                totalBytes,
                currentFile: safeFile,
                sourceUrl: info?.url || file.url,
                detail: (entry.version.name || file.filename) + ' · ' + formatBytes(completedBytes + received) + ' / ' + formatBytes(totalBytes)
              });
            },
            onSpeed: ({ speed }) => this.tasks.update(task, { speed })
          });
          received = Number(file.size) || received;
          completedBytes += received;
        } else {
          completedBytes += Number(file.size) || 0;
          this.tasks.update(task, {
            progress: Math.round(fileBase + fileSpan),
            bytes: completedBytes,
            totalBytes,
            detail: (entry.version.name || file.filename) + ' · 已存在'
          }, true);
        }
        installed.push({
          name: entry.version.name || file.filename.replace(/\.jar$/i, ''),
          fileName: safeFile,
          projectId: entry.projectId,
          versionId: entry.version.id,
          versionNumber: entry.version.version_number,
          alreadyInstalled
        });
      }
      this.tasks.complete(task, installed.length > 1 ? '模组与前置依赖安装完成' : '模组安装完成');
      return { taskId: task.id, installed, primary: installed[0] || null };
    } catch (error) {
      this.tasks.fail(task, error);
      throw error;
    }
  }

  async installModpack({ projectId, gameVersion, loader, name, versionId = null }) {
    const versions = await this.getVersions(projectId);
    const version = versionId
      ? versions.find((candidate) => candidate.id === versionId)
      : await this.getCompatibleVersion(projectId, gameVersion, loader);
    if (!version) throw new Error('没有找到兼容此游戏版本与加载器的整合包版本');
    const file = version.files.find((entry) => entry.filename.endsWith('.mrpack'));
    if (!file) throw new Error('整合包缺少 .mrpack 文件');

    const installTask = this.tasks.create('modpack', version.name || '整合包');
    let createdInstance = null;
    try {
      this.tasks.update(installTask, { stage: '下载整合包', detail: file.filename, progress: 2 }, true);
      const buffer = await fetchBuffer(file.url, {
        headers: { 'User-Agent': USER_AGENT },
        control: this.tasks.getControl(installTask.id)
      });
      if (file.hashes?.sha1) {
        const actual = crypto.createHash('sha1').update(buffer).digest('hex');
        if (actual !== file.hashes.sha1.toLowerCase()) throw new Error('整合包 SHA1 校验失败');
      }
      const zip = new AdmZip(buffer);
      const indexEntry = zip.getEntry('modrinth.index.json');
      if (!indexEntry) throw new Error('整合包格式无效：缺少 modrinth.index.json');
      const index = JSON.parse(indexEntry.getData().toString('utf8'));
      const dependencies = index.dependencies || {};
      const mcVersion = dependencies.minecraft;
      if (!mcVersion) throw new Error('整合包未声明 Minecraft 版本');
      const forgeVersion = dependencies.forge ? String(dependencies.forge) : null;
      const neoForgeVersion = dependencies.neoforge ? String(dependencies.neoforge) : null;
      const packLoader = dependencies['fabric-loader']
        ? 'fabric'
        : forgeVersion
          ? 'forge'
          : neoForgeVersion
            ? 'neoforge'
            : dependencies['quilt-loader']
              ? 'unsupported'
              : 'vanilla';
      if (packLoader === 'unsupported') {
        throw new Error('当前版本支持原版、Fabric、Forge 与 NeoForge 整合包；Quilt 整合包暂未支持');
      }

      this.tasks.update(installTask, { stage: '创建游戏实例', detail: `Minecraft ${mcVersion} · ${packLoader}`, progress: 4 }, true);
      let instance;
      this.tasks.setProgressRange(installTask, 2, 20);
      try {
        instance = await this.minecraft.createInstance({
          name: name || index.name || version.name || '整合包实例',
          mcVersion,
          loader: packLoader,
          loaderVersion: packLoader === 'forge' ? forgeVersion : packLoader === 'neoforge' ? neoForgeVersion : undefined,
          memory: undefined,
          source: 'modrinth',
          color: '#8b7cff',
          parentTask: installTask
        });
      } finally {
        this.tasks.clearProgressRange(installTask);
      }

      createdInstance = instance;
      const instanceFolder = path.join(this.minecraft.instanceRoot, instance.id);
      const files = (index.files || []).filter((entry) => entry.path && entry.downloads?.length);
      let done = 0;
      const total = files.reduce((sum, entry) => sum + (entry.fileSize || 0), 0);
      this.tasks.update(installTask, {
        stage: '安装整合包内容',
        detail: `${files.length} 个模组与配置文件`,
        progress: 20,
        bytes: 0,
        totalBytes: total
      }, true);

      await runPool(files, 12, async (entry) => {
        const safeRelative = path.normalize(entry.path).replace(/^([/\\])+/, '');
        const target = path.resolve(instanceFolder, safeRelative);
        if (!target.startsWith(path.resolve(instanceFolder) + path.sep)) return;
        let fileReceived = 0;
        const fileCandidates = this.fileCandidates(entry.downloads);
        await this.downloadTaskFile(installTask, fileCandidates[0], target, {
          fallbackUrls: fileCandidates.slice(1),
          expectedSize: entry.fileSize,
          expectedSha1: entry.hashes?.sha1,
          timeout: 600000,
          stallTimeout: 30000,
          onRetry: ({ error, fallback }) => {
            this.tasks.update(installTask, { detail: fallback ? '模组下载节点异常，已切换线路续传' : `${error.message} · 正在重试` }, true);
          },
          onSource: ({ url }) => this.tasks.update(installTask, { sourceUrl: url, currentFile: path.basename(target) }, true),
          onProgress: (chunk, _total, info) => {
            fileReceived += chunk;
            this.tasks.update(installTask, {
              currentFile: path.basename(target),
              sourceUrl: info?.url || entry.downloads[0],
              detail: `${path.basename(target)} · ${formatBytes(done + fileReceived)} / ${formatBytes(total)}`
            });
            if (!entry.fileSize) {
              done += chunk;
              this.tasks.update(installTask, { progress: Math.min(96, 20 + Math.round((done / Math.max(total, 1)) * 76)), detail: `${formatBytes(done)} / ${formatBytes(total)}` });
            }
          },
          onSpeed: ({ speed }) => this.tasks.update(installTask, { speed })
        });
        if (entry.fileSize) done += entry.fileSize;
        this.tasks.update(installTask, {
          progress: Math.min(96, 20 + Math.round((done / Math.max(total, 1)) * 76)),
          bytes: done,
          detail: `${formatBytes(done)} / ${formatBytes(total)}`
        });
      });

      this.tasks.update(installTask, { stage: '应用覆盖文件', detail: 'overrides / client-overrides', progress: 97 }, true);
      for (const prefix of ['overrides/', 'client-overrides/']) {
        for (const entry of zip.getEntries()) {
          if (entry.isDirectory || !entry.entryName.startsWith(prefix)) continue;
          const relative = entry.entryName.slice(prefix.length);
          if (relative === 'instance.json' || relative === '.mrpack') continue;
          const target = path.resolve(instanceFolder, relative);
          if (!target.startsWith(path.resolve(instanceFolder) + path.sep)) continue;
          await ensureDir(path.dirname(target));
          await fsp.writeFile(target, entry.getData());
        }
      }

      const metaPath = path.join(instanceFolder, 'instance.json');
      const updated = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
      updated.modpack = {
        projectId,
        versionId: version.id,
        name: index.name || version.name,
        versionNumber: version.version_number,
        iconUrl: version.icon_url || null
      };
      updated.profileId = instance.profileId;
      await fsp.writeFile(metaPath, JSON.stringify(updated, null, 2), 'utf8');
      await fsp.writeFile(path.join(instanceFolder, '.aether-ready'), JSON.stringify({ readyAt: new Date().toISOString() }), 'utf8');
      await fsp.rm(path.join(instanceFolder, '.aether-installing'), { force: true }).catch(() => {});
      this.tasks.complete(installTask, '整合包安装完成');
      return { ...updated, id: instance.id, taskId: installTask.id };
    } catch (error) {
      if (createdInstance) await this.minecraft.deleteInstance(createdInstance.id).catch(() => {});
      this.tasks.fail(installTask, error);
      throw error;
    }
  }
}

module.exports = { ModrinthService };
