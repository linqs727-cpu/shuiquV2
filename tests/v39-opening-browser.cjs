const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {run,shim,game,project}=require('./stage-one-browser.cjs');
const output=process.env.V39_OUTPUT||path.join(project,'V39开场验收');
const storage='canal-battle-v36-stage-one';
const legacySeenKey='canal-battle-v39-opening-seen';
const bundle=run.replace('frame(state,ui,m){',
  'opening(value){ window.opening=value; }, frame(state,ui,m){');

function prepareHost(config){
  window.eventsV39=[];
  const tags=new WeakMap(),buffers=new WeakMap();
  if(!config.realTime){
    window.timeV39=0;
    Date.now=()=>1800000000000+timeV39;
  }
  testInsets={top:44,bottom:24};
  wx.getMenuButtonBoundingClientRect=()=>config.noCapsule?null:{bottom:70};
  wx.onAudioInterruptionBegin=fn=>{window.interruptV39=fn;};
  wx.loadSubpackage=({name,success,fail})=>{
    eventsV39.push({type:'subpackage',name});
    if(config.failPackage){fail({errMsg:'mock package failure'});return;}
    if(config.holdPackage){window.releaseV39=success;return;}
    success();
  };
  const images=wx.createImage;
  wx.createImage=()=>{
    const image=images();
    if(config.failImage){
      const src=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
      Object.defineProperty(image,'src',{set(value){
        src.set.call(this,value.endsWith('/near.png')?'assets/opening/unavailable.png':value);
      },get(){return src.get.call(this)}});
    }
    return image;
  };
  const draw=CanvasRenderingContext2D.prototype.drawImage;
  const text=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
    if(this.canvas.parentElement===document.body&&image.width===480&&image.height===750){
      if(config.failCanvas)throw Error('mock opening compositing failure');
      window.filmVisible=true;
    }
    return draw.call(this,image,...args);
  };
  CanvasRenderingContext2D.prototype.fillText=function(value,x,y,...args){
    if(this.canvas.parentElement===document.body&&value==='跳过 ›')window.skipCenter=[x,y];
    return text.call(this,value,x,y,...args);
  };
  const files=wx.getFileSystemManager;
  wx.getFileSystemManager=()=>({readFile(request){
    files().readFile({...request,success(result){
      if(request.filePath.startsWith('assets/opening/'))tags.set(result.data,request.filePath.split('/').pop());
      if(config.holdAudio&&tags.has(result.data)){
        (window.releaseAudio??=[]).push(()=>request.success(result));
        return;
      }
      request.success(result);
    }});
  }});
  const create=wx.createWebAudioContext;
  wx.createWebAudioContext=()=>{
    const context=create();
    eventsV39.push({type:'audio-context'});
    if(config.nativeDefault){
      const nativeState=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'state').get;
      const resume=context.resume.bind(context);
      let resumeCalled=false;
      Object.defineProperty(context,'state',{get(){return resumeCalled?nativeState.call(context):'default';}});
      context.resume=()=>{resumeCalled=true;return resume();};
    }
    if(config.holdAuthorization){
      const nativeState=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'state').get;
      const resume=context.resume.bind(context);
      window.authorizeV39=()=>{window.authorizedV39=true;};
      Object.defineProperty(context,'state',{get(){
        return window.authorizedV39?nativeState.call(context):'suspended';
      }});
      context.resume=()=>window.authorizedV39?resume():Promise.resolve();
    }
    const decode=context.decodeAudioData.bind(context);
    context.decodeAudioData=(bytes,success,fail)=>{
      const name=tags.get(bytes);
      return decode(bytes,buffer=>{
        if(name)buffers.set(buffer,name);
        success?.(buffer);
      },fail);
    };
    const createSource=context.createBufferSource.bind(context);
    context.createBufferSource=()=>{
      const source=createSource(),start=source.start.bind(source),stop=source.stop.bind(source);
      source.start=(when,offset)=>{
        const file=buffers.get(source.buffer);
        if(file)eventsV39.push({type:'play',file,when,offset});
        return start(when,offset);
      };
      source.stop=when=>{
        const file=buffers.get(source.buffer);
        if(file)eventsV39.push({type:'stop',file,after:when==null?0:when-context.currentTime});
        return when==null?stop():stop(when);
      };
      return source;
    };
    if(config.record){
      const limiter=context.createDynamicsCompressor.bind(context);
      context.createDynamicsCompressor=()=>{
        const node=limiter();
        if(!window.videoV39){
          const video=document.querySelector('canvas').captureStream(45);
          const audio=window.tapStream;
          window.videoV39=record(new MediaStream([...video.getVideoTracks(),...audio.getAudioTracks()]));
          window.audioV39=record(audio);
        }
        return node;
      };
    }
    return context;
  };
  function record(stream){
    const recorder=new MediaRecorder(stream),chunks=[];
    const result=new Promise(resolve=>{
      recorder.ondataavailable=event=>chunks.push(event.data);
      recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType}));
    });
    recorder.start();
    return {recorder,result};
  }
}

