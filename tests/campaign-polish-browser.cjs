const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const {run,shim,game,project}=require('./stage-one-browser.cjs');
const proof=require('../tools/level-development/level_proofs.json').find(level=>level.id===32);
const output=process.env.V36_POLISH_OUTPUT;
const reference=process.env.V36_POLISH_BASELINE;
const storage='canal-battle-v36-stage-one';
const midnight=Date.parse('2026-12-24T16:00:00Z');

function originalBundle(ref){
  const git=(...args)=>execFileSync('git',args,{cwd:project,encoding:'utf8',maxBuffer:16*1024*1024});
  let original=run;
  for(const file of git('diff','--name-only','--diff-filter=M',ref,'--','game').trim().split(/\r?\n/)){
    if(!file.endsWith('.js'))continue;
    const start=JSON.stringify(file.slice('game/'.length))+':function(require,module,exports){\n';
    const current=start+fs.readFileSync(path.join(project,file),'utf8')+'\n}';
    assert.ok(original.includes(current),file);
    original=original.replace(current,()=>start+git('show',ref+':'+file)+'\n}');
  }
  return original;
}

function instrument(bundle){
  return bundle.replace('const session=createSession(host);',
    'const session=window.session=createSession(host);window.paint=render;window.clock=host.now;');
}

