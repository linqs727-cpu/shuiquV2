const assert = require('node:assert/strict');
const vm = require('node:vm');
const { sourceBundle } = require('../tools/level-editor/bundle.cjs');
const candidates = require('../tools/level-development/levels_21_50.json');
const proofs = require('../tools/level-development/level_proofs.json');

const bundle = vm.runInThisContext(sourceBundle());
const load = bundle.scope();
const model = load('tools/level-editor/model.js');
const engine = load('tools/level-editor/engine.js');
const gen = load('tools/level-editor/generator.js');
const story = load('tools/level-editor/story.js');
const map = load('tools/level-editor/map-design.js');
const { TEMPLATES, canonical } = gen;

const parameters = { id: 51, n: 6, seed: 20261223, difficulty: 2, time: 0, challenge: 'auto',
  preCount: 2, obstacleCount: 0, roles: ['ten'] };
const make = (template, i, options) => gen.generate(bundle.scope, {
  ...parameters, template, id: 51 + i, seed: parameters.seed + i, ...options,
});
for (const [i, template] of Object.keys(TEMPLATES).entries()) {
  const a = make(template, i);
  assert.equal(a.proof.stars, 3);
  assert.deepEqual(a, make(template, i));
  assert.deepEqual(engine.replay(bundle.scope(), a.entry.base, a.proof.actions), a.proof);
}
assert.notDeepEqual(make('stair', 0), make('stair', 0, { seed: 14 }));
assert.throws(() => make('wings', 1, { time: 1 }), /倒计时|三星/);
assert.throws(() => make('wings', 1, { n: 9 }), /越界/);
const points = [[0, 1], [1, 1], [1, 2], [2, 2]];
const edges = [[[0, 1], [1, 1]]];
const transform = ([r, c]) => [c + 3, 8 - r];
assert.equal(canonical(points, edges), canonical(points.map(transform), edges.map(edge => edge.map(transform))));
assert.notEqual(canonical(points), canonical([[0, 0], [0, 1], [0, 2], [0, 3]]));

const edit = model.record(model.clone(candidates[0]));
edit.base.challengeType = 'zones';
edit.base.zones = [{ name: '上田', rect: [0, 0, 1, 1] }];
edit.extension = model.emptyExtension(edit.base);
edit.extension.zones = [{ id: 'one', name: '上田', color: '#225544', target: 80, cells: ['0,0', '0,1', '1,0', '1,1'] }];
assert.equal(model.validate(edit), edit);
assert.equal(model.equivalentZones(edit.base, edit.extension), true);
assert.deepEqual(model.baseCandidate(edit).base.zones, edit.base.zones);
edit.extension.dialogues = story.generateStory(edit.base, edit.extension);
assert.throws(() => model.baseCandidate(edit), /需要确认/);
assert.deepEqual(model.baseCandidate(edit, true).exclusions, ['剧情和教学配置']);
edit.extension.zones[0].target = 85;
edit.extension.zones[0].cells.pop();
edit.extension.requiresExtendedZoneScoring = true;
delete edit.base.zones;
assert.equal(model.validate(edit), edit);
assert.throws(() => model.baseCandidate(edit, true), /不等价/);
const played = engine.createTrial(bundle.scope(), { ...edit.base, challengeType: 'none' });
for (const { row, col } of proofs[0].actions.slice(0, -1)) played.dispatch('cell', { cell: row + ',' + col });
played.dispatch('flow');
assert.equal(story.coverage(played.state.round, edit.extension)[0].percent, 100);
const broken = model.clone(edit);
broken.extension.zones.push({ ...broken.extension.zones[0], id: 'two' });
assert.throws(() => model.validate(broken), /重叠/);
broken.extension.zones[1].cells = ['7,7'];
assert.throws(() => model.validate(broken), /越界/);
broken.extension.levelRevision++;
assert.throws(() => model.validate(broken), /修订/);
assert.deepEqual(model.readImport(model.full(edit))[0], edit);

const authored = model.record(model.clone(candidates[0]));
const transformed = model.clone(authored);
map.transform(transformed, 'rotate');
assert.deepEqual(transformed.base.source, { side: 'N', row: 0, col: 4 });
for (let count = 0; count < 3; count++) map.transform(transformed, 'rotate');
assert.deepEqual(transformed, authored);
map.transform(transformed, 'mirror');
map.transform(transformed, 'mirror');
assert.deepEqual(transformed, authored);
assert.deepEqual(map.line([0, 0], [2, 1]), [[0, 0], [1, 0], [2, 1]]);
const pieces = map.copyArea(authored.base, [0, 0], [1, 1]);
const clipboardTarget = model.newBase(51, 6);
map.pasteArea(clipboardTarget, pieces, 2, 2);
assert.equal(clipboardTarget.shape[2], '..ff..');
assert.equal(clipboardTarget.pre, 2);
assert.throws(() => map.pasteArea(clipboardTarget, pieces, 5, 5), /超出画布/);
delete clipboardTarget.source;
delete clipboardTarget.sourceRow;
assert.equal(map.align(model.record(clipboardTarget)), true);
assert.equal(clipboardTarget.shape[0], 'ff....');
const planning = model.record(model.newBase(51, 3, true));
const made = map.queueFor(bundle.scope, planning);
assert.equal(made.result.stars, 3);
assert.deepEqual(map.queueFor(bundle.scope, planning), made);
const incorrectlyPinned = model.clone(planning);
incorrectlyPinned.base.pre = 1;
incorrectlyPinned.base.initialPipes = [{ row: 0, col: 0, mask: 5, source: 'pre' }];
assert.throws(() => map.queueFor(bundle.scope, incorrectlyPinned), /方向冲突/);

const baseRule = { style: 'bubble', speaker: 'current', text: '测试', maxShows: 2, enabled: true };
const dialogue = [
  { ...baseRule, id: 'count', event: 'placements', threshold: 2 },
  { ...baseRule, id: 'time', event: 'timeLeft', threshold: 10 },
  { ...baseRule, id: 'fake', event: 'itemUsed', threshold: 1 },
  { ...baseRule, id: 'disabled', event: 'enter', threshold: 1, enabled: false },
];
const log = [];
const detect = story.eventTracker(dialogue, (record, detail) => log.push([record.id, detail.count, detail.simulated]));
detect('placements', { count: 1, counter: 1 });
detect('placements', { count: 2, counter: 2 });
detect('placements', { count: 2, counter: 2 });
detect('placements', { count: 4, counter: 4 });
detect('placements', { count: 6, counter: 6 });
detect('timeLeft', { before: 10.1, after: 9.8 });
detect('timeLeft', { before: 9.8, after: 9.1 });
detect('itemUsed', { simulated: true });
detect('enter');
assert.deepEqual(log, [['count', 1, false], ['count', 2, false], ['time', 1, false], ['fake', 1, true]]);
story.eventTracker(dialogue, (record, detail) => log.push([record.id, detail.count]))('placements', { count: 2, counter: 2 });
assert.deepEqual(log.at(-1), ['count', 1]);
console.log('PASS nine deterministic templates, real replay, normalized diversity, V3 projection/gates, events and trigger reset');
