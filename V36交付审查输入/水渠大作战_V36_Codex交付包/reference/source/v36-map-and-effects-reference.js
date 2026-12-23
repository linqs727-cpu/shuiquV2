// Source excerpts, not a standalone executable. See full original HTML.
function layoutGeometry(level,height){
 const vertical=sourceEntries(level).some(s=>s.side==='N'||s.side==='S');
 const max=level.bonusRow!=null?168:180;
 tile=Math.floor(max/level.n);boardW=tile*level.n;
 bx=level.id===1?59:Math.floor((W-boardW)/2);
 H=Math.max(vertical?302:level.zones?300:264,height);by=Math.floor((H-boardW)/2)-(vertical?0:6);
}
function inside(r,c){return r>=0&&c>=0&&r<S.level.n&&c<S.level.n}
function role(){return ROLES[S.role]}
function say(t){
 const r=role(),speech=$('speech'),bubble=$('speechBubble');
 let message=String(t||'');
 // The portrait nameplate already identifies the speaker; keep tutorial words intact.
 if(r&&message.startsWith(r.name+'：'))message=message.slice(r.name.length+1);
 if(speech.textContent===message)return;
 speech.textContent=message;
 bubble.classList.remove('talk-pop');
 if(!reducedFX()){void bubble.offsetWidth;bubble.classList.add('talk-pop')}
}
function rng(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}}
function getLayout(){
 let desired=264;
 if(typeof window!=='undefined'&&window.innerWidth<=520){let w=$('scene').clientWidth||window.innerWidth;let other=document.querySelector('.hud').offsetHeight+document.querySelector('.dialogue').offsetHeight+document.querySelector('.dock').offsetHeight;desired=Math.max(264,Math.min(450,Math.floor((window.innerHeight-other)*W/w)))}
 layoutGeometry(S.level,desired);
 $('map').height=H;baseCanvas.height=H;ctx.imageSmoothingEnabled=false;
 }
function solution(level,terrain){
 const visited=new Set(),nodes=new Map(),order=[];
 function valid(r,c){return r>=0&&c>=0&&r<level.n&&c<level.n&&!blockedTerrain(terrain[key(r,c)])}
 function visit(r,c,fromBit){const k=key(r,c);if(!valid(r,c)||visited.has(k))return;visited.add(k);nodes.set(k,fromBit);order.push(k);
  for(const d of (level.walkOrder||'ESWN').split('').map(name=>DIRS.find(x=>x.name===name))){let nr=r+d.dr,nc=c+d.dc,nk=key(nr,nc);if(!valid(nr,nc)||visited.has(nk))continue;nodes.set(k,nodes.get(k)|d.bit);visit(nr,nc,d.opp)}
 }
 if(level.breadth){
   const q=[];function add(r,c,bit){const k=key(r,c);if(!valid(r,c)||visited.has(k))return false;visited.add(k);nodes.set(k,bit);order.push(k);q.push([r,c]);return true}
   for(const src of sourceEntries(level))add(src.row,src.col,sourceBit(src.side));
   for(let i=0;i<q.length;i++){const [r,c]=q[i],k=key(r,c);for(const d of DIRS)if(add(r+d.dr,c+d.dc,d.opp))nodes.set(k,nodes.get(k)|d.bit)}
   const branch=order.find(k=>[7,11,13,14].includes(nodes.get(k)));if(branch)nodes.set(branch,15);
  }else for(const src of sourceEntries(level))visit(src.row,src.col,sourceBit(src.side));
 for(const [k,t] of Object.entries(terrain))if(t==='spring'){let [r,c]=pos(k);for(const d of DIRS)visit(r+d.dr,c+d.dc,d.opp)}
 if(level.bonusRow!=null){const k=key(level.bonusRow,level.n-1);if(nodes.has(k))nodes.set(k,nodes.get(k)|2)}
 for(const k of order){let m=nodes.get(k);if((m&(m-1))===0){let [r,c]=pos(k),choices=DIRS.filter(d=>!(m&d.bit));let d=choices.find(d=>r+d.dr<0||c+d.dc<0||r+d.dr>=level.n||c+d.dc>=level.n)||choices[0];nodes.set(k,m|d.bit)}}
 const rockExtras=[];for(const [k,t] of Object.entries(terrain)){if(t!=='rock')continue;const [r,c]=pos(k);
   for(const d of DIRS){const nk=key(r+d.dr,c+d.dc);if(!nodes.has(nk))continue;nodes.set(nk,nodes.get(nk)|d.opp);const second=DIRS.find(x=>x.bit!==d.bit);rockExtras.push({k,mask:d.bit|second.bit});break;}
  }
  return {nodes,order,rockExtras}
 }
