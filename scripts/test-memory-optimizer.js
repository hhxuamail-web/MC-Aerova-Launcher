const assert = require('assert');
const { optimizeMemory } = require('../src/main/memory-optimizer');

async function main() {
  if (process.platform !== 'win32') {
    console.log(JSON.stringify({ ok: true, skipped: true, reason: '内存优化仅支持 Windows' }, null, 2));
    return;
  }
  const result = await optimizeMemory();
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.platform, 'win32');
  for (const key of [
    'beforeFreeBytes',
    'afterFreeBytes',
    'reclaimedBytes',
    'trimmedBytes',
    'trimmedProcesses',
    'failedProcesses',
    'skippedProcesses',
    'elapsedMs'
  ]) {
    assert.ok(Number.isFinite(result[key]) && result[key] >= 0, `${key} 应为非负数`);
  }
  assert.ok(result.trimmedProcesses + result.failedProcesses + result.skippedProcesses > 0, '应扫描至少一个进程');
  assert.ok(!Number.isNaN(Date.parse(result.timestamp)), 'timestamp 应为有效时间');
  console.log(JSON.stringify({ ok: true, result }, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