async function main(){
  const bundles={after:instrument(run)};
  if(reference)bundles.before=instrument(originalBundle(reference));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},locale:'zh-CN',deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const rewards=Array.from({length:31},(_,i)=>i+1);
    const profile={rewards,introSeen:true,capacity:4,gold:96,bag:['rotate','time','bomb',null],lastRole:3,
      gifted:['rotate','time','bomb'],soundEnabled:false,
      bestByLevel:Object.fromEntries(rewards.map(id=>[id,{stars:id%2?3:2,score:670}]))};
    await page.route('http://polish.test/**',route=>{
      const url=new URL(route.request().url()),file=decodeURIComponent(url.pathname);
      if(file==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
        '<style>*{margin:0}canvas{display:block;width:100vw;height:100vh;touch-action:none}</style>'+
        '<body><script>('+shim.toString()+')();window.t=0;testInsets={top:34,bottom:22};Math.random=()=>.37;'+
        'Date.now=()=>'+(midnight-60000)+'+t;window.storageKey='+JSON.stringify(storage)+';'+
        'const originalSave=wx.setStorageSync;wx.setStorageSync=(...args)=>{if(window.failSave)throw Error("test storage error");return originalSave(...args)};'+
        'const fillText=CanvasRenderingContext2D.prototype.fillText;window.frameText=[];'+
        'CanvasRenderingContext2D.prototype.fillText=function(value,...args){if(this.canvas.parentElement===document.body)frameText.push(String(value));return fillText.call(this,value,...args)};'+
        '</script><script src="/native.js'+url.search+'"></script>'});
      if(file==='/native.js')return route.fulfill({contentType:'application/javascript',body:bundles[url.searchParams.get('v')]});
      if(file.startsWith('/assets/')&&!file.includes('..'))return route.fulfill({path:path.join(game,file.slice(1))});
      return route.fulfill({status:404});
    });
    const see=type=>page.waitForFunction(type=>window.v36?.state.overlay===type,type);
    async function open(version,save){
      await page.goto('http://polish.test/?v='+version);
      if(save){
        await page.evaluate(save=>wx.setStorageSync(storageKey,save),save);
        await page.reload();
      }
      await see('home');
      await page.evaluate(()=>{
        window.step=ms=>{t+=ms;session.tick(clock());frameText=[];paint(clock());};
        step(1800);
      });
    }
    async function tap(action,detail){
      const box=await page.evaluate(({action,detail})=>v36.ui.hits.find(hit=>hit.action===action&&
        (detail===undefined||hit.detail===detail||hit.detail?.cell===detail))?.b,{action,detail});
      assert.ok(box,action+' '+detail);
      await page.touchscreen.tap(box.x+box.w/2,box.y+box.h/2);
    }
    const step=ms=>page.evaluate(ms=>window.step(ms),ms);
    const read=fn=>page.evaluate(fn);
    async function shot(version,name){
      if(!output)return;
      const folder=path.join(output,version);
      fs.mkdirSync(folder,{recursive:true});
      await page.screenshot({path:path.join(folder,name+'.png')});
    }
    async function start(){
      await tap('continue');await see('shop');await tap('shop-continue');
      await see('prepare');await tap('prep-start');await see('');
    }
    async function place(index,delay=1800){
      const {row,col,mask}=proof.actions[index],cell=row+','+col;
      assert.equal(await read(()=>v36.state.round.queue[0]),mask);
      await tap('cell',cell);await step(delay);
      assert.ok(await page.evaluate(cell=>v36.state.round.pipes[cell],cell));
    }
    const results={};
    for(const version of Object.keys(bundles)){
      results[version]=[];
      await open(version,profile);
      await shot(version,'村庄主页');
      await tap('levels');await see('levels');
      await shot(version,'选关');
      if(version==='after'){
        assert.ok(await read(()=>v36.ui.hits.some(hit=>hit.action==='level-enter'&&hit.detail===31)));
        await tap('level-jump',10);
        assert.ok(await read(()=>v36.ui.hits.some(hit=>hit.action==='level-enter'&&hit.detail===10)));
        const scroll=await read(()=>v36.state.modalScroll);
        await tap('preview');await see('preview');await tap('close');await see('levels');
        assert.equal(await read(()=>v36.state.modalScroll),scroll);
        await tap('level-enter',10);await see('shop');await tap('close');await see('levels');
        assert.equal(await read(()=>v36.state.modalScroll),scroll);
        await tap('level-filter');
        assert.ok(await read(()=>v36.ui.hits.filter(hit=>hit.action==='level-enter').every(hit=>
          hit.detail<=31&&v36.state.profile.bestByLevel[hit.detail+1]?.stars!==3)));
      }
      await tap('close');await see('home');
      for(const [pieces,seconds,name] of [[25,92,'两星结算'],[14,45,'失败结算'],[27,76,'三星结算']]){
        await open(version,profile);
        await start();
        for(let i=0;i<pieces;i++){
          await place(i,i===18&&pieces===25?90:1800);
          if(i===18&&pieces===25){
            if(version==='after'){
              assert.ok(!await read(()=>frameText.includes('↶')),'later levels omit the corner undo symbol');
            }
            await shot(version,'铺渠反馈');
          }
        }
        await step(Math.round((seconds-await read(()=>v36.state.round.elapsed))*1000));
        await tap('flow');
        const harvest=await read(()=>v36.state.round.flowVisual.harvestAt);
        await step(harvest+420);
        if(pieces===27){
          assert.equal(await read(()=>v36.state.round.wet.size),28);
          await shot(version,'丰收动效');
        }
        await step(3000);
        if(pieces===14){await see('revive');await tap('revive-skip');}
        await see('result');await step(1700);
        const result=await read(()=>{
          const {round:r}=v36.state,{cnt,total,stars,points,gold}=r.result;
          return {cnt,total,stars,points,gold,elapsed:r.elapsed};
        });
        results[version].push(result);
        if(version==='after'){
          const labels=await read(()=>frameText);
          assert.ok(labels.includes(name==='两星结算'?'再快 8 秒，就能拿到三星':
            name==='失败结算'?'再浇到 2 格，就能通关':'全浇到了，拿到三星！'));
        }
        await shot(version,name);
      }
    }
    if(reference)assert.deepEqual(results.after,results.before);

    await open('after',{...profile,rewards:[]});
    assert.ok(!await read(()=>v36.ui.hits.some(hit=>hit.action==='daily-chest')));
    await open('after',{...profile,bag:['rotate','time','bomb','cross']});
    await tap('daily-chest');await see('daily-chest');await shot('after','每日补给');
    await read(()=>{window.failSave=true;});
    await tap('chest-claim');
    assert.equal(await read(()=>v36.state.profile.gold),96);
    assert.match(await read(()=>v36.state.notice),/无法保存/);
    await read(()=>{window.failSave=false;});
    await tap('chest-claim');
    assert.equal(await read(()=>v36.state.profile.gold),99);
    assert.equal(await read(()=>v36.state.profile.bag.filter(Boolean).length),4);
    assert.ok(!await read(()=>v36.ui.hits.some(hit=>hit.action==='chest-claim'||hit.action==='chest-extra')));
    await open('after');
    await tap('daily-chest');
    assert.equal(await read(()=>v36.state.campaign.dailyChestStatus()),'claimed');
    await step(60001);
    assert.equal(await read(()=>v36.state.campaign.dailyChestStatus()),'ready');
    await tap('chest-claim');
    assert.equal(await read(()=>wx.getStorageSync(storageKey).gold),102);
    await page.setViewportSize({width:320,height:568});
    await page.evaluate(()=>{testInsets={top:22,bottom:12};hostSignal('resize');});
    await tap('close');await tap('levels');await see('levels');await shot('after','窄屏选关');
    assert.ok(await read(()=>v36.ui.hits.filter(hit=>hit.action==='level-jump').every(({b})=>
      b.x>=0&&b.x+b.w<=320&&b.y>=22&&b.h>=30)));
    assert.deepEqual(errors,[]);
    if(output)fs.writeFileSync(path.join(output,'六项优化测试.json'),JSON.stringify(results,null,2));
    console.log('PASS daily rewards, level navigation, third-star feedback, and three campaign replays');
  }finally{await browser.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
