// Lightweight, standalone proof checker for the included no-item/no-skill example only.
// It rejects unsupported actions; it is NOT the full production solver/editor or its release gate.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const l=JSON.parse(fs.readFileSync(new URL('./level_21_draft.example.json',import.meta.url),'utf8'));
const p=JSON.parse(fs.readFileSync(new URL('./level_21_proof.example.json',import.meta.url),'utf8'));
assert.equal(l.id,p.levelId);assert.equal(l.levelRevision,p.levelRevision);assert.equal(p.revives,0);
const n=l.n,dirs=[[-1,0,1,4],[0,1,2,8],[1,0,4,1],[0,-1,8,2]],sideBits={N:1,E:2,S:4,W:8},masks=new Set([10,5,15,14,11,7,13,9,12,3,6]),key=(r,c)=>r+','+c;
assert.equal(l.shape.length,n);assert(l.shape.every(row=>row.length===n&&/^[.f]+$/.test(row)));const valid=(r,c)=>r>=0&&c>=0&&r<n&&c<n&&l.shape[r][c]==='f';
const terrain=new Map(),pipes=new Map(),queue=[...l.materialQueue];assert(queue.every(m=>masks.has(m)));
for(const [r,c,t] of l.blocks){assert(valid(r,c));assert(!terrain.has(key(r,c)));terrain.set(key(r,c),t)}
const blocked=t=>!!t&&t!=='dry',counts=t=>!blocked(t)||t==='rock'||t==='spring';
let total=0;for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(valid(r,c)&&counts(terrain.get(key(r,c))))total++;
assert(total>0);
for(const x of l.initialPipes){const k=key(x.row,x.col);assert(valid(x.row,x.col)&&!blocked(terrain.get(k))&&!pipes.has(k)&&masks.has(x.mask));pipes.set(k,x.mask)}
assert.equal(pipes.size,l.pre);
const sources=l.sources||[l.source];for(const s of sources){assert(valid(s.row,s.col)&&!blocked(terrain.get(key(s.row,s.col))));assert({N:s.row===0,E:s.col===n-1,S:s.row===n-1,W:s.col===0}[s.side])}
let done=false,count=0;
for(const a of p.actions){assert(!done,'flow must be final action');if(a.op==='flow'){done=true;continue}
 assert.equal(a.op,'place','unsupported in this minimal proof checker');const k=key(a.row,a.col);assert(valid(a.row,a.col)&&!blocked(terrain.get(k))&&!pipes.has(k));assert.equal(queue.shift(),a.mask);pipes.set(k,a.mask);count++}
assert(done);
const wet=new Set(),bfs=[];const seed=k=>{if(!wet.has(k)){wet.add(k);bfs.push(k)}};
for(const s of sources){const k=key(s.row,s.col);if((pipes.get(k)||0)&sideBits[s.side])seed(k)}
for(const [k,t] of terrain)if(t==='spring')seed(k);
for(let i=0;i<bfs.length;i++){const k=bfs[i],[r,c]=k.split(',').map(Number),m=terrain.get(k)==='spring'?15:pipes.get(k)||0;
 for(const [dr,dc,bit,opp] of dirs){const rr=r+dr,cc=c+dc,kk=key(rr,cc),v=pipes.get(kk);if(valid(rr,cc)&&(m&bit)&&!blocked(terrain.get(kk))&&(v&opp))seed(kk)}}
assert.equal(l.challengeType,'dryAll','example only supports dryAll challenge');
const challenge=[...terrain].filter(([,t])=>t==='dry').every(([k])=>wet.has(k));
const rate=wet.size/total;const pass=rate>=l.passRate;const elapsed=p.estimatedElapsedSeconds;const stars=!pass?0:rate>=l.threeStarRate&&elapsed<=l.timeLimitSeconds*l.threeStarTimeRatio&&challenge?3:rate>=.8?2:1;
const points=Math.max(0,Math.round(rate*600+Math.max(0,(l.timeLimitSeconds-elapsed)/l.timeLimitSeconds)*200+(elapsed<=l.timeLimitSeconds*.4?120:0)));
assert(pass&&stars===3&&rate===1);console.log(JSON.stringify({levelId:l.id,scope:'sample only; assumed time; not human playtest',total,wet:wet.size,rate,placements:count,remainingQueue:queue.length,challenge,estimatedElapsedSeconds:elapsed,stars,points,firstClearGold:Math.floor(points/150)},null,2));
