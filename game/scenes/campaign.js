const { LEVELS, simulate, findRepairHints } = require('../shared/rules');
const { ROLES, validRole, fixedRole, allowedRoles, unlockedItem, getItem } = require('../shared/catalog');
const { shopOpen,nextIndex,pendingGifts,claimGifts,buy,expand,replacementNeed,rewardPlan,awardPlan,daily,progressRank,
  chestStatus,claimChest,DAILY_CHEST_GOLD }=require('../shared/progress');

const reviveSeconds=round=>Math.max(10,Math.round(round.base*.5));
const REVIVES_PER_ROUND=2;
const todayKey=id=>id==='time'?'freeTime':'freeCross';

function createCampaign(state,host,{start,overlay,goHome,showResult,finalizeFailure,persist,say,sound,lessons}){
  const p=state.profile,platform=host.services,social=platform?.social;
  const syncFriendProgress=()=>social?.syncProgress(progressRank(p,true));
  const inRanking=scope=>state.overlay==='rank'&&state.rankScope===scope;
  const wallTime=()=>host.wallNow?.()??Date.now();
  const dailyChestStatus=()=>chestStatus(p,wallTime());
  const dailyStatus=()=>daily(p,host.wallNow?.()??Date.now());
  const adAvailable=kind=>!!platform?.available(kind);
  const capped=()=>dailyStatus().exposures>=12;
  const reviveEligible=()=>{
    const r=state.round;
    if(!r?.awaitingRevive||r.revives>=REVIVES_PER_ROUND)return false;
    return !adAvailable('rewarded')||(r.level.id>=6&&dailyStatus().revive<4&&!capped());
  };
  const supplyEligible=()=>{
    const r=state.round;
    return adAvailable('rewarded')&&r?.result?.committed&&!r.result.passed&&r.revives>=REVIVES_PER_ROUND&&
      !r.result.supplyClaimed&&dailyStatus().supply<2&&!capped();
  };
  const stateBack=()=>state.home?'home':'result';
  function returnTo(type,notice=''){
    state.notice=notice;
    if(type==='result')showResult();
    else overlay(type||stateBack());
  }
  function openLevels(){
    state.levelFilter=false;
    state.levelJump=nextIndex(p)??p.unlocked;
    returnTo('levels');
  }
  function grants(){
    const received=claimGifts(p);
    if(received.length){persist();sound.play('gift');}
    return received;
  }
  function shop(target,origin){
    if(!shopOpen(p))return;
    state.target=target;state.shopOrigin=origin;
    const received=grants();
    returnTo('shop',received.length?'教学送你的道具已放进背包：'+received.join('、')+'。':'');
  }
  function enter(index,from=stateBack()){
    if(!Number.isInteger(index)||index<0||index>p.unlocked||index>=LEVELS.length)return;
    if(index<5||!shopOpen(p)){start(index,validRole(LEVELS[index],p.lastRole));return;}
    shop(index,from);
  }
  function refreshRanking(more=false){
    if(more&&(!state.rankCursor||state.rankLoading))return;
    if(!more){
      state.rankRows=[];state.rankCursor='';
      state.rankStatus=platform?.rankingAvailable?'加载中…':'目前只显示这台设备上的成绩';
    }
    if(!platform?.rankingAvailable)return;
    const token={tab:state.rankTab,level:state.rankLevel,cursor:state.rankCursor};
    state.rankRequest=token;
    state.rankLoading=true;
    platform.fetchRanking(token.tab,token.level,token.cursor).then(({rows,nextCursor})=>{
      if(state.rankRequest!==token)return;
      state.rankRows=more?[...state.rankRows,...rows]:rows;
      state.rankCursor=nextCursor;state.rankLoading=false;state.rankStatus=state.rankRows.length?'联网排行榜':'还没有联网成绩';
    }).catch(()=>{
      if(state.rankRequest!==token)return;
      state.rankLoading=false;
      state.rankStatus=more?'加载失败，再试一次吧':'暂时连不上网，先看看这台设备上的成绩';
    });
  }
  function rank(from){
    state.rankFrom=from;state.rankFromScroll=state.modalScroll;state.rankTab||='progress';state.rankLevel||=1;
    state.rankScope=social?.friendsAvailable?'friends':'local';
    returnTo('rank');
    if(state.rankScope==='friends')refreshFriends();
    else refreshRanking();
  }
  async function refreshFriends(){
    const token={};
    state.friendRequest=token;state.friendStatus='loading';
    const status=await social.openFriends();
    if(state.friendRequest!==token||!inRanking('friends'))return;
    if(status==='ready'){
      syncFriendProgress();
      state.friendStatus=social.refreshFriends()?'ready':'unavailable';
    }else state.friendStatus=status;
  }
  function payAd(kind,eligible,reward,back){
    if(state.pendingAd||capped()||!eligible())return;
    if(!adAvailable(kind)){back('现在还看不了广告。');return;}
    const op={kind};state.pendingAd=op;
    returnTo('ad');
    const done=result=>{
      if(state.pendingAd!==op)return;
      state.pendingAd=null;
      const wasEligible=eligible();
      if(result.shown){
        const counter=dailyStatus();
        counter.exposures++;
        p.lastFullscreen=host.wallNow?.()??Date.now();
        if(kind==='interstitial'){p.gamesSinceInterstitial=0;p.lastInterstitial=p.lastFullscreen;}
        persist();
      }
      if(kind==='interstitial'){reward();return;}
      if(result.status==='complete'&&wasEligible){reward();return;}
      back(result.status==='cancel'?'广告没看完，这次没有奖励。':result.status==='error'?'广告加载失败，请稍后重试。':'这次领不了了，返回看看吧。');
    };
    Promise.resolve().then(()=>platform.play(kind)).then(done,()=>done({shown:false,status:'error'}));
  }
  function next(){
    const r=state.round;
    if(!r?.result?.committed||!r.result.passed)return;
    if(r.index+1===LEVELS.length){
      shopOpen(p)?shop(null,'result'):openLevels();return;
    }
    const go=()=>enter(r.index+1,'result');
    const eligible=()=>state.round===r&&r.level.id>5&&r.result?.passed&&!r.assisted&&p.failStreak<3&&
      p.gamesSinceInterstitial>=3&&(host.wallNow?.()??Date.now())-Math.max(p.lastFullscreen,p.lastInterstitial)>=60000;
    if(eligible()&&adAvailable('interstitial')&&!capped())payAd('interstitial',eligible,go,go);
    else go();
  }
  function revive(withAd){
    if(state.overlay!=='revive'||withAd!==adAvailable('rewarded'))return;
    const r=state.round;
    const eligible=()=>state.round===r&&reviveEligible();
    const resume=()=>{
      if(withAd)dailyStatus().revive++;
      const extra=reviveSeconds(r);
      r.revives++;r.reviveAdded+=extra;r.remaining+=extra;r.ended=false;r.awaitingRevive=false;
      r.started=true;r.tutorialStep=2;r.result=null;r.hint=null;r.last=null;r.mode=null;r.moveFrom=null;
      r.wet=simulate(r).visited;r.repair={left:2,selected:null,mask:null,hints:findRepairHints(r)};
      state.placement.length=0;state.toolFX.length=0;state.queueMotion=null;
      persist();overlay('');
      sound.play('revive');say('倒计时先停了。你可以换两段自己铺的水渠，也可以直接接着铺。');lessons();
    };
    if(withAd)payAd('rewarded',eligible,resume,notice=>returnTo('revive',notice));
    else if(eligible())resume();
  }
  function freeEligible(id){
    return adAvailable('rewarded')&&(id==='time'||id==='cross')&&shopOpen(p)&&unlockedItem(p,id)&&
      dailyStatus()[todayKey(id)]<1&&!capped();
  }
  function beginReward(kind,id,from,n=1){
    state.reward={kind,id,from,n,slots:[]};
    overlay('reward');
  }
  function confirmReward(){
    const request=state.reward;
    if(!request)return;
    const {kind,id,n,slots,from}=request,plan=rewardPlan(p,id,n,slots);
    if(!plan)return;
    const same=()=>state.reward===request&&p.capacity===plan.capacity&&p.bag.every((value,i)=>value===plan.before[i]);
    if(kind==='gift'){
      if(same()&&pendingGifts(p).includes(id)&&awardPlan(p,plan)){
        p.gifted.push(id);persist();sound.play('gift');state.reward=null;returnTo(from,'教学送你的道具已放进背包。');
      }
      return;
    }
    const r=state.round;
    const eligible=()=>same()&&(kind==='supply'?state.round===r&&supplyEligible():freeEligible(id));
    payAd('rewarded',eligible,()=>{
      if(!awardPlan(p,plan)){returnTo('reward','背包里的东西变了，再选一次吧。');return;}
      if(kind==='supply'){
        dailyStatus().supply++;r.result.supplyClaimed=true;
        if(p.checkpoint)p.checkpoint.result.supplyClaimed=true;
        r.bag=[...p.bag];
      }else dailyStatus()[todayKey(id)]++;
      state.reward=null;persist();sound.play('gift');returnTo(kind==='supply'?'result':from,'道具放进背包啦。');
    },notice=>returnTo('reward',notice));
  }
  function back(){
    switch(state.overlay){
      case 'shop':
        if(state.shopOrigin==='prepare')returnTo('prepare');
        else {
          returnTo(state.shopOrigin);
          if(state.shopOrigin==='levels')state.modalScroll=state.levelReturnScroll||0;
        }
        break;
      case 'prepare':shop(state.target,state.destinationFrom||stateBack());break;
      case 'rank':returnTo(state.rankFrom);state.modalScroll=state.rankFromScroll||0;break;
      case 'challenge':state.shareChallenge=null;returnTo('home');break;
      case 'preview':returnTo(state.previewFrom);state.modalScroll=state.previewFromScroll||0;break;
      case 'reward':{
        const from=state.reward?.from;state.reward=null;returnTo(from);break;
      }
      case 'revive':finalizeFailure();break;
      case 'supply':returnTo('result');break;
      case 'free-supply':returnTo(state.supplyFrom);break;
      case 'daily-chest':returnTo('home');break;
      case 'ad':break;
      default:returnTo(stateBack());
    }
  }
  function dispatch(action,detail){
    switch(action){
      case 'continue':{
        const target=nextIndex(p);
        if(target==null)openLevels();
        else enter(target,'home');
        break;
      }
      case 'levels':openLevels();break;
      case 'level-enter':
        if(state.overlay==='levels'){
          state.levelReturnScroll=state.modalScroll;
          enter(detail,'levels');
        }
        break;
      case 'level-jump':
        if(state.overlay==='levels'&&Number.isInteger(detail)&&detail>=0&&detail<LEVELS.length)state.levelJump=detail;
        break;
      case 'level-filter':
        if(state.overlay==='levels'){
          state.levelFilter=!state.levelFilter;
          state.levelJump=nextIndex(p)??0;
        }
        break;
      case 'next':next();break;
      case 'shop':shop(state.overlay==='prepare'?state.target:nextIndex(p),
        ['prepare','bag'].includes(state.overlay)?state.overlay:stateBack());break;
      case 'failed-shop':shop(state.round.index,'result');break;
      case 'bag':if(shopOpen(p)){grants();returnTo('bag');}break;
      case 'buy':
        if(state.overlay==='shop'){
          const msg=buy(p,detail);state.notice=msg||'已购买 '+getItem(detail).name+' ×1。';
          if(!msg){persist();sound.play('coin');}
        }
        break;
      case 'expand':
        if(state.overlay==='shop'&&expand(p)){grants();persist();sound.play('coin');state.notice='背包多了一格。';}
        break;
      case 'shop-continue':
        if(state.shopOrigin==='prepare'){returnTo('prepare');break;}
        if(state.target==null){openLevels();break;}
        if(!state.home&&state.target===state.round?.index&&!state.round.result?.passed){start(state.target,state.round.role);break;}
        state.destinationFrom=state.shopOrigin;state.prepRole=validRole(LEVELS[state.target],p.lastRole);
        returnTo('prepare');
        break;
      case 'prep-role':{
        const l=LEVELS[state.target];
        if(l&&fixedRole(l)==null&&allowedRoles(l).includes(detail))state.prepRole=detail;
        break;
      }
      case 'prep-start':if(state.overlay==='prepare')start(state.target,state.prepRole);break;
      case 'preview':
        state.previewFrom=state.overlay==='levels'?'levels':stateBack();
        state.previewFromScroll=state.modalScroll;
        state.previewIndex=nextIndex(p)??p.unlocked;returnTo('preview');break;
      case 'preview-level':
        if(state.overlay==='preview'&&Number.isInteger(detail)&&detail>=0&&detail<=p.unlocked){
          state.previewIndex=detail;state.modalScroll=0;
        }
        break;
      case 'rank':rank(state.overlay==='shop'||state.overlay==='levels'?state.overlay:'home');break;
      case 'rank-scope':
        if(state.overlay!=='rank'||!social?.friendsAvailable||!['friends','local'].includes(detail)||state.rankScope===detail)break;
        state.friendRequest=null;state.rankScope=detail;state.modalScroll=0;
        if(detail==='friends')refreshFriends();
        else refreshRanking();
        break;
      case 'friend-refresh':if(inRanking('friends')&&state.friendStatus!=='loading')refreshFriends();break;
      case 'friend-page':
        if(inRanking('friends')&&state.friendStatus==='ready'&&(detail===1||detail===-1))social.pageFriends(detail);
        break;
      case 'rank-more':if(inRanking('local'))refreshRanking(true);break;
      case 'rank-tab':
        if(inRanking('local')&&(detail==='progress'||detail==='single')){state.rankTab=detail;state.modalScroll=0;refreshRanking();}
        break;
      case 'rank-level':
        if(inRanking('local')&&Number.isInteger(detail)&&detail>=1&&detail<=LEVELS.length){state.rankLevel=detail;refreshRanking();}
        break;
      case 'share-challenge':{
        const r=state.round;
        if(state.overlay==='result'&&r?.result?.passed&&r.result.committed&&social?.shareAvailable){
          state.shareFailed=!social.shareChallenge(r.level,r.result.stars);
        }
        break;
      }
      case 'challenge-show':{
        const {level,stars}=detail||{};
        if(!state.home||state.overlay!=='home'||!Number.isInteger(level)||LEVELS[level-1]?.id!==level||
           !Number.isInteger(stars)||stars<1||stars>3)break;
        state.shareChallenge={level,stars};returnTo('challenge');
        break;
      }
      case 'challenge-enter':{
        const level=state.shareChallenge?.level;
        if(state.overlay!=='challenge'||!level||level-1>p.unlocked)break;
        state.shareChallenge=null;
        if(level===1&&!p.introSeen)returnTo('intro');
        else enter(level-1,'home');
        break;
      }
      case 'revive-ad':revive(true);break;
      case 'revive-free':revive(false);break;
      case 'revive-skip':finalizeFailure();break;
      case 'free-supply':if(adAvailable('rewarded')&&shopOpen(p)){state.supplyFrom=state.overlay;returnTo('free-supply');}break;
      case 'daily-chest':
        if(state.overlay==='home'&&dailyChestStatus()!=='locked')returnTo('daily-chest');
        break;
      case 'chest-claim':{
        if(state.overlay!=='daily-chest')break;
        const {chestDay,gold}=p;
        if(!claimChest(p,wallTime()))break;
        if(persist()===false){
          Object.assign(p,{chestDay,gold});
          state.notice='暂时无法保存领取记录，请重试。';
          break;
        }
        sound.play('gift');
        state.notice='已领取 '+DAILY_CHEST_GOLD+' 金币';
        break;
      }
      case 'chest-extra':
        if(state.overlay==='daily-chest'&&adAvailable('rewarded')){
          state.supplyFrom='daily-chest';returnTo('free-supply');
        }
        break;
      case 'supply':if(supplyEligible())returnTo('supply');break;
      case 'supply-choice':
        if(supplyEligible()&&['cross','bomb'].includes(detail))beginReward('supply',detail,'supply',2);
        break;
      case 'free-reward':if(freeEligible(detail))beginReward('free',detail,state.overlay);break;
      case 'gift-reward':if(pendingGifts(p).includes(detail))beginReward('gift',detail,state.overlay);break;
      case 'reward-slot':{
        const request=state.reward;
        if(!request||!p.bag[detail])break;
        const i=request.slots.indexOf(detail);
        if(i>=0)request.slots.splice(i,1);
        else if(request.slots.length<replacementNeed(p,request.n))request.slots.push(detail);
        break;
      }
      case 'reward-confirm':confirmReward();break;
      case 'home':goHome();break;
      case 'close':back();break;
      default:return false;
    }
    return true;
  }
  return {enter,grants,dispatch,reviveEligible,supplyEligible,adAvailable,dailyStatus,freeEligible,dailyChestStatus,
    progressRank:()=>progressRank(p),syncFriendProgress,
    friendRankingAvailable:!!social?.friendsAvailable, shareAvailable:!!social?.shareAvailable,
    drawFriends:(ctx,box,ratio)=>social?.drawFriends(ctx,box,ratio)};
}
module.exports={createCampaign,reviveSeconds,REVIVES_PER_ROUND,todayKey};
