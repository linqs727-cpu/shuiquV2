const { blocked, key } = require('../../game/shared/rules');

function asset(name, className = '') {
  const image = document.createElement('img');
  image.src = '/art/' + name + '.png';
  image.alt = '';
  image.draggable = false;
  image.className = className;
  return image;
}

function pipe(mask, wet = false, pre = false) {
  const variant = pre ? (wet ? 'pre_wet' : 'pre') : (wet ? 'wet' : 'dry');
  return asset('pipes/mask_' + mask + '_' + variant, 'pipe');
}

function actor(id) {
  const role = ['shi', 'ten', 'real', 'market'].includes(id);
  return asset(role ? 'characters/role_' + id : 'npc/' + id);
}

function validEntry(level, terrain, { row, col, side }) {
  return Number.isInteger(row) && Number.isInteger(col) && row >= 0 && col >= 0 &&
    row < level.n && col < level.n && !blocked(terrain[key(row, col)]) &&
    ({ N: row === 0, E: col === level.n - 1, S: row === level.n - 1, W: col === 0 })[side] === true;
}

function edgeEntries(n) {
  return Array.from({ length: n }, (_, i) => [
    { row: 0, col: i, side: 'N' }, { row: i, col: n - 1, side: 'E' },
    { row: n - 1, col: i, side: 'S' }, { row: i, col: 0, side: 'W' },
  ]).flat();
}

module.exports = { asset, actor, pipe, validEntry, edgeEntries };
