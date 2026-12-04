const path = require('path');
const { MinecraftService } = require('../src/main/minecraft');
const { TaskManager } = require('../src/main/tasks');

const settings = {
  downloadSource: 'auto',
  customMirror: '',
  concurrency: 16,
  maxMemory: 4096,
  minMemory: 1024,
  playerName: 'Steve',
  javaPath: '',
  gameDirectory: ''
};

async function main() {
  const root = path.join(process.cwd(), '.dev-data', 'catalog-test');
  const service = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks: new TaskManager(() => {}),
    send: () => {}
  });
  await service.initialize();

  const catalog = await service.getVersionCatalog(true);
  const expectedTypes = ['release', 'snapshot', 'old_beta', 'old_alpha'];
  const representativeIds = ['1.21.4', '1.13', 'b1.7.3', 'a1.2.6'];
  const representativeVersions = representativeIds.map((id) => {
    const version = catalog.versions.find((item) => item.id === id);
    if (!version) throw new Error(`版本目录缺少代表版本 ${id}`);
    return version;
  });
  const details = [];
  for (const version of representativeVersions) {
    const info = await service.getVersionDownloadInfo(version.id);
    if (!info.javaMajor || !info.clientBytes || !info.assetBytes || !info.estimatedBytes) {
      throw new Error(`${version.id} 的下载详情不完整`);
    }
    details.push({
      id: info.id,
      type: info.type,
      javaMajor: info.javaMajor,
      clientBytes: info.clientBytes,
      assetBytes: info.assetBytes,
      estimatedBytes: info.estimatedBytes
    });
  }

  const counts = catalog.counts || {};
  const countTotal = expectedTypes.reduce((sum, type) => sum + Number(counts[type] || 0), 0);
  if (countTotal !== catalog.versions.length) {
    throw new Error(`版本分类总数不一致：${countTotal}/${catalog.versions.length}`);
  }
  console.log(JSON.stringify({
    ok: true,
    latest: catalog.latest,
    counts,
    representative: details
  }, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
