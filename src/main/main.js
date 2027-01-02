const { app, BrowserWindow, ipcMain, dialog, shell, session } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const fsSync = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const startupLogPath = path.join(os.tmpdir(), 'aether-launcher-startup.log');
function startupLog(...parts) {
  try {
    fsSync.appendFileSync(startupLogPath, `[${new Date().toISOString()}] ${parts.map((part) => typeof part === 'string' ? part : JSON.stringify(part)).join(' ')}\n`);
  } catch {}
}
function runLightAudit() {
  const parseColor = (value) => {
    const match = String(value || '').match(/rgba?\(([^)]+)\)/);
    if (!match) return null;
    const parts = match[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) return null;
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  };
  const composite = (foreground, background) => ({
    r: foreground.r * foreground.a + background.r * (1 - foreground.a),
    g: foreground.g * foreground.a + background.g * (1 - foreground.a),
    b: foreground.b * foreground.a + background.b * (1 - foreground.a),
    a: 1
  });
  const luminance = (color) => {
    const channels = [color.r, color.g, color.b].map((value) => {
      const normalized = value / 255;
      return normalized <= 0.03928 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const contrast = (left, right) => {
    const a = luminance(left);
    const b = luminance(right);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  const hex = (color) => '#' + [color.r, color.g, color.b].map((value) => Math.round(value).toString(16).padStart(2, '0')).join('');
  const describe = (element) => {
    let label = element.tagName.toLowerCase();
    if (element.id) label += '#' + element.id;
    const classes = [...element.classList].slice(0, 3);
    if (classes.length) label += '.' + classes.join('.');
    return label;
  };
  const visible = (element, style) => {
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  const darkSurfaces = [];
  const lowContrast = [];
  const seenDark = new Set();
  const seenContrast = new Set();
  for (const element of document.querySelectorAll('body *')) {
    const style = getComputedStyle(element);
    if (!visible(element, style)) continue;
    const background = parseColor(style.backgroundColor);
    const surfaceRect = element.getBoundingClientRect();
    const decorativeSurface = surfaceRect.width * surfaceRect.height < 200 || element.classList.contains('theme-swatch') || element.matches('.switch span, .seed-map-toolbar-divider');
    if (background && background.a > 0.08 && !decorativeSurface && !element.classList.contains('modal-backdrop') && !element.classList.contains('command-palette-backdrop')) {
      const overWhite = composite(background, { r: 255, g: 255, b: 255, a: 1 });
      if (background.a >= 0.15 && Math.max(overWhite.r, overWhite.g, overWhite.b) < 150) {
        const key = describe(element) + '|' + hex(overWhite);
        if (!seenDark.has(key)) {
          seenDark.add(key);
          darkSurfaces.push({
            element: describe(element),
            background: hex(overWhite),
            alpha: Number(background.a.toFixed(2)),
            text: String(element.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 48)
          });
        }
      }
    }
    const directText = [...element.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join(' ').trim().replace(/\s+/g, ' ');
    if (!directText || element.closest('button:disabled, input:disabled, select:disabled, textarea:disabled, [aria-disabled="true"]')) continue;
    const foreground = parseColor(style.color);
    if (!foreground || foreground.a < 0.2) continue;
    const chain = [];
    for (let node = element; node; node = node.parentElement) chain.push(node);
    let backdrop = { r: 255, g: 255, b: 255, a: 1 };
    let hasPhoto = false;
    for (let index = chain.length - 1; index >= 0; index--) {
      const nodeStyle = getComputedStyle(chain[index]);
      if (nodeStyle.backgroundImage && nodeStyle.backgroundImage !== 'none' && nodeStyle.backgroundImage.startsWith('url(')) hasPhoto = true;
      const layer = parseColor(nodeStyle.backgroundColor);
      if (layer && layer.a > 0) backdrop = composite(layer, backdrop);
    }
    if (hasPhoto) continue;
    const opaqueForeground = foreground.a < 1 ? composite(foreground, backdrop) : foreground;
    const ratio = contrast(opaqueForeground, backdrop);
    const fontSize = parseFloat(style.fontSize) || 14;
    const weight = parseInt(style.fontWeight, 10) || 400;
    const largeText = fontSize >= 18.67 || (fontSize >= 14 && weight >= 700);
    const threshold = largeText ? 3 : 4.5;
    if (ratio < threshold - 0.25) {
      const key = describe(element) + '|' + hex(opaqueForeground) + '|' + hex(backdrop);
      if (!seenContrast.has(key)) {
        seenContrast.add(key);
        lowContrast.push({
          element: describe(element),
          text: directText.slice(0, 48),
          foreground: hex(opaqueForeground),
          background: hex(backdrop),
          contrast: Number(ratio.toFixed(2)),
          fontSize
        });
      }
    }
  }
  return {
    theme: document.documentElement.dataset.theme || 'dark',
    darkSurfaceCount: darkSurfaces.length,
    lowContrastCount: lowContrast.length,
    darkSurfaces: darkSurfaces.slice(0, 80),
    lowContrast: lowContrast.sort((left, right) => left.contrast - right.contrast).slice(0, 100)
  };
}
process.on('uncaughtException', (error) => startupLog('uncaughtException', error.stack || error.message));
process.on('unhandledRejection', (error) => startupLog('unhandledRejection', error?.stack || String(error)));
startupLog('bootstrap', process.argv);
const { JsonStore, PlayHistoryStore, DEFAULT_SETTINGS } = require('./store');
const { TaskManager } = require('./tasks');
const { MinecraftService, safeName } = require('./minecraft');
const { ModrinthService } = require('./modrinth');
const { AccountService } = require('./accounts');
const { fetchImageDataUrl } = require('./images');
const { optimizeMemory } = require('./memory-optimizer');
const { SEED_MAP_ISOLATION_SCRIPT } = require('./seed-map');
const { MultiplayerService } = require('./multiplayer');
const { pingMinecraftServer } = require('./server-ping');
const { UpdateService, DEFAULT_REPOSITORY, CACHE_TTL_MS } = require('./update-service');
const { getNetworkFetch } = require('./download-engine');

// Keep the legacy application name for userData, updater, and installation compatibility.
// Visible product branding is 风满 / Aerova.
app.setName('Aether Launcher');
const devMode = process.argv.includes('--dev') || process.argv.includes('--screenshot');
const UI_ZOOM_FACTOR = 0.85;
if (devMode) app.setPath('userData', path.join(process.cwd(), '.dev-data'));
const screenshotArg = process.argv.indexOf('--screenshot');
const screenshotPath = screenshotArg >= 0 && process.argv[screenshotArg + 1] ? path.resolve(process.argv[screenshotArg + 1]) : null;
const onscreenScreenshot = process.argv.includes('--onscreen-screenshot');
const pageArg = process.argv.indexOf('--page');
const screenshotPage = pageArg >= 0 ? process.argv[pageArg + 1] : null;
const screenshotThemeArg = process.argv.indexOf('--theme');
const screenshotTheme = screenshotThemeArg >= 0 ? process.argv[screenshotThemeArg + 1] : null;
if (process.platform === 'win32') app.setAppUserModelId('com.aether.launcher');

let mainWindow = null;
let settingsStore = null;
let minecraft = null;
let modrinth = null;
let tasks = null;
let accountService = null;
let playHistory = null;
let pinnedWorldStore = null;
let multiplayerService = null;
let multiplayerShutdownComplete = false;
let activeMicrosoftLogin = null;
let microsoftLoginStarting = false;
let seedMapGuest = null;
let updateService = null;
let updateCheckTimer = null;
let updateRepeatTimer = null;
let updateDownloadPromise = null;
let updateDownloadController = null;
const pendingTaskUpdates = new Map();
let taskUpdateFlushTimer = null;

function flushTaskUpdates() {
  taskUpdateFlushTimer = null;
  if (!pendingTaskUpdates.size || !mainWindow || mainWindow.isDestroyed()) {
    pendingTaskUpdates.clear();
    return;
  }
  const batch = [...pendingTaskUpdates.values()].sort((a, b) => (a.revision || 0) - (b.revision || 0));
  pendingTaskUpdates.clear();
  mainWindow.webContents.send('task:update-batch', batch);
}

function send(channel, payload) {
  if (channel === 'task:update' && payload?.id) {
    pendingTaskUpdates.set(payload.id, payload);
    if (!taskUpdateFlushTimer) taskUpdateFlushTimer = setTimeout(flushTaskUpdates, 14);
    return;
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
  if (channel === 'game:exit' && playHistory && payload?.instanceId) {
    playHistory.finish(payload.instanceId, payload.code, payload.seconds);
  }
}

async function listPinnedWorlds() {
  const entries = pinnedWorldStore?.get('items');
  const items = Array.isArray(entries) ? entries.slice(0, 24) : [];
  const cache = new Map();
  const result = [];
  for (const item of items) {
    if (!item?.instanceId || !item?.folderName) continue;
    try {
      if (!cache.has(item.instanceId)) {
        const instance = await minecraft.getInstance(item.instanceId);
        const worlds = await minecraft.listInstanceWorlds(item.instanceId);
        cache.set(item.instanceId, { instance, worlds });
      }
      const { instance, worlds } = cache.get(item.instanceId);
      const world = worlds.find((candidate) => candidate.folderName === item.folderName);
      if (!world) continue;
      result.push({
        instanceId: item.instanceId,
        instanceName: instance.name,
        mcVersion: instance.mcVersion,
        loader: instance.loader,
        folderName: world.folderName,
        name: world.name,
        seed: world.seed,
        modifiedAt: world.modifiedAt,
        pinnedAt: item.pinnedAt
      });
    } catch {}
  }
  const validItems = result.map((item) => ({ instanceId: item.instanceId, folderName: item.folderName, pinnedAt: item.pinnedAt }));
  if (JSON.stringify(validItems) !== JSON.stringify(items)) pinnedWorldStore?.set({ items: validItems });
  return result;
}

async function setPinnedWorld({ instanceId, folderName, pinned }) {
  const id = String(instanceId || '');
  const folder = String(folderName || '');
  if (!id || !folder) throw new Error('固定世界参数不完整');
  const entries = pinnedWorldStore?.get('items');
  const items = Array.isArray(entries) ? entries : [];
  const withoutWorld = items.filter((item) => !(item.instanceId === id && item.folderName === folder));
  if (pinned) {
    const worlds = await minecraft.listInstanceWorlds(id);
    const world = worlds.find((candidate) => candidate.folderName === folder);
    if (!world) throw new Error('世界不存在或已被移动');
    withoutWorld.unshift({ instanceId: id, folderName: folder, pinnedAt: new Date().toISOString() });
  }
  pinnedWorldStore?.set({ items: withoutWorld.slice(0, 24) });
  return listPinnedWorlds();
}

function gameRootFromSettings(settings) {
  return settings.gameDirectory?.trim() || path.join(app.getPath('userData'), 'game');
}

function normalizeServerAddress(value) {
  const address = String(value || '').trim().replace(/^minecraft:\/\//i, '').replace(/\/+$/, '');
  if (!address || address.length > 255 || !/^(?:\[[0-9a-f:]+\]|[a-z0-9.-]+)(?::\d{1,5})?$/i.test(address)) {
    throw new Error('请输入有效的服务器地址，例如 play.example.com:25565');
  }
  const portMatch = address.match(/:(\d{1,5})$/);
  if (portMatch && (Number(portMatch[1]) < 1 || Number(portMatch[1]) > 65535)) {
    throw new Error('服务器端口必须在 1 到 65535 之间');
  }
  return address;
}

async function launchTrackedInstance(id, overrides = {}) {
  const instance = await minecraft.getInstance(id);
  const session = playHistory?.begin({
    instanceId: id,
    instanceName: instance.name,
    mcVersion: instance.mcVersion,
    loader: instance.loader
  });
  try {
    await optimizeMemoryBeforeLaunchIfEnabled();
    const result = await minecraft.launchInstance(id, { overrides: overrides || {} });
    if (settingsStore.get('closeOnLaunch')) mainWindow?.minimize();
    return result;
  } catch (error) {
    if (session?.id) playHistory?.cancel(session.id);
    throw error;
  }
}

async function optimizeMemoryBeforeLaunchIfEnabled() {
  if (!settingsStore.get('optimizeMemoryBeforeLaunch')) return;
  try {
    const optimized = await optimizeMemory();
    startupLog('memory-optimize-before-launch', optimized);
  } catch (error) {
    startupLog('memory-optimize-before-launch-failed', error.message);
  }
}

async function createServices() {
  const settings = settingsStore.get();
  const root = gameRootFromSettings(settings);
  minecraft = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settingsStore.get(),
    accountService,
    tasks,
    send
  });
  await minecraft.initialize();
  modrinth = new ModrinthService({ minecraft, tasks });
}

function scheduleUpdateChecks() {
  clearTimeout(updateCheckTimer);
  clearInterval(updateRepeatTimer);
  updateCheckTimer = null;
  updateRepeatTimer = null;
  if (!updateService || screenshotPage || process.env.AETHER_DISABLE_UPDATE_CHECK === '1') return;
  const runCheck = async () => {
    const state = await updateService.check();
    send('update:state', state);
  };
  updateCheckTimer = setTimeout(runCheck, 3000);
  updateRepeatTimer = setInterval(runCheck, CACHE_TTL_MS);
}

async function requestGitHubUpdate(url, headers) {
  const response = await getNetworkFetch()(url, {
    headers,
    signal: AbortSignal.timeout(7000)
  });
  const body = await response.text();
  if (Buffer.byteLength(body, 'utf8') > 512 * 1024) throw new Error('更新信息响应过大');
  const normalizedHeaders = {};
  response.headers.forEach((value, key) => {
    normalizedHeaders[String(key).toLowerCase()] = value;
  });
  return {
    statusCode: response.status,
    headers: normalizedHeaders,
    body
  };
}

async function downloadUpdateInstaller() {
  if (!updateService) throw new Error('更新服务尚未就绪');
  if (updateDownloadPromise) return updateDownloadPromise;
  const controller = new AbortController();
  updateDownloadController = controller;
  let lastProgressAt = 0;
  let lastSpeedAt = 0;
  const emit = (payload) => send('update:download-progress', payload);
  updateDownloadPromise = updateService.downloadInstaller({
    signal: controller.signal,
    onStage: (payload) => emit(payload),
    onProgress: (payload) => {
      const now = Date.now();
      if (now - lastProgressAt < 100 && payload.progress < 100) return;
      lastProgressAt = now;
      emit({ status: 'downloading', ...payload });
    },
    onSpeed: ({ speed }) => {
      const now = Date.now();
      if (now - lastSpeedAt < 300) return;
      lastSpeedAt = now;
      emit({ status: 'downloading', speed });
    }
  }).then((result) => {
    emit({
      status: 'ready',
      version: result.version,
      fileName: result.name,
      bytes: result.size,
      totalBytes: result.size,
      progress: 100
    });
    return result;
  }).catch((error) => {
    const cancelled = controller.signal.aborted || /取消/.test(error?.message || '');
    emit({
      status: cancelled ? 'cancelled' : 'error',
      error: cancelled ? '更新下载已取消' : error.message || '更新下载失败'
    });
    throw error;
  }).finally(() => {
    updateDownloadPromise = null;
    updateDownloadController = null;
  });
  return updateDownloadPromise;
}

async function launchDownloadedInstaller() {
  const verified = await updateService.verifyDownloadedInstaller();
  if (process.platform !== 'win32') throw new Error('自动安装仅支持 Windows');
  send('update:download-progress', {
    status: 'installing',
    version: verified.version,
    fileName: verified.name,
    progress: 100
  });
  const script = "$ErrorActionPreference='Stop'; Start-Process -FilePath $env:AETHER_UPDATE_INSTALLER -ArgumentList '/SILENT','/NORESTART'";
  const exitCode = await new Promise((resolve, reject) => {
    const launcher = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-WindowStyle', 'Hidden', '-Command', script], {
      env: { ...process.env, AETHER_UPDATE_INSTALLER: verified.path },
      stdio: 'ignore',
      windowsHide: true
    });
    launcher.once('error', reject);
    launcher.once('exit', (code) => resolve(Number(code) || 0));
  });
  if (exitCode !== 0) throw new Error(`安装器启动失败 (${exitCode})`);
  setTimeout(() => {
    try { mainWindow?.hide(); } catch {}
    app.quit();
  }, 900);
  return {
    ok: true,
    version: verified.version,
    fileName: verified.name,
    size: verified.size,
    sha256: verified.sha256
  };
}

async function isolateSeedMapGuest(guest, maxAttempts = 24) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const isolated = await guest.executeJavaScript(SEED_MAP_ISOLATION_SCRIPT);
      if (isolated) {
        mainWindow?.webContents.send('seed-map-ready', true);
        return true;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  return false;
}

async function zoomSeedMapGuest(direction) {
  if (!seedMapGuest || seedMapGuest.isDestroyed()) return { ok: false, error: '地图尚未加载' };
  if (!['in', 'out'].includes(direction)) return { ok: false, error: '无效的缩放方向' };
  const selector = direction === 'in' ? '.ol-zoom-in' : '.ol-zoom-out';
  let point;
  try {
    point = await seedMapGuest.executeJavaScript(`(() => {
      const button = document.querySelector(${JSON.stringify(selector)});
      if (!button) return null;
      const rect = button.getBoundingClientRect();
      const style = getComputedStyle(button);
      if (style.display === 'none' || style.visibility === 'hidden' || rect.width < 1 || rect.height < 1) return null;
      return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
    })()`);
  } catch (error) {
    return { ok: false, error: error.message };
  }
  if (!point) return { ok: false, error: '地图缩放按钮尚未就绪' };
  seedMapGuest.sendInputEvent({ type: 'mouseMove', x: point.x, y: point.y });
  seedMapGuest.sendInputEvent({ type: 'mouseDown', x: point.x, y: point.y, button: 'left', clickCount: 1 });
  seedMapGuest.sendInputEvent({ type: 'mouseUp', x: point.x, y: point.y, button: 'left', clickCount: 1 });
  return { ok: true, direction };
}

async function searchSeedMapFeatures(query) {
  if (!seedMapGuest || seedMapGuest.isDestroyed()) return { ok: false, error: '地图尚未加载' };
  const value = String(query || '').trim().slice(0, 80);
  if (!value) return { ok: false, error: '请输入功能或群系名称' };
  try {
    let center = null;
    try {
      center = await seedMapGuest.executeJavaScript(`(() => {
        const viewport = document.querySelector('.ol-viewport');
        if (!viewport) return null;
        const rect = viewport.getBoundingClientRect();
        return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
      })()`);
    } catch {}
    if (center) {
      seedMapGuest.focus();
      seedMapGuest.sendInputEvent({ type: 'mouseMove', x: center.x, y: center.y });
      seedMapGuest.sendInputEvent({ type: 'mouseDown', x: center.x, y: center.y, button: 'left', clickCount: 1 });
      seedMapGuest.sendInputEvent({ type: 'mouseUp', x: center.x, y: center.y, button: 'left', clickCount: 1 });
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    return await seedMapGuest.executeJavaScript(`(async () => {
      const value = ${JSON.stringify(value)};
      const viewport = document.querySelector('.ol-viewport');
      if (!viewport) return { ok: false, error: '地图尚未就绪' };
      const findInput = () => [...document.querySelectorAll('input, textarea')].find((item) => {
        if (!item || item.disabled || item.readOnly) return false;
        const type = String(item.getAttribute('type') || 'text').toLowerCase();
        if (['checkbox', 'radio', 'file', 'hidden'].includes(type)) return false;
        const testId = String(item.getAttribute('data-testid') || '');
        if (testId.startsWith('map-goto') || /seed of your world/i.test(item.getAttribute('placeholder') || '')) return false;
        const identity = [item.getAttribute('placeholder'), item.getAttribute('aria-label'), item.getAttribute('role'), item.getAttribute('name'), item.id].filter(Boolean).join(' ');
        return /search|feature|biome|structure|find|filter/i.test(identity);
      });
      const clickSearchButton = () => {
        const buttons = [...document.querySelectorAll('button, [role="button"]')];
        const button = buttons.find((item) => {
          const identity = [item.getAttribute('aria-label'), item.getAttribute('title'), item.getAttribute('data-testid'), item.textContent].filter(Boolean).join(' ');
          return /search/i.test(identity) && !/search result|advanced search|hide/i.test(identity);
        });
        if (!button) return false;
        button.click();
        return true;
      };
      const pressSlash = (target) => {
        for (const type of ['keydown', 'keyup']) {
          const event = new KeyboardEvent(type, { key: '/', code: 'Slash', bubbles: true, cancelable: true });
          try {
            Object.defineProperty(event, 'keyCode', { get: () => 191 });
            Object.defineProperty(event, 'which', { get: () => 191 });
          } catch {}
          target.dispatchEvent(event);
        }
      };
      let input = findInput();
      if (!input) {
        if (!clickSearchButton()) {
          pressSlash(viewport.closest('.boxcontent') || viewport);
          await new Promise((resolve) => setTimeout(resolve, 180));
          input = findInput();
        }
        if (!input) {
          for (const target of [document.body, document, window]) {
            if (!target || input) break;
            pressSlash(target);
            await new Promise((resolve) => setTimeout(resolve, 140));
            input = findInput();
          }
        }
        if (!input) clickSearchButton();
        for (let attempt = 0; !input && attempt < 12; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 100));
          input = findInput();
        }
      }
      if (!input) return { ok: false, error: '地图搜索面板尚未就绪，请先点击地图后重试' };
      input.focus?.();
      const prototype = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
      if (setter) setter.call(input, value); else input.value = value;
      input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 450));
      return { ok: true, value: input.value || value, placeholder: input.getAttribute('placeholder') || '' };
    })()`);
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 1040,
    minHeight: 680,
    frame: false,
    show: false,
    backgroundColor: '#0b0e11',
    title: '风满启动器 · Aerova',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
      backgroundThrottling: false
    }
  });
  mainWindow.webContents.setZoomFactor(UI_ZOOM_FACTOR);
  const isAllowedSeedMapUrl = (value) => value === 'about:blank' || /^https:\/\/(?:www\.)?chunkbase\.com\/apps\/seed-map(?:[/?#]|$)/i.test(String(value || ''));
  try {
    session.fromPartition('persist:aether-seed-map').webRequest.onBeforeRequest({ urls: ['*://*.adthrive.com/*', '*://*.openx.net/*', '*://*.doubleclick.net/*', '*://*.googletagmanager.com/*', '*://*.googlesyndication.com/*', '*://*.prebid.production.adthrive.com/*'] }, (_details, callback) => callback({ cancel: true }));
  } catch {}
  mainWindow.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    if (!isAllowedSeedMapUrl(params.src)) {
      event.preventDefault();
      return;
    }
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
  });
  mainWindow.webContents.on('did-attach-webview', (_event, guest) => {
    seedMapGuest = guest;
    guest.on('destroyed', () => { if (seedMapGuest === guest) seedMapGuest = null; });
    guest.session.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    guest.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    });
    guest.on('will-navigate', (event, url) => {
      if (!isAllowedSeedMapUrl(url)) event.preventDefault();
    });
    guest.on('console-message', (event) => {
      const text = String(event?.message || '');
      if (text.includes('AETHER_SEED_MAP_EXPAND_REQUEST')) mainWindow?.webContents.send('seed-map-expand-request');
    });
    guest.on('dom-ready', () => {
      if (guest.getURL().startsWith('https://www.chunkbase.com/apps/seed-map')) isolateSeedMapGuest(guest);
    });
    guest.on('did-stop-loading', () => {
      if (guest.getURL().startsWith('https://www.chunkbase.com/apps/seed-map')) isolateSeedMapGuest(guest);
    });
    guest.on('did-frame-finish-load', (_event, isMainFrame) => {
      if (isMainFrame && guest.getURL().startsWith('https://www.chunkbase.com/apps/seed-map')) isolateSeedMapGuest(guest);
    });
  });
  if (devMode) {
    mainWindow.webContents.on('console-message', (event) => console.log('RENDERER_CONSOLE', event.level, event.message));
  }

  startupLog('createWindow', { screenshotPath, screenshotPage });
  mainWindow.webContents.on('did-finish-load', () => startupLog('did-finish-load'));
  mainWindow.webContents.on('did-fail-load', (_event, code, description, url) => startupLog('did-fail-load', code, description, url));
  mainWindow.webContents.on('render-process-gone', (_event, details) => startupLog('render-process-gone', details));
  mainWindow.on('closed', () => startupLog('window-closed'));
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.webContents.once('did-finish-load', scheduleUpdateChecks);
  mainWindow.once('ready-to-show', () => {
    startupLog('ready-to-show');
    if (screenshotPath) {
      if (!onscreenScreenshot) mainWindow.setPosition(-20000, -20000);
      mainWindow.showInactive();
    } else {
      mainWindow.show();
    }
  });
  if (screenshotPath) {
    mainWindow.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          if (screenshotPage) {
            if (screenshotTheme === 'light' || screenshotTheme === 'dark') {
              await mainWindow.webContents.executeJavaScript('applyTheme(' + JSON.stringify(screenshotTheme) + ');');
              await new Promise((resolve) => setTimeout(resolve, 120));
            }
            const pageScript = screenshotPage === 'download-live-complete'
              ? "(async()=>{navigate('discover'); const name='LiveCompleteTest-'+Date.now().toString(36); const instance=await window.aether.instances.create({name,mcVersion:'a1.2.6',loader:'vanilla',memory:2048}); window.__liveDownloadComplete={instance, task:await window.aether.tasks.get(instance.taskId), listed:(await window.aether.instances.list()).some(item=>item.id===instance.id)}; await refreshInstances(); openModal('downloadManagerModal'); renderDownloadQueue(); await new Promise(r=>setTimeout(r,500));})();"
              : screenshotPage === 'download-live'
              ? "(async()=>{navigate('discover'); const name='LiveProgressTest-'+Date.now().toString(36); window.__liveDownloadName=name; window.__liveDownloadPromise=window.aether.instances.create({name,mcVersion:'a1.2.6',loader:'vanilla',memory:2048}).catch(error=>{window.__liveDownloadError=error.message;}); await new Promise(r=>setTimeout(r,15000)); openModal('downloadManagerModal'); renderDownloadQueue(); await new Promise(r=>setTimeout(r,400));})();"
              : screenshotPage === 'download-stale'
              ? "(async()=>{const id='stale-task'; state.tasks.set(id,{id,kind:'install',title:'Minecraft 1.20.6',stage:'完成',detail:'实例已准备就绪',progress:100,bytes:25300000,totalBytes:25300000,speed:0,status:'success',startedAt:Date.now()-1000,updatedAt:Date.now(),revision:10}); mergeTaskSnapshot({id,kind:'install',title:'Minecraft 1.20.6',stage:'下载运行库',detail:'旧进度事件',progress:10,bytes:2500000,totalBytes:25300000,speed:100,status:'running',startedAt:Date.now()-1000,updatedAt:Date.now()-100,revision:9}); state.activeTaskId=id; window.__staleTaskStatus=state.tasks.get(id)?.status+':'+state.tasks.get(id)?.progress; openModal('downloadManagerModal'); renderDownloadQueue(); await new Promise(r=>setTimeout(r,400));})();"
              : screenshotPage === 'download-dock'
              ? "(async()=>{navigate('discover'); const now=Date.now(); state.tasks.set('a',{id:'a',kind:'install',title:'Minecraft 1.20.6',stage:'下载运行库',detail:'18.4 MB / 25.3 MB',currentFile:'lwjgl-3.3.3-natives-windows.jar',progress:58,bytes:18400000,totalBytes:25300000,speed:4820000,status:'running',startedAt:now,revision:8,updatedAt:now}); state.tasks.set('b',{id:'b',kind:'install',title:'Minecraft 26.4-snapshot-7',stage:'读取资源索引',detail:'正在校验运行库缓存',progress:31,bytes:8200000,totalBytes:26500000,speed:1200000,status:'running',startedAt:now-1000,revision:4,updatedAt:now-400}); state.activeTaskId='a'; renderTaskDock(); await new Promise(r=>setTimeout(r,500));})();"
              : screenshotPage === 'java-tool'
              ? "(async()=>{await refreshInstances(); await openJavaTool(); await new Promise(r=>setTimeout(r,1600));})();"
              : screenshotPage === 'mod-manager'
                ? "(async()=>{await refreshInstances(); const i=state.instances.find(x=>['fabric','forge','neoforge'].includes(x.loader)); if(i) await openModManager(i.id); await new Promise(r=>setTimeout(r,900));})();"
                : screenshotPage === 'modpack-center-detail'
                  ? "(async()=>{navigate('discover'); switchDiscoverTab('modpacks'); await new Promise(r=>setTimeout(r,4200)); document.querySelector('[data-modpack-center-detail]')?.click(); await new Promise(r=>setTimeout(r,2600));})();"
                : screenshotPage === 'modpacks'
              ? "navigate('discover'); switchDiscoverTab('modpacks');"
              : screenshotPage === 'account'
                ? "openModal('accountModal');"
                : screenshotPage === 'mods'
                  ? "(async()=>{await refreshInstances(); const i=state.instances.find(x=>['fabric','forge'].includes(x.loader))||state.instances[0]; if(i){await openModManager(i.id); switchModManagerTab('browse'); await new Promise(r=>setTimeout(r,1800));}})();"
                  : screenshotPage === 'java'
                    ? "(async()=>{await refreshInstances(); if(state.instances[0]) openJavaModal(state.instances[0].id);})();"
                    : screenshotPage === 'resourcepacks'
                      ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('resourcepacks'); await new Promise(r=>setTimeout(r,4200));})();"
                      : screenshotPage === 'shaders'
                        ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('shaders'); await new Promise(r=>setTimeout(r,4200));})();"
                        : screenshotPage === 'datapacks'
                          ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('datapacks'); await new Promise(r=>setTimeout(r,4200));})();"
                        : screenshotPage === 'resourcepack-preview'
                          ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('resourcepacks'); await new Promise(r=>setTimeout(r,4200)); document.querySelector('#resourcepackGrid [data-content-center-detail]')?.click(); await new Promise(r=>setTimeout(r,2200));})();"
                          : screenshotPage === 'shader-preview'
                            ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('shaders'); await new Promise(r=>setTimeout(r,4200)); document.querySelector('#shaderGrid [data-content-center-detail]')?.click(); await new Promise(r=>setTimeout(r,2200));})();"
                            : screenshotPage === 'datapack-preview'
                              ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('datapacks'); await new Promise(r=>setTimeout(r,4200)); document.querySelector('#datapackGrid [data-content-center-detail]')?.click(); await new Promise(r=>setTimeout(r,2200));})();"
                    : screenshotPage === 'library'
                      ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('mods'); await new Promise(r=>setTimeout(r,2500));})();"
                      : screenshotPage === 'mod-center'
                        ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('mods'); await new Promise(r=>setTimeout(r,3600));})();"
                        : screenshotPage === 'mod-center-detail'
                          ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('mods'); await new Promise(r=>setTimeout(r,3200)); document.querySelector('[data-mod-center-detail]')?.click(); await new Promise(r=>setTimeout(r,3600));})();"
                      : screenshotPage === 'create-fabric'
                        ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('versions'); openCreate({versionId:'26.3',loader:'fabric'}); await new Promise(r=>setTimeout(r,2800));})();"
                        : screenshotPage === 'create-dialog'
                          ? "(async()=>{await refreshInstances(); openCreate(); $('#modalLoader').value='fabric'; document.querySelector('[data-create-version-type=\"snapshot\"]')?.click(); state.createModProjects=[{id:'AANobbMI',title:'Sodium',author:'jellysquid3'},{id:'YL57xq9U',title:'Iris Shaders',author:'coderbot'}]; updateCreateModControls(); renderCreateModSelection(); await new Promise(r=>setTimeout(r,1600));})();"
                          : screenshotPage === 'create-runtime'
                            ? "(async()=>{await refreshInstances(); openCreate({loader:'fabric'}); await new Promise(r=>setTimeout(r,900)); setDownloadWizardStep(2); await new Promise(r=>setTimeout(r,700));})();"
                          : screenshotPage === 'create-review'
                            ? "(async()=>{await refreshInstances(); openCreate(); $('#modalLoader').value='fabric'; state.createModProjects=[{id:'AANobbMI',title:'Sodium',author:'jellysquid3'},{id:'YL57xq9U',title:'Iris Shaders',author:'coderbot'}]; updateCreateModControls(); renderCreateModSelection(); setDownloadWizardStep(3); await new Promise(r=>setTimeout(r,900));})();"
                          : screenshotPage === 'create-mod-library'
                            ? "(async()=>{await refreshInstances(); openCreate(); $('#modalLoader').value='fabric'; updateCreateModControls(); await openCreateModLibrary(); $('#createModLibrarySearch').value='sodium'; await searchCreateModLibrary(); document.querySelector('#createModLibraryResults [data-toggle-create-mod]')?.click(); await new Promise(r=>setTimeout(r,1000));})();"
                        : screenshotPage === 'launch'
                          ? "(async()=>{await refreshInstances(); if(state.instances[0]) openLaunchModal(state.instances[0].id);})();"
