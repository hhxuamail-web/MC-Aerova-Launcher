const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

function subscribeBatch(channel, callback) {
  const listener = (_event, payloads) => {
    if (!Array.isArray(payloads)) return;
    for (const payload of payloads) callback(payload);
  };
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('aether', {
  bootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  versions: (force = false) => ipcRenderer.invoke('versions:list', force),
  versionDetails: (versionId) => ipcRenderer.invoke('versions:details', versionId),
  tasks: {
    get: (taskId) => ipcRenderer.invoke('tasks:get', taskId),
    list: () => ipcRenderer.invoke('tasks:list'),
    pause: (taskId) => ipcRenderer.invoke('tasks:pause', taskId),
    resume: (taskId) => ipcRenderer.invoke('tasks:resume', taskId),
    cancel: (taskId) => ipcRenderer.invoke('tasks:cancel', taskId)
  },
  updates: {
    getState: () => ipcRenderer.invoke('updates:get-state'),
    check: () => ipcRenderer.invoke('updates:check'),
    dismiss: (version) => ipcRenderer.invoke('updates:dismiss', version),
    openDownload: () => ipcRenderer.invoke('updates:open-download'),
    openReleasePage: () => ipcRenderer.invoke('updates:open-release'),
    download: () => ipcRenderer.invoke('updates:download'),
    cancelDownload: () => ipcRenderer.invoke('updates:cancel-download'),
    installDownloaded: () => ipcRenderer.invoke('updates:install'),
    onState: (callback) => subscribe('update:state', callback),
    onDownloadProgress: (callback) => subscribe('update:download-progress', callback)
  },
  loaderVersions: (mcVersion, loader) => ipcRenderer.invoke('loaders:list', mcVersion, loader),
  javaRuntimes: () => ipcRenderer.invoke('java:list'),
  instances: {
    list: () => ipcRenderer.invoke('instances:list'),
    create: (payload) => ipcRenderer.invoke('instances:create', payload),
    remove: (id) => ipcRenderer.invoke('instances:delete', id),
    repair: (id) => ipcRenderer.invoke('instances:repair', id),
    setJava: (id, javaPath) => ipcRenderer.invoke('instances:set-java', id, javaPath),
    languages: (id) => ipcRenderer.invoke('instances:languages', id),
    setLanguage: (id, languageCode) => ipcRenderer.invoke('instances:set-language', id, languageCode),
    servers: (id) => ipcRenderer.invoke('instances:servers', id),
    saveServer: (id, payload) => ipcRenderer.invoke('instances:save-server', id, payload),
    deleteServer: (id, index) => ipcRenderer.invoke('instances:delete-server', id, index),
    setJvmArgs: (id, jvmArgs) => ipcRenderer.invoke('instances:set-jvm-args', id, jvmArgs),
    setMemory: (id, memory) => ipcRenderer.invoke('instances:set-memory', id, memory),
    prepareJava: (id) => ipcRenderer.invoke('java:prepare-instance', id),
    clone: (id) => ipcRenderer.invoke('instances:clone', id),
    exportArchive: (id) => ipcRenderer.invoke('instances:export', id),
    importArchive: () => ipcRenderer.invoke('instances:import'),
    createBackup: (id) => ipcRenderer.invoke('instances:backup', id),
    listBackups: (id) => ipcRenderer.invoke('instances:backups', id),
    restoreBackup: (id, backupPath) => ipcRenderer.invoke('instances:restore-backup', id, backupPath),
    diagnose: (id, code = null) => ipcRenderer.invoke('instances:diagnose', id, code),
    health: (id) => ipcRenderer.invoke('instances:health', id),
    repairHealth: (id) => ipcRenderer.invoke('instances:repair-health', id),
    cleanupHealth: (id) => ipcRenderer.invoke('instances:cleanup-health', id),
    listMods: (id) => ipcRenderer.invoke('instances:list-mods', id),
    importLocalMods: (id) => ipcRenderer.invoke('instances:import-local-mods', id),
    listWorlds: (id) => ipcRenderer.invoke('instances:list-worlds', id),
    backupWorld: (id, folderName) => ipcRenderer.invoke('instances:backup-world', id, folderName),
    worldBackups: (id) => ipcRenderer.invoke('instances:world-backups', id),
    backupAllWorlds: (id) => ipcRenderer.invoke('instances:backup-all-worlds', id),
    restoreWorldBackup: (id, backupPath) => ipcRenderer.invoke('instances:restore-world-backup', id, backupPath),
    safeModeStatus: (id) => ipcRenderer.invoke('instances:safe-mode-status', id),
    disableMods: (id) => ipcRenderer.invoke('instances:disable-mods', id),
    restoreMods: (id) => ipcRenderer.invoke('instances:restore-mods', id),
    launchSafeMode: (id, overrides) => ipcRenderer.invoke('instances:launch-safe-mode', id, overrides),
    seedInfo: (value) => ipcRenderer.invoke('instances:seed-info', value),
    setModEnabled: (id, fileName, enabled) => ipcRenderer.invoke('instances:set-mod-enabled', id, fileName, enabled),
    deleteMod: (id, fileName) => ipcRenderer.invoke('instances:delete-mod', id, fileName),
    details: (id) => ipcRenderer.invoke('instances:details', id),
    readLog: (id) => ipcRenderer.invoke('instances:read-log', id),
    openSubfolder: (id, name) => ipcRenderer.invoke('instances:open-subfolder', id, name),
    launch: (id, overrides) => ipcRenderer.invoke('instances:launch', id, overrides),
    openFolder: (id) => ipcRenderer.invoke('instances:open-folder', id)
  },
  settings: {
    update: (patch) => ipcRenderer.invoke('settings:update', patch),
    pickDirectory: (type) => ipcRenderer.invoke('settings:pick-directory', type),
    detectJava: () => ipcRenderer.invoke('settings:detect-java'),
    testSources: () => ipcRenderer.invoke('settings:test-sources')
  },
  tools: {
    optimizeMemory: () => ipcRenderer.invoke('tools:optimize-memory'),
    pingServer: (address) => ipcRenderer.invoke('tools:ping-server', address),
    listServers: () => ipcRenderer.invoke('tools:list-servers'),
    createServer: (payload) => ipcRenderer.invoke('tools:create-server', payload),
    openServerFolder: (folderName) => ipcRenderer.invoke('tools:open-server-folder', folderName),
    startServer: (folderName) => ipcRenderer.invoke('tools:start-server', folderName),
    setServerOnlineMode: (folderName, onlineMode) => ipcRenderer.invoke('tools:set-server-online-mode', folderName, onlineMode),
    serverDetails: (folderName) => ipcRenderer.invoke('tools:server-details', folderName),
    saveServerSettings: (folderName, patch) => ipcRenderer.invoke('tools:save-server-settings', folderName, patch),
    backupServer: (folderName) => ipcRenderer.invoke('tools:backup-server', folderName),
    serverBackups: (folderName) => ipcRenderer.invoke('tools:server-backups', folderName),
    restoreServerBackup: (folderName, backupPath) => ipcRenderer.invoke('tools:restore-server-backup', folderName, backupPath),
    deleteServerBackup: (folderName, backupPath) => ipcRenderer.invoke('tools:delete-server-backup', folderName, backupPath)
  },
  worlds: {
    listPinned: () => ipcRenderer.invoke('worlds:pinned-list'),
    setPinned: (payload) => ipcRenderer.invoke('worlds:set-pinned', payload)
  },
  playHistory: {
    list: () => ipcRenderer.invoke('history:list')
  },
  multiplayer: {
    status: () => ipcRenderer.invoke('multiplayer:status'),
    start: () => ipcRenderer.invoke('multiplayer:start'),
    state: () => ipcRenderer.invoke('multiplayer:state'),
    createRoom: (payload) => ipcRenderer.invoke('multiplayer:create-room', payload),
    joinRoom: (payload) => ipcRenderer.invoke('multiplayer:join-room', payload),
    reset: () => ipcRenderer.invoke('multiplayer:reset'),
    stop: () => ipcRenderer.invoke('multiplayer:stop'),
    openUi: () => ipcRenderer.invoke('multiplayer:open-ui'),
    launchServer: (instanceId, address) => ipcRenderer.invoke('multiplayer:launch-server', instanceId, address),
    onStatus: (callback) => subscribe('multiplayer:status', callback)
  },
  microsoft: {
    account: () => ipcRenderer.invoke('microsoft:account'),
    refresh: () => ipcRenderer.invoke('microsoft:account-refresh'),
    startLogin: () => ipcRenderer.invoke('microsoft:login-start'),
    cancelLogin: () => ipcRenderer.invoke('microsoft:login-cancel'),
    logout: () => ipcRenderer.invoke('microsoft:logout'),
    onLoginComplete: (callback) => subscribe('microsoft:login-complete', callback),
    onLoginError: (callback) => subscribe('microsoft:login-error', callback)
  },
  modrinth: {
    search: (payload) => ipcRenderer.invoke('modrinth:search', payload),
    details: (projectIdOrPayload) => ipcRenderer.invoke('modrinth:details', projectIdOrPayload),
    searchMods: (payload) => ipcRenderer.invoke('modrinth:search-mods', payload),
    searchContent: (payload) => ipcRenderer.invoke('modrinth:search-content', payload),
    contentDetails: (payload) => ipcRenderer.invoke('modrinth:content-details', payload),
    installContent: (payload) => ipcRenderer.invoke('modrinth:install-content', payload),
    modDetails: (payload) => ipcRenderer.invoke('modrinth:mod-details', payload),
    modPlan: (payload) => ipcRenderer.invoke('modrinth:mod-plan', payload),
    image: (url) => ipcRenderer.invoke('modrinth:image', url),
    installMod: (payload) => ipcRenderer.invoke('modrinth:install-mod', payload),
    checkUpdates: (instanceId) => ipcRenderer.invoke('modrinth:check-updates', instanceId),
    updateMod: (payload) => ipcRenderer.invoke('modrinth:update-mod', payload),
    install: (payload) => ipcRenderer.invoke('modrinth:install', payload)
  },
  system: {
    openPath: (target) => ipcRenderer.invoke('system:open-path', target),
    openExternal: (url) => ipcRenderer.invoke('system:open-external', url),
    gameRoot: () => ipcRenderer.invoke('system:game-root'),
    openTaskLog: () => ipcRenderer.invoke('system:open-task-log'),
    isolateSeedMap: () => ipcRenderer.invoke('seedmap:isolate'),
    zoomSeedMap: (direction) => ipcRenderer.invoke('seedmap:zoom', direction),
    searchSeedMapFeatures: (query) => ipcRenderer.invoke('seedmap:search-features', query)
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    onMaximized: (callback) => subscribe('window:maximized', callback)
  },
  onTask: (callback) => subscribeBatch('task:update-batch', callback),
  onGameLog: (callback) => subscribe('game:log', callback),
  onGameStarted: (callback) => subscribe('game:started', callback),
  onGameExit: (callback) => subscribe('game:exit', callback),
  onGameError: (callback) => subscribe('game:error', callback),
  onSeedMapReady: (callback) => subscribe('seed-map-ready', callback),
  onSeedMapExpandRequest: (callback) => subscribe('seed-map-expand-request', callback)
});
