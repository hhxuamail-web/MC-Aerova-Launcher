const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { spawn } = require('child_process');

const LAUNCHER_VERSION = require('../../package.json').version;
const MICROSOFT_CLIENT_ID = process.env.AETHER_MICROSOFT_CLIENT_ID || 'c36a9fb6-4f2a-41ff-90bd-ae7cc92031eb';
const MICROSOFT_SCOPE = 'XboxLive.signin offline_access';
const DEVICE_CODE_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode';
const TOKEN_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token';
const XBL_URL = 'https://user.auth.xboxlive.com/user/authenticate';
const XSTS_URL = 'https://xsts.auth.xboxlive.com/xsts/authorize';
const MC_LOGIN_URL = 'https://api.minecraftservices.com/authentication/login_with_xbox';
const MC_STORE_URL = 'https://api.minecraftservices.com/entitlements/mcstore';
const MC_PROFILE_URL = 'https://api.minecraftservices.com/minecraft/profile';

const DPAPI_HELPER_NAME = 'AetherDpapi.exe';
const DPAPI_TIMEOUT_MS = 15000;

function findDpapiHelper() {
  const candidates = [
    process.env.AETHER_DPAPI_HELPER,
    process.resourcesPath ? path.join(process.resourcesPath, DPAPI_HELPER_NAME) : null,
    path.join(__dirname, '..', '..', 'build', DPAPI_HELPER_NAME)
  ].filter(Boolean);
  return candidates.find((candidate) => {
    try { return fs.statSync(candidate).isFile(); } catch { return false; }
  }) || null;
}

function runDpapiHelper(helperPath, mode, input) {
  return new Promise((resolve, reject) => {
    if (!helperPath) {
      reject(new Error('未找到 Windows 安全存储组件'));
      return;
    }
    const child = spawn(helperPath, [mode], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    const stdout = [];
    const stderr = [];
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(value);
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(new Error('Windows 安全存储操作超时'));
    }, DPAPI_TIMEOUT_MS);

    child.on('error', (error) => finish(error));
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    child.stderr.on('data', (chunk) => stderr.push(chunk));
    child.on('close', (code) => {
      if (code !== 0) {
        const detail = Buffer.concat(stderr).toString('utf8').trim();
        finish(new Error(detail || 'Windows 安全存储组件退出码 ' + code));
        return;
      }
      try {
        const encoded = Buffer.concat(stdout).toString('utf8').trim();
        const value = Buffer.from(encoded, 'base64');
        if (!value.length) throw new Error('Windows 安全存储组件返回空数据');
        finish(null, value);
      } catch (error) {
        finish(error);
      }
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input.toString('base64'), 'utf8');
  });
}

async function requestJson(url, options = {}) {
  const { getNetworkFetch } = require('./download-engine');
  const response = await getNetworkFetch()(url, {
    ...options,
    headers: {
      'User-Agent': 'AetherLauncher/' + LAUNCHER_VERSION,
      Accept: 'application/json',
      ...(options.headers || {})
    },
    signal: options.signal || AbortSignal.timeout(30000)
  });
  let data = null;
  try { data = await response.json(); } catch {}
  return { response, data };
}

function authError(message, details = '') {
  const error = new Error(message);
  error.details = details;
  return error;
}

class MicrosoftAuth {
  get clientId() {
    return MICROSOFT_CLIENT_ID;
  }

  async startDeviceCode() {
    const body = new URLSearchParams({ client_id: this.clientId, scope: MICROSOFT_SCOPE });
    const { response, data } = await requestJson(DEVICE_CODE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    if (!response.ok || !data?.device_code) {
      throw authError('无法启动微软登录', data?.error_description || data?.error || `HTTP ${response.status}`);
    }
    return {
      deviceCode: data.device_code,
      userCode: data.user_code,
      verificationUri: data.verification_uri,
      expiresIn: data.expires_in,
      interval: Math.max(3, Number(data.interval) || 5),
      message: data.message
    };
  }

  async pollDeviceToken(deviceCode, intervalSeconds, expiresIn, shouldStop = () => false) {
    const startedAt = Date.now();
    let interval = Math.max(3, Number(intervalSeconds) || 5) * 1000;
    while (Date.now() - startedAt < Math.min(Number(expiresIn) || 900, 900) * 1000) {
      if (shouldStop()) throw authError('微软登录已取消');
      await new Promise((resolve) => setTimeout(resolve, interval));
      const body = new URLSearchParams({
        client_id: this.clientId,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        code: deviceCode
      });
      const { response, data } = await requestJson(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body
      });
      if (data?.access_token) return data;
      if (data?.error === 'authorization_pending') continue;
      if (data?.error === 'slow_down') { interval += 5000; continue; }
      if (data?.error === 'expired_token') throw authError('微软登录代码已过期，请重新登录');
      throw authError('微软登录失败', data?.error_description || data?.error || `HTTP ${response.status}`);
    }
    throw authError('微软登录超时，请重新登录');
  }

