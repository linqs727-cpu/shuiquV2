const { createSession } = require('./scenes/session');
const { createSound } = require('./audio/original');
const { drawArt } = require('./scenes/art');
const { painter, rect, contains } = require('./ui/paint');
const { metrics, drawHome, drawGame } = require('./ui/screens');
const { overlays } = require('./ui/overlays');
const { clamp } = require('./shared/rules');
const { createVillageOpening } = require('./opening/village-opening');

const images = {
  villageTitle:'ui/village-title.png',
  shi:'characters/role_shi.png', tree:'terrain/tree.png', house:'terrain/house.png', pool:'terrain/pool.png',
  spring:'terrain/spring.png', cart:'items/cart.png', coin:'ui/icons/coin.png',lock:'ui/icons/icon_24.png',next:'ui/icons/next.png',
};
for(const name of ['aunt','boy','farmer','grandma'])images[name]='npc/'+name+'.png';
for(const id of ['ten','real','market'])images[id]='characters/role_'+id+'.png';
for(const id of ['dry','high'])images[id]='terrain/'+id+'.png';
for(const id of ['bomb','compass','cross','hammer','stash','time','wrench'])images[id]='items/'+id+'.png';
for(let index=3;index<=30;index++){
  const id='icon_'+String(index).padStart(2,'0');
  images[id]='ui/icons/'+id+'.png';
}
for(const key of ['star_empty_58','star_empty_73','star_lit_58','star_lit_73'])images[key]='ui/v36/'+key+'.png';

