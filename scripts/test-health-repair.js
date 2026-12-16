const fs = require('fs/promises');
const path = require('path');
const AdmZip = require('adm-zip');
const { MinecraftService } = require('../src/main/minecraft');
const { ModrinthService } = require('../src/main/modrinth');
const { TaskManager } = require('../src/main/tasks');

const settings = {
  downloadSource: 'auto',
  customMirror: '',
  concurrency: 12,
  maxMemory: 4096,
  minMemory: 1024,
  playerName: 'Steve',
  javaPath: '',
  gameDirectory: ''
};

function fabricJar({ id, name, version = '1.0.0', depends = {} }) {
  const zip = new AdmZip();
  zip.addFile('fabric.mod.json', Buffer.from(JSON.stringify({
    schemaVersion: 1,
    id,
    name,
    version,
    depends
  }, null, 2), 'utf8'));
  return zip.toBuffer();
}

function nestedFabricApiJar() {
  const modules = [
    ['fabric-block-getter-api-v2', 'Fabric Block Getter API'],
    ['fabric-rendering-fluids-v1', 'Fabric Rendering Fluids']
  ];
  const outer = new AdmZip();
  outer.addFile('fabric.mod.json', Buffer.from(JSON.stringify({
    schemaVersion: 1,
    id: 'fabric-api',
    name: 'Fabric API',
    version: '1.0.0-test',
    depends: {}
  }, null, 2), 'utf8'));
  for (const [id, name] of modules) {
    outer.addFile(`META-INF/jars/${id}.jar`, fabricJar({ id, name }));
  }
  return outer.toBuffer();
}