function loadEconomy(){
 const fresh={mapRevision:MAP_REVISION,legacyBest:null,gold:0,capacity:4,bag:[null,null,null,null],rewards:[],gifted:[],unlocked:0,lastIndex:0,lastRole:0,testFunded:false,checkpoint:null,adDay:'',daily:{exposures:0,revive:0,supply:0,freeTime:0,freeCross:0},lastFullscreen:0,lastInterstitial:0,gamesSinceInterstitial:0,failStreak:0,best:{},reduceMotion:false,soundEnabled:true,effectsEnabled:true,villagersEnabled:true,ambienceEnabled:true,musicEnabled:true,introSeen:false};
 try{
  if(typeof localStorage==='undefined')return fresh;
  const x=JSON.parse(localStorage.getItem(ECON_KEY)||'null');if(!x)return fresh;
  const cap=[4,5,6].includes(x.capacity)?x.capacity:4,unlocked=Math.max(0,Math.min(LEVELS.length-1,Math.floor(Number(x.unlocked)||0)));
  return {...fresh,gold:Math.max(0,Math.floor(Number(x.gold)||0)),capacity:cap,bag:Array.from({length:cap},(_,i)=>getItem(x.bag?.[i])?x.bag[i]:null),rewards:Array.isArray(x.rewards)?[...new Set(x.rewards.filter(id=>LEVELS.some(l=>l.id===id)))]:[],gifted:Array.isArray(x.gifted)?x.gifted.filter(g=>['rotate','time','bomb'].includes(g)):[],unlocked,lastIndex:Math.min(unlocked,Math.max(0,Math.floor(Number(x.lastIndex)||0))),lastRole:ROLES[x.lastRole]?x.lastRole:0,testFunded:!!x.testFunded,checkpoint:x.mapRevision===MAP_REVISION||x.checkpoint?.index===0?x.checkpoint||null:null,adDay:x.adDay||'',daily:{...fresh.daily,...(x.daily||{})},lastFullscreen:Number(x.lastFullscreen)||0,lastInterstitial:Number(x.lastInterstitial)||0,gamesSinceInterstitial:Number(x.gamesSinceInterstitial)||0,failStreak:Math.max(0,Number(x.failStreak)||0),best:x.best&&typeof x.best==='object'?(x.mapRevision===MAP_REVISION?x.best:(x.best[1]?{1:x.best[1]}:{})):{},legacyBest:x.mapRevision===MAP_REVISION?x.legacyBest||null:x.best||null,reduceMotion:!!x.reduceMotion,soundEnabled:x.soundEnabled!==false,effectsEnabled:x.effectsEnabled!==false,villagersEnabled:(x.villagersEnabled??x.voicesEnabled)!==false,ambienceEnabled:x.ambienceEnabled!==false,musicEnabled:x.musicEnabled!==false,introSeen:!!x.introSeen||unlocked>0};
 }catch(e){return fresh}
}
function saveEconomy(){try{if(typeof localStorage!=='undefined')localStorage.setItem(ECON_KEY,JSON.stringify(P))}catch(e){}}
function bagCount(bag=P.bag){return bag.filter(Boolean).length}
function freeSlot(bag=P.bag){return bag.indexOf(null)}
function isUnlocked(id){return ITEM_UNLOCK[id]<=unlockedLevel+1}
function pendingGifts(){return ['rotate','time','bomb'].filter(id=>isUnlocked(id)&&!P.gifted.includes(id))}
function claimGifts(){
 const got=[];
 for(const id of pendingGifts()){const i=freeSlot();if(i<0)break;P.bag[i]=id;P.gifted.push(id);got.push(getItem(id).name)}
 if(got.length){saveEconomy();SFX.play('gift')}return got;
}
// Level 5: the first two cells after the prelaid source follow the actual
// solution. Replace only the second mask with its inverse quarter-turn.
function prepareWrenchLesson(level,sol,first){
 if(level.id!==5||P.rewards.includes(5)||!P.bag.includes('rotate'))return null;
 const firstKey=sol.order[level.pre],target=sol.order[level.pre+1],expected=sol.nodes.get(target);
 if(!firstKey||!target||first[0]!==10||expected!==10||first[1]!==expected)return null;
 const wrong=5;
 if(rotateMask(wrong)!==expected)return null;
 first[1]=wrong;
 return {phase:'first',firstKey,target,wrong,expected};
}
function wrenchLessonActive(){return S.level?.id===5&&!!S.wrenchLesson&&S.wrenchLesson.phase!=='done'&&!S.ended&&!S.flowing}
function wrenchLessonTarget(){if(!wrenchLessonActive())return null;return S.wrenchLesson.phase==='first'?S.wrenchLesson.firstKey:S.wrenchLesson.target}
function wrenchLessonPrompt(){
 if(!wrenchLessonActive())return '';
 const phase=S.wrenchLesson.phase;
 if(phase==='first')return '阿石：送你一把扳手！先将横渠铺到黄色高亮的田格。';
 if(phase==='wrong')return '阿石：下一格需要横渠，可手里是竖渠。先把它铺到高亮田格，试试怎么修！';
 if(S.mode?.id!=='rotate')return '阿石：竖渠朝上下，和左边接不上。点击高亮的扳手，就能改变它的方向。';
 if(S.moveFrom!==S.wrenchLesson.target)return '阿石：扳手已选中！点击橙色标记的竖渠，预览顺时针旋转 90°。';
 return '阿石：横渠的接口对齐啦！再点同一格确认转向，消耗这把扳手。';
}
function rejectWrenchLesson(){SFX.play('invalid');say(wrenchLessonPrompt())}
// The two debut lessons reuse the real skill handlers and the actual solvable queue.
// After the lesson, the board and remaining queue are exactly the original solution prefix/suffix.
function prepareRoleLesson(level,sol,first){
 if(P.rewards.includes(level.id))return null;
 const a=sol.order[level.pre],b=sol.order[level.pre+1];
 if(!a||!b||!first[0]||!first[1])return null;
 if(level.id===10){
  const [ar,ac]=pos(a);
  const pre=sol.order.slice(0,level.pre).map(pos);
  const candidates=sol.order.slice(level.pre+1).filter(k=>{
   const [r,c]=pos(k);return pre.every(([pr,pc])=>Math.abs(r-pr)+Math.abs(c-pc)>1);
  });
  const wrong=candidates.find(k=>{const [r,c]=pos(k);return Math.abs(r-ar)+Math.abs(c-ac)===1})||candidates[0];
  return wrong?{id:'real',phase:'place',wrong,target:a,mask:first[0]}:null;
 }
 if(level.id===12&&first[0]!==first[1]){
  const [needed,later]=first;
  // A later pipe arrives too early. Stash it, place the needed one, then retrieve it.
  first[0]=later;first[1]=needed;
  return {id:'market',phase:'stash',firstKey:a,secondKey:b,needed,later};
 }
 return null;
}
function roleLessonActive(){return !!S.roleLesson&&S.roleLesson.phase!=='done'&&!S.ended&&!S.flowing}
function roleLessonPlacing(){return roleLessonActive()&&['place','place-first','place-second'].includes(S.roleLesson.phase)}
function roleLessonSkillAllowed(){
 if(!roleLessonActive())return true;
 const l=S.roleLesson;return l.id==='real'?l.phase==='move':['stash','retrieve'].includes(l.phase);
}
function roleLessonTarget(){
 if(!roleLessonActive())return null;
 const l=S.roleLesson;
 if(l.id==='real')return l.phase==='place'||!S.moveFrom?l.wrong:l.target;
 return l.phase==='place-first'?l.firstKey:l.phase==='place-second'?l.secondKey:null;
}
function roleLessonPrompt(){
 if(!roleLessonActive())return '';
 const l=S.roleLesson;
 if(l.id==='real'){
  if(l.phase==='place')return '阿实：先把手里的'+NAMES[l.mask]+'铺到黄色标记格，咱们试试搬水渠。';
  if(!S.mode)return '这段渠放偏了，接不到水源。点亮上方的「改道」技能，咱们来搬它！';
  if(!S.moveFrom)return '点橙色标记的水渠，选中要搬动的这一件。';
  return '再点绿色标记的缺口，把水渠搬过去。方向不变，不会消耗新材料。';
 }
 if(l.phase==='stash')return '阿市：眼下需要'+NAMES[l.needed]+'，手里却是'+NAMES[l.later]+'。点「囤积」，先把它暂存起来！';
 if(l.phase==='place-first')return '收好啦！现在是'+NAMES[l.needed]+'，把它铺到黄色标记的格子。';
 if(l.phase==='retrieve')return '前面的水渠铺好了！点上方「取回」，把刚才暂存的材料放回当前位。';
 return '取回成功！把'+NAMES[l.later]+'铺到黄色标记格，让水渠继续接下去。';
}
function rejectRoleLesson(){SFX.play('invalid');say(roleLessonPrompt())}
function startLevel(index=0,roleIndex=0,restoring=false){
 SFX.stopWater();SFX.stopChannel('villager');SFX.stopChannel('ambience');clearFeedback();setHomeScreen(false);if(!restoring)SFX.play('start');roleIndex=validRole(LEVELS[index],roleIndex);
 if(!restoring)claimGifts();
 prep=null;shopCtx=null;
 flowToken++;cancelAnimationFrame(animationID);const level=LEVELS[index],assisted=index>=5&&P.failStreak>=3,terrain=levelTerrain(level,assisted);
 const sol=solution(level,terrain),pipes={};
 for(const k of sol.order.slice(0,level.pre))pipes[k]={mask:sol.nodes.get(k),source:'pre'};
 const first=sol.order.slice(level.pre).map(k=>sol.nodes.get(k)),wrenchLesson=prepareWrenchLesson(level,sol,first),roleLesson=prepareRoleLesson(level,sol,first);
 first.push(...sol.rockExtras.map(x=>x.mask));let pool=levelMasks(level),random=rng(1703+index);for(let i=0;i<120;i++)first.push(pool[Math.floor(random()*pool.length)]);
 let land=landCount(level,terrain),base=Math.round(55+land*2+(index===0?15:index===1?10:0));
 S={v35Teach:!restoring,index,role:roleIndex,level,terrain,pipes,queue:first,wrenchLesson,roleLesson,assisted,revives:0,reviveAdded:0,repair:null,awaitingRevive:false,started:false,ended:false,flowing:false,remaining:base,base,elapsed:0,discards:2,discardUsed:0,itemCross:0,bag:[...P.bag],used:{},hint:null,tutorialRoute:index===0?sol.order.slice(level.pre):[],tutorialStep:index===0?0:2,undoHintShown:false,penalty:0,skillUsed:false,stash:null,stashCycle:false,mode:null,moveFrom:null,last:null,result:null,wet:new Set(),lastTick:performance.now()};
 P.lastIndex=index;P.lastRole=roleIndex;if(!restoring){P.checkpoint=null;saveEconomy()}
 renderRepairDock();closeModal();$('skillButton').hidden=!skillOpen(S.level);document.querySelector('.itemrow').hidden=!bagOpen(S.level);$('gameScreen').classList.toggle('no-skill',!skillOpen(S.level));$('speechName').textContent=role().name;$('speechCharacter').dataset.role=role().id;$('speechPic').src=ASSET_DATA['role_'+role().id];say(roleLessonActive()?roleLessonPrompt():wrenchLessonActive()?wrenchLessonPrompt():index===4?'阿石：这片 U 形田可以自由铺渠；携带扳手时，可旋转任意自铺管件。':index===0?'阿石：点闪烁的空田格，练习放置和撤回。先学会基础直管和弯管。':(S.assisted?'辅助关卡：石块减少，挑战词条放宽。':S.level.tip||role().enter)+' 点选空格开始铺渠。');getLayout();buildGrid();buildBase();update();draw();
  SFX.syncAmbience();
}
function restoreProgress(){
 const cp=P.checkpoint;
 saveEconomy();startLevel(P.lastIndex,P.lastRole,true);
 if(cp&&cp.index===S.index&&cp.result&&cp.pipes&&cp.terrain){
  S.pipes=cp.pipes;S.terrain=cp.terrain;S.elapsed=cp.elapsed||0;S.remaining=cp.remaining||0;S.ended=true;S.started=true;S.tutorialStep=2;S.wet=new Set(cp.wet||[]);S.result=cp.result;S.revives=cp.revives||0;S.reviveAdded=cp.reviveAdded||0;S.assisted=!!cp.assisted;S.base=cp.base||S.base;S.bag=[...P.bag];S.queue=Array.isArray(cp.queue)&&cp.queue.length?cp.queue:S.queue;S.last=null;
  buildGrid();buildBase();update();draw();say(S.result.passed?'本关已通关，继续补给和筹备。':'可补给后重试，本关消耗的道具已恢复。');
 }else if(cp){P.checkpoint=null;saveEconomy()}
 setHomeScreen(true);showHome('restore');
}
function imgFit(c,k,x,y,w,h){let im=img[k];if(!im||!im.complete||!im.naturalWidth)return;let scale=Math.min(w/im.naturalWidth,h/im.naturalHeight),iw=Math.round(im.naturalWidth*scale),ih=Math.round(im.naturalHeight*scale);c.drawImage(im,Math.round(x+(w-iw)/2),Math.round(y+(h-ih)/2),iw,ih)}
function fill(c,color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h)}
function pixelPlant(c,x,y,color='#66823e'){fill(c,'#435a35',x,y+2,1,3);fill(c,color,x-2,y,2,2);fill(c,color,x+1,y-1,2,2);fill(c,'#9bb255',x,y-2,1,3)}
function rock(c,x,y,s){const p=(a,b)=>[x+Math.round(a*s),y+Math.round(b*s)];function poly(points,color){c.fillStyle=color;c.beginPath();points.forEach(([a,b],i)=>{let [px,py]=p(a,b);i?c.lineTo(px,py):c.moveTo(px,py)});c.closePath();c.fill()}poly([[.11,.69],[.14,.27],[.36,.12],[.72,.12],[.92,.36],[.86,.78],[.56,.91],[.25,.83]],'#4b4d43');poly([[.2,.6],[.22,.29],[.39,.18],[.67,.18],[.81,.36],[.72,.59],[.45,.7]],'#a39d87');poly([[.2,.6],[.45,.7],[.72,.59],[.81,.36],[.82,.73],[.55,.81],[.28,.75]],'#777669');poly([[.22,.29],[.39,.18],[.67,.18],[.55,.33],[.29,.42]],'#c1b8a0');fill(c,'#93977b',x+Math.floor(s*.48),y+Math.floor(s*.43),Math.max(1,Math.floor(s*.10)),2)}
function buildBase(){if(S.level.shape){buildSpatialBase();return}
 const c=baseCanvas.getContext('2d');c.imageSmoothingEnabled=false;let rand=rng(56+S.index*23);
 fill(c,'#79984d',0,0,W,H);
 const grass=['#73904a','#809f54','#688b44','#91ab5a','#62823d'];
 for(let i=0;i<5200;i++){let x=Math.floor(rand()*W),y=Math.floor(rand()*H);fill(c,grass[Math.floor(rand()*grass.length)],x,y,1+Math.floor(rand()*3),1+Math.floor(rand()*2))}
 // irregular pale footpath behind the plot
 for(let y=0;y<H;y++){let left=19+Math.round(5*Math.sin(y/25));fill(c,'#8a844d',left-2,y,16,1);fill(c,'#bea36e',left,y,12,1);fill(c,'#cbb781',left+2,y,8,1)}
 for(let x=0;x<W;x++){let y=H-25+Math.round(4*Math.sin(x/31));fill(c,'#988654',x,y-1,1,13);fill(c,'#c6aa77',x,y+1,1,9);fill(c,'#e0c48e',x,y+3,1,4)}
 for(let i=0;i<130;i++){let x=Math.floor(rand()*W),y=H-22+Math.round(4*Math.sin(x/31)+rand()*6);fill(c,i%2?'#ad9668':'#d5bc8a',x,y,1,1)}
 // border forest and cottage accents from supplied sprites
 for(const [x,y,s] of [[-13,-10,54],[24,-8,48],[66,-18,43],[203,-14,57],[235,13,35],[-18,H-65,47],[232,H-40,45],[2,H-31,34]]){fill(c,'#5c763e',x+6,y+s-9,s-12,5);imgFit(c,'tree',x,y,s,s)}
 imgFit(c,'house',113,-7,46,44);
 if(H>300){
  imgFit(c,'tree',3,by-58,46,46);imgFit(c,'tree',210,by-55,43,43);
  // small kitchen garden above the main plot
  fill(c,'#6a593a',90,by-38,81,25);fill(c,'#a78652',92,by-36,77,21);
  for(let j=0;j<3;j++){fill(c,'#7d5d39',94,by-34+j*6,73,4);for(let xx=97;xx<165;xx+=7)pixelPlant(c,xx,by-32+j*6,'#8fb05b')}
  // orchard and stone trail below the playing field
  let ly=by+boardW+21;
  imgFit(c,'tree',58,ly,38,38);imgFit(c,'tree',98,ly+8,32,32);imgFit(c,'tree',205,ly,35,35);
  for(let xx=140;xx<196;xx+=8)rock(c,xx,ly+16+Math.floor(Math.sin(xx)*3),6);
 }
 for(let i=0;i<90;i++){let x=Math.floor(rand()*W),y=Math.floor(rand()*H);if(x>bx-7&&x<bx+boardW+7&&y>by-7&&y<by+boardW+7)continue;if(i%4===0)pixelPlant(c,x,y);else if(i%7===0){fill(c,'#eee2a1',x,y,2,2);fill(c,'#deac55',x+1,y+1,1,1)}}
 // frame: posts and old timber
 fill(c,'#4c5836',bx-5,by-5,boardW+10,boardW+10);fill(c,'#89603b',bx-3,by-3,boardW+6,boardW+6);fill(c,'#b98c52',bx-2,by-2,boardW+4,boardW+4);
 // small bottom fence along cultivated field
 for(let x=bx-4;x<=bx+boardW+4;x+=12){fill(c,'#5c432e',x,by+boardW+5,3,10);fill(c,'#b3834e',x,by+boardW+4,2,8)}
 fill(c,'#795533',bx-4,by+boardW+7,boardW+9,2);fill(c,'#a87742',bx-4,by+boardW+6,boardW+9,1);
 // outside reservoir: permanent water source, no grid cell consumed
 const sy=by+S.level.sourceRow*tile+tile/2;fill(c,'#4e5437',2,sy-17,54,36);imgFit(c,'pool',3,sy-20,46,40);
 fill(c,'#603f2e',43,sy-5,bx-43,10);fill(c,'#c79959',43,sy-4,bx-43,8);fill(c,'#285970',43,sy-2,bx-43,4);fill(c,'#72c9d5',43,sy-1,bx-43,2);
 if(S.level.bonusRow!=null){
  const ry=by+S.level.bonusRow*tile+tile/2,edge=bx+boardW;
  fill(c,'#785439',edge,ry-5,W-edge-2,10);fill(c,'#c79959',edge,ry-3,W-edge-2,6);fill(c,'#62533b',edge,ry-1,W-edge-2,2);
  fill(c,'#536944',W-30,ry-18,28,30);imgFit(c,'pool',W-30,ry-18,28,28);
 }
 // bottom decorative raised terrain and well away from grid
 imgFit(c,'spring',60,H-26,22,22);imgFit(c,'high',178,H-26,22,20);imgFit(c,'dry',202,H-20,13,13);rock(c,42,H-34,13);
}
// Original pixel-art locations assembled from shared sprites and terrain-aware art.
const BIOME_PALETTES={
 garden:{ground:'#8ca456',grass:['#8ca456','#9bb05f','#759248','#a8b86c'],path:'#cbb07b',soil:'#c39862',rim:'#855934'},
 courtyard:{ground:'#91a864',grass:['#91a864','#839b58','#9fb46b','#78934c'],path:'#c9b88a',soil:'#cfa572',rim:'#8b633d'},
 gorge:{ground:'#9b9b75',grass:['#969a75','#8c916b','#adb18a','#76865f'],path:'#c6b08b',soil:'#bf9b70',rim:'#816147'},
 forest:{ground:'#698849',grass:['#698849','#75964f','#577841','#8fa95b'],path:'#ae966e',soil:'#bc965e',rim:'#604c32'},
 drought:{ground:'#c2ab6a',grass:['#bda46a','#cdb873','#aa965b','#dcc486'],path:'#d5b882',soil:'#cc9b5e',rim:'#975b32'},
 creek:{ground:'#85a870',grass:['#85a870','#759863','#9cb877','#638c60'],path:'#c4b484',soil:'#bea56b',rim:'#80643f'},
 terrace:{ground:'#879466',grass:['#879466','#9ca17a','#74835b','#a6a786'],path:'#b8ac86',soil:'#b88d62',rim:'#76583f'},
 lake:{ground:'#82a663',grass:['#82a663','#91b274','#73965d','#9cb77a'],path:'#d1ba87',soil:'#c7a476',rim:'#82613d'},
 harvest:{ground:'#a5a05a',grass:['#a5a05a','#b4ae65','#93964f','#c5b96d'],path:'#d3b88a',soil:'#cb9d61',rim:'#895d35'}
};
function spatialPalette(){return BIOME_PALETTES[S.level.biome]||BIOME_PALETTES.garden}
function pixelWater(c,x,y,w,h,seed){
 const r=rng(seed);fill(c,'#537e73',x,y,w,h);fill(c,'#568f91',x+2,y+2,w-4,h-4);
 fill(c,'#6ca9a8',x+3,y+3,w-6,h-6);
 for(let i=0;i<Math.floor(w*h/45);i++){let a=x+2+Math.floor(r()*Math.max(1,w-5)),b=y+2+Math.floor(r()*Math.max(1,h-5));fill(c,i%3?'#78b2ae':'#95c9ba',a,b,Math.min(w-2-a+x,2+Math.floor(r()*5)),1)}
}
function pixelLine(c,x1,y1,x2,y2,col,width){
 if(x1===x2)fill(c,col,Math.round(x1-width/2),Math.round(Math.min(y1,y2)),width,Math.max(1,Math.round(Math.abs(y2-y1))));
 else fill(c,col,Math.round(Math.min(x1,x2)),Math.round(y1-width/2),Math.max(1,Math.round(Math.abs(x2-x1))),width)
}
function sourceGeometry(l,src){
 const cx=bx+src.col*tile+tile/2,cy=by+src.row*tile+tile/2;
 const edgeX=src.side==='W'?cx-tile/2:src.side==='E'?cx+tile/2:cx,edgeY=src.side==='N'?cy-tile/2:src.side==='S'?cy+tile/2:cy;
 const dx=src.side==='W'?-1:src.side==='E'?1:0,dy=src.side==='N'?-1:src.side==='S'?1:0;
 const margin=dx<0?edgeX:dx>0?W-edgeX:dy<0?edgeY-23:H-edgeY;
 const size=Math.max(18,Math.min(38,margin-9)),dist=size/2+5;
 return {edgeX,edgeY,x:edgeX+dx*dist,y:edgeY+dy*dist,size,dx,dy};
}
// Crisp HTML signs use percentages derived from the pixel scene geometry. They are
// independent of canvas filtering, animation frames, CSS scaling and device DPR.
function mapLabelSpecs(level){
 const entries=[];
 function add(text,kind,x,y){entries.push({text,kind,x,y})}
 function pool(src,reward=false){
  const {x,y,size,dy}=sourceGeometry(level,src);
  // Vertical pools get a side label, clear of the stage controls and bottom edge.
  const lx=dy?x+(x<W/2+25?1:-1)*(size/2+16):x;
  const ly=dy?y:Math.min(H-11,y+size/2+9);
  add(reward?'奖池':'水源',reward?'reward':'source',lx,ly);
 }
 if(level.shape){
  for(const src of sourceEntries(level))pool(src);
  if(level.bonusRow!=null)pool({side:'E',row:level.bonusRow,col:level.n-1},true);
 }else{
  add('水源','source',16,by+level.sourceRow*tile+tile/2+23);
  if(level.bonusRow!=null)add('奖池','reward',W-15,by+level.bonusRow*tile+tile/2+23);
 }
 for(const z of level.zones||[]){
  const [r0,c0,r1,c1]=z.rect;
  add(z.name,'zone',bx+(c0+c1+1)*tile/2,by+r0*tile-11);
 }
 return entries;
}
function renderMapLabels(layer,level){
 if(!layer)return;
 layer.innerHTML=mapLabelSpecs(level).map(o=>'<span class="map-label map-label-'+o.kind+'" style="--sign-x:'+(o.x/W*100).toFixed(4)+'%;--sign-y:'+(o.y/H*100).toFixed(4)+'%">'+o.text+'</span>').join('');
}
function paintOutsidePool(c,src,reward=false,wet=false){
 const g=sourceGeometry(S.level,src),{edgeX,edgeY,x,y,size,dx,dy}=g;
 const a=x-dx*size*.28,b=y-dy*size*.28;
 pixelLine(c,a,b,edgeX,edgeY,'#644e35',8);pixelLine(c,a,b,edgeX,edgeY,'#c29b65',6);pixelLine(c,a,b,edgeX,edgeY,wet||!reward?'#57a9bb':'#89754e',3);
 if(wet||!reward)pixelLine(c,a,b,edgeX,edgeY,'#93d8db',1);
 fill(c,'#4b6145',Math.round(x-size/2),Math.round(y-size/2+2),size,size);
 imgFit(c,'pool',x-size/2,y-size/2,size,size);

}
function drawFieldContours(c){
 const n=S.level.n,p=spatialPalette();
 function actual(r,c){return r>=0&&c>=0&&r<n&&c<n&&S.terrain[key(r,c)]!=='void'}
 for(let r=0;r<n;r++)for(let col=0;col<n;col++){if(!actual(r,col))continue;const x=bx+col*tile,y=by+r*tile;
  fill(c,p.rim,x-2,y-2,tile+4,tile+4);
 }
 // Soil is drawn separately; these warm edge lines are visible only around the irregular footprint.
 for(let r=0;r<n;r++)for(let col=0;col<n;col++){if(!actual(r,col))continue;const x=bx+col*tile,y=by+r*tile;
  if(!actual(r-1,col))fill(c,'#dfbc7d',x,y-2,tile,1);
  if(!actual(r,col-1))fill(c,'#d7ad6c',x-2,y,1,tile);
  if(!actual(r+1,col))fill(c,'#5c5036',x,y+tile+1,tile,1);
  if(!actual(r,col+1))fill(c,'#65553b',x+tile+1,y,1,tile);
 }
}
function groveTree(c,x,y,s,autumn=false){
 // Original small painterly pixel foliage; shaded stepped clusters and trunks.
 const colors=autumn?['#80623c','#ad8240','#c6a44e','#dbb45b','#edd17c']:['#365a38','#527a42','#6a8f49','#82a456','#a0b86a'];
 const z=Math.max(1,Math.floor(s/13));
 fill(c,'#4e583a',x+2*z,y+11*z,9*z,3*z);
 fill(c,'#735037',x+6*z,y+7*z,2*z,7*z);fill(c,'#a77b4f',x+6*z,y+8*z,z,5*z);
 for(const [a,b,w,h,q] of [[4,0,5,2,0],[2,2,9,2,0],[0,4,13,5,0],[2,8,10,3,0],[3,1,6,3,2],[1,3,7,5,2],[7,3,5,6,1],[2,7,8,2,1],[4,2,4,2,3],[2,4,4,2,3],[7,4,3,2,3],[4,3,2,1,4],[2,6,2,1,4],[8,5,2,1,4]])fill(c,colors[q],x+a*z,y+b*z,w*z,h*z);
}
function fenceRail(c,x,y,len){
 for(let i=0;i<len;i+=11){fill(c,'#795b3b',x+i,y-7,3,11);fill(c,'#b28c52',x+i,y-7,2,8)}
 fill(c,'#795a39',x,y-5,len,2);fill(c,'#bc965b',x,y-5,len,1);fill(c,'#936e42',x,y,len,2);
}
function gardenPatch(c,x,y,w,h,flower=false){
 fill(c,'#83703f',x-2,y-2,w+4,h+4);fill(c,'#aa854f',x,y,w,h);
 for(let ry=3;ry<h;ry+=6){fill(c,'#765c38',x+1,y+ry,w-2,1);for(let xx=4;xx<w-2;xx+=7){pixelPlant(c,x+xx,y+ry-1,flower?'#d7bd6e':'#83a75a');if(flower)fill(c,xx%2?'#eec67e':'#e7a777',x+xx,y+ry-3,2,2)}}
}
function cliffFace(c,x,y,w,h){
 // Low stepped sandstone ledges, not additional playable terrain.
 fill(c,'#6e6e5b',x+3,y+3,w-3,h-2);fill(c,'#8e8e75',x,y+5,w-3,h-10);fill(c,'#b2ae8d',x+2,y,w-5,7);
 fill(c,'#bdb798',x+5,y-1,w-11,4);
 for(let j=6;j<h-4;j+=7){fill(c,'#777662',x+2,y+j,w-5,2);fill(c,'#a09f85',x+4,y+j-1,w-10,1)}
 fill(c,'#5d674c',x+5,y+h-2,w-10,3);
}
function sceneDecor(c,bio,p){
 if(bio==='garden'){
  gardenPatch(c,8,91,39,29,true);gardenPatch(c,W-48,85,35,25,false);
  fenceRail(c,62,94,100);fenceRail(c,80,H-40,109);
  for(const [x,y,s] of [[23,H-74,20],[13,5,21],[W-32,H-75,26],[W-33,7,21]])groveTree(c,x,y,s)
 }
 if(bio==='courtyard'){
  const x=bx+boardW*.55,y=by+boardW*.33;gardenPatch(c,x+8,y+12,boardW*.29,20,true);
  for(let a=0;a<32;a+=5){fill(c,'#bca781',x+a,y+2,4,3);fill(c,'#998768',x+a,y+4,4,1)}
  fenceRail(c,W-79,H-44,63);groveTree(c,6,10,26);
 }
 if(bio==='gorge'){
  // Jagged escarpments of unequal lengths, plus a worn passage between fields.
  for(const [x,y,w,h] of [[0,36,32,34],[7,75,24,27],[0,H-75,31,40],[W-33,42,31,34],[W-26,89,24,38],[W-29,H-65,28,39]])cliffFace(c,x,y,w,h);
  const xx=bx+3*tile;fill(c,'#797a66',xx+3,by+tile,tile-6,2*tile);fill(c,'#797a66',xx+3,by+4*tile,tile-6,2*tile);
 }
 if(bio==='forest'){
  for(const [x,y,s] of [[0,70,31],[12,H-94,33],[W-41,54,40],[W-35,H-100,32],[bx+4,by+12,27],[bx+boardW-34,by+2,31]])groveTree(c,x,y,s)
  for(let i=0;i<16;i++){const x=5+(i*29)%(W-10),y=H-30+(i*11)%21;pixelPlant(c,x,y,i%2?'#a0b562':'#d2bc75')}
 }
 if(bio==='drought'){
  // Dry creek bed and small scrub plants distinguish the hot, exposed terrain.
  for(let x=0;x<W;x++){let y=31+Math.round(7*Math.sin(x/22));fill(c,'#a98b5b',x,y-2,1,12);fill(c,'#dec18a',x,y,1,8);if(x%5===0)fill(c,'#9f845b',x,y+3,3,1)}
  for(const [x,y] of [[12,76],[W-22,74],[6,H-70],[W-35,H-48],[90,H-37],[145,H-25]]){rock(c,x,y,12);pixelPlant(c,x+12,y+5,'#b7a268')}
  cliffFace(c,11,H-39,51,23);cliffFace(c,W-61,H-35,50,23)
 }
 if(bio==='creek'&&!S.level.horizontalRiver){
  const x=bx+3*tile;
  // Footbridge sits well outside the farm; visually reads as a landscape bridge, not a pipe route.
  const y=Math.min(H-23,by+boardW+12);fill(c,'#654d34',x-12,y,tile+24,15);
  for(let j=0;j<tile+22;j+=4)fill(c,j%8?'#b8945e':'#c9a873',x-11+j,y+2,3,11);
  fenceRail(c,x-12,y,tile+24);fenceRail(c,x-12,y+15,tile+24);
  for(let j=0;j<8;j++){let yy=17+j*33;fill(c,'#547c55',x-7,yy,2,7);fill(c,'#a0b87a',x+tile+5,yy+3,3,6)}
  groveTree(c,2,H-51,28);groveTree(c,W-28,42,26);
 }
 if(bio==='terrace'){
  for(const [x,y,w,h] of [[1,38,30,27],[4,93,25,25],[0,H-62,31,27],[W-32,58,30,28],[W-30,H-68,28,28]])cliffFace(c,x,y,w,h);
  fenceRail(c,bx,H-26,Math.floor(boardW*.6));imgFit(c,'tree',W-40,H-50,34,38)
 }
 if(bio==='lake'){
  const x=bx+2*tile,y=by+2*tile,w=4*tile;
  for(let j=0;j<7;j++){let yy=y+6+j*(w-12)/7;fill(c,'#507761',x+1,yy,3,5);fill(c,'#9db57b',x+w-4,yy+3,3,5)}
  for(const [a,b] of [[x+11,y+13],[x+w-19,y+17],[x+9,y+w-15],[x+w-15,y+w-18]]){fill(c,'#8ba85e',a,b,7,3);fill(c,'#607e54',a+2,b+2,6,2);fill(c,'#eccf91',a+2,b,2,1)}
  groveTree(c,7,41,28);groveTree(c,W-30,H-48,27);
  gardenPatch(c,51,H-32,48,15,true)
 }
 if(bio==='harvest'){
  for(const [x,y,s] of [[11,72,21],[W-40,31,31],[1,H-82,34],[W-65,H-62,25],[67,H-31,25],[132,5,22]])groveTree(c,x,y,s,true);
  fenceRail(c,58,H-18,99);
  gardenPatch(c,8,H-34,40,18,true);
 }
}

