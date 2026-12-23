const assert = require('node:assert/strict');
const { createWechat } = require('../game/platform/wechat');
const { createSession } = require('../game/scenes/session');

const realNow = Date.now;
let clock;

function placeSecond(scale, originalClock = false) {
  clock = 1000;
  const wx = {
    createCanvas: () => ({}),
    getStorageSync: () => null,
    setStorageSync: () => {},
  };
  if (scale) wx.getPerformance = () => ({ now: () => clock * scale });
  const host = createWechat(wx);
  if (originalClock) host.now = () => wx.getPerformance().now();
  const session = createSession(host);
  const silent = () => {};
  session.attachSound({
    unlock: silent, play: silent, stopChannel: silent, syncAmbience: silent, startWater: silent,
  });
  session.dispatch('continue');
  session.dispatch('story');
  session.dispatch('lesson');
  const round = session.state.round;
  const [first, second] = round.tutorialRoute;
  session.dispatch('cell', { cell: first });
  clock += 650;
  session.tick(host.now());
  assert.equal(round.remaining, 94, 'The undo tutorial holds the initial timer');
  session.dispatch('lesson');
  session.dispatch('cell', { cell: second });
  clock += 120;
  session.tick(host.now());
  return { host, session, round };
}

try {
  Date.now = () => clock;
  const original = placeSecond(1000, true).round;
  assert.equal(original.flowing, true, 'The old clock reproduces early automatic irrigation');
  assert.equal(original.result.passed, false);
  for (const scale of [1000, 1, null]) {
    const { host, session, round } = placeSecond(scale);
    assert.equal(Object.keys(round.pipes).length, 2);
    assert.equal(round.flowing, false);
    assert.equal(round.result, null);
    assert.ok(Math.abs(round.remaining - 93.88) < 0.000001, '120 ms counts as 0.12 s');
    const before = host.now();
    clock -= 300;
    assert.equal(host.now(), before, 'Clock adjustments backwards cannot reverse animation');
    clock += 80;
    assert.equal(host.now(), before + 80);
    clock += 94000;
    session.tick(host.now());
    assert.equal(round.flowing, true, 'Actual expiry still opens the sluice automatically');
  }
  console.log('PASS old microsecond clock reproduces failure; fixed millisecond clock preserves the board after piece 2 and triggers at expiry.');
} finally {
  Date.now = realNow;
}
