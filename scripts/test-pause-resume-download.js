const http = require('http');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { downloadFile } = require('../src/main/download');
const { TaskManager } = require('../src/main/tasks');

function createServer(data) {
  return http.createServer((req, res) => {
    const match = /bytes=(\d+)-/.exec(req.headers.range || '');
    const start = match ? Number(match[1]) : 0;
    const body = data.subarray(start);
    const headers = { 'Content-Length': body.length, 'Accept-Ranges': 'bytes' };
    if (match) headers['Content-Range'] = `bytes ${start}-${data.length - 1}/${data.length}`;
    res.writeHead(match ? 206 : 200, headers);
    let offset = 0;
    const timer = setInterval(() => {
      if (offset >= body.length) {
        clearInterval(timer);
        res.end();
        return;
      }
      res.write(body.subarray(offset, offset + 64 * 1024));
      offset += 64 * 1024;
    }, 40);
    req.on('close', () => clearInterval(timer));
  });
}

async function waitForSize(filePath, minimum, timeout = 5000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    try {
      const stat = await fs.stat(filePath);
      if (stat.size >= minimum) return stat.size;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`等待断点文件超时：${filePath}`);
}

async function main() {
  const data = Buffer.alloc(8 * 1024 * 1024);
  for (let index = 0; index < data.length; index += 1) data[index] = index % 251;
  const sha1 = crypto.createHash('sha1').update(data).digest('hex');
  const server = createServer(data);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/file`;
  const directory = path.join(process.cwd(), '.dev-data', 'pause-resume-test');
  await fs.rm(directory, { recursive: true, force: true });
  await fs.mkdir(directory, { recursive: true });

  const tasks = new TaskManager(() => {});
  const task = tasks.create('install', 'Pause Resume Test');
  const control = tasks.getControl(task.id);
  const target = path.join(directory, 'resume.bin');
  const download = downloadFile(url, target, {
    expectedSize: data.length,
    expectedSha1: sha1,
    control,
    retries: 4,
    stallTimeout: 5000
  });
  await waitForSize(`${target}.part`, 1024 * 1024);
  tasks.pause(task.id);
  await new Promise((resolve) => setTimeout(resolve, 350));
  const pausedSize = (await fs.stat(`${target}.part`)).size;
  await new Promise((resolve) => setTimeout(resolve, 700));
  const stillPausedSize = (await fs.stat(`${target}.part`)).size;
  if (pausedSize !== stillPausedSize) throw new Error('暂停期间断点文件仍在增长');
  if (tasks.get(task.id).status !== 'paused') throw new Error('任务没有进入暂停状态');

  tasks.resume(task.id);
  await download;
  const downloaded = await fs.readFile(target);
  if (!downloaded.equals(data)) throw new Error('继续下载后文件内容不正确');
  if (tasks.get(task.id).status !== 'running') throw new Error('继续后任务状态未恢复');
  tasks.complete(task, '测试完成');

  const cancelTask = tasks.create('install', 'Cancel Test');
  const cancelControl = tasks.getControl(cancelTask.id);
  const cancelTarget = path.join(directory, 'cancel.bin');
  const cancellation = downloadFile(url, cancelTarget, {
    expectedSize: data.length,
    expectedSha1: sha1,
    control: cancelControl,
    retries: 4,
    stallTimeout: 5000
  }).then(() => {
    throw new Error('取消后的下载不应成功完成');
  }).catch((error) => error);
  await waitForSize(`${cancelTarget}.part`, 512 * 1024);
  tasks.requestCancel(cancelTask.id);
  const cancelError = await cancellation;
  if (cancelError.code !== 'cancelled') throw new Error(`取消错误类型不正确：${cancelError.message}`);
  tasks.cancel(cancelTask, '测试取消');
  if (tasks.get(cancelTask.id).status !== 'cancelled') throw new Error('任务没有进入取消状态');

  console.log(JSON.stringify({
    ok: true,
    pausedBytes: pausedSize,
    resumedBytes: downloaded.length,
    pauseStable: pausedSize === stillPausedSize,
    cancelStatus: tasks.get(cancelTask.id).status
  }, null, 2));
  server.close();
  await fs.rm(directory, { recursive: true, force: true });
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
