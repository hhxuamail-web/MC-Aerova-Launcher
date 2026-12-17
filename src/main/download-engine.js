const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const USER_AGENT = `AetherLauncher/${require('../../package.json').version} (Electron)`;
const activeDownloads = new Map();
const verifiedFileCache = new Map();
const PROXY_BYPASS_TTL_MS = 10 * 60 * 1000;
const PROXY_ERROR_PATTERN = /ERR_PROXY_CONNECTION_FAILED|ERR_TUNNEL_CONNECTION_FAILED|ERR_MANDATORY_PROXY_CONFIGURATION_FAILED|ERR_PROXY_AUTH_UNSUPPORTED|ERR_PROXY_CERTIFICATE_INVALID|ERR_SOCKS_CONNECTION_FAILED|proxy connection failed|connect to proxy server/i;

let networkFetch;

function isProxyNetworkError(error) {
  if (!error) return false;
  const details = [
    error.code,
    error.name,
    error.message,
    error.cause?.code,
    error.cause?.message
  ].filter(Boolean).join(' ');
  return PROXY_ERROR_PATTERN.test(details);
}

function createResilientFetch(electronFetch, directFetch = (...args) => globalThis.fetch(...args)) {
  let bypassProxyUntil = 0;
  return async (...args) => {
    if (!electronFetch || Date.now() < bypassProxyUntil) {
      return directFetch(...args);
    }
    try {
      return await electronFetch(...args);
    } catch (error) {
      if (!isProxyNetworkError(error)) throw error;
      bypassProxyUntil = Date.now() + PROXY_BYPASS_TTL_MS;
      try {
        return await directFetch(...args);
      } catch (directError) {
        const wrapped = new Error(`系统代理连接失败，已尝试直连但仍无法访问：${directError.message || directError}`);
        wrapped.cause = directError;
        wrapped.originalProxyError = error;
        throw wrapped;
      }
    }
  };
}

function getNetworkFetch() {
  if (networkFetch) return networkFetch;
  try {
    const electron = require('electron');
    if (electron?.net?.fetch) {
      networkFetch = createResilientFetch(electron.net.fetch.bind(electron.net));
      return networkFetch;
    }
  } catch {}
  networkFetch = createResilientFetch(null);
  return networkFetch;
}

function retryAfterMilliseconds(headers = null) {
  const value = String(headers?.get?.('retry-after') || '').trim();
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? Math.max(0, timestamp - Date.now()) : 0;
}

function createHttpError(status, headers = null) {
  const error = new Error(`HTTP ${status}`);
  error.statusCode = status;
  error.retryAfterMs = retryAfterMilliseconds(headers);
  return error;
}

function candidateUrls(url, options = {}) {
  return [url, options.fallbackUrl, ...(options.fallbackUrls || [])]
    .filter(Boolean)
    .filter((item, index, list) => list.indexOf(item) === index);
}

function sleep(milliseconds, signal = null) {
  if (!milliseconds || milliseconds <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(done, milliseconds);
    function done() {
      signal?.removeEventListener('abort', abort);
      resolve();
    }
    function abort() {
      clearTimeout(timer);
      reject(new Error('下载任务已取消'));
    }
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });
}

function controlError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

async function waitForControl(control) {
  if (!control) return;
  while (control.state === 'paused') {
    await new Promise((resolve) => control.waiters.push(resolve));
  }
  if (control.state === 'cancelled') {
    throw controlError('cancelled', '下载任务已取消');
  }
}

function currentControlSignal(control, fallback = null) {
  return control?.controller?.signal || fallback;
}

async function ensureDir(dirPath) {
  await fsp.mkdir(dirPath, { recursive: true });
}

async function fileExists(filePath, minBytes = 1) {
  try {
    const stat = await fsp.stat(filePath);
    return stat.isFile() && stat.size >= minBytes;
  } catch {
    return false;
  }
}

async function sha1File(filePath) {
  const hash = crypto.createHash('sha1');
  await pipeline(fs.createReadStream(filePath), hash);
  return hash.digest('hex');
}

async function sha1FileCached(filePath) {
  const stat = await fsp.stat(filePath);
  const key = path.resolve(filePath);
  const cached = verifiedFileCache.get(key);
  if (cached
    && cached.size === stat.size
    && cached.mtimeMs === stat.mtimeMs
    && cached.sha1) {
    return cached.sha1;
  }
  const sha1 = await sha1File(filePath);
  verifiedFileCache.set(key, {
    size: stat.size,
    mtimeMs: stat.mtimeMs,
    sha1
  });
  return sha1;
}

async function hasExpectedHash(filePath, expectedSha1) {
  if (!expectedSha1) return true;
  try {
    return (await sha1FileCached(filePath)).toLowerCase() === String(expectedSha1).toLowerCase();
  } catch {
    return false;
  }
}