function buildSpatialBase(){
 const c=baseCanvas.getContext('2d'),p=spatialPalette(),n=S.level.n,bio=S.level.biome,r=rng(73+S.index*241);c.imageSmoothingEnabled=false;
 fill(c,p.ground,0,0,W,H);
 for(let i=0;i<4200;i++){let x=Math.floor(r()*W),y=Math.floor(r()*H);fill(c,p.grass[Math.floor(r()*p.grass.length)],x,y,1+Math.floor(r()*3),1+Math.floor(r()*2))}
 // Different paths and landmark compositions, rather than one universal background.
 if(['garden','courtyard','harvest'].includes(bio)){
  const pathY=bio==='garden'?Math.round(H*.72):H-27;
  for(let x=0;x<W;x++){const y=pathY+Math.round(4*Math.sin(x/23));fill(c,'#9d925e',x,y-2,1,13);fill(c,p.path,x,y,1,10);fill(c,'#e1c89a',x,y+1,1,2)}
  if(bio==='garden'){
   imgFit(c,'house',21,34,58,54);
   for(let j=0;j<3;j++){let x=105+j*43;imgFit(c,'tree',x,35,34,38)}
   for(let j=0;j<4;j++){let x=35+j*49;imgFit(c,'tree',x,H-57,34,38)}
  }else if(bio==='courtyard'){
   imgFit(c,'house',bx+boardW*.50,by+boardW*.03,boardW*.43,boardW*.43);
   imgFit(c,'tree',W-41,H-55,40,42);imgFit(c,'tree',1,H-58,39,41);
  }else{
   imgFit(c,'house',6,25,47,45);imgFit(c,'house',W-53,H-58,48,44);
   imgFit(c,'tree',W-37,28,34,39);imgFit(c,'tree',12,H-62,41,44);
  }
 }
 if(bio==='gorge'||bio==='terrace'){
  for(let j=0;j<6;j++){let y=30+j*(H-45)/6;rock(c,4+Math.floor(r()*12),y,23+Math.floor(r()*12));rock(c,W-32-Math.floor(r()*8),y+9,24+Math.floor(r()*9))}
  if(bio==='terrace')for(let y=32;y<H-20;y+=19){imgFit(c,'high',1,y,29,20);imgFit(c,'high',W-29,y+8,29,20)}
 }
 if(bio==='forest'){
  // Tall trees wrap the three separate clearings without occupying actual cells.
  for(const [x,y,s] of [[-11,18,63],[30,23,45],[W-58,12,64],[W-38,H-67,53],[-15,H-65,62],[28,H-35,40],[W-100,H-40,43]])imgFit(c,'tree',x,y,s,s);
 }
 if(bio==='drought'){
  for(let i=0;i<30;i++){let x=Math.floor(r()*W),y=Math.floor(r()*H);if(i%3===0)rock(c,x,y,8+Math.floor(r()*8));else imgFit(c,'dry',x,y,8+Math.floor(r()*10),9)}
 }
 if(bio==='creek'){
  // Orthographic continuous river through the central nonfarm column.
  const x=bx+3*tile;if(S.level.horizontalRiver)pixelWater(c,0,by+2*tile,W,2*tile,1603);else pixelWater(c,x-2,0,tile+4,H,1603);
  for(let y=20;y<H;y+=13){fill(c,'#607b59',x-4,y,3,5);fill(c,'#b3b985',x+tile+1,y+5,2,4)}
  imgFit(c,'tree',2,26,34,39);imgFit(c,'tree',W-35,H-45,32,34);
 }
 if(bio==='lake'){
  const x=bx+2*tile,y=by+2*tile;pixelWater(c,x-1,y-1,4*tile+2,4*tile+2,822);
  for(let j=0;j<9;j++){const a=x+4+Math.floor(r()*(4*tile-8)),b=y+4+Math.floor(r()*(4*tile-8));fill(c,'#457e6e',a,b,4,2);fill(c,'#8eaf6d',a+2,b-1,4,2)}
  imgFit(c,'tree',2,H-53,43,45);imgFit(c,'tree',W-44,28,39,42);
 }
 // Void squares are decorative only, and never painted as farm tiles.
 for(let rr=0;rr<n;rr++)for(let cc=0;cc<n;cc++){
  if(S.terrain[key(rr,cc)]!=='void')continue;const x=bx+cc*tile,y=by+rr*tile;
  if(bio==='gorge'&&cc===3){rock(c,x+2,y+3,tile-4);continue}
  if(bio==='forest'&&((rr+cc)%2===0)){imgFit(c,'tree',x-2,y-3,tile+4,tile+5);continue}
  if(bio==='harvest'&&rr<3&&cc>=6){pixelWater(c,x,y,tile,tile,94+rr*13+cc);continue}
  if(bio==='drought'&&(rr+cc)%3===0){imgFit(c,'dry',x+4,y+4,tile-8,tile-8)}
 }
 for(let i=0;i<65;i++){const x=Math.floor(r()*W),y=Math.floor(r()*H);if(x>bx-4&&x<bx+boardW+4&&y>by-4&&y<by+boardW+4)continue; if(bio==='drought'){if(i%4===0)rock(c,x,y,5)}else if(i%3===0)pixelPlant(c,x,y,i%2?'#648545':'#e5c772')}
 sceneDecor(c,bio,p);
 v35SceneDecoration(c,bio,p);
 drawFieldContours(c);
 for(const source of sourceEntries(S.level))paintOutsidePool(c,source);
 if(S.level.bonusRow!=null)paintOutsidePool(c,{side:'E',row:S.level.bonusRow,col:n-1},true,false)
}

