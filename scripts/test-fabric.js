const path = require('path');
const { MinecraftService } = require('../src/main/minecraft');
const { TaskManager } = require('../src/main/tasks');

async function main() {
  const settings = {
    downloadSource: 'bmclapi', customMirror: '', concurrency: 16, maxMemory: 4096,
    minMemory: 1024, playerName: 'Steve', javaPath: '', gameDirectory: ''
  };
  const root = path.join(process.cwd(), '.dev-data', 'game');
  const service = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks: new TaskManager((_channel, task) => {
      if (task.status !== 'running' || task.progress % 20 === 0) console.log(`[${task.status}] ${task.progress}% ${task.stage}`);
    }),
    send: () => {}
  });
  await service.initialize();
  const existing = (await service.listInstances()).find((item) => item.loader === 'fabric' && item.mcVersion === '1.21.4');
  const instance = existing || await service.createInstance({
    name: 'Fabric 1.21.4', mcVersion: '1.21.4', loader: 'fabric', memory: 4096, color: '#9d8cff'
  });
  const command = await service.buildLaunchCommand(instance);
  console.log(JSON.stringify({
    ok: true, id: instance.id, profileId: instance.profileId,
    loaderVersion: instance.loaderVersion, args: command.args.length,
    mainClass: command.args[command.args.indexOf('net.fabricmc.loader.impl.launch.knot.KnotClient')]
  }, null, 2));
  setTimeout(() => process.exit(0), 300);
}

main().catch((error) => { console.error(error.stack || error); process.exit(1); });
