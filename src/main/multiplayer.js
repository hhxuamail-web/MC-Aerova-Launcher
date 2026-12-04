const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pipeline } = require('stream/promises');
const { downloadFile } = require('./download');

const TERRACOTTA_VERSION = 'v0.4.2';
const TERRACOTTA_ASSET = `terracotta-0.4.2-windows-x86_64-pkg.tar.gz`;
const TERRACOTTA_SIZE = 8135914;
const TERRACOTTA_SHA256 = '07ebe139e3ca5f74576e58b1a96efe59abdfbe148d3f1a49bfdca8b6f70745f0';
const TERRACOTTA_PRIMARY_URL = `https://github.com/burningtnt/Terracotta/releases/download/${TERRACOTTA_VERSION}/${TERRACOTTA_ASSET}`;
const TERRACOTTA_FALLBACK_URL = `https://gitee.com/burningtnt/Terracotta/releases/download/${TERRACOTTA_VERSION}/${TERRACOTTA_ASSET}`;
const REQUEST_TIMEOUT = 5000;

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function fileExists(filePath, minBytes = 1) {
  try {
    const stat = await fsp.stat(filePath);
    return stat.isFile() && stat.size >= minBytes;
  } catch {
    return false;
  }
}

async function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  await pipeline(fs.createReadStream(filePath), hash);
  return hash.digest('hex');
}

function runCommand(executable, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      cwd: options.cwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`${path.basename(executable)} 执行超时`));
    }, options.timeout || 60000);
    child.stdout?.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr?.on('data', (chunk) => { stderr += chunk.toString(); });
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(stderr.trim() || `${path.basename(executable)} 退出码 ${code}`));
    });
  });
}

class MultiplayerService {
  constructor({ dataDir, getPlayerName, onStatus }) {
    this.root = path.join(dataDir, 'multiplayer');
    this.runtimeDir = path.join(this.root, 'terracotta');
    this.downloadDir = path.join(this.root, 'downloads');
    this.lockPath = path.join(os.tmpdir(), 'terracotta', 'terracotta.lock');
    this.getPlayerName = getPlayerName || (() => 'Steve');
    this.onStatus = onStatus || (() => {});
    this.port = null;
    this.meta = null;
    this.child = null;
    this.starting = null;
  }

  executablePath() {
    try {
      const name = fs.readdirSync(this.runtimeDir)
        .find((entry) => /^terracotta.*\.exe$/i.test(entry));
      return name ? path.join(this.runtimeDir, name) : null;
    } catch {
      return null;
    }
  }

  async discoverExistingPort() {
    try {
      const bytes = await fsp.readFile(this.lockPath);
      if (bytes.length !== 2) return null;
      const port = bytes.readUInt16BE(0);
      if (!port || port > 65535) return null;
      this.port = port;
      try {
        this.meta = await this.requestJson('/meta');
        return port;
      } catch {
        this.port = null;
        this.meta = null;
        return null;
      }
    } catch {
      return null;
    }
  }

  async status() {
    const installed = Boolean(this.executablePath());
    await this.discoverExistingPort();
    if (!this.port) {
      return {
        provider: 'terracotta',
        supported: process.platform === 'win32' && process.arch === 'x64',
        installed,
        running: false,
        version: TERRACOTTA_VERSION,
        playerName: this.getPlayerName()
      };
    }
    try {
      const state = await this.requestJson('/state');
      return {
        provider: 'terracotta',
        supported: true,
        installed: true,
        running: true,
        version: this.meta?.version || TERRACOTTA_VERSION,
        playerName: this.getPlayerName(),
        state
      };
    } catch (error) {
      this.port = null;
      this.meta = null;
      return {
        provider: 'terracotta',
        supported: true,
        installed,
        running: false,
        version: TERRACOTTA_VERSION,
        playerName: this.getPlayerName(),
        error: error.message
      };
    }
  }

