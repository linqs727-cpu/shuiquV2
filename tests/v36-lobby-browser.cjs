const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {run,shim,game,project}=require('./stage-one-browser.cjs');

const base=path.join(project,'V36交付审查输入');
const reference=path.join(base,fs.readdirSync(base).find(name=>fs.existsSync(path.join(base,name,'reference','V36_Demo.html'))));
const dest=path.join(project,'阶段二界面对照');
const known=['rotate','time','bomb','hammer','compass','cart'];
const oldProfile=({count,bag=known,gold=160,best={}})=>({
  mapRevision:3,rewards:Array.from({length:count},(_,i)=>i+1),unlocked:count,introSeen:true,gold,
  capacity:bag.length,bag,gifted:['rotate','time','bomb'],best,bestByLevel:best,reduceMotion:true,
});
const selectors={
  shop:{wallet:'.shop-wallet',nav:'#shopHome',inventory:'.bag-grid',firstSlot:'.bag-cell',expansion:'.shop-expansion',
    managed:'.prep-scroll',shelf:'.shop-grid',firstProduct:'.shop-card',secondProduct:'.shop-card:nth-child(2)',
    lockedProduct:'.shop-card.locked',buy:'.shop-buy',footer:'.prep-footer'},
  bag:{inventory:'.bag-grid',firstSlot:'.bag-cell',intro:'#modalContent > p',details:'.bag-details',firstItem:'.bag-detail',footer:'.modal-actions'},
  prepare:{summary:'#prepScroll > p',brief:'.terrain-tip',roles:'.prep-role-grid',firstRole:'.role-card',mystery:'.mystery-portrait',
    skill:'.prep-skill',inventory:'.bag-grid',hint:'.prep-hint',wallet:'.merchant-wallet',footer:'.prep-footer'},
  levels:{intro:'#modalContent > p',preview:'#levelPreview',list:'.level-list',firstLevel:'.leveloption',locked:'.leveloption:disabled',
    selected:'.leveloption.selected',footer:'.modal-actions.nav-actions'},
  rank:{intro:'.rank-note',tabs:'.rank-tabs',levelPicker:'.rank-levels',board:'.rank-board',columns:'.rank-head',
    firstRow:'.rank-row:not(.rank-head)',note:'.rank-board + p',ad:'.ad-placeholder',footer:'.modal-actions'},
};
const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);

function rankAPI(){
  wx.login=({success})=>success({code:'comparison'});
  wx.request=({url,success})=>success({statusCode:200,data:url.endsWith('/session')?{token:'comparison'}:{rows:window.comparisonRank||[]}});
}

async function browserPages(browser){
  const settings={viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,isMobile:true};
  const original=await browser.newPage(settings),native=await browser.newPage(settings);
  const errors=[];
  for(const page of [original,native])page.on('pageerror',error=>errors.push(error.message));
  await original.route('http://demo.v36.test/**',route=>{
    const pathname=decodeURIComponent(new URL(route.request().url()).pathname);
    const file=path.join(reference,pathname.slice(1));
    return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file}):route.fulfill({status:404});
  });
  await native.route('http://native.v36.test/**',route=>{
    const pathname=decodeURIComponent(new URL(route.request().url()).pathname);
    if(pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:
      '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;overflow:hidden}canvas{width:100vw;height:100vh;display:block;touch-action:none}</style><body><script>('+shim.toString()+')();window.comparisonRank=JSON.parse(localStorage.getItem("comparison-rank")||"null");if(window.comparisonRank)('+rankAPI.toString()+')()</script><script src="/native.js"></script>'});
    if(pathname==='/native.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:run.replace("rankingBaseUrl:''","rankingBaseUrl:'https://comparison.v36.test'")});
    if(pathname.startsWith('/assets/')&&!pathname.includes('..'))return route.fulfill({path:path.join(game,pathname.slice(1))});
    return route.fulfill({status:404});
  });
  await Promise.all([original.goto('http://demo.v36.test/reference/V36_Demo.html'),native.goto('http://native.v36.test/')]);
  return {original,native,errors};
}

async function originalView(page,type,fixture,single=0,level=0){
  const data=oldProfile(fixture);
  // Both rank screenshots use all 12 daily fullscreen exposures. That leaves no prototype banner placeholder.
  if(type==='rank'){data.adDay=today;data.daily={exposures:12};}
  await page.evaluate(data=>localStorage.setItem('canal-battle-progressive-v21',JSON.stringify(data)),data);
  await page.reload();
  await page.evaluate(async ({type,single,level})=>{
    await imagesReady;
    switch(type){
      case 'shop':openShop(unlockedLevel,'home');break;
      case 'bag':showHomeBag();break;
      case 'prepare':beginPreparation(level||unlockedLevel);break;
      case 'levels':levelsModal();break;
      case 'rank':rankTab=single?'single':'progress';rankLevel=single||1;showRank('home');break;
    }
  },{type,single,level});
}

