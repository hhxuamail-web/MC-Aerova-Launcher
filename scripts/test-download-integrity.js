const crypto = require('crypto');
const fs = require('fs/promises');
const http = require('http');
const path = require('path');
const { downloadFile, verifyFile } = require('../src/main/download');
const { inspectInventory } = require('../src/main/download-inventory');
const { resolveDownloadUrls } = require('../src/main/mirror');

async function createServer(data) {
  const state = { requests: 0 };
  const server = http.createServer((request, response) => {
    state.requests += 1;
    response.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': data.length,
      'Accept-Ranges': 'none'
    });
    response.end(data);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    server,
    state,
    url: `http://127.0.0.1:${server.address().port}/file`
  };
}

async function main() {
  const directory = path.join(process.cwd(), '.dev-data', 'download-integrity-test');
  await fs.rm(directory, { recursive: true, force: true });
  await fs.mkdir(directory, { recursive: true });

  const data = Buffer.alloc(256 * 1024);
  for (let index = 0; index < data.length; index += 1) data[index] = (index * 31) % 251;
  const sha1 = crypto.createHash('sha1').update(data).digest('hex');
  const server = await createServer(data);

  const hashedTarget = path.join(directory, 'hashed.bin');
  await fs.writeFile(hashedTarget, Buffer.alloc(data.length, 0x7f));
  const badHash = await verifyFile(hashedTarget, {
    expectedSize: data.length,
    expectedSha1: sha1
  });
  if (badHash.valid || badHash.reason !== 'hash') {
    throw new Error('相同大小但 SHA-1 错误的文件未被识别');
  }
  await downloadFile(server.url, hashedTarget, {
    expectedSize: data.length,
    expectedSha1: sha1,
    retries: 1
  });
  const repaired = await verifyFile(hashedTarget, {
    expectedSize: data.length,
    expectedSha1: sha1
  });
  if (!repaired.valid || !(await fs.readFile(hashedTarget)).equals(data)) {
    throw new Error('损坏的哈希文件没有被重新下载修复');
  }

  const exactSizeTarget = path.join(directory, 'exact-size.bin');
  await fs.writeFile(exactSizeTarget, Buffer.alloc(data.length + 1, 0x55));
  const badSize = await verifyFile(exactSizeTarget, {
    expectedSize: data.length,
    minBytes: 1024
  });
  if (badSize.valid || badSize.reason !== 'size') {
    throw new Error('文件大小不精确时未被识别');
  }

  const cachedTarget = path.join(directory, 'cached.bin');
  await fs.writeFile(cachedTarget, data);
  const inventory = await inspectInventory([
    { destination: cachedTarget, expectedSize: data.length, expectedSha1: sha1 },
    { destination: exactSizeTarget, expectedSize: data.length, expectedSha1: sha1 }
  ], { concurrency: 2 });
  if (inventory.cachedCount !== 1 || inventory.missingCount !== 1 || inventory.invalid.length !== 1) {
    throw new Error('文件清单没有正确区分有效缓存与损坏文件');
  }

  const libraryUrls = resolveDownloadUrls(
    'https://libraries.minecraft.net/com/example/demo/1.0/demo-1.0.jar',
    { downloadSource: 'bmclapi' }
  );
  if (!libraryUrls.some((url) => url.includes('/maven/'))
    || !libraryUrls.some((url) => url.includes('/libraries/'))) {
    throw new Error('BMCLAPI 运行库没有同时提供 /maven 与 /libraries 回退');
  }

  server.server.close();
  console.log(JSON.stringify({
    ok: true,
    hashRepair: {
      reason: badHash.reason,
      requests: server.state.requests
    },
    sizeCheck: badSize.reason,
    inventory: {
      cached: inventory.cachedCount,
      missing: inventory.missingCount,
      invalid: inventory.invalid.length
    },
    libraryUrls
  }, null, 2));
  await fs.rm(directory, { recursive: true, force: true });
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