  async ensureInstalled({ force = false } = {}) {
    if (process.platform !== 'win32' || process.arch !== 'x64') {
      throw new Error('陶瓦联机当前仅支持 Windows x64');
    }
    await fsp.mkdir(this.runtimeDir, { recursive: true });
    await fsp.mkdir(this.downloadDir, { recursive: true });
    if (!force && this.executablePath()) return this.executablePath();

    const archive = path.join(this.downloadDir, TERRACOTTA_ASSET);
    if (force) await fsp.rm(archive, { force: true });
    await downloadFile(TERRACOTTA_PRIMARY_URL, archive, {
      expectedSize: TERRACOTTA_SIZE,
      fallbackUrl: TERRACOTTA_FALLBACK_URL,
      retries: 4,
      stallTimeout: 20000,
      timeout: 180000,
      onRetry: ({ attempt, fallback }) => this.onStatus({
        phase: 'downloading',
        message: fallback ? `主下载源不可用，正在切换官方镜像（第 ${attempt} 次）` : `正在下载陶瓦联机（第 ${attempt} 次）`
      }),
      onProgress: (bytes, total) => this.onStatus({ phase: 'downloading', bytes, total })
    });

    const actualHash = await sha256File(archive);
    if (actualHash.toLowerCase() !== TERRACOTTA_SHA256) {
      await fsp.rm(archive, { force: true });
      throw new Error('陶瓦联机安装包 SHA-256 校验失败，已删除损坏文件');
    }

    const extractDir = path.join(this.root, `extract-${Date.now().toString(36)}`);
    await fsp.mkdir(extractDir, { recursive: true });
    try {
      await runCommand('tar.exe', ['-xzf', archive, '-C', extractDir], { timeout: 60000 });
      const entries = await fsp.readdir(extractDir, { withFileTypes: true });
      if (!entries.some((entry) => entry.isFile() && /^terracotta.*\.exe$/i.test(entry.name))) {
        throw new Error('陶瓦联机安装包中未找到可执行文件');
      }
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        await fsp.copyFile(path.join(extractDir, entry.name), path.join(this.runtimeDir, entry.name));
      }
    } finally {
      await fsp.rm(extractDir, { recursive: true, force: true }).catch(() => {});
    }
    this.onStatus({ phase: 'downloaded', message: '陶瓦联机内核已安装' });
    return this.executablePath();
  }

  async start() {
    if (this.starting) return this.starting;
    this.starting = this.startInternal().finally(() => { this.starting = null; });
    return this.starting;
  }

  async startInternal() {
    await this.discoverExistingPort();
    if (this.port) return this.status();
    const executable = await this.ensureInstalled();
    if (!executable) throw new Error('陶瓦联机可执行文件不存在');

    const portFile = path.join(this.root, `port-${Date.now().toString(36)}.json`);
    await fsp.rm(portFile, { force: true });
    const child = spawn(executable, ['--hmcl', portFile], {
      cwd: this.runtimeDir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    this.child = child;
    let stderr = '';
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 12000) stderr = stderr.slice(-12000);
    });
    child.once('exit', () => {
      if (this.child === child) this.child = null;
    });
    child.once('error', (error) => {
      if (this.child === child) this.child = null;
      stderr += `\n${error.message}`;
    });

    let payload = null;
    for (let attempt = 0; attempt < 120; attempt += 1) {
      try {
        const parsed = JSON.parse(await fsp.readFile(portFile, 'utf8'));
        if (Number(parsed?.port) > 0) {
          payload = parsed;
          break;
        }
      } catch {}
      if (child.exitCode !== null) break;
      await sleep(100);
    }
    await fsp.rm(portFile, { force: true }).catch(() => {});
    if (!payload) {
      child.kill();
      throw new Error(stderr.trim() || '陶瓦联机启动超时，请检查系统安全软件是否拦截了程序');
    }

    this.port = Number(payload.port);
    this.meta = await this.requestJson('/meta');
    this.onStatus({ phase: 'running', message: `陶瓦联机 ${this.meta.version || TERRACOTTA_VERSION} 已启动` });
    return this.status();
  }

  async getState() {
    if (!this.port && !await this.discoverExistingPort()) {
      return { state: 'stopped', index: 0 };
    }
    return this.requestJson('/state');
  }

  async createRoom({ player = this.getPlayerName(), nodes = [] } = {}) {
    await this.requireRunning();
    const query = new URLSearchParams();
    query.set('player', String(player || this.getPlayerName()).trim().slice(0, 32));
    for (const node of nodes) {
      const value = String(node || '').trim();
      if (value) query.append('public_nodes', value.slice(0, 500));
    }
    await this.requestJson(`/state/scanning?${query.toString()}`);
    return this.getState();
  }

  async joinRoom({ room, player = this.getPlayerName(), nodes = [] } = {}) {
    await this.requireRunning();
    const roomCode = String(room || '').trim().toUpperCase();
    if (!roomCode) throw new Error('请输入房间邀请码');
    const query = new URLSearchParams();
    query.set('room', roomCode.slice(0, 80));
    query.set('player', String(player || this.getPlayerName()).trim().slice(0, 32));
    for (const node of nodes) {
      const value = String(node || '').trim();
      if (value) query.append('public_nodes', value.slice(0, 500));
    }
    await this.requestJson(`/state/guesting?${query.toString()}`);
    return this.getState();
  }

  async reset() {
    await this.requireRunning();
    await this.requestJson('/state/ide');
    return this.getState();
  }

  async stop() {
    if (!this.port) await this.discoverExistingPort();
    if (this.port) {
      try {
        await this.requestJson('/panic?peaceful=true');
      } catch {}
    }
    if (this.child && this.child.exitCode === null) {
      await sleep(350);
      if (this.child.exitCode === null) this.child.kill();
    }
    this.child = null;
    this.port = null;
    this.meta = null;
    return this.status();
  }

  shutdown() {
    if (this.port) this.requestJson('/panic?peaceful=true').catch(() => {});
  }

  async requireRunning() {
    if (!this.port && !await this.discoverExistingPort()) {
      throw new Error('请先启动陶瓦联机');
    }
  }

  requestJson(requestPath) {
    if (!this.port) return Promise.reject(new Error('陶瓦联机尚未运行'));
    return new Promise((resolve, reject) => {
      const request = http.get({
        hostname: '127.0.0.1',
        port: this.port,
        path: requestPath,
        headers: { Accept: 'application/json' },
        timeout: REQUEST_TIMEOUT
      }, (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          body += chunk;
          if (body.length > 1024 * 1024) {
            request.destroy(new Error('陶瓦联机返回数据过大'));
          }
        });
        response.on('end', () => {
          if (response.statusCode < 200 || response.statusCode >= 300) {
            reject(new Error(body.trim() || `陶瓦联机请求失败 (${response.statusCode})`));
            return;
          }
          if (!body.trim()) {
            resolve({});
            return;
          }
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(new Error('陶瓦联机返回了无效数据'));
          }
        });
      });
      request.on('timeout', () => request.destroy(new Error('陶瓦联机响应超时')));
      request.on('error', reject);
    });
  }
}

module.exports = { MultiplayerService, TERRACOTTA_VERSION };