async function verifyFile(filePath, options = {}) {
  let stat;
  try {
    stat = await fsp.stat(filePath);
  } catch {
    return { valid: false, exists: false, reason: 'missing', size: 0, sha1: null };
  }
  if (!stat.isFile()) {
    return { valid: false, exists: true, reason: 'not-file', size: stat.size, sha1: null };
  }
  const expectedSize = Number(options.expectedSize) || 0;
  if (expectedSize > 0 && stat.size !== expectedSize) {
    return {
      valid: false,
      exists: true,
      reason: 'size',
      size: stat.size,
      expectedSize,
      sha1: null
    };
  }
  if (expectedSize <= 0 && stat.size < (Number(options.minBytes) || 1)) {
    return {
      valid: false,
      exists: true,
      reason: 'empty',
      size: stat.size,
      expectedSize,
      sha1: null
    };
  }
  if (options.expectedSha1) {
    const actualSha1 = await sha1FileCached(filePath);
    if (actualSha1.toLowerCase() !== String(options.expectedSha1).toLowerCase()) {
      return {
        valid: false,
        exists: true,
        reason: 'hash',
        size: stat.size,
        expectedSize,
        sha1: actualSha1,
        expectedSha1: String(options.expectedSha1).toLowerCase()
      };
    }
    return {
      valid: true,
      exists: true,
      reason: '',
      size: stat.size,
      expectedSize,
      sha1: actualSha1
    };
  }
  return {
    valid: true,
    exists: true,
    reason: '',
    size: stat.size,
    expectedSize,
    sha1: null
  };
}

async function partSize(filePath) {
  try {
    const stat = await fsp.stat(filePath);
    return stat.isFile() ? stat.size : 0;
  } catch {
    return 0;
  }
}

function progressAmount(bytes, info) {
  return Number(info?.resumedBytes) > 0 && Number(info?.received) === 0
    ? Number(info.resumedBytes)
    : Number(bytes) || 0;
}