: screenshotPage === 'preview'
                          ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('mods'); $('#modLibrarySearch').value='sodium'; await loadModLibrary(true); await new Promise(r=>setTimeout(r,900)); const card=[...document.querySelectorAll('.mod-library-card')].find(el=>el.textContent.includes('Sodium')); card?.querySelector('[data-preview-mod]')?.click(); await new Promise(r=>setTimeout(r,1800));})();"
: screenshotPage === 'theme-light'
                          ? "(async()=>{await refreshInstances(); navigate('settings'); document.querySelector('[data-theme=\"light\"]')?.click(); await new Promise(r=>setTimeout(r,1200));})();"
: screenshotPage === 'theme-dark'
                          ? "(async()=>{await refreshInstances(); navigate('settings'); document.querySelector('[data-theme=\"dark\"]')?.click(); await new Promise(r=>setTimeout(r,500)); navigate('home'); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'light-theme-audit'
                          ? "(async()=>{navigate('settings'); applyTheme('light'); await new Promise(r=>setTimeout(r,250)); navigate('instances'); await new Promise(r=>setTimeout(r,250)); const read=(sel)=>{const e=document.querySelector(sel); if(!e)return null; const s=getComputedStyle(e); return {bg:s.backgroundColor,bgImage:s.backgroundImage,bgSize:s.backgroundSize,color:s.color,border:s.borderColor,appearance:s.appearance,disabled:Boolean(e.disabled),scheme:s.colorScheme};}; console.log('LIGHT_AUDIT '+JSON.stringify({instanceSort:read('#librarySort'),instanceFilter:read('#instanceFilter'),toolSelect:read('#toolInstanceSelect'),modpackSelect:read('#modpackGameVersion'),libraryBar:read('.library-v3-filterbar'),libraryRail:read('.library-v3-rail'),provider:read('.multiplayer-provider-badge'),terracottaStart:read('.terracotta-start-card'),stats:read('.download-catalog-stats span')})); await new Promise(r=>setTimeout(r,200));})();"
