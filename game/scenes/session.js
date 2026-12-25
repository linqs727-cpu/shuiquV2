const { NAMES, LEVELS, inside, pos, blocked, freshRound, matchedPorts, irrigation } = require('../shared/rules');
const { ROLES } = require('../shared/catalog');
const { loadProgress,saveProgress,recordBest } = require('../shared/progress');
const { createCampaign } = require('./campaign');
const { createTools,teaching,prompt,cellAllowed } = require('./tools');

const LESSONS = {
  'first-place': ['开始修第一条水渠', '点击黄色高亮的空田格，就能把当前材料铺进去。水渠方向固定，注意让接口彼此接上。'],
  'first-undo': ['放错了？收回来！', '再点击刚放下、带黄色四角与 ↶ 标记的水渠，就能撤回最后一件。更早的水渠不能免费撤回。'],
  'first-flow': ['试试引水', '水会沿着接通的接口流进田地。可以继续完善路线，准备好后点击「放水」查看实际灌溉成果。'],
  level2:['分支水路','三通能分成两条去路，十字管能向四个方向供水。注意接口，所有材料仍然是固定朝向。'],
  level3:['石块挡住去路','石块也计入灌溉目标！点击阿石的「爆破」，再点击石块清出田格，然后就能在这里铺水渠。'],
  level5:['送你一把扳手','先按黄色提示铺两件材料。第二件朝向不合适时，可以用本关赠送的扳手旋转它。'],
  'level5-free':['水渠转向','扳手可以旋转自铺水渠。如果本局背包中有扳手，点击它再选择水渠。'],
  'wrench-turn':['用扳手转向','这段竖渠和左边接不上。先点道具栏里的扳手，再点橙色标记的水渠预览，最后再点一次确认旋转。'],
  level6:['干裂的田地','干裂田也属于待灌溉目标。把水引过去，它会从干土慢慢恢复绿色，别把它当成障碍。'],
  level7:['绕开村民的屋子','树木、房屋属于固定地形，不可铺设或爆破，也不计入灌溉面积。请绕开它们。'],
  level8:['阿十的十字技能','点击阿十的「十字」技能，再选择一个空田格，就能额外铺上一件十字渠。不会消耗普通手牌。'],
  level10:['阿实的改道技能','先铺指定的水渠，再点「改道」，选中待搬的自铺水渠，最后点击新位置。管件的方向保持不变。'],
  level12:['阿市的囤积技能','手里材料暂时用不上？点击「囤积」把它暂存，铺好下一件后点击「取回」，再继续连接。'],
  level14:['两处水源','上下两块田地可以各自供水。泉眼自身就是水源，不需要把两套水路强行连在一起。'],
  repair:['应急救援','保留已经铺好的水渠。你有两次免费替换机会。点自铺水渠，选择新形状，再确认替换。维修期间暂停计时。'],
};
const QUOTES = {
  first: [['farmer','可算有水啦！你第一次修渠就帮了咱们大忙。'],['aunt','这第一条渠修成啦，往后种菜可省心多了！'],['boy','快看快看！村里第一条新水渠通水啦！']],
  full: [['farmer','一块田都没落下，今年的收成有盼头喽！'],['aunt','瞧瞧这一整片水灵灵的田，明天又能摘新鲜菜啦。'],['boy','哇！所有的田都喝到水啦！']],
  three: [['farmer','修得又快又好，这手艺可真了不起！'],['aunt','这么大一片田都浇到了，今年的菜一定长得好！'],['grandma','好久没见过这样顺畅的水渠啦，进屋喝口茶吧。']],
  two: [['aunt','大部分庄稼都救回来啦，真不错！'],['farmer','这水走得顺，大片田地都喝上水喽。'],['boy','好多田都变绿啦！我去告诉大家！']],
  one: [['grandma','田里总算有水了，剩下的咱们慢慢想办法。'],['farmer','这第一步已经走好了！有水，就有收成的希望。'],['aunt','多亏了你，已经有不少庄稼喝上水啦。']],
};

