const { registerLevels } = require('./level-config');
const LEVELS: Level[] = registerLevels(require('./levels'), require('./level-pack'));
const { rotateMask, validRole } = require('./catalog');
const LEVEL = LEVELS[0];

type Side = 'N' | 'E' | 'S' | 'W';
type Direction = { name: Side; dr: number; dc: number; bit: number; opp: number };
type Source = { side: Side; row: number; col: number };
type Zone = { name: string; rect: [number, number, number, number] };
type Level = {
  id: number; n: number; shape: string[]; source: Source; sources?: Source[];
  blocks: [number, number, string][]; pre: number; walkOrder: string; breadth?: boolean;
  bonusRow?: number; zones?: Zone[]; challengeType: string;
  materialQueue?: number[]; initialPipes?: (Pipe & { row: number; col: number })[];
  timeLimitSeconds?: number;
};
type Terrain = Record<string, string | undefined>;
type Pipe = { mask: number; source: string };
type Layout = { level: Level; terrain: Terrain; pipes: Record<string, Pipe | undefined> };
type Input = Layout & {
  base: number; elapsed: number; discardUsed: number; revives: number; assisted: boolean;
  penalty: number; itemCross: number; skillUsed: boolean; stashCycle: boolean; queue: number[];
};
type Save = { rewards?: number[]; bag?: (string | null)[]; failStreak?: number };
type Simulation = { visited: Set<string>; depth: Record<string, number>; bonusConnected: boolean };

const DIRS: Direction[] = [
  { name:'N',dr:-1,dc:0,bit:1,opp:4 }, { name:'E',dr:0,dc:1,bit:2,opp:8 },
  { name:'S',dr:1,dc:0,bit:4,opp:1 }, { name:'W',dr:0,dc:-1,bit:8,opp:2 },
];
const MASKS = [10,5,15,14,11,7,13,9,12,3,6];
const BASIC_MASKS = [10,5,9,12,3,6];
const NAMES = {10:'横渠',5:'竖渠',15:'十字渠',14:'T 型渠（缺北）',11:'T 型渠（缺南）',
  7:'T 型渠（缺西）',13:'T 型渠（缺东）',9:'左上弯渠',12:'左下弯渠',3:'右上弯渠',6:'右下弯渠'};
const key = (r:number,c:number) => r+','+c;
const pos = (cell:string):[number,number] => {
  const [r,c]=cell.split(',');return [Number(r),Number(c)];
};
const sourceEntries = (level:Level) => level.sources || [level.source];
const sourceBit = (side:Side) => DIRS['NESW'.indexOf(side)].bit;
const inside = (level:Level,r:number,c:number) => r>=0&&c>=0&&r<level.n&&c<level.n;
const blocked = (terrain?:string) => !!terrain&&terrain!=='dry';
const countsAsLand = (terrain?:string) => !blocked(terrain)||terrain==='rock'||terrain==='spring';
const landCount = (level:Level,terrain:Terrain) => level.n**2-Object.values(terrain).filter(t=>!countsAsLand(t)).length;
const clamp = (value:number,low:number,high:number) => Math.min(high,Math.max(low,value));
const canPlace = (round:Layout,k:string) => inside(round.level,...pos(k))&&!blocked(round.terrain[k])&&!round.pipes[k];
const selfPipe = (pipe?:Pipe) => !!pipe&&pipe.source!=='pre';

function rng(seed:number) {
  return () => { seed=(seed*1664525+1013904223)>>>0; return seed/4294967296; };
}
function levelTerrain(level:Level,assisted=false):Terrain {
  const terrain:Terrain = {};
  level.shape.forEach((row,r)=>Array.from(row).forEach((tile,c)=>{if(tile==='.')terrain[key(r,c)]='void';}));
  let rocks=0;
  for(const [r,c,t] of level.blocks){
    if(assisted&&t==='rock'&&rocks++%2===0)continue;
    terrain[key(r,c)]=t;
  }
  return terrain;
}

