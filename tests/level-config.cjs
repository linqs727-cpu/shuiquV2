const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { validateBase, adaptBase, parseBaseJson, createLevelRegistry } = require('../game/shared/level-config');
const legacy = require('../game/shared/levels');
const { LEVELS, freshRound } = require('../game/shared/rules');
const baseline = require('../docs/levels/baseline.json');

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
assert.equal(hash(legacy), baseline.levelsSha256);
assert.deepEqual(legacy.map(hash), baseline.levels.map(level => level.sha256));
assert.ok(legacy.every((level, index) => level === LEVELS[index]), 'legacy loader retains original objects');
for (const { role, replay, failStreak, sha256 } of baseline.rounds) {
  const rounds = legacy.map((level, index) => {
    const r = freshRound(0, index, {
      rewards: replay ? [level.id] : [], bag: ['rotate', 'time', null, null], failStreak,
    }, role);
    return [r.level.id, r.role, r.terrain, r.queue, r.pipes, r.base, r.discards, r.total, r.assisted,
      r.tutorialRoute, r.tutorialStep, r.wrenchLesson, r.roleLesson];
  });
  assert.equal(hash(rounds), sha256, 'legacy round fingerprint');
}

const sample = {
  id: 21, schemaVersion: 1, levelRevision: 4, generatorVersion: 'test', status: 'draft', seed: 12,
  name: '三行田', theme: '田', difficulty: 2, biome: 'garden', n: 3, rows: 3, cols: 3,
  shape: ['fff', 'fff', '.ff'], blocks: [[1, 1, 'rock'], [0, 1, 'dry'], [2, 2, 'spring']],
  source: { row: 0, col: 0, side: 'W' }, sources: [{ row: 0, col: 0, side: 'W' }], sourceRow: 0,
  pre: 1, initialPipes: [{ row: 0, col: 1, mask: 10, source: 'pre' }],
  materialQueue: [10, 12, 3, 15], timeLimitSeconds: 60, discardLimit: 2,
  passRate: .6, threeStarRate: .9, threeStarTimeRatio: .7, challenge: '区域', challengeType: 'zones',
  zones: [{ name: '南田', rect: [2, 0, 2, 2] }], allowedRoles: ['shi', 'ten', 'real', 'market'],
};
assert.deepEqual(parseBaseJson(JSON.stringify(sample)), sample);
assert.deepEqual(parseBaseJson(JSON.stringify([sample])), [sample]);
const second = { ...sample, id: 25, levelRevision: 1 };
const registry = createLevelRegistry([second, sample]);
assert.deepEqual(registry.ids(), [21, 25]);
assert.equal(registry.read(21, 1), undefined);
assert.equal(registry.read(25, 1).id, 25);
assert.equal(registry.read(20), undefined);
const copy = registry.read(21, 4);
copy.materialQueue.shift();
copy.blocks[0][2] = 'high';
copy.initialPipes[0].mask = 5;
copy.sources[0].col = 2;
copy.zones[0].rect[0] = 0;
assert.deepEqual(registry.read(21), sample);
assert.deepEqual(adaptBase(sample), sample);
assert.notEqual(adaptBase(sample).materialQueue, sample.materialQueue);

const failures = [
  [/unknown|未知字段/, l => { l.proof = {}; }],
  [/source.*未知字段/, l => { l.source.x = 1; }],
  [/timeLimitSeconds/, l => { delete l.timeLimitSeconds; }],
  [/schemaVersion/, l => { l.schemaVersion = 2; }],
  [/shape/, l => { l.shape[0] = 'ff'; }],
  [/shape/, l => { l.shape[0] = 'rff'; }],
  [/source/, l => { l.source.col = 4; }],
  [/画布边缘/, l => { l.source = { row: 1, col: 2, side: 'N' }; }],
  [/水源重复/, l => { l.sources.push(l.source); }],
  [/包含主入口/, l => { l.sources[0].side = 'N'; }],
  [/sourceRow/, l => { l.sourceRow = 1; }],
  [/bonusRow.*冲突/, l => { l.bonusRow = 0; l.sources.push({ row: 0, col: 2, side: 'E' }); }],
  [/地形重叠/, l => { l.blocks.push([1, 1, 'dry']); }],
  [/有效田格/, l => { l.blocks.push([2, 0, 'rock']); }],
  [/pre/, l => { l.pre = 2; }],
  [/预铺重叠/, l => { l.pre++; l.initialPipes.push(l.initialPipes[0]); }],
  [/可铺田格/, l => { l.initialPipes[0].col = 2; l.initialPipes[0].row = 2; }],
  [/mask/, l => { l.initialPipes[0].mask = 1; }],
  [/materialQueue\[1\]/, l => { l.materialQueue[1] = '12'; }],
  [/zones.*重叠/, l => { l.zones.push(l.zones[0]); }],
  [/分区边界/, l => { l.zones[0].rect[2] = 3; }],
  [/无参与灌溉/, l => { l.zones[0].rect = [2, 0, 2, 0]; }],
  [/分区挑战/, l => { l.zones = []; }],
  [/奖池挑战/, l => { l.challengeType = 'bonus'; }],
  [/discardLimit/, l => { l.discardLimit = 10; }],
  [/可用角色/, l => { l.recommendedRoles = ['ten']; l.allowedRoles = ['shi']; }],
];
for (const [error, mutate] of failures) {
  const invalid = structuredClone(sample);
  mutate(invalid);
  assert.throws(() => validateBase(invalid), error);
  assert.throws(() => createLevelRegistry([second, invalid]), error);
  assert.deepEqual(registry.read(21), sample);
}
assert.throws(() => parseBaseJson('{'), SyntaxError);
assert.throws(() => parseBaseJson('null'), TypeError);
assert.throws(() => createLevelRegistry([sample, { ...sample, levelRevision: 5 }]), /关号重复/);
assert.throws(() => adaptBase({ ...sample, allowedRoles: ['shi'] }), /全部四个/);
const source = structuredClone(sample);
const isolated = createLevelRegistry([source]);
source.materialQueue[0] = 6;
assert.deepEqual(isolated.read(21), sample);

if (process.argv[2]) {
  const batch = parseBaseJson(fs.readFileSync(process.argv[2], 'utf8'));
  assert.deepEqual(batch.map(level => level.id), Array.from({ length: 30 }, (_, i) => i + 21));
  for (const level of batch) assert.deepEqual(adaptBase(level), level);
  console.log('PASS 30 delivered levels accepted without changing any field');
}
console.log('PASS base v1, errors and isolation, stable ID/revision, 20 levels × 16 legacy round configurations');
