const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {run,shim,game:production}=require('./stage-one-browser.cjs');
const {buildQrPreview}=require('../tools/v39-preview/build.cjs');
const game=buildQrPreview(process.env.V39_QR_OUTPUT);
const original=path.join(production,'game.js');
const previewConfig=JSON.parse(fs.readFileSync(path.join(game,'project.config.json'),'utf8'));
assert.equal(previewConfig.appid,'touristappid');
assert.ok(!fs.existsSync(path.join(game,'project.private.config.json')));
assert.equal(require(path.join(game,'game.json')).openDataContext,undefined);
assert.ok(!fs.existsSync(path.join(game,'open-data')));
const logo=path.join('assets','ui','village-title.png');
assert.ok(fs.readFileSync(path.join(game,logo)).equals(fs.readFileSync(path.join(production,logo))));
for(const file of ['near.png','high.png']){
  const asset=path.join('assets','opening',file);
  assert.deepEqual(fs.readFileSync(path.join(game,asset)),fs.readFileSync(path.join(production,asset)));
}
const preview=fs.readFileSync(path.join(game,'game.js'),'utf8');
const source=fs.readFileSync(original,'utf8');
assert.ok(run.includes(source));
const bundled=run.replace(source,()=>preview)
  .replace('app.buildGame=(host)=>build(host,{','app.buildGame=(host,observer)=>build(host,{')
  .replace('frame(state,ui,m){ window.v36={state,ui,m}; },',
    'opening(value){ window.opening=value; window.v36=null; window.skipV39=null; window.resetV39=null; window.starts=(window.starts||0)+1; observer.opening?.(value); },\n'+
    'frame(state,ui,m){ window.v36={state,ui,m}; observer.frame?.(state,ui,m); },');
assert.ok(bundled.includes('observer.frame?.'));
const profileKey='canal-battle-v36-stage-one';
const seenKey='canal-battle-v39-opening-seen';
const protectedProgress={rewards:[1,2,3],gold:413,bag:['time','rotate'],introSeen:true};

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN'});
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('http://v39-qr.test/**',route=>{
      const url=new URL(route.request().url()),name=decodeURIComponent(url.pathname);
      if(name==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
        '<style>*{margin:0}canvas{display:block;touch-action:none;width:100vw;height:100vh}</style><body>'+
        '<script>('+shim.toString()+')();testInsets={top:40,bottom:22};'+
        'localStorage.setItem('+JSON.stringify(profileKey)+','+JSON.stringify(JSON.stringify(protectedProgress))+');'+
        'localStorage.setItem('+JSON.stringify(seenKey)+',"true");'+
        'wx.getAccountInfoSync=()=>({miniProgram:{envVersion:'+JSON.stringify(url.searchParams.get('env')||'develop')+'}});'+
        'wx.showModal=()=>{window.previewGuard=true};'+
        'wx.getStorageSync=wx.setStorageSync=()=>{window.storageUsed=true;throw Error("real storage used");};'+
        'wx.loadSubpackage=({success})=>success();'+
        'const fill=CanvasRenderingContext2D.prototype.fillText;'+
        'CanvasRenderingContext2D.prototype.fillText=function(value,x,y,...args){'+
        'if(value==="跳过 ›")window.skipV39=[x,y];if(value==="V39 测试 · 重测首播")window.resetV39=[x,y];'+
        'return fill.call(this,value,x,y,...args);};</script><script src="/native.js"></script>'});
      if(name==='/native.js')return route.fulfill({contentType:'application/javascript; charset=utf-8',body:bundled});
      if(name.startsWith('/assets/')&&!name.includes('..'))return route.fulfill({path:path.join(game,name.slice(1))});
      return route.fulfill({status:404});
    });
    const untouched=async()=>{
      assert.deepEqual(await page.evaluate(([p,s])=>({
        progress:JSON.parse(localStorage.getItem(p)),seen:JSON.parse(localStorage.getItem(s)),used:!!window.storageUsed,
      }),[profileKey,seenKey]),{progress:protectedProgress,seen:true,used:false});
    };
    await page.goto('http://v39-qr.test/');
    for(let i=1;i<=3;i++){
      await page.waitForFunction(n=>window.starts===n&&window.opening?.active&&window.v36?.state.home&&window.skipV39,i);
      assert.equal(await page.evaluate(()=>v36.state.profile.gold),0);
      await page.touchscreen.tap(...await page.evaluate(()=>skipV39));
      await page.waitForFunction(()=>!opening.active&&v36.state.overlay==='home'&&window.resetV39);
      if(i===1)await page.screenshot({path:path.resolve(game,'../验收按钮-390.png')});
      await untouched();
      if(i===3)break;
      // Mimic changes made during this disposable run before requesting a clean test.
      await page.evaluate(()=>{v36.state.profile.gold=500;v36.state.profile.introSeen=true;});
      await page.touchscreen.tap(...await page.evaluate(()=>resetV39));
    }
    await page.setViewportSize({width:320,height:568});
    await page.waitForFunction(()=>v36.m.stage.w===320);
    await page.screenshot({path:path.resolve(game,'../验收按钮-320.png')});
    await page.goto('http://v39-qr.test/?env=release');
    await page.waitForFunction(()=>window.previewGuard===true);
    assert.equal(await page.evaluate(()=>window.starts),undefined);
    await untouched();
    assert.deepEqual(errors,[]);
    console.log('PASS: three fresh runs and three skips, production storage untouched, release guard, both screenshots');
    console.log(path.dirname(game));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
