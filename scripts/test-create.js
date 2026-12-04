const path = require('path');
const { MinecraftService } = require('../src/main/minecraft');
const { TaskManager } = require('../src/main/tasks');

async function main() {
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
  const root = path.join(process.cwd(), '.dev-data', 'game');
  const tasks = new TaskManager((channel, task) => {
    if (task.progress % 10 === 0 || task.status !== 'running') {
      console.log(`[${task.status}] ${task.progress}% ${task.stage} ${task.detail || ''}`);
    }
  });
  const service = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await service.initialize();
  const started = Date.now();
  const instance = await service.createInstance({
    name: 'Minecraft 1.21.4',
    mcVersion: '1.21.4',
    loader: 'vanilla',
    memory: 4096,
    color: '#b7f35b'
  });
  const command = await service.buildLaunchCommand(instance);
  console.log(JSON.stringify({
    ok: true,
    id: instance.id,
    profileId: instance.profileId,
    seconds: Math.round((Date.now() - started) / 1000),
    java: command.java,
    argumentCount: command.args.length,
    mainClassIndex: command.args.indexOf('net.minecraft.client.main.Main')
  }, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
