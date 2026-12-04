const path = require('path');
const { MinecraftService } = require('../src/main/minecraft');
const { TaskManager } = require('../src/main/tasks');

const settings = {
  downloadSource: 'bmclapi',
  customMirror: '',
  concurrency: 16,
  maxMemory: 4096,
  minMemory: 1024,
  playerName: 'Steve',
  javaPath: '',
  gameDirectory: ''
};

async function main() {
  const root = path.join(process.cwd(), '.dev-data', 'game');
  const minecraft = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks: new TaskManager(() => {}),
    send: () => {}
  });
  const instance = (await minecraft.listInstances()).find((item) => item.loader === 'fabric');
  if (!instance) throw new Error('需要 Fabric 测试实例');

  const firstStarted = Date.now();
  const first = await minecraft.buildLaunchCommand(instance);
  const firstMs = Date.now() - firstStarted;
  const secondStarted = Date.now();
  const second = await minecraft.buildLaunchCommand(instance);
  const secondMs = Date.now() - secondStarted;
  if (!first.nativesPersistent || !second.nativesPersistent) throw new Error('Natives 未使用持久缓存');
  if (first.nativesDir !== second.nativesDir) throw new Error('Natives 缓存键不稳定');

  console.log(JSON.stringify({
    ok: true,
    instance: instance.name,
    firstMs,
    secondMs,
    nativesReused: first.nativesDir === second.nativesDir,
    nativesDir: first.nativesDir
  }, null, 2));
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
