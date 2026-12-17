const fs = require('fs');
const https = require('https');
const path = require('path');

const DEFAULT_REPOSITORY = 'hhxuamail-web/MC-Aether-Launcher';
const CACHE_TTL_MS = 8 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 7000;
const MAX_RESPONSE_BYTES = 512 * 1024;
const MAX_NOTES_LENGTH = 12000;

function parseVersion(value) {
  const match = String(value || '').trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9a-z.-]+))?(?:\+[0-9a-z.-]+)?$/i);
  if (!match) return null;
  return {
    core: [Number(match[1]), Number(match[2] || 0), Number(match[3] || 0)],
    prerelease: match[4] ? match[4].split('.').map((part) => /^\d+$/.test(part) ? Number(part) : part.toLowerCase()) : []
  };
}

function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) return 0;
  for (let index = 0; index < 3; index += 1) {
    if (a.core[index] !== b.core[index]) return a.core[index] > b.core[index] ? 1 : -1;
  }
  if (!a.prerelease.length && !b.prerelease.length) return 0;
  if (!a.prerelease.length) return 1;
  if (!b.prerelease.length) return -1;
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let index = 0; index < length; index += 1) {
    const x = a.prerelease[index];
    const y = b.prerelease[index];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    if (typeof x === 'number' && typeof y === 'number') return x > y ? 1 : -1;
    if (typeof x === 'number') return -1;
    if (typeof y === 'number') return 1;
    return x > y ? 1 : -1;
  }
  return 0;
}

function defaultRequest(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers }, (response) => {
      const chunks = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_RESPONSE_BYTES) {
          request.destroy(new Error('更新信息响应过大'));
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => {
        resolve({
          statusCode: response.statusCode || 0,
          headers: response.headers || {},
          body: Buffer.concat(chunks).toString('utf8')
        });
      });
    });
    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(new Error('连接更新服务超时')));
    request.on('error', reject);
  });
}

function isAllowedReleaseUrl(value, repository) {
  try {
    const parsed = new URL(String(value || ''));
    const expectedPrefix = `/${String(repository).toLowerCase()}/releases/`;
    return parsed.protocol === 'https:'
      && parsed.hostname === 'github.com'
      && parsed.pathname.toLowerCase().startsWith(expectedPrefix);
  } catch {
    return false;
  }
}

function normalizeRelease(raw, repository) {
  if (!raw || typeof raw !== 'object') return null;
  const tagName = String(raw.tag_name || '').trim();
  const version = tagName.replace(/^v/i, '');
  if (!parseVersion(version)) return null;
  const htmlUrl = isAllowedReleaseUrl(raw.html_url, repository)
    ? raw.html_url
    : `https://github.com/${repository}/releases`;
  const assets = Array.isArray(raw.assets) ? raw.assets : [];
  const installers = assets
    .filter((asset) => /\.exe$/i.test(String(asset?.name || '')) && isAllowedReleaseUrl(asset?.browser_download_url, repository))
    .map((asset) => ({
      name: String(asset.name || 'Aether-Launcher-setup.exe').slice(0, 180),
      url: asset.browser_download_url,
      size: Math.max(0, Number(asset.size) || 0),
      sha256: String(asset.digest || '').replace(/^sha256:/i, '').toLowerCase() || null,
      downloadCount: Math.max(0, Number(asset.download_count) || 0)
    }));
  const installer = installers.find((asset) => /aether-launcher-.*-setup\.exe$/i.test(asset.name)) || installers[0] || null;
  return {
    version,
    tagName,
    title: String(raw.name || `Aether Launcher ${version}`).trim().slice(0, 160),
    notes: String(raw.body || '').slice(0, MAX_NOTES_LENGTH),
    htmlUrl,
    publishedAt: raw.published_at || null,
    prerelease: Boolean(raw.prerelease),
    installer
  };
}

class UpdateService {
  constructor({
    appVersion,
    repository = DEFAULT_REPOSITORY,
    cachePath,
    request = defaultRequest,
    now = () => Date.now()
  }) {
    this.appVersion = String(appVersion || '0.0.0').replace(/^v/i, '');
    this.repository = String(repository || DEFAULT_REPOSITORY);
    this.cachePath = cachePath;
    this.request = request;
    this.now = now;
    this.cache = {};
    this.inFlight = null;
    this.lastError = '';
  }

