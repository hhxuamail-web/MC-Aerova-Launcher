const fs = require('fs/promises');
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
  const root = path.join(process.cwd(), '.dev-data', 'parent-task-test');
  await fs.rm(root, { recursive: true, force: true });
  const tasks = new TaskManager(() => {});
  const minecraft = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await minecraft.initialize();
  minecraft.resolveProfile = async (mcVersion) => ({
    vanilla: { id: mcVersion },
    profile: { id: mcVersion },
    profileId: mcVersion,
    loaderVersion: null,
    settings
  });
  minecraft.installVersion = async ({ task }) => {
    tasks.update(task, { stage: '模拟游戏文件', progress: 100, detail: '模拟完成' }, true);
  };

  const parentTask = tasks.create('modpack', 'Sodium Plus 2.4.8');
  tasks.setProgressRange(parentTask, 2, 20);
  const instance = await minecraft.createInstance({
    name: 'Sodium Plus',
    mcVersion: '1.21.4',
    loader: 'vanilla',
    source: 'modrinth',
    parentTask
  });
  tasks.clearProgressRange(parentTask);
  const snapshots = tasks.list();
  const parentSnapshot = tasks.get(parentTask.id);
  const visibleBeforeReady = (await minecraft.listInstances()).some((item) => item.id === instance.id);
  if (snapshots.length !== 1) throw new Error(`父任务模式创建了额外任务：${snapshots.length}`);
  if (instance.taskId !== parentTask.id) throw new Error('实例未复用整合包父任务');
  if (parentSnapshot.status !== 'running' || parentSnapshot.progress !== 20) throw new Error('父任务被提前完成或进度不在游戏安装区间');
  if (visibleBeforeReady) throw new Error('安装中的实例提前出现在实例库');
  await fs.writeFile(path.join(root, 'instances', instance.folderName, '.aether-ready'), '{}');
  await fs.rm(path.join(root, 'instances', instance.folderName, '.aether-installing'), { force: true });
  const visibleAfterReady = (await minecraft.listInstances()).some((item) => item.id === instance.id);
  if (!visibleAfterReady) throw new Error('完成提交后实例没有进入实例库');

  console.log(JSON.stringify({
    ok: true,
    taskCount: snapshots.length,
    taskId: parentSnapshot.id,
    taskProgress: parentSnapshot.progress,
    taskStatus: parentSnapshot.status,
    instance: instance.name,
    visibleBeforeReady,
    visibleAfterReady
  }, null, 2));
  await fs.rm(root, { recursive: true, force: true });
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