: screenshotPage === 'discover-light-audit'
                          ? "(async()=>{applyTheme('light'); navigate('discover'); switchDiscoverTab('versions'); await new Promise(r=>setTimeout(r,2200)); const read=(sel)=>{const e=document.querySelector(sel); if(!e)return null; const s=getComputedStyle(e); return {bg:s.backgroundColor,bgImage:s.backgroundImage,color:s.color,border:s.borderColor,boxShadow:s.boxShadow};}; console.log('DISCOVER_LIGHT_AUDIT '+JSON.stringify({body:read('.app-shell'),header:read('.download-hub-head'),tabs:read('#page-discover > .segmented'),tabActive:read('#page-discover > .segmented button.active'),panel:read('.version-browser'),chipGroup:read('#versionTypeFilter'),chipButton:read('#versionTypeFilter button'),chipActive:read('#versionTypeFilter button.active'),versionRow:read('.version-row'),inspector:read('.version-inspector'),brandCard:read('.brand-about-card')})); await new Promise(r=>setTimeout(r,300));})();"
: screenshotPage === 'settings-brand-light-audit'
                          ? "(async()=>{applyTheme('light'); navigate('settings'); await new Promise(r=>setTimeout(r,500)); const card=document.querySelector('.brand-about-card'); card?.scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,350)); console.log('BRAND_CARD_AUDIT '+JSON.stringify({hasSmall:Boolean(card?.querySelector('small')),text:card?.innerText||'',background:card?getComputedStyle(card).backgroundColor:null})); await new Promise(r=>setTimeout(r,250));})();"
: screenshotPage === 'modpack-forge'
                          ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('modpacks'); const data=await window.aether.modrinth.search({query:'Zombie Invade 100 Days',offset:0}); const hit=data.hits[0]; if(hit){Object.assign(hit, await window.aether.modrinth.details(hit.id)); openModpackModal(hit);} await new Promise(r=>setTimeout(r,1200));})();"
    : screenshotPage === 'tools-fullscreen'
                          ? "(async()=>{navigate('tools'); await queryEmbeddedSeedMap('Aether'); await new Promise(r=>setTimeout(r,8500)); setSeedMapFullscreen(true); await new Promise(r=>setTimeout(r,2500));})();"
    : screenshotPage === 'tools-zoom-in'
                          ? "(async()=>{navigate('tools'); await queryEmbeddedSeedMap('Aether'); await new Promise(r=>setTimeout(r,8000)); document.querySelector('#seedZoomIn')?.click(); await new Promise(r=>setTimeout(r,3000));})();"
    : screenshotPage === 'tools-zoom'
                          ? "(async()=>{navigate('tools'); await queryEmbeddedSeedMap('Aether'); await new Promise(r=>setTimeout(r,8000)); const frame=document.querySelector('#seedMapFrame'); const before=frame?.getURL(); document.querySelector('#seedZoomIn')?.click(); await new Promise(r=>setTimeout(r,1600)); const zoomed=frame?.getURL(); document.querySelector('#seedZoomOut')?.click(); await new Promise(r=>setTimeout(r,2500)); const after=frame?.getURL(); window.__zoomState={before,zoomed,after};})();"
: screenshotPage === 'tools-embedded'
                          ? "(async()=>{navigate('tools'); await queryEmbeddedSeedMap('Aether'); await new Promise(r=>setTimeout(r,10000));})();"
: screenshotPage === 'tools-seed-empty'
                          ? "(async()=>{navigate('tools'); switchToolsView('seed'); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'tools-seed-biome-open'
                          ? "(async()=>{navigate('tools'); switchToolsView('seed'); $('#seedBiomeToggle').click(); await new Promise(r=>setTimeout(r,200)); $('#seedBiomePanel').scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,350));})();"
: screenshotPage === 'window-controls-audit'
                          ? "(async()=>{await document.fonts.ready; const t=$('.titlebar').getBoundingClientRect(); const c=$('.window-controls').getBoundingClientRect(); const b=[...document.querySelectorAll('.window-btn')].map(x=>x.getBoundingClientRect().toJSON()); console.log('WINDOW_CONTROLS_AUDIT '+JSON.stringify({titlebar:t.toJSON(),controls:c.toJSON(),buttons:b,fontFamily:getComputedStyle(document.body).fontFamily,fontReady:document.fonts.check('16px \"HarmonyOS Sans\"')})); await new Promise(r=>setTimeout(r,200));})();"
