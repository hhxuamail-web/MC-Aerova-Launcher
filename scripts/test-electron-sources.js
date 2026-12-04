const { app } = require('electron');
const {
  probeDownloadSources,
  currentSourceOrder
} = require('../src/main/mirror');

app.whenReady().then(async () => {
  const settings = { downloadSource: 'auto' };
  const results = await probeDownloadSources(settings, { force: true });
  console.log(JSON.stringify({
    results: results.map((item) => ({
      id: item.id,
      name: item.name,
      ok: item.ok,
      speedMBps: Number((item.speed / 1024 / 1024).toFixed(2)),
      latency: item.latency,
      error: item.error || ''
    })),
    vanilla: currentSourceOrder(settings, 'vanilla'),
    assets: currentSourceOrder(settings, 'assets'),
    maven: currentSourceOrder(settings, 'maven')
  }, null, 2));
  app.quit();
}).catch((error) => {
  console.error(error);
  app.quit();
  process.exitCode = 1;
});
