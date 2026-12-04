const {
  createResilientFetch,
  isProxyNetworkError
} = require('../src/main/download-engine');

async function main() {
  let electronCalls = 0;
  let directCalls = 0;
  const proxyError = new Error('net::ERR_PROXY_CONNECTION_FAILED');
  proxyError.code = 'ERR_PROXY_CONNECTION_FAILED';
  const resilient = createResilientFetch(
    async () => {
      electronCalls += 1;
      throw proxyError;
    },
    async () => {
      directCalls += 1;
      return { ok: true, status: 200, marker: 'direct' };
    }
  );
  const first = await resilient('https://piston-meta.mojang.com/test.json');
  const second = await resilient('https://piston-meta.mojang.com/test.json');
  if (!first.ok || second.marker !== 'direct' || electronCalls !== 1 || directCalls !== 2) {
    throw new Error('代理连接失败后没有稳定切换到直连');
  }

  let directAfterGenericError = 0;
  const genericResilient = createResilientFetch(
    async () => { throw new Error('HTTP 503'); },
    async () => { directAfterGenericError += 1; return { ok: true }; }
  );
  let genericFailed = false;
  try {
    await genericResilient('https://example.com');
  } catch {
    genericFailed = true;
  }
  if (!genericFailed || directAfterGenericError !== 0) {
    throw new Error('普通网络错误被错误地当成代理故障');
  }

  if (!isProxyNetworkError(proxyError)
    || !isProxyNetworkError(new Error('ERR_TUNNEL_CONNECTION_FAILED'))
    || isProxyNetworkError(new Error('HTTP 500'))) {
    throw new Error('代理故障识别结果不正确');
  }

  console.log(JSON.stringify({
    ok: true,
    electronCalls,
    directCalls,
    proxyBypassRemembered: directCalls === 2,
    genericErrorKeptSeparate: directAfterGenericError === 0
  }, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