: screenshotPage === 'tools-navigation-audit'
                          ? "(async()=>{navigate('tools'); const cards=[['#toolboxJava','toolsJavaView'],['#toolboxLogs','toolsLogsView'],['#toolboxSafeMode','toolsSafeView'],['#toolboxMemoryOptimize','toolsMemoryView'],['#toolboxWorldVault','toolsVaultView'],['#toolboxSeedExplorer','toolsSeedView']]; const audit=[]; for(const [selector] of cards){ document.querySelector(selector)?.click(); await new Promise(r=>setTimeout(r,240)); audit.push({card:selector,active:$('.tools-view-panel.active')?.id||'',backVisible:!$('#toolboxBack')?.classList.contains('hidden'),badgeHidden:$('#toolsBadge')?.classList.contains('hidden')}); document.querySelector('#toolboxBack')?.click(); await new Promise(r=>setTimeout(r,180)); audit.push({afterBack:$('.tools-view-panel.active')?.id||'',backHidden:$('#toolboxBack')?.classList.contains('hidden')}); } console.log('TOOLS_NAV_AUDIT '+JSON.stringify(audit)); await new Promise(r=>setTimeout(r,200));})();"
: screenshotPage === 'tools-seed-state-audit'
                          ? "(async()=>{navigate('tools'); switchToolsView('seed'); const info={seedText:'Audit Seed',normalizedSeed:'20261227',chunkbaseUrl:'https://www.chunkbase.com/apps/seed-map#seed=20261227',seedmapUrl:''}; state.seedQueryData=info; state.seedMapPlatform='java_26_3'; setSeedMapSummary(info.normalizedSeed,'java_26_3'); rememberSeed(info,'java_26_3'); const before={history:state.seedHistory.length,favorites:state.seedFavorites.length}; document.querySelector('#seedMapFavorite').click(); await new Promise(r=>setTimeout(r,150)); const favorited={active:document.querySelector('#seedMapFavorite').classList.contains('active'),favorites:state.seedFavorites.length,items:document.querySelectorAll('#seedFavoriteList .seed-history-item').length}; document.querySelector('#seedMapFavorite').click(); await new Promise(r=>setTimeout(r,150)); const unfavorited={active:document.querySelector('#seedMapFavorite').classList.contains('active'),favorites:state.seedFavorites.length}; const historyIndex=state.seedHistory.findIndex(x=>x.normalizedSeed==='20261227'); if(historyIndex>=0)state.seedHistory.splice(historyIndex,1); saveSeedCollections(); renderSeedCollections(); console.log('SEED_STATE_AUDIT '+JSON.stringify({before,favorited,unfavorited})); await new Promise(r=>setTimeout(r,200));})();"
: screenshotPage === 'tools-seed-12'
                          ? "(async()=>{navigate('tools'); await queryEmbeddedSeedMap('12'); await new Promise(r=>setTimeout(r,10000));})();"
: screenshotPage === 'tools-custom-search'
                          ? "(async()=>{navigate('tools'); $('#toolSeedInput').value='我的世界'; $('#seedMapSearchInline').click(); await new Promise(r=>setTimeout(r,10000));})();"
: screenshotPage === 'tools-feature-search'
                          ? "(async()=>{navigate('tools'); await queryEmbeddedSeedMap('Aether'); await new Promise(r=>setTimeout(r,9000)); $('#seedFeatureSearch').value='Village'; $('#seedFeatureSearchButton').click(); await new Promise(r=>setTimeout(r,1800));})();"
: screenshotPage === 'tools-biome-search'
                          ? "(async()=>{navigate('tools'); await queryEmbeddedSeedMap('Aether'); await new Promise(r=>setTimeout(r,9000)); $('#seedBiomeToggle').click(); await new Promise(r=>setTimeout(r,400)); document.querySelector('[data-biome-query=\"Plains\"]').click(); await new Promise(r=>setTimeout(r,1800));})();"
: screenshotPage === 'tools-biome-options'
                          ? "(async()=>{navigate('tools'); await queryEmbeddedSeedMap('Aether'); await new Promise(r=>setTimeout(r,9000)); $('#seedBiomeToggle').click(); await new Promise(r=>setTimeout(r,800));})();"
: screenshotPage === 'tools-reset'
                          ? "(async()=>{navigate('tools'); await queryEmbeddedSeedMap('Aether'); await new Promise(r=>setTimeout(r,9000)); navigate('home'); navigate('tools'); await new Promise(r=>setTimeout(r,700));})();"
: screenshotPage === 'home-insights'
                          ? "(async()=>{navigate('home'); state.playHistory=[{id:'1',instanceId:'demo',instanceName:'Aether Survival',mcVersion:'1.21.4',startedAt:'2026-11-01T10:12:00+08:00',endedAt:'2026-11-01T11:45:00+08:00',seconds:5580},{id:'2',instanceId:'demo2',instanceName:'Fabulously Optimized',mcVersion:'1.21.1',startedAt:'2026-10-29T20:30:00+08:00',endedAt:'2026-10-29T22:00:00+08:00',seconds:5400},{id:'3',instanceId:'demo',instanceName:'Aether Survival',mcVersion:'1.21.4',startedAt:'2026-11-01T19:20:00+08:00',endedAt:null,seconds:0}]; state.pinnedWorlds=[{instanceId:'demo',instanceName:'Aether Survival',mcVersion:'1.21.4',folderName:'Survival',name:'云杉海岸',seed:'1957729381'},{instanceId:'demo2',instanceName:'Fabulously Optimized',mcVersion:'1.21.1',folderName:'Creative',name:'樱花建筑档',seed:'-4172144997902289642'}]; state.calendarCursor=new Date(2026,10,1); state.selectedCalendarKey='2026-11-01'; renderPlayCalendar(); renderPinnedWorlds(); document.querySelector('.home-insights-grid').scrollIntoView({block:'start'}); await new Promise(r=>setTimeout(r,700));})();"
: screenshotPage === 'world-tools'
                          ? "(async()=>{await refreshInstances(); const i=state.instances[0]; if(i){state.worldInstanceId=i.id; openModal('worldsModal'); state.worlds=[{folderName:'Survival',name:'生存世界',seed:'1234567890123',modifiedAt:new Date().toISOString(),lastPlayed:null,size:1200},{folderName:'Creative',name:'创造测试',seed:'-987654321',modifiedAt:new Date(Date.now()-86400000).toISOString(),lastPlayed:null,size:900}]; renderWorldList(); $('#seedQueryInput').value='Aether'; await runSeedQuery();} await new Promise(r=>setTimeout(r,900));})();"
: screenshotPage === 'mod-updates'
                          ? "(async()=>{await refreshInstances(); const i=state.instances.find(x=>['fabric','forge','neoforge'].includes(x.loader))||state.instances[0]; if(i){await openModManager(i.id); state.modManager.installed=[{fileName:'sodium-old.jar',name:'Sodium 0.8.0',enabled:true,size:1120000,modifiedAt:new Date().toISOString()},{fileName:'jei-old.jar',name:'JEI 19.0',enabled:false,size:860000,modifiedAt:new Date().toISOString()}]; const report={checked:2,identified:2,unrecognized:0,upToDate:0,updates:[{projectId:'AANobbMI',currentFileName:'sodium-old.jar',currentName:'Sodium 0.8.0',latestName:'Sodium 0.9.3 for NeoForge 26.3',updateAvailable:true},{projectId:'ncrbBf3g',currentFileName:'jei-old.jar',currentName:'JEI 19.0',latestName:'JEI 20.1',updateAvailable:true}],items:[]}; state.modManager.updates=report.updates; state.modManager.updateReport=report; renderInstalledMods(); renderModUpdateReport(report); openModal('modUpdatesModal');} await new Promise(r=>setTimeout(r,900));})();"
: screenshotPage === 'instance-tools'
                          ? "(async()=>{await refreshInstances(); if(state.instances[0]) await openInstanceDetail(state.instances[0].id); await new Promise(r=>setTimeout(r,700));})();"
: screenshotPage === 'health-tool'
                          ? "(async()=>{await refreshInstances(); navigate('tools'); populateHealthInstances(); openModal('healthModal'); state.health.report={instanceId:state.instances[0].id,instanceName:'Fabric 1.21.4',mcVersion:'1.21.4',loader:'fabric',running:false,checkedAt:new Date().toISOString(),score:53,totalBytes:1854280192,fileCount:4632,truncated:false,cleanableBytes:73400320,categories:[{key:'mods',label:'模组',bytes:784334848,files:42},{key:'saves',label:'存档',bytes:624951296,files:814},{key:'resourcepacks',label:'资源包',bytes:230686720,files:18},{key:'shaderpacks',label:'光影',bytes:125829120,files:7},{key:'logs',label:'日志',bytes:46137344,files:6},{key:'config',label:'配置',bytes:41943040,files:111},{key:'other',label:'其他',bytes:1258291,files:3644}],topFiles:[{path:'mods/duplicate-example.jar',size:156237824,category:'mods'},{path:'saves/Survival/region/r.0.0.mca',size:92323840,category:'saves'},{path:'resourcepacks/Faithful-64x.zip',size:73400320,category:'resourcepacks'},{path:'shaderpacks/Complementary.zip',size:41943040,category:'shaderpacks'}],mods:{active:42,disabled:3,corrupt:1,duplicateIds:[{modId:'examplelib',files:['examplelib-1.jar','examplelib-2.jar']}],missingDependencies:[{requiredBy:'Example Mod',fileName:'example.jar',modId:'architectury',version:'>=9.0.0'}]},tempFiles:{count:3,bytes:12582912,preview:[]},launcherLogBytes:60817408,issues:[{severity:'error',title:'重复模组 ID：examplelib',detail:'examplelib-1.jar、examplelib-2.jar'},{severity:'error',title:'无法读取 broken-mod.jar',detail:'压缩包结构损坏，无法读取模组元数据。'},{severity:'warning',title:'缺少前置：architectury',detail:'Example Mod 需要 >=9.0.0'},{severity:'warning',title:'发现 3 个临时下载文件',detail:'可以安全释放 12 MB。'},{severity:'info',title:'3 个模组已停用',detail:'停用模组不会参与加载，但仍会占用磁盘空间。'}],recommendations:['同一个模组 ID 只保留一个启用版本，避免加载器拒绝启动。','在模组库中安装缺失的前置模组。','使用本页的“安全清理”删除未完成的临时文件。']}; renderHealthReport(state.health.report); await new Promise(r=>setTimeout(r,700));})();"
: screenshotPage === 'health-timing'
                          ? "(async()=>{await refreshInstances(); navigate('tools'); populateHealthInstances(); openModal('healthModal'); const started=performance.now(); await runHealthCheck(); window.__healthScanElapsed=Math.round(performance.now()-started); await new Promise(r=>setTimeout(r,300));})();"
: screenshotPage === 'health-confirm'
                          ? "(async()=>{await refreshInstances(); navigate('tools'); populateHealthInstances(); openModal('healthModal'); state.health.report={instanceId:state.instances[0].id,cleanableBytes:73400320}; cleanupHealthArtifacts(); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'health-cleaning'
                          ? "(async()=>{await refreshInstances(); navigate('tools'); populateHealthInstances(); openModal('healthModal'); renderHealthCleaning(68,'正在删除未完成的临时下载'); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'health-repair-ready'
                          ? "(async()=>{await refreshInstances(); navigate('tools'); populateHealthInstances(); openModal('healthModal'); state.health.lastRepair=null; state.health.report={instanceId:state.instances[0]?.id||'preview',instanceName:'Minecraft 26.4',mcVersion:'26.4',loader:'fabric',running:false,checkedAt:new Date().toISOString(),score:76,totalBytes:40265318,fileCount:107,truncated:false,cleanableBytes:0,categories:[{key:'mods',label:'模组',bytes:7444889,files:3},{key:'saves',label:'存档',bytes:22754099,files:39},{key:'resourcepacks',label:'资源包',bytes:291635,files:1},{key:'logs',label:'日志',bytes:25907,files:3},{key:'config',label:'配置',bytes:1843,files:5},{key:'other',label:'其他',bytes:9751756,files:56}],topFiles:[{path:'saves/New World/region/r.0.0.mca',size:12582912,category:'saves'},{path:'mods/sodium.jar',size:5242880,category:'mods'}],mods:{active:3,disabled:0,corrupt:0,corruptFiles:[],duplicateIds:[{modId:'duplicate-example',files:['example-new.jar','example-old.jar'],recommended:'example-new.jar'}],missingDependencies:[{requiredBy:'Sodium',fileName:'sodium.jar',modId:'fabric-block-getter-api-v2',version:'*'},{requiredBy:'Sodium',fileName:'sodium.jar',modId:'fabric-rendering-fluids-v1',version:'>=2.0.0'},{requiredBy:'Sodium',fileName:'sodium.jar',modId:'fabric-resource-loader-v1',version:'*'}]},tempFiles:{count:0,bytes:0,preview:[]},launcherLogBytes:0,issues:[{severity:'warning',title:'缺少前置：fabric-block-getter-api-v2',detail:'Sodium 需要 *'},{severity:'warning',title:'缺少前置：fabric-rendering-fluids-v1',detail:'Sodium 需要 >=2.0.0'},{severity:'warning',title:'缺少前置：fabric-resource-loader-v1',detail:'Sodium 需要 *'},{severity:'error',title:'重复模组 ID：duplicate-example',detail:'example-new.jar、example-old.jar'}],recommendations:['点击“修复发现的问题”自动安装兼容前置并隔离重复副本。']}; renderHealthReport(state.health.report); document.querySelector('#healthModal .modal').scrollTop=99999; await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'health-repaired'
                          ? "(async()=>{await refreshInstances(); navigate('tools'); populateHealthInstances(); openModal('healthModal'); const report={instanceId:state.instances[0]?.id||'preview',instanceName:'Minecraft 26.4',mcVersion:'26.4',loader:'fabric',running:false,checkedAt:new Date().toISOString(),score:96,totalBytes:40265318,fileCount:108,truncated:false,cleanableBytes:0,categories:[{key:'mods',label:'模组',bytes:7780000,files:4},{key:'saves',label:'存档',bytes:22754099,files:39},{key:'resourcepacks',label:'资源包',bytes:291635,files:1},{key:'logs',label:'日志',bytes:25907,files:3},{key:'config',label:'配置',bytes:1843,files:5},{key:'other',label:'其他',bytes:9751756,files:56}],topFiles:[{path:'saves/New World/region/r.0.0.mca',size:12582912,category:'saves'}],mods:{active:4,disabled:0,corrupt:0,corruptFiles:[],duplicateIds:[],missingDependencies:[]},tempFiles:{count:0,bytes:0,preview:[]},launcherLogBytes:0,issues:[{severity:'info',title:'仍有 1 个可选依赖未自动匹配',detail:'mysterylib 的来源无法确认' }],recommendations:['其余问题已自动修复。']}; state.health.lastRepair={installed:[{name:'Fabric API',fileName:'fabric-api-1.0.0.jar'}],quarantined:[{fileName:'example-old.jar',reason:'duplicate'}],kept:[{fileName:'example-new.jar',modId:'duplicate-example'}],unresolved:[{modId:'mysterylib'}],failed:[]}; renderHealthReport(report); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'safe-mode-tool'
                          ? "(async()=>{await refreshInstances(); window.__toolDebug={count:state.instances.length,ids:state.instances.map(i=>i.id)}; navigate('tools'); await openSafeModeTool(); window.__toolDebug.value=$('#safeModeInstance').value; window.__toolDebug.options=[...$('#safeModeInstance').options].map(o=>({value:o.value,text:o.textContent})); await new Promise(r=>setTimeout(r,700));})();"
