const fs = require('fs/promises');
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
  const root = path.join(process.cwd(), '.dev-data', 'game');
  const taskFiles = [];
  const tasks = new TaskManager((_channel, task) => {
    if (task.currentFile) taskFiles.push({ type: task.kind, file: task.currentFile, source: task.sourceUrl });
  });
  const minecraft = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await minecraft.initialize();
  const modrinth = new ModrinthService({ minecraft, tasks });
  const instance = (await minecraft.listInstances()).find((item) => item.mcVersion === '1.21.4');
  if (!instance) throw new Error('需要 Minecraft 1.21.4 测试实例');

  const modpackSearch = await modrinth.searchModpacks({
    query: '',
    gameVersion: '1.20.1',
    loader: 'forge',
    category: 'adventure',
    index: 'downloads',
    offset: 0,
    limit: 8
  });
  if (!modpackSearch.hits?.length) throw new Error('Forge 1.20.1 冒险整合包筛选没有结果');
  const modpackDetails = await modrinth.getProjectDetails(
    modpackSearch.hits[0].id,
    '1.20.1',
    'forge'
  );
  if (!modpackDetails.versions?.length) throw new Error('整合包详情没有兼容版本');

  const worldFolder = `AetherContentTest-${Date.now().toString(36)}`;
  const worldDir = path.join(root, 'instances', instance.folderName, 'saves', worldFolder);
  await fs.mkdir(worldDir, { recursive: true });
  await fs.writeFile(path.join(worldDir, 'level.dat'), Buffer.from([0x0a, 0x00, 0x00, 0x00]));

  const created = [];
  try {
    const targets = [
      { type: 'resourcepack', query: 'Faithful' },
      { type: 'shader', query: 'Complementary' },
      { type: 'datapack', query: 'VeinMiner' }
    ];
    const reports = [];
    for (const target of targets) {
      const search = await modrinth.searchContent({
        type: target.type,
        query: target.query,
        gameVersion: instance.mcVersion,
        category: '',
        index: 'relevance',
        offset: 0,
        limit: 8
      });
      if (!search.hits?.length) throw new Error(`${target.type} 搜索没有结果`);
      const details = await modrinth.getContentDetails({
        projectId: search.hits[0].id,
        gameVersion: instance.mcVersion,
        type: target.type
      });
      const selected = details.versions?.[0];
      if (!selected) throw new Error(`${target.type} 详情没有兼容版本`);
      const result = await modrinth.installContent({
        instanceId: instance.id,
        projectId: details.id,
        type: target.type,
        versionId: selected.id,
        worldFolder: target.type === 'datapack' ? worldFolder : ''
      });
      const installedPath = target.type === 'datapack'
        ? path.join(worldDir, 'datapacks', result.fileName)
        : path.join(root, 'instances', instance.folderName, result.folder, result.fileName);
      const stat = await fs.stat(installedPath);
      if (!stat.size) throw new Error(`${target.type} 安装文件为空`);
      created.push(installedPath);
      reports.push({
        type: target.type,
        project: details.title,
        version: selected.versionNumber,
        file: result.fileName,
        folder: result.folder
      });
    }

    console.log(JSON.stringify({
      ok: true,
      modpack: {
        title: modpackSearch.hits[0].title,
        compatibleVersions: modpackDetails.versions.length,
        selectedVersion: modpackDetails.versions[0].versionNumber
      },
      content: reports,
      taskFiles: taskFiles.slice(0, 20)
    }, null, 2));
  } finally {
    for (const file of created) await fs.rm(file, { force: true });
    await fs.rm(worldDir, { recursive: true, force: true });
  }
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
