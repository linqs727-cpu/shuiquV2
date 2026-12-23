const rules = require('../../game/shared/rules');

function contextKey(base, extension) {
  return JSON.stringify([base.biome, base.theme, base.tip, base.shape, base.blocks, base.source, base.sources,
    base.bonusRow, base.challengeType, base.zones, extension.zones, extension.storyMode, extension.lesson]);
}

function generateStory(base, extension) {
  const terrain = base.blocks.map(([, , type]) => type);
  const tutoring = extension.storyMode === 'tutorial';
  const records = [];
  function line(event, speaker, text, threshold = 1, style = tutoring ? 'tutorial' : 'bubble') {
    records.push({ id: 'template-' + (records.length + 1), event, speaker, text, style, threshold,
      maxShows: 1, enabled: true });
  }
  const scenes = { garden: '菜畦', courtyard: '院边', gorge: '峡谷', forest: '林地', drought: '旱田',
    creek: '溪边', terrace: '梯田', lake: '湖边', harvest: '丰年田' };
  const names = { shi: '阿石', ten: '阿十', real: '阿实', market: '阿市' };
  const items = { wrench: '扳手', bomb: '炸药', time: '沙漏', cross: '十字水渠',
    hammer: '回收锤', hint: '指南针', cart: '推车' };
  let briefing = '这片' + (scenes[base.biome] || '田') + '等着水呢，先找外侧水源。';
  if (tutoring && names[extension.lesson?.newRole]) briefing += '今天' + names[extension.lesson.newRole] + '也来帮忙。';
  if (tutoring && items[extension.lesson?.giftItem]) briefing += '村里人提到了' + items[extension.lesson.giftItem] + '。';
  line('enter', 'farmer', briefing);
  if ((base.sources || []).length > 1) line('firstPlace', 'ten', '两处池子各有入口，可以分开铺渠。');
  if (terrain.includes('spring')) line('firstPlace', 'grandma', '泉眼自己也会供水，四周的渠口可以接上。');
  if (terrain.includes('rock')) line('blockedRock', 'shi', '石头占着田格。可以从旁边绕过去。', 1, 'bubble');
  if (terrain.includes('dry')) line('firstConnect', 'aunt', '干裂的田角也留个出口，让清水过去。');
  if (base.bonusRow != null) line('placements', 'market', '右边是奖池，通水后还有额外积分。', 4);
  if (extension.zones.length) line('zoneFailed', 'boy', '还有区域没有浇足，看看各区的目标。', 1, 'bubble');
  line('timeLeft', 'current', '时间快到了，看看主路，准备放水吧。', 10, 'bubble');
  line('pass', 'farmer', '水来了，田里有盼头啦！', 1, 'bubble');
  line('fail', 'farmer', '下回沿着相对的渠口再试试。', 1, 'bubble');
  return records;
}

function coverage(round, extension) {
  const wet = round.result?.sim.visited || rules.simulate(round).visited;
  return (extension?.zones || []).map(zone => {
    const land = zone.cells.filter(cell => rules.countsAsLand(round.terrain[cell]));
    const count = land.filter(cell => wet.has(cell)).length;
    return { id: zone.id, name: zone.name, target: zone.target,
      percent: land.length ? count / land.length * 100 : 0, count, total: land.length };
  });
}

function eventTracker(dialogues, onTrigger) {
  const shown = new Map();
  const last = new Map();
  return function emit(event, detail = {}) {
    for (const record of dialogues) {
      const count = shown.get(record.id) || 0;
      if (!record.enabled || record.event !== event || count >= record.maxShows) continue;
      if (event === 'placements' || event === 'streak') {
        if (!detail.count || detail.count % record.threshold !== 0 || last.get(record.id) === detail.counter) continue;
        last.set(record.id, detail.counter);
      }
      if (event === 'timeLeft' && !(detail.before > record.threshold && detail.after <= record.threshold)) continue;
      shown.set(record.id, count + 1);
      onTrigger(record, { event, count: count + 1, simulated: !!detail.simulated,
        internal: !!detail.internal, zone: detail.zone });
    }
  };
}

module.exports = { contextKey, generateStory, coverage, eventTracker };
