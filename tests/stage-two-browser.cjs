const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {run,shim,game,project}=require('./stage-one-browser.cjs');
const {LEVELS,levelTerrain,solution}=require('../game/shared/rules');
const dest=process.env.V36_STAGE_TWO_OUTPUT||path.join(project,'阶段二验收');
const candidate=path.join(dest,'候选');
fs.mkdirSync(candidate,{recursive:true});

function extras(){
  window.adResult='complete';
  window.wx.createRewardedVideoAd=()=>mockAd(false);
  window.wx.createInterstitialAd=()=>mockAd(true);
  function mockAd(interstitial){
    let close;
    return {onClose:fn=>{close=fn;},offClose:()=>{close=null;},
      show:()=>adResult==='failed'?Promise.reject(new Error('fixture')):
        Promise.resolve().then(()=>{setTimeout(()=>close?.(interstitial?undefined:{isEnded:adResult==='complete'}),80);}),
      load:()=>adResult==='failed'?Promise.reject(new Error('fixture')):Promise.resolve()};
  }
}
const config="adsEnabled:false, rewardedAdUnitId:'', interstitialAdUnitId:''";
const program=run.replace(config,"adsEnabled:true, rewardedAdUnitId:'test-reward', interstitialAdUnitId:'test-interstitial'");

