const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const { downloadFile } = require('../src/main/download');

app.whenReady().then(async () => {
  const target = path.join(process.cwd(), '.dev-data', 'electron-net-test.jar');
  fs.rmSync(target, { force: true });
  fs.rmSync(`${target}.part`, { force: true });
  const started = Date.now();
  await downloadFile('https://libraries.minecraft.net/com/ibm/icu/icu4j/78.3/icu4j-78.3.jar', target, {
    expectedSize: 15156073,
    expectedSha1: '6a851a53bb1f25689fc418dcc8935b0d93580adf',
    stallTimeout: 8000,
    timeout: 180000,
    onRetry: (info) => console.log('retry', JSON.stringify({
      attempt: info.attempt,
      error: info.error.message,
      statusCode: info.error.statusCode,
      waitMs: info.waitMs
    })),
    onSource: (info) => console.log('source', JSON.stringify(info))
  });
  const size = fs.statSync(target).size;
  console.log(JSON.stringify({ ok: size === 15156073, size, seconds: +((Date.now() - started) / 1000).toFixed(2) }));
  fs.rmSync(target, { force: true });
  app.quit();
}).catch((error) => { console.error(error); app.quit(); process.exitCode = 1; });
