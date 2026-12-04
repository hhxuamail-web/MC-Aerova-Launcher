const { getNetworkFetch } = require('./download-engine');

const IMAGE_CACHE = new Map();
const MAX_IMAGE_BYTES = 16 * 1024 * 1024;
const ALLOWED_HOSTS = new Set(['cdn.modrinth.com']);

function validateImageUrl(value) {
  const url = new URL(String(value || ''));
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.hostname.toLowerCase())) {
    throw new Error('不允许加载该图片地址');
  }
  return url.toString();
}

async function fetchImageDataUrl(value) {
  const url = validateImageUrl(value);
  if (IMAGE_CACHE.has(url)) return IMAGE_CACHE.get(url);
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await getNetworkFetch()(url, {
        headers: { Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*' },
        signal: AbortSignal.timeout(30000)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const type = String(response.headers.get('content-type') || '').split(';')[0];
      if (!type.startsWith('image/')) throw new Error('返回内容不是图片');
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) throw new Error('图片大小异常');
      const dataUrl = `data:${type};base64,${buffer.toString('base64')}`;
      IMAGE_CACHE.set(url, dataUrl);
      if (IMAGE_CACHE.size > 120) IMAGE_CACHE.delete(IMAGE_CACHE.keys().next().value);
      return dataUrl;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 700));
    }
  }
  throw new Error(`图片加载失败：${lastError?.message || '网络错误'}`);
}

module.exports = { fetchImageDataUrl };
