const rules = require('../../game/shared/rules');
const model = require('./model');
const engine = require('./engine');

const VERSION = 'editor-seeded-1';
const TEMPLATES = {
  stair: '错落阶梯', wings: '双翼哑铃', island: '环岛', comb: '梳齿', gorge: '峡谷折廊',
  springs: '双田泉眼', drought: '干裂花田', rocks: '可选清石', bonus: '预铺奖励池',
};
const SCENES = { stair: 'terrace', wings: 'garden', island: 'lake', comb: 'courtyard',
  gorge: 'gorge', springs: 'creek', drought: 'drought', rocks: 'forest', bonus: 'harvest' };

function tileFor(template, n, row, col, width) {
  const middle = Math.floor(n / 2);
  switch (template) {
    case 'stair':
      return col >= Math.max(0, row - width + 1) && col <= Math.min(n - 1, row + width - 1);
    case 'wings':
      return col < width - 1 || col >= n - width + 1 || row === middle;
    case 'island':
      return row < width - 1 || col < width - 1 || row >= n - width + 1 || col >= n - width + 1;
    case 'comb':
      return row === middle || ((col + width) % 2 === 0 && row > 0);
    case 'gorge':
      return (row < 2 && col < n - 1) || (row >= n - 2 && col > 0) ||
        (col === n - 2 && row > 0) || (row === middle && col >= middle);
    case 'springs':
      return row < middle || row > middle;
    case 'drought':
      return row < n - 1 || (col > 0 && col < n - 1);
    case 'rocks':
      return row > 0 || col < middle;
    default:
      return row < width || row === width && col > 0;
  }
}

function challengeFor(template, challenge) {
  if (challenge !== 'auto') return challenge;
  return { drought: 'dryAll', bonus: 'bonus', rocks: 'noCross', comb: 'branch' }[template] || 'noDiscard';
}

