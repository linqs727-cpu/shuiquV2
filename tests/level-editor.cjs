const assert = require('node:assert/strict');
const vm = require('node:vm');
const { sourceBundle } = require('../tools/level-editor/bundle.cjs');
const { makeServer } = require('../tools/level-editor/server.cjs');
const { candidateEntries, writeZip } = require('../tools/level-editor/zip.cjs');
const candidates = require('../tools/level-development/levels_21_50.json');
const proofs = require('../tools/level-development/level_proofs.json');
const baseline = require('../docs/levels/baseline.json');

async function main() {
  const bundle = vm.runInThisContext(sourceBundle());
  const load = bundle.scope();
  const model = load('tools/level-editor/model.js');
  const engine = load('tools/level-editor/engine.js');
  const rules = load('game/shared/rules.js');
  const crypto = require('node:crypto');
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(rules.LEVELS.slice(0, 20))).digest('hex'), baseline.levelsSha256);
  const imported = model.readImport(JSON.parse(JSON.stringify(candidates)));
  const prior = model.resolveImport(new Map(), imported, () => assert.fail('unexpected duplicate'));
  assert.equal(prior.size, 30);
  assert.deepEqual([...prior.values()].map(model.full).map(wrap => model.readImport(wrap)[0].base), candidates);
  assert.deepEqual([...prior.values()].map(entry => model.baseCandidate(entry).base), candidates);
  assert.equal(model.resolveImport(prior, imported, () => null), null);
  assert.throws(() => model.resolveImport(prior, imported, () => ({ mode: 'copy', id: 30 })), /未占用/);
  const duplicate = model.resolveImport(prior, [imported[0]], () => ({ mode: 'copy', id: 51 }));
  assert.equal(duplicate.get(21).base.levelRevision, 1);
  assert.equal(duplicate.get(51).base.id, 51);
  const revised = model.revise({ base: { ...imported[0].base, name: '修订' }, extension: null }, imported[0]);
  const replaced = model.resolveImport(prior, [revised], () => ({ mode: 'replace' }));
  assert.equal(replaced.get(21).base.levelRevision, 2);
  assert.equal(prior.get(21).base.levelRevision, 1);
  assert.throws(() => model.readImport([candidates[0], { ...candidates[1], source: { row: 20 } }]));

  const blank = model.newBase(51, 3);
  assert.throws(() => model.validate(model.record(blank)));
  assert.equal(model.fill(blank, 0, 0).length, 9);
  const block = model.rectangle([1, 1], [0, 2]);
  assert.equal(block.length, 4);
  for (const [r, c] of block) model.paint(blank, r, c, 'field');
  model.paint(blank, 0, 0, 'dry');
  model.paint(blank, 1, 2, 'spring');
  assert.equal(model.terrainAt(blank, 1, 2), 'spring');
  assert.equal(model.fill(blank, 0, 0).length, 1);
  assert.equal(model.validate(model.record(blank)).base.id, 51);
  for (const proof of proofs) {
    const cfg = prior.get(proof.id).base;
    const result = engine.replay(bundle.scope(), cfg, proof.actions);
    assert.equal(result.stars, 3);
    assert.equal(result.total, proof.result.total);
    assert.equal(result.cnt, proof.result.wet);
  }
  const test = engine.createTrial(bundle.scope(), revised.base);
  assert.equal(test.state.round.level.name, '修订');
  const action = proofs[0].actions[0];
  const key = rules.key(action.row, action.col);
  test.dispatch('cell', { cell: key });
  test.tick(500);
  test.dispatch('cell', { cell: key });
  assert.equal(test.state.round.queue[0], action.mask);
  assert.equal(test.state.round.elapsed, .5);
  test.dispatch('discard');
  assert.equal(test.state.round.discards, 1);
  assert.equal(test.state.round.discardUsed, 1);
  const invalid = model.clone(proofs[0].actions);
  invalid[0].mask = 5;
  assert.throws(() => engine.replay(bundle.scope(), candidates[0], invalid), /mask/);
  assert.deepEqual(load('game/shared/rules.js').LEVELS.slice(20), candidates);
  assert.deepEqual(require('../game/shared/rules').LEVELS.slice(20), candidates);

  const server = makeServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const root = 'http://127.0.0.1:' + server.address().port;
    const [page, core, seed, escape] = await Promise.all([
      fetch(root), fetch(root + '/core.js'), fetch(root + '/seed-levels.json'), fetch(root + '/game/app.js'),
    ]);
    assert.match(await page.text(), /关卡工作室 · V3/);
    assert.match(await core.text(), /window.canalModules/);
    assert.deepEqual(await seed.json(), candidates);
    assert.equal(escape.status, 404);
    const bad = await fetch(root + '/read-candidate-zip', { method: 'POST', body: new Uint8Array([1, 2]) });
    assert.equal(bad.status, 400);
    const zip = writeZip({
      'levels/level_21.json': candidates[0], 'index.json': { id: 21, revision: 1 },
      'extensions/level_21.extension.json': model.emptyExtension(candidates[0]),
    });
    const batch = await fetch(root + '/read-candidate-zip', { method: 'POST', body: zip });
    assert.deepEqual(model.readImport(await batch.json())[0].base, candidates[0]);
    const noReview = await fetch(root + '/write-candidate-zip', { method: 'POST', body: JSON.stringify({
      entry: model.record(candidates[0]),
    }) });
    assert.equal(noReview.status, 400);
    const fixture = { ...candidates[0], status: 'reviewed' };
    const entry = model.record(fixture);
    const hash = crypto.createHash('sha256').update(model.signature(entry)).digest('hex');
    const ruleVersion = bundle.ruleVersion;
    // A synthetic review exercises the gate only and is never saved or exported into the campaign.
    const review = { hash, ruleVersion, name: 'Test fixture', note: 'Synthetic review', at: new Date(0).toISOString() };
    const proof = { hash, ruleVersion, result: { actions: proofs[0].actions } };
    const zipped = await fetch(root + '/write-candidate-zip', { method: 'POST', body: JSON.stringify({
      entry, proof, review,
    }) });
    assert.deepEqual(candidateEntries(Buffer.from(await zipped.arrayBuffer())), [fixture]);
    const fixture22 = { ...candidates[1], status: 'reviewed' };
    const entry22 = model.record(fixture22);
    const hash22 = crypto.createHash('sha256').update(model.signature(entry22)).digest('hex');
    const multi = await fetch(root + '/write-candidate-zip', { method: 'POST', body: JSON.stringify({
      candidates: [{ entry, proof, review }, { entry: entry22,
        proof: { ...proof, hash: hash22, result: { actions: proofs[1].actions } },
        review: { ...review, hash: hash22 } }],
    }) });
    assert.deepEqual(candidateEntries(Buffer.from(await multi.arrayBuffer())), [fixture, fixture22]);
  } finally {
    server.close();
  }
  console.log('PASS editor input/output, conflict handling, drawing model, native trial and 30 proofs, storage/runtime isolation, local server');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
