// Base v1 exchange format. Legacy levels keep their original data and loader.
const SIDES = 'NESW';
const MASKS = [3, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
const TERRAIN = ['rock', 'tree', 'house', 'high', 'dry', 'spring'];
const BIOMES = ['garden', 'courtyard', 'gorge', 'forest', 'drought', 'creek', 'terrace', 'lake', 'harvest'];
const CHALLENGES = ['none', 'allRocks', 'zones', 'branch', 'noDiscard', 'noCross', 'dryAll', 'bonus', 'noSkill'];
const ROLES = ['shi', 'ten', 'real', 'market'];
const STATUSES = ['draft', 'reviewed', 'published', 'archived'];
const REQUIRED = [
  'schemaVersion', 'generatorVersion', 'levelRevision', 'status', 'seed', 'id', 'name',
  'n', 'rows', 'cols', 'shape', 'source', 'blocks', 'pre', 'initialPipes', 'challenge',
  'challengeType', 'theme', 'biome', 'difficulty', 'timeLimitSeconds', 'discardLimit',
  'passRate', 'threeStarRate', 'threeStarTimeRatio', 'materialQueue', 'allowedRoles',
];
const OPTIONAL = [
  'sourceRow', 'sources', 'tip', 'walkOrder', 'breadth', 'horizontalRiver', 'zones',
  'bonusRow', 'recommendedRoles',
];

function check(condition, path, message) {
  if (!condition) throw new TypeError(path + ': ' + message);
}
function object(value, path, required, optional = []) {
  check(value && typeof value === 'object' && !Array.isArray(value), path, '需要 JSON 对象');
  for (const key of Object.keys(value)) {
    check(required.includes(key) || optional.includes(key), path + '.' + key, '未知字段');
  }
  for (const key of required) {
    check(Object.prototype.hasOwnProperty.call(value, key), path + '.' + key, '缺少字段');
  }
}
function integer(value, min, max) {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}
function list(value, path, min, max = Infinity) {
  check(Array.isArray(value) && value.length >= min && value.length <= max, path, '数组长度无效');
}
function string(value, min, max = Infinity) {
  return typeof value === 'string' && Array.from(value).length >= min && Array.from(value).length <= max;
}
function roles(value, path, min) {
  list(value, path, min, ROLES.length);
  check(Array.from(value).every(id => ROLES.includes(id)), path, '未知角色');
  check(new Set(value).size === value.length, path, '角色重复');
}
function point(side, row, col) {
  return side + '/' + row + ',' + col;
}

function validateBase(level) {
  object(level, 'base', REQUIRED, OPTIONAL);
  check(level.schemaVersion === 1, 'schemaVersion', '仅支持 base v1');
  check(string(level.generatorVersion, 1), 'generatorVersion', '需要非空字符串');
  check(integer(level.id, 21, Number.MAX_SAFE_INTEGER), 'id', '需要 21 起的安全整数');
  check(integer(level.levelRevision, 1, Number.MAX_SAFE_INTEGER), 'levelRevision', '需要正整数');
  check(STATUSES.includes(level.status), 'status', '未知状态');
  check(integer(level.seed, 0, 4294967295), 'seed', '需要无符号 32 位整数');
  check(string(level.name, 1, 24), 'name', '需要 1–24 个字符');
  check(string(level.theme, 0) && string(level.challenge, 1), 'theme/challenge', '主题和挑战需要文字');
  if ('tip' in level) check(string(level.tip, 0), 'tip', '需要字符串');
  check(BIOMES.includes(level.biome), 'biome', '未知场景');
  check(CHALLENGES.includes(level.challengeType), 'challengeType', '未知挑战');
  check(integer(level.difficulty, 1, 5), 'difficulty', '需要 1–5');
  check(Number.isFinite(level.timeLimitSeconds) && level.timeLimitSeconds > 0 &&
    level.timeLimitSeconds <= 300, 'timeLimitSeconds', '需要大于 0 且不超过 300 秒');
  check(integer(level.discardLimit, 0, 2), 'discardLimit', 'base v1 仅记录 0–2');
  check(level.passRate === .6, 'passRate', 'base v1 固定为 0.6');
  check(level.threeStarRate === .9, 'threeStarRate', 'base v1 固定为 0.9');
  check(level.threeStarTimeRatio === .7, 'threeStarTimeRatio', 'base v1 固定为 0.7');
  if ('walkOrder' in level) {
    check(typeof level.walkOrder === 'string' && /^[NESW]{4}$/.test(level.walkOrder),
      'walkOrder', '需要四个 NESW 方向字符');
  }
  for (const field of ['breadth', 'horizontalRiver']) {
    if (field in level) check(typeof level[field] === 'boolean', field, '需要布尔值');
  }
  roles(level.allowedRoles, 'allowedRoles', 1);
  if ('recommendedRoles' in level) {
    roles(level.recommendedRoles, 'recommendedRoles', 0);
    check(level.recommendedRoles.every(role => level.allowedRoles.includes(role)),
      'recommendedRoles', '推荐角色必须在可用角色内');
  }

  const { n, shape, blocks, initialPipes, source } = level;
  check(integer(n, 3, 8), 'n', '需要 3–8');
  for (const field of ['rows', 'cols']) {
    check(integer(level[field], 1, n), field, '展示尺寸超出画布');
  }
  list(shape, 'shape', n, n);
  for (let r = 0; r < n; r++) {
    check(typeof shape[r] === 'string' && shape[r].length === n && /^[.f]+$/.test(shape[r]),
      'shape[' + r + ']', '需要等长的 f 与 .');
  }
  const coord = (row, col) => integer(row, 0, n - 1) && integer(col, 0, n - 1);
  const field = (row, col) => coord(row, col) && shape[row][col] === 'f';
  const obstacles = new Map();
  const tile = (row, col) => obstacles.get(row + ',' + col);
  const placeable = (row, col) => field(row, col) && (!tile(row, col) || tile(row, col) === 'dry');
  const irrigable = (row, col) => placeable(row, col) || ['rock', 'spring'].includes(tile(row, col));

  list(blocks, 'blocks', 0, n * n);
  for (const [i, block] of blocks.entries()) {
    const path = 'blocks[' + i + ']';
    list(block, path, 3, 3);
    const [r, c, type] = block;
    check(field(r, c), path, '地形必须位于有效田格');
    check(TERRAIN.includes(type), path, '未知地形');
    check(!tile(r, c), path, '地形重叠');
    obstacles.set(r + ',' + c, type);
  }
  function sourceKey(value, path) {
    object(value, path, ['side', 'row', 'col']);
    const { side, row, col } = value;
    check(placeable(row, col), path, '外源入口必须是可铺田格');
    check(string(side, 1, 1) && SIDES.includes(side) &&
      ({ N: row === 0, E: col === n - 1, S: row === n - 1, W: col === 0 })[side],
      path, '外源方向需对应画布边缘');
    return point(side, row, col);
  }
  const primary = sourceKey(source, 'source');
  if ('sourceRow' in level) check(level.sourceRow === source.row, 'sourceRow', '与主入口行不一致');
  const entries = new Set([primary]);
  if ('sources' in level) {
    list(level.sources, 'sources', 1, 4);
    entries.clear();
    for (const [i, entry] of level.sources.entries()) {
      const path = 'sources[' + i + ']';
      const key = sourceKey(entry, path);
      check(!entries.has(key), path, '水源重复');
      entries.add(key);
    }
    check(entries.has(primary), 'sources', '必须包含主入口');
  }
  if ('bonusRow' in level) {
    const r = level.bonusRow;
    check(placeable(r, n - 1), 'bonusRow', '右边界必须是可铺田格');
    check(!entries.has(point('E', r, n - 1)), 'bonusRow', '奖池与东侧水源冲突');
  }

  list(initialPipes, 'initialPipes', 0, n * n);
  check(level.pre === initialPipes.length, 'pre', '与预铺数量不一致');
  const occupied = new Set();
  for (const [i, pipe] of initialPipes.entries()) {
    const path = 'initialPipes[' + i + ']';
    object(pipe, path, ['row', 'col', 'mask', 'source']);
    const { row, col, mask } = pipe;
    check(pipe.source === 'pre' && MASKS.includes(mask), path, '非法预铺类型或 mask');
    check(placeable(row, col), path, '预铺必须位于可铺田格');
    const key = row + ',' + col;
    check(!occupied.has(key), path, '预铺重叠');
    occupied.add(key);
  }
  list(level.materialQueue, 'materialQueue', 4);
  for (const [i, mask] of level.materialQueue.entries()) {
    check(MASKS.includes(mask), 'materialQueue[' + i + ']', '非法 mask');
  }

  if ('zones' in level) {
    list(level.zones, 'zones', 0, n * n);
    const covered = new Set();
    for (const [i, zone] of level.zones.entries()) {
      const path = 'zones[' + i + ']';
      object(zone, path, ['name', 'rect']);
      check(string(zone.name, 0), path + '.name', '需要字符串');
      list(zone.rect, path + '.rect', 4, 4);
      const [r0, c0, r1, c1] = zone.rect;
      check(coord(r0, c0) && coord(r1, c1) && r0 <= r1 && c0 <= c1, path, '分区边界无效');
      let land = 0;
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const key = r + ',' + c;
          check(!covered.has(key), path, '分区重叠');
          covered.add(key);
          if (irrigable(r, c)) land++;
        }
      }
      check(land > 0, path, '无参与灌溉计分的田格');
    }
  }
  if (level.challengeType === 'zones') check(level.zones?.length, 'zones', '分区挑战需要分区');
  if (level.challengeType === 'bonus') check('bonusRow' in level, 'bonusRow', '奖池挑战需要奖池');
  return level;
}

