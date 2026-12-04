const http = require('http');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { downloadFile } = require('../src/main/download');

(async () => {
  const data = Buffer.alloc(2 * 1024 * 1024, 0x5a);
  const sha1 = crypto.createHash('sha1').update(data).digest('hex');
  let requests = 0;
  const server = http.createServer((req, res) => {
    requests += 1;
    const match = /bytes=(\d+)-/.exec(req.headers.range || '');
    const start = match ? Number(match[1]) : 0;
    const body = data.subarray(start);
    const headers = { 'Content-Length': body.length, 'Accept-Ranges': 'bytes' };
    if (match) headers['Content-Range'] = `bytes ${start}-${data.length - 1}/${data.length}`;
    res.writeHead(match ? 206 : 200, headers);
    if (requests === 1) {
      res.write(body.subarray(0, 300 * 1024), () => res.destroy());
    } else {
      res.end(body);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const dir = path.join(process.cwd(), '.dev-data', 'download-test');
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, 'resume.bin');
  let reportedBytes = 0;
  await downloadFile(`http://127.0.0.1:${port}/file`, target, {
    expectedSize: data.length,
    expectedSha1: sha1,
    retries: 3,
    stallTimeout: 5000,
    timeout: 15000,
    onProgress: (chunk, _total, info) => {
      reportedBytes += Number(info?.resumedBytes) > 0 && Number(info?.received) === 0
        ? Number(info.resumedBytes)
        : chunk;
    }
  });
  const stat = await fs.stat(target);
  if (reportedBytes !== data.length) throw new Error(`续传进度重复计数：${reportedBytes}/${data.length}`);
  console.log(JSON.stringify({ ok: stat.size === data.length, requests, size: stat.size, expected: data.length, reportedBytes }));
  server.close();
  await fs.rm(dir, { recursive: true, force: true });
})().catch((error) => { console.error(error); process.exit(1); });
