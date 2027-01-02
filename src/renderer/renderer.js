const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const icon = (name) => `<svg><use href="#i-${name}"/></svg>`;
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

const state = {
  settings: null,
  commandPalette: { items: [], index: 0 },
  versions: [],
  latest: null,
  instances: [],
  selectedVersion: null,
  loader: 'vanilla',
  versionType: 'release',
  versionQuery: '',
  versionInfoCache: new Map(),
  versionInfoId: null,
  versionInfoLoading: false,
  modpacks: [],
  modpackOffset: 0,
  modpacksTotal: 0,
  modpacksLoading: false,
  selectedModpack: null,
  modpackGameVersion: '',
  modpackLoader: '',
  modpackCategory: '',
  modpackSort: 'downloads',
  selectedModpackVersionId: null,
  modpackDetail: null,
  modpackDetailLoading: false,
  modpackInstanceName: '',
  confirmAction: null,
  modManager: { instanceId: null, tab: 'installed', filter: 'all', installed: [], search: [], updates: [], updateReport: null, loading: false },
  modLibrary: {
    instanceId: null,
    hits: [],
    offset: 0,
    total: 0,
    loading: false,
    category: '',
    sort: 'relevance',
    detail: null,
    detailAuthor: 'Modrinth',
    detailLoading: false,
    selectedVersionId: null,
    plan: null,
    planLoading: false,
    installedVersionId: null
  },
  contentLibraries: {
    resourcepack: { instanceId: null, hits: [], offset: 0, total: 0, loading: false, category: '', sort: 'relevance', detail: null, selectedVersionId: null, installedVersionId: null },
    shader: { instanceId: null, hits: [], offset: 0, total: 0, loading: false, category: '', sort: 'relevance', detail: null, selectedVersionId: null, installedVersionId: null },
    datapack: { instanceId: null, worldFolder: '', worlds: [], hits: [], offset: 0, total: 0, loading: false, category: '', sort: 'relevance', detail: null, selectedVersionId: null, installedVersionId: null }
  },
  loaderVersionCache: new Map(),
  loaderVersionStatus: {},
  modPreview: { projectId: null, instanceId: null, author: '', type: 'mod', data: null },
  running: new Set(),
  tasks: new Map(),
  gameLogs: new Map(),
  activeTaskId: null,
  latestTaskStartedAt: 0,
  latestTaskTerminal: false,
  taskDockDismissed: false,
  terminalTaskIds: new Set(),
  expandedDownloadTasks: new Set(),
  downloadQueueFilter: 'all',
  downloadDetailId: null,
  downloadDetailTimer: null,
  downloadHistories: new Map(),
  javaRuntimes: [],
  javaEditId: null,
  detailInstanceId: null,
  backupInstanceId: null,
  backupRoot: null,
  diagnosticLogPath: null,
  health: {
    instanceId: null,
    loading: false,
    cleaning: false,
    repairing: false,
    report: null,
    lastRepair: null,
    scanTimer: null,
    cleanTimer: null,
    repairTimer: null,
    scanStartedAt: 0
  },
  safeMode: { instanceId: null, status: null, loading: false },
  worldVault: { instanceId: null, worlds: [], backups: [], loading: false },
  serverBuilder: { servers: [], creating: false },
  serverManager: { servers: [], folderName: '', details: null, loading: false, tab: 'settings' },
  migration: { sourceId: null, versionType: 'release', plan: null, loading: false },
  worldInstanceId: null,
  worlds: [],
  seedQueryData: null,
  seedEmbeddedUrl: null,
  seedMapPlatform: null,
  seedMapLoadTimer: null,
  seedHistory: [],
  seedFavorites: [],
  toolsView: 'overview',
  playHistory: [],
  pinnedWorlds: [],
  calendarCursor: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  selectedCalendarKey: null,
  createVersionType: 'release',
  createModalVersion: null,
  createModProjects: [],
  createModLibrary: { hits: [], loading: false },
  downloadWizardStep: 1,
  launchInstanceId: null,
  launchLanguages: { instanceId: null, items: [], current: '' },
  multiplayer: {
    tab: 'rooms',
    provider: 'terracotta',
    service: null,
    roomState: null,
    busy: false,
    error: '',
    notice: '',
    playerName: 'Steve',
    pollTimer: null,
    lastIndex: 0,
    serverInstanceId: null,
    savedServers: { instanceId: null, items: [], loading: false, error: '', loaded: false }
  },
  account: { type: 'offline' },
  launcherVersion: '2.2.2-fixed',
  updates: {
    data: null,
    checking: false,
    lastPromptedVersion: '',
    download: {
      status: 'idle',
      version: null,
      fileName: '',
      bytes: 0,
      totalBytes: 0,
      progress: 0,
      speed: 0,
      error: '',
      installStarted: false
    }
  },
  microsoftLogin: null,
  bootError: null
};

const taskUiMetrics = {
  received: 0,
  scheduled: 0,
  flushes: 0,
  maxBatch: 0,
  listStructures: 0,
  listItemUpdates: 0,
  detailTimelineBuilds: 0
};
window.__aetherTaskUiMetrics = taskUiMetrics;
const taskUiCoalescer = window.AetherTaskCoalescer.createFrameCoalescer(flushTaskUi, {
  requestFrame: (callback) => window.requestAnimationFrame ? window.requestAnimationFrame(callback) : setTimeout(callback, 16),
  cancelFrame: (handle) => window.cancelAnimationFrame ? window.cancelAnimationFrame(handle) : clearTimeout(handle)
});
const taskQueueView = {
  structure: '',
  refs: new Map()
};
let downloadDetailTimelineSignature = '';

const palette = ['#b7f35b', '#8e7cff', '#ffb75d', '#58c8b1', '#ef7f76', '#73a7ff'];
const sourceLabels = { auto: '智能测速选源', official: 'Mojang 官方', bmclapi: 'BMCLAPI 国内镜像', custom: '自定义镜像' };
const versionTypeLabels = { release: '正式版', snapshot: '快照', old_beta: '远古 Beta', old_alpha: '远古 Alpha', all: '全部' };
const loaderLabels = { vanilla: '原版', fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt' };
const modCategoryLabels = {
  adventure: '冒险',
  decoration: '装饰',
  economy: '经济',
  equipment: '装备与工具',
  food: '食物与农业',
  'game-mechanics': '游戏机制',
  library: '支持库',
  magic: '魔法',
  optimization: '性能优化',
  social: '服务器与社交',
  storage: '仓储',
  technology: '科技',
  transportation: '运输',
  utility: '实用工具',
  worldgen: '世界生成'
};
const contentLibraryConfig = {
  resourcepack: {
    type: 'resourcepack', prefix: 'resourcepack', label: '资源包', folder: 'resourcepacks', icon: 'grid', eyebrow: 'RESOURCE PACK STUDIO',
    categories: ['16x', '32x', '64x', '128x', '256x', 'vanilla-like', 'realistic', 'themed', 'simplistic', 'decoration', 'combat', 'utility', 'tweaks', 'cursed', 'audio', 'fonts', 'models', 'gui']
  },
  shader: {
    type: 'shader', prefix: 'shader', label: '光影', folder: 'shaderpacks', icon: 'bolt', eyebrow: 'SHADER ATELIER',
    categories: ['vanilla-like', 'fantasy', 'realistic', 'semi-realistic', 'cartoon', 'colored-lighting', 'path-tracing', 'pbr', 'reflections', 'potato', 'low', 'medium', 'high', 'iris', 'optifine']
  },
  datapack: {
    type: 'datapack', prefix: 'datapack', label: '数据包', folder: 'datapacks', icon: 'cube', eyebrow: 'DATA PACK WORKSHOP',
    categories: ['worldgen', 'technology', 'game-mechanics', 'transportation', 'storage', 'magic', 'adventure', 'decoration', 'mobs', 'utility', 'equipment', 'optimization', 'social', 'library']
  }
};

function contentCenterShell(type) {
  const config = contentLibraryConfig[type];
  const categoryOptions = config.categories.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(modCategoryLabels[item] || item)}</option>`).join('');
  return `
    <section class="panel mod-center-search-panel">
      <div class="mod-center-search-main">
        <div class="search-box mod-center-search-box"><svg><use href="#i-search"/></svg><input id="${config.prefix}Search" placeholder="搜索 ${escapeHtml(config.label)}"><kbd>Enter</kbd></div>
        <button class="btn primary" id="${config.prefix}SearchButton"><svg><use href="#i-search"/></svg>搜索${escapeHtml(config.label)}</button>
      </div>
      <div class="mod-center-filters content-center-filters${type === 'datapack' ? ' has-world-filter' : ''}">
        <label><span>安装到实例</span><select class="select" id="${config.prefix}Instance"></select></label>
        <label><span>Minecraft 版本</span><input class="text-input" id="${config.prefix}GameVersion" readonly value="—"></label>
        ${type === 'datapack' ? `<label><span>目标世界</span><select class="select" id="${config.prefix}World"></select></label>` : ''}
        <label><span>类别</span><select class="select" id="${config.prefix}Category"><option value="">全部类别</option>${categoryOptions}</select></label>
        <label><span>排序</span><select class="select" id="${config.prefix}Sort"><option value="relevance">相关度</option><option value="downloads">下载量</option><option value="follows">关注数</option><option value="newest">最近发布</option><option value="updated">最近更新</option></select></label>
      </div>
      <div class="mod-center-actions">
        <div class="mod-library-status" id="${config.prefix}Status">请选择目标实例。</div>
        <button class="btn ghost small" id="${config.prefix}Reset"><svg><use href="#i-refresh"/></svg>重置条件</button>
        <button class="btn ghost small" id="${config.prefix}Manage"><svg><use href="#i-folder"/></svg>打开安装目录</button>
      </div>
    </section>
    <div id="${config.prefix}CenterBrowse">
      <div class="mod-center-result-head"><div><span class="eyebrow">COMPATIBLE CONTENT</span><strong id="${config.prefix}ResultTitle">兼容${escapeHtml(config.label)}</strong></div><p id="${config.prefix}ResultSummary">按目标实例版本筛选。</p></div>
      <div class="mod-center-grid" id="${config.prefix}Grid"></div>
      <div class="pagination pagination-v2" id="${config.prefix}Pagination">
        <div class="pagination-summary"><strong id="${config.prefix}Range">第 1 页</strong><span id="${config.prefix}Total">正在统计${escapeHtml(config.label)}</span></div>
        <div class="pagination-controls"><button class="btn ghost small page-step" id="${config.prefix}Prev">上一页</button><div class="pagination-pages" id="${config.prefix}Pages"></div><button class="btn ghost small page-step" id="${config.prefix}Next">下一页</button></div>
      </div>
    </div>
    <section class="mod-center-detail hidden" id="${config.prefix}CenterDetail">
      <button class="mod-center-back" id="${config.prefix}CenterBack" type="button"><svg><use href="#i-arrow"/></svg>返回搜索结果</button>
      <div id="${config.prefix}CenterDetailContent"></div>
    </section>`;
}

function ensureContentCenterShells() {
  for (const config of Object.values(contentLibraryConfig)) {
    const host = $(`#${config.prefix}Catalog`);
    if (host && !host.innerHTML.trim()) host.innerHTML = contentCenterShell(config.type);
  }
}
const themeNames = new Set(['dark', 'light']);
const themeLabels = { dark: '深色', light: '浅色（白）' };

function applyTheme(theme) {
  document.documentElement.dataset.theme = themeNames.has(theme) ? theme : 'dark';
}

function formatDate(value) {
  if (!value) return '尚未启动';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '尚未启动';
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
}

function formatCount(number) {
  if (!number) return '0';
  if (number >= 1000000) return `${(number / 1000000).toFixed(1)}M`;
  if (number >= 1000) return `${(number / 1000).toFixed(1)}K`;
  return String(number);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 3);
  return `${(bytes / 1024 ** exponent).toFixed(exponent ? 1 : 0)} ${units[exponent]}`;
}

function localDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatPlayDuration(seconds) {
  const value = Math.max(0, Math.round(Number(seconds) || 0));
  if (value < 60) return value + ' 秒';
  const minutes = Math.floor(value / 60);
  if (minutes < 60) return minutes + ' 分钟';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} 小时 ${rest} 分钟` : `${hours} 小时`;
}

function renderPlayCalendar() {
  const cursor = state.calendarCursor;
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  $('#calendarMonthLabel').textContent = `${year}年${month + 1}月`;
  const firstDay = new Date(year, month, 1);
  const leading = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = localDateKey(new Date());
  if (!state.selectedCalendarKey || !state.selectedCalendarKey.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`)) {
    state.selectedCalendarKey = year === new Date().getFullYear() && month === new Date().getMonth()
      ? todayKey
      : localDateKey(firstDay);
  }
  const byDay = new Map();
  for (const session of state.playHistory) {
    const key = localDateKey(session.startedAt);
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(session);
  }
  const cells = [];
  for (let index = 0; index < leading; index += 1) cells.push('<span class="calendar-empty"></span>');
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const classes = [
      'calendar-day',
      key === todayKey ? 'today' : '',
      key === state.selectedCalendarKey ? 'selected' : '',
      byDay.has(key) ? 'has-play' : ''
    ].filter(Boolean).join(' ');
    cells.push(`<button class="${classes}" data-calendar-day="${key}" aria-label="${month + 1}月${day}日${byDay.has(key) ? '有游玩记录' : ''}">${day}</button>`);
  }
  $('#calendarDays').innerHTML = cells.join('');
  const selected = new Date(state.selectedCalendarKey + 'T00:00:00');
  const sessions = byDay.get(state.selectedCalendarKey) || [];
  $('#calendarDayTitle').textContent = `${selected.getMonth() + 1}月${selected.getDate()}日你玩了：`;
  if (!sessions.length) {
    $('#calendarDaySummary').textContent = '这一天没有游玩记录。';
  } else {
    $('#calendarDaySummary').innerHTML = sessions.slice(-4).reverse().map((session) => {
      const time = new Date(session.startedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      const duration = session.endedAt ? formatPlayDuration(session.seconds) : '正在游玩';
      return `<div class="calendar-session"><span>${time} · ${escapeHtml(session.instanceName || 'Minecraft')}</span><span>${duration}</span></div>`;
    }).join('');
  }
}

async function refreshPlayHistory() {
  try {
    state.playHistory = await window.aether.playHistory.list();
    renderPlayCalendar();
  } catch {
    state.playHistory = [];
    renderPlayCalendar();
  }
}

function renderPinnedWorlds() {
  const list = $('#pinnedWorldList');
  $('#pinnedWorldCount').textContent = String(state.pinnedWorlds.length);
  if (!state.pinnedWorlds.length) {
    list.innerHTML = '<div class="pinned-world-empty"><span><svg><use href="#i-gamepad"/></svg></span><p>将世界标记为收藏后，就会固定在这里。</p></div>';
    return;
  }
  list.innerHTML = state.pinnedWorlds.map((world) => `
    <article class="pinned-world-card" data-open-pinned-world="${escapeHtml(world.instanceId)}" data-world-folder="${escapeHtml(world.folderName)}">
      <span class="pinned-world-mark"><svg><use href="#i-pin"/></svg></span>
      <div class="pinned-world-copy"><strong>${escapeHtml(world.name)}</strong><small>${escapeHtml(world.instanceName)} · ${escapeHtml(world.mcVersion)} · ${world.seed ? '种子 ' + escapeHtml(world.seed) : '未读取种子'}</small></div>
      <button class="pinned-world-unpin" data-unpin-world="${escapeHtml(world.instanceId)}|${escapeHtml(world.folderName)}" title="取消固定"><svg><use href="#i-close"/></svg></button>
    </article>`).join('');
}

async function refreshPinnedWorlds() {
  try {
    state.pinnedWorlds = await window.aether.worlds.listPinned();
    renderPinnedWorlds();
  } catch {
    state.pinnedWorlds = [];
    renderPinnedWorlds();
  }
}

async function togglePinnedWorld(instanceId, folderName, pinned) {
  try {
    state.pinnedWorlds = await window.aether.worlds.setPinned({ instanceId, folderName, pinned });
    renderPinnedWorlds();
    if (state.worldInstanceId === instanceId) {
      await loadWorldList();
    } else {
      renderWorldList();
    }
  } catch (error) {
    showToast('修改固定世界失败', error.message, 'error');
  }
}

function showToast(title, message = '', type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span class="toast-icon">${icon(type === 'error' ? 'info' : 'check')}</span><div><strong>${escapeHtml(title)}</strong>${message ? `<small>${escapeHtml(message)}</small>` : ''}</div>`;
  $('#toastStack').appendChild(toast);
  setTimeout(() => {
    toast.classList.add('leaving');
    setTimeout(() => toast.remove(), 220);
  }, type === 'error' ? 6500 : 3800);
}

function openModal(id) {
  $('#' + id).classList.add('open');
}
function closeModal(element) {
  if (typeof element === 'string') element = $('#' + element);
  if (element?.id === 'downloadDetailModal') {
    clearInterval(state.downloadDetailTimer);
    state.downloadDetailTimer = null;
    state.downloadDetailId = null;
    downloadDetailTimelineSignature = '';
  }
  element?.classList.remove('open');
}


function paginationWindow(current, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, 'ellipsis', totalPages];
  if (current >= totalPages - 3) return [1, 'ellipsis', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  return [1, 'ellipsis', current - 1, current, current + 1, 'ellipsis', totalPages];
}

function renderPagination({ pagesId, rangeId, totalId, prevId, nextId, offset, total, loading, noun }) {
  const pageSize = 12;
  const safeTotal = Math.max(0, Number(total) || 0);
  const totalPages = Math.max(1, Math.ceil(safeTotal / pageSize));
  const current = Math.min(totalPages, Math.max(1, Math.floor(offset / pageSize) + 1));
  const range = document.getElementById(rangeId);
  const totalLabel = document.getElementById(totalId);
  const pages = document.getElementById(pagesId);
  const prev = document.getElementById(prevId);
  const next = document.getElementById(nextId);
  if (!pages || !prev || !next || !range || !totalLabel) return;
  range.textContent = '第 ' + current + ' / ' + totalPages + ' 页';
  totalLabel.textContent = safeTotal ? '共 ' + safeTotal.toLocaleString('zh-CN') + ' 个' + noun : '暂无可显示内容';
  pages.innerHTML = paginationWindow(current, totalPages).map((page) => page === 'ellipsis'
    ? '<span class="pagination-ellipsis">…</span>'
    : '<button class="pagination-page ' + (page === current ? 'active' : '') + '" data-page-target="' + page + '"' + (page === current || loading ? ' disabled' : '') + '>' + page + '</button>').join('');
  prev.disabled = loading || current <= 1;
  next.disabled = loading || current >= totalPages;
}

function scrollToList(selector) {
  const list = document.querySelector(selector);
  const content = document.querySelector('.content');
  if (!list || !content) return;
  const top = content.scrollTop + list.getBoundingClientRect().top - content.getBoundingClientRect().top - 18;
  content.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

function clearSeedMapLoadTimer() {
  if (state.seedMapLoadTimer) {
    clearTimeout(state.seedMapLoadTimer);
    state.seedMapLoadTimer = null;
  }
}

const TOOL_PAGE_SELECTORS = {
  overview: '#toolsOverviewView',
  java: '#toolsJavaView',
  logs: '#toolsLogsView',
  safe: '#toolsSafeView',
  memory: '#toolsMemoryView',
  vault: '#toolsVaultView',
  seed: '#toolsSeedView'
};

function activateToolView(view) {
  if (view === 'java') {
    $('#javaToolList').innerHTML = '<div class="backup-empty">正在检测 Java...</div>';
    $('#javaToolSummary').textContent = '正在扫描 PATH、Java 目录和 Mojang 运行时。';
    loadJavaRuntimes().then(renderJavaToolList).catch((error) => {
      $('#javaToolList').innerHTML = `<div class="backup-empty">检测失败：${escapeHtml(error.message)}</div>`;
    });
  } else if (view === 'logs') {
    populateToolLogInstances();
  } else if (view === 'safe') {
    const id = populateNamedToolInstanceSelect('safeModeInstance', state.safeMode.instanceId);
    loadSafeModeStatus(id);
  } else if (view === 'memory') {
    if (!memoryOptimizeRun) resetMemoryOptimizeView();
  } else if (view === 'vault') {
    const id = populateNamedToolInstanceSelect('worldVaultInstance', state.worldVault.instanceId);
    if (id) loadWorldVault(id);
    else renderWorldVault();
  } else if (view === 'seed') {
    populateSeedMapVersions();
    renderSeedCollections();
  }
}

function switchToolsView(view = 'overview', { focus = false } = {}) {
  const next = Object.prototype.hasOwnProperty.call(TOOL_PAGE_SELECTORS, view) ? view : 'overview';
  state.toolsView = next;
  $('#toolsBadge')?.classList.toggle('hidden', next !== 'overview');
  $('#toolboxBack')?.classList.toggle('hidden', next === 'overview');
  for (const [key, selector] of Object.entries(TOOL_PAGE_SELECTORS)) $(selector)?.classList.toggle('active', key === next);
  if (next !== 'seed') setSeedMapFullscreen(false);
  activateToolView(next);
  if (next === 'seed' && focus) requestAnimationFrame(() => $('#toolSeedInput')?.focus());
}

function openToolPage(view) {
  if (!$('#page-tools')?.classList.contains('active')) navigate('tools');
  switchToolsView(view);
}

function openSeedExplorer() {
  openToolPage('seed');
  requestAnimationFrame(() => $('#toolSeedInput')?.focus());
}

function resetSeedMapTool() {
  clearSeedMapLoadTimer();
  state.seedQueryData = null;
  state.seedEmbeddedUrl = null;
  state.seedMapPlatform = null;
  setSeedMapFullscreen(false);
  const frame = $('#seedMapFrame');
  if (frame) {
    try { frame.stop(); } catch {}
    frame.src = 'about:blank';
  }
  $('#toolSeedInput').value = '';
  $('#seedFeatureSearch').value = '';
  $('#seedBiomePanel').classList.add('hidden');
  $('#seedBiomeToggle').setAttribute('aria-expanded', 'false');
  $('#seedMapLoading').classList.add('hidden');
  $('#seedMapLoading').classList.remove('error');
  $('#seedMapEmpty').classList.remove('hidden');
  $('#seedMapCurrentSeed').textContent = '尚未加载';
  $('#seedMapCurrentVersion').textContent = '选择版本后开始探索';
  $('#seedToolbarSeed').textContent = '尚未加载';
  $('#seedToolbarVersion').textContent = '选择版本';
  $('#seedMapCopy').disabled = true;
  const favorite = $('#seedMapFavorite');
  favorite?.classList.remove('active');
  if (favorite?.querySelector('span')) favorite.querySelector('span').textContent = '收藏';
  $('#seedMapStatus').textContent = '输入种子后加载地图；也可从世界列表中直接打开。';
}

function navigate(page) {
  const toolsPage = $('#page-tools');
  const wasOnTools = Boolean(toolsPage?.classList.contains('active'));
  const enteringTools = page === 'tools' && !wasOnTools;
  const leavingTools = page !== 'tools' && wasOnTools;
  if (page !== 'tools' && $('.seed-map-panel')?.classList.contains('map-fullscreen')) setSeedMapFullscreen(false);
  if (enteringTools || leavingTools) resetSeedMapTool();
  if (enteringTools) switchToolsView('overview');
  $$('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.page === page));
  $$('.page').forEach((section) => section.classList.toggle('active', section.id === `page-${page}`));
  $('.content').scrollTop = 0;
  if (page === 'discover') {
    switchDiscoverTab($('.tabs button.active')?.dataset.tab || 'versions');
  }
  if (page === 'instances') renderInstances();
  if (page === 'multiplayer') {
    renderMultiplayer();
    refreshMultiplayer({ polling: true });
  } else {
    clearInterval(state.multiplayer.pollTimer);
    state.multiplayer.pollTimer = null;
  }
}

function commandPaletteCommands() {
  const commands = [
    { id: 'page-home', section: '页面', title: '首页', subtitle: '概览、最近实例和快捷入口', icon: 'home', keywords: 'home 首页 dashboard', run: () => navigate('home') },
    { id: 'page-instances', section: '页面', title: '实例库', subtitle: '启动、维护和管理全部实例', icon: 'grid', keywords: 'instances 实例 游戏', run: () => navigate('instances') },
    { id: 'page-discover', section: '页面', title: '下载中心', subtitle: 'Minecraft 版本、整合包和内容中心', icon: 'download', keywords: 'download 下载 版本', run: () => navigate('discover') },
    { id: 'page-multiplayer', section: '页面', title: '多人游戏', subtitle: '陶瓦联机、服务器与多人游戏列表', icon: 'users', keywords: 'multiplayer 联机 服务器', run: () => navigate('multiplayer') },
    { id: 'page-tools', section: '页面', title: '工具箱', subtitle: 'Java、体检、备份和服务器工具', icon: 'bolt', keywords: 'tools 工具 工具箱', run: () => navigate('tools') },
    { id: 'page-settings', section: '页面', title: '设置', subtitle: '主题、下载源、Java 与性能设置', icon: 'settings', keywords: 'settings 设置 主题', run: () => navigate('settings') },
    { id: 'action-create', section: '操作', title: '新建 Minecraft 实例', subtitle: '打开版本与加载器安装向导', icon: 'plus', keywords: 'create new instance 新建 安装', run: () => openCreate() },
    { id: 'action-downloads', section: '操作', title: '打开下载列表', subtitle: '查看正在运行、暂停和完成的任务', icon: 'download', keywords: 'download queue tasks 下载 任务', run: () => { openModal('downloadManagerModal'); renderDownloadQueue(); } },
    { id: 'action-update', section: '操作', title: '检查启动器更新', subtitle: '从 GitHub Releases 检查新的正式版本', icon: 'refresh', keywords: 'update upgrade version 更新 升级 新版本', run: () => refreshLauncherUpdates({ force: true, open: true, announce: true }) },
    { id: 'action-health', section: '工具', title: '实例体检与修复', subtitle: '检查模组冲突、缺失前置和磁盘占用', icon: 'shield', keywords: 'health scan repair 体检 修复', run: () => openHealthTool($('#toolInstanceSelect')?.value || '') },
    { id: 'action-java', section: '工具', title: 'Java 运行环境', subtitle: '扫描本机 Java 与运行时', icon: 'bolt', keywords: 'java runtime 运行环境', run: () => openJavaTool() },
    { id: 'action-memory', section: '工具', title: '内存优化', subtitle: '整理后台进程闲置内存页，释放可用内存', icon: 'cpu', keywords: 'memory optimize trim ram 内存 优化 清理', run: () => openMemoryOptimizeTool() },
    { id: 'action-seed', section: '工具', title: '种子探索器', subtitle: '按种子与版本查看地形、群系和结构', icon: 'globe', keywords: 'seed map chunkbase 种子 地图 群系 结构', run: () => openSeedExplorer() },
    { id: 'action-log', section: '工具', title: '启动日志诊断', subtitle: '分析最近一次游戏日志', icon: 'info', keywords: 'log diagnosis crash 日志 崩溃', run: () => openLogTool() },
    { id: 'action-safe', section: '工具', title: '安全模式启动', subtitle: '临时移除模组并自动恢复', icon: 'shield', keywords: 'safe mode mods 安全模式', run: () => openSafeModeTool() },
    { id: 'action-vault', section: '工具', title: '存档时光机', subtitle: '备份和回滚实例世界', icon: 'box', keywords: 'world backup restore 存档 备份 回滚', run: () => openWorldVaultTool() },
    { id: 'action-server-builder', section: '工具', title: '一键开服', subtitle: '创建 Minecraft Java 服务端', icon: 'server', keywords: 'server forge 开服 服务器', run: () => openServerBuilderTool() },
    { id: 'action-server-manager', section: '工具', title: '服务器管家', subtitle: '编辑服务器配置与备份', icon: 'server', keywords: 'server manager config 服务器 配置 管家', run: () => openServerManagerTool() },
    { id: 'action-ping', section: '工具', title: '服务器状态检测', subtitle: '检测延迟、版本和在线人数', icon: 'globe', keywords: 'ping server status 服务器状态 延迟', run: () => openModal('serverPingModal') },
    { id: 'tab-modpacks', section: '内容', title: '整合包市场', subtitle: '搜索并安装 Modrinth 整合包', icon: 'cube', keywords: 'modpack 整合包 market', run: () => { navigate('discover'); switchDiscoverTab('modpacks'); } },
    { id: 'tab-mods', section: '内容', title: '模组中心', subtitle: '搜索兼容模组并解析前置', icon: 'box', keywords: 'mod 模组 library', run: () => { navigate('discover'); switchDiscoverTab('mods'); } },
    { id: 'tab-resourcepacks', section: '内容', title: '资源包中心', subtitle: '查找和安装资源包', icon: 'grid', keywords: 'resourcepack 资源包', run: () => { navigate('discover'); switchDiscoverTab('resourcepacks'); } },
    { id: 'tab-shaders', section: '内容', title: '光影中心', subtitle: '查找和安装光影包', icon: 'bolt', keywords: 'shader 光影', run: () => { navigate('discover'); switchDiscoverTab('shaders'); } }
  ];
  for (const instance of state.instances.slice(0, 10)) {
    commands.push({
      id: 'instance-' + instance.id,
      section: '实例',
      title: instance.name,
      subtitle: `Minecraft ${instance.mcVersion} · ${loaderLabels[instance.loader] || instance.loader}`,
      icon: 'play',
      keywords: `${instance.name} ${instance.mcVersion} ${instance.loader} ${instance.modpack?.name || ''}`,
      run: () => playInstance(instance.id)
    });
  }
  return commands;
}

function renderCommandPalette(query = '') {
  const terms = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const items = commandPaletteCommands()
    .map((command, order) => {
      const title = command.title.toLowerCase();
      const haystack = `${command.title} ${command.subtitle} ${command.keywords} ${command.section}`.toLowerCase();
      if (terms.some((term) => !haystack.includes(term))) return null;
      let score = order * 0.01;
      if (!terms.length) score += command.section === '页面' ? 0 : 4;
      else {
        if (terms.every((term) => title.includes(term))) score -= 30;
        if (title.startsWith(terms[0])) score -= 20;
        if (command.section === '页面') score -= 3;
      }
      return { command, score };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score)
    .slice(0, 18)
    .map((item) => item.command);
  state.commandPalette.items = items;
  state.commandPalette.index = Math.min(state.commandPalette.index, Math.max(0, items.length - 1));
  const results = $('#commandResults');
  if (!items.length) {
    results.innerHTML = '<div class="command-empty"><span><svg><use href="#i-search"/></svg></span><strong>没有匹配的命令</strong><p>试试输入“实例”“下载”“体检”“服务器”或“设置”。</p></div>';
    return;
  }
  results.innerHTML = items.map((command, index) => `
    <button class="command-item ${index === state.commandPalette.index ? 'selected' : ''}" type="button" data-command-index="${index}">
      <span class="command-item-icon"><svg><use href="#i-${escapeHtml(command.icon)}"/></svg></span>
      <span class="command-item-copy"><strong>${escapeHtml(command.title)}</strong><small>${escapeHtml(command.subtitle)}</small></span>
      <em>${escapeHtml(command.section)}</em>
      <svg class="command-item-arrow"><use href="#i-arrow"/></svg>
    </button>`).join('');
  results.querySelector('.command-item.selected')?.scrollIntoView({ block: 'nearest' });
}

function updateCommandPaletteSelection(nextIndex) {
  const items = state.commandPalette.items;
  if (!items.length) return;
  state.commandPalette.index = (nextIndex + items.length) % items.length;
  $$('#commandResults .command-item').forEach((item) => {
    item.classList.toggle('selected', Number(item.dataset.commandIndex) === state.commandPalette.index);
  });
  $(`#commandResults .command-item[data-command-index="${state.commandPalette.index}"]`)?.scrollIntoView({ block: 'nearest' });
}

function openCommandPalette(initialQuery = '') {
  const input = $('#commandPaletteInput');
  input.value = initialQuery;
  state.commandPalette.index = 0;
  renderCommandPalette(initialQuery);
  openModal('commandPaletteModal');
  requestAnimationFrame(() => {
    input.focus();
    input.select();
  });
}

async function runCommandPaletteItem(index = state.commandPalette.index) {
  const command = state.commandPalette.items[index];
  if (!command) return;
  closeModal('commandPaletteModal');
  try {
    await command.run();
  } catch (error) {
    showToast('命令执行失败', error.message, 'error');
  }
}

function terracottaPhaseLabel(stateName) {
  return {
    waiting: '服务已就绪',
    'host-scanning': '正在扫描局域网世界',
    'host-starting': '正在创建房间',
    'host-ok': '房间已创建',
    'guest-connecting': '正在连接房主',
    'guest-starting': '正在建立点对点连接',
    'guest-ok': '已加入房间',
    exception: '联机发生异常'
  }[stateName] || '等待操作';
}

function terracottaExceptionText(type) {
  return {
    0: '无法连接房主，房间可能已关闭或网络不稳定。',
    1: '与房主的连接已中断。',
    2: '加入方的陶瓦联机内核异常退出。',
    3: '房主的陶瓦联机内核异常退出。',
    4: '房主已退出世界，房间自动关闭。',
    5: '联机协议发生异常，请重置后重试。'
  }[Number(type)] || '联机服务返回了未知异常。';
}

function renderTerracottaMembers(profiles = []) {
  if (!profiles.length) return '';
  return `<div class="terracotta-members">${profiles.map((profile) => {
    const kind = String(profile.kind || '').toUpperCase();
    const label = kind === 'HOST' ? '房主' : kind === 'LOCAL' ? '我' : '成员';
    const initial = String(profile.name || 'T').trim().slice(0, 1).toUpperCase();
    return `<div class="terracotta-member"><span>${escapeHtml(initial)}</span><div><strong>${escapeHtml(profile.name || 'Terracotta Player')}</strong><small>${label} · ${escapeHtml(profile.machine_id || '已连接')}</small></div></div>`;
  }).join('')}</div>`;
}

function renderTerracottaRoom() {
  const service = state.multiplayer.service;
  const room = state.multiplayer.roomState || service?.state || null;
  const running = Boolean(service?.running);
  const phase = running ? (room?.state || 'waiting') : 'stopped';
  const error = state.multiplayer.error
    ? `<div class="multiplayer-error"><svg><use href="#i-info"/></svg><span>${escapeHtml(state.multiplayer.error)}</span><button data-room-action="start">重试</button></div>`
    : '';
  const disabled = state.multiplayer.busy ? 'disabled' : '';
  if (!running) {
    return `
      <section class="panel terracotta-shell terracotta-idle">
        <div class="terracotta-aurora"></div>
        <div class="terracotta-idle-grid">
        <div class="terracotta-start-card">
          <span class="terracotta-orb"><img class="terracotta-logo-main" src="assets/terracotta-icon.png" alt="Terracotta Logo"></span>
          <div>
            <span class="room-kicker">TERRACOTTA SESSION</span>
            <h2>开始联机会话</h2>
            <p>启动陶瓦联机后，可以创建自己的房间邀请朋友，也可以输入邀请码直接加入对方的世界。</p>
            <div class="terracotta-start-actions"><button class="btn terracotta-primary" data-room-action="start" ${disabled}><svg><use href="#i-play"/></svg>${state.multiplayer.busy ? '正在准备陶瓦联机...' : '启动陶瓦联机'}</button><button class="btn ghost" data-room-action="tutorial"><svg><use href="#i-info"/></svg>使用教程</button></div>
            <small class="terracotta-install-note">首次使用时自动下载约 7.8 MB，并校验官方 SHA-256。</small>
          </div>
        </div>
        <aside class="terracotta-idle-aside">
          <div class="terracotta-proof-list">
            <div><span><svg><use href="#i-shield"/></svg></span><div><strong>房间信息不经过风满</strong><small>通过陶瓦本地接口与点对点网络连接</small></div></div>
            <div><span><svg><use href="#i-users"/></svg></span><div><strong>无需注册账户</strong><small>房主创建邀请码，朋友直接加入</small></div></div>
            <div><span><svg><use href="#i-refresh"/></svg></span><div><strong>P2P 优先，自动中转</strong><small>直连不可用时自动切换可用线路</small></div></div>
          </div>
          <div class="terracotta-quick-guide">
            <span class="eyebrow">QUICK STEPS</span>
            <strong>三步开始联机</strong>
            <ol>
              <li><i>1</i><span>启动任意 Minecraft 世界</span></li>
              <li><i>2</i><span>在游戏内选择“对局域网开放”</span></li>
              <li><i>3</i><span>回到这里启动服务并创建或加入房间</span></li>
            </ol>
          </div>
        </aside>
        </div>
        ${error}
        <div class="terracotta-footer"><span class="terracotta-footer-brand"><img src="assets/terracotta-icon.png" alt=""><span>Powered by <b>Terracotta</b></span></span><span>无需注册 · P2P 优先 · 自动切换中转</span></div>
      </section>`;
  }

  if (phase === 'host-scanning') {
    return `
      <section class="panel terracotta-shell terracotta-active">
        <div class="terracotta-active-head"><div><span class="status-tag live"><i></i>${escapeHtml(terracottaPhaseLabel(phase))}</span><h2>等待你的世界开放到局域网</h2><p>进入任意世界，按 Esc 打开游戏菜单，选择“对局域网开放”。陶瓦联机会自动检测端口。</p></div><button class="btn ghost" data-room-action="reset" ${disabled}>取消创建</button></div>
        <div class="terracotta-scanning"><span class="terracotta-loader"><i></i><i></i><i></i></span><div><strong>正在监听本地 Minecraft 世界</strong><small>检测到局域网服务器后将自动创建房间</small></div></div>
        ${error}
      </section>`;
  }

  if (phase === 'host-starting') {
    return `
      <section class="panel terracotta-shell terracotta-active">
        <div class="terracotta-active-head"><div><span class="status-tag pending"><i></i>${escapeHtml(terracottaPhaseLabel(phase))}</span><h2>正在连接联机节点</h2><p>房间码已经生成，请稍候片刻。</p></div></div>
        <div class="terracotta-room-code"><span>房间邀请码</span><strong>${escapeHtml(room?.room || '正在生成...')}</strong><button data-copy-room="${escapeHtml(room?.room || '')}" ${room?.room ? '' : 'disabled'}><svg><use href="#i-copy"/></svg>复制</button></div>
        <div class="terracotta-scanning compact"><span class="terracotta-loader"><i></i><i></i><i></i></span><div><strong>正在建立安全连接</strong><small>通常只需要几秒钟</small></div></div>
      </section>`;
  }

  if (phase === 'host-ok') {
    return `
      <section class="panel terracotta-shell terracotta-active">
        <div class="terracotta-active-head"><div><span class="status-tag live"><i></i>房间在线</span><h2>邀请朋友加入吧</h2><p>朋友输入下方房间码即可加入；也可以打开陶瓦联机控制台查看连接状态。</p></div><div class="multiplayer-head-actions"><button class="btn ghost small" data-room-action="open-ui">控制台</button><button class="btn ghost small" data-room-action="stop" ${disabled}>停止服务</button></div></div>
        <div class="room-code-hero"><small>ROOM INVITATION</small><strong>${escapeHtml(room?.room || '')}</strong><div><button class="btn terracotta-primary" data-copy-room="${escapeHtml(room?.room || '')}"><svg><use href="#i-copy"/></svg>复制邀请码</button><button class="btn ghost" data-room-action="reset" ${disabled}>结束会话</button></div></div>
        <div class="terracotta-room-grid"><div><div class="multiplayer-subhead"><strong>房间成员</strong><span>${(room?.profiles || []).length} 人在线</span></div>${renderTerracottaMembers(room?.profiles)}</div><div class="terracotta-room-help"><strong>如何确认连接成功？</strong><p>让朋友在 Minecraft 的多人游戏列表中双击“陶瓦联机大厅”。</p><span>房主退出世界后，房间会自动关闭。</span></div></div>
        ${error}
      </section>`;
  }

  if (['guest-connecting', 'guest-starting'].includes(phase)) {
    return `
      <section class="panel terracotta-shell terracotta-active">
        <div class="terracotta-active-head"><div><span class="status-tag pending"><i></i>${escapeHtml(terracottaPhaseLabel(phase))}</span><h2>正在前往朋友的世界</h2><p>房间码：${escapeHtml(room?.room || '')}。连接期间请不要关闭游戏。</p></div><button class="btn ghost" data-room-action="reset" ${disabled}>取消</button></div>
        <div class="terracotta-scanning"><span class="terracotta-loader"><i></i><i></i><i></i></span><div><strong>${room?.difficulty ? 'NAT 连接难度：' + escapeHtml(room.difficulty) : '正在协商点对点连接'}</strong><small>连接成功后会自动出现在多人游戏列表</small></div></div>
        ${error}
      </section>`;
  }

  if (phase === 'guest-ok') {
    return `
      <section class="panel terracotta-shell terracotta-active">
        <div class="terracotta-active-head"><div><span class="status-tag live"><i></i>已加入房间</span><h2>打开 Minecraft 多人游戏</h2><p>双击“陶瓦联机大厅”即可加入朋友的本地世界。</p></div><div class="multiplayer-head-actions"><button class="btn ghost small" data-room-action="open-ui">控制台</button><button class="btn ghost small" data-room-action="stop" ${disabled}>停止服务</button></div></div>
        <div class="terracotta-direct"><div><small>备用直连地址</small><strong>${escapeHtml(room?.url || '127.0.0.1')}</strong></div><button class="btn ghost" data-copy-server="${escapeHtml(room?.url || '127.0.0.1')}"><svg><use href="#i-copy"/></svg>复制</button></div>
        <div class="terracotta-room-grid"><div><div class="multiplayer-subhead"><strong>房间成员</strong><span>${(room?.profiles || []).length} 人在线</span></div>${renderTerracottaMembers(room?.profiles)}</div><div class="terracotta-room-help"><strong>进入方式</strong><p>局域网列表：陶瓦联机大厅</p><span>若要直接连接，可在游戏内添加备用直连地址。</span></div></div>
        ${error}
      </section>`;
  }

  if (phase === 'exception') {
    return `
      <section class="panel terracotta-shell terracotta-active">
        <div class="multiplayer-error large"><svg><use href="#i-info"/></svg><div><strong>联机会话已中断</strong><p>${escapeHtml(terracottaExceptionText(room?.type))}</p></div><button class="btn ghost" data-room-action="reset" ${disabled}>返回房间主页</button></div>
      </section>`;
  }

  return `
    <section class="panel terracotta-shell terracotta-active">
      <div class="terracotta-active-head"><div><span class="status-tag live"><i></i>${escapeHtml(terracottaPhaseLabel(phase))}</span><h2>选择你的联机方式</h2><p>房主先开放本地世界；加入者只需输入朋友的房间邀请码。</p></div><button class="btn ghost small" data-room-action="stop" ${disabled}>停止服务</button></div>
      <div class="terracotta-choice-grid">
        <article class="terracotta-choice host"><span class="terracotta-choice-icon"><svg><use href="#i-plus"/></svg></span><span class="room-kicker">HOST A WORLD</span><h3>创建房间</h3><p>自动检测本地 Minecraft 端口并生成一个 16 位房间码。</p><label><span>显示名称</span><input class="text-input" id="multiplayerPlayerNameHost" maxlength="32" value="${escapeHtml(state.multiplayer.playerName)}"></label><button class="btn terracotta-primary" data-room-action="create" ${disabled}>创建联机房间</button></article>
        <article class="terracotta-choice guest"><span class="terracotta-choice-icon"><svg><use href="#i-link"/></svg></span><span class="room-kicker">JOIN A FRIEND</span><h3>加入房间</h3><p>输入房主分享的邀请码，连接成功后会出现在游戏局域网列表中。</p><label><span>房间邀请码</span><input class="text-input room-code-input" id="multiplayerJoinCode" maxlength="80" placeholder="U/XXXX-XXXX-XXXX-XXXX"></label><label><span>显示名称</span><input class="text-input" id="multiplayerPlayerNameGuest" maxlength="32" value="${escapeHtml(state.multiplayer.playerName)}"></label><button class="btn ghost" data-room-action="join" ${disabled}>加入联机房间</button></article>
      </div>
      <div class="multiplayer-note"><svg><use href="#i-info"/></svg><span>陶瓦联机通过本地回环 API 工作，房间码和成员列表不会经过风满服务器。</span></div>
      ${error}
    </section>`;
}

function renderMultiplayer() {
  const settings = state.settings || {};
  state.multiplayer.provider = 'terracotta';
  const tab = state.multiplayer.tab || 'rooms';
  $$('.multiplayer-tabs button').forEach((button) => button.classList.toggle('active', button.dataset.multiplayerTab === tab));
  $('#multiplayerServersTab')?.classList.toggle('active', tab === 'servers');
  $('#multiplayerRoomsTab')?.classList.toggle('active', tab === 'rooms');
  $('#multiplayerProviderPicker')?.classList.toggle('hidden', tab !== 'rooms');
  const body = $('#multiplayerRoomBody');
  if (body) body.innerHTML = renderTerracottaRoom();
  const serverSelect = $('#multiplayerServerInstance');
  if (serverSelect) {
    const selected = serverSelect.value || state.multiplayer.serverInstanceId || state.instances[0]?.id || '';
    serverSelect.innerHTML = '<option value="">请选择实例</option>' + state.instances.map((instance) => `<option value="${escapeHtml(instance.id)}" ${instance.id === selected ? 'selected' : ''}>${escapeHtml(instance.name)} · ${escapeHtml(instance.mcVersion)}</option>`).join('');
    state.multiplayer.serverInstanceId = serverSelect.value;
  }
  const address = $('#multiplayerServerAddress');
  if (address && document.activeElement !== address) address.value = settings.multiplayerServerAddress || '';
  renderSavedServers();
  if (tab === 'servers') ensureSavedServersLoaded();
}

function serverInstanceById(instanceId = state.multiplayer.serverInstanceId) {
  return state.instances.find((instance) => instance.id === instanceId) || null;
}

function renderSavedServers() {
  const list = $('#savedServerList');
  if (!list) return;
  const bank = state.multiplayer.savedServers;
  const instance = serverInstanceById(bank.instanceId || state.multiplayer.serverInstanceId);
  if (!instance) {
    list.innerHTML = '<div class="saved-server-empty"><span><svg><use href="#i-server"/></svg></span><div><strong>选择实例</strong><p>上方选择实例后，这里会显示它的 Minecraft 服务器列表。</p></div></div>';
    return;
  }
  if (bank.loading) {
    list.innerHTML = '<div class="saved-server-empty"><span class="mod-spinner"></span><div><strong>正在读取服务器列表</strong><p>同步实例目录中的 servers.dat</p></div></div>';
    return;
  }
  if (bank.error) {
    list.innerHTML = `<div class="saved-server-empty error"><span><svg><use href="#i-info"/></svg></span><div><strong>服务器列表读取失败</strong><p>${escapeHtml(bank.error)}</p><button class="text-action" data-saved-server-action="retry">重新读取</button></div></div>`;
    return;
  }
  if (!bank.items.length) {
    list.innerHTML = `<div class="saved-server-empty"><span><svg><use href="#i-server"/></svg></span><div><strong>还没有保存的服务器</strong><p>${escapeHtml(instance.name)} 的服务器列表为空。在上方填写名称与地址即可添加。</p></div></div>`;
    return;
  }
  list.innerHTML = bank.items.map((server, index) => `
    <article class="saved-server-item" data-saved-server-index="${index}">
      <span class="saved-server-icon">${server.icon ? `<img src="${escapeHtml(server.icon)}" alt="">` : '<svg><use href="#i-server"/></svg>'}</span>
      <div class="saved-server-copy">
        <strong>${escapeHtml(server.name || server.ip)}</strong>
        <span><code>${escapeHtml(server.ip)}</code>${server.acceptTextures ? '<i>接受资源包</i>' : ''}</span>
      </div>
      <div class="saved-server-actions">
        <button class="btn ghost small" data-saved-server-action="ping" data-saved-server-index="${index}">检测</button>
        <button class="btn primary small" data-saved-server-action="launch" data-saved-server-index="${index}"><svg><use href="#i-play"/></svg>启动</button>
        <button class="icon-btn danger" data-saved-server-action="delete" data-saved-server-index="${index}" title="从列表中删除"><svg><use href="#i-trash"/></svg></button>
      </div>
    </article>
  `).join('');
}

async function loadSavedServers(instanceId = state.multiplayer.serverInstanceId, force = false) {
  const bank = state.multiplayer.savedServers;
  if (!instanceId) {
    Object.assign(bank, { instanceId: null, items: [], loading: false, error: '', loaded: false });
    renderSavedServers();
    return;
  }
  if (!force && bank.instanceId === instanceId && (bank.loading || bank.loaded)) return;
  bank.instanceId = instanceId;
  bank.loading = true;
  bank.error = '';
  bank.loaded = false;
  renderSavedServers();
  try {
    const items = await window.aether.instances.servers(instanceId);
    if (bank.instanceId !== instanceId) return;
    bank.items = Array.isArray(items) ? items : [];
    bank.loaded = true;
  } catch (error) {
    if (bank.instanceId !== instanceId) return;
    bank.items = [];
    bank.error = error.message;
  } finally {
    if (bank.instanceId === instanceId) {
      bank.loading = false;
      renderSavedServers();
    }
  }
}

function ensureSavedServersLoaded() {
  const instanceId = state.multiplayer.serverInstanceId;
  const bank = state.multiplayer.savedServers;
  if (!instanceId || (bank.instanceId === instanceId && (bank.loading || bank.loaded || bank.error))) return;
  loadSavedServers(instanceId);
}

async function runSavedServerAction(button) {
  const action = button.dataset.savedServerAction;
  const instance = serverInstanceById(state.multiplayer.savedServers.instanceId);
  if (action === 'retry') {
    loadSavedServers(state.multiplayer.serverInstanceId, true);
    return;
  }
  if (!instance) {
    showToast('请选择实例', '', 'error');
    return;
  }
  const index = Number(button.dataset.savedServerIndex);
  const server = state.multiplayer.savedServers.items[index];
  if (!server) return;
  if (action === 'ping') {
    $('#serverPingAddress').value = server.ip;
    openModal('serverPingModal');
    await pingServerFromTool();
    return;
  }
  if (action === 'launch') {
    button.disabled = true;
    try {
      $('#multiplayerServerAddress').value = server.ip;
      state.multiplayer.serverInstanceId = instance.id;
      await saveSettings({ multiplayerServerAddress: server.ip });
      await window.aether.multiplayer.launchServer(instance.id, server.ip);
      state.running.add(instance.id);
      renderAllInstances();
      showToast('正在启动并连接服务器', `${server.name} · ${server.ip}`);
    } catch (error) {
      showToast('无法连接服务器', error.message, 'error');
    } finally {
      button.disabled = false;
    }
    return;
  }
  if (action === 'delete') {
    showConfirm({
      title: '删除这个服务器？',
      text: `将从 ${instance.name} 的服务器列表中移除“${server.name || server.ip}”。不会删除任何游戏文件。`,
      label: '删除服务器',
      action: async () => {
        const items = await window.aether.instances.deleteServer(instance.id, index);
        state.multiplayer.savedServers.items = items;
        state.multiplayer.savedServers.loaded = true;
        state.multiplayer.savedServers.error = '';
        renderSavedServers();
        showToast('服务器已从列表删除', server.ip);
      }
    });
  }
}

async function refreshMultiplayer({ polling = false } = {}) {
  if (!$('#page-multiplayer')?.classList.contains('active')) return;
  clearInterval(state.multiplayer.pollTimer);
  state.multiplayer.pollTimer = null;
  try {
    const service = await window.aether.multiplayer.status();
    state.multiplayer.service = service;
    state.multiplayer.roomState = service.state || null;
    state.multiplayer.error = service.error || '';
    renderMultiplayer();
  } catch (error) {
    state.multiplayer.service = { running: false, installed: false };
    state.multiplayer.error = error.message;
    renderMultiplayer();
  }
  if (polling) {
    state.multiplayer.pollTimer = setInterval(async () => {
      if (!$('#page-multiplayer')?.classList.contains('active')) return;
      try {
        const service = await window.aether.multiplayer.status();
        const nextState = service.state || null;
        const nextIndex = Number(nextState?.index) || 0;
        const changed = Boolean(service.running) !== Boolean(state.multiplayer.service?.running)
          || nextState?.state !== state.multiplayer.roomState?.state
          || nextIndex !== state.multiplayer.lastIndex;
        state.multiplayer.service = service;
        state.multiplayer.roomState = nextState;
        state.multiplayer.lastIndex = nextIndex;
        if (changed && !state.multiplayer.busy) renderMultiplayer();
      } catch {}
    }, 1200);
  }
}

async function startTerracotta() {
  if (state.multiplayer.busy) return;
  state.multiplayer.busy = true;
  state.multiplayer.error = '';
  state.multiplayer.notice = '正在安装并启动陶瓦联机...';
  renderMultiplayer();
  try {
    const service = await window.aether.multiplayer.start();
    state.multiplayer.service = service;
    state.multiplayer.roomState = service.state || { state: 'waiting', index: 0 };
    state.multiplayer.notice = '';
    showToast('陶瓦联机已启动', '现在可以创建或加入房间');
  } catch (error) {
    state.multiplayer.error = error.message;
    showToast('陶瓦联机启动失败', error.message, 'error');
  } finally {
    state.multiplayer.busy = false;
    renderMultiplayer();
    refreshMultiplayer({ polling: true });
  }
}

function applySettingsToUI() {
  const settings = state.settings;
  if (!settings) return;
  state.multiplayer.provider = 'terracotta';
  state.multiplayer.playerName = state.account?.type === 'microsoft'
    ? state.account.name
    : (settings.playerName || 'Steve');
  renderAccount();
  const activeTheme = themeNames.has(settings.themeColor) ? settings.themeColor : 'dark';
  applyTheme(activeTheme);
  $$('#themeOptions button').forEach((button) => button.classList.toggle('active', button.dataset.theme === activeTheme));
  $('#settingPlayerName').value = settings.playerName || '';
  $('#settingJavaPath').value = settings.javaPath || '';
  $('#settingGameDir').value = settings.gameDirectory || '';
  $('#settingMemory').value = settings.maxMemory || 4096;
  $('#settingConcurrency').value = settings.concurrency || 16;
  $('#memoryValue').textContent = `${settings.maxMemory || 4096} MB`;
  $('#concurrencyValue').textContent = String(settings.concurrency || 16);
  $('#customMirror').value = settings.customMirror || '';
  $('#customMirrorWrap').classList.toggle('hidden', settings.downloadSource !== 'custom');
  $$('#sourceOptions button').forEach((button) => button.classList.toggle('active', button.dataset.source === settings.downloadSource));
  $('#closeOnLaunch').classList.toggle('active', Boolean(settings.closeOnLaunch));
  $('#optimizeMemoryBeforeLaunch').classList.toggle('active', Boolean(settings.optimizeMemoryBeforeLaunch));
  if ($('#newInstanceMemory')) $('#newInstanceMemory').value = String(Math.min(16384, Math.max(2048, settings.maxMemory || 4096)));
  $('#modalMemory').value = String(Math.min(16384, Math.max(2048, settings.maxMemory || 4096)));
  $('#modalSource').value = settings.downloadSource || 'auto';
}

function renderAccount() {
  const account = state.account || { type: 'offline' };
  const online = account.type === 'microsoft';
  const name = online ? account.name : (state.settings?.playerName || 'Steve');
  $('#profileName').textContent = name;
  $('#profileAvatar').textContent = String(name || 'S').slice(0, 1).toUpperCase();
  $('#profileAvatar').classList.toggle('online-avatar', online);
  $('#profileSubtitle').textContent = online ? 'Microsoft 正版账户' : '离线档案';
  $('#accountOfflineView').classList.toggle('hidden', online);
  $('#accountOnlineView').classList.toggle('hidden', !online);
  $('#microsoftLoginView').classList.add('hidden');
  if (online) {
    $('#accountName').textContent = account.name;
    $('#accountUuid').textContent = account.id || '';
    $('#accountAvatar').textContent = String(account.name || 'M').slice(0, 1).toUpperCase();
  }
  if (!online) {
    $('#accountOfflineView .account-avatar').textContent = String(name || 'S').slice(0, 1).toUpperCase();
  }
}

function showMicrosoftLoginView(login) {
  state.microsoftLogin = login;
  $('#accountOfflineView').classList.add('hidden');
  $('#accountOnlineView').classList.add('hidden');
  $('#microsoftLoginView').classList.remove('hidden');
  $('#deviceCode').textContent = login.userCode;
  const status = $('#microsoftLoginStatus');
  status.textContent = '等待微软授权...';
  status.classList.remove('error');
  window.aether.system.openExternal(login.verificationUri).catch((error) => showToast('无法打开浏览器', error.message, 'error'));
}

function populateJavaSelects() {
  const options = ['<option value="">自动匹配（推荐）</option>', ...state.javaRuntimes.map((item) => `<option value="${escapeHtml(item.path)}">${escapeHtml(item.label)}</option>`)].join('');
  for (const id of ['newInstanceJava', 'modalJava', 'instanceJavaSelect', 'launchJavaSelect']) {
    const select = $('#' + id);
    if (!select) continue;
    const current = select.value;
    select.innerHTML = options;
    if (current && state.javaRuntimes.some((item) => item.path === current)) select.value = current;
  }
}

async function loadJavaRuntimes() {
  try {
    state.javaRuntimes = await window.aether.javaRuntimes();
    populateJavaSelects();
    if (!state.javaRuntimes.length) showToast('未检测到 Java', '创建时会自动下载匹配的 Java 运行时', 'error');
  } catch (error) {
    showToast('读取 Java 列表失败', error.message, 'error');
  }
}

function renderJavaToolList() {
  const list = $('#javaToolList');
  if (!list) return;
  const summary = $('#javaToolSummary');
  if (!state.javaRuntimes.length) {
    summary.textContent = '未检测到可用 Java，可在下方为实例自动准备 Mojang 官方运行时。';
  } else {
    summary.textContent = `已检测到 ${state.javaRuntimes.length} 个 Java 运行时，列表按主版本从高到低排列。`;
  }
  const runtimeRows = state.javaRuntimes.length ? state.javaRuntimes.map((runtime) => `
    <div class="java-tool-row">
      <span class="java-tool-version">J${escapeHtml(runtime.major)}</span>
      <div class="java-tool-copy"><strong>${escapeHtml(runtime.label)}</strong><small title="${escapeHtml(runtime.path)}">${escapeHtml(runtime.path)}</small></div>
      <span class="java-tool-source">${escapeHtml(runtime.source || '本机')}</span>
    </div>`).join('') : '<div class="backup-empty"><strong>没有检测到 Java</strong><p>可在设置中手动指定 java.exe 路径，或使用下方实例操作自动下载。</p></div>';
  const installedMajors = new Set(state.javaRuntimes.map((runtime) => Number(runtime.major)));
  const instanceRows = state.instances.length
    ? `<div class="java-runtime-section-title"><strong>实例 Java 状态</strong><span>自动匹配并下载缺失运行时</span></div>${state.instances.map((instance) => {
      const required = Number(instance.javaMajor) || null;
      const ready = required ? installedMajors.has(required) : null;
      return `<div class="java-instance-row">
        <span class="java-tool-version">${required ? `J${required}` : 'AUTO'}</span>
        <div class="java-tool-copy"><strong>${escapeHtml(instance.name)}</strong><small>Minecraft ${escapeHtml(instance.mcVersion)} · ${escapeHtml(loaderLabels[instance.loader] || instance.loader)}</small></div>
        <button class="btn ${ready ? 'ghost' : 'primary'} small" data-prepare-java="${escapeHtml(instance.id)}" ${ready ? 'disabled' : ''}>${ready ? '已就绪' : '准备 Java'}</button>
      </div>`;
    }).join('')}`
    : '';
  list.innerHTML = instanceRows + runtimeRows;
}

let memoryOptimizeRun = null;
let memoryOptimizeTicker = null;

function setMemoryOptimizeButton(label, disabled = false) {
  const button = $('#runMemoryOptimize');
  if (!button) return;
  button.disabled = disabled;
  button.innerHTML = `<svg><use href="#i-refresh"/></svg>${escapeHtml(label)}`;
}

function resetMemoryOptimizeView() {
  const modal = $('#toolsMemoryView .memory-optimize-panel');
  const bar = $('#memoryOptimizeProgressBar');
  if (!modal || !bar) return;
  modal.classList.remove('running', 'success', 'error');
  bar.style.transition = 'none';
  bar.style.width = '0%';
  requestAnimationFrame(() => { bar.style.transition = ''; });
  $('#memoryOptimizeTitle').textContent = '准备优化内存';
  $('#memoryOptimizeDetail').textContent = '将回收后台程序暂时不用的物理内存页。';
  $('#memoryBeforeFree').textContent = '—';
  $('#memoryAfterFree').textContent = '—';
  $('#memoryTrimmedBytes').textContent = '—';
  $('#memoryTrimmedCount').textContent = '—';
  setMemoryOptimizeButton('开始优化');
}

function openMemoryOptimizeTool() {
  openToolPage('memory');
}

async function runMemoryOptimization() {
  if (memoryOptimizeRun) return;
  const modal = $('#toolsMemoryView .memory-optimize-panel');
  const bar = $('#memoryOptimizeProgressBar');
  const title = $('#memoryOptimizeTitle');
  const detail = $('#memoryOptimizeDetail');
  if (!modal || !bar || !title || !detail) return;

  modal.classList.remove('success', 'error');
  modal.classList.add('running');
  setMemoryOptimizeButton('正在优化...', true);
  title.textContent = '正在扫描后台进程';
  detail.textContent = '正在识别可整理的进程工作集，不会结束任何程序。';
  bar.style.width = '6%';
  let progress = 6;
  const startedAt = Date.now();
  clearInterval(memoryOptimizeTicker);
  memoryOptimizeTicker = setInterval(() => {
    progress = Math.min(92, progress + Math.max(0.6, (92 - progress) * 0.07));
    bar.style.width = `${progress.toFixed(1)}%`;
    if (Date.now() - startedAt > 2600) {
      title.textContent = '正在统计可用内存';
      detail.textContent = '等待系统回收闲置内存页并统计整理结果。';
    } else if (Date.now() - startedAt > 900) {
      title.textContent = '正在整理闲置工作集';
      detail.textContent = '逐个整理当前用户可访问的后台进程。';
    }
  }, 220);

  try {
    memoryOptimizeRun = Promise.resolve(window.aether.tools.optimizeMemory());
    const result = await memoryOptimizeRun;
    clearInterval(memoryOptimizeTicker);
    memoryOptimizeTicker = null;
    const before = Math.max(0, Number(result.beforeFreeBytes) || 0);
    const after = Math.max(0, Number(result.afterFreeBytes) || 0);
    const reclaimed = Math.max(0, Number(result.reclaimedBytes) || 0);
    const trimmedBytes = Math.max(0, Number(result.trimmedBytes) || 0);
    const trimmed = Math.max(0, Number(result.trimmedProcesses) || 0);
    const seconds = (Math.max(0, Number(result.elapsedMs) || 0) / 1000).toFixed(1);
    $('#memoryBeforeFree').textContent = formatBytes(before);
    $('#memoryAfterFree').textContent = formatBytes(after);
    $('#memoryTrimmedBytes').textContent = formatBytes(trimmedBytes);
    $('#memoryTrimmedCount').textContent = `${trimmed} 个`;
    bar.style.width = '100%';
    modal.classList.remove('running');
    modal.classList.add('success');
    title.textContent = trimmed > 0 || reclaimed > 0 ? '内存优化完成' : '内存已保持轻快';
    detail.textContent = trimmed > 0 && reclaimed > 0
      ? `已整理 ${trimmed} 个进程，耗时 ${seconds} 秒；系统可用内存增加 ${formatBytes(reclaimed)}。`
      : trimmed > 0
        ? `已整理 ${trimmed} 个进程，耗时 ${seconds} 秒；期间系统可用内存受后台活动影响。`
        : `当前没有可整理的闲置工作集，耗时 ${seconds} 秒。`;
    setMemoryOptimizeButton('再次优化');
    showToast('内存优化完成', trimmedBytes > 0 ? `已整理 ${formatBytes(trimmedBytes)} 工作集` : '当前内存已处于轻快状态');
  } catch (error) {
    clearInterval(memoryOptimizeTicker);
    memoryOptimizeTicker = null;
    bar.style.width = '100%';
    modal.classList.remove('running');
    modal.classList.add('error');
    title.textContent = '内存优化失败';
    detail.textContent = error?.message || '未知错误';
    setMemoryOptimizeButton('重试');
    showToast('内存优化失败', error?.message || '未知错误', 'error');
  } finally {
    memoryOptimizeRun = null;
  }
}

async function openJavaTool() {
  openToolPage('java');
}

function populateToolLogInstances() {
  const select = $('#toolLogInstance');
  if (!select) return;
  const previous = select.value;
  select.innerHTML = '<option value="">请选择实例</option>' + state.instances
    .map((instance) => `<option value="${escapeHtml(instance.id)}">${escapeHtml(instance.name)} · ${escapeHtml(instance.mcVersion)} · ${escapeHtml(loaderLabels[instance.loader] || instance.loader)}</option>`)
    .join('');
  if (state.instances.some((instance) => instance.id === previous)) select.value = previous;
}

function openLogTool() {
  openToolPage('logs');
}

async function runLogTool() {
  const id = $('#toolLogInstance').value;
  if (!id) {
    showToast('请选择实例', '', 'error');
    return;
  }
  const button = $('#runToolLog');
  button.disabled = true;
  try {
    await openCrashDiagnosis(id);
  } finally {
    button.disabled = false;
  }
}

function populateHealthInstances(preferredId = '') {
  const select = $('#healthInstance');
  if (!select) return;
  const previous = preferredId || select.value || state.health.instanceId;
  select.innerHTML = state.instances
    .map((instance) => `<option value="${escapeHtml(instance.id)}">${escapeHtml(instance.name)} · ${escapeHtml(instance.mcVersion)} · ${escapeHtml(loaderLabels[instance.loader] || instance.loader)}</option>`)
    .join('');
  if (state.instances.some((instance) => instance.id === previous)) select.value = previous;
  else if (state.instances[0]) select.value = state.instances[0].id;
}

function healthScoreClass(score) {
  return score >= 90 ? 'good' : score >= 70 ? 'warn' : 'bad';
}

function healthRepairStats(report) {
  const missing = report?.mods?.missingDependencies?.length || 0;
  const corrupt = Array.isArray(report?.mods?.corruptFiles)
    ? report.mods.corruptFiles.length
    : Number(report?.mods?.corrupt) || 0;
  const duplicates = (report?.mods?.duplicateIds || [])
    .reduce((sum, item) => sum + Math.max(0, (item.files || []).length - 1), 0);
  return { missing, corrupt, duplicates, total: missing + corrupt + duplicates };
}

function renderHealthRepairNotice(result) {
  if (!result) return '';
  const installed = result.installed || [];
  const quarantined = result.quarantined || [];
  const unresolved = result.unresolved || [];
  const failed = result.failed || [];
  const issueCount = unresolved.length + failed.length;
  if (!installed.length && !quarantined.length && !issueCount) return '';
  const installedNames = [...new Set(installed.map((item) => item.name || item.fileName).filter(Boolean))];
  const keptNames = (result.kept || []).map((item) => `${item.fileName}（${item.modId}）`);
  const unresolvedNames = [
    ...unresolved.map((item) => item.modId),
    ...failed.map((item) => item.title || item.projectId)
  ].filter(Boolean);
  return `
    <div class="health-repair-result ${issueCount ? 'partial' : 'success'}">
      <span><svg><use href="#i-${issueCount ? 'info' : 'check'}"/></svg></span>
      <div>
        <strong>${issueCount ? '已完成可自动处理的修复' : '实例修复完成'}</strong>
        <p>安装前置 ${installed.length} 个 · 隔离异常模组 ${quarantined.length} 个${keptNames.length ? ` · 保留较新的重复项 ${keptNames.length} 个` : ''}</p>
        ${installedNames.length ? `<small>已安装：${escapeHtml(installedNames.slice(0, 6).join('、'))}${installedNames.length > 6 ? ` 等 ${installedNames.length} 个` : ''}</small>` : ''}
        ${unresolvedNames.length ? `<small class="warn">仍需手动处理：${escapeHtml(unresolvedNames.slice(0, 6).join('、'))}${unresolvedNames.length > 6 ? ` 等 ${unresolvedNames.length} 项` : ''}</small>` : ''}
      </div>
    </div>`;
}

function renderHealthReport(report) {
  const root = $('#healthReport');
  if (!root) return;
  if (!report) {
    root.innerHTML = '<div class="health-empty"><span><svg><use href="#i-shield"/></svg></span><strong>准备检查实例</strong><p>选择实例后开始扫描。存档、模组和配置不会被删除。</p></div>';
    return;
  }
  const maxCategory = Math.max(1, ...(report.categories || []).map((category) => category.bytes));
  const scoreClass = healthScoreClass(report.score);
  const issueLabels = { error: '错误', warning: '警告', info: '提示', ok: '正常' };
  const issueIcons = { error: 'info', warning: 'info', info: 'info', ok: 'check' };
  const repairStats = healthRepairStats(report);
  const repairDisabled = report.running || state.health.cleaning || state.health.repairing || repairStats.total <= 0;
  root.innerHTML = `
    <div class="health-summary ${scoreClass}">
      <div class="health-score" style="--health-score:${Math.max(0, Math.min(100, report.score)) * 3.6}deg"><strong>${report.score}</strong><small>健康分</small></div>
      <div class="health-summary-copy"><span>${escapeHtml(report.instanceName)} · Minecraft ${escapeHtml(report.mcVersion)}</span><h3>${report.score >= 90 ? '实例状态良好' : report.score >= 70 ? '建议处理发现的问题' : '实例需要维护'}</h3><p>${escapeHtml(loaderLabels[report.loader] || report.loader)} · 已扫描 ${formatCount(report.fileCount)} 个文件${report.truncated ? ' · 已达到扫描上限' : ''}</p></div>
      <div class="health-summary-stats">
        <div><small>总占用</small><strong>${formatBytes(report.totalBytes)}</strong></div>
        <div><small>启用模组</small><strong>${report.mods.active}</strong></div>
        <div><small>停用模组</small><strong>${report.mods.disabled}</strong></div>
        <div><small>可安全清理</small><strong>${formatBytes(report.cleanableBytes)}</strong></div>
      </div>
    </div>
    ${renderHealthRepairNotice(state.health.lastRepair)}
    <div class="health-section-title"><strong>空间分布</strong><span>按实例目录统计</span></div>
    <div class="health-categories">
      ${(report.categories || []).filter((category) => category.bytes > 0).map((category) => `
        <div class="health-category-row"><span>${escapeHtml(category.label)}<small>${formatCount(category.files)} 个文件</small></span><div><i style="width:${Math.max(2, Math.round(category.bytes / maxCategory * 100))}%"></i></div><strong>${formatBytes(category.bytes)}</strong></div>
      `).join('') || '<div class="health-inline-empty">实例目录中还没有可统计的文件。</div>'}
    </div>
    <div class="health-section-title"><strong>检查结果</strong><span>${report.issues.length} 项</span></div>
    <div class="health-issues">
      ${report.issues.map((issue) => `<div class="health-issue ${issue.severity}"><span><svg><use href="#i-${issueIcons[issue.severity] || 'info'}"/></svg></span><div><strong>${escapeHtml(issue.title)}</strong><p>${escapeHtml(issue.detail)}</p></div><em>${issueLabels[issue.severity] || escapeHtml(issue.severity)}</em></div>`).join('')}
    </div>
    ${report.recommendations.length ? `<div class="health-recommendations"><strong>建议操作</strong><ul>${report.recommendations.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>` : ''}
    <div class="health-section-title"><strong>占用最大的文件</strong><span>前 ${report.topFiles.length} 项</span></div>
    <div class="health-top-files">
      ${report.topFiles.map((file) => `<div><span title="${escapeHtml(file.path)}">${escapeHtml(file.path)}</span><strong>${formatBytes(file.size)}</strong></div>`).join('') || '<div class="health-inline-empty">没有可显示的文件。</div>'}
    </div>
    <div class="health-actions">
      <button class="btn ghost" data-health-folder="mods"><svg><use href="#i-cube"/></svg>打开模组目录</button>
      <button class="btn ghost" data-health-folder="logs"><svg><use href="#i-info"/></svg>打开日志目录</button>
      <button class="btn primary" id="repairHealthReport" ${repairDisabled ? 'disabled' : ''}><svg><use href="#i-refresh"/></svg>${repairStats.total > 0 ? `修复发现的问题（${repairStats.total}）` : '无需修复'}</button>
      <button class="btn ghost" id="cleanupHealthArtifacts" ${report.running || state.health.repairing || report.cleanableBytes <= 0 ? 'disabled' : ''}><svg><use href="#i-trash"/></svg>${report.cleanableBytes > 0 ? `安全清理 ${formatBytes(report.cleanableBytes)}` : '无需清理'}</button>
    </div>`;
}

async function runHealthCheck() {
  if (state.health.loading) return;
  const id = $('#healthInstance').value;
  if (!id) {
    showToast('请选择实例', '', 'error');
    return;
  }
  clearInterval(state.health.scanTimer);
  state.health.instanceId = id;
  state.health.loading = true;
  state.health.report = null;
  state.health.lastRepair = null;
  state.health.scanStartedAt = performance.now();
  $('#runHealthCheck').disabled = true;
  $('#healthInstance').disabled = true;
  $('#healthReport').innerHTML = `
    <div class="health-scanning">
      <div class="health-scan-orbit"><span><svg><use href="#i-shield"/></svg></span><i></i><i></i></div>
      <strong id="healthScanStage">正在读取实例目录</strong>
      <p id="healthScanDetail">统计存档、模组、资源包与其他文件...</p>
      <div class="health-scan-progress"><i id="healthScanProgress"></i></div>
      <small id="healthScanPercent">0%</small>
    </div>`;
  const stages = [
    { at: 0, title: '正在读取实例目录', detail: '统计存档、模组、资源包与其他文件...' },
    { at: 600, title: '分析磁盘占用', detail: '整理各目录大小与体积最大的文件...' },
    { at: 1200, title: '读取模组元数据', detail: '解析 Fabric、Forge 与 NeoForge 的 JAR 信息...' },
    { at: 1900, title: '检查前置与冲突', detail: '比对重复模组 ID、缺失依赖与损坏文件...' },
    { at: 2500, title: '生成维护建议', detail: '计算健康分并整理可安全清理的内容...' }
  ];
  state.health.scanTimer = setInterval(() => {
    const elapsed = performance.now() - state.health.scanStartedAt;
    const progress = Math.min(96, Math.round(elapsed / 3000 * 100));
    const stage = [...stages].reverse().find((item) => elapsed >= item.at) || stages[0];
    const bar = $('#healthScanProgress');
    const title = $('#healthScanStage');
    const detail = $('#healthScanDetail');
    const percent = $('#healthScanPercent');
    if (bar) bar.style.width = `${progress}%`;
    if (title) title.textContent = stage.title;
    if (detail) detail.textContent = stage.detail;
    if (percent) percent.textContent = `${progress}%`;
  }, 80);
  try {
    const [outcome] = await Promise.all([
      window.aether.instances.health(id).then((report) => ({ report })).catch((error) => ({ error })),
      new Promise((resolve) => setTimeout(resolve, 3000))
    ]);
    clearInterval(state.health.scanTimer);
    state.health.scanTimer = null;
    const bar = $('#healthScanProgress');
    const title = $('#healthScanStage');
    const detail = $('#healthScanDetail');
    const percent = $('#healthScanPercent');
    if (bar) bar.style.width = '100%';
    if (title) title.textContent = '体检完成';
    if (detail) detail.textContent = '正在生成实例健康报告...';
    if (percent) percent.textContent = '100%';
    await new Promise((resolve) => setTimeout(resolve, 220));
    if (outcome.error) throw outcome.error;
    state.health.report = outcome.report;
    renderHealthReport(state.health.report);
  } catch (error) {
    $('#healthReport').innerHTML = `<div class="health-empty error"><span><svg><use href="#i-info"/></svg></span><strong>体检失败</strong><p>${escapeHtml(error.message)}</p></div>`;
  } finally {
    clearInterval(state.health.scanTimer);
    state.health.scanTimer = null;
    state.health.loading = false;
    $('#runHealthCheck').disabled = false;
    $('#healthInstance').disabled = false;
  }
}

function renderHealthRepairing(progress = 4, stage = '正在分析可修复项目', detail = '检查缺失前置、损坏模组与重复版本...') {
  $('#healthReport').innerHTML = `
    <div class="health-scanning health-repairing">
      <div class="health-scan-orbit"><span><svg><use href="#i-refresh"/></svg></span><i></i><i></i></div>
      <strong id="healthRepairStage">${escapeHtml(stage)}</strong>
      <p id="healthRepairDetail">${escapeHtml(detail)}</p>
      <div class="health-scan-progress"><i id="healthRepairProgress" style="width:${Math.max(0, Math.min(100, progress))}%"></i></div>
      <small id="healthRepairPercent">${Math.max(0, Math.min(100, progress))}%</small>
    </div>`;
}

function requestHealthRepair() {
  const report = state.health.report;
  if (!report || report.running || state.health.repairing || state.health.loading) return;
  const stats = healthRepairStats(report);
  if (stats.total <= 0) return;
  const steps = [];
  if (stats.missing) steps.push(`从 Modrinth 精确匹配并安装 ${stats.missing} 个缺失前置`);
  if (stats.corrupt) steps.push(`隔离 ${stats.corrupt} 个无法读取的损坏模组`);
  if (stats.duplicates) steps.push(`为 ${stats.duplicates} 个重复副本保留较新版本并隔离其余文件`);
  showConfirm({
    title: '修复实例发现的问题？',
    text: `${steps.join('；')}。被隔离的模组会移动到启动器备份目录，不会永久删除；依赖安装和校验结果会显示在体检报告中。`,
    label: '开始修复',
    action: async () => {
      closeModal('confirmModal');
      await runHealthRepair();
    }
  });
}

async function runHealthRepair() {
  const id = state.health.instanceId;
  if (!id || state.health.repairing) return;
  const previousReport = state.health.report;
  state.health.repairing = true;
  state.health.lastRepair = null;
  $('#runHealthCheck').disabled = true;
  $('#healthInstance').disabled = true;
  renderHealthRepairing();
  const started = performance.now();
  clearInterval(state.health.repairTimer);
  state.health.repairTimer = setInterval(() => {
    const elapsed = performance.now() - started;
    const activeTask = [...state.tasks.values()]
      .filter((task) => task.kind === 'mod' && task.status === 'running')
      .sort((a, b) => Number(b.updatedAt || b.startedAt || 0) - Number(a.updatedAt || a.startedAt || 0))[0];
    let percent = Math.min(18, 5 + Math.round(elapsed / 700 * 13));
    let stage = '正在隔离异常模组';
    let detail = '损坏 JAR 与重复副本会先保存到备份目录。';
    if (activeTask) {
      percent = Math.max(12, Math.min(94, 12 + Math.round(Number(activeTask.progress || 0) * 0.82)));
      stage = activeTask.stage || '正在安装前置依赖';
      detail = activeTask.currentFile || activeTask.detail || '正在解析兼容版本...';
    } else if (elapsed >= 1400) {
      stage = '正在匹配缺失前置';
      detail = '按 Minecraft 版本与模组加载器精确匹配 Modrinth 项目。';
    }
    const bar = $('#healthRepairProgress');
    const percentLabel = $('#healthRepairPercent');
    const stageLabel = $('#healthRepairStage');
    const detailLabel = $('#healthRepairDetail');
    if (bar) bar.style.width = `${percent}%`;
    if (percentLabel) percentLabel.textContent = `${percent}%`;
    if (stageLabel) stageLabel.textContent = stage;
    if (detailLabel) detailLabel.textContent = detail;
  }, 80);
  try {
    const result = await window.aether.instances.repairHealth(id);
    clearInterval(state.health.repairTimer);
    state.health.repairTimer = null;
    const bar = $('#healthRepairProgress');
    const percent = $('#healthRepairPercent');
    const stage = $('#healthRepairStage');
    const detail = $('#healthRepairDetail');
    if (bar) bar.style.width = '100%';
    if (percent) percent.textContent = '100%';
    if (stage) stage.textContent = '修复已完成';
    if (detail) detail.textContent = '正在重新扫描实例并更新健康报告...';
    await new Promise((resolve) => setTimeout(resolve, 240));
    state.health.report = result.after;
    state.health.lastRepair = result;
    renderHealthReport(result.after);
    const remaining = (result.unresolved?.length || 0) + (result.failed?.length || 0);
    const installedCount = result.installed?.length || 0;
    const quarantinedCount = result.quarantined?.length || 0;
    showToast(
      remaining ? '部分问题需要手动处理' : '实例修复完成',
      `安装前置 ${installedCount} 个 · 隔离异常模组 ${quarantinedCount} 个${remaining ? ` · 仍有 ${remaining} 项未自动处理` : ''}`,
      remaining && !installedCount && !quarantinedCount ? 'error' : 'success'
    );
  } catch (error) {
    clearInterval(state.health.repairTimer);
    state.health.repairTimer = null;
    state.health.report = previousReport;
    renderHealthReport(previousReport);
    showToast('实例修复失败', error.message, 'error');
  } finally {
    state.health.repairing = false;
    $('#runHealthCheck').disabled = false;
    $('#healthInstance').disabled = false;
  }
}

function openHealthTool(preferredInstanceId = '') {
  if (!state.instances.length) {
    showToast('还没有实例', '创建实例后才能进行体检', 'error');
    return;
  }
  populateHealthInstances(preferredInstanceId);
  openModal('healthModal');
  runHealthCheck();
}

function populateNamedToolInstanceSelect(selectId, selectedId = '') {
  const select = $(`#${selectId}`);
  if (!select) return '';
  select.innerHTML = state.instances
    .map((instance) => `<option value="${escapeHtml(instance.id)}">${escapeHtml(instance.name)} · Minecraft ${escapeHtml(instance.mcVersion)}</option>`)
    .join('');
  const preferred = selectedId || select.value || state.instances[0]?.id || '';
  if (state.instances.some((instance) => instance.id === preferred)) select.value = preferred;
  return select.value;
}

function renderSafeModeStatus(status) {
  const box = $('#safeModeStatus');
  if (!box || !status) return;
  box.classList.toggle('active', status.disabled);
  box.innerHTML = `
    <span><svg><use href="#i-${status.disabled ? 'refresh' : 'shield'}"/></svg></span>
    <div><strong>${status.disabled ? '安全模式已准备' : escapeHtml(status.instanceName)}</strong><p>${status.disabled
      ? `已暂时移出 ${status.disabledMods} 个模组。可恢复模组，或直接启动游戏进行诊断。`
      : `当前有 ${status.activeMods} 个启用模组。安全模式会暂存这些文件，游戏退出后自动放回。`}</p></div>`;
  $('#safeModeRestore').disabled = !status.disabled || status.running;
  $('#safeModeLaunch').disabled = status.running;
  $('#safeModeLaunch').innerHTML = `<svg><use href="#i-play"/></svg>${status.disabled ? '使用当前安全模式启动' : '安全模式启动'}`;
}

async function loadSafeModeStatus(id) {
  state.safeMode.instanceId = id;
  if (!id) {
    $('#safeModeStatus').classList.remove('active');
    $('#safeModeStatus').innerHTML = '<span><svg><use href="#i-shield"/></svg></span><div><strong>等待选择实例</strong><p>创建实例后即可检查模组状态并使用安全模式。</p></div>';
    $('#safeModeRestore').disabled = true;
    $('#safeModeLaunch').disabled = true;
    return;
  }
  state.safeMode.loading = true;
  $('#safeModeStatus').innerHTML = '<span><span class="mod-spinner"></span></span><div><strong>正在检查模组状态</strong><p>读取实例与临时禁用目录...</p></div>';
  try {
    state.safeMode.status = await window.aether.instances.safeModeStatus(id);
    renderSafeModeStatus(state.safeMode.status);
  } catch (error) {
    $('#safeModeStatus').innerHTML = `<span><svg><use href="#i-info"/></svg></span><div><strong>读取失败</strong><p>${escapeHtml(error.message)}</p></div>`;
    $('#safeModeLaunch').disabled = true;
    $('#safeModeRestore').disabled = true;
  } finally {
    state.safeMode.loading = false;
  }
}

async function openSafeModeTool() {
  openToolPage('safe');
}

async function launchSafeModeFromTool() {
  const id = $('#safeModeInstance').value;
  if (!id || state.safeMode.loading) return;
  const button = $('#safeModeLaunch');
  button.disabled = true;
  button.textContent = '正在准备安全模式...';
  try {
    const result = await window.aether.instances.launchSafeMode(id, {});
    showToast('已进入安全模式', result.autoRestore ? '游戏退出后会自动恢复全部模组' : '当前模组已处于安全模式禁用的状态');
    await loadSafeModeStatus(id);
  } catch (error) {
    showToast('安全模式启动失败', error.message, 'error');
    await loadSafeModeStatus(id);
  }
}

async function restoreSafeModeMods() {
  const id = $('#safeModeInstance').value;
  if (!id) return;
  const button = $('#safeModeRestore');
  button.disabled = true;
  try {
    const status = await window.aether.instances.restoreMods(id);
    state.safeMode.status = status;
    renderSafeModeStatus(status);
    showToast('全部模组已恢复', `${status.activeMods} 个模组重新进入加载范围`);
  } catch (error) {
    showToast('恢复模组失败', error.message, 'error');
    button.disabled = false;
  }
}

function renderWorldVault() {
  const vault = state.worldVault;
  const summary = $('#worldVaultSummary');
  const list = $('#worldVaultList');
  if (!vault.instanceId) {
    $('#worldVaultBackupAll').disabled = true;
    summary.innerHTML = '<strong>等待选择实例</strong><small>选择实例后读取存档与历史快照。</small>';
    list.innerHTML = '<div class="backup-empty">暂无快照</div>';
    return;
  }
  const instance = state.instances.find((item) => item.id === vault.instanceId);
  $('#worldVaultBackupAll').disabled = !instance;
  summary.innerHTML = `<strong>${escapeHtml(instance?.name || '实例')}</strong><small>${vault.worlds.length} 个世界 · ${vault.backups.length} 份历史快照</small>`;
  if (!vault.backups.length) {
    list.innerHTML = '<div class="backup-empty"><strong>还没有存档快照</strong><p>点击“备份全部世界”创建第一组时光机快照。</p></div>';
    return;
  }
  list.innerHTML = vault.backups.map((backup) => `
    <div class="vault-row">
      <span><svg><use href="#i-box"/></svg></span>
      <div><strong>${escapeHtml(backup.worldFolder)}</strong><small>${escapeHtml(formatBackupTime(backup.createdAt))} · ${formatBytes(backup.size)}</small></div>
      <button class="btn ghost" data-vault-restore="${escapeHtml(backup.path)}"><svg><use href="#i-refresh"/></svg>回滚</button>
    </div>`).join('');
}

async function loadWorldVault(id = $('#worldVaultInstance').value) {
  if (!id) {
    state.worldVault.instanceId = '';
    state.worldVault.worlds = [];
    state.worldVault.backups = [];
    renderWorldVault();
    return;
  }
  state.worldVault.instanceId = id;
  state.worldVault.loading = true;
  $('#worldVaultBackupAll').disabled = true;
  $('#worldVaultList').innerHTML = '<div class="backup-empty">正在读取世界与历史快照...</div>';
  try {
    const [worlds, backupData] = await Promise.all([
      window.aether.instances.listWorlds(id),
      window.aether.instances.worldBackups(id)
    ]);
    state.worldVault.worlds = worlds;
    state.worldVault.backups = backupData.backups || [];
    renderWorldVault();
  } catch (error) {
    $('#worldVaultList').innerHTML = `<div class="backup-empty">读取失败：${escapeHtml(error.message)}</div>`;
  } finally {
    state.worldVault.loading = false;
    $('#worldVaultBackupAll').disabled = !state.worldVault.instanceId || !state.instances.some((item) => item.id === state.worldVault.instanceId);
  }
}

async function openWorldVaultTool() {
  openToolPage('vault');
}

async function backupAllVaultWorlds() {
  const id = $('#worldVaultInstance').value;
  if (!id || state.worldVault.loading) return;
  const button = $('#worldVaultBackupAll');
  button.disabled = true;
  button.textContent = '正在备份...';
  try {
    const result = await window.aether.instances.backupAllWorlds(id);
    showToast('全部世界已备份', `${result.count} 个世界 · ${formatBytes(result.totalBytes)}`);
    await loadWorldVault(id);
  } catch (error) {
    showToast('备份世界失败', error.message, 'error');
  } finally {
    button.disabled = false;
    button.innerHTML = '<svg><use href="#i-box"/></svg>备份全部世界';
  }
}

function requestWorldVaultRestore(backupPath) {
  const id = state.worldVault.instanceId;
  const backup = state.worldVault.backups.find((item) => item.path === backupPath);
  if (!id || !backup) return;
  showConfirm({
    title: '回滚这个存档快照？',
    text: `世界“${backup.worldFolder}”将恢复到 ${formatBackupTime(backup.createdAt)}。当前世界会先自动创建一份保险快照。`,
    label: '回滚存档',
    action: async () => {
      const result = await window.aether.instances.restoreWorldBackup(id, backupPath);
      await loadWorldVault(id);
      showToast('存档已回滚', `${result.worldFolder} · 当前状态已另存为保险快照`);
    }
  });
}

function fillServerBuilderVersions() {
  const select = $('#serverBuilderVersion');
  const versions = state.versions.filter((version) => ['release', 'snapshot'].includes(version.type)).slice(0, 140);
  select.innerHTML = versions.map((version) => `<option value="${escapeHtml(version.id)}">${escapeHtml(version.id)} · ${version.type === 'release' ? '正式版' : '快照'}</option>`).join('');
  const preferred = state.latest?.release;
  if (preferred && versions.some((version) => version.id === preferred)) select.value = preferred;
  else if (versions[0]) select.value = versions[0].id;
  updateServerBuilderDefaults();
}

function updateServerBuilderDefaults() {
  const name = $('#serverBuilderName');
  const version = $('#serverBuilderVersion').value;
  if (name && (!name.value || name.dataset.auto === 'true')) {
    name.value = `风满 ${version} Server`;
    name.dataset.auto = 'true';
  }
}

function syncServerBuilderButton() {
  $('#serverBuilderCreate').disabled = !$('#serverBuilderEula').checked
    || !$('#serverBuilderVersion').value
    || !$('#serverBuilderName').value.trim()
    || state.serverBuilder.creating;
}

function renderServerBuilderList() {
  const list = $('#serverBuilderList');
  const servers = state.serverBuilder.servers || [];
  if (!servers.length) {
    list.innerHTML = '<div class="backup-empty">还没有创建服务器</div>';
    return;
  }
  list.innerHTML = servers.map((server) => `
    <div class="server-builder-row">
      <span><svg><use href="#i-server"/></svg></span>
      <div><strong>${escapeHtml(server.name)}</strong><small>Minecraft ${escapeHtml(server.mcVersion)} · 端口 ${server.port} · ${server.memory} MB · ${server.onlineMode ? '正版验证' : '离线验证'} · ${formatBytes(server.jarBytes)}</small></div>
      <div class="server-builder-actions">
        <button class="btn ghost" data-server-open="${escapeHtml(server.folderName)}"><svg><use href="#i-folder"/></svg>目录</button>
        <button class="btn ghost" data-server-auth="${escapeHtml(server.folderName)}" data-current-auth="${server.onlineMode ? 'true' : 'false'}"><svg><use href="#i-shield"/></svg>${server.onlineMode ? '改离线' : '改正版'}</button>
        <button class="btn primary" data-server-start="${escapeHtml(server.folderName)}"><svg><use href="#i-play"/></svg>开服</button>
      </div>
    </div>`).join('');
}

async function loadServerBuilderList() {
  try {
    state.serverBuilder.servers = await window.aether.tools.listServers();
    renderServerBuilderList();
  } catch (error) {
    $('#serverBuilderList').innerHTML = `<div class="backup-empty">读取失败：${escapeHtml(error.message)}</div>`;
  }
}

async function openServerBuilderTool() {
  if (!state.versions.length) await loadVersions();
  $('#serverBuilderName').dataset.auto = 'true';
  fillServerBuilderVersions();
  $('#serverBuilderEula').checked = false;
  $('#serverBuilderOnlineMode').value = state.account?.type === 'microsoft' ? 'true' : 'false';
  $('#serverBuilderPort').value = '25565';
  syncServerBuilderButton();
  openModal('serverBuilderModal');
  await loadServerBuilderList();
}

async function createServerFromTool() {
  if (state.serverBuilder.creating || !$('#serverBuilderEula').checked) return;
  const button = $('#serverBuilderCreate');
  const payload = {
    mcVersion: $('#serverBuilderVersion').value,
    name: $('#serverBuilderName').value.trim(),
    memory: Number($('#serverBuilderMemory').value),
    port: Number($('#serverBuilderPort').value),
    onlineMode: $('#serverBuilderOnlineMode').value === 'true',
    acceptEula: true
  };
  if (!payload.mcVersion || !payload.name) {
    showToast('请填写服务器版本和名称', '', 'error');
    return;
  }
  state.serverBuilder.creating = true;
  syncServerBuilderButton();
  button.textContent = '正在准备服务器...';
  try {
    const result = await window.aether.tools.createServer(payload);
    finalizeDownloadTask(result.taskId, { title: `创建服务器 ${result.name}`, detail: '服务器已创建' });
    showToast('服务器创建完成', `${result.name} · 端口 ${result.port}`);
    await loadServerBuilderList();
    await window.aether.tools.openServerFolder(result.folderName);
  } catch (error) {
    showToast('创建服务器失败', error.message, 'error');
  } finally {
    state.serverBuilder.creating = false;
    button.innerHTML = '<svg><use href="#i-bolt"/></svg>下载并创建服务器';
    syncServerBuilderButton();
  }
}

async function handleServerBuilderAction(event) {
  const open = event.target.closest('[data-server-open]');
  const start = event.target.closest('[data-server-start]');
  const auth = event.target.closest('[data-server-auth]');
  if (!open && !start && !auth) return;
  const button = open || start || auth;
  button.disabled = true;
  try {
    if (open) {
      await window.aether.tools.openServerFolder(open.dataset.serverOpen);
    } else if (start) {
      await window.aether.tools.startServer(start.dataset.serverStart);
      showToast('服务器控制台已启动', '首次启动可能需要先确认 EULA 并生成世界');
    } else {
      const enabled = auth.dataset.currentAuth !== 'true';
      await window.aether.tools.setServerOnlineMode(auth.dataset.serverAuth, enabled);
      await loadServerBuilderList();
      showToast(enabled ? '已切换为正版验证' : '已切换为离线验证', '需要停止并重新运行 start.bat 后生效');
    }
  } catch (error) {
    showToast('服务器操作失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function serverManagerControlIds() {
  return [
    'serverManagerMotd',
    'serverManagerPort',
    'serverManagerMaxPlayers',
    'serverManagerDifficulty',
    'serverManagerGamemode',
    'serverManagerViewDistance',
    'serverManagerSimulationDistance',
    'serverManagerSpawnProtection',
    'serverManagerPvp',
    'serverManagerWhiteList',
    'serverManagerEnforceWhitelist',
    'serverManagerOnlineMode',
    'serverManagerEnableCommandBlock'
  ];
}

function setServerManagerControlsEnabled(enabled) {
  serverManagerControlIds().forEach((id) => {
    const control = $('#' + id);
    if (control) control.disabled = !enabled;
  });
  $('#serverManagerSave').disabled = !enabled;
  $('#serverManagerBackupNow').disabled = !enabled;
  $('#serverManagerOpenFolder').disabled = !enabled;
}

function switchServerManagerTab(tab = 'settings') {
  state.serverManager.tab = tab === 'backups' ? 'backups' : 'settings';
  $$('#serverManagerTabs [data-server-manager-tab]').forEach((button) => {
    button.classList.toggle('active', button.dataset.serverManagerTab === state.serverManager.tab);
  });
  $('#serverManagerSettingsPane').classList.toggle('hidden', state.serverManager.tab !== 'settings');
  $('#serverManagerBackupsPane').classList.toggle('hidden', state.serverManager.tab !== 'backups');
}

function renderServerManagerEmpty(message = '还没有创建服务器') {
  state.serverManager.details = null;
  setServerManagerControlsEnabled(false);
  $('#serverManagerSummary').innerHTML = `
    <span class="server-manager-summary-icon"><svg><use href="#i-server"/></svg></span>
    <div><strong>${escapeHtml(message)}</strong><small>请先在“一键开服”中创建服务器，再回到这里管理。</small></div>`;
  $('#serverManagerBackupCount').textContent = '0';
  $('#serverManagerBackupList').innerHTML = '<div class="backup-empty"><strong>暂无备份</strong><p>选择服务器后可以创建世界与配置备份。</p></div>';
  $('#serverManagerRestartHint').textContent = '选择服务器后可编辑配置。';
}

function renderServerManagerBackups(backups = []) {
  $('#serverManagerBackupCount').textContent = String(backups.length);
  if (!backups.length) {
    $('#serverManagerBackupList').innerHTML = '<div class="backup-empty"><strong>还没有服务器备份</strong><p>停止服务器后点击“立即备份”，即可保存世界与核心配置。</p></div>';
    return;
  }
  $('#serverManagerBackupList').innerHTML = backups.map((backup) => `
    <div class="vault-row">
      <span><svg><use href="#i-box"/></svg></span>
      <div>
        <strong>${escapeHtml(formatBackupTime(backup.createdAt))} · ${escapeHtml(formatBytes(backup.size))}</strong>
        <small>Minecraft ${escapeHtml(backup.mcVersion || '未知版本')} · 世界 ${escapeHtml(backup.worldName)} · ${escapeHtml(backup.fileName)}</small>
      </div>
      <div class="server-manager-backup-actions">
        <button class="btn ghost" data-server-backup-restore="${escapeHtml(backup.path)}"><svg><use href="#i-refresh"/></svg>回滚</button>
        <button class="btn ghost danger" data-server-backup-delete="${escapeHtml(backup.path)}"><svg><use href="#i-trash"/></svg>删除</button>
      </div>
    </div>`).join('');
}

function renderServerManagerDetails(details) {
  if (!details) {
    renderServerManagerEmpty();
    return;
  }
  state.serverManager.details = details;
  const server = details.server;
  const settings = details.settings;
  setServerManagerControlsEnabled(true);
  $('#serverManagerMotd').value = settings.motd || '';
  $('#serverManagerPort').value = settings.port;
  $('#serverManagerMaxPlayers').value = settings.maxPlayers;
  $('#serverManagerDifficulty').value = settings.difficulty;
  $('#serverManagerGamemode').value = settings.gamemode;
  $('#serverManagerViewDistance').value = settings.viewDistance;
  $('#serverManagerSimulationDistance').value = settings.simulationDistance;
  $('#serverManagerSpawnProtection').value = settings.spawnProtection;
  $('#serverManagerPvp').checked = Boolean(settings.pvp);
  $('#serverManagerWhiteList').checked = Boolean(settings.whiteList);
  $('#serverManagerEnforceWhitelist').checked = Boolean(settings.enforceWhitelist);
  $('#serverManagerOnlineMode').checked = Boolean(settings.onlineMode);
  $('#serverManagerEnableCommandBlock').checked = Boolean(settings.enableCommandBlock);
  $('#serverManagerSummary').innerHTML = `
    <span class="server-manager-summary-icon"><svg><use href="#i-server"/></svg></span>
    <div>
      <strong>${escapeHtml(server.name)}</strong>
      <small>Minecraft ${escapeHtml(server.mcVersion)} · 世界 ${escapeHtml(details.worldName)} · ${details.worldReady ? '世界文件已生成' : '尚未生成世界'}</small>
    </div>
    <div class="server-manager-summary-meta">
      <i class="${server.running ? 'online' : ''}">${server.running ? '运行中' : '已停止'}</i>
      <i>端口 ${server.port}</i>
      <i>${settings.onlineMode ? '正版验证' : '离线验证'}</i>
    </div>`;
  $('#serverManagerRestartHint').textContent = server.running
    ? '服务器正在运行：配置可以保存，但需要重启服务器后才会生效。'
    : '服务器已停止：保存后会在下一次开服时生效。';
  renderServerManagerBackups(details.backups || []);
}

async function loadServerManagerDetails(folderName = $('#serverManagerSelect').value) {
  if (!folderName || state.serverManager.loading) return;
  state.serverManager.folderName = folderName;
  state.serverManager.loading = true;
  $('#serverManagerRefresh').disabled = true;
  try {
    const details = await window.aether.tools.serverDetails(folderName);
    renderServerManagerDetails(details);
  } catch (error) {
    renderServerManagerEmpty('读取服务器失败');
    showToast('读取服务器失败', error.message, 'error');
  } finally {
    state.serverManager.loading = false;
    $('#serverManagerRefresh').disabled = false;
  }
}

async function loadServerManagerServers(preferred = '') {
  try {
    const servers = await window.aether.tools.listServers();
    state.serverManager.servers = servers;
    const select = $('#serverManagerSelect');
    select.innerHTML = servers.length
      ? servers.map((server) => `<option value="${escapeHtml(server.folderName)}">${escapeHtml(server.name)} · ${escapeHtml(server.mcVersion)} · ${server.port}</option>`).join('')
      : '<option value="">还没有服务器</option>';
    const selected = servers.some((server) => server.folderName === preferred)
      ? preferred
      : servers.some((server) => server.folderName === state.serverManager.folderName)
        ? state.serverManager.folderName
        : servers[0]?.folderName || '';
    select.value = selected;
    state.serverManager.folderName = selected;
    if (!selected) {
      renderServerManagerEmpty();
      return;
    }
    await loadServerManagerDetails(selected);
  } catch (error) {
    renderServerManagerEmpty('读取服务器列表失败');
    showToast('读取服务器列表失败', error.message, 'error');
  }
}

async function openServerManagerTool() {
  switchServerManagerTab(state.serverManager.tab);
  openModal('serverManagerModal');
  await loadServerManagerServers(state.serverManager.folderName);
}

async function saveServerManagerSettings() {
  const folderName = state.serverManager.folderName;
  if (!folderName || !state.serverManager.details) return;
  const button = $('#serverManagerSave');
  button.disabled = true;
  const original = button.innerHTML;
  button.textContent = '正在保存...';
  try {
    const result = await window.aether.tools.saveServerSettings(folderName, {
      motd: $('#serverManagerMotd').value,
      port: Number($('#serverManagerPort').value),
      maxPlayers: Number($('#serverManagerMaxPlayers').value),
      difficulty: $('#serverManagerDifficulty').value,
      gamemode: $('#serverManagerGamemode').value,
      viewDistance: Number($('#serverManagerViewDistance').value),
      simulationDistance: Number($('#serverManagerSimulationDistance').value),
      spawnProtection: Number($('#serverManagerSpawnProtection').value),
      pvp: $('#serverManagerPvp').checked,
      whiteList: $('#serverManagerWhiteList').checked,
      enforceWhitelist: $('#serverManagerEnforceWhitelist').checked,
      onlineMode: $('#serverManagerOnlineMode').checked,
      enableCommandBlock: $('#serverManagerEnableCommandBlock').checked
    });
    renderServerManagerDetails({ ...result, backups: result.backups || [] });
    showToast('服务器配置已保存', result.restartRequired ? '重启服务器后生效' : '下一次开服时生效');
  } catch (error) {
    showToast('保存服务器配置失败', error.message, 'error');
  } finally {
    button.innerHTML = original;
    button.disabled = !state.serverManager.details;
  }
}

async function backupServerManager() {
  const folderName = state.serverManager.folderName;
  if (!folderName) return;
  const button = $('#serverManagerBackupNow');
  button.disabled = true;
  button.textContent = '正在备份...';
  try {
    const result = await window.aether.tools.backupServer(folderName);
    await loadServerManagerDetails(folderName);
    switchServerManagerTab('backups');
    showToast('服务器备份完成', `${result.worldName} · ${formatBytes(result.size)}`);
  } catch (error) {
    showToast('服务器备份失败', error.message, 'error');
  } finally {
    button.innerHTML = '<svg><use href="#i-box"/></svg>立即备份';
    button.disabled = !state.serverManager.details;
  }
}

function requestServerManagerRestore(backupPath) {
  const folderName = state.serverManager.folderName;
  const backup = state.serverManager.details?.backups?.find((item) => item.path === backupPath);
  if (!folderName || !backup) return;
  showConfirm({
    title: '回滚这个服务器备份？',
    text: `世界“${backup.worldName}”以及 EULA、白名单、OP 等配置将恢复到 ${formatBackupTime(backup.createdAt)}。当前状态会先自动创建一份保险备份。`,
    label: '回滚服务器',
    action: async () => {
      const result = await window.aether.tools.restoreServerBackup(folderName, backupPath);
      await loadServerManagerDetails(folderName);
      switchServerManagerTab('backups');
      showToast('服务器已回滚', `${result.worldName} · 当前状态已另存为保险备份`);
    }
  });
}

function requestServerManagerBackupDelete(backupPath) {
  const folderName = state.serverManager.folderName;
  const backup = state.serverManager.details?.backups?.find((item) => item.path === backupPath);
  if (!folderName || !backup) return;
  showConfirm({
    title: '删除这个服务器备份？',
    text: `将永久删除 ${formatBackupTime(backup.createdAt)} 的服务器备份。当前服务器世界和其他备份不会受影响。`,
    label: '删除备份',
    action: async () => {
      await window.aether.tools.deleteServerBackup(folderName, backupPath);
      await loadServerManagerDetails(folderName);
      showToast('服务器备份已删除', backup.fileName);
    }
  });
}

function renderHealthCleaning(progress = 0, stage = '正在定位可清理文件') {
  $('#healthReport').innerHTML = `
    <div class="health-scanning health-cleaning">
      <div class="health-scan-orbit"><span><svg><use href="#i-trash"/></svg></span><i></i><i></i></div>
      <strong>正在安全清理实例</strong>
      <p id="healthCleanStage">${escapeHtml(stage)}</p>
      <div class="health-scan-progress"><i id="healthCleanProgress" style="width:${Math.max(0, Math.min(100, progress))}%"></i></div>
      <small id="healthCleanPercent">${Math.max(0, Math.min(100, progress))}%</small>
    </div>`;
}

async function cleanupHealthArtifacts() {
  const report = state.health.report;
  if (!report || report.cleanableBytes <= 0 || state.health.cleaning || state.health.repairing) return;
  showConfirm({
    title: '安全清理实例文件？',
    text: `将删除 ${formatBytes(report.cleanableBytes)} 的临时下载和启动器日志。存档、模组、资源包、光影和配置不会被删除。`,
    label: '安全清理',
    action: async () => {
      closeModal('confirmModal');
      clearInterval(state.health.cleanTimer);
      state.health.cleaning = true;
      $('#runHealthCheck').disabled = true;
      $('#healthInstance').disabled = true;
      renderHealthCleaning(0, '正在定位可清理文件');
      const started = performance.now();
      const stages = [
        { at: 0, text: '正在定位可清理文件' },
        { at: 320, text: '正在删除未完成的临时下载' },
        { at: 680, text: '正在整理启动器日志' }
      ];
      state.health.cleanTimer = setInterval(() => {
        const elapsed = performance.now() - started;
        const progress = Math.min(92, Math.round(elapsed / 900 * 100));
        const stage = [...stages].reverse().find((item) => elapsed >= item.at) || stages[0];
        const bar = $('#healthCleanProgress');
        const percent = $('#healthCleanPercent');
        const label = $('#healthCleanStage');
        if (bar) bar.style.width = `${progress}%`;
        if (percent) percent.textContent = `${progress}%`;
        if (label) label.textContent = stage.text;
      }, 60);
      try {
        const [outcome] = await Promise.all([
          window.aether.instances.cleanupHealth(report.instanceId)
            .then((result) => ({ result }))
            .catch((error) => ({ error })),
          new Promise((resolve) => setTimeout(resolve, 900))
        ]);
        clearInterval(state.health.cleanTimer);
        state.health.cleanTimer = null;
        if (outcome.error) throw outcome.error;
        const bar = $('#healthCleanProgress');
        const percent = $('#healthCleanPercent');
        const label = $('#healthCleanStage');
        if (bar) bar.style.width = '100%';
        if (percent) percent.textContent = '100%';
        if (label) label.textContent = '清理完成，正在更新体检报告';
        await new Promise((resolve) => setTimeout(resolve, 180));
        const refreshed = await window.aether.instances.health(report.instanceId);
        state.health.report = refreshed;
        state.health.lastRepair = null;
        renderHealthReport(refreshed);
        showToast('实例清理完成', `删除 ${outcome.result.count} 个文件 · 释放 ${formatBytes(outcome.result.bytes)}`);
      } catch (error) {
        renderHealthReport(report);
        showToast('安全清理失败', error.message, 'error');
      } finally {
        clearInterval(state.health.cleanTimer);
        state.health.cleanTimer = null;
        state.health.cleaning = false;
        $('#runHealthCheck').disabled = false;
        $('#healthInstance').disabled = false;
      }
    }
  });
}

function currentMigrationSource() {
  return state.instances.find((instance) => instance.id === state.migration.sourceId) || null;
}

function populateMigrationSources(selectedId = '') {
  const select = $('#migrationSourceInstance');
  select.innerHTML = state.instances
    .map((instance) => `<option value="${escapeHtml(instance.id)}">${escapeHtml(instance.name)} · ${escapeHtml(instance.mcVersion)} · ${escapeHtml(loaderLabels[instance.loader] || instance.loader)}</option>`)
    .join('') || '<option value="">没有可用实例</option>';
  if (state.instances.some((instance) => instance.id === selectedId)) select.value = selectedId;
  else if (state.instances[0]) select.value = state.instances[0].id;
}

function renderMigrationSourceSummary(source) {
  if (!source) {
    $('#migrationSourceSummary').innerHTML = '<span>请选择源实例</span>';
    return;
  }
  $('#migrationSourceSummary').innerHTML = `<span class="migration-source-icon">${escapeHtml(source.icon || 'MC')}</span><div><strong>${escapeHtml(source.name)}</strong><small>Minecraft ${escapeHtml(source.mcVersion)} · ${escapeHtml(loaderLabels[source.loader] || source.loader)}${source.loaderVersion ? ` ${escapeHtml(source.loaderVersion)}` : ''}</small></div>`;
}

function selectMigrationSource(sourceId) {
  const source = state.instances.find((instance) => instance.id === sourceId);
  if (!source) {
    state.migration.sourceId = null;
    renderMigrationSourceSummary(null);
    invalidateMigrationPlan('请选择源实例');
    return;
  }
  state.migration.sourceId = source.id;
  $('#migrationSourceInstance').value = source.id;
  renderMigrationSourceSummary(source);
  $('#migrationLoader').value = ['vanilla', 'fabric', 'forge', 'neoforge'].includes(source.loader) ? source.loader : 'vanilla';
  updateMigrationLoaderState();
  invalidateMigrationPlan();
  updateMigrationTargetDefaults();
}

function invalidateMigrationPlan(message = '先执行兼容性预检') {
  state.migration.plan = null;
  $('#executeMigration').disabled = true;
  const report = $('#migrationPlanReport');
  if (report) report.innerHTML = `<div class="migration-plan-empty"><strong>${escapeHtml(message)}</strong><p>启动器会识别已安装模组，并查找目标版本与加载器可用的文件。</p></div>`;
}

function fillMigrationVersions() {
  const type = state.migration.versionType === 'snapshot' ? 'snapshot' : 'release';
  const versions = state.versions.filter((version) => version.type === type);
  $('#migrationVersion').innerHTML = versions.map((version) => `<option value="${escapeHtml(version.id)}">${escapeHtml(version.id)}${version.id === state.latest?.release ? ' · 最新正式版' : ''}</option>`).join('') || '<option value="">暂无可用版本</option>';
  if (versions[0]) $('#migrationVersion').value = versions[0].id;
  $$('#migrationVersionTypeTabs [data-migration-type]').forEach((button) => button.classList.toggle('active', button.dataset.migrationType === type));
}

function updateMigrationTargetDefaults() {
  const source = currentMigrationSource();
  const version = $('#migrationVersion').value;
  if (source && version) $('#migrationName').value = String(`${source.name} · ${version}`).slice(0, 48);
  updateMigrationLoaderState();
  invalidateMigrationPlan();
  if (version) loadLoaderVersions(version, $('#migrationLoader').value, 'migration');
}

function updateMigrationLoaderState() {
  const vanilla = $('#migrationLoader').value === 'vanilla';
  $('#migrationMods').disabled = vanilla;
  if (vanilla) $('#migrationMods').checked = false;
}

function renderMigrationPlan(plan) {
  const report = $('#migrationPlanReport');
  const sameTarget = plan.source.mcVersion === plan.target.mcVersion && plan.source.loader === plan.target.loader;
  const compatible = plan.mods.compatible || [];
  const incompatible = plan.mods.incompatible || [];
  const unknown = plan.mods.unknown || [];
  const modRows = (items, className, formatter) => items.length
    ? `<div class="migration-mod-list ${className}">${items.map(formatter).join('')}</div>`
    : '';
  report.innerHTML = `
    <div class="migration-plan-head ${sameTarget ? 'warn' : ''}">
      <div><small>SOURCE → TARGET</small><strong>${escapeHtml(plan.source.mcVersion)} · ${escapeHtml(loaderLabels[plan.source.loader] || plan.source.loader)} <span>→</span> ${escapeHtml(plan.target.mcVersion)} · ${escapeHtml(loaderLabels[plan.target.loader] || plan.target.loader)}</strong></div>
      <em>${sameTarget ? '目标与源实例相同' : '版本变迁路线已生成'}</em>
    </div>
    <div class="migration-plan-stats">
      <div><small>已安装模组</small><strong>${plan.mods.total}</strong></div>
      <div class="ok"><small>目标兼容</small><strong>${compatible.length}</strong></div>
      <div class="${incompatible.length ? 'warn' : ''}"><small>不兼容</small><strong>${incompatible.length}</strong></div>
      <div><small>无法识别</small><strong>${unknown.length}</strong></div>
    </div>
    ${compatible.length ? `<div class="migration-group-title"><strong>将自动安装目标版本</strong><span>${compatible.length} 个</span></div>${modRows(compatible, 'ok', (item) => `<div><svg><use href="#i-check"/></svg><span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.fileName)} → ${escapeHtml(item.targetFileName)}</small></span></div>`)}` : ''}
    ${incompatible.length ? `<div class="migration-group-title"><strong>目标版本不兼容</strong><span>${incompatible.length} 个</span></div>${modRows(incompatible, 'warn', (item) => `<div><svg><use href="#i-info"/></svg><span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.reason)}</small></span></div>`)}` : ''}
    ${unknown.length ? `<div class="migration-group-title"><strong>无法通过 Modrinth 识别</strong><span>${unknown.length} 个</span></div>${modRows(unknown, 'unknown', (item) => `<div><svg><use href="#i-info"/></svg><span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.reason)}</small></span></div>`)}` : ''}
    ${!plan.mods.total ? '<div class="migration-no-mods"><svg><use href="#i-check"/></svg><span><strong>没有需要迁移的模组</strong><small>存档与客户端资源仍会迁移。</small></span></div>' : ''}
    <div class="migration-carry-note"><svg><use href="#i-info"/></svg><span>不兼容和无法识别的模组不会复制到新实例，旧实例会完整保留。</span></div>`;
  $('#executeMigration').disabled = sameTarget;
}

async function openMigrationTool() {
  const preferredSourceId = $('#toolInstanceSelect').value;
  const source = state.instances.find((instance) => instance.id === preferredSourceId) || state.instances[0];
  if (!source) {
    showToast('还没有实例', '创建实例后才能使用实例版本变迁', 'error');
    return;
  }
  if (source.running) {
    showToast('实例正在运行', '请先关闭 Minecraft 再执行版本变迁', 'error');
    return;
  }
  if (!state.versions.length) {
    await loadVersions(true);
    if (!state.versions.length) {
      showToast('无法读取 Minecraft 版本', '请检查下载源或网络后重试', 'error');
      return;
    }
  }
  state.migration = { sourceId: source.id, versionType: 'release', plan: null, loading: false };
  populateMigrationSources(source.id);
  renderMigrationSourceSummary(source);
  $('#migrationLoader').value = ['vanilla', 'fabric', 'forge', 'neoforge'].includes(source.loader) ? source.loader : 'vanilla';
  state.migration.versionType = 'release';
  fillMigrationVersions();
  updateMigrationLoaderState();
  updateMigrationTargetDefaults();
  invalidateMigrationPlan();
  openModal('migrationModal');
}

async function runMigrationPlan() {
  const source = currentMigrationSource();
  if (!source) return;
  const targetGameVersion = $('#migrationVersion').value;
  if (!targetGameVersion) {
    showToast('请选择目标版本', '', 'error');
    return;
  }
  state.migration.loading = true;
  state.migration.plan = null;
  $('#runMigrationPlan').disabled = true;
  $('#executeMigration').disabled = true;
  $('#migrationPlanReport').innerHTML = '<div class="migration-plan-loading"><span class="mod-spinner"></span><strong>正在解析目标版本兼容性</strong><p>识别已安装模组并查找目标版本可用文件...</p></div>';
  try {
    state.migration.plan = await window.aether.instances.migrationPlan({
      sourceId: source.id,
      targetGameVersion,
      targetLoader: $('#migrationLoader').value,
      migrateMods: $('#migrationMods').checked
    });
    renderMigrationPlan(state.migration.plan);
  } catch (error) {
    invalidateMigrationPlan('兼容性预检失败');
    $('#migrationPlanReport').innerHTML = `<div class="migration-plan-empty error"><strong>兼容性预检失败</strong><p>${escapeHtml(error.message)}</p></div>`;
  } finally {
    state.migration.loading = false;
    $('#runMigrationPlan').disabled = false;
  }
}

async function executeMigration() {
  const source = currentMigrationSource();
  const plan = state.migration.plan;
  if (!source || !plan) {
    showToast('请先完成兼容性预检', '', 'error');
    return;
  }
  const button = $('#executeMigration');
  button.disabled = true;
  closeModal('migrationModal');
  try {
    const result = await window.aether.instances.migrate({
      sourceId: source.id,
      targetGameVersion: $('#migrationVersion').value,
      targetLoader: $('#migrationLoader').value,
      targetLoaderVersion: $('#migrationLoaderVersion').value.trim() || null,
      name: $('#migrationName').value.trim(),
      migrateMods: $('#migrationMods').checked,
      copySaves: $('#migrationCopySaves').checked,
      copyResources: $('#migrationCopyResources').checked,
      copyConfig: $('#migrationCopyConfig').checked,
      copyServers: $('#migrationCopyServers').checked
    });
    finalizeDownloadTask(result.taskId, { title: `迁移 ${source.name}`, detail: '实例版本变迁完成' });
    await refreshInstances();
    const modCount = new Set((result.installed || []).map((mod) => mod.projectId)).size;
    showToast('实例版本变迁完成', `${result.instance.mcVersion} · 复制 ${result.copied.copiedFiles} 个文件 · 安装 ${modCount} 个兼容模组`);
    navigate('instances');
  } catch (error) {
    showToast('实例版本变迁失败', `${error.message}；原实例未修改`, 'error');
    openModal('migrationModal');
    renderMigrationPlan(plan);
  } finally {
    button.disabled = false;
  }
}

async function pingServerFromTool() {
  const input = $('#serverPingAddress');
  const button = $('#serverPingSubmit');
  const result = $('#serverPingResult');
  const address = input.value.trim();
  if (!address) {
    showToast('请输入服务器地址', '', 'error');
    return;
  }
  button.disabled = true;
  result.className = 'server-ping-result';
  result.innerHTML = '<span class="server-ping-idle"><svg><use href="#i-globe"/></svg></span><strong>正在连接服务器</strong><p>正在读取 Minecraft 状态响应...</p>';
  try {
    const data = await window.aether.tools.pingServer(address);
    const latencyClass = data.latency < 80 ? 'good' : data.latency < 180 ? 'medium' : 'slow';
    result.className = 'server-ping-result online';
    result.innerHTML = `
      <span class="server-ping-idle">${data.favicon ? `<img src="${escapeHtml(data.favicon)}" alt="">` : '<svg><use href="#i-globe"/></svg>'}</span>
      <strong>${escapeHtml(data.description || 'Minecraft Server')}</strong>
      <p>${escapeHtml(data.host)}:${data.port} · ${escapeHtml(data.version || '未知版本')}</p>
      <div class="server-ping-stats">
        <div><small>在线状态</small><strong>● 在线</strong></div>
        <div><small>玩家</small><strong>${data.players?.online || 0} / ${data.players?.max || 0}</strong></div>
        <div><small>延迟</small><strong class="${latencyClass}">${data.latency} ms</strong></div>
      </div>`;
  } catch (error) {
    result.className = 'server-ping-result error';
    result.innerHTML = `<span class="server-ping-idle"><svg><use href="#i-info"/></svg></span><strong>服务器不可用</strong><p>${escapeHtml(error.message)}</p>`;
  } finally {
    button.disabled = false;
  }
}

function openJavaModal(id) {
  const instance = state.instances.find((item) => item.id === id);
  if (!instance) return;
  state.javaEditId = id;
  const select = $('#instanceJavaSelect');
  select.innerHTML = `<option value="">自动匹配（推荐）</option>${state.javaRuntimes.map((item) => `<option value="${escapeHtml(item.path)}">${escapeHtml(item.label)}</option>`).join('')}`;
  if (instance.javaPath && !state.javaRuntimes.some((item) => item.path === instance.javaPath)) {
    select.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(instance.javaPath)}">手动选择 · ${escapeHtml(instance.javaPath)}</option>`);
  }
  select.value = instance.javaPath || '';
  $('#instanceJvmArgs').value = instance.jvmArgs || '';
  openModal('javaModal');
}

function modManagerInstance() {
  return state.instances.find((item) => item.id === state.modManager.instanceId) || null;
}

function renderInstalledMods() {
  const list = $('#installedModList');
  const instance = modManagerInstance();
  if (!instance) return;
  const filter = String($('#modFilter').value || '').trim().toLowerCase();
  const mods = state.modManager.installed.filter((mod) => {
    if (filter && !mod.name.toLowerCase().includes(filter) && !mod.fileName.toLowerCase().includes(filter)) return false;
    if (state.modManager.filter === 'enabled') return mod.enabled;
    if (state.modManager.filter === 'disabled') return !mod.enabled;
    if (state.modManager.filter === 'updates') return state.modManager.updates.some((item) => item.currentFileName === mod.fileName);
    return true;
  });
  if (!mods.length) {
    list.innerHTML = '<div class="mod-empty"><strong>' + (state.modManager.installed.length ? '没有匹配的模组' : '还没有安装模组') + '</strong><p>' + (state.modManager.installed.length ? '换个关键词或筛选条件试试' : '前往模组中心搜索并安装') + '</p></div>';
    return;
  }
  list.innerHTML = mods.map((mod) => {
    const update = state.modManager.updates.find((item) => item.currentFileName === mod.fileName);
    return `
    <div class="mod-row">
      <div class="mod-thumb"><svg><use href="#i-cube"/></svg></div>
      <div class="mod-row-copy"><strong title="${escapeHtml(mod.fileName)}">${escapeHtml(mod.name)}</strong><small>${escapeHtml(formatBytes(mod.size))} · ${escapeHtml(formatDate(mod.modifiedAt))}</small></div>
      <div class="mod-row-actions">
        <span class="mod-state ${mod.enabled ? 'on' : 'off'}">${mod.enabled ? '已启用' : '已停用'}</span>
        ${update ? `<button class="btn primary mod-update-button" data-update-mod="${escapeHtml(mod.fileName)}" data-update-project="${escapeHtml(update.projectId)}">更新</button>` : ''}
        <button class="btn ghost" data-toggle-mod="${escapeHtml(mod.fileName)}" data-mod-enabled="${mod.enabled}">${mod.enabled ? '停用' : '启用'}</button>
        <button class="btn ghost" data-delete-mod="${escapeHtml(mod.fileName)}">删除</button>
      </div>
    </div>`;
  }).join('');
}
function renderModUpdateReport(report) {
  const updates = report?.updates || [];
  const summary = report
    ? '已检查 ' + report.checked + ' 个文件，识别 ' + report.identified + ' 个 Modrinth 模组；' + updates.length + ' 个可更新' + (report.unrecognized ? '，' + report.unrecognized + ' 个无法识别' : '')
    : '尚未检查';
  $('#modUpdatesSummary').textContent = summary;
  $('#modUpdatesList').innerHTML = updates.length ? updates.map((item) => `
    <article class="mod-update-item">
      <span class="mod-update-icon"><svg><use href="#i-bolt"/></svg></span>
      <div class="mod-update-copy"><strong>${escapeHtml(item.currentName)}</strong><small>${escapeHtml(item.currentFileName)}</small><p>最新兼容版本：${escapeHtml(item.latestName || item.latestFileName || '未知')}</p></div>
      <button class="btn primary small" data-update-mod="${escapeHtml(item.currentFileName)}" data-update-project="${escapeHtml(item.projectId)}">更新</button>
    </article>`).join('') : '<div class="backup-empty"><strong>没有可用更新</strong><p>所有可识别的 Modrinth 模组都已是最新兼容版本。</p></div>';
  $('#updateAllMods').disabled = !updates.length;
}

async function checkInstalledModUpdates({ open = true, silent = false } = {}) {
  const instance = modManagerInstance();
  if (!instance) return;
  if (!['fabric', 'forge', 'neoforge'].includes(instance.loader)) {
    showToast('当前实例不支持模组更新', '请使用 Fabric、Forge 或 NeoForge 实例', 'error');
    return;
  }
  const button = $('#checkModUpdates');
  button.disabled = true;
  if (!silent) showToast('正在检查模组更新', '通过 Modrinth 文件哈希识别本地模组');
  try {
    const report = await window.aether.modrinth.checkUpdates(instance.id);
    state.modManager.updateReport = report;
    state.modManager.updates = report.updates || [];
    renderInstalledMods();
    renderModUpdateReport(report);
    if (open) openModal('modUpdatesModal');
  } catch (error) {
    showToast('检查模组更新失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function updateModEntry(button, projectId, fileName) {
  if (!state.modManager.instanceId) return;
  button.disabled = true;
  try {
    const result = await window.aether.modrinth.updateMod({ instanceId: state.modManager.instanceId, projectId, localFileName: fileName });
    showToast('模组已更新', result.versionName || result.fileName);
    await loadInstalledMods();
    await checkInstalledModUpdates({ open: true, silent: true });
  } catch (error) {
    button.disabled = false;
    showToast('模组更新失败', error.message, 'error');
  }
}

async function updateAllModEntries() {
  if (!state.modManager.instanceId || !state.modManager.updates.length) return;
  const button = $('#updateAllMods');
  const updates = [...state.modManager.updates];
  button.disabled = true;
  let completed = 0;
  const failures = [];
  for (const item of updates) {
    try {
      await window.aether.modrinth.updateMod({ instanceId: state.modManager.instanceId, projectId: item.projectId, localFileName: item.currentFileName });
      completed += 1;
    } catch (error) {
      failures.push(item.currentName + '：' + error.message);
    }
  }
  await loadInstalledMods();
  await checkInstalledModUpdates({ open: true, silent: true });
  if (completed) showToast('模组批量更新完成', '成功更新 ' + completed + ' 个模组');
  if (failures.length) showToast('部分模组更新失败', failures[0], 'error');
}

function renderModSearch() {
  const list = $('#modSearchList');
  const instance = modManagerInstance();
  if (!instance) return;
  if (!['fabric', 'forge', 'neoforge'].includes(instance.loader)) {
    list.innerHTML = '<div class="mod-empty"><strong>原版实例不能加载模组</strong><p>请创建 Fabric、Forge 或 NeoForge 实例后再使用模组管理。</p></div>';
    return;
  }
  if (!state.modManager.search.length) {
    list.innerHTML = '<div class="mod-empty"><strong>没有找到模组</strong><p>尝试更换关键词，或确认当前版本确实有兼容模组。</p></div>';
    return;
  }
  list.innerHTML = state.modManager.search.map((mod) => `
    <div class="mod-row">
      <div class="mod-thumb">${mod.iconUrl ? `<img src="${escapeHtml(mod.iconUrl)}" alt="" data-fallback-src="${escapeHtml(mod.iconUrl)}" loading="lazy" decoding="async">` : '<svg><use href="#i-cube"/></svg>'}</div>
      <div class="mod-row-copy"><strong>${escapeHtml(mod.title)}</strong><small>${escapeHtml(mod.author || 'Modrinth')} · ${formatCount(mod.downloads)} 次下载 · ${escapeHtml(mod.description || '')}</small></div>
      <div class="mod-row-actions"><button class="btn ghost" data-preview-mod="${escapeHtml(mod.id)}" data-preview-author="${escapeHtml(mod.author || 'Modrinth')}">预览</button><button class="btn primary" data-install-mod="${escapeHtml(mod.id)}"><svg><use href="#i-download"/></svg>安装</button></div>
    </div>
  `).join('');
}

async function loadInstalledMods() {
  const instance = modManagerInstance();
  if (!instance) return;
  $('#installedModList').innerHTML = '<div class="mod-empty"><span class="mod-spinner"></span><strong style="margin-top:9px">正在读取模组</strong></div>';
  try {
    state.modManager.installed = await window.aether.instances.listMods(instance.id);
    renderInstalledMods();
  } catch (error) {
    $('#installedModList').innerHTML = `<div class="mod-empty"><strong>读取失败</strong><p>${escapeHtml(error.message)}</p></div>`;
  }
}

async function searchModrinthMods(query = '') {
  const instance = modManagerInstance();
  if (!instance) return;
  if (!['fabric', 'forge', 'neoforge'].includes(instance.loader)) {
    renderModSearch();
    return;
  }
  state.modManager.loading = true;
  $('#modSearchList').innerHTML = '<div class="mod-empty"><span class="mod-spinner"></span><strong style="margin-top:9px">正在搜索 Modrinth</strong></div>';
  try {
    const result = await window.aether.modrinth.searchMods({
      query,
      gameVersion: instance.mcVersion,
      loader: instance.loader,
      offset: 0,
      limit: 16
    });
    state.modManager.search = result.hits || [];
    renderModSearch();
  } catch (error) {
    $('#modSearchList').innerHTML = `<div class="mod-empty"><strong>搜索失败</strong><p>${escapeHtml(error.message)}</p></div>`;
  } finally {
    state.modManager.loading = false;
  }
}

function switchModManagerTab(tab) {
  const instance = modManagerInstance();
  if (!instance) return;
  if (tab === 'browse') {
    openModCenterFromManager(instance.id);
    return;
  }
  state.modManager.tab = tab;
  loadInstalledMods();
}

function openModCenterFromManager(instanceId) {
  const instance = state.instances.find((item) => item.id === instanceId);
  if (!instance || !['fabric', 'forge', 'neoforge'].includes(instance.loader)) {
    showToast('当前实例不支持模组', '请使用 Fabric、Forge 或 NeoForge 实例', 'error');
    return;
  }
  closeModal('modManagerModal');
  state.modLibrary.instanceId = instance.id;
  state.modLibrary.offset = 0;
  state.modLibrary.hits = [];
  navigate('discover');
  switchDiscoverTab('mods');
}

async function openModManager(id) {
  const instance = state.instances.find((item) => item.id === id);
  if (!instance) return;
  state.modManager.instanceId = id;
  state.modManager.filter = 'all';
  state.modManager.installed = [];
  state.modManager.search = [];
  state.modManager.updates = [];
  state.modManager.updateReport = null;
  $('#modManagerIcon').textContent = instance.icon || 'M';
  $('#modManagerTitle').textContent = instance.name;
  $('#modManagerMeta').textContent = `Minecraft ${instance.mcVersion} · ${loaderLabels[instance.loader] || instance.loader}${instance.loaderVersion ? ' ' + instance.loaderVersion : ''}`;
  $('#modFilter').value = '';
  const moddable = ['fabric', 'forge', 'neoforge'].includes(instance.loader);
  $('#checkModUpdates').disabled = !moddable;
  $('#modManagerOpenCenter').disabled = !moddable;
  $$('#modInstalledFilter button').forEach((button) => button.classList.toggle('active', button.dataset.modFilter === 'all'));
  openModal('modManagerModal');
  switchModManagerTab('installed');
}

async function toggleInstanceMod(fileName, enabled, button) {
  if (!state.modManager.instanceId) return;
  if (button) button.disabled = true;
  try {
    await window.aether.instances.setModEnabled(state.modManager.instanceId, fileName, enabled);
    await loadInstalledMods();
  } catch (error) {
    showToast('修改模组状态失败', error.message, 'error');
  } finally {
    if (button) button.disabled = false;
  }
}

function askDeleteMod(fileName) {
  const mod = state.modManager.installed.find((item) => item.fileName === fileName);
  showConfirm({
    title: '删除这个模组？',
    text: `“${mod?.name || fileName}”将从当前实例中永久删除。`,
    label: '删除模组',
    action: async () => {
      await window.aether.instances.deleteMod(state.modManager.instanceId, fileName);
      await loadInstalledMods();
      showToast('模组已删除', mod?.name || fileName);
    }
  });
}

async function installModFromButton(button) {
  if (!state.modManager.instanceId) return;
  const projectId = button.dataset.installMod;
  button.disabled = true;
  try {
    const result = await window.aether.modrinth.installMod({ instanceId: state.modManager.instanceId, projectId });
    finalizeDownloadTask(result.taskId, { title: '安装模组', detail: '模组与前置依赖安装完成' });
    await loadInstalledMods();
    const names = (result.installed || []).map((item) => item.name).filter(Boolean);
    showToast('模组安装完成', names.length > 1 ? `${names[0]} 及 ${names.length - 1} 个前置依赖` : (names[0] || '已加入实例'));
  } catch (error) {
    showToast('模组安装失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function cloneDetailInstance() {
  if (!state.detailInstanceId) return;
  const button = $('#detailClone');
  button.disabled = true;
  try {
    const clone = await window.aether.instances.clone(state.detailInstanceId);
    closeModal('instanceDetailModal');
    await refreshInstances();
    showToast('实例克隆完成', clone.name);
  } catch (error) {
    showToast('克隆实例失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function formatBackupTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '未知时间';
  return date.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

async function importInstanceArchive() {
  const button = $('#importInstance');
  button.disabled = true;
  try {
    const imported = await window.aether.instances.importArchive();
    if (!imported) return;
    await refreshInstances();
    showToast('实例导入完成', imported.name);
  } catch (error) {
    showToast('导入实例失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function exportDetailInstance() {
  if (!state.detailInstanceId) return;
  const button = $('#detailExport');
  button.disabled = true;
  try {
    const result = await window.aether.instances.exportArchive(state.detailInstanceId);
    if (result) showToast('实例已导出', result.path);
  } catch (error) {
    showToast('导出实例失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function refreshBackupList() {
  if (!state.backupInstanceId) return;
  const list = $('#backupList');
  list.innerHTML = '<div class="backup-empty">正在读取备份...</div>';
  try {
    const data = await window.aether.instances.listBackups(state.backupInstanceId);
    state.backupRoot = data.backupRoot;
    const backups = data.backups || [];
    list.innerHTML = backups.length ? backups.map((backup) => `
      <article class="backup-item">
        <span class="backup-icon"><svg><use href="#i-box"/></svg></span>
        <div class="backup-copy"><strong>${escapeHtml(formatBackupTime(backup.createdAt))}</strong><small>${escapeHtml(formatBytes(backup.size))} · ${escapeHtml(backup.fileName)}</small></div>
        <button class="btn ghost small" data-restore-backup="${escapeHtml(backup.path)}">恢复</button>
      </article>`).join('') : '<div class="backup-empty"><strong>还没有备份</strong><p>创建备份后，可随时恢复模组、存档和配置。</p></div>';
  } catch (error) {
    list.innerHTML = '<div class="backup-empty">读取备份失败：' + escapeHtml(error.message) + '</div>';
  }
}

async function openBackupModal() {
  if (!state.detailInstanceId) return;
  state.backupInstanceId = state.detailInstanceId;
  closeModal('instanceDetailModal');
  $('#backupModalMeta').textContent = '保存模组、存档、配置与资源包；恢复前会替换当前实例文件。';
  openModal('backupModal');
  await refreshBackupList();
}

async function createInstanceBackupFromModal() {
  if (!state.backupInstanceId) return;
  const button = $('#createBackup');
  button.disabled = true;
  try {
    const result = await window.aether.instances.createBackup(state.backupInstanceId);
    await refreshBackupList();
    showToast('备份创建完成', formatBytes(result.size));
  } catch (error) {
    showToast('创建备份失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function confirmRestoreBackup(backupPath) {
  if (!state.backupInstanceId) return;
  const id = state.backupInstanceId;
  showConfirm({
    title: '恢复这个备份？',
    text: '当前实例的模组、存档和配置将被备份内容替换。共享运行库、Java 和下载缓存不会受影响。',
    label: '恢复备份',
    action: async () => {
      const result = await window.aether.instances.restoreBackup(id, backupPath);
      closeModal('backupModal');
      await refreshInstances();
      showToast('实例备份已恢复', result.restoredAt ? formatBackupTime(result.restoredAt) : '');
    }
  });
}

function renderCrashDiagnosis(result) {
  state.diagnosticLogPath = result.logPath || null;
  $('#diagnosticTitle').textContent = (result.instanceName || '实例') + ' · 诊断结果';
  const exitLabel = result.exitCode === null || result.exitCode === undefined ? '最近一次启动日志' : '退出代码 ' + result.exitCode;
  $('#diagnosticSummary').textContent = result.summary + ' · ' + exitLabel;
  const severityLabels = { critical: '高风险', warning: '需检查', info: '信息' };
  $('#diagnosticFindings').innerHTML = (result.findings || []).map((finding) => `
    <article class="diagnostic-finding ${escapeHtml(finding.severity || 'info')}">
      <span>${escapeHtml(severityLabels[finding.severity] || '信息')}</span>
      <div><strong>${escapeHtml(finding.title)}</strong><p>${escapeHtml(finding.detail)}</p>${finding.evidence ? `<code>${escapeHtml(finding.evidence)}</code>` : ''}</div>
    </article>`).join('') || '<div class="backup-empty">没有检测到明确错误。</div>';
  const suggestions = result.suggestions || [];
  $('#diagnosticSuggestions').innerHTML = suggestions.length ? suggestions.map((item) => '<li>' + escapeHtml(item) + '</li>').join('') : '<li>展开日志并查找第一条 Exception 或 Caused by。</li>';
  $('#diagnosticLog').textContent = result.excerpt || '日志中没有可显示的诊断片段。';
  switchToolsView('logs');
}

async function openCrashDiagnosis(instanceId, code = null) {
  try {
    openToolPage('logs');
    populateToolLogInstances();
    const select = $('#toolLogInstance');
    if (select && instanceId && [...select.options].some((option) => option.value === instanceId)) select.value = instanceId;
    const result = await window.aether.instances.diagnose(instanceId, code);
    renderCrashDiagnosis(result);
  } catch (error) {
    showToast('崩溃诊断失败', error.message, 'error');
  }
}

async function importLocalModsFromDialog() {
  if (!state.modManager.instanceId) return;
  const button = $('#importLocalMods');
  button.disabled = true;
  try {
    const result = await window.aether.instances.importLocalMods(state.modManager.instanceId);
    if (!result) return;
    await loadInstalledMods();
    const imported = result.imported?.length || 0;
    const skipped = result.skipped?.length || 0;
    const failed = result.failed?.length || 0;
    showToast(imported ? '本地模组导入完成' : '没有导入新模组', '新增 ' + imported + ' 个 · 跳过 ' + skipped + ' 个 · 失败 ' + failed + ' 个', failed && !imported ? 'error' : 'success');
  } catch (error) {
    showToast('导入本地模组失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function openWorldTools() {
  if (!state.detailInstanceId) return;
  state.worldInstanceId = state.detailInstanceId;
  closeModal('instanceDetailModal');
  $('#seedQueryResult').classList.add('hidden');
  $('#seedQueryInput').value = '';
  openModal('worldsModal');
  await loadWorldList();
}

async function loadWorldList() {
  if (!state.worldInstanceId) return;
  const list = $('#worldList');
  list.innerHTML = '<div class="backup-empty">正在读取本地世界...</div>';
  try {
    state.worlds = await window.aether.instances.listWorlds(state.worldInstanceId);
    renderWorldList();
  } catch (error) {
    list.innerHTML = '<div class="backup-empty">读取世界失败：' + escapeHtml(error.message) + '</div>';
  }
}

function renderWorldList() {
  const list = $('#worldList');
  if (!state.worlds.length) {
    list.innerHTML = '<div class="backup-empty"><strong>还没有世界</strong><p>进入游戏创建世界后，可在这里读取种子并备份。</p></div>';
    return;
  }
  list.innerHTML = state.worlds.map((world) => {
    const pinned = state.pinnedWorlds.some((item) => item.instanceId === state.worldInstanceId && item.folderName === world.folderName);
    return `
    <article class="world-item">
      <span class="world-icon"><svg><use href="#i-grid"/></svg></span>
      <div class="world-copy"><strong>${escapeHtml(world.name)}</strong><small>修改于 ${escapeHtml(formatBackupTime(world.modifiedAt))}</small><code>${world.seed ? '种子 ' + escapeHtml(world.seed) : '未读取到种子'}</code></div>
      <div class="world-actions">
        <button class="btn ghost small" data-pin-world="${escapeHtml(world.folderName)}" data-pin-instance="${escapeHtml(state.worldInstanceId)}" data-world-pinned="${pinned}">${pinned ? '取消固定' : '固定'}</button>
        <button class="btn ghost small" data-copy-world-seed="${escapeHtml(world.seed || '')}" ${world.seed ? '' : 'disabled'}>复制种子</button>
        <button class="btn ghost small" data-world-map="${escapeHtml(world.seed || '')}" ${world.seed ? '' : 'disabled'}>种子地图</button>
        <button class="btn primary small" data-backup-world="${escapeHtml(world.folderName)}">备份</button>
      </div>
    </article>`;
  }).join('');
}

const SEED_HISTORY_KEY = 'fengman-aerova.seed-history.v1';
const SEED_FAVORITES_KEY = 'fengman-aerova.seed-favorites.v1';
const SEED_HISTORY_LIMIT = 8;
const SEED_FAVORITES_LIMIT = 12;

function seedVersionLabel(platform) {
  const value = String(platform || '');
  const option = [...($('#toolSeedVersion')?.options || [])].find((item) => item.value === value);
  if (option) return option.textContent.replace(/\s*·\s*最新$/, '');
  return value.startsWith('java_') ? 'Java ' + value.slice(5).replace(/_/g, '.') : 'Java 26.3';
}

function setSeedMapSummary(seed, platform) {
  const value = seed || '尚未加载';
  const version = platform ? seedVersionLabel(platform) : '选择版本';
  $('#seedMapCurrentSeed').textContent = value;
  $('#seedMapCurrentVersion').textContent = version;
  $('#seedToolbarSeed').textContent = value;
  $('#seedToolbarVersion').textContent = version;
}

function populateSeedMapVersions() {
  const select = $('#toolSeedVersion');
  if (!select) return;
  if (!state.versions.length) {
    $('#seedVersionMeta').textContent = 'Java 正式版';
    return;
  }
  const current = select.value;
  const currentOption = select.selectedOptions?.[0];
  const latestRelease = state.latest?.release || '';
  const releases = state.versions.filter((version) => version.type === 'release');
  const values = releases.map((version) => ({
    value: 'java_' + version.id.replace(/\./g, '_'),
    label: 'Java ' + version.id + (version.id === latestRelease ? ' · 最新' : '')
  }));
  if (!values.some((item) => item.value === 'java_26_3')) values.unshift({ value: 'java_26_3', label: 'Java 26.3' });
  if (current && !values.some((item) => item.value === current)) {
    values.push({ value: current, label: currentOption?.textContent || seedVersionLabel(current) });
  }
  select.innerHTML = values.map((item) => '<option value="' + escapeHtml(item.value) + '">' + escapeHtml(item.label) + '</option>').join('');
  select.value = values.some((item) => item.value === current) ? current : values[0]?.value || 'java_26_3';
  $('#seedVersionMeta').textContent = '正式版 · ' + releases.length + ' 个版本';
}

function readStoredSeedList(key, limit) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(parsed)) return [];
    const result = [];
    for (const raw of parsed) {
      const item = {
        seed: String(raw?.seed || raw?.normalizedSeed || '').trim(),
        normalizedSeed: String(raw?.normalizedSeed || '').trim(),
        platform: String(raw?.platform || 'java_26_3'),
        updatedAt: Number(raw?.updatedAt) || 0
      };
      if (!item.seed || !item.normalizedSeed) continue;
      if (result.some((entry) => entry.normalizedSeed === item.normalizedSeed && entry.platform === item.platform)) continue;
      result.push(item);
      if (result.length >= limit) break;
    }
    return result;
  } catch {
    return [];
  }
}

function saveSeedCollections() {
  try {
    localStorage.setItem(SEED_HISTORY_KEY, JSON.stringify(state.seedHistory));
    localStorage.setItem(SEED_FAVORITES_KEY, JSON.stringify(state.seedFavorites));
  } catch {}
}

function loadSeedCollections() {
  state.seedHistory = readStoredSeedList(SEED_HISTORY_KEY, SEED_HISTORY_LIMIT);
  state.seedFavorites = readStoredSeedList(SEED_FAVORITES_KEY, SEED_FAVORITES_LIMIT);
  renderSeedCollections();
}

function currentSeedFavoriteIndex() {
  const data = state.seedQueryData;
  if (!data) return -1;
  const platform = state.seedMapPlatform || $('#toolSeedVersion')?.value || '';
  return state.seedFavorites.findIndex((item) => item.normalizedSeed === data.normalizedSeed && item.platform === platform);
}

function renderSeedCollections() {
  const renderItems = (items, kind) => items.map((item, index) => {
    const version = seedVersionLabel(item.platform);
    const value = item.seed || item.normalizedSeed;
    return `<div class="seed-history-item"><button class="seed-collection-main" type="button" data-seed-${kind}-use="${index}" title="加载 ${escapeHtml(value)} · ${escapeHtml(version)}"><strong>${escapeHtml(value)}</strong><small>${escapeHtml(version)}</small></button><button class="seed-collection-remove" type="button" data-seed-${kind}-remove="${index}" aria-label="移除 ${escapeHtml(value)}">×</button></div>`;
  }).join('');
  const history = state.seedHistory || [];
  const favorites = state.seedFavorites || [];
  $('#seedHistoryList').innerHTML = history.length ? renderItems(history, 'history') : '<span class="seed-collection-empty">还没有探索记录</span>';
  $('#seedFavoriteList').innerHTML = favorites.length ? renderItems(favorites, 'favorite') : '<span class="seed-collection-empty">收藏后会固定在这里</span>';
  $('#seedFavoriteCount').textContent = String(favorites.length);
  $('#seedHistoryClear').disabled = !history.length;
  const favorite = $('#seedMapFavorite');
  if (favorite) {
    const active = currentSeedFavoriteIndex() >= 0;
    favorite.classList.toggle('active', active);
    if (favorite.querySelector('span')) favorite.querySelector('span').textContent = active ? '已收藏' : '收藏';
  }
}

function rememberSeed(info, platform) {
  const entry = {
    seed: info.seedText || info.normalizedSeed,
    normalizedSeed: info.normalizedSeed,
    platform,
    updatedAt: Date.now()
  };
  state.seedHistory = [entry, ...state.seedHistory.filter((item) => !(item.normalizedSeed === entry.normalizedSeed && item.platform === platform))].slice(0, SEED_HISTORY_LIMIT);
  saveSeedCollections();
  renderSeedCollections();
}

function toggleCurrentSeedFavorite() {
  if (!state.seedQueryData) {
    showToast('还没有种子地图', '先加载一个种子后再收藏', 'error');
    return;
  }
  const platform = state.seedMapPlatform || $('#toolSeedVersion').value;
  const existing = currentSeedFavoriteIndex();
  if (existing >= 0) {
    state.seedFavorites.splice(existing, 1);
    showToast('已取消收藏', state.seedQueryData.normalizedSeed);
  } else {
    state.seedFavorites.unshift({
      seed: state.seedQueryData.seedText || state.seedQueryData.normalizedSeed,
      normalizedSeed: state.seedQueryData.normalizedSeed,
      platform,
      updatedAt: Date.now()
    });
    state.seedFavorites = state.seedFavorites.slice(0, SEED_FAVORITES_LIMIT);
    showToast('已收藏种子', state.seedQueryData.normalizedSeed);
  }
  saveSeedCollections();
  renderSeedCollections();
}

function loadSeedCollectionEntry(kind, index) {
  const list = kind === 'favorite' ? state.seedFavorites : state.seedHistory;
  const entry = list[Number(index)];
  if (!entry) return;
  const select = $('#toolSeedVersion');
  if (select && entry.platform && ![...select.options].some((option) => option.value === entry.platform)) {
    select.insertAdjacentHTML('beforeend', '<option value="' + escapeHtml(entry.platform) + '">' + escapeHtml(seedVersionLabel(entry.platform)) + '</option>');
  }
  if (select && entry.platform) select.value = entry.platform;
  $('#toolSeedInput').value = entry.seed || entry.normalizedSeed;
  queryEmbeddedSeedMap($('#toolSeedInput').value);
}

function removeSeedCollectionEntry(kind, index) {
  const list = kind === 'favorite' ? state.seedFavorites : state.seedHistory;
  const position = Number(index);
  if (!Number.isInteger(position) || position < 0 || position >= list.length) return;
  list.splice(position, 1);
  saveSeedCollections();
  renderSeedCollections();
}

function populateToolInstanceSelect() {
  const select = $('#toolInstanceSelect');
  if (!select) return;
  const current = select.value;
  select.innerHTML = state.instances.length
    ? state.instances.map((instance) => `<option value="${escapeHtml(instance.id)}">${escapeHtml(instance.name)} · ${escapeHtml(loaderLabels[instance.loader] || instance.loader)} ${escapeHtml(instance.mcVersion)}</option>`).join('')
    : '<option value="">没有可用实例</option>';
  if (state.instances.some((instance) => instance.id === current)) select.value = current;
  select.disabled = !state.instances.length;
  const disabled = !state.instances.length;
  for (const id of ['toolWorlds', 'toolModUpdates', 'toolImportMods', 'toolHealth']) {
    const button = document.getElementById(id);
    if (button) button.disabled = disabled;
  }
}

function setSeedMapLoading(message = '正在拼合世界', detail = '同步地图图层与种子版本', error = false) {
  const overlay = $('#seedMapLoading');
  overlay.classList.remove('hidden');
  overlay.classList.toggle('error', Boolean(error));
  $('#seedMapLoadingTitle').textContent = message;
  $('#seedMapLoadingDetail').textContent = detail;
  $('#seedMapRetry').classList.toggle('hidden', !error);
}

function beginSeedMapLoadTimer() {
  clearSeedMapLoadTimer();
  state.seedMapLoadTimer = setTimeout(() => {
    state.seedMapLoadTimer = null;
    if (!state.seedQueryData || $('#seedMapLoading')?.classList.contains('hidden')) return;
    setSeedMapLoading('仍在加载种子地图', 'Chunkbase 响应较慢，可继续等待或使用右上角“浏览器”打开');
  }, 9000);
}

function setSeedMapReady() {
  clearSeedMapLoadTimer();
  $('#seedMapLoading').classList.add('hidden');
  $('#seedMapLoading').classList.remove('error');
  if (state.seedQueryData) {
    $('#seedMapStatus').textContent = '地图已就绪 · ' + state.seedQueryData.normalizedSeed + ' · ' + ($('#toolSeedVersion').selectedOptions?.[0]?.textContent || '');
    renderSeedCollections();
  }
}

function setSeedMapError(message) {
  clearSeedMapLoadTimer();
  setSeedMapLoading('地图未能加载', message || '请检查网络后重试', true);
  $('#seedMapStatus').textContent = '地图加载失败 · ' + (message || '网络错误');
}

function randomSeedValue() {
  const values = crypto.getRandomValues(new Uint32Array(2));
  const value = (BigInt(values[0]) << 32n) | BigInt(values[1]);
  return BigInt.asIntN(64, value).toString();
}

async function queryEmbeddedSeedMap(value) {
  if (!$('#page-tools')?.classList.contains('active')) navigate('tools');
  switchToolsView('seed');
  populateSeedMapVersions();
  const input = String(value ?? $('#toolSeedInput').value).trim();
  if (!input) {
    showToast('请输入种子', '支持数字或文本种子', 'error');
    return;
  }
  const button = $('#toolSeedQuery');
  button.disabled = true;
  try {
    const info = await window.aether.instances.seedInfo(input);
    const platform = $('#toolSeedVersion').value || 'java_26_3';
    state.seedQueryData = info;
    $('#toolSeedInput').value = input;
    $('#seedMapEmpty').classList.add('hidden');
    setSeedMapSummary(info.normalizedSeed, platform);
    $('#seedMapCopy').disabled = false;
    $('#seedMapStatus').textContent = '正在加载种子地图 · ' + info.normalizedSeed;
    state.seedMapPlatform = platform;
    state.seedEmbeddedUrl = info.chunkbaseUrl + '&platform=' + encodeURIComponent(platform) + '&dimension=overworld';
    setSeedMapLoading('正在拼合世界', '载入种子 ' + info.normalizedSeed + ' 的地形与结构图层');
    beginSeedMapLoadTimer();
    rememberSeed(info, platform);
    $('#seedMapFrame').src = state.seedEmbeddedUrl;
    setTimeout(() => window.aether.system.isolateSeedMap().catch(() => {}), 1200);
  } catch (error) {
    showToast('无法加载种子地图', error.message, 'error');
    setSeedMapError(error.message);
  } finally {
    button.disabled = false;
  }
}

function setSeedMapFullscreen(enabled) {
  const panel = $('.seed-map-panel');
  const label = $('#seedMapFullscreen span');
  if (!panel || !label) return;
  panel.classList.toggle('map-fullscreen', Boolean(enabled));
  label.textContent = enabled ? '退出' : '全屏';
  document.body.classList.toggle('seed-map-fullscreen-open', Boolean(enabled));
  if (enabled) $('#seedMapStatus').textContent = state.seedQueryData ? '已加载种子 ' + state.seedQueryData.normalizedSeed + ' · 软件内全屏' : '软件内全屏地图';
}

async function controlSeedMapZoom(direction) {
  if (!state.seedQueryData) {
    showToast('请先加载种子地图', '', 'error');
    return;
  }
  try {
    const result = await window.aether.system.zoomSeedMap(direction);
    if (!result?.ok) throw new Error(result?.error || '地图缩放按钮尚未就绪');
    $('#seedMapStatus').textContent = direction === 'in' ? '地图已放大' : '地图已缩小';
  } catch (error) {
    showToast('地图缩放失败', error.message, 'error');
  }
}

async function searchSeedMapFeatures() {
  if (!state.seedQueryData) {
    showToast('请先生成世界地图', '加载种子后才能使用群系查询系统', 'error');
    return;
  }
  const input = $('#seedFeatureSearch');
  const query = input.value.trim();
  if (!query) {
    input.focus();
    showToast('请输入搜索内容', '例如：村庄、要塞、古城、平原', 'error');
    return;
  }
  const button = $('#seedFeatureSearchButton');
  button.disabled = true;
  try {
    const result = await window.aether.system.searchSeedMapFeatures(query);
    if (!result?.ok) throw new Error(result?.error || '功能搜索面板尚未就绪');
    $('#seedMapStatus').textContent = '正在地图中搜索 · ' + query;
  } catch (error) {
    showToast('群系查询失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function openEmbeddedSeedMap(seed, mcVersion = null) {
  closeModal('worldsModal');
  navigate('tools');
  if (mcVersion) {
    const value = 'java_' + String(mcVersion).replace(/\./g, '_');
    const select = $('#toolSeedVersion');
    if (select && ![...select.options].some((option) => option.value === value)) select.insertAdjacentHTML('beforeend', '<option value="' + escapeHtml(value) + '">Java ' + escapeHtml(mcVersion) + '</option>');
    if (select) select.value = value;
  }
  await queryEmbeddedSeedMap(seed);
}

function toolSelectedInstance() {
  const id = $('#toolInstanceSelect')?.value;
  return state.instances.find((instance) => instance.id === id) || null;
}

async function runSeedQuery() {
  const button = $('#querySeed');
  const value = $('#seedQueryInput').value.trim();
  if (!value) {
    showToast('请输入种子', '支持数字种子或文本种子', 'error');
    return;
  }
  button.disabled = true;
  try {
    const info = await window.aether.instances.seedInfo(value);
    state.seedQueryData = info;
    $('#seedQueryResult').innerHTML = `
      <div><small>标准化种子</small><code>${escapeHtml(info.normalizedSeed)}</code></div>
      <div class="seed-query-actions"><button class="btn ghost small" id="copyQuerySeed">复制种子</button><button class="btn primary small" id="openEmbeddedSeedMap">在启动器中查看</button><button class="btn ghost small" id="openSeedmap">备用种子地图</button></div>`;
    $('#seedQueryResult').classList.remove('hidden');
  } catch (error) {
    showToast('种子查询失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function openSeedMap(seed, mcVersion = null) {
  await openEmbeddedSeedMap(seed, mcVersion);
}

async function backupWorldFromButton(button) {
  if (!state.worldInstanceId) return;
  button.disabled = true;
  try {
    const result = await window.aether.instances.backupWorld(state.worldInstanceId, button.dataset.backupWorld);
    showToast('世界备份完成', formatBytes(result.size));
  } catch (error) {
    showToast('世界备份失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function showConfirm({ title, text, label, action }) {
  state.confirmAction = action;
  $('#confirmTitle').textContent = title;
  $('#confirmText').textContent = text;
  $('#confirmDelete').textContent = label;
  openModal('confirmModal');
}
async function openInstanceDetail(id) {
  try {
    const detail = await window.aether.instances.details(id);
    state.detailInstanceId = id;
    $('#detailIcon').textContent = detail.icon || 'MC';
    $('#detailTitle').textContent = detail.name;
    $('#detailSubtitle').textContent = `${detail.mcVersion} · ${loaderLabels[detail.loader] || detail.loader}${detail.loaderVersion ? ' ' + detail.loaderVersion : ''}`;
    $('#detailVersion').textContent = detail.mcVersion;
    $('#detailLoader').textContent = loaderLabels[detail.loader] || detail.loader;
    $('#detailJavaValue').textContent = detail.javaMajor ? `Java ${detail.javaMajor} (${detail.javaMode})` : detail.javaMode;
    $('#detailSize').textContent = formatBytes(detail.sizeBytes || 0);
    $('#detailPath').textContent = detail.folder || '';
    $('#detailPath').title = detail.folder || '';
    $('#detailMods').textContent = `${detail.modsCount || 0} 个文件`;
    $('#detailSaves').textContent = `${detail.savesCount || 0} 个文件`;
    $('#detailLogView').classList.add('hidden');
    $('#detailLogView').textContent = '暂无日志';
    openModal('instanceDetailModal');
  } catch (error) {
    showToast('读取实例详情失败', error.message, 'error');
  }
}

async function saveInstanceJava() {
  if (!state.javaEditId) return;
  const button = $('#saveInstanceJava');
  button.disabled = true;
  try {
    await window.aether.instances.setJava(state.javaEditId, $('#instanceJavaSelect').value || null);
    await window.aether.instances.setJvmArgs(state.javaEditId, $('#instanceJvmArgs').value.trim());
    closeModal('javaModal');
    await refreshInstances();
    showToast('实例运行设置已保存', 'Java 与 JVM 参数将在下次启动时生效');
  } catch (error) {
    showToast('保存 Java 设置失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function updateHomeGreeting() {
  const now = new Date();
  const hour = now.getHours();
  const playerName = state.account?.name || state.settings?.playerName || 'Steve';
  const period = hour < 5
    ? ['夜深了', 'GOOD NIGHT']
    : hour < 11
      ? ['早上好', 'GOOD MORNING']
      : hour < 14
        ? ['中午好', 'GOOD NOON']
        : hour < 18
          ? ['下午好', 'GOOD AFTERNOON']
          : ['晚上好', 'GOOD EVENING'];
  const dateLabel = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(now);
  const count = state.instances.length;
  setTextIfChanged($('#homeEyebrow'), period[1]);
  setTextIfChanged($('#homeGreeting'), `${period[0]}，${playerName}`);
  setTextIfChanged($('#homeSubline'), count
    ? `${dateLabel} · ${count} 个实例已就绪，选一个世界继续冒险。`
    : `${dateLabel} · 创建一个 Minecraft 实例，开始你的第一段冒险。`);
}

function renderHome() {
  updateHomeGreeting();
  const releases = state.versions.filter((version) => version.type === 'release');
  const featured = releases.slice(0, 4);
  const latest = state.latest?.release || releases[0]?.id;
  $('#latestRelease').textContent = latest || '—';
  $('#javaStatus').textContent = state.java ? '已就绪' : '未检测';
  $('#homeVersions').innerHTML = featured.length
    ? featured.map((version, index) => `
      <button class="mini-version" data-home-version="${escapeHtml(version.id)}">
        <span class="version-cube"></span>
        <div><strong>${escapeHtml(version.id)}</strong><small>${formatDate(version.releaseTime)}</small></div>
        ${index === 0 ? '<span class="version-new">LATEST</span>' : ''}
      </button>`).join('')
    : '<div class="empty-inline" style="grid-column:1/-1"><div><strong>版本获取失败</strong><p>请检查网络或镜像设置后刷新</p></div><button class="btn small" id="retryVersions">重试</button></div>';

  const recent = state.instances.slice(0, 2);
  $('#recentInstances').innerHTML = recent.length
    ? recent.map((instance) => `
      <div class="recent-item">
        <div class="instance-tile" aria-hidden="true"><img src="./assets/instance-landscape.png" alt=""></div>
        <div class="recent-copy"><strong>${escapeHtml(instance.name)}</strong><small>${escapeHtml(instance.mcVersion)} · ${escapeHtml(loaderLabels[instance.loader] || instance.loader)} · ${formatDate(instance.lastPlayed)}</small></div>
        <button class="mini-play" data-play="${escapeHtml(instance.id)}" title="启动">${icon('play')}</button>
      </div>`).join('')
    : `<div class="empty-inline"><span class="empty-cube"></span><div><strong>还没有实例</strong><p>创建一个原版或 Fabric 实例开始游戏</p></div><button class="btn small" data-open-create>创建</button></div>`;

  const selected = state.instances.find((instance) => instance.id === state.lastPlayedId) || state.instances[0];
  $('#heroPlay span').textContent = selected ? (state.running.has(selected.id) ? '游戏运行中' : '快速开始') : '创建实例';
  updateHeroDeck(selected);
}

function updateHeroDeck(selected = null) {
  const totalPlaySeconds = state.instances.reduce((sum, instance) => sum + (Number(instance.playSeconds) || 0), 0);
  $('#heroInstanceCount').textContent = String(state.instances.length);
  $('#heroPlaytime').textContent = formatPlayDuration(totalPlaySeconds);
  $('#heroJavaState').textContent = state.java ? '已就绪' : '未检测';
  $('#heroDeckState').textContent = state.java ? '运行环境已就绪' : '需要检查 Java';
  const featured = $('#heroDeckFeatured');
  const launch = $('#heroDeckLaunch');
  if (!selected) {
    setTextIfChanged($('#heroDeckSummary'), '创建第一个实例后，这里会记住你的最近冒险。');
    featured.innerHTML = `
      <span class="hero-deck-icon"><svg><use href="#i-cube"/></svg></span>
      <div><small>最近实例</small><strong>还没有可用实例</strong><span>从版本中心创建一个世界</span></div>`;
    delete launch.dataset.play;
    launch.disabled = true;
    launch.innerHTML = '<svg><use href="#i-plus"/></svg><span>创建第一个实例</span>';
    return;
  }
  const running = state.running.has(selected.id) || selected.running;
  const loader = loaderLabels[selected.loader] || selected.loader || '原版';
  setTextIfChanged($('#heroDeckSummary'), running
    ? `${selected.name} 正在运行，祝你玩得开心。`
    : selected.lastPlayed
      ? `上次游玩是 ${formatDate(selected.lastPlayed)}。世界还在等你回来。`
      : '你的世界已经准备就绪，从这里开始下一段冒险。');
  featured.innerHTML = `
    <span class="hero-deck-icon"><img src="./assets/instance-landscape.png" alt=""></span>
    <div><small>${running ? '当前正在运行' : '最近实例'}</small><strong>${escapeHtml(selected.name)}</strong><span>Minecraft ${escapeHtml(selected.mcVersion)} · ${escapeHtml(loader)}</span></div>`;
  launch.dataset.play = selected.id;
  launch.disabled = running;
  launch.innerHTML = `<svg><use href="#i-${running ? 'refresh' : 'play'}"/></svg><span>${running ? '游戏运行中' : `启动 ${escapeHtml(selected.name)}`}</span>`;
}

function instanceCard(instance) {
  const typeLabel = instance.modpack ? '整合包' : loaderLabels[instance.loader] || '原版';
  const running = state.running.has(instance.id) || instance.running;
  const incompatible = Boolean(instance.compatibilityWarning);
  const moddable = ['fabric', 'forge', 'neoforge'].includes(instance.loader);
  const playHours = formatPlayDuration(instance.playSeconds || 0);
  return `
    <article class="instance-v3-card ${running ? 'running' : ''}" data-instance-card="${escapeHtml(instance.id)}" style="--instance-color:${escapeHtml(instance.color || '#b7f35b')}">
      <div class="instance-v3-card-head">
        <span class="instance-v3-icon" aria-hidden="true"><img src="./assets/instance-landscape.png" alt=""></span>
        <span class="instance-v3-state ${running ? 'running' : incompatible ? 'warn' : 'ready'}"><i></i>${running ? '运行中' : incompatible ? '需修复' : '就绪'}</span>
        <button class="icon-btn instance-v3-more" data-menu="${escapeHtml(instance.id)}" title="更多操作">${icon('more')}</button>
      </div>
      <button class="instance-v3-card-body" data-detail-instance="${escapeHtml(instance.id)}">
        <strong>${escapeHtml(instance.name)}</strong>
        <span>${escapeHtml(typeLabel)} · ${escapeHtml(instance.mcVersion)}${instance.loaderVersion ? ` · ${escapeHtml(instance.loaderVersion)}` : ''}</span>
        <small>${escapeHtml(instance.folderName || instance.id)}</small>
      </button>
      <div class="instance-v3-card-foot"><span>${formatDate(instance.lastPlayed)}</span><small>${escapeHtml(playHours)}</small></div>
      <div class="instance-v3-actions">
        ${incompatible
          ? `<button class="btn ghost small" data-fabric-fallback="${escapeHtml(instance.id)}">${icon('cube')}修复兼容</button>`
          : `<button class="btn primary small" data-play="${escapeHtml(instance.id)}" ${running ? 'disabled' : ''}>${icon(running ? 'bolt' : 'play')}${running ? '运行中' : '启动游戏'}</button>`}
        <button class="btn ghost small" data-detail-instance="${escapeHtml(instance.id)}">${icon('info')}详情</button>
      </div>
      <div class="instance-menu instance-v2-menu" data-menu-panel="${escapeHtml(instance.id)}">
        <button data-detail-instance="${escapeHtml(instance.id)}">${icon('info')}实例详情</button>
        ${moddable ? `<button data-manage-mods="${escapeHtml(instance.id)}">${icon('cube')}模组管理</button>` : ''}
        <button data-open-instance="${escapeHtml(instance.id)}">${icon('folder')}打开文件夹</button>
        <button data-java-instance="${escapeHtml(instance.id)}">${icon('settings')}选择 Java</button>
        ${incompatible ? `<button data-repair="${escapeHtml(instance.id)}">${icon('refresh')}修复为原版</button>` : ''}
        <button class="danger" data-delete-instance="${escapeHtml(instance.id)}">${icon('trash')}删除实例</button>
      </div>
    </article>`;
}

function renderInstances() {
  const runningCount = state.instances.filter((instance) => state.running.has(instance.id) || instance.running).length;
  const moddedCount = state.instances.filter((instance) => ['fabric', 'forge', 'neoforge'].includes(instance.loader)).length;
  const totalSeconds = state.instances.reduce((sum, instance) => sum + (Number(instance.playSeconds) || 0), 0);
  if ($('#libraryStatTotal')) $('#libraryStatTotal').textContent = String(state.instances.length);
  if ($('#libraryStatRunning')) $('#libraryStatRunning').textContent = `${runningCount} 个运行中`;
  if ($('#libraryStatModded')) $('#libraryStatModded').textContent = String(moddedCount);
  if ($('#libraryStatPlaytime')) $('#libraryStatPlaytime').textContent = totalSeconds >= 3600
    ? `${(totalSeconds / 3600).toFixed(totalSeconds >= 36000 ? 0 : 1)} 小时`
    : `${Math.round(totalSeconds / 60)} 分钟`;
  if (!state.instances.length) {
    $('#instanceGrid').innerHTML = '';
    $('#instancesEmptyTitle').textContent = '实例库还是空的';
    $('#instancesEmptyText').textContent = '从版本目录下载一个 Minecraft 实例，它会自动出现在这里。';
    $('#instancesEmpty').classList.remove('hidden');
    return;
  }
  const query = $('#instanceSearch')?.value.trim().toLowerCase() || '';
  const filter = $('#instanceFilter')?.value || 'all';
  const sort = $('#librarySort')?.value || 'recent';
  let filtered = state.instances.filter((instance) => {
    const matchesQuery = !query || `${instance.name} ${instance.mcVersion} ${instance.modpack?.name || ''}`.toLowerCase().includes(query);
    const matchesFilter = filter === 'all' || (filter === 'modpack' ? Boolean(instance.modpack) : instance.loader === filter && !instance.modpack);
    return matchesQuery && matchesFilter;
  });
  filtered = filtered.sort((a, b) => {
    if (sort === 'name') return String(a.name).localeCompare(String(b.name), 'zh-CN');
    if (sort === 'version') return String(b.mcVersion).localeCompare(String(a.mcVersion), 'zh-CN', { numeric: true });
    if (sort === 'playtime') return (Number(b.playSeconds) || 0) - (Number(a.playSeconds) || 0);
    return String(b.lastPlayed || b.createdAt || '').localeCompare(String(a.lastPlayed || a.createdAt || ''));
  });
  $('#instancesEmpty').classList.toggle('hidden', filtered.length > 0);
  $('#instancesEmptyTitle').textContent = '没有匹配的实例';
  $('#instancesEmptyText').textContent = '尝试清空搜索词或切换类型筛选。';
  $('#instanceGrid').innerHTML = filtered.map(instanceCard).join('');
  const recent = filtered[0] || state.instances[0];
  const recentHero = $('#instanceRecentHero');
  if (recentHero) {
    recentHero.innerHTML = recent ? `
      <article class="recent-instance-feature" style="--instance-color:${escapeHtml(recent.color || '#b7f35b')}">
        <span class="instance-v3-icon" aria-hidden="true"><img src="./assets/instance-landscape.png" alt=""></span>
        <div><strong>${escapeHtml(recent.name)}</strong><small>${escapeHtml(loaderLabels[recent.loader] || recent.loader)} · ${escapeHtml(recent.mcVersion)}</small><em>${formatDate(recent.lastPlayed)}</em></div>
        <button class="text-action" data-play="${escapeHtml(recent.id)}" ${state.running.has(recent.id) || recent.running ? 'disabled' : ''}>${state.running.has(recent.id) || recent.running ? '运行中' : '继续游戏'}</button>
      </article>` : '<div class="instance-rail-empty">还没有实例</div>';
  }
  const recentWorlds = $('#instanceRecentWorlds');
  if (recentWorlds) {
    recentWorlds.innerHTML = state.pinnedWorlds.length
      ? state.pinnedWorlds.slice(0, 3).map((world, index) => `
        <button class="recent-world-feature" data-open-pinned-world="${escapeHtml(world.instanceId)}" data-world-folder="${escapeHtml(world.folderName)}">
          <span class="recent-world-art" data-variant="${index % 3}"><i></i></span>
          <div><strong>${escapeHtml(world.name)}</strong><small>${escapeHtml(world.instanceName)} · ${escapeHtml(world.mcVersion)}</small><em>${world.seed ? `种子 ${escapeHtml(world.seed)}` : '世界存档'}</em></div>
        </button>`).join('')
      : '<div class="instance-rail-empty">在世界管理中固定存档后，会显示在这里。</div>';
  }
}

function renderAllInstances() {
  $('#instanceCount').textContent = String(state.instances.length);
  populateToolInstanceSelect();
  populateToolLogInstances();
  populateSeedMapVersions();
  renderInstances();
  renderHome();
  if ($('#page-multiplayer')?.classList.contains('active')) renderMultiplayer();
}

async function refreshInstances() {
  try {
    state.instances = await window.aether.instances.list();
    state.running = new Set(state.instances.filter((instance) => instance.running).map((instance) => instance.id));
    state.versionInfoCache.clear();
    renderAllInstances();
    if (state.versions.length) {
      renderVersionList();
      fillVersionSelect();
    }
    if (state.selectedVersion) loadVersionInfo(state.selectedVersion);
  } catch (error) {
    showToast('读取实例失败', error.message, 'error');
  }
}

function launchJavaStatusLabel() {
  const select = $('#launchJavaSelect');
  if (!select.value) return '将按版本自动匹配';
  const runtime = state.javaRuntimes.find((item) => item.path === select.value);
  return runtime?.label || select.value;
}

async function loadLaunchLanguages(id) {
  const select = $('#launchLanguage');
  const button = $('#refreshLaunchLanguage');
  const meta = $('#launchLanguageMeta');
  const confirm = $('#launchConfirm');
  if (!select || !button || !meta || !confirm) return;
  select.disabled = true;
  button.disabled = true;
  confirm.disabled = true;
  select.innerHTML = '<option value="">正在读取当前版本语言...</option>';
  meta.textContent = '从当前 Minecraft 客户端读取全部可用语言';
  meta.classList.remove('error');
  try {
    const result = await window.aether.instances.languages(id);
    state.launchLanguages = {
      instanceId: id,
      items: result.languages || [],
      current: result.current || ''
    };
    select.innerHTML = state.launchLanguages.items
      .map((item) => `<option value="${escapeHtml(item.code)}">${escapeHtml(item.label)}</option>`)
      .join('');
    select.value = state.launchLanguages.current;
    if (!select.value && select.options.length) select.selectedIndex = 0;
    const selected = state.launchLanguages.items.find((item) => item.code === select.value);
    meta.textContent = `共 ${state.launchLanguages.items.length} 种语言 · 启动前将应用${selected ? '：' + selected.label : ''}`;
    select.disabled = false;
    button.disabled = false;
  } catch (error) {
    select.innerHTML = '<option value="">无法读取语言列表</option>';
    meta.textContent = error.message;
    meta.classList.add('error');
  } finally {
    confirm.disabled = false;
  }
}

function openLaunchModal(id) {
  if (state.running.has(id)) return;
  const instance = state.instances.find((item) => item.id === id);
  if (!instance) return;
  state.launchInstanceId = id;
  state.lastPlayedId = id;
  $('#launchTitle').textContent = instance.name;
  const select = $('#launchJavaSelect');
  select.innerHTML = `<option value="">自动匹配（推荐）</option>${state.javaRuntimes.map((item) => `<option value="${escapeHtml(item.path)}">${escapeHtml(item.label)}</option>`).join('')}`;
  if (instance.javaPath && !state.javaRuntimes.some((item) => item.path === instance.javaPath)) {
    select.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(instance.javaPath)}">手动选择 · ${escapeHtml(instance.javaPath)}</option>`);
  }
  select.value = instance.javaPath || '';
  const memory = Number(instance.memory) || Number(state.settings?.maxMemory) || 4096;
  const memorySelect = $('#launchMemory');
  if (![...memorySelect.options].some((option) => Number(option.value) === memory)) {
    [...memorySelect.options].filter((option) => Number(option.value) < 2048).forEach((option) => option.remove());
    memorySelect.insertAdjacentHTML('beforeend', `<option value="${memory}">${Math.round(memory / 1024 * 10) / 10} GB</option>`);
  }
  memorySelect.value = String(memory);
  $('#launchJvmArgs').value = instance.jvmArgs || '';
  $('#launchRemember').checked = true;
  $('#launchJavaStatus').textContent = launchJavaStatusLabel();
  openModal('launchModal');
  loadLaunchLanguages(id);
}

async function startInstance(id, { javaPath, language, memory, jvmArgs, remember } = {}) {
  const instance = state.instances.find((item) => item.id === id);
  if (!instance) return;
  const button = $('#launchConfirm');
  button.disabled = true;
  try {
    if (remember) {
      await window.aether.instances.setJava(id, javaPath || null);
      if (language) await window.aether.instances.setLanguage(id, language);
      await window.aether.instances.setMemory(id, memory);
      await window.aether.instances.setJvmArgs(id, jvmArgs || '');
    }
    await window.aether.instances.launch(id, { javaPath: javaPath || null, language: language || null, memory, jvmArgs: jvmArgs || '' });
    state.running.add(id);
    closeModal('launchModal');
    await refreshInstances();
    showToast('正在启动游戏', `${instance.name} · ${javaPath ? '手动 Java' : '自动 Java'} · ${Math.round(Number(memory) / 1024 * 10) / 10} GB`);
  } catch (error) {
    showToast('启动失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function playInstance(id) {
  openLaunchModal(id);
}
async function installCompatibleFabric(id) {
  const source = state.instances.find((item) => item.id === id);
  if (!source) return;
  const existing = state.instances.find((item) => item.loader === 'fabric' && item.mcVersion === '1.21.4');
  if (existing) {
    navigate('instances');
    showToast('已有兼容 Fabric 实例', `${existing.name} 可以直接启动`);
    return;
  }
  try {
    const instance = await window.aether.instances.create({
      name: 'Fabric 1.21.4',
      mcVersion: '1.21.4',
      loader: 'fabric',
      memory: source.memory || 4096,
      color: '#9d8cff'
    });
    finalizeDownloadTask(instance.taskId, { title: instance.name, detail: 'Fabric 兼容实例已准备就绪' });
    await refreshInstances();
    navigate('instances');
    showToast('Fabric 兼容实例已创建', 'Minecraft 1.21.4 + Fabric Loader');
  } catch (error) {
    showToast('Fabric 实例创建失败', error.message, 'error');
  }
}

async function repairInstance(id) {
  const instance = state.instances.find((item) => item.id === id);
  if (!instance) return;
  try {
    const repaired = await window.aether.instances.repair(id);
    finalizeDownloadTask(repaired.taskId, { title: `修复 ${repaired.name}`, detail: '实例文件已修复' });
    await refreshInstances();
    showToast('实例修复完成', '已重新校验并补齐当前加载器所需文件');
  } catch (error) {
    showToast('实例修复失败', error.message, 'error');
  }
}

async function openInstanceFolder(id) {
  try {
    await window.aether.instances.openFolder(id);
  } catch (error) {
    showToast('无法打开文件夹', error.message, 'error');
  }
}

function askDelete(id) {
  const instance = state.instances.find((item) => item.id === id);
  showConfirm({
    title: '删除这个实例？',
    text: `“${instance?.name || '这个实例'}”的文件、模组与存档将被永久删除，无法恢复。`,
    label: '删除实例',
    action: async () => {
      await window.aether.instances.remove(id);
      await refreshInstances();
      showToast('实例已删除');
    }
  });
}
async function loadVersions(force = false) {
  $('#versionList').innerHTML = '<div class="loading-list"><span></span><span></span><span></span><span></span></div>';
  if (force) state.versionInfoCache.clear();
  try {
    const data = await window.aether.versions(force);
    state.versions = data.versions || [];
    state.latest = data.latest || null;
    if (!state.selectedVersion) state.selectedVersion = state.latest?.release || state.versions.find((version) => version.type === 'release')?.id || null;
    renderVersionCatalogStats();
    renderVersionList();
    renderHome();
    fillVersionSelect();
    if (state.selectedVersion) selectVersion(state.selectedVersion, false);
    if (data.warning) showToast('已使用缓存版本列表', data.warning, 'error');
  } catch (error) {
    state.bootError = error.message;
    $('#versionList').innerHTML = `<div class="empty-inline" style="margin:8px"><div><strong>无法获取版本清单</strong><p>${escapeHtml(error.message)}</p></div><button class="btn small" id="retryVersionList">重试</button></div>`;
    renderHome();
  }
}

function renderVersionCatalogStats() {
  const counts = state.versions.reduce((result, version) => {
    result[version.type] = (result[version.type] || 0) + 1;
    result.all += 1;
    return result;
  }, { release: 0, snapshot: 0, old_beta: 0, old_alpha: 0, all: 0 });
  const legacy = counts.old_beta + counts.old_alpha;
  $('#catalogReleaseCount').textContent = String(counts.release);
  $('#catalogSnapshotCount').textContent = String(counts.snapshot);
  $('#catalogLegacyCount').textContent = String(legacy);
  $('#versionReleaseCount').textContent = String(counts.release);
  $('#versionSnapshotCount').textContent = String(counts.snapshot);
  $('#versionBetaCount').textContent = String(counts.old_beta);
  $('#versionAlphaCount').textContent = String(counts.old_alpha);
  $('#versionAllCount').textContent = String(counts.all);
}

function renderVersionList() {
  const query = state.versionQuery.toLowerCase();
  const versions = state.versions.filter((version) => {
    const typeMatch = state.versionType === 'all' || version.type === state.versionType;
    return typeMatch && (!query || version.id.toLowerCase().includes(query));
  });
  if ($('#versionResultCount')) $('#versionResultCount').textContent = `${versions.length} 个版本 · 显示 ${versionTypeLabels[state.versionType] || '全部'}`;
  if (!versions.length) {
    $('#versionList').innerHTML = '<div class="empty-inline" style="margin:8px"><div><strong>没有匹配的版本</strong><p>尝试更换搜索词或版本类型</p></div></div>';
    $('#versionInspector').innerHTML = '<div class="version-inspector-loading"><strong>没有匹配的版本</strong><p>调整搜索词或版本类型后，再选择一个版本查看详情。</p></div>';
    return;
  }
  const selectedVisible = versions.some((version) => version.id === state.selectedVersion);
  const activeId = selectedVisible ? state.selectedVersion : versions[0].id;
  if (!selectedVisible) state.selectedVersion = activeId;
  const latestRelease = state.latest?.release;
  $('#versionList').innerHTML = versions.map((version) => `
    <div class="version-row version-row-v2 ${version.id === activeId ? 'selected' : ''}" data-version="${escapeHtml(version.id)}">
      <span class="version-icon">${icon('cube')}</span>
      <div class="version-main"><strong>Minecraft ${escapeHtml(version.id)}</strong><small>${formatDate(version.releaseTime)} · ${escapeHtml(versionTypeLabels[version.type] || '版本')}</small></div>
      ${version.id === latestRelease ? '<span class="version-latest">LATEST</span>' : ''}
      <button class="version-download-action" data-download-version="${escapeHtml(version.id)}" type="button"><svg><use href="#i-download"/></svg>安装</button>
      <span class="version-row-arrow">${icon('arrow')}</span>
    </div>`).join('');
  if (!selectedVisible) loadVersionInfo(activeId);
}

function loaderVersionTargets(target) {
  if (target === 'modal') {
    return {
      input: $('#modalLoaderVersion'),
      hint: $('#modalLoaderVersionHint'),
      create: $('#modalCreate')
    };
  }
  return {
    input: $('#newInstanceLoaderVersion'),
    hint: $('#loaderVersionHint'),
    create: $('#createAndDownload')
  };
}

function applyLoaderVersionOptions(target, result, versionId) {
  const controls = loaderVersionTargets(target);
  const key = target + ':' + versionId + ':' + result.loader;
  const previous = state.loaderVersionStatus[key];
  const keepManual = previous?.loader === result.loader && previous?.gameVersion === versionId && controls.input.value && controls.input.value !== previous.recommended;
  state.loaderVersionStatus[key] = {
    loader: result.loader,
    gameVersion: versionId,
    recommended: result.recommended || '',
    supported: result.supported !== false
  };
  controls.input.disabled = result.supported === false;
  controls.input.innerHTML = (result.versions || []).slice(0, 300).map((item) => `<option value="${escapeHtml(item.version)}">${escapeHtml(item.version)}${item.recommended ? ' · 推荐' : item.stable ? ' · 稳定' : ''}</option>`).join('');
  if (result.supported !== false && (!keepManual || !controls.input.value)) controls.input.value = result.recommended || '';
  const summary = `推荐 ${result.recommended || '自动'} · ${(result.versions || []).length} 个可用版本`;
  controls.hint.classList.toggle('warn', Boolean(result.warning));
  controls.hint.textContent = result.warning ? `${summary} · ${result.warning}` : summary;
  controls.create.disabled = result.supported === false || !versionId;
  return result;
}

async function loadLoaderVersions(versionId, loader, target = 'main', force = false) {
  const controls = loaderVersionTargets(target);
  if (!controls.input) return null;
  if (!versionId) {
    controls.create.disabled = true;
    return null;
  }
  if (loader === 'vanilla') {
    controls.input.innerHTML = '<option value="">原版无需加载器</option>';
    controls.input.disabled = true;
    controls.hint.textContent = '原版无需加载器';
    controls.hint.classList.remove('warn');
    controls.create.disabled = false;
    return { loader, supported: true, versions: [], recommended: null };
  }
  const cacheKey = versionId + ':' + loader;
  controls.input.disabled = true;
  controls.hint.classList.remove('warn');
  controls.hint.textContent = '正在读取可用版本...';
  controls.create.disabled = true;
  try {
    let result = !force ? state.loaderVersionCache.get(cacheKey) : null;
    if (!result) {
      result = await window.aether.loaderVersions(versionId, loader);
      state.loaderVersionCache.set(cacheKey, result);
    }
    return applyLoaderVersionOptions(target, result, versionId);
  } catch (error) {
    controls.input.disabled = false;
    controls.hint.classList.add('warn');
    controls.hint.textContent = '未找到兼容版本或加载器源连接失败，请重试或切换下载源';
    controls.create.disabled = true;
    return null;
  }
}

function selectVersion(versionId, scroll = true) {
  if (!versionId) return;
  state.selectedVersion = versionId;
  $$('.version-row').forEach((row) => row.classList.toggle('selected', row.dataset.version === versionId));
  if (scroll) $('.version-row.selected')?.scrollIntoView({ block: 'nearest' });
  loadVersionInfo(versionId);
  renderHome();
}

async function loadVersionInfo(versionId, force = false) {
  if (!versionId) return null;
  state.versionInfoId = versionId;
  const cached = !force ? state.versionInfoCache.get(versionId) : null;
  if (cached) {
    renderVersionInspector(cached);
    renderModalVersionPreview(cached);
    return cached;
  }
  state.versionInfoLoading = true;
  $('#versionInspector').innerHTML = `<div class="version-inspector-loading"><span class="mod-spinner"></span><strong>正在读取 Minecraft ${escapeHtml(versionId)}</strong><p>检查版本元数据、Java 要求与文件体积...</p></div>`;
  if ($('#modalVersionPreview')) $('#modalVersionPreview').innerHTML = `<span class="version-preview-icon"><span class="mod-spinner"></span></span><div><strong>正在读取 Minecraft ${escapeHtml(versionId)}</strong><small>正在确认 Java 与下载大小</small></div>`;
  try {
    const info = await window.aether.versionDetails(versionId);
    state.versionInfoCache.set(versionId, info);
    if (state.versionInfoId === versionId) renderVersionInspector(info);
    if ($('#modalVersion')?.value === versionId) {
      renderModalVersionPreview(info);
      if (state.downloadWizardStep === 3 && $('#createModal')?.classList.contains('open')) renderDownloadWizardReview();
    }
    return info;
  } catch (error) {
    if (state.versionInfoId !== versionId) return null;
    $('#versionInspector').innerHTML = `<div class="version-inspector-error"><span>${icon('info')}</span><strong>版本详情读取失败</strong><p>${escapeHtml(error.message)}</p><button class="btn ghost small" data-retry-version-info="${escapeHtml(versionId)}">重试</button></div>`;
    return null;
  } finally {
    state.versionInfoLoading = false;
  }
}

function renderVersionInspector(info) {
  const source = sourceLabels[info.downloadSource] || '智能测速选源';
  $('#versionInspector').innerHTML = `
    <div class="version-inspector-heading">
      <span class="version-inspector-cube">${icon('cube')}</span>
      <div><span class="eyebrow">MINECRAFT VERSION</span><h2>${escapeHtml(info.id)}</h2><p>${escapeHtml(versionTypeLabels[info.type] || info.type)} · ${new Date(info.releaseTime).toLocaleDateString('zh-CN')}</p></div>
      <span class="version-ready-badge"><i></i>目录就绪</span>
    </div>
    <div class="version-inspector-facts">
      <div><small>Java 运行时</small><strong>${info.javaMajor ? `Java ${info.javaMajor}` : '自动判断'}</strong></div>
      <div><small>预计总大小</small><strong>${formatBytes(info.estimatedBytes)}</strong></div>
      <div><small>运行库</small><strong>${Number(info.libraryCount || 0).toLocaleString('zh-CN')} 项</strong></div>
    </div>
    <div class="version-inspector-section">
      <div class="version-inspector-section-head"><strong>文件构成</strong><span>来自版本清单</span></div>
      <div class="version-size-bars">
        <div><span>游戏客户端</span><i><b style="width:${Math.max(2, info.clientBytes / Math.max(info.estimatedBytes, 1) * 100)}%"></b></i><em>${formatBytes(info.clientBytes)}</em></div>
        <div><span>运行库</span><i><b style="width:${Math.max(2, info.libraryBytes / Math.max(info.estimatedBytes, 1) * 100)}%"></b></i><em>${formatBytes(info.libraryBytes)}</em></div>
        <div><span>资源文件</span><i><b style="width:${Math.max(2, info.assetBytes / Math.max(info.estimatedBytes, 1) * 100)}%"></b></i><em>${formatBytes(info.assetBytes)}</em></div>
      </div>
    </div>
    <div class="version-inspector-section">
      <div class="version-inspector-section-head"><strong>选择安装方式</strong><span>加载器兼容性在下一步校验</span></div>
      <div class="version-install-loaders">
        <button data-version-install="${escapeHtml(info.id)}" data-install-loader="vanilla"><span>V</span><div><strong>原版</strong><small>不安装模组加载器</small></div>${icon('arrow')}</button>
        <button data-version-install="${escapeHtml(info.id)}" data-install-loader="fabric"><span>F</span><div><strong>Fabric</strong><small>现代轻量模组环境</small></div>${icon('arrow')}</button>
        <button data-version-install="${escapeHtml(info.id)}" data-install-loader="forge"><span>FG</span><div><strong>Forge</strong><small>经典模组生态</small></div>${icon('arrow')}</button>
        <button data-version-install="${escapeHtml(info.id)}" data-install-loader="neoforge"><span>NF</span><div><strong>NeoForge</strong><small>新一代 Forge 分支</small></div>${icon('arrow')}</button>
      </div>
    </div>
    <div class="version-source-health">
      <div><span class="source-pulse"></span><div><strong>${escapeHtml(source)}</strong><small>镜像优先，官方源自动回退 · 支持断点续传</small></div></div>
      <button class="text-action" data-test-version-sources="true">测试节点</button>
    </div>`;
}

function renderModalVersionPreview(info) {
  if (!info || $('#modalVersion')?.value !== info.id) return;
  const typeLabel = versionTypeLabels[info.type] || info.type || 'Minecraft 版本';
  const javaLabel = info.javaMajor ? `需要 Java ${info.javaMajor}` : '自动匹配 Java';
  $('#modalVersionPreview').innerHTML = `
    <span class="version-preview-icon">${icon('cube')}</span>
    <div><strong>Minecraft ${escapeHtml(info.id)}</strong><small>${escapeHtml(typeLabel)} · ${escapeHtml(javaLabel)} · 完整下载约 ${formatBytes(info.estimatedBytes)}</small></div>
    <em>${icon('check')}准备就绪</em>`;
  const java = $('#modalJavaRequirement');
  if (java) java.innerHTML = `<svg><use href="#i-cpu"/></svg><span>${info.javaMajor ? `此版本要求 Java ${info.javaMajor}${info.javaComponent ? ` · ${escapeHtml(info.javaComponent)}` : ''}` : '未能从版本元数据读取 Java 要求，启动前会再次自动检测。'}</span>`;
  updateCreateWorldPreview();
}

function fillVersionSelect() {
  const allowed = ['release', 'snapshot', 'old_beta', 'old_alpha', 'all'];
  const type = allowed.includes(state.createVersionType) ? state.createVersionType : 'release';
  const versions = type === 'all' ? state.versions : state.versions.filter((version) => version.type === type);
  $('#modalVersion').innerHTML = versions.map((version) => `<option value="${escapeHtml(version.id)}">${escapeHtml(version.id)} · ${escapeHtml(versionTypeLabels[version.type] || version.type)}${version.id === state.latest?.release ? ' · 最新正式版' : ''}</option>`).join('') || '<option value="">暂无可用版本</option>';
  if (state.selectedVersion && versions.some((version) => version.id === state.selectedVersion)) {
    $('#modalVersion').value = state.selectedVersion;
  } else if (versions[0]) {
    $('#modalVersion').value = versions[0].id;
  }
  $$('#createVersionTypeTabs [data-create-version-type]').forEach((button) => button.classList.toggle('active', button.dataset.createVersionType === type));
}

function updateCreateWorldPreview() {
  const name = $('#setupWorldNamePreview');
  if (!name) return;
  const version = $('#modalVersion')?.value || '';
  const loader = $('#modalLoader')?.value || 'vanilla';
  const info = version ? state.versionInfoCache.get(version) : null;
  const loaderText = loaderLabels[loader] || loader;
  const typeText = info ? versionTypeLabels[info.type] || info.type : state.createVersionType === 'snapshot' ? '快照' : state.createVersionType === 'all' ? '全部版本' : '正式版';
  setTextIfChanged(name, $('#modalInstanceName')?.value.trim() || '新的 Minecraft 世界');
  setTextIfChanged($('#setupWorldMetaPreview'), `${version ? `Minecraft ${version}` : '尚未选择版本'} · ${loaderText} · ${typeText}`);
  const hints = {
    vanilla: '拿不准就选原版。想安装模组时，再切换到 Fabric、Forge 或 NeoForge。',
    fabric: 'Fabric 启动轻巧，适合性能优化和大多数现代模组。',
    forge: 'Forge 适合经典大型模组与整合玩法。',
    neoforge: 'NeoForge 面向较新的 Minecraft 模组生态。'
  };
  setTextIfChanged($('#modalLoaderHelp'), hints[loader] || hints.vanilla);
}

function syncCreateInstanceName(previousVersion, nextVersion) {
  const input = $('#modalInstanceName');
  if (!input || !nextVersion) return;
  const currentName = input.value.trim();
  const generatedName = previousVersion ? `Minecraft ${previousVersion}` : '';
  if (!currentName || (generatedName && currentName === generatedName)) {
    input.value = `Minecraft ${nextVersion}`;
  }
  state.createModalVersion = nextVersion;
  updateCreateWorldPreview();
}

function switchCreateVersionType(type) {
  if (!['release', 'snapshot', 'old_beta', 'old_alpha', 'all'].includes(type) || type === state.createVersionType) return;
  if (state.createModProjects.length) {
    state.createModProjects = [];
    renderCreateModSelection();
    showToast('已清除模组选择', 'Minecraft 版本类型已更改');
  }
  const previousVersion = $('#modalVersion').value || state.createModalVersion;
  state.createVersionType = type;
  fillVersionSelect();
  syncCreateInstanceName(previousVersion, $('#modalVersion').value);
  loadVersionInfo($('#modalVersion').value);
  loadLoaderVersions($('#modalVersion').value, $('#modalLoader').value, 'modal');
}

function renderCreateModSelection() {
  const selection = $('#createModSelection');
  if (!selection) return;
  if (!state.createModProjects.length) {
    selection.innerHTML = '<span>尚未选择模组</span><button class="text-action hidden" id="clearCreateMods" type="button">清空</button>';
    return;
  }
  selection.innerHTML = `<div class="create-mod-chips">${state.createModProjects.map((project) => `<span title="${escapeHtml(project.title)}">${escapeHtml(project.title)}<button data-remove-create-mod="${escapeHtml(project.id)}" type="button" aria-label="移除模组">×</button></span>`).join('')}</div><button class="text-action" id="clearCreateMods" type="button">清空 ${state.createModProjects.length} 个</button>`;
}

function updateCreateModControls({ clearIncompatible = false } = {}) {
  const loader = $('#modalLoader')?.value || 'vanilla';
  const supported = ['fabric', 'forge', 'neoforge'].includes(loader);
  const button = $('#openCreateModLibrary');
  const hint = $('#createModHint');
  if (button) button.disabled = !supported;
  if (hint) {
    hint.textContent = supported
      ? '连接到 Modrinth 模组库，创建后自动安装所选模组及前置依赖。'
      : '原版实例不能加载模组，请先选择 Fabric、Forge 或 NeoForge。';
  }
  if (!supported && clearIncompatible && state.createModProjects.length) {
    state.createModProjects = [];
    showToast('已清除模组选择', '原版实例不能加载模组');
  }
  renderCreateModSelection();
  updateCreateWorldPreview();
}

function renderCreateModLibrary() {
  const results = $('#createModLibraryResults');
  if (!results) return;
  const selected = new Set(state.createModProjects.map((project) => project.id));
  if (state.createModLibrary.loading) {
    results.innerHTML = '<div class="mod-library-empty"><span class="mod-spinner"></span><strong style="margin-top:10px">正在连接 Modrinth</strong><p>按当前实例版本与加载器筛选兼容模组</p></div>';
  } else if (!state.createModLibrary.hits.length) {
    results.innerHTML = '<div class="mod-library-empty"><strong>没有找到兼容模组</strong><p>尝试更换关键词，或先切换正式版/快照和模组加载器。</p></div>';
  } else {
    results.innerHTML = state.createModLibrary.hits.map((mod) => `
      <article class="create-mod-result ${selected.has(mod.id) ? 'selected' : ''}">
        <span class="create-mod-result-icon">${mod.iconUrl ? `<img src="${escapeHtml(mod.iconUrl)}" alt="" loading="lazy" decoding="async">` : '<svg><use href="#i-cube"/></svg>'}</span>
        <span class="create-mod-result-copy"><strong>${escapeHtml(mod.title)}</strong><small>${escapeHtml(mod.author || 'Modrinth')} · ${formatCount(mod.downloads)} 下载</small><em>${escapeHtml(mod.description || '')}</em></span>
        <button class="btn ${selected.has(mod.id) ? 'ghost' : 'primary'} small" data-toggle-create-mod="${escapeHtml(mod.id)}" type="button">${selected.has(mod.id) ? '已选择' : '添加'}</button>
      </article>
    `).join('');
  }
  $('#createModSelectedCount').textContent = state.createModProjects.length
    ? `已选择 ${state.createModProjects.length} 个模组`
    : '尚未选择模组';
}

async function searchCreateModLibrary() {
  const loader = $('#modalLoader').value;
  if (!['fabric', 'forge', 'neoforge'].includes(loader)) {
    showToast('无法添加模组', '请先选择 Fabric、Forge 或 NeoForge 加载器', 'error');
    return;
  }
  const gameVersion = $('#modalVersion').value;
  if (!gameVersion) {
    showToast('请选择 Minecraft 版本', '', 'error');
    return;
  }
  state.createModLibrary.loading = true;
  renderCreateModLibrary();
  try {
    const data = await window.aether.modrinth.searchMods({
      query: $('#createModLibrarySearch').value.trim(),
      gameVersion,
      loader,
      offset: 0,
      limit: 18
    });
    state.createModLibrary.hits = data.hits || [];
    state.createModLibrary.loading = false;
    renderCreateModLibrary();
  } catch (error) {
    state.createModLibrary.hits = [];
    state.createModLibrary.loading = false;
    renderCreateModLibrary();
    showToast('模组库连接失败', error.message, 'error');
  }
}

async function openCreateModLibrary() {
  const loader = $('#modalLoader').value;
  const gameVersion = $('#modalVersion').value;
  if (!['fabric', 'forge', 'neoforge'].includes(loader)) {
    showToast('无法打开模组库', '请先选择 Fabric、Forge 或 NeoForge 加载器', 'error');
    return;
  }
  if (!gameVersion) {
    showToast('请选择 Minecraft 版本', '', 'error');
    return;
  }
  $('#createModLibraryContext').textContent = `Minecraft ${gameVersion} · ${loaderLabels[loader] || loader} · 只显示兼容内容`;
  $('#createModLibrarySearch').value = '';
  state.createModLibrary.hits = [];
  openModal('createModLibraryModal');
  await searchCreateModLibrary();
}

function toggleCreateModProject(projectId) {
  const existing = state.createModProjects.findIndex((project) => project.id === projectId);
  if (existing >= 0) {
    state.createModProjects.splice(existing, 1);
  } else {
    const project = state.createModLibrary.hits.find((item) => item.id === projectId);
    if (!project) return;
    if (state.createModProjects.length >= 50) {
      showToast('已达到选择上限', '一次最多选择 50 个 Modrinth 模组', 'error');
      return;
    }
    state.createModProjects.push({
      id: project.id,
      title: project.title,
      iconUrl: project.iconUrl,
      author: project.author
    });
  }
  renderCreateModLibrary();
  renderCreateModSelection();
}

async function createInstance(input, { modal = false, keepOnDiscover = false } = {}) {
  const { modProjects = [], ...payload } = input || {};
  const name = payload.name?.trim() || `Minecraft ${payload.mcVersion}`;
  if (!payload.mcVersion) return showToast('请选择游戏版本', '', 'error');
  if (modal) closeModal('createModal');
  try {
    if (payload.source && payload.source !== state.settings.downloadSource) {
      state.settings = await window.aether.settings.update({ downloadSource: payload.source });
      applySettingsToUI();
    }
    const instance = await window.aether.instances.create({ ...payload, name });
    finalizeDownloadTask(instance.taskId, { title: instance.name, detail: '实例已准备就绪' });
    const projects = [...new Map((Array.isArray(modProjects) ? modProjects : []).filter((project) => project?.id).map((project) => [project.id, project])).values()].slice(0, 50);
    const installedNames = [];
    const failures = [];
    for (const project of projects) {
      try {
        const result = await window.aether.modrinth.installMod({ instanceId: instance.id, projectId: project.id });
        finalizeDownloadTask(result.taskId, { title: `安装 ${project.title}`, detail: '模组与前置依赖安装完成' });
        for (const item of result.installed || []) {
          if (item.name && !installedNames.includes(item.name)) installedNames.push(item.name);
        }
      } catch (error) {
        failures.push({ title: project.title, error: error.message });
      }
    }
    showTaskCompleted(`${instance.name} 已准备就绪${installedNames.length ? ` · 已安装 ${installedNames.length} 个模组文件` : ''}`);
    await refreshInstances();
    state.createModProjects = [];
    renderCreateModSelection();
    const folder = `文件夹 ${instance.folderName || instance.name}`;
    if (failures.length) {
      showToast('实例已创建，但部分模组安装失败', `${folder} · 成功 ${installedNames.length} 个，失败 ${failures.length} 个`, 'error');
    } else {
      showToast('实例创建完成', `${folder}${installedNames.length ? ` · 已安装 ${installedNames.length} 个模组文件` : ''}`);
    }
    const otherRunning = [...state.tasks.values()].some((task) => ['running', 'paused', 'cancelling'].includes(task.status));
    if (!keepOnDiscover && !otherRunning) navigate('instances');
    return instance;
  } catch (error) {
    if (/取消/.test(error.message || '')) {
      showToast('下载已取消', '未完成的实例目录已清理');
      await refreshInstances();
    } else {
      showToast('实例创建失败', error.message, 'error');
    }
    return null;
  }
}

function renderDownloadWizardReview() {
  const loader = $('#modalLoader').value;
  const info = state.versionInfoCache.get($('#modalVersion').value);
  $('#wizardReview').innerHTML = `
    <h3>下载任务确认</h3>
    <div class="wizard-review-grid">
      <div><small>Minecraft</small><strong>${escapeHtml($('#modalVersion').value || '未选择')}</strong></div>
      <div><small>加载器</small><strong>${escapeHtml(loaderLabels[loader] || loader)}</strong></div>
      <div><small>内存</small><strong>${escapeHtml($('#modalMemory').value)} MB</strong></div>
      <div><small>Java</small><strong>${escapeHtml($('#modalJava').selectedOptions[0]?.textContent || '自动匹配')}</strong></div>
      <div><small>来源</small><strong>${escapeHtml(sourceLabels[$('#modalSource').value] || '智能测速选源')}</strong></div>
      <div><small>预计体积</small><strong>${info ? formatBytes(info.estimatedBytes) : '下载时计算'}</strong></div>
      <div><small>版本类型</small><strong>${escapeHtml(info ? versionTypeLabels[info.type] || info.type : '读取中')}</strong></div>
      <div><small>附加模组</small><strong>${state.createModProjects.length ? `${state.createModProjects.length} 个` : '无'}</strong></div>
    </div>`;
}

function setDownloadWizardStep(step) {
  state.downloadWizardStep = Math.max(1, Math.min(3, Number(step) || 1));
  $$('[data-wizard-panel]').forEach((panel) => panel.classList.toggle('active', Number(panel.dataset.wizardPanel) === state.downloadWizardStep));
  $$('[data-wizard-indicator]').forEach((indicator) => {
    const value = Number(indicator.dataset.wizardIndicator);
    indicator.classList.toggle('active', value === state.downloadWizardStep);
    indicator.classList.toggle('complete', value < state.downloadWizardStep);
  });
  $('#downloadWizardBack').disabled = state.downloadWizardStep === 1;
  $('#downloadWizardNext').classList.toggle('hidden', state.downloadWizardStep === 3);
  $('#modalCreate').classList.toggle('hidden', state.downloadWizardStep !== 3);
  setTextIfChanged($('#downloadWizardStepLabel'), `第 ${state.downloadWizardStep} 步，共 3 步`);
  if (state.downloadWizardStep === 3) renderDownloadWizardReview();
}

function openCreate({ versionId = null, loader = state.loader } = {}) {
  if (!state.versions.length) showToast('版本尚未加载', '正在重新获取版本列表');
  const latestRelease = state.versions.find((version) => version.id === state.latest?.release && version.type === 'release')
    || state.versions.find((version) => version.type === 'release')
    || state.versions[0];
  const selected = versionId
    ? state.versions.find((version) => version.id === versionId) || latestRelease
    : latestRelease;
  state.selectedVersion = selected?.id || null;
  state.createVersionType = selected?.type || 'release';
  fillVersionSelect();
  if (selected) $('#modalVersion').value = selected.id;
  state.createModalVersion = selected?.id || null;
  $('#modalInstanceName').value = selected ? `Minecraft ${selected.id}` : '';
  state.loader = ['vanilla', 'fabric', 'forge', 'neoforge'].includes(loader) ? loader : 'vanilla';
  $('#modalLoader').value = state.loader;
  $('#modalSource').value = state.settings.downloadSource || 'auto';
  $('#modalJava').value = '';
  $('#modalMemory').value = String(Math.min(16384, Math.max(2048, state.settings.maxMemory || 4096)));
  state.createModProjects = [];
  state.createModLibrary = { hits: [], loading: false };
  setDownloadWizardStep(1);
  updateCreateModControls();
  loadVersionInfo($('#modalVersion').value);
  loadLoaderVersions($('#modalVersion').value, $('#modalLoader').value, 'modal');
  openModal('createModal');
}
async function saveSettings(patch, { quiet = true } = {}) {
  try {
    state.settings = await window.aether.settings.update(patch);
    applySettingsToUI();
    const root = await window.aether.system.gameRoot();
    $('#settingsGameRoot').textContent = root || '默认游戏目录';
    $('#gameRootShort').textContent = root.length > 28 ? `…${root.slice(-26)}` : root || '打开本地文件夹';
    if (!quiet) showToast('设置已保存');
    $('#settingsSaved').classList.add('show');
    clearTimeout(saveSettings.timer);
    saveSettings.timer = setTimeout(() => $('#settingsSaved').classList.remove('show'), 1300);
    return state.settings;
  } catch (error) {
    showToast('保存设置失败', error.message, 'error');
    return state.settings;
  }
}

function populateModpackFilters() {
  const select = $('#modpackGameVersion');
  if (!select) return;
  const releases = state.versions.filter((version) => version.type === 'release').slice(0, 80);
  const current = state.modpackGameVersion;
  select.innerHTML = '<option value="">全部版本</option>' + releases.map((version) => `<option value="${escapeHtml(version.id)}">${escapeHtml(version.id)}</option>`).join('');
  select.value = releases.some((version) => version.id === current) ? current : '';
  state.modpackGameVersion = select.value;
}

async function loadModpacks(reset = false, scrollList = false) {
  if (reset) state.modpackOffset = 0;
  $('#tab-modpacks .mod-center-search-panel').classList.remove('hidden');
  $('#modpackCenterBrowse').classList.remove('hidden');
  $('#modpackCenterDetail').classList.add('hidden');
  populateModpackFilters();
  state.modpackGameVersion = $('#modpackGameVersion').value;
  state.modpackLoader = $('#modpackLoader').value;
  state.modpackCategory = $('#modpackCategory').value;
  state.modpackSort = $('#modpackSort').value;
  $('#modpackStatus').textContent = [
    state.modpackGameVersion ? `Minecraft ${state.modpackGameVersion}` : '全部版本',
    state.modpackLoader ? loaderLabels[state.modpackLoader] || state.modpackLoader : '全部加载器',
    $('#modpackCategory').selectedOptions[0]?.textContent || '全部类别'
  ].join(' · ');
  state.modpacksLoading = true;
  renderPagination({ pagesId: 'modpackPages', rangeId: 'modpackRange', totalId: 'modpackTotal', prevId: 'modpackPrev', nextId: 'modpackNext', offset: state.modpackOffset, total: state.modpacksTotal, loading: true, noun: '整合包' });
  $('#modpackGrid').innerHTML = Array.from({ length: 12 }, () => '<div class="skeleton-card"></div>').join('');
  try {
    const data = await window.aether.modrinth.search({
      query: $('#modpackSearch').value.trim(),
      gameVersion: state.modpackGameVersion,
      loader: state.modpackLoader,
      category: state.modpackCategory,
      index: state.modpackSort,
      offset: state.modpackOffset,
      limit: 12
    });
    state.modpacks = data.hits || [];
    state.modpacksTotal = Math.max(0, Number(data.total_hits) || 0);
    renderModpacks();
    state.modpacksLoading = false;
    renderPagination({ pagesId: 'modpackPages', rangeId: 'modpackRange', totalId: 'modpackTotal', prevId: 'modpackPrev', nextId: 'modpackNext', offset: state.modpackOffset, total: state.modpacksTotal, loading: false, noun: '整合包' });
    if (scrollList) scrollToList('#modpackGrid');
  } catch (error) {
    state.modpacksLoading = false;
    state.modpacksTotal = 0;
    $('#modpackGrid').innerHTML = `<div class="empty-inline" style="grid-column:1/-1"><div><strong>整合包市场连接失败</strong><p>${escapeHtml(error.message)}</p></div><button class="btn small" id="retryModpacks">重试</button></div>`;
    renderPagination({ pagesId: 'modpackPages', rangeId: 'modpackRange', totalId: 'modpackTotal', prevId: 'modpackPrev', nextId: 'modpackNext', offset: 0, total: 0, loading: false, noun: '整合包' });
  }
}

function renderModpacks() {
  if (!state.modpacks.length) {
    $('#modpackGrid').innerHTML = '<div class="empty-inline" style="grid-column:1/-1"><div><strong>没有找到整合包</strong><p>试试更简短的关键词</p></div></div>';
    return;
  }
  $('#modpackGrid').innerHTML = state.modpacks.map((pack, index) => {
    const known = pack.loader && pack.loader !== 'unknown';
    const loaderText = known ? (loaderLabels[pack.loader] || pack.loader) : 'Modpack';
    return `
    <article class="modpack-card" data-modpack-index="${index}">
      <div class="modpack-image">
        ${(pack.coverUrl || pack.iconUrl) ? `<img src="${escapeHtml(pack.coverUrl || pack.iconUrl)}" alt="" data-fallback-src="${escapeHtml(pack.iconUrl || pack.coverUrl || '')}" loading="lazy" decoding="async">` : ''}
        <span class="modpack-loader ${known && !pack.supported ? 'unsupported' : ''}"><i></i>${escapeHtml(loaderText)}</span>
      </div>
      <div class="modpack-info">
        <div class="modpack-heading"><h3>${escapeHtml(pack.title)}</h3><span class="modpack-state ${pack.supported ? 'ok' : 'warn'}">${pack.supported ? '可安装' : '暂不支持'}</span></div>
        <p>${escapeHtml(pack.description)}</p>
        <div class="modpack-stats"><div><span>↓ ${formatCount(pack.downloads)}</span><span>${escapeHtml((pack.gameVersions || []).slice(0, 2).join(' / ') || '多版本')}</span></div><span class="modpack-detail">查看详情 <svg><use href="#i-arrow"/></svg></span></div>
        <div class="modpack-center-actions"><button class="btn ghost small" data-modpack-center-detail="${index}"><svg><use href="#i-info"/></svg>详情</button><button class="btn primary small" data-modpack-center-install="${index}"><svg><use href="#i-download"/></svg>选择版本安装</button></div>
      </div>
    </article>`;
  }).join('');
}

function closeModpackCenterDetail() {
  $('#tab-modpacks .mod-center-search-panel').classList.remove('hidden');
  $('#modpackCenterBrowse').classList.remove('hidden');
  $('#modpackCenterDetail').classList.add('hidden');
  state.modpackDetail = null;
  state.selectedModpackVersionId = null;
}

async function openModpackCenterDetail(index) {
  const pack = state.modpacks[Number(index)];
  if (!pack) return;
  $('#tab-modpacks .mod-center-search-panel').classList.add('hidden');
  $('#modpackCenterBrowse').classList.add('hidden');
  $('#modpackCenterDetail').classList.remove('hidden');
  $('#modpackCenterDetailContent').innerHTML = '<div class="mod-center-detail-loading"><span class="mod-spinner"></span><strong>正在读取整合包详情</strong><p>加载游戏版本、加载器与可安装文件...</p></div>';
  $('.content')?.scrollTo({ top: 0, behavior: 'smooth' });
  try {
    const details = await window.aether.modrinth.details({
      projectId: pack.id,
      gameVersion: state.modpackGameVersion,
      loader: state.modpackLoader
    });
    state.modpackDetail = { ...pack, ...details, author: pack.author || 'Modrinth' };
    state.selectedModpackVersionId = details.versions?.[0]?.id || null;
    state.modpackInstanceName = String(state.modpackDetail.title || pack.title || '整合包实例').slice(0, 48);
    renderModpackCenterDetail();
  } catch (error) {
    $('#modpackCenterDetailContent').innerHTML = `<div class="mod-center-detail-error"><strong>整合包详情读取失败</strong><p>${escapeHtml(error.message)}</p><button class="btn ghost small" data-modpack-center-retry="${escapeHtml(index)}">重试</button></div>`;
  }
}

function renderModpackCenterDetail() {
  const pack = state.modpackDetail;
  if (!pack) return;
  const versions = pack.versions || [];
  const selected = versions.find((version) => version.id === state.selectedModpackVersionId) || null;
  const gallery = pack.gallery || [];
  const featured = gallery.find((item) => item.featured) || gallery[0];
  const loaders = selected?.loaders || (pack.loader ? [pack.loader] : []);
  const supported = loaders.some((loader) => ['vanilla', 'fabric', 'forge', 'neoforge'].includes(loader)) || !loaders.length;
  const gameVersions = selected?.gameVersions || pack.gameVersions || [];
  const tags = [...new Set([...(pack.categories || []), ...loaders.map((loader) => loaderLabels[loader] || loader)])].slice(0, 10);
  $('#modpackCenterDetailContent').innerHTML = `
    <div class="mod-center-detail-hero">
      <span class="mod-center-detail-icon">${pack.iconUrl ? `<img src="${escapeHtml(pack.iconUrl)}" alt="" decoding="async">` : '<svg><use href="#i-cube"/></svg>'}</span>
      <div class="mod-center-detail-heading"><span class="eyebrow">MODRINTH MODPACK · ${escapeHtml(pack.author || 'Modrinth')}</span><h2>${escapeHtml(pack.title)}</h2><p>${escapeHtml(pack.description || '')}</p><div class="mod-center-detail-tags">${tags.map((tag) => `<span>${escapeHtml(modCategoryLabels[tag] || tag)}</span>`).join('')}</div></div>
      <button class="btn ghost small" data-modpack-center-open-url="${escapeHtml(pack.projectUrl || '')}"><svg><use href="#i-link"/></svg>打开 Modrinth</button>
    </div>
    <div class="mod-center-detail-layout">
      <div class="mod-center-detail-main">
        ${featured ? `<section class="panel mod-center-media-panel"><img src="${escapeHtml(featured.url)}" alt="${escapeHtml(featured.title || pack.title)}" data-fallback-src="${escapeHtml(pack.iconUrl || '')}" decoding="async"></section>` : ''}
        <section class="panel mod-center-description-panel"><div class="mod-center-section-head"><div><span class="eyebrow">ABOUT THIS PACK</span><h3>整合包介绍</h3></div><div class="mod-center-detail-stats"><span><b>${formatCount(pack.downloads)}</b> 下载</span><span><b>${formatCount(pack.followers)}</b> 关注</span><span><b>${versions.length}</b> 个兼容版本</span></div></div><div class="mod-center-description">${escapeHtml(previewToPlainText(pack.body) || '该整合包暂无详细说明。')}</div></section>
        <section class="panel mod-center-version-panel"><div class="mod-center-section-head"><div><span class="eyebrow">PACK VERSIONS</span><h3>整合包版本</h3></div><span>${versions.length} 个可安装文件</span></div><div class="mod-center-version-list">${versions.map((version) => `<button class="${version.id === state.selectedModpackVersionId ? 'selected' : ''} ${escapeHtml(version.versionType)}" data-modpack-center-version="${escapeHtml(version.id)}"><span class="mod-center-version-radio"><i></i></span><span class="mod-center-version-copy"><strong>${escapeHtml(version.name || version.versionNumber)}</strong><small>${escapeHtml((version.gameVersions || []).slice(0, 2).join(' / '))} · ${escapeHtml((version.loaders || []).map((loader) => loaderLabels[loader] || loader).join(' / '))} · ${formatBytes(version.fileSize || 0)}</small></span><em>${version.versionType === 'release' ? '正式版' : version.versionType === 'beta' ? 'Beta' : 'Alpha'}</em></button>`).join('') || '<div class="mod-library-empty"><strong>没有兼容版本</strong><p>调整市场筛选条件后重试。</p></div>'}</div></section>
      </div>
      <aside class="mod-center-install-rail">
        <section class="panel mod-center-target-card"><span class="eyebrow">NEW INSTANCE</span><label class="field-label">实例名称</label><input class="text-input" id="modpackCenterInstanceName" maxlength="48" value="${escapeHtml(state.modpackInstanceName)}"><div class="mod-center-selected-file"><span>所选整合包文件</span><strong>${escapeHtml(selected?.fileName || '选择兼容版本')}</strong><small>${selected ? `${formatBytes(selected.fileSize || 0)} · ${selected.versionNumber || ''}` : '—'}</small></div></section>
        <section class="panel mod-center-dependency-card"><div class="mod-center-section-head"><div><span class="eyebrow">PACK RUNTIME</span><h3>目标环境</h3></div></div><div class="mod-center-dependency-item primary"><span><svg><use href="#i-cpu"/></svg></span><div><strong>Minecraft ${escapeHtml(gameVersions[0] || '未识别')}</strong><small>${escapeHtml(loaders.map((loader) => loaderLabels[loader] || loader).join(' / ') || '原版')} · 自动准备对应 Java</small></div><em>ENV</em></div></section>
        <button class="btn primary wide mod-center-install-button" data-modpack-center-install-selected ${!selected || !supported ? 'disabled' : ''}><svg><use href="#i-download"/></svg>创建实例并安装</button>
        <p class="mod-center-install-note"><svg><use href="#i-shield"/></svg>${supported ? '将创建独立实例，安装整合包声明的模组、配置与覆盖文件。' : '当前加载器暂不受支持。'}</p>
      </aside>
    </div>`;
  $('#modpackCenterInstanceName').addEventListener('input', (event) => {
    state.modpackInstanceName = event.target.value;
  });
}

function selectModpackCenterVersion(versionId) {
  if (!versionId || versionId === state.selectedModpackVersionId) return;
  state.selectedModpackVersionId = versionId;
  state.modpackInstanceName = $('#modpackCenterInstanceName')?.value || state.modpackInstanceName;
  renderModpackCenterDetail();
}

async function installModpackCenterVersion(button) {
  const pack = state.modpackDetail;
  const version = (pack?.versions || []).find((item) => item.id === state.selectedModpackVersionId);
  if (!pack || !version) return;
  const name = String(state.modpackInstanceName || $('#modpackCenterInstanceName')?.value || pack.title).trim();
  button.disabled = true;
  try {
    const instance = await window.aether.modrinth.install({
      projectId: pack.id,
      gameVersion: version.gameVersions?.[0],
      loader: version.loaders?.[0],
      name,
      versionId: version.id
    });
    finalizeDownloadTask(instance.taskId, { title: instance.name || name, detail: '整合包安装完成' });
    showToast('整合包安装完成', `${instance.name || name} 已加入实例库`);
    await refreshInstances();
    closeModpackCenterDetail();
    navigate('instances');
  } catch (error) {
    button.disabled = false;
    showToast('整合包安装失败', error.message, 'error');
  }
}

function openModpackModal(pack) {
  state.selectedModpack = pack;
  $('#modpackTitle').textContent = pack.title;
  $('#modpackDescription').textContent = pack.description;
  const rawGallery = Array.isArray(pack.gallery) ? pack.gallery : [];
  const gallery = rawGallery.map((item) => typeof item === 'string' ? { url: item, featured: item === pack.coverUrl, title: '' } : item).filter((item) => item?.url);
  if (!gallery.length && pack.iconUrl) gallery.push({ url: pack.iconUrl, featured: true, title: pack.title });
  const galleryWrap = $('#modpackGalleryWrap');
  galleryWrap.classList.toggle('hidden', !gallery.length);
  if (gallery.length) {
    const featured = gallery.find((item) => item.featured) || gallery.find((item) => item.url === pack.coverUrl) || gallery[0];
    $('#modpackGallery').src = featured.url;
    $('#modpackGallery').alt = featured.title || pack.title;
    $('#modpackGallery').dataset.fallbackSrc = pack.iconUrl || '';
    $('#modpackThumbs').innerHTML = gallery.slice(0, 10).map((item) => `<button class="${item.url === featured.url ? 'active' : ''}" data-modpack-image="${escapeHtml(item.url)}" data-modpack-image-title="${escapeHtml(item.title || pack.title)}"><img src="${escapeHtml(item.url)}" alt="" data-fallback-src="${escapeHtml(pack.iconUrl || item.url)}" loading="lazy" decoding="async"></button>`).join('');
    $('#modpackThumbs').classList.toggle('hidden', gallery.length < 2);
  }
  $('#modpackInstanceName').value = pack.title.slice(0, 48);
  $('#modpackTags').innerHTML = (pack.categories || []).slice(0, 5).map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join('');
  const versions = pack.versions || [];
  state.selectedModpackVersionId = versions[0]?.id || null;
  $('#modpackVersionSelect').innerHTML = versions.length
    ? versions.map((version) => `<option value="${escapeHtml(version.id)}">${escapeHtml(version.name || version.versionNumber)} · ${escapeHtml((version.gameVersions || []).slice(0, 2).join(' / '))} · ${escapeHtml((version.loaders || []).map((item) => loaderLabels[item] || item).join(' / '))}</option>`).join('')
    : '<option value="">没有兼容版本</option>';
  $('#modpackVersionSelect').value = state.selectedModpackVersionId || '';
  updateModpackVersionSelection();
  openModal('modpackModal');
}

function updateModpackVersionSelection() {
  const pack = state.selectedModpack;
  if (!pack) return;
  const versionId = $('#modpackVersionSelect').value;
  state.selectedModpackVersionId = versionId || null;
  const version = (pack.versions || []).find((item) => item.id === versionId);
  const gameVersion = version?.gameVersions?.[0] || pack.gameVersions?.[0] || '兼容版本';
  const loaders = version?.loaders || (pack.loader ? [pack.loader] : []);
  const supported = loaders.some((item) => ['vanilla', 'fabric', 'forge', 'neoforge'].includes(item)) || !loaders.length;
  $('#modpackCompat').textContent = version
    ? `将安装 Minecraft ${gameVersion} 与 ${loaders.map((item) => loaderLabels[item] || item).join(' / ') || '原版'}，文件 ${version.fileName || '整合包'}。`
    : '该筛选条件下没有可安装的整合包版本。';
  $('#installModpack').disabled = !version || !supported;
}

async function installModpack() {
  const pack = state.selectedModpack;
  if (!pack) return;
  const name = $('#modpackInstanceName').value.trim() || pack.title;
  const version = (pack.versions || []).find((item) => item.id === state.selectedModpackVersionId);
  $('#installModpack').disabled = true;
  try {
    const instance = await window.aether.modrinth.install({
      projectId: pack.id,
      gameVersion: version?.gameVersions?.[0] || pack.gameVersions?.[0],
      loader: version?.loaders?.[0] || pack.loader,
      name,
      versionId: version?.id || null
    });
    finalizeDownloadTask(instance.taskId, { title: instance.name || name, detail: '整合包安装完成' });
    closeModal('modpackModal');
    await refreshInstances();
    showToast('整合包安装完成', `${instance.name || name} 已加入实例库`);
    navigate('instances');
  } catch (error) {
    showToast('整合包安装失败', error.message, 'error');
  } finally {
    $('#installModpack').disabled = false;
  }
}

function previewToPlainText(value) {
  return String(value || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/^[#>*_\-\s]+/gm, '')
    .replace(/[`_*~]/g, '')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 6000);
}

function previewSideLabel(value) {
  return { required: '必需', optional: '可选', unsupported: '不支持', unknown: '未知' }[value] || value || '未知';
}

function renderModPreview(data) {
  const contentType = contentLibraryConfig[state.modPreview.type] ? state.modPreview.type : 'mod';
  const contentConfig = contentLibraryConfig[contentType];
  const isContent = Boolean(contentConfig);
  const author = state.modPreview.author || 'Modrinth';
  const icon = $('#modPreviewIcon');
  icon.innerHTML = data.iconUrl ? `<img src="${escapeHtml(data.iconUrl)}" alt="" decoding="async">` : '<svg><use href="#i-box"/></svg>';
  $('#modPreviewEyebrow').textContent = contentConfig?.eyebrow || 'MODRINTH PREVIEW';
  $('#modPreviewTitle').textContent = data.title;
  $('#modPreviewMeta').textContent = `${author} · ${formatCount(data.downloads)} 次下载 · ${data.license?.name || 'Modrinth'}`;
  const tags = isContent
    ? (data.categories || []).slice(0, 8)
    : [...(data.loaders || []).map((item) => loaderLabels[item] || item), ...(data.categories || []).slice(0, 6)];
  $('#modPreviewTags').innerHTML = tags.map((item) => `<span>${escapeHtml(item)}</span>`).join('');
  if (isContent) {
    $('#modPreviewStats').innerHTML = `
      <div><small>下载量</small><strong>${formatCount(data.downloads)}</strong></div>
      <div><small>关注者</small><strong>${formatCount(data.followers)}</strong></div>
      <div><small>目标实例</small><strong>${escapeHtml(currentContentLibraryInstance(contentType)?.mcVersion || '—')}</strong></div>
      <div><small>安装目录</small><strong>${escapeHtml(contentConfig.folder)}</strong></div>`;
  } else {
    $('#modPreviewStats').innerHTML = `
      <div><small>下载量</small><strong>${formatCount(data.downloads)}</strong></div>
      <div><small>关注者</small><strong>${formatCount(data.followers)}</strong></div>
      <div><small>客户端</small><strong>${escapeHtml(previewSideLabel(data.clientSide))}</strong></div>
      <div><small>服务端</small><strong>${escapeHtml(previewSideLabel(data.serverSide))}</strong></div>`;
  }
  $('#modPreviewDescription').textContent = data.description || '';
  $('#modPreviewBody').textContent = previewToPlainText(data.body) || `该${isContent ? contentConfig.label : '模组'}暂无详细说明。`;
  const galleryWrap = $('.mod-preview-gallery-wrap');
  const gallery = data.gallery || [];
  if (gallery.length) {
    galleryWrap.classList.remove('hidden');
    const featured = gallery.find((item) => item.featured) || gallery[0];
    $('#modPreviewGallery').src = featured.url;
    $('#modPreviewGallery').alt = featured.title || data.title;
    $('#modPreviewGallery').dataset.fallbackSrc = data.iconUrl || '';
    $('#modPreviewThumbs').innerHTML = gallery.slice(0, 10).map((item, index) => `<button class="${item.url === featured.url ? 'active' : ''}" data-preview-image="${escapeHtml(item.url)}" data-preview-image-title="${escapeHtml(item.title || data.title)}"><img src="${escapeHtml(item.url)}" alt="" loading="lazy" decoding="async"></button>`).join('');
    $('#modPreviewThumbs').classList.toggle('hidden', gallery.length < 2);
  } else {
    galleryWrap.classList.add('hidden');
  }
  const compat = $('#modPreviewCompat');
  const version = data.compatibleVersion;
  if (version) {
    const dependencyCount = (version.dependencies || []).filter((item) => item.type === 'required').length;
    compat.className = 'mod-preview-compat ok';
    compat.textContent = `兼容目标实例：${version.name || version.versionNumber} · ${version.fileName || (isContent ? 'ZIP' : 'JAR')}${isContent ? ` · 安装到 ${contentConfig.folder}/` : ''}${dependencyCount ? ` · 将自动安装 ${dependencyCount} 个前置依赖` : ''}`;
    $('#modPreviewInstall').disabled = false;
  } else {
    compat.className = 'mod-preview-compat warn';
    compat.textContent = data.compatibilityError || '没有找到兼容目标实例的版本。';
    $('#modPreviewInstall').disabled = true;
  }
  $('#modPreviewInstall').dataset.projectId = data.id;
  $('#modPreviewInstall').innerHTML = isContent
    ? `<svg><use href="#i-download"/></svg>安装${contentConfig.label}`
    : '<svg><use href="#i-download"/></svg>安装到实例';
  $('#modPreviewOpen').dataset.projectUrl = data.projectUrl
    || (isContent && data.slug ? `https://modrinth.com/${contentType}/${encodeURIComponent(data.slug)}` : '');
  $('#modPreviewLoading').classList.add('hidden');
  $('#modPreviewError').classList.add('hidden');
  $('#modPreviewContent').classList.remove('hidden');
}

async function openModPreview(projectId, instanceId, author = '', type = 'mod') {
  const contentType = contentLibraryConfig[type] ? type : 'mod';
  const contentConfig = contentLibraryConfig[contentType];
  const instance = state.instances.find((item) => item.id === instanceId) || null;
  state.modPreview = { projectId, instanceId: instance?.id || null, author, type: contentType, data: null };
  $('#modPreviewLoading').classList.remove('hidden');
  $('#modPreviewError').classList.add('hidden');
  $('#modPreviewContent').classList.add('hidden');
  $('#modPreviewInstall').disabled = true;
  $('#modPreviewEyebrow').textContent = contentConfig?.eyebrow || 'MODRINTH PREVIEW';
  $('#modPreviewInstall').innerHTML = contentConfig
    ? `<svg><use href="#i-download"/></svg>安装${contentConfig.label}`
    : '<svg><use href="#i-download"/></svg>安装到实例';
  $('#modPreviewInstall').dataset.projectId = '';
  $('#modPreviewOpen').dataset.projectUrl = '';
  openModal('modPreviewModal');
  try {
    const data = contentConfig
      ? await window.aether.modrinth.contentDetails({ projectId, gameVersion: instance?.mcVersion || null, type: contentType })
      : await window.aether.modrinth.modDetails({ projectId, gameVersion: instance?.mcVersion || null, loader: instance?.loader || null });
    state.modPreview.data = data;
    renderModPreview(data);
  } catch (error) {
    $('#modPreviewLoading').classList.add('hidden');
    $('#modPreviewError').classList.remove('hidden');
    $('#modPreviewErrorText').textContent = error.message;
  }
}

async function installPreviewedMod(button) {
  const projectId = button.dataset.projectId || state.modPreview.projectId;
  if (!projectId || !state.modPreview.instanceId) return;
  button.disabled = true;
  try {
    const contentType = contentLibraryConfig[state.modPreview.type] ? state.modPreview.type : 'mod';
    const contentConfig = contentLibraryConfig[contentType];
    if (contentConfig) {
      const result = await window.aether.modrinth.installContent({
        instanceId: state.modPreview.instanceId,
        projectId,
        type: contentType
      });
      finalizeDownloadTask(result.taskId, { title: `${contentConfig.label}安装`, detail: `${contentConfig.label}安装完成` });
      button.innerHTML = '<svg><use href="#i-check"/></svg>已安装';
      showToast(`${contentConfig.label}安装完成`, `${result.fileName} · 已放入 ${result.folder}/`);
    } else {
      const result = await window.aether.modrinth.installMod({ instanceId: state.modPreview.instanceId, projectId });
      finalizeDownloadTask(result.taskId, { title: '安装模组', detail: '模组与前置依赖安装完成' });
      const names = (result.installed || []).map((item) => item.name).filter(Boolean);
      button.innerHTML = '<svg><use href="#i-check"/></svg>已安装';
      showToast('模组安装完成', names.length > 1 ? `${names[0]} 及 ${names.length - 1} 个前置依赖` : (names[0] || '已加入实例'));
      if (state.modManager.instanceId === state.modPreview.instanceId) loadInstalledMods();
    }
  } catch (error) {
    button.disabled = false;
    showToast('安装失败', error.message, 'error');
  }
}

function modLibraryInstances() {
  return state.instances.filter((instance) => ['fabric', 'forge', 'neoforge'].includes(instance.loader));
}

function currentModLibraryInstance() {
  return state.instances.find((instance) => instance.id === state.modLibrary.instanceId) || null;
}

function populateModLibraryInstances() {
  const instances = modLibraryInstances();
  const select = $('#modLibraryInstance');
  const gameVersion = $('#modLibraryGameVersion');
  const loader = $('#modLibraryLoader');
  if (!instances.length) {
    select.innerHTML = '<option value="">没有可安装模组的实例</option>';
    select.disabled = true;
    gameVersion.value = '—';
    loader.value = '—';
    $('#manageLibraryMods').disabled = true;
    $('#modLibraryStatus').textContent = '请先创建 Fabric、Forge 或 NeoForge 实例，再使用模组库。';
    updateDownloadHubTarget('MODRINTH', '没有可用实例', '原版实例不能加载模组');
    $('#modLibraryGrid').innerHTML = '<div class="mod-library-empty"><strong>没有可用的模组实例</strong><p>原版实例不能加载模组。请先创建一个 Fabric、Forge 或 NeoForge 实例。</p><button class="btn primary" data-open-create>创建模组实例</button></div>';
    return false;
  }
  select.disabled = false;
  $('#manageLibraryMods').disabled = false;
  if (!instances.some((instance) => instance.id === state.modLibrary.instanceId)) state.modLibrary.instanceId = instances[0].id;
  select.innerHTML = instances.map((instance) => `<option value="${escapeHtml(instance.id)}">${escapeHtml(instance.name)} · ${escapeHtml(loaderLabels[instance.loader] || instance.loader)} ${escapeHtml(instance.mcVersion)}</option>`).join('');
  select.value = state.modLibrary.instanceId;
  const instance = currentModLibraryInstance();
  gameVersion.value = instance.mcVersion;
  loader.value = loaderLabels[instance.loader] || instance.loader;
  updateDownloadHubTarget('MODRINTH', instance.name, `Minecraft ${instance.mcVersion} · ${loaderLabels[instance.loader] || instance.loader}`);
  $('#modLibraryStatus').textContent = `只显示兼容 ${instance.mcVersion} 与 ${loaderLabels[instance.loader] || instance.loader} 的可安装项目；前置依赖会自动解析。`;
  return true;
}

function renderModLibrary() {
  const grid = $('#modLibraryGrid');
  const instance = currentModLibraryInstance();
  const label = $('#modLibraryCategory')?.selectedOptions[0]?.textContent || '全部类别';
  $('#modCenterResultTitle').textContent = $('#modLibrarySearch').value.trim()
    ? `“${$('#modLibrarySearch').value.trim()}” 的搜索结果`
    : `${label} · 热门兼容模组`;
  $('#modCenterResultSummary').textContent = instance
    ? `${state.modLibrary.total.toLocaleString('zh-CN')} 个项目 · Minecraft ${instance.mcVersion} · ${loaderLabels[instance.loader] || instance.loader} · 来源 Modrinth`
    : '请选择一个可安装模组的实例。';
  if (!state.modLibrary.hits.length) {
    grid.innerHTML = '<div class="mod-library-empty"><strong>没有找到兼容模组</strong><p>尝试清空类别、换一个关键词，或确认目标实例的版本与加载器。</p></div>';
    return;
  }
  grid.innerHTML = state.modLibrary.hits.map((mod) => `
    <article class="mod-center-card">
      <div class="mod-center-card-head">
        <span class="mod-center-card-icon">${mod.iconUrl ? `<img src="${escapeHtml(mod.iconUrl)}" alt="" data-fallback-src="${escapeHtml(mod.iconUrl)}" loading="lazy" decoding="async">` : '<svg><use href="#i-box"/></svg>'}</span>
        <div class="mod-center-card-title"><strong title="${escapeHtml(mod.title)}">${escapeHtml(mod.title)}</strong><small>${escapeHtml(mod.author || 'Modrinth')} · ${formatCount(mod.downloads)} 次下载</small></div>
      </div>
      <p>${escapeHtml(mod.description || '暂无简介')}</p>
      <div class="mod-center-card-tags">${(mod.categories || []).filter((item) => !['fabric', 'forge', 'neoforge', 'quilt'].includes(item)).slice(0, 4).map((item) => `<span>${escapeHtml(modCategoryLabels[item] || item)}</span>`).join('')}</div>
      <div class="mod-center-card-versions"><span>兼容版本</span><strong>${escapeHtml((mod.versions || []).slice(0, 4).join(' · ') || (currentModLibraryInstance()?.mcVersion || '目标实例'))}</strong></div>
      <div class="mod-center-card-foot">
        <button class="btn ghost small" data-mod-center-detail="${escapeHtml(mod.id)}" data-mod-center-author="${escapeHtml(mod.author || 'Modrinth')}"><svg><use href="#i-info"/></svg>详情</button>
        <button class="btn primary small" data-mod-center-install="${escapeHtml(mod.id)}"><svg><use href="#i-download"/></svg>安装最新兼容版</button>
      </div>
    </article>
  `).join('');
}

async function loadModLibrary(reset = false, scrollList = false) {
  if (reset) state.modLibrary.offset = 0;
  if (!populateModLibraryInstances()) {
    renderPagination({ pagesId: 'modLibraryPages', rangeId: 'modLibraryRange', totalId: 'modLibraryTotal', prevId: 'modLibraryPrev', nextId: 'modLibraryNext', offset: 0, total: 0, loading: false, noun: '模组' });
    return;
  }
  const instance = currentModLibraryInstance();
  if (!instance) return;
  state.modLibrary.category = $('#modLibraryCategory').value;
  state.modLibrary.sort = $('#modLibrarySort').value;
  state.modLibrary.detail = null;
  state.modLibrary.plan = null;
  $('.mod-center-search-panel')?.classList.remove('hidden');
  $('#modCenterBrowse').classList.remove('hidden');
  $('#modCenterDetail').classList.add('hidden');
  state.modLibrary.loading = true;
  renderPagination({ pagesId: 'modLibraryPages', rangeId: 'modLibraryRange', totalId: 'modLibraryTotal', prevId: 'modLibraryPrev', nextId: 'modLibraryNext', offset: state.modLibrary.offset, total: state.modLibrary.total, loading: true, noun: '模组' });
  $('#modLibraryGrid').innerHTML = '<div class="mod-library-empty"><span class="mod-spinner"></span><strong style="margin-top:10px">正在读取 Modrinth</strong><p>按目标实例版本、加载器与类别筛选可安装内容</p></div>';
  try {
    const data = await window.aether.modrinth.searchMods({
      query: $('#modLibrarySearch').value.trim(),
      gameVersion: instance.mcVersion,
      loader: instance.loader,
      category: state.modLibrary.category,
      index: state.modLibrary.sort,
      offset: state.modLibrary.offset,
      limit: 12
    });
    state.modLibrary.hits = data.hits || [];
    state.modLibrary.total = Math.max(0, Number(data.total_hits) || 0);
    renderModLibrary();
    state.modLibrary.loading = false;
    renderPagination({ pagesId: 'modLibraryPages', rangeId: 'modLibraryRange', totalId: 'modLibraryTotal', prevId: 'modLibraryPrev', nextId: 'modLibraryNext', offset: state.modLibrary.offset, total: state.modLibrary.total, loading: false, noun: '模组' });
    if (scrollList) scrollToList('#modLibraryGrid');
  } catch (error) {
    state.modLibrary.loading = false;
    state.modLibrary.total = 0;
    $('#modLibraryGrid').innerHTML = `<div class="mod-library-empty"><strong>模组库连接失败</strong><p>${escapeHtml(error.message)}</p></div>`;
    renderPagination({ pagesId: 'modLibraryPages', rangeId: 'modLibraryRange', totalId: 'modLibraryTotal', prevId: 'modLibraryPrev', nextId: 'modLibraryNext', offset: 0, total: 0, loading: false, noun: '模组' });
  }
}

async function installModFromLibrary(button) {
  const instance = currentModLibraryInstance();
  if (!instance) return;
  button.disabled = true;
  try {
    const projectId = button.dataset.modCenterInstall || button.dataset.installLibraryMod;
    const result = await window.aether.modrinth.installMod({ instanceId: instance.id, projectId });
    finalizeDownloadTask(result.taskId, { title: '安装模组', detail: '模组与前置依赖安装完成' });
    const names = (result.installed || []).map((item) => item.name).filter(Boolean);
    showToast('模组安装完成', names.length > 1 ? `${names[0]} 及 ${names.length - 1} 个前置依赖` : (names[0] || '已加入实例'));
    button.innerHTML = '<svg><use href="#i-check"/></svg>已安装';
  } catch (error) {
    showToast('模组安装失败', error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function closeModCenterDetail(clear = true) {
  $('.mod-center-search-panel')?.classList.remove('hidden');
  $('#modCenterBrowse').classList.remove('hidden');
  $('#modCenterDetail').classList.add('hidden');
  if (clear) {
    state.modLibrary.detail = null;
    state.modLibrary.plan = null;
    state.modLibrary.selectedVersionId = null;
    state.modLibrary.installedVersionId = null;
  }
}

async function openModCenterDetail(projectId, author = 'Modrinth') {
  const instance = currentModLibraryInstance();
  if (!instance) return;
  $('.mod-center-search-panel')?.classList.add('hidden');
  $('#modCenterBrowse').classList.add('hidden');
  $('#modCenterDetail').classList.remove('hidden');
  $('#modCenterDetailContent').innerHTML = '<div class="mod-center-detail-loading"><span class="mod-spinner"></span><strong>正在读取项目详情</strong><p>加载兼容版本、文件信息与前置依赖...</p></div>';
  state.modLibrary.detailLoading = true;
  state.modLibrary.detailAuthor = author || 'Modrinth';
  state.modLibrary.plan = null;
  state.modLibrary.installedVersionId = null;
  $('.content')?.scrollTo({ top: 0, behavior: 'smooth' });
  try {
    const detail = await window.aether.modrinth.modDetails({
      projectId,
      gameVersion: instance.mcVersion,
      loader: instance.loader
    });
    state.modLibrary.detail = detail;
    state.modLibrary.selectedVersionId = detail.versions?.[0]?.id || detail.compatibleVersion?.id || null;
    state.modLibrary.detailLoading = false;
    renderModCenterDetail();
    if (state.modLibrary.selectedVersionId) await loadModCenterPlan(state.modLibrary.selectedVersionId);
  } catch (error) {
    state.modLibrary.detailLoading = false;
    $('#modCenterDetailContent').innerHTML = `<div class="mod-center-detail-error"><strong>项目详情读取失败</strong><p>${escapeHtml(error.message)}</p><button class="btn ghost small" data-mod-center-retry="${escapeHtml(projectId)}">重试</button></div>`;
  }
}

function renderModCenterDetail() {
  const detail = state.modLibrary.detail;
  if (!detail) return;
  const instance = currentModLibraryInstance();
  const versions = detail.versions || [];
  const selected = versions.find((version) => version.id === state.modLibrary.selectedVersionId) || null;
  const plan = state.modLibrary.plan;
  const gallery = detail.gallery || [];
  const featured = gallery.find((item) => item.featured) || gallery[0];
  const tags = [...new Set([
    ...(detail.loaders || []).map((item) => loaderLabels[item] || item),
    ...(detail.categories || []).map((item) => modCategoryLabels[item] || item)
  ])].slice(0, 9);
  const installed = state.modLibrary.installedVersionId && state.modLibrary.installedVersionId === selected?.id;
  const installDisabled = state.modLibrary.planLoading || !selected || Boolean(plan?.error) || installed;
  $('#modCenterDetailContent').innerHTML = `
    <div class="mod-center-detail-hero">
      <span class="mod-center-detail-icon">${detail.iconUrl ? `<img src="${escapeHtml(detail.iconUrl)}" alt="" decoding="async">` : '<svg><use href="#i-box"/></svg>'}</span>
      <div class="mod-center-detail-heading">
        <span class="eyebrow">MODRINTH PROJECT · ${escapeHtml(state.modLibrary.detailAuthor || 'Modrinth')}</span>
        <h2>${escapeHtml(detail.title)}</h2>
        <p>${escapeHtml(detail.description || '')}</p>
        <div class="mod-center-detail-tags">${tags.map((item) => `<span>${escapeHtml(item)}</span>`).join('')}</div>
      </div>
      <button class="btn ghost small" data-mod-center-open-url="${escapeHtml(detail.projectUrl || '')}"><svg><use href="#i-link"/></svg>打开 Modrinth</button>
    </div>
    <div class="mod-center-detail-layout">
      <div class="mod-center-detail-main">
        ${featured ? `<section class="panel mod-center-media-panel"><img src="${escapeHtml(featured.url)}" alt="${escapeHtml(featured.title || detail.title)}" data-fallback-src="${escapeHtml(detail.iconUrl || '')}" decoding="async"></section>` : ''}
        <section class="panel mod-center-description-panel">
          <div class="mod-center-section-head"><div><span class="eyebrow">ABOUT THIS MOD</span><h3>项目介绍</h3></div><div class="mod-center-detail-stats"><span><b>${formatCount(detail.downloads)}</b> 下载</span><span><b>${formatCount(detail.followers)}</b> 关注</span><span><b>${versions.length}</b> 个兼容版本</span></div></div>
          <div class="mod-center-description">${escapeHtml(previewToPlainText(detail.body) || '该项目暂无详细说明。')}</div>
        </section>
        <section class="panel mod-center-version-panel">
          <div class="mod-center-section-head"><div><span class="eyebrow">COMPATIBLE VERSIONS</span><h3>版本列表</h3></div><span>${versions.length} 个版本适用于 ${escapeHtml(instance?.mcVersion || '')} · ${escapeHtml(loaderLabels[instance?.loader] || '')}</span></div>
          <div class="mod-center-version-list">
            ${versions.map((version) => `<button class="${version.id === state.modLibrary.selectedVersionId ? 'selected' : ''} ${escapeHtml(version.versionType)}" data-mod-center-version="${escapeHtml(version.id)}">
              <span class="mod-center-version-radio"><i></i></span>
              <span class="mod-center-version-copy"><strong>${escapeHtml(version.name || version.versionNumber)}</strong><small>${escapeHtml(version.fileName || 'JAR')} · ${formatBytes(version.fileSize || 0)} · ${new Date(version.publishedAt).toLocaleDateString('zh-CN')}</small></span>
              <em>${version.versionType === 'release' ? '正式版' : version.versionType === 'beta' ? 'Beta' : 'Alpha'}</em>
            </button>`).join('') || '<div class="mod-library-empty"><strong>没有兼容版本</strong><p>目标实例的 Minecraft 版本或加载器不受支持。</p></div>'}
          </div>
        </section>
      </div>
      <aside class="mod-center-install-rail">
        <section class="panel mod-center-target-card">
          <span class="eyebrow">INSTALL TARGET</span>
          <div class="mod-center-target-instance"><span>${escapeHtml((loaderLabels[instance?.loader] || 'M').slice(0, 1).toUpperCase())}</span><div><strong>${escapeHtml(instance?.name || '未选择实例')}</strong><small>Minecraft ${escapeHtml(instance?.mcVersion || '')} · ${escapeHtml(loaderLabels[instance?.loader] || '')}</small></div></div>
          <div class="mod-center-selected-file"><span>所选文件</span><strong>${escapeHtml(selected?.fileName || '选择兼容版本')}</strong><small>${selected ? `${formatBytes(selected.fileSize || 0)} · ${selected.versionNumber || ''}` : '—'}</small></div>
        </section>
        <section class="panel mod-center-dependency-card">
          <div class="mod-center-section-head"><div><span class="eyebrow">DEPENDENCIES</span><h3>安装内容</h3></div>${plan && !plan.error ? `<span>${plan.items?.length || 1} 个文件 · ${formatBytes(plan.totalBytes || 0)}</span>` : ''}</div>
          <div class="mod-center-dependencies" id="modCenterDependencies">${renderModCenterDependencyPlan(plan)}</div>
        </section>
        <button class="btn primary wide mod-center-install-button" data-mod-center-install-selected ${installDisabled ? 'disabled' : ''}>${installed ? '<svg><use href="#i-check"/></svg>此版本已安装' : `<svg><use href="#i-download"/></svg>安装到 ${escapeHtml(instance?.name || '实例')}`}</button>
        <p class="mod-center-install-note"><svg><use href="#i-shield"/></svg>下载会校验发布方提供的 SHA-1，并自动处理必需前置依赖。</p>
      </aside>
    </div>`;
}

function renderModCenterDependencyPlan(plan) {
  if (state.modLibrary.planLoading) return '<div class="mod-center-dependency-loading"><span class="mod-spinner"></span><span>正在解析前置依赖</span></div>';
  if (plan?.error) return `<div class="mod-center-dependency-error"><strong>无法生成安装计划</strong><p>${escapeHtml(plan.error)}</p></div>`;
  if (!plan?.items?.length) return '<div class="mod-center-dependency-empty">选择版本后显示主模组与必需前置。</div>';
  return plan.items.map((item, index) => `<div class="mod-center-dependency-item ${index === 0 ? 'primary' : ''}">
    <span>${item.iconUrl ? `<img src="${escapeHtml(item.iconUrl)}" alt="" loading="lazy" decoding="async">` : '<svg><use href="#i-box"/></svg>'}</span>
    <div><strong>${escapeHtml(item.title)}</strong><small>${index === 0 ? '主模组' : '必需前置'} · ${escapeHtml(item.fileName || 'JAR')} · ${formatBytes(item.fileSize || 0)}</small></div>
    <em>${index === 0 ? 'MAIN' : 'REQ'}</em>
  </div>`).join('');
}

async function loadModCenterPlan(versionId) {
  const detail = state.modLibrary.detail;
  const instance = currentModLibraryInstance();
  if (!detail || !instance || !versionId) return;
  state.modLibrary.planLoading = true;
  state.modLibrary.plan = null;
  renderModCenterDetail();
  try {
    const plan = await window.aether.modrinth.modPlan({
      projectId: detail.id,
      gameVersion: instance.mcVersion,
      loader: instance.loader,
      versionId
    });
    if (state.modLibrary.detail?.id !== detail.id || state.modLibrary.selectedVersionId !== versionId) return;
    state.modLibrary.plan = plan;
  } catch (error) {
    if (state.modLibrary.detail?.id !== detail.id || state.modLibrary.selectedVersionId !== versionId) return;
    state.modLibrary.plan = { error: error.message, items: [] };
  } finally {
    if (state.modLibrary.detail?.id === detail.id && state.modLibrary.selectedVersionId === versionId) {
      state.modLibrary.planLoading = false;
      renderModCenterDetail();
    }
  }
}

function selectModCenterVersion(versionId) {
  if (!versionId || versionId === state.modLibrary.selectedVersionId) return;
  state.modLibrary.selectedVersionId = versionId;
  state.modLibrary.plan = null;
  loadModCenterPlan(versionId);
}

async function installModCenterVersion(button) {
  const detail = state.modLibrary.detail;
  const instance = currentModLibraryInstance();
  const versionId = state.modLibrary.selectedVersionId;
  if (!detail || !instance || !versionId) return;
  button.disabled = true;
  try {
    const result = await window.aether.modrinth.installMod({
      instanceId: instance.id,
      projectId: detail.id,
      versionId
    });
    finalizeDownloadTask(result.taskId, { title: detail.title || '安装模组', detail: '模组与前置依赖安装完成' });
    state.modLibrary.installedVersionId = versionId;
    const names = (result.installed || []).map((item) => item.name).filter(Boolean);
    showToast('模组安装完成', names.length > 1 ? `${names[0]} 及 ${names.length - 1} 个前置依赖` : (names[0] || detail.title));
    renderModCenterDetail();
    if (state.modManager.instanceId === instance.id) loadInstalledMods();
  } catch (error) {
    button.disabled = false;
    showToast('模组安装失败', error.message, 'error');
  }
}

function contentLibraryState(type) {
  return state.contentLibraries[contentLibraryConfig[type]?.type || 'resourcepack'];
}

function currentContentLibraryInstance(type) {
  const library = contentLibraryState(type);
  return state.instances.find((instance) => instance.id === library.instanceId) || null;
}

async function populateContentLibraryInstances(type) {
  const config = contentLibraryConfig[type];
  if (!config) return false;
  const library = contentLibraryState(type);
  const select = $(`#${config.prefix}Instance`);
  const manage = $(`#${config.prefix}Manage`);
  const status = $(`#${config.prefix}Status`);
  const grid = $(`#${config.prefix}Grid`);
  const gameVersion = $(`#${config.prefix}GameVersion`);
  if (!select || !status || !grid) return false;
  if (!state.instances.length) {
    select.innerHTML = '<option value="">没有可用实例</option>';
    select.disabled = true;
    if (manage) manage.disabled = true;
    gameVersion.value = '—';
    updateDownloadHubTarget('MODRINTH', '没有可用实例', '请先创建游戏实例');
    status.textContent = `请先创建一个游戏实例，再使用${config.label}中心。`;
    grid.innerHTML = `<div class="mod-library-empty"><strong>实例库还是空的</strong><p>${config.label}可以安装到任意 Minecraft 实例。</p></div>`;
    renderContentPagination(type, true);
    return false;
  }
  select.disabled = false;
  if (manage) manage.disabled = false;
  if (!state.instances.some((instance) => instance.id === library.instanceId)) library.instanceId = state.instances[0].id;
  select.innerHTML = state.instances.map((instance) => `<option value="${escapeHtml(instance.id)}">${escapeHtml(instance.name)} · ${escapeHtml(instance.mcVersion)} · ${escapeHtml(loaderLabels[instance.loader] || instance.loader)}</option>`).join('');
  select.value = library.instanceId;
  const instance = currentContentLibraryInstance(type);
  gameVersion.value = instance?.mcVersion || '—';
  updateDownloadHubTarget('MODRINTH', instance?.name || '选择实例', `Minecraft ${instance?.mcVersion || ''} · ${config.label}`);
  if (type === 'datapack' && instance) {
    const worldSelect = $('#datapackWorld');
    try {
      library.worlds = await window.aether.instances.listWorlds(instance.id);
    } catch {
      library.worlds = [];
    }
    if (!library.worlds.some((world) => world.folderName === library.worldFolder)) {
      library.worldFolder = library.worlds[0]?.folderName || '';
    }
    worldSelect.innerHTML = library.worlds.length
      ? library.worlds.map((world) => `<option value="${escapeHtml(world.folderName)}">${escapeHtml(world.name)}</option>`).join('')
      : '<option value="">没有可用世界</option>';
    worldSelect.value = library.worldFolder;
  }
  status.textContent = instance
    ? type === 'datapack'
      ? library.worldFolder
        ? `安装到 ${instance.name} 的世界“${library.worlds.find((world) => world.folderName === library.worldFolder)?.name || library.worldFolder}”`
        : `浏览兼容数据包；请先在 ${instance.name} 中创建世界后再安装。`
      : `安装到 ${instance.name} · Minecraft ${instance.mcVersion} · 目标目录 ${config.folder}/`
    : `请选择一个实例。`;
  return Boolean(instance);
}

function renderContentLibrary(type) {
  const config = contentLibraryConfig[type];
  const library = contentLibraryState(type);
  const grid = $(`#${config.prefix}Grid`);
  if (!grid) return;
  const instance = currentContentLibraryInstance(type);
  const label = $(`#${config.prefix}Category`).selectedOptions[0]?.textContent || '全部类别';
  $(`#${config.prefix}ResultTitle`).textContent = $(`#${config.prefix}Search`).value.trim()
    ? `“${$(`#${config.prefix}Search`).value.trim()}” 的搜索结果`
    : `${label} · 热门兼容${config.label}`;
  $(`#${config.prefix}ResultSummary`).textContent = instance
    ? `${library.total.toLocaleString('zh-CN')} 个项目 · Minecraft ${instance.mcVersion} · 来源 Modrinth`
    : '请选择目标实例。';
  if (!library.hits.length) {
    grid.innerHTML = `<div class="mod-library-empty"><strong>没有找到兼容${config.label}</strong><p>尝试更换关键词。列表只显示与所选实例 Minecraft 版本兼容的项目。</p></div>`;
    return;
  }
  grid.innerHTML = library.hits.map((item) => `
    <article class="mod-center-card">
      <div class="mod-center-card-head">
        <span class="mod-center-card-icon">${item.iconUrl ? `<img src="${escapeHtml(item.iconUrl)}" alt="" data-fallback-src="${escapeHtml(item.iconUrl)}" loading="lazy" decoding="async">` : `<svg><use href="#i-${config.icon}"/></svg>`}</span>
        <div class="mod-center-card-title"><strong title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</strong><small>${escapeHtml(item.author || 'Modrinth')} · ${formatCount(item.downloads)} 次下载</small></div>
      </div>
      <p>${escapeHtml(item.description || '')}</p>
      <div class="mod-center-card-tags">${(item.categories || []).slice(0, 4).map((tag) => `<span>${escapeHtml(modCategoryLabels[tag] || tag)}</span>`).join('')}</div>
      <div class="mod-center-card-versions"><span>兼容版本</span><strong>${escapeHtml((item.versions || []).slice(0, 4).join(' · ') || instance?.mcVersion || '目标实例')}</strong></div>
      <div class="mod-center-card-foot">
        <button class="btn ghost small" data-content-center-detail="${escapeHtml(item.id)}" data-content-type="${type}" data-content-author="${escapeHtml(item.author || 'Modrinth')}"><svg><use href="#i-info"/></svg>详情</button>
        <button class="btn primary small" data-content-center-install="${escapeHtml(item.id)}" data-content-type="${type}"><svg><use href="#i-download"/></svg>安装最新兼容版</button>
      </div>
    </article>
  `).join('');
}

function renderContentPagination(type, loading = false) {
  const config = contentLibraryConfig[type];
  const library = contentLibraryState(type);
  renderPagination({
    pagesId: `${config.prefix}Pages`,
    rangeId: `${config.prefix}Range`,
    totalId: `${config.prefix}Total`,
    prevId: `${config.prefix}Prev`,
    nextId: `${config.prefix}Next`,
    offset: library.offset,
    total: library.total,
    loading,
    noun: config.label
  });
}

async function loadContentLibrary(type, reset = false, scrollList = false) {
  const config = contentLibraryConfig[type];
  if (!config) return;
  const library = contentLibraryState(type);
  if (reset) library.offset = 0;
  if (!await populateContentLibraryInstances(type)) {
    renderContentPagination(type);
    return;
  }
  const instance = currentContentLibraryInstance(type);
  if (!instance) return;
  library.category = $(`#${config.prefix}Category`).value;
  library.sort = $(`#${config.prefix}Sort`).value;
  library.detail = null;
  $(`#${config.prefix}CenterBrowse`).classList.remove('hidden');
  $(`#${config.prefix}CenterDetail`).classList.add('hidden');
  library.loading = true;
  renderContentPagination(type, true);
  $(`#${config.prefix}Grid`).innerHTML = `<div class="mod-library-empty"><span class="mod-spinner"></span><strong style="margin-top:10px">正在读取 Modrinth ${config.label}</strong><p>按 Minecraft ${escapeHtml(instance.mcVersion)} 筛选兼容内容</p></div>`;
  try {
    const data = await window.aether.modrinth.searchContent({
      type,
      query: $(`#${config.prefix}Search`).value.trim(),
      gameVersion: instance.mcVersion,
      category: library.category,
      index: library.sort,
      offset: library.offset,
      limit: 12
    });
    library.hits = data.hits || [];
    library.total = Math.max(0, Number(data.total_hits) || 0);
    library.loading = false;
    renderContentLibrary(type);
    renderContentPagination(type);
    if (scrollList) scrollToList(`#${config.prefix}Grid`);
  } catch (error) {
    library.loading = false;
    library.total = 0;
    library.hits = [];
    $(`#${config.prefix}Grid`).innerHTML = `<div class="mod-library-empty"><strong>${config.label}中心连接失败</strong><p>${escapeHtml(error.message)}</p></div>`;
    renderContentPagination(type);
  }
}

async function installContentFromLibrary(button) {
  const type = contentLibraryConfig[button.dataset.contentType] ? button.dataset.contentType : 'resourcepack';
  const config = contentLibraryConfig[type];
  const instance = currentContentLibraryInstance(type);
  if (!instance) return;
  const library = contentLibraryState(type);
  if (type === 'datapack' && !library.worldFolder) {
    showToast('请选择目标世界', '请先在目标实例中创建世界', 'error');
    return;
  }
  button.disabled = true;
  try {
    const projectId = button.dataset.contentCenterInstall || button.dataset.installContent;
    const result = await window.aether.modrinth.installContent({
      instanceId: instance.id,
      projectId,
      type,
      worldFolder: type === 'datapack' ? library.worldFolder : ''
    });
    finalizeDownloadTask(result.taskId, { title: `${config.label}安装`, detail: `${config.label}安装完成` });
    showToast(`${config.label}安装完成`, `${result.fileName} · 已放入 ${result.folder}/`);
    button.innerHTML = '<svg><use href="#i-check"/></svg>已安装';
  } catch (error) {
    showToast(`${config.label}安装失败`, error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function closeContentCenterDetail(type) {
  const config = contentLibraryConfig[type];
  const library = contentLibraryState(type);
  const host = $(`#${config.prefix}Catalog`);
  host?.querySelector('.mod-center-search-panel')?.classList.remove('hidden');
  $(`#${config.prefix}CenterBrowse`).classList.remove('hidden');
  $(`#${config.prefix}CenterDetail`).classList.add('hidden');
  library.detail = null;
  library.selectedVersionId = null;
  library.installedVersionId = null;
}

async function openContentCenterDetail(type, projectId, author = 'Modrinth') {
  const config = contentLibraryConfig[type];
  const library = contentLibraryState(type);
  const instance = currentContentLibraryInstance(type);
  if (!config || !instance) return;
  const host = $(`#${config.prefix}Catalog`);
  host.querySelector('.mod-center-search-panel').classList.add('hidden');
  $(`#${config.prefix}CenterBrowse`).classList.add('hidden');
  $(`#${config.prefix}CenterDetail`).classList.remove('hidden');
  $(`#${config.prefix}CenterDetailContent`).innerHTML = `<div class="mod-center-detail-loading"><span class="mod-spinner"></span><strong>正在读取${config.label}详情</strong><p>加载兼容版本与文件信息...</p></div>`;
  $('.content')?.scrollTo({ top: 0, behavior: 'smooth' });
  try {
    const detail = await window.aether.modrinth.contentDetails({
      projectId,
      gameVersion: instance.mcVersion,
      type
    });
    detail.author = author || 'Modrinth';
    library.detail = detail;
    library.selectedVersionId = detail.versions?.[0]?.id || detail.compatibleVersion?.id || null;
    library.installedVersionId = null;
    renderContentCenterDetail(type);
  } catch (error) {
    $(`#${config.prefix}CenterDetailContent`).innerHTML = `<div class="mod-center-detail-error"><strong>${config.label}详情读取失败</strong><p>${escapeHtml(error.message)}</p><button class="btn ghost small" data-content-center-retry="${escapeHtml(projectId)}" data-content-type="${type}">重试</button></div>`;
  }
}

function renderContentCenterDetail(type) {
  const config = contentLibraryConfig[type];
  const library = contentLibraryState(type);
  const detail = library.detail;
  if (!detail) return;
  const instance = currentContentLibraryInstance(type);
  const selected = (detail.versions || []).find((version) => version.id === library.selectedVersionId) || null;
  const featured = (detail.gallery || []).find((item) => item.featured) || detail.gallery?.[0];
  const installed = library.installedVersionId && library.installedVersionId === selected?.id;
  const tags = (detail.categories || []).map((item) => modCategoryLabels[item] || item).slice(0, 9);
  const world = type === 'datapack'
    ? library.worlds.find((item) => item.folderName === library.worldFolder)
    : null;
  $(`#${config.prefix}CenterDetailContent`).innerHTML = `
    <div class="mod-center-detail-hero">
      <span class="mod-center-detail-icon">${detail.iconUrl ? `<img src="${escapeHtml(detail.iconUrl)}" alt="" decoding="async">` : `<svg><use href="#i-${config.icon}"/></svg>`}</span>
      <div class="mod-center-detail-heading"><span class="eyebrow">MODRINTH ${escapeHtml(config.label.toUpperCase())} · ${escapeHtml(detail.author || 'Modrinth')}</span><h2>${escapeHtml(detail.title)}</h2><p>${escapeHtml(detail.description || '')}</p><div class="mod-center-detail-tags">${tags.map((item) => `<span>${escapeHtml(item)}</span>`).join('')}</div></div>
      <button class="btn ghost small" data-content-center-open-url="${escapeHtml(detail.projectUrl || '')}"><svg><use href="#i-link"/></svg>打开 Modrinth</button>
    </div>
    <div class="mod-center-detail-layout">
      <div class="mod-center-detail-main">
        ${featured ? `<section class="panel mod-center-media-panel"><img src="${escapeHtml(featured.url)}" alt="${escapeHtml(featured.title || detail.title)}" data-fallback-src="${escapeHtml(detail.iconUrl || '')}" decoding="async"></section>` : ''}
        <section class="panel mod-center-description-panel"><div class="mod-center-section-head"><div><span class="eyebrow">ABOUT</span><h3>项目介绍</h3></div><div class="mod-center-detail-stats"><span><b>${formatCount(detail.downloads)}</b> 下载</span><span><b>${formatCount(detail.followers)}</b> 关注</span><span><b>${(detail.versions || []).length}</b> 个兼容版本</span></div></div><div class="mod-center-description">${escapeHtml(previewToPlainText(detail.body) || '该项目暂无详细说明。')}</div></section>
        <section class="panel mod-center-version-panel"><div class="mod-center-section-head"><div><span class="eyebrow">COMPATIBLE FILES</span><h3>版本列表</h3></div><span>${(detail.versions || []).length} 个文件适用于 ${escapeHtml(instance?.mcVersion || '')}</span></div><div class="mod-center-version-list">${(detail.versions || []).map((version) => `<button class="${version.id === library.selectedVersionId ? 'selected' : ''} ${escapeHtml(version.versionType)}" data-content-center-version="${escapeHtml(version.id)}" data-content-type="${type}"><span class="mod-center-version-radio"><i></i></span><span class="mod-center-version-copy"><strong>${escapeHtml(version.name || version.versionNumber)}</strong><small>${escapeHtml(version.fileName || 'ZIP')} · ${formatBytes(version.fileSize || 0)} · ${new Date(version.publishedAt).toLocaleDateString('zh-CN')}</small></span><em>${version.versionType === 'release' ? '正式版' : version.versionType === 'beta' ? 'Beta' : 'Alpha'}</em></button>`).join('') || `<div class="mod-library-empty"><strong>没有兼容文件</strong><p>目标实例版本不受支持。</p></div>`}</div></section>
      </div>
      <aside class="mod-center-install-rail">
        <section class="panel mod-center-target-card"><span class="eyebrow">INSTALL TARGET</span><div class="mod-center-target-instance"><span>${escapeHtml((loaderLabels[instance?.loader] || 'M').slice(0, 1).toUpperCase())}</span><div><strong>${escapeHtml(instance?.name || '')}</strong><small>Minecraft ${escapeHtml(instance?.mcVersion || '')} · ${escapeHtml(loaderLabels[instance?.loader] || '')}</small></div></div>${type === 'datapack' ? `<div class="mod-center-selected-file"><span>目标世界</span><strong>${escapeHtml(world?.name || '未选择世界')}</strong><small>saves/${escapeHtml(library.worldFolder || '—')}/datapacks</small></div>` : ''}<div class="mod-center-selected-file"><span>所选文件</span><strong>${escapeHtml(selected?.fileName || '选择兼容版本')}</strong><small>${selected ? `${formatBytes(selected.fileSize || 0)} · ${selected.versionNumber || ''}` : '—'}</small></div></section>
        <section class="panel mod-center-dependency-card"><div class="mod-center-section-head"><div><span class="eyebrow">INSTALL SUMMARY</span><h3>安装信息</h3></div></div><div class="mod-center-dependency-empty">${type === 'datapack' ? `将安装到世界“${escapeHtml(world?.name || '未选择')}”的 datapacks 目录。` : `文件将安装到 ${escapeHtml(config.folder)}/，不会修改存档或模组。`}<br>下载完成后会校验发布方提供的 SHA-1。</div></section>
        <button class="btn primary wide mod-center-install-button" data-content-center-install-selected data-content-type="${type}" ${installed || !selected || (type === 'datapack' && !library.worldFolder) ? 'disabled' : ''}>${installed ? '<svg><use href="#i-check"/></svg>此版本已安装' : `<svg><use href="#i-download"/></svg>安装到 ${escapeHtml(type === 'datapack' ? (world?.name || '世界') : (instance?.name || '实例'))}`}</button>
        <p class="mod-center-install-note"><svg><use href="#i-shield"/></svg>${escapeHtml(config.label)}使用 Modrinth 公开文件接口与哈希校验。</p>
      </aside>
    </div>`;
}

function selectContentCenterVersion(type, versionId) {
  const library = contentLibraryState(type);
  if (!versionId || library.selectedVersionId === versionId) return;
  library.selectedVersionId = versionId;
  renderContentCenterDetail(type);
}

async function installContentCenterVersion(button) {
  const type = button.dataset.contentType;
  const config = contentLibraryConfig[type];
  const library = contentLibraryState(type);
  const instance = currentContentLibraryInstance(type);
  const projectId = library.detail?.id;
  const versionId = library.selectedVersionId;
  if (!config || !instance || !projectId || !versionId) return;
  if (type === 'datapack' && !library.worldFolder) {
    showToast('请选择目标世界', '', 'error');
    return;
  }
  button.disabled = true;
  try {
    const result = await window.aether.modrinth.installContent({
      instanceId: instance.id,
      projectId,
      type,
      versionId,
      worldFolder: type === 'datapack' ? library.worldFolder : ''
    });
    finalizeDownloadTask(result.taskId, { title: `${config.label}安装`, detail: `${config.label}安装完成` });
    library.installedVersionId = versionId;
    showToast(`${config.label}安装完成`, `${result.fileName} · 已放入 ${result.folder}/`);
    renderContentCenterDetail(type);
  } catch (error) {
    button.disabled = false;
    showToast(`${config.label}安装失败`, error.message, 'error');
  }
}

async function openContentLibraryFolder(type) {
  const config = contentLibraryConfig[type];
  const instance = currentContentLibraryInstance(type);
  if (!config || !instance) {
    showToast('请选择实例', '', 'error');
    return;
  }
  const library = contentLibraryState(type);
  if (type === 'datapack' && !library.worldFolder) {
    showToast('请选择目标世界', '请先在该实例中创建世界', 'error');
    return;
  }
  try {
    const folder = type === 'datapack' && library.worldFolder
      ? `saves/${library.worldFolder}/datapacks`
      : config.folder;
    await window.aether.instances.openSubfolder(instance.id, folder);
  } catch (error) {
    showToast(`无法打开${config.label}目录`, error.message, 'error');
  }
}

function openSelectedModManager() {
  if (!populateModLibraryInstances()) return;
  openModManager(state.modLibrary.instanceId);
}

function updateDownloadHubTarget(source, title, detail, visible = true) {
  const target = $('#downloadHubTarget');
  if (!target) return;
  target.classList.toggle('hidden', !visible);
  if (!visible) return;
  const sourceNode = target.querySelector('span');
  if (sourceNode) sourceNode.textContent = source || 'MODRINTH';
  setTextIfChanged($('#downloadHubTargetTitle'), title || '');
  setTextIfChanged($('#downloadHubTargetDetail'), detail || '');
}

function switchDiscoverTab(tab) {
  const discoverHeaders = {
    versions: {
      icon: 'download',
      headline: '游戏版本',
      subtitle: '浏览完整 Minecraft 版本目录，校验运行环境后从外部镜像创建实例。'
    },
    modpacks: {
      icon: 'cube',
      headline: '整合包市场',
      subtitle: '按游戏版本、加载器与玩法筛选整合包，选择具体版本后准备完整实例。',
      target: ['整合包市场', '按所选条件筛选兼容项目']
    },
    mods: {
      icon: 'box',
      headline: '模组中心',
      subtitle: '按目标实例筛选真实可安装版本，查看前置依赖后再下载；来源与下载量直接来自 Modrinth。',
      target: ['选择目标实例', '版本与加载器将自动匹配']
    },
    resourcepacks: {
      icon: 'grid',
      headline: '资源包',
      subtitle: '按目标实例版本筛选兼容资源包，查看版本详情后直接安装到正确目录。',
      target: ['选择目标实例', '资源包兼容筛选']
    },
    shaders: {
      icon: 'bolt',
      headline: '光影',
      subtitle: '搜索兼容光影，检查具体文件版本与体积，再安装到目标实例。',
      target: ['选择目标实例', '光影兼容筛选']
    },
    datapacks: {
      icon: 'cube',
      headline: '数据包',
      subtitle: '按目标实例版本筛选数据包，并选择要应用到的本地世界。',
      target: ['选择目标实例', '数据包兼容筛选']
    }
  };
  const header = discoverHeaders[tab];
  if (header) {
    setTextIfChanged($('#discoverHeadline'), header.headline);
    setTextIfChanged($('#discoverSubtitle'), header.subtitle);
    $('#discoverHeroIconUse')?.setAttribute('href', `#i-${header.icon}`);
    if (header.target) updateDownloadHubTarget('MODRINTH', header.target[0], header.target[1]);
    else updateDownloadHubTarget('', '', '', false);
  }
  $$('.tabs button').forEach((button) => button.classList.toggle('active', button.dataset.tab === tab));
  $$('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tab}`));
  if (tab === 'modpacks' && !state.modpacks.length) loadModpacks(true);
  if (tab === 'mods') loadModLibrary(false);
  if (tab === 'resourcepacks') loadContentLibrary('resourcepack', false);
  if (tab === 'shaders') loadContentLibrary('shader', false);
  if (tab === 'datapacks') loadContentLibrary('datapack', false);
}
async function recoverImage(image) {
  if (!(image instanceof HTMLImageElement) || image.dataset.imageRecovery === 'done') return;
  const original = image.dataset.sourceUrl || image.src;
  const fallback = image.dataset.fallbackSrc || '';
  if (image.dataset.imageRecovery !== 'proxy') {
    image.dataset.imageRecovery = 'proxy';
    image.dataset.sourceUrl = original;
    try {
      const dataUrl = await window.aether.modrinth.image(original);
      if (dataUrl) {
        image.src = dataUrl;
        return;
      }
    } catch {}
  }
  if (fallback && image.src !== fallback && image.dataset.imageRecovery !== 'fallback') {
    image.dataset.imageRecovery = 'fallback';
    image.src = fallback;
    return;
  }
  image.dataset.imageRecovery = 'done';
  image.classList.add('image-broken');
  image.closest('.modpack-image,.mod-library-cover,.mod-thumb,.mod-preview-gallery-wrap,.mod-preview-icon,.mod-center-card-icon,.mod-center-detail-icon,.mod-center-media-panel,.mod-center-dependency-item')?.classList.add('image-load-failed');
}

document.addEventListener('error', (event) => {
  if (event.target instanceof HTMLImageElement) recoverImage(event.target);
}, true);

function scrollThumbnailIntoView(button) {
  const strip = button?.closest('.mod-preview-thumbs');
  if (!strip) return;
  const left = button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2;
  strip.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
}

function bindThumbnailWheel(strip) {
  strip.addEventListener('wheel', (event) => {
    if (strip.scrollWidth <= strip.clientWidth) return;
    const amount = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (!amount) return;
    event.preventDefault();
    strip.scrollLeft += amount * 1.15;
  }, { passive: false });
}

function bindEvents() {
  $$('.mod-preview-thumbs').forEach(bindThumbnailWheel);
  $$('.nav-item').forEach((item) => item.addEventListener('click', () => {
    if (item.dataset.page === 'tools' && $('#page-tools')?.classList.contains('active')) {
      switchToolsView('overview');
      return;
    }
    navigate(item.dataset.page);
  }));
  $('#calendarPrev').addEventListener('click', () => {
    state.calendarCursor = new Date(state.calendarCursor.getFullYear(), state.calendarCursor.getMonth() - 1, 1);
    state.selectedCalendarKey = null;
    renderPlayCalendar();
  });
  $('#calendarNext').addEventListener('click', () => {
    state.calendarCursor = new Date(state.calendarCursor.getFullYear(), state.calendarCursor.getMonth() + 1, 1);
    state.selectedCalendarKey = null;
    renderPlayCalendar();
  });
  $('#calendarDays').addEventListener('click', (event) => {
    const button = event.target.closest('[data-calendar-day]');
    if (!button) return;
    state.selectedCalendarKey = button.dataset.calendarDay;
    renderPlayCalendar();
  });
  $('#pinnedWorldList').addEventListener('click', async (event) => {
    const unpin = event.target.closest('[data-unpin-world]');
    if (unpin) {
      const [instanceId, folderName] = unpin.dataset.unpinWorld.split('|');
      await togglePinnedWorld(instanceId, folderName, false);
      return;
    }
    const card = event.target.closest('[data-open-pinned-world]');
    if (!card) return;
    state.worldInstanceId = card.dataset.openPinnedWorld;
    $('#seedQueryResult').classList.add('hidden');
    $('#seedQueryInput').value = '';
    openModal('worldsModal');
    await loadWorldList();
  });
  $('.window-controls')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-window]');
    if (!button) return;
    const action = button.dataset.window;
    if (action === 'minimize') window.aether.window.minimize();
    if (action === 'maximize') window.aether.window.toggleMaximize();
    if (action === 'close') window.aether.window.close();
  });
  $('#commandPaletteTrigger').addEventListener('click', () => openCommandPalette());
  $('#commandPaletteInput').addEventListener('input', (event) => {
    state.commandPalette.index = 0;
    renderCommandPalette(event.target.value);
  });
  $('#commandPaletteInput').addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      updateCommandPaletteSelection(state.commandPalette.index + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      updateCommandPaletteSelection(state.commandPalette.index - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      runCommandPaletteItem();
    }
  });
  $('#commandResults').addEventListener('click', (event) => {
    const item = event.target.closest('[data-command-index]');
    if (item) runCommandPaletteItem(Number(item.dataset.commandIndex));
  });

  document.addEventListener('click', async (event) => {
    if (!event.target.closest('[data-menu]') && !event.target.closest('.instance-menu')) {
      $$('.instance-menu').forEach((menu) => menu.classList.remove('open'));
    }
    const pageButton = event.target.closest('[data-page]');
    if (pageButton && !pageButton.classList.contains('nav-item')) navigate(pageButton.dataset.page);
    const jump = event.target.closest('[data-page-jump]');
    if (jump) {
      navigate(jump.dataset.pageJump);
      if (jump.dataset.tabJump) switchDiscoverTab(jump.dataset.tabJump);
    }
    if (event.target.closest('[data-open-create]')) openCreate();
    if (event.target.closest('[data-close-modal]')) closeModal(event.target.closest('.modal-backdrop'));
    if (event.target.classList.contains('modal-backdrop')) closeModal(event.target);
    const homeVersion = event.target.closest('[data-home-version]');
    if (homeVersion) {
      navigate('discover');
      switchDiscoverTab('versions');
      selectVersion(homeVersion.dataset.homeVersion);
    }
    const playButton = event.target.closest('[data-play]');
    if (playButton && !playButton.disabled) playInstance(playButton.dataset.play);
    const openFolderButton = event.target.closest('[data-open-instance]');
    if (openFolderButton) openInstanceFolder(openFolderButton.dataset.openInstance);
    const fabricFallback = event.target.closest('[data-fabric-fallback]');
    if (fabricFallback) installCompatibleFabric(fabricFallback.dataset.fabricFallback);
    const javaButton = event.target.closest('[data-java-instance]');
    if (javaButton) openJavaModal(javaButton.dataset.javaInstance);
    const detailButton = event.target.closest('[data-detail-instance]');
    if (detailButton) openInstanceDetail(detailButton.dataset.detailInstance);
    const manageMods = event.target.closest('[data-manage-mods]');
    if (manageMods) {
      const id = manageMods.dataset.manageMods === 'detail' ? state.detailInstanceId : manageMods.dataset.manageMods;
      if (id) {
        $$('.instance-menu').forEach((menu) => menu.classList.remove('open'));
        closeModal('instanceDetailModal');
        openModManager(id);
      }
    }
    const installLibraryMod = event.target.closest('[data-install-library-mod]');
    if (installLibraryMod) installModFromLibrary(installLibraryMod);
    const modCenterInstall = event.target.closest('[data-mod-center-install]');
    if (modCenterInstall) installModFromLibrary(modCenterInstall);
    const modCenterDetail = event.target.closest('[data-mod-center-detail]');
    if (modCenterDetail) openModCenterDetail(modCenterDetail.dataset.modCenterDetail, modCenterDetail.dataset.modCenterAuthor || 'Modrinth');
    const modCenterVersion = event.target.closest('[data-mod-center-version]');
    if (modCenterVersion) selectModCenterVersion(modCenterVersion.dataset.modCenterVersion);
    const modCenterInstallSelected = event.target.closest('[data-mod-center-install-selected]');
    if (modCenterInstallSelected) installModCenterVersion(modCenterInstallSelected);
    const modCenterOpen = event.target.closest('[data-mod-center-open-url]');
    if (modCenterOpen?.dataset.modCenterOpenUrl) {
      window.aether.system.openExternal(modCenterOpen.dataset.modCenterOpenUrl)
        .catch((error) => showToast('无法打开 Modrinth', error.message, 'error'));
    }
    const modCenterRetry = event.target.closest('[data-mod-center-retry]');
    if (modCenterRetry) openModCenterDetail(modCenterRetry.dataset.modCenterRetry, state.modLibrary.detailAuthor);
    const detailFolder = event.target.closest('[data-detail-folder]');
    if (detailFolder && state.detailInstanceId) {
      window.aether.instances.openSubfolder(state.detailInstanceId, detailFolder.dataset.detailFolder)
        .catch((error) => showToast('无法打开目录', error.message, 'error'));
    }
    const modTab = event.target.closest('[data-mod-tab]');
    if (modTab) switchModManagerTab(modTab.dataset.modTab);
    const toggleMod = event.target.closest('[data-toggle-mod]');
    if (toggleMod) toggleInstanceMod(toggleMod.dataset.toggleMod, toggleMod.dataset.modEnabled !== 'true', toggleMod);
    const deleteMod = event.target.closest('[data-delete-mod]');
    if (deleteMod) askDeleteMod(deleteMod.dataset.deleteMod);
    const updateMod = event.target.closest('[data-update-mod]');
    if (updateMod) updateModEntry(updateMod, updateMod.dataset.updateProject, updateMod.dataset.updateMod);
    const previewContent = event.target.closest('[data-preview-content]');
    if (previewContent) {
      openModPreview(
        previewContent.dataset.previewContent,
        previewContent.dataset.previewInstance || state.contentLibraries[previewContent.dataset.contentType]?.instanceId,
        previewContent.dataset.previewAuthor || '',
        previewContent.dataset.contentType
      );
    }
    const installContent = event.target.closest('[data-install-content]');
    if (installContent) installContentFromLibrary(installContent);
    const contentCenterInstall = event.target.closest('[data-content-center-install]');
    if (contentCenterInstall) installContentFromLibrary(contentCenterInstall);
    const contentCenterDetail = event.target.closest('[data-content-center-detail]');
    if (contentCenterDetail) openContentCenterDetail(
      contentCenterDetail.dataset.contentType,
      contentCenterDetail.dataset.contentCenterDetail,
      contentCenterDetail.dataset.contentAuthor || 'Modrinth'
    );
    const contentCenterVersion = event.target.closest('[data-content-center-version]');
    if (contentCenterVersion) selectContentCenterVersion(contentCenterVersion.dataset.contentType, contentCenterVersion.dataset.contentCenterVersion);
    const contentCenterInstallSelected = event.target.closest('[data-content-center-install-selected]');
    if (contentCenterInstallSelected) installContentCenterVersion(contentCenterInstallSelected);
    const contentCenterOpen = event.target.closest('[data-content-center-open-url]');
    if (contentCenterOpen?.dataset.contentCenterOpenUrl) {
      window.aether.system.openExternal(contentCenterOpen.dataset.contentCenterOpenUrl)
        .catch((error) => showToast('无法打开 Modrinth', error.message, 'error'));
    }
    const contentCenterRetry = event.target.closest('[data-content-center-retry]');
    if (contentCenterRetry) openContentCenterDetail(
      contentCenterRetry.dataset.contentType,
      contentCenterRetry.dataset.contentCenterRetry,
      contentLibraryState(contentCenterRetry.dataset.contentType).detail?.author || 'Modrinth'
    );
    const previewMod = event.target.closest('[data-preview-mod]');
    if (previewMod) {
      const instanceId = previewMod.dataset.previewInstance
        || (previewMod.closest('#modManagerModal') ? state.modManager.instanceId : state.modLibrary.instanceId);
      openModPreview(previewMod.dataset.previewMod, instanceId, previewMod.dataset.previewAuthor || '');
    }
    const modpackImage = event.target.closest('[data-modpack-image]');
    if (modpackImage) {
      $('#modpackGallery').src = modpackImage.dataset.modpackImage;
      $('#modpackGallery').alt = modpackImage.dataset.modpackImageTitle || '整合包预览图';
      $$('#modpackThumbs button').forEach((button) => button.classList.toggle('active', button === modpackImage));
    }
    const previewImage = event.target.closest('[data-preview-image]');
    if (previewImage) {
      $('#modPreviewGallery').src = previewImage.dataset.previewImage;
      $('#modPreviewGallery').alt = previewImage.dataset.previewImageTitle || '模组预览图';
      $$('#modPreviewThumbs button').forEach((button) => button.classList.toggle('active', button === previewImage));
    }
    const installMod = event.target.closest('[data-install-mod]');
    if (installMod) installModFromButton(installMod);
    const repairButton = event.target.closest('[data-repair]');
    if (repairButton) repairInstance(repairButton.dataset.repair);
    const deleteButton = event.target.closest('[data-delete-instance]');
    if (deleteButton) askDelete(deleteButton.dataset.deleteInstance);
    const menuButton = event.target.closest('[data-menu]');
    if (menuButton) {
      const id = menuButton.dataset.menu;
      $$('.instance-menu').forEach((menu) => menu.classList.toggle('open', menu.dataset.menuPanel === id && !menu.classList.contains('open')));
    }
    if (event.target.closest('#retryVersions') || event.target.closest('#retryVersionList')) loadVersions(true);
    if (event.target.closest('#retryModpacks')) loadModpacks(true);
    const modpackCard = event.target.closest('[data-modpack-index]');
    if (modpackCard) {
      openModpackCenterDetail(modpackCard.dataset.modpackIndex);
      return;
    }
    const modpackVersion = event.target.closest('[data-modpack-center-version]');
    if (modpackVersion) selectModpackCenterVersion(modpackVersion.dataset.modpackCenterVersion);
    const modpackInstall = event.target.closest('[data-modpack-center-install-selected]');
    if (modpackInstall) installModpackCenterVersion(modpackInstall);
    const modpackOpen = event.target.closest('[data-modpack-center-open-url]');
    if (modpackOpen?.dataset.modpackCenterOpenUrl) {
      window.aether.system.openExternal(modpackOpen.dataset.modpackCenterOpenUrl)
        .catch((error) => showToast('无法打开 Modrinth', error.message, 'error'));
    }
    const modpackRetry = event.target.closest('[data-modpack-center-retry]');
    if (modpackRetry) openModpackCenterDetail(modpackRetry.dataset.modpackCenterRetry);
  });

  $('#heroPlay').addEventListener('click', () => {
    const instance = state.instances.find((item) => item.id === state.lastPlayedId) || state.instances[0];
    if (instance) playInstance(instance.id);
    else openCreate();
  });
  $('#refreshVersions').addEventListener('click', () => loadVersions(true));
  $('#instanceSearch').addEventListener('input', renderInstances);
  $('#instanceFilter').addEventListener('change', renderInstances);
  $('#librarySort').addEventListener('change', renderInstances);

  $('#versionList').addEventListener('click', (event) => {
    const downloadButton = event.target.closest('[data-download-version]');
    if (downloadButton) {
      selectVersion(downloadButton.dataset.downloadVersion);
      openCreate({ versionId: downloadButton.dataset.downloadVersion, loader: 'vanilla' });
      return;
    }
    const row = event.target.closest('[data-version]');
    if (row) selectVersion(row.dataset.version);
  });
  $('#refreshVersionCatalog').addEventListener('click', () => loadVersions(true));
  $('#versionSearch').addEventListener('input', (event) => {
    state.versionQuery = event.target.value.trim();
    renderVersionList();
  });
  $('#versionTypeFilter').addEventListener('click', (event) => {
    const button = event.target.closest('[data-type]');
    if (!button) return;
    state.versionType = button.dataset.type;
    $$('#versionTypeFilter button').forEach((item) => item.classList.toggle('active', item === button));
    renderVersionList();
  });
  $('#versionInspector').addEventListener('click', async (event) => {
    const install = event.target.closest('[data-version-install]');
    if (install) {
      openCreate({ versionId: install.dataset.versionInstall, loader: install.dataset.installLoader });
      return;
    }
    const retry = event.target.closest('[data-retry-version-info]');
    if (retry) {
      await loadVersionInfo(retry.dataset.retryVersionInfo, true);
      return;
    }
    if (event.target.closest('[data-test-version-sources]')) {
      const button = event.target.closest('[data-test-version-sources]');
      button.disabled = true;
      button.textContent = '测速中...';
      try {
        const results = await window.aether.settings.testSources();
        const fastest = results.find((item) => item.ok);
        showToast('下载节点测试完成', fastest ? `${fastest.name} · ${fastest.latency} ms` : '所有节点当前均不可用', fastest ? 'info' : 'error');
        if (state.versionInfoId) {
          const info = state.versionInfoCache.get(state.versionInfoId);
          if (info) renderVersionInspector(info);
        }
      } catch (error) {
        showToast('节点测试失败', error.message, 'error');
        button.disabled = false;
        button.textContent = '测试节点';
      }
    }
  });
  $('#createVersionTypeTabs').addEventListener('click', (event) => {
    const button = event.target.closest('[data-create-version-type]');
    if (!button) return;
    switchCreateVersionType(button.dataset.createVersionType);
  });
  $('#modalInstanceName').addEventListener('input', updateCreateWorldPreview);
  $('#modalVersion').addEventListener('change', () => {
    const previousVersion = state.createModalVersion || '';
    const nextVersion = $('#modalVersion').value;
    if (state.createModProjects.length) {
      state.createModProjects = [];
      renderCreateModSelection();
      showToast('已清除模组选择', 'Minecraft 版本已更改');
    }
    syncCreateInstanceName(previousVersion, nextVersion);
    loadVersionInfo(nextVersion);
    loadLoaderVersions(nextVersion, $('#modalLoader').value, 'modal');
  });
  $('#modalLoader').addEventListener('change', () => {
    if (state.createModProjects.length) {
      state.createModProjects = [];
      renderCreateModSelection();
      showToast('已清除模组选择', '模组加载器已更改');
    }
    updateCreateModControls({ clearIncompatible: true });
    loadLoaderVersions($('#modalVersion').value, $('#modalLoader').value, 'modal');
  });
  $('#downloadWizardNext').addEventListener('click', () => {
    if (state.downloadWizardStep === 1 && !$('#modalVersion').value) {
      showToast('请选择 Minecraft 版本', '', 'error');
      return;
    }
    if (state.downloadWizardStep === 1 && !$('#modalInstanceName').value.trim()) {
      $('#modalInstanceName').value = `Minecraft ${$('#modalVersion').value}`;
    }
    if (state.downloadWizardStep === 1 && $('#modalLoader').value !== 'vanilla' && !$('#modalLoaderVersion').value) {
      showToast('加载器尚未就绪', '正在检查兼容版本，或该加载器不支持当前 Minecraft 版本', 'error');
      return;
    }
    if (state.downloadWizardStep === 2 && $('#modalCreate').disabled) {
      showToast('当前加载器不可用', '请返回上一步切换加载器或版本', 'error');
      return;
    }
    setDownloadWizardStep(state.downloadWizardStep + 1);
  });
  $('#downloadWizardBack').addEventListener('click', () => setDownloadWizardStep(state.downloadWizardStep - 1));
  $('#openCreateModLibrary').addEventListener('click', openCreateModLibrary);
  $('#createModSelection').addEventListener('click', (event) => {
    const remove = event.target.closest('[data-remove-create-mod]');
    if (remove) {
      state.createModProjects = state.createModProjects.filter((project) => project.id !== remove.dataset.removeCreateMod);
      renderCreateModSelection();
      renderCreateModLibrary();
      return;
    }
    if (event.target.closest('#clearCreateMods')) {
      state.createModProjects = [];
      renderCreateModSelection();
      renderCreateModLibrary();
    }
  });
  $('#createModLibrarySearchButton').addEventListener('click', searchCreateModLibrary);
  $('#createModLibrarySearch').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      searchCreateModLibrary();
    }
  });
  $('#createModLibraryResults').addEventListener('click', (event) => {
    const button = event.target.closest('[data-toggle-create-mod]');
    if (button) toggleCreateModProject(button.dataset.toggleCreateMod);
  });
  $('#confirmCreateModSelection').addEventListener('click', () => {
    closeModal('createModLibraryModal');
    renderCreateModSelection();
  });
  $('#modalCreate').addEventListener('click', () => {
    const button = $('#modalCreate');
    button.disabled = true;
    createInstance({
      name: $('#modalInstanceName').value,
      mcVersion: $('#modalVersion').value,
      loader: $('#modalLoader').value,
      loaderVersion: $('#modalLoaderVersion').value.trim() || null,
      javaPath: $('#modalJava').value || null,
      memory: Number($('#modalMemory').value),
      source: $('#modalSource').value,
      color: palette[state.instances.length % palette.length],
      modProjects: state.createModProjects
    }, { modal: true });
    button.disabled = false;
  });

  $$('.tabs button').forEach((button) => button.addEventListener('click', () => switchDiscoverTab(button.dataset.tab)));
  $('#modpackSearch').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') loadModpacks(true);
  });
  $('#modpackSearchButton').addEventListener('click', () => loadModpacks(true));
  $('#modpackGameVersion').addEventListener('change', () => loadModpacks(true));
  $('#modpackLoader').addEventListener('change', () => loadModpacks(true));
  $('#modpackCategory').addEventListener('change', () => loadModpacks(true));
  $('#modpackSort').addEventListener('change', () => loadModpacks(true));
  $('#modpackReset').addEventListener('click', () => {
    $('#modpackSearch').value = '';
    $('#modpackGameVersion').value = '';
    $('#modpackLoader').value = '';
    $('#modpackCategory').value = '';
    $('#modpackSort').value = 'downloads';
    loadModpacks(true);
  });
  $('#modpackVersionSelect').addEventListener('change', updateModpackVersionSelection);
  $('#modpackCenterBack').addEventListener('click', closeModpackCenterDetail);
  $('#modpackPrev').addEventListener('click', () => { state.modpackOffset = Math.max(0, state.modpackOffset - 12); loadModpacks(false, true); });
  $('#modpackNext').addEventListener('click', () => { state.modpackOffset += 12; loadModpacks(false, true); });
  $('#modpackPages').addEventListener('click', (event) => {
    const button = event.target.closest('[data-page-target]');
    if (!button || button.disabled) return;
    state.modpackOffset = (Number(button.dataset.pageTarget) - 1) * 12;
    loadModpacks(false, true);
  });
  $('#installModpack').addEventListener('click', installModpack);
}
function bindSettingsEvents() {
  $('#themeOptions').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-theme]');
    if (!button) return;
    applyTheme(button.dataset.theme);
    await saveSettings({ themeColor: button.dataset.theme });
    showToast('主题已切换', button.querySelector('strong')?.textContent || button.dataset.theme);
  });
  $('#sourceOptions').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-source]');
    if (!button) return;
    const source = button.dataset.source;
    if (source === 'custom' && !state.settings.customMirror) {
      $('#customMirrorWrap').classList.remove('hidden');
      $('#customMirror').value = 'https://bmclapi2.bangbang93.com';
      await saveSettings({ downloadSource: source, customMirror: $('#customMirror').value });
      $('#customMirror').focus();
      return;
    }
    await saveSettings({ downloadSource: source });
  });
  $('#customMirror').addEventListener('change', (event) => saveSettings({ customMirror: event.target.value.trim() }));
  $('#settingPlayerName').addEventListener('change', (event) => saveSettings({ playerName: event.target.value.trim() || 'Steve' }));
  $('#settingJavaPath').addEventListener('change', (event) => saveSettings({ javaPath: event.target.value.trim() }));
  $('#settingGameDir').addEventListener('change', async (event) => {
    await saveSettings({ gameDirectory: event.target.value.trim() });
    await refreshInstances();
  });
  $('#settingMemory').addEventListener('input', (event) => { $('#memoryValue').textContent = `${event.target.value} MB`; });
  $('#settingMemory').addEventListener('change', (event) => saveSettings({ maxMemory: Number(event.target.value) }));
  $('#settingConcurrency').addEventListener('input', (event) => { $('#concurrencyValue').textContent = event.target.value; });
  $('#settingConcurrency').addEventListener('change', (event) => saveSettings({ concurrency: Number(event.target.value) }));
  $('#closeOnLaunch').addEventListener('click', () => saveSettings({ closeOnLaunch: !state.settings.closeOnLaunch }));
  $('#optimizeMemoryBeforeLaunch').addEventListener('click', () => saveSettings({ optimizeMemoryBeforeLaunch: !state.settings.optimizeMemoryBeforeLaunch }));
  $$('[data-pick]').forEach((button) => button.addEventListener('click', async () => {
    try {
      const selected = await window.aether.settings.pickDirectory(button.dataset.pick);
      if (!selected) return;
      if (button.dataset.pick === 'java') {
        $('#settingJavaPath').value = selected;
        await saveSettings({ javaPath: selected });
      } else {
        $('#settingGameDir').value = selected;
        await saveSettings({ gameDirectory: selected });
        await refreshInstances();
      }
    } catch (error) {
      showToast('选择路径失败', error.message, 'error');
    }
  }));
  $('#testSources').addEventListener('click', async () => {
    const button = $('#testSources');
    const result = $('#sourceTestResult');
    button.disabled = true;
    result.classList.remove('hidden');
    result.innerHTML = '<span class="source-result">正在测试连接...</span>';
    try {
      const items = await window.aether.settings.testSources();
      result.innerHTML = items.map((item) => {
        const measurements = (item.measurements || []).map((entry) => {
          const category = entry.category === 'assets' ? '资源' : '版本';
          return `${category} ${(Number(entry.speed || 0) / 1024 / 1024).toFixed(2)} MB/s`;
        }).join(' · ');
        const summary = item.ok
          ? `${item.latency} ms${measurements ? ` · ${measurements}` : ''}`
          : '不可用';
        return `<span class="source-result ${item.ok ? 'ok' : 'fail'}" title="${escapeHtml(item.error || item.url || '')}">${escapeHtml(item.name)} · ${summary}</span>`;
      }).join('');
      const best = items.find((item) => item.ok);
      if (best) showToast('下载源测试完成', '自动模式已按版本本体和资源类型重新排序');
    } catch (error) {
      result.innerHTML = `<span class="source-result fail">${escapeHtml(error.message)}</span>`;
    } finally {
      button.disabled = false;
    }
  });
  $('#detectJava').addEventListener('click', async () => {
    const result = await window.aether.settings.detectJava();
    if (result.ok) {
      $('#settingJavaPath').value = result.path;
      await saveSettings({ javaPath: result.path === 'java' ? '' : result.path });
      showToast('Java 可用', result.path);
    } else {
      showToast('未找到 Java', result.error, 'error');
    }
  });
  $('#openRoot').addEventListener('click', async () => {
    try { await window.aether.system.openPath(await window.aether.system.gameRoot()); }
    catch (error) { showToast('无法打开目录', error.message, 'error'); }
  });
  $('#openGameFolder').addEventListener('click', async () => {
    try { await window.aether.system.openPath(await window.aether.system.gameRoot()); }
    catch (error) { showToast('无法打开目录', error.message, 'error'); }
  });
}

function bindMultiplayerEvents() {
  $('#openTerracottaGuide').addEventListener('click', () => openModal('terracottaGuideModal'));
  $('.multiplayer-tabs').addEventListener('click', (event) => {
    const button = event.target.closest('[data-multiplayer-tab]');
    if (!button) return;
    state.multiplayer.tab = button.dataset.multiplayerTab;
    renderMultiplayer();
    if (state.multiplayer.tab === 'rooms') refreshMultiplayer({ polling: true });
  });

  $('#multiplayerRoomBody').addEventListener('click', async (event) => {
    const copyRoom = event.target.closest('[data-copy-room]');
    if (copyRoom) {
      try {
        await navigator.clipboard.writeText(copyRoom.dataset.copyRoom);
        showToast('房间邀请码已复制', copyRoom.dataset.copyRoom);
      } catch {
        showToast('复制失败', '请手动选择房间邀请码', 'error');
      }
      return;
    }
    const copyServer = event.target.closest('[data-copy-server]');
    if (copyServer) {
      try {
        await navigator.clipboard.writeText(copyServer.dataset.copyServer);
        showToast('直连地址已复制', copyServer.dataset.copyServer);
      } catch {
        showToast('复制失败', '请手动选择直连地址', 'error');
      }
      return;
    }
    const button = event.target.closest('[data-room-action]');
    if (!button || button.disabled || state.multiplayer.busy) return;
    const action = button.dataset.roomAction;
    if (action === 'tutorial') {
      openModal('terracottaGuideModal');
      return;
    }
    if (action === 'start') {
      startTerracotta();
      return;
    }
    if (action === 'open-ui') {
      try {
        await window.aether.multiplayer.openUi();
      } catch (error) {
        showToast('无法打开陶瓦控制台', error.message, 'error');
      }
      return;
    }
    const player = ($('#multiplayerPlayerNameHost') || $('#multiplayerPlayerNameGuest'))?.value.trim()
      || state.multiplayer.playerName;
    const joinCode = $('#multiplayerJoinCode')?.value.trim() || '';
    state.multiplayer.busy = true;
    state.multiplayer.error = '';
    renderMultiplayer();
    try {
      if (action === 'create') {
        state.multiplayer.roomState = await window.aether.multiplayer.createRoom({ player });
        showToast('正在创建房间', '请保持 Minecraft 世界处于局域网开放状态');
      } else if (action === 'join') {
        if (!joinCode) throw new Error('请输入房间邀请码');
        state.multiplayer.roomState = await window.aether.multiplayer.joinRoom({ room: joinCode, player });
        showToast('正在加入房间', joinCode);
      } else if (action === 'reset') {
        state.multiplayer.roomState = await window.aether.multiplayer.reset();
      } else if (action === 'stop') {
        state.multiplayer.service = await window.aether.multiplayer.stop();
        state.multiplayer.roomState = null;
        showToast('陶瓦联机已停止');
      }
      state.multiplayer.playerName = player;
    } catch (error) {
      state.multiplayer.error = error.message;
      showToast('联机操作失败', error.message, 'error');
    } finally {
      state.multiplayer.busy = false;
      renderMultiplayer();
      refreshMultiplayer({ polling: true });
    }
  });

  $('#multiplayerRoomBody').addEventListener('change', async (event) => {
    if (event.target.id === 'multiplayerPlayerNameHost' || event.target.id === 'multiplayerPlayerNameGuest') {
      state.multiplayer.playerName = event.target.value.trim() || state.settings.playerName || 'Steve';
    }
  });

  $('#multiplayerServerInstance').addEventListener('change', (event) => {
    state.multiplayer.serverInstanceId = event.target.value;
    state.multiplayer.savedServers.loaded = false;
    state.multiplayer.savedServers.error = '';
    loadSavedServers(event.target.value);
  });
  $('#multiplayerServerAddress').addEventListener('change', (event) => {
    saveSettings({ multiplayerServerAddress: event.target.value.trim() });
  });
  $('#multiplayerLaunchServer').addEventListener('click', async () => {
    const button = $('#multiplayerLaunchServer');
    const instanceId = $('#multiplayerServerInstance').value;
    const address = $('#multiplayerServerAddress').value.trim();
    if (!instanceId) {
      showToast('请选择实例', '', 'error');
      return;
    }
    if (!address) {
      showToast('请输入服务器地址', '', 'error');
      return;
    }
    button.disabled = true;
    try {
      await saveSettings({ multiplayerServerAddress: address });
      await window.aether.multiplayer.launchServer(instanceId, address);
      state.running.add(instanceId);
      renderAllInstances();
      showToast('正在启动并连接服务器', address);
    } catch (error) {
      showToast('无法连接服务器', error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
  $('#multiplayerOpenServersFolder').addEventListener('click', async () => {
    const instanceId = $('#multiplayerServerInstance').value;
    if (!instanceId) {
      showToast('请选择实例', '', 'error');
      return;
    }
    try {
      await window.aether.instances.openFolder(instanceId);
    } catch (error) {
      showToast('无法打开实例目录', error.message, 'error');
    }
  });
  $('#openInstanceServersFolder').addEventListener('click', async () => {
    const instanceId = $('#multiplayerServerInstance').value;
    if (!instanceId) {
      showToast('请选择实例', '', 'error');
      return;
    }
    try {
      await window.aether.instances.openFolder(instanceId);
    } catch (error) {
      showToast('无法打开实例目录', error.message, 'error');
    }
  });
  $('#savedServerForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const instanceId = $('#multiplayerServerInstance').value;
    const name = $('#savedServerName').value.trim();
    const address = $('#savedServerAddress').value.trim();
    const button = $('#savedServerForm button[type="submit"]');
    if (!instanceId) {
      showToast('请选择实例', '', 'error');
      return;
    }
    if (!address) {
      showToast('请输入服务器地址', '', 'error');
      $('#savedServerAddress').focus();
      return;
    }
    button.disabled = true;
    try {
      const items = await window.aether.instances.saveServer(instanceId, { name, address });
      state.multiplayer.savedServers = { instanceId, items, loading: false, error: '', loaded: true };
      state.multiplayer.serverInstanceId = instanceId;
      $('#savedServerName').value = '';
      $('#savedServerAddress').value = '';
      renderSavedServers();
      showToast('服务器已保存', `${name || address} · ${address}`);
    } catch (error) {
      showToast('无法保存服务器', error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
  $('#savedServerList').addEventListener('click', (event) => {
    const button = event.target.closest('[data-saved-server-action]');
    if (!button || button.disabled) return;
    runSavedServerAction(button);
  });

  window.aether.multiplayer.onStatus((payload) => {
    if (!payload) return;
    if (payload.phase === 'downloading') {
      const percent = payload.total ? ` ${Math.min(100, Math.round(payload.bytes / payload.total * 100))}%` : '';
      state.multiplayer.notice = `正在下载陶瓦联机${percent}`;
      const note = $('.terracotta-install-note');
      if (note) note.textContent = state.multiplayer.notice;
    } else if (payload.message) {
      state.multiplayer.notice = payload.message;
    }
  });
}

function taskPercent(task) {
  if (task?.status === 'success') return 100;
  return Math.max(0, Math.min(100, Number(task?.progress) || 0));
}

function taskSizeLabel(task) {
  const bytes = Math.max(0, Number(task?.bytes) || 0);
  const total = Math.max(0, Number(task?.totalBytes) || 0);
  return total > 0 ? `${formatBytes(bytes)} / ${formatBytes(total)}` : `${formatBytes(bytes)} / 计算中`;
}

function taskStatusLabel(task) {
  return task.status === 'success'
    ? '已完成'
    : task.status === 'error'
      ? '失败'
      : task.status === 'cancelled'
        ? '已取消'
        : task.status === 'paused'
          ? '已暂停'
          : task.status === 'cancelling'
            ? '取消中'
            : '执行中';
}

function setTextIfChanged(element, value) {
  if (!element) return false;
  const next = String(value ?? '');
  if (element.textContent === next) return false;
  element.textContent = next;
  return true;
}

function setWidthIfChanged(element, progress) {
  if (!element) return false;
  const next = `${Math.max(0, Math.min(100, Number(progress) || 0))}%`;
  if (element.style.width === next) return false;
  element.style.width = next;
  return true;
}

function isModalOpen(id) {
  return Boolean($('#' + id)?.classList.contains('open'));
}

async function toggleTaskPause(taskId) {
  const task = state.tasks.get(taskId);
  if (!task) return;
  try {
    const snapshot = task.status === 'paused'
      ? await window.aether.tasks.resume(taskId)
      : await window.aether.tasks.pause(taskId);
    if (snapshot) mergeTaskSnapshot(snapshot);
    renderDownloadQueue();
    renderTaskDock();
    if (state.downloadDetailId === taskId) renderDownloadDetail();
    showToast(task.status === 'paused' ? '下载已继续' : '下载已暂停', '断点文件已保留');
  } catch (error) {
    showToast('无法切换下载状态', error.message, 'error');
  }
}

function confirmCancelTask(taskId) {
  const task = state.tasks.get(taskId);
  if (!task) return;
  showConfirm({
    title: '取消这个下载任务？',
    text: `“${task.title || '下载任务'}”将停止网络连接，未完成的实例目录会被清理。已经完成的实例和存档不受影响。`,
    label: '取消下载',
    action: async () => {
      const snapshot = await window.aether.tasks.cancel(taskId);
      if (snapshot) mergeTaskSnapshot(snapshot);
      renderDownloadQueue();
      renderTaskDock();
      showToast('正在取消下载', task.title || taskId);
    }
  });
}

function mergeTaskSnapshot(task) {
  if (!task?.id) return false;
  const existing = state.tasks.get(task.id);
  const incomingRevision = Number(task.revision) || 0;
  const existingRevision = Number(existing?.revision) || 0;
  if (existing && incomingRevision < existingRevision) return false;
  if (existing && ['success', 'error', 'cancelled'].includes(existing.status) && !['success', 'error', 'cancelled'].includes(task.status)) return false;
  if (!existing && ['running', 'paused', 'cancelling'].includes(task.status)) state.taskDockDismissed = false;
  state.tasks.set(task.id, { ...existing, ...task });
  if (['success', 'error', 'cancelled'].includes(task.status)) state.terminalTaskIds.add(task.id);
  recordDownloadHistory(state.tasks.get(task.id));
  return true;
}

function aggregateTaskState(tasks = [...state.tasks.values()]) {
  const running = tasks.filter((task) => task.status === 'running').sort((a, b) => (b.updatedAt || b.startedAt || 0) - (a.updatedAt || a.startedAt || 0));
  if (running.length) {
    const active = running.find((task) => task.id === state.activeTaskId) || running[0];
    const totalBytes = running.reduce((sum, task) => sum + (Number(task.totalBytes) || 0), 0);
    const bytes = running.reduce((sum, task) => sum + (Number(task.bytes) || 0), 0);
    const speed = running.reduce((sum, task) => sum + (Number(task.speed) || 0), 0);
    const progress = totalBytes > 0
      ? Math.min(99, Math.max(1, bytes / totalBytes * 100))
      : running.reduce((sum, task) => sum + taskPercent(task), 0) / running.length;
    return {
      ...active,
      id: 'aggregate-running',
      targetTaskId: active.id,
      title: running.length === 1 ? active.title : `${running.length} 个任务正在下载`,
      stage: active.currentFile || active.stage || '准备中',
      detail: `${running.length} 个任务${totalBytes ? ` · ${formatBytes(bytes)} / ${formatBytes(totalBytes)}` : ''}`,
      progress,
      speed,
      status: 'running',
      runningCount: running.length,
      totalBytes,
      bytes
    };
  }
  const paused = tasks
    .filter((task) => ['paused', 'cancelling'].includes(task.status))
    .sort((a, b) => (b.updatedAt || b.startedAt || 0) - (a.updatedAt || a.startedAt || 0));
  if (paused.length) {
    const active = paused[0];
    return {
      ...active,
      id: 'aggregate-paused',
      targetTaskId: active.id,
      title: paused.length === 1 ? active.title : `${paused.length} 个任务已暂停`,
      stage: active.status === 'cancelling' ? '正在取消' : '已暂停',
      detail: paused.length === 1 ? active.detail : '断点文件已保留，可继续下载',
      speed: 0,
      status: active.status === 'cancelling' ? 'cancelling' : 'paused',
      runningCount: 0
    };
  }
  const latest = tasks
    .filter((task) => ['success', 'error', 'cancelled'].includes(task.status))
    .sort((a, b) => (b.updatedAt || b.finishedAt || 0) - (a.updatedAt || a.finishedAt || 0))[0];
  return latest ? { ...latest, runningCount: 0 } : null;
}

function collectDownloadTasks() {
  return [...state.tasks.values()]
    .filter((task) => Boolean(task?.id))
    .sort((a, b) => {
      const weight = (status) => status === 'running' ? 3 : ['paused', 'cancelling'].includes(status) ? 2 : 1;
      return weight(b.status) - weight(a.status) || (b.startedAt || 0) - (a.startedAt || 0);
    });
}

function updateDownloadOverview(allTasks) {
  const running = allTasks.filter((task) => task.status === 'running');
  const aggregate = aggregateTaskState(allTasks);
  const progress = aggregate ? taskPercent(aggregate) : 0;
  const speed = running.reduce((sum, task) => sum + (Number(task.speed) || 0), 0);
  const bytes = (running.length ? running : aggregate ? [aggregate] : []).reduce((sum, task) => sum + (Number(task.bytes) || 0), 0);
  const total = (running.length ? running : aggregate ? [aggregate] : []).reduce((sum, task) => sum + (Number(task.totalBytes) || 0), 0);
  if (!$('#downloadOverviewPercent')) return;
  setTextIfChanged($('#downloadOverviewPercent'), aggregate?.status === 'error' ? '失败' : `${Math.round(progress)}%`);
  setWidthIfChanged($('#downloadOverviewBar'), progress);
  $('#downloadOverviewBar').classList.toggle('error', aggregate?.status === 'error');
  setTextIfChanged($('#downloadOverviewState'), running.length ? `${running.length} 个正在执行` : aggregate?.status === 'success' ? '最近任务已完成' : aggregate?.status === 'error' ? '最近任务失败' : '暂无任务');
  setTextIfChanged($('#downloadOverviewSpeed'), speed > 1024 ? `${formatBytes(speed)}/s` : '—');
  setTextIfChanged($('#downloadOverviewBytes'), total > 0 ? `${formatBytes(bytes)} / ${formatBytes(total)}` : `${formatBytes(bytes)} / 计算中`);
}

function renderDownloadChrome(allTasks) {
  const running = allTasks.filter((task) => task.status === 'running').length;
  const paused = allTasks.filter((task) => ['paused', 'cancelling'].includes(task.status)).length;
  const finished = allTasks.filter((task) => ['success', 'error', 'cancelled'].includes(task.status)).length;
  updateDownloadOverview(allTasks);
  setTextIfChanged($('#downloadEntryCount'), allTasks.length);
  $('#openDownloadManager').classList.toggle('has-active', running > 0);
  setTextIfChanged($('#downloadManagerSummary'), running
    ? `${running} 个任务正在执行${paused ? ` · ${paused} 个已暂停` : ''}${finished ? ` · ${finished} 个已结束` : ' · 支持同时处理多个任务'}`
    : paused
      ? `${paused} 个任务已暂停 · 可继续或取消`
      : allTasks.length ? `${finished} 个后台任务已结束` : '实例、修复、模组、整合包、Java 与下载任务都会显示在这里。');
  $('#clearFinishedDownloadsManager').disabled = !finished;
  return { running, paused, finished };
}

function taskQueueStructureKey(tasks) {
  return `${state.downloadQueueFilter}|${tasks.map((task) => (
    `${task.id}:${task.status || 'running'}:${state.expandedDownloadTasks.has(task.id) ? '1' : '0'}`
  )).join('|')}`;
}

function taskQueueItemTemplate(task) {
  const progress = taskPercent(task);
  const expanded = state.expandedDownloadTasks.has(task.id);
  const speed = task.status === 'running' && task.speed > 1024 ? `${formatBytes(task.speed)}/s` : '';
  const source = task.currentSourceLabel || task.sourceLabel || '';
  return `<article class="task-v3-item ${escapeHtml(task.status || 'running')} ${expanded ? 'expanded' : ''}" data-task-id="${escapeHtml(task.id)}">
    <button class="task-v3-main" data-download-toggle="${escapeHtml(task.id)}" type="button">
      <span class="task-v3-dot"></span>
      <span class="task-v3-copy"><strong data-task-field="title">${escapeHtml(task.title || 'Minecraft 下载')}</strong><small data-task-field="stage">${escapeHtml(task.stage || '准备中')}</small></span>
      <span class="task-v3-status"><span data-task-field="status">${taskStatusLabel(task)} · ${Math.round(progress)}%</span><i></i></span>
    </button>
    <div class="task-v3-progress"><i data-task-field="progress" style="width:${progress}%"></i></div>
    <div class="task-v3-transfer"><span data-task-field="transfer">${escapeHtml(task.currentFile || task.detail || '等待文件信息')}</span><em data-task-field="transfer-meta">${escapeHtml(taskSizeLabel(task))}${speed ? ` · ${speed}` : ''}</em></div>
    ${['running', 'paused', 'cancelling'].includes(task.status) ? `<div class="task-v3-actions">
      ${task.status !== 'cancelling' ? `<button data-task-pause="${escapeHtml(task.id)}" type="button">${task.status === 'paused' ? '继续' : '暂停'}</button>` : ''}
      ${task.status !== 'cancelling' ? `<button class="danger" data-task-cancel="${escapeHtml(task.id)}" type="button">取消下载</button>` : '<button disabled type="button">正在取消…</button>'}
    </div>` : ''}
    ${expanded ? `<div class="task-v3-details">
      <div><span>进度</span><strong data-task-field="detail-progress">${Math.round(progress)}%</strong></div>
      <div><span>速度</span><strong data-task-field="detail-speed">${escapeHtml(speed || '—')}</strong></div>
      <div><span>网络</span><strong data-task-field="detail-network"></strong></div>
      <div><span>缓存</span><strong data-task-field="detail-cache"></strong></div>
      <small data-task-field="detail-path"></small>
      <small data-task-field="detail-source" class="${source ? '' : 'hidden'}"></small>
      <button class="text-action" data-download-detail="${escapeHtml(task.id)}" type="button">查看实时细则</button>
    </div>` : ''}
  </article>`;
}

function taskQueueNodeRefs(root) {
  const field = (name) => root.querySelector(`[data-task-field="${name}"]`);
  return {
    root,
    title: field('title'),
    stage: field('stage'),
    status: field('status'),
    progress: field('progress'),
    transfer: field('transfer'),
    transferMeta: field('transfer-meta'),
    detailProgress: field('detail-progress'),
    detailSpeed: field('detail-speed'),
    detailNetwork: field('detail-network'),
    detailCache: field('detail-cache'),
    detailPath: field('detail-path'),
    detailSource: field('detail-source')
  };
}

function updateTaskQueueItem(refs, task) {
  if (!refs?.root || !task) return;
  const progress = taskPercent(task);
  const speed = task.status === 'running' && task.speed > 1024 ? `${formatBytes(task.speed)}/s` : '';
  const cacheNote = task.cachedBytes > 0 ? `缓存 ${formatBytes(task.cachedBytes)}` : '';
  const network = formatBytes(Number(task.networkBytes) || 0);
  const total = Number(task.totalBytes) > 0 ? formatBytes(task.totalBytes) : '';
  const source = task.currentSourceLabel || task.sourceLabel || '';
  setTextIfChanged(refs.title, task.title || 'Minecraft 下载');
  setTextIfChanged(refs.stage, task.stage || '准备中');
  setTextIfChanged(refs.status, `${taskStatusLabel(task)} · ${Math.round(progress)}%`);
  setWidthIfChanged(refs.progress, progress);
  setTextIfChanged(refs.transfer, task.currentFile || task.detail || '等待文件信息');
  setTextIfChanged(refs.transferMeta, `${taskSizeLabel(task)}${speed ? ` · ${speed}` : ''}`);
  if (state.expandedDownloadTasks.has(task.id)) {
    setTextIfChanged(refs.detailProgress, `${Math.round(progress)}%`);
    setTextIfChanged(refs.detailSpeed, speed || '—');
    setTextIfChanged(refs.detailNetwork, `${network}${total ? ` / ${total}` : ' / 计算中'}`);
    setTextIfChanged(refs.detailCache, cacheNote || '0 B');
    setTextIfChanged(refs.detailPath, [task.currentFile, task.detail].filter(Boolean).join(' · ') || '等待下载器返回详细信息');
    setTextIfChanged(refs.detailSource, source ? `当前来源：${source}` : '');
    refs.detailSource?.classList.toggle('hidden', !source);
  }
}

function renderDownloadQueue({ changedTaskIds = null } = {}) {
  const list = $('#downloadManagerList');
  if (!list) return;
  const allTasks = collectDownloadTasks();
  renderDownloadChrome(allTasks);
  if (!isModalOpen('downloadManagerModal')) return;
  const tasks = allTasks.filter((task) => state.downloadQueueFilter === 'all' || task.status === state.downloadQueueFilter);
  const structure = taskQueueStructureKey(tasks);
  if (!tasks.length) {
    if (list.dataset.taskStructure !== structure) {
      list.innerHTML = `<div class="download-manager-empty"><svg><use href="#i-download"/></svg><strong>${state.downloadQueueFilter === 'all' ? '暂无后台任务' : '当前分类没有任务'}</strong><p>${state.downloadQueueFilter === 'all' ? '实例安装、修复、模组、整合包和 Java 任务会显示在这里。' : '切换上方分类查看其他下载任务。'}</p></div>`;
      list.dataset.taskStructure = structure;
      taskQueueView.structure = structure;
      taskQueueView.refs.clear();
      taskUiMetrics.listStructures += 1;
    }
    return;
  }
  if (list.dataset.taskStructure !== structure || taskQueueView.structure !== structure) {
    list.innerHTML = tasks.map(taskQueueItemTemplate).join('');
    list.dataset.taskStructure = structure;
    taskQueueView.structure = structure;
    taskQueueView.refs.clear();
    for (const root of list.querySelectorAll('.task-v3-item[data-task-id]')) {
      taskQueueView.refs.set(root.dataset.taskId, taskQueueNodeRefs(root));
    }
    taskUiMetrics.listStructures += 1;
    return;
  }
  const requested = changedTaskIds?.length ? new Set(changedTaskIds) : null;
  for (const task of tasks) {
    if (requested && !requested.has('*') && !requested.has(task.id)) continue;
    updateTaskQueueItem(taskQueueView.refs.get(task.id), task);
  }
  taskUiMetrics.listItemUpdates += requested ? Math.min(requested.size, tasks.length) : tasks.length;
}

function renderTaskDock() {
  const dock = $('#taskDock');
  if (!dock) return;
  const task = aggregateTaskState();
  if (!task) {
    if (dock.classList.contains('show')) dock.classList.remove('show');
    return;
  }
  if (state.taskDockDismissed) {
    clearTimeout(bindAppEvents.taskTimer);
    if (dock.classList.contains('show')) dock.classList.remove('show');
    return;
  }
  clearTimeout(bindAppEvents.taskTimer);
  dock.classList.add('show');
  dock.classList.toggle('success', task.status === 'success');
  dock.classList.toggle('error', task.status === 'error');
  dock.classList.toggle('paused', task.status === 'paused');
  dock.classList.toggle('cancelled', task.status === 'cancelled');
  setTextIfChanged($('#taskTitle'), task.status === 'running' && task.runningCount > 1 ? task.title : task.title || '下载任务');
  setTextIfChanged($('#taskStage'), task.status === 'running' && task.runningCount > 1
    ? `${task.runningCount} 个任务 · ${task.stage || '正在下载'}`
    : task.stage || '');
  const dockProgress = taskPercent(task);
  setTextIfChanged($('#taskPercent'), task.status === 'error' ? '失败' : `${Math.round(dockProgress)}%`);
  setWidthIfChanged($('#taskProgress'), dockProgress);
  const detail = task.status === 'running' && task.runningCount > 1
    ? `${task.runningCount} 个任务 · ${taskSizeLabel(task)}`
    : `${taskSizeLabel(task)}${task.detail ? ` · ${task.detail}` : ''}`;
  const speed = task.status === 'running' && task.speed > 1024 ? `${formatBytes(task.speed)}/s` : '';
  setTextIfChanged($('#taskDetail'), [detail, speed].filter(Boolean).join(' · '));
  const isPaused = task.status === 'paused';
  const isActive = ['running', 'paused', 'cancelling'].includes(task.status);
  $('#taskPause').classList.toggle('hidden', !['running', 'paused'].includes(task.status));
  $('#taskCancel').classList.toggle('hidden', !isActive || task.status === 'cancelling');
  setTextIfChanged($('#taskPause'), isPaused ? '继续' : '暂停');
  $('#taskPause').dataset.taskId = task.targetTaskId || state.activeTaskId || task.id;
  $('#taskCancel').dataset.taskId = task.targetTaskId || state.activeTaskId || task.id;
  if (task.status === 'success') scheduleTaskDockClose(5000);
}

function scheduleTaskDockClose(delay = 5000) {
  clearTimeout(bindAppEvents.taskTimer);
  bindAppEvents.taskTimer = setTimeout(() => {
    const running = [...state.tasks.values()].some((task) => ['running', 'paused', 'cancelling'].includes(task.status));
    const active = state.tasks.get(state.activeTaskId);
    if (!running && active?.status !== 'error') $('#taskDock')?.classList.remove('show');
  }, delay);
}

function syncActiveTaskSelection(task, terminal) {
  const active = state.tasks.get(state.activeTaskId);
  if (['running', 'paused', 'cancelling'].includes(task.status) && (!active || !['running', 'paused', 'cancelling'].includes(active.status) || (task.startedAt || 0) >= state.latestTaskStartedAt)) {
    state.activeTaskId = task.id;
    state.latestTaskStartedAt = task.startedAt || Date.now();
    state.latestTaskTerminal = false;
  }
  if (terminal && state.activeTaskId === task.id) {
    const next = [...state.tasks.values()]
      .filter((item) => ['running', 'paused', 'cancelling'].includes(item.status) && item.id !== task.id)
      .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))[0];
    if (next) {
      state.activeTaskId = next.id;
      state.latestTaskStartedAt = next.startedAt || Date.now();
      state.latestTaskTerminal = false;
    } else {
      state.latestTaskTerminal = true;
    }
  }
}

function scheduleTaskUiFlush(taskId = '*') {
  taskUiMetrics.scheduled += 1;
  taskUiCoalescer.schedule(taskId);
}

function flushTaskUi(batch = { taskIds: ['*'], eventCount: 0 }) {
  taskUiMetrics.flushes += 1;
  taskUiMetrics.maxBatch = Math.max(taskUiMetrics.maxBatch, Number(batch.eventCount) || 0);
  renderTaskDock();
  renderDownloadQueue({ changedTaskIds: batch.taskIds });
  const detailTaskId = state.downloadDetailId;
  if (detailTaskId && isModalOpen('downloadDetailModal') && (batch.taskIds.includes('*') || batch.taskIds.includes(detailTaskId))) {
    renderDownloadDetail();
  }
}

async function finalizeDownloadTask(taskId, { title = 'Minecraft 下载', detail = '实例已准备就绪' } = {}) {
  if (!taskId) return;
  let authoritative = null;
  try {
    authoritative = await window.aether.tasks.get(taskId);
  } catch {}
  if (authoritative) {
    if (detail && ['success', 'error', 'cancelled'].includes(authoritative.status)) authoritative.detail = detail;
    mergeTaskSnapshot(authoritative);
  }
  const completed = state.tasks.get(taskId);
  if (!completed) return;
  if (!state.activeTaskId) state.activeTaskId = taskId;
  if (state.activeTaskId === taskId) {
    const next = [...state.tasks.values()]
      .filter((task) => ['running', 'paused', 'cancelling'].includes(task.status) && task.id !== taskId)
      .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))[0];
    if (next) {
      state.activeTaskId = next.id;
      state.latestTaskStartedAt = next.startedAt || Date.now();
      state.latestTaskTerminal = false;
    } else {
      state.latestTaskTerminal = true;
    }
  }
  renderTaskDock();
  renderDownloadQueue();
  if (state.downloadDetailId === taskId) renderDownloadDetail();
}

function recordDownloadHistory(task) {
  if (!task?.id) return;
  const history = state.downloadHistories.get(task.id) || [];
  const previous = history.at(-1);
  const progress = Math.round(Number(task.progress) || 0);
  const terminal = ['success', 'error', 'cancelled'].includes(task.status);
  if (!previous || previous.stage !== task.stage || progress - previous.progress >= 10 || terminal) {
    history.push({
      time: Date.now(),
      stage: task.stage || '准备中',
      detail: [task.currentFile, task.detail].filter(Boolean).join(' · '),
      progress,
      status: task.status || 'running'
    });
    state.downloadHistories.set(task.id, history.slice(-80));
  }
}

function formatDurationSeconds(seconds) {
  const value = Math.max(0, Math.round(Number(seconds) || 0));
  if (value < 60) return `${value} 秒`;
  const minutes = Math.floor(value / 60);
  const rest = value % 60;
  if (minutes < 60) return rest ? `${minutes} 分 ${rest} 秒` : `${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  return `${hours} 小时 ${minutes % 60} 分`;
}

function renderDownloadDetail() {
  if (!state.downloadDetailId || !$('#downloadDetailModal')?.classList.contains('open')) {
    clearInterval(state.downloadDetailTimer);
    state.downloadDetailTimer = null;
    return;
  }
  const task = state.tasks.get(state.downloadDetailId);
  if (!task) {
    setTextIfChanged($('#downloadDetailTitle'), '任务已清除');
    setTextIfChanged($('#downloadDetailSubtitle'), '该下载任务已从列表中移除。');
    if ($('#downloadDetailTimeline').childElementCount) $('#downloadDetailTimeline').innerHTML = '';
    downloadDetailTimelineSignature = '';
    return;
  }
  const progress = task.status === 'success' ? 100 : Math.max(0, Math.min(100, Number(task.progress) || 0));
  const bytes = Number(task.bytes) || 0;
  const cachedBytes = Number(task.cachedBytes) || 0;
  const networkBytes = Number(task.networkBytes) || 0;
  const total = Number(task.totalBytes) || 0;
  const speed = Number(task.speed) || 0;
  const elapsed = Math.max(0, (Date.now() - (Number(task.startedAt) || Date.now())) / 1000);
  const kindLabels = {
    install: '游戏实例任务',
    cloud: '云端实例任务',
    repair: '实例修复任务',
    java: 'Java 运行时任务',
    mod: '模组安装任务',
    modpack: '整合包安装任务',
    resourcepack: '资源包安装任务',
    shader: '光影安装任务',
    server: '服务器创建任务',
    migration: '实例迁移任务'
  };
  setTextIfChanged($('#downloadDetailTitle'), task.title || '下载详情');
  setTextIfChanged($('#downloadDetailSubtitle'), kindLabels[task.kind] || '后台任务');
  const badge = $('#downloadLiveBadge');
  badge.classList.toggle('done', task.status === 'success');
  badge.classList.toggle('error', task.status === 'error');
  badge.classList.toggle('paused', ['paused', 'cancelling'].includes(task.status));
  setTextIfChanged($('#downloadLiveBadgeText'), task.status === 'paused' ? '已暂停' : task.status === 'cancelling' ? '取消中' : task.status === 'running' ? '实时' : task.status === 'success' ? '已完成' : task.status === 'cancelled' ? '已取消' : '失败');
  setTextIfChanged($('#downloadDetailStage'), task.stage || '准备中');
  setTextIfChanged($('#downloadDetailPercent'), task.status === 'error' ? '失败' : `${Math.round(progress)}%`);
  setWidthIfChanged($('#downloadDetailBar'), progress);
  $('#downloadDetailBar').classList.toggle('error', task.status === 'error');
  const stats = $('#downloadDetailStats');
  if (stats.dataset.detailLayout !== 'v2') {
    stats.innerHTML = `
      <div><small>总进度</small><strong></strong></div>
      <div><small>网络下载</small><strong></strong></div>
      <div><small>缓存命中</small><strong></strong></div>
      <div><small>当前速度</small><strong></strong></div>
      <div><small>已用时间</small><strong></strong></div>`;
    stats.dataset.detailLayout = 'v2';
  }
  const statValues = [
    total ? `${formatBytes(bytes)} / ${formatBytes(total)}` : formatBytes(bytes),
    formatBytes(networkBytes),
    formatBytes(cachedBytes),
    task.status === 'running' && speed > 0 ? `${formatBytes(speed)}/s` : '—',
    formatDurationSeconds(elapsed)
  ];
  [...stats.children].forEach((item, index) => setTextIfChanged(item.querySelector('strong'), statValues[index]));
  setTextIfChanged($('#downloadDetailCurrent'), [task.currentFile, task.detail].filter(Boolean).join(' · ') || '正在准备下载任务');
  setTextIfChanged($('#downloadDetailSource'), `来源：${task.currentSourceLabel || task.sourceLabel || '本地缓存 / 下载源待定'}${task.currentFile ? ` · ${task.currentFile}` : ''}`);
  const history = [...(state.downloadHistories.get(task.id) || [])].reverse();
  const timelineSignature = history.map((entry) => `${entry.time}|${entry.stage}|${entry.detail}|${entry.progress}|${entry.status}`).join('||');
  if (timelineSignature !== downloadDetailTimelineSignature) {
    $('#downloadDetailTimeline').innerHTML = history.map((entry) => `<div class="download-detail-event ${escapeHtml(entry.status)}"><span></span><div><strong>${escapeHtml(entry.stage)}</strong><small>${escapeHtml(entry.detail || '')}</small></div><time>${new Date(entry.time).toLocaleTimeString('zh-CN', { hour12: false })}</time><em>${entry.progress}%</em></div>`).join('') || '<div class="download-detail-event"><span></span><div><strong>等待任务状态</strong><small>正在获取下载信息...</small></div></div>';
    downloadDetailTimelineSignature = timelineSignature;
    taskUiMetrics.detailTimelineBuilds += 1;
  }
}

function openDownloadDetail(taskId) {
  if (!state.tasks.has(taskId)) return;
  state.downloadDetailId = taskId;
  downloadDetailTimelineSignature = '';
  openModal('downloadDetailModal');
  renderDownloadDetail();
  clearInterval(state.downloadDetailTimer);
  state.downloadDetailTimer = setInterval(renderDownloadDetail, 1000);
}

async function showTaskCompleted(detail = '下载与创建完成', taskId = state.activeTaskId) {
  if (taskId) await finalizeDownloadTask(taskId, { detail });
  const running = [...state.tasks.values()].some((task) => ['running', 'paused', 'cancelling'].includes(task.status));
  if (running) return;
  const latest = aggregateTaskState();
  if (latest?.status === 'success') {
    const stored = state.tasks.get(latest.id);
    if (stored) stored.detail = detail;
  }
  renderTaskDock();
  if (latest?.status === 'success') scheduleTaskDockClose(5000);
}

function updateVersionLabel(value) {
  const version = String(value || '').replace(/^v/i, '');
  return version ? `v${version}` : '—';
}

function formatUpdateDate(value) {
  const timestamp = Date.parse(value || '');
  if (!Number.isFinite(timestamp)) return '';
  return new Date(timestamp).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

function cleanReleaseNotes(value) {
  return String(value || '')
    .replace(/\r/g, '')
    .replace(/^#{1,6}\s*(?:更新内容|更新说明|更新亮点|What's new)\s*$/gim, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .trim()
    .slice(0, 6000);
}

function renderUpdateNotes(container, value) {
  if (!container) return;
  const normalized = String(value || '');
  if (container.dataset.updateNotes === normalized) return;
  container.dataset.updateNotes = normalized;
  container.replaceChildren();
  let list = null;
  for (const rawLine of normalized.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      list = null;
      continue;
    }
    if (line.startsWith('• ')) {
      if (!list) {
        list = document.createElement('ul');
        container.append(list);
      }
      const item = document.createElement('li');
      item.textContent = line.slice(2);
      list.append(item);
      continue;
    }
    list = null;
    const paragraph = document.createElement('p');
    paragraph.textContent = line;
    container.append(paragraph);
  }
}

function launcherUpdateSummary(data) {
  const status = state.updates.checking ? 'checking' : data?.status || 'idle';
  const checked = formatUpdateDate(data?.release?.publishedAt || data?.checkedAt);
  if (status === 'checking') return '正在连接 GitHub Releases 检查新版本...';
  if (status === 'available') return `发现新版本 ${updateVersionLabel(data.latestVersion)}${checked ? ` · 发布于 ${checked}` : ''}`;
  if (status === 'up-to-date') return `已经是最新版本${checked ? ` · 最近更新于 ${checked}` : ''}`;
  if (status === 'no-release') return 'GitHub Releases 中暂时没有已发布的版本';
  if (status === 'error') return `检查失败：${data?.error || '无法连接 GitHub'}`;
  return '尚未检查更新';
}

function renderUpdateModal() {
  const modal = $('#updateModal');
  if (!modal) return;
  const data = state.updates.data;
  const checking = state.updates.checking;
  const download = state.updates.download;
  const status = checking ? 'checking' : data?.status || 'idle';
  const available = Boolean(data?.updateAvailable);
  const current = data?.currentVersion || state.launcherVersion;
  const latest = data?.latestVersion || '';
  const downloadStatus = download.version && download.version === latest ? download.status : 'idle';
  const downloadBusy = ['connecting', 'connected', 'downloading', 'verifying', 'ready', 'installing', 'cancelling'].includes(downloadStatus);
  const asset = data?.asset;
  const hasVerifiedAsset = Boolean(asset?.url && Number(asset.size) > 0 && /^[a-f0-9]{64}$/i.test(String(asset.sha256 || '')));
  const canInstall = Boolean(available && hasVerifiedAsset);
  const titles = {
    checking: '正在检查更新',
    available: `发现新版本 ${updateVersionLabel(latest)}`,
    'up-to-date': '当前已经是最新版本',
    'no-release': '暂未发布新版本',
    error: '检查更新失败',
    idle: '启动器更新'
  };
  setTextIfChanged($('#updateModalTitle'), titles[status] || titles.idle);
  setTextIfChanged($('#updateModalSubtitle'), available
    ? '可在启动器内下载更新，校验安装包后启动 Inno Setup 安装器。'
    : launcherUpdateSummary(data));
  setTextIfChanged($('#updateCurrentVersion'), updateVersionLabel(current));
  setTextIfChanged($('#updateLatestVersion'), updateVersionLabel(latest));
  setTextIfChanged($('#updateRouteLabel'), status === 'available' ? '可以更新' : status === 'up-to-date' ? '已是最新' : status === 'checking' ? '检查中' : status === 'error' ? '连接失败' : status === 'no-release' ? '暂无发布' : '尚未检查');
  const routeState = $('#updateRouteState');
  if (routeState) routeState.className = `update-route-state ${status}`;
  const published = formatUpdateDate(data?.release?.publishedAt);
  setTextIfChanged($('#updatePublishedAt'), published ? `发布于 ${published}` : '');
  const assetCard = $('#updateAssetCard');
  assetCard?.classList.toggle('unavailable', !asset);
  if (asset) {
    setTextIfChanged($('#updateAssetName'), asset.name);
    const pieces = [];
    if (asset.size) pieces.push(formatBytes(asset.size));
    if (asset.sha256) pieces.push(`SHA-256 ${asset.sha256.slice(0, 12)}…`);
    pieces.push(!hasVerifiedAsset ? '缺少 SHA-256，请使用发布页下载' : available ? '将在启动器内下载并校验' : '当前版本无需下载');
    setTextIfChanged($('#updateAssetMeta'), pieces.join(' · '));
  } else if (available) {
    setTextIfChanged($('#updateAssetName'), '前往 GitHub Releases 选择安装包');
    setTextIfChanged($('#updateAssetMeta'), '将打开该版本的发布页面');
  } else {
    setTextIfChanged($('#updateAssetName'), '等待新的正式版本');
    setTextIfChanged($('#updateAssetMeta'), status === 'error' ? '请稍后重试' : '当前没有可下载的新版本');
  }
  let notes = '';
  if (status === 'checking') notes = '正在连接 api.github.com，读取最新正式 Release 与下载文件信息...';
  else if (status === 'error') notes = `${data?.error || '检查更新失败'}\n\n请检查网络连接，或稍后手动重试。更新检查失败不会影响启动器正常使用。`;
  else if (status === 'no-release') notes = 'GitHub Releases 中还没有已发布的正式版本。\n\n发布首个 Release 后，旧版本启动器会自动看到这条更新提示。';
  else if (status === 'up-to-date') notes = '你正在使用最新的正式版本，不需要下载或覆盖任何文件。';
  else if (available) notes = cleanReleaseNotes(data?.release?.notes) || '新版本已经发布，可在启动器内下载、校验并启动安装器。';
  else notes = '点击“检查更新”可从 GitHub Releases 获取最新版本信息。';
  renderUpdateNotes($('#updateNotes'), notes);
  const progressPanel = $('#updateDownloadProgress');
  const showProgress = ['connecting', 'connected', 'downloading', 'verifying', 'ready', 'installing', 'error', 'cancelled', 'cancelling'].includes(downloadStatus);
  progressPanel?.classList.toggle('hidden', !showProgress);
  if (progressPanel) progressPanel.className = `update-download-progress ${showProgress ? '' : 'hidden'} ${downloadStatus}`.trim();
  const shownProgress = ['verifying', 'ready', 'installing'].includes(downloadStatus) ? 100 : Math.max(0, Math.min(100, Number(download.progress) || 0));
  const stageLabels = {
    connecting: '正在检测与 GitHub 的连接',
    connected: 'GitHub 连接正常',
    downloading: '正在下载更新',
    verifying: '正在校验 SHA-256',
    ready: '校验通过，准备安装',
    installing: '正在启动安装器',
    cancelling: '正在取消下载',
    cancelled: '下载已取消',
    error: '下载或安装失败'
  };
  setTextIfChanged($('#updateDownloadStage'), stageLabels[downloadStatus] || '准备下载更新');
  setTextIfChanged($('#updateDownloadPercent'), downloadStatus === 'error' || downloadStatus === 'cancelled' ? '!' : `${Math.round(shownProgress)}%`);
  setWidthIfChanged($('#updateDownloadBar'), shownProgress);
  let progressMeta = '正在准备下载...';
  if (downloadStatus === 'connecting') progressMeta = '正在验证 GitHub Releases 与安装包下载节点...';
  else if (downloadStatus === 'connected') progressMeta = '连接正常，正在请求安装包...';
  else if (downloadStatus === 'downloading') {
    const speed = Number(download.speed) > 1024 ? ` · ${formatBytes(download.speed)}/s` : '';
    progressMeta = `${formatBytes(Number(download.bytes) || 0)} / ${formatBytes(Number(download.totalBytes) || Number(asset?.size) || 0)}${speed}`;
  } else if (downloadStatus === 'verifying') progressMeta = '正在核对文件大小与 GitHub 提供的 SHA-256...';
  else if (downloadStatus === 'ready') progressMeta = '安装包完整，正在启动系统安装器...';
  else if (downloadStatus === 'installing') progressMeta = '若出现 Windows 用户账户控制窗口，请选择“是”；安装时启动器会自动关闭。';
  else if (downloadStatus === 'cancelling') progressMeta = '正在停止网络连接并保留安装器缓存...';
  else if (downloadStatus === 'cancelled') progressMeta = '可以重新点击“下载并安装”。';
  else if (downloadStatus === 'error') progressMeta = download.error || '下载失败，请重试';
  setTextIfChanged($('#updateDownloadMeta'), progressMeta);
  const downloadButton = $('#updateDownload');
  downloadButton.disabled = checking || !available || !canInstall || downloadBusy;
  let downloadLabel = '下载并安装';
  if (!available && !downloadBusy) downloadLabel = status === 'checking' ? '正在检查...' : '已是最新版本';
  else if (available && !canInstall) downloadLabel = '缺少校验信息';
  else if (downloadStatus === 'connecting') downloadLabel = '正在连接 GitHub...';
  else if (downloadStatus === 'connected') downloadLabel = '连接正常';
  else if (downloadStatus === 'downloading') downloadLabel = '正在下载...';
  else if (downloadStatus === 'verifying') downloadLabel = '正在校验...';
  else if (downloadStatus === 'ready' || downloadStatus === 'installing') downloadLabel = '正在启动安装器';
  else if (downloadStatus === 'error') downloadLabel = '重试下载并安装';
  else if (downloadStatus === 'cancelled') downloadLabel = '重新下载并安装';
  setTextIfChanged($('#updateDownloadLabel'), downloadLabel);
  $('#updateCancelDownload').classList.toggle('hidden', !['connecting', 'connected', 'downloading', 'verifying'].includes(downloadStatus));
  $('#updateDismiss').classList.toggle('hidden', !available || downloadBusy);
  $('#updateReleasePage').classList.toggle('hidden', !(available && data?.release?.htmlUrl));
  $('#updateReleasePage').disabled = downloadBusy;
}

function renderLauncherUpdateState() {
  const data = state.updates.data;
  const current = data?.currentVersion || state.launcherVersion;
  const latest = data?.latestVersion || '';
  const available = Boolean(data?.updateAvailable && !data?.dismissed);
  const checking = state.updates.checking;
  setTextIfChanged($('#launcherUpdateCurrent'), `当前版本 ${updateVersionLabel(current)}`);
  let settingsMessage = launcherUpdateSummary(data);
  if (data?.updateAvailable && data?.dismissed) settingsMessage = `${updateVersionLabel(latest)} 已发布 · 已选择稍后提醒`;
  const download = state.updates.download;
  if (data?.updateAvailable && download.version === latest) {
    if (download.status === 'connecting' || download.status === 'connected') settingsMessage = '正在检测与 GitHub 的连接...';
    else if (download.status === 'downloading') settingsMessage = `正在下载更新 ${Math.round(Number(download.progress) || 0)}% · ${formatBytes(Number(download.bytes) || 0)} / ${formatBytes(Number(download.totalBytes) || 0)}`;
    else if (download.status === 'verifying') settingsMessage = '更新已下载，正在校验 SHA-256...';
    else if (download.status === 'installing' || download.status === 'ready') settingsMessage = `正在启动 ${updateVersionLabel(latest)} 安装器...`;
    else if (download.status === 'error') settingsMessage = `更新安装失败：${download.error || '请重试'}`;
  }
  setTextIfChanged($('#launcherUpdateLatest'), settingsMessage);
  const checkButton = $('#checkLauncherUpdate');
  if (checkButton) checkButton.disabled = checking;
  $('#settingsUpdateAction').classList.toggle('hidden', !available);
  renderUpdateModal();
}

function applyUpdateState(nextState, { announce = false } = {}) {
  if (!nextState || typeof nextState !== 'object') return;
  const download = state.updates.download;
  if (nextState.latestVersion && download.version && download.version !== nextState.latestVersion && !['connecting', 'connected', 'downloading', 'verifying', 'installing', 'cancelling'].includes(download.status)) {
    state.updates.download = {
      status: 'idle',
      version: nextState.latestVersion,
      fileName: '',
      bytes: 0,
      totalBytes: 0,
      progress: 0,
      speed: 0,
      error: '',
      installStarted: false
    };
  }
  state.updates.data = nextState;
  state.updates.checking = false;
  if (nextState.currentVersion) state.launcherVersion = nextState.currentVersion;
  renderLauncherUpdateState();
  if (announce && nextState.ok !== false && nextState.status === 'available' && nextState.updateAvailable && !nextState.dismissed && nextState.latestVersion && state.updates.lastPromptedVersion !== nextState.latestVersion) {
    state.updates.lastPromptedVersion = nextState.latestVersion;
    renderUpdateModal();
    openModal('updateModal');
  }
}

async function refreshLauncherUpdates({ force = false, open = false, announce = false } = {}) {
  if (state.updates.checking) {
    if (open) openModal('updateModal');
    return state.updates.data;
  }
  state.updates.checking = true;
  if (open) openModal('updateModal');
  renderLauncherUpdateState();
  try {
    const result = force ? await window.aether.updates.check() : await window.aether.updates.getState();
    applyUpdateState(result, { announce: announce && !force });
    if (force) {
      if (result?.updateAvailable) {
        showToast('发现新版本', `${updateVersionLabel(result.latestVersion)} 可以下载`);
      } else if (result?.status === 'no-release') {
        showToast('暂无可下载版本', 'GitHub Releases 中还没有正式发布版本');
      } else if (result?.status === 'up-to-date') {
        showToast('已是最新版本', `当前版本 ${updateVersionLabel(result.currentVersion)}`);
      } else if (result?.status === 'error') {
        showToast('检查更新失败', result.error || '无法连接 GitHub Releases', 'error');
      }
    }
    return result;
  } catch (error) {
    const failed = {
      ok: false,
      status: 'error',
      currentVersion: state.launcherVersion,
      latestVersion: state.updates.data?.latestVersion || null,
      updateAvailable: Boolean(state.updates.data?.updateAvailable),
      dismissed: Boolean(state.updates.data?.dismissed),
      error: error.message || '检查更新失败'
    };
    state.updates.data = failed;
    state.updates.checking = false;
    renderLauncherUpdateState();
    if (force) showToast('检查更新失败', failed.error, 'error');
    return failed;
  } finally {
    state.updates.checking = false;
    renderLauncherUpdateState();
  }
}

function applyUpdateDownloadProgress(payload) {
  if (!payload?.status) return;
  const previous = state.updates.download;
  const version = payload.version || state.updates.data?.latestVersion || previous.version;
  const next = {
    ...previous,
    version,
    fileName: payload.fileName || previous.fileName,
    status: payload.status,
    error: payload.status === 'error' || payload.status === 'cancelled' ? payload.error || '' : ''
  };
  if (payload.status === 'connecting') {
    next.progress = 0;
    next.bytes = 0;
    next.speed = 0;
  } else if (payload.status === 'connected') {
    next.speed = 0;
  } else if (payload.status === 'downloading') {
    if (payload.bytes !== undefined) next.bytes = Math.max(0, Number(payload.bytes) || 0);
    if (payload.totalBytes !== undefined) next.totalBytes = Math.max(0, Number(payload.totalBytes) || 0);
    if (payload.progress !== undefined) next.progress = Math.max(0, Math.min(100, Number(payload.progress) || 0));
    if (payload.speed !== undefined) next.speed = Math.max(0, Number(payload.speed) || 0);
  } else if (payload.status === 'verifying') {
    next.progress = Math.max(95, next.progress);
    next.speed = 0;
  } else if (payload.status === 'ready') {
    next.progress = 100;
    next.bytes = next.totalBytes || Number(state.updates.data?.asset?.size) || next.bytes;
    next.totalBytes = next.bytes;
    next.speed = 0;
  } else if (payload.status === 'installing') {
    next.progress = 100;
    next.speed = 0;
    next.installStarted = true;
  } else if (payload.status === 'cancelled') {
    next.speed = 0;
    next.installStarted = false;
  } else if (payload.status === 'error') {
    next.speed = 0;
    next.installStarted = false;
  }
  state.updates.download = next;
  renderLauncherUpdateState();
  if (payload.status === 'ready' && !next.installStarted) {
    installDownloadedUpdate();
  }
}

async function startDownloadAndInstallUpdate() {
  const data = state.updates.data;
  const asset = data?.asset;
  if (!data?.updateAvailable || !asset?.url || !Number(asset.size) || !/^[a-f0-9]{64}$/i.test(String(asset.sha256 || ''))) {
    showToast('无法安全自动安装', '该 Release 缺少有效的安装包大小或 SHA-256，请使用发布页下载', 'error');
    return;
  }
  if (['connecting', 'connected', 'downloading', 'verifying', 'ready', 'installing', 'cancelling'].includes(state.updates.download.status)) return;
  state.updates.download = {
    status: 'connecting',
    version: data.latestVersion,
    fileName: asset.name,
    bytes: 0,
    totalBytes: Number(asset.size),
    progress: 0,
    speed: 0,
    error: '',
    installStarted: false
  };
  renderLauncherUpdateState();
  try {
    await window.aether.updates.download();
    if (state.updates.download.version === data.latestVersion && !state.updates.download.installStarted) {
      state.updates.download.status = 'ready';
      state.updates.download.progress = 100;
      state.updates.download.speed = 0;
      renderLauncherUpdateState();
      await installDownloadedUpdate();
    }
  } catch (error) {
    const cancelled = state.updates.download.status === 'cancelled' || /取消/.test(error?.message || '');
    if (state.updates.download.status !== 'cancelled' && state.updates.download.status !== 'error') {
      state.updates.download.status = cancelled ? 'cancelled' : 'error';
      state.updates.download.error = cancelled ? '更新下载已取消' : error.message || '更新下载失败';
      state.updates.download.speed = 0;
      state.updates.download.installStarted = false;
      renderLauncherUpdateState();
    }
    if (cancelled) showToast('已取消更新下载', '临时文件已保留，下次可继续');
    else showToast('更新下载失败', error.message || '无法下载安装包', 'error');
  }
}

async function cancelUpdateDownload() {
  if (!['connecting', 'connected', 'downloading', 'verifying'].includes(state.updates.download.status)) return;
  state.updates.download.status = 'cancelling';
  state.updates.download.speed = 0;
  renderLauncherUpdateState();
  try {
    await window.aether.updates.cancelDownload();
  } catch (error) {
    showToast('无法取消下载', error.message, 'error');
  }
}

async function installDownloadedUpdate() {
  if (state.updates.download.installStarted && state.updates.download.status === 'installing') return;
  state.updates.download.installStarted = true;
  state.updates.download.status = 'installing';
  state.updates.download.progress = 100;
  state.updates.download.speed = 0;
  state.updates.download.error = '';
  renderLauncherUpdateState();
  try {
    const result = await window.aether.updates.installDownloaded();
    state.updates.download.version = result.version || state.updates.download.version;
    state.updates.download.fileName = result.fileName || state.updates.download.fileName;
    showToast('更新安装器已启动', '请在 Windows 确认窗口中允许，安装时启动器会自动关闭');
    renderLauncherUpdateState();
  } catch (error) {
    state.updates.download.installStarted = false;
    state.updates.download.status = 'error';
    state.updates.download.error = `无法启动安装器：${error.message || '系统拒绝了操作'}`;
    renderLauncherUpdateState();
    showToast('无法启动安装器', error.message || '系统拒绝了操作', 'error');
  }
}

async function openLauncherReleasePage() {
  try {
    await window.aether.updates.openReleasePage();
  } catch (error) {
    showToast('无法打开发布页', error.message, 'error');
  }
}

async function dismissLauncherUpdate() {
  const version = state.updates.data?.latestVersion;
  if (!version) return;
  try {
    const result = await window.aether.updates.dismiss(version);
    applyUpdateState(result);
    closeModal('updateModal');
    showToast('稍后提醒', '仍可在设置中查看新版本');
  } catch (error) {
    showToast('无法关闭更新提示', error.message, 'error');
  }
}

function bindAppEvents() {
  $('#checkLauncherUpdate').addEventListener('click', () => refreshLauncherUpdates({ force: true, open: true, announce: true }));
  $('#settingsUpdateAction').addEventListener('click', () => {
    renderUpdateModal();
    openModal('updateModal');
  });
  $('#updateDownload').addEventListener('click', startDownloadAndInstallUpdate);
  $('#updateCancelDownload').addEventListener('click', cancelUpdateDownload);
  $('#updateReleasePage').addEventListener('click', openLauncherReleasePage);
  $('#updateDismiss').addEventListener('click', dismissLauncherUpdate);
  window.aether.updates?.onState((payload) => applyUpdateState(payload, { announce: true }));
  window.aether.updates?.onDownloadProgress((payload) => applyUpdateDownloadProgress(payload));
  $('#accountButton').addEventListener('click', () => {
    renderAccount();
    openModal('accountModal');
  });
  $('#microsoftLogin').addEventListener('click', async () => {
    const button = $('#microsoftLogin');
    button.disabled = true;
    try {
      const login = await window.aether.microsoft.startLogin();
      showMicrosoftLoginView(login);
    } catch (error) {
      showToast('微软登录失败', error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
  $('#openMicrosoftLogin').addEventListener('click', () => {
    if (state.microsoftLogin?.verificationUri) window.aether.system.openExternal(state.microsoftLogin.verificationUri);
  });
  $('#deviceCode').addEventListener('click', async () => {
    const code = $('#deviceCode').textContent;
    if (!code || code === 'ABCD-EFGH') return;
    try {
      await navigator.clipboard.writeText(code);
      showToast('登录代码已复制', code);
    } catch {
      showToast('复制失败', '请手动选择代码', 'error');
    }
  });
  $('#cancelMicrosoftLogin').addEventListener('click', async () => {
    await window.aether.microsoft.cancelLogin().catch(() => {});
    state.microsoftLogin = null;
    renderAccount();
  });
  $('#accountLogout').addEventListener('click', async () => {
    try {
      await window.aether.microsoft.logout();
      state.account = { type: 'offline' };
      renderAccount();
      showToast('已退出微软账号');
    } catch (error) {
      showToast('退出登录失败', error.message, 'error');
    }
  });
  $('#accountRefresh').addEventListener('click', async () => {
    try {
      state.account = await window.aether.microsoft.refresh();
      renderAccount();
      showToast(state.account.type === 'microsoft' ? '账号状态正常' : '当前为离线账户');
    } catch (error) {
      showToast('刷新账号失败', error.message, 'error');
    }
  });
  window.aether.microsoft.onLoginComplete(({ account, persistence }) => {
    state.account = account;
    state.microsoftLogin = null;
    renderAccount();
    showToast('微软账号登录成功', account.name);
    if (persistence && !persistence.persisted) showToast('账号仅保存在本次运行中', '系统安全存储不可用', 'error');
  });
  window.aether.microsoft.onLoginError(({ message, details }) => {
    state.microsoftLogin = null;
    const status = $('#microsoftLoginStatus');
    status.textContent = details ? `${message}\n${details}` : message;
    status.classList.add('error');
    showToast('微软登录失败', message, 'error');
  });

  window.aether.onTask((task) => {
    taskUiMetrics.received += 1;
    const terminal = ['success', 'error', 'cancelled'].includes(task.status);
    if (!mergeTaskSnapshot(task)) return;
    syncActiveTaskSelection(task, terminal);
    if (task.status === 'error') showToast('下载任务失败', task.detail || task.title, 'error');
    scheduleTaskUiFlush(task.id);
  });
  $('#openDownloadManager').addEventListener('click', () => {
    openModal('downloadManagerModal');
    renderDownloadQueue();
  });
  $('#downloadQueueFilter').addEventListener('click', (event) => {
    const button = event.target.closest('[data-download-filter]');
    if (!button) return;
    state.downloadQueueFilter = button.dataset.downloadFilter;
    $$('#downloadQueueFilter button').forEach((item) => item.classList.toggle('active', item === button));
    renderDownloadQueue();
  });
  $('#newDownloadFromManager').addEventListener('click', () => {
    closeModal('downloadManagerModal');
    navigate('discover');
    openCreate();
  });
  $('#openDownloadLog').addEventListener('click', () => {
    window.aether.system.openTaskLog().catch((error) => showToast('无法打开任务日志', error.message, 'error'));
  });
  $('#clearFinishedDownloadsManager').addEventListener('click', () => {
    for (const [id, task] of state.tasks) {
      if (['success', 'error', 'cancelled'].includes(task.status)) {
        state.tasks.delete(id);
        state.terminalTaskIds.delete(id);
        state.downloadHistories.delete(id);
      }
    }
    renderDownloadQueue();
  });
  $('#downloadManagerList').addEventListener('click', (event) => {
    const pauseButton = event.target.closest('[data-task-pause]');
    if (pauseButton) {
      toggleTaskPause(pauseButton.dataset.taskPause);
      return;
    }
    const cancelButton = event.target.closest('[data-task-cancel]');
    if (cancelButton) {
      confirmCancelTask(cancelButton.dataset.taskCancel);
      return;
    }
    const button = event.target.closest('[data-download-detail]');
    if (button) {
      openDownloadDetail(button.dataset.downloadDetail);
      return;
    }
    const toggle = event.target.closest('[data-download-toggle]');
    if (toggle) {
      const id = toggle.dataset.downloadToggle;
      if (state.expandedDownloadTasks.has(id)) state.expandedDownloadTasks.delete(id);
      else state.expandedDownloadTasks.add(id);
      renderDownloadQueue();
    }
  });
  $('#downloadDetailOpenLog').addEventListener('click', () => {
    window.aether.system.openTaskLog().catch((error) => showToast('无法打开任务日志', error.message, 'error'));
  });
  $('#taskLog').addEventListener('click', () => {
    openModal('downloadManagerModal');
    renderDownloadQueue();
  });
  $('#taskPause').addEventListener('click', () => toggleTaskPause($('#taskPause').dataset.taskId));
  $('#taskCancel').addEventListener('click', () => confirmCancelTask($('#taskCancel').dataset.taskId));
  $('#taskCollapse').addEventListener('click', () => {
    const dock = $('#taskDock');
    state.taskDockDismissed = true;
    clearTimeout(bindAppEvents.taskTimer);
    dock.classList.remove('show');
  });

  window.aether.onGameStarted(({ instanceId }) => {
    state.running.add(instanceId);
    renderAllInstances();
    refreshPlayHistory();
  });
  window.aether.onGameExit(({ instanceId, code }) => {
    state.running.delete(instanceId);
    refreshInstances();
    refreshPlayHistory();
    if (code === 0) {
      showToast('游戏已退出', '实例状态已保存');
    } else {
      showToast('游戏异常退出', '正在分析最近一次启动日志', 'error');
      setTimeout(() => openCrashDiagnosis(instanceId, code), 650);
    }
  });
  window.aether.onGameError(({ message }) => showToast('游戏进程异常', message, 'error'));
  window.aether.onSeedMapReady?.(() => setSeedMapReady());
  window.aether.onGameLog(({ instanceId, text }) => {
    const logs = state.gameLogs.get(instanceId) || [];
    logs.push(text);
    if (logs.length > 400) logs.shift();
    state.gameLogs.set(instanceId, logs);
  });

  $('#modPreviewInstall').addEventListener('click', function () { installPreviewedMod(this); });
  $('#modPreviewOpen').addEventListener('click', () => {
    const url = $('#modPreviewOpen').dataset.projectUrl;
    if (url) window.aether.system.openExternal(url).catch((error) => showToast('无法打开 Modrinth', error.message, 'error'));
  });
  $('#launchJavaSelect').addEventListener('change', () => {
    $('#launchJavaStatus').textContent = launchJavaStatusLabel();
  });
  $('#launchBrowseJava').addEventListener('click', async () => {
    try {
      const javaPath = await window.aether.settings.pickDirectory('java');
      if (!javaPath) return;
      const select = $('#launchJavaSelect');
      if (![...select.options].some((option) => option.value === javaPath)) select.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(javaPath)}">手动选择 · ${escapeHtml(javaPath)}</option>`);
      select.value = javaPath;
      $('#launchJavaStatus').textContent = launchJavaStatusLabel();
    } catch (error) {
      showToast('选择 Java 失败', error.message, 'error');
    }
  });
  $('#launchConfirm').addEventListener('click', () => {
    if (!state.launchInstanceId) return;
    startInstance(state.launchInstanceId, {
      javaPath: $('#launchJavaSelect').value || null,
      language: $('#launchLanguage').value || null,
      memory: Number($('#launchMemory').value) || 4096,
      jvmArgs: $('#launchJvmArgs').value.trim(),
      remember: $('#launchRemember').checked
    });
  });
  $('#refreshLaunchLanguage').addEventListener('click', () => {
    if (state.launchInstanceId) loadLaunchLanguages(state.launchInstanceId);
  });
  $('#saveInstanceJava').addEventListener('click', saveInstanceJava);
  $('#detailLaunch').addEventListener('click', () => {
    if (!state.detailInstanceId) return;
    closeModal('instanceDetailModal');
    playInstance(state.detailInstanceId);
  });
  $('#detailJava').addEventListener('click', () => {
    if (!state.detailInstanceId) return;
    closeModal('instanceDetailModal');
    openJavaModal(state.detailInstanceId);
  });
  $('#detailLog').addEventListener('click', async () => {
    if (!state.detailInstanceId) return;
    try {
      const log = await window.aether.instances.readLog(state.detailInstanceId);
      const view = $('#detailLogView');
      view.textContent = log || '暂无启动日志';
      view.classList.toggle('hidden', false);
      view.scrollTop = view.scrollHeight;
    } catch (error) {
      showToast('读取日志失败', error.message, 'error');
    }
  });
  $('#detailModsManager').addEventListener('click', () => {
    if (!state.detailInstanceId) return;
    const id = state.detailInstanceId;
    closeModal('instanceDetailModal');
    openModManager(id);
  });
  $('#modLibraryInstance').addEventListener('change', (event) => {
    state.modLibrary.instanceId = event.target.value;
    state.modLibrary.hits = [];
    state.modLibrary.offset = 0;
    closeModCenterDetail();
    loadModLibrary(true);
  });
  $('#modLibrarySearchButton').addEventListener('click', () => loadModLibrary(true));
  $('#modLibrarySearch').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      loadModLibrary(true);
    }
  });
  $('#modLibraryCategory').addEventListener('change', () => loadModLibrary(true));
  $('#modLibrarySort').addEventListener('change', () => loadModLibrary(true));
  $('#modLibraryReset').addEventListener('click', () => {
    $('#modLibrarySearch').value = '';
    $('#modLibraryCategory').value = '';
    $('#modLibrarySort').value = 'relevance';
    closeModCenterDetail();
    loadModLibrary(true);
  });
  $('#modCenterBack').addEventListener('click', () => closeModCenterDetail());
  $('#manageLibraryMods').addEventListener('click', openSelectedModManager);
  $('#modLibraryPrev').addEventListener('click', () => {
    state.modLibrary.offset = Math.max(0, state.modLibrary.offset - 12);
    loadModLibrary(false, true);
  });
  $('#modLibraryNext').addEventListener('click', () => {
    state.modLibrary.offset += 12;
    loadModLibrary(false, true);
  });
  $('#modLibraryPages').addEventListener('click', (event) => {
    const button = event.target.closest('[data-page-target]');
    if (!button || button.disabled) return;
    state.modLibrary.offset = (Number(button.dataset.pageTarget) - 1) * 12;
    loadModLibrary(false, true);
  });
  Object.keys(contentLibraryConfig).forEach((type) => {
    const config = contentLibraryConfig[type];
    $(`#${config.prefix}Instance`).addEventListener('change', (event) => {
      const library = contentLibraryState(type);
      library.instanceId = event.target.value;
      library.worldFolder = '';
      library.hits = [];
      library.offset = 0;
      closeContentCenterDetail(type);
      loadContentLibrary(type, true);
    });
    if (type === 'datapack') {
      $('#datapackWorld').addEventListener('change', (event) => {
        contentLibraryState(type).worldFolder = event.target.value;
        populateContentLibraryInstances(type);
      });
    }
    $(`#${config.prefix}SearchButton`).addEventListener('click', () => loadContentLibrary(type, true));
    $(`#${config.prefix}Search`).addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        loadContentLibrary(type, true);
      }
    });
    $(`#${config.prefix}Category`).addEventListener('change', () => loadContentLibrary(type, true));
    $(`#${config.prefix}Sort`).addEventListener('change', () => loadContentLibrary(type, true));
    $(`#${config.prefix}Reset`).addEventListener('click', () => {
      $(`#${config.prefix}Search`).value = '';
      $(`#${config.prefix}Category`).value = '';
      $(`#${config.prefix}Sort`).value = 'relevance';
      closeContentCenterDetail(type);
      loadContentLibrary(type, true);
    });
    $(`#${config.prefix}Manage`).addEventListener('click', () => openContentLibraryFolder(type));
    $(`#${config.prefix}CenterBack`).addEventListener('click', () => closeContentCenterDetail(type));
    $(`#${config.prefix}Prev`).addEventListener('click', () => {
      const library = contentLibraryState(type);
      library.offset = Math.max(0, library.offset - 12);
      loadContentLibrary(type, false, true);
    });
    $(`#${config.prefix}Next`).addEventListener('click', () => {
      contentLibraryState(type).offset += 12;
      loadContentLibrary(type, false, true);
    });
    $(`#${config.prefix}Pages`).addEventListener('click', (event) => {
      const button = event.target.closest('[data-page-target]');
      if (!button || button.disabled) return;
      contentLibraryState(type).offset = (Number(button.dataset.pageTarget) - 1) * 12;
      loadContentLibrary(type, false, true);
    });
  });
  $('#detailClone').addEventListener('click', cloneDetailInstance);
  $('#importInstance').addEventListener('click', importInstanceArchive);
  $('#detailRepair').addEventListener('click', () => {
    if (!state.detailInstanceId) return;
    const id = state.detailInstanceId;
    closeModal('instanceDetailModal');
    repairInstance(id);
  });
  $('#detailWorlds').addEventListener('click', openWorldTools);
  $('#importLocalMods').addEventListener('click', importLocalModsFromDialog);
  $('#toolboxBack').addEventListener('click', () => switchToolsView('overview'));
  $('#toolboxJava').addEventListener('click', openJavaTool);
  $('#toolboxMemoryOptimize').addEventListener('click', openMemoryOptimizeTool);
  $('#toolboxSeedExplorer').addEventListener('click', openSeedExplorer);
  $('#runMemoryOptimize').addEventListener('click', runMemoryOptimization);
  $('#javaToolList').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-prepare-java]');
    if (!button || button.disabled) return;
    button.disabled = true;
    button.textContent = '准备中...';
    try {
      const result = await window.aether.instances.prepareJava(button.dataset.prepareJava);
      state.javaRuntimes = await window.aether.javaRuntimes();
      populateJavaSelects();
      renderJavaToolList();
      showToast('Java 运行时就绪', `Java ${result.major} · ${result.javaPath}`);
    } catch (error) {
      button.disabled = false;
      button.textContent = '准备 Java';
      showToast('准备 Java 失败', error.message, 'error');
    }
  });
  $('#toolboxServerPing').addEventListener('click', () => {
    const address = $('#serverPingAddress');
    if (!address.value && state.settings?.multiplayerServerAddress) {
      address.value = state.settings.multiplayerServerAddress;
    }
    openModal('serverPingModal');
  });
  $('#toolboxLogs').addEventListener('click', openLogTool);
  $('#toolboxSafeMode').addEventListener('click', openSafeModeTool);
  $('#toolboxWorldVault').addEventListener('click', openWorldVaultTool);
  $('#toolboxServerBuilder').addEventListener('click', openServerBuilderTool);
  $('#toolboxServerManager').addEventListener('click', openServerManagerTool);
  $('#safeModeInstance').addEventListener('change', (event) => loadSafeModeStatus(event.target.value));
  $('#safeModeLaunch').addEventListener('click', launchSafeModeFromTool);
  $('#safeModeRestore').addEventListener('click', restoreSafeModeMods);
  $('#worldVaultInstance').addEventListener('change', (event) => loadWorldVault(event.target.value));
  $('#worldVaultBackupAll').addEventListener('click', backupAllVaultWorlds);
  $('#worldVaultList').addEventListener('click', (event) => {
    const button = event.target.closest('[data-vault-restore]');
    if (button) requestWorldVaultRestore(button.dataset.vaultRestore);
  });
  $('#serverBuilderVersion').addEventListener('change', () => {
    updateServerBuilderDefaults();
    syncServerBuilderButton();
  });
  $('#serverBuilderName').addEventListener('input', (event) => {
    event.target.dataset.auto = 'false';
    syncServerBuilderButton();
  });
  $('#serverBuilderEula').addEventListener('change', syncServerBuilderButton);
  $('#serverBuilderCreate').addEventListener('click', createServerFromTool);
  $('#serverBuilderRefresh').addEventListener('click', loadServerBuilderList);
  $('#serverBuilderList').addEventListener('click', handleServerBuilderAction);
  $('#serverManagerSelect').addEventListener('change', (event) => {
    state.serverManager.folderName = event.target.value;
    loadServerManagerDetails(event.target.value);
  });
  $('#serverManagerRefresh').addEventListener('click', () => loadServerManagerServers(state.serverManager.folderName));
  $('#serverManagerOpenFolder').addEventListener('click', async () => {
    const folderName = state.serverManager.folderName;
    if (!folderName) return;
    try {
      await window.aether.tools.openServerFolder(folderName);
    } catch (error) {
      showToast('无法打开服务器目录', error.message, 'error');
    }
  });
  $('#serverManagerTabs').addEventListener('click', (event) => {
    const button = event.target.closest('[data-server-manager-tab]');
    if (button) switchServerManagerTab(button.dataset.serverManagerTab);
  });
  $('#serverManagerSave').addEventListener('click', saveServerManagerSettings);
  $('#serverManagerBackupNow').addEventListener('click', backupServerManager);
  $('#serverManagerBackupList').addEventListener('click', (event) => {
    const restore = event.target.closest('[data-server-backup-restore]');
    if (restore) {
      requestServerManagerRestore(restore.dataset.serverBackupRestore);
      return;
    }
    const remove = event.target.closest('[data-server-backup-delete]');
    if (remove) requestServerManagerBackupDelete(remove.dataset.serverBackupDelete);
  });
  $('#runHealthCheck').addEventListener('click', runHealthCheck);
  $('#healthInstance').addEventListener('change', () => runHealthCheck());
  $('#healthReport').addEventListener('click', async (event) => {
    if (event.target.closest('#repairHealthReport')) {
      requestHealthRepair();
      return;
    }
    if (event.target.closest('#cleanupHealthArtifacts')) {
      cleanupHealthArtifacts();
      return;
    }
    const folder = event.target.closest('[data-health-folder]');
    if (!folder || !state.health.report) return;
    try {
      await window.aether.instances.openSubfolder(state.health.report.instanceId, folder.dataset.healthFolder);
    } catch (error) {
      showToast('无法打开目录', error.message, 'error');
    }
  });
  $('#refreshToolJava').addEventListener('click', async () => {
    $('#javaToolList').innerHTML = '<div class="backup-empty">正在检测 Java...</div>';
    await loadJavaRuntimes();
    renderJavaToolList();
  });
  $('#serverPingForm').addEventListener('submit', (event) => {
    event.preventDefault();
    pingServerFromTool();
  });
  $('#runToolLog').addEventListener('click', runLogTool);
  $('#querySeed').addEventListener('click', runSeedQuery);
  $('#toolSeedQuery').addEventListener('click', () => queryEmbeddedSeedMap());
  $('#seedMapSearchInline').addEventListener('click', () => queryEmbeddedSeedMap($('#toolSeedInput').value));
  $('#seedMapFullscreen').addEventListener('click', () => setSeedMapFullscreen(!$('.seed-map-panel')?.classList.contains('map-fullscreen')));
  window.aether.onSeedMapExpandRequest?.(() => setSeedMapFullscreen(true));
  $('#seedZoomIn').addEventListener('click', () => controlSeedMapZoom('in'));
  $('#seedZoomOut').addEventListener('click', () => controlSeedMapZoom('out'));
  $('#seedRandom').addEventListener('click', () => queryEmbeddedSeedMap(randomSeedValue()));
  $('#seedMapRetry').addEventListener('click', () => queryEmbeddedSeedMap($('#toolSeedInput').value));
  $('#seedMapCopy').addEventListener('click', async () => {
    if (!state.seedQueryData) return;
    try {
      await navigator.clipboard.writeText(state.seedQueryData.normalizedSeed);
      showToast('种子已复制', state.seedQueryData.normalizedSeed);
    } catch {
      showToast('复制种子失败', '请手动选择文本', 'error');
    }
  });
  $('#seedClearInput').addEventListener('click', () => {
    $('#toolSeedInput').value = '';
    $('#toolSeedInput').focus();
  });
  $('#seedHistoryClear').addEventListener('click', () => {
    state.seedHistory = [];
    saveSeedCollections();
    renderSeedCollections();
  });
  $('#seedHistoryList').addEventListener('click', (event) => {
    const use = event.target.closest('[data-seed-history-use]');
    if (use) { loadSeedCollectionEntry('history', use.dataset.seedHistoryUse); return; }
    const remove = event.target.closest('[data-seed-history-remove]');
    if (remove) removeSeedCollectionEntry('history', remove.dataset.seedHistoryRemove);
  });
  $('#seedFavoriteList').addEventListener('click', (event) => {
    const use = event.target.closest('[data-seed-favorite-use]');
    if (use) { loadSeedCollectionEntry('favorite', use.dataset.seedFavoriteUse); return; }
    const remove = event.target.closest('[data-seed-favorite-remove]');
    if (remove) removeSeedCollectionEntry('favorite', remove.dataset.seedFavoriteRemove);
  });
  $('#seedMapFavorite').addEventListener('click', toggleCurrentSeedFavorite);
  $('#seedMapShare').addEventListener('click', async () => {
    try {
      const info = state.seedQueryData || await window.aether.instances.seedInfo($('#toolSeedInput').value);
      const shareUrl = state.seedEmbeddedUrl || info.chunkbaseUrl;
      await navigator.clipboard.writeText(shareUrl);
      showToast('地图链接已复制', shareUrl);
    } catch (error) {
      showToast('复制地图链接失败', error.message || '请先加载一个种子', 'error');
    }
  });
  $('#toolSeedVersion').addEventListener('change', () => {
    const platform = $('#toolSeedVersion').value;
    $('#seedToolbarVersion').textContent = seedVersionLabel(platform);
    if (state.seedQueryData) {
      $('#seedMapStatus').textContent = '正在切换地图版本 · ' + seedVersionLabel(platform);
      queryEmbeddedSeedMap(state.seedQueryData.seedText || state.seedQueryData.normalizedSeed);
    }
  });
  $('#seedBiomeToggle').addEventListener('click', () => {
    const panel = $('#seedBiomePanel');
    const open = panel.classList.toggle('hidden') === false;
    if (open) requestAnimationFrame(() => { panel.scrollTop = 0; });
    $('#seedBiomeToggle').setAttribute('aria-expanded', String(open));
  });
  $('#seedBiomeClose').addEventListener('click', () => {
    $('#seedBiomePanel').classList.add('hidden');
    $('#seedBiomeToggle').setAttribute('aria-expanded', 'false');
  });
  $$('[data-biome-query]').forEach((button) => button.addEventListener('click', () => {
    $('#seedFeatureSearch').value = button.dataset.biomeQuery;
    $('#seedBiomePanel').classList.add('hidden');
    $('#seedBiomeToggle').setAttribute('aria-expanded', 'false');
    searchSeedMapFeatures();
  }));
  $('#seedFeatureSearchButton').addEventListener('click', searchSeedMapFeatures);
  $('#seedFeatureSuggestions').addEventListener('click', (event) => {
    const button = event.target.closest('[data-seed-feature-query]');
    if (!button) return;
    $('#seedFeatureSearch').value = button.dataset.seedFeatureQuery;
    $('#seedBiomePanel').classList.add('hidden');
    $('#seedBiomeToggle').setAttribute('aria-expanded', 'false');
    searchSeedMapFeatures();
  });
  $('#seedFeatureSearch').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      searchSeedMapFeatures();
    }
  });
  $('#toolSeedInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      queryEmbeddedSeedMap();
    }
  });
  $('#seedMapExternal').addEventListener('click', async () => {
    try {
      const info = state.seedQueryData || await window.aether.instances.seedInfo($('#toolSeedInput').value);
      await window.aether.system.openExternal(state.seedEmbeddedUrl || info.chunkbaseUrl);
    } catch (error) { showToast('无法打开浏览器地图', error.message, 'error'); }
  });
  $('#toolWorlds').addEventListener('click', () => {
    const instance = toolSelectedInstance();
    if (!instance) return showToast('请选择实例', '', 'error');
    state.detailInstanceId = instance.id;
    openWorldTools();
  });
  $('#toolModUpdates').addEventListener('click', () => {
    const instance = toolSelectedInstance();
    if (!instance) return showToast('请选择实例', '', 'error');
    if (!['fabric', 'forge', 'neoforge'].includes(instance.loader)) return showToast('该实例不支持模组', '请选择 Fabric、Forge 或 NeoForge 实例', 'error');
    state.modManager.instanceId = instance.id;
    state.modManager.installed = [];
    state.modManager.updates = [];
    checkInstalledModUpdates({ open: true });
  });
  $('#toolImportMods').addEventListener('click', () => {
    const instance = toolSelectedInstance();
    if (!instance) return showToast('请选择实例', '', 'error');
    if (!['fabric', 'forge', 'neoforge'].includes(instance.loader)) return showToast('该实例不支持模组', '请选择 Fabric、Forge 或 NeoForge 实例', 'error');
    state.modManager.instanceId = instance.id;
    state.modManager.installed = [];
    importLocalModsFromDialog();
  });
  $('#toolHealth').addEventListener('click', () => {
    const instance = toolSelectedInstance();
    if (!instance) return showToast('请选择实例', '', 'error');
    openHealthTool(instance.id);
  });
  const seedMapFrame = $('#seedMapFrame');
  if (seedMapFrame) {
    seedMapFrame.addEventListener('did-start-loading', () => {
      if (!state.seedQueryData) return;
      $('#seedMapStatus').textContent = '正在连接种子地图...';
      setSeedMapLoading('正在连接种子地图', '准备 Chunkbase 地图资源');
    });
    seedMapFrame.addEventListener('did-stop-loading', () => {
      if (!state.seedQueryData) return;
      $('#seedMapStatus').textContent = '正在定位地图区域...';
      setSeedMapLoading('正在整理地图界面', '移除页面干扰并适配启动器窗口');
      setTimeout(() => window.aether.system.isolateSeedMap().catch(() => {}), 1200);
    });
    seedMapFrame.addEventListener('did-fail-load', (event) => {
      if (!state.seedQueryData) return;
      setSeedMapError((event.errorDescription || event.errorCode || '网络错误') + '；也可使用左侧浏览器按钮打开');
    });
  }
  $('#openSavesFolder').addEventListener('click', () => {
    if (!state.worldInstanceId) return;
    window.aether.instances.openSubfolder(state.worldInstanceId, 'saves').catch((error) => showToast('无法打开存档目录', error.message, 'error'));
  });
  $('#worldList').addEventListener('click', async (event) => {
    const pinButton = event.target.closest('[data-pin-world]');
    if (pinButton) {
      await togglePinnedWorld(pinButton.dataset.pinInstance, pinButton.dataset.pinWorld, pinButton.dataset.worldPinned !== 'true');
      return;
    }
    const copyButton = event.target.closest('[data-copy-world-seed]');
    if (copyButton) {
      try { await navigator.clipboard.writeText(copyButton.dataset.copyWorldSeed); showToast('世界种子已复制', copyButton.dataset.copyWorldSeed); }
      catch { showToast('复制种子失败', '请手动选择', 'error'); }
      return;
    }
    const mapButton = event.target.closest('[data-world-map]');
    if (mapButton) { const instance = state.instances.find((item) => item.id === state.worldInstanceId); openSeedMap(mapButton.dataset.worldMap, instance?.mcVersion || null); return; }
    const backupButton = event.target.closest('[data-backup-world]');
    if (backupButton) backupWorldFromButton(backupButton);
  });
  $('#detailExport').addEventListener('click', exportDetailInstance);
  $('#detailBackup').addEventListener('click', openBackupModal);
  $('#detailDiagnose').addEventListener('click', () => {
    if (!state.detailInstanceId) return;
    const id = state.detailInstanceId;
    closeModal('instanceDetailModal');
    openCrashDiagnosis(id);
  });
  $('#createBackup').addEventListener('click', createInstanceBackupFromModal);
  $('#openBackupFolder').addEventListener('click', () => {
    if (!state.backupRoot) return;
    window.aether.system.openPath(state.backupRoot).catch((error) => showToast('无法打开备份目录', error.message, 'error'));
  });
  $('#backupList').addEventListener('click', (event) => {
    const button = event.target.closest('[data-restore-backup]');
    if (button) confirmRestoreBackup(button.dataset.restoreBackup);
  });
  $('#diagnosticOpenLog').addEventListener('click', () => {
    if (!state.diagnosticLogPath) return;
    window.aether.system.openPath(state.diagnosticLogPath).catch((error) => showToast('无法打开日志', error.message, 'error'));
  });
  $('#modInstalledFilter').addEventListener('click', (event) => {
    const button = event.target.closest('[data-mod-filter]');
    if (!button) return;
    state.modManager.filter = button.dataset.modFilter;
    $$('#modInstalledFilter button').forEach((item) => item.classList.toggle('active', item === button));
    renderInstalledMods();
  });
  $('#modManagerOpenCenter').addEventListener('click', () => openModCenterFromManager(state.modManager.instanceId));
  $('#modFilter').addEventListener('input', renderInstalledMods);
  $('#refreshMods').addEventListener('click', loadInstalledMods);
  $('#checkModUpdates').addEventListener('click', () => checkInstalledModUpdates({ open: true }));
  $('#refreshModUpdates').addEventListener('click', () => checkInstalledModUpdates({ open: false }));
  $('#seedQueryResult').addEventListener('click', async (event) => {
    if (event.target.closest('#copyQuerySeed') && state.seedQueryData) {
      try { await navigator.clipboard.writeText(state.seedQueryData.normalizedSeed); showToast('种子已复制', state.seedQueryData.normalizedSeed); }
      catch { showToast('复制种子失败', '请手动选择', 'error'); }
    }
    if (event.target.closest('#openEmbeddedSeedMap') && state.seedQueryData) openEmbeddedSeedMap(state.seedQueryData.normalizedSeed);
    if (event.target.closest('#openSeedmap') && state.seedQueryData) window.aether.system.openExternal(state.seedQueryData.seedmapUrl).catch((error) => showToast('无法打开种子地图', error.message, 'error'));
  });
  $('#updateAllMods').addEventListener('click', updateAllModEntries);
  $('#openModsFolder').addEventListener('click', () => {
    if (!state.modManager.instanceId) return;
    window.aether.instances.openSubfolder(state.modManager.instanceId, 'mods')
      .catch((error) => showToast('无法打开模组目录', error.message, 'error'));
  });
  $('#confirmDelete').addEventListener('click', async () => {
    if (typeof state.confirmAction !== 'function') return;
    const button = $('#confirmDelete');
    button.disabled = true;
    try {
      await state.confirmAction();
      closeModal('confirmModal');
      state.confirmAction = null;
    } catch (error) {
      showToast('操作失败', error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
  document.addEventListener('dragstart', (event) => {
    if (event.target instanceof HTMLImageElement || event.target.closest?.('img')) {
      event.preventDefault();
    }
  });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if ($('#commandPaletteModal').classList.contains('open')) closeModal('commandPaletteModal');
      else openCommandPalette();
      return;
    }
    const typing = /^(?:INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    const onToolPage = Boolean($('#page-tools')?.classList.contains('active') && state.toolsView !== 'overview');
    if (onToolPage && !typing && event.altKey && event.key === 'ArrowLeft' && !$('.modal-backdrop.open')) {
      event.preventDefault();
      switchToolsView('overview');
      return;
    }
    if (event.key === '/' && !typing && !$('.modal-backdrop.open')) {
      event.preventDefault();
      openCommandPalette();
      return;
    }
    if (event.key === 'Escape' && $('.seed-map-panel')?.classList.contains('map-fullscreen')) {
      setSeedMapFullscreen(false);
      return;
    }
    if (event.key === 'Escape') {
      const open = $('.modal-backdrop.open');
      if (open) closeModal(open);
      $$('.instance-menu').forEach((menu) => menu.classList.remove('open'));
      if (!open && onToolPage) {
        event.preventDefault();
        switchToolsView('overview');
        return;
      }
    }
  });
}
async function initialize() {
  ensureContentCenterShells();
  bindEvents();
  loadSeedCollections();
  bindSettingsEvents();
  bindMultiplayerEvents();
  bindAppEvents();
  try {
    const boot = await window.aether.bootstrap();
    state.settings = boot.settings;
    state.account = boot.account || { type: 'offline' };
    state.launcherVersion = String(boot.appVersion || state.launcherVersion).replace(/^v/i, '');
    renderLauncherUpdateState();
    refreshLauncherUpdates();
    state.versions = boot.versions?.versions || [];
    state.latest = boot.versions?.latest || null;
    state.selectedVersion = state.latest?.release || state.versions.find((version) => version.type === 'release')?.id || null;
    state.instances = boot.instances || [];
    const taskSnapshots = await window.aether.tasks.list().catch(() => []);
    for (const task of taskSnapshots) mergeTaskSnapshot(task);
    state.playHistory = boot.playHistory || [];
    state.java = Boolean(boot.java);
    state.running = new Set(state.instances.filter((instance) => instance.running).map((instance) => instance.id));
    applySettingsToUI();
    loadJavaRuntimes();
    renderAllInstances();
    if (taskSnapshots.length) {
      renderDownloadQueue();
      renderTaskDock();
    }
    renderMultiplayer();
    renderPlayCalendar();
    await refreshPinnedWorlds();
    renderVersionCatalogStats();
    renderVersionList();
    fillVersionSelect();
    if (state.selectedVersion) selectVersion(state.selectedVersion, false);
    const root = boot.gameRoot || '';
    $('#gameRootShort').textContent = root.length > 28 ? `…${root.slice(-26)}` : root || '打开本地文件夹';
    $('#settingsGameRoot').textContent = root || '默认游戏目录';
    if (boot.versions) {
      renderHome();
      if (!state.versions.length) await loadVersions(true);
    } else {
      await loadVersions(true);
    }
    if (boot.versionError) showToast('版本获取失败', boot.versionError, 'error');
    if (boot.accountStorage?.warning) showToast('本地账户未能恢复', '请重新登录一次；新版本会使用稳定的 Windows DPAPI 加密保存', 'error');
    if (!boot.java) showToast('未检测到 Java', '可在设置中手动指定 Java 路径', 'error');
  } catch (error) {
    state.bootError = error.message;
    showToast('启动器初始化失败', error.message, 'error');
    $('#versionList').innerHTML = `<div class="empty-inline" style="margin:8px"><div><strong>初始化失败</strong><p>${escapeHtml(error.message)}</p></div></div>`;
  }
}

initialize();
