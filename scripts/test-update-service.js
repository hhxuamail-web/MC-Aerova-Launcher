const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  UpdateService,
  compareVersions,
  isAllowedReleaseUrl
} = require('../src/main/update-service');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  const repository = 'hhxuamail-web/MC-Aether-Launcher';
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-update-test-'));
  const cachePath = path.join(tempDir, 'update-cache.json');
  let now = 1_800_000_000_000;
  const requests = [];
  const release = {
    tag_name: 'v2.1.0',
    name: 'Aether Launcher 2.1.0',
    body: '## 更新内容\n- 新功能\n- 稳定性修复',
    html_url: `https://github.com/${repository}/releases/tag/v2.1.0`,
    published_at: '2026-12-20T10:00:00Z',
    prerelease: false,
    assets: [
      {
        name: 'Aether-Launcher-2.1.0-setup.exe',
        browser_download_url: `https://github.com/${repository}/releases/download/v2.1.0/Aether-Launcher-2.1.0-setup.exe`,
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
  assert(isAllowedReleaseUrl(release.html_url, repository), '应允许当前仓库的 Release 页面');
  assert(!isAllowedReleaseUrl('https://github.com/other/repo/releases/tag/v9', repository), '应拒绝其他仓库链接');
  assert(!isAllowedReleaseUrl('http://github.com/' + repository + '/releases/tag/v2.1.0', repository), '应拒绝非 HTTPS 链接');

  const first = await service.check({ force: true });
  assert(first.status === 'available' && first.updateAvailable, '应检测到新版本');
  assert(first.latestVersion === '2.1.0', '最新版本号错误');
  assert(first.asset?.sha256 === 'abcdef0123456789', '应解析 GitHub 附件 SHA-256');
  assert(first.asset?.url === release.assets[0].browser_download_url, '下载地址错误');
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

  fs.rmSync(tempDir, { recursive: true, force: true });
  console.log(JSON.stringify({
    ok: true,
    version: first.latestVersion,
    asset: first.asset.name,
    cacheRequests: requests.length,
    checks: {
      versioning: 3,
      security: 3,
      updateFlow: 8,
      persistence: 2
    }
  }, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
