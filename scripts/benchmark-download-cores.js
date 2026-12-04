const fs = require('fs/promises');
const path = require('path');
const current = require('../src/main/download');
const old = require('../.dev-data/old-2.6.0-source/src/main/download');
const { resolveDownloadUrls } = require('../src/main/mirror');

async function timedDownload(downloader, url, destination, expected, onEvent) {
  await fs.rm(destination, { force: true });
  await fs.rm(`${destination}.part`, { force: true });
  const startedAt = Date.now();
  const speeds = [];
  const result = await downloader.downloadFile(url, destination, {
    fallbackUrl: expected.officialUrl,
    expectedSize: expected.size,
    expectedSha1: expected.sha1,
    retries: 4,
    onRetry: (info) => onEvent?.({
      type: 'retry',
      attempt: info.attempt,
      fallback: info.fallback,
      error: info.error?.message || ''
    }),
    onSpeed: (info) => speeds.push(Number(info.speed) || 0)
  });
  const stat = await fs.stat(destination);
  const seconds = Math.max(0.1, (Date.now() - startedAt) / 1000);
  return {
    bytes: stat.size,
    seconds: Number(seconds.toFixed(2)),
    averageMBps: Number((stat.size / 1024 / 1024 / seconds).toFixed(2)),
    peakMBps: Number((Math.max(0, ...speeds) / 1024 / 1024).toFixed(2)),
    result
  };
}

async function main() {
  const versionId = process.argv[2] || '1.20.1';
  const settings = { downloadSource: 'bmclapi' };
  const manifest = await current.fetchJson('https://bmclapi2.bangbang93.com/mc/game/version_manifest_v2.json');
  const version = manifest.versions.find((item) => item.id === versionId);
  if (!version) throw new Error(`Version not found: ${versionId}`);
  const metadataUrl = resolveDownloadUrls(version.url, settings)[0];
  const metadata = await current.fetchJson(metadataUrl, { fallbackUrl: version.url });
  const client = metadata.downloads?.client;
  if (!client?.url) throw new Error(`Client download missing: ${versionId}`);
  const url = resolveDownloadUrls(client.url, settings)[0];
  const directory = path.join(process.cwd(), '.dev-data', 'download-core-benchmark');
  await fs.rm(directory, { recursive: true, force: true });
  await fs.mkdir(directory, { recursive: true });

  const events = { old: [], current: [] };
  const expected = {
    officialUrl: client.url,
    size: client.size,
    sha1: client.sha1
  };
  const oldResult = await timedDownload(old, url, path.join(directory, 'old.jar'), expected, (event) => events.old.push(event));
  const currentResult = await timedDownload(current, url, path.join(directory, 'current.jar'), expected, (event) => events.current.push(event));

  console.log(JSON.stringify({
    versionId,
    url,
    old: { ...oldResult, retryEvents: events.old },
    current: { ...currentResult, retryEvents: events.current }
  }, null, 2));
  await fs.rm(directory, { recursive: true, force: true });
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
