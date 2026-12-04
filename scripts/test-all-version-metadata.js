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
  const root = path.join(process.cwd(), '.dev-data', 'all-version-metadata-test');
  const service = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks: new TaskManager(() => {}),
    send: () => {}
  });
  await service.initialize();
  const catalog = await service.getVersionCatalog(true);
  const requested = new Set(process.argv.slice(2));
  const versions = requested.size
    ? catalog.versions.filter((version) => requested.has(version.id))
    : catalog.versions;
  const failures = [];
  const typeResults = {};
  let cursor = 0;
  const startedAt = Date.now();

  await Promise.all(Array.from({ length: 12 }, async () => {
    while (cursor < versions.length) {
      const version = versions[cursor++];
      try {
        const info = await service.getVersionDownloadInfo(version.id);
        if (!info.id || !info.type || !info.clientBytes || !info.javaMajor) {
          throw new Error('缺少客户端、版本类型或 Java 元数据');
        }
        const result = typeResults[version.type] || { checked: 0, failed: 0 };
        result.checked += 1;
        typeResults[version.type] = result;
      } catch (error) {
        const result = typeResults[version.type] || { checked: 0, failed: 0 };
        result.failed += 1;
        typeResults[version.type] = result;
        failures.push({ id: version.id, type: version.type, error: error.message });
      }
    }
  }));

  const report = {
    ok: failures.length === 0,
    total: versions.length,
    checked: Object.values(typeResults).reduce((sum, item) => sum + item.checked, 0),
    failed: failures.length,
    durationSeconds: Math.round((Date.now() - startedAt) / 1000),
    typeResults,
    firstFailures: failures.slice(0, 20)
  };
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
