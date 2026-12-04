const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1000, height: 620, show: false, frame: false, backgroundColor: '#0f1516', webPreferences: { backgroundThrottling: false } });
  await win.loadFile(path.join(__dirname, 'hero-visual.html'));
  await new Promise((resolve) => setTimeout(resolve, 800));
  const image = await win.webContents.capturePage();
  fs.writeFileSync(path.join(__dirname, '..', 'src', 'renderer', 'assets', 'hero-static.png'), image.toPNG());
  app.quit();
}).catch((error) => { console.error(error); app.quit(); process.exitCode = 1; });
