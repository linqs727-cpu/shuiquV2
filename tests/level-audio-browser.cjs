const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {run,shim,game,project}=require('./stage-one-browser.cjs');

const output=path.join(project,'关卡声音验收');

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
  const report={browser:browser.version(),levels:[],checks:[],errors:[]};
  fs.mkdirSync(output,{recursive:true});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,isMobile:true});
    page.on('pageerror',error=>report.errors.push(error.message));
    await page.route('http://audio.v36.test/**',route=>{
      const url=decodeURIComponent(new URL(route.request().url()).pathname);
      if(url==='/')return route.fulfill({contentType:'text/html; charset=utf-8',
        body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;overflow:hidden}canvas{width:100vw;height:100vh;display:block;touch-action:none}</style><body><script>('+shim.toString()+')()</script><script src="/native.js"></script>'});
      if(url==='/native.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:run});
      if(url.startsWith('/assets/')&&!url.includes('..'))return route.fulfill({path:path.join(game,url.slice(1))});
      return route.fulfill({status:404});
    });
    const see=type=>page.waitForFunction(type=>window.v36?.state.overlay===type,type);
    const getHit=(action,detail)=>page.evaluate(({action,detail})=>v36.ui.hits.find(h=>h.action===action&&
      (detail===undefined||h.detail===detail))?.b,{action,detail});
    async function tap(action,detail){
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
      const b=await getHit(action,detail);
      assert.ok(b,action+' '+detail);
      await page.touchscreen.tap(b.x+b.w/2,b.y+b.h/2);
      return b;
    }
    const check=(label,actual,expected)=>{
      assert.deepEqual(actual,expected,label);
      report.checks.push(label);
    };
    async function load(level,previousSettings={}){
      await page.evaluate(({level,previousSettings})=>{
        const rewards=Array.from({length:level-1},(_,i)=>i+1);
        localStorage.setItem('canal-battle-v36-stage-one',JSON.stringify({rewards,introSeen:true,...previousSettings}));
      },{level,previousSettings});
      await page.reload();await see('home');
      await tap('continue');
      if(level>=6){
        await see('shop');await tap('shop-continue');await see('prepare');await tap('prep-start');
      }
      if(await page.evaluate(()=>v36.state.overlay==='lesson'))await tap('lesson');
      await see('');
      assert.equal(await page.evaluate(()=>v36.state.round.level.id),level);
    }
    const switches=()=>page.evaluate(()=>[v36.state.profile.effectsEnabled,v36.state.profile.musicEnabled]);
    const playback=()=>page.evaluate(()=>audioNodes.filter(n=>n.loop&&Math.abs(n.loopEnd-51.2)<.03).length);
    await page.goto('http://audio.v36.test/');await see('home');
    for(let level=1;level<=20;level++){
      if(level===1||level===11){
        await page.setViewportSize(level===1?{width:390,height:844}:{width:320,height:568});
      }
      await load(level);
      const b=await getHit('settings'),restart=await getHit('restart'),help=await getHit('help');
      const {width,height}=page.viewportSize();
      assert.ok(b&&b.x>=0&&b.y>=0&&b.x+b.w<=width&&b.y+b.h<=height);
      assert.ok(b.x+b.w<restart.x&&restart.x+restart.w<help.x);
      if(level===1||level===20){
        await page.screenshot({path:path.join(output,'第'+String(level).padStart(2,'0')+'关-入口.png')});
      }
      await tap('settings');await see('settings');
      check('第 '+level+' 关有独立的音效和 BGM 开关',!!await getHit('setting','effectsEnabled')&&
        !!await getHit('setting','musicEnabled'),true);
      if(level===1||level===20){
        await tap('setting','effectsEnabled');check('音效开关独立于 BGM',await switches(),[false,true]);
        await tap('setting','musicEnabled');check('BGM 可单独切换',await switches(),[false,false]);
        await page.screenshot({path:path.join(output,'第'+String(level).padStart(2,'0')+'关-声音设置.png')});
      }
      await tap('close');await see('');
      report.levels.push({level,viewport:[width,height],entry:b,returnsToLevel:true});
    }
    await page.reload();await see('home');
    check('开关保存至下一次打开游戏',await switches(),[false,false]);
    await tap('continue');await see('shop');await tap('shop-continue');await tap('prep-start');await see('');
    await page.waitForTimeout(250);
    check('关闭 BGM 后关卡不启动循环音乐',await playback(),0);
    await tap('settings');await tap('setting','musicEnabled');await tap('close');await see('');
    await page.waitForFunction(()=>audioNodes.some(n=>n.loop&&Math.abs(n.loopEnd-51.2)<.03));
    check('重新开启 BGM 后播放原始循环，音效保持关闭',await switches(),[false,true]);
    const cell=await page.evaluate(()=>v36.ui.cells.find(c=>!v36.state.round.pipes[c.id]&&!v36.state.round.terrain[c.id])?.b);
    assert.ok(cell);
    await page.touchscreen.tap(cell.x+cell.w/2,cell.y+cell.h/2);
    await page.waitForFunction(()=>v36.state.round.started);
    await tap('settings');await see('settings');
    const snapshot=()=>page.evaluate(()=>({remaining:v36.state.round.remaining,pipes:v36.state.round.pipes,queue:v36.state.round.queue}));
    const before=await snapshot();
    await page.waitForTimeout(350);
    check('声音面板停表并保留盘面和手牌',await snapshot(),before);
    await tap('close');await see('');
    await page.waitForFunction(remaining=>v36.state.round.remaining<remaining,before.remaining);
    check('关闭声音面板返回同一关',await page.evaluate(()=>v36.state.round.level.id),20);
    check('无未处理的运行错误',report.errors,[]);
    fs.writeFileSync(path.join(output,'逐关测试记录.json'),JSON.stringify(report,null,2));
    console.log('PASS',report.levels.length,'levels,',report.checks.length,'assertions');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