function createSession(host) {
  const profile=loadProgress(host);
  const state = {
    round: null, home: true, overlay: 'home', hidden: false, profile, placement: [],
    reduceMotion: profile.reduceMotion || host.reducedMotion, speech: '', speechAt: 0, modalScroll: 0, toolFX:[],
  };
  const initialSpeech = '点闪烁的空田格，练习放置和撤回。先学会基础直管和弯管。';
  let sound,tools,campaign;
  let lastAmbient = 0;
  function persist() { return saveProgress(host,profile); }
  function say(speech) {
    if (state.speech === speech) return;
    state.speech = speech;
    state.speechAt = host.now();
  }
  function overlay(type) {
    const old = state.overlay;
    state.overlay = type;
    state.modalAt = host.now();
    state.modalScroll = 0;
    if (old !== type) sound.stopChannel('villager');
    if (state.round) state.round.lastTick = state.modalAt;
    sound.syncAmbience();
  }
  function lessons() {
    const r = state.round;
    if (!r || state.home || state.overlay || r.ended || r.flowing) return;
    let lessonKey=r.repair?'repair':null;
    if(!lessonKey&&profile.rewards.includes(r.level.id))return;
    if(!lessonKey&&r.index===0){
      lessonKey=r.tutorialStep===0&&!r.started?'first-place':r.tutorialStep===1?'first-undo':
        r.tutorialStep===2&&Object.keys(r.pipes).length>=8?'first-flow':null;
    }else if(!lessonKey){
      if(r.wrenchLesson?.phase==='repair')lessonKey='wrench-turn';
      else if(!r.started)lessonKey=r.level.id===5&&!r.wrenchLesson?'level5-free':'level'+r.level.id;
    }
    if (LESSONS[lessonKey] && !profile.lessons.includes(lessonKey)) {
      state.lesson = lessonKey;
      overlay('lesson');
    }
  }
  function start(index=0,role=0) {
    const now = host.now();
    campaign.grants();
    state.home = false;
    const r=state.round=freshRound(now,index,profile,role);
    state.placement = [];
    state.queueMotion = null;
    state.toolFX.length=0;
    state.resultAt = null;
    state.notice='';
    state.attemptId=(host.wallNow?.()??Date.now()).toString(36)+'-'+Math.floor(host.random()*0x100000000).toString(36);
    profile.lastIndex=index;profile.lastRole=r.role;
    profile.checkpoint = null;
    persist();
    say(prompt(r)||(index===0?initialSpeech:(r.assisted?'辅助关卡：石块减少，挑战词条放宽。':
      (r.level.tip||ROLES[r.role].enter).replace(/^阿[石十实市]：/,''))+' 点选空格开始铺设。'));
    overlay('');
    sound.play('start');
    lessons();
  }
  function goHome() {
    state.home = true;
    state.placement = [];
    state.queueMotion = null;
    state.toolFX.length=0;
    overlay('home');
  }
  function restore() {
    const cp = profile.checkpoint;
    if (!cp?.result?.committed) return;
    const index=Number.isInteger(cp.index)&&LEVELS[cp.index]?cp.index:0;
    const r = freshRound(host.now(),index,profile,cp.role??profile.lastRole);
    Object.assign(r, {
      terrain:cp.terrain||r.terrain,pipes:cp.pipes,queue:cp.queue,wet:new Set(cp.wet),result:cp.result,
      remaining: cp.remaining, elapsed: cp.elapsed, ended: true, started: true, tutorialStep: 2,
      base:cp.base||r.base,assisted:!!cp.assisted,revives:cp.revives||0,
    });
    state.round = r;
    say(r.result.passed ? '本关已通关，继续补给和筹备。' : '可补给后重试，本关消耗的道具已恢复。');
  }
  function startClock(r, now) {
    if (!r.started) {
      r.started = true;
      r.lastTick = now;
    }
  }
  function place(cell, viaDrag, now) {
    const r = state.round;
    if (!r || state.home || state.overlay || r.ended || r.flowing) return;
    if(r.repair){if(!viaDrag)tools.repairAction('cell',cell);return;}
    if(!cellAllowed(r,cell)){tools.reject();return;}
    if(r.mode&&!viaDrag){tools.operate(cell);return;}
    if(r.mode)tools.clearMode(r);
    if (!inside(r.level, ...pos(cell)) || r.terrain[cell] === 'void') {
      if (viaDrag) {
        sound.play('invalid');
        say('这里不是农田，不能铺渠或改造。');
      }
      return;
    }
    if(blocked(r.terrain[cell])){
      sound.play('invalid');say(r.terrain[cell]==='rock'?'石块计入灌溉目标，清除后即可铺渠。':'这里是固定地形，不能铺渠。');
      return;
    }
    if (r.pipes[cell]) {
      if (!viaDrag && r.last?.k === cell && r.last.mask === r.pipes[cell].mask) {
        const mask = r.last.mask;
        const teaching = r.tutorialStep === 1;
        r.queue.unshift(mask);
        delete r.pipes[cell];
        r.last = null;
        r.streak = 0;
        r.tutorialStep = 2;
        r.lastTick = now;
        state.queueMotion = { kind: 'return', time: now, cell, mask };
        sound.play('undo');
        say(teaching ? '收回成功！只有最后放下的一件能撤回。继续沿高亮田格修渠吧！' :
          '已撤回最后铺设的水渠，材料回到当前位。');
      } else {
        sound.play('invalid');
        say(viaDrag ? '材料只能拖到空田格，撤回请再次点击带黄色标记的水渠。' :
          r.pipes[cell].source==='pre'?'这是村民预埋的老水渠，不能撤回。':'只能撤回最后铺下且带有黄色标记的水渠。');
      }
      return;
    }
    if (!r.queue.length) { sound.play('invalid'); say('没有可用材料。'); return; }
    startClock(r, now);
    const mask = r.queue.shift();
    r.pipes[cell] = { mask, source: 'hand' };
    r.last = { k: cell, mask };
    const hits = matchedPorts(r, cell, mask);
    r.streak = hits.length ? r.streak + 1 : 0;
    const milestone = r.streak === 5;
    if (hits.length) sound.play('connect', { count: hits.length, streak: r.streak, milestone });
    else sound.play('place');
    state.placement.push({ k: cell, mask, hits, milestone, start: now, life: milestone ? 530 : 315 });
    state.placement = state.placement.slice(-10);
    state.queueMotion = { kind: 'advance', time: now };
    r.hint=null;
    if(teaching(r)){
      if(r.wrenchLesson&&r.wrenchLesson.phase!=='done'){
        r.wrenchLesson.phase=r.wrenchLesson.phase==='first'?'wrong':'repair';
        say(prompt(r));
      }else if(r.roleLesson.id==='real'){r.roleLesson.phase='move';say(prompt(r));}
      else if(r.roleLesson.phase==='place-first'){r.roleLesson.phase='retrieve';say(prompt(r));}
      else{r.roleLesson.phase='done';r.lastTick=now;say('存、铺、取回，全都学会了！继续自由铺渠吧。');}
    } else if (r.tutorialStep === 0) {
      r.tutorialStep = 1;
      say('看见黄色四角和 ↶ 了吗？再点一下刚铺的水渠，把材料收回来。');
    } else {
      if (r.tutorialStep === 1) r.lastTick = now;
      r.tutorialStep = 2;
      const remind=r.index===1&&!r.undoHintShown;r.undoHintShown=true;
      say('已铺设' + NAMES[mask] + (remind?'。再次点击黄色四角标记的田格可撤回。':'。继续连接水渠接口。'));
    }
    lessons();
  }
  function showResult(){
    state.resultAt=null;
    overlay('result');
  }
  function commit(now) {
    const r=state.round,result=r.result;
    if(result.committed||r.awaitingRevive)return;
    result.firstClear = result.passed && !profile.rewards.includes(r.level.id);
    result.gold = result.firstClear ? Math.floor(result.points / 150) : 0;
    result.usedCount=profile.bag.filter(Boolean).length-r.bag.filter(Boolean).length;
    result.bonusConnected=result.sim.bonusConnected;
    profile.gamesSinceInterstitial++;
    r.stash=null;
    if (result.passed) {
      profile.failStreak=0;profile.bag=[...r.bag];
      if(result.firstClear){profile.rewards.push(r.level.id);profile.gold+=result.gold;}
      profile.cleared=profile.rewards.includes(1);
      profile.unlocked=Math.max(profile.unlocked,Math.min(r.index+1,LEVELS.length-1));
      recordBest(profile,r,result);
      const reason = r.index===0&&result.firstClear ? 'first' : result.rate === 1 ? 'full' : ['','one','two','three'][result.stars];
      result.quote = QUOTES[reason][Math.floor(host.random() * 3)];
    }else{profile.failStreak++;r.bag=[...profile.bag];r.used={};}
    result.committed = true;
    const { sim, ...summary } = result;
    profile.checkpoint = {
      index:r.index,role:r.role,result:summary,terrain:r.terrain,pipes:r.pipes,queue:r.queue,wet:[...r.wet],
      remaining:r.remaining,elapsed:r.elapsed,base:r.base,assisted:r.assisted,revives:r.revives,
    };
    persist();
    state.resultAt=state.reduceMotion?null:now;
    overlay('result');
    if(result.passed&&host.services?.rankingAvailable){
      host.services.submitRanking({attemptId:state.attemptId,level:r.level.id,stars:result.stars,score:result.points,
        time:Math.ceil(r.elapsed),revives:r.revives,assisted:r.assisted}).catch(()=>{});
    }
  }
  function finalizeFailure(){
    const r=state.round;
    if(!r?.awaitingRevive)return;
    r.awaitingRevive=false;commit(host.now());
  }
  function finish(now) {
    const r = state.round;
    if (!r.flowing || r.result.committed) return;
    const result = r.result;
    const harvested = r.flowVisual.celebrated;
    r.flowing = false;
    r.ended = true;
    r.flowVisual = null;
    r.wet = result.sim.visited;
    r.awaitingRevive = !result.passed;
    sound.stopWater();
    sound.play(result.passed ? 'win' : 'fail', result.stars);
    say(result.passed ? ROLES[r.role].success : ROLES[r.role].fail);
    if(campaign.reviveEligible())overlay('revive');
    else{r.awaitingRevive=false;commit(now);}
    if (result.passed) {
      sound.villagers(result.rate, result.stars);
      if (!harvested && result.rate >= .8) {
        sound.sprout(result.rate === 1);
        if (result.rate === 1) sound.play('fullHarvest');
      }
    }
  }
  function flow(now) {
    const r = state.round;
    if (r.flowing) { finish(now); return; }
    if (r.ended) { sound.play('click'); state.resultAt = null; overlay('result'); return; }
    if(r.repair)return;
    if(teaching(r)){tools.reject();return;}
    sound.stopChannel('villager');
    sound.stopChannel('ambience');
    state.placement = [];
    state.queueMotion = null;
    state.toolFX.length=0;
    tools.clearMode(r);
    r.last = null;
    r.streak = 0;
    r.started = true;
    r.flowing = true;
    r.wet = new Set();
    const { result, visual } = irrigation(r, now);
    if(result.passed){
      const hold=result.stars===3?1280:result.rate>=.8?1050:650;
      visual.duration+=hold-visual.harvestHold;
      visual.harvestHold=hold;
    }
    r.result = result;
    r.flowVisual = visual;
    say('正在引水……清水顺着已连通的水渠向前流。');
    sound.syncAmbience();
    sound.play('flowStart');
    if (state.reduceMotion) finish(now);
    else sound.startWater(visual.harvestAt / 1000);
  }
  function tick(now) {
    if (state.hidden) return;
    if (now - lastAmbient >= 1100) {
      lastAmbient = now;
      sound.syncAmbience();
    }
    const r = state.round;
    if (!r || state.home || r.ended) return;
    if (r.flowing) {
      const visual = r.flowVisual;
      visual.elapsed = Math.max(0, Math.min(visual.duration, now - visual.start));
      for (const cell of r.result.sim.visited) {
        if (visual.elapsed >= visual.lead + r.result.sim.depth[cell] * visual.step) r.wet.add(cell);
      }
      if (visual.elapsed >= visual.harvestAt && !visual.celebrated) {
        visual.celebrated = true;
        sound.stopWater();
        if (r.result.rate >= .8) {
          const full = r.result.rate === 1;
          sound.play('harvest', full);
          sound.sprout(full);
          say(full ? '整片田地都喝饱了水！金色丰收！' : '大片田地恢复生机，丰收在望！');
        }
      }
      if (visual.elapsed >= visual.duration) finish(now);
      return;
    }
    const delta = Math.max(0, (now - r.lastTick) / 1000);
    r.lastTick = now;
    if (state.overlay || !r.started || r.tutorialStep === 1 || r.repair || teaching(r)) return;
    const before = Math.ceil(r.remaining);
    r.elapsed += Math.min(delta, r.remaining);
    r.remaining = Math.max(0, r.remaining - delta);
    const after = Math.ceil(r.remaining);
    if (after >= 1 && after <= 5 && after < before) sound.play('clock');
    if (!r.remaining) flow(now);
  }
  function hidden(value) {
    state.hidden = value;
    const r = state.round;
    if (r) {
      r.lastTick = host.now();
    }
    if (value) sound.halt();
    else sound.syncAmbience();
  }
  function dispatch(action, detail) {
    if (state.hidden) return;
    const now = host.now();
    const r = state.round;
    sound.unlock();
    if (action === 'cell') { place(detail.cell, !!detail.drag, now); return; }
    if (action === 'flow') { if (r && !state.home && !state.overlay) flow(now); return; }
    if (action === 'hand') {
      if (!r?.queue.length || state.overlay || r.ended || r.flowing) return;
      if(teaching(r)){say(prompt(r));return;}
      tools.clearMode(r);
      say(r.tutorialStep === 1 ? '试试再次点击黄色 ↶ 标记的水渠。' :
        '当前：' + NAMES[r.queue[0]] + '。点击田格或拖动材料。');
      return;
    }
    if (action === 'drag-miss') { say('拖到田格内才会消耗当前材料。'); return; }
    if (action === 'discard') {
      if (!r?.discards || r.ended || r.flowing || state.overlay || r.repair) return;
      if(teaching(r)){tools.reject();return;}
      startClock(r, now);
      state.queueMotion = { kind: 'discard', time: now, mask: r.queue.shift() };
      r.discards--;
      r.discardUsed++;
      r.last = null;
      r.streak = 0;
      tools.clearMode(r);r.hint=null;
      if (r.tutorialStep < 2) r.lastTick = now;
      r.tutorialStep = 2;
      sound.play('discard');
      say('已弃掉当前材料，后续材料自动补入。');
      return;
    }
    if(action==='skill'){if(r){tick(now);tools.useSkill();lessons();}return;}
    if(action==='item'){if(r){tick(now);tools.useItem(detail);lessons();}return;}
    if(action==='repair-mask'||action==='repair-confirm'||action==='repair-finish'){
      if(!state.overlay)tools.repairAction(action,detail);
      return;
    }
    if (action === 'setting') {
      if (!Object.prototype.hasOwnProperty.call(profile, detail)) return;
      profile[detail] = !profile[detail];
      state.reduceMotion = profile.reduceMotion || host.reducedMotion;
      persist();
      sound.applySetting();
      return;
    }
    sound.play('click');
    switch (action) {
      case 'continue':
      case 'levels':
        if(profile.cleared)campaign.dispatch(action,detail);
        else if(profile.introSeen)start();else overlay('intro');
        break;
      case 'story': profile.introSeen = true; start(); break;
      case 'lesson':
        if (state.lesson === 'first-flow') r.v35FlowCue = true;
        profile.lessons.push(state.lesson);
        persist();
        overlay('');
        break;
      case 'help': if (!r?.flowing) overlay('help'); break;
      case 'restart': if (!r?.flowing) overlay('restart'); break;
      case 'retry':
      case 'restart-confirm': if(r&&!r.awaitingRevive)start(r.index,r.role);break;
      case 'result': if (r?.result?.committed) showResult();break;
      case 'settings':
        if(state.overlay==='home'||!state.overlay&&r&&!r.flowing)overlay('settings');
        break;
      case 'close':
        if (state.overlay === 'lesson') return;
        if (state.overlay === 'result') goHome();
        else if(['intro','help','restart','settings'].includes(state.overlay))overlay(state.home?'home':'');
        else campaign.dispatch(action,detail);
        break;
      default: campaign.dispatch(action,detail);break;
    }
  }
  restore();
  return { state,tick,dispatch,hidden,attachSound(value){
    sound=value;
    tools=createTools(state,{sound,say,now:host.now,random:host.random,startClock});
    campaign=createCampaign(state,host,{start,overlay,goHome,showResult,finalizeFailure,persist,say,sound,lessons});
    state.campaign=campaign;
  }};
}
module.exports = { createSession, LESSONS };