// V36's original queue construction. BFS is used where the authored level
// asks for branching; the other boards use their own ordered depth-first walk.
function solution(level:Level,terrain:Terrain) {
  const nodes=new Map<string,number>(),order:string[]=[];
  const valid=(r:number,c:number)=>inside(level,r,c)&&!blocked(terrain[key(r,c)])&&!nodes.has(key(r,c));
  const walk=Array.from(level.walkOrder||'ESWN',name=>DIRS['NESW'.indexOf(name)]);
  function visit(r:number,c:number,incoming:number){
    if(!valid(r,c))return;
    const k=key(r,c);nodes.set(k,incoming);order.push(k);
    for(const d of walk){
      const nr=r+d.dr,nc=c+d.dc;if(!valid(nr,nc))continue;
      nodes.set(k,(nodes.get(k)??0)|d.bit);visit(nr,nc,d.opp);
    }
  }
  if(level.breadth){
    const q:[number,number][]=[];
    function add(r:number,c:number,bit:number){
      if(!valid(r,c))return false;
      const k=key(r,c);nodes.set(k,bit);order.push(k);q.push([r,c]);return true;
    }
    for(const src of sourceEntries(level))add(src.row,src.col,sourceBit(src.side));
    for(let i=0;i<q.length;i++){
      const [r,c]=q[i],k=key(r,c);
      for(const d of DIRS)if(add(r+d.dr,c+d.dc,d.opp))nodes.set(k,(nodes.get(k)??0)|d.bit);
    }
    const branch=order.find(k=>[7,11,13,14].includes(nodes.get(k)??0));
    if(branch)nodes.set(branch,15);
  }else for(const src of sourceEntries(level))visit(src.row,src.col,sourceBit(src.side));
  for(const [k,t] of Object.entries(terrain)){
    if(t!=='spring')continue;
    const [r,c]=pos(k);for(const d of DIRS)visit(r+d.dr,c+d.dc,d.opp);
  }
  if(level.bonusRow!=null){
    const k=key(level.bonusRow,level.n-1);
    if(nodes.has(k))nodes.set(k,(nodes.get(k)??0)|2);
  }
  for(const k of order){
    const mask=nodes.get(k)??0;
    if(mask&(mask-1))continue;
    const [r,c]=pos(k),choices=DIRS.filter(d=>!(mask&d.bit));
    const d=choices.find(d=>!inside(level,r+d.dr,c+d.dc))||choices[0];
    nodes.set(k,mask|d.bit);
  }
  const rockExtras:{k:string;mask:number}[]=[];
  for(const [k,t] of Object.entries(terrain)){
    if(t!=='rock')continue;
    const [r,c]=pos(k);
    for(const d of DIRS){
      const n=key(r+d.dr,c+d.dc);if(!nodes.has(n))continue;
      nodes.set(n,(nodes.get(n)??0)|d.opp);
      const other=DIRS.find(x=>x.bit!==d.bit)!;
      rockExtras.push({k,mask:d.bit|other.bit});break;
    }
  }
  return {nodes,order,rockExtras};
}

function freshRound(now:number,index=0,saved:Save={},role=0){
  const level=LEVELS[index],bag=saved.bag?[...saved.bag]:[null,null,null,null];
  const assisted=index>=5&&(saved.failStreak||0)>=3;
  const terrain=levelTerrain(level,assisted),sol=level.materialQueue?null:solution(level,terrain);
  const pipes:Record<string,Pipe>={};
  if(sol){
    for(const cell of sol.order.slice(0,level.pre))pipes[cell]={mask:sol.nodes.get(cell)!,source:'pre'};
  }else{
    for(const {row,col,mask,source} of level.initialPipes!)pipes[key(row,col)]={mask,source};
  }
  const route=sol?sol.order.slice(level.pre):[];
  const queue=sol?route.map(cell=>sol.nodes.get(cell)!):[...level.materialQueue!];
  const [firstKey,target]=route;
  let wrenchLesson=null,roleLesson=null;
  if(sol&&!saved.rewards?.includes(level.id)&&firstKey&&target){
    if(level.id===5&&bag.includes('rotate')&&queue[0]===10&&queue[1]===10&&rotateMask(5)===10){
      queue[1]=5;wrenchLesson={phase:'first',firstKey,target,wrong:5,expected:10};
    }
    if(level.id===10){
      const [ar,ac]=pos(firstKey);
      const pre=sol.order.slice(0,level.pre).map(pos);
      const options=route.slice(1).filter(k=>{
        const [r,c]=pos(k);return pre.every(([pr,pc])=>Math.abs(r-pr)+Math.abs(c-pc)>1);
      });
      const wrong=options.find(k=>{const [r,c]=pos(k);return Math.abs(r-ar)+Math.abs(c-ac)===1;})||options[0];
      if(wrong)roleLesson={id:'real',phase:'place',wrong,target:firstKey,mask:queue[0]};
    }
    if(level.id===12&&queue[0]!==queue[1]){
      const [needed,later]=queue;[queue[0],queue[1]]=[later,needed];
      roleLesson={id:'market',phase:'stash',firstKey,secondKey:target,needed,later};
    }
  }
  if(sol){
    queue.push(...sol.rockExtras.map(ex=>ex.mask));
    const pool=index===0?BASIC_MASKS:MASKS,random=rng(1703+index);
    for(let i=0;i<120;i++)queue.push(pool[Math.floor(random()*pool.length)]);
  }
  const total=landCount(level,terrain),base=level.timeLimitSeconds??Math.round(55+total*2+(index===0?15:index===1?10:0));
  return {
    level,index,role:validRole(level,role),terrain,queue,pipes,total,base,remaining:base,elapsed:0,bag,
    wrenchLesson,roleLesson,assisted,revives:0,reviveAdded:0,repair:null,awaitingRevive:false,
    tutorialRoute:index===0?route:[],tutorialStep:index===0?0:2,undoHintShown:false,v35FlowCue:false,
    wet:new Set<string>(),started:false,ended:false,flowing:false,streak:0,discards:2,discardUsed:0,
    itemCross:0,penalty:0,used:{},skillUsed:false,stash:null,stashCycle:false,mode:null,moveFrom:null,
    hint:null,last:null,result:null,flowVisual:null,lastTick:now,
  };
}

