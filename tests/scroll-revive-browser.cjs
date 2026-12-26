const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {run,shim,game,project}=require('./stage-one-browser.cjs');
const {LEVELS,levelTerrain,solution,MASKS}=require('../game/shared/rules');

const output=process.env.V36_SCROLL_OUTPUT||path.join(project,'滚动与复活验收');
const fixture=fs.readFileSync(path.join(__dirname,'fixtures','revive-preview.js'),'utf8');
const previewRun=run.replace(' const modules={',' const modules={"revive-preview.js":function(require,module,exports){\n'+fixture+'\n},')
  .replace(" evaluate('game.js');", " const native=evaluate('platform/wechat.js').createWechat(wx);\n app.buildGame(evaluate('revive-preview.js').createPreviewHost(wx,native));");

function extras(){
  wx.onWheel=listener=>window.addEventListener('wheel',e=>listener({x:e.clientX,y:e.clientY,deltaY:e.deltaY}));
  wx.getAccountInfoSync=()=>({miniProgram:{envVersion:'develop'}});
  wx.showModal=options=>{window.previewDialog=options;};
}

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
  const report={browser:browser.version(),checks:[],errors:[]};
  fs.mkdirSync(output,{recursive:true});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,isMobile:true});
    page.on('pageerror',error=>report.errors.push(error.message));
    await page.route('http://v36-scroll.test/**',route=>{
      const url=new URL(route.request().url()),name=decodeURIComponent(url.pathname);
      if(name==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;overflow:hidden}canvas{width:100vw;height:100vh;display:block;touch-action:none}</style><body><script>('+shim.toString()+')();('+extras.toString()+')()</script><script src="/native.js'+url.search+'"></script>'});
      if(name==='/native.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:url.searchParams.has('revive')?previewRun:run});
      if(name.startsWith('/assets/')&&!name.includes('..'))return route.fulfill({path:path.join(game,name.slice(1))});
      return route.fulfill({status:404});
    });
    const see=type=>page.waitForFunction(type=>window.v36?.state.overlay===type,type);
    const read=fn=>page.evaluate(fn);
    const hit=(action,detail)=>page.evaluate(({action,detail})=>v36.ui.hits.find(h=>h.action===action&&
      (detail===undefined||h.detail===detail||h.detail?.cell===detail))?.b,{action,detail});
    async function tap(action,detail){
      await read(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const b=await hit(action,detail);
      assert.ok(b,action+' '+detail);
      await page.touchscreen.tap(b.x+b.w/2,b.y+b.h/2);
    }
    const check=(label,actual,expected)=>{
      assert.deepEqual(actual,expected,label);report.checks.push({label,actual});
    };
    const metrics=()=>read(()=>({position:v36.state.modalScroll,limit:v36.ui.scrollLimit,rail:v36.ui.scrollRail}));
    async function resize(width,height,top,bottom){
      await page.setViewportSize({width,height});
      await page.evaluate(({top,bottom})=>{testInsets={top,bottom};hostSignal('resize');},{top,bottom});
    }
    function inSafeArea(box,top,bottom,height){
      return !!box&&box.y>=top&&box.y+box.h<=height-bottom;
    }
    async function wheel(x,y,dy){
      await page.mouse.move(x,y);
      await page.mouse.wheel(0,dy);
    }
    async function fallbackSwipe(a,b){
      await page.evaluate(({a,b})=>{
        const point=([pageX,pageY])=>({identifier:3,pageX,pageY});
        hostSignal('down',{changedTouches:[],touches:[point(a)]});
        hostSignal('move',{changedTouches:[],touches:[point(b)]});
        hostSignal('up',{changedTouches:[],touches:[]});
      },{a,b});
    }
    await page.goto('http://v36-scroll.test/');await see('home');
    await read(()=>localStorage.setItem('canal-battle-v36-stage-one',JSON.stringify({
      rewards:Array.from({length:19},(_,i)=>i+1),gold:160,bag:['rotate','time',null,null],gifted:['rotate','time','bomb'],
    })));
    await page.reload();await see('home');
    await tap('levels');await see('levels');
    const levelsBox=await read(()=>v36.ui.scrollBox);
    const initial=(await metrics()).position;
    assert.ok(initial>0&&await hit('level-enter',19),'open near the current level');
    await wheel(levelsBox.x+30,levelsBox.y+280,700);
    await page.waitForFunction(initial=>v36.state.modalScroll>initial,initial);
    check('关卡列表鼠标滚轮移动',await read(()=>v36.state.modalScroll),initial+700);
    await page.screenshot({path:path.join(output,'关卡列表-滚动中.png')});
    await wheel(levelsBox.x+30,levelsBox.y+280,10000);
    await page.waitForFunction(()=>v36.state.modalScroll===v36.ui.scrollLimit);
    assert.ok(!await hit('level-enter',49));
    check('关卡列表滚到底仍在列表内',await read(()=>v36.state.overlay),'levels');
    const levels=await metrics();
    await fallbackSwipe([levels.rail.thumb.x-30,500],[levels.rail.thumb.x-30,675]);
    check('触摸数据只带 touches 和 pageX/pageY 时仍能往回滑',await read(()=>v36.state.modalScroll),levels.limit-175);
    await wheel(levelsBox.x+30,levelsBox.y+280,-10000);
    await page.waitForFunction(()=>v36.state.modalScroll===0);
    const rail=(await metrics()).rail;
    await page.touchscreen.tap(rail.track.x+2,rail.track.y+rail.track.h-5);
    await page.waitForFunction(()=>v36.state.modalScroll>900);
    assert.ok(!await hit('level-enter',49));
    check('点击滚动条可跳到列表后段',await read(()=>v36.state.overlay),'levels');
    await wheel(levelsBox.x+30,levelsBox.y+280,-10000);
    await page.waitForFunction(()=>v36.state.modalScroll===0);
    await tap('close');await see('home');

    await page.setViewportSize({width:320,height:568});
    await page.waitForFunction(()=>v36.m.stage.w===320);
    await tap('shop');await see('shop');
    const shopBox=await read(()=>v36.ui.scrollBox),footer=await hit('shop-continue');
    const beforeGold=await read(()=>v36.state.profile.gold);
    await fallbackSwipe([shopBox.x+25,shopBox.y+185],[shopBox.x+25,shopBox.y+25]);
    check('窄屏杂货铺触摸可从货架上滑',Math.round(await read(()=>v36.state.modalScroll)),160);
    check('滑动不触发购买',await read(()=>v36.state.profile.gold),beforeGold);
    await fallbackSwipe([shopBox.x+25,shopBox.y-12],[shopBox.x+25,shopBox.y-80]);
    check('从杂货铺顶部区域开始也能滚动',Math.round(await read(()=>v36.state.modalScroll)),228);
    await page.evaluate(b=>{
      const a={identifier:4,clientX:b.x+35,clientY:b.y+55};
      hostSignal('down',{changedTouches:[a]});
      hostSignal('up',{changedTouches:[{...a,clientY:a.clientY+74}]});
    },shopBox);
    check('只收到起点和终点时也能识别滑动',Math.round(await read(()=>v36.state.modalScroll)),154);
    await wheel(shopBox.x+30,shopBox.y+75,2600);
    await page.waitForFunction(()=>v36.state.modalScroll===v36.ui.scrollLimit);
    check('货架滚到底时筹备按钮仍固定',await hit('shop-continue'),footer);
    await page.screenshot({path:path.join(output,'杂货铺-滚动到底.png')});

    await page.setViewportSize({width:390,height:844});
    await page.goto('http://v36-scroll.test/?revive=1');await see('home');
    await tap('continue');await see('shop');await tap('shop-continue');await see('prepare');await tap('prep-start');
    await see('lesson');await tap('lesson');await see('');
    const level=LEVELS[5],cell=solution(level,levelTerrain(level)).order[level.pre];
    await tap('cell',cell);
    await tap('flow');await tap('flow');await see('revive');
    const levelBefore=await read(()=>{const r=v36.state.round;return {remaining:r.remaining,base:r.base,pipes:r.pipes};});
    const phones=[[393,852,59,34],[375,667,20,0],[320,568,20,0]];
    for(const [width,height,top,bottom] of phones){
      await resize(width,height,top,bottom);
      const revive=await hit('revive-ad'),skip=await hit('revive-skip');
      check(width+' 救援弹窗按钮在同一行且位于安全区内',
        inSafeArea(revive,top,bottom,height)&&inSafeArea(skip,top,bottom,height)&&revive.y===skip.y,true);
    }
    await page.screenshot({path:path.join(output,'第06关-救援入口.png')});
    await tap('revive-ad');await see('ad');
    await page.waitForFunction(()=>window.previewDialog?.title==='模拟激励视频');
    await read(()=>{const current=previewDialog;previewDialog=null;current.success({confirm:false});});
    await see('revive');
    check('广告提前关闭时没有复活或补时',await read(()=>[v36.state.round.revives,v36.state.round.remaining]),[0,levelBefore.remaining]);
    await tap('revive-ad');await see('ad');
    await page.waitForFunction(()=>window.previewDialog?.title==='模拟激励视频');
    await read(()=>{const current=previewDialog;previewDialog=null;current.success({confirm:true});});
    await see('lesson');await tap('lesson');await see('');
    check('广告完整结束后保留布局、补时并给两次维修',
      await read(()=>{const r=v36.state.round;return [r.revives,r.remaining,r.pipes,r.repair.left];}),
      [1,levelBefore.remaining+Math.round(levelBefore.base*.5),levelBefore.pipes,2]);
    const remaining=await read(()=>v36.state.round.remaining);
    await page.waitForTimeout(320);
    check('应急维修暂停倒计时',await read(()=>v36.state.round.remaining),remaining);
    const mask=MASKS.find(mask=>mask!==levelBefore.pipes[cell].mask);
    await resize(...phones[0]);
    await tap('cell',cell);
    await tap('repair-mask',mask);
    for(const [width,height,top,bottom] of phones){
      await resize(width,height,top,bottom);
      const confirm=await hit('repair-confirm'),finish=await hit('repair-finish');
      check(width+' 维修按钮位于安全区内',
        inSafeArea(confirm,top,bottom,height)&&inSafeArea(finish,top,bottom,height),true);
      check(width+' 维修区保留所有可选渠件并拦住被遮住的地图触点',await read(()=>v36.ui.hits.every(h=>
        h.action==='repair-mask'?h.b.y>=v36.m.tray.y&&h.b.y+h.b.h<=v36.m.stage.h-v36.m.safeBottom:
          h.action!=='cell'||h.b.y+h.b.h<=v36.m.tray.y+.01)),true);
      await fallbackSwipe([26,250],[26,125]);
      check(width+' 滚动地图时两个维修按钮保持固定',[await hit('repair-confirm'),await hit('repair-finish')],[confirm,finish]);
    }
    await page.screenshot({path:path.join(output,'第06关-复活后维修.png')});
    await tap('repair-confirm');
    check('确认一次维修后剩一次并换成指定水渠',
      await page.evaluate(cell=>[v36.state.round.pipes[cell].mask,v36.state.round.repair.left],cell),[mask,1]);
    await tap('repair-finish');await page.waitForFunction(value=>v36.state.round.remaining<value,remaining);
    check('离开维修继续同一局',await read(()=>v36.state.round.level.id),6);
    check('模拟预览未写入玩家存档',await read(()=>JSON.parse(localStorage.getItem('canal-battle-v36-stage-one')).rewards.length),19);
    check('无未处理的运行错误',report.errors,[]);
    fs.writeFileSync(path.join(output,'测试记录.json'),JSON.stringify(report,null,2));
    console.log('PASS',report.checks.length,'scroll and revive assertions');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
