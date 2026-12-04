const http = require('http');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { downloadFile } = require('../src/main/download');

async function createServer(data, { limited = false } = {}) {
  const state = { requests: 0 };
  const server = http.createServer((req, res) => {
    state.requests += 1;
    if (limited && state.requests <= 2) {
      res.writeHead(429, { 'Retry-After': '1', 'Content-Length': '0' });
      return res.end();
    }
    const match = /bytes=(\d+)-/.exec(req.headers.range || '');
    const start = match ? Number(match[1]) : 0;
    const body = data.subarray(start);
    const headers = { 'Content-Length': body.length, 'Accept-Ranges': 'bytes' };
    if (match) headers['Content-Range'] = `bytes ${start}-${data.length - 1}/${data.length}`;
    res.writeHead(match ? 206 : 200, headers);
    res.end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, state, url: `http://127.0.0.1:${server.address().port}/file` };
}

async function main() {
  const data = Buffer.alloc(8 * 1024 * 1024);
  for (let index = 0; index < data.length; index += 1) data[index] = index % 251;
  const sha1 = crypto.createHash('sha1').update(data).digest('hex');
  const directory = path.join(process.cwd(), '.dev-data', 'stable-download-test');
  await fs.rm(directory, { recursive: true, force: true });
  await fs.mkdir(directory, { recursive: true });

  const stable = await createServer(data);
  const stableTarget = path.join(directory, 'stable.bin');
  const progress = [];
  const stableResult = await downloadFile(stable.url, stableTarget, {
    expectedSize: data.length,
    expectedSha1: sha1,
    onProgress: (bytes, total, info) => progress.push({
      bytes,
      total,
      received: info?.received,
      resumed: info?.resumed
    })
  });
  stable.server.close();
  if (stableResult.segmented) throw new Error('稳定下载模式不应启用文件分段');
  if (!(await fs.readFile(stableTarget)).equals(data)) throw new Error('稳定下载结果不正确');
  if (stable.state.requests !== 1) throw new Error('单个完整文件应只发起一次请求');
  if (!progress.length) throw new Error('稳定下载没有报告进度');

  const rateLimited = await createServer(data, { limited: true });
  const rateTarget = path.join(directory, 'rate-limited.bin');
  const rateStartedAt = Date.now();
  const rateResult = await downloadFile(rateLimited.url, rateTarget, {
    expectedSize: data.length,
    expectedSha1: sha1
  });
  rateLimited.server.close();
  if (rateResult.segmented) throw new Error('限流重试不应切换回文件分段');
  if (!(await fs.readFile(rateTarget)).equals(data)) throw new Error('429 退避后下载结果不正确');
  if (Date.now() - rateStartedAt < 900) throw new Error('429 没有执行退避');

  const failed = await createServer(data);
  const fallback = await createServer(data);
  const originalHandler = failed.server.listeners('request')[0];
  failed.server.removeAllListeners('request');
  failed.server.on('request', (_req, res) => {
    failed.state.requests += 1;
    res.writeHead(503, { 'Content-Length': '0' });
    res.end();
  });
  const fallbackTarget = path.join(directory, 'fallback.bin');
  await downloadFile(failed.url, fallbackTarget, {
    fallbackUrl: fallback.url,
    expectedSize: data.length,
    expectedSha1: sha1,
    retries: 2
  });
  failed.server.close();
  fallback.server.close();
  void originalHandler;
  if (!(await fs.readFile(fallbackTarget)).equals(data)) throw new Error('主源失败后的回退结果不正确');
  if (failed.state.requests < 1 || fallback.state.requests < 1) throw new Error('回退测试没有命中两个来源');

  console.log(JSON.stringify({
    ok: true,
    stable: {
      requests: stable.state.requests,
      progressEvents: progress.length,
      segmented: Boolean(stableResult.segmented)
    },
    rateLimit: {
      requests: rateLimited.state.requests,
      waitedMs: Date.now() - rateStartedAt,
      segmented: Boolean(rateResult.segmented)
    },
    fallback: {
      primaryRequests: failed.state.requests,
      fallbackRequests: fallback.state.requests
    }
  }, null, 2));
  await fs.rm(directory, { recursive: true, force: true });
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