: screenshotPage === 'world-vault-tool'
                          ? "(async()=>{await refreshInstances(); navigate('tools'); await openWorldVaultTool(); await new Promise(r=>setTimeout(r,700));})();"
: screenshotPage === 'memory-optimize-tool'
                          ? "(async()=>{navigate('tools'); openMemoryOptimizeTool(); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'memory-optimize-result'
                          ? "(async()=>{navigate('tools'); openMemoryOptimizeTool(); await runMemoryOptimization(); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'memory-settings'
                          ? "(async()=>{navigate('settings'); await new Promise(r=>setTimeout(r,250)); $('#optimizeMemoryBeforeLaunch')?.closest('.switch-row')?.scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,350));})();"
: screenshotPage === 'log-tool'
                          ? "(async()=>{await refreshInstances(); openLogTool(); await new Promise(r=>setTimeout(r,700));})();"
: screenshotPage === 'log-tool-result'
                          ? "(async()=>{await refreshInstances(); openLogTool(); renderCrashDiagnosis({instanceName:'Fabric 1.21.4',exitCode:1,summary:'检测到 2 个需要处理的问题',findings:[{severity:'critical',title:'模组冲突或缺少前置',detail:'日志显示模组注入、依赖解析或类加载失败。',evidence:'Missing or unsupported mandatory dependencies'},{severity:'warning',title:'文件访问权限冲突',detail:'游戏目录中的文件被占用。',evidence:'AccessDeniedException'}],suggestions:['检查最近安装的模组及其前置依赖。','关闭占用游戏目录的程序后重试。'],excerpt:'[13:42:01] ERROR Missing or unsupported mandatory dependencies: fabric-api; Mixin apply failed',logPath:'C:/preview/latest.log'}); await new Promise(r=>setTimeout(r,700));})();"
: screenshotPage === 'server-builder-tool'
                          ? "(async()=>{await refreshInstances(); navigate('tools'); await openServerBuilderTool(); await new Promise(r=>setTimeout(r,700));})();"
: screenshotPage === 'server-manager-tool'
                          ? "(async()=>{navigate('tools'); const server={name:'Aether 26.3 Server',folderName:'Aether 26.3 Server',mcVersion:'26.3',port:25567,onlineMode:false,running:false,jarBytes:52428800}; const settings={motd:'Aether 生存服',port:25567,maxPlayers:20,difficulty:'normal',gamemode:'survival',viewDistance:10,simulationDistance:10,spawnProtection:16,pvp:true,whiteList:true,enforceWhitelist:true,onlineMode:false,enableCommandBlock:true}; const backups=[{path:'C:/preview/backup.aetherbackup',fileName:'Aether-2026-12-16.aetherbackup',serverName:server.name,mcVersion:'26.3',worldName:'world',createdAt:new Date().toISOString(),size:83886080},{path:'C:/preview/backup2.aetherbackup',fileName:'Aether-2026-12-15.aetherbackup',serverName:server.name,mcVersion:'26.3',worldName:'world',createdAt:new Date(Date.now()-86400000).toISOString(),size:79691776}]; state.serverManager.servers=[server]; state.serverManager.folderName=server.folderName; $('#serverManagerSelect').innerHTML='<option value=\"'+server.folderName+'\">'+server.name+' · '+server.mcVersion+' · '+server.port+'</option>'; $('#serverManagerSelect').value=server.folderName; renderServerManagerDetails({server,settings,worldName:'world',worldReady:true,backups}); switchServerManagerTab('settings'); openModal('serverManagerModal'); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'server-manager-backups'
                          ? "(async()=>{navigate('tools'); const server={name:'Aether 26.3 Server',folderName:'Aether 26.3 Server',mcVersion:'26.3',port:25567,onlineMode:false,running:false,jarBytes:52428800}; const settings={motd:'Aether 生存服',port:25567,maxPlayers:20,difficulty:'normal',gamemode:'survival',viewDistance:10,simulationDistance:10,spawnProtection:16,pvp:true,whiteList:true,enforceWhitelist:true,onlineMode:false,enableCommandBlock:true}; const backups=[{path:'C:/preview/backup.aetherbackup',fileName:'Aether-2026-12-16.aetherbackup',serverName:server.name,mcVersion:'26.3',worldName:'world',createdAt:new Date().toISOString(),size:83886080},{path:'C:/preview/backup2.aetherbackup',fileName:'Aether-2026-12-15.aetherbackup',serverName:server.name,mcVersion:'26.3',worldName:'world',createdAt:new Date(Date.now()-86400000).toISOString(),size:79691776}]; state.serverManager.servers=[server]; state.serverManager.folderName=server.folderName; $('#serverManagerSelect').innerHTML='<option value=\"'+server.folderName+'\">'+server.name+' · '+server.mcVersion+' · '+server.port+'</option>'; $('#serverManagerSelect').value=server.folderName; renderServerManagerDetails({server,settings,worldName:'world',worldReady:true,backups}); switchServerManagerTab('backups'); openModal('serverManagerModal'); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'command-palette'
                          ? "(async()=>{navigate('home'); await new Promise(r=>setTimeout(r,600)); openCommandPalette(); await new Promise(r=>setTimeout(r,500));})();"
: (screenshotPage === 'update-redesign-dark' || screenshotPage === 'update-redesign-light')
                          ? `(async()=>{const theme=${JSON.stringify(screenshotPage === 'update-redesign-light' ? 'light' : 'dark')};applyTheme(theme);const now='2027-01-02T17:30:00.000Z';const version='2.2.2-fixed';const releaseUrl='https://github.com/hhxuamail-web/MC-Aerova-Launcher/releases/tag/v'+version;const asset={name:'Fengman-Aerova-'+version+'-setup.exe',url:releaseUrl,size:121024512,sha256:'6237f6e83b2eac686c49bb72b527792732f9936bb1ed15752dc179e0396e1929'};applyUpdateState({ok:true,status:'available',currentVersion:'2.2.2',latestVersion:version,updateAvailable:true,dismissed:false,fromCache:false,checkedAt:Date.now(),error:'',release:{version,tagName:'v'+version,title:'风满启动器 '+version,notes:'## 更新内容\\n- 修复浅色主题下版本筛选条仍为深色的问题\\n- 浅色主题面板、卡片与输入框改为更柔和的灰色层级\\n- 删除设置页品牌卡底部的长段说明文字\\n- 保留居中更新弹窗与清晰的大字号排版',htmlUrl:releaseUrl,publishedAt:now,prerelease:false,installer:asset},asset,releasePageUrl:releaseUrl});navigate('settings');await new Promise(r=>setTimeout(r,220));openModal('updateModal');applyUpdateDownloadProgress({status:'downloading',version,fileName:asset.name,bytes:82330624,totalBytes:asset.size,progress:68,speed:5242880});await new Promise(r=>setTimeout(r,450));const modal=document.querySelector('#updateModal .update-modal');const rect=modal.getBoundingClientRect();const style=getComputedStyle(modal);const notes=document.querySelector('#updateNotes');console.log('UPDATE_MODAL_AUDIT '+JSON.stringify({theme,rect:{left:Math.round(rect.left),top:Math.round(rect.top),width:Math.round(rect.width),height:Math.round(rect.height)},centerDelta:{x:Math.round(rect.left+rect.width/2-innerWidth/2),y:Math.round(rect.top+rect.height/2-innerHeight/2)},zoom:style.zoom,titleSize:getComputedStyle(document.querySelector('#updateModalTitle')).fontSize,notesSize:getComputedStyle(notes).fontSize,notesItems:notes.querySelectorAll('li').length}));})();`
: screenshotPage === 'update-available'
                          ? "(async()=>{const now=new Date().toISOString();const releaseUrl='https://github.com/hhxuamail-web/MC-Aerova-Launcher/releases/tag/v2.1.0';const assetUrl='https://github.com/hhxuamail-web/MC-Aerova-Launcher/releases/download/v2.1.0/Fengman-Aerova-2.1.0-setup.exe';const asset={name:'Fengman-Aerova-2.1.0-setup.exe',url:assetUrl,size:112454478,sha256:'139a6d81caaf3c27eb5385915626020917bca1c8300202155a41baf85864bd7b',downloadCount:128};applyUpdateState({ok:true,status:'available',currentVersion:'2.0.1',latestVersion:'2.1.0',updateAvailable:true,dismissed:false,fromCache:false,checkedAt:Date.now(),error:'',release:{version:'2.1.0',tagName:'v2.1.0',title:'风满启动器 2.1.0',notes:'## 更新内容\\n- 下载前检测 GitHub 连接\\n- 支持应用内下载、断点续传与 SHA-256 校验\\n- 校验通过后启动 Inno Setup 安装器',htmlUrl:releaseUrl,publishedAt:now,prerelease:false,installer:asset},asset,releasePageUrl:releaseUrl},{announce:true});navigate('settings');await new Promise(r=>setTimeout(r,350));})();"
: screenshotPage === 'update-settings'
                          ? "(async()=>{const now=new Date().toISOString();const releaseUrl='https://github.com/hhxuamail-web/MC-Aerova-Launcher/releases/tag/v2.1.0';const asset={name:'Fengman-Aerova-2.1.0-setup.exe',url:'https://github.com/hhxuamail-web/MC-Aerova-Launcher/releases/download/v2.1.0/Fengman-Aerova-2.1.0-setup.exe',size:112454478,sha256:'139a6d81caaf3c27eb5385915626020917bca1c8300202155a41baf85864bd7b'};applyUpdateState({ok:true,status:'available',currentVersion:'2.0.1',latestVersion:'2.1.0',updateAvailable:true,dismissed:false,release:{version:'2.1.0',tagName:'v2.1.0',title:'风满启动器 2.1.0',notes:'',htmlUrl:releaseUrl,publishedAt:now,installer:asset},asset,releasePageUrl:releaseUrl});navigate('settings');await new Promise(r=>setTimeout(r,250));document.querySelector('.launcher-update-section')?.scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,350));})();"
: screenshotPage === 'update-downloading'
                          ? "(async()=>{const now=new Date().toISOString();const releaseUrl='https://github.com/hhxuamail-web/MC-Aerova-Launcher/releases/tag/v2.1.0';const asset={name:'Fengman-Aerova-2.1.0-setup.exe',url:'https://github.com/hhxuamail-web/MC-Aerova-Launcher/releases/download/v2.1.0/Fengman-Aerova-2.1.0-setup.exe',size:112454478,sha256:'139a6d81caaf3c27eb5385915626020917bca1c8300202155a41baf85864bd7b'};applyUpdateState({ok:true,status:'available',currentVersion:'2.0.1',latestVersion:'2.1.0',updateAvailable:true,dismissed:false,release:{version:'2.1.0',tagName:'v2.1.0',title:'风满启动器 2.1.0',notes:'## 更新内容\\n- 支持在启动器内下载更新\\n- 校验 SHA-256 后更新安装器\\n- 保留用户实例和存档',htmlUrl:releaseUrl,publishedAt:now,installer:asset},asset,releasePageUrl:releaseUrl});navigate('settings');await new Promise(r=>setTimeout(r,180));openModal('updateModal');applyUpdateDownloadProgress({status:'downloading',version:'2.1.0',fileName:asset.name,bytes:60712448,totalBytes:112454478,progress:54,speed:5242880});await new Promise(r=>setTimeout(r,350));})();"
