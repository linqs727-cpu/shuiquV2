const { NAMES, LEVELS, inside, key, pos, blocked, canPlace, freshRound, matchedPorts, irrigation } = require('../shared/rules');
const { ROLES } = require('../shared/catalog');
const { levelTip } = require('../shared/level-copy');
const { loadProgress,saveProgress,recordBest } = require('../shared/progress');
const { createCampaign } = require('./campaign');
const { createTools,teaching,prompt,cellAllowed } = require('./tools');

const LESSONS = {
  'first-place': ['来铺第一段水渠', '点亮着的空田格，就能把手里的水渠铺进去。铺的时候记得对齐接口。'],
  'first-undo': ['放错了？收回来！', '再点一下带 ↶ 的水渠，就能把它收回来。只有最后铺的那段可以这样收回。'],
  'first-flow': ['试试放水', '还想多浇几块田，可以接着铺。准备好了就点「放水」，看看水能流到哪儿。'],
  level2:['让水走两条路','三通能把水分成两路，十字水渠有四个口。它们的方向固定，铺的时候记得对齐。'],
  level3:['石块挡住去路','石头底下也有田，得算进去。先点阿石的「爆破」，再点石头。炸开后就能铺水渠。'],
  level5:['送你一把扳手','跟着黄色提示铺两段。第二段方向不对，就用送你的扳手转一下。'],
  'level5-free':['水渠转向','有扳手的话，先点扳手，再点一段自己铺的水渠，就能转动它。'],
  'wrench-turn':['用扳手转向','这段竖着的水渠接不上左边。点扳手，再点橙色标记的水渠看效果。接得上了，就再点一下。'],
  level6:['干裂的田地','裂开的田也要浇水。把水引过去，它就会慢慢变绿。'],
  level7:['绕开村民的屋子','树和房子都不能炸，也不用浇水。铺水渠时绕过去就行。'],
  level8:['阿十的十字技能','点阿十的「十字」，再点一块空田，就能多铺一段十字水渠，手里的材料还在。'],
  level10:['阿实的改道技能','先按提示铺一段，再点「改道」。点那段水渠，再点新位置，就能原样搬过去。'],
  level12:['阿市的囤积技能','手里的水渠用不上？点「囤积」先收起来。铺好下一段，再点「取回」。'],
  level14:['两处水源','泉眼自己就能出水。上田和下田可以分开铺，不用把两边接起来。'],
  repair:['应急救援','已经铺好的水渠还在。你可以免费换两段。点自己铺的水渠，选个新形状，再点「确认替换」。修的时候不计时。'],
};
const QUOTES = {
  first: [['farmer','可算有水啦！你第一次修渠就帮了咱们大忙。'],['aunt','这第一条渠修成啦，往后种菜可省心多了！'],['boy','快看快看！村里第一条新水渠通水啦！']],
  full: [['farmer','一块田都没落下，今年的收成有盼头喽！'],['aunt','每块田都喝到水啦，明天又有新鲜菜吃了！'],['boy','哇！所有的田都喝到水啦！']],
  three: [['farmer','修得又快又好，这手艺可真了不起！'],['aunt','这么大一片田都浇到了，今年的菜一定长得好！'],['grandma','这水流得真顺！忙完了，进屋喝口茶吧。']],
  two: [['aunt','大部分庄稼都救回来啦，真不错！'],['farmer','这水走得顺，大片田地都喝上水喽。'],['boy','好多田都变绿啦！我去告诉大家！']],
  one: [['grandma','田里总算有水了，剩下的咱们慢慢想办法。'],['farmer','田里有水啦，再多接几段就更好了！'],['aunt','多亏了你，已经有不少庄稼喝上水啦。']],
};

