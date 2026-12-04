const http = require('http');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { downloadFile } = require('../src/main/download');

function handler(data, slow) {
  return (req, res) => {
    const match = /bytes=(\d+)-/.exec(req.headers.range || '');
    const start = match ? Number(match[1]) : 0;
    const body = data.subarray(start);
    const headers = { 'Content-Length': body.length, 'Accept-Ranges': 'bytes' };
    if (match) headers['Content-Range'] = `bytes ${start}-${data.length - 1}/${data.length}`;
    res.writeHead(match ? 206 : 200, headers);
    if (!slow) return res.end(body);
    res.write(body.subarray(0, 64 * 1024));
  };
}

(async () => {
  const data = Buffer.alloc(2 * 1024 * 1024, 0x33);
  const sha1 = crypto.createHash('sha1').update(data).digest('hex');
  const slowServer = http.createServer(handler(data, true));
  const fastServer = http.createServer(handler(data, false));
  await Promise.all([
    new Promise((resolve) => slowServer.listen(0, '127.0.0.1', resolve)),
    new Promise((resolve) => fastServer.listen(0, '127.0.0.1', resolve))
  ]);
  const dir = path.join(process.cwd(), '.dev-data', 'slow-fallback-test');
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, 'file.bin');
  const started = Date.now();
  let retries = 0;
  await downloadFile(`http://127.0.0.1:${slowServer.address().port}/file`, target, {
    fallbackUrl: `http://127.0.0.1:${fastServer.address().port}/file`,
    expectedSize: data.length,
    expectedSha1: sha1,
    retries: 4,
    stallTimeout: 3000,
    timeout: 60000,
    onRetry: () => { retries += 1; }
  });
  const stat = await fs.stat(target);
  console.log(JSON.stringify({ ok: stat.size === data.length, retries, seconds: +((Date.now()-started)/1000).toFixed(1) }));
  slowServer.close(); fastServer.close();
  await fs.rm(dir, { recursive: true, force: true });
})().catch((error) => { console.error(error); process.exit(1); });