function matchedPorts(round:Layout,k:string,mask:number){
  const [r,c]=pos(k);
  return DIRS.filter(d=>{
    if(!(mask&d.bit))return false;
    const nr=r+d.dr,nc=c+d.dc,nk=key(nr,nc);
    return (inside(round.level,nr,nc)&&(round.terrain[nk]==='spring'||
      (!blocked(round.terrain[nk])&&!!((round.pipes[nk]?.mask??0)&d.opp))))||
      sourceEntries(round.level).some(src=>src.row===r&&src.col===c&&src.side===d.name)||
      (d.name==='E'&&round.level.bonusRow===r&&c===round.level.n-1);
  });
}

function simulate(round:Layout):Simulation {
  const visited=new Set<string>(),queue:string[]=[],depth:Record<string,number>={};
  function seed(k:string,d=0){if(!visited.has(k)){visited.add(k);depth[k]=d;queue.push(k);}}
  for(const src of sourceEntries(round.level)){
    const k=key(src.row,src.col);
    if(!blocked(round.terrain[k])&&((round.pipes[k]?.mask??0)&sourceBit(src.side)))seed(k);
  }
  for(const [k,t] of Object.entries(round.terrain))if(t==='spring')seed(k);
  for(let i=0;i<queue.length;i++){
    const k=queue[i],[r,c]=pos(k),ports=round.terrain[k]==='spring'?15:round.pipes[k]?.mask||0;
    for(const d of DIRS){
      const nr=r+d.dr,nc=c+d.dc,nk=key(nr,nc);
      if(!(ports&d.bit)||!inside(round.level,nr,nc)||blocked(round.terrain[nk])||!((round.pipes[nk]?.mask??0)&d.opp))continue;
      seed(nk,depth[k]+1);
    }
  }
  const target=round.level.bonusRow==null?null:key(round.level.bonusRow,round.level.n-1);
  return {visited,depth,bonusConnected:!!target&&visited.has(target)&&!!((round.pipes[target]?.mask??0)&2)};
}

function zoneCoverage(round:Layout,zone:Zone,sim:Simulation){
  const [r0,c0,r1,c1]=zone.rect;
  let total=0,wet=0;
  for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){
    const k=key(r,c);if(!countsAsLand(round.terrain[k]))continue;
    total++;if(sim.visited.has(k))wet++;
  }
  return total?wet/total:0;
}
function challengeMet(round:Input,sim:Simulation){
  const l=round.level;
  switch(l.challengeType){
    case 'allRocks':return l.blocks.filter(b=>b[2]==='rock').every(([r,c])=>sim.visited.has(key(r,c)));
    case 'zones':return !!l.zones?.every(z=>zoneCoverage(round,z,sim)>=.8);
    case 'branch':return [...sim.visited].some(k=>{
      const p=round.pipes[k];if(!p)return false;
      const [r,c]=pos(k);
      return DIRS.filter(d=>{
        if(!(p.mask&d.bit))return false;
        const n=key(r+d.dr,c+d.dc);
        return (sim.visited.has(n)&&(round.terrain[n]==='spring'||!!((round.pipes[n]?.mask??0)&d.opp)))||
          sourceEntries(l).some(src=>src.row===r&&src.col===c&&src.side===d.name);
      }).length>=3;
    });
    case 'noDiscard':return round.discardUsed===0;
    case 'noCross':return round.itemCross===0;
    case 'dryAll':return Object.entries(round.terrain).filter(([,t])=>t==='dry').every(([k])=>sim.visited.has(k));
    case 'bonus':return sim.bonusConnected;
    case 'noSkill':return !round.skillUsed&&!round.stashCycle;
    default:return true;
  }
}

