const { TaskManager } = require('../src/main/tasks');

const events = [];
const tasks = new TaskManager((channel, task) => events.push({ channel, task }));
const task = tasks.create('install', 'Minecraft 1.13');
task._accountBytes = () => {};
tasks.update(task, { stage: '下载游戏本体', progress: 10, bytes: 100, totalBytes: 1000 }, true);
tasks.update(task, { stage: '下载运行库', progress: 55, bytes: 550, totalBytes: 1000 }, true);
tasks.complete(task, '实例已准备就绪');
tasks.update(task, { stage: '旧进度', progress: 12, speed: 9999 }, true);

const snapshot = tasks.get(task.id);
const list = tasks.list();
const revisions = events.map((event) => event.task.revision);
const monotonic = revisions.every((revision, index) => index === 0 || revision >= revisions[index - 1]);
const ranged = tasks.create('modpack', '整合包父任务');
tasks.setProgressRange(ranged, 2, 20);
tasks.update(ranged, { progress: 50 }, true);
const mappedProgress = tasks.get(ranged.id).progress;
tasks.clearProgressRange(ranged);
tasks.update(ranged, { progress: 64 }, true);
const unscaledProgress = tasks.get(ranged.id).progress;

if (snapshot.status !== 'success' || snapshot.progress !== 100) throw new Error('完成后任务状态被旧进度覆盖');
if (snapshot.stage !== '完成' || snapshot.speed !== 0) throw new Error('完成状态字段不正确');
if (!list.some((item) => item.id === task.id)) throw new Error('任务快照列表缺少任务');
if (!monotonic) throw new Error('任务 revision 不单调');
if (Math.abs(mappedProgress - 11) > 0.01 || unscaledProgress !== 64) throw new Error('父任务进度区间映射不正确');
if (events.some((event) => Object.keys(event.task).some((key) => key.startsWith('_')))) throw new Error('任务快照泄露内部字段');
for (const event of events) structuredClone(event.task);

console.log(JSON.stringify({
  ok: true,
  final: snapshot,
  revisions,
  parentTaskProgress: { mapped: mappedProgress, unscaled: unscaledProgress },
  eventCount: events.length
}, null, 2));
process.exit(0);
