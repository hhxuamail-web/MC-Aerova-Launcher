const fs = require('fs/promises');
const path = require('path');

async function main() {
  const root = process.cwd();
  const [pkgText, html, css, readability, desktopCss, updateDialogCss, renderer, main] = await Promise.all([
    fs.readFile(path.join(root, 'package.json'), 'utf8'),
    fs.readFile(path.join(root, 'src', 'renderer', 'index.html'), 'utf8'),
    fs.readFile(path.join(root, 'src', 'renderer', 'styles.css'), 'utf8'),
    fs.readFile(path.join(root, 'src', 'renderer', 'readability.css'), 'utf8'),
    fs.readFile(path.join(root, 'src', 'renderer', 'desktop-ui.css'), 'utf8'),
    fs.readFile(path.join(root, 'src', 'renderer', 'update-dialog.css'), 'utf8'),
    fs.readFile(path.join(root, 'src', 'renderer', 'renderer.js'), 'utf8'),
    fs.readFile(path.join(root, 'src', 'main', 'main.js'), 'utf8')
  ]);
  const pkg = JSON.parse(pkgText);
  if (pkg.version !== '2.2.2-fixed') throw new Error('UI 发布版本必须为 2.2.2-fixed');
  const htmlChecks = [
    ['class="ui-v2"', '缺少 2.0 界面作用域'],
    ['class="app-body"', '缺少应用主体布局'],
    ['./assets/harmonyos-sans.css', '缺少 HarmonyOS Sans 离线字体样式'],
    ['href="desktop-ui.css"', '缺少 Codex 风格桌面端样式'],
    ['href="update-dialog.css"', '缺少独立更新弹窗样式'],
    ['data-theme="dark"', '缺少深色主题选项'],
    ['data-theme="light"', '缺少浅色主题选项'],
    ['class="sidebar"', '缺少左侧导航布局'],
    ['class="sidebar-nav"', '缺少侧栏主导航'],
    ['class="dashboard-grid"', '缺少首页仪表盘布局'],
    ['id="commandPaletteTrigger"', '缺少命令面板入口'],
    ['id="commandPaletteModal"', '缺少全局命令面板'],
    ['id="heroDeckLaunch"', '缺少首页快捷启动台'],
    ['id="heroDeckFeatured"', '缺少首页最近实例卡片'],
    ['id="toolHealth"', '缺少实例维护体检与修复入口'],
    ['class="setup-world-card"', '缺少创建实例预览卡片'],
    ['class="setup-form-surface"', '缺少创建实例配置面板'],
    ['id="downloadWizardStepLabel"', '缺少创建向导步骤提示'],
    ['id="checkLauncherUpdate"', '缺少设置页检查更新入口'],
    ['id="toolboxServerBuilder"', '缺少服务器页一键开服入口'],
    ['id="toolboxServerManager"', '缺少服务器页服务器管家入口'],
    ['id="toolboxServerPing"', '缺少服务器页服务器状态入口'],
    ['id="toolboxBack"', '缺少工作台返回一级菜单按钮'],
    ['id="toolsOverviewView"', '缺少工具箱总览视图'],
    ['id="toolsJavaView"', '缺少 Java 运行环境独立页面'],
    ['id="toolsLogsView"', '缺少日志诊断独立页面'],
    ['id="toolsSafeView"', '缺少安全模式独立页面'],
    ['id="toolsMemoryView"', '缺少内存优化独立页面'],
    ['id="toolsVaultView"', '缺少存档时光机独立页面'],
    ['id="toolsSeedView"', '缺少种子探索工作台视图'],
    ['id="seedHistoryList"', '缺少种子最近使用列表'],
    ['id="seedFavoriteList"', '缺少种子收藏列表'],
    ['id="seedMapFavorite"', '缺少种子收藏按钮'],
    ['id="seedMapShare"', '缺少种子地图分享按钮'],
    ['id="toolboxMemoryOptimize"', '缺少工具箱内存优化入口'],
    ['id="toolboxSeedExplorer"', '缺少工具总览种子预览入口'],
    ['id="runMemoryOptimize"', '缺少内存优化执行按钮'],
    ['id="optimizeMemoryBeforeLaunch"', '缺少启动前自动内存优化开关'],
    ['class="multiplayer-server-tool-grid"', '缺少服务器工具套件布局'],
    ['class="download-hub-context"', '缺少融合后的下载中心头部上下文'],
    ['id="downloadHubTarget"', '缺少融合后的下载中心目标状态'],
    ['id="discoverHeadline"', '缺少下载中心分页动态标题'],
    ['id="updateModal"', '缺少启动器更新面板'],
    ['class="modal update-modal" role="dialog" aria-modal="true"', '更新弹窗缺少独立对话框语义'],
    ['class="update-modal-body"', '更新弹窗缺少独立滚动正文区'],
    ['class="update-modal-grid"', '更新弹窗缺少发布说明与安装信息双栏布局'],
    ['class="update-version-card latest"', '更新弹窗缺少最新版本强调卡片'],
    ['class="update-modal-action-group"', '更新弹窗缺少底部操作分组'],
    ['id="updateDownload"', '缺少新版本下载安装按钮'],
    ['id="updateDownloadProgress"', '缺少更新下载进度区域'],
    ['id="updateCancelDownload"', '缺少更新下载取消按钮'],
    ['id="homeGreeting"', '缺少首页个性化问候'],
    ['class="hero-deck-actions"', '缺少首页双操作启动区'],
    ['class="metric-icon"', '缺少首页指标卡图标层级'],
    ['class="brand-signature"', '缺少首页品牌签名'],
    ['山有风，时小满', '缺少风满品牌语言'],
    ['class="panel brand-about-card"', '缺少设置页品牌信息卡'],
    ['<span class="brand-cn">风满启动器</span>', '标题栏缺少明确的启动器品类名称'],
    ['class="titlebar-mark"', '标题栏缺少回风品牌图标'],
    ['./assets/brand/hui-feng-mark-dark.svg', '缺少回风反白矢量资源']
  ];
  for (const [needle, message] of htmlChecks) {
    if (!html.includes(needle)) throw new Error(message);
  }
  if (html.includes('id="toolboxHealth"')) {
    throw new Error('实例体检仍残留在工具箱中');
  }
  if (html.includes('id="toolboxSubnav"')) {
    throw new Error('工具箱顶部不应保留与组件重复的选项卡');
  }
  for (const modalId of ['javaToolModal', 'logToolModal', 'safeModeModal', 'worldVaultModal', 'memoryOptimizeModal', 'diagnosticModal']) {
    if (html.includes(`id="${modalId}"`)) throw new Error(`工作台功能仍在使用弹窗：${modalId}`);
  }
  if (html.includes('VERSION INSTALLER') || html.includes('NEW WORKSPACE')) {
    throw new Error('创建实例界面重新出现了工程化英文标签');
  }
  if (html.includes('id="sidebarUpdateCard"')) {
    throw new Error('新版本入口不应重新出现在侧栏');
  }
  if (html.includes('class="mod-center-hero"')) {
    throw new Error('下载中心分页不应重新出现独立的大横幅');
  }
  if (html.includes('id="versionPill"') || html.includes('class="brand-generation"')) {
    throw new Error('标题栏不应重新显示版本号徽标');
  }
  if (html.includes('class="sidebar-section-label"') || html.includes('WORKSPACE')) {
    throw new Error('侧栏不应重新显示 WORKSPACE / 工作区标签');
  }
  if (html.includes('Aether Launcher') || html.includes('>AETHER<')) {
    throw new Error('可见界面仍残留旧品牌名称');
  }
  if (html.includes('满而未满，恰到好处')) {
    throw new Error('设置页品牌卡不应保留多余的长段说明文字');
  }
  if (html.includes('data-theme="ocean"') || html.includes('data-theme="lime"')) {
    throw new Error('主题选项应只保留深色与浅色');
  }
  const rendererChecks = [
    ['function commandPaletteCommands()', '缺少命令注册表'],
    ['function updateHeroDeck(', '缺少首页启动台更新逻辑'],
    ["event.key.toLowerCase() === 'k'", '缺少 Ctrl+K 快捷键'],
    ["addEventListener('dragstart'", '缺少图片拖拽拦截'],
    ['repairHealthReport', '缺少实例修复入口'],
    ['function updateCreateWorldPreview()', '缺少创建实例实时预览逻辑'],
    ['function refreshLauncherUpdates(', '缺少启动器更新检查逻辑'],
    ['function renderUpdateNotes(', '缺少更新说明结构化渲染逻辑'],
    ["window.aether.updates?.onState", '缺少启动器更新状态订阅'],
    ['async function startDownloadAndInstallUpdate()', '缺少软件内下载并安装逻辑'],
    ["window.aether.updates?.onDownloadProgress", '缺少更新下载进度订阅'],
    ['function updateHomeGreeting()', '缺少首页动态问候逻辑'],
    ['terracotta-idle-grid', '缺少联机房间双栏工作台'],
    ["$('.window-controls')?.addEventListener('click'", '缺少标题栏窗口控制事件委托'],
    ['function updateDownloadHubTarget(', '缺少下载中心头部动态状态逻辑'],
    ['function openMemoryOptimizeTool()', '缺少内存优化入口逻辑'],
    ['async function runMemoryOptimization()', '缺少内存优化执行逻辑'],
    ['window.aether.tools.optimizeMemory()', '缺少内存优化 IPC 调用'],
    ['function switchToolsView(', '缺少工作台页面切换逻辑'],
    ['function activateToolView(', '缺少工作台独立页面激活逻辑'],
    ['function openToolPage(', '缺少工作台页面导航逻辑'],
    ['#toolboxBack', '缺少工作台返回一级菜单交互'],
    ['function renderSeedCollections()', '缺少种子历史与收藏渲染逻辑'],
    ['function toggleCurrentSeedFavorite()', '缺少种子收藏交互逻辑'],
    ['function beginSeedMapLoadTimer()', '缺少种子地图慢加载提示逻辑']
  ];
  for (const [needle, message] of rendererChecks) {
    if (!renderer.includes(needle)) throw new Error(message);
  }
  const cssChecks = [
    ['风满 Aerova 2.0 — Graphite Studio UI', '缺少 2.0 全量视觉系统'],
    ['.sidebar {', '缺少侧栏布局样式'],
    ['.sidebar-nav', '缺少侧栏导航样式'],
    ['.dashboard-grid', '缺少仪表盘布局样式'],
    ['.command-palette', '缺少命令面板样式'],
    ['.task-foot-actions button', '缺少任务浮窗操作按钮布局'],
    ['.window-btn .maximize-icon', '缺少标题栏最大化图标样式'],
    ['cursor: pointer; pointer-events: auto; -webkit-app-region: no-drag;', '缺少标题栏按钮独立无拖拽命中区'],
    ['.segmented button.active', '缺少分段标签激活态样式'],
    ['.fine-print {', '缺少弹窗提示信息图标排版样式'],
    ['-webkit-user-drag: none', '缺少全局图片禁止拖拽样式'],
    ['prefers-reduced-motion', '缺少减少动态效果适配'],
    ['.setup-world-card {', '缺少创建实例预览卡样式'],
    ['.setup-form-surface {', '缺少创建实例新配置面板样式'],
    ['.update-modal {', '缺少启动器更新面板样式'],
    ['.launcher-update-status {', '缺少设置页更新状态样式'],
    ['.update-download-progress {', '缺少更新下载进度样式'],
    ['.metric-card-top {', '缺少首页指标卡大厂式层次'],
    ['color-mix(in srgb, var(--instance-color', '缺少实例卡主题联动样式'],
    ['.terracotta-idle-grid {', '缺少联机房间双栏布局样式'],
    ['.multiplayer-server-tool-grid {', '缺少服务器工具套件网格样式'],
    ['#page-discover .search-box {', '缺少下载中心统一紧凑搜索框样式'],
    ['#page-discover .mod-center-filters .select', '缺少下载中心紧凑下拉框样式'],
    ['.content-center-filters.has-world-filter {', '缺少数据包五列筛选布局样式'],
    ['.mod-center-card-title > strong', '缺少内容卡片标题与作者分行样式'],
    ['.modpack-center-actions, .mod-center-card-foot, .mod-center-card-actions { display: flex; gap: 7px; margin-top: auto;', '缺少内容卡片底部按钮对齐样式'],
    ['.download-hub-context {', '缺少融合后的下载中心头部样式'],
    ['.download-hub-target {', '缺少下载中心目标状态条样式'],
    ['.pagination-page.active:disabled', '缺少分页当前页提亮选中态'],
    ['.brand-signature {', '缺少品牌签名样式'],
    ['.brand-about-card {', '缺少设置页品牌信息卡样式'],
    ['--brand-accent-bright: #79cfc1;', '缺少回风品牌辅助色变量'],
    ['.titlebar-brand .titlebar-mark {', '缺少标题栏品牌图标样式'],
    ['--bg: #000;', '缺少纯黑应用背景'],
    ['"HarmonyOS Sans", "Segoe UI"', '缺少 HarmonyOS Sans 字体栈'],
    ['/* Pure black, flat and glow-free normalization. */', '缺少无光晕扁平规范'],
    ['box-shadow: none !important; text-shadow: none !important;', '缺少全局光晕禁用规则']
  ];
  for (const [needle, message] of cssChecks) {
    if (!css.includes(needle)) throw new Error(message);
  }
  const memoryCssChecks = [
    ['.memory-optimize-panel {', '缺少内存优化页面样式'],
    ['.memory-optimize-progress {', '缺少内存优化进度条样式'],
    ['.memory-optimize-stats {', '缺少内存优化统计卡样式'],
    ['.memory-optimize-panel.running .memory-optimize-orbit svg', '缺少内存优化运行动效'],
    ['/* Launcher update dialog is rebuilt in update-dialog.css without CSS zoom. */', '更新弹窗旧缩放规则未清理'],
    ['.seed-biome-panel { position: static;', '缺少群系列表完整展开样式'],
    ['.toolbox-back svg {', '缺少工作台返回按钮样式'],
    ['.tool-page-head {', '缺少工作台独立页面头部样式'],
    ['.logs-workbench-grid {', '缺少日志诊断工作台样式'],
    ['.seed-map-toolbar {', '缺少种子工作台工具栏样式'],
    ['.seed-history-list, .seed-favorite-list {', '缺少种子历史与收藏样式'],
    ['#modpackCenterBrowse,\n#modCenterBrowse,', '缺少下载中心分页模块间距']
  ];
  for (const [needle, message] of memoryCssChecks) {
    if (!readability.includes(needle)) throw new Error(message);
  }
  const desktopCssChecks = [
    ['@media (min-width: 1050px)', '缺少仅桌面端生效的布局规则'],
    [':root[data-theme="light"]', '缺少浅色主题样式'],
    ['--bg: #e3e5e8;', '缺少柔和浅灰页面画布'],
    ['--surface: #eef0f2;', '缺少降亮后的浅灰面板表面'],
    [':root[data-theme="light"] .chip-group { background: #dfe3e7 !important; border-color: #bfc4c9 !important; }', '浅色主题版本筛选条仍缺少适配'],
    [':root[data-theme="light"] .chip-group button.active { background: #e8f0fd !important; color: #1d4ed8 !important; box-shadow: inset 0 -2px #2563eb !important; }', '浅色主题筛选选中态样式不正确'],
    [':root[data-theme="light"] .create-version-toggle { background: #dfe3e7 !important; border-color: #bfc4c9 !important; }', '浅色主题创建实例版本筛选条缺少适配'],
    [':root[data-theme="light"] .command-search-row { background: #e4e8eb !important; border-bottom-color: #bfc4c9 !important; }', '浅色主题命令面板搜索栏仍缺少适配'],
    [':root[data-theme="light"] .command-item-icon { background: #e0e5e9 !important; border-color: #bec4ca !important; color: #2563eb !important; }', '浅色主题命令面板条目图标仍缺少适配'],
    [':root[data-theme="light"] .task-v3-item.running { border-color: #a9c1e5 !important; background: #e4edfb !important; background-image: none !important; }', '浅色主题任务列表仍缺少适配'],
    [':root[data-theme="light"] .account-identity-card { border-color: #b7cae6 !important; background: #e6eefb !important; background-image: none !important; }', '浅色主题账户弹窗仍缺少适配'],
    [':root[data-theme="light"] .setup-sidebar { border-right-color: #bfc5cb !important; background: #e6eaee !important; color: #181b1f !important; }', '浅色主题创建实例侧栏仍缺少适配'],
    [':root[data-theme="light"] .seed-control-label label,', '浅色主题种子工作台文字仍缺少适配'],
    ['.btn.primary { background: var(--lime) !important;', '缺少蓝色主按钮桌面样式'],
    ['.app-body { grid-template-columns: 228px minmax(0, 1fr); }', '缺少 Codex 风格桌面侧栏布局'],
    ['.theme-options { grid-template-columns: repeat(2, minmax(0, 240px)) !important; }', '缺少双主题选择布局']
  ];
  for (const [needle, message] of desktopCssChecks) {
    if (!desktopCss.includes(needle)) throw new Error(message);
  }
  const updateDialogCssChecks = [
    ['#updateModal.update-backdrop {', '缺少更新弹窗独立作用域'],
    ['align-items: center !important;', '更新弹窗未强制垂直居中'],
    ['justify-content: center !important;', '更新弹窗未强制水平居中'],
    ['width: min(1000px, calc(100vw - 64px));', '更新弹窗宽度不足'],
    ['font-size: 30px;', '更新弹窗标题字号不足'],
    ['font-size: 15px !important;', '更新弹窗副标题字号不足'],
    ['font-size: 16px;', '更新弹窗正文可读字号不足'],
    ['grid-template-columns: minmax(0, 1.5fr) minmax(290px, .86fr);', '更新弹窗双栏内容布局缺失'],
    [':root[data-theme="light"] #updateModal.update-backdrop {', '缺少更新弹窗浅色主题'],
    ['--update-bg: #edf0f2;', '更新弹窗浅色表面仍然过亮'],
    ['background: var(--update-accent) !important;', '更新主按钮未使用统一强调色']
  ];
  for (const [needle, message] of updateDialogCssChecks) {
    if (!updateDialogCss.includes(needle)) throw new Error(message);
  }
  if (/(?:^|[;{\s])zoom\s*:\s*0\./m.test(readability) || /(?:^|[;{\s])zoom\s*:\s*0\./m.test(updateDialogCss)) {
    throw new Error('更新弹窗不得再使用 CSS 缩放，以免文字发糊');
  }
  if (!main.includes("ipcMain.handle('tools:optimize-memory'")) {
    throw new Error('缺少内存优化主进程 IPC');
  }
  if (!main.includes('optimizeMemoryBeforeLaunchIfEnabled()')) {
    throw new Error('缺少启动前自动内存优化逻辑');
  }
  if (!main.includes("screenshotPage === 'ui-interaction-audit'")) {
    throw new Error('缺少 UI 交互验收入口');
  }
  if (!main.includes('function runLightAudit()') || !main.includes('LIGHT_SURFACE_AUDIT')) {
    throw new Error('缺少浅色主题自动审查入口');
  }
  if (!main.includes('setZoomFactor(UI_ZOOM_FACTOR)') || !main.includes('const UI_ZOOM_FACTOR = 0.85')) {
    throw new Error('缺少全局 85% 界面缩放');
  }
  console.log(JSON.stringify({
    ok: true,
    version: pkg.version,
    checks: {
      structure: htmlChecks.length,
      interactions: rendererChecks.length,
      visualSystem: cssChecks.length,
      updateDialog: updateDialogCssChecks.length
    }
  }, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
