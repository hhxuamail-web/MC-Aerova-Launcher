const path = require('path');
const { MinecraftService } = require('../src/main/minecraft');
const { ModrinthService } = require('../src/main/modrinth');
const { TaskManager } = require('../src/main/tasks');

const settings = {
  downloadSource: 'bmclapi',
  customMirror: '',
  concurrency: 16,
  maxMemory: 4096,
  minMemory: 1024,
  playerName: 'Steve',
  javaPath: '',
  gameDirectory: ''
};

async function main() {
  const root = path.join(process.cwd(), '.dev-data', 'mod-center-test');
  const tasks = new TaskManager(() => {});
  const minecraft = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await minecraft.initialize();
  const modrinth = new ModrinthService({ minecraft, tasks });

  const gameVersion = '1.21.4';
  const loader = 'fabric';
  const loaderMatrix = [
    { loader: 'fabric', gameVersion: '1.21.4' },
    { loader: 'forge', gameVersion: '1.20.1' },
    { loader: 'neoforge', gameVersion: '1.21.4' }
  ];
  const loaderResults = [];
  for (const target of loaderMatrix) {
    const result = await modrinth.searchMods({
      query: 'Sodium',
      gameVersion: target.gameVersion,
      loader: target.loader,
      category: '',
      index: 'downloads',
      offset: 0,
      limit: 5
    });
    if (!result.hits?.length) throw new Error(`${target.loader} ${target.gameVersion} 搜索没有结果`);
    loaderResults.push({
      ...target,
      totalHits: result.total_hits,
      first: result.hits[0].title
    });
  }
  const search = await modrinth.searchMods({
    query: '',
    gameVersion,
    loader,
    category: 'optimization',
    index: 'downloads',
    offset: 0,
    limit: 12
  });
  if (!search.hits?.length) throw new Error('优化类别搜索没有返回结果');

  const sodiumId = search.hits.find((item) => item.title.toLowerCase().includes('sodium'))?.id || 'AANobbMI';
  const details = await modrinth.getModDetails({ projectId: sodiumId, gameVersion, loader });
  if (!details.versions?.length || !details.compatibleVersion) {
    throw new Error('Sodium 详情没有返回兼容版本');
  }

  const selected = details.versions[0];
  const plan = await modrinth.getModDependencyPlan({
    projectId: sodiumId,
    gameVersion,
    loader,
    versionId: selected.id
  });
  if (!plan.items?.length || plan.items[0].projectId !== sodiumId || !plan.items[0].fileName) {
    throw new Error('指定版本安装计划不完整');
  }
  const irisDetails = await modrinth.getModDetails({ projectId: 'YL57xq9U', gameVersion, loader });
  const irisVersion = irisDetails.versions?.[0];
  if (!irisVersion) throw new Error('Iris Shaders 没有返回兼容版本');
  const irisPlan = await modrinth.getModDependencyPlan({
    projectId: 'YL57xq9U',
    gameVersion,
    loader,
    versionId: irisVersion.id
  });
  if (!irisPlan.items?.length) throw new Error('Iris Shaders 安装计划为空');

  console.log(JSON.stringify({
    ok: true,
    search: {
      totalHits: search.total_hits,
      returned: search.hits.length,
      first: {
        id: search.hits[0].id,
        title: search.hits[0].title,
        categories: search.hits[0].categories
      }
    },
    loaderResults,
    details: {
      id: details.id,
      title: details.title,
      versions: details.versions.length,
      selectedVersion: selected.versionNumber,
      file: selected.fileName
    },
    plan: {
      files: plan.items.length,
      dependencies: plan.dependencyCount,
      totalBytes: plan.totalBytes,
      items: plan.items.map((item) => ({ title: item.title, required: item.required, file: item.fileName }))
    },
    dependencyExample: {
      title: irisDetails.title,
      versions: irisDetails.versions.length,
      files: irisPlan.items.length,
      dependencies: irisPlan.dependencyCount,
      items: irisPlan.items.map((item) => ({ title: item.title, required: item.required, file: item.fileName }))
    }
  }, null, 2));
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
