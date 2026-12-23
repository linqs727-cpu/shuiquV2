const { validateBase, adaptBase } = require('../../game/shared/level-config');
const rules = require('../../game/shared/rules');

const FORMAT = 'canal-level-editor-v3';
const EMPTY_EXTENSION = { schemaVersion: 1, requiresExtendedZoneScoring: false,
  storyMode: 'normal', zones: [], dialogues: [] };
const EVENTS = [
  'enter', 'firstPlace', 'firstConnect', 'placements', 'streak', 'undo', 'invalid', 'blockedRock',
  'discard', 'timeLeft', 'flow', 'pass', 'threeStar', 'fail', 'zoneFailed', 'zonePassed',
  'skillUsed', 'itemUsed', 'roleUnlock',
];
const SPEAKERS = ['current', 'shi', 'ten', 'real', 'market', 'grandma', 'farmer', 'aunt', 'boy'];
const clone = value => JSON.parse(JSON.stringify(value));
const record = (base, extension = null) => ({ base, extension });
const full = ({ base, extension }) => ({ format: FORMAT, base, extension: extension || emptyExtension(base) });
const seal = ({ base, extension }) => ({ base: { ...base, status: 'draft' }, extension });
const signature = entry => JSON.stringify(seal(entry));

function emptyExtension(base) {
  return { ...clone(EMPTY_EXTENSION), levelId: base.id, levelRevision: base.levelRevision };
}
function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}
function fields(value, required, optional = []) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    required.every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => required.includes(key) || optional.includes(key));
}
function text(value, max = Infinity) {
  return typeof value === 'string' && value.trim().length > 0 && Array.from(value).length <= max;
}
function limit(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}
function validateExtension(base, extension) {
  if (!extension) return;
  requireValue(fields(extension, [
    'schemaVersion', 'levelId', 'levelRevision', 'requiresExtendedZoneScoring', 'storyMode', 'zones', 'dialogues',
  ], ['lesson']), '扩展字段不完整或存在未知字段');
  requireValue(extension.schemaVersion === 1 &&
    extension.levelId === base.id && extension.levelRevision === base.levelRevision, '扩展与基础关号或修订不一致');
  requireValue(typeof extension.requiresExtendedZoneScoring === 'boolean' &&
    ['normal', 'tutorial'].includes(extension.storyMode), '扩展模式无效');
  if (Object.hasOwn(extension, 'lesson')) {
    const lesson = extension.lesson;
    requireValue(fields(lesson, ['newRole', 'giftItem']) &&
      ['none', 'shi', 'ten', 'real', 'market'].includes(lesson.newRole) &&
      ['none', 'wrench', 'bomb', 'time', 'cross', 'hammer', 'hint', 'cart'].includes(lesson.giftItem),
    '教学文案参考无效');
  }
  requireValue(Array.isArray(extension.zones) && extension.zones.length <= 12, '最多 12 个扩展分区');
  requireValue(Array.isArray(extension.dialogues) && extension.dialogues.length <= 40, '最多 40 条对话');
  if (base.challengeType === 'zones' && extension.requiresExtendedZoneScoring) {
    requireValue(extension.zones.length > 0, '扩展区域挑战需要有效分区');
  }
  const terrain = rules.levelTerrain(base);
  const zoneIds = new Set();
  const allCells = new Set();
  for (const zone of extension.zones) {
    requireValue(fields(zone, ['id', 'name', 'color', 'target', 'cells']) &&
      text(zone.id) && text(zone.name, 24) && /^#[0-9a-f]{6}$/i.test(zone.color) &&
      limit(zone.target, 1, 100) && Array.isArray(zone.cells) && zone.cells.length,
    '扩展分区字段无效或没有格子');
    requireValue(!zoneIds.has(zone.id), '扩展分区 ID 重复 ' + zone.id);
    zoneIds.add(zone.id);
    let irrigable = 0;
    for (const cell of zone.cells) {
      requireValue(typeof cell === 'string' && /^[0-7],[0-7]$/.test(cell) &&
        rules.inside(base, ...rules.pos(cell)) && terrain[cell] !== 'void', '扩展分区越界或包含空白 ' + cell);
      requireValue(!allCells.has(cell), '扩展分区格子重复或重叠 ' + cell);
      allCells.add(cell);
      if (rules.countsAsLand(terrain[cell])) irrigable++;
    }
    requireValue(irrigable, '扩展分区没有可计分田格 ' + zone.name);
  }
  const dialogueIds = new Set();
  for (const dialogue of extension.dialogues) {
    requireValue(fields(dialogue, ['id', 'event', 'speaker', 'text', 'style', 'threshold', 'maxShows', 'enabled']) &&
      text(dialogue.id) && EVENTS.includes(dialogue.event) && SPEAKERS.includes(dialogue.speaker) &&
      text(dialogue.text, 180) && ['bubble', 'tutorial'].includes(dialogue.style) &&
      limit(dialogue.threshold, 1, 299) && limit(dialogue.maxShows, 1, 5) && typeof dialogue.enabled === 'boolean',
    '对话字段无效');
    requireValue(!dialogueIds.has(dialogue.id), '对话 ID 重复 ' + dialogue.id);
    dialogueIds.add(dialogue.id);
  }
  if (base.challengeType === 'zones' && extension.zones.length) {
    requireValue(extension.requiresExtendedZoneScoring === !equivalentZones(base, extension),
      '扩展分区兼容标记和实际投影不一致');
  }
}