  initialize() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.cachePath, 'utf8'));
      this.cache = parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      this.cache = {};
    }
    return this.getState();
  }

  saveCache() {
    if (!this.cachePath) return;
    try {
      fs.mkdirSync(path.dirname(this.cachePath), { recursive: true });
      const temp = `${this.cachePath}.tmp`;
      fs.writeFileSync(temp, JSON.stringify(this.cache, null, 2), 'utf8');
      fs.renameSync(temp, this.cachePath);
    } catch {}
  }

  baseState() {
    return {
      ok: true,
      status: 'idle',
      currentVersion: this.appVersion,
      latestVersion: null,
      updateAvailable: false,
      dismissed: false,
      fromCache: false,
      checkedAt: null,
      error: '',
      release: null,
      asset: null,
      releasePageUrl: `https://github.com/${this.repository}/releases`
    };
  }

  stateFromRelease(release, { fromCache = false } = {}) {
    const state = this.baseState();
    if (!release) return state;
    const updateAvailable = compareVersions(release.version, this.appVersion) > 0;
    const dismissed = Boolean(this.cache.dismissedVersion && this.cache.dismissedVersion === release.version);
    return {
      ...state,
      ok: true,
      status: updateAvailable ? 'available' : 'up-to-date',
      latestVersion: release.version,
      updateAvailable,
      dismissed,
      fromCache,
      checkedAt: Number(this.cache.checkedAt) || null,
      release,
      asset: release.installer || null,
      releasePageUrl: release.htmlUrl
    };
  }

  getState() {
    if (this.cache.release) {
      const state = this.stateFromRelease(this.cache.release, { fromCache: true });
      if (this.cache.noRelease && Number(this.cache.checkedAt)) {
        return { ...state, status: 'no-release', updateAvailable: false, release: null, asset: null, releasePageUrl: `https://github.com/${this.repository}/releases` };
      }
      return state;
    }
    if (this.lastError) {
      return { ...this.baseState(), ok: false, status: 'error', error: this.lastError };
    }
    if (this.cache.noRelease) {
      return {
        ...this.baseState(),
        status: 'no-release',
        fromCache: true,
        checkedAt: Number(this.cache.checkedAt) || null
      };
    }
    return this.baseState();
  }

  async check({ force = false } = {}) {
    if (!force && Number(this.cache.checkedAt) && this.now() - Number(this.cache.checkedAt) < CACHE_TTL_MS) {
      return this.getState();
    }
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.performCheck()
      .finally(() => {
        this.inFlight = null;
      });
    return this.inFlight;
  }

  async performCheck() {
    const url = `https://api.github.com/repos/${this.repository}/releases/latest`;
    const headers = {
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': `Aether-Launcher/${this.appVersion}`
    };
    if (this.cache.etag) headers['If-None-Match'] = this.cache.etag;
    try {
      const response = await this.request(url, headers);
      const checkedAt = this.now();
      if (response.statusCode === 304 && this.cache.release) {
        this.cache.checkedAt = checkedAt;
        this.cache.noRelease = false;
        this.lastError = '';
        this.saveCache();
        return this.getState();
      }
      if (response.statusCode === 404) {
        this.cache = {
          ...this.cache,
          etag: '',
          checkedAt,
          release: null,
          noRelease: true
        };
        this.lastError = '';
        this.saveCache();
        return this.getState();
      }
      if (response.statusCode !== 200) {
        throw new Error(`GitHub Releases 返回 ${response.statusCode}`);
      }
      let raw;
      try {
        raw = JSON.parse(response.body || '{}');
      } catch {
        throw new Error('更新信息不是有效的 JSON');
      }
      const release = normalizeRelease(raw, this.repository);
      if (!release) throw new Error('最新发布缺少有效的版本号');
      const etag = response.headers?.etag || response.headers?.ETag || '';
      this.cache = {
        ...this.cache,
        etag: String(etag || ''),
        checkedAt,
        release,
        noRelease: false
      };
      this.lastError = '';
      this.saveCache();
      return this.getState();
    } catch (error) {
      this.lastError = error?.message || '检查更新失败';
      if (this.cache.release) {
        return {
          ...this.stateFromRelease(this.cache.release, { fromCache: true }),
          ok: false,
          status: 'error',
          error: this.lastError
        };
      }
      return {
        ...this.baseState(),
        ok: false,
        status: 'error',
        error: this.lastError
      };
    }
  }

  dismiss(version) {
    const safeVersion = String(version || '').replace(/^v/i, '');
    if (!parseVersion(safeVersion)) return this.getState();
    this.cache = { ...this.cache, dismissedVersion: safeVersion };
    this.saveCache();
    return this.getState();
  }

  downloadUrl() {
    const state = this.getState();
    const candidate = state.asset?.url || state.release?.htmlUrl || '';
    return isAllowedReleaseUrl(candidate, this.repository) ? candidate : '';
  }

  releasePageUrl() {
    const state = this.getState();
    const candidate = state.release?.htmlUrl || '';
    return isAllowedReleaseUrl(candidate, this.repository) ? candidate : '';
  }
}

module.exports = {
  UpdateService,
  DEFAULT_REPOSITORY,
  CACHE_TTL_MS,
  compareVersions,
  parseVersion,
  isAllowedReleaseUrl,
  normalizeRelease
};
