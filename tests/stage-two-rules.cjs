const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const baseline=path.join(root,'V36交付审查输入','水渠大作战_V36_Codex交付包','levels','V36_golden_baseline_01_20.json');
const golden=JSON.parse(fs.readFileSync(baseline,'utf8'));
const {LEVELS,freshRound,solution,simulate,irrigation,MASKS,suggestPlacement}=require('../game/shared/rules');
const {createSession}=require('../game/scenes/session');
const {createServices}=require('../game/platform/services');
const {daily}=require('../game/shared/progress');
const report={checks:[],progression:[]};
function check(label,actual,expected){
  assert.deepEqual(actual,expected,label);
  report.checks.push(label);
}
const legacyLevels=LEVELS.slice(0,20);
check('original level configurations',legacyLevels,JSON.parse(fs.readFileSync(path.join(path.dirname(baseline),'V36_levels_01_20.json'),'utf8')));
const matchSim=(a,b,label)=>{
  assert.deepEqual([...a.visited],[...b.visited],label+' BFS order');
  assert.deepEqual(a.depth,b.depth,label+' BFS depth');
  assert.equal(a.bonusConnected,b.bonusConnected,label+' bonus connection');
};
for(const [i,l] of legacyLevels.entries()){
  for(const name of ['standard','replay','assisted']){
    const g=golden.levels[i][name];if(!g)continue;
    const r=freshRound(0,i,{rewards:g.firstClear?[]:[l.id],bag:['rotate',null,null,null],failStreak:g.assisted?3:0});
    const label=l.id+' '+name,s=solution(l,r.terrain);
    const config={total:r.total,base:r.base,terrain:r.terrain,initialPipes:r.pipes,initialQueue:r.queue,
      wrenchLesson:r.wrenchLesson,roleLesson:r.roleLesson};
    check(label+' initial state',config,Object.fromEntries(Object.keys(config).map(k=>[k,g[k]])));
    matchSim(simulate(r),g.preResult,label);
    for(const k of s.order)r.pipes[k]||={mask:s.nodes.get(k),source:'normal'};
    const {result}=irrigation(r,0);
    matchSim(result.sim,g.idealLayout,label);
    check(label+' network rate and challenge',[result.rate,result.challenge],[g.idealLayout.rate,g.idealLayout.challenge]);
  }
}

const lessons=['first-place','first-undo','first-flow'];
const cleared=n=>Array.from({length:n},(_,i)=>i+1);
const noop=()=>{};
const clock=Date.UTC(2026,11,23,4);
function harness(old={},opts={}){
  let now=0,saved=structuredClone(old),ad={shown:true,status:'complete'},wall=clock;
  const events=[],calls=[];
  const host={load:()=>saved,save:(key,value)=>{assert.equal(key,'canal-battle-v36-stage-one');saved=structuredClone(value);},
    now:()=>now,wallNow:()=>wall+now,random:()=>.33,reducedMotion:!!opts.reduced,services:{
      available:()=>!!opts.ads,play:async kind=>{calls.push(kind);return ad;}, rankingAvailable:false,
    }};
  const game=createSession(host);
  game.attachSound({play:name=>events.push(name),unlock:noop,stopChannel:noop,syncAmbience:noop,stopWater:noop,
    startWater:noop,villagers:noop,sprout:noop,applySetting:noop,halt:noop});
  const s=game.state,tap=(act,detail)=>game.dispatch(act,detail),wait=async()=>{for(let i=0;i<6;i++)await Promise.resolve();};
  const dismiss=()=>{if(s.overlay==='lesson')tap('lesson');};
  const cell=k=>tap('cell',{cell:k});
  const flow=()=>{tap('flow');if(s.round.flowing)tap('flow');};
  const step=ms=>{now+=ms;game.tick(now);};
  const level=index=>{
    if(!s.home)tap('home');
    if(index===0&&!s.profile.cleared){tap('continue');if(s.overlay==='intro')tap('story');}
    else{tap('levels');tap('level-enter',index);}
    if(s.overlay==='shop')tap('shop-continue');
    if(s.overlay==='prepare')tap('prep-start');
    dismiss();assert.equal(s.round.index,index);
    return s.round;
  };
  return {s,tap,cell,step,level,dismiss,flow,events,calls,wait,setAd:x=>{ad=x;},nextDay:()=>{wall+=86400000;},save:()=>saved};
}

