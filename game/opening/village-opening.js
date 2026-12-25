const {createOpening,eligible,DURATION_MS}=require('./opening');
const {createOpeningAudio}=require('./audio');

const SEEN_KEY='canal-battle-v39-opening-seen';
const SUBPACKAGE='v39-opening',ASSETS='assets/opening/';
const WAIT_MS=1500, FRAME_MS=1000/45;

function hasProgress(profile){
  return profile.rewards.length>0||Boolean(profile.checkpoint)||profile.lessons.length>0||
    Object.keys(profile.bestByLevel).length>0||profile.lastIndex>0||profile.lastRole>0||profile.failStreak>0||
    profile.gold>0||profile.bag.some(Boolean)||profile.gifted.length>0||profile.capacity>4;
}

function createVillageOpening(host,state,sound){
  const profile=state.profile;
  const audio=createOpeningAudio(host,sound,profile,ASSETS);
  const touches=new Map();
  let attempt=null,packageReady=null,skipBox=null,skipGuard=null;

  function prepare(firstVisit){
    if(attempt||state.hidden||!state.home||state.overlay!=='home'||state.reduceMotion||!host.loadSubpackage)return false;
    if(firstVisit&&!eligible({
      villageOpeningSeen:host.load(SEEN_KEY)===true,
      introSeen:profile.introSeen,
      tutorialDone:profile.cleared,
      hasExistingProgress:hasProgress(profile),
      reducedMotion:state.reduceMotion,
    }))return false;
    const current={firstVisit,waitFrom:null,started:null,nextFrame:0,overlay:null,film:null,images:null,error:null};
    attempt=current;
    if(!firstVisit){
      sound.stopChannel('ambience');
      sound.stopChannel('villager');
    }
    if(!packageReady){
      packageReady=Promise.resolve().then(()=>host.loadSubpackage(SUBPACKAGE)).catch(error=>{
        packageReady=null;
        throw error;
      });
    }
    packageReady.then(()=>{
      if(attempt!==current)return null;
      audio.begin();
      return Promise.all([host.loadImage(ASSETS+'near.webp'),host.loadImage(ASSETS+'high.webp')]);
    }).then(images=>{
      if(attempt===current)current.images=images;
    }).catch(error=>{
      if(attempt===current)current.error=error;
    });
    return true;
  }

  function markSeen(current){
    if(current.firstVisit&&!current.marked){
      current.marked=true;
      host.save(SEEN_KEY,true);
    }
  }

  function finish(reason){
    const current=attempt;
    if(!current)return;
    if(reason==='skip'&&skipBox)skipGuard={box:skipBox,until:host.now()+300};
    attempt=null;
    skipBox=null;
    if(reason==='skip')markSeen(current);
    current.film?.cancel();
    audio.finish(reason);
    sound.syncAmbience();
  }

  function drawSkip(ctx,view){
    const capsule=host.menuButton?.();
    const capsuleBottom=Number.isFinite(capsule?.bottom)?capsule.bottom:0;
    // Keep the temporary control clear of both the capsule and the live village header.
    const y=Math.max(view.safeTop+146,capsuleBottom+8);
    const x=view.width-93,w=77,h=40;
    ctx.fillStyle='rgba(26,48,35,.80)';
    ctx.fillRect(x,y,w,h);
    ctx.strokeStyle='rgba(255,243,205,.70)';
    ctx.lineWidth=1;
    ctx.strokeRect(x+.5,y+.5,w-1,h-1);
    ctx.font='700 14px "Microsoft YaHei","PingFang SC",sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff1cf';
    ctx.fillText('跳过 ›',x+w/2,y+h/2);
    skipBox={x,y,w,h};
  }

  function draw(ctx,view,now){
    const current=attempt;
    if(!current)return;
    if(!state.home||state.overlay!=='home'||state.reduceMotion){finish('cancel');return;}
    if(current.waitFrom===null)current.waitFrom=now;
    try{
      if(current.error)throw current.error;
      if(!current.film){
        if(now-current.waitFrom>=WAIT_MS){finish('timeout');return;}
        if(current.images){
          const [near,high]=current.images;
          const valid=image=>(image.naturalWidth||image.width)>0&&(image.naturalHeight||image.height)>0;
          if(!valid(near)||!valid(high))throw new Error('Invalid V39 opening image');
          current.film=createOpening({near,high,makeSurface:host.createCanvas});
          current.images=null;
          current.started=now;
        }
      }
      let elapsed=null;
      if(current.film){
        elapsed=now-current.started;
        if(elapsed>=DURATION_MS){finish('complete');return;}
        if(elapsed>=current.nextFrame){
          const frame=current.film.frame(elapsed);
          current.overlay=frame.overlay;
          current.nextFrame=(Math.floor(elapsed/FRAME_MS)+1)*FRAME_MS;
        }
      }
      ctx.save();
      try{
        if(current.overlay){
          const scale=Math.max(view.width/320,view.height/500);
          const width=320*scale,height=500*scale;
          ctx.imageSmoothingEnabled=true;
          ctx.drawImage(current.overlay,(view.width-width)/2,(view.height-height)/2,width,height);
        }else{
          // Cover the already loaded village during the short preparation window.
          ctx.fillStyle='#233a2b';
          ctx.fillRect(0,0,view.width,view.height);
        }
        drawSkip(ctx,view);
      }finally{ctx.restore();}
      if(elapsed!==null){
        markSeen(current);
        audio.update(elapsed);
      }
    }catch(error){
      host.report('V39 开场已退出',error);
      finish('error');
    }
  }

  const inside=(box,x,y)=>box&&x>=box.x&&x<box.x+box.w&&y>=box.y&&y<box.y+box.h;
  function down(id,x,y){
    if(!attempt){
      if(!skipGuard||host.now()>=skipGuard.until||!inside(skipGuard.box,x,y))return false;
      touches.set(id,{attempt:null,wasSkip:false});
      return true;
    }
    const wasSkip=inside(skipBox,x,y);
    touches.set(id,{attempt,wasSkip});
    if(!wasSkip)audio.unlock();
    return true;
  }
  function up(id,x,y){
    if(!touches.has(id))return Boolean(attempt);
    const touch=touches.get(id);
    touches.delete(id);
    if(attempt&&touch.attempt===attempt){
      if(touch.wasSkip&&inside(skipBox,x,y))finish('skip');
      else audio.unlock();
    }
    return true;
  }

  return {start:()=>prepare(true),replay:()=>prepare(false),draw,down,up,
    cancelTouches:()=>touches.clear(),cancel:()=>{finish('cancel');audio.stopTails();},
    interruptAudio:()=>{audio.finish('cancel');audio.stopTails();},
    stopAudioTail:audio.stopTails,get active(){return Boolean(attempt);}};
}

module.exports={createVillageOpening,SEEN_KEY};
