const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const net = require('net');
const zlib = require('zlib');
const { spawn, execFile } = require('child_process');
const AdmZip = require('adm-zip');
const {
  resolveManifestUrl,
  resolveManifestUrls,
  resolveDownloadUrl,
  resolveDownloadUrls,
  ensureDownloadSourceOrder,
  probeDownloadSources,
  currentSourceOrder,
  sourceLabelForUrl,
  BMCLAPI_BASE,
  BMCLAPI_BASES,
  libraryPath,
  ruleAllows,
  osName,
  archName
} = require('./mirror');
const {
  fetchJson,
  fetchBuffer,
  fileExists,
  ensureDir,
  sha1File,
  verifyFile,
  downloadFile,
  runPool,
  formatBytes
} = require('./download');
const {
  assertInventoryComplete,
  inspectInventory,
  inventoryBytes,
  inventoryName
} = require('./download-inventory');
const { readServers, writeServers } = require('./server-list');

const FABRIC_META = 'https://meta.fabricmc.net/v2';
const NEOFORGE_MAVEN = 'https://maven.neoforged.net/releases/net/neoforged/neoforge';
const LAUNCHER_VERSION = require('../../package.json').version;
const JAVA_RUNTIME_MANIFEST = 'https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json';
const VERSION_MANIFEST_CACHE_MS = 10 * 60 * 1000;

function fabricMetaUrls(suffix, settings = {}) {
  return resolveDownloadUrls(`${FABRIC_META}${suffix}`, settings);
}

function inferJavaMajor(versionId, releaseTime) {
  const id = String(versionId || '').toLowerCase();
  if (/^(?:rd|a|b|c|inf|pre|alpha|beta)/.test(id)) return 8;
  const released = Date.parse(releaseTime || '');
  const match = /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(id);
  if (!match) {
    if (Number.isFinite(released) && released >= Date.parse('2025-09-30T00:00:00Z')) return 25;
    if (Number.isFinite(released) && released >= Date.parse('2024-04-23T00:00:00Z')) return 21;
    if (Number.isFinite(released) && released >= Date.parse('2021-11-30T00:00:00Z')) return 17;
    if (Number.isFinite(released) && released >= Date.parse('2021-06-08T00:00:00Z')) return 16;
    return 8;
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3] || 0);
  if (major > 1) return major >= 26 ? 25 : 21;
  if (minor >= 21) return 21;
  if (minor >= 18) return 17;
  if (minor === 20 && patch >= 5) return 21;
  if (minor === 17) return 16;
  if (Number.isFinite(released) && released >= Date.parse('2021-06-08T00:00:00Z') && minor >= 17) return 16;
  return 8;
}

function safeName(value) {
  return String(value || 'instance')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48) || 'instance';
}

function safeInstanceFolderName(value) {
  let name = safeName(value).replace(/[. ]+$/g, '');
  if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name += '-instance';
  return name.slice(0, 48).replace(/[. ]+$/g, '') || 'instance';
}

async function directoryExists(dirPath) {
  try {
    return (await fsp.stat(dirPath)).isDirectory();
  } catch {
    return false;
  }
}

async function pathExists(targetPath) {
  try {
    await fsp.lstat(targetPath);
    return true;
  } catch {
    return false;
  }
}

function connectTcp(host, port, timeout = 700) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeout, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

async function isTcpPortListening(port, timeout = 700) {
  const numericPort = Number(port);
  if (!Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) return false;
  if (await connectTcp('127.0.0.1', numericPort, timeout)) return true;
  return connectTcp('::1', numericPort, timeout);
}

