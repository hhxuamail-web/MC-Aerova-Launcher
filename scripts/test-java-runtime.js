const path = require('path');
const { MinecraftService } = require('../src/main/minecraft');
const { TaskManager } = require('../src/main/tasks');
(async () => {
  const settings={downloadSource:'bmclapi',customMirror:'',concurrency:20,maxMemory:4096,minMemory:1024,playerName:'Steve',javaPath:'',gameDirectory:''};
  const root=path.join(process.env.APPDATA,'Aether Launcher','game');
  const tasks=new TaskManager((_c,t)=>{ if(t.status!=='running'||t.progress%5===0) console.log(`[${t.status}] ${t.progress}% ${t.stage} ${t.detail||''}`); });
  const s=new MinecraftService({root,instanceRoot:path.join(root,'instances'),getSettings:()=>settings,tasks,send:()=>{}});
  const inst=(await s.listInstances()).find(i=>i.mcVersion==='1.20.6'&&i.loader==='fabric');
  if(!inst) throw new Error('1.20.6 Fabric instance not found');
  const cmd=await s.buildLaunchCommand(inst);
  console.log(JSON.stringify({java:cmd.java,args:cmd.args.length,main:cmd.args.indexOf('net.fabricmc.loader.impl.launch.knot.KnotClient')},null,2));
  setTimeout(()=>process.exit(0),300);
})().catch(e=>{console.error(e.stack||e);process.exit(1)});