async function nativeView(page,type,fixture,single,rows){
  const data=oldProfile(fixture);
  await page.evaluate(({data,rows})=>{
    localStorage.setItem('canal-battle-v36-stage-one',JSON.stringify(data));
    localStorage.setItem('comparison-rank',JSON.stringify(rows||null));
  },{data,rows});
  await page.reload();
  await nativeSee(page,'home');
  await tap(page,type==='prepare'?'continue':type);
  if(type==='prepare'){await nativeSee(page,'shop');await tap(page,'shop-continue');}
  await nativeSee(page,type);
  if(type==='rank'){
    if(single){
      await tap(page,'rank-tab','single');
      await page.waitForFunction(()=>v36.state.rankTab==='single'&&!v36.state.rankLoading);
      await tap(page,'rank-level',single);
      await page.waitForFunction(level=>v36.state.rankLevel===level&&!v36.state.rankLoading,single);
    }
    if(rows)await page.waitForFunction(n=>v36.state.rankRows.length===n,rows.length);
  }
}
const nativeSee=(page,type)=>page.waitForFunction(type=>window.v36?.state.overlay===type,type);
const hit=(page,action,detail)=>page.evaluate(({action,detail})=>v36.ui.hits.find(h=>h.action===action&&
  (detail===undefined||h.detail===detail))?.b,{action,detail});
async function tap(page,action,detail){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const b=await hit(page,action,detail);
  assert.ok(b,'Missing '+action+' '+detail);
  await page.touchscreen.tap(b.x+b.w/2,b.y+b.h/2);
}
async function swipe(page,dy){
  const cdp=await page.context().newCDPSession(page);
  try{
    const b=await page.evaluate(()=>v36.ui.scrollBox);
    const x=b.x+b.w/2,y=b.y+b.h*(dy>0?.78:.22);
    const point={x,y};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-dy*i/5}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await cdp.detach();}
}

