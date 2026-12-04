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
  const root = path.join(process.cwd(), '.dev-data', 'concurrent-download-test');
  const taskSamples = new Map();
  const tasks = new TaskManager((_channel, task) => {
    const samples = taskSamples.get(task.id) || [];
    samples.push({
      progress: task.progress,
      stage: task.stage,
      status: task.status,
      currentFile: task.currentFile,
      sourceLabel: task.currentSourceLabel
    });
    taskSamples.set(task.id, samples.slice(-200));
  });
  const service = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await service.initialize();

  const requests = [
    { name: 'Minecraft a1.2.6', mcVersion: 'a1.2.6', loader: 'vanilla', memory: 2048 },
    { name: 'Minecraft b1.7.3', mcVersion: 'b1.7.3', loader: 'vanilla', memory: 2048 }
  ];
  const startedAt = Date.now();
  const existing = await service.listInstances();
  const results = await Promise.all(requests.map((request) => {
    const instance = existing.find((item) => item.mcVersion === request.mcVersion && item.loader === 'vanilla');
    return instance || service.createInstance(request);
  }));
  const durationSeconds = Math.round((Date.now() - startedAt) / 1000);
  const report = [];
  for (const instance of results) {
    const samples = taskSamples.get(instance.taskId) || [];
    const command = await service.buildLaunchCommand(instance);
    report.push({
      id: instance.id,
      folderName: instance.folderName,
      taskId: instance.taskId,
      maxProgress: Math.max(0, ...samples.map((sample) => Number(sample.progress) || 0)),
      hasCurrentFile: samples.some((sample) => Boolean(sample.currentFile)),
      hasSource: samples.some((sample) => Boolean(sample.sourceLabel)),
      stages: [...new Set(samples.map((sample) => sample.stage).filter(Boolean))],
      completed: samples.length ? samples.some((sample) => sample.status === 'success') : true,
      reused: !instance.taskId,
      java: command.java,
      argumentCount: command.args.length
    });
  }
  for (const item of report) {
    if (item.folderName !== item.id) throw new Error(`${item.id} 的文件夹名称与实例 ID 不一致`);
    if (!item.reused && (item.maxProgress < 90 || !item.completed)) throw new Error(`${item.id} 的进度或完成事件不完整`);
    if (!item.reused && !item.hasCurrentFile) throw new Error(`${item.id} 未报告当前下载文件`);
  }
  console.log(JSON.stringify({ ok: true, durationSeconds, report }, null, 2));
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