: screenshotPage === 'update-connecting'
                          ? "(async()=>{const now=new Date().toISOString();const releaseUrl='https://github.com/hhxuamail-web/MC-Aerova-Launcher/releases/tag/v2.1.0';const asset={name:'Fengman-Aerova-2.1.0-setup.exe',url:'https://github.com/hhxuamail-web/MC-Aerova-Launcher/releases/download/v2.1.0/Fengman-Aerova-2.1.0-setup.exe',size:112454478,sha256:'139a6d81caaf3c27eb5385915626020917bca1c8300202155a41baf85864bd7b'};applyUpdateState({ok:true,status:'available',currentVersion:'2.0.1',latestVersion:'2.1.0',updateAvailable:true,dismissed:false,release:{version:'2.1.0',tagName:'v2.1.0',title:'风满启动器 2.1.0',notes:'## 更新内容\\n- 下载前检测 GitHub 连接\\n- 支持断点续传与 SHA-256 校验',htmlUrl:releaseUrl,publishedAt:now,installer:asset},asset,releasePageUrl:releaseUrl});navigate('settings');await new Promise(r=>setTimeout(r,180));openModal('updateModal');applyUpdateDownloadProgress({status:'connecting',version:'2.1.0',fileName:asset.name});await new Promise(r=>setTimeout(r,350));})();"
: screenshotPage === 'ui-interaction-audit'
                          ? "(async()=>{navigate('home'); await new Promise(r=>setTimeout(r,200)); const sidebar=document.querySelector('.sidebar'); const navActive=document.querySelector('.sidebar .nav-item.active')?.dataset.page; openCommandPalette('体检'); await new Promise(r=>setTimeout(r,150)); const filtered=[...document.querySelectorAll('#commandResults .command-item strong')].map(el=>el.textContent); $('#commandPaletteInput').value='服务器'; $('#commandPaletteInput').dispatchEvent(new Event('input',{bubbles:true})); await new Promise(r=>setTimeout(r,100)); const serverCommands=[...document.querySelectorAll('#commandResults .command-item strong')].map(el=>el.textContent); closeModal('commandPaletteModal'); const deck=document.querySelector('#heroDeckLaunch'); console.log('UI_AUDIT '+JSON.stringify({sidebar:Boolean(sidebar),navItems:document.querySelectorAll('.sidebar .nav-item').length,navActive,filtered,serverCommands,heroDeckDisabled:deck?.disabled,heroDeckLabel:deck?.textContent?.trim()})); await new Promise(r=>setTimeout(r,300));})();"
: screenshotPage === 'ui-drag-audit'
                          ? "(async()=>{navigate('instances'); await new Promise(r=>setTimeout(r,350)); const image=document.querySelector('.instance-v3-icon img')||document.querySelector('img'); const event=new DragEvent('dragstart',{bubbles:true,cancelable:true}); image.dispatchEvent(event); console.log('UI_DRAG_AUDIT '+JSON.stringify({found:Boolean(image),userDrag:image?getComputedStyle(image).webkitUserDrag:null,prevented:event.defaultPrevented})); await new Promise(r=>setTimeout(r,300));})();"
: screenshotPage === 'ui-theme-audit'
                          ? "(async()=>{navigate('home'); openCommandPalette(''); const themes=[...document.querySelectorAll('#themeOptions [data-theme]')].map(el=>el.dataset.theme); const audit=[]; for(const theme of themes){applyTheme(theme); await new Promise(r=>setTimeout(r,260)); const rootStyle=getComputedStyle(document.documentElement); audit.push({theme,accent:rootStyle.getPropertyValue('--lime').trim(),rgb:rootStyle.getPropertyValue('--accent-rgb').trim(),navAccent:getComputedStyle(document.querySelector('.nav-item.active')).boxShadow.split(')')[0],palette:getComputedStyle(document.querySelector('.command-palette')).borderColor,primary:getComputedStyle(document.querySelector('#heroDeckLaunch')).backgroundColor});} applyTheme('dark'); console.log('UI_THEME_AUDIT '+JSON.stringify(audit)); await new Promise(r=>setTimeout(r,300));})();"
: screenshotPage === 'download-queue'
                          ? "(async()=>{navigate('discover'); switchDiscoverTab('versions'); const now=Date.now(); state.tasks.set('a',{id:'a',kind:'install',title:'Minecraft 1.20.6',stage:'下载运行库',detail:'18.4 MB / 25.3 MB',progress:58,bytes:18400000,totalBytes:25300000,cachedBytes:6200000,networkBytes:12200000,speed:4820000,status:'running',startedAt:now}); state.tasks.set('b',{id:'b',kind:'install',title:'Minecraft 26.4-snapshot-7',stage:'读取模组元数据',detail:'正在校验运行库缓存',progress:31,bytes:0,totalBytes:0,speed:0,status:'running',startedAt:now-1000}); state.tasks.set('c',{id:'c',kind:'install',title:'Minecraft 1.15.1',stage:'完成',detail:'实例已准备就绪',progress:10,status:'success',startedAt:now-2000}); state.activeTaskId='a'; state.latestTaskStartedAt=now; openModal('downloadManagerModal'); renderDownloadQueue(); await new Promise(r=>setTimeout(r,400));})();"
: screenshotPage === 'download-detail'
                          ? "(async()=>{navigate('discover'); switchDiscoverTab('versions'); const now=Date.now(); state.tasks.set('a',{id:'a',kind:'install',title:'Minecraft 1.20.6',stage:'下载运行库',detail:'lwjgl-3.3.3-natives-windows.jar · 18.4 MB / 25.3 MB',progress:58,bytes:18400000,totalBytes:25300000,cachedBytes:6200000,networkBytes:12200000,sourceLabel:'BMCLAPI + Mojang / Aliyun 回退',speed:4820000,status:'running',startedAt:now-124000}); state.downloadHistories.set('a',[{time:now-124000,stage:'解析版本',detail:'Minecraft 1.20.6 · 原版',progress:3,status:'running'},{time:now-121000,stage:'读取资源索引',detail:'已载入 3,885 项资源',progress:9,status:'running'},{time:now-116000,stage:'下载游戏本体',detail:'1.20.6 · 25.3 MB',progress:11,status:'running'},{time:now-98000,stage:'下载运行库',detail:'运行库 12/54',progress:26,status:'running'},{time:now-48000,stage:'下载运行库',detail:'运行库 38/54',progress:47,status:'running'},{time:now,stage:'下载运行库',detail:'lwjgl-3.3.3-natives-windows.jar · 18.4 MB / 25.3 MB',progress:58,status:'running'}]); openDownloadDetail('a'); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'ui-performance-audit'
                          ? "(async()=>{navigate('discover'); switchDiscoverTab('versions'); const now=Date.now(); for(let i=0;i<8;i++){state.tasks.set('perf-'+i,{id:'perf-'+i,kind:'install',title:'性能审计任务 '+(i+1),stage:'下载游戏文件',detail:'准备中',currentFile:'asset-'+i+'.jar',progress:0,bytes:0,totalBytes:25300000,speed:0,status:'running',startedAt:now-i*10,updatedAt:now,revision:1});} state.activeTaskId='perf-0'; state.latestTaskStartedAt=now; openModal('downloadManagerModal'); renderDownloadQueue(); const metrics=window.__aetherTaskUiMetrics; const before={scheduled:metrics.scheduled,flushes:metrics.flushes,structures:metrics.listStructures}; const firstNode=document.querySelector('[data-task-id=\"perf-0\"]'); const expected={}; for(let i=0;i<240;i++){const id='perf-'+(i%8);const task=state.tasks.get(id);const next={...task,progress:(i%100)+1,bytes:((i%100)+1)*250000,speed:1024000+i,revision:i+2,updatedAt:Date.now()};expected[id]=next.progress;mergeTaskSnapshot(next);scheduleTaskUiFlush(id);} await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); const statuses=[...document.querySelectorAll('.task-v3-item[data-task-id]')].map(node=>({id:node.dataset.taskId,status:node.querySelector('[data-task-field=\"status\"]')?.textContent||'',sameNode:node.dataset.taskId!=='perf-0'||node===firstNode})); window.__performanceAudit={scheduled:metrics.scheduled-before.scheduled,flushes:metrics.flushes-before.flushes,maxBatch:metrics.maxBatch,structureRebuilds:metrics.listStructures-before.structures,sameFirstNode:firstNode===document.querySelector('[data-task-id=\"perf-0\"]'),statuses,expected}; await new Promise(r=>setTimeout(r,350));})();"
: screenshotPage === 'migration-tool'
                          ? "(async()=>{await refreshInstances(); navigate('instances'); $('#toolInstanceSelect').value=state.instances[0].id; await openMigrationTool(); state.migration.plan={source:{id:state.instances[0].id,name:'Fabric 1.21.4',mcVersion:'1.21.4',loader:'fabric',loaderVersion:'0.18.3'},target:{mcVersion:'1.21.1',loader:'fabric'},mods:{total:8,enabled:8,disabled:0,compatible:[{projectId:'sodium',fileName:'sodium-old.jar',name:'Sodium',targetVersionName:'0.8.13',targetFileName:'sodium-fabric-0.8.13+mc1.21.1.jar'},{projectId:'iris',fileName:'iris-old.jar',name:'Iris Shaders',targetVersionName:'1.10.5',targetFileName:'iris-fabric-1.10.5+mc1.21.1.jar'},{projectId:'modmenu',fileName:'modmenu-old.jar',name:'Mod Menu',targetVersionName:'15.0.2',targetFileName:'modmenu-15.0.2.jar'}],incompatible:[{projectId:'legacy',fileName:'legacy.jar',name:'Legacy Biome API',reason:'没有找到兼容 Minecraft 1.21.1 和 Fabric 的模组文件'}],unknown:[{fileName:'custom-fork.jar',name:'Custom Fork',reason:'Modrinth 无法通过文件哈希识别此模组'}],disabledItems:[]}}; renderMigrationPlan(state.migration.plan); await new Promise(r=>setTimeout(r,700));})();"
: screenshotPage === 'migration-live-plan'
                          ? "(async()=>{await refreshInstances(); navigate('instances'); const source=state.instances.find(i=>i.loader==='fabric')||state.instances[0]; $('#toolInstanceSelect').value=source.id; await openMigrationTool(); selectMigrationSource(source.id); $('#migrationVersion').value='1.21.1'; $('#migrationLoader').value='fabric'; updateMigrationTargetDefaults(); await new Promise(r=>setTimeout(r,1200)); await runMigrationPlan(); window.__migrationLivePlan=state.migration.plan; await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'backup'
                          ? "(async()=>{await refreshInstances(); if(state.instances[0]){state.detailInstanceId=state.instances[0].id; await openBackupModal();} await new Promise(r=>setTimeout(r,900));})();"
: screenshotPage === 'diagnosis'
                          ? "(async()=>{await refreshInstances(); if(state.instances[0]) await openCrashDiagnosis(state.instances[0].id, 1); await new Promise(r=>setTimeout(r,900));})();"
: screenshotPage === 'modpacks-page-2'
                          ? "(async()=>{navigate('discover'); switchDiscoverTab('modpacks'); await new Promise(r=>setTimeout(r,4500)); document.querySelector('#modpackPages [data-page-target=\"2\"]')?.click(); await new Promise(r=>setTimeout(r,4500));})();"
: screenshotPage === 'library-page-2'
                          ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('mods'); await new Promise(r=>setTimeout(r,3500)); document.querySelector('#modLibraryPages [data-page-target=\"2\"]')?.click(); await new Promise(r=>setTimeout(r,4500));})();"
: screenshotPage === 'modpacks-fixture'
                          ? "(async()=>{navigate('discover'); switchDiscoverTab('modpacks'); state.modpacks=[{title:'Zombie Invade 100 Days',description:'僵尸入侵 100 天，高版本生存挑战整合包，包含战斗、探索与多人内容。',iconUrl:'',downloads:15400000,gameVersions:['1.20.1'],loader:'forge',supported:true,categories:['forge','challenging']},{title:'Cobblemon Official Modpack [Fabric]',description:'The official modpack of the Cobblemon mod, for Fabric!',iconUrl:'',downloads:11500000,gameVersions:['1.21.1'],loader:'fabric',supported:true,categories:['fabric']},{title:'Fabulously Optimized',description:'Beautiful graphics, speedy performance and familiar features in a simple package.',iconUrl:'',downloads:19400000,gameVersions:['1.21.4'],loader:'fabric',supported:true,categories:['fabric']}]; renderModpacks(); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'modpack-gallery'
                          ? "(async()=>{await refreshInstances(); navigate('discover'); switchDiscoverTab('modpacks'); const data=await window.aether.modrinth.search({query:'Fabulously Optimized',offset:0}); const hit=data.hits[0]; if(hit){Object.assign(hit, await window.aether.modrinth.details(hit.id)); openModpackModal(hit);} await new Promise(r=>setTimeout(r,700)); document.querySelectorAll('#modpackThumbs button')[2]?.click(); await new Promise(r=>setTimeout(r,900));})();"
: screenshotPage === 'multiplayer-provider'
                          ? "(async()=>{navigate('multiplayer'); state.multiplayer.tab='rooms'; renderMultiplayer(); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'multiplayer-guide'
                          ? "(async()=>{navigate('multiplayer'); state.multiplayer.tab='rooms'; renderMultiplayer(); openModal('terracottaGuideModal'); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'multiplayer-theme-audit'
                          ? "(async()=>{navigate('multiplayer'); state.multiplayer.tab='rooms'; renderMultiplayer(); const themes=['dark','light']; window.__terracottaThemeAudit=[]; for(const theme of themes){applyTheme(theme); await new Promise(r=>setTimeout(r,30)); const shell=document.querySelector('.terracotta-shell'); const button=document.querySelector('.terracotta-primary'); const logo=document.querySelector('.terracotta-logo-main'); window.__terracottaThemeAudit.push({theme,accent:getComputedStyle(document.documentElement).getPropertyValue('--lime').trim(),shell:getComputedStyle(shell).backgroundImage,button:getComputedStyle(button).backgroundImage,logoLoaded:Boolean(logo?.complete&&logo?.naturalWidth)});} applyTheme('dark'); await new Promise(r=>setTimeout(r,300));})();"