function drawPipe(c,mask,x,y,s,wet=false,phase=0,pre=false){
 const cx=x+Math.floor(s/2),cy=y+Math.floor(s/2),outer=Math.max(7,Math.floor(s*.42)),inner=Math.max(3,Math.floor(s*.23)),o=Math.floor(outer/2),i=Math.floor(inner/2);
 function piece(w,color){let h=Math.floor(w/2);fill(c,color,cx-h,cy-h,w,w);if(mask&1)fill(c,color,cx-h,y,w,cy-y+1);if(mask&2)fill(c,color,cx,cy-h,x+s-cx,w);if(mask&4)fill(c,color,cx-h,cy,w,y+s-cy);if(mask&8)fill(c,color,x,cy-h,cx-x+1,w)}
 piece(outer+2,'#513d2b');piece(outer,'#966136');piece(outer-3,'#d4aa70');piece(inner+2,'#72502e');piece(inner,wet?'#369ab2':'#55442e');
 if(wet){piece(Math.max(1,inner-2),'#79d5e0');let t=phase%Math.max(1,Math.floor(s/2));if(mask&1)fill(c,'#c6f2e5',cx,Math.max(y,cy-i-t),1,3);if(mask&2)fill(c,'#d2f8ef',Math.min(x+s-3,cx+t),cy,3,1);if(mask&4)fill(c,'#c6f2e5',cx,Math.min(y+s-3,cy+t),1,3);if(mask&8)fill(c,'#d2f8ef',Math.max(x,cx-t),cy,3,1)}
 if(pre){fill(c,'#403c2b',x+s-6,y+2,4,4);fill(c,'#dad4ab',x+s-5,y+3,2,2)}
}
// Matched-port feedback is intentionally local. It does not call simulate() or
// reveal whether a disconnected group can actually receive water.
let feedbackRAF=0,placementFX=[],toolFX=[],toolAnimations=new Set(),queueFlights=new Set(),handAnimations=new Map();
function reducedFX(){return !!P.reduceMotion||!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches}
function stopHandMotion(){
 for(const a of handAnimations.values())a.cancel();handAnimations.clear();
 for(const a of queueFlights)a.cancel();queueFlights.clear();
}
function clearFeedback(){
 cancelAnimationFrame(feedbackRAF);feedbackRAF=0;placementFX=[];toolFX=[];stopToolMotion();stopHandMotion();
 if(S.level){S.streak=0;S.flowVisual=null}
}
function resetStreak(){S.streak=0}
function matchedPorts(k,mask){
 const [r,c]=pos(k),hits=[];
 for(const d of DIRS){
  if(!(mask&d.bit))continue;
  const nr=r+d.dr,nc=c+d.dc,nk=key(nr,nc);
  const neighbor=inside(nr,nc)&&(S.terrain[nk]==='spring'||(!blockedTerrain(S.terrain[nk])&&!!(S.pipes[nk]?.mask&d.opp)));
  const source=sourceEntries(S.level).some(src=>src.row===r&&src.col===c&&src.side===d.name);
  const bonus=d.name==='E'&&S.level.bonusRow===r&&c===S.level.n-1;
  if(neighbor||source||bonus)hits.push(d);
 }
 return hits;
}
function placementFeedback(k,mask,streakEligible=true){
 const hits=matchedPorts(k,mask);
 if(streakEligible)S.streak=hits.length?(S.streak||0)+1:0;
 const milestone=streakEligible&&S.streak===5;
 if(streakEligible&&hits.length)SFX.play('connect',{count:hits.length,streak:S.streak,milestone});
 else if(streakEligible)SFX.play('place');
 if(reducedFX())return;
 placementFX.push({k,mask,hits,milestone,start:performance.now(),life:milestone?530:315});
 placementFX=placementFX.slice(-10);
 scheduleFeedbackFrame();
}
function scheduleFeedbackFrame(){
 if(feedbackRAF)return;
 function frame(now){
  feedbackRAF=0;
  if(S.flowing||S.ended||homeActive){placementFX=[];toolFX=[];return}
  placementFX=placementFX.filter(e=>now-e.start<e.life&&S.pipes[e.k]?.mask===e.mask);
  toolFX=toolFX.filter(e=>now-e.start<e.life);
  draw();
  if(placementFX.length||toolFX.length)feedbackRAF=requestAnimationFrame(frame);
 }
 feedbackRAF=requestAnimationFrame(frame);
}
function sparkle(c,x,y,size,color){
 x=Math.round(x);y=Math.round(y);size=Math.round(size);
 fill(c,color,x-size,y,2*size+1,1);fill(c,color,x,y-size,1,2*size+1);
 if(size>2)fill(c,'#fff5cd',x,y,1,1);
}
function drawPlacementFeedback(now){
 if(S.flowing||S.ended||S.repair||reducedFX())return;
 for(const e of placementFX){
  if(S.pipes[e.k]?.mask!==e.mask)continue;
  const f=Math.max(0,Math.min(1,(now-e.start)/e.life));if(f>=1)continue;
  const [r,c]=pos(e.k),cx=bx+c*tile+tile/2,cy=by+r*tile+tile/2;
  ctx.save();ctx.globalAlpha=1-f;
  // A little dust/settle pop, followed by flashes exactly at the matched joints.
  const rise=Math.round(3+f*4),color=e.milestone?'#ffe09a':'#bcebd7';
  for(const d of e.hits){
   let x=cx+d.dc*tile/2,y=cy+d.dr*tile/2;
   const edge=Math.max(2,Math.floor(tile*.12));
   fill(ctx,e.milestone?'#ddac47':'#64c7a8',Math.round(x-edge),Math.round(y-edge),edge*2,edge*2);
   sparkle(ctx,x,y,Math.max(2,edge+1),color);
   sparkle(ctx,x-d.dr*rise,y+d.dc*rise,1,'#f8efc9');
   if(e.hits.length>1||e.milestone)sparkle(ctx,x+d.dr*rise,y-d.dc*rise,2,color);
  }
  if(!e.hits.length&&f<.65){fill(ctx,'#e5c08a',cx-5,cy-6-f*3,2,2);fill(ctx,'#e5c08a',cx+5,cy+5+f*3,2,2)}
  if(e.milestone){
   for(let i=0;i<6;i++){const a=i*Math.PI/3;const dist=tile*(.27+f*.34);sparkle(ctx,cx+Math.cos(a)*dist,cy+Math.sin(a)*dist,2,i%2?'#fff2ae':'#e3b44c')}
  }
  ctx.restore();
 }
}
function animateQueue(kind,removedMask=null){
 stopHandMotion();if(reducedFX())return;
 const hands=Array.from({length:4},(_,i)=>$('hand'+i));
 if(!hands.every(c=>typeof c.animate==='function'))return;
 const boxes=hands.map(c=>c.getBoundingClientRect());
 for(let i=0;i<4;i++){
  if(!S.queue[i])continue;
  const from=kind==='advance'||kind==='discard'?i+1:kind==='return'?i-1:-1;
  const d=from>=0&&from<4?(boxes[from].left+boxes[from].width/2)-(boxes[i].left+boxes[i].width/2):kind==='return'?-15:15;
  const offset=kind==='shuffle'?0:d,scale=i===0?1.04:1;
  const a=hands[i].animate([{transform:'translateX('+offset+'px) scale(.84)',opacity:from>=0&&from<4?.82:0},{transform:'translateX(0) scale('+scale+')',opacity:1,offset:.8},{transform:'translateX(0) scale(1)',opacity:1}],{duration:175+i*13,easing:'cubic-bezier(.2,.75,.3,1)',fill:'none'});
  handAnimations.set(i,a);a.onfinish=a.oncancel=()=>{if(handAnimations.get(i)===a)handAnimations.delete(i)};
 }
 if(kind==='discard'&&removedMask){
  const g=document.createElement('canvas'),box=boxes[0];g.width=g.height=40;g.className='queue-flight';thumb(g,removedMask);
  Object.assign(g.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px'});
  document.body.append(g);
  const a=g.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:'translate(-8px,18px) rotate(-16deg) scale(.5)',opacity:0}],{duration:190,easing:'ease-in',fill:'none'});
  queueFlights.add(a);a.onfinish=a.oncancel=()=>{queueFlights.delete(a);g.remove()};
 }
}
// v26: success-only effects, independent of scoring/terrain/queue state.
function trackToolAnimation(a,node){
 const record={a,node};toolAnimations.add(record);
 const cleanup=()=>{toolAnimations.delete(record);node?.remove()};
 a.onfinish=cleanup;a.oncancel=cleanup;return a;
}
function stopToolMotion(){
 for(const x of [...toolAnimations]){try{x.a.cancel()}catch(e){}x.node?.remove()}
 toolAnimations.clear();
}
function cellElement(k){return Array.from($('grid').children).find(b=>b.dataset.k===k)}
function effectBox(el){
 if(!el?.getBoundingClientRect)return null;
 const r=el.getBoundingClientRect();return r.width>0&&r.height>0?r:null;
}
function flyToolGraphic(from,to,mask,art,life=330){
 if(reducedFX())return;
 const a=effectBox(from),b=effectBox(to);if(!a||!b)return;
 const node=document.createElement(mask?'canvas':'img');
 if(typeof node.animate!=='function')return;
 node.className='tool-flight-v26';node.setAttribute('aria-hidden','true');
 if(mask){node.width=node.height=40;thumb(node,mask)}
 else{if(!ASSET_DATA[art])return;node.src=ASSET_DATA[art];node.alt=''}
 const size=Math.max(22,Math.min(52,a.width,a.height)),sx=a.left+a.width/2,sy=a.top+a.height/2,dx=b.left+b.width/2-sx,dy=b.top+b.height/2-sy;
 Object.assign(node.style,{left:(sx-size/2)+'px',top:(sy-size/2)+'px',width:size+'px',height:size+'px'});
 document.body.append(node);
 const anim=node.animate([
  {transform:'translate(0,0) scale(.92)',opacity:.96},
  {transform:'translate('+dx*.48+'px,'+(dy*.48-16)+'px) scale(1.12)',opacity:1,offset:.45},
  {transform:'translate('+dx+'px,'+dy+'px) scale(.52)',opacity:0}
 ],{duration:life,easing:'cubic-bezier(.2,.7,.26,1)',fill:'none'});
 trackToolAnimation(anim,node);
}
function haloTool(el,color='#f4d584',life=520){
 const r=effectBox(el);if(!r||reducedFX())return;const node=document.createElement('div');
 if(typeof node.animate!=='function')return;
 node.className='tool-halo-v26';node.setAttribute('aria-hidden','true');
 Object.assign(node.style,{left:(r.left+1)+'px',top:(r.top+1)+'px',width:Math.max(1,r.width-2)+'px',height:Math.max(1,r.height-2)+'px',borderColor:color});
 document.body.append(node);
 trackToolAnimation(node.animate([{transform:'scale(.94)',opacity:0},{transform:'scale(1.02)',opacity:.95,offset:.22},{transform:'scale(1.12)',opacity:0}],{duration:life,fill:'none',easing:'ease-out'}),node);
}
function floatToolTime(){
 const r=effectBox($('clock'));if(!r||reducedFX())return;const e=document.createElement('span');
 if(typeof e.animate!=='function')return;e.className='tool-float-v26';e.textContent='+15秒';e.setAttribute('aria-hidden','true');
 Object.assign(e.style,{top:(r.bottom-13)+'px',left:r.left+'px',width:r.width+'px'});
 document.body.append(e);
 trackToolAnimation(e.animate([{transform:'translateY(9px) scale(.78)',opacity:0},{transform:'translateY(0) scale(1.08)',opacity:1,offset:.19},{transform:'translateY(-8px) scale(1)',opacity:1,offset:.66},{transform:'translateY(-20px) scale(.95)',opacity:0}],{duration:850,easing:'ease-out',fill:'none'}),e);
}
function scatterOldMaterials(masks){
 if(reducedFX())return;
 masks.forEach((mask,i)=>{
  const r=effectBox($('hand'+i));if(!mask||!r)return;
  const e=document.createElement('canvas');if(typeof e.animate!=='function')return;
  e.width=e.height=40;thumb(e,mask);e.className='tool-flight-v26';e.setAttribute('aria-hidden','true');
  Object.assign(e.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});document.body.append(e);
  const dx=(i-1.5)*11;
  trackToolAnimation(e.animate([{transform:'translate(0,0) scale(1)',opacity:.95},{transform:'translate('+dx+'px,-17px) rotate('+((i-1.5)*18)+'deg) scale(.78)',opacity:.75,offset:.48},{transform:'translate('+(dx*1.8)+'px,-28px) scale(.25)',opacity:0}],{duration:310+i*26,easing:'ease-out',fill:'none'}),e);
 });
}
function toolFeedback(id,detail={}){
 // Only call after the original action has succeeded. Reduced motion keeps sound.
 SFX.play(ITEM_CUE[id]||'select',detail);
 if(reducedFX())return;
 const bag=detail.slot==null?$('skillButton'):$('bag_'+detail.slot),hand=$('currentSlot');
 if(id==='time'){flyToolGraphic(bag,$('clock'),null,'time',350);haloTool($('clock'),'#c9f1ad',700);floatToolTime();return}
 if(id==='cross'){flyToolGraphic(bag,hand,15,null,340);haloTool(hand,'#ffe29c');return}
 if(id==='cart'){scatterOldMaterials(detail.oldMasks||[]);for(let i=0;i<4;i++)haloTool($('hand'+i),'#e5c580',460);return}
 if(id==='stashIn'){flyToolGraphic(hand,$('skillButton'),detail.mask,null,380);haloTool($('skillButton'),'#eac98b');return}
 if(id==='stashOut'){flyToolGraphic($('skillButton'),hand,detail.mask,null,380);haloTool(hand,'#f7d993');return}
 if(id==='hammer'){flyToolGraphic(cellElement(detail.k),hand,detail.mask,null,380);haloTool(hand,'#f1dfa0',510)}
 if(id==='compass')haloTool(bag,'#a0e2d7',350);
 if(!detail.k)return;
 const type=id==='shi'?'bomb':id,life={bomb:680,rotate:400,hammer:435,compass:760,ten:440,real:420,repair:400}[type]||380;
 const e={...detail,type,start:performance.now(),life,seed:((detail.k.split(',').reduce((n,v)=>n*13+Number(v),17))*1879+type.length*157)>>>0};
 toolFX.push(e);toolFX=toolFX.slice(-10);scheduleFeedbackFrame();
}
function cellCenter(k){const [r,c]=pos(k);return {x:bx+c*tile+tile/2,y:by+r*tile+tile/2}}
function pixelDot(c,x,y,size,color){size=Math.max(1,Math.round(size));fill(c,color,Math.round(x-size/2),Math.round(y-size/2),size,size)}
function pixelRing(c,x,y,r,color,alpha=1,segments=16,offset=0){
 c.save();c.globalAlpha=alpha;
 for(let i=0;i<segments;i++){const a=i*Math.PI*2/segments+offset;pixelDot(c,x+Math.cos(a)*r,y+Math.sin(a)*r,2,color)}
 c.restore();
}
function blastEffect(e,f,x,y){
 const rand=rng(e.seed),s=tile,stone=e.terrain==='rock',bits=stone?['#d4c7a7','#a19d87','#716f60']:['#e5b477','#b68248','#765037'];
 ctx.save();
 // Hot pixel burst, then coarse dust and flying debris; no board-wide flash/shake.
 if(f<.43){
  const a=f/.43,rad=tile*(.19+.39*Math.sin(Math.min(1,a)*Math.PI*.8)),pp=Math.max(2,Math.round(s*.08));
  ctx.globalAlpha=Math.max(0,1-a*.8);
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
   const q=Math.abs(i)+Math.abs(j),rr=Math.hypot(i,j);
   if(rr>4.2||q>6)continue;const r=rand();
   if(q>3&&r<.28)continue;
   pixelDot(ctx,x+i*rad/4,y+j*rad/4,pp+(q<3?1:0),q<2?'#fff5c6':q<4?'#ffd06f':r>.4?'#ee934d':'#c66d3d');
  }
 }
 const q=Math.min(1,f*1.8);pixelRing(ctx,x,y,tile*(.22+q*.6),'#ffd68a',Math.max(0,(1-q)*.85),20);
 for(let i=0;i<19;i++){
  const angle=rand()*Math.PI*2,d=rand(),g=rand(),h=rand();
  const fly=Math.min(1,f*1.45),r=tile*(.16+(.34+.48*d)*fly),px=x+Math.cos(angle)*r,py=y+Math.sin(angle)*r-tile*.3*Math.sin(fly*Math.PI)+tile*.26*f*f;
  ctx.globalAlpha=Math.min(1,Math.max(0,(1-f)*1.4));pixelDot(ctx,px,py,1+Math.floor(g*3),bits[Math.floor(h*bits.length)]);
 }
 if(f>.25){
  const a=(f-.25)/.75;for(let i=0;i<7;i++){
   const z=rand(),w=rand(),dir=rand()-.5;ctx.globalAlpha=(1-a)*.45;
   pixelDot(ctx,x+dir*tile*(.9+a),y-z*tile*.22-a*tile*.4,Math.max(2,tile*(.09+.07*w+.10*a)),i%2?'#c3b292':'#8d8b73');
  }
 }
 ctx.restore();
}
function activeRotation(k,p,now){
 if(!toolFX.length||S.flowing||S.ended||S.repair||reducedFX())return null;
 return [...toolFX].reverse().find(e=>e.type==='rotate'&&e.k===k&&e.pipe===p&&p.mask===e.mask&&now-e.start<e.life*.69)||null;
}
function drawRotatingPipe(c,e,x,y,s,now){
 const frac=Math.min(1,Math.max(0,(now-e.start)/(e.life*.69))),a=(Math.round(frac*8)/8)*Math.PI/2;
 c.save();c.beginPath();c.rect(x,y,s,s);c.clip();c.translate(x+s/2,y+s/2);c.rotate(a);drawPipe(c,e.oldMask,-s/2,-s/2,s,false,0,false);c.restore();
}
function drawToolEffects(now){
 if(S.flowing||S.ended||homeActive||reducedFX())return;
 for(const e of toolFX){
  if(S.repair&&e.type!=='repair')continue;
  const f=Math.max(0,Math.min(1,(now-e.start)/e.life));if(f>=1)continue;
  const {x,y}=cellCenter(e.k);
  if(e.type==='bomb'){blastEffect(e,f,x,y);continue}
  if(e.type==='compass'){
   if(S.hint!==e.k)continue;
   for(let j=0;j<2;j++){const q=(f+j*.45)%1;pixelRing(ctx,x,y,tile*(.1+q*.58),'#94eadd',(1-q)*.9,24,q*.7)}
   ctx.save();ctx.globalAlpha=(1-f)*.95;sparkle(ctx,x,y-tile*.34,3,'#e5fff0');ctx.restore();continue
  }
  if(e.type==='real'){
   const a=cellCenter(e.from),q=Math.min(1,f/.86),xx=a.x+(x-a.x)*q,yy=a.y+(y-a.y)*q-tile*.38*Math.sin(q*Math.PI);
   ctx.save();ctx.globalAlpha=(1-q)*.75;pixelRing(ctx,a.x,a.y,tile*(.24+q*.24),'#d1bb86',.8,12);
   const size=Math.max(8,Math.round(tile*.75));
   if(q<1)drawPipe(ctx,e.mask,Math.round(xx-size/2),Math.round(yy-size/2),size,false);
   ctx.restore();pixelRing(ctx,x,y,tile*(.22+f*.28),'#c6e7b2',Math.sin(f*Math.PI),16);
  }
  if(e.type==='rotate'){
   // Stepped brass rotation arc, tip, and spark when it clicks into place.
   ctx.save();ctx.globalAlpha=Math.sin(Math.min(1,f*1.4)*Math.PI/2)*(1-f);
   const rad=tile*.43,turn=f*Math.PI*1.55;
   for(let i=0;i<11;i++){const a=-2.2+i*.18+turn;pixelDot(ctx,x+Math.cos(a)*rad,y+Math.sin(a)*rad,2,'#fbd78b')}
   const a=-2.2+10*.18+turn,ax=x+Math.cos(a)*rad,ay=y+Math.sin(a)*rad;
   pixelDot(ctx,ax,ay,4,'#fff0b5');ctx.restore();
  }
  if(e.type==='hammer'){
   // A quick strike flash followed by little wood-chip flecks.
   if(f<.40){ctx.save();ctx.globalAlpha=1-f*2;imgFit(ctx,'hammer',x-tile*.25,y-tile*.65,tile*.50,tile*.50);ctx.restore()}
   pixelRing(ctx,x,y,tile*(.18+f*.44),'#f7d796',(1-f)*.8,12);
  }
  if(e.type==='ten'){
   ctx.save();ctx.globalAlpha=(1-f)*.8;
   const r=tile*(.18+f*.44);
   for(const d of DIRS){pixelDot(ctx,x+d.dc*r,y+d.dr*r,4,'#ffe59e');sparkle(ctx,x+d.dc*(r+4),y+d.dr*(r+4),2,'#fff0c4')}
   ctx.restore();
  }
  if(e.type==='repair')pixelRing(ctx,x,y,tile*(.18+f*.42),'#a5e5bd',(1-f)*.85,16);
  if(['real','rotate','hammer','ten','repair'].includes(e.type)){
   ctx.save();ctx.globalAlpha=(1-f)*.75;
   for(let i=0;i<4;i++){const a=(i+.5)*Math.PI/2,r=tile*(.23+f*.3);sparkle(ctx,x+Math.cos(a)*r,y+Math.sin(a)*r,1+(i%2),'#f7e7ad')}
   ctx.restore();
  }
 }
}
function wetAge(k){
 if(!S.flowing||!S.flowVisual)return S.wet.has(k)?Infinity:-1;
 const v=S.flowVisual;return v.elapsed-v.lead-S.result.sim.depth[k]*v.step;
}
function mixHex(a,b,t){
 t=Math.max(0,Math.min(1,t));let x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16);
 const vals=[16,8,0].map(i=>Math.round(((x>>i)&255)*(1-t)+((y>>i)&255)*t));
 return '#'+vals.map(v=>v.toString(16).padStart(2,'0')).join('');
}
function drawCrop(c,x,y,stage,golden=false){
 if(stage<.2)return;
 if(stage<.55){pixelPlant(c,x,y,'#a4c96a');return}
 const h=stage<.8?3:5,stem=golden?'#a59448':'#4c7740',leaf=golden?'#e1b456':'#83ac4b';
 fill(c,stem,x,y-h,1,h+2);fill(c,leaf,x-2,y-h+1,2,2);fill(c,leaf,x+1,y-h+2,2,2);
 fill(c,golden?'#ffe0a0':'#b6d57b',x,y-h-1,2,2);
 if(golden&&stage>=.85){fill(c,'#e8b950',x-1,y-h+1,3,2);fill(c,'#f6d17d',x,y-h,2,2)}
}
function drawWaterPipe(c,mask,x,y,s,age,phase,pre,k){
 // Grow the bright water line from the actual upstream edge, before filling
 // the centre and outward arms. The dry pipe remains visible beneath it.
 const v=S.flowVisual;
 if(!S.flowing||!v||age>=v.fill){drawPipe(c,mask,x,y,s,true,phase,pre);return}
 drawPipe(c,mask,x,y,s,false,phase,pre);
 const f=Math.max(0,age/v.fill),half=Math.ceil(s/2),cx=x+Math.floor(s/2),cy=y+Math.floor(s/2),inflow=v.incoming[k]||0;
 c.save();c.beginPath();
 if(f<.5&&inflow){
  const d=Math.max(1,Math.ceil(half*f*2));
  if(inflow&1)c.rect(x,y,s,d);if(inflow&2)c.rect(x+s-d,y,d,s);if(inflow&4)c.rect(x,y+s-d,s,d);if(inflow&8)c.rect(x,y,d,s);
 }else{
  const d=Math.max(1,Math.ceil(half*Math.min(1,inflow?(f-.5)*2:f)));
  c.rect(cx-d,cy-d,2*d+1,2*d+1);
  if(inflow&1)c.rect(x,y,s,half+1);if(inflow&2)c.rect(cx,y,half+1,s);if(inflow&4)c.rect(x,cy,s,half+1);if(inflow&8)c.rect(x,y,half+1,s);
 }
 c.clip();drawPipe(c,mask,x,y,s,true,phase,pre);c.restore();
}
function harvestTier(){
 return !S.repair&&(S.flowing||S.ended)&&S.result?.passed&&S.result.rate>=.8?(S.result.cnt===S.result.total?2:1):0;
}
function drawFlowEffects(){
 const v=S.flowVisual;if(!S.flowing||!v||reducedFX())return;
 const t=v.elapsed;
 for(const src of sourceEntries(S.level)){
  const g=sourceGeometry(S.level,src),f=(t%700)/700;
  ctx.save();ctx.globalAlpha=.65*(1-f);
  const w=Math.round(4+f*g.size*.36);
  fill(ctx,'#b8f0dc',g.x-w,g.y-1,w*2,1);fill(ctx,'#e0f9df',g.x-w*.6,g.y+2,w*1.2,1);
  if(t<v.lead+350)sparkle(ctx,g.edgeX-g.dx*4,g.edgeY-g.dy*4,2,'#d1f7e7');ctx.restore();
 }
 if(t<v.harvestAt||!harvestTier())return;
 const f=Math.min(1,(t-v.harvestAt)/v.harvestHold);
 for(const k of S.wet){
  if(S.terrain[k]==='spring')continue;const [r,c]=pos(k),offset=((r*7+c*11)%9)/14,age=(f-offset)*1.8;if(age<0||age>1)continue;
  ctx.save();ctx.globalAlpha=Math.sin(age*Math.PI)*.9;
  const x=bx+c*tile+tile*(r%2?.24:.76),y=by+r*tile+tile*.29-age*6;
  sparkle(ctx,x,y,harvestTier()===2?3:2,harvestTier()===2?'#ffdf86':'#e3edaf');ctx.restore();
 }
}
function draw(phase=0){
 if(!S.level)return;ctx.imageSmoothingEnabled=false;ctx.drawImage(baseCanvas,0,0);
 let n=S.level.n,rnd=rng(504+S.index);
 for(let r=0;r<n;r++)for(let col=0;col<n;col++){let k=key(r,col),x=bx+col*tile,y=by+r*tile,t=S.terrain[k],wet=S.wet.has(k);if(t==='void')continue;
  const age=wet?wetAge(k):-1,green=wet?Math.min(1,Math.max(0,(age-160)/(t==='dry'?500:330))):0;
  const damp=wet&&green<1,wetSoil=damp?mixHex(t==='dry'?'#74523c':'#705b3c','#7e9c57',green):'#7e9c57';
  fill(ctx,wet?mixHex('#67523a','#577b49',green):'#a27648',x,y,tile,tile);
  fill(ctx,wet?wetSoil:S.level.id===1?'#c1965e':spatialPalette().soil,x+1,y+1,tile-2,tile-2);
  // ordered tilled rows with texture
  for(let j=3;j<tile-2;j+=5){fill(ctx,wet?mixHex('#594a34','#638448',green):'#ad7c4b',x+2,y+j,tile-4,1);fill(ctx,wet?mixHex('#977844','#8ca968',green):'#d7aa6a',x+2,y+j+1,tile-4,1)}
  for(let q=0;q<Math.floor(tile*1.5);q++){let xx=x+2+Math.floor(rnd()*(tile-4)),yy=y+2+Math.floor(rnd()*(tile-4));fill(ctx,wet?(q%2?mixHex('#66513b','#547640',green):mixHex('#9c815a','#a1b969',green)):(q%2?'#a67949':'#e0b576'),xx,yy,1,1)}
  if(t==='tree'||t==='house'){fill(ctx,'#718f4e',x+1,y+1,tile-2,tile-2);imgFit(ctx,t,x+1,y+1,tile-2,tile-2)}
  else if(t==='rock'){rock(ctx,x+2,y+2,tile-4)}
  else if(t==='high'||t==='spring'){fill(ctx,t==='high'?'#976d40':'#688d50',x+1,y+1,tile-2,tile-2);imgFit(ctx,t,x+1,y+1,tile-2,tile-2)}
  else if(t==='dry'&&!wet){fill(ctx,'#bb8b50',x+1,y+1,tile-2,tile-2);imgFit(ctx,'dry',x+1,y+1,tile-2,tile-2)}
  else if(wet){
   // Cracks linger as the dry soil darkens, then fade out distinctly.
   if(t==='dry'&&green<1){ctx.save();ctx.globalAlpha=(1-green)*.65;imgFit(ctx,'dry',x+1,y+1,tile-2,tile-2);ctx.restore()}
   const growth=Math.min(1,Math.max(0,(age-(t==='dry'?400:250))/330));
   const tier=harvestTier(),harvestGrowth=tier&&S.flowVisual?Math.max(0,Math.min(1,(S.flowVisual.elapsed-S.flowVisual.harvestAt-((r+col)%5)*45)/400)):tier?1:0;
   const px=x+Math.max(4,Math.floor(tile*.18)),py=y+Math.max(7,Math.floor(tile*.29)),qx=x+tile-5,qy=y+tile-5;
   if(growth>.1){
    if(harvestGrowth>.05){drawCrop(ctx,px,py,.35+harvestGrowth*.65,tier===2);drawCrop(ctx,qx,qy,.35+harvestGrowth*.65,tier===2)}
    else{drawCrop(ctx,px,py,growth*.54);if(growth>.5)drawCrop(ctx,qx,qy,growth*.54)}
   }
  }
  const p=S.pipes[k];if(p){
   const mask=S.repair?.selected===k&&S.repair.mask?S.repair.mask:S.mode?.id==='rotate'&&S.moveFrom===k?rotateMask(p.mask):p.mask;
   const rotate=activeRotation(k,p,performance.now());
   if(rotate)drawRotatingPipe(ctx,rotate,x,y,tile,performance.now());
   else if(wet&&S.flowing)drawWaterPipe(ctx,mask,x,y,tile,age,phase,p.source==='pre',k);
   else drawPipe(ctx,mask,x,y,tile,wet,phase,p.source==='pre');
  }
 }

 if(S.level.bonusRow!=null){
  const k=key(S.level.bonusRow,n-1);
  if(S.wet.has(k)&&(S.pipes[k]?.mask&2))paintOutsidePool(ctx,{side:'E',row:S.level.bonusRow,col:n-1},true,true);
 }
 if(!S.ended&&!S.flowing&&['bomb','shi'].includes(S.mode?.id)){
  for(const src of sourceEntries(S.level)){
   const g=sourceGeometry(S.level,src);fill(ctx,'rgba(38,43,38,.48)',g.x-g.size/2,g.y-g.size/2,g.size,g.size);
   ctx.fillStyle='#e3d8bc';ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.fillText('×',g.x,g.y+3);
  }
 }

 drawFlowEffects();drawPlacementFeedback(performance.now());drawToolEffects(performance.now());
}

