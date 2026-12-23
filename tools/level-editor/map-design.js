const rules = require('../../game/shared/rules');
const model = require('./model');
const engine = require('./engine');
const catalog = require('../../game/shared/catalog');

function mappedRect(rect, point) {
  const a = point(rect[0], rect[1]);
  const b = point(rect[2], rect[3]);
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
}

function remap(entry, point) {
  const { base, extension } = entry;
  const rows = Array.from({ length: base.n }, () => Array(base.n).fill('.'));
  base.shape.forEach((line, row) => Array.from(line).forEach((tile, col) => {
    const [r, c] = point(row, col);
    if (rules.inside(base, r, c)) rows[r][c] = tile;
  }));
  base.shape = rows.map(row => row.join(''));
  base.blocks = base.blocks.map(([r, c, type]) => [...point(r, c), type]);
  base.initialPipes = base.initialPipes.map(pipe => {
    const [row, col] = point(pipe.row, pipe.col);
    return { ...pipe, row, col };
  });
  if (base.zones) base.zones.forEach(zone => { zone.rect = mappedRect(zone.rect, point); });
  if (extension) {
    for (const zone of extension.zones) {
      zone.cells = zone.cells.map(cell => rules.key(...point(...rules.pos(cell))));
    }
  }
}

function transform(entry, kind) {
  const { base } = entry;
  const last = base.n - 1;
  const mirror = kind === 'mirror';
  const point = mirror ? (r, c) => [r, last - c] : (r, c) => [c, last - r];
  const mask = mirror ? value => (value & 5) | ((value & 2) << 2) | ((value & 8) >> 2) : catalog.rotateMask;
  const sides = mirror ? { N: 'N', E: 'W', S: 'S', W: 'E' } : { N: 'E', E: 'S', S: 'W', W: 'N' };
  const source = src => {
    const [row, col] = point(src.row, src.col);
    return { side: sides[src.side], row, col };
  };
  remap(entry, point);
  if (!mirror) [base.rows, base.cols] = [base.cols, base.rows];
  if (base.source) {
    base.source = source(base.source);
    if ('sourceRow' in base) base.sourceRow = base.source.row;
  }
  if (base.sources) base.sources = base.sources.map(source);
  base.initialPipes.forEach(pipe => { pipe.mask = mask(pipe.mask); });
  base.materialQueue = base.materialQueue.map(mask);
  if (base.bonusRow != null) {
    delete base.bonusRow;
    if (base.challengeType === 'bonus') {
      base.challengeType = 'none';
      base.challenge = '无额外挑战';
    }
  }
}

function align(entry) {
  const { base, extension } = entry;
  if (base.source || base.sources?.length || base.bonusRow != null) throw new Error('请先移除外部水源和奖池，再贴边对齐。');
  const tiles = model.rectangle([0, 0], [base.n - 1, base.n - 1]).filter(([r, c]) => base.shape[r][c] !== '.');
  if (!tiles.length) throw new Error('请先绘制田地。');
  const rows = tiles.map(([r]) => r);
  const cols = tiles.map(([, c]) => c);
  if (base.zones) {
    for (const { rect } of base.zones) {
      rows.push(rect[0]);
      cols.push(rect[1]);
    }
  }
  if (extension) {
    for (const zone of extension.zones) {
      for (const cell of zone.cells) {
        const [r, c] = rules.pos(cell);
        rows.push(r);
        cols.push(c);
      }
    }
  }
  const top = Math.min(...rows);
  const left = Math.min(...cols);
  if (!top && !left) return false;
  remap(entry, (r, c) => [r - top, c - left]);
  return true;
}

function copyArea(base, first, last) {
  const top = Math.min(first[0], last[0]), left = Math.min(first[1], last[1]);
  return model.rectangle(first, last).map(([r, c]) => ({
    r: r - top, c: c - left, terrain: model.terrainAt(base, r, c),
    mask: base.initialPipes?.find(pipe => pipe.row === r && pipe.col === c)?.mask,
  }));
}

function pasteArea(base, cells, top, left) {
  if (cells.some(cell => !rules.inside(base, top + cell.r, left + cell.c))) throw new Error('粘贴区域超出画布。');
  for (const cell of cells) {
    const row = top + cell.r, col = left + cell.c;
    model.paint(base, row, col, cell.terrain);
    base.initialPipes = base.initialPipes.filter(pipe => pipe.row !== row || pipe.col !== col);
    if (cell.mask) base.initialPipes.push({ row, col, mask: cell.mask, source: 'pre' });
  }
  base.pre = base.initialPipes.length;
}

function line(start, end) {
  let [r, c] = start;
  const [row, col] = end;
  const dr = Math.abs(row - r), dc = Math.abs(col - c);
  const sr = r < row ? 1 : -1, sc = c < col ? 1 : -1;
  let error = dr - dc;
  const result = [];
  while (r !== row || c !== col) {
    result.push([r, c]);
    const distance = 2 * error;
    if (distance > -dc) { error -= dc; r += sr; }
    if (distance < dr) { error += dr; c += sc; }
  }
  result.push(end);
  return result;
}

function queueFor(scope, entry) {
  const base = { ...entry.base, materialQueue: [10, 10, 10, 10] };
  model.validate({ ...entry, base });
  const terrain = rules.levelTerrain(base);
  const plan = rules.solution(base, terrain);
  const pinned = new Map(base.initialPipes.map(pipe => [rules.key(pipe.row, pipe.col), pipe.mask]));
  for (const [cell, mask] of pinned) {
    const ports = plan.nodes.get(cell);
    if (ports === undefined || (ports & mask) !== ports) {
      throw new Error('预铺件 ' + cell + ' 与规划水路的方向冲突。请调整该格后重新生成。');
    }
  }
  const actions = plan.order.filter(cell => !pinned.has(cell)).map(cell => {
    const [row, col] = rules.pos(cell);
    return { op: 'place', row, col, mask: plan.nodes.get(cell) };
  });
  const random = rules.rng(base.seed);
  const queue = [...actions.map(action => action.mask), ...plan.rockExtras.map(extra => extra.mask)];
  for (let index = 0; index < 120; index++) queue.push(rules.MASKS[Math.floor(random() * rules.MASKS.length)]);
  const planned = { ...base, materialQueue: queue };
  const internal = planned.challengeType === 'zones' && entry.extension?.requiresExtendedZoneScoring;
  const candidate = internal ? { ...planned, challengeType: 'none' } :
    model.baseCandidate({ ...entry, base: planned }, true).base;
  const result = engine.replay(scope(), candidate, [...actions, { op: 'flow' }]);
  if (!result.passed) throw new Error('规划出的队列未取得真实通关证明，原有队列保持。');
  return { queue, result };
}

module.exports = { transform, align, copyArea, pasteArea, line, queueFor };
