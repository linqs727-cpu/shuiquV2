// Developer-only harness. Executes the native game.js with a wx shim in Chrome.
// The imported game directory contains neither this harness nor browser assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const project = path.resolve(__dirname, '..');
const game = path.join(project, 'game');
const output = process.env.V36_OUTPUT_DIR || path.join(project, '阶段一验收', '候选');
const villageOutput = process.env.V36_OUTPUT_DIR || path.join(project, '阶段一验收', '村庄全屏修复');
const readingOutput = process.env.V36_OUTPUT_DIR || path.join(project, '阶段一验收', '首关计时与阅读修复');

function program(dir, base='') {
  const entries=[];
  for(const item of fs.readdirSync(dir,{withFileTypes:true})){
    const name=base+item.name;
    const file=path.join(dir,item.name);
    if(item.isDirectory()&&item.name!=='assets')entries.push(...program(file,name+'/'));
    else if(item.isFile()&&(item.name.endsWith('.js')||name==='game.json')){
      let source=fs.readFileSync(file,'utf8');
      if(item.name.endsWith('.json'))source='module.exports='+source;
      entries.push(JSON.stringify(name)+':function(require,module,exports){\n'+source+'\n}');
    }
  }
  return entries;
}

const run=String.raw`
(() => {
 const modules={`+program(game).join(',')+String.raw`};
 const cache={};
 function evaluate(file) {
   if(cache[file])return cache[file].exports;
   const module={exports:{}};
   cache[file]=module;
   modules[file](request=>{
     const parts=(file.slice(0,file.lastIndexOf('/')+1)+request).split('/'), normal=[];
     for(const part of parts)if(part==='..')normal.pop();else if(part&&part!=='.')normal.push(part);
     let id=normal.join('/');
     if(!modules[id])id+='.js';
     return evaluate(id);
   },module,module.exports);
   return module.exports;
 }
 const app=evaluate('app.js'), build=app.buildGame;
 app.buildGame=(host)=>build(host,{
   frame(state,ui,m){ window.v36={state,ui,m}; },
   sound(name,args,t) { window.gameEvents.push({name,args,t}); },
 });
 evaluate('game.js');
})();
`;

function shim() {
  window.gameEvents=[];
  window.audioNodes=[];
  window.clockOffset=0;
  window.testInsets={top:0,bottom:0};
  const realNow=Date.now.bind(Date);
  Date.now=()=>realNow()+window.clockOffset;
  let first=true;
  const handlers={};
  const surface=()=>document.createElement('canvas');
  const getSize=()=>({windowWidth:innerWidth,windowHeight:innerHeight,pixelRatio:devicePixelRatio,
    safeArea:{top:testInsets.top,bottom:innerHeight-testInsets.bottom,left:0,right:innerWidth}});
  const listen=name=>fn=>{handlers[name]=fn;};
  window.hostSignal=(name,value)=>handlers[name]?.(value);
  window.wx={
    createCanvas(){ const canvas=surface();if(first){first=false;document.body.append(canvas);}return canvas; },
    createImage(){return new Image();},
    getWindowInfo:getSize,getPerformance:()=>({now:()=>(performance.now()+window.clockOffset)*1000}),
    getStorageSync:key=>JSON.parse(localStorage.getItem(key)),
    setStorageSync:(key,value)=>localStorage.setItem(key,JSON.stringify(value)),
    getFileSystemManager:()=>({readFile({filePath,success,fail}){
      fetch('/'+filePath).then(response=>{if(!response.ok)throw new Error(filePath);return response.arrayBuffer();})
        .then(data=>success({data}),fail);
    }}),
    createWebAudioContext(){
      const audio=new AudioContext();
      const bufferSource=audio.createBufferSource.bind(audio);
      audio.createBufferSource=()=>{
        const source=bufferSource();
        const start=source.start.bind(source);
        source.start=(...args)=>{
          if(source.buffer)audioNodes.push({
            seconds:source.buffer.duration,sampleRate:source.buffer.sampleRate,
            loop:source.loop,loopEnd:source.loopEnd,at:args[0],offset:args[1],
          });
          return start(...args);
        };
        return source;
      };
      const original=audio.createDynamicsCompressor.bind(audio);
      audio.createDynamicsCompressor=()=>{
        const compressor=original(), tap=audio.createMediaStreamDestination();
        compressor.connect(tap);
        window.tapStream=tap.stream;
        return compressor;
      };
      return audio;
    },
    onTouchStart:listen('down'),onTouchMove:listen('move'),onTouchEnd:listen('up'),onTouchCancel:listen('cancel'),
    onShow:listen('show'),onHide:listen('hide'),onWindowResize:listen('resize'),
  };
  window.addEventListener('resize',()=>handlers.resize?.());
  for(const [pointer,event] of [['pointerdown','down'],['pointermove','move'],['pointerup','up'],['pointercancel','cancel']]){
    document.addEventListener(pointer,e=>{
      if(e.type==='pointerdown')e.target.setPointerCapture(e.pointerId);
      handlers[event]?.({changedTouches:[{identifier:e.pointerId,clientX:e.clientX,clientY:e.clientY}]});
    });
  }
}