async function main(){
  assert.notEqual(program,run);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
  const audit={browser:browser.version(),shots:[],checks:[],errors:[],sound:[],motion:[]};
  const known=['rotate','time','bomb','hammer','compass','cart'];
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,isMobile:true});
    page.on('pageerror',error=>{audit.errors.push(error.message);console.error(error);});
    await page.route('http://v36.test/**',async route=>{
      const url=decodeURIComponent(new URL(route.request().url()).pathname);
      if(url==='/')return route.fulfill({contentType:'text/html; charset=utf-8',
        body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;overflow:hidden;background:#233a2b}canvas{display:block;width:100vw;height:100vh;touch-action:none}</style><body><script>('+shim.toString()+')();('+extras.toString()+')()</script><script src="/native.js"></script>'});
      if(url==='/native.js')return route.fulfill({contentType:'text/javascript',body:program});
      if(/^\/assets\/[\p{L}\d_./-]+$/u.test(url)&&!url.includes('..'))return route.fulfill({path:path.join(game,url.slice(1))});
      return route.fulfill({status:404});
    });
    const see=type=>page.waitForFunction(type=>window.v36?.state.overlay===type,type);
    const read=fn=>page.evaluate(fn);
    const delay=ms=>page.waitForTimeout(ms);
    function check(name,actual,expected){
      assert.deepEqual(actual,expected,name);audit.checks.push({name,actual});
    }
    async function tap(action,detail){
      const b=await page.evaluate(({action,detail})=>v36.ui.hits.find(h=>h.action===action&&
        (detail===undefined||h.detail===detail||h.detail?.cell===detail))?.b,{action,detail});
      assert.ok(b,'Expected '+action+' '+detail+' in '+await read(()=>v36.state.overlay));
      const x=b.x+b.w/2,y=b.y+b.h/2;
      assert.ok(y>=0&&y<page.viewportSize().height,'Visible hit required: '+action+' at '+y);
      await page.touchscreen.tap(x,y);
    }
    const cell=k=>tap('cell',k);
    async function shot(name,reference,remark=''){
      await page.screenshot({path:path.join(candidate,name+'.png')});
      const status=await read(()=>({overlay:v36.state.overlay,level:v36.state.round?.level.id,
        canvas:[v36.m.stage.w,v36.m.stage.h]}));
      audit.shots.push({name,reference,remark,...status});
    }
    async function events(label){
      const list=await read(()=>gameEvents.filter(e=>e.name==='play').map(e=>e.args[0]));
      audit.sound.push({label,events:list});
      return list;
    }
    const load=async(n,bag=[],extra={})=>{
      await page.evaluate(({n,bag,extra})=>{
        localStorage.setItem('canal-battle-v36-stage-one',JSON.stringify({
          rewards:Array.from({length:n},(_,i)=>i+1),introSeen:true,gold:160,
          capacity:bag.length===6?6:4,bag,gifted:['rotate','time','bomb'],...extra,
        }));
      },{n,bag,extra});
      await page.reload();await see('home');
    };
    async function openNext(){
      await tap('continue');
      if(await read(()=>v36.state.overlay==='shop'))await tap('shop-continue');
      if(await read(()=>v36.state.overlay==='prepare'))await tap('prep-start');
    }
    async function recording(){
      await read(()=>{
        const stream=document.querySelector('canvas').captureStream(30);
        const merged=new MediaStream([...stream.getVideoTracks(),...tapStream.getAudioTracks()]);
        const video=new MediaRecorder(merged,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:2400000});
        const audio=new MediaRecorder(tapStream,{mimeType:'audio/webm;codecs=opus'});
        function record(recorder){
          const parts=[];
          return new Promise(resolve=>{
            recorder.ondataavailable=e=>parts.push(e.data);
            recorder.onstop=()=>resolve(new Blob(parts,{type:recorder.mimeType}));recorder.start();
          });
        }
        window.videoRecord=video;window.audioRecord=audio;
        window.recordedVideo=record(video);window.recordedAudio=record(audio);
      });
    }
    async function endRecording(name){
      const record=await read(async()=>{
        videoRecord.stop();audioRecord.stop();
        const media=await recordedVideo,sound=await recordedAudio;
        const pcm=await new AudioContext().decodeAudioData(await sound.arrayBuffer());
        let sum=0,peak=0;
        for(let c=0;c<pcm.numberOfChannels;c++)for(const sample of pcm.getChannelData(c)){
          sum+=sample*sample;peak=Math.max(peak,Math.abs(sample));
        }
        const bytes=async blob=>Array.from(new Uint8Array(await blob.arrayBuffer()));
        return {video:await bytes(media),audio:await bytes(sound),seconds:pcm.duration,peak,rms:Math.sqrt(sum/(pcm.length*pcm.numberOfChannels))};
      });
      assert.ok(record.rms>.001);
      assert.ok(record.video.length>10000,name+' produced video frames');
      fs.writeFileSync(path.join(dest,name+'.webm'),Buffer.from(record.video));
      fs.writeFileSync(path.join(dest,name+'-混音.webm'),Buffer.from(record.audio));
      audit.motion.push({name,seconds:record.seconds,peak:record.peak,rms:record.rms});
    }
    await page.goto('http://v36.test/');await see('home');
    await load(2);await openNext();await see('lesson');await tap('lesson');await see('');
    await recording();
    const [rock,total]=await read(()=>{const r=v36.state.round;return [Object.keys(r.terrain).find(k=>r.terrain[k]==='rock'),r.total];});
    await delay(380);
    await shot('10_level03_rock','10_level03_rock');await tap('skill');
    await cell(rock);await delay(70);await shot('11_level03_explode','11_level03_explode');
    check('blast removes rock and retains denominator',await page.evaluate(k=>[v36.state.round.terrain[k],v36.state.round.total],rock),[undefined,total]);
    await delay(1300);
    await endRecording('第03关爆破动效');
    assert.ok((await events('第03关爆破')).includes('bomb'));

    await load(4,known);await openNext();await see('lesson');await tap('lesson');await see('');
    const keys=await read(()=>v36.state.round.wrenchLesson);
    await recording();
    await shot('12_level05_wrench','12_level05_wrench');
    await cell(keys.firstKey);await delay(180);await cell(keys.target);
    await see('lesson');await shot('13_level05_wrench_wrong','13_level05_wrench_wrong');await tap('lesson');await see('');
    await tap('item',0);await cell(keys.target);
    await shot('14_level05_wrench_rotate','14_level05_wrench_rotate');
    check('wrench preview is non-destructive',await page.evaluate(k=>v36.state.round.pipes[k].mask,keys.target),5);
    await cell(keys.target);await delay(65);await shot('14b_level05_wrench_effect',null,'确认后的旋转弧和粒子。');
    check('wrench consumes one and rotates',await page.evaluate(k=>[v36.state.round.pipes[k].mask,v36.state.round.bag[0]],keys.target),[10,null]);
    await delay(650);
    await endRecording('第05关扳手教学与转向');
    assert.ok((await events('第05关扳手')).includes('turn'));

    await load(5,known);
    await shot('15_home_shop_unlocked','15_home_shop_unlocked');
    await tap('shop');await see('shop');await shot('17_shop','17_shop','已满背包，160 金币');
    await tap('close');await tap('bag');await see('bag');await shot('18_bag','18_bag');
    await tap('close');await tap('continue');await tap('shop-continue');await see('prepare');
    await shot('19_prepare06','19_prepare06');
    await tap('prep-start');await see('lesson');await tap('lesson');await see('');
    const level6=LEVELS[5],plot=solution(level6,levelTerrain(level6)).order[level6.pre];
    await cell(plot);await tap('flow');await tap('flow');await see('revive');
    await shot('31_revive_offer','31_revive_offer','本次成功接入一段铺设水渠，灌溉率为 8%。');
    check('same-state revive offer is 8 percent',await read(()=>Math.round(v36.state.round.result.rate*100)),8);
    await read(()=>{adResult='cancel';});await tap('revive-ad');await see('revive');
    check('ad cancel preserves revive board',await read(()=>v36.state.round.revives),0);
    await read(()=>{adResult='complete';});await tap('revive-ad');await see('lesson');
    await shot('33_repair','33_repair');
    await tap('lesson');await see('');
    const repairBefore=await read(()=>v36.state.round.remaining);await delay(325);
    check('repair modal and dock freeze time',await read(()=>v36.state.round.remaining),repairBefore);
    await tap('repair-finish');await delay(325);
    assert.ok(await read(()=>v36.state.round.remaining)<repairBefore);
    assert.ok((await events('第06关救援')).includes('revive'));

    await load(7,known);await openNext();await see('lesson');await tap('lesson');await see('');
    await shot('20_level08_ten','20_level08_ten');await tap('skill');
    const empty=await read(()=>v36.ui.cells.find(c=>!v36.state.round.pipes[c.id]&&!v36.state.round.terrain[c.id]).id);
    await cell(empty);check('role skill cross leaves inventory and points intact',
      await page.evaluate(k=>[v36.state.round.pipes[k].mask,v36.state.round.penalty],empty),[15,0]);
    assert.ok((await events('第08关十字')).includes('cross'));

    await load(9,known);await openNext();await see('lesson');await tap('lesson');await see('');
    await shot('21_level10_move_lesson','21_level10_move_lesson');
    const move=await read(()=>v36.state.round.roleLesson);
    await cell(move.wrong);await tap('skill');await cell(move.wrong);await cell(move.target);await delay(55);
    await shot('22_level10_move_effect','22_level10_move_effect');
    check('role move keeps original orientation and does not place from queue',
      await page.evaluate(k=>v36.state.round.pipes[k].mask,move.target),move.mask);
    assert.ok((await events('第10关改道')).includes('move'));

    await load(11,known);await openNext();await see('lesson');await tap('lesson');await see('');
    await shot('23_level12_stash_lesson','23_level12_stash_lesson');
    const stash=await read(()=>v36.state.round.roleLesson);
    await tap('skill');await shot('24_level12_stashed','24_level12_stashed');
    await cell(stash.firstKey);await tap('skill');await cell(stash.secondKey);
    check('stash lesson stores and retrieves fixed piece',await read(()=>v36.state.round.roleLesson.phase),'done');
    for(const name of ['stashIn','stashOut'])assert.ok((await events('第12关囤积与取回')).includes(name));

    await load(13,known);await openNext();await see('lesson');await tap('lesson');await see('');
    await shot('25_level14_spring','25_level14_spring');
    for(const [width,height] of [[320,568],[375,667],[430,932],[520,900]]){
      await page.setViewportSize({width,height});await page.waitForFunction(width=>v36.m.stage.w===width,width);
      await shot('viewport_'+width+'x'+height+'_level14','viewport_'+width+'x'+height+'_level14');
    }
    await page.setViewportSize({width:320,height:568});
    await page.waitForFunction(()=>v36.m.stage.w===320);
    const device=await page.context().newCDPSession(page);
    await device.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:20,y:506}]});
    await device.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:20,y:365}]});
    await device.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(()=>v36.ui.hits.find(hit=>hit.action==='flow').b.y+50<=568);
    await shot('320x568_scrolled_dock',null,'上滑后，窄屏底部手牌和放水按钮可触控。');
    await page.setViewportSize({width:390,height:844});
    await load(19,known,{lastRole:0});
    await tap('rank');await see('rank');
    await shot('27_rank','27_rank','正式工程仅显示当前玩家离线成绩，原型含示例对手。');
    await tap('rank-tab','single');await tap('rank-level',2);check('rank tab and level selector',await read(()=>[v36.state.rankTab,v36.state.rankLevel]),['single',2]);
    await tap('close');await tap('levels');await see('levels');await shot('29_levels','29_levels');
    await tap('preview');await see('preview');
    const previewBox=await read(()=>v36.ui.scrollBox);
    const previewX=previewBox.x+previewBox.w/2;
    await device.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:previewX,y:previewBox.y+previewBox.h-12}]});
    await device.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:previewX,y:previewBox.y+12}]});
    await device.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await tap('preview-level',13);
    await shot('30_level_preview','30_level_preview','预览第 14 关，只能切换到已解锁地形。');
    await tap('close');await see('levels');await tap('close');await openNext();await see('');
    await shot('26_level20','26_level20');
    check('twentieth level is playable via normal menu',await read(()=>v36.state.round.level.id),20);
    check('no uncaught page errors',audit.errors,[]);
    fs.writeFileSync(path.join(dest,'浏览器动效及音效测试.json'),JSON.stringify(audit,null,2));
    console.log('PASS',audit.checks.length,'state checks /',audit.shots.length,'native screens /',audit.motion.length,'mixed recordings');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
