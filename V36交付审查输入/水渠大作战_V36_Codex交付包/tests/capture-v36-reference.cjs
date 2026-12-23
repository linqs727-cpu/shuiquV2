// Run only against the supplied ORIGINAL HTML in a temporary browser context.
// No changes to original V36 bytes or your real player save. Fixture states are labelled.
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');
const root=path.resolve(__dirname,'..'), src=pathToFileURL(path.join(root,'reference','V36_Demo.html')).href;
const shotDir=path.join(root,'reference','screenshots'), recDir=path.join(root,'reference','recordings');
fs.mkdirSync(shotDir,{recursive:true});fs.mkdirSync(recDir,{recursive:true});
const shots=[],log=[],errors=[],frames=[];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',reducedMotion:'no-preference'});
 const p=await ctx.newPage();
 p.on('pageerror',e=>errors.push(String(e)));
 await p.goto(src);await p.waitForSelector('#homeContinue',{timeout:15000});await p.waitForTimeout(250);
 const cdp=await ctx.newCDPSession(p);let capture=false;
 cdp.on('Page.screencastFrame',async e=>{
  if(capture) frames.push({data:e.data,ts:e.metadata.timestamp});
  await cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>{});
 });
 await p.evaluate(()=>{
  window.__captureEvents=[];window.__t0=performance.now();
  for(const key of ['play','startWater','stopWater','villagers','sprout','stopChannel']){
   const f=SFX[key];SFX[key]=function(...args){window.__captureEvents.push({t:Math.round(performance.now()-window.__t0),event:key,args});return f.apply(this,args)};
  }
 });
 const measure=async()=>p.evaluate(()=>{
  const ids=['homeScreen','homeMap','homeHighlight','homeContinue','homeShop','homeBag','homeRank','homeLevels','homeSupply','gameScreen','roleButton','rolePic','roleName','roleJob','clock','skillButton','items','scene','map','grid','gameMapLabels','stageButton','restartButton','helpButton','speechCharacter','speechBubble','speech','currentSlot','hand0','hand1','hand2','hand3','discardButton','flowButton','repairPanel','overlay','modalContent','modalTitle','prepScroll'];
  const nodes={};
  for(const id of ids){
   const e=document.getElementById(id);if(!e)continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;
   const c=getComputedStyle(e),pick={};
   for(const k of ['display','fontFamily','fontSize','fontWeight','lineHeight','color','backgroundColor','borderTopColor','borderTopWidth','borderRadius','padding','gap','boxShadow','textShadow','imageRendering','position','zIndex','opacity','transform'])pick[k]=c[k];
   nodes[id]={rect:[r.x,r.y,r.width,r.height].map(x=>Math.round(x*100)/100),style:pick,...(e.tagName==='CANVAS'?{logicalCanvas:[e.width,e.height]}:{})};
  }
  for(const sel of ['.home-header','.village-stage','.village-hotspot','.hud','.hud-top','.itemrow','.dialogue','.dock','.hand','.actions','.modal','.role-card','.bag-cell','.shop-card','.result-body','.map-label','.repair-piece']){
   const e=document.querySelector(sel);if(!e)continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;const c=getComputedStyle(e);
   nodes[sel]={rect:[r.x,r.y,r.width,r.height].map(x=>Math.round(x*100)/100),style:{fontSize:c.fontSize,color:c.color,backgroundColor:c.backgroundColor,boxShadow:c.boxShadow,borderRadius:c.borderRadius,padding:c.padding,gap:c.gap,display:c.display}};
  }
  return {viewport:[innerWidth,innerHeight],devicePixelRatio,overlayType,homeActive,level:S.level?.id,role:S.role,queue:S.queue?.slice(0,4),base:S.base,remaining:Math.ceil(S.remaining||0),wrenchLesson:S.wrenchLesson?.phase,roleLesson:S.roleLesson?.phase,streak:S.streak,repair:S.repair?.left,result:S.result?{rate:S.result.rate,stars:S.result.stars,points:S.result.points,passed:S.result.passed}:null,geometry:{W,H,bx,by,tile,boardW},nodes};
 });
 const snap=async(name,desc,mode='真实操作')=>{await p.screenshot({path:path.join(shotDir,name+'.png'),animations:'allow'});const state=await measure();shots.push({file:'reference/screenshots/'+name+'.png',desc,mode,...state});console.log(name,desc)};
 const click=sel=>p.locator(sel).click({timeout:2500});
 const cell=k=>click('.cellbtn[data-k="'+k+'"]');
 const acceptLesson=async()=>{if(await p.locator('#v35LessonOK').isVisible()){await click('#v35LessonOK');await wait(100)}};
 const ev=async(name)=>await p.evaluate(n=>window.__captureEvents.push({t:Math.round(performance.now()-window.__t0),event:'marker',name:n}),name);
 const fixture=async(level,role=0,clearBefore=true,bag=['rotate','time','bomb','hammer','compass','cart'])=>{
  await p.evaluate(({level,role,clearBefore,bag})=>{
   P.gold=160;P.capacity=6;P.bag=bag;P.gifted=['rotate','time','bomb'];P.rewards=clearBefore?Array.from({length:level-1},(_,i)=>i+1):[];P.unlocked=unlockedLevel=Math.max(0,level-1);P.failStreak=0;P.checkpoint=null;P.introSeen=true;P.best={};P.daily={exposures:0,revive:0,supply:0,freeTime:0,freeCross:0};
   startLevel(level-1,role);
  },{level,role,clearBefore,bag});
  await p.waitForTimeout(100);
  if(await p.locator('#v35LessonOK').isVisible()){await snap('lesson_level_'+level+'_'+shots.length,'居中教学：第'+level+'关','测试进度夹具');await acceptLesson()}
 };
 const home=async()=>{await p.evaluate(()=>{setHomeScreen(true);showHome('home')});await p.waitForTimeout(120)};
 await snap('01_home_fresh','未通关村庄');
 await click('#homeContinue'); await snap('02_intro','村庄内阿石首次剧情');
 await click('#storyStart');await p.waitForTimeout(150);
 await snap('03_level01_center_lesson','第一关居中教学，计时暂停'); await acceptLesson(); await snap('03b_level01_guide','确认教学后的局部箭头'); await click('#helpButton');await snap('03c_v36_help','新版短帮助');await click('#helpOK');
 capture=true; await cdp.send('Page.startScreencast',{format:'jpeg',quality:85,maxWidth:390,maxHeight:844,everyNthFrame:1});
 await ev('level1 tutorial start');await wait(500);
 const route=await p.evaluate(()=>S.tutorialRoute.slice());console.log('route',route);
 await cell(route[0]);await wait(110);await snap('04_level01_undo_teaching','第一件放置 / 撤回教学');
 await acceptLesson();await wait(550);await cell(route[0]);await wait(110);await snap('05_level01_undo_flight','二次点击撤回飞回材料区');
 await wait(450);for(const k of route){await cell(k);await wait(155);if(await p.locator('#v35LessonOK').isVisible()){await snap('06a_flow_tutorial','首次放水居中教学');await acceptLesson()}}
 await wait(300);await snap('06_level01_completed_layout','第一关连通布局（测试路线，不作为玩家提示）');
 await ev('flow start');await click('#flowButton');await wait(600);await snap('07_level01_flow','水流按BFS深度推进');
 const harvest=await p.evaluate(()=>({at:S.flowVisual?.harvestAt,elapsed:S.flowVisual?.elapsed}));
 if(harvest.at)await wait(Math.max(0,harvest.at-harvest.elapsed+160));
 await snap('08_level01_harvest','全田丰收阶段');
 await p.waitForSelector('#retry',{timeout:7000});await wait(900);await snap('09_level01_success','首次通关、村民、真实结算');
 await ev('level1 end');await wait(700);capture=false;await cdp.send('Page.stopScreencast').catch(()=>{});
 // Capture only screenshots of later pages with explicit fixture progress.
 await fixture(3);await snap('10_level03_rock','第3关石块与阿石技能初始状态','测试进度夹具');
 const rock=await p.evaluate(()=>Object.keys(S.terrain).find(k=>S.terrain[k]==='rock'));
 if(rock){await click('#skillButton');await cell(rock);await wait(80);await snap('11_level03_explode','爆破成功粒子阶段','测试进度夹具 + 真实操作');await wait(700)}
 await fixture(5);await snap('12_level05_wrench','第5关扳手教学初始状态','测试进度夹具');
 try{for(let i=0;i<2;i++){const k=await p.evaluate(()=>wrenchLessonTarget());if(k)await cell(k);await wait(180)}await snap('13_level05_wrench_wrong','第5关朝向不匹配的教学状态','测试进度夹具 + 真实操作');await acceptLesson();const idx=await p.evaluate(()=>S.bag.indexOf('rotate'));if(idx>=0){await click('#bag_'+idx);const k=await p.evaluate(()=>wrenchLessonTarget());if(k)await cell(k);await wait(80);await snap('14_level05_wrench_rotate','扳手转向动效','测试进度夹具 + 真实操作')}}catch(e){log.push('wrench: '+e.message)}
 await fixture(6);await home();await snap('15_home_shop_unlocked','第5关结束后村庄商店和仓库','测试进度夹具');
 await p.locator('#homeShop').hover();await wait(220);await snap('16_home_shop_hover','杂货铺真实透明像素层高亮','测试进度夹具 + 真实悬停');
 await click('#homeShop');await snap('17_shop','商店（演示价、测试存档）','测试进度夹具 + 真实点击');
 await home();await click('#homeBag');await snap('18_bag','仓库背包','测试进度夹具 + 真实点击');
 await home();await p.evaluate(()=>beginPreparation(5));await snap('19_prepare06','第6关筹备、未来角色剪影','测试进度夹具');
 await fixture(8,1);await snap('20_level08_ten','第8关阿十技能','测试进度夹具');
 await fixture(10,2);await snap('21_level10_move_lesson','第10关阿实技能教学','测试进度夹具');
 try{await cell(await p.evaluate(()=>roleLessonTarget()));await click('#skillButton');await cell(await p.evaluate(()=>roleLessonTarget()));await cell(await p.evaluate(()=>roleLessonTarget()));await wait(100);await snap('22_level10_move_effect','阿实真实搬运水渠','测试进度夹具 + 真实操作')}catch(e){log.push('move '+e.message)}
 await fixture(12,3);await snap('23_level12_stash_lesson','第12关阿市技能教学','测试进度夹具');
 try{await click('#skillButton');await wait(120);await snap('24_level12_stashed','阿市囤积后的手牌','测试进度夹具 + 真实操作')}catch(e){log.push('stash '+e.message)}
 await fixture(14);await snap('25_level14_spring','第14关上下分区及泉眼，高清地标','测试进度夹具');
 await fixture(20);await snap('26_level20','第20关地图','测试进度夹具');
 await home();await click('#homeRank');await snap('27_rank','排行榜演示界面','测试进度夹具');
 await home();await click('#homeSettings');await snap('28_settings','设置页音频及减少动效开关','测试进度夹具');
 await home();await p.evaluate(()=>levelsModal());await snap('29_levels','已解锁关卡列表','测试进度夹具');
 await p.evaluate(()=>showLevelPreview(13,'levels'));await snap('30_level_preview','第14关地形预览及独立清晰文字','测试进度夹具');
 // Actual failure and revival use the normal original flow/ad modal callbacks.
 await fixture(6);const first=await p.evaluate(()=>solution(S.level,S.terrain).order[S.level.pre]);await cell(first);await wait(100);await click('#flowButton');await wait(220);await click('#flowButton');
 await p.waitForSelector('#reviveAd',{timeout:5000});await snap('31_revive_offer','第6关真实失败后应急救援','测试进度夹具 + 真实操作');
 await click('#reviveAd');await snap('32_mock_ad','原型广告模拟（并非真实微信广告）','测试进度夹具 + 真实操作');
 await click('#adComplete');await wait(150);await snap('33_repair','复活后维修、暂停倒计时','测试进度夹具 + 真实操作');
 try{await acceptLesson();await click('#repairFinish');await wait(200);await click('#restartButton');await snap('34_restart','局内重玩确认','测试进度夹具 + 真实操作')}catch(e){log.push('repair/restart '+e.message)}
 // Same page at alternate viewports (only browser reference; not actual devices).
 for(const [w,h] of [[320,568],[375,667],[430,932],[520,900]]){
   await p.setViewportSize({width:w,height:h});await fixture(14);await wait(180);await snap('viewport_'+w+'x'+h+'_level14','第14关适配 '+w+'×'+h,'测试进度夹具');
 }
 const trace=await p.evaluate(()=>window.__captureEvents);
 fs.writeFileSync(path.join(shotDir,'screenshots_manifest.json'),JSON.stringify({source:'原样 V36 HTML / Chromium / zh-CN',shots,errors,notes:log},null,2));
 fs.writeFileSync(path.join(recDir,'V36音效调用轨迹.json'),JSON.stringify({scope:'原型事件方法调用监测（非录音、含测试夹具）。t为从初始监测起毫秒。',events:trace},null,2));
 if(frames.length){
   const temp=path.join(recDir,'.frames');fs.mkdirSync(temp,{recursive:true});
   let list='';
   for(let i=0;i<frames.length;i++){const n=String(i).padStart(5,'0')+'.jpg';fs.writeFileSync(path.join(temp,n),Buffer.from(frames[i].data,'base64'));let d=i+1<frames.length?Math.max(.016,Math.min(3,frames[i+1].ts-frames[i].ts)):.6;list+='file '+n+'\nduration '+d+'\n';}
   list+='file '+String(frames.length-1).padStart(5,'0')+'.jpg\n';fs.writeFileSync(path.join(temp,'frames.txt'),list);
   const cp=require('child_process').spawnSync('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',path.join(temp,'frames.txt'),'-vf','fps=30,format=yuv420p','-c:v','libx264','-movflags','+faststart',path.join(recDir,'V36_第一关_真实操作动效参考_无声.mp4')],{encoding:'utf8'});
   if(cp.status!==0)console.log('video failed',cp.stderr);fs.rmSync(temp,{recursive:true,force:true});
 }
 await browser.close();console.log('DONE',shots.length,frames.length,errors,log);
})().catch(e=>{console.error(e);process.exit(1)});
