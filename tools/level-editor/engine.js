const { adaptBase } = require('../../game/shared/level-config');
const rules = require('../../game/shared/rules');

function createTrial(load, config, options = {}) {
  const native = load('game/shared/rules.js');
  const catalog = load('game/shared/catalog.js');
  const { createSession } = load('game/scenes/session.js');
  const authored = config.id >= 21;
  const level = authored ? adaptBase(config) : native.LEVELS.find(candidate => candidate.id === config.id);
  const index = authored ? native.LEVELS.length : native.LEVELS.indexOf(level);
  const bag = options.bag || [null, null, null, null];
  const storage = {
    rewards: native.LEVELS.slice(0, index).map(candidate => candidate.id),
    gifted: ['rotate', 'time', 'bomb'], bag, lastRole: options.role || 0, introSeen: true,
    failStreak: options.assisted ? 3 : 0, reduceMotion: true,
  };
  if (authored) native.LEVELS.push(level);
  let now = 0;
  const session = createSession({
    load: () => storage, save: () => {},
    now: () => now, wallNow: () => now, random: () => .5, reducedMotion: true,
  });
  const noSound = () => {};
  session.attachSound({
    unlock: noSound, play: noSound, stopChannel: noSound, syncAmbience: noSound,
    stopWater: noSound, startWater: noSound, villagers: noSound, sprout: noSound,
    applySetting: noSound, halt: noSound,
  });
  function start() {
    session.dispatch('continue');
    if (session.state.overlay === 'shop') session.dispatch('shop-continue');
    if (session.state.overlay === 'prepare') session.dispatch('prep-start');
  }
  start();
  return {
    state: session.state, native, catalog,
    dispatch: session.dispatch,
    tick(ms) { now += ms; session.tick(now); },
  };
}

function replay(load, config, actions) {
  const trial = createTrial(load, config);
  const round = trial.state.round;
  if (!Array.isArray(actions) || !actions.length || actions.at(-1).op !== 'flow') {
    throw new Error('证明需要以放水结束');
  }
  let seconds = 0;
  for (const [i, action] of actions.entries()) {
    const { row, col, op, mask, ms = i ? 1600 : 0 } = action;
    if (!Number.isFinite(ms) || ms < 0) throw new Error('第 ' + (i + 1) + ' 步时间无效');
    trial.tick(ms);
    seconds += ms / 1000;
    if (round.ended) throw new Error('放水前倒计时已结束');
    if (op === 'flow' && i === actions.length - 1) {
      trial.dispatch('flow');
      break;
    }
    if (op === 'discard' && round.discards && round.queue[0] === mask) {
      const used = round.discardUsed;
      trial.dispatch('discard');
      if (round.discardUsed === used + 1) continue;
    }
    const cell = rules.key(row, col);
    if (op === 'undo' && round.last?.k === cell && round.pipes[cell]?.mask === mask) {
      trial.dispatch('cell', { cell });
      if (!round.pipes[cell] && round.queue[0] === mask) continue;
    }
    if (op !== 'place' || !Number.isInteger(row) || !Number.isInteger(col) ||
      !rules.canPlace(round, cell) || round.queue[0] !== mask) {
      throw new Error('第 ' + (i + 1) + ' 步坐标、操作或当前 mask 不符');
    }
    trial.dispatch('cell', { cell });
    if (round.pipes[cell]?.mask !== mask) throw new Error('第 ' + (i + 1) + ' 步被玩家规则拒绝');
  }
  if (!round.result?.committed) throw new Error('未完成正式结算');
  const { passed, rate, stars, points, cnt, total, challenge, bonusConnected } = round.result;
  return { passed, rate, stars, points, cnt, total, challenge, bonusConnected, seconds, actions };
}

function tryProof(scope, config, limit = 2200) {
  const trial = createTrial(scope(), config);
  const round = trial.state.round;
  const template = rules.solution(round.level, round.terrain);
  const templateOrder = template.order.filter(cell => !round.pipes[cell]);
  const candidates = [
    templateOrder,
    ...[...Array(4)].map((_, index) => shuffledOrder(templateOrder, index)),
  ];
  let best = null;
  for (const order of candidates) {
    let used = 0;
    const actions = [];
    for (const cell of order) {
      if (template.nodes.get(cell) !== round.queue[used]) break;
      const [row, col] = rules.pos(cell);
      actions.push({ op: 'place', row, col, mask: round.queue[used++] });
    }
    if (actions.length) {
      best = tryReplay(scope, config, [...actions, { op: 'flow' }], best);
      if (best?.stars === 3) return best;
    }
  }
  const cells = [];
  for (let row = 0; row < config.n; row++) {
    for (let col = 0; col < config.n; col++) {
      const cell = rules.key(row, col);
      if (rules.canPlace(round, cell)) cells.push(cell);
    }
  }
  let frontier = [{ pipes: round.pipes, actions: [], priority: 0 }];
  let evaluations = 0;
  for (let i = 0; frontier.length && i < cells.length && i < round.queue.length; i++) {
    const mask = round.queue[i];
    const next = [];
    for (const entry of frontier) {
      for (const cell of cells) {
        if (entry.pipes[cell]) continue;
        const layout = { ...round, pipes: entry.pipes };
        const matches = rules.matchedPorts(layout, cell, mask).length;
        if (!matches) continue;
        if (++evaluations > limit) return best;
        const [row, col] = rules.pos(cell);
        const pipes = { ...entry.pipes, [cell]: { mask, source: 'hand' } };
        const actions = [...entry.actions, { op: 'place', row, col, mask }];
        const state = { ...round, pipes, elapsed: i * 1.6, queue: round.queue.slice(i + 1) };
        if (state.elapsed >= state.base) continue;
        const { result } = rules.irrigation(state, 0);
        if (result.passed && (result.stars > (best?.stars || 0) || result.rate > (best?.rate || 0))) {
          best = tryReplay(scope, config, [...actions, { op: 'flow' }], best);
          if (best?.stars === 3) return best;
        }
        next.push({ pipes, actions, priority: result.stars * 200 + result.cnt * 10 + matches });
      }
    }
    frontier = next.sort((a, b) => b.priority - a.priority).slice(0, 10);
  }
  return best;
}

function shuffledOrder(order, shift) {
  return [...order.slice(shift + 1), ...order.slice(0, shift + 1)];
}

function tryReplay(scope, config, actions, best) {
  try {
    const result = replay(scope(), config, actions);
    if (result.passed && (!best || result.stars > best.stars ||
      (result.stars === best.stars && result.rate > best.rate))) return result;
  } catch (error) {
    if (error.message !== '放水前倒计时已结束') throw error;
  }
  return best;
}

module.exports = { createTrial, replay, tryProof };
