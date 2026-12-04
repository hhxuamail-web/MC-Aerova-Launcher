const fs = require('fs/promises');
const path = require('path');
const { downloadFile, fetchJson } = require('../src/main/download');

async function benchmark(label, url, destination, expected) {
  await fs.rm(destination, { force: true });
  await fs.rm(`${destination}.part`, { force: true });
  const startedAt = Date.now();
  const speeds = [];
  const retries = [];
  await downloadFile(url, destination, {
    expectedSize: expected.size,
    expectedSha1: expected.sha1,
    retries: 4,
    minSpeed: 64 * 1024,
    onSpeed: ({ speed }) => speeds.push(Number(speed) || 0),
    onRetry: (info) => retries.push({
      attempt: info.attempt,
      waitMs: info.waitMs,
      rateLimited: info.rateLimited,
      error: info.error?.message || ''
    })
  });
  const stat = await fs.stat(destination);
  const seconds = Math.max(0.1, (Date.now() - startedAt) / 1000);
  return {
    label,
    url,
    bytes: stat.size,
    seconds: Number(seconds.toFixed(2)),
    averageMBps: Number((stat.size / 1024 / 1024 / seconds).toFixed(2)),
    peakMBps: Number((Math.max(0, ...speeds) / 1024 / 1024).toFixed(2)),
    retries
  };
}

async function main() {
  const versionId = process.argv[2] || '1.20.1';
  const manifest = await fetchJson('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json', {
    fallbackUrl: 'https://bmclapi2.bangbang93.com/mc/game/version_manifest_v2.json'
  });
  const version = manifest.versions.find((item) => item.id === versionId);
  if (!version) throw new Error(`Version not found: ${versionId}`);
  const metadata = await fetchJson(version.url);
  const client = metadata.downloads?.client;
  if (!client?.url) throw new Error(`Client download missing: ${versionId}`);
  const officialUrl = client.url;
  const bmclUrl = officialUrl.replace(
    /^https:\/\/(?:piston-data|piston-meta|launchermeta|launcher)\.mojang\.com/,
    'https://bmclapi2.bangbang93.com'
  );
  const directory = path.join(process.cwd(), '.dev-data', 'download-source-benchmark');
  await fs.rm(directory, { recursive: true, force: true });
  await fs.mkdir(directory, { recursive: true });
  const expected = { size: client.size, sha1: client.sha1 };

  const official = await benchmark('Mojang 官方', officialUrl, path.join(directory, 'official.jar'), expected);
  const bmcl = await benchmark('BMCLAPI', bmclUrl, path.join(directory, 'bmclapi.jar'), expected);
  console.log(JSON.stringify({ versionId, official, bmcl }, null, 2));
  await fs.rm(directory, { recursive: true, force: true });
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
