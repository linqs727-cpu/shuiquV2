const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const { buildPreview } = require('../tools/level-development/build-preview.cjs');
const { sourceBundle } = require('../tools/level-editor/bundle.cjs');
const level50 = require('../tools/level-development/level_proofs.json').at(-1);
const draft = path.resolve(__dirname, '../tools/level-development/level_51_draft.json');
const exported = JSON.parse(fs.readFileSync(draft, 'utf8'));
const baseline = require('../docs/levels/baseline.json');

function gameAt(directory, cleared) {
  const rules = require(path.join(directory, 'shared/rules'));
  const { createSession } = require(path.join(directory, 'scenes/session'));
  const { nextIndex } = require(path.join(directory, 'shared/progress'));
  const old = {
    rewards: Array.from({ length: cleared }, (_, i) => i + 1),
    bag: [null, null, null, null], gifted: ['rotate', 'time', 'bomb'], gold: 12,
  };
  let now = 0;
  let saved;
  const host = {
    random: () => .33, now: () => now, wallNow: () => now, reducedMotion: true,
    load: () => structuredClone(old),
    save: (key, value) => { assert.equal(key, 'canal-battle-v36-stage-one'); saved = structuredClone(value); },
  };
  const session = createSession(host);
  const noop = () => {};
  session.attachSound({
    play: noop, unlock: noop, stopChannel: noop, syncAmbience: noop, stopWater: noop,
    startWater: noop, villagers: noop, sprout: noop, applySetting: noop, halt: noop,
  });
  const tap = session.dispatch;
  function ready() {
    assert.equal(session.state.overlay, 'shop');
    tap('shop-continue');
    assert.equal(session.state.overlay, 'prepare');
    tap('prep-start');
  }
  function play(actions) {
    const round = session.state.round;
    for (const [i, step] of actions.entries()) {
      now += step.ms ?? (i ? 1600 : 0);
      session.tick(now);
      if (step.op === 'flow') {
        tap('flow');
        break;
      }
      const cell = step.row + ',' + step.col;
      assert.equal(step.op, 'place');
      assert.equal(round.queue[0], step.mask);
      assert.equal(rules.canPlace(round, cell), true);
      tap('cell', { cell });
      assert.deepEqual(round.pipes[cell], { mask: step.mask, source: 'hand' });
    }
    assert.equal(round.result.committed, true);
    assert.equal(round.result.stars, 3);
    assert.deepEqual([round.discardUsed, round.skillUsed, round.revives, round.used], [0, false, 0, {}]);
    return round.result;
  }
  tap('continue');
  ready();
  return { state: session.state, rules, play, tap, ready, next: () => nextIndex(session.state.profile), save: () => saved };
}

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const preview50 = buildPreview();
const preview51 = buildPreview({ extraFile: draft });
assert.equal(require(path.join(preview51, 'game.json')).openDataContext, undefined);
assert.equal(require(path.join(preview51, 'service.config.js')).socialEnabled, false);
assert.ok(!fs.existsSync(path.join(preview51, 'open-data')));
const genericRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'canal-editor-import-'));
const batchFile = path.join(genericRoot, 'exported-levels.json');
const nextDraft = { ...exported, id: 52, name: '批量导入样例' };
fs.writeFileSync(batchFile, JSON.stringify([exported, nextDraft]));
const batchPreview = buildPreview({ appendFiles: [batchFile], outputParent: genericRoot });
const { LEVELS: batchLevels } = require(path.join(batchPreview, 'shared/rules.js'));
assert.deepEqual(batchLevels.slice(-2), [exported, nextDraft]);
assert.throws(() => buildPreview({ appendFiles: [draft, draft] }), /关号重复/);
fs.writeFileSync(batchFile, JSON.stringify(nextDraft));
assert.throws(() => buildPreview({ appendFiles: [batchFile] }), /连续追加/);
const app50 = gameAt(preview50, 49);
const app51 = gameAt(preview51, 49);
assert.equal(typeof require(path.join(preview51, 'app.js')).buildGame, 'function');
assert.equal(app50.rules.LEVELS.length, 50);
assert.equal(app51.rules.LEVELS.length, 51);
assert.deepEqual(app51.rules.LEVELS.slice(0, 50), app50.rules.LEVELS);
assert.equal(hash(app51.rules.LEVELS.slice(0, 20)), baseline.levelsSha256);
assert.deepEqual(app51.rules.LEVELS.at(-1), exported);
assert.equal(exported.status, 'draft');
assert.throws(() => buildPreview({ extraFile: require.resolve('../tools/level-development/levels_21_50.json') }), /第 51 关/);
assert.equal(app50.state.round.level.id, 50);
assert.equal(app51.state.round.level.id, 50);
assert.deepEqual(app50.play(level50.actions), app51.play(level50.actions));
app50.tap('next');
assert.equal(app50.state.overlay, 'shop');
assert.equal(app50.state.target, null);
assert.equal(app50.next(), null);
app51.tap('next');
assert.equal(app51.state.target, 50);
app51.ready();
assert.equal(app51.state.round.level.id, 51);
assert.equal(app51.state.round.base, exported.timeLimitSeconds);
assert.deepEqual(app51.state.round.queue, exported.materialQueue);

const bundle = vm.runInThisContext(sourceBundle());
const engine = bundle.scope()('tools/level-editor/engine.js');
const proof = engine.tryProof(bundle.scope, exported);
assert.equal(proof.stars, 3);
const result = app51.play(proof.actions);
assert.equal(result.rate, proof.rate);
assert.equal(app51.save().rewards.length, 51);
assert.equal(app51.save().bestByLevel[51].stars, 3);
app51.tap('next');
assert.equal(app51.state.overlay, 'shop');
assert.equal(app51.state.target, null);
assert.equal(app51.next(), null);

for (const output of [preview50, preview51]) {
  const files = fs.readdirSync(output, { recursive: true }).map(file => file.replaceAll('\\', '/'));
  assert.ok(files.every(file => !/editor|proof|debug|fixtures|project\.private\.config|\.~#0/i.test(file)));
}
assert.deepEqual(require('../game/shared/rules').LEVELS, app50.rules.LEVELS);
const evidence = {
  title: exported.name, id: 51, revision: exported.levelRevision, status: exported.status,
  baseSha256: hash(exported), first50Sha256: hash(app50.rules.LEVELS),
  ruleVersion: bundle.ruleVersion, normal: { stars: result.stars, points: result.points, wet: result.cnt, total: result.total,
    operations: proof.actions.length - 1, seconds: proof.seconds },
  paths: { preview50: '50 → shop', preview51: '50 → 51 → shop' },
  humanApproval: 'pending',
};
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(evidence, null, 2) + '\n');
console.log('PASS editor-exported 51 round trip, independent 50 and 51 builds, first 50 preserved:', evidence.normal);