const clone = value => JSON.parse(JSON.stringify(value));

function adaptBase(level) {
  validateBase(level);
  check(level.allowedRoles.length === ROLES.length, 'allowedRoles', '现行游戏仅支持新关全部四个已解锁角色');
  return clone(level);
}

function parseBaseJson(text) {
  check(typeof text === 'string', 'JSON', '需要 JSON 文本');
  const value = JSON.parse(text);
  const batch = Array.isArray(value) ? value : [value];
  createLevelRegistry(batch);
  return value;
}

function createLevelRegistry(levels) {
  list(levels, 'levels', 0);
  const byId = new Map();
  for (const level of levels) {
    validateBase(level);
    check(!byId.has(level.id), 'id ' + level.id, '关号重复，须显式解决修订冲突');
    byId.set(level.id, clone(level));
  }
  return {
    ids: () => [...byId.keys()].sort((a, b) => a - b),
    read(id, revision) {
      const level = byId.get(id);
      if (!level || (revision !== undefined && revision !== level.levelRevision)) return undefined;
      return clone(level);
    },
  };
}

function registerLevels(legacy, authored) {
  const registry = createLevelRegistry(authored);
  const ids = registry.ids();
  if (!ids.length) return legacy;
  const extension = ids.map((id, index) => {
    check(id === legacy.length + index + 1, 'id ' + id, '游戏关号必须连续追加且保留索引');
    return adaptBase(registry.read(id));
  });
  return legacy.concat(extension);
}

module.exports = { validateBase, adaptBase, parseBaseJson, createLevelRegistry, registerLevels };