  async xboxLive(liveAccessToken) {
    const { response, data } = await requestJson(XBL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: `d=${liveAccessToken}` },
        RelyingParty: 'http://auth.xboxlive.com',
        TokenType: 'JWT'
      })
    });
    const xerr = Number(data?.XErr) || 0;
    if (!response.ok || xerr || !data?.Token) {
      throw this.xboxError(xerr, data);
    }
    const uhs = data.DisplayClaims?.xui?.[0]?.uhs;
    if (!uhs) throw authError('Xbox Live 返回了无效的用户信息');
    return { token: data.Token, uhs };
  }

  async xsts(xblToken) {
    const { response, data } = await requestJson(XSTS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        Properties: { SandboxId: 'RETAIL', UserTokens: [xblToken] },
        RelyingParty: 'rp://api.minecraftservices.com/',
        TokenType: 'JWT'
      })
    });
    const xerr = Number(data?.XErr) || 0;
    if (!response.ok || xerr || !data?.Token) throw this.xboxError(xerr, data);
    const xuid = data.DisplayClaims?.xui?.[0]?.xid;
    return { token: data.Token, xuid: xuid == null ? null : String(xuid) };
  }

  xboxError(code, data) {
    const messages = {
      2148916233: '该微软账户没有 Xbox 账号，请先在 Xbox 官网创建档案',
      2148916235: '该微软账户所在地区暂不支持 Xbox Live',
      2148916238: '该账户是儿童账号，需要先加入 Microsoft 家庭组'
    };
    const details = data?.Redirect ? `\n${data.Redirect}` : '';
    return authError(messages[code] || `Xbox Live 认证失败${code ? `（${code}）` : ''}`, details);
  }

  async minecraftLogin(xblToken, uhs) {
    const { response, data } = await requestJson(MC_LOGIN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identityToken: `XBL3.0 x=${uhs};${xblToken}` })
    });
    if (!response.ok || !data?.access_token) {
      throw authError('Minecraft 登录失败', data?.errorMessage || data?.error || `HTTP ${response.status}`);
    }
    return data;
  }

  async minecraftProfile(accessToken, tokenType = 'Bearer') {
    const authorization = `${tokenType} ${accessToken}`;
    const store = await requestJson(MC_STORE_URL, { headers: { Authorization: authorization } });
    const licensed = store.data?.items?.some?.((item) => item.name === 'game_minecraft' || item.name === 'product_minecraft');
    const { response, data } = await requestJson(MC_PROFILE_URL, { headers: { Authorization: authorization } });
    if (response.status === 404) {
      throw authError(licensed ? '该微软账户没有 Minecraft Java 版档案' : '该微软账户没有 Minecraft Java 版许可证');
    }
    if (!response.ok || !data?.id || !data?.name) {
      throw authError('无法获取 Minecraft 正版档案', data?.errorMessage || `HTTP ${response.status}`);
    }
    return data;
  }

  async completeDeviceLogin(deviceCode, interval, expiresIn, shouldStop) {
    const live = await this.pollDeviceToken(deviceCode, interval, expiresIn, shouldStop);
    const xbl = await this.xboxLive(live.access_token);
    const xsts = await this.xsts(xbl.token);
    const minecraft = await this.minecraftLogin(xsts.token, xbl.uhs);
    const profile = await this.minecraftProfile(minecraft.access_token, minecraft.token_type || 'Bearer');
    return {
      refreshToken: live.refresh_token,
      xuid: xsts.xuid,
      minecraftAccessToken: minecraft.access_token,
      minecraftTokenType: minecraft.token_type || 'Bearer',
      minecraftExpiresAt: Date.now() + (Number(minecraft.expires_in) || 86400) * 1000,
      profile: { id: profile.id, name: profile.name, skins: profile.skins || [], capes: profile.capes || [] },
      updatedAt: new Date().toISOString()
    };
  }

  async refresh(session) {
    if (!session?.refreshToken) throw authError('微软登录已过期，请重新登录');
    const body = new URLSearchParams({
      client_id: this.clientId,
      grant_type: 'refresh_token',
      refresh_token: session.refreshToken
    });
    const { response, data } = await requestJson(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    if (!data?.access_token) {
      throw authError('微软登录已过期，请重新登录', data?.error_description || `HTTP ${response.status}`);
    }
    const xbl = await this.xboxLive(data.access_token);
    const xsts = await this.xsts(xbl.token);
    const minecraft = await this.minecraftLogin(xsts.token, xbl.uhs);
    const profile = await this.minecraftProfile(minecraft.access_token, minecraft.token_type || 'Bearer');
    return {
      ...session,
      xuid: xsts.xuid || session.xuid || null,
      refreshToken: data.refresh_token || session.refreshToken,
      minecraftAccessToken: minecraft.access_token,
      minecraftTokenType: minecraft.token_type || 'Bearer',
      minecraftExpiresAt: Date.now() + (Number(minecraft.expires_in) || 86400) * 1000,
      profile: { id: profile.id, name: profile.name, skins: profile.skins || [], capes: profile.capes || [] },
      updatedAt: new Date().toISOString()
    };
  }
}
class AccountService {
  constructor(filePath) {
    this.filePath = filePath;
    this.auth = new MicrosoftAuth();
    this.storageAvailable = false;
    this.storageWarning = null;
    this.session = null;
    this.dpapiHelper = process.platform === 'win32' ? findDpapiHelper() : null;
  }

