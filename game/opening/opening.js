'use strict';
const {flightCamera,drawFlight}=require('./flight-core');
const DURATION_MS=8120, STORY_DELAY_MS=450;
function eligible(flags){
  return !flags.sessionPlayed && !flags.villageOpeningSeen &&
    !flags.introSeen && !flags.tutorialDone && !flags.hasExistingProgress &&
    !flags.reducedMotion;
}
// 由宿主游戏驱动。没有 DOM、计时器、事件订阅、存储或主页组件依赖。
function createOpening({near,high,makeSurface,onEnd=()=>{}}){
  if(!near||!high)throw new Error('Both decoded opening images are required');
  function surface(){
    const cv=makeSurface(480,750);
    if(!cv||typeof cv.getContext!=='function')throw new Error('Canvas unavailable');
    if(cv.width!==480||cv.height!==750)throw new Error('Expected 480 x 750 pixels');
    const g=cv.getContext('2d');
    if(!g||typeof g.createRadialGradient!=='function')throw new Error('Canvas2D unavailable');
    g.scale(1.5,1.5);
    return {cv,g};
  }
  let main=surface(),scratch=surface(),closed=false;
  if(main.cv===scratch.cv)throw new Error('Two isolated surfaces required');
  function finish(reason){
    if(closed)return false;
    closed=true;
    main=null;scratch=null;near=null;high=null;
    onEnd(reason,reason==='complete'?STORY_DELAY_MS:0);
    return true;
  }
  function frame(elapsedMs){
    if(closed)return null;
    if(!Number.isFinite(elapsedMs)){finish('error');return null}
    if(elapsedMs>=DURATION_MS){finish('complete');return null}
    const s=Math.max(0,elapsedMs)*.001;
    const t=flightCamera(s);
    try{
      drawFlight(main.g,scratch.g,s,t,near,high,scratch.cv);
      const {g}=main;
      // 原型在画布上方的 CSS 晨光色层。按 320×500 对角线计算 145° 渐变。
      if(s<1.46){
        const x=Math.min(1,s/1.46),a=.21*(1-x*x*(3-2*x));
        const grad=g.createLinearGradient(-10,-44,330,544);
        grad.addColorStop(0,'#17334b');grad.addColorStop(.56,'#274a58');grad.addColorStop(1,'#836b49');
        g.save();g.globalAlpha=a;g.fillStyle=grad;g.fillRect(0,0,320,500);g.restore();
      }
    }catch(err){finish('error');throw err}
    return {
      overlay:main.cv,
      // 以下仅供宿主在已有图层支持时使用。跳过、退出后不可残留。
      zoom:t.map,pivot:[.5,.45],
      alpha:{title:t.title,landmarks:t.labels,header:t.header,actions:t.action},
      titleOffsetY:5*(1-t.title)
    };
  }
  return {frame,skip:()=>finish('skip'),cancel:()=>finish('cancel'),get active(){return !closed}};
}
module.exports={eligible,createOpening,DURATION_MS,STORY_DELAY_MS};