async function transferFromCandidate(url, destination, options, state) {
  const tempPath = `${destination}.part`;
  const expectedSize = Number(options.expectedSize) || 0;
  let existing = await partSize(tempPath);
  if (existing === 0) state.resumeReported = true;

  if (expectedSize > 0 && existing >= expectedSize) {
    if (existing === expectedSize && await hasExpectedHash(tempPath, options.expectedSha1)) {
      if (!state.resumeReported) {
        state.resumeReported = true;
        options.onProgress?.(0, expectedSize, {
          destination,
          url,
          received: 0,
          total: expectedSize,
          resumed: true,
          resumedBytes: existing
        });
      }
      await fsp.rename(tempPath, destination);
      return { skipped: false, bytes: existing, resumed: true };
    }
    await fsp.rm(tempPath, { force: true }).catch(() => {});
    existing = 0;
  }

  if (existing > 0 && !state.resumeReported) {
    state.resumeReported = true;
    options.onProgress?.(0, expectedSize, {
      destination,
      url,
      received: 0,
      total: expectedSize,
      resumed: true,
      resumedBytes: existing
    });
  }

  const controller = new AbortController();
  const callerSignal = currentControlSignal(options.control, options.signal);
  const forwardAbort = () => controller.abort();
  if (callerSignal?.aborted) forwardAbort();
  else callerSignal?.addEventListener('abort', forwardAbort, { once: true });

  let connectTimer;
  let stallTimer;
  let overallTimer;
  let speedTimer;
  let abortReason = '';
  let expectedTotal = expectedSize;

  const abortWith = (reason) => {
    if (controller.signal.aborted) return;
    abortReason = reason;
    controller.abort();
  };
  const resetStallTimer = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => abortWith('stall'), options.stallTimeout || 15000);
  };

  try {
    connectTimer = setTimeout(() => abortWith('connect'), options.connectTimeout || 15000);
    overallTimer = setTimeout(() => abortWith('overall'), options.timeout || 15 * 60 * 1000);
    const headers = {
      'User-Agent': USER_AGENT,
      'Accept-Encoding': 'identity',
      ...(options.headers || {})
    };
    if (existing > 0) headers.Range = `bytes=${existing}-`;

    const response = await getNetworkFetch()(url, {
      headers,
      signal: controller.signal,
      redirect: 'follow'
    });
    clearTimeout(connectTimer);
    connectTimer = null;

    if (response.status === 416) {
      await response.body?.cancel().catch(() => {});
      await fsp.rm(tempPath, { force: true }).catch(() => {});
      throw new Error('续传位置无效，已清理临时文件');
    }
    if (response.status === 429) {
      const error = createHttpError(429, response.headers);
      await response.body?.cancel().catch(() => {});
      throw error;
    }
    if (!response.ok || !response.body) {
      const error = createHttpError(response.status, response.headers);
      await response.body?.cancel().catch(() => {});
      throw error;
    }

    const append = response.status === 206 && existing > 0;
    if (!append) existing = 0;
    options.onSource?.({
      url,
      status: response.status,
      resumed: append
    });

    const contentRange = response.headers.get('content-range');
    const rangeTotal = Number(contentRange?.match(/\/(\d+)$/)?.[1]) || 0;
    const contentLength = Number(response.headers.get('content-length')) || 0;
    expectedTotal = rangeTotal || expectedSize || (contentLength + existing);

    let received = 0;
    let lastBytes = 0;
    let lastSample = Date.now();
    resetStallTimer();
    speedTimer = setInterval(() => {
      const now = Date.now();
      const seconds = Math.max(0.5, (now - lastSample) / 1000);
      const speed = (received - lastBytes) / seconds;
      const remaining = Math.max(0, expectedTotal - existing - received);
      options.onSpeed?.({ speed, remaining });
      lastBytes = received;
      lastSample = now;
    }, 3000);

    const source = Readable.fromWeb(response.body);
    source.on('data', (chunk) => {
      received += chunk.length;
      resetStallTimer();
      options.onProgress?.(chunk.length, expectedTotal, {
        destination,
        url,
        received,
        total: expectedTotal,
        resumed: append
      });
    });

    await pipeline(source, fs.createWriteStream(tempPath, { flags: append ? 'a' : 'w' }));
    const finalSize = existing + received;
    if (expectedTotal > 0 && finalSize < expectedTotal) {
      throw new Error(`文件不完整 (${finalSize}/${expectedTotal})`);
    }
    if (!await hasExpectedHash(tempPath, options.expectedSha1)) {
      await fsp.rm(tempPath, { force: true }).catch(() => {});
      throw new Error('SHA1 校验失败，已丢弃损坏文件');
    }
    await fsp.rename(tempPath, destination);
    return { skipped: false, bytes: finalSize, resumed: existing > 0 };
  } catch (error) {
    if (controller.signal.aborted || error.name === 'AbortError') {
      if (options.control?.state === 'paused') {
        throw controlError('paused', '下载任务已暂停');
      }
      if (options.control?.state === 'cancelled') {
        throw controlError('cancelled', '下载任务已取消');
      }
      if (callerSignal?.aborted) throw new Error('下载任务已取消');
      if (abortReason === 'overall') throw new Error('下载超时，准备切换下载源');
      if (abortReason === 'stall') throw new Error('连接长时间无响应，准备切换下载源');
      throw new Error('连接中断，准备切换下载源');
    }
    throw error;
  } finally {
    clearTimeout(connectTimer);
    clearTimeout(stallTimer);
    clearTimeout(overallTimer);
    clearInterval(speedTimer);
    callerSignal?.removeEventListener('abort', forwardAbort);
  }
}

async function downloadFileInternal(url, destination, options = {}) {
  if (!options.force) {
    const existing = await verifyFile(destination, {
      expectedSize: options.expectedSize,
      expectedSha1: options.expectedSha1,
      minBytes: options.minBytes
    });
    if (existing.valid) {
      await fsp.rm(`${destination}.part`, { force: true }).catch(() => {});
      options.onSkip?.(destination);
      return { skipped: true, bytes: 0 };
    }
    if (existing.exists) {
      await fsp.rm(destination, { force: true }).catch(() => {});
      verifiedFileCache.delete(path.resolve(destination));
    }
  }

  await ensureDir(path.dirname(destination));
  const candidates = candidateUrls(url, options);
  const disabledCandidates = new Set();
  const maxAttempts = Math.max(1, Number(options.retries) || 5);
  const state = { resumeReported: false };
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    await waitForControl(options.control);
    const usable = candidates.filter((candidate) => !disabledCandidates.has(candidate));
    if (!usable.length) break;
    const sourceUrl = usable[(attempt - 1) % usable.length];
    try {
      return await transferFromCandidate(sourceUrl, destination, {
        ...options,
        signal: currentControlSignal(options.control, options.signal)
      }, state);
    } catch (error) {
      lastError = error;
      if (error.code === 'paused') {
        attempt -= 1;
        await waitForControl(options.control);
        continue;
      }
      if (error.code === 'cancelled') throw error;
      if (options.signal?.aborted) throw new Error('下载任务已取消');
      if ([400, 401, 403, 404, 410].includes(error.statusCode)) {
        disabledCandidates.add(sourceUrl);
      }
      const rateLimited = error.statusCode === 429;
      const fallback = sourceUrl !== candidates[0];
      const waitMs = rateLimited
        ? (usable.length > 1 ? 250 : Math.min(20000, error.retryAfterMs || 1500 * attempt))
        : Math.min(1200, 200 * attempt);
      options.onRetry?.({
        attempt,
        error,
        fallback,
        rateLimited,
        waitMs,
        sourceUrl
      });
      if (attempt < maxAttempts) {
        try {
          await sleep(waitMs, currentControlSignal(options.control, options.signal));
        } catch {
          if (options.control?.state === 'paused') {
            attempt -= 1;
            await waitForControl(options.control);
            continue;
          }
          if (options.control?.state === 'cancelled') {
            throw controlError('cancelled', '下载任务已取消');
          }
          throw lastError;
        }
      }
    }
  }

  throw new Error(
    `下载失败：${path.basename(destination)} · ${lastError?.message || '所有下载源均不可用'}`,
    { cause: lastError }
  );
}

