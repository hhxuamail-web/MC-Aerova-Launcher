const { app, BrowserWindow } = require('electron');

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function mapState(window) {
  return window.webContents.executeJavaScript(`(() => {
    const viewport = document.querySelector('.ol-viewport');
    const zoomOut = document.querySelector('.ol-zoom-out');
    const rect = viewport?.getBoundingClientRect();
    const buttonRect = zoomOut?.getBoundingClientRect();
    return {
      href: location.href,
      viewport: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
      zoomOut: buttonRect ? {
        x: buttonRect.x,
        y: buttonRect.y,
        width: buttonRect.width,
        height: buttonRect.height,
        disabled: zoomOut.disabled
      } : null
    };
  })()`);
}

async function click(window, target) {
  const x = Math.round(target.x + target.width / 2);
  const y = Math.round(target.y + target.height / 2);
  window.webContents.sendInputEvent({ type: 'mouseMove', x, y });
  window.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
  window.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
}

app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, width: 1000, height: 700 });
  try {
    await window.loadURL('https://www.chunkbase.com/apps/seed-map#seed=1957729381&platform=java_26_3&dimension=overworld');
    await wait(7000);
    await window.webContents.executeJavaScript("document.querySelector('.ol-viewport')?.scrollIntoView({ block: 'center' })");
    await wait(800);
    const result = { initial: await mapState(window) };
    const center = result.initial.viewport;
    window.webContents.sendInputEvent({
      type: 'mouseWheel',
      x: Math.round(center.x + center.width / 2),
      y: Math.round(center.y + center.height / 2),
      deltaX: 0,
      deltaY: 120,
      canScroll: true
    });
    await wait(1200);
    result.afterWheel = await mapState(window);
    await click(window, result.afterWheel.zoomOut);
    await wait(1200);
    result.afterZoomOut = await mapState(window);
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  } finally {
    window.destroy();
    app.quit();
  }
});
