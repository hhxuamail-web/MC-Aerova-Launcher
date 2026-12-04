const path = require('path');
const fs = require('fs');
const { MinecraftService } = require('../src/main/minecraft');
const { TaskManager } = require('../src/main/tasks');

async function main() {
  const settings = {
    downloadSource: 'bmclapi', customMirror: '', concurrency: 16, maxMemory: 4096,
    minMemory: 1024, playerName: 'Steve', javaPath: '', gameDirectory: ''
  };
  const root = path.join(process.cwd(), '.dev-data', 'game');
  const service = new MinecraftService({
    root,
    instanceRoot: path.join(root, 'instances'),
    getSettings: () => settings,
    tasks: new TaskManager(() => {}),
    send: () => {}
  });
  await service.initialize();
  const instances = await service.listInstances();
  if (!instances.length) throw new Error('No test instance');
  const wanted = process.argv[2];
  const instance = wanted ? instances.find((item) => item.loader === wanted) : instances[0];
  if (!instance) throw new Error('Requested test instance not found');
  let output = '';
  const result = await service.launchInstance(instance.id, {
    onLog: (text) => { output += text; }
  });
  await new Promise((resolve) => setTimeout(resolve, 25000));
  const child = service.running.get(instance.id);
  const lines = output.split(/\r?\n/).filter(Boolean);
  console.log(JSON.stringify({
    pid: result.pid,
    stillRunning: Boolean(child),
    exitCode: child?.exitCode ?? null,
    logPath: result.logPath,
    lineCount: lines.length,
    preview: lines.slice(-24)
  }, null, 2));
  if (child) child.kill();
  setTimeout(() => process.exit(0), 1500);
}

main().catch((error) => { console.error(error.stack || error); process.exit(1); });