function rectangular(zone) {
  const pairs = zone.cells.map(cell => cell.split(',').map(Number));
  const rows = pairs.map(([row]) => row);
  const cols = pairs.map(([, col]) => col);
  const rect = [Math.min(...rows), Math.min(...cols), Math.max(...rows), Math.max(...cols)];
  return (rect[2] - rect[0] + 1) * (rect[3] - rect[1] + 1) === pairs.length ? rect : null;
}
function equivalentZones(base, extension) {
  const rects = extension.zones.map(zone => zone.target === 80 && rectangular(zone));
  if (rects.some(rect => !rect) || rects.length !== (base.zones || []).length) return false;
  return rects.every(rect => base.zones.some(zone => zone.rect.every((edge, i) => edge === rect[i])));
}

function validate(entry) {
  const { base, extension } = entry;
  // Full drafts can describe V3-only zone challenges with no base rectangles.
  const preview = extension?.requiresExtendedZoneScoring && base.challengeType === 'zones' && !base.zones?.length;
  validateBase(preview ? { ...base, challengeType: 'none' } : base);
  validateExtension(base, extension);
  return entry;
}

function baseCandidate(entry, confirmed) {
  validate(entry);
  const { base, extension } = entry;
  const exclusions = [];
  if (extension) {
    requireValue(base.challengeType !== 'zones' || (!extension.requiresExtendedZoneScoring &&
      (!extension.zones.length || equivalentZones(base, extension))), '扩展分区与矩形 80% 评分不等价');
    if (extension.dialogues.length || extension.storyMode !== 'normal' || extension.lesson) exclusions.push('剧情和教学配置');
    if (extension.zones.length && base.challengeType !== 'zones') exclusions.push('内部区域标注');
  }
  requireValue(confirmed || exclusions.length === 0, '需要确认仅基础数据兼容导出 · ' + exclusions.join('、'));
  return { base: adaptBase(base), exclusions };
}

function readImport(value) {
  const list = Array.isArray(value) ? value : [value];
  requireValue(list.length, '导入没有关卡');
  return list.map(value => {
    if (value?.format === FORMAT) {
      requireValue(fields(value, ['format', 'base', 'extension']) && value.extension, 'V3 草稿封装无效');
      return validate(record(value.base, value.extension));
    }
    return validate(record(value));
  });
}

