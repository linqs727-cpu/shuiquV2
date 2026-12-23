const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { LEVEL, freshRound, irrigation } = require('../game/shared/rules');
const root = path.resolve(__dirname, '..');
const bundle = path.join(root, 'V36交付审查输入','水渠大作战_V36_Codex交付包');
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const golden = read(path.join(bundle,'levels','V36_golden_baseline_01_20.json')).levels[0].standard;
const original = read(path.join(bundle,'levels','V36_levels_01_20.json'))[0];
assert.deepEqual(LEVEL,original);
const r = freshRound(0);
assert.deepEqual([r.base,r.total,r.pipes,r.queue,r.terrain],
  [golden.base,golden.total,golden.initialPipes,golden.initialQueue,golden.terrain]);
assert.equal(irrigation(r,0).result.rate,0);
for (const [i, cell] of r.tutorialRoute.entries()){
  r.pipes[cell]={mask:r.queue.shift(),source:'hand'};
  const result=irrigation(r,0).result;
  assert.equal(result.cnt,i+1);
  assert.deepEqual(result.stars,i<7?0:i<9?1:i<10?2:3);
}
assert.deepEqual(irrigation(r,0).result.sim.depth,golden.idealLayout.depth);
r.elapsed=r.base*.7;
assert.equal(irrigation(r,0).result.stars,3);
r.elapsed+=.001;
assert.equal(irrigation(r,0).result.stars,2);
r.elapsed=0;
r.discardUsed=1;
assert.equal(irrigation(r,0).result.stars,2);
delete r.pipes[r.tutorialRoute[0]];
assert.equal(irrigation(r,0).result.cnt,0);
const manifest=read(path.join(root,'阶段一资源清单.json'));
for(const asset of manifest){
  const data=fs.readFileSync(path.join(root,'game',asset.file));
  assert.equal(createHash('sha256').update(data).digest('hex'),asset.sha256,asset.file);
}
console.log('PASS source configuration; full 132-piece first-level queue; BFS; scores, challenge and time boundaries; '+manifest.length+' asset hashes.');