function createSession(host) {
  const profile=loadProgress(host);
  const state = {
    round: null, home: true, overlay: 'home', hidden: false, profile, placement: [],
    reduceMotion: profile.reduceMotion || host.reducedMotion, speech: '', speechAt: 0, modalScroll: 0, toolFX:[],
  };
  const initialSpeech = '点亮着的空田格，先练习铺水渠和收回水渠。';
  let sound,tools,campaign;
  let lastAmbient = 0;
  function persist() { return saveProgress(host,profile); }
  function say(speech) {
    if (state.speech === speech) return;
    state.speech = speech;
    state.speechAt = host.now();
  }
  function sayAfterPaving(speech) {
    const r=state.round;
    if(r.tutorialStep<2||teaching(r)||!Object.keys(r.pipes).length){say(speech);return;}
    for(let row=0;row<r.level.n;row++){
      for(let col=0;col<r.level.n;col++){
        if(canPlace(r,key(row,col))){say(speech);return;}
      }
    }
    say('水渠都铺好啦，放水看看成果吧！');
  }
  function overlay(type) {
    const old = state.overlay;
    state.overlay = type;
    if(type==='result'&&old!==type)state.shareFailed=false;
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
    sayAfterPaving(prompt(r)||(index===0?initialSpeech:r.assisted?'这次少了几块石头，三星也不用做本关挑战。':
      levelTip(r.level)||ROLES[r.role].enter));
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
    say(r.result.passed ? '过关啦！可以补点道具，再去下一关。' : '用过的道具已放回背包。准备好就再试一次。');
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
        say('这里不能铺水渠，也不能用道具。');
      }
      return;
    }
    if(blocked(r.terrain[cell])){
      sound.play('invalid');say(r.terrain[cell]==='rock'?'石头底下也有田。先炸开石头，再铺水渠。':'这里铺不了水渠，绕过去吧。');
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
        say(teaching ? '收回来啦！接着往亮着的格子铺吧。' :
          '最后铺的那段已收回，可以重新铺。');
      } else {
        sound.play('invalid');
        say(viaDrag ? '水渠要拖到空田格。想收回来，就再点一下最后铺的那段。' :
          r.pipes[cell].source==='pre'?'这是原来就有的水渠，收不回来。':'只能收回最后铺的那一段，看黄色四角就能找到它。');
      }
      return;
    }
    if (!r.queue.length) { sound.play('invalid'); say('手里没有水渠了。'); return; }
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
      else{r.roleLesson.phase='done';r.lastTick=now;say('会收、会取啦！接下来按自己的想法铺吧。');}
    } else if (r.tutorialStep === 0) {
      r.tutorialStep = 1;
      say('点一下带 ↶ 的那段水渠，把它收回来。');
    } else {
      if (r.tutorialStep === 1) r.lastTick = now;
      r.tutorialStep = 2;
      const remind=r.index===1&&!r.undoHintShown;r.undoHintShown=true;
      sayAfterPaving('铺好了' + NAMES[mask] + (remind?'。放错了？再点一下刚铺的那段就能收回。':'。接着把下一段对齐吧。'));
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
    const saved=persist();
    if(result.passed&&saved!==false)campaign.syncFriendProgress();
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
    say('放水啦！看看水能流到哪儿。');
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
          say(full ? '每块田都浇到了！' : '大部分田都浇到了，庄稼又绿了！');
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
      say(r.tutorialStep === 1 ? '再点一下带 ↶ 的水渠试试。' :
        '当前：' + NAMES[r.queue[0]] + '。点空田格，或把水渠拖过去。');
      return;
    }
    if (action === 'drag-miss') { say('拖到空田格里，才能把水渠铺下去。'); return; }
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
      say('这段水渠丢掉了，下一段已经补上。');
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
    tools=createTools(state,{sound,say,sayAfterPaving,now:host.now,random:host.random,startClock});
    campaign=createCampaign(state,host,{start,overlay,goHome,showResult,finalizeFailure,persist,say,sound,lessons});
    state.campaign=campaign;
  }};
}
module.exports = { createSession, LESSONS };
