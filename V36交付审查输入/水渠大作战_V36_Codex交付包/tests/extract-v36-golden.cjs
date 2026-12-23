/*
 * V36 exact source-derived pure logic snapshots. No DOM/browser needed.
 * Run from package: node tests/extract-v36-golden.cjs
 * --write updates DEVELOPMENT fixtures, not released levels.
 * "idealLayout" checks BFS on a constructed layout only; not human/full action proof.
 */
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict'),crypto=require('crypto');
const root=path.resolve(__dirname,'..'),file=path.join(root,'reference','V36_Demo.html');
const bytes=fs.readFileSync(file),h=crypto.createHash('sha256').update(bytes).digest('hex');
const lines=bytes.toString('utf8').split(/\r?\n/),l=(a,b)=>lines.slice(a-1,b).join('\n');
const sections=[
 [1027,1032], // LEVELS + masks
 [1367,1373],
 [1376,1377],
 [1380,1387],
 [1399,1399],
 [1406,1425],
 [1447,1455],
 [1470,1490],
 [2224,2224],
 [2388,2401]
];
const context=vm.createContext({});
const src='let P={rewards:[],bag:[]},S={}; const W=260; let bx=59,H=264,by=47,tile=30,boardW=180;\n'+sections.map(([a,b])=>l(a,b)).join('\n')+String.raw`
globalThis.snapshots=LEVELS.map((level,index)=>{
 function variant(assisted,firstClear){
  P={rewards:firstClear?Array.from({length:index},(_,i)=>i+1):Array.from({length:index+1},(_,i)=>i+1),bag:['rotate','time','bomb',null]};
  const terrain=levelTerrain(level,assisted),sol=solution(level,terrain),pipes={};
  for(const k of sol.order.slice(0,level.pre))pipes[k]={mask:sol.nodes.get(k),source:'pre'};
  const first=sol.order.slice(level.pre).map(k=>sol.nodes.get(k));
  const wrenchLesson=prepareWrenchLesson(level,sol,first),roleLesson=prepareRoleLesson(level,sol,first);
  first.push(...sol.rockExtras.map(x=>x.mask));let pool=levelMasks(level),random=rng(1703+index);
  for(let i=0;i<120;i++)first.push(pool[Math.floor(random()*pool.length)]);
  const total=landCount(level,terrain),base=Math.round(55+total*2+(index===0?15:index===1?10:0));
  S={level,terrain,pipes,discardUsed:0,itemCross:0,skillUsed:false,stashCycle:false};
  const preState=simulate(); const preResult={visited:[...preState.visited],depth:preState.depth,bonusConnected:preState.bonusConnected};
  const ideal={...pipes};for(const k of sol.order.slice(level.pre))ideal[k]={mask:sol.nodes.get(k),source:'hand'};
  S.pipes=ideal;const sim=simulate();
  const idealLayout={scope:'layout-only, not gameplay proof; rock remains unless removed',visited:[...sim.visited],depth:sim.depth,rate:sim.visited.size/total,challenge:challengeMet(sim),bonusConnected:sim.bonusConnected};
  layoutGeometry(level,264);const geometry264={W,H,bx,by,tile,boardW};
  return {assisted,firstClear,total,base,terrain,initialPipes:pipes,initialQueue:first,wrenchLesson,roleLesson,geometry264,preResult,idealLayout};
 }
 return {id:level.id,name:level.name,standard:variant(false,true),replay:variant(false,false),...(index>=5?{assisted:variant(true,true)}:{})};
});
globalThis.legacy=LEVELS;
`;
vm.runInContext(src,context,{timeout:10000});
const existing=JSON.parse(fs.readFileSync(path.join(root,'levels','V36_levels_01_20.json'),'utf8'));
assert.deepEqual(JSON.parse(JSON.stringify(context.legacy)),existing);
const result={version:'V36',sourceSha256:h,scope:'Exact original functions + reconstructed startLevel pure initialization. First-clear fixture assumes gifts present, standard non-protection; replay assumes reward already claimed. No runtime action, timer or ad test. Developer only; do not bundle.',sourceLineRanges:sections,levels:JSON.parse(JSON.stringify(context.snapshots))};
const out=path.join(root,'levels','V36_golden_baseline_01_20.json');
if(process.argv.includes('--write'))fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');
else assert.deepEqual(result,JSON.parse(fs.readFileSync(out,'utf8')));
console.log('PASS source-level maps, queue/init snapshots:',result.levels.length,'levels;',h);
