'use strict';

(async function main() {
  const bundle = window.canalModules;
  const load = bundle.scope();
  const model = load('tools/level-editor/model.js');
  const engine = load('tools/level-editor/engine.js');
  const rules = load('game/shared/rules.js');
  const catalog = load('game/shared/catalog.js');
  const visuals = load('tools/level-editor/visuals.js');
  const design = load('tools/level-editor/map-design.js');
  const { validEntry, edgeEntries } = visuals;
  const STORAGE = 'canal-level-editor-v3-workspace-1';
  const $ = id => document.getElementById(id);
  const biomeNames = { garden: '村口菜园', courtyard: '庭院', gorge: '峡谷', forest: '山林', drought: '旱地',
    creek: '溪流', terrace: '梯田', lake: '湖畔', harvest: '丰收' };
  const statuses = { draft: '草稿', reviewed: '已审核', published: '已发布', archived: '归档', legacy: '只读' };
  const challengeNames = { none: '无额外挑战', allRocks: '清除并灌溉全部石块格', zones: '每个区域灌溉率≥80%',
    branch: '形成有效分流', noDiscard: '不用弃件', noCross: '不用十字道具', dryAll: '灌溉全部干裂地',
    bonus: '连通奖励蓄水池', noSkill: '不用角色技能' };
  const terrainNames = { field: '田格', void: '空白', dry: '干裂', rock: '石块', tree: '树',
    house: '房', high: '土坎', spring: '泉眼' };
  const legacy = new Map(rules.LEVELS.filter(level => level.id <= 20).map(level => [level.id, model.record(level)]));
  let drafts = new Map();
  let checks = {};
  let history = {};
  let redo = {};
  let selected = 1;
  let selectedMask = 10;
  let selectedQueue = null;
  let queueReplace = false;
  let selectedRole = 0;
  let gesture = null;
  let rectStart = null;
  let trial = null;
  let advanced = null;
  let zones = null;
  let brush = 'field';
  let drawMode = 'brush';
  let zoom = 1;
  let coords = false;
  let activeTab = 'propTab';
  let regionMode = null;
  let clipboard = null;
  let rectHover = null;
  let moveSource = null;
  let replayState = null;
  let replayTimer = null;
  let validationLocation = null;
  let generatedProof = null;
  let filters = { status: '', biome: '', difficulty: '' };
  let toastTimer;
  function notice(text, error = false) {
    $('notice').textContent = text;
    $('notice').dataset.error = error;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('notice').textContent = ''; }, 2600);
  }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE) || '{}');
    drafts = new Map(saved.drafts || []);
    checks = saved.checks || {};
    history = saved.history || {};
    redo = saved.redo || {};
    selected = drafts.has(saved.selected) || legacy.has(saved.selected) ? saved.selected : 1;
  } catch (error) {
    notice('无法读取本机草稿库 · ' + error.message, true);
  }
  const state = () => gesture?.entry || drafts.get(selected) || legacy.get(selected);
  const writable = () => drafts.has(selected) && !['published', 'archived'].includes(state().base.status);
  const isLegacy = () => legacy.has(selected);
  const usedIds = () => [...legacy.keys(), ...drafts.keys()];
  const nextId = () => {
    const used = new Set(usedIds());
    let id = 51;
    while (used.has(id)) id++;
    return id;
  };

  function save() {
    localStorage.setItem(STORAGE, JSON.stringify({ drafts: [...drafts], checks, history, redo, selected }));
    $('save-info').textContent = '已保存到本地';
  }
  function commit(entry) {
    if (!writable()) return;
    const old = drafts.get(selected);
    if (model.signature(old) === model.signature(entry)) return;
    clearReplay(false);
    validationLocation = null;
    history[selected] = [...(history[selected] || []), old].slice(-16);
    redo[selected] = [];
    drafts.set(selected, model.revise(entry, old));
    delete checks[selected];
    save();
    render();
  }
  function edit(change) {
    if (!writable()) return;
    const copy = model.clone(state());
    change(copy);
    commit(copy);
  }
  function navigate(id) {
    selected = id;
    selectedQueue = null;
    queueReplace = false;
    rectStart = null;
    rectHover = null;
    regionMode = null;
    moveSource = null;
    validationLocation = null;
    clearReplay(false);
    zones?.reset();
    gesture = null;
    save();
    render();
  }
  function reverse(direction) {
    if (!writable()) return;
    const from = direction === 'undo' ? history : redo;
    const into = direction === 'undo' ? redo : history;
    const target = from[selected]?.pop();
    if (!target) return;
    clearReplay(false);
    validationLocation = null;
    const prior = state();
    into[selected] = [...(into[selected] || []), prior].slice(-16);
    drafts.set(selected, model.revise(target, prior));
    delete checks[selected];
    save();
    render();
  }
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(text, action, title) {
    const node = element('button', text);
    node.type = 'button';
    node.onclick = action;
    if (title) node.title = title;
    return node;
  }
  function option(select, value, name) {
    const node = element('option', name);
    node.value = value;
    select.add(node);
  }
  function pipe(mask) {
    const node = visuals.pipe(mask);
    node.title = rules.NAMES[mask] || '';
    return node;
  }
  function thumbnail(base) {
    const node = element('span', undefined, 'thumb');
    node.style.gridTemplateColumns = node.style.gridTemplateRows = 'repeat(' + base.n + ',1fr)';
    const terrain = rules.levelTerrain(base);
    const pre = new Set((base.initialPipes || []).map(p => rules.key(p.row, p.col)));
    const classes = { void: 'v', rock: 'b', dry: 'd', spring: 's', tree: 't', house: 'h', high: 'b' };
    for (const [row, col] of model.rectangle([0, 0], [base.n - 1, base.n - 1])) {
      const cell = rules.key(row, col);
      node.append(element('i', undefined, pre.has(cell) ? 'p' : classes[terrain[cell]]));
    }
    return node;
  }
  function renderLibrary() {
    const search = $('search').value.trim().toLowerCase();
    const { status: statusFilter, biome: biomeFilter, difficulty } = filters;
    const nodes = [];
    const library = [...legacy.values(), ...drafts.values()].sort((a, b) => b.base.id - a.base.id);
    $('library-count').textContent = [...drafts.values()].filter(entry => entry.base.status === 'draft').length + ' 草稿';
    for (const { base } of library) {
      const { id, name, biome } = base;
      const status = legacy.has(id) ? 'legacy' : base.status;
      if ((search && !(id + ' ' + name).toLowerCase().includes(search)) ||
        (statusFilter && status !== statusFilter) || (biomeFilter && biome !== biomeFilter) ||
        (difficulty && base.difficulty !== Number(difficulty))) continue;
      const item = button('', () => navigate(id));
      item.className = 'level' + (selected === id ? ' active' : '');
      item.dataset.id = id;
      const copy = element('div');
      copy.append(element('b', name), element('small', base.theme || biomeNames[biome]));
      item.append(element('span', String(id).padStart(2, '0'), 'no'), thumbnail(base), copy,
        element('span', statuses[status], 'tag ' + (status === 'legacy' ? 'lock' : status === 'draft' ? 'warn' : '')));
      nodes.push(item);
    }
    $('library').replaceChildren(...nodes);
  }
  function sourceList(base) { return (base.sources || [base.source]).filter(Boolean); }
  function waterMode() { return ['source', 'extra', 'bonus'].includes(brush); }
  function renderBoard(target, base, live) {
    const native = base.id < 21 && !live ? rules.freshRound(0, base.id - 1, { rewards: [base.id] }) : null;
    const round = live || native;
    const terrain = round?.terrain || rules.levelTerrain(base);
    const initial = round?.pipes || Object.fromEntries((base.initialPipes || []).map(p => [rules.key(p.row, p.col), p]));
    const pipes = !live && replayState ? replayState.game.state.round.pipes : initial;
    const wet = live?.wet || replayState?.game.state.round.wet || new Set();
    const steps = !live && replayState ? replayState.steps : {};
    const size = live ? Math.min(54, Math.max(27, Math.floor((target.clientWidth - 98) / base.n))) :
      Math.min(65, Math.max(30, Math.floor((Math.max(330, target.clientWidth) - 124) / base.n))) * zoom;
    const frame = element('div', undefined, 'mapframe');
    const grid = element('div', undefined, 'mapgrid');
    grid.style.gridTemplateColumns = 'repeat(' + base.n + ',' + size + 'px)';
    grid.style.gridAutoRows = size + 'px';
    frame.append(grid);
    const entry = live ? trial?.entry : state();
    const labels = zones?.forBoard(entry) || [];
    const active = zones?.active();
    const sources = sourceList(base);
    const candidates = !live && writable() && waterMode() ? edgeEntries(base.n).filter(port =>
      validEntry(base, terrain, port) && (!sources.some(item => sameEntry(item, port))) &&
      !(base.bonusRow === port.row && port.side === 'E') && (brush !== 'bonus' || port.side === 'E')) : [];
    const allowed = new Set(candidates.map(port => rules.key(port.row, port.col)));
    const selection = new Set(rectStart && rectHover && !live ?
      model.rectangle(rectStart, rectHover).map(point => rules.key(...point)) : []);
    for (const [row, col] of model.rectangle([0, 0], [base.n - 1, base.n - 1])) {
      const key = rules.key(row, col);
      const tile = terrain[key] || 'field';
      const piece = pipes[key];
      const cell = element('div', undefined, 'cell ' + (tile === 'field' ? 'farm' : tile));
      cell.dataset.cell = key;
      if (piece) cell.dataset.mask = piece.mask;
      cell.tabIndex = 0;
      cell.setAttribute('role', 'button');
      cell.setAttribute('aria-label', key + ' · ' + terrainNames[tile] + (piece ? ' · ' + rules.NAMES[piece.mask] : ''));
      if ((row + col) % 2) cell.classList.add('alt');
      if (wet.has(key)) cell.classList.add('wet');
      if (live?.last?.k === key) cell.classList.add('lastPlaced');
      if (allowed.has(key)) cell.classList.add('water-ok');
      if (selection.has(key)) cell.classList.add('area-mark');
      if (!live && rectStart?.join(',') === key) cell.classList.add('area-start');
      if (!live && zones?.anchor()?.join(',') === key) cell.classList.add('zoneanchor');
      if (!live && validationLocation === key) cell.classList.add('loc-error');
      const overlaps = labels.filter(zone => zone.cells.includes(key));
      if (overlaps.length) {
        const zone = overlaps.find(item => item.id === active) || overlaps[0];
        cell.classList.add('zone-v3');
        cell.style.setProperty('--zc', zone.color);
        if (zone.id === active) cell.classList.add('zone-active');
        if (overlaps.length > 1) cell.classList.add('zone-overlap');
        if (zone.cells[0] === key) cell.append(element('span', zone.name.slice(0, 5), 'zone-index'));
      }
      if (tile !== 'field' && tile !== 'void') cell.append(visuals.asset('terrain/' + tile));
      if (piece) cell.append(visuals.pipe(piece.mask, wet.has(key), piece.source === 'pre'));
      if (!live && coords) cell.append(element('span', key, 'pos'));
      if (steps[key]) cell.append(element('span', steps[key], 'step'));
      if (live) {
        cell.onclick = () => trialAction('cell', key);
        cell.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') cell.click(); };
      }
      grid.append(cell);
    }
    function mark(port, index, candidate = false) {
      const bonus = index === 'bonus';
      const label = bonus ? '奖池' : index === 0 ? '主水源' : '水源 ' + (index + 1);
      const accessible = (candidate ? '设置外部入口' : label) + ' · ' + port.side + ' · ' + port.row + ',' + port.col;
      const node = !live && writable() ? button('', safe(() => candidate ? edit(({ base }) =>
        editEdge(base, port, brush === 'bonus' ? 'bonus' : 'source', false)) : waterMenu(index)), accessible) : element('div');
      node.className = ['source', port.side, bonus ? 'bonus' : '', candidate ? 'candidate' : node.tagName === 'BUTTON' ? 'interactive' : '',
        !candidate && !validEntry(base, terrain, port) ? 'invalid' : ''].filter(Boolean).join(' ');
      node.dataset.entry = port.side + ':' + port.row + ',' + port.col;
      node.setAttribute('aria-label', accessible);
      node.setAttribute('aria-pressed', String(!candidate));
      const dim = candidate ? 35 : 39;
      if (candidate) node.style.width = node.style.height = dim + 'px';
      if (port.side === 'W' || port.side === 'E') node.style.top = port.row * size + (size - dim) / 2 + 'px';
      else node.style.left = port.col * size + (size - dim) / 2 + 'px';
      node.append(visuals.asset('terrain/pool'), element('span', candidate ? '+' : label, candidate ? 'pluswater' : ''));
      grid.append(node);
    }
    sources.forEach((port, i) => mark(port, i));
    if (base.bonusRow != null) mark({ row: base.bonusRow, col: base.n - 1, side: 'E' }, 'bonus');
    for (const port of candidates) mark(port, brush === 'bonus' ? 'bonus' : 0, true);
    target.replaceChildren(frame);
    if (live) return;
    $('land').textContent = rules.landCount(base, terrain) + ' 格';
    $('sources').textContent = sources.length + Object.values(terrain).filter(value => value === 'spring').length;
    $('preCount').textContent = Object.keys(initial).length + ' 件';
    $('mapHint').textContent = (base.shape.some(line => /[^.]/.test(line)) ? base.rows + ' × ' + base.cols + ' 田地外框' :
      '尚未绘制田地') + ' · ' + base.n + ' × ' + base.n + ' 画布';
    $('zoomVal').textContent = Math.round(zoom * 100) + '%';
  }
  function queueSlot(mask, index, interactive) {
    const slot = element('div', undefined, 'qslot ' + (index === 0 ? 'current' : index <= 3 ? 'preview' : ''));
    slot.append(pipe(mask), element('small', index === 0 ? '当前' : index <= 3 ? '+' + index : String(index + 1)));
    slot.title = rules.NAMES[mask];
    slot.dataset.mask = mask;
    slot.dataset.index = index;
    if (!interactive) return slot;
    slot.tabIndex = 0;
    slot.setAttribute('role', 'button');
    slot.setAttribute('aria-label', '第 ' + (index + 1) + ' 件 · ' + rules.NAMES[mask]);
    slot.setAttribute('aria-pressed', String(selectedQueue === index));
    if (selectedQueue === index) slot.classList.add('sel');
    slot.onclick = () => { selectedQueue = selectedQueue === index ? null : index; queueReplace = false; renderQueue(); };
    slot.onkeydown = event => { if (event.target === slot && (event.key === 'Enter' || event.key === ' ')) slot.click(); };
    slot.draggable = true;
    slot.ondragstart = event => event.dataTransfer.setData('application/x-canal-queue-index', String(index));
    slot.ondragover = event => { event.preventDefault(); slot.classList.add('drag-over'); };
    slot.ondragleave = () => slot.classList.remove('drag-over');
    slot.ondrop = safe(event => {
      event.preventDefault();
      slot.classList.remove('drag-over');
      const raw = event.dataTransfer.getData('application/x-canal-queue-index');
      const from = Number(raw);
      if (!raw || from === index || !Number.isInteger(from) || !writable()) return;
      edit(({ base }) => {
        if (from < 0 || from >= base.materialQueue.length) return;
        const [part] = base.materialQueue.splice(from, 1);
        base.materialQueue.splice(index, 0, part);
        selectedQueue = index;
      });
    });
    const remove = button('×', safe(event => {
      event.stopPropagation();
      edit(({ base }) => { base.materialQueue.splice(index, 1); selectedQueue = null; });
    }), '删除');
    remove.className = 'del';
    slot.append(remove);
    return slot;
  }
  function previewQueue(target, queue) {
    target.replaceChildren(...queue.slice(0, 4).map((mask, index) => queueSlot(mask, index, false)));
  }
  function renderQueue() {
    const base = state().base;
    const queue = base.materialQueue || rules.freshRound(0, base.id - 1).queue;
    if (selectedQueue !== null && selectedQueue >= queue.length) selectedQueue = null;
    $('queue-size').textContent = queue.length + ' 件';
    $('queue-replace').disabled = !writable() || selectedQueue === null;
    $('queue-replace').textContent = queueReplace ? '现在选择替换渠件' : '用所选渠件替换';
    $('pipe-palette').replaceChildren(...[10, 5, 3, 6, 12, 9, 7, 14, 13, 11, 15].map(mask => {
      const item = button('', safe(() => {
        if (!writable()) return;
        selectedMask = mask;
        const replace = queueReplace && selectedQueue !== null;
        queueReplace = false;
        edit(({ base }) => {
          const index = selectedQueue ?? base.materialQueue.length;
          base.materialQueue.splice(index, Number(replace), mask);
          if (!replace && selectedQueue !== null) selectedQueue++;
        });
        renderQueue();
      }), rules.NAMES[mask]);
      item.className = 'pipechoice';
      item.dataset.mask = mask;
      item.disabled = !writable();
      item.setAttribute('aria-label', (queueReplace ? '替换为' : '插入') + rules.NAMES[mask]);
      item.setAttribute('aria-pressed', String(selectedMask === mask));
      item.append(pipe(mask));
      return item;
    }));
    const strip = $('queue');
    const scroll = strip.scrollLeft;
    strip.replaceChildren(...(queue.length ? queue.map((mask, index) => queueSlot(mask, index, writable())) :
      [element('span', '尚无材料，点击「由地图生成队列」或手动插入。', 'subtle')]));
    strip.scrollLeft = scroll;
  }
  function formInput(value, config) {
    const input = element(config.options ? 'select' : config.lines ? 'textarea' : 'input');
    if (config.options) for (const [id, label] of config.options) option(input, id, label);
    else if (config.type) input.type = config.type;
    input.value = value ?? '';
    if (config.type === 'number') {
      input.min = config.min;
      input.max = config.max;
      if (config.step) input.step = config.step;
    }
    return input;
  }
  function renderProperties() {
    const base = state().base;
    function field(key, label, config = {}) {
      const wrap = element('div', undefined, 'field');
      const caption = element('label', label);
      const input = formInput(config.value ?? base[key], config);
      input.name = key;
      input.id = 'prop-' + key;
      caption.htmlFor = input.id;
      input.disabled = !writable() || config.readonly;
      input.onchange = safe(async () => {
        if (!input.reportValidity()) return;
        const value = config.number ? Number(input.value) : input.value;
        if (key === 'n') return resizeMap(Number(value));
        edit(entry => {
          entry.base[key] = key.endsWith('Roles') ? value.split(/[,，\s]+/).filter(Boolean) : value;
          if (key === 'challengeType') {
            entry.base.challenge = challengeNames[value];
            if (value === 'zones') zones?.ensure(entry);
            zones?.project(entry);
          }
        });
      });
      wrap.append(caption, input);
      return wrap;
    }
    function two(...columns) {
      const row = element('div', undefined, 'two');
      row.append(...columns);
      return row;
    }
    const options = Object.entries(challengeNames);
    const sizes = [3, 4, 5, 6, 7, 8].map(n => [n, n + ' × ' + n]);
    const difficulty = ['简单', '轻松', '普通', '挑战', '困难'].map((value, i) => [i + 1, '★'.repeat(i + 1) + ' ' + value]);
    const help = element('div', '基础通关 ≥60% · 三星 ≥90% 且用时 ≤70% 和挑战达成。石块计入分母，泉眼直接灌溉。', 'help');
    const rolePicker = element('div', undefined, 'row');
    rolePicker.id = 'role-picker';
    const extras = element('details', undefined, 'sectionlabel');
    extras.append(element('summary', '角色配置 / 挑战文字'),
      field('allowedRoles', '可用角色 ID'), field('recommendedRoles', '推荐角色 ID'), field('challenge', '挑战文字'));
    $('properties').replaceChildren(field('name', '关卡名称'),
      two(field('id', '关卡编号', { type: 'number', readonly: true }), field('difficulty', '难度', { options: difficulty, number: true })),
      field('biome', '场景主题', { options: Object.entries(biomeNames) }), field('theme', '空间主题 / 设计思路'),
      two(field('n', '画布尺寸', { options: sizes }), field('seed', '随机种子', { type: 'number', min: 0, max: 4294967295, number: true })),
      two(field('timeLimitSeconds', '倒计时（秒）', { type: 'number', min: 0.1, max: 300, step: 'any', number: true,
        value: base.timeLimitSeconds ?? (isLegacy() ? rules.freshRound(0, base.id - 1).base : '') }),
      field('discardLimit', '免费弃件', { options: [[2, '2 次']], value: 2, readonly: true })),
      field('challengeType', '三星挑战', { options }), field('tip', '提示文案', { lines: true }), help,
      element('div', '试玩角色', 'sectionlabel'), rolePicker, extras);
    renderRoles();
  }
  function renderRoles() {
    const base = state().base;
    const fixed = catalog.fixedRole(base);
    const available = catalog.allowedRoles(base).filter(i => (fixed == null || fixed === i) &&
      (!base.allowedRoles || base.allowedRoles.includes(catalog.ROLES[i].id)));
    if (!available.includes(selectedRole)) selectedRole = available[0] ?? 0;
    $('role-picker').replaceChildren(...catalog.ROLES.map((role, index) => {
      const item = button('', () => { selectedRole = index; renderRoles(); }, role.name + ' · ' + role.job);
      item.className = 'rolechoice' + (selectedRole === index ? ' selected' : '');
      item.setAttribute('aria-label', role.name + ' · ' + role.job);
      item.setAttribute('aria-pressed', String(selectedRole === index));
      item.disabled = !available.includes(index);
      item.append(visuals.actor(role.id), element('small', role.name));
      return item;
    }));
  }
  function selectTab(tab) {
    const tabs = { propTab: 'properties', zoneTab: 'zonesPanel', storyTab: 'advanced-controls', valTab: 'validation' };
    activeTab = tab;
    for (const [id, section] of Object.entries(tabs)) {
      $(id).classList.toggle('active', id === tab);
      $(id).setAttribute('aria-selected', String(id === tab));
      $(section).hidden = id !== tab;
    }
  }
  function renderStatus() {
    const proof = checks[selected]?.proof;
    const internal = checks[selected]?.internalProof;
    const review = checks[selected]?.review;
    const output = $('verification');
    const message = proof ? [proof.result.stars + ' 星', Math.round(proof.result.rate * 100) + '% 灌溉',
      proof.result.actions.length - 1 + ' 次操作', proof.result.seconds.toFixed(1) + ' 秒',
      review ? '已人工审核 · ' + review.name : '待人工审核'].join(' · ') : internal ?
      '基础规则回放通过。扩展分区仅供内部试玩。' : isLegacy() ? '从当前小游戏读取。' : '真实通关证明通过后，人工审核再导出发布包。';
    output.textContent = message;
    output.dataset.error = 'false';
    const card = element('div', undefined, 'report' + (proof || internal ? ' good' : ''));
    card.append(element('strong', proof || internal ? '真实操作证明通过' : '尚未验证'), element('p', message, 'subtle'));
    $('validation').replaceChildren(card);
    $('review').disabled = !proof || !writable();
    $('replayBtn').disabled = !(proof || internal);
  }
  function render() {
    const { base } = state();
    $('selection-title').textContent = '第 ' + base.id + ' 关 · ' + base.name;
    $('selection-meta').textContent = isLegacy() ? '只读' : base.status === 'draft' ? '设计草稿' : statuses[base.status];
    $('selection-meta').className = 'tag ' + (isLegacy() ? 'lock' : base.status === 'draft' ? 'warn' : '');
    $('selection-meta').title = base.levelRevision ? '修订 ' + base.levelRevision : '正式关卡';
    for (const id of ['save', 'queue-edit', 'generateQueue', 'resetQueue', 'rotateBtn', 'mirrorBtn', 'alignBtn', 'regionCopy'])
      $(id).disabled = !writable();
    for (const id of ['export', 'validate', 'history']) $(id).disabled = isLegacy();
    $('undo').disabled = !writable() || !history[selected]?.length;
    $('redo').disabled = !writable() || !redo[selected]?.length;
    $('regionPaste').disabled = !writable() || !clipboard;
    renderLibrary();
    renderPalette();
    renderBoard($('board'), base);
    renderQueue();
    renderProperties();
    renderStatus();
    zones?.render();
    advanced?.render();
    selectTab(activeTab);
  }
  function show(title, content, actions) {
    const dialog = $('dialog');
    const form = element('form');
    form.append(element('h2', title), ...content);
    const bar = element('div', undefined, 'actions');
    form.append(bar);
    return new Promise(resolve => {
      for (const [name, value] of actions) {
        const action = button(name, () => {
          if (value === null || form.reportValidity()) {
            choice = value;
            dialog.close();
          }
        });
        if (value !== null && name !== '删除') action.className = 'primary';
        bar.append(action);
      }
      let choice = null;
      form.onsubmit = event => event.preventDefault();
      dialog.onclose = () => resolve(choice);
      $('dialog-body').replaceChildren(form);
      dialog.showModal();
    });
  }
  function labeled(name, value, config = {}) {
    const label = element('label', name);
    const input = formInput(value, config);
    label.append(input);
    return { label, input };
  }
  async function create(copy) {
    const id = labeled('关号', nextId(), { type: 'number', min: 21, max: Number.MAX_SAFE_INTEGER });
    const n = labeled('画布边长', 6, { options: [3, 4, 5, 6, 7, 8].map(size => [size, size + ' × ' + size]) });
    let style = 'blank';
    const cards = element('div', undefined, 'create-options');
    const preview = element('div', undefined, 'create-preview');
    function template(kind, number, size) {
      const base = model.newBase(number, size, kind === 'filled');
      if (kind === 'stair') {
        for (const [r, c] of model.rectangle([0, 0], [size - 1, size - 1])) {
          if (Math.abs(r - c) <= 1) model.paint(base, r, c, 'field');
        }
      }
      if (kind === 'blank') setSources(base, []);
      return base;
    }
    function renderTemplates() {
      cards.replaceChildren(...[
        ['blank', '空白画布', '逐格绘制田地'],
        ['filled', '矩形田模板', '完整的普通田底图'],
        ['stair', '异形模板', '从阶梯形田地开始'],
      ].map(([kind, title, note]) => {
        const card = button('', () => { style = kind; renderTemplates(); });
        card.className = 'create-option' + (style === kind ? ' active' : '');
        card.append(thumbnail(template(kind, Number(id.input.value), Number(n.input.value))),
          element('strong', title), element('small', note));
        return card;
      }));
      preview.replaceChildren(thumbnail(template(style, Number(id.input.value), Number(n.input.value))),
        element('b', n.input.value + ' × ' + n.input.value + ' 画布'));
    }
    n.input.onchange = renderTemplates;
    renderTemplates();
    const choice = await show(copy ? '复制为新草稿' : '新建关卡', copy ? [id.label] :
      [cards, preview, id.label, n.label], [['取消', null], ['创建', true]]);
    if (!choice) return;
    const number = Number(id.input.value);
    if (!Number.isSafeInteger(number) || number < 21 || usedIds().includes(number)) {
      return notice('请指定一个未使用的关号', true);
    }
    let entry = model.record(template(style, number, Number(n.input.value)));
    if (copy?.base.id >= 21) entry = model.changeId(copy, number);
    else if (copy) {
      const { base } = copy;
      const round = rules.freshRound(0, base.id - 1, { rewards: [base.id] });
      entry.base = { ...model.newBase(number, base.n, true),
        ...Object.fromEntries(['name', 'theme', 'biome', 'tip', 'challenge', 'challengeType', 'difficulty',
          'rows', 'cols', 'source', 'sourceRow', 'sources', 'blocks', 'pre', 'bonusRow',
          'zones', 'horizontalRiver'].filter(key => key in base).map(key => [key, base[key]])),
        shape: base.shape.map(line => line.replace(/[^.]/g, 'f')), timeLimitSeconds: round.base,
        materialQueue: round.queue, initialPipes: Object.entries(round.pipes).map(([cell, pipe]) => {
          const [row, col] = rules.pos(cell);
          return { row, col, ...pipe };
        }),
      };
      entry = model.clone(entry);
    }
    drafts.set(number, entry);
    navigate(number);
  }
  function sameEntry(a, b) {
    return !!a && !!b && a.row === b.row && a.col === b.col && a.side === b.side;
  }
  function setSources(base, entries) {
    if (entries.length) { base.source = entries[0]; base.sourceRow = entries[0].row; }
    else { delete base.source; delete base.sourceRow; }
    if (entries.length > 1 || !entries.length) base.sources = entries;
    else delete base.sources;
  }
  function editEdge(base, entry, layer) {
    if (!validEntry(base, rules.levelTerrain(base), entry)) throw new Error('入口需要连接画布边缘的可铺田格。');
    const entries = sourceList(base);
    if (layer === 'bonus') {
      if (entries.some(item => sameEntry(item, entry))) throw new Error('这个外沿入口已用于水源。');
      base.bonusRow = entry.row;
    } else {
      if (entry.side === 'E' && entry.row === base.bonusRow) throw new Error('这个外沿入口已用于奖池。');
      if (typeof moveSource === 'number') entries[moveSource] = entry;
      else if (brush === 'source') entries[0] = entry;
      else entries.push(entry);
      if (entries.length > 4) throw new Error('最多支持四个外部水源。');
      setSources(base, entries);
    }
    moveSource = null;
  }
  async function waterMenu(index) {
    const { base } = state();
    const port = index === 'bonus' ? { side: 'E', row: base.bonusRow, col: base.n - 1 } : sourceList(base)[index];
    const row = element('div', undefined, 'row');
    row.append(visuals.asset('terrain/pool'), element('p', '方向 ' + port.side + ' · 入口 (' + port.row + ',' + port.col + ')'));
    const choice = await show(index === 'bonus' ? '奖励水池' : index ? '额外水源 ' + index : '主水源', [row],
      [['删除', 'remove'], ['取消', null], ['移动水源', 'move']]);
    if (choice === 'move') {
      chooseBrush(index === 'bonus' ? 'bonus' : index === 0 ? 'source' : 'extra');
      moveSource = index;
      renderBoard($('board'), state().base);
    } else if (choice === 'remove') {
      edit(({ base }) => {
        if (index === 'bonus') delete base.bonusRow;
        else { const next = sourceList(base); next.splice(index, 1); setSources(base, next); }
      });
    }
  }
  function chooseBrush(value) {
    brush = value;
    rectStart = rectHover = null;
    regionMode = null;
    moveSource = null;
    if (['source', 'extra', 'bonus', 'pre', 'zone'].includes(brush)) drawMode = 'brush';
    if (brush === 'zone') selectTab('zoneTab');
    renderPalette();
    renderBoard($('board'), state().base);
  }
  function renderPalette() {
    const labels = { field: '普通田地', rock: '石块', dry: '干裂田', tree: '树木', house: '房屋', high: '土坎',
      spring: '泉眼', terrainErase: '擦除地形 · 恢复田地', landErase: '擦除田地 · 变为空白',
      pipeErase: '擦除管件 · 保留地形', source: '主水源', extra: '添加水源', bonus: '奖励池', pre: '预铺件', zone: '划分区域' };
    const samples = { field: '≋', terrainErase: '↶', landErase: '⊘', pipeErase: '×', zone: '□' };
    function buttons(target, types) {
      $(target).replaceChildren(...types.map(type => {
        const item = button('', () => chooseBrush(type), labels[type]);
        item.className = 'brush' + (brush === type ? ' active' : '');
        item.dataset.brush = type;
        item.disabled = !writable() && type !== 'zone';
        item.setAttribute('aria-pressed', String(brush === type));
        const icon = samples[type] ? element('span', samples[type], type === 'field' ? 'sample' : 'sample ' + type) : type === 'pre' ?
          visuals.pipe(Number($('preMask').value) || 10, false, true) : visuals.asset('terrain/' +
            (['source', 'extra', 'bonus'].includes(type) ? 'pool' : type));
        item.append(icon, element('span', labels[type]));
        return item;
      }));
    }
    buttons('palette', ['field', 'rock', 'dry', 'tree', 'house', 'high', 'spring']);
    buttons('erasers', ['terrainErase', 'landErase', 'pipeErase']);
    buttons('special', ['source', 'extra', 'bonus', 'pre', 'zone']);
    $('preField').hidden = brush !== 'pre';
    for (const [id, mode] of [['modePen', 'brush'], ['modeRect', 'rectangle'], ['modeFill', 'fill']]) {
      $(id).classList.toggle('active', drawMode === mode && !regionMode && !waterMode() && brush !== 'zone');
      $(id).disabled = !writable();
    }
    $('regionCopy').classList.toggle('active', regionMode === 'copy');
    $('regionPaste').classList.toggle('active', regionMode === 'paste');
    $('coordBtn').setAttribute('aria-pressed', String(coords));
    $('brushHelp').textContent = { source: '点外侧的＋设置或替换主水源。', extra: '点外侧的＋添加独立水源（最多四个）。',
      bonus: '奖励池连接右侧田地。', terrainErase: '擦除特殊地形，恢复普通田地。', landErase: '擦掉田地及该格预铺件。',
      pipeErase: '只擦除预铺水渠。', pre: '选择朝向，再点可铺田格。', zone: '在分区页选择矩形或自由选格。' }[brush] ||
      labels[brush] + ' · 可单击或拖画。';
    $('mapGuide').textContent = isLegacy() ? '只读关卡 · 复制为草稿后可编辑。' : regionMode === 'copy' ?
      '区域复制：点击两个对角格，复制地形与预铺件。' : regionMode === 'paste' ?
      '区域粘贴：点击目标左上角，会覆盖目标地形和预铺件。' : waterMode() ?
      '水源：点击外缘半透明「＋」放置水池，点击已有水池可移动或删除。' : brush === 'zone' ?
      '分区：用矩形或自由选格划分灌溉区域。' : brush === 'pre' ? '选定朝向，将预铺件放入可铺田格。' :
      ({ brush: '画笔：单击 / 拖画；石块、树木等用擦除地形还原，擦除田地变为空白。',
        rectangle: '矩形：点击两个对角格，应用当前画笔。', fill: '连通填充：应用到正交相连的同类地形。' })[drawMode];
  }
  function layerEdit(entry, cells) {
    const { base } = entry;
    for (const [row, col] of cells) {
      const old = model.terrainAt(base, row, col);
      if (brush === 'terrainErase' && ['field', 'void'].includes(old)) continue;
      if (brush === 'pre' && !['field', 'dry'].includes(old)) throw new Error('预铺件只能放入可铺田格。');
      const terrain = { landErase: 'void', terrainErase: 'field' }[brush] || brush;
      if (!['pre', 'pipeErase'].includes(brush)) model.paint(base, row, col, terrain);
      if (['pre', 'pipeErase'].includes(brush) || !['field', 'dry'].includes(terrain)) {
        base.initialPipes = base.initialPipes.filter(item => item.row !== row || item.col !== col);
      }
      if (brush === 'pre') base.initialPipes.push({ row, col, mask: Number($('preMask').value), source: 'pre' });
      base.pre = base.initialPipes.length;
    }
  }
  function paintAt(key) {
    if (!writable() || !key) return;
    const point = rules.pos(key);
    if (regionMode === 'paste') {
      edit(({ base }) => design.pasteArea(base, clipboard, ...point));
      regionMode = null;
      renderPalette();
      return;
    }
    if (waterMode()) return notice('请点田格外侧的入口。', true);
    if (brush === 'zone') return zones?.paint(point);
    if (regionMode === 'copy' || drawMode === 'rectangle') {
      if (!rectStart) {
        rectStart = rectHover = point;
        notice('请选择另一个对角格。');
        renderBoard($('board'), state().base);
        return;
      }
      const first = rectStart;
      rectStart = rectHover = null;
      if (regionMode === 'copy') {
        clipboard = design.copyArea(state().base, first, point);
        regionMode = null;
        render();
        notice('区域已复制。点击「粘贴区域」并选择目标左上角。');
      } else edit(entry => layerEdit(entry, model.rectangle(first, point)));
    } else if (drawMode === 'fill') {
      edit(entry => layerEdit(entry, model.fill(entry.base, ...point)));
    } else if (gesture) {
      if (gesture.visited.has(key)) return;
      const from = gesture.last || point;
      const cells = design.line(from, point).filter(cell => !gesture.visited.has(rules.key(...cell)));
      for (const cell of cells) gesture.visited.add(rules.key(...cell));
      gesture.last = point;
      layerEdit(gesture.entry, cells);
      renderBoard($('board'), gesture.entry.base);
    } else edit(entry => layerEdit(entry, [point]));
  }
  function endGesture() {
    if (!gesture) return;
    const { entry } = gesture;
    gesture = null;
    commit(entry);
    renderBoard($('board'), state().base);
  }
  async function resizeMap(n) {
    const { base } = state();
    if (!Number.isInteger(n) || n < 3 || n > 8 || n === base.n) return;
    const outside = (r, c) => r >= n || c >= n;
    if (n < base.n && !await show('调整画布尺寸', [element('p', '缩小画布会裁掉右侧和下侧超出的内容，可撤销。')],
      [['确认调整', true], ['取消', null]])) { renderProperties(); return; }
    edit(entry => {
      const { base, extension } = entry;
      base.shape = Array.from({ length: n }, (_, row) => (base.shape[row] || '').slice(0, n).padEnd(n, '.'));
      base.n = n;
      base.rows = Math.min(n, base.rows);
      base.cols = Math.min(n, base.cols);
      base.blocks = base.blocks.filter(([r, c]) => !outside(r, c));
      base.initialPipes = base.initialPipes.filter(p => !outside(p.row, p.col));
      base.pre = base.initialPipes.length;
      setSources(base, sourceList(base).filter(port => !outside(port.row, port.col)));
      if (base.bonusRow >= n) delete base.bonusRow;
      if (base.zones) base.zones = base.zones.filter(zone => !outside(zone.rect[0], zone.rect[1]))
        .map(zone => ({ ...zone, rect: zone.rect.map(edge => Math.min(n - 1, edge)) }));
      if (extension) extension.zones.forEach(zone => { zone.cells = zone.cells.filter(k => !outside(...rules.pos(k))); });
      if (extension?.zones.length) zones?.project(entry);
    });
  }
  async function importValues(value) {
    const entries = model.readImport(value);
    const decisions = [];
    const seen = new Map(drafts);
    const claimed = new Set([...usedIds(), ...entries.map(entry => entry.base.id)]);
    for (const entry of entries) {
      const id = entry.base.id;
      let temporary = entry;
      if (seen.has(id)) {
        const copy = labeled('复制时指定新关号', nextId(), { type: 'number', min: 21, max: Number.MAX_SAFE_INTEGER });
        const actions = [['复制到指定号', 'copy'], ['取消整批导入', null]];
        if (seen.get(id).base.status === 'draft') actions.unshift(['明确替换草稿', 'replace']);
        const choice = await show('关号 ' + id + ' 已存在', [element('p', '本地修订 ' +
          seen.get(id).base.levelRevision + ' · 导入修订 ' + entry.base.levelRevision), copy.label], actions);
        if (!choice) return notice('已取消，草稿库保持原样。');
        if (choice === 'copy') {
          const target = Number(copy.input.value);
          if (claimed.has(target)) throw new Error('复制关号已被占用，导入未写入');
          claimed.add(target);
          temporary = model.changeId(entry, target);
        }
        decisions.push({ mode: choice, id: temporary.base.id });
      }
      seen.set(temporary.base.id, temporary);
    }
    const after = model.resolveImport(drafts, entries, () => decisions.shift());
    const changed = [...after].filter(([id, entry]) => !drafts.has(id) || JSON.stringify(drafts.get(id)) !== JSON.stringify(entry));
    for (const [id] of changed) {
      if (drafts.has(id)) history[id] = [...(history[id] || []), drafts.get(id)].slice(-16);
      delete checks[id];
      delete redo[id];
    }
    drafts = after;
    navigate(changed[0]?.[0] || entries[0].base.id);
    notice('导入 ' + entries.length + ' 条，写入 ' + changed.length + ' 条配置。');
  }
  function download(value, name) {
    downloadBlob(new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' }), name);
  }
  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = element('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function digest(entry) {
    const bytes = new TextEncoder().encode(model.signature(entry));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }
  async function json(url, options) {
    const response = await fetch(url, options);
    const value = await response.json();
    if (!response.ok) throw new Error(value.error || response.status);
    return value;
  }
  let references;
  async function verify(actions) {
    const entry = state(), id = selected, identity = model.signature(entry);
    const output = $('verification');
    delete checks[id];
    renderStatus();
    model.validate(entry);
    const internal = entry.base.challengeType === 'zones' && entry.extension?.requiresExtendedZoneScoring;
    const base = internal ? advanced.trialBase(entry) : model.baseCandidate(entry, true).base;
    output.textContent = '正在运行真实规则验证…';
    let result;
    if (actions) result = engine.replay(bundle.scope(), base, actions);
    else if (generatedProof?.signature === identity) result = engine.replay(bundle.scope(), base, generatedProof.actions);
    else {
      references ||= Promise.all([json('/seed-levels.json'), json('/reference-proofs.json')]);
      const [original, proofs] = await references;
      const seed = original.find(level => level.id === id);
      const reference = proofs.find(proof => proof.id === id);
      if (seed && reference && model.signature(model.record(seed)) === model.signature(model.record(base))) {
        result = engine.replay(bundle.scope(), base, reference.actions);
      } else result = advanced?.findGeneratedProof(entry) || engine.tryProof(bundle.scope, base);
    }
    if (!result?.passed) {
      save();
      output.textContent = result ? '当前路线未达到通关标准。' : '结构通过，有限搜索未取得证明 · unknown';
      $('validation').replaceChildren(element('div', output.textContent, 'report bad'));
      return;
    }
    const hash = await digest(entry);
    if (!drafts.has(id) || model.signature(drafts.get(id)) !== identity) return;
    checks[id] = { [internal ? 'internalProof' : 'proof']: { hash, ruleVersion: bundle.ruleVersion, result } };
    save();
    renderStatus();
  }
  function clearReplay(draw = true) {
    clearInterval(replayTimer);
    replayTimer = null;
    replayState = null;
    if (draw) renderBoard($('board'), state().base);
  }
  function startReplay() {
    const { proof: official, internalProof } = checks[selected] || {};
    const proof = official || internalProof;
    if (!proof || proof.ruleVersion !== bundle.ruleVersion) throw new Error('请先校验当前修订。');
    const base = official ? model.baseCandidate(state(), true).base : advanced.trialBase(state());
    clearReplay(false);
    const game = engine.createTrial(bundle.scope(), base);
    replayState = { game, steps: {} };
    let index = 0;
    renderBoard($('board'), base);
    replayTimer = setInterval(() => {
      const action = proof.result.actions[index++];
      if (!action) {
        clearInterval(replayTimer);
        replayTimer = null;
        notice('回放完成。');
        return;
      }
      game.tick(action.ms ?? (index === 1 ? 0 : 1600));
      if (action.op === 'place' || action.op === 'undo') {
        const cell = rules.key(action.row, action.col);
        game.dispatch('cell', { cell });
        if (action.op === 'place') replayState.steps[cell] = index;
        else delete replayState.steps[cell];
      } else game.dispatch(action.op);
      renderBoard($('board'), base);
    }, 160);
  }
  function reportError(error) {
    $('verification').textContent = error.message;
    $('verification').dataset.error = 'true';
    const [field, number] = /^([a-zA-Z]+)\[(\d+)\]/.exec(error.message)?.slice(1) || [];
    const base = state().base, item = base[field]?.[Number(number)];
    const cell = field === 'blocks' && item ? item.slice(0, 2) :
      field === 'initialPipes' && item ? [item.row, item.col] : null;
    const report = element('div', error.message, 'report bad');
    if (cell) report.append(button('地图定位', () => {
      validationLocation = rules.key(...cell);
      renderBoard($('board'), base);
    }));
    $('validation').replaceChildren(report);
  }
  async function recordReview() {
    const entry = state();
    const proof = checks[selected]?.proof;
    if (!proof || proof.hash !== await digest(entry) || proof.ruleVersion !== bundle.ruleVersion) {
      throw new Error('证明已失效，须重新验证');
    }
    const reviewer = labeled('审核人', '');
    reviewer.input.required = true;
    const note = labeled('人工试玩记录及结论', '', { lines: true });
    note.input.required = true;
    const accept = await show('登记人工试玩与审核', [reviewer.label, note.label],
      [['确认人工试玩通过', true], ['取消', null]]);
    if (!accept) return;
    if (!reviewer.input.value.trim() || !note.input.value.trim()) throw new Error('需要填写审核人与人工试玩记录');
    checks[entry.base.id].review = {
      name: reviewer.input.value.trim(), note: note.input.value.trim(), at: new Date().toISOString(),
      hash: proof.hash, ruleVersion: bundle.ruleVersion,
    };
    entry.base.status = 'reviewed';
    save();
    render();
  }
  async function exportCandidate() {
    const rows = [];
    const candidates = [];
    for (const entry of [...drafts.values()].sort((a, b) => a.base.id - b.base.id)) {
      const { proof, review } = checks[entry.base.id] || {};
      if (entry.base.status !== 'reviewed' || !proof?.result.passed || !review ||
        proof.ruleVersion !== bundle.ruleVersion || review.ruleVersion !== bundle.ruleVersion) continue;
      const hash = await digest(entry);
      if (proof.hash !== hash || review.hash !== hash) continue;
      const row = element('label', undefined, 'publishrow');
      try {
        const { exclusions } = model.baseCandidate(entry, true);
        const input = element('input');
        input.type = 'checkbox';
        input.checked = true;
        row.append(input, element('span', entry.base.id + ' · ' + entry.base.name + ' · r' + entry.base.levelRevision));
        candidates.push({ entry, proof, review, exclusions, input });
      } catch (error) {
        row.append(element('span', entry.base.id + ' · ' + error.message, 'danger'));
      }
      rows.push(row);
    }
    if (!await show('导出关卡发布包', rows.length ? rows : [
      element('div', '暂无可导出的候选。先完成校验和人工试玩审核。', 'help'),
    ], candidates.length ? [['取消', null], ['导出所选候选', true]] : [['关闭', null]])) return;
    const selected = candidates.filter(item => item.input.checked);
    if (!selected.length) throw new Error('请选择至少一个关卡。');
    const exclusions = selected.filter(item => item.exclusions.length);
    if (exclusions.length && !await show('仅基础数据兼容导出', exclusions.map(item =>
      element('p', item.entry.base.id + ' 关将排除 ' + item.exclusions.join('、') + '。完整扩展继续保存在草稿。')),
    [['取消', null], ['确认仅基础数据', true]])) return;
    const response = await fetch('/write-candidate-zip', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidates: selected.map(({ entry, proof, review, exclusions }) =>
        ({ entry, proof, review, confirmed: exclusions.length > 0 })) }),
    });
    if (!response.ok) throw new Error((await response.json()).error);
    const { id, levelRevision } = selected[0].entry.base;
    downloadBlob(await response.blob(), selected.length === 1 ? 'level_' + id + '_r' + levelRevision + '_candidate.zip' :
      'canal-level-candidates.zip');
  }

  function startTrial() {
    const entry = model.clone(state());
    if (entry.base.id >= 21) model.validate(entry);
    const config = advanced?.trialBase(entry) || (entry.base.id < 21 ? entry.base : model.baseCandidate(entry, true).base);
    trial = { game: engine.createTrial(bundle.scope(), config, { role: selectedRole }), entry,
      actions: [], milliseconds: 0, lastAction: 0, verified: true, frozen: false, untimed: false };
    $('trial-timer').textContent = '计时：开启';
    $('trial-title').textContent = '试玩 · 第 ' + entry.base.id + ' 关 · ' + entry.base.name;
    if (!$('trial').open) $('trial').showModal();
    advanced?.startTrial(trial);
    renderTrial(true);
  }
  function trialAction(type, cell) {
    if (!trial || trial.frozen) return;
    const { game } = trial;
    const round = game.state.round;
    const action = type === 'undo' ? 'cell' : type;
    const coords = type === 'undo' ? round.last?.k : cell;
    if (action === 'cell' && !coords) return;
    const before = {
      place: coords && round.pipes[coords], mask: round.queue[0], discards: round.discardUsed,
      result: !!round.result, started: round.started, streak: round.streak,
    };
    game.dispatch(action, coords ? { cell: coords } : undefined);
    let step;
    if (action === 'cell') {
      const [row, col] = rules.pos(coords);
      if (!before.place && round.pipes[coords]?.source === 'hand') {
        step = { op: 'place', row, col, mask: round.pipes[coords].mask };
      } else if (before.place && !round.pipes[coords]) step = { op: 'undo', row, col, mask: before.place.mask };
    } else if (type === 'discard' && round.discardUsed > before.discards) {
      step = { op: 'discard', mask: before.mask };
    } else if (type === 'flow' && !before.result && round.result) step = { op: 'flow' };
    if (type === 'skill' || round.skillUsed) trial.verified = false;
    if (step) {
      step.ms = trial.milliseconds - trial.lastAction;
      trial.lastAction = trial.milliseconds;
      trial.actions.push(step);
    }
    advanced?.onAction(trial, type, coords, before, step);
    renderTrial(true);
  }
  function renderTrial(board) {
    if (!trial) return;
    const { state: live } = trial.game;
    const r = live.round;
    $('trial-lesson').hidden = live.overlay !== 'lesson';
    $('trial-state').textContent = Math.ceil(r.remaining) + ' 秒 · 剩余弃件 ' + r.discards + ' · ' +
      (live.speech || '点选田格开始');
    const extra = advanced?.trialResult(trial) || '';
    $('trial-result').textContent = r.result ? (r.result.passed ? '通关成功' : '灌溉不足') + ' · ' +
      Math.round(r.result.rate * 100) + '% 灌溉 · ' + r.result.stars + ' 星 · ' + r.result.points + ' 分' :
      '点击空田格铺设，再次点击最后一件可撤回。';
    if (extra) $('trial-result').textContent += ' · ' + extra;
    $('trial-proof').disabled = !(r.result && trial.verified && trial.entry.base.id >= 21 && trial.actions.at(-1)?.op === 'flow');
    if (board) {
      $('trial-character').setAttribute('aria-label', catalog.ROLES[r.role].name);
      const role = catalog.ROLES[r.role];
      $('trial-character').replaceChildren(visuals.actor(role.id), element('span', '出战：' + role.name));
      renderBoard($('trial-board'), r.level, r);
      previewQueue($('trial-queue'), r.queue);
    }
  }
  function safe(fn) {
    return async (...args) => {
      try { await fn(...args); } catch (error) { notice(error.message, true); }
    };
  }

  for (const mask of [10, 5, 3, 6, 12, 9, 7, 14, 13, 11, 15]) option($('preMask'), mask, rules.NAMES[mask]);
  $('preMask').onchange = () => { selectedMask = Number($('preMask').value); renderPalette(); };
  $('rules-version').textContent = '正式规则指纹 ' + bundle.ruleVersion.slice(0, 12);
  $('search').oninput = renderLibrary;
  $('library-filters').onclick = safe(async () => {
    const status = labeled('状态', filters.status, { options: [['', '全部'], ...Object.entries(statuses)] });
    const biome = labeled('场景', filters.biome, { options: [['', '全部'], ...Object.entries(biomeNames)] });
    const difficulty = labeled('难度', filters.difficulty, { options: [['', '全部'], ...[1, 2, 3, 4, 5].map(n => [n, n + ' 星'])] });
    if (!await show('筛选关卡库', [status.label, biome.label, difficulty.label], [['取消', null], ['应用', true]])) return;
    filters = { status: status.input.value, biome: biome.input.value, difficulty: difficulty.input.value };
    renderLibrary();
  });
  $('new').onclick = safe(() => create());
  $('copy').onclick = safe(() => create(state()));
  $('undo').onclick = safe(() => reverse('undo'));
  $('redo').onclick = safe(() => reverse('redo'));
  $('save').onclick = safe(() => { save(); notice('当前草稿已保存到此浏览器。'); });
  $('backup').onclick = safe(async () => {
    const choice = await show('批量导出', [element('p', '可备份全部草稿，或只导出通过结构校验的 V3 配置。')],
      [['取消', null], ['备份全部草稿', 'all'], ['导出有效配置', 'valid']]);
    if (!choice) return;
    const values = [...drafts.values()].filter(entry => {
      if (choice === 'all') return true;
      try { model.validate(entry); return true; } catch { return false; }
    });
    if (!values.length) throw new Error('没有符合条件的草稿。');
    download(values.map(entry => entry.extension ? model.full(entry) : entry.base), 'canal-drafts.json');
  });
  $('export').onclick = safe(async () => {
    const entry = state();
    const choice = await show('导出配置', [element('p', 'V3 配置保留完整的分区和剧情，基础 JSON 用于小游戏兼容联调。')],
      [['取消', null], ['导出基础 JSON', 'base'], ['导出 V3 配置', 'full']]);
    if (!choice) return;
    if (choice === 'full') {
      model.validate(entry);
      return download(model.full(entry), 'level_' + selected + '_r' + entry.base.levelRevision + '_v3.json');
    }
    const { base, exclusions } = model.baseCandidate(entry, true);
    if (exclusions.length && !await show('仅基础数据兼容导出', [
      element('p', '基础 JSON 将排除 ' + exclusions.join('、') + '。完整扩展继续保存在草稿。'),
    ], [['确认仅基础数据', true], ['取消', null]])) return;
    download(base, 'level_' + selected + '.json');
  });
  $('candidate').onclick = safe(exportCandidate);
  $('review').onclick = safe(recordReview);
  $('history').onclick = safe(async () => {
    const snapshots = [...(history[selected] || [])].reverse();
    if (!snapshots.length) return show('修订记录', [element('p', '尚无历史修订。当前为 r' + state().base.levelRevision, 'help')], [['关闭', null]]);
    const revision = labeled('选择要恢复的修订', 0, {
      options: snapshots.map(({ base }, i) => [i, 'r' + base.levelRevision + ' · ' + base.name + ' · ' + statuses[base.status]]),
    });
    const content = [element('p', '恢复将创建新草稿修订，并保留现有历史。', 'help'), revision.label];
    if (!await show('修订记录 · 第 ' + selected + ' 关', content, [['关闭', null], ['恢复所选修订', true]])) return;
    const source = model.clone(snapshots[Number(revision.input.value)]);
    edit(entry => Object.assign(entry, source));
  });
  $('validate').onclick = safe(async () => {
    selectTab('valTab');
    try { await verify(); } catch (error) { reportError(error); throw error; }
  });
  $('replayBtn').onclick = safe(startReplay);
  $('clearPreview').onclick = () => clearReplay();
  $('seed-batch').onclick = safe(async () => importValues(await json('/seed-levels.json')));
  $('import-button').onclick = () => $('import').click();
  $('import').onchange = safe(async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    await importValues(file.name.toLowerCase().endsWith('.zip') ?
      await json('/read-candidate-zip', { method: 'POST', body: file }) : JSON.parse(await file.text()));
  });
  $('queue-replace').onclick = () => { queueReplace = !queueReplace; renderQueue(); };
  $('queue-edit').onclick = safe(async () => {
    const value = labeled('固定顺序 mask，以逗号或空格分开', state().base.materialQueue.join(', '), { lines: true });
    if (!await show('固定队列', [value.label], [['保存顺序', true], ['取消', null]])) return;
    const queue = value.input.value.split(/[,，\s]+/).filter(Boolean).map(Number);
    if (queue.some(mask => !rules.MASKS.includes(mask))) throw new Error('队列包含非法 mask。');
    edit(({ base }) => { base.materialQueue = queue; });
  });
  $('generateQueue').onclick = safe(async () => {
    const { queue, result } = design.queueFor(bundle.scope, state());
    edit(({ base }) => { base.materialQueue = queue; });
    generatedProof = { signature: model.signature(state()), actions: result.actions };
    await verify();
    notice('已生成 ' + queue.length + ' 件材料，并通过真实回放。');
  });
  $('resetQueue').onclick = safe(async () => {
    if (!await show('清空材料队列', [element('p', '可以撤销，或由地图重新生成。')], [['取消', null], ['清空', true]])) return;
    edit(({ base }) => { base.materialQueue = []; selectedQueue = null; });
  });
  for (const id of ['propTab', 'zoneTab', 'storyTab', 'valTab']) $(id).onclick = () => selectTab(id);
  for (const [id, mode] of [['modePen', 'brush'], ['modeRect', 'rectangle'], ['modeFill', 'fill']]) $(id).onclick = () => {
    if (waterMode() || ['pre', 'zone'].includes(brush)) chooseBrush('field');
    drawMode = mode;
    regionMode = null;
    rectStart = rectHover = null;
    renderPalette();
    renderBoard($('board'), state().base);
  };
  for (const [id, kind] of [['rotateBtn', 'rotate'], ['mirrorBtn', 'mirror']]) $(id).onclick = safe(async () => {
    if (state().base.bonusRow != null && !await show('变换地图', [
      element('p', '基础协议的奖池只能在右边。继续后会移除奖池及其挑战，可以撤销。'),
    ], [['取消', null], ['继续', true]])) return;
    edit(entry => design.transform(entry, kind));
  });
  $('alignBtn').onclick = safe(() => {
    edit(entry => { if (!design.align(entry)) notice('田地已贴近画布外缘。'); });
  });
  for (const [id, mode] of [['regionCopy', 'copy'], ['regionPaste', 'paste']]) $(id).onclick = () => {
    regionMode = mode;
    rectStart = rectHover = null;
    renderPalette();
    renderBoard($('board'), state().base);
  };
  $('coordBtn').onclick = () => { coords = !coords; renderPalette(); renderBoard($('board'), state().base); };
  for (const [id, step] of [['minus', -.1], ['plus', .1]]) $(id).onclick = () => {
    zoom = Math.min(1.4, Math.max(.7, zoom + step));
    renderBoard($('board'), state().base);
  };
  window.addEventListener('resize', () => {
    renderBoard($('board'), state().base);
    if (trial) renderTrial(true);
  });
  $('board').onpointerdown = safe(event => {
    const key = event.target.closest('[data-cell]')?.dataset.cell;
    if (event.button !== 0 || !key || !writable()) return;
    clearReplay(false);
    if (drawMode === 'brush' && !regionMode && !waterMode() && !['pre', 'zone'].includes(brush)) {
      gesture = { entry: model.clone(state()), visited: new Set(), last: null };
    }
    paintAt(key);
  });
  $('board').onpointermove = safe(event => {
    const key = document.elementFromPoint(event.clientX, event.clientY)?.closest('#board [data-cell]')?.dataset.cell;
    if (!key) return;
    const terrain = rules.levelTerrain(state().base);
    $('coordinates').textContent = key + ' · ' + terrainNames[terrain[key] || 'field'] + ' · ' +
      (rules.countsAsLand(terrain[key]) ? '计入分母' : '不计分母');
    if (gesture) paintAt(key);
    else if (rectStart && rectHover?.join(',') !== key) { rectHover = rules.pos(key); renderBoard($('board'), state().base); }
  });
  $('board').onkeydown = safe(event => {
    if (!event.target.dataset.cell || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    paintAt(event.target.dataset.cell);
  });
  window.addEventListener('pointerup', safe(endGesture));
  window.addEventListener('pointercancel', safe(endGesture));
  window.addEventListener('blur', safe(endGesture));
  $('play').onclick = safe(startTrial);
  $('trial-restart').onclick = safe(startTrial);
  $('trial-close').onclick = () => $('trial').close();
  $('trial-timer').onclick = () => {
    if (!trial) return;
    trial.untimed = !trial.untimed;
    if (trial.untimed) trial.verified = false;
    $('trial-timer').textContent = trial.untimed ? '计时：关闭（调试）' : '计时：开启';
    renderTrial(false);
  };
  $('trial').onclose = () => { trial = null; };
  for (const name of ['flow', 'discard', 'undo', 'skill', 'lesson']) $('trial-' + name).onclick = safe(() => trialAction(name));
  $('trial-proof').onclick = safe(async () => {
    const actions = model.clone(trial.actions);
    await verify(actions);
    $('trial').close();
  });
  let lastFrame = performance.now();
  setInterval(() => {
    const now = performance.now(), delta = now - lastFrame;
    lastFrame = now;
    if (!trial || trial.frozen || trial.untimed || document.hidden) return;
    const r = trial.game.state.round;
    const before = r.remaining;
    if (r.started && !r.ended && !trial.game.state.overlay) trial.milliseconds += delta;
    trial.game.tick(delta);
    advanced?.onTick(trial, before);
    if (r.remaining !== before) renderTrial(!!r.result);
  }, 100);
  zones = window.installCanalZones({ $, state, edit, writable, render, notice, show, labeled, element, button, safe, model, rules,
    chooseBrush, draw: () => renderBoard($('board'), state().base) });
  if (window.installCanalAdvanced) advanced = window.installCanalAdvanced({
    $, bundle, rules, model, engine, state, edit, writable, render, notice, show, labeled, element,
    button, option, safe, importValues, usedIds, nextId, renderTrial,
    library: () => [...legacy.values(), ...drafts.values()],
  });
  render();
})().catch(error => { document.getElementById('notice').textContent = error.message; });