async function main(){
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--autoplay-policy=no-user-gesture-required']});
  const checks=[],errors=[],scenarios=new Map();
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,
      locale:'zh-CN',isMobile:true,hasTouch:true});
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('http://opening.test/**',route=>{
      const url=new URL(route.request().url()),resource=decodeURIComponent(url.pathname);
      if(resource==='/'){
        const options=scenarios.get(url.searchParams.get('scenario'));
        return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html>
          <meta name="viewport" content="width=device-width,initial-scale=1">
          <style>html,body{margin:0;overflow:hidden}canvas{width:100vw;height:100vh;display:block;touch-action:none}</style>
          <body><script>(${shim.toString()})();(${prepareHost.toString()})(${JSON.stringify(options.config)});
          ${options.save!==null?`localStorage.removeItem(${JSON.stringify(legacySeenKey)});
            localStorage.setItem(${JSON.stringify(storage)},JSON.stringify(${JSON.stringify(options.save)}));`:''}</script>
          <script src="/game.js"></script></body>`});
      }
      if(resource==='/game.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:bundle});
      if(resource.startsWith('/assets/')&&!resource.includes('..')&&!resource.endsWith('unavailable.png')){
        return route.fulfill({path:path.join(game,resource.slice(1))});
      }
      return route.fulfill({status:404});
    });
    const evaluate=(fn,arg)=>page.evaluate(fn,arg);
    const ready=()=>page.waitForFunction(()=>window.v36?.state.overlay==='home');
    const film=()=>page.waitForFunction(()=>window.opening?.active&&window.filmVisible);
    const finished=()=>page.waitForFunction(()=>window.opening&&!window.opening.active);
    const advance=ms=>evaluate(ms=>{timeV39=ms;},ms);
    const entries=()=>evaluate(()=>eventsV39);
    const tapAt=async point=>page.touchscreen.tap(...point);
    async function skip(){await tapAt(await evaluate(()=>skipCenter));}
    async function tap(action){
      const b=await evaluate(action=>v36.ui.hits.find(hit=>hit.action===action)?.b,action);
      assert.ok(b,action);
      await tapAt([b.x+b.w/2,b.y+b.h/2]);
    }
    async function load(config={},save={}){
      const name='test'+scenarios.size;
      scenarios.set(name,{config,save});
      await page.goto('http://opening.test/?scenario='+name);
      await ready();
    }
    const test=async(name,fn)=>{await fn();checks.push(name);};

    for(const [width,height] of [[390,844],[320,568],[320,740],[768,1000]]){
      await test(`viewport ${width}x${height}, skip at upper right below menu`,async()=>{
        await page.setViewportSize({width,height});
        await load();await film();
        const [x,y]=await evaluate(()=>skipCenter);
        assert.deepEqual([width-(x+38.5),y-20],[16,78]);
        await advance(4530);
        await page.screenshot({path:path.join(output,`开场-${width}x${height}.png`)});
        await skip();await finished();
      });
    }
    await page.setViewportSize({width:390,height:844});
    await test('skip while the package loads, using the safe area without a menu capsule',async()=>{
      await load({noCapsule:true,holdPackage:true});
      await page.waitForFunction(()=>window.releaseV39&&window.skipCenter);
      assert.deepEqual(await evaluate(()=>skipCenter),[335.5,72]);
      assert.ok(!(await entries()).some(event=>event.type==='audio-context'));
      await skip();await finished();
      assert.ok((await entries()).some(event=>event.type==='audio-context'));
      await evaluate(()=>releaseV39());
      assert.equal(await evaluate(()=>v36.state.overlay),'home');
    });
    for(const ms of [500,3100,4500,5500,7700]){
      await test('skip at '+ms+' ms, including duplicate taps',async()=>{
        await load();await film();
        if(ms===500){await tap('continue');assert.equal(await evaluate(()=>v36.state.overlay),'home');}
        await advance(ms);
        await skip();await skip();await finished();
        assert.equal(await evaluate(()=>v36.state.overlay),'home');
        assert.equal(await evaluate(key=>wx.getStorageSync(key),legacySeenKey),null);
      });
    }
    await test('natural finish, new-player story, and opening on reload',async()=>{
      await load();await film();
      for(const ms of [0,1550,3120,4530,5490,6400,7350]){
        await advance(ms);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        await page.screenshot({path:path.join(output,`开场-${ms}ms.png`)});
      }
      await advance(8120);await finished();
      await page.screenshot({path:path.join(output,'播放结束-真实村庄.png')});
      assert.equal(await evaluate(()=>v36.state.profile.introSeen),false);
      await tap('continue');await page.waitForFunction(()=>v36.state.overlay==='intro');
      await tap('story');await page.waitForFunction(()=>v36.state.round?.level.id===1);
      await load({},null);
      await film();
      await skip();await finished();
    });
    for(const save of [{rewards:[1,2],gold:29,bag:['time']},{introSeen:true}]){
      await test('opening with existing progress and a legacy seen flag '+JSON.stringify(save),async()=>{
        await load({},save);
        await evaluate(key=>wx.setStorageSync(key,true),legacySeenKey);
        await load({},null);await film();
        await skip();await finished();
        assert.deepEqual(await evaluate(key=>wx.getStorageSync(key),storage),save);
        assert.equal(await evaluate(key=>wx.getStorageSync(key),legacySeenKey),true);
      });
    }
    await test('reduced motion bypasses the opening',async()=>{
      await load({},{reduceMotion:true});
      assert.ok(!await evaluate(()=>opening.active));
      assert.deepEqual(await entries(),[]);
    });
    for(const config of [{failPackage:true},{failImage:true},{failCanvas:true},{holdPackage:true}]){
      await test('safe fallback '+JSON.stringify(config),async()=>{
        await load(config);
        if(config.holdPackage){
          await page.waitForFunction(()=>window.releaseV39);
          await advance(6001);
          await finished();
          await evaluate(()=>releaseV39());
        }
        await finished();
        await tap('continue');
        await page.waitForFunction(()=>v36.state.overlay==='intro');
        assert.deepEqual((await entries()).filter(e=>e.type==='play'),[]);
      });
    }
    await test('startup and two manual replays, hiding and resuming without an automatic replay',async()=>{
      await load({}, {rewards:[1],gold:12});
      for(let i=0;i<3;i++){
        if(i>0)await evaluate(()=>{filmVisible=false;if(!opening.replay())throw Error('replay refused');});
        await film();
        await evaluate(()=>hostSignal('hide'));
        await finished();
        await evaluate(()=>hostSignal('show'));
        assert.ok(!await evaluate(()=>opening.active));
      }
      assert.equal((await entries()).filter(e=>e.type==='subpackage').length,1);
      assert.equal(await evaluate(key=>wx.getStorageSync(key),legacySeenKey),null);
    });
    await test('opening starts all tracks from the WeChat native default state',async()=>{
      await load({nativeDefault:true});await film();
      await page.waitForFunction(()=>eventsV39.filter(e=>e.type==='play').length===3);
      await skip();
    });
    for(const [flags,trackNames] of [
      [{},['birds.mp3','score.mp3','stream.mp3']],
      [{soundEnabled:false},[]],
      [{ambienceEnabled:false},['score.mp3']],
      [{musicEnabled:false},['birds.mp3','stream.mp3']],
      [{ambienceEnabled:false,musicEnabled:false},[]],
    ]){
      await test('audio gates '+JSON.stringify(flags),async()=>{
        await load({},flags);await film();
        if(trackNames.length)await page.waitForFunction(count=>eventsV39.filter(e=>e.type==='play').length===count,trackNames.length);
        else await page.waitForTimeout(160);
        const before=(await entries()).filter(event=>event.type==='play');
        assert.deepEqual(before.map(e=>e.file).sort(),trackNames);
        assert.ok(before.every(event=>Math.abs(event.when-event.offset-(before[0].when-before[0].offset))<1e-6));
        await skip();
        const stops=(await entries()).filter(event=>event.type==='stop');
        assert.equal(stops.length,trackNames.length);
        assert.ok(stops.every(event=>event.after>.05&&event.after<=.086));
      });
    }
    await test('audio joins the current frame after delayed loading',async()=>{
      await load({holdAudio:true});await film();
      await page.waitForFunction(()=>window.releaseAudio?.length===3);
      await advance(3100);
      await evaluate(()=>releaseAudio.forEach(release=>release()));
      await page.waitForFunction(()=>eventsV39.filter(e=>e.type==='play').length===3);
      assert.ok((await entries()).filter(e=>e.type==='play').every(e=>e.offset>=3.1));
      await evaluate(()=>interruptV39());
      assert.equal((await entries()).filter(e=>e.type==='stop'&&e.after===0).length,3);
      await skip();
    });
    await test('autoplay can wait for input and resumes at the current time',async()=>{
      await load({holdAuthorization:true});await film();
      await page.waitForFunction(()=>window.authorizeV39);
      await advance(2400);
      assert.deepEqual((await entries()).filter(e=>e.type==='play'),[]);
      await evaluate(()=>authorizeV39());
      await tapAt([15,15]);
      await page.waitForFunction(()=>eventsV39.filter(e=>e.type==='play').length===3);
      assert.ok((await entries()).filter(e=>e.type==='play').every(e=>e.offset>=2.4));
      await skip();
    });
    await test('late audio cannot start after skip',async()=>{
      await load({holdAudio:true});await film();
      await page.waitForFunction(()=>window.releaseAudio?.length===3);
      await skip();await evaluate(()=>releaseAudio.forEach(release=>release()));
      await page.waitForTimeout(180);
      assert.deepEqual((await entries()).filter(e=>e.type==='play'),[]);
    });

    if(process.env.V39_RECORD==='1'){
      for(const doSkip of [false,true]){
        await load({realTime:true,record:true});await film();
        await page.waitForFunction(()=>window.videoV39);
        if(doSkip){await page.waitForTimeout(3100);await skip();}
        await finished();await page.waitForTimeout(450);
        const media=await evaluate(async ()=>{
          const {videoV39:video,audioV39:audio}=window;
          video.recorder.stop();audio.recorder.stop();
          const blob=await audio.result;
          const context=new AudioContext({sampleRate:16000});
          const decoded=await context.decodeAudioData(await blob.arrayBuffer());
          const samples=decoded.getChannelData(0);
          const wav=new ArrayBuffer(44+samples.length*2),dv=new DataView(wav);
          const write=(offset,str)=>Array.from(str).forEach((c,i)=>dv.setUint8(offset+i,c.charCodeAt(0)));
          write(0,'RIFF');dv.setUint32(4,wav.byteLength-8,true);write(8,'WAVE');write(12,'fmt ');
          dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);
          dv.setUint32(24,16000,true);dv.setUint32(28,32000,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);
          write(36,'data');dv.setUint32(40,samples.length*2,true);
          let peak=0,sum=0;
          for(const [i,sample] of samples.entries()){
            peak=Math.max(peak,Math.abs(sample));sum+=sample*sample;
            dv.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(sample,1))*32767),true);
          }
          await context.close();
          return {video:Array.from(new Uint8Array(await (await video.result).arrayBuffer())),
            wav:Array.from(new Uint8Array(wav)),peak,rms:Math.sqrt(sum/samples.length),seconds:decoded.duration,
            events:eventsV39};
        });
        const name=doSkip?'跳过实录':'完整实录';
        assert.ok(media.rms>.001&&media.peak<1);
        assert.equal(media.events.filter(e=>e.type==='play').length,3);
        fs.writeFileSync(path.join(output,name+'.webm'),Buffer.from(media.video));
        fs.writeFileSync(path.join(output,name+'.wav'),Buffer.from(media.wav));
        checks.push({name,seconds:media.seconds,peak:media.peak,rms:media.rms,events:media.events});
      }
    }
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(output,'开场自动验收.json'),JSON.stringify(checks,null,2));
    console.log('PASS',checks.length,'V39 opening tests');
  }finally{await browser.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
