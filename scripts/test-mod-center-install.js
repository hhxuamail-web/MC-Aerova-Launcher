const fs = require('fs/promises');
const path = require('path');
const { MinecraftService } = require('../src/main/minecraft');
const { ModrinthService } = require('../src/main/modrinth');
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
  const taskEvents = [];
  const tasks = new TaskManager((_channel, task) => {
    if (task.status !== 'running' || task.currentFile || task.stage === '下载前置依赖') {
      taskEvents.push({
        title: task.title,
        stage: task.stage,
        status: task.status,
        currentFile: task.currentFile,
        progress: task.progress
      });
    }
  });
  const minecraft = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await minecraft.initialize();
  const modrinth = new ModrinthService({ minecraft, tasks });
  const instance = (await minecraft.listInstances()).find((item) => item.loader === 'fabric' && item.mcVersion === '1.21.4');
  if (!instance) throw new Error('需要测试用 Fabric 1.21.4 实例');

  const modsDir = path.join(root, 'instances', instance.folderName, 'mods');
  const before = new Set((await fs.readdir(modsDir).catch(() => [])).map((name) => name.toLowerCase()));
  const details = await modrinth.getModDetails({ projectId: 'YL57xq9U', gameVersion: instance.mcVersion, loader: instance.loader });
  const version = details.versions?.[0];
  if (!version) throw new Error('Iris Shaders 没有兼容版本');

  const result = await modrinth.installMod({
    instanceId: instance.id,
    projectId: 'YL57xq9U',
    versionId: version.id
  });
  const after = (await fs.readdir(modsDir)).map((name) => name.toLowerCase());
  const created = after.filter((name) => !before.has(name));
  if (result.installed?.length < 2) throw new Error('模组与必需前置没有全部安装');
  if (!created.length) throw new Error('安装后没有生成模组文件');
  if (!taskEvents.some((event) => event.currentFile)) throw new Error('任务没有报告当前模组文件');

  console.log(JSON.stringify({
    ok: true,
    instance: instance.name,
    installed: result.installed,
    createdFiles: created,
    taskEvents: taskEvents.slice(0, 12)
  }, null, 2));

  for (const name of created) {
    const target = path.resolve(modsDir, name);
    if (!target.startsWith(path.resolve(modsDir) + path.sep)) throw new Error('测试清理路径无效');
    await fs.rm(target, { force: true });
  }
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