async function main() {
  for(const dir of [output,villageOutput,readingOutput])fs.mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
  try {
    const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,isMobile:true});
    const page=await ctx.newPage();
    await page.addInitScript(()=>{
      const fillText=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(label,...args){
        if(label==='↶'&&this.canvas.parentNode===document.body)window.undoMarkAt=performance.now();
        return fillText.call(this,label,...args);
      };
    });
    const errors=[];
    const warnings=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error(error);});
    page.on('console',message=>{if(message.type()==='warning')warnings.push(message.text());});
    const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;overflow:hidden;background:#233a2b}canvas{display:block;width:100vw;height:100vh;touch-action:none}</style><body><script>('+shim.toString()+')()</script><script src="/native.js"></script>';
    await page.route('http://v36.test/**', async route => {
      const address=decodeURIComponent(new URL(route.request().url()).pathname);
      if(address==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
      if(address==='/native.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:run});
      if(/^\/assets\/[\p{L}\d_./-]+$/u.test(address)&&!address.includes('..')){
        return route.fulfill({path:path.join(game,address.slice(1))});
      }
      return route.fulfill({status:404,body:'Missing'});
    });
    const audit={browser:browser.version(),viewport:[390,844],dpr:1,checks:[],shots:[],errors,warnings};
    const value=fn=>page.evaluate(fn);
    const wait=ms=>page.waitForTimeout(ms);
    const see=type=>page.waitForFunction(type=>window.v36?.state.overlay===type,type);
    const shot=async (name,baseline)=> {
      await page.screenshot({path:path.join(output,name+'.png')});
      const state=await value(()=>{const s=v36.state,r=s.round;return {overlay:s.overlay,remaining:r?.remaining,
        placed:r?Object.keys(r.pipes).length:0,wet:r?.wet.size,elapsed:r?.flowVisual?.elapsed,
        stars:r?.result?.stars, points:r?.result?.points, gold:s.profile.gold};});
      audit.shots.push({name,baseline,...state});
    };
    const point=async (action,cell)=>{
      const b=await page.evaluate(({action,cell})=>v36.ui.hits.find(hit=>hit.action===action&&
        (cell===undefined||hit.detail===cell||hit.detail?.cell===cell))?.b,{action,cell});
      assert.ok(b,'Missing enabled target '+action+' '+cell);
      return {x:b.x+b.w/2,y:b.y+b.h/2};
    };
    const tap=async(action,cell)=>{const p=await point(action,cell);await page.touchscreen.tap(p.x,p.y);};
    const check=(name,expected,actual)=>{assert.deepEqual(actual,expected,name);audit.checks.push({name,actual});};
    await page.goto('http://v36.test/');
    await see('home');
    const homeSizes=[
      {width:320,height:568,top:0,bottom:0},
      {width:393,height:852,top:59,bottom:34},
      {width:430,height:932,top:62,bottom:34},
    ];
    for(const {width,height,top,bottom} of homeSizes){
      await page.evaluate(({top,bottom})=>{window.testInsets={top,bottom};},{top,bottom});
      await page.setViewportSize({width,height});
      await page.waitForFunction(({width,height,bottom})=>
        v36.m.stage.w===width&&v36.m.stage.h===height&&v36.m.safeBottom===bottom,{width,height,bottom});
      const view=await value(()=>{
        const {m,ui}=v36,canvas=document.querySelector('canvas');
        const data=canvas.getContext('2d').getImageData(0,canvas.height-2,canvas.width,1).data;
        const colors=new Set();
        for(let i=0;i<data.length;i+=20)colors.add(data.slice(i,i+3).join(','));
        const play=ui.hits.find(hit=>hit.action==='continue').b;
        const settings=ui.hits.find(hit=>hit.action==='settings').b;
        return {
          stage:[m.stage.x,m.stage.y,m.stage.w,m.stage.h],
          texturedBottom:colors.size>3,playSafe:play.y+play.h<=innerHeight-testInsets.bottom,
          settingsSafe:settings.y>=testInsets.top,
        };
      });
      check('full-screen village '+width+'x'+height,
        {stage:[0,0,width,height],texturedBottom:true,playSafe:true,settingsSafe:true},view);
      await page.screenshot({path:path.join(villageOutput,width+'x'+height+'-村庄.png')});
      await tap('continue');await see('intro');
      const start=await point('story');
      check('story start in safe area '+width+'x'+height,true,start.y<height-bottom-21);
      if(width===393)await page.screenshot({path:path.join(villageOutput,width+'x'+height+'-首次剧情.png')});
      if(width===320)await page.screenshot({path:path.join(readingOutput,'320x568-首次剧情.png')});
      await tap('close');await see('home');
    }
    await page.evaluate(()=>{window.testInsets={top:0,bottom:0};});
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>v36.m.stage.w===390&&v36.m.stage.h===844&&v36.m.safeBottom===0);
    await shot('01_home','01_home_fresh');
    await tap('continue');await see('intro');
    await shot('02_intro','02_intro');
    await page.evaluate(()=>{
      const canvas=document.querySelector('canvas');
      const video=canvas.captureStream(30);
      const mixed=new MediaStream([...video.getVideoTracks(),...tapStream.getAudioTracks()]);
      window.capture=new MediaRecorder(mixed,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:3000000});
      const chunks=[];
      window.capturePromise=new Promise(resolve=>{capture.onstop=()=>resolve(new Blob(chunks,{type:capture.mimeType}));});
      capture.ondataavailable=e=>chunks.push(e.data);capture.start();
      window.soundCapture=new MediaRecorder(tapStream,{mimeType:'audio/webm;codecs=opus'});
      const audioChunks=[];
      window.soundPromise=new Promise(resolve=>{soundCapture.onstop=()=>resolve(new Blob(audioChunks,{type:soundCapture.mimeType}));});
      soundCapture.ondataavailable=e=>audioChunks.push(e.data);soundCapture.start();
    });
    await tap('story');await see('lesson');
    await shot('03_lesson','03_level01_center_lesson');
    await wait(430);
    check('first lesson pauses at 94 seconds',94,await value(()=>v36.state.round.remaining));
    await tap('lesson');await see('');
    await shot('04_guide','03b_level01_guide');
    const arrowMotion=await value(async ()=>{
      const cell=v36.state.round.tutorialRoute[0];
      const b=v36.ui.hits.find(hit=>hit.detail?.cell===cell).b;
      const source=document.querySelector('canvas');
      const probe=document.createElement('canvas');
      probe.width=18;probe.height=17;
      const ctx=probe.getContext('2d',{willReadFrequently:true});
      const x=Math.floor(b.x+b.w/2-9),y=Math.floor(b.y)-21;
      const rows=[];
      const start=performance.now();
      while(performance.now()-start<1550){
        await new Promise(resolve=>requestAnimationFrame(resolve));
        ctx.clearRect(0,0,18,17);
        ctx.drawImage(source,x,y,18,17,0,0,18,17);
        const pixels=ctx.getImageData(0,0,18,17).data;
        for(let i=0;i<pixels.length;i+=4){
          if(pixels[i]===255&&pixels[i+1]===226&&pixels[i+2]===161){
            rows.push(Math.floor(i/4/18));
            break;
          }
        }
      }
      return {frames:rows.length,span:Math.max(...rows)-Math.min(...rows),
        maxStep:Math.max(0,...rows.slice(1).map((row,i)=>Math.abs(row-rows[i])))};
    });
    check('tutorial arrow moves smoothly within its two-pixel range',
      {span:2,smooth:true,visible:true},
      {span:arrowMotion.span,smooth:arrowMotion.maxStep<=1,visible:arrowMotion.frames>10});
    audit.arrowMotion=arrowMotion;
    await tap('help');await see('help');await shot('05_help','03c_v36_help');
    await tap('close');await see('');
    const route=await value(()=>v36.state.round.tutorialRoute);
    const from=await point('hand'), to=await point('cell',route[0]);
    const cdp=await ctx.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]});
    for(let i=1;i<=10;i++){
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',
        touchPoints:[{x:from.x+(to.x-from.x)*i/10,y:from.y+(to.y-from.y)*i/10}]});
      await wait(22);
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await see('lesson');await shot('06_undo_lesson','04_level01_undo_teaching');
    check('drag places queue head',10,await page.evaluate(cell=>v36.state.round.pipes[cell].mask,route[0]));
    await tap('lesson');await see('');
    await page.waitForFunction(()=>performance.now()-window.undoMarkAt<100);
    check('first level keeps the undo symbol during its lesson',true,await value(()=>Number.isFinite(window.undoMarkAt)));
    await shot('06a_undo_marker','04_level01_undo_teaching');
    await tap('cell',route[0]);await wait(90);
    await shot('07_undo_flight','05_level01_undo_flight');
    check('second tap restores queue',0,await value(()=>Object.keys(v36.state.round.pipes).length));
    await wait(290);
    for(const cell of route){
      await tap('cell',cell);
      await wait(120);
      if(await value(()=>v36.state.overlay==='lesson')){
        await shot('08_flow_lesson','06a_flow_tutorial');
        await tap('lesson');await see('');
      }
      if(cell===route[1]){
        await wait(500);
        const after=await value(()=>{const r=v36.state.round;return {remaining:r.remaining,placed:Object.keys(r.pipes).length,
          stillPlaying:!r.ended&&!r.flowing&&r.result===null};});
        check('two pieces placed and clock remains near 94 seconds with a microsecond native performance clock',
          true,after.stillPlaying&&after.placed===2&&after.remaining>91&&after.remaining<94);
        audit.secondPlacement=after;
        await page.screenshot({path:path.join(readingOutput,'390x844-放置第二件后.png')});
      }
    }
    await wait(290);
    await shot('09_full_layout','06_level01_completed_layout');
    await tap('flow');
    const flow=await value(()=>{const f=v36.state.round.flowVisual;return [f.lead,f.step,f.fill,f.harvestAt,f.duration];});
    check('first-level flow keeps the water timing and holds the three-star harvest',[240,180,160,2980,4260],flow);
    await page.waitForFunction(()=>v36.state.round.flowVisual?.elapsed>=590);
    await shot('10_flow','07_level01_flow');
    await page.waitForFunction(()=>v36.state.round.flowVisual?.elapsed>=3140);
    await shot('11_harvest','08_level01_harvest');
    await see('result');await wait(1400);
    await shot('12_success','09_level01_success');
    check('natural flow commits full clear and first clear wallet',[12,3,6,true],await value(()=>{
      const s=v36.state;return [s.round.result.cnt,s.round.result.stars,s.profile.gold,s.round.result.committed];
    }));
    const media=await page.evaluate(async ()=>{
      await new Promise(resolve=>setTimeout(resolve,1100));
      capture.stop();soundCapture.stop();const video=await capturePromise, sound=await soundPromise;
      const decoded=await new AudioContext().decodeAudioData(await sound.arrayBuffer());
      let sum=0,peak=0; for(let c=0;c<decoded.numberOfChannels;c++)for(const sample of decoded.getChannelData(c)){
        sum+=sample*sample;peak=Math.max(peak,Math.abs(sample));
      }
      const bytes=async blob=>Array.from(new Uint8Array(await blob.arrayBuffer()));
      return {video:await bytes(video),sound:await bytes(sound),
        audio:{seconds:decoded.duration,channels:decoded.numberOfChannels,peak,rms:Math.sqrt(sum/(decoded.length*decoded.numberOfChannels))}};
    });
    assert.ok(media.audio.rms>.001);audit.audio=media.audio;
    fs.writeFileSync(path.join(output,'首关操作及混音.webm'),Buffer.from(media.video));
    fs.writeFileSync(path.join(output,'首关实际混音.webm'),Buffer.from(media.sound));
    audit.primarySound=await value(()=>gameEvents);
    audit.nativeAudioSources=await value(()=>audioNodes);
    console.log('Long audio sources and native-rate clips:',
      JSON.stringify(audit.nativeAudioSources.filter(node=>node.seconds>10||node.sampleRate===24000)),
      'warnings:',JSON.stringify(warnings));
    check('original 51.2-second BGM loop reached actual audio graph',true,
      audit.nativeAudioSources.some(node=>node.loop&&Math.abs(node.loopEnd-51.2)<.025&&node.seconds>=51.175));
    check('original 24 kHz village cheer reached actual audio graph',true,
      audit.nativeAudioSources.some(node=>!node.loop&&node.sampleRate===24000));
    const plays=audit.primarySound.filter(e=>e.name==='play').map(e=>e.args[0]);
    for(const event of ['start','undo','connect','flowStart','harvest','win'])assert.ok(plays.includes(event),event);
    check('one victory melody and one original cheer', [1,1], [
      plays.filter(event=>event==='win').length,audit.primarySound.filter(event=>event.name==='villagers').length,
    ]);
    await tap('home');await see('home');await shot('13_home_after','10_首通后村庄');
    await tap('result');await see('result');await tap('retry');await see('');
    await tap('discard');check('discard advances real queue and consumes one attempt',1,await value(()=>v36.state.round.discards));
    await shot('14_discard','11_首关弃件后');
    await tap('flow');await tap('flow');await see('revive');await tap('revive-skip');await see('result');await wait(800);
    check('skip commits failure without paying',[0,0,6],await value(()=>{
      const s=v36.state;return [s.round.result.cnt,s.round.result.stars,s.profile.gold];
    }));
    await shot('15_failed','12_首关失败');
    for(const [pieces, stars] of [[8,1],[10,2]]){
      await tap('retry');await see('');
      for(const cell of route.slice(0,pieces))await tap('cell',cell);
      await tap('flow');await tap('flow');await see('result');await wait(800);
      check(stars+' stars replay without coins',[pieces,stars,0,6],await value(()=>{
        const s=v36.state;return [s.round.result.cnt,s.round.result.stars,s.round.result.gold,s.profile.gold];
      }));
      await shot('16_replay_'+stars,'13_首关复耕_'+stars+'星');
    }
    await page.setViewportSize({width:320,height:568});await wait(140);
    const foot=await point('next');
    check('short screen next within viewport',true,foot.y<568);
    await shot('17_short','14_短屏结算');
    await page.setViewportSize({width:390,height:844});await wait(100);
    await tap('next');await see('lesson');
    check('next enters original level two teaching',2,await value(()=>v36.state.round.level.id));
    await page.reload();await see('home');await tap('levels');await see('levels');
    await tap('level-jump',0);await tap('level-enter',0);await see('');
    await tap('cell',route[0]);await tap('cell',route[0]);
    await tap('cell',route[0]);await tap('cell',route[1]);await tap('cell',route[0]);
    check('older pipe click changes neither original placement nor queue',2,await value(()=>Object.keys(v36.state.round.pipes).length));
    await tap('help');await see('help');
    const remaining=await value(()=>v36.state.round.remaining); await wait(300);
    check('help freezes running timer',remaining,await value(()=>v36.state.round.remaining));
    await tap('close');await tap('restart');await see('restart');
    await tap('close');await see('');
    check('cancel restart preserves board',2,await value(()=>Object.keys(v36.state.round.pipes).length));
    await tap('restart');await tap('restart-confirm');await see('');
    check('restart clears attempt',0,await value(()=>Object.keys(v36.state.round.pipes).length));
    await tap('discard');
    await page.evaluate(()=>hostSignal('hide'));
    const pause=await value(()=>v36.state.round.remaining);
    await wait(300);check('background freezes timer',pause,await value(()=>v36.state.round.remaining));
    await page.evaluate(()=>hostSignal('show'));
    await page.evaluate(()=>{clockOffset+=100000;});
    await see('revive');await tap('revive-skip');await see('result');
    check('timeout starts and completes actual flow',true,await value(()=>v36.state.round.result.committed));
    await tap('home');await see('home');await tap('settings');await see('settings');
    await page.evaluate(()=>{
      const b=v36.ui.hits.find(hit=>hit.detail==='reduceMotion').b;
      hostSignal('down',{changedTouches:[{x:b.x+b.w/2,y:b.y+b.h/2}]});
      hostSignal('up',{changedTouches:[{x:b.x+b.w/2,y:b.y+b.h/2}]});
    });
    check('reduced motion setting',true,await value(()=>v36.state.reduceMotion));
    await tap('close');await tap('result');await tap('retry');
    for(const cell of route)await tap('cell',cell);
    await tap('flow');await see('result');
    check('reduced motion reaches same board/score tier', [12,3,6],await value(()=>{
      const s=v36.state;return [s.round.result.cnt,s.round.result.stars,s.profile.gold];
    }));
    await page.reload();await see('home');
    check('reload recovers committed board and original wallet', [12,3,6],await value(()=>{
      const s=v36.state;return [s.round.result.cnt,s.round.result.stars,s.profile.gold];
    }));
    check('uncaught runtime errors',[],errors);
    fs.writeFileSync(path.join(output,'测试记录.json'),JSON.stringify(audit,null,2));
    console.log('PASS',audit.checks.length,'checks /',audit.shots.length,'screens',JSON.stringify(audit.audio),
      'console warnings:',JSON.stringify(warnings));
  } finally {await browser.close();}
}

module.exports={run,shim,game,project};
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
