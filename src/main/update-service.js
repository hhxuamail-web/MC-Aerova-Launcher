const fs = require('fs');
const fsp = fs.promises;
const https = require('https');
const crypto = require('crypto');
const path = require('path');
const { downloadFile: defaultDownloadFile, getNetworkFetch } = require('./download-engine');

const DEFAULT_REPOSITORY = 'hhxuamail-web/MC-Aerova-Launcher';
const LEGACY_REPOSITORY = 'hhxuamail-web/MC-Aether-Launcher';
const CACHE_TTL_MS = 8 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 7000;
const MAX_RESPONSE_BYTES = 512 * 1024;
const MAX_NOTES_LENGTH = 12000;

function parseVersion(value) {
  const match = String(value || '').trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9a-z.-]+))?(?:\+[0-9a-z.-]+)?$/i);
  if (!match) return null;
  const suffix = match[4]
    ? match[4].split('.').map((part) => /^\d+$/.test(part) ? Number(part) : part.toLowerCase())
    : [];
  const postRelease = ['fixed', 'hotfix', 'patch', 'rev', 'revision'].includes(suffix[0]);
  return {
    core: [Number(match[1]), Number(match[2] || 0), Number(match[3] || 0)],
    prerelease: suffix,
    postRelease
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
  if (!a.prerelease.length) return b.postRelease ? -1 : 1;
  if (!b.prerelease.length) return a.postRelease ? 1 : -1;
  if (a.postRelease !== b.postRelease) return a.postRelease ? 1 : -1;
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

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function defaultProbe(url, { signal, headers = {} } = {}) {
  const fetchNetwork = getNetworkFetch();
  const requestOptions = {
    redirect: 'follow',
    signal: signal || AbortSignal.timeout(10000),
    headers: {
      'User-Agent': 'Fengman-Aerova-Updater',
      'Accept-Encoding': 'identity',
      ...headers
    }
  };
  let response = await fetchNetwork(url, { ...requestOptions, method: 'HEAD' });
  if (response.status === 405 || response.status === 403) {
    await response.body?.cancel().catch(() => {});
    response = await fetchNetwork(url, {
      ...requestOptions,
      method: 'GET',
      headers: { ...requestOptions.headers, Range: 'bytes=0-0' }
    });
  }
  const ok = response.status >= 200 && response.status < 400;
  await response.body?.cancel().catch(() => {});
  if (!ok) throw new Error(`GitHub 下载节点返回 ${response.status}`);
  return { ok: true, status: response.status, url: response.url || url };
}

function repositoryCandidates(repository) {
  const values = Array.isArray(repository) ? repository : [repository];
  return [...new Set(values.map((item) => String(item || '').trim()).filter(Boolean))];
}

function isAllowedReleaseUrl(value, repository) {
  try {
    const parsed = new URL(String(value || ''));
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'github.com') return false;
    const pathName = parsed.pathname.toLowerCase();
    return repositoryCandidates(repository).some((item) => pathName.startsWith(`/${item.toLowerCase()}/releases/`));
  } catch {
    return false;
  }
}

function isAllowedAssetApiUrl(value, repository) {
  try {
    const parsed = new URL(String(value || ''));
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'api.github.com') return false;
    const pathName = parsed.pathname.toLowerCase();
    return repositoryCandidates(repository).some((item) => {
      const expectedPrefix = `/repos/${item.toLowerCase()}/releases/assets/`;
      return pathName.startsWith(expectedPrefix) && /^\d+$/.test(parsed.pathname.slice(expectedPrefix.length));
    });
  } catch {
    return false;
  }
}