function v35SceneDecoration(c,bio,p){
 const n=S.level.n,random=rng(50321+S.level.id*997),occupied=[],pools=[];
 for(let r=0;r<n;r++)for(let col=0;col<n;col++)if(S.terrain[key(r,col)]!=='void')occupied.push([bx+col*tile-5,by+r*tile-5,tile+10,tile+10]);
 for(const src of sourceEntries(S.level).concat(S.level.bonusRow!=null?[{side:'E',row:S.level.bonusRow,col:n-1}]:[])){
  const g=sourceGeometry(S.level,src);pools.push([Math.min(g.x-g.size/2,g.edgeX)-4,Math.min(g.y-g.size/2,g.edgeY)-4,Math.max(g.x+g.size/2,g.edgeX)-Math.min(g.x-g.size/2,g.edgeX)+8,Math.max(g.y+g.size/2,g.edgeY)-Math.min(g.y-g.size/2,g.edgeY)+8]);
 }
 if(bio==='lake')pools.push([bx+2*tile-2,by+2*tile-2,4*tile+4,4*tile+4]);
 if(bio==='creek')pools.push(S.level.horizontalRiver?[0,by+2*tile-2,W,2*tile+4]:[bx+3*tile-3,0,tile+6,H]);
 const overlaps=(a,b)=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];
 const used=[],safe=(x,y,w,h)=>x>=1&&y>=34&&x+w<=W-1&&y+h<=H-1&&![...occupied,...pools,...used].some(b=>overlaps([x,y,w,h],b));
 function f(col,x,y,w,h){fill(c,col,Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
 // Low, irregular grass banks along the true footprint, not a rectangular frame.
 for(let rr=0;rr<n;rr++)for(let cc=0;cc<n;cc++){if(S.terrain[key(rr,cc)]==='void')continue;const x=bx+cc*tile,y=by+rr*tile;
  const outside=(r,q)=>r<0||q<0||r>=n||q>=n||S.terrain[key(r,q)]==='void';
  if(outside(rr+1,cc)){f('#586849',x-2,y+tile+2,tile+4,4);f(p.rim,x-1,y+tile+2,tile+2,2);f('#9d8052',x,y+tile+2,tile,1)}
  if(outside(rr,cc+1)){f('#5d7047',x+tile+2,y-1,3,tile+3);f('#91704a',x+tile+2,y,1,tile)}
  if(outside(rr-1,cc)){f('#d6b97a',x,y-4,tile,2);f('#a28b58',x,y-5,tile,1)}
  if(outside(rr,cc-1)){f('#c3a16b',x-4,y,2,tile);f('#7c754c',x-5,y,1,tile)}
 }
 // Place original sprites and compact hand-painted accents only in free scenery.
 const types={garden:['flowers','basket','hedge','crate','flowers'],courtyard:['crate','basket','hedge','flowers','stone'],gorge:['stone','stone','scrub','cliff'],forest:['hedge','flowers','mushrooms','hedge','scrub'],drought:['scrub','stone','scrub','basket'],creek:['reeds','flowers','basket','reeds'],terrace:['stone','cliff','basket','scrub'],lake:['reeds','hedge','flowers','basket'],harvest:['basket','crate','flowers','hedge','flowers']}[bio]||['flowers','hedge'];
 S.v35Plants=[];
 const candidates=[];
 for(let i=0;i<76;i++){let x=Math.round(5+random()*(W-24)),y=Math.round(35+random()*Math.max(1,H-56));candidates.push([x,y])}
 let count=0;
 for(const [x,y] of candidates){
  if(count>=15)break;const t=types[count%types.length],w=t==='hedge'?23:t==='cliff'?23:18,h=t==='hedge'?18:15;
  if(!safe(x,y,w,h))continue;used.push([x-2,y-2,w+4,h+4]);count++;
  if(t==='hedge'){groveTree(c,x+2,y,18,bio==='harvest');continue}
  if(t==='cliff'){cliffFace(c,x,y+2,w,h);continue}
  if(t==='stone'){rock(c,x+2,y+2,10);rock(c,x+11,y+7,5);continue}
  if(t==='crate'){f('#685038',x+2,y+9,13,4);f('#865d38',x+3,y+3,11,10);f('#c4995e',x+4,y+2,9,4);f('#b88d55',x+4,y+7,9,4);f('#725036',x+8,y+6,1,6);continue}
  if(t==='basket'){f('#826140',x+3,y+8,11,6);f('#b18c51',x+4,y+7,9,5);f('#d7b66e',x+5,y+8,2,4);f('#b87c3a',x+8,y+4,4,4);f('#d8bc6e',x+4,y+5,4,3);continue}
  if(t==='mushrooms'){for(let i=0;i<3;i++){f('#e7d7a6',x+3+i*5,y+7+(i%2)*2,1,4);f('#b87e4e',x+1+i*5,y+5+(i%2)*2,5,3)}continue}
  for(let i=0;i<3;i++){let xx=x+3+i*5,yy=y+8+(i%2)*3;
   if(t==='flowers'){pixelPlant(c,xx,yy,'#547849');f(i%2?'#f0b47c':'#f5d381',xx-1,yy-4,3,2)}
   else if(t==='reeds'){f('#52754d',xx,yy-5,1,9);f('#a9bd73',xx+1,yy-3,1,7);f('#bc995d',xx-1,yy-6,3,2)}
   else{pixelPlant(c,xx,yy,bio==='drought'?'#a39757':'#779b51')}
  }
  S.v35Plants.push({x:x+8,y:y+4,kind:t,phase:random()*6.28});
 }
}
let v35AmbientFrame=0;
function v35AmbientLoop(now){
 requestAnimationFrame(v35AmbientLoop);
 if(now-v35AmbientFrame<95)return;v35AmbientFrame=now;
 const a=$('v35Ambient');if(!a)return;
 if(a.width!==W||a.height!==H){a.width=W;a.height=H}
 const c=a.getContext('2d');if(!c)return;c.clearRect(0,0,W,H);
 if(!S.level||homeActive||S.ended||S.flowing||overlayType||document.hidden||reducedFX())return;
 const f=now/1000;c.imageSmoothingEnabled=false;
 for(const src of sourceEntries(S.level)){
  const g=sourceGeometry(S.level,src),t=(f*.28+src.row*.19+src.col*.11)%1,sz=Math.round(g.size*(.10+.17*t));
  c.globalAlpha=.45*Math.sin(t*Math.PI);fill(c,'#e2f6d7',Math.round(g.x-sz),Math.round(g.y+2),2*sz,1);fill(c,'#a7dbcb',Math.round(g.x-sz*.6),Math.round(g.y+5),Math.max(2,Math.round(sz*1.2)),1);
 }
 for(const p of S.v35Plants||[]){const dx=Math.round(Math.sin(f*1.45+p.phase)),dy=Math.round(Math.sin(f*1.1+p.phase)*.5);c.globalAlpha=.36;fill(c,p.kind==='flowers'?'#f6d68c':'#c2d384',p.x+dx,p.y+dy,2,1)}
 c.globalAlpha=1;
}

