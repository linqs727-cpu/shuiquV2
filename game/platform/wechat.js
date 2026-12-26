const { createServices } = require('./services');
const { createSocial,readChallenge } = require('./social');
const { socialEnabled=true } = require('../service.config');

function createWechat(wx) {
  const screen = wx.createCanvas();
  // The native performance API reports microseconds. Use one millisecond clock
  // for game logic and animation on both the device and the developer tool.
  let lastWallTime = Date.now();
  let elapsed = 0;
  function now() {
    const wallTime = Date.now();
    elapsed += Math.max(0, wallTime - lastWallTime);
    lastWallTime = wallTime;
    return elapsed;
  }
  let audioUnavailable = false;
  function report(scope, error) { console.warn('[V36] ' + scope, error?.message || error?.errMsg || error || ''); }
  function launchChallenge(){
    if(!socialEnabled)return null;
    try{return readChallenge((wx.getEnterOptionsSync?.()||wx.getLaunchOptionsSync?.())?.query);}
    catch(error){return null;}
  }
  function viewport() {
    const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const width=info.windowWidth, height=info.windowHeight, safe=info.safeArea;
    return {
      width, height, ratio: info.pixelRatio || 1,
      safeTop: safe ? Math.max(0, safe.top) : 0,
      safeBottom: safe ? Math.max(0, height-(safe.bottom-(info.screenTop||0))) : 0,
    };
  }
  function createCanvas(width,height) {
    // The first wx.createCanvas call above owns the screen. Later canvases are private surfaces.
    const canvas=wx.createCanvas();
    canvas.width=width;
    canvas.height=height;
    return canvas;
  }
  function loadImage(path) {
    return new Promise((resolve,reject)=>{
      const image=typeof wx.createImage==='function'?wx.createImage():screen.createImage();
      image.onload=()=>resolve(image);
      image.onerror=error=>reject(new Error('Failed to load '+path+': '+(error?.errMsg||'')));
      image.src=path;
    });
  }
  function readBinary(filePath) {
    return new Promise((resolve,reject)=>wx.getFileSystemManager().readFile({
      filePath, success:result=>resolve(result.data),fail:reject,
    }));
  }
  const loadSubpackage=typeof wx.loadSubpackage==='function'
    ?name=>new Promise((resolve,reject)=>wx.loadSubpackage({name,success:resolve,fail:reject}))
    :undefined;
  function menuButton() {
    try{return wx.getMenuButtonBoundingClientRect?.();}
    catch(error){return null;}
  }
  function createAudioContext() {
    if(typeof wx.createWebAudioContext==='function')return wx.createWebAudioContext();
    if(!audioUnavailable){audioUnavailable=true;report('WebAudio is unavailable on this runtime');}
    return null;
  }
  function load(key) {
    try { return wx.getStorageSync(key); }
    catch(error) { report('read progress',error); return null; }
  }
  function save(key,value) {
    try { wx.setStorageSync(key,value);return true; }
    catch(error) { report('write progress',error);return false; }
  }
  function requestFrame(fn) {
    if(typeof requestAnimationFrame==='function')return requestAnimationFrame(fn);
    if(typeof screen.requestAnimationFrame==='function')return screen.requestAnimationFrame(fn);
    return setTimeout(fn,16);
  }
  function events(handlers) {
    const active=new Map();
    const position=(point,id)=>{
      const x=point.clientX??point.x??point.pageX,y=point.clientY??point.y??point.pageY;
      return Number.isFinite(x)&&Number.isFinite(y)?{x,y}:active.get(id);
    };
    const touch=(event,fn,start=false)=>{
      const points=event.changedTouches?.length?event.changedTouches:event.touches||[];
      for(const point of points){
        const id=point.identifier??0,at=position(point,id);
        if(!at||!start&&!active.has(id))continue;
        active.set(id,at);
        fn(id,at.x,at.y);
      }
    };
    function release(id,at){
      if(!active.delete(id)||!at)return;
      handlers.up(id,at.x,at.y);
    }
    wx.onTouchStart(event=>touch(event,handlers.down,true));
    wx.onTouchMove(event=>touch(event,handlers.move));
    wx.onTouchEnd(event=>{
      if(event.changedTouches?.length){
        for(const point of event.changedTouches){
          const id=point.identifier??0;
          release(id,position(point,id));
        }
      }else{
        const remaining=new Set(Array.from(event.touches||[],point=>point.identifier??0));
        for(const [id,at] of active)if(!remaining.has(id))release(id,at);
      }
    });
    wx.onTouchCancel(()=>{active.clear();handlers.cancel();});
    wx.onHide(()=>{active.clear();handlers.visibility(true);});
    wx.onShow(options=>{
      const challenge=socialEnabled&&readChallenge(options?.query);
      if(challenge)handlers.challenge?.(challenge);
      handlers.visibility(false);
    });
    if(typeof wx.onAudioInterruptionBegin==='function')wx.onAudioInterruptionBegin(()=>handlers.audioInterruption?.(true));
    if(typeof wx.onAudioInterruptionEnd==='function')wx.onAudioInterruptionEnd(()=>handlers.audioInterruption?.(false));
    if(typeof wx.onWheel==='function')wx.onWheel(({x,y,deltaY})=>handlers.wheel?.(x,y,deltaY));
    if(typeof wx.onWindowResize==='function')wx.onWindowResize(()=>{
      active.clear();handlers.cancel();handlers.resize();
    });
  }
  const services={...createServices(wx,undefined,report),social:socialEnabled?createSocial(wx,report):undefined};
  return {screen, now, wallNow:Date.now, services, launchChallenge, random: Math.random, viewport, createCanvas, loadImage, readBinary, createAudioContext,
    load, save, requestFrame, events, report, loadSubpackage, menuButton, reducedMotion:false};
}

module.exports={ createWechat };
