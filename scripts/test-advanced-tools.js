const fs = require('fs/promises');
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

async function main() {
  const root = path.join(process.cwd(), '.dev-data', 'advanced-tools-test');
  const instanceRoot = path.join(root, 'instances');
  const instanceId = 'Tool Test Instance';
  const instanceDir = path.join(instanceRoot, instanceId);
  await fs.rm(root, { recursive: true, force: true });
  await fs.mkdir(path.join(instanceDir, 'mods'), { recursive: true });
  await fs.mkdir(path.join(instanceDir, 'saves', 'World'), { recursive: true });
  await fs.writeFile(path.join(instanceDir, 'instance.json'), JSON.stringify({
    id: instanceId,
    name: 'Tool Test Instance',
    mcVersion: '1.20.1',
    loader: 'fabric',
    profileId: 'tool-test',
    createdAt: new Date().toISOString()
  }, null, 2));
  await fs.writeFile(path.join(instanceDir, 'mods', 'alpha.jar'), 'alpha-v1');
  await fs.writeFile(path.join(instanceDir, 'mods', 'beta.jar'), 'beta-v1');
  await fs.writeFile(path.join(instanceDir, 'saves', 'World', 'level.dat'), 'world-v1');

  const tasks = new TaskManager(() => {});
  const service = new MinecraftService({
    root,
    instanceRoot,
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await service.initialize();

  const safeBefore = await service.getSafeModeStatus(instanceId);
  if (safeBefore.disabled || safeBefore.activeMods !== 2) throw new Error('安全模式初始状态不正确');
  const safeDisabled = await service.disableInstanceMods(instanceId);
  if (!safeDisabled.disabled || safeDisabled.disabledMods !== 2) throw new Error('模组没有进入安全模式暂存');
  if ((await fs.readdir(path.join(instanceDir, 'mods'))).length !== 0) throw new Error('安全模式模组目录不是空的');
  const safeRestored = await service.restoreInstanceMods(instanceId);
  if (safeRestored.disabled || safeRestored.activeMods !== 2) throw new Error('安全模式模组没有恢复');
  const originalLaunch = service.launchInstance.bind(service);
  service.launchInstance = async (id, options = {}) => {
    await options.onExit?.(0, 0);
    return { pid: 4242, logPath: path.join(instanceDir, 'logs', 'launcher.log') };
  };
  const safeLaunch = await service.launchInstanceSafeMode(instanceId, {});
  const safeAutoRestored = await service.getSafeModeStatus(instanceId);
  service.launchInstance = originalLaunch;
  if (!safeLaunch.autoRestore || safeAutoRestored.disabled || safeAutoRestored.activeMods !== 2) {
    throw new Error('安全模式启动后的自动恢复失败');
  }

  const backup = await service.backupInstanceWorld(instanceId, 'World');
  await fs.writeFile(path.join(instanceDir, 'saves', 'World', 'level.dat'), 'world-v2');
  const backupList = await service.listWorldBackups(instanceId);
  if (!backupList.backups.some((item) => item.path === backup.path && item.worldFolder === 'World')) {
    throw new Error('世界快照没有出现在历史列表中');
  }
  const restoredWorld = await service.restoreInstanceWorldBackup(instanceId, backup.path);
  const worldData = await fs.readFile(path.join(instanceDir, 'saves', 'World', 'level.dat'), 'utf8');
  if (worldData !== 'world-v1' || !restoredWorld.preRestoreBackup) {
    throw new Error('世界快照回滚或回滚前保险备份失败');
  }

  const servers = await service.listMinecraftServers();
  if (servers.length !== 0) throw new Error('空服务器目录被错误识别');

  console.log(JSON.stringify({
    ok: true,
    safeMode: {
      activeMods: safeRestored.activeMods,
      disabled: safeRestored.disabled,
      autoRestored: !safeAutoRestored.disabled
    },
    worldVault: {
      backups: backupList.backups.length,
      restoredFolder: restoredWorld.worldFolder,
      preRestoreBackup: Boolean(restoredWorld.preRestoreBackup)
    },
    servers: servers.length
  }, null, 2));
  await fs.rm(root, { recursive: true, force: true });
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