function normalizeRelease(raw, repository) {
  if (!raw || typeof raw !== 'object') return null;
  const tagName = String(raw.tag_name || '').trim();
  const version = tagName.replace(/^v/i, '');
  if (!parseVersion(version)) return null;
  const repositories = repositoryCandidates(repository);
  const htmlUrl = isAllowedReleaseUrl(raw.html_url, repositories)
    ? raw.html_url
    : `https://github.com/${repositories[0]}/releases`;
  const assets = Array.isArray(raw.assets) ? raw.assets : [];
  const installers = assets
    .filter((asset) => /\.exe$/i.test(String(asset?.name || '')) && isAllowedReleaseUrl(asset?.browser_download_url, repositories))
    .map((asset) => ({
      name: String(asset.name || 'Fengman-Aerova-setup.exe').slice(0, 180),
      url: asset.browser_download_url,
      apiUrl: isAllowedAssetApiUrl(asset.url, repositories) ? asset.url : '',
      size: Math.max(0, Number(asset.size) || 0),
      sha256: String(asset.digest || '').replace(/^sha256:/i, '').toLowerCase() || null,
      downloadCount: Math.max(0, Number(asset.download_count) || 0)
    }));
  const installer = installers.find((asset) => /(?:fengman-aerova|aether-launcher)-.*-setup\.exe$/i.test(asset.name)) || installers[0] || null;
  return {
    version,
    tagName,
    title: String(raw.name || `风满启动器 ${version}`).trim().slice(0, 160),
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
    downloadDir,
    request = defaultRequest,
    download = defaultDownloadFile,
    hashFile = sha256File,
    probe = defaultProbe,
    now = () => Date.now()
  }) {
    this.appVersion = String(appVersion || '0.0.0').replace(/^v/i, '');
    this.repository = String(repository || DEFAULT_REPOSITORY);
    this.repositories = repositoryCandidates([this.repository, LEGACY_REPOSITORY]);
    this.cachePath = cachePath;
    this.downloadDir = downloadDir || path.join(path.dirname(cachePath || process.cwd()), 'updates');
    this.request = request;
    this.download = download;
    this.hashFile = hashFile;
    this.probe = probe;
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
      releasePageUrl: `https://github.com/${this.repositories[0]}/releases`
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
        return { ...state, status: 'no-release', updateAvailable: false, release: null, asset: null, releasePageUrl: `https://github.com/${this.repositories[0]}/releases` };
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
    const headers = {
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': `Fengman-Aerova/${this.appVersion}`
    };
    if (this.cache.etag) headers['If-None-Match'] = this.cache.etag;
    const checkedAt = this.now();
    let sawNotFound = false;
    let lastFailure = null;
    for (const repository of this.repositories) {
      try {
        const url = `https://api.github.com/repos/${repository}/releases/latest`;
        const response = await this.request(url, headers);
        if (response.statusCode === 304 && this.cache.release) {
          this.cache.checkedAt = checkedAt;
          this.cache.noRelease = false;
          this.cache.repository = repository;
          this.lastError = '';
          this.saveCache();
          return this.getState();
        }
        if (response.statusCode === 404) {
          sawNotFound = true;
          continue;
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
        const release = normalizeRelease(raw, this.repositories);
        if (!release) throw new Error('最新发布缺少有效的版本号');
        const etag = response.headers?.etag || response.headers?.ETag || '';
        this.cache = {
          ...this.cache,
          etag: String(etag || ''),
          checkedAt,
          release,
          noRelease: false,
          repository
        };
        this.lastError = '';
        this.saveCache();
        return this.getState();
      } catch (error) {
        lastFailure = error;
      }
    }
    if (sawNotFound && !lastFailure) {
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
    this.lastError = lastFailure?.message || '未找到可用的 GitHub Releases 仓库';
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
    return isAllowedReleaseUrl(candidate, this.repositories) ? candidate : '';
  }

  releasePageUrl() {
    const state = this.getState();
    const candidate = state.release?.htmlUrl || '';
    return isAllowedReleaseUrl(candidate, this.repositories) ? candidate : '';
  }

  installerTarget() {
    const state = this.getState();
    if (!state.updateAvailable || !state.asset) {
      throw new Error('当前没有可下载的新版本');
    }
    const asset = state.asset;
    if (!isAllowedReleaseUrl(asset.url, this.repositories)) {
      throw new Error('安装包地址不属于当前 GitHub 仓库');
    }
    if (!Number.isFinite(Number(asset.size)) || Number(asset.size) <= 0) {
      throw new Error('发布页面未提供有效的安装包大小');
    }
    if (!/^[a-f0-9]{64}$/i.test(String(asset.sha256 || ''))) {
      throw new Error('该 Release 未提供 SHA-256，无法安全自动安装');
    }
    const safeName = path.basename(String(asset.name || ''));
    if (!/^(?:Fengman-Aerova|Aether-Launcher)-.*-setup\.exe$/i.test(safeName)) {
      throw new Error('发布附件不是风满启动器安装程序');
    }
    return {
      path: path.join(this.downloadDir, safeName),
      asset: {
        ...asset,
        size: Number(asset.size),
        sha256: String(asset.sha256).toLowerCase()
      },
      version: state.latestVersion
    };
  }

  async verifyDownloadedInstaller() {
    const target = this.installerTarget();
    let stat;
    try {
      stat = await fsp.stat(target.path);
    } catch {
      throw new Error('更新安装包尚未下载');
    }
    if (!stat.isFile() || stat.size !== target.asset.size) {
      await fsp.rm(target.path, { force: true }).catch(() => {});
      throw new Error('更新安装包大小不正确，请重新下载');
    }
    const digest = await this.hashFile(target.path);
    if (String(digest).toLowerCase() !== target.asset.sha256) {
      await fsp.rm(target.path, { force: true }).catch(() => {});
      throw new Error('更新安装包 SHA-256 校验失败，已删除损坏文件');
    }
    return {
      ok: true,
      path: target.path,
      name: target.asset.name,
      size: target.asset.size,
      sha256: target.asset.sha256,
      version: target.version
    };
  }

  async testDownloadConnection(signal) {
    const fresh = await this.check({ force: true });
    if (signal?.aborted) throw new Error('更新下载已取消');
    if (!fresh || fresh.status === 'error' || !fresh.ok) {
      throw new Error(`无法连接 GitHub Releases：${fresh?.error || '网络或代理不可用'}`);
    }
    if (!fresh.updateAvailable || !fresh.asset) {
      throw new Error('当前没有可下载的新版本');
    }
    const target = this.installerTarget();
    if (signal?.aborted) throw new Error('更新下载已取消');
    const candidates = target.asset.apiUrl
      ? [
        { url: target.asset.apiUrl, headers: { Accept: 'application/octet-stream' } },
        { url: target.asset.url, headers: {} }
      ]
      : [{ url: target.asset.url, headers: {} }];
    let lastProbeError;
    for (const candidate of candidates) {
      if (signal?.aborted) throw new Error('更新下载已取消');
      try {
        const probe = await this.probe(candidate.url, { signal, headers: candidate.headers });
        if (probe?.ok) return fresh;
        throw new Error('下载地址不可用');
      } catch (error) {
        lastProbeError = error;
      }
    }
    if (signal?.aborted) throw new Error('更新下载已取消');
    throw new Error(`无法连接 GitHub 下载节点：${lastProbeError?.message || '网络或代理不可用'}`);
  }

  async downloadInstaller({ signal, onProgress, onSpeed, onStage } = {}) {
    onStage?.({ status: 'connecting' });
    const fresh = await this.testDownloadConnection(signal);
    onStage?.({ status: 'connected', version: fresh.latestVersion, fileName: fresh.asset.name });
    const target = this.installerTarget();
    try {
      const existing = await this.verifyDownloadedInstaller();
      onStage?.({ status: 'ready', version: target.version, fileName: target.asset.name });
      return existing;
    } catch {}
    await fsp.mkdir(this.downloadDir, { recursive: true });
    let received = 0;
    let totalBytes = target.asset.size;
    onStage?.({ status: 'downloading', version: target.version, fileName: target.asset.name });
    onProgress?.({
      bytes: 0,
      totalBytes,
      progress: 0,
      speed: 0
    });
    try {
      await this.download(target.asset.apiUrl || target.asset.url, target.path, {
        fallbackUrl: target.asset.apiUrl ? target.asset.url : '',
        headers: target.asset.apiUrl ? { Accept: 'application/octet-stream' } : {},
        expectedSize: target.asset.size,
        signal,
        retries: 5,
        timeout: 30 * 60 * 1000,
        onProgress: (amount, reportedTotal, info = {}) => {
          if (info.resumed && Number(info.received) === 0) {
            received = Math.max(0, Number(info.resumedBytes) || 0);
          } else {
            received += Math.max(0, Number(amount) || 0);
          }
          totalBytes = Math.max(0, Number(reportedTotal) || target.asset.size);
          onProgress?.({
            bytes: Math.min(totalBytes || received, received),
            totalBytes,
            progress: totalBytes > 0 ? Math.min(99, Math.max(0, received / totalBytes * 100)) : 0,
            speed: 0,
            resumed: Boolean(info.resumed)
          });
        },
        onSpeed: ({ speed }) => onSpeed?.({ speed: Math.max(0, Number(speed) || 0) })
      });
      onStage?.({ status: 'verifying', version: target.version, fileName: target.asset.name });
      onProgress?.({
        bytes: target.asset.size,
        totalBytes: target.asset.size,
        progress: 99,
        speed: 0
      });
      const verified = await this.verifyDownloadedInstaller();
      try {
        const entries = await fsp.readdir(this.downloadDir, { withFileTypes: true });
        for (const entry of entries) {
          if (!entry.isFile() || !/\.exe$/i.test(entry.name)) continue;
          const candidate = path.join(this.downloadDir, entry.name);
          if (candidate.toLowerCase() !== target.path.toLowerCase()) await fsp.rm(candidate, { force: true });
        }
      } catch {}
      onProgress?.({
        bytes: target.asset.size,
        totalBytes: target.asset.size,
        progress: 100,
        speed: 0
      });
      onStage?.({ status: 'ready', version: target.version, fileName: target.asset.name });
      return verified;
    } catch (error) {
      const cancelled = signal?.aborted || /取消/.test(error?.message || '');
      onStage?.({
        status: cancelled ? 'cancelled' : 'error',
        version: target.version,
        fileName: target.asset.name,
        error: error?.message || '更新下载失败'
      });
      throw error;
    }
  }
}

module.exports = {
  UpdateService,
  DEFAULT_REPOSITORY,
  LEGACY_REPOSITORY,
  CACHE_TTL_MS,
  compareVersions,
  parseVersion,
  isAllowedReleaseUrl,
  isAllowedAssetApiUrl,
  normalizeRelease,
  sha256File
};
