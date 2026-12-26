const { LEVELS, clamp } = require('./rules');
const { getItem, unlockedItem, EXPAND_PRICES } = require('./catalog');
const STORAGE='canal-battle-v36-stage-one';
const giftIds=['rotate','time','bomb'];
const freshDaily=()=>({exposures:0,revive:0,supply:0,freeTime:0,freeCross:0});
const DAILY_CHEST_GOLD=3;
const dayInChina=wall=>new Date(wall+8*3600000).toISOString().slice(0,10);

function loadProgress(host) {
  const old=host.load(STORAGE)||{};
  const rewards=Array.isArray(old.rewards)?[...new Set(old.rewards)].filter(id=>LEVELS.some(l=>l.id===id)):old.cleared?[1]:[];
  let unlocked=0;
  while(unlocked<LEVELS.length-1&&rewards.includes(unlocked+1))unlocked++;
  const capacity=[4,5,6].includes(old.capacity)?old.capacity:4;
  const best=old.bestByLevel&&typeof old.bestByLevel==='object'?{...old.bestByLevel}:{};
  if(rewards.includes(1)&&!best[1]){
    const cp=old.checkpoint;
    best[1]={stars:clamp(old.stars||0,0,3),score:Math.max(0,old.best||0),
      standard:cp?.result?.passed?{score:cp.result.points,stars:cp.result.stars,time:Math.ceil(cp.elapsed||0),revives:0}:null};
  }
  const profile={
    schema:2,rewards,unlocked,cleared:rewards.includes(1),introSeen:!!old.introSeen||rewards.includes(1),
    lessons:Array.isArray(old.lessons)?old.lessons.filter(key=>typeof key==='string'):[],
    gold:Math.max(0,Math.floor(Number(old.gold)||0)),capacity,
    bag:Array.from({length:capacity},(_,i)=>getItem(old.bag?.[i])?.id||null),
    gifted:Array.isArray(old.gifted)?[...new Set(old.gifted.filter(id=>giftIds.includes(id)))]:[],
    stars:best[1]?.stars||0,best:best[1]?.score||0,bestByLevel:best,checkpoint:old.checkpoint||null,
    lastIndex:clamp(Math.floor(old.lastIndex||0),0,unlocked),lastRole:clamp(Math.floor(old.lastRole||0),0,3),
    failStreak:Math.max(0,Math.floor(old.failStreak||0)),gamesSinceInterstitial:Math.max(0,old.gamesSinceInterstitial||0),
    lastFullscreen:Math.max(0,old.lastFullscreen||0),lastInterstitial:Math.max(0,old.lastInterstitial||0),
    adDay:typeof old.adDay==='string'?old.adDay:'',daily:{...freshDaily(),...old.daily},
    chestDay:typeof old.chestDay==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(old.chestDay)?old.chestDay:'',
  };
  for(const key of ['soundEnabled','effectsEnabled','villagersEnabled','ambienceEnabled','musicEnabled'])profile[key]=old[key]!==false;
  profile.reduceMotion=!!old.reduceMotion;
  return profile;
}
function saveProgress(host,profile){return host.save(STORAGE,profile);}
function shopOpen(p){return p.rewards.includes(5);}
function chestStatus(p,wall){
  if(!shopOpen(p))return 'locked';
  return p.chestDay>=dayInChina(wall)?'claimed':'ready';
}
function claimChest(p,wall){
  if(chestStatus(p,wall)!=='ready')return false;
  p.chestDay=dayInChina(wall);
  p.gold+=DAILY_CHEST_GOLD;
  return true;
}
function nextIndex(p){
  const index=LEVELS.findIndex((level,i)=>i<=p.unlocked&&!p.rewards.includes(level.id));
  return index<0?null:index;
}
function pendingGifts(p){return giftIds.filter(id=>unlockedItem(p,id)&&!p.gifted.includes(id));}
function claimGifts(p){
  const gifts=[];
  for(const id of pendingGifts(p)){
    const slot=p.bag.indexOf(null);if(slot<0)break;
    p.bag[slot]=id;p.gifted.push(id);gifts.push(getItem(id).name);
  }
  return gifts;
}
function buy(p,id){
  const item=getItem(id),slot=p.bag.indexOf(null);
  if(!item||!unlockedItem(p,id))return '这个道具还没解锁。';
  if(slot<0)return '背包装满了。';
  if(p.gold<item.price)return '金币不够。';
  p.gold-=item.price;p.bag[slot]=id;return '';
}
function expand(p){
  const price=EXPAND_PRICES[p.capacity];
  if(!price||p.gold<price)return false;
  p.gold-=price;p.capacity++;p.bag.push(null);return true;
}
function replacementNeed(p,n){return Math.max(0,n-p.bag.filter(id=>!id).length);}
function rewardPlan(p,id,n,slots){
  if(!getItem(id)||!Number.isInteger(n)||n<1||slots.length!==replacementNeed(p,n)||
    new Set(slots).size!==slots.length||slots.some(i=>!Number.isInteger(i)||!getItem(p.bag[i])))return null;
  return {id,n,slots:[...slots],before:[...p.bag],capacity:p.capacity};
}
function awardPlan(p,plan){
  if(!plan||p.capacity!==plan.capacity||p.bag.some((id,i)=>id!==plan.before[i])||
    !rewardPlan(p,plan.id,plan.n,plan.slots))return false;
  const copy=[...p.bag];
  for(const i of plan.slots)copy[i]=null;
  for(let i=0;i<plan.n;i++)copy[copy.indexOf(null)]=plan.id;
  p.bag=copy;return true;
}
function daily(p,wall){
  const day=dayInChina(wall);
  if(p.adDay!==day){p.adDay=day;p.daily=freshDaily();}
  return p.daily;
}
function recordBest(p,r,result){
  const id=r.level.id,old=p.bestByLevel[id]||{score:0,stars:0,standard:null};
  const standard={score:result.points,time:Math.ceil(r.elapsed),stars:result.stars,revives:r.revives};
  const improves=!r.assisted&&(!old.standard||standard.score>old.standard.score||
    standard.score===old.standard.score&&standard.time<old.standard.time);
  p.bestByLevel[id]={stars:Math.max(old.stars,result.stars),score:Math.max(old.score,result.points),
    standard:improves?standard:old.standard};
  if(id===1){p.stars=p.bestByLevel[1].stars;p.best=p.bestByLevel[1].score;}
}
function progressRank(p,clearedOnly=false){
  const results=clearedOnly?p.rewards.map(id=>p.bestByLevel[id]).filter(Boolean):Object.values(p.bestByLevel);
  return {name:'我',clear:p.rewards.length,stars:results.reduce((n,r)=>n+r.stars,0),
    score:results.reduce((n,r)=>n+r.score,0),me:true};
}
module.exports={loadProgress,saveProgress,shopOpen,nextIndex,pendingGifts,claimGifts,buy,expand,replacementNeed,
  rewardPlan,awardPlan,daily,recordBest,progressRank,chestStatus,claimChest,DAILY_CHEST_GOLD};
