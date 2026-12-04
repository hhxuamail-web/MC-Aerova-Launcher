const fs = require('fs/promises');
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
  const version = process.argv[2] || '1.20.1';
  const root = path.join(process.cwd(), '.dev-data', 'server-builder-test');
  await fs.rm(root, { recursive: true, force: true });
  const tasks = new TaskManager(() => {});
  const service = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await service.initialize();
  const startedAt = Date.now();
  const server = await service.createMinecraftServer({
    mcVersion: version,
    name: 'Aether Server Test',
    memory: 2048,
    port: 25577,
    onlineMode: false,
    acceptEula: true
  });
  const listed = await service.listMinecraftServers();
  const eula = await fs.readFile(path.join(server.path, 'eula.txt'), 'utf8');
  const script = await fs.readFile(path.join(server.path, 'start.bat'), 'utf8');
  if (!eula.includes('eula=true')) throw new Error('eula.txt 未正确生成');
  if (!script.includes('server.jar nogui')) throw new Error('start.bat 未正确生成');
  const propertiesBefore = await fs.readFile(path.join(server.path, 'server.properties'), 'utf8');
  if (!propertiesBefore.includes('online-mode=false')) throw new Error('离线验证设置未写入服务器属性');
  if (!listed.some((item) => item.folderName === server.folderName && item.ready)) {
    throw new Error('服务器没有出现在服务器列表');
  }
  const switched = await service.setMinecraftServerOnlineMode(server.folderName, true);
  const propertiesAfter = await fs.readFile(path.join(server.path, 'server.properties'), 'utf8');
  if (!switched.onlineMode || !propertiesAfter.includes('online-mode=true')) {
    throw new Error('服务器正版验证切换失败');
  }
  console.log(JSON.stringify({
    ok: true,
    durationSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(2)),
    version,
    server: {
      name: server.name,
      folderName: server.folderName,
      jarBytes: server.jarBytes,
      port: server.port,
      javaPath: server.javaPath,
      onlineModeSwitched: switched.onlineMode
    }
  }, null, 2));
  await fs.rm(root, { recursive: true, force: true });
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