function build(h,r,{useRock=false}={}){
  const layout=solution(r.level,r.terrain);
  for(const k of layout.order.slice(r.level.pre)){
    if(r.wrenchLesson?.phase!=='done'&&r.wrenchLesson&&k===r.wrenchLesson.target){
      h.cell(k);h.dismiss();
      const before=r.pipes[k].mask,slot=r.bag.indexOf('rotate');
      h.tap('item',slot);h.cell(k);
      check('wrench preview holds pipe/does not consume',[r.pipes[k].mask,r.bag[slot]],[before,'rotate']);
      h.cell(k);assert.equal(r.wrenchLesson.phase,'done');assert.equal(r.bag[slot],null);
    }else if(r.roleLesson?.phase!=='done'&&r.roleLesson?.id==='real'){
      h.cell(r.roleLesson.wrong);h.tap('skill');h.cell(r.roleLesson.wrong);h.cell(k);
      assert.equal(r.roleLesson.phase,'done');assert.equal(r.pipes[r.roleLesson.wrong],undefined);
    }else if(r.roleLesson?.phase!=='done'&&r.roleLesson?.id==='market'){
      h.tap('skill');h.cell(k);
    }else h.cell(k);
    h.dismiss();
    assert.equal(r.pipes[k]?.mask,layout.nodes.get(k),r.level.id+' board position '+k);
  }
  if(useRock&&layout.rockExtras.length){
    const {k}=layout.rockExtras[0];h.tap('skill');h.cell(k);h.cell(k);
  }
}
const first=harness({introSeen:true,lessons});
const fullBoardCue='水渠都铺好啦，放水看看成果吧！';
for(const [i,l] of legacyLevels.entries()){
  const r=first.level(i),layout=solution(r.level,r.terrain);
  if(l.id===12){
    first.tap('skill');first.cell(r.roleLesson.firstKey);first.tap('skill');first.cell(r.roleLesson.secondKey);
    assert.equal(r.roleLesson.phase,'done');
    for(const k of layout.order.slice(l.pre+2))first.cell(k);
  }else build(first,r,{useRock:l.id===3});
  if(l.id===14)check('spring and prelaid pipes allow the board-full cue',first.s.speech,fullBoardCue);
  first.flow();
  assert.equal(first.s.overlay,'result','result '+l.id);
  assert.ok(r.result.passed,'V36 queue clears '+l.id+' ('+r.result.rate+')');
  assert.equal(first.s.profile.unlocked,Math.min(i+1,LEVELS.length-1));
  assert.equal(r.result.gold,Math.floor(r.result.points/150));
  report.progression.push({id:l.id,role:r.role,coverage:r.result.rate,stars:r.result.stars,points:r.result.points,coins:r.result.gold});
}
check('one profile cleared all twenty levels through ordinary actions',first.s.profile.rewards,cleared(20));
check('fixed debut roles',report.progression.filter(row=>[8,10,12].includes(row.id)).map(row=>row.role),[1,2,3]);

const skillClear=harness({rewards:cleared(8),lessons});
const skillRound=skillClear.level(7);
const skillRoute=solution(skillRound.level,skillRound.terrain).order.slice(skillRound.level.pre);
for(const cell of skillRoute.slice(0,-1))skillClear.cell(cell);
assert.notEqual(skillClear.s.speech,fullBoardCue,'one empty field still needs a pipe');
skillClear.tap('skill');skillClear.cell(skillRoute.at(-1));
check('a skill pipe can complete the board and show the cue',skillClear.s.speech,fullBoardCue);

