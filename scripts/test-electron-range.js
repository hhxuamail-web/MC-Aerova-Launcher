const { app, net } = require('electron');

app.whenReady().then(async () => {
  const response = await net.fetch('https://libraries.minecraft.net/com/ibm/icu/icu4j/78.3/icu4j-78.3.jar', {
    headers: {
      Range: 'bytes=1048576-',
      'Accept-Encoding': 'identity'
    },
    redirect: 'follow'
  });
  console.log(JSON.stringify({
    status: response.status,
    contentRange: response.headers.get('content-range'),
    contentLength: response.headers.get('content-length'),
    acceptRanges: response.headers.get('accept-ranges'),
    etag: response.headers.get('etag')
  }, null, 2));
  await response.body?.cancel().catch(() => {});
  app.quit();
}).catch((error) => {
  console.error(error);
  app.quit();
  process.exitCode = 1;
});