: screenshotPage === 'multiplayer-waiting'
                          ? "(async()=>{navigate('multiplayer'); await new Promise(r=>setTimeout(r,1200)); state.multiplayer.provider='terracotta'; state.multiplayer.service={running:true,installed:true,version:'0.4.2'}; state.multiplayer.roomState={state:'waiting',index:1}; renderMultiplayer(); await new Promise(r=>setTimeout(r,500));})();"
: screenshotPage === 'multiplayer-live'
                          ? "(async()=>{navigate('multiplayer'); await window.aether.multiplayer.stop().catch(()=>{}); await startTerracotta(); await refreshMultiplayer(); await new Promise(r=>setTimeout(r,700));})();"
: screenshotPage === 'multiplayer-servers'
                          ? "(async()=>{navigate('multiplayer'); state.multiplayer.tab='servers'; renderMultiplayer(); await new Promise(r=>setTimeout(r,500));})();"
                          : `navigate(${JSON.stringify(screenshotPage)});`;
            await mainWindow.webContents.executeJavaScript(pageScript);
            await new Promise((resolve) => setTimeout(resolve, screenshotPage === 'modpacks' ? 9000 : screenshotPage === 'mods' ? 4200 : screenshotPage === 'library' ? 5200 : screenshotPage === 'create-fabric' ? 4200 : screenshotPage === 'preview' ? 6500 : screenshotPage === 'modpack-forge' ? 8500 : 900));
          }
          if (screenshotPage) {
            const debug = await mainWindow.webContents.executeJavaScript(`JSON.stringify({ pages: [...document.querySelectorAll('.page')].map(p => ({ id: p.id, cls: p.className, display: getComputedStyle(p).display, height: p.offsetHeight, rect: p.getBoundingClientRect().toJSON() })), pagination: [...document.querySelectorAll('.pagination-v2')].map(p => ({ id: p.id, text: p.innerText, buttons: [...p.querySelectorAll('.pagination-page')].map(b => ({ page: b.dataset.pageTarget, active: b.classList.contains('active'), disabled: b.disabled })) })), content: { scrollTop: document.querySelector('.content').scrollTop, height: document.querySelector('.content').offsetHeight }, seedMap: (() => { const frame = document.querySelector('#seedMapFrame'); const loading = document.querySelector('#seedMapLoading'); const empty = document.querySelector('#seedMapEmpty'); return { frame: frame?.getBoundingClientRect().toJSON() || null, frameDisplay: frame ? getComputedStyle(frame).display : null, loading: loading ? getComputedStyle(loading).display : null, empty: empty ? getComputedStyle(empty).display : null, seedInput: document.querySelector('#toolSeedInput')?.value || '', featureInput: document.querySelector('#seedFeatureSearch')?.value || '', currentSeed: document.querySelector('#seedMapCurrentSeed')?.textContent || '', status: document.querySelector('#seedMapStatus')?.textContent || '' }; })(), terracottaThemeAudit: window.__terracottaThemeAudit || null, healthScanElapsed: window.__healthScanElapsed || null, migrationLivePlan: window.__migrationLivePlan || null, toolDebug: window.__toolDebug || null, launcherUpdate: state.updates.data ? { status: state.updates.data.status, currentVersion: state.updates.data.currentVersion, latestVersion: state.updates.data.latestVersion, updateAvailable: state.updates.data.updateAvailable, dismissed: state.updates.data.dismissed } : null, confirmZ: (()=>{const el=document.querySelector('#confirmModal');return el?{open:el.classList.contains('open'),z:getComputedStyle(el).zIndex}:null;})(), zoomState: window.__zoomState || null, staleTaskStatus: window.__staleTaskStatus || null, performanceAudit: window.__performanceAudit || null, liveDownload: [...state.tasks.values()].map(task=>({id:task.id,title:task.title,stage:task.stage,detail:task.detail,progress:task.progress,bytes:task.bytes,totalBytes:task.totalBytes,networkBytes:task.networkBytes,speed:task.speed,status:task.status,currentFile:task.currentFile,revision:task.revision})), liveDownloadComplete: window.__liveDownloadComplete || null, liveDownloadError: window.__liveDownloadError || null, error: window.__lastError || null })`);
            console.log('SCREENSHOT_DEBUG', debug);
            if (screenshotTheme === 'light') {
              const lightAudit = await mainWindow.webContents.executeJavaScript('(' + runLightAudit.toString() + ')()');
              console.log('LIGHT_SURFACE_AUDIT', JSON.stringify(lightAudit));
            }
          }
          const image = await mainWindow.webContents.capturePage();
          await fs.mkdir(path.dirname(screenshotPath), { recursive: true });
          await fs.writeFile(screenshotPath, image.toPNG());
        } catch (error) {
          console.error(error);
        } finally {
          app.quit();
        }
      }, 5000);
    });
  }

  mainWindow.on('maximize', () => send('window:maximized', true));
  mainWindow.on('unmaximize', () => send('window:maximized', false));
  mainWindow.on('closed', () => { mainWindow = null; });
}

