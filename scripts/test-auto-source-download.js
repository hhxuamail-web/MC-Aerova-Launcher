const fs = require('fs/promises');
const path = require('path');
const { downloadFile, fetchJson } = require('../src/main/download');
const {
  ensureDownloadSourceOrder,
  currentSourceOrder,
  resolveDownloadUrls,
  sourceLabelForUrl
} = require('../src/main/mirror');

async function main() {
  const versionId = process.argv[2] || '1.20.1';
  const settings = { downloadSource: 'auto' };
  await ensureDownloadSourceOrder(settings, { force: true });
  const manifest = await fetchJson('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json');
  const version = manifest.versions.find((item) => item.id === versionId);
  if (!version) throw new Error(`Version not found: ${versionId}`);
  const metadata = await fetchJson(version.url);
  const client = metadata.downloads?.client;
  if (!client?.url) throw new Error(`Client download missing: ${versionId}`);

  const directory = path.join(process.cwd(), '.dev-data', 'auto-source-download-test');
  await fs.rm(directory, { recursive: true, force: true });
  await fs.mkdir(directory, { recursive: true });
  const target = path.join(directory, `${versionId}.jar`);
  const candidates = resolveDownloadUrls(client.url, settings);
  const startedAt = Date.now();
  const sources = [];
  const speeds = [];
  const result = await downloadFile(candidates[0], target, {
    fallbackUrls: candidates.slice(1),
    expectedSize: client.size,
    expectedSha1: client.sha1,
    retries: 6,
    onSource: (info) => sources.push({
      url: info.url,
      label: sourceLabelForUrl(info.url),
      status: info.status,
      resumed: info.resumed
    }),
    onSpeed: ({ speed }) => speeds.push(Number(speed) || 0)
  });
  const stat = await fs.stat(target);
  const seconds = Math.max(0.1, (Date.now() - startedAt) / 1000);
  console.log(JSON.stringify({
    ok: stat.size === client.size,
    versionId,
    resolvedOrder: currentSourceOrder(settings, 'vanilla'),
    candidates,
    sources,
    bytes: stat.size,
    seconds: Number(seconds.toFixed(2)),
    averageMBps: Number((stat.size / 1024 / 1024 / seconds).toFixed(2)),
    peakMBps: Number((Math.max(0, ...speeds) / 1024 / 1024).toFixed(2)),
    result
  }, null, 2));
  await fs.rm(directory, { recursive: true, force: true });
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