function parseServerProperties(text) {
  const properties = {};
  for (const line of String(text || '').replace(/\r\n/g, '\n').split('\n')) {
    if (!line || /^\s*[#!]/.test(line)) continue;
    const separator = line.indexOf('=');
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    if (!key) continue;
    properties[key] = line.slice(separator + 1).trim();
  }
  return properties;
}

function updateServerProperties(text, updates) {
  const original = String(text || '');
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const lines = original.replace(/\r\n/g, '\n').split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  for (const [key, value] of Object.entries(updates || {})) {
    const safeKey = String(key || '').trim();
    if (!safeKey) continue;
    const safeValue = String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
    const escaped = safeKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matcher = new RegExp(`^\\s*${escaped}\\s*=`);
    const index = lines.findIndex((line) => matcher.test(line));
    if (index >= 0) lines[index] = `${safeKey}=${safeValue}`;
    else lines.push(`${safeKey}=${safeValue}`);
  }
  return lines.join(eol) + eol;
}

function propertyBoolean(properties, key, fallback) {
  const value = String(properties?.[key] ?? '').trim().toLowerCase();
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

function propertyInteger(value, fallback, minimum, maximum) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.max(minimum, Math.min(maximum, parsed));
}

function propertyEnum(value, allowed, fallback) {
  const normalized = String(value || '').trim().toLowerCase();
  return allowed.includes(normalized) ? normalized : fallback;
}

function safeServerWorldName(value) {
  const worldName = String(value || '').trim();
  if (!worldName || worldName === '.' || worldName === '..'
    || worldName.length > 80
    || /[. ]+$/.test(worldName)
    || /[\\/:*?"<>|]/.test(worldName)) {
    throw new Error('服务器世界目录名称无效');
  }
  return worldName;
}

async function serverIsListening(server, settings) {
  if (await isTcpPortListening(settings.port)) return true;
  const trackedPort = Number(server?.lastRunningPort);
  return Number.isInteger(trackedPort)
    && trackedPort >= 1
    && trackedPort <= 65535
    && trackedPort !== settings.port
    && await isTcpPortListening(trackedPort);
}

function serverSettingsFromProperties(properties, fallback = {}) {
  return {
    motd: String(properties.motd ?? fallback.motd ?? fallback.name ?? '').trim().slice(0, 120),
    port: propertyInteger(properties['server-port'], propertyInteger(fallback.port, 25565, 1, 65535), 1, 65535),
    maxPlayers: propertyInteger(properties['max-players'], 20, 1, 1000),
    difficulty: propertyEnum(properties.difficulty, ['peaceful', 'easy', 'normal', 'hard'], 'normal'),
    gamemode: propertyEnum(properties.gamemode, ['survival', 'creative', 'adventure', 'spectator'], 'survival'),
    viewDistance: propertyInteger(properties['view-distance'], 10, 3, 32),
    simulationDistance: propertyInteger(properties['simulation-distance'], 10, 3, 32),
    spawnProtection: propertyInteger(properties['spawn-protection'], 16, 0, 512),
    pvp: propertyBoolean(properties, 'pvp', true),
    whiteList: propertyBoolean(properties, 'white-list', false),
    enforceWhitelist: propertyBoolean(properties, 'enforce-whitelist', false),
    onlineMode: propertyBoolean(properties, 'online-mode', fallback.onlineMode !== false),
    enableCommandBlock: propertyBoolean(properties, 'enable-command-block', true)
  };
}

function windowedJavaExecutable(executable) {
  if (process.platform !== 'win32' || !/java\.exe$/i.test(String(executable || ''))) return executable;
  const candidate = path.join(path.dirname(executable), 'javaw.exe');
  return fs.existsSync(candidate) ? candidate : executable;
}

function asciiNativeBase(fallback) {
  if (process.platform !== 'win32') return fallback;
  const candidates = [
    path.join(os.tmpdir(), 'AetherLauncher', 'natives'),
    process.env.PUBLIC ? path.join(process.env.PUBLIC, 'Aether Launcher', 'natives') : '',
    process.env.ProgramData ? path.join(process.env.ProgramData, 'Aether Launcher', 'natives') : ''
  ].filter(Boolean);
  return candidates.find((candidate) => /^[\x00-\x7F]+$/.test(candidate)) || fallback;
}

function offlineUuid(name) {
  const hex = crypto.createHash('md5').update(`OfflinePlayer:${name}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-3${hex.slice(13, 16)}-${(parseInt(hex.slice(16, 18), 16) & 0x3f | 0x80).toString(16)}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

function readZipText(zip, names) {
  for (const name of names) {
    const entry = zip.getEntry(name)
      || zip.getEntries().find((item) => item.entryName.toLowerCase() === name.toLowerCase());
    if (!entry || entry.isDirectory) continue;
    try {
      return entry.getData().toString('utf8');
    } catch {}
  }
  return '';
}

function tomlString(block, key) {
  const escaped = String(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`^\\s*${escaped}\\s*=\\s*["']([^"']*)["']`, 'im').exec(block);
  return match ? match[1] : '';
}

function collectFabricProvidedIds(zip, depth = 0, provided = new Set()) {
  if (depth > 1) return provided;
  const fabricText = readZipText(zip, ['fabric.mod.json']);
  if (fabricText) {
    try {
      const data = JSON.parse(fabricText);
      const add = (value) => {
        const id = String(value || '').trim().toLowerCase();
        if (id) provided.add(id);
      };
      add(data.id);
      if (Array.isArray(data.provides)) data.provides.forEach(add);
      else if (data.provides && typeof data.provides === 'object') Object.keys(data.provides).forEach(add);
    } catch {}
  }
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory || !/^META-INF\/jars\/.+\.jar$/i.test(String(entry.entryName || ''))) continue;
    try {
      if (Number(entry.header?.size) > 16 * 1024 * 1024) continue;
      collectFabricProvidedIds(new AdmZip(entry.getData()), depth + 1, provided);
    } catch {}
  }
  return provided;
}

function parseModMetadata(zip, fileName) {
  const fabricText = readZipText(zip, ['fabric.mod.json']);
  if (fabricText) {
    const data = JSON.parse(fabricText);
    return {
      loader: 'fabric',
      id: String(data.id || '').trim(),
      name: String(data.name || data.id || fileName).trim(),
      version: String(data.version || '').trim(),
      provides: [...collectFabricProvidedIds(zip)],
      dependencies: Object.entries(data.depends || {}).map(([id, value]) => ({
        modId: id,
        version: Array.isArray(value) ? value.join(', ') : String(value || '*'),
        mandatory: true
      }))
    };
  }

  const neoForgeEntry = zip.getEntry('META-INF/neoforge.mods.toml')
    || zip.getEntries().find((item) => item.entryName.toLowerCase() === 'meta-inf/neoforge.mods.toml');
  const toml = readZipText(zip, ['META-INF/neoforge.mods.toml', 'META-INF/mods.toml']);
  if (toml) {
    const modBlocks = [...toml.matchAll(/\[\[mods\]\]([\s\S]*?)(?=\n\s*\[\[|$)/gi)].map((match) => match[1]);
    const primary = modBlocks[0] || toml;
    const dependencies = [];
    for (const match of toml.matchAll(/\[\[dependencies(?:\.[^\]]+)?\]\]([\s\S]*?)(?=\n\s*\[\[|$)/gi)) {
      const block = match[1];
      const modId = tomlString(block, 'modId');
      if (!modId) continue;
      const mandatoryValue = tomlString(block, 'mandatory').toLowerCase();
      if (mandatoryValue === 'false') continue;
      dependencies.push({
        modId,
        version: tomlString(block, 'versionRange') || '*',
        mandatory: true
      });
    }
    return {
      loader: neoForgeEntry ? 'neoforge' : 'forge',
      id: tomlString(primary, 'modId'),
      name: tomlString(primary, 'displayName') || tomlString(primary, 'modId') || fileName,
      version: tomlString(primary, 'version'),
      dependencies
    };
  }

  const legacyText = readZipText(zip, ['mcmod.info']);
  if (legacyText) {
    const data = JSON.parse(legacyText);
    const primary = Array.isArray(data) ? data[0] : data;
    return {
      loader: 'forge',
      id: String(primary?.modid || primary?.modId || '').trim(),
      name: String(primary?.name || primary?.modid || fileName).trim(),
      version: String(primary?.version || '').trim(),
      dependencies: []
    };
  }

  return { loader: 'unknown', id: '', name: fileName.replace(/\.jar$/i, ''), version: '', dependencies: [] };
}

function libraryKey(library) {
  const parts = String(library.name || '').split(':');
  return parts.length >= 2 ? `${parts[0]}:${parts[1]}:${parts[3] || ''}` : library.name || library.downloads?.artifact?.path || '';
}

function dedupeLibraries(libraries) {
  const selected = new Map();
  for (const library of libraries || []) {
    const key = libraryKey(library);
    const existing = selected.get(key);
    if (!existing) {
      selected.set(key, library);
      continue;
    }
    const existingAllowed = ruleAllows(existing.rules) && nativeArchAllows(existing);
    const nextAllowed = ruleAllows(library.rules) && nativeArchAllows(library);
    if (!existingAllowed || nextAllowed) selected.set(key, library);
  }
  return [...selected.values()];
}

function javaMajorFromVersion(output) {
  const match = /version\s+"(\d+)(?:\.(\d+))?/.exec(String(output || ''));
  if (!match) return null;
  return Number(match[1] === '1' ? match[2] : match[1]);
}

function runtimePlatform() {
  if (process.platform === 'win32') return process.arch === 'arm64' ? 'windows-arm64' : 'windows-x64';
  if (process.platform === 'darwin') return process.arch === 'arm64' ? 'mac-os-arm64' : 'mac-os';
  return process.arch === 'arm64' ? 'linux-arm64' : 'linux';
}

function nativeArchAllows(library) {
  const name = String(library.name || library.downloads?.artifact?.path || '');
  const match = /natives-(windows|macos|linux|osx)(?:-(arm64|x86))?(?::|$)/.exec(name);
  if (!match) return true;
  const arch = match[2];
  if (arch === 'arm64') return process.arch === 'arm64';
  if (arch === 'x86') return process.arch === 'ia32';
  return process.arch === 'x64' || process.arch === 'ia32';
}

function canonicalUuid(value) {
  const hex = String(value || '').replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) return String(value || '');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function splitCommandLineArguments(value) {
  const input = String(value || '').trim();
  if (!input) return [];
  const args = [];
  let current = '';
  let quote = '';
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quote) {
      if (char === quote) {
        quote = '';
      } else if (char === '\\' && input[index + 1] === quote) {
        current += quote;
        index += 1;
      } else {
        current += char;
      }
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (/\s/.test(char)) {
      if (current) {
        args.push(current);
        current = '';
      }
    } else {
      current += char;
    }
  }
  if (current) args.push(current);
  return args;
}

function startOfDay(timestamp) {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function archiveSafeRelative(entryName) {
  const normalized = String(entryName || '').replace(/\\/g, '/').replace(/^\.\/+/, '');
  if (!normalized || normalized === '.') return '';
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized) || normalized.split('/').includes('..')) {
    throw new Error('压缩包包含不安全的文件路径');
  }
  return normalized;
}

function readNbt(buffer) {
  let offset = 0;
  const need = (length) => {
    if (offset + length > buffer.length) throw new Error('NBT 数据不完整');
  };
  const readU8 = () => { need(1); return buffer.readUInt8(offset++); };
  const readI16 = () => { need(2); const value = buffer.readInt16BE(offset); offset += 2; return value; };
  const readI32 = () => { need(4); const value = buffer.readInt32BE(offset); offset += 4; return value; };
  const readI64 = () => { need(8); const value = buffer.readBigInt64BE(offset); offset += 8; return value.toString(); };
  const readF32 = () => { need(4); const value = buffer.readFloatBE(offset); offset += 4; return value; };
  const readF64 = () => { need(8); const value = buffer.readDoubleBE(offset); offset += 8; return value; };
  const readString = () => {
    const length = buffer.readUInt16BE(offset);
    offset += 2;
    need(length);
    const value = buffer.toString('utf8', offset, offset + length);
    offset += length;
    return value;
  };
  const readPayload = (type) => {
    if (type === 1) { need(1); return buffer.readInt8(offset++); }
    if (type === 2) return readI16();
    if (type === 3) return readI32();
    if (type === 4) return readI64();
    if (type === 5) return readF32();
    if (type === 6) return readF64();
    if (type === 7) { const length = readI32(); if (length < 0) throw new Error('NBT 字节数组无效'); need(length); const value = buffer.subarray(offset, offset + length); offset += length; return Buffer.from(value); }
    if (type === 8) return readString();
    if (type === 9) {
      const itemType = readU8();
      const length = readI32();
      if (length < 0 || length > 1000000) throw new Error('NBT 列表长度无效');
      const list = [];
      for (let index = 0; index < length; index += 1) list.push(readPayload(itemType));
      return list;
    }
    if (type === 10) {
      const compound = {};
      while (true) {
        const childType = readU8();
        if (childType === 0) break;
        const name = readString();
        compound[name] = readPayload(childType);
      }
      return compound;
    }
    if (type === 11) { const length = readI32(); if (length < 0) throw new Error('NBT 整型数组无效'); const value = []; for (let index = 0; index < length; index += 1) value.push(readI32()); return value; }
    if (type === 12) { const length = readI32(); if (length < 0) throw new Error('NBT 长整型数组无效'); const value = []; for (let index = 0; index < length; index += 1) value.push(readI64()); return value; }
    throw new Error('未知 NBT 标签类型 ' + type);
  };
  const type = readU8();
  if (type !== 10) throw new Error('level.dat 根标签不是 Compound');
  readString();
  const value = readPayload(10);
  return { value };
}

function levelSeed(level) {
  const data = level?.Data || level?.value?.Data || {};
  const worldGen = data.WorldGenSettings || {};
  const candidate = worldGen.seed ?? worldGen.value?.seed ?? data.Seed;
  return candidate === undefined || candidate === null ? null : String(candidate);
}

function javaStringSeed(value) {
  let hash = 0;
  for (const char of String(value)) {
    const code = char.codePointAt(0);
    hash = (Math.imul(31, hash) + code) | 0;
  }
  return String(hash);
}

function querySeedInfo(value) {
  const input = String(value ?? '').trim();
  if (!input) throw new Error('请输入世界种子');
  let normalized = input;
  if (/^[-+]?\d+$/.test(input)) {
    try { normalized = BigInt(input).toString(); } catch {}
  } else {
    normalized = javaStringSeed(input);
  }
  const encoded = encodeURIComponent(normalized);
  return {
    input,
    normalizedSeed: normalized,
    seedText: input,
    chunkbaseUrl: 'https://www.chunkbase.com/apps/seed-map#seed=' + encoded,
    seedmapUrl: 'https://mcseedmap.net/?seed=' + encoded
  };
}

function analyzeCrashLog(logText, exitCode = null) {
  const text = String(logText || '').slice(-250000);
  const findings = [];
  const suggestions = [];
  const add = (severity, title, detail, evidence) => {
    if (findings.some((item) => item.title === title)) return;
    findings.push({ severity, title, detail, evidence: String(evidence || '').trim().slice(0, 500) });
  };
  const firstMatch = (pattern) => text.match(pattern);

  let match = firstMatch(/java\.lang\.OutOfMemoryError|Java heap space|Could not reserve enough space|unable to allocate \d+ bytes|insufficient memory/i);
  if (match) {
    add('critical', '内存不足或内存分配失败', '游戏没有获得足够的连续内存，或当前内存设置与系统可用内存冲突。', match[0]);
    suggestions.push('关闭占用内存较高的程序，并适当调整启动内存。');
    suggestions.push('不要将内存设置到超过系统实际可用容量。');
  }

  match = firstMatch(/UnsupportedClassVersionError|class file version|Unsupported major\.minor version|requires Java (?:\d+|version)|Java version .* not supported/i);
  if (match) {
    add('critical', 'Java 版本不兼容', '当前 Java 版本与 Minecraft 或模组加载器要求的版本不一致。', match[0]);
    suggestions.push('在启动设置中切换到与实例版本匹配的 Java。');
  }

  match = firstMatch(/Unsupported JNI version detected|JNI version|native library.*incompatible|UnsatisfiedLinkError/i);
  if (match) {
    add('critical', 'Java 与本地库不兼容', '日志显示 JNI 或本地运行库与当前 Java 版本不匹配。', match[0]);
    suggestions.push('切换到实例要求的 Java，并清理旧的 Natives 后重新启动。');
  }

  match = firstMatch(/Could not create the Java Virtual Machine|Error occurred during initialization of VM|Invalid maximum heap size|Too small initial heap|Unrecognized VM option/i);
  if (match) {
    add('critical', 'JVM 参数或内存设置无效', 'Java 虚拟机在启动阶段拒绝当前内存或 JVM 参数。', match[0]);
    suggestions.push('清除附加 JVM 参数，并恢复为自动匹配的 Java 与合理内存值。');
  }

  match = firstMatch(/NoClassDefFoundError:\s*org\/lwjgl\/|ClassNotFoundException:\s*org\.lwjgl\./i);
  if (match) {
    add('critical', '旧版游戏运行库未加载', 'Minecraft 1.13 以下的 LWJGL 2 核心库未进入启动类路径，通常是平台专用库去重错误或运行库文件缺失。', match[0]);
    suggestions.push('更新到已修复旧版 classpath 的 Aether Launcher。');
    suggestions.push('执行实例修复，并在下载列表中确认 LWJGL 2 核心库完整性。');
  }

  match = firstMatch(/Mixin apply failed|MixinTransformerError|Incompatible mod set|Mod resolution|Missing or unsupported mandatory dependencies|Duplicate mods|NoSuchMethodError|NoClassDefFoundError/i);
  if (match && !findings.some((item) => item.title === '旧版游戏运行库未加载')) {
    add('critical', '模组冲突或缺少前置', '日志显示模组注入、依赖解析或类加载失败。', match[0]);
    suggestions.push('禁用最近安装的模组，并检查模组前置依赖与加载器版本。');
    suggestions.push('不要把 Fabric 模组放进 Forge/NeoForge 实例，反之亦然。');
  }

  match = firstMatch(/GLFW error|Failed to create window|Pixel format not accelerated|OpenGL|RenderSystem|LWJGL.*failed|EXCEPTION_ACCESS_VIOLATION/i);
  if (match) {
    add('warning', '图形驱动或渲染环境异常', '日志包含 OpenGL、GLFW、LWJGL 或显卡驱动错误。', match[0]);
    suggestions.push('更新显卡驱动，并尝试关闭光影或高性能渲染模组。');
  }

  match = firstMatch(/AccessDeniedException|Permission denied|拒绝访问|另一个程序正在使用此文件/i);
  if (match) {
    add('warning', '文件访问权限冲突', '游戏目录中的文件被占用，或启动器没有足够权限访问。', match[0]);
    suggestions.push('关闭占用游戏目录的程序，并避免将实例放在受保护的系统目录。');
  }

  match = firstMatch(/Could not find or load main class|ClassNotFoundException|NoClassDefFoundError|Unable to access jarfile/i);
  if (match) {
    add('warning', '启动依赖缺失', '游戏主类、运行库或版本 JAR 可能缺失或损坏。', match[0]);
    suggestions.push('重新下载或修复实例版本文件。');
  }

  if (exitCode !== null && Number(exitCode) !== 0 && !findings.length) {
    add('warning', '游戏异常退出', '退出代码为 ' + exitCode + '，但日志中没有识别到明确的单一原因。', '');
    suggestions.push('展开下方日志，查找第一个 Exception、Caused by 或 ERROR。');
  }
  if (!text.trim()) {
    add('info', '没有可分析的启动日志', '该实例尚未产生日志，或日志文件不存在。', '');
    suggestions.push('先启动一次游戏，再重新检查诊断。');
  }
  if (exitCode !== null && Number(exitCode) === 0 && !findings.length) {
    add('info', '游戏正常退出', '未检测到崩溃特征。', '');
  }

  const logLines = text.split(/\r?\n/).filter(Boolean);
  const errorLines = logLines.filter((line) => /ERROR|FATAL|Exception|Caused by|OutOfMemory|crash|failed|错误|异常/i.test(line)).slice(-16);
  const excerpt = (errorLines.length ? errorLines : logLines.slice(-16)).join('\n').slice(-8000);
  return {
    exitCode,
    summary: findings[0]?.title || '未发现明确错误',
    findings,
    suggestions: [...new Set(suggestions)],
    excerpt,
    logAvailable: Boolean(text.trim())
  };
}

class MinecraftService {
  constructor({ root, instanceRoot, getSettings, tasks, send, accountService = null }) {
    this.root = root;
    this.instanceRoot = instanceRoot;
    this.getSettings = getSettings;
    this.tasks = tasks;
    this.send = send;
    this.accountService = accountService;
    this.manifestCache = null;
    this.versionCache = new Map();
    this.languageCache = new Map();
    this.assetIndexLoads = new Map();
    this.javaVersionCache = new Map();
    this.running = new Map();
    this.backupRoot = path.join(root, 'backups');
    this.serverRoot = path.join(root, 'servers');
  }

  async initialize() {
    await ensureDir(this.root);
    await ensureDir(this.instanceRoot);
    await ensureDir(path.join(this.root, 'assets', 'objects'));
    await ensureDir(path.join(this.root, 'libraries'));
    await ensureDir(path.join(this.root, 'versions'));
    await ensureDir(this.backupRoot);
    await ensureDir(this.serverRoot);
  }

  async getVersions(force = false) {
    const cachePath = path.join(this.root, 'cache', 'version_manifest.json');
    if (!force && this.manifestCache && Date.now() - this.manifestCache.fetchedAt < VERSION_MANIFEST_CACHE_MS) {
      return this.manifestCache.data;
    }

    let cached = null;
    try {
      cached = JSON.parse(await fsp.readFile(cachePath, 'utf8'));
    } catch {}

    try {
      const settings = this.getSettings();
      await ensureDownloadSourceOrder(settings);
      const manifestUrls = resolveManifestUrls(settings);
      const manifest = await fetchJson(manifestUrls[0], { fallbackUrls: manifestUrls.slice(1) });
      const data = {
        latest: manifest.latest,
        versions: manifest.versions.map((item) => ({
          id: item.id,
          type: item.type,
          url: item.url,
          releaseTime: item.releaseTime,
          sha1: item.sha1,
          complianceLevel: item.complianceLevel
        }))
      };
      this.manifestCache = { fetchedAt: Date.now(), data };
      await ensureDir(path.dirname(cachePath));
      await fsp.writeFile(cachePath, JSON.stringify(data), 'utf8');
      return data;
    } catch (error) {
      if (cached?.versions?.length) {
        return { ...cached, stale: true, warning: error.message };
      }
      throw error;
    }
  }

  async getVersionDescriptor(versionId, force = false) {
    if (!force && this.versionCache.has(versionId)) return this.versionCache.get(versionId);
    const manifest = await this.getVersions(force);
    const descriptor = manifest.versions.find((item) => item.id === versionId);
    if (!descriptor) throw new Error(`未找到 Minecraft 版本 ${versionId}`);
    this.versionCache.set(versionId, descriptor);
    return descriptor;
  }

  async getVersionCatalog(force = false) {
    const [manifest, instances] = await Promise.all([
      this.getVersions(force),
      this.listInstances().catch(() => [])
    ]);
    const installed = new Map();
    for (const instance of instances) {
      const list = installed.get(instance.mcVersion) || [];
      list.push({
        id: instance.id,
        name: instance.name,
        loader: instance.loader,
        loaderVersion: instance.loaderVersion || null,
        running: Boolean(instance.running)
      });
      installed.set(instance.mcVersion, list);
    }
    const versions = manifest.versions.map((version) => {
      const installedInstances = installed.get(version.id) || [];
      return {
        ...version,
        installedCount: installedInstances.length,
        installedInstances
      };
    });
    const counts = versions.reduce((result, version) => {
      result.all += 1;
      result[version.type] = (result[version.type] || 0) + 1;
      if (version.installedCount) result.installed += 1;
      return result;
    }, { all: 0, release: 0, snapshot: 0, old_beta: 0, old_alpha: 0, installed: 0 });
    return {
      ...manifest,
      versions,
      counts,
      generatedAt: new Date().toISOString()
    };
  }

  async getVersionDownloadInfo(versionId) {
    const [descriptor, vanilla, instances] = await Promise.all([
      this.getVersionDescriptor(versionId),
      this.fetchVanillaVersion(versionId),
      this.listInstances().catch(() => [])
    ]);
    const settings = this.getSettings();
    const plan = this.buildDownloadPlan(vanilla, vanilla, settings);
    const clientBytes = Number(vanilla.downloads?.client?.size) || 0;
    const libraryBytes = plan.libraries.reduce((sum, item) => sum + (Number(item.expectedSize) || 0), 0)
      + plan.natives.reduce((sum, item) => sum + (Number(item.expectedSize) || 0), 0);
    const assetBytes = Number(vanilla.assetIndex?.totalSize) || 0;
    const loggingBytes = Number(vanilla.logging?.client?.file?.size) || 0;
    const installedInstances = instances
      .filter((instance) => instance.mcVersion === versionId)
      .map((instance) => ({
        id: instance.id,
        name: instance.name,
        loader: instance.loader,
        loaderVersion: instance.loaderVersion || null,
        running: Boolean(instance.running)
      }));
    return {
      id: vanilla.id || versionId,
      type: vanilla.type || descriptor.type,
      releaseTime: descriptor.releaseTime,
      sha1: descriptor.sha1 || null,
      complianceLevel: descriptor.complianceLevel || null,
      javaMajor: Number(vanilla.javaVersion?.majorVersion) || null,
      javaComponent: vanilla.javaVersion?.component || null,
      mainClass: vanilla.mainClass || null,
      clientBytes,
      libraryBytes,
      assetBytes,
      loggingBytes,
      estimatedBytes: clientBytes + libraryBytes + assetBytes + loggingBytes,
      libraryCount: plan.libraries.length + plan.natives.length,
      assetIndex: vanilla.assetIndex ? {
        id: vanilla.assetIndex.id,
        totalSize: Number(vanilla.assetIndex.totalSize) || null
      } : null,
      assetIndexUrl: vanilla.assetIndex?.url || null,
      metadataSource: resolveDownloadUrl(descriptor.url, settings),
      metadataFallbackSource: descriptor.url,
      downloadSource: settings.downloadSource || 'auto',
      installedInstances
    };
  }

  async fetchVanillaVersion(versionId) {
    const descriptor = await this.getVersionDescriptor(versionId);
    const settings = this.getSettings();
    await ensureDownloadSourceOrder(settings);
    const metadataUrls = resolveDownloadUrls(descriptor.url, settings);
    const vanilla = await fetchJson(metadataUrls[0], { fallbackUrls: metadataUrls.slice(1) });
    if (!vanilla.javaVersion?.majorVersion) {
      const majorVersion = inferJavaMajor(vanilla.id || versionId, vanilla.releaseTime || descriptor.releaseTime);
      vanilla.javaVersion = {
        majorVersion,
        component: majorVersion === 8 ? 'jre-legacy' : undefined
      };
    }
    return vanilla;
  }

  async getFabricLoader(gameVersion, requestedVersion = null) {
    const settings = this.getSettings();
    await ensureDownloadSourceOrder(settings);
    const metadataUrls = fabricMetaUrls(`/versions/loader/${encodeURIComponent(gameVersion)}`, settings);
    const loaders = await fetchJson(metadataUrls[0], { fallbackUrls: metadataUrls.slice(1) });
    if (requestedVersion) {
      const requested = loaders.find((item) => item.loader?.version === requestedVersion);
      if (!requested) throw new Error(`Fabric Loader ${requestedVersion} 不支持 Minecraft ${gameVersion}`);
      return requestedVersion;
    }
    const stable = loaders.find((item) => item.loader?.stable) || loaders[0];
    if (!stable) throw new Error(`Minecraft ${gameVersion} 暂无可用 Fabric Loader`);
    return stable.loader.version;
  }

  async getForgeVersions(mcVersion) {
    let versions = [];
    try {
      const data = await fetchJson(`${BMCLAPI_BASE}/forge/minecraft/${encodeURIComponent(mcVersion)}`, {
        fallbackUrls: BMCLAPI_BASES.slice(1).map((base) => `${base}/forge/minecraft/${encodeURIComponent(mcVersion)}`),
        fallbackUrl: 'https://files.minecraftforge.net/net/minecraftforge/forge/maven-metadata.json',
        timeout: 30000
      });
      if (Array.isArray(data)) {
        versions = data.map((item) => ({
          version: String(item.version || ''),
          build: Number(item.build) || 0,
          modified: item.modified || null
        }));
      }
    } catch {}
    if (!versions.length) {
      const metadata = await fetchJson('https://files.minecraftforge.net/net/minecraftforge/forge/maven-metadata.json', {
        timeout: 30000
      });
      const list = metadata?.[mcVersion] || [];
      versions = list.map((value) => ({
        version: String(value).startsWith(mcVersion + '-') ? String(value).slice(mcVersion.length + 1) : String(value),
        build: 0,
        modified: null
      }));
    }
    return versions
      .filter((item) => item.version)
      .sort((a, b) => (b.build - a.build) || b.version.localeCompare(a.version, undefined, { numeric: true }));
  }

  neoForgePrefix(mcVersion) {
    const parts = String(mcVersion || '').split('.').map(Number);
    if (parts[0] === 1 && parts[1] === 20 && parts[2] === 1) return '47.1.';
    if (parts[0] === 1) return parts[1] + '.' + parts[2] + '.';
    return parts[0] + '.' + parts[1] + '.';
  }

  async getNeoForgeVersions(mcVersion) {
    const legacy = mcVersion === '1.20.1';
    const base = legacy
      ? 'https://maven.neoforged.net/releases/net/neoforged/forge/maven-metadata.xml'
      : NEOFORGE_MAVEN + '/maven-metadata.xml';
    const raw = await fetchBuffer(base, {
      timeout: 30000,
      headers: { Accept: 'application/xml,text/xml' }
    });
    const prefix = this.neoForgePrefix(mcVersion);
    const versions = [...String(raw).matchAll(/<version>([^<]+)<\/version>/g)]
      .map((match) => match[1])
      .map((version) => legacy && version.startsWith(mcVersion + '-') ? version.slice(mcVersion.length + 1) : version)
      .filter((version) => version.startsWith(prefix))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    return versions;
  }

  async getLoaderVersions(mcVersion, loader) {
    if (!mcVersion) throw new Error('请先选择 Minecraft 版本');
    if (loader === 'fabric') {
      const settings = this.getSettings();
      await ensureDownloadSourceOrder(settings);
      const metadataUrls = fabricMetaUrls('/versions/loader/' + encodeURIComponent(mcVersion), settings);
      const loaders = await fetchJson(metadataUrls[0], { fallbackUrls: metadataUrls.slice(1) });
      const recommended = loaders.find((item) => item.loader?.stable)?.loader?.version || loaders[0]?.loader?.version || null;
      const vanilla = await this.fetchVanillaVersion(mcVersion);
      const requiredJava = Number(vanilla.javaVersion?.majorVersion) || null;
      return {
        gameVersion: mcVersion,
        loader,
        recommended,
        requiredJava,
        supported: true,
        warning: requiredJava ? '该版本需要 Java ' + requiredJava + '，启动前请选择对应 Java。' : '',
        versions: loaders.map((item) => ({
          version: item.loader.version,
          stable: Boolean(item.loader.stable),
          recommended: item.loader.version === recommended
        }))
      };
    }
    if (loader === 'neoforge') {
      const versions = await this.getNeoForgeVersions(mcVersion);
      const recommended = versions.find((version) => !/(?:alpha|beta|snapshot|pre)/i.test(version)) || versions[0] || null;
      return {
        gameVersion: mcVersion,
        loader,
        recommended,
        requiredJava: null,
        supported: versions.length > 0,
        warning: versions.length ? '' : 'NeoForge 官方没有找到此 Minecraft 版本的安装器。',
        versions: versions.map((version) => ({
          version,
          stable: !/(?:alpha|beta|snapshot|pre)/i.test(version),
          recommended: version === recommended
        }))
      };
    }
    if (loader === 'forge') {
      const [versions, recommended] = await Promise.all([
        this.getForgeVersions(mcVersion),
        this.getForgeVersion(mcVersion)
      ]);
      return {
        gameVersion: mcVersion,
        loader,
        recommended,
        requiredJava: null,
        supported: versions.length > 0,
        warning: versions.length ? '' : 'Forge 官方没有找到此 Minecraft 版本的安装器。',
        versions: versions.map((item) => ({
          version: item.version,
          stable: item.version === recommended,
          recommended: item.version === recommended
        }))
      };
    }
    return { gameVersion: mcVersion, loader, recommended: null, versions: [], supported: true, warning: '' };
  }

  async getForgeVersion(mcVersion) {
    const cachePath = path.join(this.root, 'cache', 'forge-promotions.json');
    let data;
    try {
      data = JSON.parse(await fsp.readFile(cachePath, 'utf8'));
    } catch {
      data = await fetchJson(`${BMCLAPI_BASE}/forge/promotions_slim.json`, {
        fallbackUrls: BMCLAPI_BASES.slice(1).map((base) => `${base}/forge/promotions_slim.json`),
        fallbackUrl: 'https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json'
      });
      await ensureDir(path.dirname(cachePath));
      await fsp.writeFile(cachePath, JSON.stringify(data), 'utf8');
    }
    const promo = data.promos || data;
    const version = promo[`${mcVersion}-recommended`] || promo[`${mcVersion}-latest`];
    if (!version) throw new Error(`Forge 暂不支持 Minecraft ${mcVersion}`);
    return String(version);
  }

  async runForgeInstaller({ mcVersion, forgeVersion, javaPath, task }) {
    const settings = this.getSettings();
    await ensureDownloadSourceOrder(settings);
    const forgeId = `${mcVersion}-forge-${forgeVersion}`;
    const installerName = `forge-${mcVersion}-${forgeVersion}-installer.jar`;
    const installerPath = path.join(this.root, 'cache', 'installers', installerName);
    const officialUrl = `https://maven.minecraftforge.net/net/minecraftforge/forge/${mcVersion}-${forgeVersion}/${installerName}`;
    const mirrorUrl = `${BMCLAPI_BASE}/forge/download?mcversion=${encodeURIComponent(mcVersion)}&version=${encodeURIComponent(forgeVersion)}&category=installer&format=jar`;
    const installerSources = currentSourceOrder(settings, 'maven')[0] === 'official'
      ? [officialUrl, mirrorUrl]
      : [mirrorUrl, officialUrl];
    const profilesPath = path.join(this.root, 'launcher_profiles.json');
    if (!await fileExists(profilesPath)) {
      await fsp.writeFile(profilesPath, JSON.stringify({ profiles: {}, settings: {}, version: 3 }, null, 2), 'utf8');
    }
    this.tasks.update(task, { stage: '下载 Forge 安装器', detail: `${mcVersion}-${forgeVersion}`, progress: 18 }, true);
    await this.downloadTaskFile(task, installerSources[0], installerPath, {
      fallbackUrls: installerSources.slice(1),
      stallTimeout: 15000,
      timeout: 180000
    });

    this.tasks.update(task, { stage: '安装 Forge', detail: '正在运行官方安装器', progress: 24 }, true);
    const exitCode = await new Promise((resolve, reject) => {
      const child = spawn(javaPath, ['-Djava.net.preferIPv4Stack=true', '-Djava.net.preferIPv6Addresses=false', '-jar', installerPath, '--installClient', this.root], {
        cwd: this.root,
        windowsHide: true,
        env: process.env
      });
      let lineCount = 0;
      let tail = [];
      const onData = (chunk) => {
        const lines = chunk.toString().split(/\r?\n/).filter(Boolean);
        lineCount += lines.length;
        tail = [...tail, ...lines].slice(-12);
        this.tasks.update(task, {
          progress: Math.min(94, 24 + Math.floor(lineCount / 8)),
          detail: tail[tail.length - 1]?.slice(0, 120) || '正在安装 Forge'
        });
      };
      child.stdout?.on('data', onData);
      child.stderr?.on('data', onData);
      child.on('error', reject);
      child.on('exit', (code) => resolve(code));
    });

    if (exitCode !== 0) throw new Error(`Forge 安装器退出，代码 ${exitCode}`);
    const profilePath = path.join(this.root, 'versions', forgeId, `${forgeId}.json`);
    if (!await fileExists(profilePath)) throw new Error('Forge 安装器未生成版本档案');
    return { forgeId, profilePath };
  }

  neoForgeFallbackUrls(url) {
    const fallbacks = [];
    const releaseMarker = 'https://maven.neoforged.net/releases/';
    if (url.startsWith(releaseMarker)) {
      const relative = url.slice(releaseMarker.length);
      if (!relative.startsWith('net/neoforged/')) {
        fallbacks.push('https://maven.aliyun.com/repository/public/' + relative);
        fallbacks.push('https://repo.maven.apache.org/maven2/' + relative);
      }
    }
    if (url.startsWith('https://libraries.minecraft.net/')) {
      const relative = url.slice('https://libraries.minecraft.net/'.length);
      fallbacks.push('https://maven.aliyun.com/repository/public/' + relative);
    }
    return [...new Set(fallbacks)];
  }

  async prefetchNeoForgeLibraries({ installerPath, task }) {
    let versionProfile;
    let installProfile;
    try {
      const installer = new AdmZip(installerPath);
      const versionEntry = installer.getEntry('version.json');
      const installEntry = installer.getEntry('install_profile.json');
      if (!versionEntry || !installEntry) throw new Error('安装器缺少 version.json 或 install_profile.json');
      versionProfile = JSON.parse(versionEntry.getData().toString('utf8'));
      installProfile = JSON.parse(installEntry.getData().toString('utf8'));
    } catch (error) {
      throw new Error('无法读取 NeoForge 安装器清单：' + error.message);
    }

    const byPath = new Map();
    for (const library of [...(installProfile.libraries || []), ...(versionProfile.libraries || [])]) {
      const artifact = library?.downloads?.artifact;
      if (!artifact?.url || !artifact?.path) continue;
      byPath.set(artifact.path, artifact);
    }
    const artifacts = [...byPath.values()];
    const pending = [];
    let completedBytes = 0;
    let completedFiles = 0;
    const totalBytes = artifacts.reduce((sum, artifact) => sum + (Number(artifact.size) || 0), 0);
    for (const artifact of artifacts) {
      const destination = path.join(this.root, 'libraries', artifact.path);
      if (await fileExists(destination, Number(artifact.size) || 1)) {
        completedBytes += Number(artifact.size) || 0;
        completedFiles += 1;
      } else {
        pending.push({ artifact, destination });
      }
    }

    const report = (detail) => {
      const progress = totalBytes > 0
        ? Math.min(64, 24 + Math.round((completedBytes / totalBytes) * 40))
        : 64;
      this.tasks.update(task, {
        stage: '准备 NeoForge 依赖',
        detail: detail || (completedFiles + '/' + artifacts.length + ' 个依赖 · ' + formatBytes(completedBytes) + ' / ' + formatBytes(totalBytes)),
        progress
      }, true);
    };
    report();
    if (pending.length) {
      const settings = this.getSettings();
      const concurrency = Math.min(16, Math.max(4, Number(settings.concurrency) || 12));
      await runPool(pending, concurrency, async ({ artifact, destination }) => {
        const artifactUrls = [
          ...resolveDownloadUrls(artifact.url, settings),
          ...this.neoForgeFallbackUrls(artifact.url)
        ].filter((url, index, list) => list.indexOf(url) === index);
        await this.downloadTaskFile(task, artifactUrls[0], destination, {
          fallbackUrls: artifactUrls.slice(1),
          expectedSize: Number(artifact.size) || 0,
          expectedSha1: artifact.sha1,
          retries: 6,
          stallTimeout: 15000,
          timeout: 180000
        });
        completedBytes += Number(artifact.size) || 0;
        completedFiles += 1;
        report();
      });
    }
    return { libraries: artifacts.length, pending: pending.length };
  }

  async runNeoForgeInstaller({ mcVersion, neoForgeVersion, javaPath, task }) {
    const settings = this.getSettings();
    await ensureDownloadSourceOrder(settings);
    const legacy = mcVersion === '1.20.1';
    const expectedId = 'neoforge-' + neoForgeVersion;
    const artifactVersion = legacy ? mcVersion + '-' + neoForgeVersion : neoForgeVersion;
    const installerName = legacy ? 'forge-' + artifactVersion + '-installer.jar' : 'neoforge-' + neoForgeVersion + '-installer.jar';
    const installerPath = path.join(this.root, 'cache', 'installers', installerName);
    const officialUrl = legacy
      ? 'https://maven.neoforged.net/releases/net/neoforged/forge/' + encodeURIComponent(artifactVersion) + '/' + installerName
      : NEOFORGE_MAVEN + '/' + encodeURIComponent(neoForgeVersion) + '/' + installerName;
    const profilesPath = path.join(this.root, 'launcher_profiles.json');
    if (!await fileExists(profilesPath)) {
      await fsp.writeFile(profilesPath, JSON.stringify({ profiles: {}, settings: {}, version: 3 }, null, 2), 'utf8');
    }
    this.tasks.update(task, { stage: '下载 NeoForge 安装器', detail: mcVersion + ' · ' + neoForgeVersion, progress: 18 }, true);
    const installerUrls = resolveDownloadUrls(officialUrl, settings);
    await this.downloadTaskFile(task, installerUrls[0], installerPath, {
      fallbackUrls: installerUrls.slice(1),
      stallTimeout: 18000,
      timeout: 240000,
      retries: 6
    });
    const prefetch = await this.prefetchNeoForgeLibraries({ installerPath, task });
    this.tasks.update(task, {
      stage: '安装 NeoForge',
      detail: prefetch.pending
        ? `依赖已缓存，正在运行官方安装器（${prefetch.pending} 个新文件）`
        : '依赖已全部缓存，正在运行官方安装器',
      progress: 65
    }, true);
    let installerTail = [];
    const exitCode = await new Promise((resolve, reject) => {
      const child = spawn(javaPath, ['-Djava.net.preferIPv4Stack=true', '-Djava.net.preferIPv6Addresses=false', '-jar', installerPath, '--installClient', this.root], {
        cwd: this.root,
        windowsHide: true,
        env: process.env
      });
      let lineCount = 0;
      let settled = false;
      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill();
        reject(new Error('NeoForge 安装器超时，已停止本次安装。日志：' + (installerTail[installerTail.length - 1] || '无输出')));
      }, 10 * 60 * 1000);
      const finish = (callback, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        callback(value);
      };
      const onData = (chunk) => {
        const lines = chunk.toString().split(/\r?\n/).filter(Boolean);
        lineCount += lines.length;
        installerTail = [...installerTail, ...lines].slice(-18);
        this.tasks.update(task, {
          progress: Math.min(94, 65 + Math.floor(lineCount / 8)),
          detail: installerTail[installerTail.length - 1]?.slice(0, 120) || '正在安装 NeoForge'
        });
      };
      child.stdout?.on('data', onData);
      child.stderr?.on('data', onData);
      child.on('error', (error) => finish(reject, error));
      child.on('exit', (code) => finish(resolve, code));
    });
    if (exitCode !== 0) throw new Error('NeoForge 安装器退出，代码 ' + exitCode + '。日志：' + (installerTail[installerTail.length - 1] || '无输出'));
    let profileId = expectedId;
    let profilePath = path.join(this.root, 'versions', profileId, profileId + '.json');
    if (!await fileExists(profilePath)) {
      const entries = await fsp.readdir(path.join(this.root, 'versions'), { withFileTypes: true }).catch(() => []);
      const candidate = entries.find((entry) => entry.isDirectory() && entry.name.includes(neoForgeVersion));
      if (candidate) {
        profileId = candidate.name;
        profilePath = path.join(this.root, 'versions', profileId, profileId + '.json');
      }
    }
    if (!await fileExists(profilePath)) throw new Error('NeoForge 安装器未生成版本档案');
    return { neoForgeId: profileId, profilePath };
  }

  mergeFabricProfile(vanilla, fabric, profileId, mcVersion) {
    const merged = JSON.parse(JSON.stringify(vanilla));
    merged.id = profileId;
    merged.mainClass = fabric.mainClass;
    merged.arguments = {
      game: [...(vanilla.arguments?.game || []), ...(fabric.arguments?.game || [])],
      jvm: [...(fabric.arguments?.jvm || []), ...(vanilla.arguments?.jvm || [])]
    };
    merged.libraries = dedupeLibraries([...(vanilla.libraries || []), ...(fabric.libraries || [])]);
    merged.jar = vanilla.id;
    merged.inheritsFrom = undefined;
    merged.minecraftVersion = mcVersion;
    merged.fabricLoaderVersion = fabric.id || undefined;
    return merged;
  }

  libraryArtifact(library) {
    const artifact = library.downloads?.artifact;
    if (artifact?.path && artifact?.url) return artifact;
    if (library.natives || library.downloads?.classifiers) return null;
    if (library.name) {
      const relative = libraryPath(library.name);
      const base = library.url || 'https://libraries.minecraft.net/';
      return { path: relative, url: `${base.replace(/\/+$/, '')}/${relative}`, size: library.size || 0, sha1: library.sha1 };
    }
    return null;
  }

  getNativeClassifier(library) {
    const natives = library.natives?.[osName()];
    if (!natives) return null;
    const classifier = natives.replace('${arch}', process.arch === 'x64' ? '64' : '32');
    return library.downloads?.classifiers?.[classifier] || null;
  }

  async resolveProfile(versionId, loader = 'vanilla', requestedLoaderVersion = null) {
    let settings = this.getSettings();
    const vanilla = await this.fetchVanillaVersion(versionId);
    let profile = vanilla;
    let loaderVersion = null;
    let profileId = versionId;

    if (loader === 'fabric') {
      loaderVersion = await this.getFabricLoader(versionId, requestedLoaderVersion);
      profileId = `${versionId}-fabric-${loaderVersion}`;
      await ensureDownloadSourceOrder(settings);
      const profileUrls = fabricMetaUrls(`/versions/loader/${encodeURIComponent(versionId)}/${encodeURIComponent(loaderVersion)}/profile/json`, settings);
      const fabric = await fetchJson(profileUrls[0], { fallbackUrls: profileUrls.slice(1) });
      profile = this.mergeFabricProfile(vanilla, fabric, profileId, versionId);
      profile.libraries = profile.libraries.map((library) => {
        if (!library.downloads && !library.url) {
          return { ...library, url: 'https://maven.fabricmc.net/' };
        }
        return library;
      });
    }

    return { vanilla, profile, profileId, loaderVersion, settings };
  }

  async saveProfile(profile, profileId) {
    const profileDir = path.join(this.root, 'versions', profileId);
    await ensureDir(profileDir);
    await fsp.writeFile(path.join(profileDir, `${profileId}.json`), JSON.stringify(profile, null, 2), 'utf8');
  }

  buildDownloadPlan(profile, vanilla, settings) {
    const libraries = [];
    const natives = [];
    const nativeMap = new Map();
    const libraryDestinations = new Set();

    for (const library of dedupeLibraries(profile.libraries || [])) {
      if (!ruleAllows(library.rules) || !nativeArchAllows(library)) continue;
      const artifact = this.libraryArtifact(library);
      if (artifact) {
        const destination = path.join(this.root, 'libraries', artifact.path);
        if (libraryDestinations.has(destination)) continue;
        libraryDestinations.add(destination);
        const fallbackUrls = [];
        const artifactUrls = resolveDownloadUrls(artifact.url, settings);
        const primaryUrl = artifactUrls[0];
        fallbackUrls.push(...artifactUrls.slice(1));
        if (artifact.url.startsWith('https://libraries.minecraft.net/')) {
          fallbackUrls.push(artifact.url.replace('https://libraries.minecraft.net/', 'https://maven.aliyun.com/repository/public/'));
        }
        libraries.push({
          url: primaryUrl,
          fallbackUrls,
          destination,
          expectedSize: artifact.size || 0,
          sha1: artifact.sha1,
          source: artifact.url
        });
      }

      const classifier = this.getNativeClassifier(library);
      if (classifier) {
        const destination = path.join(this.root, 'libraries', classifier.path);
        const classifierFallbacks = [];
        const classifierUrls = resolveDownloadUrls(classifier.url, settings);
        const primaryUrl = classifierUrls[0];
        classifierFallbacks.push(...classifierUrls.slice(1));
        if (classifier.url.startsWith('https://libraries.minecraft.net/')) {
          classifierFallbacks.push(classifier.url.replace('https://libraries.minecraft.net/', 'https://maven.aliyun.com/repository/public/'));
        }
        const item = {
          url: primaryUrl,
          fallbackUrls: classifierFallbacks,
          destination,
          expectedSize: classifier.size || 0,
          sha1: classifier.sha1,
          source: classifier.url,
          extract: true
        };
        natives.push(item);
        nativeMap.set(destination, item);
      }

      if (artifact?.path && /natives-(windows|macos|linux)/.test(artifact.path)) {
        nativeMap.set(path.join(this.root, 'libraries', artifact.path), {
          destination: path.join(this.root, 'libraries', artifact.path),
          extract: true
        });
      }
    }

    return { libraries, natives, nativeMap };
  }

  assetSourceBases(settings = {}) {
    const resourceBase = 'https://resources.download.minecraft.net';
    const bases = currentSourceOrder(settings, 'assets').map((sourceId) => {
      if (sourceId === 'official') return resourceBase;
      if (sourceId === 'bmclapi') return `${BMCLAPI_BASE}/assets`;
      if (sourceId === 'custom' && settings.customMirror) {
        return `${String(settings.customMirror).replace(/\/+$/, '')}/assets`;
      }
      return null;
    }).filter(Boolean);
    if (!bases.includes(resourceBase)) bases.push(resourceBase);
    return [...new Set(bases)];
  }

  buildAssetInventory(index, settings = {}) {
    const objects = new Map();
    for (const object of Object.values(index?.objects || {})) {
      if (object?.hash) objects.set(object.hash, object);
    }
    const bases = this.assetSourceBases(settings);
    const primaryBase = bases[0] || 'https://resources.download.minecraft.net';
    return [...objects.values()].map((object) => {
      const relative = `${object.hash.slice(0, 2)}/${object.hash}`;
      const urls = bases.map((base) => `${base}/${relative}`);
      return {
        category: 'assets',
        url: `${primaryBase}/${relative}`,
        fallbackUrls: urls.slice(1),
        destination: path.join(this.root, 'assets', 'objects', object.hash.slice(0, 2), object.hash),
        expectedSize: Number(object.size) || 0,
        expectedSha1: object.hash,
        displayName: `资源 ${object.hash.slice(0, 8)}`
      };
    });
  }

  async downloadInventoryGroup(task, items, options = {}) {
    if (!items.length) return;
    let completed = 0;
    this.tasks.update(task, {
      stage: options.stage || '下载文件',
      detail: options.detail || `${items.length} 个文件`
    }, true);
    await runPool(items, Math.max(1, Number(options.concurrency) || 8), async (item) => {
      let itemBytes = 0;
      const result = await this.downloadTaskFile(task, item.url, item.destination, {
        fallbackUrls: item.fallbackUrls,
        expectedSize: item.expectedSize,
        expectedSha1: item.expectedSha1,
        minBytes: item.minBytes,
        retries: Number(options.retries) || 6,
        stallTimeout: Number(options.stallTimeout) || 15000,
        timeout: Number(options.timeout) || 5 * 60 * 1000,
        force: Boolean(options.force),
        onRetry: options.onRetry,
        onSource: options.onSource,
        onProgress: (bytes, _total, info) => {
          const amount = Number(info?.resumedBytes) > 0 && Number(info?.received) === 0
            ? Number(info.resumedBytes)
            : Number(bytes) || 0;
          itemBytes += amount;
          options.onProgress?.(amount, {
            currentFile: item.displayName || path.basename(item.destination),
            sourceUrl: info?.url || item.url,
            rerun: info?.resumed || false
          });
        }
      });
      if (itemBytes === 0 && Number(item.expectedSize) > 0) {
        options.onProgress?.(Number(item.expectedSize), {
          currentFile: item.displayName || path.basename(item.destination),
          sourceUrl: item.lastSourceUrl || item.url,
          shared: Boolean(result?.shared || result?.skipped)
        });
      }
      const verified = await verifyFile(item.destination, {
        expectedSize: item.expectedSize,
        expectedSha1: item.expectedSha1,
        minBytes: item.minBytes
      });
      if (!verified.valid) {
        throw new Error(`${inventoryName(item)} 下载后校验失败（${verified.reason}）`);
      }
      completed += 1;
      options.onItemDone?.(completed, items.length, item);
    });
  }

  async materializeAssetIndex(index, indexId) {
    const virtualDir = path.join(this.root, 'assets', 'virtual', indexId);
    const markerPath = path.join(virtualDir, '.aether-complete');
    for (const [name, object] of Object.entries(index?.objects || {})) {
      if (!object?.hash) continue;
      const destination = path.join(virtualDir, name);
      const source = path.join(this.root, 'assets', 'objects', object.hash.slice(0, 2), object.hash);
      const existing = await verifyFile(destination, {
        expectedSize: Number(object.size) || 0,
        expectedSha1: object.hash
      });
      if (existing.valid) continue;
      const sourceCheck = await verifyFile(source, {
        expectedSize: Number(object.size) || 0,
        expectedSha1: object.hash
      });
      if (!sourceCheck.valid) {
        throw new Error(`旧版资源文件缺失：${name}。请重新下载该实例以补齐资源。`);
      }
      await ensureDir(path.dirname(destination));
      await fsp.copyFile(source, destination);
    }
    await fsp.writeFile(markerPath, JSON.stringify({ completedAt: new Date().toISOString() }), 'utf8');
    return virtualDir;
  }
  async extractNatives(items, nativeDir = path.join(this.root, 'versions', 'natives')) {
    await ensureDir(nativeDir);
    for (const item of items) {
      if (!await fileExists(item.destination)) continue;
      const zip = new AdmZip(item.destination);
      for (const entry of zip.getEntries()) {
        if (entry.isDirectory || entry.entryName.startsWith('META-INF/') || entry.entryName.includes('/META-INF/')) continue;
        if (/\.(sha1|git)$/i.test(entry.entryName)) continue;
        const target = path.resolve(nativeDir, entry.entryName);
        if (!target.startsWith(path.resolve(nativeDir) + path.sep)) continue;
        await ensureDir(path.dirname(target));
        await fsp.writeFile(target, entry.getData());
      }
    }
  }

  downloadTaskFile(task, url, destination, options = {}) {
    return downloadFile(url, destination, {
      ...options,
      control: this.tasks.getControl(task.id)
    });
  }

  async installVersion({ mcVersion, loader, profileId, vanilla, profile, task, settings, forceClientDownload = false }) {
    await ensureDownloadSourceOrder(settings);
    const plan = this.buildDownloadPlan(profile, vanilla, settings);
    const client = vanilla.downloads?.client;
    if (!client?.url) throw new Error('该版本缺少客户端下载信息');

    const clientPath = path.join(this.root, 'versions', vanilla.id, `${vanilla.id}.jar`);
    const loggingFile = vanilla.logging?.client?.file;
    const loggingPath = loggingFile ? path.join(this.root, 'assets', 'log_configs', loggingFile.id) : null;
    const assetsPath = path.join(this.root, 'assets');
    const objectsPath = path.join(assetsPath, 'objects');
    this.tasks.update(task, { stage: '整理文件清单', detail: '读取版本、运行库与资源索引', progress: 2 }, true);
    const indexData = await this.getAssetSizes(vanilla, settings, task, false);
    const assetItems = this.buildAssetInventory(indexData.index, settings);
    const clientUrls = resolveDownloadUrls(client.url, settings);
    const clientItem = {
      category: 'client',
      url: clientUrls[0],
      fallbackUrls: clientUrls.slice(1),
      destination: clientPath,
      expectedSize: Number(client.size) || 0,
      expectedSha1: client.sha1,
      displayName: path.basename(clientPath)
    };
    const nativeItems = [...new Map(
      plan.natives
        .filter((item) => !plan.libraries.some((library) => library.destination === item.destination))
        .map((item) => [item.destination, { ...item, category: 'native', displayName: path.basename(item.destination) }])
    ).values()];
    const libraryItems = plan.libraries.map((item) => ({
      ...item,
      category: 'library',
      displayName: path.basename(item.destination),
      minBytes: item.sha1 ? 0 : 1024
    }));
    const loggingItem = loggingPath && loggingFile?.url ? {
      category: 'logging',
      url: resolveDownloadUrls(loggingFile.url, settings)[0],
      fallbackUrls: resolveDownloadUrls(loggingFile.url, settings).slice(1),
      destination: loggingPath,
      expectedSize: Number(loggingFile.size) || 0,
      expectedSha1: loggingFile.sha1,
      displayName: path.basename(loggingPath)
    } : null;
    const allItems = [clientItem, ...libraryItems, ...nativeItems, ...assetItems, loggingItem].filter(Boolean);

    task.sourceLabel = settings.downloadSource === 'auto'
      ? `自动测速 · ${currentSourceOrder(settings)[0] === 'official' ? 'Mojang 优先' : 'BMCLAPI 优先'}`
      : settings.downloadSource === 'bmclapi'
        ? 'BMCLAPI + Mojang / Aliyun 回退'
        : settings.downloadSource === 'custom'
          ? '自定义镜像 + Mojang 回退'
          : 'Mojang 官方';
    this.tasks.update(task, {
      stage: '校验本地缓存',
      detail: '按文件大小与 SHA-1 检查已有文件',
      sourceLabel: task.sourceLabel,
      progress: 3
    }, true);
    const inspection = await inspectInventory(allItems, {
      concurrency: Math.min(16, Math.max(4, Number(settings.concurrency) || 12)),
      onProgress: ({ checked, total }) => {
        if (checked === total || checked % 32 === 0) {
          this.tasks.update(task, {
            detail: `已校验 ${checked}/${total} 个文件`,
            progress: 3 + (total ? checked / total : 1) * 5
          });
        }
      }
    });
    const missingClient = inspection.missing.some((item) => item.destination === clientItem.destination);
    const pendingClient = forceClientDownload || missingClient;
    const cachedBytes = Math.max(0, inspection.cachedBytes - (forceClientDownload && !missingClient ? clientItem.expectedSize : 0));
    const plannedBytes = inspection.totalBytes;
    let completedBytes = cachedBytes;
    let networkBytes = 0;
    let lastNetworkBytes = 0;
    let lastTrackedAt = Date.now();
    let downloadSpeed = 0;
    let completedFiles = Math.max(0, inspection.cachedCount - (forceClientDownload ? 1 : 0));
    const totalFiles = inspection.count;
    const emitProgress = ({ currentFile = '', sourceUrl = '' } = {}) => {
      const ratio = plannedBytes > 0 ? Math.min(1, completedBytes / plannedBytes) : 0;
      const currentSourceLabel = sourceUrl ? sourceLabelForUrl(sourceUrl) : task.currentSourceLabel;
      this.tasks.update(task, {
        progress: Math.min(99, Math.round(ratio * 100)),
        bytes: completedBytes,
        totalBytes: plannedBytes,
        cachedBytes,
        networkBytes,
        sourceLabel: task.sourceLabel,
        sourceUrl: sourceUrl || task.sourceUrl,
        currentSourceLabel,
        currentFile: currentFile || task.currentFile,
        speed: Math.max(0, downloadSpeed),
        processedFiles: Math.min(totalFiles, completedFiles),
        totalFiles,
        detail: `${formatBytes(completedBytes)} / ${formatBytes(plannedBytes)}`
      });
    };
    const track = (bytes, { currentFile = '', sourceUrl = '' } = {}) => {
      completedBytes += bytes;
      networkBytes += bytes;
      const now = Date.now();
      const elapsed = (now - lastTrackedAt) / 1000;
      if (bytes > 0 && elapsed > 0.05) {
        const sample = Math.max(0, networkBytes - lastNetworkBytes) / elapsed;
        downloadSpeed = downloadSpeed > 0 ? downloadSpeed * 0.72 + sample * 0.28 : sample;
      }
      lastNetworkBytes = networkBytes;
      lastTrackedAt = now;
      emitProgress({ currentFile, sourceUrl });
    };
    task._accountBytes = track;
    emitProgress({ currentFile: '', sourceUrl: '' });
    const progressHandler = (bytes, meta = {}) => track(bytes, meta);
    const sourceHandler = (info) => emitProgress({ sourceUrl: info?.url || '' });
    const sourceRetry = ({ attempt, error, fallback, rateLimited, waitMs }) => {
      const detail = rateLimited
        ? `镜像触发限流，${Math.max(1, Math.round((waitMs || 0) / 1000))} 秒后切换线路重试`
        : fallback
          ? '镜像节点异常，已切换备用源并续传'
          : `${error.message} · 第 ${attempt} 次重试`;
      this.tasks.update(task, { detail }, true);
    };
    const groupOptions = {
      onRetry: sourceRetry,
      onSource: sourceHandler,
      onProgress: progressHandler,
      onItemDone: () => {
        completedFiles += 1;
        emitProgress({ currentFile: task.currentFile, sourceUrl: task.sourceUrl });
      }
    };
    const missingLibraries = inspection.missing.filter((item) => item.category === 'library');
    const missingNatives = inspection.missing.filter((item) => item.category === 'native');
    const missingAssets = inspection.missing.filter((item) => item.category === 'assets');
    const missingLogging = inspection.missing.filter((item) => item.category === 'logging');

    if (pendingClient) {
      await this.downloadInventoryGroup(task, [clientItem], {
        ...groupOptions,
        stage: '下载游戏本体',
        detail: `${vanilla.id} · ${formatBytes(client.size || 0)}`,
        concurrency: 1,
        force: forceClientDownload,
        retries: 8,
        timeout: 15 * 60 * 1000
      });
    }
    if (missingLibraries.length) {
      await this.downloadInventoryGroup(task, missingLibraries, {
        ...groupOptions,
        stage: '补齐运行库',
        detail: `需要 ${missingLibraries.length}/${libraryItems.length} 个文件`,
        concurrency: Math.min(24, Math.max(8, Number(settings.concurrency) || 12)),
        retries: 8
      });
    }
    if (missingNatives.length) {
      await this.downloadInventoryGroup(task, missingNatives, {
        ...groupOptions,
        stage: '补齐本地组件',
        detail: `${missingNatives.length} 个组件`,
        concurrency: Math.min(4, Math.max(1, Number(settings.concurrency) || 4)),
        retries: 8
      });
    }
    if (missingAssets.length) {
      await this.downloadInventoryGroup(task, missingAssets, {
        ...groupOptions,
        stage: '补齐游戏资源',
        detail: `需要 ${missingAssets.length}/${assetItems.length} 个资源文件`,
        concurrency: Math.min(64, Math.max(16, (Number(settings.concurrency) || 16) * 3)),
        retries: 8,
        timeout: 4 * 60 * 1000
      });
    }
    if (missingLogging.length) {
      await this.downloadInventoryGroup(task, missingLogging, {
        ...groupOptions,
        stage: '补齐日志配置',
        detail: path.basename(loggingPath || ''),
        concurrency: 1,
        retries: 6
      });
    }

    this.tasks.update(task, {
      stage: '最终完整性校验',
      detail: '复核客户端、运行库、资源与日志配置',
      progress: Math.max(99, task.progress || 0),
      currentFile: ''
    }, true);
    await assertInventoryComplete(allItems, {
      concurrency: Math.min(16, Math.max(4, Number(settings.concurrency) || 12))
    });
    if (indexData.index?.virtual || indexData.index?.map_to_resources) {
      this.tasks.update(task, {
        stage: '整理旧版资源',
        detail: `${vanilla.assetIndex?.id || vanilla.id}`,
        progress: 99
      }, true);
      await this.materializeAssetIndex(
        indexData.index,
        vanilla.assetIndex?.id || indexData.index.id || 'legacy'
      );
    }

    this.tasks.update(task, { stage: '保存版本配置', detail: '文件校验通过，正在写入启动配置', progress: 99 }, true);
    await this.saveProfile(profile, profileId);
    this.tasks.update(task, { stage: '准备实例目录', detail: '共享运行库与资源已就绪', progress: 99 }, true);
    return { plan, clientPath, loggingPath, assetsPath, objectsPath };
  }

  async getAssetSizes(vanilla, settings, task, force = false) {
    if (!vanilla.assetIndex) return { total: 0, count: 0, index: null };
    const key = path.join(this.root, 'assets', 'indexes', `${vanilla.assetIndex.id}.json`);
    if (!force && this.assetIndexLoads.has(key)) return this.assetIndexLoads.get(key);
    const promise = this.loadAssetSizes(vanilla, settings, task, force);
    this.assetIndexLoads.set(key, promise);
    try {
      return await promise;
    } finally {
      if (this.assetIndexLoads.get(key) === promise) this.assetIndexLoads.delete(key);
    }
  }

  async loadAssetSizes(vanilla, settings, task, force = false) {
    if (!vanilla.assetIndex) return { total: 0, count: 0, index: null };
    const indexPath = path.join(this.root, 'assets', 'indexes', `${vanilla.assetIndex.id}.json`);
    let index = null;
    const existing = force
      ? { valid: false, exists: false }
      : await verifyFile(indexPath, {
        expectedSize: Number(vanilla.assetIndex.size) || 0,
        expectedSha1: vanilla.assetIndex.sha1 || ''
      });
    if (existing.valid) {
      try {
        index = JSON.parse(await fsp.readFile(indexPath, 'utf8'));
        if (!index || typeof index !== 'object' || !index.objects || !Object.keys(index.objects).length) {
          throw new Error('资源索引缓存为空');
        }
      } catch {
        index = null;
        await fsp.rm(indexPath, { force: true }).catch(() => {});
      }
    } else if (existing.exists) {
      await fsp.rm(indexPath, { force: true }).catch(() => {});
    }
    if (!index) {
      const candidates = resolveDownloadUrls(vanilla.assetIndex.url, settings);
      const failures = [];
      this.tasks.update(task, {
        stage: '读取资源索引',
        detail: `准备获取 ${vanilla.assetIndex.id} 资源清单`,
        progress: 2
      }, true);
      for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex += 1) {
        const candidate = candidates[candidateIndex];
        const label = sourceLabelForUrl(candidate) || `线路 ${candidateIndex + 1}`;
        try {
          await this.downloadTaskFile(task, candidate, indexPath, {
            fallbackUrls: [],
            expectedSize: Number(vanilla.assetIndex.size) || 0,
            expectedSha1: vanilla.assetIndex.sha1 || '',
            retries: 3,
            timeout: 30000,
            stallTimeout: 10000,
            force: true
          });
          index = JSON.parse(await fsp.readFile(indexPath, 'utf8'));
          if (!index?.objects || !Object.keys(index.objects).length) throw new Error('资源索引内容无效');
          break;
        } catch (error) {
          index = null;
          failures.push(`${label}: ${error.message}`);
        }
      }
      if (!index) {
        throw new Error(`无法读取 ${vanilla.assetIndex.id} 资源索引，请检查网络或切换下载源。${failures.join('；')}`);
      }
      this.tasks.update(task, {
        stage: '资源索引就绪',
        detail: `已载入 ${Object.keys(index.objects).length} 项资源`,
        progress: 7
      }, true);
    }
    const objects = [...new Map(
      Object.values(index.objects || {}).map((item) => [item.hash, item])
    ).values()];
    return {
      total: inventoryBytes(objects.map((item) => ({ expectedSize: item.size }))),
      count: objects.length,
      index
    };
  }

  async createInstance({ name, mcVersion, loader = 'vanilla', loaderVersion, javaPath, memory, color, source = 'manual', parentTask = null }) {
    const settings = this.getSettings();
    let presetForgeVersion = null;
    let presetNeoForgeVersion = null;
    if (loader === 'forge' && loaderVersion) {
      const requested = String(loaderVersion).trim();
      const available = await this.getForgeVersions(mcVersion);
      if (!available.some((item) => item.version === requested)) {
        throw new Error('Forge ' + requested + ' 不支持 Minecraft ' + mcVersion + '，请从可用版本列表中选择');
      }
      presetForgeVersion = requested;
    }
    if (loader === 'neoforge' && loaderVersion) {
      const requested = String(loaderVersion).trim();
      const available = await this.getNeoForgeVersions(mcVersion);
      if (!available.includes(requested)) {
        throw new Error('NeoForge ' + requested + ' 不支持 Minecraft ' + mcVersion + '，请从可用版本列表中选择');
      }
      presetNeoForgeVersion = requested;
    }
    const loaderName = loader === 'fabric' ? 'Fabric' : loader === 'forge' ? 'Forge' : loader === 'neoforge' ? 'NeoForge' : '原版';
    const displayName = String(name || `${mcVersion} ${loaderName}`).slice(0, 48);
    const task = parentTask || this.tasks.create('install', displayName);
    const ownsTask = !parentTask;
    const id = await this.allocateInstanceId(displayName, true);
    const instanceDir = path.join(this.instanceRoot, id);
    const installingMarker = path.join(instanceDir, '.aether-installing');
    const readyMarker = path.join(instanceDir, '.aether-ready');
    try {
      await fsp.writeFile(installingMarker, JSON.stringify({
        taskId: task.id,
        mcVersion,
        loader,
        startedAt: new Date().toISOString()
      }, null, 2), 'utf8');
      this.tasks.update(task, { stage: '解析版本', detail: `Minecraft ${mcVersion} · ${loaderName}`, progress: 3 }, true);
      let resolved;
      let profileId;
      if (loader === 'forge') {
        const vanilla = await this.fetchVanillaVersion(mcVersion);
        const forgeVersion = presetForgeVersion || await this.getForgeVersion(mcVersion);
        const vanillaResolved = await this.resolveProfile(mcVersion, 'vanilla');
        this.tasks.update(task, { stage: '准备原版文件', detail: 'Forge 需要完整的原版运行环境', progress: 6 }, true);
        await this.installVersion({ mcVersion, loader: 'vanilla', profileId: vanillaResolved.profileId, ...vanillaResolved, task, settings });
        const installerJava = await this.resolveJava(vanilla, javaPath || null, task);
        const installed = await this.runForgeInstaller({ mcVersion, forgeVersion, javaPath: installerJava, task });
        profileId = installed.forgeId;
        resolved = { loaderVersion: forgeVersion, profileId };
        this.tasks.update(task, { stage: '校验 Forge', detail: `Forge ${forgeVersion}`, progress: 96 }, true);
      } else if (loader === 'neoforge') {
        const vanilla = await this.fetchVanillaVersion(mcVersion);
        const versions = await this.getNeoForgeVersions(mcVersion);
        const neoForgeVersion = presetNeoForgeVersion || versions.find((version) => !/(?:alpha|beta|snapshot|pre)/i.test(version)) || versions[0];
        if (!neoForgeVersion) throw new Error('NeoForge 官方没有找到 Minecraft ' + mcVersion + ' 的安装器');
        const vanillaResolved = await this.resolveProfile(mcVersion, 'vanilla');
        this.tasks.update(task, { stage: '准备原版文件', detail: 'NeoForge 需要完整的原版运行环境', progress: 6 }, true);
        await this.installVersion({ mcVersion, loader: 'vanilla', profileId: vanillaResolved.profileId, ...vanillaResolved, task, settings });
        const installerJava = await this.resolveJava(vanilla, javaPath || null, task);
        const installed = await this.runNeoForgeInstaller({ mcVersion, neoForgeVersion, javaPath: installerJava, task });
        profileId = installed.neoForgeId;
        resolved = { loaderVersion: neoForgeVersion, profileId };
        this.tasks.update(task, { stage: '校验 NeoForge', detail: `NeoForge ${neoForgeVersion}`, progress: 96 }, true);
      } else {
        resolved = await this.resolveProfile(mcVersion, loader, loaderVersion || null);
        profileId = resolved.profileId;
        this.tasks.update(task, {
          stage: '下载版本文件',
          detail: settings.downloadSource === 'auto'
            ? '智能测速选源'
            : settings.downloadSource === 'bmclapi'
              ? 'BMCLAPI 镜像'
              : settings.downloadSource === 'custom'
                ? '自定义镜像'
                : 'Mojang 官方源',
          progress: 6
        }, true);
        await this.installVersion({ mcVersion, loader, profileId, ...resolved, task, settings });
      }

      const instance = {
        id,
        name: displayName,
        mcVersion,
        loader,
        loaderVersion: resolved.loaderVersion,
        profileId,
        javaPath: javaPath || null,
        language: null,
        memory: Number(memory) || settings.maxMemory,
        color: color || '#b9f45b',
        source,
        createdAt: new Date().toISOString(),
        lastPlayed: null,
        playSeconds: 0,
        icon: loader === 'fabric' ? 'F' : loader === 'forge' ? 'FG' : loader === 'neoforge' ? 'NF' : 'MC'
      };

      await ensureDir(instanceDir);
      await fsp.writeFile(path.join(instanceDir, 'instance.json'), JSON.stringify(instance, null, 2), 'utf8');
      for (const folder of ['mods', 'saves', 'resourcepacks', 'shaderpacks', 'logs']) {
        await ensureDir(path.join(instanceDir, folder));
      }
      await fsp.writeFile(path.join(instanceDir, '.keep'), '', 'utf8');
      if (ownsTask) {
        await fsp.writeFile(readyMarker, JSON.stringify({ readyAt: new Date().toISOString() }), 'utf8');
        await fsp.rm(installingMarker, { force: true }).catch(() => {});
        this.tasks.complete(task, '实例已准备就绪');
      } else {
        this.tasks.update(task, { stage: '实例文件就绪', detail: `${displayName} · 继续安装整合包内容`, progress: 100 }, true);
      }
      return { ...instance, folderName: id, taskId: task.id };
    } catch (error) {
      await fsp.rm(instanceDir, { recursive: true, force: true }).catch(() => {});
      if (ownsTask) {
        if (error.code === 'cancelled' || /取消/.test(error.message || '')) {
          this.tasks.cancel(task, '下载已取消，未完成实例已清理');
        } else {
          this.tasks.fail(task, error);
        }
      }
      throw error;
    }
  }

  async listInstances() {
    await ensureDir(this.instanceRoot);
    const entries = await fsp.readdir(this.instanceRoot, { withFileTypes: true });
    const instances = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      try {
          const installing = await fileExists(path.join(this.instanceRoot, entry.name, '.aether-installing'));
          const ready = await fileExists(path.join(this.instanceRoot, entry.name, '.aether-ready'));
          if (installing && !ready) continue;
        const file = path.join(this.instanceRoot, entry.name, 'instance.json');
        const data = JSON.parse(await fsp.readFile(file, 'utf8'));
        let javaMajor = null;
        try {
          const profileFile = path.join(this.root, 'versions', data.profileId, `${data.profileId}.json`);
          const profile = JSON.parse(await fsp.readFile(profileFile, 'utf8'));
          javaMajor = Number(profile.javaVersion?.majorVersion) || null;
        } catch {}
        const compatibilityWarning = null;
        instances.push({ ...data, folderName: entry.name, javaMajor, compatibilityWarning, running: this.running.has(data.id), lastPlayed: startOfDay(data.lastPlayed) });
      } catch {}
    }
    return instances.sort((a, b) => {
      const aTime = a.lastPlayed || a.createdAt || '';
      const bTime = b.lastPlayed || b.createdAt || '';
      return bTime.localeCompare(aTime);
    });
  }

  async allocateInstanceId(value, reserve = false) {
    await ensureDir(this.instanceRoot);
    const base = safeInstanceFolderName(value);
    for (let index = 1; index <= 1000; index += 1) {
      const suffix = index === 1 ? '' : ` (${index})`;
      const candidate = `${base.slice(0, 48 - suffix.length).trimEnd()}${suffix}`;
      const folder = path.join(this.instanceRoot, candidate);
      if (reserve) {
        try {
          await fsp.mkdir(folder, { recursive: false });
          return candidate;
        } catch (error) {
          if (error.code === 'EEXIST') continue;
          throw error;
        }
      }
      const exists = await fsp.stat(folder).then(() => true).catch((error) => {
        if (error.code === 'ENOENT') return false;
        throw error;
      });
      if (!exists) return candidate;
    }
    throw new Error('同名实例过多，请使用更具体的实例名称');
  }

  async getInstance(id) {
    const folder = path.join(this.instanceRoot, id);
    const instance = JSON.parse(await fsp.readFile(path.join(folder, 'instance.json'), 'utf8'));
    return { ...instance, folderName: path.basename(folder), folder };
  }

  async setInstanceJava(id, javaPath) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法修改 Java');
    const folder = path.join(this.instanceRoot, id);
    const metaPath = path.join(folder, 'instance.json');
    const instance = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
    const value = String(javaPath || '').trim();
    if (value) await this.getJavaVersion(value);
    instance.javaPath = value || null;
    await fsp.writeFile(metaPath, JSON.stringify(instance, null, 2), 'utf8');
    return instance;
  }

  safeModePaths(id) {
    const instanceDir = path.join(this.instanceRoot, id);
    return {
      instanceDir,
      modsDir: path.join(instanceDir, 'mods'),
      backupDir: path.join(instanceDir, '.aether-safemode-mods'),
      markerPath: path.join(instanceDir, '.aether-safemode.json')
    };
  }

  async getSafeModeStatus(id) {
    const instance = await this.getInstance(id);
    const paths = this.safeModePaths(id);
    let marker = null;
    try {
      marker = JSON.parse(await fsp.readFile(paths.markerPath, 'utf8'));
    } catch {}
    let activeMods = 0;
    let disabledMods = 0;
    try {
      activeMods = (await fsp.readdir(paths.modsDir, { withFileTypes: true }))
        .filter((entry) => entry.isFile() && /\.jar$/i.test(entry.name)).length;
    } catch {}
    try {
      disabledMods = (await fsp.readdir(paths.backupDir, { withFileTypes: true }))
        .filter((entry) => entry.isFile() && /\.jar$/i.test(entry.name)).length;
    } catch {}
    const backupExists = await directoryExists(paths.backupDir);
    return {
      instanceId: id,
      instanceName: instance.name,
      running: this.running.has(id),
      disabled: backupExists,
      activeMods,
      disabledMods,
      startedAt: marker?.createdAt || null
    };
  }

  async disableInstanceMods(id) {
    const instance = await this.getInstance(id);
    if (this.running.has(id)) throw new Error('实例正在运行，无法切换模组状态');
    const paths = this.safeModePaths(id);
    const existing = await this.getSafeModeStatus(id);
    if (existing.disabled) return existing;
    if (await directoryExists(paths.backupDir)) {
      throw new Error('检测到未完成的旧安全模式目录，请先恢复模组');
    }
    const activeMods = await directoryExists(paths.modsDir)
      ? (await fsp.readdir(paths.modsDir, { withFileTypes: true }))
        .filter((entry) => entry.isFile() && /\.jar$/i.test(entry.name)).length
      : 0;
    if (await directoryExists(paths.modsDir)) {
      await fsp.rename(paths.modsDir, paths.backupDir);
    } else {
      await ensureDir(paths.backupDir);
    }
    await ensureDir(paths.modsDir);
    await fsp.writeFile(paths.markerPath, JSON.stringify({
      instanceId: id,
      instanceName: instance.name,
      createdAt: new Date().toISOString(),
      activeMods
    }, null, 2), 'utf8');
    return this.getSafeModeStatus(id);
  }

  async restoreInstanceMods(id) {
    await this.getInstance(id);
    const paths = this.safeModePaths(id);
    if (!await directoryExists(paths.backupDir)) {
      await fsp.rm(paths.markerPath, { force: true }).catch(() => {});
      return this.getSafeModeStatus(id);
    }
    let currentEntries = [];
    try {
      currentEntries = await fsp.readdir(paths.modsDir);
    } catch {}
    if (!currentEntries.length) {
      await fsp.rm(paths.modsDir, { recursive: true, force: true }).catch(() => {});
      await fsp.rename(paths.backupDir, paths.modsDir);
    } else {
      await ensureDir(paths.modsDir);
      const backupEntries = await fsp.readdir(paths.backupDir, { withFileTypes: true });
      for (const entry of backupEntries) {
        const source = path.join(paths.backupDir, entry.name);
        let destination = path.join(paths.modsDir, entry.name);
        if (await pathExists(destination)) {
          destination = path.join(paths.modsDir, `${entry.name}.safe-restored-${Date.now()}`);
        }
        await fsp.rename(source, destination);
      }
      await fsp.rm(paths.backupDir, { recursive: true, force: true }).catch(() => {});
    }
    await fsp.rm(paths.markerPath, { force: true }).catch(() => {});
    return this.getSafeModeStatus(id);
  }

  async launchInstanceSafeMode(id, overrides = {}) {
    const before = await this.getSafeModeStatus(id);
    const temporarilyDisabled = !before.disabled;
    let disabled = false;
    try {
      if (temporarilyDisabled) {
        const status = await this.disableInstanceMods(id);
        disabled = status.disabled;
      }
      const launched = await this.launchInstance(id, {
        overrides,
        onExit: async () => {
          if (!temporarilyDisabled) return;
          try {
            await this.restoreInstanceMods(id);
            this.send?.('tools:safe-mode-restored', { instanceId: id });
          } catch (error) {
            this.send?.('tools:safe-mode-restore-error', { instanceId: id, message: error.message });
          }
        }
      });
      return {
        ...launched,
        safeMode: true,
        autoRestore: temporarilyDisabled,
        disabledMods: before.activeMods
      };
    } catch (error) {
      if (temporarilyDisabled && disabled) await this.restoreInstanceMods(id).catch(() => {});
      throw error;
    }
  }

  normalizeLanguageCode(value) {
    const code = String(value || '').trim().toLowerCase().replace(/-/g, '_');
    return /^[a-z0-9_]{2,20}$/.test(code) ? code : '';
  }

  clientLanguageCode(instance, code) {
    const jarPath = path.join(this.root, 'versions', instance.mcVersion, `${instance.mcVersion}.jar`);
    try {
      const zip = new AdmZip(jarPath);
      const languageFiles = new Map();
      for (const entry of zip.getEntries()) {
        const match = /(?:^|\/)lang\/([A-Za-z0-9_]+)\.(?:lang|json)$/i.exec(entry.entryName);
        if (match) languageFiles.set(match[1].toLowerCase(), match[1]);
      }
      return languageFiles.get(code) || code;
    } catch {
      return code;
    }
  }

  async readGameLanguage(folder) {
    try {
      const text = await fsp.readFile(path.join(folder, 'options.txt'), 'utf8');
      const match = text.match(/^lang:([a-z0-9_]{2,20})\s*$/im);
      return match ? this.normalizeLanguageCode(match[1]) : '';
    } catch {
      return '';
    }
  }

  async writeGameLanguage(folder, languageCode, clientCode = languageCode) {
    const code = this.normalizeLanguageCode(languageCode);
    if (!code) throw new Error('语言代码无效');
    const outputCode = String(clientCode || code);
    const optionsPath = path.join(folder, 'options.txt');
    let text = '';
    try {
      text = await fsp.readFile(optionsPath, 'utf8');
    } catch {}
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const hadTrailingNewline = text.endsWith('\n');
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    const languageIndex = lines.findIndex((line) => /^lang:/i.test(line));
    if (languageIndex >= 0) lines[languageIndex] = `lang:${outputCode}`;
    else lines.unshift(`lang:${outputCode}`);
    const output = lines.join(eol) + (hadTrailingNewline || !text ? eol : '');
    await ensureDir(folder);
    await fsp.writeFile(optionsPath, output, 'utf8');
    return code;
  }

  async getInstanceLanguages(id) {
    const instance = await this.getInstance(id);
    const profilePath = path.join(this.root, 'versions', instance.profileId, `${instance.profileId}.json`);
    const profile = JSON.parse(await fsp.readFile(profilePath, 'utf8'));
    const base = profile.inheritsFrom
      ? JSON.parse(await fsp.readFile(path.join(this.root, 'versions', profile.inheritsFrom, `${profile.inheritsFrom}.json`), 'utf8'))
      : profile;
    const assetIndexId = profile.assetIndex?.id || base.assetIndex?.id || instance.mcVersion;
    const indexPath = path.join(this.root, 'assets', 'indexes', `${assetIndexId}.json`);
    let indexMtime = 0;
    try { indexMtime = (await fsp.stat(indexPath)).mtimeMs; } catch {}
    const cacheKey = `${assetIndexId}:${indexMtime}:${this.root}`;
    let languages = this.languageCache.get(cacheKey);

    if (!languages) {
      const byCode = new Map();
      const addLanguage = (code, metadata = {}) => {
        const normalized = this.normalizeLanguageCode(code);
        if (!normalized || normalized === 'deprecated') return;
        const name = String(metadata.name || normalized).trim();
        const region = String(metadata.region || '').trim();
        const existing = byCode.get(normalized);
        if (existing && existing.name !== existing.code) return;
        byCode.set(normalized, {
          code: normalized,
          name,
          region,
          label: `${name}${region ? ' · ' + region : ''} (${normalized})`
        });
      };

      addLanguage('en_us', { name: 'English', region: 'United States' });
      let index = null;
      try { index = JSON.parse(await fsp.readFile(indexPath, 'utf8')); } catch {}
      if (index?.objects) {
        const entries = Object.entries(index.objects)
          .map(([assetPath, item]) => ({ code: assetPath.match(/^minecraft\/lang\/([a-z0-9_]+)\.json$/i)?.[1], item }))
          .filter((entry) => entry.code && entry.code.toLowerCase() !== 'deprecated');
        await Promise.all(entries.map(async ({ code, item }) => {
          let metadata = {};
          try {
            const objectPath = path.join(this.root, 'assets', 'objects', item.hash.slice(0, 2), item.hash);
            const data = JSON.parse((await fsp.readFile(objectPath, 'utf8')).replace(/^\uFEFF/, ''));
            metadata = {
              name: data['language.name'],
              region: data['language.region']
            };
          } catch {}
          addLanguage(code, metadata);
        }));
      }

      if (!index) {
        try {
          const jarPath = path.join(this.root, 'versions', base.id || instance.mcVersion, `${base.id || instance.mcVersion}.jar`);
          const zip = new AdmZip(jarPath);
          for (const entry of zip.getEntries()) {
            const match = /^assets\/minecraft\/lang\/([a-z0-9_]+)\.json$/i.exec(entry.entryName);
            if (!match || match[1].toLowerCase() === 'deprecated') continue;
            try {
              const data = JSON.parse(zip.readAsText(entry).replace(/^\uFEFF/, ''));
              addLanguage(match[1], { name: data['language.name'], region: data['language.region'] });
            } catch {}
          }
        } catch {}
      }

      const priority = new Map([['zh_cn', 0], ['zh_tw', 1], ['lzh', 2], ['en_us', 3]]);
      const collator = new Intl.Collator('zh-CN');
      languages = [...byCode.values()].sort((a, b) => {
        const rankA = priority.has(a.code) ? priority.get(a.code) : 10;
        const rankB = priority.has(b.code) ? priority.get(b.code) : 10;
        return rankA - rankB || collator.compare(a.label, b.label);
      });
      this.languageCache.set(cacheKey, languages);
    }

    const available = new Set(languages.map((item) => item.code));
    let current = this.normalizeLanguageCode(instance.language);
    if (!available.has(current)) current = await this.readGameLanguage(instance.folder);
    if (!available.has(current)) current = available.has('zh_cn') ? 'zh_cn' : 'en_us';
    return { current, languages };
  }

  async setInstanceLanguage(id, languageCode) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法修改语言');
    const { current, languages } = await this.getInstanceLanguages(id);
    const code = this.normalizeLanguageCode(languageCode);
    if (!languages.some((item) => item.code === code)) throw new Error('当前版本不支持该语言');
    const folder = path.join(this.instanceRoot, id);
    const metaPath = path.join(folder, 'instance.json');
    const instance = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
    instance.language = code;
    await this.writeGameLanguage(folder, code, this.clientLanguageCode(instance, code));
    await fsp.writeFile(metaPath, JSON.stringify(instance, null, 2), 'utf8');
    return { ...instance, language: code || current };
  }

  async applyInstanceLanguage(instance, languageCode) {
    const code = this.normalizeLanguageCode(languageCode);
    if (!code) return;
    const { languages } = await this.getInstanceLanguages(instance.id);
    if (!languages.some((item) => item.code === code)) throw new Error('当前版本不支持所选语言');
    await this.writeGameLanguage(instance.folder, code, this.clientLanguageCode(instance, code));
  }

  async listInstanceServers(id) {
    const instance = await this.getInstance(id);
    return readServers(instance.folder);
  }

  async saveInstanceServer(id, payload = {}) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法修改服务器列表');
    const instance = await this.getInstance(id);
    const name = String(payload.name || '').trim().slice(0, 80);
    const ip = String(payload.address || '').trim().replace(/^minecraft:\/\//i, '').replace(/\/+$/, '').slice(0, 255);
    if (!ip || !/^(?:\[[0-9a-f:]+\]|[a-z0-9.-]+)(?::\d{1,5})?$/i.test(ip)) {
      throw new Error('请输入有效的服务器地址，例如 play.example.com:25565');
    }
    const servers = await readServers(instance.folder);
    const existing = servers.find((server) => server.ip.toLowerCase() === ip.toLowerCase());
    if (existing) {
      existing.name = name || existing.name;
    } else {
      if (servers.length >= 1000) throw new Error('服务器列表已达到上限');
      servers.push({ name: name || ip, ip });
    }
    await writeServers(instance.folder, servers);
    return readServers(instance.folder);
  }

  async deleteInstanceServer(id, index) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法修改服务器列表');
    const instance = await this.getInstance(id);
    const servers = await readServers(instance.folder);
    const position = Number(index);
    if (!Number.isInteger(position) || position < 0 || position >= servers.length) throw new Error('服务器条目不存在');
    servers.splice(position, 1);
    await writeServers(instance.folder, servers);
    return readServers(instance.folder);
  }

  async cloneInstance(id) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法克隆');
    const sourceDir = path.join(this.instanceRoot, id);
    const metaPath = path.join(sourceDir, 'instance.json');
    const source = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
    const cloneName = String(source.name + ' 副本').slice(0, 48);
    const newId = await this.allocateInstanceId(cloneName);
    const targetDir = path.join(this.instanceRoot, newId);
    const sourceResolved = path.resolve(sourceDir);
    try {
      await fsp.cp(sourceResolved, targetDir, {
        recursive: true,
        force: false,
        errorOnExist: true,
        filter: (entry) => {
          const relative = path.relative(sourceResolved, entry);
          return relative !== 'logs' && !relative.startsWith('logs' + path.sep) &&
            relative !== 'natives' && !relative.startsWith('natives' + path.sep) &&
            relative !== 'launcher.log';
        }
      });
      const clone = {
        ...source,
        id: newId,
        name: cloneName,
        createdAt: new Date().toISOString(),
        lastPlayed: null,
        playSeconds: 0,
        clonedFrom: id
      };
      await ensureDir(path.join(targetDir, 'logs'));
      for (const folder of ['mods', 'saves', 'resourcepacks', 'shaderpacks']) {
        await ensureDir(path.join(targetDir, folder));
      }
      await fsp.writeFile(path.join(targetDir, 'instance.json'), JSON.stringify(clone, null, 2), 'utf8');
      return { ...clone, folderName: newId };
    } catch (error) {
      await fsp.rm(targetDir, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
  }

  async copyMigrationData(sourceId, targetId, options = {}) {
    if (sourceId === targetId) throw new Error('源实例和目标实例不能相同');
    if (this.running.has(sourceId) || this.running.has(targetId)) throw new Error('实例正在运行，无法迁移数据');
    const source = await this.getInstance(sourceId);
    const target = await this.getInstance(targetId);
    const task = this.tasks.create('migration', `迁移 ${source.name}`);
    let copiedFiles = 0;
    let copiedBytes = 0;
    const collect = async (directory) => {
      let entries = [];
      try {
        entries = await fsp.readdir(directory, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const fullPath = path.join(directory, entry.name);
        let stat;
        try {
          stat = await fsp.lstat(fullPath);
        } catch {
          continue;
        }
        if (stat.isSymbolicLink()) continue;
        if (stat.isDirectory()) {
          await collect(fullPath);
        } else if (stat.isFile()) {
          copiedFiles += 1;
          copiedBytes += stat.size;
        }
      }
    };
    const copyDirectory = async (name) => {
      const from = path.join(source.folder, name);
      const to = path.join(target.folder, name);
      try {
        await fsp.access(from);
      } catch {
        return false;
      }
      await ensureDir(to);
      await fsp.cp(from, to, { recursive: true, force: false, errorOnExist: false });
      await collect(from);
      return true;
    };
    try {
      const directories = [];
      if (options.copySaves !== false) directories.push('saves');
      if (options.copyResources !== false) directories.push('resourcepacks', 'shaderpacks');
      if (options.copyConfig !== false) directories.push('config');
      const copiedDirectories = [];
      for (let index = 0; index < directories.length; index += 1) {
        const name = directories[index];
        this.tasks.update(task, {
          stage: '迁移实例数据',
          detail: `正在复制 ${name}`,
          progress: Math.round(((index + 1) / (directories.length + 2)) * 90)
        });
        if (await copyDirectory(name)) copiedDirectories.push(name);
      }
      const rootFiles = [];
      if (options.copyConfig !== false) rootFiles.push('options.txt');
      if (options.copyServers !== false) rootFiles.push('servers.dat');
      for (const name of rootFiles) {
        const from = path.join(source.folder, name);
        const to = path.join(target.folder, name);
        try {
          const stat = await fsp.stat(from);
          if (!stat.isFile()) continue;
          if (!await fileExists(to, 1)) await fsp.copyFile(from, to);
          copiedFiles += 1;
          copiedBytes += stat.size;
        } catch {}
      }
      const metaPath = path.join(target.folder, 'instance.json');
      const meta = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
      meta.migratedFrom = {
        instanceId: source.id,
        name: source.name,
        mcVersion: source.mcVersion,
        loader: source.loader,
        migratedAt: new Date().toISOString()
      };
      await fsp.writeFile(metaPath, JSON.stringify(meta, null, 2), 'utf8');
      const result = { taskId: task.id, copiedFiles, copiedBytes, directories: copiedDirectories, rootFiles };
      this.tasks.update(task, { stage: '实例数据迁移完成', detail: `${copiedFiles} 个文件`, progress: 92 }, true);
      this.tasks.complete(task, '玩家数据已复制');
      return result;
    } catch (error) {
      this.tasks.fail(task, error);
      throw error;
    }
  }

  async addInstanceFilesToArchive(zip, sourceDir, destinationPath) {
    const output = path.resolve(destinationPath);
    const walk = async (directory) => {
      const entries = await fsp.readdir(directory, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(directory, entry.name);
        const relative = path.relative(sourceDir, fullPath);
        const archivePath = relative.split(path.sep).join('/');
        const topLevel = archivePath.split('/')[0];
        if (['logs', 'natives', 'backups'].includes(topLevel)) continue;
        if (entry.name.endsWith('.part') || archivePath === 'launcher.log') continue;
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          await walk(fullPath);
          continue;
        }
        if (!entry.isFile() || path.resolve(fullPath) === output) continue;
        const directoryPath = path.dirname(archivePath);
        zip.addLocalFile(fullPath, directoryPath === '.' ? '' : directoryPath, entry.name);
      }
    };
    await walk(sourceDir);
  }

  async writeInstanceArchive(id, destinationPath, kind = 'export') {
    if (this.running.has(id)) throw new Error('实例正在运行，无法导出或备份');
    const instance = await this.getInstance(id);
    const destination = path.resolve(String(destinationPath || ''));
    if (!destinationPath) throw new Error('缺少导出目标路径');
    const zip = new AdmZip();
    await this.addInstanceFilesToArchive(zip, instance.folder, destination);
    const manifest = {
      format: 'aether-instance-archive',
      formatVersion: 1,
      kind,
      instanceId: id,
      instanceName: instance.name,
      minecraftVersion: instance.mcVersion,
      loader: instance.loader,
      loaderVersion: instance.loaderVersion || null,
      createdAt: new Date().toISOString()
    };
    zip.addFile('.aether-instance.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'));
    await ensureDir(path.dirname(destination));
    await zip.writeZipPromise(destination);
    const stat = await fsp.stat(destination);
    return { path: destination, fileName: path.basename(destination), size: stat.size, kind, createdAt: manifest.createdAt };
  }

  async exportInstance(id, destinationPath) {
    return this.writeInstanceArchive(id, destinationPath, 'export');
  }

  async extractInstanceArchive(zip, targetDir) {
    const entries = zip.getEntries();
    const totalSize = entries.reduce((sum, entry) => sum + (Number(entry.header?.size) || 0), 0);
    if (totalSize > 16 * 1024 * 1024 * 1024) throw new Error('实例包解压后超过 16 GB，已拒绝导入');
    const targetRoot = path.resolve(targetDir);
    for (const entry of entries) {
      const relative = archiveSafeRelative(entry.entryName);
      if (!relative || relative === '.aether-instance.json') continue;
      const destination = path.resolve(targetRoot, relative);
      if (destination !== targetRoot && !destination.startsWith(targetRoot + path.sep)) {
        throw new Error('实例包包含不安全的文件路径');
      }
      if (entry.isDirectory) {
        await ensureDir(destination);
      } else {
        await ensureDir(path.dirname(destination));
        await fsp.writeFile(destination, entry.getData());
      }
    }
  }

  async importInstance(archivePath) {
    const sourcePath = path.resolve(String(archivePath || ''));
    if (!archivePath || !await fileExists(sourcePath, 1)) throw new Error('实例包不存在');
    let zip;
    let source;
    try {
      zip = new AdmZip(sourcePath);
      const entry = zip.getEntry('instance.json');
      if (!entry) throw new Error('实例包缺少 instance.json');
      source = JSON.parse(entry.getData().toString('utf8'));
    } catch (error) {
      throw new Error('无法读取实例包：' + error.message);
    }
    if (!source.profileId || !source.mcVersion || !source.loader) throw new Error('实例包元数据不完整');
    const importedName = String((source.name || path.basename(sourcePath, path.extname(sourcePath)) || '导入实例') + '（导入）').slice(0, 48);
    const id = await this.allocateInstanceId(importedName);
    const targetDir = path.join(this.instanceRoot, id);
    try {
      await ensureDir(targetDir);
      await this.extractInstanceArchive(zip, targetDir);
      const imported = {
        ...source,
        id,
        name: importedName,
        createdAt: new Date().toISOString(),
        lastPlayed: null,
        playSeconds: 0,
        importedAt: new Date().toISOString(),
        importedFrom: sourcePath
      };
      await ensureDir(path.join(targetDir, 'logs'));
      for (const folder of ['mods', 'saves', 'resourcepacks', 'shaderpacks']) {
        await ensureDir(path.join(targetDir, folder));
      }
      await fsp.writeFile(path.join(targetDir, 'instance.json'), JSON.stringify(imported, null, 2), 'utf8');
      return { ...imported, folderName: id };
    } catch (error) {
      await fsp.rm(targetDir, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
  }

  async createInstanceBackup(id) {
    await ensureDir(this.backupRoot);
    const instance = await this.getInstance(id);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = safeName(instance.name) + '-' + timestamp + '.aetherbackup';
    return this.writeInstanceArchive(id, path.join(this.backupRoot, fileName), 'backup');
  }

  async listInstanceBackups(id) {
    await ensureDir(this.backupRoot);
    const entries = await fsp.readdir(this.backupRoot, { withFileTypes: true });
    const backups = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.aetherbackup')) continue;
      const fullPath = path.join(this.backupRoot, entry.name);
      try {
        const zip = new AdmZip(fullPath);
        const manifestEntry = zip.getEntry('.aether-instance.json');
        if (!manifestEntry) continue;
        const manifest = JSON.parse(manifestEntry.getData().toString('utf8'));
        if (manifest.format !== 'aether-instance-archive' || manifest.instanceId !== id) continue;
        const stat = await fsp.stat(fullPath);
        backups.push({
          path: fullPath,
          fileName: entry.name,
          size: stat.size,
          createdAt: manifest.createdAt || stat.mtime.toISOString(),
          instanceName: manifest.instanceName || ''
        });
      } catch {}
    }
    backups.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return { backupRoot: this.backupRoot, backups };
  }

  async restoreInstanceBackup(id, backupPath) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法恢复备份');
    const instance = await this.getInstance(id);
    const backupRoot = path.resolve(this.backupRoot);
    const sourcePath = path.resolve(String(backupPath || ''));
    if (!sourcePath.startsWith(backupRoot + path.sep) || !await fileExists(sourcePath, 1)) {
      throw new Error('备份文件无效或已被移动');
    }
    const zip = new AdmZip(sourcePath);
    const manifestEntry = zip.getEntry('.aether-instance.json');
    if (!manifestEntry) throw new Error('备份文件缺少清单');
    const manifest = JSON.parse(manifestEntry.getData().toString('utf8'));
    if (manifest.format !== 'aether-instance-archive' || manifest.instanceId !== id) {
      throw new Error('备份不属于当前实例');
    }
    const tempDir = path.join(this.instanceRoot, '.restore-' + crypto.randomUUID());
    const oldDir = path.join(this.instanceRoot, '.restore-old-' + crypto.randomUUID());
    const targetDir = instance.folder;
    try {
      await ensureDir(tempDir);
      await this.extractInstanceArchive(zip, tempDir);
      const restored = JSON.parse(await fsp.readFile(path.join(tempDir, 'instance.json'), 'utf8'));
      const metadata = {
        ...restored,
        id,
        name: instance.name,
        createdAt: instance.createdAt || restored.createdAt,
        lastPlayed: restored.lastPlayed || null,
        playSeconds: Number(restored.playSeconds) || 0,
        restoredAt: new Date().toISOString()
      };
      await fsp.writeFile(path.join(tempDir, 'instance.json'), JSON.stringify(metadata, null, 2), 'utf8');
      await ensureDir(path.join(tempDir, 'logs'));
      await fsp.rename(targetDir, oldDir);
      try {
        await fsp.rename(tempDir, targetDir);
      } catch (error) {
        await fsp.rename(oldDir, targetDir).catch(() => {});
        throw error;
      }
      await fsp.rm(oldDir, { recursive: true, force: true }).catch(() => {});
      return { instanceId: id, restoredAt: metadata.restoredAt, source: sourcePath };
    } catch (error) {
      await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
  }

  async diagnoseInstance(id, exitCode = null) {
    const instance = await this.getInstance(id);
    const log = await this.readInstanceLog(id);
    return {
      ...analyzeCrashLog(log, exitCode),
      instanceId: id,
      instanceName: instance.name,
      logPath: path.join(instance.folder, 'logs', 'launcher.log')
    };
  }

  async inspectInstanceHealth(id) {
    const instance = await this.getInstance(id);
    const categoryDefinitions = [
      ['mods', '模组'],
      ['saves', '存档'],
      ['resourcepacks', '资源包'],
      ['shaderpacks', '光影'],
      ['logs', '日志'],
      ['config', '配置'],
      ['natives', '运行库'],
      ['backups', '备份'],
      ['other', '其他']
    ];
    const categories = Object.fromEntries(categoryDefinitions.map(([key, label]) => [key, { key, label, bytes: 0, files: 0 }]));
    const topFiles = [];
    const tempFiles = [];
    let launcherLogBytes = 0;
    let totalBytes = 0;
    let fileCount = 0;
    let truncated = false;
    const categoryFor = (relative) => {
      const top = relative.split('/')[0];
      return categories[top] ? top : 'other';
    };
    const walk = async (directory) => {
      if (fileCount >= 200000) {
        truncated = true;
        return;
      }
      let entries = [];
      try {
        entries = await fsp.readdir(directory, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (fileCount >= 200000) {
          truncated = true;
          return;
        }
        const fullPath = path.join(directory, entry.name);
        let stat;
        try {
          stat = await fsp.lstat(fullPath);
        } catch {
          continue;
        }
        if (stat.isSymbolicLink()) continue;
        if (stat.isDirectory()) {
          await walk(fullPath);
          continue;
        }
        if (!stat.isFile()) continue;
        const relative = path.relative(instance.folder, fullPath).split(path.sep).join('/');
        const categoryKey = categoryFor(relative);
        fileCount += 1;
        totalBytes += stat.size;
        categories[categoryKey].bytes += stat.size;
        categories[categoryKey].files += 1;
        topFiles.push({ path: relative, size: stat.size, category: categoryKey });
        const lower = relative.toLowerCase();
        if (/\.(?:part|tmp|download)$/i.test(lower)) {
          tempFiles.push({ path: relative, size: stat.size });
        }
        if (/^logs\/launcher\.log(?:\.1)?$/i.test(relative)) launcherLogBytes += stat.size;
      }
    };
    await walk(instance.folder);

    const modsDir = path.join(instance.folder, 'mods');
    await ensureDir(modsDir);
    const modEntries = await fsp.readdir(modsDir, { withFileTypes: true }).catch(() => []);
    const activeMods = [];
    const disabledMods = [];
    const corruptMods = [];
    for (const entry of modEntries) {
      if (!entry.isFile() || !/\.jar(?:\.disabled)?$/i.test(entry.name)) continue;
      const fullPath = path.join(modsDir, entry.name);
      let stat;
      try {
        stat = await fsp.stat(fullPath);
      } catch {
        continue;
      }
      const enabled = !entry.name.toLowerCase().endsWith('.disabled');
      if (!enabled) {
        disabledMods.push({ fileName: entry.name, size: stat.size });
        continue;
      }
      try {
        const zip = new AdmZip(fullPath);
        const metadata = parseModMetadata(zip, entry.name);
        activeMods.push({ fileName: entry.name, size: stat.size, modifiedAt: stat.mtime.toISOString(), ...metadata });
      } catch (error) {
        corruptMods.push({ fileName: entry.name, size: stat.size, error: error.message });
      }
    }

    const modsById = new Map();
    const providedModIds = new Set();
    for (const mod of activeMods) {
      const modId = String(mod.id || '').toLowerCase();
      if (!modId) continue;
      if (!modsById.has(modId)) modsById.set(modId, []);
      modsById.get(modId).push(mod);
      for (const providedId of mod.provides || []) {
        const normalized = String(providedId || '').trim().toLowerCase();
        if (normalized) providedModIds.add(normalized);
      }
    }
    const duplicateModIds = [...modsById.entries()]
      .filter(([, mods]) => mods.length > 1)
      .map(([modId, mods]) => {
        const sorted = [...mods].sort((a, b) => {
          const timeDifference = Date.parse(b.modifiedAt || 0) - Date.parse(a.modifiedAt || 0);
          return timeDifference || b.size - a.size;
        });
        return {
          modId,
          files: sorted.map((mod) => mod.fileName),
          recommended: sorted[0].fileName
        };
      });
    const builtInDependencies = new Set([
      'minecraft', 'java', 'fabricloader', 'forge', 'neoforge', 'fml', 'lowcodefml',
      'javafml', 'quilt_loader', 'quilted_fabric_loader'
    ]);
    const missingDependencies = [];
    const seenMissing = new Set();
    for (const mod of activeMods) {
      for (const dependency of mod.dependencies || []) {
        const dependencyId = String(dependency.modId || '').toLowerCase();
        if (!dependencyId
          || builtInDependencies.has(dependencyId)
          || modsById.has(dependencyId)
          || providedModIds.has(dependencyId)) continue;
        const key = `${mod.fileName}:${dependencyId}`;
        if (seenMissing.has(key)) continue;
        seenMissing.add(key);
        missingDependencies.push({
          requiredBy: mod.name || mod.fileName,
          fileName: mod.fileName,
          modId: dependency.modId,
          version: dependency.version || '*'
        });
      }
    }

    const issues = [];
    const recommendations = [];
    let score = 100;
    if (instance.loader === 'vanilla' && activeMods.length) {
      score -= 35;
      issues.push({
        severity: 'error',
        title: '原版实例无法加载模组',
        detail: `mods 目录中有 ${activeMods.length} 个启用的 JAR，但当前实例是原版。`
      });
      recommendations.push('将实例切换为 Fabric、Forge 或 NeoForge，或把模组移到对应的模组实例。');
    }
    for (const duplicate of duplicateModIds.slice(0, 8)) {
      score -= 15;
      issues.push({
        severity: 'error',
        title: `重复模组 ID：${duplicate.modId}`,
        detail: duplicate.files.join('、')
      });
    }
    if (duplicateModIds.length) recommendations.push('同一个模组 ID 只保留一个启用版本，避免加载器拒绝启动。');
    for (const missing of missingDependencies.slice(0, 8)) {
      score -= 8;
      issues.push({
        severity: 'warning',
        title: `缺少前置：${missing.modId}`,
        detail: `${missing.requiredBy} 需要 ${missing.version}`
      });
    }
    if (missingDependencies.length) recommendations.push('在模组库中安装缺失的前置模组，或确认它仅是客户端/服务端可选依赖。');
    for (const corrupt of corruptMods.slice(0, 6)) {
      score -= 12;
      issues.push({ severity: 'error', title: `无法读取 ${corrupt.fileName}`, detail: corrupt.error });
    }
    if (corruptMods.length) recommendations.push('重新下载无法读取的 JAR；不要手动修改压缩包内部文件。');
    if (tempFiles.length) {
      score -= 4;
      issues.push({
        severity: 'warning',
        title: `发现 ${tempFiles.length} 个临时下载文件`,
        detail: `可以安全释放 ${formatBytes(tempFiles.reduce((sum, file) => sum + file.size, 0))}。`
      });
      recommendations.push('使用本页的“安全清理”删除未完成的临时文件。');
    }
    if (launcherLogBytes > 50 * 1024 * 1024) {
      score -= 5;
      issues.push({
        severity: 'warning',
        title: '启动器日志占用较大',
        detail: `launcher.log 共 ${formatBytes(launcherLogBytes)}，可清理后重新生成。`
      });
    }
    if (disabledMods.length) {
      issues.push({
        severity: 'info',
        title: `${disabledMods.length} 个模组已停用`,
        detail: '停用模组不会参与加载，但仍会占用磁盘空间。'
      });
    }
    if (!issues.length) {
      issues.push({
        severity: 'ok',
        title: '未发现明显问题',
        detail: activeMods.length ? `已检查 ${activeMods.length} 个启用模组。` : '实例结构与模组目录正常。'
      });
    }
    score = Math.max(0, Math.min(100, score));
    const cleanableBytes = tempFiles.reduce((sum, file) => sum + file.size, 0) + launcherLogBytes;
    const recommendationsUnique = [...new Set(recommendations)];
    return {
      instanceId: id,
      instanceName: instance.name,
      mcVersion: instance.mcVersion,
      loader: instance.loader,
      running: this.running.has(id),
      checkedAt: new Date().toISOString(),
      score,
      totalBytes,
      fileCount,
      truncated,
      cleanableBytes,
      categories: categoryDefinitions.map(([key]) => categories[key]),
      topFiles: topFiles.sort((a, b) => b.size - a.size).slice(0, 16),
      mods: {
        active: activeMods.length,
        disabled: disabledMods.length,
        corrupt: corruptMods.length,
        corruptFiles: corruptMods,
        duplicateIds: duplicateModIds,
        missingDependencies
      },
      tempFiles: {
        count: tempFiles.length,
        bytes: tempFiles.reduce((sum, file) => sum + file.size, 0),
        preview: tempFiles.slice(0, 12)
      },
      launcherLogBytes,
      issues,
      recommendations: recommendationsUnique
    };
  }

  async repairInstanceHealthArtifacts(id) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法隔离损坏或重复模组');
    const instance = await this.getInstance(id);
    const report = await this.inspectInstanceHealth(id);
    const modsDir = path.resolve(instance.folder, 'mods');
    const targets = [];
    const queued = new Set();
    const addTarget = (fileName, reason, detail = '') => {
      const safeFile = path.basename(String(fileName || ''));
      if (!safeFile || safeFile !== fileName || queued.has(safeFile)) return;
      queued.add(safeFile);
      targets.push({ fileName: safeFile, reason, detail });
    };
    for (const corrupt of report.mods.corruptFiles || []) {
      addTarget(corrupt.fileName, 'corrupt', corrupt.error || '无法读取模组元数据');
    }
    for (const duplicate of report.mods.duplicateIds || []) {
      const keep = duplicate.recommended || duplicate.files?.[0] || '';
      for (const fileName of duplicate.files || []) {
        if (fileName === keep) continue;
        addTarget(fileName, 'duplicate', `重复模组 ID：${duplicate.modId}，已保留 ${keep}`);
      }
    }
    if (!targets.length) {
      return { quarantineDir: null, quarantined: [], kept: [] };
    }
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const quarantineDir = path.join(this.backupRoot, 'repairs', id, timestamp);
    await ensureDir(quarantineDir);
    const quarantined = [];
    const kept = [];
    for (const duplicate of report.mods.duplicateIds || []) {
      const keep = duplicate.recommended || duplicate.files?.[0] || '';
      if (keep) kept.push({ modId: duplicate.modId, fileName: keep });
    }
    for (const target of targets) {
      const source = path.resolve(modsDir, target.fileName);
      if (!source.startsWith(modsDir + path.sep) || !await fileExists(source, 1)) continue;
      let destination = path.join(quarantineDir, target.fileName);
      if (await pathExists(destination)) {
        const extension = path.extname(target.fileName);
        destination = path.join(quarantineDir, path.basename(target.fileName, extension) + '-' + Date.now() + extension);
      }
      await fsp.rename(source, destination);
      quarantined.push({ ...target, destination });
    }
    return { quarantineDir: quarantined.length ? quarantineDir : null, quarantined, kept };
  }

  async cleanupInstanceHealthArtifacts(id) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法安全清理临时文件');
    const instance = await this.getInstance(id);
    const candidates = [];
    const walk = async (directory) => {
      let entries = [];
      try {
        entries = await fsp.readdir(directory, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const fullPath = path.join(directory, entry.name);
        let stat;
        try {
          stat = await fsp.lstat(fullPath);
        } catch {
          continue;
        }
        if (stat.isSymbolicLink()) continue;
        if (stat.isDirectory()) {
          await walk(fullPath);
          continue;
        }
        if (!stat.isFile()) continue;
        const relative = path.relative(instance.folder, fullPath).split(path.sep).join('/');
        const safe = /\.(?:part|tmp|download)$/i.test(relative) || /^logs\/launcher\.log(?:\.1)?$/i.test(relative);
        if (safe) candidates.push({ fullPath, relative, size: stat.size });
      }
    };
    await walk(instance.folder);
    let removedBytes = 0;
    const removed = [];
    for (const file of candidates) {
      const root = path.resolve(instance.folder);
      const resolved = path.resolve(file.fullPath);
      if (!resolved.startsWith(root + path.sep)) continue;
      try {
        await fsp.unlink(resolved);
        removedBytes += file.size;
        removed.push(file.relative);
      } catch {}
    }
    return { count: removed.length, bytes: removedBytes, files: removed };
  }

  assertModFileName(fileName) {
    const value = String(fileName || '');
    if (path.basename(value) !== value || !/\.jar(?:\.disabled)?$/i.test(value)) {
      throw new Error('模组文件名无效');
    }
    return value;
  }

  async listInstanceMods(id) {
    const folder = path.join(this.instanceRoot, id, 'mods');
    await ensureDir(folder);
    const entries = await fsp.readdir(folder, { withFileTypes: true });
    const mods = [];
    for (const entry of entries) {
      if (!entry.isFile() || !/\.jar(?:\.disabled)?$/i.test(entry.name)) continue;
      const full = path.join(folder, entry.name);
      let stat;
      try { stat = await fsp.stat(full); } catch { continue; }
      const enabled = !entry.name.toLowerCase().endsWith('.disabled');
      const jarName = enabled ? entry.name : entry.name.slice(0, -'.disabled'.length);
      mods.push({
        fileName: entry.name,
        name: jarName.replace(/\.jar$/i, ''),
        enabled,
        size: stat.size,
        modifiedAt: stat.mtime.toISOString()
      });
    }
    return mods.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  }

  async importLocalMods(id, filePaths) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法导入模组');
    const instance = await this.getInstance(id);
    if (!['fabric', 'forge', 'neoforge'].includes(instance.loader)) throw new Error('当前实例不支持模组');
    const modsDir = path.join(instance.folder, 'mods');
    await ensureDir(modsDir);
    const paths = [...new Set((Array.isArray(filePaths) ? filePaths : []).map((item) => path.resolve(String(item || ''))))].slice(0, 100);
    const imported = [];
    const skipped = [];
    const failed = [];
    for (const sourcePath of paths) {
      try {
        if (!/\.jar$/i.test(sourcePath) || !await fileExists(sourcePath, 1)) throw new Error('不是有效的 JAR 文件');
        const originalName = path.basename(sourcePath);
        let targetName = originalName;
        let target = path.join(modsDir, targetName);
        if (await fileExists(target, 1)) {
          const sourceHash = await sha1File(sourcePath);
          const targetHash = await sha1File(target);
          if (sourceHash === targetHash) {
            skipped.push(originalName);
            continue;
          }
          const extension = path.extname(originalName);
          const base = path.basename(originalName, extension);
          let index = 1;
          do {
            targetName = base + '-' + index + extension;
            target = path.join(modsDir, targetName);
            index += 1;
          } while (await fileExists(target, 1));
        }
        await fsp.copyFile(sourcePath, target);
        imported.push({ fileName: targetName, source: sourcePath });
      } catch (error) {
        failed.push({ fileName: path.basename(sourcePath), error: error.message });
      }
    }
    return { imported, skipped, failed };
  }

  async setInstanceModEnabled(id, fileName, enabled) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法修改模组');
    const sourceName = this.assertModFileName(fileName);
    const folder = path.join(this.instanceRoot, id, 'mods');
    const enabledName = sourceName.toLowerCase().endsWith('.disabled')
      ? sourceName.slice(0, -'.disabled'.length)
      : sourceName;
    const targetName = enabled ? enabledName : enabledName + '.disabled';
    const source = path.join(folder, sourceName);
    const target = path.join(folder, targetName);
    if (!await fileExists(source)) throw new Error('模组文件不存在');
    if (source !== target && await fileExists(target)) throw new Error('目标模组文件已存在');
    if (source !== target) await fsp.rename(source, target);
    return { fileName: targetName, enabled: Boolean(enabled) };
  }

  async deleteInstanceMod(id, fileName) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法删除模组');
    const safeName = this.assertModFileName(fileName);
    const target = path.join(this.instanceRoot, id, 'mods', safeName);
    if (!await fileExists(target)) throw new Error('模组文件不存在');
    await fsp.rm(target, { force: true });
    return true;
  }

  async setInstanceMemory(id, memory) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法修改内存');
    const folder = path.join(this.instanceRoot, id);
    const metaPath = path.join(folder, 'instance.json');
    const instance = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
    instance.memory = Math.max(512, Math.min(32768, Number(memory) || 4096));
    await fsp.writeFile(metaPath, JSON.stringify(instance, null, 2), 'utf8');
    return instance;
  }

  async setInstanceJvmArgs(id, jvmArgs) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法修改 JVM 参数');
    const folder = path.join(this.instanceRoot, id);
    const metaPath = path.join(folder, 'instance.json');
    const instance = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
    const value = String(jvmArgs || '').trim().slice(0, 2000);
    instance.jvmArgs = value || null;
    await fsp.writeFile(metaPath, JSON.stringify(instance, null, 2), 'utf8');
    return instance;
  }

  async repairInstance(id) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法修复');
    const instance = await this.getInstance(id);
    const settings = this.getSettings();
    const task = this.tasks.create('repair', '修复 ' + instance.name);
    try {
      this.tasks.update(task, { stage: '校验实例', detail: instance.mcVersion + ' · ' + instance.loader, progress: 2 }, true);
      if (['vanilla', 'fabric'].includes(instance.loader)) {
        const resolved = await this.resolveProfile(instance.mcVersion, instance.loader, instance.loaderVersion || null);
        await this.installVersion({ mcVersion: instance.mcVersion, loader: instance.loader, profileId: resolved.profileId, ...resolved, task, settings });
        instance.profileId = resolved.profileId;
        instance.loaderVersion = resolved.loaderVersion || instance.loaderVersion || null;
      } else if (instance.loader === 'forge') {
        const vanilla = await this.fetchVanillaVersion(instance.mcVersion);
        const vanillaResolved = await this.resolveProfile(instance.mcVersion, 'vanilla');
        await this.installVersion({ mcVersion: instance.mcVersion, loader: 'vanilla', profileId: vanillaResolved.profileId, ...vanillaResolved, task, settings });
        const forgeVersion = instance.loaderVersion || await this.getForgeVersion(instance.mcVersion);
        const installerJava = await this.resolveJava(vanilla, instance.javaPath || null, task);
        const installed = await this.runForgeInstaller({ mcVersion: instance.mcVersion, forgeVersion, javaPath: installerJava, task });
        instance.profileId = installed.forgeId;
        instance.loaderVersion = forgeVersion;
      } else if (instance.loader === 'neoforge') {
        const vanilla = await this.fetchVanillaVersion(instance.mcVersion);
        const vanillaResolved = await this.resolveProfile(instance.mcVersion, 'vanilla');
        await this.installVersion({ mcVersion: instance.mcVersion, loader: 'vanilla', profileId: vanillaResolved.profileId, ...vanillaResolved, task, settings });
        const versions = await this.getNeoForgeVersions(instance.mcVersion);
        const neoForgeVersion = instance.loaderVersion || versions.find((version) => !/(?:alpha|beta|snapshot|pre)/i.test(version)) || versions[0];
        if (!neoForgeVersion) throw new Error('没有找到兼容的 NeoForge 安装器');
        const installerJava = await this.resolveJava(vanilla, instance.javaPath || null, task);
        const installed = await this.runNeoForgeInstaller({ mcVersion: instance.mcVersion, neoForgeVersion, javaPath: installerJava, task });
        instance.profileId = installed.neoForgeId;
        instance.loaderVersion = neoForgeVersion;
      } else {
        throw new Error('当前加载器暂不支持实例修复');
      }
      instance.repairedAt = new Date().toISOString();
      await fsp.writeFile(path.join(this.instanceRoot, id, 'instance.json'), JSON.stringify(instance, null, 2), 'utf8');
      this.tasks.complete(task, '实例文件已修复');
      return { ...instance, taskId: task.id };
    } catch (error) {
      this.tasks.fail(task, error);
      throw error;
    }
  }

  async repairToVanilla(id) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法修复');
    const instance = await this.getInstance(id);
    if (instance.loader === 'vanilla') return instance;
    const settings = this.getSettings();
    const task = this.tasks.create('repair', `修复 ${instance.name}`);
    try {
      this.tasks.update(task, { stage: '转换为原版实例', detail: `Minecraft ${instance.mcVersion}`, progress: 3 }, true);
      const resolved = await this.resolveProfile(instance.mcVersion, 'vanilla');
      await this.installVersion({ mcVersion: instance.mcVersion, loader: 'vanilla', profileId: resolved.profileId, ...resolved, task, settings });
      instance.loader = 'vanilla';
      instance.loaderVersion = null;
      instance.profileId = resolved.profileId;
      instance.icon = 'MC';
      instance.repairedAt = new Date().toISOString();
      delete instance.compatibilityWarning;
      await fsp.writeFile(path.join(this.instanceRoot, id, 'instance.json'), JSON.stringify(instance, null, 2), 'utf8');
      this.tasks.complete(task, '实例已修复为原版');
      return { ...instance, taskId: task.id };
    } catch (error) {
      this.tasks.fail(task, error);
      throw error;
    }
  }

  async getInstanceDetails(id) {
    const instance = await this.getInstance(id);
    const folder = path.join(this.instanceRoot, id);
    let fileCount = 0;
    let sizeBytes = 0;
    const walk = async (dir) => {
      let entries = [];
      try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await walk(full);
        else {
          fileCount += 1;
          try { sizeBytes += (await fsp.stat(full)).size; } catch {}
        }
      }
    };
    await walk(folder);
    const countFiles = async (dir) => {
      let count = 0;
      const visit = async (current) => {
        let entries = [];
        try { entries = await fsp.readdir(current, { withFileTypes: true }); } catch { return; }
        for (const entry of entries) {
          if (entry.isDirectory()) await visit(path.join(current, entry.name));
          else count += 1;
        }
      };
      await visit(dir);
      return count;
    };
    const javaMajor = instance.javaPath ? await this.getJavaVersion(instance.javaPath).catch(() => null) : null;
    return {
      ...instance,
      folder,
      fileCount,
      sizeBytes,
      modsCount: instance.modpack ? await countFiles(path.join(folder, 'mods')) : await countFiles(path.join(folder, 'mods')),
      savesCount: await countFiles(path.join(folder, 'saves')),
      javaMajor,
      javaMode: instance.javaPath ? '手动指定' : '自动匹配',
      logPath: path.join(folder, 'logs', 'launcher.log')
    };
  }

  async readInstanceLog(id) {
    const folder = path.join(this.instanceRoot, id);
    const candidates = [path.join(folder, 'logs', 'launcher.log'), path.join(folder, 'logs', 'latest.log')];
    for (const candidate of candidates) {
      try {
        const content = await fsp.readFile(candidate, 'utf8');
        return content.slice(-60000);
      } catch {}
    }
    return '';
  }

  async listInstanceWorlds(id) {
    const instance = await this.getInstance(id);
    const savesDir = path.join(instance.folder, 'saves');
    await ensureDir(savesDir);
    const entries = await fsp.readdir(savesDir, { withFileTypes: true });
    const worlds = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const worldDir = path.join(savesDir, entry.name);
      const levelPath = path.join(worldDir, 'level.dat');
      let stat;
      try { stat = await fsp.stat(levelPath); } catch { continue; }
      let seed = null;
      let levelName = entry.name;
      let lastPlayed = null;
      try {
        const raw = await fsp.readFile(levelPath);
        const data = raw[0] === 0x1f && raw[1] === 0x8b ? zlib.gunzipSync(raw) : raw;
        const level = readNbt(data);
        const dataTag = level.value?.Data || {};
        seed = levelSeed(level);
        levelName = dataTag.LevelName || entry.name;
        lastPlayed = dataTag.LastPlayed !== undefined ? String(dataTag.LastPlayed) : null;
      } catch {}
      worlds.push({ folderName: entry.name, name: String(levelName), seed, lastPlayed, modifiedAt: stat.mtime.toISOString(), size: stat.size });
    }
    return worlds.sort((a, b) => String(b.modifiedAt).localeCompare(String(a.modifiedAt)));
  }

  async backupInstanceWorld(id, folderName) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法备份世界');
    const instance = await this.getInstance(id);
    const savesDir = path.resolve(instance.folder, 'saves');
    const safeFolder = path.basename(String(folderName || ''));
    if (!safeFolder || safeFolder !== folderName) throw new Error('世界目录名称无效');
    const worldDir = path.resolve(savesDir, safeFolder);
    if (!worldDir.startsWith(savesDir + path.sep) || !await fileExists(path.join(worldDir, 'level.dat'), 1)) throw new Error('世界不存在');
    const backupDir = path.join(this.backupRoot, 'worlds', id);
    await ensureDir(backupDir);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const destination = path.join(backupDir, safeName(safeFolder) + '-' + timestamp + '.aetherworld');
    const zip = new AdmZip();
    zip.addLocalFolder(worldDir, safeFolder);
    zip.addFile('.aether-world.json', Buffer.from(JSON.stringify({
      format: 'aether-world-backup',
      version: 1,
      instanceId: id,
      instanceName: instance.name,
      worldFolder: safeFolder,
      createdAt: new Date().toISOString()
    }, null, 2), 'utf8'));
    await zip.writeZipPromise(destination);
    const stat = await fsp.stat(destination);
    return {
      path: destination,
      fileName: path.basename(destination),
      size: stat.size,
      worldFolder: safeFolder,
      createdAt: new Date().toISOString()
    };
  }

  async listWorldBackups(id) {
    await this.getInstance(id);
    const backupDir = path.join(this.backupRoot, 'worlds', id);
    let entries = [];
    try {
      entries = await fsp.readdir(backupDir, { withFileTypes: true });
    } catch {
      return { backupRoot: backupDir, backups: [] };
    }
    const backups = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.aetherworld')) continue;
      const fullPath = path.join(backupDir, entry.name);
      let manifest = null;
      let worldFolder = path.basename(entry.name, path.extname(entry.name));
      try {
        const zip = new AdmZip(fullPath);
        const manifestEntry = zip.getEntry('.aether-world.json');
        if (manifestEntry) manifest = JSON.parse(manifestEntry.getData().toString('utf8'));
        if (!manifest?.worldFolder) {
          const candidate = zip.getEntries()
            .map((item) => String(item.entryName || '').split('/')[0])
            .find((name) => name && name !== '.aether-world.json');
          if (candidate) worldFolder = candidate;
        } else {
          worldFolder = manifest.worldFolder;
        }
      } catch {}
      const stat = await fsp.stat(fullPath).catch(() => null);
      if (!stat) continue;
      backups.push({
        path: fullPath,
        fileName: entry.name,
        worldFolder,
        name: manifest?.worldName || worldFolder,
        createdAt: manifest?.createdAt || stat.mtime.toISOString(),
        modifiedAt: stat.mtime.toISOString(),
        size: stat.size
      });
    }
    backups.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return { backupRoot: backupDir, backups };
  }

  async backupAllInstanceWorlds(id) {
    const worlds = await this.listInstanceWorlds(id);
    const backups = [];
    for (const world of worlds) {
      backups.push(await this.backupInstanceWorld(id, world.folderName));
    }
    return {
      count: backups.length,
      totalBytes: backups.reduce((sum, item) => sum + (Number(item.size) || 0), 0),
      backups
    };
  }

  async restoreInstanceWorldBackup(id, backupPath) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法恢复世界');
    const instance = await this.getInstance(id);
    const backupDir = path.resolve(this.backupRoot, 'worlds', id);
    const sourcePath = path.resolve(String(backupPath || ''));
    if (!sourcePath.startsWith(backupDir + path.sep) || !await fileExists(sourcePath, 1)) {
      throw new Error('世界备份不存在或不在允许的备份目录中');
    }
    const zip = new AdmZip(sourcePath);
    const manifestEntry = zip.getEntry('.aether-world.json');
    let manifest = null;
    try {
      if (manifestEntry) manifest = JSON.parse(manifestEntry.getData().toString('utf8'));
    } catch {}
    const inferredFolder = zip.getEntries()
      .map((entry) => String(entry.entryName || '').split('/')[0])
      .find((name) => name && name !== '.aether-world.json');
    const worldFolder = path.basename(String(manifest?.worldFolder || inferredFolder || ''));
    if (!worldFolder || worldFolder === '.' || worldFolder === '..') throw new Error('世界备份缺少有效目录信息');
    const savesDir = path.resolve(instance.folder, 'saves');
    const currentWorld = path.resolve(savesDir, worldFolder);
    if (!currentWorld.startsWith(savesDir + path.sep)) throw new Error('世界目录路径无效');

    let preRestoreBackup = null;
    if (await directoryExists(currentWorld)) {
      preRestoreBackup = await this.backupInstanceWorld(id, worldFolder);
    }
    const staging = path.join(this.backupRoot, '.restore-' + process.pid + '-' + Date.now());
    await fsp.rm(staging, { recursive: true, force: true }).catch(() => {});
    await ensureDir(staging);
    try {
      for (const entry of zip.getEntries()) {
        if (entry.isDirectory) continue;
        const relative = archiveSafeRelative(entry.entryName);
        if (!relative) continue;
        const target = path.resolve(staging, relative);
        if (!target.startsWith(path.resolve(staging) + path.sep)) throw new Error('世界备份包含不安全的文件路径');
        await ensureDir(path.dirname(target));
        await fsp.writeFile(target, entry.getData());
      }
      const stagedWorld = path.join(staging, worldFolder);
      if (!await fileExists(path.join(stagedWorld, 'level.dat'), 1)) {
        throw new Error('世界备份中缺少 level.dat');
      }
      await ensureDir(savesDir);
      await fsp.rm(currentWorld, { recursive: true, force: true }).catch(() => {});
      await fsp.rename(stagedWorld, currentWorld);
    } finally {
      await fsp.rm(staging, { recursive: true, force: true }).catch(() => {});
    }
    return {
      worldFolder,
      restoredAt: new Date().toISOString(),
      preRestoreBackup
    };
  }

  serverFolderPath(name) {
    const folderName = safeInstanceFolderName(name);
    const target = path.resolve(this.serverRoot, folderName);
    if (!target.startsWith(path.resolve(this.serverRoot) + path.sep)) throw new Error('服务器目录路径无效');
    return { folderName, target };
  }

  async findMinecraftServer(folderName) {
    const servers = await this.listMinecraftServers();
    const server = servers.find((item) => item.folderName === folderName);
    if (!server) throw new Error('服务器不存在');
    return server;
  }

  minecraftServerBackupDir(folderName) {
    const root = path.resolve(this.backupRoot, 'servers');
    const target = path.resolve(root, String(folderName || ''));
    if (!target.startsWith(root + path.sep)) throw new Error('服务器备份目录路径无效');
    return target;
  }

  async getMinecraftServerDetails(folderName) {
    const server = await this.findMinecraftServer(folderName);
    let propertiesText = '';
    try {
      propertiesText = await fsp.readFile(path.join(server.path, 'server.properties'), 'utf8');
    } catch {}
    const properties = parseServerProperties(propertiesText);
    const settings = serverSettingsFromProperties(properties, server);
    const worldName = safeServerWorldName(properties['level-name'] || server.worldName || 'world');
    const worldPath = path.resolve(server.path, worldName);
    if (!worldPath.startsWith(path.resolve(server.path) + path.sep)) throw new Error('服务器世界目录路径无效');
    const running = await serverIsListening(server, settings);
    const backupData = await this.listMinecraftServerBackups(folderName);
    return {
      server: { ...server, port: settings.port, onlineMode: settings.onlineMode, running },
      settings,
      worldName,
      worldReady: await fileExists(path.join(worldPath, 'level.dat'), 1),
      backups: backupData.backups,
      backupRoot: backupData.backupRoot
    };
  }

  async saveMinecraftServerSettings(folderName, patch = {}) {
    const server = await this.findMinecraftServer(folderName);
    const propertiesPath = path.join(server.path, 'server.properties');
    let propertiesText = '';
    try {
      propertiesText = await fsp.readFile(propertiesPath, 'utf8');
    } catch {}
    const current = serverSettingsFromProperties(parseServerProperties(propertiesText), server);
    const previousRunning = await serverIsListening(server, current);
    const input = patch || {};
    const updates = {};
    const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
    const readInteger = (key, minimum, maximum, label) => {
      const value = Number(input[key]);
      if (!Number.isInteger(value) || value < minimum || value > maximum) {
        throw new Error(`${label}必须是 ${minimum} 到 ${maximum} 之间的整数`);
      }
      return value;
    };
    const readBoolean = (key) => input[key] === true || input[key] === 'true';

    if (has('motd')) updates.motd = String(input.motd ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 120);
    if (has('port')) updates['server-port'] = readInteger('port', 1, 65535, '服务器端口');
    if (has('maxPlayers')) updates['max-players'] = readInteger('maxPlayers', 1, 1000, '最大玩家数');
    if (has('difficulty')) {
      const value = String(input.difficulty || '').toLowerCase();
      if (!['peaceful', 'easy', 'normal', 'hard'].includes(value)) throw new Error('游戏难度无效');
      updates.difficulty = value;
    }
    if (has('gamemode')) {
      const value = String(input.gamemode || '').toLowerCase();
      if (!['survival', 'creative', 'adventure', 'spectator'].includes(value)) throw new Error('默认游戏模式无效');
      updates.gamemode = value;
    }
    if (has('viewDistance')) updates['view-distance'] = readInteger('viewDistance', 3, 32, '视距');
    if (has('simulationDistance')) updates['simulation-distance'] = readInteger('simulationDistance', 3, 32, '模拟距离');
    if (has('spawnProtection')) updates['spawn-protection'] = readInteger('spawnProtection', 0, 512, '出生点保护范围');
    if (has('pvp')) updates.pvp = String(readBoolean('pvp'));
    if (has('whiteList')) updates['white-list'] = String(readBoolean('whiteList'));
    if (has('enforceWhitelist')) updates['enforce-whitelist'] = String(readBoolean('enforceWhitelist'));
    if (has('onlineMode')) updates['online-mode'] = String(readBoolean('onlineMode'));
    if (has('enableCommandBlock')) updates['enable-command-block'] = String(readBoolean('enableCommandBlock'));

    if (!Object.keys(updates).length) throw new Error('没有可保存的服务器设置');
    const nextText = updateServerProperties(propertiesText, updates);
    await fsp.writeFile(propertiesPath, nextText, 'utf8');
    const nextSettings = serverSettingsFromProperties(parseServerProperties(nextText), { ...current, ...updates });
    const metaPath = path.join(server.path, '.aether-server.json');
    try {
      const metadata = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
      metadata.port = nextSettings.port;
      metadata.onlineMode = nextSettings.onlineMode;
      const nextRunning = await isTcpPortListening(nextSettings.port);
      const activePort = nextRunning ? nextSettings.port : previousRunning ? current.port : null;
      if (activePort) metadata.lastRunningPort = activePort;
      else delete metadata.lastRunningPort;
      metadata.updatedAt = new Date().toISOString();
      await fsp.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf8');
    } catch {}
    const running = previousRunning || await isTcpPortListening(nextSettings.port);
    return {
      ...await this.getMinecraftServerDetails(folderName),
      saved: true,
      restartRequired: running
    };
  }

  async backupMinecraftServer(folderName) {
    const server = await this.findMinecraftServer(folderName);
    let propertiesText = '';
    try {
      propertiesText = await fsp.readFile(path.join(server.path, 'server.properties'), 'utf8');
    } catch {}
    const properties = parseServerProperties(propertiesText);
    const settings = serverSettingsFromProperties(properties, server);
    if (await serverIsListening(server, settings)) {
      throw new Error('服务器正在运行，请先在控制台执行 stop，再备份服务器');
    }
    const worldName = safeServerWorldName(properties['level-name'] || server.worldName || 'world');
    const worldDir = path.resolve(server.path, worldName);
    if (!worldDir.startsWith(path.resolve(server.path) + path.sep) || !await fileExists(path.join(worldDir, 'level.dat'), 1)) {
      throw new Error('服务器还没有生成世界，请先启动一次服务器');
    }
    const backupDir = this.minecraftServerBackupDir(folderName);
    await ensureDir(backupDir);
    const createdAt = new Date().toISOString();
    const timestamp = createdAt.replace(/[:.]/g, '-');
    const destination = path.join(backupDir, safeName(server.name) + '-' + timestamp + '.aetherbackup');
    const configFiles = [
      'server.properties',
      'eula.txt',
      'whitelist.json',
      'ops.json',
      'banned-players.json',
      'banned-ips.json'
    ];
    const includedFiles = [];
    const zip = new AdmZip();
    zip.addLocalFolder(worldDir, 'payload/world');
    for (const fileName of configFiles) {
      const source = path.join(server.path, fileName);
      if (!await fileExists(source, 1)) continue;
      zip.addLocalFile(source, 'payload', fileName);
      includedFiles.push(fileName);
    }
    const manifest = {
      format: 'aether-server-backup',
      version: 1,
      folderName,
      serverName: server.name,
      mcVersion: server.mcVersion,
      worldName,
      files: includedFiles,
      createdAt
    };
    zip.addFile('.aether-server-backup.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'));
    await zip.writeZipPromise(destination);
    const stat = await fsp.stat(destination);
    return {
      ...manifest,
      path: destination,
      fileName: path.basename(destination),
      size: stat.size
    };
  }

  async listMinecraftServerBackups(folderName) {
    await this.findMinecraftServer(folderName);
    const backupDir = this.minecraftServerBackupDir(folderName);
    let entries = [];
    try {
      entries = await fsp.readdir(backupDir, { withFileTypes: true });
    } catch {
      return { backupRoot: backupDir, backups: [] };
    }
    const backups = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.aetherbackup')) continue;
      const fullPath = path.join(backupDir, entry.name);
      const stat = await fsp.stat(fullPath).catch(() => null);
      if (!stat) continue;
      let manifest = null;
      try {
        const zip = new AdmZip(fullPath);
        const manifestEntry = zip.getEntry('.aether-server-backup.json');
        if (manifestEntry) manifest = JSON.parse(manifestEntry.getData().toString('utf8'));
      } catch {}
      if (!manifest || manifest.format !== 'aether-server-backup') continue;
      backups.push({
        path: fullPath,
        fileName: entry.name,
        serverName: manifest.serverName || folderName,
        mcVersion: manifest.mcVersion || '',
        worldName: manifest.worldName || 'world',
        createdAt: manifest.createdAt || stat.mtime.toISOString(),
        modifiedAt: stat.mtime.toISOString(),
        size: stat.size
      });
    }
    backups.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return { backupRoot: backupDir, backups };
  }

  async restoreMinecraftServerBackup(folderName, backupPath) {
    const server = await this.findMinecraftServer(folderName);
    const propertiesPath = path.join(server.path, 'server.properties');
    let currentPropertiesText = '';
    try {
      currentPropertiesText = await fsp.readFile(propertiesPath, 'utf8');
    } catch {}
    const currentSettings = serverSettingsFromProperties(parseServerProperties(currentPropertiesText), server);
    if (await serverIsListening(server, currentSettings)) {
      throw new Error('服务器正在运行，请先在控制台执行 stop，再回滚服务器备份');
    }
    const backupDir = path.resolve(this.minecraftServerBackupDir(folderName));
    const sourcePath = path.resolve(String(backupPath || ''));
    if (!sourcePath.startsWith(backupDir + path.sep) || !await fileExists(sourcePath, 1)) {
      throw new Error('服务器备份不存在或不在允许的备份目录中');
    }
    const zip = new AdmZip(sourcePath);
    const manifestEntry = zip.getEntry('.aether-server-backup.json');
    let manifest = null;
    try {
      if (manifestEntry) manifest = JSON.parse(manifestEntry.getData().toString('utf8'));
    } catch {}
    if (!manifest || manifest.format !== 'aether-server-backup' || Number(manifest.version) !== 1) {
      throw new Error('服务器备份清单无效');
    }
    const worldName = safeServerWorldName(manifest.worldName || 'world');
    const serverRoot = path.resolve(server.path);
    const currentWorld = path.resolve(serverRoot, worldName);
    if (!currentWorld.startsWith(serverRoot + path.sep)) throw new Error('服务器世界目录路径无效');
    let preRestoreBackup = null;
    if (await fileExists(path.join(currentWorld, 'level.dat'), 1)) {
      preRestoreBackup = await this.backupMinecraftServer(folderName);
    }
    const staging = path.join(backupDir, '.restore-' + process.pid + '-' + Date.now());
    const oldWorld = path.join(backupDir, '.restore-old-' + process.pid + '-' + Date.now());
    await fsp.rm(staging, { recursive: true, force: true }).catch(() => {});
    await ensureDir(staging);
    let movedOldWorld = false;
    const restoredFiles = [];
    try {
      for (const entry of zip.getEntries()) {
        if (entry.isDirectory) continue;
        const relative = archiveSafeRelative(entry.entryName);
        if (!relative.startsWith('payload/')) continue;
        const inner = relative.slice('payload/'.length);
        if (!inner) continue;
        const target = path.resolve(staging, inner);
        if (!target.startsWith(path.resolve(staging) + path.sep)) throw new Error('服务器备份包含不安全的文件路径');
        await ensureDir(path.dirname(target));
        await fsp.writeFile(target, entry.getData());
      }
      const stagedWorld = path.join(staging, 'world');
      if (!await fileExists(path.join(stagedWorld, 'level.dat'), 1)) {
        throw new Error('服务器备份中缺少世界 level.dat');
      }
      if (await directoryExists(currentWorld)) {
        await fsp.rm(oldWorld, { recursive: true, force: true }).catch(() => {});
        await fsp.rename(currentWorld, oldWorld);
        movedOldWorld = true;
      }
      await fsp.rename(stagedWorld, currentWorld);
      const configFiles = [
        'server.properties',
        'eula.txt',
        'whitelist.json',
        'ops.json',
        'banned-players.json',
        'banned-ips.json'
      ];
      for (const fileName of configFiles) {
        const source = path.join(staging, fileName);
        if (!await fileExists(source, 1)) continue;
        await fsp.copyFile(source, path.join(server.path, fileName));
        restoredFiles.push(fileName);
      }
      movedOldWorld = false;
    } catch (error) {
      if (movedOldWorld) {
        await fsp.rm(currentWorld, { recursive: true, force: true }).catch(() => {});
        await fsp.rename(oldWorld, currentWorld).catch(() => {});
      }
      throw error;
    } finally {
      await fsp.rm(staging, { recursive: true, force: true }).catch(() => {});
      if (!movedOldWorld) await fsp.rm(oldWorld, { recursive: true, force: true }).catch(() => {});
    }
    try {
      const restoredText = await fsp.readFile(propertiesPath, 'utf8');
      const restoredSettings = serverSettingsFromProperties(parseServerProperties(restoredText), server);
      const metaPath = path.join(server.path, '.aether-server.json');
      const metadata = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
      metadata.port = restoredSettings.port;
      metadata.onlineMode = restoredSettings.onlineMode;
      metadata.updatedAt = new Date().toISOString();
      await fsp.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf8');
    } catch {}
    return {
      folderName,
      worldName,
      restoredAt: new Date().toISOString(),
      restoredFiles,
      preRestoreBackup
    };
  }

  async deleteMinecraftServerBackup(folderName, backupPath) {
    await this.findMinecraftServer(folderName);
    const backupDir = path.resolve(this.minecraftServerBackupDir(folderName));
    const sourcePath = path.resolve(String(backupPath || ''));
    if (!sourcePath.startsWith(backupDir + path.sep) || !await fileExists(sourcePath, 1)) {
      throw new Error('服务器备份不存在或不在允许的备份目录中');
    }
    await fsp.rm(sourcePath, { force: true });
    return true;
  }

  async listMinecraftServers() {
    let entries = [];
    try {
      entries = await fsp.readdir(this.serverRoot, { withFileTypes: true });
    } catch {}
    const servers = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const folder = path.join(this.serverRoot, entry.name);
      const metaPath = path.join(folder, '.aether-server.json');
      let meta = null;
      try {
        meta = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
      } catch {}
      if (!meta) continue;
      const jarPath = path.join(folder, 'server.jar');
      const jar = await fsp.stat(jarPath).catch(() => null);
      let settings = null;
      let worldName = 'world';
      try {
        const properties = await fsp.readFile(path.join(folder, 'server.properties'), 'utf8');
        const parsed = parseServerProperties(properties);
        settings = serverSettingsFromProperties(parsed, meta);
        worldName = safeServerWorldName(parsed['level-name'] || 'world');
      } catch {}
      servers.push({
        ...meta,
        port: settings?.port || meta.port || 25565,
        onlineMode: settings?.onlineMode ?? meta.onlineMode !== false,
        worldName,
        folderName: entry.name,
        path: folder,
        jarPath,
        jarBytes: jar?.size || 0,
        ready: Boolean(jar)
      });
    }
    return servers.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async createMinecraftServer({ mcVersion, name, memory = 2048, port = 25565, onlineMode = true, acceptEula = false } = {}) {
    if (!acceptEula) throw new Error('需要先确认并接受 Minecraft 最终用户许可协议');
    if (!mcVersion) throw new Error('请选择 Minecraft 版本');
    const memoryMb = Math.max(1024, Math.min(65536, Number(memory) || 2048));
    const serverPort = Math.max(1, Math.min(65535, Number(port) || 25565));
    const displayName = String(name || `Minecraft ${mcVersion} 服务器`).trim().slice(0, 48);
    const { folderName, target } = this.serverFolderPath(displayName);
    if (await pathExists(target)) throw new Error('同名服务器已经存在，请换一个名称');

    const task = this.tasks.create('server', `创建服务器 ${displayName}`);
    let created = false;
    try {
      this.tasks.update(task, { stage: '读取服务端清单', detail: `Minecraft ${mcVersion}`, progress: 2 }, true);
      const vanilla = await this.fetchVanillaVersion(mcVersion);
      const serverDownload = vanilla.downloads?.server;
      if (!serverDownload?.url) throw new Error(`Minecraft ${mcVersion} 没有官方服务端下载`);
      await ensureDir(target);
      created = true;
      const jarPath = path.join(target, 'server.jar');
      const urls = resolveDownloadUrls(serverDownload.url, this.getSettings());
      this.tasks.update(task, {
        stage: '下载官方服务端',
        detail: `Minecraft ${mcVersion} · ${formatBytes(serverDownload.size || 0)}`,
        progress: 5
      }, true);
      await this.downloadTaskFile(task, urls[0], jarPath, {
        fallbackUrls: urls.slice(1),
        expectedSize: Number(serverDownload.size) || 0,
        expectedSha1: serverDownload.sha1,
        retries: 8,
        timeout: 15 * 60 * 1000,
        onProgress: (bytes, total, info) => {
          const amount = Number(info?.resumedBytes) > 0 && Number(info?.received) === 0 ? Number(info.resumedBytes) : bytes;
          this.tasks.update(task, {
            bytes: Math.max(0, task.bytes + amount),
            totalBytes: Math.max(0, task.totalBytes || total || serverDownload.size || 0),
            currentFile: 'server.jar',
            sourceUrl: info?.url || '',
            progress: Math.min(78, 5 + ((task.bytes + amount) / Math.max(1, serverDownload.size || 1)) * 73),
            detail: `${formatBytes(task.bytes + amount)} / ${formatBytes(serverDownload.size || 0)}`
          });
        }
      });
      this.tasks.update(task, { stage: '准备 Java 运行时', detail: '自动匹配服务端要求的 Java', progress: 80 }, true);
      const javaPath = await this.resolveJava(vanilla, null, task);
      if (!javaPath || !await fileExists(javaPath, 1)) throw new Error('未找到可用于服务端的 Java');
      await fsp.writeFile(path.join(target, 'eula.txt'), [
        '# Generated by Aether Launcher after explicit user confirmation.',
        'eula=true',
        ''
      ].join('\r\n'), 'utf8');
      const propertiesPath = path.join(target, 'server.properties');
      if (!await fileExists(propertiesPath, 1)) {
        await fsp.writeFile(propertiesPath, [
          `server-port=${serverPort}`,
          `motd=${displayName}`,
          `online-mode=${onlineMode !== false ? 'true' : 'false'}`,
          'enable-command-block=true',
          ''
        ].join('\r\n'), 'utf8');
      }
      const startScript = [
        '@echo off',
        'cd /d "%~dp0"',
        `"${javaPath}" -Xms${Math.min(memoryMb, 1024)}M -Xmx${memoryMb}M -jar server.jar nogui`,
        'pause',
        ''
      ].join('\r\n');
      await fsp.writeFile(path.join(target, 'start.bat'), startScript, 'utf8');
      const createdAt = new Date().toISOString();
      const metadata = {
        name: displayName,
        folderName,
        mcVersion,
        memory: memoryMb,
        port: serverPort,
        javaPath,
        onlineMode: onlineMode !== false,
        createdAt,
        serverSha1: serverDownload.sha1 || null
      };
      await fsp.writeFile(path.join(target, '.aether-server.json'), JSON.stringify(metadata, null, 2), 'utf8');
      this.tasks.complete(task, '服务器已创建');
      return {
        ...metadata,
        path: target,
        jarPath,
        jarBytes: Number(serverDownload.size) || 0,
        ready: true,
        taskId: task.id
      };
    } catch (error) {
      if (created) await fsp.rm(target, { recursive: true, force: true }).catch(() => {});
      this.tasks.fail(task, error);
      throw error;
    }
  }

  async openMinecraftServerFolder(folderName) {
    const servers = await this.listMinecraftServers();
    const server = servers.find((item) => item.folderName === folderName);
    if (!server) throw new Error('服务器不存在');
    return server.path;
  }

  async setMinecraftServerOnlineMode(folderName, onlineMode) {
    const servers = await this.listMinecraftServers();
    const server = servers.find((item) => item.folderName === folderName);
    if (!server) throw new Error('服务器不存在');
    const enabled = Boolean(onlineMode);
    const propertiesPath = path.join(server.path, 'server.properties');
    let text = '';
    try {
      text = await fsp.readFile(propertiesPath, 'utf8');
    } catch {}
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const index = lines.findIndex((line) => /^\s*online-mode\s*=/i.test(line));
    const value = `online-mode=${enabled ? 'true' : 'false'}`;
    if (index >= 0) lines[index] = value;
    else lines.push(value);
    const output = lines.filter((line, lineIndex) => line || lineIndex < lines.length - 1).join(eol) + eol;
    await fsp.writeFile(propertiesPath, output, 'utf8');
    const metaPath = path.join(server.path, '.aether-server.json');
    const metadata = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
    metadata.onlineMode = enabled;
    await fsp.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf8');
    return { ...server, onlineMode: enabled };
  }

  async startMinecraftServer(folderName) {
    const servers = await this.listMinecraftServers();
    const server = servers.find((item) => item.folderName === folderName);
    if (!server) throw new Error('服务器不存在');
    if (!server.ready) throw new Error('server.jar 缺失，请重新创建服务器');
    if (!await fileExists(path.join(server.path, 'start.bat'), 1)) throw new Error('start.bat 缺失');
    const child = spawn('cmd.exe', ['/c', 'start', '', 'start.bat'], {
      cwd: server.path,
      windowsHide: false,
      detached: true,
      stdio: 'ignore'
    });
    child.unref();
    return { started: true, path: server.path };
  }

  seedInfo(value) {
    return querySeedInfo(value);
  }

  async openInstanceSubfolder(id, name) {
    const allowed = new Set(['mods', 'saves', 'resourcepacks', 'shaderpacks', 'logs', 'natives']);
    const datapackMatch = /^saves[\\/]([^\\/]+)[\\/]datapacks$/.exec(String(name || ''));
    if (!allowed.has(name) && !datapackMatch) throw new Error('不允许打开该目录');
    if (datapackMatch && (path.basename(datapackMatch[1]) !== datapackMatch[1] || datapackMatch[1] === '.' || datapackMatch[1] === '..')) {
      throw new Error('世界目录名称无效');
    }
    const safeName = datapackMatch
      ? path.join('saves', path.basename(datapackMatch[1]), 'datapacks')
      : name;
    const folder = path.join(this.instanceRoot, id, safeName);
    const instanceRoot = path.resolve(this.instanceRoot, id);
    if (!path.resolve(folder).startsWith(instanceRoot + path.sep)) throw new Error('目录路径无效');
    await ensureDir(folder);
    return folder;
  }

  async deleteInstance(id) {
    if (this.running.has(id)) throw new Error('实例正在运行，无法删除');
    const folder = path.join(this.instanceRoot, id);
    const resolved = path.resolve(folder);
    if (!resolved.startsWith(path.resolve(this.instanceRoot) + path.sep)) throw new Error('实例路径无效');
    await fsp.rm(resolved, { recursive: true, force: true });
    return true;
  }

  async getJavaVersion(executable) {
    const resolved = executable === 'java' ? executable : path.resolve(executable);
    let fingerprint = resolved;
    try {
      const stat = await fsp.stat(resolved);
      fingerprint = `${resolved}:${stat.size}:${stat.mtimeMs}`;
    } catch {}
    if (this.javaVersionCache.has(fingerprint)) return this.javaVersionCache.get(fingerprint);
    return new Promise((resolve, reject) => {
      execFile(executable, ['-version'], { timeout: 7000, windowsHide: true }, (error, stdout, stderr) => {
        const output = `${stdout || ''}\n${stderr || ''}`;
        if (error) return reject(new Error(`${error.message}: ${output.trim()}`));
        const major = javaMajorFromVersion(output);
        if (!major) return reject(new Error(`无法识别 Java 版本：${output.trim()}`));
        this.javaVersionCache.set(fingerprint, major);
        resolve(major);
      });
    });
  }

  async getJavaCandidates() {
    const settings = this.getSettings();
    const candidates = new Set();
    if (settings.javaPath) candidates.add(settings.javaPath);
    if (process.env.JAVA_HOME) candidates.add(path.join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'));

    const runtimeRoot = path.join(this.root, 'runtime');
    try {
      for (const component of await fsp.readdir(runtimeRoot, { withFileTypes: true })) {
        if (!component.isDirectory()) continue;
        for (const version of await fsp.readdir(path.join(runtimeRoot, component.name), { withFileTypes: true })) {
          if (!version.isDirectory()) continue;
          const candidate = path.join(runtimeRoot, component.name, version.name, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
          candidates.add(candidate);
        }
      }
    } catch {}

    const roots = [];
    if (process.env.ProgramFiles) {
      roots.push(
        path.join(process.env.ProgramFiles, 'Java'),
        path.join(process.env.ProgramFiles, 'Eclipse Adoptium'),
        path.join(process.env.ProgramFiles, 'BellSoft'),
        path.join(process.env.ProgramFiles, 'Microsoft'),
        path.join(process.env.ProgramFiles, 'Zulu'),
        path.join(process.env.ProgramFiles, 'Amazon Corretto')
      );
    }
    if (process.env.LOCALAPPDATA) roots.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'Eclipse Adoptium'));
    if (process.env.USERPROFILE) roots.push(path.join(process.env.USERPROFILE, '.jdks'));
    for (const root of roots) {
      try {
        for (const entry of await fsp.readdir(root, { withFileTypes: true })) {
          if (!entry.isDirectory()) continue;
          const base = path.join(root, entry.name);
          candidates.add(path.join(base, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'));
          try {
            for (const nested of await fsp.readdir(base, { withFileTypes: true })) {
              if (nested.isDirectory()) candidates.add(path.join(base, nested.name, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'));
            }
          } catch {}
        }
      } catch {}
    }

    for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
      if (dir) candidates.add(path.join(dir, process.platform === 'win32' ? 'java.exe' : 'java'));
    }
    candidates.add('java');
    return [...candidates];
  }

  async listJavaRuntimes() {
    const seen = new Set();
    const runtimes = [];
    for (const candidate of await this.getJavaCandidates()) {
      const key = candidate === 'java' ? 'java' : path.resolve(candidate);
      if (seen.has(key)) continue;
      seen.add(key);
      try {
        const major = await this.getJavaVersion(candidate);
        const runtimeRoot = path.join(this.root, 'runtime');
        const resolved = candidate === 'java' ? candidate : path.resolve(candidate);
        const source = resolved.startsWith(path.resolve(runtimeRoot)) ? 'Mojang 运行时' : '本机安装';
        const label = candidate === 'java' ? `Java ${major} · 系统 PATH` : `Java ${major} · ${path.basename(path.dirname(path.dirname(candidate)))}`;
        runtimes.push({ path: candidate, major, source, label });
      } catch {}
    }
    return runtimes.sort((a, b) => b.major - a.major || a.label.localeCompare(b.label));
  }

  async findInstalledJava(requiredMajor = null, overridePath = null) {
    if (overridePath) {
      const major = await this.getJavaVersion(overridePath);
      if (requiredMajor && major !== requiredMajor) {
        throw new Error(`所选 Java ${major} 与游戏要求的 Java ${requiredMajor} 不兼容`);
      }
      return { path: overridePath, major };
    }
    const settings = this.getSettings();
    const candidates = [];
    const seen = new Set();
    for (const candidate of [settings.javaPath, ...(await this.getJavaCandidates())]) {
      if (!candidate) continue;
      const key = candidate === 'java' ? 'java' : path.resolve(candidate);
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push(candidate);
    }
    for (const candidate of candidates) {
      try {
        const major = await this.getJavaVersion(candidate);
        if (!requiredMajor || major === requiredMajor) return { path: candidate, major };
      } catch {}
    }
    return null;
  }

  async testDownloadSources() {
    const settings = this.getSettings();
    const results = await probeDownloadSources(settings, { force: true });
    if (settings.customMirror) {
      const startedAt = Date.now();
      try {
        await fetchJson(`${settings.customMirror.replace(/\/+$/, '')}/mc/game/version_manifest_v2.json`, {
          retries: 1,
          timeout: 7000
        });
        results.push({
          id: 'custom',
          name: '自定义镜像',
          ok: true,
          latency: Date.now() - startedAt,
          speed: 0,
          bytes: 0
        });
      } catch (error) {
        results.push({
          id: 'custom',
          name: '自定义镜像',
          ok: false,
          latency: null,
          speed: 0,
          bytes: 0,
          error: error.message
        });
      }
    }
    return results;
  }

  async detectJava() {
    const match = await this.findInstalledJava();
    if (!match) throw new Error('未找到 Java。启动器可以自动下载缺失的 Java 运行时。');
    return match.path;
  }

  async prepareInstanceJava(id) {
    const instance = await this.getInstance(id);
    const profilePath = path.join(this.root, 'versions', instance.profileId, `${instance.profileId}.json`);
    const profile = JSON.parse(await fsp.readFile(profilePath, 'utf8'));
    const base = profile.inheritsFrom
      ? JSON.parse(await fsp.readFile(path.join(this.root, 'versions', profile.inheritsFrom, `${profile.inheritsFrom}.json`), 'utf8'))
      : profile;
    const javaVersion = profile.javaVersion || base.javaVersion || {
      majorVersion: inferJavaMajor(instance.mcVersion, base.releaseTime)
    };
    const executable = await this.resolveJava({ javaVersion }, instance.javaPath || null);
    return {
      javaPath: executable,
      major: await this.getJavaVersion(executable),
      requiredMajor: Number(javaVersion.majorVersion) || null
    };
  }

  async getJavaRuntimeDescriptor(component) {
    const platform = runtimePlatform();
    const settings = this.getSettings();
    const cachePath = path.join(this.root, 'cache', 'java-runtime-all.json');
    let manifest;
    try {
      manifest = JSON.parse(await fsp.readFile(cachePath, 'utf8'));
    } catch {
      const manifestUrls = resolveDownloadUrls(JAVA_RUNTIME_MANIFEST, settings);
      manifest = await fetchJson(manifestUrls[0], { fallbackUrls: manifestUrls.slice(1) });
      await ensureDir(path.dirname(cachePath));
      await fsp.writeFile(cachePath, JSON.stringify(manifest), 'utf8');
    }
    const entries = manifest?.[platform]?.[component];
    if (!Array.isArray(entries) || !entries.length) throw new Error(`当前平台没有可用的 ${component} Java 运行时`);
    const descriptor = entries[0];
    return {
      platform,
      component,
      version: descriptor.version?.name || 'latest',
      manifestUrl: descriptor.manifest?.url,
      manifestSha1: descriptor.manifest?.sha1
    };
  }

  async installJavaRuntime(javaInfo, parentTask = null) {
    const task = parentTask || this.tasks.create('java', `下载 Java ${javaInfo.majorVersion}`);
    const ownsTask = !parentTask;
    try {
      this.tasks.update(task, { stage: '读取 Java 运行时索引', detail: javaInfo.component || `Java ${javaInfo.majorVersion}`, progress: 2 }, true);
      const descriptor = await this.getJavaRuntimeDescriptor(javaInfo.component);
      if (!descriptor.manifestUrl) throw new Error('Java 运行时清单缺少下载地址');
      const runtimeDir = path.join(this.root, 'runtime', descriptor.component, descriptor.version);
      const javaName = process.platform === 'win32' ? 'java.exe' : 'java';
      const javaPath = path.join(runtimeDir, 'bin', javaName);
      const markerPath = path.join(runtimeDir, '.aether-complete');
      if (await fileExists(javaPath) && await fileExists(markerPath)) {
        if (ownsTask) this.tasks.complete(task, 'Java ' + javaInfo.majorVersion + ' 已安装');
        else this.tasks.update(task, { stage: 'Java 已就绪', detail: `Java ${javaInfo.majorVersion}`, progress: 8 }, true);
        return javaPath;
      }

      const javaSettings = this.getSettings();
      const runtimeManifestUrls = resolveDownloadUrls(descriptor.manifestUrl, javaSettings);
      const runtimeManifest = await fetchJson(runtimeManifestUrls[0], { fallbackUrls: runtimeManifestUrls.slice(1) });
      const files = Object.entries(runtimeManifest.files || {});
      const totalBytes = files.reduce((sum, [, entry]) => sum + (entry.downloads?.raw?.size || 0), 0);
      let completedBytes = 0;
      let completedFiles = 0;
      const updateProgress = () => {
        this.tasks.update(task, {
          progress: Math.min(99, Math.max(3, Math.round(3 + (completedBytes / Math.max(totalBytes, 1)) * 96))),
          bytes: completedBytes,
          totalBytes,
          detail: `${completedFiles}/${files.length} 个文件 · ${formatBytes(completedBytes)} / ${formatBytes(totalBytes)}`
        });
      };
      updateProgress();

      const downloadFiles = [];
      for (const [relative, entry] of files) {
        const safeRelative = path.normalize(relative).replace(/^([/\\])+/, '');
        const destination = path.resolve(runtimeDir, safeRelative);
        if (!destination.startsWith(path.resolve(runtimeDir) + path.sep)) continue;
        if (entry.type === 'directory') {
          await ensureDir(destination);
        } else if (entry.type === 'link') {
          await ensureDir(path.dirname(destination));
          try { await fsp.symlink(entry.target, destination); } catch {}
        } else if (entry.downloads?.raw?.url) {
          downloadFiles.push({ destination, entry, raw: entry.downloads.raw });
        }
      }

      const settings = this.getSettings();
      await runPool(downloadFiles, Math.min(24, Math.max(8, Number(settings.concurrency) || 16)), async (item) => {
        const itemUrls = resolveDownloadUrls(item.raw.url, settings);
        const result = await this.downloadTaskFile(task, itemUrls[0], item.destination, {
          fallbackUrls: itemUrls.slice(1),
          expectedSize: item.raw.size,
          expectedSha1: item.raw.sha1,
          stallTimeout: 12000,
          timeout: 90000
        });
        completedBytes += result.bytes || item.raw.size || 0;
        completedFiles += 1;
        updateProgress();
      });

      if (!await fileExists(javaPath)) throw new Error('Java 运行时下载完成，但未找到 java.exe');
      const major = await this.getJavaVersion(javaPath);
      if (javaInfo.majorVersion && major !== javaInfo.majorVersion) {
        throw new Error(`Java 版本不匹配：需要 ${javaInfo.majorVersion}，实际 ${major}`);
      }
      await fsp.writeFile(markerPath, JSON.stringify({ component: descriptor.component, version: descriptor.version, major, installedAt: new Date().toISOString() }, null, 2), 'utf8');
      if (ownsTask) this.tasks.complete(task, `Java ${major} 已准备就绪`);
      else this.tasks.update(task, { stage: 'Java 已就绪', detail: `Java ${major}`, progress: 10 }, true);
      return javaPath;
    } catch (error) {
      if (ownsTask) this.tasks.fail(task, error);
      throw error;
    }
  }

  async resolveJava(profile, overridePath = null, parentTask = null) {
    const requiredMajor = Number(profile.javaVersion?.majorVersion) || null;
    const component = profile.javaVersion?.component || (requiredMajor === 17 ? 'java-runtime-gamma' : requiredMajor === 21 ? 'java-runtime-delta' : requiredMajor === 25 ? 'java-runtime-epsilon' : '');
    const match = await this.findInstalledJava(requiredMajor, overridePath);
    if (match) return match.path;
    if (!component) throw new Error(`未找到 Java ${requiredMajor || ''}，请先在设置中选择 Java`);
    return this.installJavaRuntime({ majorVersion: requiredMajor, component }, parentTask);
  }
  async buildLaunchCommand(instance, overrides = {}) {
    const settings = this.getSettings();
    const effectiveMemory = Math.max(512, Number(overrides.memory) || Number(instance.memory) || Number(settings.maxMemory) || 4096);
    const effectiveJavaPath = overrides.javaPath !== undefined ? overrides.javaPath : instance.javaPath;
    const profilePath = path.join(this.root, 'versions', instance.profileId, `${instance.profileId}.json`);
    const profile = JSON.parse(await fsp.readFile(profilePath, 'utf8'));
    const baseVersion = profile.inheritsFrom
      ? JSON.parse(await fsp.readFile(path.join(this.root, 'versions', profile.inheritsFrom, `${profile.inheritsFrom}.json`), 'utf8'))
      : profile;
    const inherits = Boolean(profile.inheritsFrom);
    const merged = {
      ...baseVersion,
      ...profile,
      libraries: dedupeLibraries(inherits
        ? [...(baseVersion.libraries || []), ...(profile.libraries || [])]
        : (profile.libraries || baseVersion.libraries || [])),
      arguments: inherits
        ? {
            game: [...(baseVersion.arguments?.game || []), ...(profile.arguments?.game || [])],
            jvm: [...(baseVersion.arguments?.jvm || []), ...(profile.arguments?.jvm || [])]
          }
        : (profile.arguments || baseVersion.arguments || { game: [], jvm: [] })
    };

    const instanceDir = path.join(this.instanceRoot, instance.id);
    const libraryDir = path.join(this.root, 'libraries');
    const nativeBase = asciiNativeBase(path.join(this.root, 'cache', 'natives'));
    const assetsDir = path.join(this.root, 'assets');
    const assetIndexId = merged.assetIndex?.id || '';
    if (assetIndexId) {
      const assetIndexPath = path.join(assetsDir, 'indexes', `${assetIndexId}.json`);
      const assetIndex = JSON.parse(await fsp.readFile(assetIndexPath, 'utf8'));
      if (assetIndex.virtual || assetIndex.map_to_resources) {
        await this.materializeAssetIndex(assetIndex, assetIndexId);
      }
    }
    const classpath = [];
    const nativeItems = [];

    for (const library of merged.libraries || []) {
      if (!ruleAllows(library.rules) || !nativeArchAllows(library)) continue;
      const artifact = this.libraryArtifact(library);
      if (artifact) {
        const artifactPath = path.join(libraryDir, artifact.path);
        if (/natives-(windows|macos|linux)/.test(artifact.path)) {
          nativeItems.push({ destination: artifactPath });
          classpath.push(artifactPath);
        } else {
          classpath.push(artifactPath);
        }
      }
      const native = this.getNativeClassifier(library);
      if (native) nativeItems.push({ destination: path.join(libraryDir, native.path) });
    }
    classpath.push(path.join(this.root, 'versions', instance.mcVersion, `${instance.mcVersion}.jar`));
    const uniqueClasspath = [...new Set(classpath)];
    const nativeFingerprint = [];
    for (const item of nativeItems) {
      let signature = item.destination;
      try {
        const stat = await fsp.stat(item.destination);
        signature += `:${stat.size}:${stat.mtimeMs}`;
      } catch {}
      nativeFingerprint.push(signature);
    }
    nativeFingerprint.sort();
    const nativeKey = crypto.createHash('sha1')
      .update(`${instance.profileId}\n${nativeFingerprint.join('\n')}`)
      .digest('hex');
    const nativesDir = path.join(nativeBase, nativeKey);
    const nativeMarker = path.join(nativesDir, '.aether-complete');
    if (!await fileExists(nativeMarker, 1)) {
      const stagingDir = `${nativesDir}.tmp-${process.pid}-${Date.now().toString(36)}`;
      await fsp.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
      try {
        await this.extractNatives(nativeItems, stagingDir);
        await fsp.writeFile(path.join(stagingDir, '.aether-complete'), JSON.stringify({ completedAt: new Date().toISOString() }), 'utf8');
        await fsp.rm(nativesDir, { recursive: true, force: true }).catch(() => {});
        await fsp.rename(stagingDir, nativesDir);
      } catch (error) {
        await fsp.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
        if (!await fileExists(nativeMarker, 1)) throw error;
      }
    }

    const java = await this.resolveJava(merged, effectiveJavaPath || null);
    const accountAuth = this.accountService ? await this.accountService.getLaunchAuth() : null;
    const playerName = accountAuth?.name || settings.playerName?.trim() || 'Steve';
    const uuid = accountAuth ? canonicalUuid(accountAuth.uuid) : offlineUuid(playerName);
    const accessToken = accountAuth?.accessToken || '0';
    const userType = accountAuth ? 'msa' : 'legacy';
    const loggingPath = merged.logging?.client?.file?.id
      ? path.join(assetsDir, 'log_configs', merged.logging.client.file.id)
      : '';
    const replacements = {
      auth_player_name: playerName,
      version_name: instance.profileId,
      game_directory: instanceDir,
      assets_root: assetsDir,
      game_assets: path.join(assetsDir, 'virtual', merged.assetIndex?.id || 'legacy'),
      assets_index_name: merged.assetIndex?.id || '',
      auth_uuid: uuid,
      auth_access_token: accessToken,
      auth_session: accessToken,
      clientid: accountAuth?.clientId || '0',
      auth_xuid: accountAuth?.xuid || '0',
      user_type: userType,
      user_properties: '{}',
      version_type: merged.type || 'release',
      resolution_width: '1280',
      resolution_height: '720',
      natives_directory: nativesDir,
      launcher_name: 'AetherLauncher',
      launcher_version: LAUNCHER_VERSION,
      classpath: uniqueClasspath.join(path.delimiter),
      classpath_separator: path.delimiter,
      library_directory: libraryDir,
      path: loggingPath,
      quickPlayPath: '',
      quickPlaySingleplayer: '',
      quickPlayMultiplayer: '',
      quickPlayRealms: ''
    };

    const replace = (value) => {
      if (typeof value !== 'string') return value;
      let unknown = false;
      const next = value.replace(/\$\{([^}]+)\}/g, (_match, key) => {
        if (replacements[key] !== undefined) return replacements[key];
        unknown = true;
        return '';
      });
      return unknown ? null : next;
    };

    const expandArguments = (argumentList) => {
      const output = [];
      for (const arg of argumentList || []) {
        if (typeof arg === 'string') {
          const value = replace(arg);
          if (value !== null) output.push(value);
          continue;
        }
        if (arg && ruleAllows(arg.rules, { is_demo_user: false, has_custom_resolution: false, has_quick_plays_support: false, is_quick_play_singleplayer: false, is_quick_play_multiplayer: false, is_quick_play_realms: false })) {
          const values = Array.isArray(arg.value) ? arg.value : (arg.value ? [arg.value] : []);
          for (const value of values) {
            const replaced = replace(value);
            if (replaced !== null) output.push(replaced);
          }
        }
      }
      return output;
    };

    let jvmArgs = expandArguments(merged.arguments?.jvm);
    if (!jvmArgs.length) {
      jvmArgs = [`-Djava.library.path=${nativesDir}`, '-cp', replacements.classpath];
    }
    if (loggingPath && !jvmArgs.some((arg) => arg.includes('log4j.configurationFile'))) {
      const argument = merged.logging?.client?.argument?.replace('${path}', loggingPath);
      if (argument) jvmArgs.unshift(argument);
    }
    if (instance.loader === 'fabric') {
      const systemLibraries = uniqueClasspath.filter((entry) => /fabric-loader|sponge-mixin|(?:^|[\\/])asm(?:-|\\|\/)/i.test(entry));
      if (systemLibraries.length) jvmArgs.unshift('-Dfabric.systemLibraries=' + systemLibraries.join(path.delimiter));
    }
    const requiredJavaMajor = Number(merged.javaVersion?.majorVersion) || 0;
    const selectedJavaMajor = await this.getJavaVersion(java);
    if (requiredJavaMajor && selectedJavaMajor !== requiredJavaMajor) {
      throw new Error(`Java 版本不匹配：游戏要求 Java ${requiredJavaMajor}，当前为 Java ${selectedJavaMajor}`);
    }
    if (selectedJavaMajor >= 24) jvmArgs.unshift('--sun-misc-unsafe-memory-access=allow');
    jvmArgs.unshift(`-Xmx${effectiveMemory}M`);
    jvmArgs.unshift(`-Xms${Math.min(settings.minMemory || 1024, effectiveMemory)}M`);
    jvmArgs.push(...splitCommandLineArguments([instance.jvmArgs, overrides.jvmArgs].filter(Boolean).join(' ')));

    let gameArgs;
    if (merged.arguments?.game?.length) {
      gameArgs = expandArguments(merged.arguments.game);
    } else if (merged.minecraftArguments) {
      gameArgs = merged.minecraftArguments.split(/\s+/).map(replace).filter((value) => value !== null);
    } else {
      gameArgs = ['--username', playerName, '--version', instance.profileId, '--gameDir', instanceDir, '--assetsDir', assetsDir, '--assetIndex', replacements.assets_index_name, '--uuid', uuid, '--accessToken', accessToken, '--userType', userType, '--versionType', 'release'];
    }
    if (overrides.serverAddress) {
      gameArgs.push('--quickPlayMultiplayer', String(overrides.serverAddress).trim());
    }

    return { java, args: [...jvmArgs, merged.mainClass, ...gameArgs], instanceDir, nativesDir, nativesPersistent: true };
  }

  async launchInstance(id, { onLog, onExit, overrides = {} } = {}) {
    if (this.running.has(id)) throw new Error('该实例已经在运行');
    const instance = await this.getInstance(id);
    const preferredLanguage = this.normalizeLanguageCode(overrides.language || instance.language);
    if (preferredLanguage) await this.applyInstanceLanguage(instance, preferredLanguage);
    const { java, args, instanceDir, nativesDir, nativesPersistent } = await this.buildLaunchCommand(instance, overrides);
    const launchExecutable = windowedJavaExecutable(java);
    const child = spawn(launchExecutable, args, { cwd: instanceDir, windowsHide: false, env: process.env });
    const logPath = path.join(instanceDir, 'logs', 'launcher.log');
    const logStream = fs.createWriteStream(logPath, { flags: 'a' });

    const handleChunk = (chunk) => {
      const text = chunk.toString();
      logStream.write(text);
      onLog?.(text);
      this.send?.('game:log', { instanceId: id, text });
    };
    child.stdout?.on('data', handleChunk);
    child.stderr?.on('data', handleChunk);

    const startedAt = Date.now();
    this.running.set(id, child);
    this.send?.('game:started', { instanceId: id, pid: child.pid });
    child.on('error', (error) => {
      this.running.delete(id);
      logStream.end();
      if (!nativesPersistent) fsp.rm(nativesDir, { recursive: true, force: true }).catch(() => {});
      this.send?.('game:error', { instanceId: id, message: error.message });
      onLog?.(`\n[启动失败] ${error.message}\n`);
    });
    child.on('exit', async (code) => {
      const seconds = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
      this.running.delete(id);
      logStream.end();
      if (!nativesPersistent) fsp.rm(nativesDir, { recursive: true, force: true }).catch(() => {});
      try {
        instance.lastPlayed = new Date().toISOString();
        instance.playSeconds = Number(instance.playSeconds || 0) + seconds;
        await fsp.writeFile(path.join(instanceDir, 'instance.json'), JSON.stringify(instance, null, 2), 'utf8');
      } catch {}
      this.send?.('game:exit', { instanceId: id, code, seconds });
      onExit?.(code, seconds);
    });

    // Ensure spawn failures don't leave a pending process entry.
    await new Promise((resolve) => setTimeout(resolve, 120));
    if (!child.pid) {
      this.running.delete(id);
      logStream.end();
      if (!nativesPersistent) fsp.rm(nativesDir, { recursive: true, force: true }).catch(() => {});
      throw new Error('游戏进程未能启动，请检查 Java 路径与启动日志');
    }
    if (child.exitCode !== null && child.exitCode !== 0) {
      throw new Error(`游戏进程提前退出 (${child.exitCode})，请查看启动日志`);
    }
    return { pid: child.pid, logPath };
  }

  async openInstanceFolder(id) {
    const folder = path.join(this.instanceRoot, id);
    await ensureDir(folder);
    return folder;
  }
}

module.exports = { MinecraftService, offlineUuid, safeName, analyzeCrashLog, readNbt, querySeedInfo };