async function services(){
for(const index of [0,5,49]){
  const free=harness({introSeen:true,rewards:cleared(index),lessons});
  const round=free.level(index),counter=daily(free.s.profile,clock);
  Object.assign(counter,{exposures:12,revive:4});
  const failedBoard=structuredClone(round.pipes),queue=[...round.queue],bag=[...round.bag];
  for(const used of [1,2]){
    free.flow();
    assert.equal(free.s.overlay,'revive');
    assert.equal(round.result.committed,undefined);
    const before=round.remaining;
    free.tap('revive-ad');
    assert.equal(round.revives,used-1);
    free.tap('revive-free');free.tap('revive-free');free.dismiss();
    check('free revive '+used+' on level '+(index+1),
      [round.revives,round.remaining,round.repair.left,round.pipes,round.queue,round.bag],
      [used,before+Math.max(10,Math.round(round.base*.5)),2,failedBoard,queue,bag]);
    free.tap('repair-finish');
  }
  free.flow();
  check('third failure settles without ad or free revive',[free.s.overlay,round.result.committed,free.calls,counter.revive,counter.exposures],
    ['result',true,[],4,12]);
  free.tap('supply');free.tap('free-supply');
  assert.equal(free.s.overlay,'result');
  free.tap('retry');
  assert.equal(free.s.round.revives,0);
}

const stock=harness({rewards:cleared(15),gold:160,bag:['time','bomb','cross','hammer','rotate','compass'],
  capacity:6,gifted:['rotate','time','bomb']},{ads:true});
const {s,tap,wait}=stock;
tap('shop');
tap('buy','cart');check('full bag blocks purchase',s.profile.gold,160);
tap('free-supply');tap('free-reward','time');tap('reward-slot',4);
const oldBag=[...s.profile.bag];
stock.setAd({shown:true,status:'cancel'});tap('reward-confirm');await wait();
check('cancelled video preserves inventory and reward quota',[s.profile.bag,s.profile.daily.freeTime],[oldBag,0]);
stock.setAd({shown:false,status:'error'});tap('reward-confirm');await wait();
check('load failure preserves quota and impressions',[s.profile.daily.freeTime,s.profile.daily.exposures],[0,1]);
stock.setAd({shown:true,status:'complete'});tap('reward-confirm');tap('reward-confirm');await wait();
check('finished video changes chosen slot once',[s.profile.bag[4],s.profile.daily.freeTime,s.profile.daily.exposures],['time',1,2]);
stock.nextDay();check('day rollover in UTC+8',daily(s.profile,clock+86400000).freeTime,0);
tap('close');check('free supply returns to shop',s.overlay,'shop');
tap('close');
const r=stock.level(15);
stock.step(500);
const timeBefore=r.remaining;
tap('item',0);
check('sandglass adds remaining time only',[r.remaining-timeBefore,r.base,r.penalty],[15,timeBefore,0]);
tap('item',2);
check('cross inserts a piece and deducts 50 points',[r.queue[0],r.itemCross,r.penalty],[15,1,50]);
stock.flow();
check('pending revive does not commit failure',s.overlay,'revive');
tap('revive-ad');await wait();stock.dismiss();
const paused=r.remaining;
stock.step(1400);
check('revive and repair preserve a paused clock',[r.revives,r.repair.left,r.remaining],[1,2,paused]);
tap('repair-finish');stock.step(600);
assert.ok(r.remaining<paused);
stock.flow();tap('revive-ad');await wait();stock.dismiss();
check('second revive and first daily counter',[r.revives,s.profile.daily.revive],[2,2]);
tap('repair-finish');
stock.flow();
check('final failure refunds spent items',[s.overlay,r.result.committed,r.bag],[ 'result',true,s.profile.bag]);
tap('supply');tap('supply-choice','cross');tap('reward-slot',0);tap('reward-slot',1);tap('reward-confirm');await wait();
check('failed-attempt supply replaces two distinct slots',[s.profile.bag.slice(0,2),r.result.supplyClaimed,s.profile.daily.supply],
  [['cross','cross'],true,1]);
tap('supply');check('same settlement cannot claim twice',s.overlay,'result');

const repair=harness({rewards:cleared(5),gifted:['rotate','time','bomb']},{ads:true});
const damaged=repair.level(5);
const path6=solution(damaged.level,damaged.terrain).order.slice(damaged.level.pre);
repair.cell(path6[0]);repair.flow();repair.tap('revive-ad');await repair.wait();repair.dismiss();
repair.cell(path6[0]);const oldMask=damaged.pipes[path6[0]].mask;
const replacement=MASKS.find(mask=>mask!==oldMask);
repair.tap('repair-mask',replacement);
check('repair preview preserves the actual pipe',damaged.pipes[path6[0]].mask,oldMask);
repair.tap('repair-confirm');
check('repair confirms selected mask once',[damaged.pipes[path6[0]].mask,damaged.repair.left],[replacement,1]);
const repairResult=irrigation({...damaged,pipes:Object.fromEntries(Array.from(solution(damaged.level,damaged.terrain).nodes,
  ([k,mask])=>[k,{mask,source:'hand'}]))},0).result;
check('a revived full layout earns at most two stars',repairResult.stars,2);

const goods=harness({rewards:cleared(19),capacity:6,bag:['bomb','hammer','compass','cart',null,null],
  gifted:['rotate','time','bomb']});
const goodsRound=goods.level(19),board=solution(goodsRound.level,goodsRound.terrain);
const [firstPipe]=board.order.slice(goodsRound.level.pre);
const protectedCell=Object.keys(goodsRound.terrain).find(k=>['tree','house','high'].includes(goodsRound.terrain[k]));
const anyRock=Object.keys(goodsRound.terrain).find(k=>goodsRound.terrain[k]==='rock');
goods.tap('item',0);goods.cell(protectedCell);
check('item bomb cannot clear protected ground or consume itself',goodsRound.bag[0],'bomb');
goods.cell(anyRock);
check('item bomb clears legal target without penalty',[goodsRound.terrain[anyRock],goodsRound.bag[0],goodsRound.penalty],[undefined,null,0]);
const chosen=suggestPlacement(goodsRound);
assert.ok(chosen);
goods.tap('item',2);check('compass displays one BFS-connected target',[goodsRound.hint,goodsRound.bag[2]],[chosen,null]);
goods.cell(firstPipe);const mask=goodsRound.pipes[firstPipe].mask;
goods.tap('item',1);goods.cell(firstPipe);
check('hammer recovers hand pipe without changing shape',[goodsRound.pipes[firstPipe],goodsRound.queue[0],goodsRound.bag[1]],
  [undefined,mask,null]);
const preserved=goodsRound.queue.slice(4);
goods.tap('item',3);
check('cart replaces exactly four heads and consumes once',[goodsRound.queue.slice(4),goodsRound.bag[3],goodsRound.used.cart],
  [preserved,null,1]);
goods.tap('restart');goods.tap('restart-confirm');
check('aborted attempt restores all inventory',goods.s.round.bag,['bomb','hammer','compass','cart',null,null]);

const inter=harness({rewards:cleared(5),gamesSinceInterstitial:2},{ads:true});
const ir=inter.level(5);build(inter,ir);inter.flow();
inter.tap('next');inter.tap('next');await inter.wait();
check('interstitial shows once after third settlement and routes to next shop',[inter.calls,inter.s.overlay,inter.s.target],
  [['interstitial'],'shop',6]);

const ads=[];
const adFactory=(kind)=>()=>{
  let close,error;
  const handle={show:async()=>{ads.push(kind);},load:async()=>{},onClose:fn=>{close=fn;},
    offClose:fn=>{if(close===fn)close=null;},onError:fn=>{error=fn;},offError:fn=>{if(error===fn)error=null;},
    event:value=>close?.(value)};
  ads.push(handle);return handle;
};
const gateway=createServices({createRewardedVideoAd:adFactory('rewarded'),createInterstitialAd:adFactory('interstitial')},
  {adsEnabled:true,rewardedAdUnitId:'test',interstitialAdUnitId:'test'});
let operation=gateway.play('rewarded');
const rewarded=ads[0];
rewarded.event({isEnded:false});
check('native incomplete close',await operation,{status:'cancel',shown:true});
operation=gateway.play('rewarded');
rewarded.event({isEnded:true});rewarded.event({isEnded:true});
check('native complete close and repeated event',await operation,{status:'complete',shown:true});
operation=gateway.play('interstitial');
ads.find(handle=>typeof handle==='object'&&handle!==rewarded).event();
check('native interstitial close does not need a reward field',await operation,{status:'complete',shown:true});

const calls=[];
const rankGateway=createServices({
  login:({success})=>success({code:'wx-fixture'}),
  request(params){
    calls.push([new URL(params.url).pathname,params.data,params.header]);
    let data;
    if(params.url.endsWith('/session'))data={token:'session-fixture'};
    else if(params.url.endsWith('/settlement'))data={ok:true};
    else data={rows:[{name:'记录',score:900,time:32,stars:3}],nextCursor:params.data.cursor?'':'page-2'};
    params.success({statusCode:200,data});
  },
},{rankingBaseUrl:'https://ranking.example.test'});
const p1=await rankGateway.fetchRanking('single',6);
const p2=await rankGateway.fetchRanking('single',6,p1.nextCursor);
await rankGateway.submitRanking({attemptId:'fixture-1',level:6,assisted:true});
check('ranking requests logged-in pages and supports empty next cursor',[p1.rows[0].score,p2.nextCursor,calls.length],[900,'',4]);
check('client session exchange and paging data',calls.slice(0,3).map(([p,data])=>[p,data]),
  [['/session',{code:'wx-fixture'}],['/rank',{tab:'single',level:6,cursor:''}],['/rank',{tab:'single',level:6,cursor:'page-2'}]]);

let resizeBanner,loadBanner,shown=0,destroyed=0,style;
const bannerGateway=createServices({createBannerAd:options=>{
  style=options.style;
  return {style,onResize:fn=>{resizeBanner=fn;},onLoad:fn=>{loadBanner=fn;},onError:noop,
    show:()=>{shown++;},destroy:()=>{destroyed++;}};
}},{adsEnabled:true,bannerAdUnitId:'banner-fixture'});
const viewport={width:390,height:844,safeBottom:34,safeTop:44};
const hiddenAds=createServices({createRewardedVideoAd:adFactory('rewarded'),createInterstitialAd:adFactory('interstitial'),
  createBannerAd:()=>assert.fail('disabled ad cannot create a banner')},
{adsEnabled:false,rewardedAdUnitId:'test',interstitialAdUnitId:'test',bannerAdUnitId:'test'});
check('disabled ad settings override all configured ad IDs',
  [hiddenAds.available('rewarded'),hiddenAds.available('interstitial'),hiddenAds.setBanner(true,viewport),await hiddenAds.play('rewarded')],
  [false,false,0,{status:'error',shown:false}]);
check('banner first reserves no space until exact size is known',bannerGateway.setBanner(true,viewport),0);
loadBanner();resizeBanner({width:320,height:78});
check('banner reserves height at safe-area bottom',[bannerGateway.setBanner(true,viewport),style.left,style.top],[86,35,732]);
await Promise.resolve();
bannerGateway.setBanner(false,viewport);
check('banner detaches on gameplay',[shown,destroyed],[1,1]);

const out=process.env.V36_RULES_OUTPUT||path.join(root,'阶段二验收','规则与交易记录.json');
fs.writeFileSync(out,JSON.stringify(report,null,2));
console.log('PASS',report.checks.length,'checks,',report.progression.length,'levels through normal actions');
}
services().catch(error=>{console.error(error);process.exitCode=1;});