async function downloadFile(url, destination, options = {}) {
  const key = path.resolve(destination);
  if (activeDownloads.has(key)) {
    const result = await activeDownloads.get(key);
    options.onProgress?.(Number(options.expectedSize) || Number(result?.bytes) || 0);
    return { ...result, shared: true };
  }
  const promise = downloadFileInternal(url, destination, options);
  activeDownloads.set(key, promise);
  try {
    return await promise;
  } finally {
    if (activeDownloads.get(key) === promise) activeDownloads.delete(key);
  }
}

async function fetchJson(url, options = {}) {
  const candidates = candidateUrls(url, options);
  const retries = Math.max(1, Number(options.retries) || Math.max(2, candidates.length * 2));
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    const target = candidates[(attempt - 1) % candidates.length];
    const controller = new AbortController();
    const forwardAbort = () => controller.abort();
    if (options.signal?.aborted) forwardAbort();
    else options.signal?.addEventListener('abort', forwardAbort, { once: true });
    const timeout = Math.max(1000, Number(options.timeout) || 30000);
    const timer = setTimeout(forwardAbort, timeout);
    try {
      const response = await getNetworkFetch()(target, {
        method: 'GET',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
          ...(options.headers || {})
        },
        signal: controller.signal,
        redirect: 'follow'
      });
      if (!response.ok) {
        const error = createHttpError(response.status, response.headers);
        await response.body?.cancel().catch(() => {});
        throw error;
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      if (options.signal?.aborted) throw new Error('请求已取消');
      options.onRetry?.({
        attempt,
        target,
        error,
        fallback: target !== candidates[0]
      });
      if (attempt < retries) await sleep(Math.min(1500, 180 * attempt), options.signal);
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', forwardAbort);
    }
  }
  throw new Error(`请求失败：${url} · ${lastError?.message || '网络错误'}`, { cause: lastError });
}

async function fetchBuffer(url, options = {}) {
  const candidates = candidateUrls(url, options);
  let lastError;
  for (let index = 0; index < candidates.length;) {
    const target = candidates[index];
    await waitForControl(options.control);
    try {
      const response = await getNetworkFetch()(target, {
        ...options,
        headers: {
          'User-Agent': USER_AGENT,
          ...(options.headers || {})
        },
        signal: currentControlSignal(options.control, options.signal)
          || AbortSignal.timeout(options.timeout || 120000)
      });
      if (!response.ok) {
        const error = createHttpError(response.status, response.headers);
        await response.body?.cancel().catch(() => {});
        throw error;
      }
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (options.control?.state === 'paused') {
        await waitForControl(options.control);
        continue;
      }
      if (options.control?.state === 'cancelled') {
        throw controlError('cancelled', '下载任务已取消');
      }
      lastError = error;
      index += 1;
    }
  }
  throw new Error(`下载失败：${url} · ${lastError?.message || '网络错误'}`, { cause: lastError });
}

async function runPool(items, concurrency, worker) {
  let cursor = 0;
  const errors = [];
  const runners = Array.from({ length: Math.min(Math.max(1, concurrency), items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      try {
        await worker(items[index], index);
      } catch (error) {
        errors.push(error);
        if (errors.length >= 3) throw error;
      }
    }
  });
  await Promise.all(runners);
  if (errors.length) throw errors[0];
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** exponent).toFixed(exponent ? 1 : 0)} ${units[exponent]}`;
}

module.exports = {
  USER_AGENT,
  getNetworkFetch,
  createResilientFetch,
  isProxyNetworkError,
  fetchJson,
  fetchBuffer,
  fileExists,
  ensureDir,
  sha1File,
  sha1FileCached,
  hasExpectedHash,
  verifyFile,
  downloadFile,
  runPool,
  formatBytes,
  progressAmount
};