  async initialize() {
    await this.load();
    return this.getPublicAccount();
  }

  async load() {
    this.session = null;
    this.storageWarning = null;
    this.storageAvailable = Boolean(this.dpapiHelper);
    if (!fs.existsSync(this.filePath)) return null;

    try {
      const stored = JSON.parse(await fsp.readFile(this.filePath, 'utf8'));
      if (!stored?.payload) throw new Error('账户文件缺少加密数据');

      let plaintext;
      if (stored.version === 2 && stored.protection === 'dpapi') {
        if (!this.dpapiHelper) throw new Error('未找到 Windows 安全存储组件');
        plaintext = await runDpapiHelper(this.dpapiHelper, 'unprotect', Buffer.from(stored.payload, 'base64'));
        this.session = JSON.parse(plaintext.toString('utf8'));
      } else {
        const { safeStorage } = require('electron');
        if (!(await safeStorage.isAsyncEncryptionAvailable())) {
          throw new Error('系统安全存储当前不可用');
        }
        const decrypted = await safeStorage.decryptStringAsync(Buffer.from(stored.payload, 'base64'));
        this.session = JSON.parse(decrypted.result);
        const persistence = await this.save(this.session);
        if (!persistence.persisted) this.storageWarning = persistence.warning || this.storageWarning;
      }
    } catch (error) {
      this.session = null;
      this.storageWarning = error.message;
    }
    return this.session;
  }

  async save(session) {
    this.session = session;
    if (!this.dpapiHelper) {
      return { persisted: false, warning: '未找到 Windows 安全存储组件，账户仅在本次运行中有效' };
    }
    try {
      const encrypted = await runDpapiHelper(
        this.dpapiHelper,
        'protect',
        Buffer.from(JSON.stringify(session), 'utf8')
      );
      await fsp.mkdir(path.dirname(this.filePath), { recursive: true });
      const temp = this.filePath + '.tmp';
      const record = {
        version: 2,
        protection: 'dpapi',
        payload: encrypted.toString('base64')
      };
      await fsp.writeFile(temp, JSON.stringify(record, null, 2), 'utf8');
      await fsp.rename(temp, this.filePath);
      this.storageAvailable = true;
      this.storageWarning = null;
      return { persisted: true };
    } catch (error) {
      this.storageAvailable = false;
      this.storageWarning = error.message;
      return { persisted: false, warning: error.message };
    }
  }

  async logout() {
    this.session = null;
    this.storageWarning = null;
    await Promise.all([
      fsp.rm(this.filePath, { force: true }).catch(() => {}),
      fsp.rm(this.filePath + '.tmp', { force: true }).catch(() => {})
    ]);
  }

  getStorageState() {
    return {
      available: this.storageAvailable,
      warning: this.storageWarning || ''
    };
  }

  getPublicAccount() {
    if (!this.session?.profile) return { type: 'offline' };
    return {
      type: 'microsoft',
      name: this.session.profile.name,
      id: this.session.profile.id,
      skinUrl: this.session.profile.skins?.[0]?.url || null,
      updatedAt: this.session.updatedAt || null
    };
  }

  async getLaunchAuth() {
    if (!this.session?.profile) return null;
    if (Date.now() > (Number(this.session.minecraftExpiresAt) || 0) - 5 * 60 * 1000) {
      this.session = await this.auth.refresh(this.session);
      await this.save(this.session);
    }
    return {
      type: 'microsoft',
      name: this.session.profile.name,
      uuid: this.session.profile.id,
      accessToken: this.session.minecraftAccessToken,
      tokenType: this.session.minecraftTokenType || 'Bearer',
      xuid: this.session.xuid || '0',
      clientId: this.auth.clientId
    };
  }

  async refreshAccount() {
    if (!this.session?.profile) return this.getPublicAccount();
    this.session = await this.auth.refresh(this.session);
    await this.save(this.session);
    return this.getPublicAccount();
  }

  async startDeviceLogin() {
    return this.auth.startDeviceCode();
  }

  async completeDeviceLogin(deviceCode, interval, expiresIn, shouldStop) {
    const session = await this.auth.completeDeviceLogin(deviceCode, interval, expiresIn, shouldStop);
    const persistence = await this.save(session);
    return { account: this.getPublicAccount(), persistence };
  }

  get clientId() {
    return this.auth.clientId;
  }
}

module.exports = { AccountService, MicrosoftAuth, MICROSOFT_CLIENT_ID };
