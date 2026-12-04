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
  const instances = await minecraft.listInstances();
  if (!instances.length) throw new Error('没有测试实例');
  const results = [];
  for (const instance of instances) {
    const prepared = await minecraft.prepareInstanceJava(instance.id);
    if (!prepared.javaPath || !prepared.major) throw new Error(`${instance.name} 未找到 Java`);
    results.push({ instance: instance.name, required: prepared.requiredMajor, actual: prepared.major, path: prepared.javaPath });
  }
  console.log(JSON.stringify({ ok: true, results }, null, 2));
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
