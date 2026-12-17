const fs = require('fs');
const path = require('path');
const { createFrameCoalescer } = require('../src/renderer/task-coalescer');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const root = process.cwd();
const renderer = fs.readFileSync(path.join(root, 'src', 'renderer', 'renderer.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'src', 'renderer', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src', 'renderer', 'styles.css'), 'utf8');
const main = fs.readFileSync(path.join(root, 'src', 'main', 'main.js'), 'utf8');
const preload = fs.readFileSync(path.join(root, 'src', 'preload.js'), 'utf8');

const frames = new Map();
let nextFrame = 1;
let flushes = [];
const coalescer = createFrameCoalescer((batch) => flushes.push(batch), {
  requestFrame(callback) {
    const id = nextFrame++;
    frames.set(id, callback);
    return id;
  },
  cancelFrame(id) {
    frames.delete(id);
  }
});

for (let index = 0; index < 240; index += 1) {
  coalescer.schedule(index % 4 === 0 ? '*' : `task-${index % 8}`);
}
assert(frames.size === 1, '同一帧内的任务事件应只安排一次绘制');
assert(flushes.length === 0, '任务事件不应同步重建界面');
const [frameId, runFrame] = [...frames.entries()][0];
frames.delete(frameId);
runFrame();
assert(flushes.length === 1, '一帧内的大量任务事件应合并为一次刷新');
assert(flushes[0].eventCount === 240, '合并批次应保留原始事件计数');
assert(flushes[0].taskIds.includes('*') && flushes[0].taskIds.includes('task-3'), '合并批次应保留所有受影响的来源');

coalescer.schedule('manual');
coalescer.flushNow();
assert(frames.size === 0 && flushes.length === 2, '手动刷新应立即执行并取消待处理帧');
coalescer.schedule('cancelled');
coalescer.cancel();
assert(coalescer.pending === 0 && flushes.length === 2, '取消后不应再触发界面刷新');

assert(html.indexOf('task-coalescer.js') > 0 && html.indexOf('task-coalescer.js') < html.indexOf('renderer.js'), '任务合并器必须在渲染逻辑之前加载');
assert(renderer.includes('function scheduleTaskUiFlush('), '缺少渲染进程任务更新合并入口');
assert(renderer.includes('function flushTaskUi('), '缺少同帧任务刷新逻辑');
assert(renderer.includes('function updateTaskQueueItem('), '缺少下载列表增量更新逻辑');
assert(renderer.includes('list.dataset.taskStructure !== structure'), '下载列表应只在结构变化时重建 DOM');
const onTaskBlock = renderer.match(/window\.aether\.onTask\(\(task\) => \{([\s\S]*?)\n  \}\);/)?.[1] || '';
assert(onTaskBlock.includes('scheduleTaskUiFlush(task.id)'), '任务事件回调应交给帧合并器刷新');
assert(!onTaskBlock.includes('renderDownloadQueue'), '任务事件回调不应直接整块重绘下载列表');
assert(renderer.includes('stats.dataset.detailLayout'), '下载详情统计应复用静态节点');
assert(renderer.includes('downloadDetailTimelineSignature'), '下载详情时间线应避免无变化重建');

assert(main.includes("task:update-batch"), '主进程应批量发送任务更新');
assert(main.includes('setTimeout(flushTaskUpdates, 14)'), '主进程应使用短窗口合并任务事件');
assert(preload.includes("subscribeBatch('task:update-batch'"), '预加载层应展开任务更新批次');

assert(css.includes('content-visibility: auto'), '长列表卡片应跳过离屏布局与绘制');
assert(css.includes('contain-intrinsic-size: auto'), '离屏卡片应保留稳定占位尺寸');
assert(css.includes('contain: paint'), '图片容器应隔离绘制');
assert(css.includes('.task-dock:not(.show) .task-spinner::after { animation-play-state: paused; }'), '隐藏的任务浮窗应暂停加载动画');
const taskDockRule = css.match(/\.task-dock\s*\{[^}]*\}/)?.[0] || '';
assert(!taskDockRule.includes('backdrop-filter'), '持续刷新的任务浮窗不应使用背景模糊合成');

console.log(JSON.stringify({
  ok: true,
  coalescing: {
    inputEvents: 240,
    renderedFrames: 1,
    preservedTaskIds: flushes[0].taskIds.length
  },
  checks: {
    renderer: 8,
    transport: 3,
    renderingCss: 5
  }
}, null, 2));
