const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const {
  UpdateService,
  DEFAULT_REPOSITORY,
  compareVersions,
  isAllowedReleaseUrl,
  isAllowedAssetApiUrl
} = require('../src/main/update-service');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  const repository = 'hhxuamail-web/MC-Aerova-Launcher';
  assert(DEFAULT_REPOSITORY === repository, '默认更新仓库应为 MC-Aerova-Launcher');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-update-test-'));
  const cachePath = path.join(tempDir, 'update-cache.json');
  let now = 1_800_000_000_000;
  const requests = [];
  const release = {
    tag_name: 'v2.1.0',
    name: '风满启动器 2.1.0',
    body: '## 更新内容\n- 新功能\n- 稳定性修复',
    html_url: `https://github.com/${repository}/releases/tag/v2.1.0`,
    published_at: '2026-12-20T10:00:00Z',
    prerelease: false,
    assets: [
      {
        name: 'Fengman-Aerova-2.1.0-setup.exe',
        url: `https://api.github.com/repos/${repository}/releases/assets/12345`,
        browser_download_url: `https://github.com/${repository}/releases/download/v2.1.0/Fengman-Aerova-2.1.0-setup.exe`,
        size: 112000000,
        digest: 'sha256:ABCDEF0123456789',
        download_count: 42
      }
    ]
  };
  let mode = 'release';
  const service = new UpdateService({
    appVersion: '2.0.0',
    repository,
    cachePath,
    now: () => now,
    request: async (url, headers) => {
      requests.push({ url, headers });
      if (mode === 'not-modified') return { statusCode: 304, headers: { etag: '"release-etag"' }, body: '' };
      if (mode === 'missing') return { statusCode: 404, headers: {}, body: '{}' };
      if (mode === 'error') throw new Error('network unavailable');
      return { statusCode: 200, headers: { etag: '"release-etag"' }, body: JSON.stringify(release) };
    }
  });
  service.initialize();

  assert(compareVersions('2.1.0', '2.0.0') > 0, '应识别更高版本');
  assert(compareVersions('2.0.0', '2.0.0') === 0, '应识别相同版本');
  assert(compareVersions('2.0.0-beta.1', '2.0.0') < 0, '预发布应低于正式版');
  assert(compareVersions('2.0.3-fixed', '2.0.3') > 0, 'fixed 修订版应高于基础正式版');
  assert(compareVersions('2.0.3-fixed.1', '2.0.3-fixed') > 0, '递增 fixed 修订号应识别为更新版本');
  assert(compareVersions('2.0.3-fixed', '2.0.3-beta.1') > 0, 'fixed 修订版应高于普通预发布');
  assert(isAllowedReleaseUrl(release.html_url, repository), '应允许当前仓库的 Release 页面');
  assert(isAllowedAssetApiUrl(release.assets[0].url, repository), '应允许当前仓库的附件 API');
  assert(!isAllowedReleaseUrl('https://github.com/other/repo/releases/tag/v9', repository), '应拒绝其他仓库链接');
  assert(!isAllowedAssetApiUrl('https://api.github.com/repos/other/repo/releases/assets/1', repository), '应拒绝其他仓库附件 API');
  assert(!isAllowedReleaseUrl('http://github.com/' + repository + '/releases/tag/v2.1.0', repository), '应拒绝非 HTTPS 链接');

  const first = await service.check({ force: true });
  assert(first.status === 'available' && first.updateAvailable, '应检测到新版本');
  assert(first.latestVersion === '2.1.0', '最新版本号错误');
  assert(first.asset?.sha256 === 'abcdef0123456789', '应解析 GitHub 附件 SHA-256');
  assert(first.asset?.url === release.assets[0].browser_download_url, '下载地址错误');
  assert(first.asset?.apiUrl === release.assets[0].url, '附件 API 地址错误');
  assert(requests.length === 1 && requests[0].url.includes('/releases/latest'), '应请求 GitHub latest release');
  assert(service.downloadUrl() === release.assets[0].browser_download_url, '下载转接地址错误');
  assert(service.releasePageUrl() === release.html_url, '发布页地址错误');

  const cached = await service.check();
  assert(cached.status === 'available' && requests.length === 1, '缓存有效时不应重复请求');

  now += 9 * 60 * 60 * 1000;
  mode = 'not-modified';
  const unchanged = await service.check();
  assert(unchanged.status === 'available' && requests.length === 2, '304 后应继续使用缓存版本');
  assert(requests[1].headers['If-None-Match'] === '"release-etag"', '应发送 ETag 条件请求');

  const dismissed = service.dismiss('2.1.0');
  assert(dismissed.dismissed && dismissed.updateAvailable, '稍后提醒应保留更新但标记已关闭');
  const restarted = new UpdateService({ appVersion: '2.0.0', repository, cachePath, request: async () => ({ statusCode: 500 }) });
  restarted.initialize();
  assert(restarted.getState().dismissed, '稍后提醒状态应持久化');

  const noReleasePath = path.join(tempDir, 'no-release.json');
  mode = 'missing';
  const noRelease = new UpdateService({
    appVersion: '2.0.0',
    repository,
    cachePath: noReleasePath,
    now: () => now,
    request: async () => ({ statusCode: 404, headers: {}, body: '{}' })
  });
  noRelease.initialize();
  const missing = await noRelease.check({ force: true });
  assert(missing.status === 'no-release' && !missing.updateAvailable, '404 应显示暂未发布');

  mode = 'error';
  const offline = await service.check({ force: true });
  assert(offline.status === 'error' && offline.updateAvailable, '离线时应保留缓存的新版本提示并报告错误');

  const installerBytes = Buffer.from('Fengman Aerova installer test payload');
  const installerDigest = crypto.createHash('sha256').update(installerBytes).digest('hex');
  const downloadRelease = {
    ...release,
    assets: [{
      ...release.assets[0],
      size: installerBytes.length,
      digest: `sha256:${installerDigest}`
    }]
  };
  const downloadDir = path.join(tempDir, 'downloads');
  const stages = [];
  const progress = [];
  let downloadCalls = 0;
  const downloader = new UpdateService({
    appVersion: '2.0.0',
    repository,
    cachePath: path.join(tempDir, 'download-cache.json'),
    downloadDir,
    now: () => now,
    request: async () => ({ statusCode: 200, headers: {}, body: JSON.stringify(downloadRelease) }),
    probe: async () => ({ ok: true, status: 200 }),
    download: async (url, destination, options) => {
      downloadCalls += 1;
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, installerBytes);
      options.onProgress?.(installerBytes.length, installerBytes.length, {
        destination,
        url,
        received: installerBytes.length,
        total: installerBytes.length,
        resumed: false
      });
      return { bytes: installerBytes.length };
    }
  });
  downloader.initialize();
  await downloader.check({ force: true });
  const downloaded = await downloader.downloadInstaller({
    onStage: (event) => stages.push(event.status),
    onProgress: (event) => progress.push(event.progress),
    onSpeed: () => {}
  });
  assert(downloaded.ok && fs.existsSync(downloaded.path), '应下载更新安装包');
  assert(downloaded.sha256 === installerDigest && downloaded.size === installerBytes.length, '安装包校验信息错误');
  assert(downloaded.name === 'Fengman-Aerova-2.1.0-setup.exe', '更新安装包文件名错误');
  assert(stages.includes('downloading') && stages.includes('verifying') && stages.at(-1) === 'ready', '更新下载阶段不完整');
  assert(progress.includes(100), '更新下载进度应到达 100%');
  const reused = await downloader.downloadInstaller();
  assert(reused.ok && downloadCalls === 1, '已下载并通过校验的安装包应直接复用');
  fs.writeFileSync(downloaded.path, Buffer.alloc(installerBytes.length, 0x58));
  let tamperRejected = false;
  try {
    await downloader.verifyDownloadedInstaller();
  } catch {
    tamperRejected = true;
  }
  assert(tamperRejected && !fs.existsSync(downloaded.path), '被篡改的安装包必须被删除并拒绝安装');

  const unsignedRelease = {
    ...downloadRelease,
    assets: [{ ...downloadRelease.assets[0], digest: null }]
  };
  const unsigned = new UpdateService({
    appVersion: '2.0.0',
    repository,
    cachePath: path.join(tempDir, 'unsigned-cache.json'),
    downloadDir: path.join(tempDir, 'unsigned-downloads'),
    request: async () => ({ statusCode: 200, headers: {}, body: JSON.stringify(unsignedRelease) }),
    probe: async () => ({ ok: true, status: 200 })
  });
  unsigned.initialize();
  await unsigned.check({ force: true });
  let missingDigestRejected = false;
  try {
    await unsigned.downloadInstaller();
  } catch {
    missingDigestRejected = true;
  }
  assert(missingDigestRejected, '缺少 SHA-256 时应拒绝自动下载安装');

  let blockedDownloadCalls = 0;
  const blocked = new UpdateService({
    appVersion: '2.0.0',
    repository,
    cachePath: path.join(tempDir, 'blocked-cache.json'),
    downloadDir: path.join(tempDir, 'blocked-downloads'),
    request: async () => ({ statusCode: 200, headers: {}, body: JSON.stringify(downloadRelease) }),
    probe: async () => { throw new Error('connection refused'); },
    download: async () => {
      blockedDownloadCalls += 1;
    }
  });
  blocked.initialize();
  let connectionRejected = false;
  try {
    await blocked.downloadInstaller();
  } catch (error) {
    connectionRejected = /无法连接 GitHub 下载节点/.test(error.message);
  }
  assert(connectionRejected && blockedDownloadCalls === 0, 'GitHub 连接失败时必须阻止下载');

  fs.rmSync(tempDir, { recursive: true, force: true });
  console.log(JSON.stringify({
    ok: true,
    version: first.latestVersion,
    asset: first.asset.name,
    cacheRequests: requests.length,
    installerDownload: {
      name: downloaded.name,
      size: downloaded.size,
      sha256: downloaded.sha256,
      stages
    },
    checks: {
      versioning: 6,
      security: 5,
      updateFlow: 10,
      connectionPreflight: 1,
      downloadAndVerify: 6,
      persistence: 2
    }
  }, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