async function main() {
  const root = path.join(process.cwd(), '.dev-data', 'health-repair-test');
  const instanceRoot = path.join(root, 'instances');
  const instanceId = 'Health Repair Test';
  const instanceDir = path.join(instanceRoot, instanceId);
  const modsDir = path.join(instanceDir, 'mods');
  await fs.rm(root, { recursive: true, force: true });
  await fs.mkdir(modsDir, { recursive: true });
  await fs.writeFile(path.join(instanceDir, 'instance.json'), JSON.stringify({
    id: instanceId,
    name: 'Health Repair Test',
    mcVersion: '1.20.1',
    loader: 'fabric',
    profileId: 'fabric-health-repair-test',
    createdAt: new Date().toISOString()
  }, null, 2));
  await fs.writeFile(path.join(modsDir, 'sodium-test.jar'), fabricJar({
    id: 'sodium',
    name: 'Sodium Test',
    depends: {
      minecraft: '*',
      'fabric-block-getter-api-v2': '*',
      'fabric-rendering-fluids-v1': '>=1.0.0'
    }
  }));
  await fs.writeFile(path.join(modsDir, 'mystery-user.jar'), fabricJar({
    id: 'mystery-user',
    name: 'Mystery User',
    depends: {
      minecraft: '*',
      mysterylib: '>=2.0.0'
    }
  }));
  await fs.writeFile(path.join(modsDir, 'duplicate-old.jar'), fabricJar({
    id: 'duplicate-lib',
    name: 'Duplicate Lib Old',
    version: '1.0.0'
  }));
  await fs.writeFile(path.join(modsDir, 'duplicate-new.jar'), fabricJar({
    id: 'duplicate-lib',
    name: 'Duplicate Lib New',
    version: '2.0.0'
  }));
  const now = new Date();
  const oldTime = new Date(now.getTime() - 60000);
  await fs.utimes(path.join(modsDir, 'duplicate-old.jar'), oldTime, oldTime);
  await fs.utimes(path.join(modsDir, 'duplicate-new.jar'), now, now);
  await fs.writeFile(path.join(modsDir, 'broken.jar'), 'this is not a zip archive');

  const tasks = new TaskManager(() => {});
  const minecraft = new MinecraftService({
    root,
    instanceRoot,
    getSettings: () => settings,
    tasks,
    send: () => {}
  });
  await minecraft.initialize();
  const modrinth = new ModrinthService({ minecraft, tasks });

  const before = await minecraft.inspectInstanceHealth(instanceId);
  if (before.mods.corruptFiles?.length !== 1) throw new Error('体检没有列出损坏模组');
  if (before.mods.duplicateIds?.length !== 1 || before.mods.duplicateIds[0].recommended !== 'duplicate-new.jar') {
    throw new Error('重复模组没有选择较新的保留版本');
  }
  const missingBefore = new Set(before.mods.missingDependencies.map((item) => item.modId));
  for (const required of ['fabric-block-getter-api-v2', 'fabric-rendering-fluids-v1', 'mysterylib']) {
    if (!missingBefore.has(required)) throw new Error('体检没有识别缺失前置：' + required);
  }

  modrinth.request = async (endpoint) => {
    if (endpoint === '/project/fabric-api') {
      return {
        id: 'P7dR8mSH',
        slug: 'fabric-api',
        title: 'Fabric API',
        project_type: 'mod'
      };
    }
    const error = new Error('HTTP 404');
    error.status = 404;
    throw error;
  };
  modrinth.searchMods = async () => ({ hits: [] });
  modrinth.getCompatibleModVersion = async (projectId) => {
    if (projectId !== 'P7dR8mSH') throw new Error('没有兼容版本');
    return { id: 'fabric-api-version', game_versions: ['1.20.1'], loaders: ['fabric'] };
  };
  const installCalls = [];
  modrinth.installMod = async ({ instanceId: targetId, projectId }) => {
    installCalls.push({ targetId, projectId });
    const fileName = 'fabric-api-1.0.0-test.jar';
    await fs.writeFile(path.join(modsDir, fileName), nestedFabricApiJar());
    return {
      installed: [{
        name: 'Fabric API',
        fileName,
        projectId,
        versionId: 'fabric-api-version',
        versionNumber: '1.0.0-test',
        alreadyInstalled: false
      }]
    };
  };

  const result = await modrinth.repairInstanceHealth(instanceId);
  if (!installCalls.some((call) => call.projectId === 'P7dR8mSH')) {
    throw new Error('Fabric 模块缺失没有映射并安装 Fabric API');
  }
  if (result.installed.length !== 1 || result.installed[0].fileName !== 'fabric-api-1.0.0-test.jar') {
    throw new Error('修复结果没有记录已安装的前置');
  }
  if (result.quarantined.length !== 2) throw new Error('损坏模组或重复副本没有全部隔离');
  const reasons = new Set(result.quarantined.map((item) => item.reason));
  if (!reasons.has('corrupt') || !reasons.has('duplicate')) throw new Error('隔离原因记录不完整');
  if (result.unresolved.length !== 1 || result.unresolved[0].modId !== 'mysterylib') {
    throw new Error('无法自动匹配的依赖没有被安全保留为未解决项');
  }
  if (result.failed.length !== 0) throw new Error('可解析依赖不应该安装失败');

  const filesAfter = new Set((await fs.readdir(modsDir)).map((name) => name.toLowerCase()));
  if (filesAfter.has('broken.jar') || filesAfter.has('duplicate-old.jar')) {
    throw new Error('异常模组仍留在启用模组目录');
  }
  if (!filesAfter.has('duplicate-new.jar') || !filesAfter.has('fabric-api-1.0.0-test.jar')) {
    throw new Error('保留副本或修复后的前置缺失');
  }
  for (const item of result.quarantined) {
    if (!await fs.stat(item.destination).catch(() => null)) throw new Error('隔离副本不可恢复');
  }
  const missingAfter = new Set(result.after.mods.missingDependencies.map((item) => item.modId));
  if (missingAfter.has('fabric-block-getter-api-v2') || missingAfter.has('fabric-rendering-fluids-v1')) {
    throw new Error('Fabric API 嵌套模块已安装，但修复后仍被误报缺失');
  }
  if (!missingAfter.has('mysterylib')) throw new Error('未解决的依赖没有保留在修复后的体检中');
  if (result.after.mods.corrupt !== 0 || result.after.mods.duplicateIds.length !== 0) {
    throw new Error('修复后的体检仍显示损坏或重复模组');
  }

  console.log(JSON.stringify({
    ok: true,
    before: {
      missing: before.mods.missingDependencies.length,
      corrupt: before.mods.corruptFiles.length,
      duplicateGroups: before.mods.duplicateIds.length
    },
    installed: result.installed.map((item) => item.fileName),
    quarantined: result.quarantined.map((item) => ({ file: item.fileName, reason: item.reason })),
    unresolved: result.unresolved.map((item) => item.modId),
    after: {
      missing: result.after.mods.missingDependencies.length,
      corrupt: result.after.mods.corrupt,
      duplicateGroups: result.after.mods.duplicateIds.length
    }
  }, null, 2));
  await fs.rm(root, { recursive: true, force: true });
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
