const fs = require('fs/promises');
const path = require('path');
const { MinecraftService } = require('../src/main/minecraft');
const { TaskManager } = require('../src/main/tasks');

const settings = {
  downloadSource: 'auto',
  customMirror: '',
  concurrency: 16,
  maxMemory: 2048,
  minMemory: 1024,
  playerName: 'Steve',
  javaPath: '',
  gameDirectory: ''
};

async function main() {
  const root = path.join(process.cwd(), '.dev-data', 'rebuilt-download-test');
  await fs.rm(root, { recursive: true, force: true });
  const events = [];
  const tasks = new TaskManager((_channel, task) => events.push({ ...task }));
  const service = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await service.initialize();

  const startedAt = Date.now();
  const instance = await service.createInstance({
    name: 'Rebuilt Download Test',
    mcVersion: 'a1.2.6',
    loader: 'vanilla',
    memory: 2048
  });
  const taskEvents = events.filter((event) => event.id === instance.taskId);
  const completed = taskEvents.find((event) => event.status === 'success');
  if (!completed) throw new Error('重新实现的下载流程没有成功完成');
  if (completed.progress !== 100) throw new Error(`完成进度不是 100：${completed.progress}`);
  if (!(completed.totalFiles > 0) || completed.processedFiles !== completed.totalFiles) {
    throw new Error(`文件清单未全部处理：${completed.processedFiles}/${completed.totalFiles}`);
  }
  const stages = [...new Set(taskEvents.map((event) => event.stage).filter(Boolean))];
  if (!stages.includes('校验本地缓存') || !stages.includes('最终完整性校验')) {
    throw new Error(`下载阶段不完整：${stages.join(' / ')}`);
  }
  if (!(await service.listInstances()).some((item) => item.id === instance.id)) {
    throw new Error('下载完成后实例没有进入实例库');
  }

  console.log(JSON.stringify({
    ok: true,
    durationSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(2)),
    instance: {
      id: instance.id,
      folderName: instance.folderName,
      mcVersion: instance.mcVersion
    },
    task: {
      progress: completed.progress,
      totalFiles: completed.totalFiles,
      processedFiles: completed.processedFiles,
      networkBytes: completed.networkBytes,
      cachedBytes: completed.cachedBytes,
      totalBytes: completed.totalBytes
    },
    stages
  }, null, 2));
  await fs.rm(root, { recursive: true, force: true });
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
