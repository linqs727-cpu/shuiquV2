const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { buildPreview } = require('../tools/level-development/build-preview.cjs');
const levels = require('../tools/level-development/levels_21_50.json');
const proofs = require('../tools/level-development/level_proofs.json');
const baseline = require('../docs/levels/baseline.json');

const output = buildPreview();
const fromPreview = file => require(path.join(output, file));
const rules = fromPreview('shared/rules.js');
const { createSession } = fromPreview('scenes/session.js');
const { loadProgress, nextIndex } = fromPreview('shared/progress.js');
const { LEVELS, canPlace, freshRound, levelTerrain, countsAsLand, key } = rules;
const STORAGE = 'canal-battle-v36-stage-one';
const cleared = n => Array.from({ length: n }, (_, i) => i + 1);
const noop = () => {};
const legacyHash = createHash('sha256').update(JSON.stringify(LEVELS.slice(0, 20))).digest('hex');
assert.equal(legacyHash, baseline.levelsSha256);
assert.equal(LEVELS.length, 50);
assert.deepEqual(LEVELS.slice(20), levels);
assert.deepEqual(proofs.map(level => level.id), cleared(50).slice(20));
assert.equal(require('../game/shared/rules').LEVELS.length, 20);
assert.deepEqual(require('../game/shared/level-pack'), []);
assert.deepEqual(registerSource(), levels);

function registerSource() {
  const { createRequire, stripTypeScriptTypes } = require('node:module');
  const source = fs.readFileSync(path.resolve(__dirname, '../src/shared/rules.ts'), 'utf8');
  const exports = {};
  const module = { exports };
  const localRequire = createRequire(path.join(output, 'shared', 'rules.js'));
  new Function('module', 'require', stripTypeScriptTypes(source, { mode: 'strip' }))(module, localRequire);
  for (const { id } of levels) {
    assert.deepEqual(module.exports.freshRound(0, id - 1), freshRound(0, id - 1), 'source/runtime parity');
  }
  return module.exports.LEVELS.slice(20);
}

function harness(old) {
  let saved = structuredClone(old);
  let now = 0;
  let adRequests = 0;
  const host = {
    load(key) { assert.equal(key, STORAGE); return structuredClone(saved); },
    save(key, value) { assert.equal(key, STORAGE); saved = structuredClone(value); },
    now: () => now, wallNow: () => 1800000000000 + now, random: () => .33, reducedMotion: true,
    services: { available: () => false, play: () => { adRequests++; throw new Error('unexpected ad'); } },
  };
  const game = createSession(host);
  game.attachSound({
    play: noop, unlock: noop, stopChannel: noop, syncAmbience: noop, stopWater: noop,
    startWater: noop, villagers: noop, sprout: noop, applySetting: noop, halt: noop,
  });
  function enter(id) {
    game.dispatch('levels');
    game.dispatch('level-enter', id - 1);
    startPrepared();
  }
  function startPrepared() {
    if (game.state.overlay === 'shop') game.dispatch('shop-continue');
    if (game.state.overlay === 'prepare') game.dispatch('prep-start');
    if (game.state.overlay === 'lesson') game.dispatch('lesson');
  }
  return {
    state: game.state, enter, startPrepared, dispatch: game.dispatch, host,
    tick(ms) { now += ms; game.tick(now); },
    save: () => saved, adRequests: () => adRequests,
  };
}

function replay(h, proof, assisted) {
  const level = levels.find(level => level.id === proof.id);
  const { round } = h.state;
  assert.equal(round.level.id, proof.id);
  assert.equal(round.assisted, assisted);
  assert.deepEqual(round.queue, level.materialQueue);
  assert.equal(round.base, level.timeLimitSeconds);
  assert.equal(round.discards, 2);
  assert.deepEqual(round.terrain, levelTerrain(level, assisted));
  assert.deepEqual(round.pipes, Object.fromEntries(level.initialPipes.map(p =>
    [p.row + ',' + p.col, { mask: p.mask, source: 'pre' }])));
  assert.equal(proof.seed, level.seed);
  assert.equal(proof.actions.at(-1).op, 'flow');
  let placed = 0;
  for (const action of proof.actions.slice(0, -1)) {
    const { row, col, mask } = action;
    const cell = row + ',' + col;
    assert.equal(action.op, 'place');
    assert.equal(round.queue[0], mask, 'level ' + proof.id + ' step ' + (placed + 1));
    assert.equal(canPlace(round, cell), true, 'level ' + proof.id + ' cell ' + cell);
    h.dispatch('cell', { cell });
    assert.deepEqual(round.pipes[cell], { mask, source: 'hand' });
    placed++;
    h.tick(1600);
  }
  h.tick((proof.result.estimatedSeconds - placed * 1.6) * 1000);
  h.dispatch('flow');
  assert.equal(round.result.committed, true);
  assert.equal(round.result.passed, true);
  assert.equal(round.result.stars, 3);
  assert.equal(round.result.challenge, true);
  assert.equal(round.result.bonusConnected, proof.result.bonus);
  if (!assisted) {
    assert.deepEqual([round.result.cnt, round.result.total], [proof.result.wet, proof.result.total]);
    assert.equal(round.result.challenge, proof.result.challenge);
  }
  assert.equal(round.discardUsed, 0);
  assert.equal(round.revives, 0);
  assert.equal(round.skillUsed, false);
  assert.deepEqual(round.used, {});
  assert.equal(h.adRequests(), 0);
  return {
    coverage: round.result.rate, wet: round.result.cnt, total: round.result.total,
    stars: round.result.stars, points: round.result.points, seconds: round.elapsed, placed,
    bonus: round.result.bonusConnected, zoneRates: (level.zones || []).map(({ rect }) => {
      const [r0, c0, r1, c1] = rect;
      let wet = 0;
      let land = 0;
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const cell = key(r, c);
          if (!countsAsLand(round.terrain[cell])) continue;
          land++;
          if (round.result.sim.visited.has(cell)) wet++;
        }
      }
      return wet / land;
    }),
  };
}

