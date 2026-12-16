const fs = require('fs/promises');
const net = require('net');
const path = require('path');
const { MinecraftService } = require('../src/main/minecraft');
const { TaskManager } = require('../src/main/tasks');

const settings = {
  downloadSource: 'auto',
  customMirror: '',
  concurrency: 12,
  maxMemory: 4096,
  minMemory: 1024,
  playerName: 'Steve',
  javaPath: '',
  gameDirectory: ''
};

function listenForTest() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function closeServer(server) {
  await new Promise((resolve) => server.close(resolve));
}

async function main() {
  const root = path.join(process.cwd(), '.dev-data', 'server-manager-test');
  const serverRoot = path.join(root, 'servers');
  const folderName = 'Aether Manager Test';
  const serverDir = path.join(serverRoot, folderName);
  const worldDir = path.join(serverDir, 'world');
  await fs.rm(root, { recursive: true, force: true });
  await fs.mkdir(worldDir, { recursive: true });
  await fs.writeFile(path.join(serverDir, 'server.jar'), 'test-server-jar');
  await fs.writeFile(path.join(serverDir, 'eula.txt'), 'eula=true\n');
  await fs.writeFile(path.join(serverDir, 'whitelist.json'), '[]\n');
  await fs.writeFile(path.join(serverDir, '.aether-server.json'), JSON.stringify({
    name: 'Aether Manager Test Server',
    folderName,
    mcVersion: '1.20.1',
    memory: 2048,
    port: 25579,
    onlineMode: false,
    createdAt: new Date().toISOString()
  }, null, 2));
  await fs.writeFile(path.join(serverDir, 'server.properties'), [
    'server-port=25579',
    'motd=Original MOTD',
    'online-mode=false',
    'max-players=20',
    'difficulty=normal',
    'gamemode=survival',
    'level-name=world',
    'enable-command-block=true',
    ''
  ].join('\n'));
  await fs.writeFile(path.join(worldDir, 'level.dat'), 'world-v1');
  await fs.mkdir(path.join(worldDir, 'region'), { recursive: true });
  await fs.writeFile(path.join(worldDir, 'region', 'r.0.0.mca'), 'region-v1');

  const tasks = new TaskManager(() => {});
  const service = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await service.initialize();

  const initial = await service.getMinecraftServerDetails(folderName);
  if (initial.server.running || !initial.worldReady || initial.settings.onlineMode) {
    throw new Error('服务器初始状态读取错误');
  }
  if (initial.settings.enableCommandBlock !== true || initial.settings.maxPlayers !== 20) {
    throw new Error('服务器配置默认值读取错误');
  }

  const listener = await listenForTest();
  const activePort = listener.address().port;
  const saved = await service.saveMinecraftServerSettings(folderName, {
    motd: 'Managed by Aether',
    port: activePort,
    maxPlayers: 32,
    difficulty: 'hard',
    gamemode: 'adventure',
    viewDistance: 12,
    simulationDistance: 8,
    spawnProtection: 0,
    pvp: false,
    whiteList: true,
    enforceWhitelist: true,
    onlineMode: true,
    enableCommandBlock: false
  });
  if (!saved.saved || !saved.restartRequired || !saved.server.running) {
    throw new Error('运行中服务器配置保存状态不正确');
  }
  const savedProperties = await fs.readFile(path.join(serverDir, 'server.properties'), 'utf8');
  for (const expected of [
    `server-port=${activePort}`,
    'motd=Managed by Aether',
    'max-players=32',
    'difficulty=hard',
    'gamemode=adventure',
    'view-distance=12',
    'simulation-distance=8',
    'spawn-protection=0',
    'pvp=false',
    'white-list=true',
    'enforce-whitelist=true',
    'online-mode=true',
    'enable-command-block=false',
    'level-name=world'
  ]) {
    if (!savedProperties.includes(expected)) throw new Error('服务器配置没有正确保存：' + expected);
  }
  const portChangedWhileRunning = await service.saveMinecraftServerSettings(folderName, { port: 25579 });
  if (!portChangedWhileRunning.restartRequired || !portChangedWhileRunning.server.running) {
    throw new Error('运行中修改端口后没有继续识别原监听端口');
  }
  let blockedBackup = false;
  try {
    await service.backupMinecraftServer(folderName);
  } catch (error) {
    blockedBackup = /正在运行/.test(error.message);
  }
  if (!blockedBackup) throw new Error('运行中的服务器没有阻止备份');

  await closeServer(listener);
  const backup = await service.backupMinecraftServer(folderName);
  await fs.writeFile(path.join(worldDir, 'level.dat'), 'world-v2');
  await fs.writeFile(path.join(serverDir, 'whitelist.json'), '["Changed"]\n');
  await fs.writeFile(path.join(serverDir, 'server.properties'), 'server-port=25579\nmotd=Changed\ngamemode=creative\n');
  const listed = await service.listMinecraftServerBackups(folderName);
  if (!listed.backups.some((item) => item.path === backup.path && item.worldName === 'world')) {
    throw new Error('服务器备份没有出现在列表中');
  }
  let rejectedOutside = false;
  try {
    await service.restoreMinecraftServerBackup(folderName, path.join(serverDir, 'server.jar'));
  } catch (error) {
    rejectedOutside = /不在允许/.test(error.message);
  }
  if (!rejectedOutside) throw new Error('服务器回滚没有阻止备份目录外的文件');

  const restored = await service.restoreMinecraftServerBackup(folderName, backup.path);
  const worldAfter = await fs.readFile(path.join(worldDir, 'level.dat'), 'utf8');
  const regionAfter = await fs.readFile(path.join(worldDir, 'region', 'r.0.0.mca'), 'utf8');
  const propertiesAfter = await fs.readFile(path.join(serverDir, 'server.properties'), 'utf8');
  const whitelistAfter = await fs.readFile(path.join(serverDir, 'whitelist.json'), 'utf8');
  if (worldAfter !== 'world-v1' || regionAfter !== 'region-v1') {
    throw new Error('服务器世界回滚内容不正确');
  }
  if (!propertiesAfter.includes('motd=Managed by Aether')
    || !propertiesAfter.includes('gamemode=adventure')
    || whitelistAfter !== '[]\n') {
    throw new Error('服务器配置文件没有随备份恢复');
  }
  if (!restored.preRestoreBackup || restored.worldName !== 'world') {
    throw new Error('服务器回滚前没有自动创建保险备份');
  }
  await service.deleteMinecraftServerBackup(folderName, backup.path);
  const afterDelete = await service.listMinecraftServerBackups(folderName);
  if (afterDelete.backups.some((item) => item.path === backup.path)) {
    throw new Error('服务器备份删除失败');
  }

  console.log(JSON.stringify({
    ok: true,
    settings: {
      port: activePort,
      maxPlayers: saved.settings.maxPlayers,
      runningSave: saved.restartRequired,
      trackedAfterPortChange: portChangedWhileRunning.restartRequired
    },
    backup: {
      size: backup.size,
      restoredWorld: restored.worldName,
      restoredFiles: restored.restoredFiles,
      preRestoreBackup: Boolean(restored.preRestoreBackup)
    }
  }, null, 2));
  await fs.rm(root, { recursive: true, force: true });
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