function irrigation(round:Input,now:number){
  const sim=simulate(round),total=landCount(round.level,round.terrain),cnt=sim.visited.size,rate=cnt/total;
  const challenge=round.assisted||challengeMet(round,sim),passed=rate>=.6;
  const three=round.revives===0&&rate>=.9&&round.elapsed<=round.base*.7&&challenge;
  const stars=!passed?0:three?3:rate>=.8?2:1;
  const points=Math.max(0,Math.round(rate*600+Math.max(0,(round.base-round.elapsed)/round.base)*200+
    (round.elapsed<=round.base*.4?120:0)+(sim.bonusConnected?80:0)-round.penalty));
  const maxDepth=Math.max(0,...Object.values(sim.depth)),lead=240;
  const step=clamp(2400/Math.max(1,maxDepth),65,180),harvestAt=lead+maxDepth*step+760,harvestHold=rate>=.8?820:260;
  const incoming:Record<string,number>={};
  for(const k of sim.visited){
    const [r,c]=pos(k),mask=round.pipes[k]?.mask||0;
    incoming[k]=matchedPorts(round,k,mask).reduce((bits,d)=>{
      const prev=key(r+d.dr,c+d.dc);
      const fromSource=sim.depth[k]===0&&sourceEntries(round.level).some(src=>src.row===r&&src.col===c&&src.side===d.name);
      return sim.depth[prev]===sim.depth[k]-1||fromSource?bits|d.bit:bits;
    },0);
  }
  return {result:{sim,cnt,total,rate,challenge,passed,stars,points,revives:round.revives,
    assisted:round.assisted,bonusConnected:sim.bonusConnected},
    visual:{lead,step,fill:Math.min(160,step+45),harvestAt,harvestHold,
      duration:harvestAt+harvestHold,elapsed:0,incoming,celebrated:false,start:now}};
}

function suggestPlacement(round:Input){
  const mask=round.queue[0];if(!mask)return null;
  const before=simulate(round).visited.size;
  let target=null,bestScore=-Infinity;
  for(let r=0;r<round.level.n;r++)for(let c=0;c<round.level.n;c++){
    const k=key(r,c);if(!canPlace(round,k))continue;
    const next=simulate({...round,pipes:{...round.pipes,[k]:{mask,source:'hand'}}});
    if(!next.visited.has(k)||next.visited.size<=before)continue;
    const exits=DIRS.filter(d=>(mask&d.bit)&&canPlace(round,key(r+d.dr,c+d.dc))).length;
    const score=(next.visited.size-before)*100+exits*5;
    if(score>bestScore){target=k;bestScore=score;}
  }
  return target;
}

function frontier(round:Input,sim:Simulation){
  const cells=new Set<string>(),playable=new Set<string>();
  for(const k of sim.visited){
    const [r,c]=pos(k),ports=round.terrain[k]==='spring'?15:round.pipes[k]?.mask||0;
    for(const d of DIRS){
      const n=key(r+d.dr,c+d.dc);if(!(ports&d.bit)||!canPlace(round,n))continue;
      cells.add(n);if(round.queue[0]&d.opp)playable.add(n);
    }
  }
  return {cells,playable};
}
function repairCandidate(round:Input,k:string,mask:number,baseline=simulate(round),oldFront=frontier(round,baseline)){
  const p=round.pipes[k];if(!p||!selfPipe(p)||!MASKS.includes(mask)||p.mask===mask)return null;
  const proposed={...round,pipes:{...round.pipes,[k]:{...p,mask}}};
  const next=simulate(proposed),front=frontier(proposed,next);
  const gain=next.visited.size-baseline.visited.size,added=[...front.cells].filter(n=>!oldFront.cells.has(n)).length;
  const open=front.cells.size-oldFront.cells.size,fit=front.playable.size-oldFront.playable.size;
  const bonus=Number(next.bonusConnected)-Number(baseline.bonusConnected),lost=[...baseline.visited].filter(n=>!next.visited.has(n)).length;
  return {k,mask,gain,added,fit,bonus,lost,score:gain*100+open*15+fit*7+added*3+bonus*12-lost*30};
}
function findRepairHints(round:Input){
  const baseline=simulate(round),front=frontier(round,baseline),best=[];
  for(const [k,p] of Object.entries(round.pipes)){
    if(!selfPipe(p))continue;
    let winner=null;
    for(const mask of MASKS){
      const x=repairCandidate(round,k,mask,baseline,front);
      if(x&&!x.lost&&(x.gain>0||x.added>0||x.fit>0||x.bonus>0)&&x.score>0&&(!winner||x.score>winner.score))winner=x;
    }
    if(winner)best.push(winner);
  }
  return best.sort((a,b)=>b.score-a.score||a.k.localeCompare(b.k)).slice(0,3);
}

module.exports={LEVEL,LEVELS,DIRS,MASKS,NAMES,key,pos,rng,sourceEntries,inside,clamp,blocked,countsAsLand,landCount,canPlace,selfPipe,
  levelTerrain,freshRound,matchedPorts,simulate,irrigation,suggestPlacement,repairCandidate,findRepairHints,solution};