const oldStars = Object.fromEntries(cleared(20).map(id => [id, { stars: 3, score: 900, standard: null }]));
const old = { rewards: cleared(20), bestByLevel: oldStars, gold: 48, bag: [null, null, null, null] };
const campaign = harness(old);
assert.equal(nextIndex(campaign.state.profile), 20);
assert.deepEqual(campaign.state.profile.bestByLevel, oldStars);
assert.deepEqual(campaign.state.profile.rewards, cleared(20));
assert.equal(campaign.state.profile.gold, 48);
campaign.enter(22);
assert.ok(!campaign.state.round, 'locked 22 cannot start');
campaign.enter(21);
const normal = [];
for (const proof of proofs) {
  normal.push({ id: proof.id, ...replay(campaign, proof, false) });
  campaign.dispatch('next');
  if (proof.id < 50) {
    assert.equal(campaign.state.target, proof.id);
    campaign.startPrepared();
    assert.equal(campaign.state.round.level.id, proof.id + 1);
  } else {
    assert.equal(campaign.state.overlay, 'shop');
    assert.equal(campaign.state.round.level.id, 50);
    assert.equal(nextIndex(campaign.state.profile), null);
  }
}
assert.deepEqual(campaign.save().rewards, cleared(50));
assert.deepEqual(Object.fromEntries(cleared(20).map(id => [id, campaign.save().bestByLevel[id]])), oldStars);
const restored = harness(campaign.save());
assert.equal(restored.state.round.level.id, 50);
assert.equal(restored.state.round.result.stars, 3);
assert.deepEqual(restored.state.profile.rewards, cleared(50));
assert.equal(nextIndex(restored.state.profile), null);

const assisted = proofs.map(proof => {
  const h = harness({ ...old, rewards: cleared(proof.id - 1), failStreak: 3 });
  h.enter(proof.id);
  const result = replay(h, proof, true);
  assert.equal(h.state.profile.failStreak, 0);
  assert.equal(h.state.profile.bestByLevel[proof.id].standard, null);
  return { id: proof.id, ...result };
});
const rerun = harness(campaign.save());
rerun.enter(21);
const gold = rerun.state.profile.gold;
replay(rerun, proofs[0], false);
assert.equal(rerun.state.profile.gold, gold, 'no repeated first-clear reward');
rerun.dispatch('retry');
assert.deepEqual(rerun.state.round.queue, levels[0].materialQueue, 'restart creates a fresh fixed queue');
const save20 = loadProgress({ load: () => old });
assert.equal(save20.unlocked, 20);
assert.equal(save20.bestByLevel[20].stars, 3);
const from20 = harness({ ...old, rewards: cleared(19), bestByLevel: {} });
from20.enter(20);
const round20 = from20.state.round;
const layout20 = rules.solution(round20.level, round20.terrain);
for (const cell of layout20.order.slice(round20.level.pre)) {
  from20.dispatch('cell', { cell });
}
from20.dispatch('flow');
assert.equal(round20.result.passed, true);
assert.equal(from20.state.profile.unlocked, 20);
from20.dispatch('next');
assert.equal(from20.state.target, 20);
from20.startPrepared();
assert.equal(from20.state.round.level.id, 21);

assert.equal(fs.existsSync(path.join(output, 'level_proofs.json')), false);
assert.equal(fs.existsSync(path.join(output, 'tools')), false);
assert.equal(fs.existsSync(path.join(output, 'project.private.config.json')), false);
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ normal, assisted }, null, 2) + '\n');
console.log('PASS 30 normal and 30 assisted solution replays, sequential unlock and level 50 ending, saves and repeat rewards.');
