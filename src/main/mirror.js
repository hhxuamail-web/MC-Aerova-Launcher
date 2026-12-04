const path = require('path');
const { getNetworkFetch, USER_AGENT } = require('./download-engine');

const MOJANG_MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const BMCLAPI_BASES = ['https://bmclapi2.bangbang93.com'];
const BMCLAPI_BASE = BMCLAPI_BASES[0];
const SOURCE_PROBE_TTL_MS = 10 * 60 * 1000;
const PROBE_OBJECT_PATH = 'com/ibm/icu/icu4j/78.3/icu4j-78.3.jar';
const PROBE_CLIENT_HASH = '0c3ec587af28e5a785c0b4a7b8a30f9a8f78f838';
const PROBE_ASSET_HASH = '9528b6a76e7bac64ca1145cc682e8a8448cc04e5';

const SOURCE_DEFINITIONS = {
  official: {
    id: 'official',
    name: 'Mojang 官方'
  },
  bmclapi: {
    id: 'bmclapi',
    name: 'BMCLAPI 国内镜像'
  }
};

const PROBE_TARGETS = {
  vanilla: {
    official: `https://piston-data.mojang.com/v1/objects/${PROBE_CLIENT_HASH}/client.jar`,
    bmclapi: `${BMCLAPI_BASE}/v1/objects/${PROBE_CLIENT_HASH}/client.jar`,
    bytes: 2 * 1024 * 1024
  },
  assets: {
    official: `https://resources.download.minecraft.net/${PROBE_ASSET_HASH.slice(0, 2)}/${PROBE_ASSET_HASH}`,
    bmclapi: `${BMCLAPI_BASE}/assets/${PROBE_ASSET_HASH.slice(0, 2)}/${PROBE_ASSET_HASH}`,
    bytes: 1024 * 1024
  }
};

let sourceRankings = {
  vanilla: ['official', 'bmclapi'],
  assets: ['bmclapi', 'official'],
  maven: ['bmclapi', 'official']
};
let sourceProbeResults = [];
let sourceProbeExpiresAt = 0;
let sourceProbePromise = null;

function normalizeBase(base) {
  return String(base || '').trim().replace(/\/+$/, '');
}

function uniqueSources(items) {
  return [...new Set(items.filter((item) => SOURCE_DEFINITIONS[item] || item === 'custom'))];
}

function explicitSourceOrder(settings = {}, category = 'vanilla') {
  const autoOrder = sourceRankings[category] || sourceRankings.vanilla;
  switch (settings.downloadSource) {
    case 'official':
      return ['official', 'bmclapi'];
    case 'bmclapi':
      return ['bmclapi', 'official'];
    case 'custom':
      return uniqueSources(['custom', ...autoOrder, 'official', 'bmclapi']);
    case 'auto':
    default:
      return uniqueSources([...autoOrder, 'official', 'bmclapi']);
  }
}

async function measureTarget(source, category) {
  const target = PROBE_TARGETS[category];
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), source.timeout || 7000);
  let latency = null;
  let bytes = 0;
  try {
    const response = await getNetworkFetch()(target[source.id], {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Encoding': 'identity',
        Range: `bytes=0-${target.bytes - 1}`
      },
      signal: controller.signal,
      redirect: 'follow'
    });
    latency = Date.now() - startedAt;
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const reader = response.body.getReader();
    while (bytes < target.bytes) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
    }
    await reader.cancel().catch(() => {});
    const elapsedMs = Math.max(1, Date.now() - startedAt);
    return {
      id: source.id,
      name: source.name,
      ok: bytes > 0,
      bytes,
      latency,
      elapsedMs,
      speed: bytes * 1000 / elapsedMs,
      url: target[source.id],
      category
    };
  } catch (error) {
    return {
      id: source.id,
      name: source.name,
      ok: false,
      bytes,
      latency,
      elapsedMs: Date.now() - startedAt,
      speed: 0,
      error: error.name === 'AbortError' ? '测速超时' : error.message,
      url: target[source.id],
      category
    };
  } finally {
    clearTimeout(timer);
  }
}