function changeId(entry, id) {
  const copy = clone(entry);
  Object.assign(copy.base, { id, levelRevision: 1, status: 'draft' });
  if (copy.extension) Object.assign(copy.extension, { levelId: id, levelRevision: 1 });
  return copy;
}
function resolveImport(existing, imported, resolve) {
  const result = new Map(existing);
  const seen = new Map(existing);
  for (const entry of imported) {
    let item = clone(entry);
    const id = item.base.id;
    if (seen.has(id)) {
      const choice = resolve(item, seen.get(id));
      if (!choice || choice.mode === 'cancel') return null;
      if (choice.mode === 'copy') {
        requireValue(Number.isSafeInteger(choice.id) && choice.id >= 21 && !seen.has(choice.id) &&
          !imported.some(other => other.base.id === choice.id), '复制需要指定未占用的关号');
        item = changeId(item, choice.id);
      } else {
        requireValue(choice.mode === 'replace' && seen.get(id).base.status === 'draft',
          '明确替换只适用于草稿');
      }
    }
    seen.set(item.base.id, item);
    result.set(item.base.id, item);
  }
  return result;
}

function newBase(id, n, filled = false) {
  return {
    id, n, rows: n, cols: n, schemaVersion: 1, levelRevision: 1, generatorVersion: 'editor-manual-1',
    seed: 1, status: 'draft', name: '新田 ' + id, theme: '待设计', difficulty: 2,
    shape: Array(n).fill((filled ? 'f' : '.').repeat(n)), biome: 'garden', tip: '',
    source: { side: 'W', row: 0, col: 0 }, sourceRow: 0, blocks: [], pre: 0, initialPipes: [],
    challenge: '无额外挑战', challengeType: 'none', allowedRoles: ['shi', 'ten', 'real', 'market'],
    timeLimitSeconds: 100, discardLimit: 2, passRate: .6, threeStarRate: .9, threeStarTimeRatio: .7,
    materialQueue: [10, 10, 10, 10],
  };
}

function revise(entry, previous) {
  const next = clone(entry);
  next.base.status = 'draft';
  next.base.levelRevision = previous.base.levelRevision + 1;
  if (next.extension) {
    next.extension.levelId = next.base.id;
    next.extension.levelRevision = next.base.levelRevision;
  }
  return next;
}

function terrainAt(base, row, col) {
  if (base.shape[row]?.[col] === '.') return 'void';
  return base.blocks.find(([r, c]) => r === row && c === col)?.[2] || 'field';
}
function paint(base, row, col, terrain) {
  if (terrainAt(base, row, col) === terrain) return;
  const old = base.shape[row];
  base.shape[row] = old.slice(0, col) + (terrain === 'void' ? '.' : 'f') + old.slice(col + 1);
  base.blocks = base.blocks.filter(([r, c]) => r !== row || c !== col);
  if (terrain !== 'void' && terrain !== 'field') base.blocks.push([row, col, terrain]);
  base.rows = Math.max(1, base.shape.filter(line => line.includes('f')).length);
  base.cols = Math.max(1, Array.from({ length: base.n }, (_, c) => c).filter(c =>
    base.shape.some(line => line[c] === 'f')).length);
}
function rectangle(first, last) {
  const result = [];
  for (let row = Math.min(first[0], last[0]); row <= Math.max(first[0], last[0]); row++) {
    for (let col = Math.min(first[1], last[1]); col <= Math.max(first[1], last[1]); col++) result.push([row, col]);
  }
  return result;
}
function fill(base, row, col) {
  const original = terrainAt(base, row, col);
  const cells = [[row, col]];
  const seen = new Set([row + ',' + col]);
  for (const [r, c] of cells) {
    for (const { dr, dc } of rules.DIRS) {
      const nr = r + dr, nc = c + dc, key = nr + ',' + nc;
      if (!rules.inside(base, nr, nc) || seen.has(key) || terrainAt(base, nr, nc) !== original) continue;
      seen.add(key);
      cells.push([nr, nc]);
    }
  }
  return cells;
}

module.exports = {
  EVENTS, SPEAKERS, clone, record, full, signature, emptyExtension, validate, validateExtension,
  rectangular, equivalentZones, baseCandidate, readImport, resolveImport, newBase, revise, changeId,
  terrainAt, paint, rectangle, fill,
};