async function buildGame(host, observer={}) {
  const ctx=host.screen.getContext('2d');
  const screen=host.screen, cache=host.createCanvas(1,1), blur=cache.getContext('2d');
  const assets={};
  const session=createSession(host);
  const state=session.state;
  let pendingChallenge=host.launchChallenge?.();
  const sfx=createSound(host,()=>state,state.profile,()=>opening.active);
  const tracing={};
  for(const name of Object.keys(sfx))tracing[name]=(...args)=>{
    if(observer.sound)observer.sound(name,args,host.now());
    return sfx[name](...args);
  };
  const opening=createVillageOpening(host,state,sfx);
  session.attachSound(tracing);
  opening.start();
  observer.opening?.(opening);
  let viewport;
  function resize() {
    viewport=host.viewport();
    screen.width=Math.round(viewport.width*viewport.ratio);
    screen.height=Math.round(viewport.height*viewport.ratio);
    cache.width=screen.width;
    cache.height=screen.height;
    scroll=0;
  }
  let scroll=0;
  resize();
  ctx.setTransform(viewport.ratio,0,0,viewport.ratio,0,0);
  ctx.fillStyle='#233a2b';
  ctx.fillRect(0,0,viewport.width,viewport.height);
  await Promise.all(Object.entries(images).map(async ([name,file])=>{
    assets[name]=await host.loadImage('assets/'+file);
  }));
  for(const id of ['time','bomb','cross','hammer','wrench','compass','cart']){
    const sprite=assets[id],w=sprite.naturalWidth||sprite.width,h=sprite.naturalHeight||sprite.height;
    const muted=host.createCanvas(w,h),bitmap=muted.getContext('2d');
    bitmap.drawImage(sprite,0,0);
    try{
      const pixels=bitmap.getImageData(0,0,w,h);
      for(let i=0;i<pixels.data.length;i+=4){
        const value=.2126*pixels.data[i]+.7152*pixels.data[i+1]+.0722*pixels.data[i+2];
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;
      }
      bitmap.putImageData(pixels,0,0);
    }catch(error){
      host.report('商品图片灰度处理',error);
    }
    assets['muted_'+id]=muted;
  }
  const art=drawArt(host,assets);
  const p=painter(ctx,assets);
  const masks=new Map();
  let finger=null, currentMetrics=null, hotspotAlpha=0, lastFrame=host.now();
  let blurReported=false;
  const ui={
    hits:[], cells:[], drag:null, pressed:null, modal:false, scrollBox:null, scrollLimit:0, hotspotAlpha:0,
    hit(action,b,detail){
      const clip=this.hitClip;
      if(clip){
        const x=Math.max(clip.x,b.x),y=Math.max(clip.y,b.y);
        b=rect(x,y,Math.min(clip.x+clip.w,b.x+b.w)-x,Math.min(clip.y+clip.h,b.y+b.h)-y);
        if(b.w<=0||b.h<=0)return;
      }
      this.hits.push({action,b,detail});
    },
    pipe(mask,b,scale=1,alpha=1,angle=0){
      if(!mask||alpha<=0)return;
      if(!masks.has(mask)){
        const canvas=host.createCanvas(40,40);
        const context=canvas.getContext('2d');
        art.drawPipe(context,mask,3,3,34);
        masks.set(mask,canvas);
      }
      const canvas=masks.get(mask);
      ctx.save();ctx.translate(b.x+b.w/2,b.y+b.h/2);ctx.rotate(angle);
      ctx.globalAlpha*=alpha;ctx.imageSmoothingEnabled=false;
      ctx.drawImage(canvas,-b.w*scale/2,-b.h*scale/2,b.w*scale,b.h*scale);ctx.restore();
    },
    shade(b,color,soften) {
      if(soften && typeof ctx.filter==='string') {
        ctx.save();
        try{
          blur.clearRect(0,0,cache.width,cache.height);
          blur.drawImage(screen,0,0);
          ctx.beginPath();ctx.rect(b.x,b.y,b.w,b.h);ctx.clip();
          ctx.imageSmoothingEnabled=true;
          ctx.filter='blur('+2*viewport.ratio+'px)';
          ctx.drawImage(cache,0,0,viewport.width,viewport.height);
        }catch(error){
          if(!blurReported)host.report('当前 Canvas 无法绘制弹层背景模糊',error);
          blurReported=true;
        }finally{ctx.restore();}
      }else if(soften&&!blurReported){
        blurReported=true;
        host.report('当前 Canvas 缺少弹层原版背景模糊能力');
      }
      p.fill(b,color);
    },
  };
  function hit(x,y) {
    for(let i=ui.hits.length-1;i>=0;i--)if(contains(ui.hits[i].b,x,y))return ui.hits[i];
    return null;
  }
  function maxPageScroll(m) {
    return state.home?0:Math.max(0,m.total-viewport.height);
  }
  function modalScrollable(x,y){
    return ui.scrollLimit>0&&(ui.scrollContains?.(x,y)||ui.scrollBox&&contains(ui.scrollBox,x,y));
  }
  function setModalScroll(value){
    state.modalScroll=clamp(value,0,ui.scrollLimit);
  }
  function wheel(x,y,delta){
    if(state.hidden||opening.active||finger||!Number.isFinite(delta)||!delta||!modalScrollable(x,y))return;
    setModalScroll(state.modalScroll+delta);
    render(host.now());
  }
  function down(id,x,y) {
    if(finger||state.hidden)return;
    if(opening.down(id,x,y))return;
    opening.stopAudioTail();
    tracing.unlock();
    const target=hit(x,y);
    const scrollOverlay=modalScrollable(x,y)?state.overlay:null;
    const rail=target?.action==='list-scroll'?ui.scrollRail:null;
    finger={id,x,y,target,moved:false,scroll,modalScroll:clamp(state.modalScroll,0,ui.scrollLimit),scrollOverlay,rail};
    if(target?.action==='hand')ui.drag={x,y,moved:false};
    if(['levels','shop','bag','rank','daily-chest'].includes(target?.action)&&state.home&&state.overlay==='home')tracing.play('villageHover');
  }
  function move(id,x,y) {
    if(finger?.id!==id)return;
    finger.moved ||= Math.abs(x-finger.x)+Math.abs(y-finger.y)>6;
    if(ui.drag){Object.assign(ui.drag,{x,y,moved:finger.moved});return;}
    if(!finger.moved)return;
    if(finger.scrollOverlay&&finger.scrollOverlay===state.overlay){
      const dy=y-finger.y;
      if(finger.rail){
        const {track,thumb}=finger.rail;
        setModalScroll(finger.modalScroll+dy*ui.scrollLimit/(track.h-thumb.h));
      }else if(Math.abs(dy)>Math.abs(x-finger.x)){
        setModalScroll(finger.modalScroll-dy);
      }
    }else if(!ui.modal&&Math.abs(y-finger.y)>Math.abs(x-finger.x)){
      scroll=clamp(finger.scroll+finger.y-y,0,maxPageScroll(currentMetrics));
    }
  }
  function cancel(){finger=null;ui.drag=null;}
  function up(id,x,y){
    if(opening.up(id,x,y)){if(!state.hidden)render(host.now());return;}
    if(finger?.id!==id)return;
    tracing.unlock(true);
    move(id,x,y);
    const touch=finger, drag=ui.drag;
    cancel();
    if(drag?.moved){
      const cell=ui.cells.find(cell=>contains(cell.b,x,y));
      if(cell)session.dispatch('cell',{cell:cell.id,drag:true});
      else session.dispatch('drag-miss');
      return;
    }
    if(touch.moved)return;
    const target=hit(x,y);
    const wasHome=state.home;
    if(touch.rail&&touch.scrollOverlay===state.overlay){
      const {track,thumb}=touch.rail;
      if(y<thumb.y||y>thumb.y+thumb.h)setModalScroll((y-track.y-thumb.h/2)*ui.scrollLimit/(track.h-thumb.h));
    }else if(target&&target.action===touch.target?.action&&JSON.stringify(target.detail)===JSON.stringify(touch.target?.detail)){
      session.dispatch(target.action,target.detail);
    }else if(!target&&!touch.target&&ui.modal&&!ui.panelContains?.(x,y)){
      session.dispatch('close');
    }
    if(wasHome!==state.home)scroll=0;
    render(host.now());
  }
  function render(now) {
    if(pendingChallenge&&!opening.active&&!finger&&state.home&&state.overlay==='home'){
      const challenge=pendingChallenge;
      pendingChallenge=null;
      session.dispatch('challenge-show',challenge);
    }
    const delta=Math.min(40,Math.max(0,now-lastFrame));
    lastFrame=now;
    ctx.setTransform(viewport.ratio,0,0,viewport.ratio,0,0);
    p.fill(rect(0,0,viewport.width,viewport.height),'#233a2b');
    ui.hits.length=0;ui.cells.length=0;ui.scrollBox=null;ui.scrollLimit=0;ui.modal=false;ui.panelContains=null;
    ui.hitClip=null;ui.scrollContains=null;ui.scrollRail=null;
    ui.pressed=finger&&!finger.moved?finger.target?.action:null;
    ui.pressedDetail=ui.pressed?finger.target.detail:undefined;
    const hotspot=state.home&&state.overlay==='home'&&['levels','shop','bag','rank','daily-chest'].includes(ui.pressed);
    if(hotspot)ui.lastHotspot=ui.pressed;
    hotspotAlpha=clamp(hotspotAlpha+(hotspot?1:-1)*delta/130,0,1);
    ui.hotspotAlpha=state.reduceMotion?(hotspot?1:0):hotspotAlpha;
    const banner=host.services?.setBanner?.(state.home&&['home','shop','settings','rank'].includes(state.overlay)&&
      state.profile.rewards.includes(5)&&!state.hidden,viewport)||0;
    const layout=banner?{...viewport,safeBottom:viewport.safeBottom+banner}:viewport;
    currentMetrics=metrics(layout,scroll,state.round);
    scroll=clamp(scroll,0,maxPageScroll(currentMetrics));
    if(state.home)drawHome(p,art,currentMetrics,state,ui,now);
    else drawGame(p,art,currentMetrics,state,ui,now);
    overlays(p,art,currentMetrics,layout,state,ui,now);
    opening.draw(ctx,viewport,now);
    if(observer.frame)observer.frame(state,ui,currentMetrics);
  }
  function frame(){
    if(!state.hidden){const now=host.now();session.tick(now);render(now);}
    host.requestFrame(frame);
  }
  render(host.now());
  const cancelInput=()=>{cancel();opening.cancelTouches();};
  host.events({down,move,up,cancel:cancelInput,wheel,
    challenge:value=>{
      const active=state.overlay==='challenge'&&state.shareChallenge;
      if(!active||active.level!==value.level||active.stars!==value.stars)pendingChallenge=value;
    },
    audioInterruption:value=>{if(value)opening.interruptAudio();tracing.interruption(value);},
    resize:()=>{cancelInput();resize();render(host.now());},
    visibility:value=>{cancelInput();session.hidden(value);if(value){opening.cancel();host.services?.setBanner?.(false,viewport);}
      else{tracing.restore();resize();render(host.now());}}});
  host.requestFrame(frame);
}

module.exports={ buildGame };