async function probeDownloadSources(_settings = {}, { force = false } = {}) {
  if (!force && sourceProbeExpiresAt > Date.now() && sourceProbeResults.length) {
    return sourceProbeResults.map((item) => ({ ...item }));
  }
  if (sourceProbePromise) return sourceProbePromise;
  sourceProbePromise = (async () => {
      const measurements = [];
      for (const category of ['vanilla', 'assets']) {
        measurements.push(...await Promise.all(
          Object.values(SOURCE_DEFINITIONS).map((source) => measureTarget(source, category))
        ));
      }
      for (const category of ['vanilla', 'assets']) {
        const items = measurements.filter((item) => item.category === category)
          .sort((a, b) => Number(b.ok) - Number(a.ok) || b.speed - a.speed || a.latency - b.latency);
        const currentPreferred = sourceRankings[category][0] || 'bmclapi';
        const currentResult = items.find((item) => item.id === currentPreferred && item.ok);
        const fastest = items.find((item) => item.ok);
        const switchPreferred = fastest
          && fastest.id !== currentPreferred
          && (!currentResult || fastest.speed > currentResult.speed * 2.25);
        sourceRankings[category] = uniqueSources([
          switchPreferred ? fastest.id : currentPreferred,
          ...items.map((item) => item.id),
          'official',
          'bmclapi'
        ]);
      }
      sourceProbeResults = Object.values(SOURCE_DEFINITIONS).map((source) => {
        const items = measurements.filter((item) => item.id === source.id);
        const successful = items.filter((item) => item.ok);
        const totalBytes = successful.reduce((sum, item) => sum + item.bytes, 0);
        const totalMs = successful.reduce((sum, item) => sum + item.elapsedMs, 0);
        const first = items[0];
        return {
          id: source.id,
          name: source.name,
          ok: successful.length > 0,
          bytes: totalBytes,
          latency: first?.latency ?? null,
          elapsedMs: totalMs,
          speed: totalMs > 0 ? totalBytes * 1000 / totalMs : 0,
          measurements: items,
          error: successful.length ? '' : first?.error || '测速失败'
        };
      }).sort((a, b) => Number(b.ok) - Number(a.ok) || b.speed - a.speed);
      sourceProbeExpiresAt = Date.now() + SOURCE_PROBE_TTL_MS;
      return sourceProbeResults.map((item) => ({ ...item }));
    })()
    .finally(() => {
      sourceProbePromise = null;
    });
  return sourceProbePromise;
}

async function ensureDownloadSourceOrder(settings = {}, options = {}) {
  if (settings.downloadSource !== 'auto' && !options.force) return explicitSourceOrder(settings, options.category);
  if (options.force || options.wait) {
    await probeDownloadSources(settings, options);
  } else if (sourceProbeExpiresAt <= Date.now()) {
    probeDownloadSources(settings).catch(() => {});
  }
  return explicitSourceOrder(settings, options.category);
}

function currentSourceOrder(settings = {}, category = 'vanilla') {
  return explicitSourceOrder(settings, category);
}

function mapMojangUrl(url, sourceId, customBase = '') {
  if (!url) return url;
  if (sourceId === 'official') return url;
  const base = sourceId === 'bmclapi'
    ? BMCLAPI_BASES[0]
    : sourceId === 'custom'
      ? normalizeBase(customBase)
      : '';
  if (!base) return null;

  const mappings = [
    ['https://piston-meta.mojang.com', ''],
    ['https://piston-data.mojang.com', ''],
    ['https://launchermeta.mojang.com', ''],
    ['https://launcher.mojang.com', ''],
    ['https://resources.download.minecraft.net', '/assets'],
    ['https://libraries.minecraft.net', '/maven']
  ];

  for (const [origin, suffix] of mappings) {
    if (!url.startsWith(origin)) continue;
    const rest = url.slice(origin.length);
    if (origin.includes('resources.download.minecraft.net') && rest.endsWith('/indexes')) {
      return `${base}/assets${rest}`;
    }
    return `${base}${suffix}${rest}`;
  }

  const loaderMappings = [
    ['https://meta.fabricmc.net/v2', '/fabric-meta/v2'],
    ['https://maven.fabricmc.net', '/maven'],
    ['https://maven.minecraftforge.net', '/maven'],
    ['https://files.minecraftforge.net/maven', '/maven']
  ];
  for (const [origin, suffix] of loaderMappings) {
    if (url.startsWith(origin)) return `${base}${suffix}${url.slice(origin.length)}`;
  }
  if (url.startsWith('https://maven.neoforged.net/releases/')) {
    return `${base}/maven/${url.slice('https://maven.neoforged.net/releases/'.length)}`;
  }
  return null;
}