function registerIpc() {
  ipcMain.handle('app:bootstrap', async () => {
    const settings = settingsStore.get();
    let versions = null;
    let versionError = null;
    let instances = [];
    try { versions = await minecraft.getVersionCatalog(); } catch (error) { versionError = error.message; }
    try { instances = await minecraft.listInstances(); } catch {}
    let java = null;
    try { java = await minecraft.detectJava(); } catch {}
    return {
      settings,
      versions,
      versionError,
      instances,
      java,
      account: accountService?.getPublicAccount() || { type: 'offline' },
      accountStorage: accountService?.getStorageState() || { available: false, warning: '' },
      microsoftClientId: accountService?.clientId || null,
      playHistory: playHistory?.list() || [],
      gameRoot: gameRootFromSettings(settings),
      platform: process.platform,
      appVersion: app.getVersion()
    };
  });

  ipcMain.handle('versions:list', async (_event, force) => minecraft.getVersionCatalog(Boolean(force)));
  ipcMain.handle('versions:details', async (_event, versionId) => minecraft.getVersionDownloadInfo(versionId));
  ipcMain.handle('updates:get-state', async () => updateService?.getState() || null);
  ipcMain.handle('updates:check', async () => {
    const state = await updateService.check({ force: true });
    return state;
  });
  ipcMain.handle('updates:dismiss', async (_event, version) => updateService?.dismiss(version) || null);
  ipcMain.handle('updates:open-download', async () => {
    const url = updateService?.downloadUrl();
    if (!url) throw new Error('当前没有可下载的新版本');
    await shell.openExternal(url);
    return true;
  });
  ipcMain.handle('updates:open-release', async () => {
    const url = updateService?.releasePageUrl();
    if (!url) throw new Error('当前没有可查看的发布页面');
    await shell.openExternal(url);
    return true;
  });
  ipcMain.handle('updates:download', async () => {
    const result = await downloadUpdateInstaller();
    return {
      ok: true,
      version: result.version,
      name: result.name,
      size: result.size,
      sha256: result.sha256
    };
  });
  ipcMain.handle('updates:cancel-download', async () => {
    updateDownloadController?.abort();
    return Boolean(updateDownloadController);
  });
  ipcMain.handle('updates:install', async () => launchDownloadedInstaller());
  ipcMain.handle('tasks:get', async (_event, taskId) => tasks.get(taskId));
  ipcMain.handle('tasks:list', async () => tasks.list());
  ipcMain.handle('tasks:pause', async (_event, taskId) => tasks.pause(taskId));
  ipcMain.handle('tasks:resume', async (_event, taskId) => tasks.resume(taskId));
  ipcMain.handle('tasks:cancel', async (_event, taskId) => tasks.requestCancel(taskId));
  ipcMain.handle('loaders:list', async (_event, mcVersion, loader) => minecraft.getLoaderVersions(mcVersion, loader));
  ipcMain.handle('java:list', async () => minecraft.listJavaRuntimes());
  ipcMain.handle('java:prepare-instance', async (_event, id) => minecraft.prepareInstanceJava(id));
  ipcMain.handle('microsoft:account', async () => accountService.getPublicAccount());
  ipcMain.handle('microsoft:account-refresh', async () => accountService.refreshAccount());
  ipcMain.handle('microsoft:login-start', async () => {
    if (activeMicrosoftLogin || microsoftLoginStarting) throw new Error('已有微软登录正在进行');
    microsoftLoginStarting = true;
    try {
      const device = await accountService.startDeviceLogin();
      const loginId = crypto.randomUUID();
      const login = { id: loginId, cancelled: false };
      activeMicrosoftLogin = login;
      accountService.completeDeviceLogin(device.deviceCode, device.interval, device.expiresIn, () => login.cancelled)
        .then(({ account, persistence }) => {
          if (!login.cancelled) send('microsoft:login-complete', { account, persistence });
        })
        .catch((error) => {
          if (!login.cancelled) send('microsoft:login-error', { message: error.message, details: error.details || '' });
        })
        .finally(() => {
          if (activeMicrosoftLogin?.id === loginId) activeMicrosoftLogin = null;
        });
      return { loginId, userCode: device.userCode, verificationUri: device.verificationUri, expiresIn: device.expiresIn, message: device.message };
    } finally {
      microsoftLoginStarting = false;
    }
  });
  ipcMain.handle('microsoft:login-cancel', async () => {
    if (activeMicrosoftLogin) activeMicrosoftLogin.cancelled = true;
    activeMicrosoftLogin = null;
    return true;
  });
  ipcMain.handle('microsoft:logout', async () => {
    await accountService.logout();
    return { type: 'offline' };
  });
  ipcMain.handle('instances:list', async () => minecraft.listInstances());
  ipcMain.handle('instances:create', async (_event, payload) => minecraft.createInstance(payload));
  ipcMain.handle('instances:delete', async (_event, id) => minecraft.deleteInstance(id));
  ipcMain.handle('instances:repair', async (_event, id) => minecraft.repairInstance(id));
  ipcMain.handle('instances:set-java', async (_event, id, javaPath) => minecraft.setInstanceJava(id, javaPath));
  ipcMain.handle('instances:languages', async (_event, id) => minecraft.getInstanceLanguages(id));
  ipcMain.handle('instances:set-language', async (_event, id, languageCode) => minecraft.setInstanceLanguage(id, languageCode));
  ipcMain.handle('instances:servers', async (_event, id) => minecraft.listInstanceServers(id));
  ipcMain.handle('instances:save-server', async (_event, id, payload) => minecraft.saveInstanceServer(id, payload || {}));
  ipcMain.handle('instances:delete-server', async (_event, id, index) => minecraft.deleteInstanceServer(id, index));
  ipcMain.handle('instances:set-jvm-args', async (_event, id, jvmArgs) => minecraft.setInstanceJvmArgs(id, jvmArgs));
  ipcMain.handle('instances:set-memory', async (_event, id, memory) => minecraft.setInstanceMemory(id, memory));
  ipcMain.handle('instances:clone', async (_event, id) => minecraft.cloneInstance(id));
  ipcMain.handle('instances:export', async (_event, id) => {
    const instance = await minecraft.getInstance(id);
    const date = new Date().toISOString().slice(0, 10);
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出风满实例',
      defaultPath: path.join(app.getPath('documents'), safeName(instance.name) + '-' + date + '.aetherpack'),
      filters: [{ name: '风满实例包', extensions: ['aetherpack'] }]
    });
    if (result.canceled || !result.filePath) return null;
    const destination = result.filePath.toLowerCase().endsWith('.aetherpack') ? result.filePath : result.filePath + '.aetherpack';
    return minecraft.exportInstance(id, destination);
  });
  ipcMain.handle('instances:import', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '导入风满实例包',
      properties: ['openFile'],
      filters: [{ name: '风满实例包', extensions: ['aetherpack', 'zip'] }]
    });
    if (result.canceled || !result.filePaths?.[0]) return null;
    return minecraft.importInstance(result.filePaths[0]);
  });
  ipcMain.handle('instances:backup', async (_event, id) => minecraft.createInstanceBackup(id));
  ipcMain.handle('instances:backups', async (_event, id) => minecraft.listInstanceBackups(id));
  ipcMain.handle('instances:restore-backup', async (_event, id, backupPath) => minecraft.restoreInstanceBackup(id, backupPath));
  ipcMain.handle('instances:diagnose', async (_event, id, code) => minecraft.diagnoseInstance(id, code));
  ipcMain.handle('instances:health', async (_event, id) => minecraft.inspectInstanceHealth(id));
  ipcMain.handle('instances:repair-health', async (_event, id) => modrinth.repairInstanceHealth(id));
  ipcMain.handle('instances:cleanup-health', async (_event, id) => minecraft.cleanupInstanceHealthArtifacts(id));
  ipcMain.handle('instances:list-mods', async (_event, id) => minecraft.listInstanceMods(id));
  ipcMain.handle('instances:import-local-mods', async (_event, id) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '导入本地模组',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Minecraft 模组', extensions: ['jar'] }]
    });
    if (result.canceled || !result.filePaths?.length) return null;
    return minecraft.importLocalMods(id, result.filePaths);
  });
  ipcMain.handle('instances:list-worlds', async (_event, id) => minecraft.listInstanceWorlds(id));
  ipcMain.handle('worlds:pinned-list', async () => listPinnedWorlds());
  ipcMain.handle('worlds:set-pinned', async (_event, payload) => setPinnedWorld(payload || {}));
  ipcMain.handle('instances:backup-world', async (_event, id, folderName) => minecraft.backupInstanceWorld(id, folderName));
  ipcMain.handle('instances:world-backups', async (_event, id) => minecraft.listWorldBackups(id));
  ipcMain.handle('instances:backup-all-worlds', async (_event, id) => minecraft.backupAllInstanceWorlds(id));
  ipcMain.handle('instances:restore-world-backup', async (_event, id, backupPath) => minecraft.restoreInstanceWorldBackup(id, backupPath));
  ipcMain.handle('instances:safe-mode-status', async (_event, id) => minecraft.getSafeModeStatus(id));
  ipcMain.handle('instances:disable-mods', async (_event, id) => minecraft.disableInstanceMods(id));
  ipcMain.handle('instances:restore-mods', async (_event, id) => minecraft.restoreInstanceMods(id));
  ipcMain.handle('instances:launch-safe-mode', async (_event, id, overrides) => {
    await optimizeMemoryBeforeLaunchIfEnabled();
    return minecraft.launchInstanceSafeMode(id, overrides || {});
  });
  ipcMain.handle('instances:seed-info', async (_event, value) => minecraft.seedInfo(value));
  ipcMain.handle('instances:set-mod-enabled', async (_event, id, fileName, enabled) => minecraft.setInstanceModEnabled(id, fileName, enabled));
  ipcMain.handle('instances:delete-mod', async (_event, id, fileName) => minecraft.deleteInstanceMod(id, fileName));
  ipcMain.handle('instances:details', async (_event, id) => minecraft.getInstanceDetails(id));
  ipcMain.handle('instances:read-log', async (_event, id) => minecraft.readInstanceLog(id));
  ipcMain.handle('instances:open-subfolder', async (_event, id, name) => {
    const folder = await minecraft.openInstanceSubfolder(id, name);
    const error = await shell.openPath(folder);
    if (error) throw new Error(error);
    return true;
  });
  ipcMain.handle('instances:launch', async (_event, id, overrides = {}) => launchTrackedInstance(id, overrides));
  ipcMain.handle('instances:open-folder', async (_event, id) => {
    const folder = await minecraft.openInstanceFolder(id);
    const error = await shell.openPath(folder);
    if (error) throw new Error(error);
    return true;
  });

  ipcMain.handle('settings:update', async (_event, patch) => {
    const allowed = ['playerName', 'downloadSource', 'customMirror', 'gameDirectory', 'javaPath', 'maxMemory', 'minMemory', 'closeOnLaunch', 'optimizeMemoryBeforeLaunch', 'concurrency', 'themeColor', 'multiplayerServerAddress'];
    const safePatch = {};
    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(patch || {}, key)) safePatch[key] = patch[key];
    }
    if (safePatch.maxMemory) safePatch.maxMemory = Math.max(512, Math.min(32768, Number(safePatch.maxMemory)));
    if (safePatch.minMemory) safePatch.minMemory = Math.max(256, Math.min(8192, Number(safePatch.minMemory)));
    if (safePatch.concurrency) safePatch.concurrency = Math.max(1, Math.min(32, Number(safePatch.concurrency)));
    if (Object.prototype.hasOwnProperty.call(safePatch, 'optimizeMemoryBeforeLaunch')) safePatch.optimizeMemoryBeforeLaunch = Boolean(safePatch.optimizeMemoryBeforeLaunch);
    if (safePatch.downloadSource && !['auto', 'official', 'bmclapi', 'custom'].includes(safePatch.downloadSource)) {
      delete safePatch.downloadSource;
    }
    if (safePatch.themeColor && !['dark', 'light'].includes(safePatch.themeColor)) {
      delete safePatch.themeColor;
    }
    if (safePatch.multiplayerServerAddress) {
      try {
        safePatch.multiplayerServerAddress = normalizeServerAddress(safePatch.multiplayerServerAddress);
      } catch {
        delete safePatch.multiplayerServerAddress;
      }
    }
    const oldRoot = gameRootFromSettings(settingsStore.get());
    const settings = settingsStore.set(safePatch);
    const newRoot = gameRootFromSettings(settings);
    if (oldRoot !== newRoot) await createServices();
    return settings;
  });

  ipcMain.handle('settings:pick-directory', async (_event, type) => {
    if (type === 'java') {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: '选择 Java 可执行文件',
        properties: ['openFile'],
        filters: process.platform === 'win32' ? [{ name: 'Java', extensions: ['exe'] }] : []
      });
      return result.canceled ? null : result.filePaths[0];
    }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择游戏目录',
      properties: ['openDirectory', 'createDirectory']
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle('settings:test-sources', async () => minecraft.testDownloadSources());
  ipcMain.handle('settings:detect-java', async () => {
    try {
      return { ok: true, path: await minecraft.detectJava() };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });
  ipcMain.handle('tools:optimize-memory', async () => optimizeMemory());
  ipcMain.handle('tools:ping-server', async (_event, address) => pingMinecraftServer(address));
  ipcMain.handle('tools:list-servers', async () => minecraft.listMinecraftServers());
  ipcMain.handle('tools:create-server', async (_event, payload) => minecraft.createMinecraftServer(payload || {}));
  ipcMain.handle('tools:open-server-folder', async (_event, folderName) => {
    const folder = await minecraft.openMinecraftServerFolder(folderName);
    const error = await shell.openPath(folder);
    if (error) throw new Error(error);
    return true;
  });
  ipcMain.handle('tools:start-server', async (_event, folderName) => minecraft.startMinecraftServer(folderName));
  ipcMain.handle('tools:set-server-online-mode', async (_event, folderName, onlineMode) => minecraft.setMinecraftServerOnlineMode(folderName, onlineMode));
  ipcMain.handle('tools:server-details', async (_event, folderName) => minecraft.getMinecraftServerDetails(folderName));
  ipcMain.handle('tools:save-server-settings', async (_event, folderName, patch) => minecraft.saveMinecraftServerSettings(folderName, patch || {}));
  ipcMain.handle('tools:backup-server', async (_event, folderName) => minecraft.backupMinecraftServer(folderName));
  ipcMain.handle('tools:server-backups', async (_event, folderName) => minecraft.listMinecraftServerBackups(folderName));
  ipcMain.handle('tools:restore-server-backup', async (_event, folderName, backupPath) => minecraft.restoreMinecraftServerBackup(folderName, backupPath));
  ipcMain.handle('tools:delete-server-backup', async (_event, folderName, backupPath) => minecraft.deleteMinecraftServerBackup(folderName, backupPath));
  ipcMain.handle('modrinth:search', async (_event, payload = {}) => {
    return modrinth.searchModpacks(payload || {});
  });
  ipcMain.handle('modrinth:details', async (_event, payload) => modrinth.getProjectDetails(
    typeof payload === 'string' ? payload : payload?.projectId,
    typeof payload === 'string' ? '' : payload?.gameVersion,
    typeof payload === 'string' ? '' : payload?.loader
  ));
  ipcMain.handle('modrinth:search-mods', async (_event, payload) => modrinth.searchMods(payload || {}));
  ipcMain.handle('modrinth:search-content', async (_event, payload) => modrinth.searchContent(payload || {}));
  ipcMain.handle('modrinth:content-details', async (_event, payload) => modrinth.getContentDetails(payload || {}));
  ipcMain.handle('modrinth:install-content', async (_event, payload) => modrinth.installContent(payload || {}));
  ipcMain.handle('modrinth:mod-details', async (_event, payload) => modrinth.getModDetails(payload || {}));
  ipcMain.handle('modrinth:mod-plan', async (_event, payload) => modrinth.getModDependencyPlan(payload || {}));
  ipcMain.handle('modrinth:image', async (_event, url) => fetchImageDataUrl(url));
  ipcMain.handle('modrinth:install-mod', async (_event, payload) => modrinth.installMod(payload || {}));
  ipcMain.handle('modrinth:check-updates', async (_event, instanceId) => modrinth.checkModUpdates(instanceId));
  ipcMain.handle('modrinth:update-mod', async (_event, payload) => modrinth.updateInstalledMod(payload || {}));
  ipcMain.handle('modrinth:install', async (_event, payload) => {
    return modrinth.installModpack(payload || {});
  });

  ipcMain.handle('system:open-path', async (_event, target) => {
    if (!target) return false;
    const error = await shell.openPath(path.resolve(target));
    if (error) throw new Error(error);
    return true;
  });
  ipcMain.handle('system:open-external', async (_event, url) => {
    if (!/^https:\/\//i.test(String(url))) throw new Error('仅允许打开 HTTPS 链接');
    await shell.openExternal(url);
    return true;
  });
  ipcMain.handle('system:game-root', async () => gameRootFromSettings(settingsStore.get()));
  ipcMain.handle('seedmap:isolate', async () => {
    if (!seedMapGuest || seedMapGuest.isDestroyed()) return false;
    return isolateSeedMapGuest(seedMapGuest);
  });
  ipcMain.handle('seedmap:zoom', async (_event, direction) => zoomSeedMapGuest(direction));
  ipcMain.handle('seedmap:search-features', async (_event, query) => searchSeedMapFeatures(query));
  ipcMain.handle('system:open-task-log', async () => {
    const logPath = path.join(app.getPath('userData'), 'logs', 'downloads.log');
    await fs.mkdir(path.dirname(logPath), { recursive: true });
    if (!fsSync.existsSync(logPath)) await fs.writeFile(logPath, '', 'utf8');
    const error = await shell.openPath(logPath);
    if (error) throw new Error(error);
    return true;
  });
  ipcMain.handle('history:list', async () => playHistory?.list() || []);

  ipcMain.handle('multiplayer:status', async () => multiplayerService.status());
  ipcMain.handle('multiplayer:start', async () => multiplayerService.start());
  ipcMain.handle('multiplayer:state', async () => multiplayerService.getState());
  ipcMain.handle('multiplayer:create-room', async (_event, payload = {}) => multiplayerService.createRoom(payload || {}));
  ipcMain.handle('multiplayer:join-room', async (_event, payload = {}) => multiplayerService.joinRoom(payload || {}));
  ipcMain.handle('multiplayer:reset', async () => multiplayerService.reset());
  ipcMain.handle('multiplayer:stop', async () => multiplayerService.stop());
  ipcMain.handle('multiplayer:open-ui', async () => {
    const status = await multiplayerService.status();
    if (!status.running) throw new Error('请先启动陶瓦联机');
    await shell.openExternal(`http://127.0.0.1:${multiplayerService.port}/`);
    return true;
  });
  ipcMain.handle('multiplayer:launch-server', async (_event, id, value) => {
    const serverAddress = normalizeServerAddress(value);
    return launchTrackedInstance(id, { serverAddress });
  });

  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle('window:close', () => mainWindow?.close());
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
startupLog('single-instance-lock', gotSingleInstanceLock);
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    startupLog('app-ready');
    settingsStore = new JsonStore(path.join(app.getPath('userData'), 'config.json'), DEFAULT_SETTINGS);
    if (settingsStore.get('downloadModeVersion') === undefined) {
      settingsStore.set({ downloadSource: 'auto', downloadModeVersion: 2 });
    }
    playHistory = new PlayHistoryStore(path.join(app.getPath('userData'), 'play-history.json'));
    pinnedWorldStore = new JsonStore(path.join(app.getPath('userData'), 'pinned-worlds.json'), { items: [] });
    accountService = new AccountService(path.join(app.getPath('userData'), 'account.enc'));
    await accountService.initialize();
    const accountStorage = accountService.getStorageState();
    if (accountStorage.warning) startupLog('account-storage-warning', accountStorage.warning);
    tasks = new TaskManager(send, path.join(app.getPath('userData'), 'logs', 'downloads.log'));
    updateService = new UpdateService({
      appVersion: app.getVersion(),
      repository: process.env.AETHER_UPDATE_REPOSITORY || DEFAULT_REPOSITORY,
      cachePath: path.join(app.getPath('userData'), 'update-cache.json'),
      downloadDir: path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'aether-launcher-updater'),
      request: requestGitHubUpdate
    });
    updateService.initialize();
    multiplayerService = new MultiplayerService({
      dataDir: app.getPath('userData'),
      getPlayerName: () => accountService?.getPublicAccount()?.name || settingsStore?.get('playerName') || 'Steve',
      onStatus: (payload) => send('multiplayer:status', payload)
    });
    await createServices();
    startupLog('services-ready');
    registerIpc();
    startupLog('ipc-ready');
    createWindow();
    startupLog('window-created');
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  }).catch((error) => {
    startupLog('startup-error', error.stack || error.message);
    dialog.showErrorBox('启动器初始化失败', error.stack || error.message);
    app.quit();
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', (event) => {
  clearTimeout(updateCheckTimer);
  clearInterval(updateRepeatTimer);
  if (multiplayerShutdownComplete || !multiplayerService?.port) return;
  event.preventDefault();
  multiplayerService.stop()
    .catch(() => {})
    .finally(() => {
      multiplayerShutdownComplete = true;
      app.quit();
    });
});