async function measure(page,type){
  return page.evaluate(selectors=>{
    const values={};
    for(const [name,selector] of Object.entries({panel:'.modal',title:'.modal-head h2',close:'#closeModal',...selectors})){
      const element=document.querySelector(selector);
      if(!element)continue;
      const {x,y,width,height}=element.getBoundingClientRect(),style=getComputedStyle(element);
      values[name]={rect:[x,y,width,height].map(v=>Math.round(v*10)/10),font:style.fontSize,
        line:style.lineHeight,text:element.innerText?.trim().slice(0,185),color:style.color,opacity:style.opacity};
    }
    return values;
  },selectors[type]);
}

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
  fs.mkdirSync(dest,{recursive:true});
  const cases=[
    {name:'01-shop-full',type:'shop',fixture:{count:5}},
    {name:'02-shop-poor',type:'shop',fixture:{count:5,bag:['rotate',null,null,null],gold:8}},
    {name:'03-bag-full',type:'bag',fixture:{count:5}},
    {name:'04-bag-empty',type:'bag',fixture:{count:5,bag:[null,null,null,null]}},
    {name:'05-prepare-fixed',type:'prepare',fixture:{count:5}},
    {name:'06-prepare-restricted',type:'prepare',fixture:{count:7,bag:['rotate','time',null,null]}},
    {name:'07-levels-locked',type:'levels',fixture:{count:3,bag:[null,null,null,null]}},
    {name:'08-rank-progress',type:'rank',fixture:{count:19}},
    {name:'09-rank-single',type:'rank',single:2,fixture:{count:19,best:{2:{score:870,stars:2,standard:{score:870,time:51,stars:2,revives:1}}}}},
    {name:'10-shop-buyable',type:'shop',fixture:{count:6,bag:['rotate','time',null,null],gold:40}},
    {name:'11-prepare-choice',type:'prepare',fixture:{count:8,bag:['rotate','time','bomb',null]}},
    {name:'12-prepare-short',type:'prepare',size:[320,568],fixture:{count:5,bag:['time','rotate',null,null]}},
    {name:'13-shop-short',type:'shop',size:[320,568],fixture:{count:5,bag:['time','rotate',null,null]}},
  ];
  try{
    const {original,native,errors}=await browserPages(browser);
    const audit={browser:browser.version(),states:[],checks:[]};
    const check=(label,actual,expected)=>{
      assert.deepEqual(actual,expected,label);audit.checks.push({label,actual});
    };
    for(const item of cases){
      const {type,fixture,single,level,name}=item;
      if(item.size){
        const [width,height]=item.size;
        await Promise.all([original.setViewportSize({width,height}),native.setViewportSize({width,height})]);
      }
      await originalView(original,type,fixture,single,level);
      const geometry=await measure(original,type);
      await original.screenshot({path:path.join(dest,name+'-V36.png')});
      const rows=type==='rank'?await original.evaluate(single=>{
        const best=P.best[rankLevel]?.standard;
        const demo=single?MOCK_RANK.filter(r=>r.clear>=rankLevel).map((r,i)=>({...r,score:r.score-(rankLevel-1)*20,
          time:r.time+(rankLevel-1)*9,revives:i===1?1:0})):[...MOCK_RANK];
        const me=single?(best?{...best,name:'我',me:true}:null):
          {name:'我',clear:P.rewards.length,stars:0,score:0,me:true};
        if(me)demo.push(me);
        return demo.sort(single?(a,b)=>b.score-a.score||a.time-b.time:(a,b)=>b.clear-a.clear||b.stars-a.stars||b.score-a.score);
      },single):undefined;
      await nativeView(native,type,fixture,single,rows);
      await native.screenshot({path:path.join(dest,name+'-Canvas.png')});
      const canvas=await native.evaluate(()=>({
        scrollBox:v36.ui.scrollBox,scrollLimit:v36.ui.scrollLimit,
        hits:v36.ui.hits.map(({action,detail,b})=>({action,detail,b})),
      }));
      const originalClose=geometry.close.rect;
      const actualClose=await hit(native,'close');
      assert.ok(Math.abs(actualClose.x-originalClose[0])<=1,
        'Close horizontal alignment '+name+' V36='+originalClose+' Canvas='+JSON.stringify(actualClose)+' panel='+JSON.stringify(geometry.panel.rect));
      audit.states.push({...item,geometry,canvas});
      if(name==='01-shop-full'){
        check('full bag and locked product do not create buy targets',!!await hit(native,'buy'),false);
        check('capacity six cannot expand',!!await hit(native,'expand'),false);
      }
      if(name==='02-shop-poor'){
        check('insufficient gold does not create buy target',!!await hit(native,'buy','time'),false);
        check('insufficient gold does not create expansion target',!!await hit(native,'expand'),false);
      }
      if(name==='05-prepare-fixed'||name==='06-prepare-restricted'){
        check(name+' fixed roles have no switch controls',!!await hit(native,'prep-role'),false);
        check(name+' starts with expected role',await native.evaluate(()=>v36.state.prepRole),name==='05-prepare-fixed'?0:1);
      }
      if(name==='07-levels-locked'){
        check('next stage enabled',!!await hit(native,'level-enter',3),true);
        check('first locked level has no press target',!!await hit(native,'level-enter',4),false);
        await swipe(native,250);
        assert.ok(await native.evaluate(()=>v36.state.modalScroll)>200);
      }
      if(name==='09-rank-single')check('20-level picker selects second level',await native.evaluate(()=>v36.state.rankLevel),2);
      if(name==='10-shop-buyable'){
        check('future item disabled while visible',!!await hit(native,'buy','cross'),false);
        await tap(native,'buy','bomb');
        check('available product updates wallet and inventory exactly once',await native.evaluate(()=>
          [v36.state.profile.gold,v36.state.profile.bag]),[22,['rotate','time','bomb',null]]);
      }
      if(name==='11-prepare-choice'){
        check('future role is still disabled when role selection is open',!!await hit(native,'prep-role',2),false);
        await tap(native,'prep-role',1);
        check('unlocked role selectable',await native.evaluate(()=>v36.state.prepRole),1);
      }
      if(item.size){
        const action=type==='shop'?'shop-continue':'prep-start', before=await hit(native,action);
        await swipe(native,200);check(name+' keeps bottom control pinned after scrolling',await hit(native,action),before);
        assert.ok(await native.evaluate(()=>v36.state.modalScroll)>60);
      }
    }
    await native.setViewportSize({width:390,height:844});
    await nativeView(native,'rank',{count:19},0);
    await native.screenshot({path:path.join(dest,'14-rank-local-Canvas.png')});
    check('default offline rank has no sample competitors',await native.evaluate(()=>v36.state.rankRows),[]);
    check('no uncaught page errors',errors,[]);
    fs.writeFileSync(path.join(dest,'界面实测.json'),JSON.stringify(audit,null,2));
    console.log('PASS',audit.states.length,'same-state pairs and',audit.checks.length,'interaction checks');
  }finally{await browser.close();}
}
module.exports={browserPages,originalView,measure,oldProfile,dest};
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