function downloadCategory(url) {
  if (url.startsWith('https://resources.download.minecraft.net/')) return 'assets';
  if (
    url.startsWith('https://libraries.minecraft.net/')
    || url.startsWith('https://maven.fabricmc.net/')
    || url.startsWith('https://maven.minecraftforge.net/')
    || url.startsWith('https://files.minecraftforge.net/maven/')
    || url.startsWith('https://maven.neoforged.net/')
  ) {
    return 'maven';
  }
  return 'vanilla';
}

function resolveManifestUrls(settings = {}) {
  const urls = [];
  for (const sourceId of currentSourceOrder(settings, 'vanilla')) {
    if (sourceId === 'custom') {
      if (settings.customMirror) urls.push(`${normalizeBase(settings.customMirror)}/mc/game/version_manifest_v2.json`);
      continue;
    }
    const mapped = mapMojangUrl(MOJANG_MANIFEST, sourceId);
    if (mapped) urls.push(mapped);
  }
  urls.push(MOJANG_MANIFEST);
  return [...new Set(urls)];
}

function resolveManifestUrl(settings = {}) {
  return resolveManifestUrls(settings)[0];
}

function resolveDownloadUrls(url, settings = {}) {
  if (!url) return url;
  const urls = [];
  const category = downloadCategory(url);
  for (const sourceId of currentSourceOrder(settings, category)) {
    const mapped = mapMojangUrl(url, sourceId, settings.customMirror);
    if (mapped) urls.push(mapped);
    if (category === 'maven' && sourceId === 'bmclapi' && mapped) {
      const libraryAlternative = mapped.replace('/maven/', '/libraries/');
      if (libraryAlternative !== mapped) urls.push(libraryAlternative);
    }
  }
  if (!urls.length) urls.push(url);

  if (url.startsWith('https://cdn.modrinth.com/')) {
    const rest = url.slice('https://cdn.modrinth.com'.length);
    urls.push(`https://mod.mcimirror.top${rest}`);
  } else if (url.startsWith('https://api.modrinth.com/')) {
    const rest = url.slice('https://api.modrinth.com'.length);
    urls.push(`https://mod.mcimirror.top/modrinth${rest}`);
  }

  return [...new Set(urls)];
}

function resolveDownloadUrl(url, settings = {}) {
  return resolveDownloadUrls(url, settings)[0] || url;
}

function sourceLabelForUrl(url) {
  try {
    const host = new URL(url).host.toLowerCase();
    if (host.includes('bmclapi')) return 'BMCLAPI 国内镜像';
    if (host.includes('mojang') || host === 'libraries.minecraft.net' || host === 'resources.download.minecraft.net') {
      return 'Mojang 官方';
    }
    if (host.includes('modrinth')) return 'Modrinth 官方';
    if (host.includes('mcimirror')) return 'MCIM 国内镜像';
    return host;
  } catch {
    return '';
  }
}

function libraryPath(name) {
  const parts = name.split(':');
  const [group, artifact, version] = parts;
  const classifier = parts[3] ? `-${parts[3]}` : '';
  return `${group.replaceAll('.', '/')}/${artifact}/${version}/${artifact}-${version}${classifier}.jar`;
}

function osName() {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'darwin') return 'osx';
  return 'linux';
}

function archName() {
  return process.arch === 'x64' ? 'x86_64' : process.arch === 'arm64' ? 'arm64' : 'x86';
}

function ruleAllows(rules, features = {}) {
  if (!Array.isArray(rules) || rules.length === 0) return true;
  let allowed = false;
  for (const rule of rules) {
    let matches = true;
    if (rule.os) {
      if (rule.os.name && rule.os.name !== osName()) matches = false;
      if (rule.os.arch && rule.os.arch !== archName()) matches = false;
      if (rule.os.version && !new RegExp(rule.os.version).test(require('os').release())) matches = false;
    }
    if (rule.features) {
      for (const [key, value] of Object.entries(rule.features)) {
        if (Boolean(features[key]) !== Boolean(value)) matches = false;
      }
    }
    if (matches) allowed = rule.action === 'allow';
  }
  return allowed;
}

module.exports = {
  BMCLAPI_BASE,
  BMCLAPI_BASES,
  MOJANG_MANIFEST,
  SOURCE_DEFINITIONS,
  ensureDownloadSourceOrder,
  probeDownloadSources,
  currentSourceOrder,
  resolveManifestUrl,
  resolveManifestUrls,
  resolveDownloadUrl,
  resolveDownloadUrls,
  sourceLabelForUrl,
  libraryPath,
  ruleAllows,
  osName,
  archName
};
