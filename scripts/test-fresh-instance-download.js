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
  const root = path.join(process.cwd(), '.dev-data', 'concurrent-download-test');
  const taskEvents = [];
  const tasks = new TaskManager((_channel, task) => taskEvents.push({ ...task }));
  const minecraft = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await minecraft.initialize();
  const existing = (await minecraft.listInstances()).find((item) => item.mcVersion === 'a1.2.6' && item.loader === 'vanilla');
  if (!existing) throw new Error('先运行并发下载测试以准备 a1.2.6 基础文件');

  const beforeCount = (await minecraft.listInstances()).length;
  const startedAt = Date.now();
  const promise = minecraft.createInstance({
    name: `SharedCacheTest-${startedAt.toString(36)}`,
    mcVersion: 'a1.2.6',
    loader: 'vanilla',
    memory: 2048
  });
  await new Promise((resolve) => setTimeout(resolve, 250));
  const duringCount = (await minecraft.listInstances()).length;
  if (duringCount !== beforeCount) throw new Error('下载中的实例提前出现在实例库');

  const instance = await promise;
  const taskId = instance.taskId;
  const samples = taskEvents.filter((task) => task.id === taskId);
  const completed = samples.find((task) => task.status === 'success');
  if (!completed) throw new Error('新实例下载任务未完成');
  if (!(completed.cachedBytes > 0)) throw new Error('新实例没有复用已校验的共享缓存');
  if ((completed.networkBytes || 0) + (completed.cachedBytes || 0) <= 0) {
    throw new Error('新实例没有统计任何游戏文件');
  }
  if (completed.maxProgress && completed.maxProgress < 100) throw new Error('下载进度未完成');

  const visibleAfter = (await minecraft.listInstances()).some((item) => item.id === instance.id);
  if (!visibleAfter) throw new Error('下载完成后实例没有出现在实例库');

  console.log(JSON.stringify({
    ok: true,
    durationSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(2)),
    beforeCount,
    duringCount,
    afterCount: (await minecraft.listInstances()).length,
    task: {
      networkBytes: completed.networkBytes,
      cachedBytes: completed.cachedBytes,
      totalBytes: completed.totalBytes,
      progress: completed.progress,
      source: completed.sourceLabel
    },
    samples: samples.length
  }, null, 2));

  await fs.rm(path.join(root, 'instances', instance.folderName), { recursive: true, force: true });
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
