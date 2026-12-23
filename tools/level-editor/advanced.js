'use strict';

window.installCanalAdvanced = function install(ctx) {
  const { $, bundle, model, rules, engine, state, edit, writable, render, show, labeled,
    element, button, safe, importValues, usedIds, nextId, library } = ctx;
  const load = bundle.scope();
  const generator = load('tools/level-editor/generator.js');
  const story = load('tools/level-editor/story.js');
  const { actor } = load('tools/level-editor/visuals.js');
  const advancedStorage = 'canal-level-editor-v3-generation-1';
  let storage = { proofs: {}, storyOrigins: {} };
  try { storage = JSON.parse(localStorage.getItem(advancedStorage) || 'null') || storage; } catch {}
  const save = () => localStorage.setItem(advancedStorage, JSON.stringify(storage));
  const eventNames = {
    enter: '进入', firstPlace: '首次铺设', firstConnect: '首次连接', placements: '累计铺设', streak: '连击',
    undo: '撤回', invalid: '非法操作', blockedRock: '点到石块', discard: '弃件', timeLeft: '剩余秒数',
    flow: '放水', pass: '通关', threeStar: '三星', fail: '失败', zoneFailed: '区域未达标',
    zonePassed: '区域达标', skillUsed: '角色技能', itemUsed: '道具使用', roleUnlock: '角色解锁',
  };
  const speakers = { current: '当前角色', shi: '阿石', ten: '阿十', real: '阿实', market: '阿市',
    grandma: '老奶奶', farmer: '村民', aunt: '婶婶', boy: '小孩' };
  let activeTrial = null;
  let batch = null;

  function getExtension(entry) {
    return entry.extension ||= model.emptyExtension(entry.base);
  }
  function zoneAt(key, entry) {
    return entry?.extension?.zones.find(zone => zone.cells.includes(key));
  }

  async function editDialogue(index) {
    const dialogues = state().extension?.dialogues || [];
    const prior = dialogues[index] || { event: 'enter', speaker: 'current', text: '', style: 'bubble',
      threshold: 1, maxShows: 1, enabled: true };
    const event = labeled('事件', prior.event, { options: Object.entries(eventNames) });
    const speaker = labeled('角色', prior.speaker, { options: Object.entries(speakers) });
    const text = labeled('对话文字', prior.text, { lines: true });
    const style = labeled('样式', prior.style, { options: [['bubble', '普通气泡'], ['tutorial', '暂停教学']] });
    const threshold = labeled('阈值（累计次数、连击或剩余秒数）', prior.threshold, { type: 'number', min: 1, max: 299 });
    const maxShows = labeled('每局最多出现', prior.maxShows, { type: 'number', min: 1, max: 5 });
    const enabled = labeled('状态', String(prior.enabled), { options: [['true', '启用'], ['false', '停用']] });
    text.input.required = true;
    text.input.maxLength = 180;
    const choice = await show('事件对话', [event.label, speaker.label, text.label, style.label,
      threshold.label, maxShows.label, enabled.label], [['保存', 'save'], ['预览', 'preview'],
      ...(prior.id ? [['删除', 'delete']] : []), ['取消', null]]);
    if (!choice) return;
    if (choice === 'preview') {
      return show('对话预览', [speechCard({ speaker: speaker.input.value, text: text.input.value,
        style: style.input.value, event: event.input.value }, 'shi', true)], [['关闭', null]]);
    }
    edit(entry => {
      const records = getExtension(entry).dialogues;
      if (choice === 'delete') records.splice(index, 1);
      else {
        if (!prior.id && records.length >= 40) throw new Error('最多添加 40 条对话');
        const record = {
          id: prior.id || 'line-' + Date.now().toString(36), event: event.input.value, speaker: speaker.input.value,
          text: text.input.value.trim(), style: style.input.value, threshold: Number(threshold.input.value),
          maxShows: Number(maxShows.input.value), enabled: enabled.input.value === 'true',
        };
        if (prior.id) records[index] = record;
        else records.push(record);
      }
    });
  }
  function moveDialogue(index, delta) {
    edit(entry => {
      const lines = getExtension(entry).dialogues;
      if (lines[index + delta]) [lines[index], lines[index + delta]] = [lines[index + delta], lines[index]];
    });
  }
  async function regenerateStory() {
    const current = state();
    const ext = current.extension || model.emptyExtension(current.base);
    if (ext.dialogues.length && !await show('重新生成剧情', [
      element('p', '本次会替换当前对话列表。请先备份需要保留的手工稿。'),
    ], [['确认替换', true], ['取消', null]])) return;
    storage.storyOrigins[current.base.id] = story.contextKey(current.base, ext);
    edit(entry => {
      const next = getExtension(entry);
      next.dialogues = story.generateStory(entry.base, next);
    });
    save();
    render();
  }
  function speechCard(record, player, preview, simulation = false) {
    const id = record.speaker === 'current' ? player : record.speaker;
    const row = element('div', undefined, preview ? 'preview-room' : 'play-speech');
    const speaker = element('div', undefined, 'speaker-pane');
    speaker.append(actor(id), element('small', speakers[id]));
    const bubble = element('div', undefined, 'speech-bubble' + (record.style === 'tutorial' ? ' tutorial' : ''));
    bubble.append(element('span', eventNames[record.event] + (record.style === 'tutorial' ? ' · 教学暂停' : ' · 普通气泡') +
      (simulation ? ' · 内部模拟' : ''), 'speech-kind'), element('p', record.text));
    row.append(speaker, bubble);
    return row;
  }
  function advancedRender() {
    const entry = state(), ext = entry.extension;
    const root = $('advanced-controls');
    if (entry.base.id <= 20) {
      root.replaceChildren();
      return;
    }
    const storySection = element('section');
    const intro = element('div', undefined, 'panel-intro');
    const heading = element('div');
    heading.append(element('h3', '剧情与角色对话'), element('p', '按关卡事件触发，避免每次铺设重复弹出。', 'mini'));
    intro.append(heading, element('span', (ext?.dialogues.filter(line => line.enabled).length || 0) + ' 条启用', 'tag'));
    const mode = labeled('生成模式', ext?.storyMode || 'normal', {
      options: [['normal', '普通关卡 · 情境反馈'], ['tutorial', '教学关卡 · 分步引导']],
    });
    const role = labeled('教学角色文案', ext?.lesson?.newRole || 'none', {
      options: [['none', '无'], ...Object.entries(speakers).filter(([id]) => ['shi', 'ten', 'real', 'market'].includes(id))],
    });
    const gift = labeled('赠礼文案参考', ext?.lesson?.giftItem || 'none', {
      options: [['none', '无'], ['wrench', '扳手'], ['bomb', '炸药'], ['time', '沙漏'], ['cross', '十字水渠'],
        ['hammer', '回收锤'], ['hint', '指南针'], ['cart', '推车']],
    });
    mode.input.disabled = role.input.disabled = gift.input.disabled = !writable();
    mode.input.onchange = safe(() => edit(entry => { getExtension(entry).storyMode = mode.input.value; }));
    const lesson = safe(() => edit(entry => {
      const ext = getExtension(entry);
      if (role.input.value === 'none' && gift.input.value === 'none') delete ext.lesson;
      else ext.lesson = { newRole: role.input.value, giftItem: gift.input.value };
    }));
    role.input.onchange = gift.input.onchange = lesson;
    const regenerate = button('按地图生成对话', safe(regenerateStory));
    const addDialogue = button('添加对话', safe(() => editDialogue(ext?.dialogues.length || 0)));
    regenerate.disabled = addDialogue.disabled = !writable();
    const storyOptions = element('div', undefined, 'row');
    regenerate.className = 'primary';
    storyOptions.append(regenerate, addDialogue);
    const toolbar = element('div', undefined, 'story-toolbar');
    toolbar.append(mode.label, role.label, gift.label, storyOptions);
    const list = element('div', undefined, 'story-list');
    for (const [index, line] of (ext?.dialogues || []).entries()) {
      const item = element('article', undefined, 'story-card' + (line.enabled ? '' : ' disabled-card'));
      const head = element('div', undefined, 'story-heading');
      head.append(element('span', index + 1, 'story-order'), element('b', eventNames[line.event]),
        element('span', line.enabled ? '启用' : '停用', 'tag'));
      const body = element('div', undefined, 'story-body');
      const portrait = element('div', undefined, 'story-avatar');
      portrait.append(actor(line.speaker === 'current' ? 'shi' : line.speaker));
      body.append(portrait, element('p', line.text));
      const actions = element('div', undefined, 'story-actions');
      const change = button('编辑', safe(() => editDialogue(index)));
      const preview = button('预览', safe(() => show('对话预览', [speechCard(line, 'shi', true)], [['关闭', null]])));
      const before = button('↑', safe(() => moveDialogue(index, -1)), '向上移动');
      const after = button('↓', safe(() => moveDialogue(index, 1)), '向下移动');
      change.disabled = !writable();
      before.disabled = !writable() || index === 0;
      after.disabled = !writable() || index + 1 === ext.dialogues.length;
      actions.append(preview, change, before, after);
      item.append(head, body, element('div', speakers[line.speaker] + ' · 阈值 ' + line.threshold +
        ' · 每局最多 ' + line.maxShows + ' 次', 'story-condition mini'), actions);
      list.append(item);
    }
    storySection.append(intro, toolbar, list);
    const original = storage.storyOrigins[entry.base.id];
    if (ext && original && original !== story.contextKey(entry.base, ext)) storySection.append(element('p', '地图或剧情条件已变化。请复核现有文案。'));
    root.replaceChildren(storySection);
  }

  async function generateBatch(quick = false) {
    const first = nextId();
    const id = labeled('起始关号', first, { type: 'number', min: 21, max: Number.MAX_SAFE_INTEGER });
    const seed = labeled('起始种子', quick ? (20261223 + first - 21) >>> 0 : 20261223, { type: 'number', min: 0, max: 4294967295 });
    const n = labeled('画布边长', 6, { type: 'number', min: 6, max: 8 });
    const count = labeled('生成数量', quick ? 1 : 10, { type: 'number', min: 1, max: 50 });
    const template = labeled('模板', 'auto', { options: [['auto', '轮换模板'], ...Object.entries(generator.TEMPLATES)] });
    const difficulty = labeled('难度', 2, { type: 'number', min: 1, max: 5 });
    const challenge = labeled('挑战', 'auto', { options: [
      ['auto', '按模板'], ['none', '无'], ['zones', '分区'], ['bonus', '奖池'], ['branch', '分流'],
      ['dryAll', '干裂田'], ['noCross', '不用十字道具'], ['noDiscard', '不弃件'], ['noSkill', '不用技能'],
    ] });
    const time = labeled('固定秒数（留空按操作数估时）', '', { type: 'number', min: 1, max: 300 });
    const pre = labeled('预铺件数', 2, { type: 'number', min: 0, max: 6 });
    const obstacles = labeled('额外障碍数', 0, { type: 'number', min: 0, max: 3 });
    const recommended = labeled('推荐角色 ID，逗号分隔', '');
    const sources = labeled('水源', 'single', { options: [['single', '按模板'], ['multiple', '增加外源']] });
    if (!quick) {
      const choice = await show('生成候选关卡',
        [id, seed, n, count, template, difficulty, challenge, time, pre, obstacles, recommended, sources].map(row => row.label),
        [['取消', null], ['自动生成 1 关', 'quick'], ['生成', 'batch']]);
      if (!choice) return;
      if (choice === 'quick') return generateBatch(true);
    }
    const start = Number(id.input.value);
    const total = Number(count.input.value);
    if (!Number.isSafeInteger(start + total - 1) || !Number.isInteger(total) || total < 1 || total > 50) {
      throw new Error('关号范围或数量无效');
    }
    const resultDialog = $('dialog');
    const progress = element('p');
    const list = element('ul', undefined, 'advanced-list');
    const accepted = [];
    const failed = [];
    const existing = new Set(usedIds());
    const shapes = new Map();
    const networks = new Map();
    for (const { base } of library()) {
      try {
        const fingerprints = generator.diversity(base, rules.solution(base, rules.levelTerrain(base)));
        shapes.set(fingerprints.shape, base.id);
        networks.set(fingerprints.network, base.id);
      } catch {
        // Incomplete drafts can still be edited while other levels are generated.
      }
    }
    const stop = button('停止生成', () => { batch.stopped = true; });
    const importButton = button('将成功项导入草稿库', safe(async () => {
      const values = accepted.map(item => item.entry.base);
      resultDialog.close();
      await importValues(values);
      for (const item of accepted) {
        storage.proofs[item.entry.base.id] = { signature: model.signature(item.entry), actions: item.proof.actions,
          version: bundle.ruleVersion };
      }
      save();
    }));
    importButton.disabled = true;
    const preserve = button('保留待调整草稿', safe(async () => {
      resultDialog.close();
      await importValues(failed.map(entry => entry.base));
    }));
    preserve.disabled = true;
    const controls = element('div', undefined, 'controls');
    controls.append(stop, importButton, preserve, button('关闭', () => resultDialog.close()));
    $('dialog-body').replaceChildren(element('h2', '生成结果'), progress, list, controls);
    resultDialog.onclose = () => { if (batch) batch.stopped = true; };
    resultDialog.showModal();
    const job = batch = { stopped: false };
    const templates = Object.keys(generator.TEMPLATES);
    for (let i = 0; i < total && !job.stopped; i++) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (job.stopped) break;
      const id = start + i, currentSeed = (Number(seed.input.value) + i) >>> 0;
      const templateIndex = quick ? start - 21 : i;
      const chosen = template.input.value === 'auto' ? templates[templateIndex % templates.length] : template.input.value;
      const line = element('li');
      const label = id + ' · ' + generator.TEMPLATES[chosen] + ' · seed ' + currentSeed;
      try {
        if (existing.has(id)) throw new Error('关号已占用');
        const result = generator.generate(bundle.scope, {
          id, seed: currentSeed, template: chosen, n: Number(n.input.value), difficulty: Number(difficulty.input.value),
          challenge: challenge.input.value, time: Number(time.input.value), preCount: Number(pre.input.value),
          obstacleCount: Number(obstacles.input.value), roles: recommended.input.value.split(/[,，\s]+/).filter(Boolean),
          multiSource: sources.input.value === 'multiple',
        });
        const { fingerprints, proof } = result;
        const duplicate = shapes.get(fingerprints.shape) || networks.get(fingerprints.network);
        shapes.set(fingerprints.shape, id);
        networks.set(fingerprints.network, id);
        accepted.push(result);
        line.textContent = label + ' · ' + proof.stars + ' 星 · ' + Math.round(proof.rate * 100) + '% · ' +
          (proof.actions.length - 1) + ' 步 / ' + proof.seconds.toFixed(1) + ' 秒 · 分流件 ' + result.branch +
          (duplicate ? ' · 与 ' + duplicate + ' 号结构相似' : '');
      } catch (error) {
        if (error.draft) failed.push(error.draft);
        line.textContent = label + (error.draft ? ' · 待调整 / unknown · ' : ' · 未生成 · ') + error.message;
      }
      list.append(line);
      progress.textContent = (i + 1) + ' / ' + total + ' · 成功 ' + accepted.length;
    }
    stop.disabled = true;
    importButton.disabled = !accepted.length;
    preserve.disabled = !failed.length;
    if (job.stopped) progress.textContent += ' · 已停止';
  }
  $('generate').onclick = safe(() => generateBatch());

  function trialBase(entry) {
    if (entry.base.id < 21) return entry.base;
    const base = entry.base;
    if (base.challengeType === 'zones' && entry.extension?.requiresExtendedZoneScoring) {
      const playable = { ...base, challengeType: 'none' };
      delete playable.zones;
      return playable;
    }
    return model.baseCandidate(entry, true).base;
  }
  function startTrial(trial) {
    activeTrial = trial;
    const panel = $('trial-message');
    panel.hidden = true;
    panel.replaceChildren();
    $('trial-log').replaceChildren();
    const ext = trial.entry.extension;
    $('trial-events').hidden = !ext;
    $('trial-zones').textContent = '';
    trial.dialogues = { queue: [], displayed: null, placements: 0, firstPlace: false, firstConnect: false,
      skill: false, settled: false, serial: 0 };
    trial.emit = story.eventTracker(ext?.dialogues || [], (record, detail) => {
      const comment = detail.simulated ? ' · 模拟' : detail.internal ? ' · 编辑器区域' : '';
      $('trial-log').append(element('li', eventNames[detail.event] + comment + ' · ' + record.id + ' · 第 ' +
        detail.count + ' 次' + (detail.zone ? ' · ' + detail.zone : '') + ' · ' + record.text));
      trial.dialogues.queue.push({ record, detail });
      present(trial);
    });
    const simulations = ['skillUsed', 'itemUsed', 'roleUnlock'].map(event =>
      button('模拟' + eventNames[event], () => trial.emit(event, { simulated: true })));
    $('trial-simulate').replaceChildren(...simulations);
    trial.emit('enter');
    areaStatus(trial, false);
  }
  function present(trial) {
    if (activeTrial !== trial || !$('trial').open || trial.dialogues.displayed || !trial.dialogues.queue.length) return;
    const info = trial.dialogues.displayed = trial.dialogues.queue.shift();
    const panel = $('trial-message');
    const tutorial = info.record.style === 'tutorial';
    trial.frozen = tutorial;
    const close = () => {
      if (activeTrial !== trial || trial.dialogues.displayed !== info) return;
      trial.dialogues.displayed = null;
      trial.frozen = false;
      panel.hidden = true;
      present(trial);
    };
    const role = trial.game.catalog.ROLES[trial.game.state.round.role];
    const speech = speechCard(info.record, role.id, false, info.detail.simulated);
    const footer = element('div', undefined, 'speech-footer');
    footer.append(button(tutorial ? '继续试玩' : '跳过', close));
    speech.querySelector('.speech-bubble').append(footer);
    panel.replaceChildren(...speech.childNodes);
    panel.hidden = false;
    if (!tutorial) setTimeout(close, 4400);
  }
  function areaStatus(trial, settled) {
    const { round } = trial.game.state;
    const stats = story.coverage(round, trial.entry.extension);
    $('trial-zones').textContent = stats.map(zone => zone.name + ' ' +
      (settled ? zone.percent.toFixed(0) + '% / ' : '') + zone.target + '%').join(' · ');
    return stats;
  }
  function finishTrial(trial) {
    const r = trial.game.state.round;
    if (!r.result || trial.dialogues.settled) return;
    trial.dialogues.settled = true;
    trial.emit('flow');
    const stats = areaStatus(trial, true);
    for (const zone of stats) trial.emit(zone.percent >= zone.target ? 'zonePassed' : 'zoneFailed',
      { internal: true, zone: zone.name });
    trial.emit(r.result.passed ? 'pass' : 'fail');
    if ((score(trial) ?? r.result.stars) === 3) trial.emit('threeStar');
  }
  function score(trial) {
    if (!trial.entry.extension?.requiresExtendedZoneScoring || trial.entry.base.challengeType !== 'zones') return;
    const round = trial.game.state.round;
    if (!round.result) return;
    return round.result.stars === 3 && story.coverage(round, trial.entry.extension).some(zone => zone.percent < zone.target) ?
      2 : round.result.stars;
  }
  return {
    zoneAt, render: advancedRender, trialBase, startTrial,
    findGeneratedProof(entry) {
      const item = storage.proofs[entry.base.id];
      if (item?.signature === model.signature(entry) && item.version === bundle.ruleVersion) {
        return engine.replay(bundle.scope(), entry.base, item.actions);
      }
    },
    onAction(trial, type, cell, before, step) {
      const round = trial.game.state.round;
      const info = trial.dialogues;
      if (step?.op === 'place') {
        info.placements++;
        if (!info.firstPlace) {
          trial.emit('firstPlace');
          info.firstPlace = true;
        }
        if (!info.firstConnect && rules.matchedPorts(round, cell, step.mask).length) {
          trial.emit('firstConnect');
          info.firstConnect = true;
        }
        trial.emit('placements', { count: info.placements, counter: ++info.serial });
        if (round.streak > before.streak) trial.emit('streak', { count: round.streak, counter: ++info.serial });
      } else if (step?.op === 'undo') trial.emit('undo');
      else if (step?.op === 'discard') trial.emit('discard');
      else if (type === 'cell' && !round.ended && !trial.game.state.overlay && !round.mode) {
        trial.emit('invalid');
        if (round.terrain[cell] === 'rock') trial.emit('blockedRock');
      }
      if (!info.skill && (round.skillUsed || round.stashCycle)) {
        trial.emit('skillUsed');
        info.skill = true;
      }
      finishTrial(trial);
    },
    onTick(trial, before) {
      const round = trial.game.state.round;
      if (!round.ended && before > round.remaining) trial.emit('timeLeft', { before, after: round.remaining });
      finishTrial(trial);
    },
    trialResult(trial) {
      const rating = score(trial);
      return rating === undefined ? '' : '内部区域模拟 ' + rating + ' 星';
    },
  };
};
