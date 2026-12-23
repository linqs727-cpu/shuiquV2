'use strict';

window.installCanalZones = function install(ctx) {
  const { $, state, edit, writable, render, draw, chooseBrush, element, button, labeled, show, safe, model, rules, notice } = ctx;
  const colors = ['#e4bd55', '#72bd9e', '#8baedf', '#e5a080', '#bc9be1', '#87c8cf', '#e0a6ce', '#b8cc6f'];
  let selected = null;
  let mode = 'rect';
  let anchor = null;
  let visible = true;

  function baseZones(base) {
    return (base.zones || []).map(({ name, rect }, index) => ({
      id: 'base-' + (index + 1), name, target: 80, color: colors[index % colors.length],
      cells: model.rectangle(rect.slice(0, 2), rect.slice(2)).filter(([r, c]) => base.shape[r]?.[c] !== '.')
        .map(cell => rules.key(...cell)),
    }));
  }
  function ensure(entry) {
    if (!entry.extension) entry.extension = model.emptyExtension(entry.base);
    if (!entry.extension.zones.length) entry.extension.zones = baseZones(entry.base);
    return entry.extension;
  }
  function project(entry) {
    const ext = entry.extension;
    if (!ext) return;
    if (entry.base.challengeType !== 'zones') {
      ext.requiresExtendedZoneScoring = false;
      return;
    }
    const rects = ext.zones.map(z => z.cells.length && z.target === 80 && model.rectangular(z));
    ext.requiresExtendedZoneScoring = rects.some(rect => !rect);
    if (!rects.length || ext.requiresExtendedZoneScoring) delete entry.base.zones;
    else entry.base.zones = ext.zones.map((z, index) => ({ name: z.name, rect: rects[index] }));
  }
  function list(entry) {
    return entry?.extension?.zones.length ? entry.extension.zones : entry ? baseZones(entry.base) : [];
  }
  function add(entry) {
    const ext = ensure(entry);
    if (ext.zones.length >= 12) throw new Error('每关最多 12 个分区。');
    let n = ext.zones.length + 1;
    while (ext.zones.some(z => z.id === 'z' + n)) n++;
    const zone = { id: 'z' + n, name: '区域 ' + n, color: colors[(n - 1) % colors.length], target: 80, cells: [] };
    ext.zones.push(zone);
    selected = zone.id;
    return zone;
  }
  function paint(point) {
    if (mode === 'rect' && !anchor) {
      anchor = point;
      draw();
      notice('再点另一个对角格。');
      return;
    }
    const cells = mode === 'rect' ? model.rectangle(anchor, point) : [point];
    anchor = null;
    edit(entry => {
      const ext = ensure(entry);
      const zone = ext.zones.find(z => z.id === selected) || (mode === 'erase' ? null : add(entry));
      if (!zone) throw new Error('请选择要擦除的分区。');
      const next = new Set(zone.cells);
      for (const [r, c] of cells) {
        const cell = rules.key(r, c);
        if (mode === 'erase') next.delete(cell);
        else if (entry.base.shape[r][c] === 'f') next.add(cell);
      }
      zone.cells = [...next].sort();
      project(entry);
    });
    draw();
  }
  async function configure(zone) {
    const name = labeled('区域名称', zone.name);
    const color = labeled('区域颜色', zone.color, { type: 'color' });
    const target = labeled('目标灌溉率 (%)', zone.target, { type: 'number', min: 1, max: 100 });
    name.input.required = true;
    name.input.maxLength = 24;
    if (!await show('设置灌溉分区', [name.label, color.label, target.label], [['取消', null], ['保存', true]])) return;
    edit(entry => {
      const item = ensure(entry).zones.find(z => z.id === zone.id);
      Object.assign(item, { name: name.input.value.trim(), color: color.input.value, target: Number(target.input.value) });
      project(entry);
    });
  }
  function renderZones() {
    const value = state(), regionList = list(value);
    const target = $('zonesPanel');
    const intro = element('div', undefined, 'panel-intro');
    const heading = element('div');
    heading.append(element('h3', '灌溉分区'), element('p', '每片田独立指定形状、颜色与灌溉目标。', 'mini'));
    const create = button('＋ 新建', safe(() => {
      edit(entry => { add(entry); project(entry); });
      mode = 'rect';
      chooseBrush('zone');
    }));
    create.className = 'primary';
    create.disabled = !writable();
    intro.append(heading, create);
    function toggle(title, checked, action, disabled) {
      const label = element('label', undefined, 'zone-toggle');
      const input = element('input');
      input.type = 'checkbox';
      input.checked = checked;
      input.disabled = disabled;
      input.onchange = safe(() => action(input.checked));
      label.append(input, document.createTextNode(title));
      return label;
    }
    const apply = toggle('启用分区三星挑战', value.base.challengeType === 'zones', on => edit(entry => {
      entry.base.challengeType = on ? 'zones' : 'none';
      entry.base.challenge = on ? '各区达到设定目标' : '无额外挑战';
      if (on) ensure(entry);
      project(entry);
    }), !writable());
    const visibility = toggle('在地图展示分区颜色', visible, on => { visible = on; draw(); });
    const tools = element('div', undefined, 'zone-tools');
    for (const [key, name] of [['rect', '矩形框选'], ['free', '自由选格'], ['erase', '擦除分区']]) {
      const item = button(name, () => { mode = key; anchor = null; chooseBrush('zone'); renderZones(); });
      item.dataset.zoneMode = key;
      item.disabled = !writable();
      item.classList.toggle('active', mode === key);
      tools.append(item);
    }
    const terrain = rules.levelTerrain(value.base);
    const cards = regionList.map(zone => {
      const card = element('div', undefined, 'zone-card' + (zone.id === selected ? ' selected' : ''));
      card.style.setProperty('--zc', zone.color);
      const label = element('div', undefined, 'zone-title');
      label.append(element('span', undefined, 'zone-dot'), element('b', zone.name),
        element('span', undefined, 'spacer'), element('strong', zone.target + '%'));
      const land = zone.cells.filter(cell => rules.countsAsLand(terrain[cell])).length;
      const controls = element('div', undefined, 'zone-actions');
      const select = button('选中编辑', () => { selected = zone.id; anchor = null; chooseBrush('zone'); renderZones(); });
      const settings = button('名称 / 颜色 / 目标', safe(() => configure(zone)));
      const remove = button('删除', safe(async () => {
        if (!await show('删除分区', [element('p', zone.name + ' 的区域配置将移除，田地和管件将保留。')],
          [['取消', null], ['删除', true]])) return;
        edit(entry => {
          const ext = ensure(entry);
          ext.zones = ext.zones.filter(item => item.id !== zone.id);
          if (!ext.zones.length) delete entry.base.zones;
          selected = null;
          project(entry);
        });
      }));
      for (const action of [select, settings, remove]) action.disabled = !writable();
      controls.append(select, settings, remove);
      card.append(label, element('div', zone.cells.length + ' 格 · 灌溉分母 ' + land, 'mini'), controls);
      return card;
    });
    if (!cards.length) cards.push(element('div', '还没有分区，选择矩形或自由选格开始。', 'empty-small'));
    const occupied = regionList.flatMap(zone => zone.cells);
    if (new Set(occupied).size !== occupied.length) cards.push(element('div', '有格子被多个分区占用，请修正地图中的红框。', 'zone-alert'));
    if (value.extension?.requiresExtendedZoneScoring) cards.push(element('div', '当前分区目标仅供内部试玩，正式候选需要等价的 80% 矩形分区。', 'zone-alert'));
    target.replaceChildren(intro, apply, visibility, tools, ...cards);
  }
  return {
    render: renderZones, paint, ensure, project,
    reset() { selected = null; anchor = null; mode = 'rect'; },
    forBoard(entry) { return visible ? list(entry) : []; },
    active: () => selected,
    anchor: () => anchor,
  };
};
