const path = require('path');
const { verifyFile } = require('./download');

function itemBytes(item) {
  return Math.max(0, Number(item?.expectedSize) || 0);
}

function inventoryBytes(items) {
  return (items || []).reduce((sum, item) => sum + itemBytes(item), 0);
}

function inventoryName(item) {
  return item?.displayName || path.basename(item?.destination || '') || '未知文件';
}

function dedupeInventory(items) {
  const selected = new Map();
  for (const item of items || []) {
    if (!item?.destination) continue;
    const key = path.resolve(item.destination);
    const existing = selected.get(key);
    if (!existing || (!existing.expectedSha1 && item.expectedSha1)) {
      selected.set(key, { ...item, destination: key });
    }
  }
  return [...selected.values()];
}

async function inspectInventory(items, options = {}) {
  const unique = dedupeInventory(items);
  const concurrency = Math.max(1, Math.min(32, Number(options.concurrency) || 8));
  const cached = [];
  const missing = [];
  const invalid = [];
  let checked = 0;
  let cursor = 0;

  const workers = Array.from({ length: Math.min(concurrency, unique.length) }, async () => {
    while (cursor < unique.length) {
      const item = unique[cursor++];
      const result = await verifyFile(item.destination, {
        expectedSize: item.expectedSize,
        expectedSha1: item.expectedSha1,
        minBytes: item.minBytes
      });
      if (result.valid) {
        cached.push(item);
      } else {
        missing.push(item);
        if (result.exists) invalid.push({ item, result });
      }
      checked += 1;
      options.onProgress?.({
        checked,
        total: unique.length,
        item,
        result,
        cachedBytes: inventoryBytes(cached),
        missingBytes: inventoryBytes(missing)
      });
    }
  });
  await Promise.all(workers);

  return {
    items: unique,
    cached,
    missing,
    invalid,
    totalBytes: inventoryBytes(unique),
    cachedBytes: inventoryBytes(cached),
    missingBytes: inventoryBytes(missing),
    count: unique.length,
    cachedCount: cached.length,
    missingCount: missing.length
  };
}

async function assertInventoryComplete(items, options = {}) {
  const inspection = await inspectInventory(items, options);
  if (inspection.missing.length) {
    const names = inspection.missing.slice(0, 5).map(inventoryName).join('、');
    throw new Error(`文件校验未通过：${inspection.missing.length} 个文件缺失或损坏（${names}${inspection.missingCount > 5 ? ' 等' : ''}）`);
  }
  return inspection;
}

module.exports = {
  assertInventoryComplete,
  dedupeInventory,
  inspectInventory,
  inventoryBytes,
  inventoryName,
  itemBytes
};
