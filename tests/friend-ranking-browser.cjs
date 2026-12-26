const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const {run,shim,game}=require('./stage-one-browser.cjs');
const {SCORE_KEY}=require('../game/open-data');

function socialShim(key){
  const shared=document.createElement('canvas'), ctx=shared.getContext('2d');
  const fills=ctx.fillText.bind(ctx), clear=ctx.clearRect.bind(ctx);
  const state=window.socialTest={allowed:false,prompts:0,reads:0,writes:[],texts:[],shares:[]};
  let frame,screenText=[];
  const drawText=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(label,...args){
    if(this.canvas.parentElement===document.body)screenText.push(String(label));
    return drawText.call(this,label,...args);
  };
  Object.defineProperty(window,'v36',{get:()=>frame,set(next){
    frame=next;state.screenText=screenText;screenText=[];
  }});
  const entry=(nickname,clear,stars,score)=>({
    nickname,KVDataList:[{key,value:JSON.stringify({clear,stars,score})}],
  });
  const friends=[
    entry('关卡更多',7,8,600),entry('积分较低',4,9,300),entry('同分甲',4,9,500),
    entry('通关更多',5,9,300),entry('同分乙',4,9,500),entry('星数最多',4,10,100),
    entry('非法数据',1,10,300),entry('其他好友',2,5,120),
  ];
  let receive,own=[];
  ctx.clearRect=(...args)=>{state.texts=[];return clear(...args);};
  ctx.fillText=(label,...args)=>{state.texts.push(String(label));return fills(label,...args);};
  Object.assign(wx,{
    getOpenDataContext:()=>({canvas:shared,postMessage:msg=>receive(structuredClone(msg))}),
    requirePrivacyAuthorize({success,fail}){state.prompts++;state.allowed?success():fail();},
    getPrivacySetting({success}){success({needAuthorization:!state.allowed});},
    shareAppMessage(value){state.shares.push(value);},
    getEnterOptionsSync:()=>({query:Object.fromEntries(new URLSearchParams(location.search))}),
  });
  window.friendSubcontext={
    getSharedCanvas:()=>shared,onMessage:handler=>{receive=handler;},
    getUserCloudStorage:({success})=>success({KVDataList:own}),
    setUserCloudStorage({KVDataList,success}){
      own=KVDataList;
      state.writes.push(JSON.parse(own[0].value));success({});
    },
    getFriendCloudStorage({success}){state.reads++;success({data:friends});},
  };
  window.queryFor=(level,stars=3)=>({challenge:'canal-level-v1',level:String(level),stars:String(stars)});
  if(!localStorage.getItem('canal-battle-v36-stage-one')){
    localStorage.setItem('canal-battle-v36-stage-one',JSON.stringify({
      reduceMotion:true,bestByLevel:{12:{stars:3,score:700,standard:null}},
    }));
  }
}

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
    page.setDefaultTimeout(10000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const html='<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">'+
      '<style>html,body{margin:0;overflow:hidden}canvas{display:block;width:100vw;height:100vh;touch-action:none}</style>'+
      '<body><script>('+shim.toString()+')();('+socialShim.toString()+')('+JSON.stringify(SCORE_KEY)+
      ');</script><script src="/native.js"></script>';
    const native=run.replace(" evaluate('game.js');",
      " evaluate('open-data/index.js').installFriendLeaderboard(window.friendSubcontext); evaluate('game.js');");
    const url='http://canal-friends.test';
    await page.route(url+'/**',route=>{
      const resource=decodeURIComponent(new URL(route.request().url()).pathname);
      if(resource==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
      if(resource==='/native.js')return route.fulfill({contentType:'application/javascript; charset=utf-8',body:native});
      if(resource.startsWith('/assets/')&&!resource.includes('..'))return route.fulfill({path:path.join(game,resource.slice(1))});
      return route.fulfill({status:404});
    });
    const read=fn=>page.evaluate(fn);
    const sees=type=>page.waitForFunction(type=>window.v36?.state.overlay===type,type);
    const has=(action,detail)=>page.evaluate(({action,detail})=>v36.ui.hits.some(h=>h.action===action&&
      (detail===undefined||detail===h.detail)),{action,detail});
    async function tap(action,detail){
      const box=await page.evaluate(({action,detail})=>v36.ui.hits.find(h=>h.action===action&&
        (detail===undefined||detail===h.detail||detail===h.detail?.cell))?.b,{action,detail});
      assert.ok(box,action);
      await page.touchscreen.tap(box.x+box.w/2,box.y+box.h/2);
    }

    await page.goto(url+'/?challenge=canal-level-v1&level=50&stars=2');
    await sees('challenge');
    assert.equal(await has('challenge-enter'),false);
    await tap('close');await sees('home');
    assert.ok(await has('rank'),'排行榜在首关前可点');
    await tap('rank');await sees('rank');
    await page.waitForFunction(()=>v36.state.friendStatus==='privacy');
    assert.deepEqual(await read(()=>[socialTest.prompts,socialTest.reads,socialTest.writes.length]),[1,0,0]);
    await tap('rank-scope','local');
    assert.ok(await has('rank-tab','single'));
    await read(()=>{socialTest.allowed=true;});
    await tap('rank-scope','friends');
    await page.waitForFunction(()=>socialTest.texts.includes('星数最多'));
    const labels=await read(()=>socialTest.texts);
    const ranks=labels.filter(value=>/^\d+$/.test(value)).slice(0,5);
    assert.deepEqual(ranks,['1','2','3','3','5']);
    assert.ok(labels.indexOf('星数最多')<labels.indexOf('通关更多'));
    assert.ok(labels.indexOf('通关更多')<labels.indexOf('同分甲'));
    assert.ok(labels.indexOf('同分乙')<labels.indexOf('积分较低'));
    assert.ok(!labels.includes('非法数据'));
    await tap('friend-page',1);
    await page.waitForFunction(()=>socialTest.texts.includes('其他好友'));
    await tap('friend-page',-1);
    await page.waitForFunction(()=>socialTest.texts.includes('星数最多'));
    await tap('close');await sees('home');
    await read(()=>hostSignal('show',{query:queryFor(1)}));
    await sees('challenge');await tap('challenge-enter');await sees('intro');
    await tap('story');await sees('lesson');await tap('lesson');await sees('');
    const route=await read(()=>v36.state.round.tutorialRoute);
    await tap('cell',route[0]);await sees('lesson');await tap('lesson');await sees('');
    await tap('cell',route[0]);
    for(const cell of route.slice(0,-1)){
      await tap('cell',cell);
      if(await read(()=>v36.state.overlay==='lesson'))await tap('lesson');
    }
    const fullBoardCue='水渠都铺好啦，放水看看成果吧！';
    const hasFullBoardCue=()=>page.evaluate(cue=>socialTest.screenText.join('').includes(cue),fullBoardCue);
    assert.equal(await hasFullBoardCue(),false);
    await tap('cell',route.at(-1));
    assert.equal(await read(()=>v36.state.speech),fullBoardCue);
    assert.equal(await hasFullBoardCue(),true);
    await tap('cell',route.at(-1));
    assert.equal(await hasFullBoardCue(),false);
    await tap('cell',route.at(-1));
    assert.equal(await hasFullBoardCue(),true);
    await tap('flow');await sees('result');
    await page.waitForFunction(()=>socialTest.writes.length===1);
    assert.deepEqual(await read(()=>socialTest.writes.map(({clear,stars})=>({clear,stars}))),[{clear:1,stars:3}]);
    await read(()=>{testInsets={top:59,bottom:34};hostSignal('resize');});
    const settlement=await read(()=>({labels:socialTest.screenText,scroll:v36.ui.scrollLimit,
      buttons:v36.ui.hits.filter(h=>['share-challenge','retry','next'].includes(h.action))}));
    assert.ok(!settlement.labels.some(text=>/拿到三星|金币已收到/.test(text)));
    for(const label of ['三星条件','本关用时','本关积分','本关金币','累计金币'])assert.ok(settlement.labels.includes(label),label);
    assert.ok(settlement.scroll<1,'iPhone 安全区内结算信息无需滚动');
    assert.equal(settlement.buttons.length,3);
    for(const {b} of settlement.buttons)assert.ok(b.y>=59&&b.y+b.h<=844-34);
    await tap('share-challenge');
    assert.equal(await read(()=>socialTest.shares[0].query),'challenge=canal-level-v1&level=1&stars=3');
    assert.equal(await read(()=>v36.state.round.revives),0);
    await read(()=>{testInsets={top:0,bottom:0};hostSignal('resize');});
    await tap('retry');await sees('');
    for(let remaining=2;remaining>0;remaining--){
      await tap('flow');await sees('revive');
      assert.ok(await has('revive-free'));
      assert.equal(await has('share-challenge'),false);
      if(remaining===2){
        await page.setViewportSize({width:320,height:568});
        await read(()=>{testInsets={top:20,bottom:0};hostSignal('resize');});
        const buttons=await read(()=>v36.ui.hits.filter(h=>['revive-free','revive-skip'].includes(h.action)));
        assert.equal(buttons.length,2);
        assert.equal(buttons[0].b.y,buttons[1].b.y);
        for(const {b} of buttons)assert.ok(b.y>=20&&b.y+b.h<=568);
      }
      await tap('revive-free');
      if(await read(()=>v36.state.overlay==='lesson'))await tap('lesson');
      await sees('');await tap('repair-finish');
      if(remaining===2){
        await page.setViewportSize({width:390,height:844});
        await read(()=>{testInsets={top:0,bottom:0};hostSignal('resize');});
      }
    }
    await tap('flow');await sees('result');
    assert.deepEqual(await read(()=>[v36.state.round.revives,v36.state.round.result.passed,socialTest.writes.length]),[2,false,1]);
    assert.equal(await has('share-challenge'),false);
    assert.deepEqual(errors,[]);
    console.log('PASS 好友榜、分享、紧凑结算、两次免费复活和短屏按钮');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
