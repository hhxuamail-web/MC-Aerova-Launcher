const fs = require('fs/promises');
const path = require('path');
const { fetchJson, downloadFile } = require('../src/main/download');
const { resolveDownloadUrl, resolveDownloadUrls } = require('../src/main/mirror');

async function main() {
  const settings = { downloadSource: 'bmclapi' };
  const manifest = await fetchJson('https://bmclapi2.bangbang93.com/mc/game/version_manifest_v2.json', {
    fallbackUrl: 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
  });
  const versions = ['26.3', manifest.latest.snapshot].filter(Boolean);
  let result = null;
  for (const id of versions) {
    const descriptor = manifest.versions.find((version) => version.id === id);
    if (!descriptor) continue;
    const metadata = await fetchJson(resolveDownloadUrl(descriptor.url, settings), { fallbackUrl: descriptor.url });
    const client = metadata.downloads?.client;
    if (client?.size >= 8 * 1024 * 1024) {
      const directory = path.join(process.cwd(), '.dev-data', 'bmcl-segmented-test');
      await fs.rm(directory, { recursive: true, force: true });
      await fs.mkdir(directory, { recursive: true });
      const target = path.join(directory, `${id}.jar`);
      const startedAt = Date.now();
      const sources = resolveDownloadUrls(client.url, settings);
      const speeds = [];
      const retries = [];
      const usedSources = [];
      const download = await downloadFile(sources[0], target, {
        fallbackUrls: sources.slice(1),
        expectedSize: client.size,
        expectedSha1: client.sha1,
        minSpeed: 96 * 1024,
        onSpeed: ({ speed }) => speeds.push(speed),
        onRetry: (info) => retries.push({
          attempt: info.attempt,
          fallback: info.fallback,
          rateLimited: info.rateLimited,
          waitMs: info.waitMs,
          error: info.error?.message || ''
        }),
        onSource: (info) => usedSources.push(info)
      });
      const stat = await fs.stat(target);
      const seconds = Math.max(0.1, (Date.now() - startedAt) / 1000);
      result = {
        id,
        bytes: stat.size,
        seconds: Number(seconds.toFixed(2)),
        averageMBps: Number((stat.size / 1024 / 1024 / seconds).toFixed(2)),
        peakMBps: Number((Math.max(0, ...speeds) / 1024 / 1024).toFixed(2)),
        segmented: Boolean(download.segmented),
        retries,
        sources: usedSources.slice(-8)
      };
      await fs.rm(directory, { recursive: true, force: true });
      break;
    }
  }
  if (!result) throw new Error('没有找到可测试的大客户端文件');
  console.log(JSON.stringify({ ok: true, ...result }, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