function generate(scope, args) {
  const { id, seed, template, n, difficulty, time, biomes, roles, preCount, obstacleCount } = args;
  if (!Object.hasOwn(TEMPLATES, template) || !Number.isInteger(n) || n < 6 || n > 8 ||
    !Number.isInteger(seed) || seed < 0 || seed > 4294967295 ||
    !Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5 ||
    !Number.isInteger(preCount) || preCount < 0 || preCount > 6 ||
    !Number.isInteger(obstacleCount) || obstacleCount < 0 || obstacleCount > 3) {
    throw new Error('模板参数越界');
  }
  const random = rules.rng(seed);
  const base = model.newBase(id, n);
  base.generatorVersion = VERSION;
  base.seed = seed;
  base.name = TEMPLATES[template] + ' ' + id;
  base.theme = TEMPLATES[template];
  base.biome = biomes || SCENES[template];
  base.difficulty = difficulty;
  base.walkOrder = ['ESWN', 'NESW', 'SENW', 'WSEN'][Math.floor(random() * 4)];
  if (roles?.length) base.recommendedRoles = roles;
  const width = 2 + Math.floor(random() * 2);
  const flip = random() < .5;
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const r = flip ? n - row - 1 : row;
      if (tileFor(template, n, r, col, width)) model.paint(base, row, col, 'field');
    }
  }
  const challenge = challengeFor(template, args.challenge);
  const entries = [];
  for (let row = 0; row < n; row++) if (base.shape[row][0] === 'f') entries.push(row);
  const bottom = template === 'springs' ? entries.filter(row => row < n / 2) : entries;
  const sourceRow = bottom[Math.floor(random() * bottom.length)];
  base.source = { side: 'W', row: sourceRow, col: 0 };
  base.sourceRow = sourceRow;
  if (template === 'springs') {
    const last = entries.at(-1);
    model.paint(base, last, 2, 'spring');
  }
  if (template === 'drought' || challenge === 'dryAll') {
    const dry = entries.find(row => row !== sourceRow && base.shape[row][1] === 'f') ?? sourceRow;
    if (base.shape[dry][1] !== 'f') throw new Error('模板没有可用干裂田格');
    model.paint(base, dry, 1, 'dry');
  }
  if (template === 'bonus' || challenge === 'bonus') {
    const rows = entries.filter(row => base.shape[row][n - 1] === 'f');
    if (!rows.length) throw new Error('模板没有可用的右侧奖池入口');
    base.bonusRow = rows[Math.floor(random() * rows.length)];
  }
  if (args.multiSource && template !== 'springs') {
    const rows = entries.filter(row => row !== sourceRow);
    if (rows.length) {
      const row = rows[Math.floor(random() * rows.length)];
      base.sources = [base.source, { side: 'W', row, col: 0 }];
    }
  }
  const free = [];
  for (let row = 0; row < n; row++) {
    for (let col = 1; col < n - 1; col++) {
      if (model.terrainAt(base, row, col) === 'field') free.push([row, col]);
    }
  }
  const count = Math.max(template === 'rocks' ? 1 : 0, obstacleCount);
  for (let i = 0; i < count && free.length; i++) {
    const [row, col] = free.splice(Math.floor(random() * free.length), 1)[0];
    model.paint(base, row, col, template === 'rocks' ? 'rock' : 'tree');
  }
  base.challengeType = challenge;
  base.challenge = {
    none: '无额外挑战', noDiscard: '不用弃件', branch: '形成有效分流', noCross: '不用十字道具',
    dryAll: '灌溉全部干裂地', bonus: '连通奖励蓄水池', zones: '每个区域灌溉率≥80%', noSkill: '不用角色技能',
  }[challenge];
  if (challenge === 'zones') {
    const middle = Math.floor(n / 2);
    base.zones = [
      { name: '上田', rect: [0, 0, middle - 1, n - 1] },
      { name: '下田', rect: [middle, 0, n - 1, n - 1] },
    ];
  }
  if (challenge === 'branch') base.breadth = true;
  const plan = rules.solution(base, rules.levelTerrain(base));
  if (plan.order.length < 6) throw new Error('可规划连通田格不足');
  if (base.bonusRow != null && !plan.nodes.has(rules.key(base.bonusRow, base.n - 1))) {
    throw new Error('奖池入口未在规划水路内');
  }
  const countPre = Math.min(preCount, plan.order.length - 4);
  const order = plan.order.slice(countPre);
  base.pre = countPre;
  base.timeLimitSeconds = time || Math.min(300, Math.max(70, Math.ceil((order.length * 1.6 + 5) / .62)));
  base.initialPipes = plan.order.slice(0, countPre).map(cell => {
    const [row, col] = rules.pos(cell);
    return { row, col, mask: plan.nodes.get(cell), source: 'pre' };
  });
  let placements = order;
  if (difficulty >= 4) {
    placements = [];
    for (let index = 0; index < order.length; index += 3) {
      const group = order.slice(index, index + 3);
      if (random() < .5) group.reverse();
      placements.push(...group);
    }
  }
  const actions = placements.map(cell => {
    const [row, col] = rules.pos(cell);
    return { op: 'place', row, col, mask: plan.nodes.get(cell) };
  });
  actions.push({ op: 'flow', ms: 4000 });
  base.materialQueue = [...placements.map(cell => plan.nodes.get(cell)), ...plan.rockExtras.map(extra => extra.mask)];
  for (let i = 0; i < 120; i++) base.materialQueue.push(rules.MASKS[Math.floor(random() * rules.MASKS.length)]);
  const entry = model.record(base);
  model.validate(entry);
  let proof;
  try {
    proof = engine.replay(scope(), base, actions);
    if (proof.stars !== 3) throw new Error('候选未达三星 · ' + Math.round(proof.rate * 100) + '% · ' + proof.stars + ' 星');
  } catch (error) {
    error.draft = entry;
    throw error;
  }
  const fingerprints = diversity(base, plan);
  const branch = [...plan.nodes.values()].filter(mask => [7, 11, 13, 14, 15].includes(mask)).length;
  return { entry, proof, fingerprints, branch, difficulty };
}

function canonical(cells, edges = []) {
  const transforms = [
    ([r, c]) => [r, c], ([r, c]) => [r, -c], ([r, c]) => [-r, c], ([r, c]) => [-r, -c],
    ([r, c]) => [c, r], ([r, c]) => [c, -r], ([r, c]) => [-c, r], ([r, c]) => [-c, -r],
  ];
  return transforms.map(f => {
    const coords = cells.map(f);
    const row = Math.min(...coords.map(point => point[0]));
    const col = Math.min(...coords.map(point => point[1]));
    const key = ([r, c]) => (r - row) + ',' + (c - col);
    const links = edges.map(edge => edge.map(end => key(f(end))).sort().join('–')).sort();
    return coords.map(key).sort().join('/') + '|' + links.join('/');
  }).sort()[0];
}

function diversity(base, plan) {
  const cells = [];
  for (let row = 0; row < base.n; row++) {
    for (let col = 0; col < base.n; col++) if (base.shape[row][col] !== '.') cells.push([row, col]);
  }
  const edges = [];
  for (const [cell, mask] of plan.nodes) {
    const [r, c] = rules.pos(cell);
    for (const direction of rules.DIRS.slice(1, 3)) {
      const target = [r + direction.dr, c + direction.dc];
      const other = plan.nodes.get(rules.key(...target));
      if ((mask & direction.bit) && (other & direction.opp)) edges.push([[r, c], target]);
    }
  }
  return { shape: canonical(cells), network: canonical(cells, edges) };
}

module.exports = { VERSION, TEMPLATES, generate, canonical, diversity };
