const { rect, inset, centerX, contains, craft, gear, octagon } = require('./paint');
const { icon, ease } = require('./screens');
const { LESSONS } = require('../scenes/session');
const { clamp, LEVELS } = require('../shared/rules');
const { ROLES,skillOpen } = require('../shared/catalog');
const { levelChallenge } = require('../shared/level-copy');
const {shopOpen}=require('../shared/progress');
const {drawCampaign}=require('./campaign');
const {drawLobby}=require('./lobby');

const STORY = [
  '嘿，我是阿石。最近村里没怎么下雨，田地都快干透了。',
  '池子里还有水。咱们铺条水渠，把水引到田里吧！',
  '走，我来教你铺第一段水渠。',
];
const HELP = [
  ['水','怎么过关','把水接到至少 60% 的田格，就能过关。'],
  ['┛','怎么铺水渠','点一块空田格，铺下手里的水渠。记得对齐接口。'],
  ['↶','放错了怎么办','再点一下最后铺的那段水渠，就能收回来。'],
  ['⇥','这段用不上','点「弃件」丢掉手里这段，换下一段。'],
  ['≋','铺好就放水','点「放水」，看看哪些田浇到了。'],
];
const NPC = {farmer:'老农夫',aunt:'菜园大婶',grandma:'村里的阿婆',boy:'村里的小孩'};

function overlays(p, art, m, viewport, state, ui, now) {
  const {ctx,fill,text,width,shape,gradient,rule,plate,paper,image,paragraph,wrap}=p;
  const {overlay:type}=state;
  if(!type||type==='home')return;
  ui.hits.length=0;
  ui.modal=true;
  if(drawLobby(p,state,ui,viewport))return;
  const intro=type==='intro', lesson=type==='lesson', result=type==='result';
  const available=viewport.height-viewport.safeTop-viewport.safeBottom;
  const modalWidth=intro?m.w-26:lesson?Math.min(370,(viewport.width-28)*.94):
    Math.min(460,viewport.width-(result?24:36));
  const area=intro?m.stage:rect(0,0,viewport.width,viewport.height);
  const shade=intro?'#182c2052':lesson?'#182b20a8':'#122418df';
  ui.shade(area,shade,!lesson&&!intro);
  const compact=available<=640, shortHelp=available<=670;
  function panel(height) {
    const h=Math.min(height,intro?available-26:available*(result?.92:.90));
    const b=rect((viewport.width-modalWidth)/2,intro?m.stage.y+m.stage.h-viewport.safeBottom-14-h:
      viewport.safeTop+(available-h)/2,modalWidth,h);
    ui.panelContains=(x,y)=>contains(b,x,y);
    paper(b,lesson);
    return b;
  }
  function heading(b,label,{center=false, close='close', home=false, pad=16, size=18, top=16}={}) {
    const tw=width(label,size,900)+22;
    const title=rect(center?centerX(b)-tw/2:b.x+pad,b.y+top,tw,size+17);
    shape(title,craft,gradient(title,['#e7c78b','#dabc82']));
    text(label,centerX(title),title.y+title.h/2,size,center?'#526e3e':'#5e4229',{align:'center',weight:900,shadow:'#f9e4b7'});
    if(close){
      const box=rect(b.x+b.w-pad-(home?80:28),title.y+(title.h-28)/2,home?80:28,28);
      plate(box,home?'回到村庄':'',{kind:home?'plank':'wood', icon:icon(home?4:18),size:home?11:12,
        iconSize:home?15:18,cut:home?craft:(w,h)=>octagon(w,h,5)});
      ui.hit(close,box);
    }
    if(!center)rule(b.x+pad,title.y+title.h+6,b.w-pad*2,'#b6965f',true);
    return title.y+title.h+11;
  }
  function button(b, id, label, kind='green', n, disabled=false, detail) {
    plate(b,label,{kind,icon:n?icon(n):null,iconSize:16,pressed:ui.pressed===id,disabled,size:15});
    if(!disabled)ui.hit(id,b,detail);
  }
  function clip(box) { ctx.save();ctx.beginPath();ctx.rect(box.x,box.y,box.w,box.h);ctx.clip(); }
  function scroll(box, natural) {
    ui.scrollLimit=Math.max(0,natural-box.h);
    ui.scrollBox=box;
    clip(box);
    return box.y-clamp(state.modalScroll,0,ui.scrollLimit);
  }

  if(intro) {
    const pad=15, cw=modalWidth-pad*2, imageW=Math.min(105,cw*.27)-2;
    const proseOffset=3+imageW+12, proseWidth=cw-proseOffset-19;
    const font=15,lineHeight=23;
    const contentHeight=STORY.reduce((height,line,i)=>
      height+wrap(line,proseWidth,font,i===2?800:700).length*lineHeight+(i===2?14:8),0);
    const b=panel(132+contentHeight);
    const y=heading(b,'阿石 · 爆破手',{size:16,top:15,pad});
    const imageBox=rect(b.x+pad+3,y+20,imageW,Math.min(imageW/.72,b.h-120));
    shape(imageBox,(w,h)=>[[8,0],[w-8,0],[w,8],[w,h],[0,h],[0,8]],'#8a6941');
    const crop=inset(imageBox,2);clip(crop);
    fill(crop,'#b9a16e');image('shi',crop,'cover',.1);ctx.restore();
    const bx=b.x+pad+proseOffset,bw=cw-proseOffset;
    const footer=rect(b.x+pad,b.y+b.h-57,cw,42);
    const body=rect(bx,y+5,bw,footer.y-y-16);
    fill(body,'#f9e8c1');fill(rect(bx,body.y,2,body.h),'#c1a067');
    shape(rect(bx-5,body.y+19,6,8),()=>[[6,0],[6,8],[0,4]],'#c1a067');
    let textY=scroll(body,contentHeight)+7;
    for(const [i,line] of STORY.entries()) {
      textY+=paragraph(line,rect(bx+10,textY,proseWidth,0),font,i===2?'#4c6b42':'#654a30',lineHeight,i===2?800:700)+8;
    }
    ctx.restore();
    button(footer,'story','开始修渠','green',9);
    return;
  }
  if(lesson){
    const [title,body]=LESSONS[state.lesson];
    const font=16,lineHeight=25,weight=700;
    const rows=wrap(body,modalWidth-60,font,weight).length;
    const b=panel(226+lineHeight*rows);
    heading(b,title,{center:true,close:null,size:20,top:16});
    const y=b.y+61,x=centerX(b)-68;
    const character=ROLES[state.round.role];
    image(character.id,rect(x,y,52,58));
    text(character.name,x+62,y+20,14,'#735635',{weight:900});
    text('教学 · 计时暂停',x+62,y+39,10,'#71884e',{weight:800});
    const footer=rect(b.x+17,b.y+b.h-61,b.w-34,41);
    const bubbleY=y+67;
    const bubble=rect(b.x+17,bubbleY,b.w-34,Math.min(rows*lineHeight+25,footer.y-bubbleY-12));
    shape(bubble,(w,h)=>octagon(w,h,6),'#b8925b');
    shape(inset(bubble,2),(w,h)=>octagon(w,h,4),'#fff1cc');
    const prose=rect(bubble.x+13,bubble.y+12,bubble.w-26,bubble.h-24);
    const textY=scroll(prose,rows*lineHeight);
    paragraph(body,rect(prose.x,textY,prose.w,0),font,'#61472e',lineHeight,weight);
    ctx.restore();
    button(footer,'lesson','我来试试');
    return;
  }
  if(type==='help') {
    const r=state.round, l=r.level, character=ROLES[r.role];
    const rows=[...HELP];
    if(skillOpen(l))rows.push(['技',character.name+' · '+character.skill,character.desc]);
    if(l.zones)rows.push(['田','有几片田','每片田浇到多少，都是分开算的。']);
    if(l.blocks.some(([, ,kind])=>kind==='spring'))rows.push(['源','泉眼','泉眼也能出水，四周都能接水渠。']);
    if(l.bonusRow!=null)rows.push(['池','加分水池','把水接到右边的小水池，多拿 80 分。']);
    const rowH=shortHelp?47:52,head=100,pad=22,iconSize=shortHelp?29:32;
    const descWidth=modalWidth-2*pad-iconSize-9;
    const rowHeights=rows.map(([, ,desc])=>Math.max(rowH,30+wrap(desc,descWidth,12,600).length*14));
    const rowsHeight=rowHeights.reduce((sum,height)=>sum+height,0);
    const b=panel(head+rowsHeight+166-(shortHelp?15:0));
    const y=heading(b,'怎么玩',{top:22,pad});
    const footer=rect(b.x+pad,b.y+b.h-63,b.w-pad*2,40);
    const body=rect(b.x+pad,y+4,b.w-pad*2,Math.max(0,footer.y-y-10));
    let py=scroll(body,27+rowsHeight+94);
    text('把水引到田里，看看能浇到几块。',centerX(b),py+13,13,'#84633c',{align:'center'});
    py+=27;rule(body.x,py,body.w,'#bda16e',true);
    for(const [i,[glyph,title,desc]] of rows.entries()) {
      const size=iconSize,ibox=rect(body.x,py+(rowHeights[i]-size)/2,size,size);
      shape(ibox,(w,h)=>octagon(w,h,3),'#b18d58');shape(inset(ibox,1),(w,h)=>octagon(w,h,2),'#ead2a0');
      if(glyph==='水')image('pool',inset(ibox,1.5));
      else if(glyph==='┛'){
        const x=ibox.x+7,y=ibox.y+6;
        fill(rect(x+2,y+12,17,6),'#775333');fill(rect(x+13,y+2,6,16),'#775333');
        fill(rect(x,y+10,17,6),'#b68b55');fill(rect(x+11,y,6,16),'#b68b55');
      }else text(glyph,centerX(ibox),ibox.y+size*.49,glyph==='≋'?28:24,glyph==='≋'?'#548ca0':'#87623c',
        {align:'center',weight:900,shadow:glyph==='≋'?'#3e6270':null});
      text(title,body.x+size+9,py+17,14,'#60462c',{weight:800});
      paragraph(desc,rect(body.x+size+9,py+27,body.w-size-9,0),12,'#786143',14,600);
      py+=rowHeights[i];
      rule(body.x,py,body.w,'#d6ba85');
    }
    const stars=rect(body.x,py+10,body.w,shortHelp?78:83);
    fill(stars,'#bc9450');fill(inset(stars,1),'#e8ca87');rule(stars.x+1,stars.y+1,stars.w-2,'#f8e4ae');
    text('★ ★ ★　怎么拿三星',centerX(stars),stars.y+21,17,'#99722b',{align:'center',weight:900,shadow:'#fae8ad'});
    const starTime=Number((r.base*.7).toFixed(1));
    text('至少浇到 90% · '+starTime+' 秒内 · 没用复活',centerX(stars),stars.y+47,12,'#735132',{align:'center'});
    text(r.assisted?'这次不用做本关挑战':'本关挑战：'+levelChallenge(l),centerX(stars),stars.y+66,12,'#725333',{align:'center',weight:750});ctx.restore();
    button(footer,'close','明白了','green',9);
    return;
  }
  if(result) {
    const r=state.round,a=r.result;
    const height=a.passed?722:603;
    const b=panel(compact?height-48:height);
    const pad=18, cw=b.w-pad*2, cx=centerX(b);
    const y=heading(b,a.passed?'过关啦':'这次没过关',{close:'home',home:true,pad,top:16});
    const footer=rect(b.x+pad,b.y+b.h-60,cw,43);
    const share=a.passed&&state.campaign.shareAvailable?rect(footer.x,footer.y-40,footer.w,32):null;
    const by=y+(compact?2:5);
    const body=rect(footer.x,by,footer.w,(share||footer).y-by-10);
    const elapsed=state.resultAt==null?Infinity:now-state.resultAt;
    const starSmall=compact?45:58,starBig=compact?57:73,starH=compact?63:93;
    const challengeText=r.assisted?'这次不用做挑战':levelChallenge(r.level);
    const colWidth=(cw-18)/2, firstCol=body.x+11, secondCol=firstCol+colWidth;
    const challengeLines=wrap(challengeText,colWidth-34,12,800,true);
    const checkHeight=a.passed?74+Math.max(1,challengeLines.length)*15:49;
    const quoteLines=a.quote?wrap(a.quote[1],cw-(compact?70:81),12,650,true):[];
    const quoteH=a.quote?Math.max(compact?49:54,28+quoteLines.length*15):0;
    const clearedAll=a.passed&&r.index===LEVELS.length-1;
    const details=[r.revives?'复活了 '+r.revives+' 次 · 这局最多两星':'',
      (a.bonusConnected||a.sim?.bonusConnected)?'接上加分水池 +80 分':''].filter(Boolean);
    const detailLines=details.length+(clearedAll?1:0);
    const readingH=compact?107:122;
    const natural=starH+readingH+41+checkHeight+10+62+30+(quoteH?quoteH+8:0)+34+detailLines*18+4;
    let py=scroll(body,natural);
    const startX=cx-(2*starSmall+starBig+16)/2;
    for(let i=0,j=startX;i<3;i++){
      const size=i===1?starBig:starSmall;
      const b=rect(j,py+starH/2-size/2+5,size,size);
      const f=ease(clamp((elapsed-190*i)/460,0,1),.21,.75,.25,1.3);
      const lit=i<a.stars;
      if(!lit)image('star_empty_'+(i===1?73:58),b);
      else if(elapsed>=190*i){
        const u=Math.min(1,Math.max(0,f/.65)),v=clamp((f-.65)/.35,0,1);
        const bump=f<.65?.52+.62*u:1.14-.14*v;
        const shift=f<.65?9-12*u:-3+3*v;
        ctx.save();
        ctx.globalAlpha=f<.65?.22+.78*u:1;
        if(typeof ctx.filter==='string')ctx.filter='brightness('+(f<.65?.55+.72*u:1.27-.27*v)+')';
        image('star_lit_'+(i===1?73:58),rect(centerX(b)-size*bump/2,b.y+(1-bump)*size/2+shift,size*bump,size*bump));
        ctx.restore();
      }
      j+=size+8;
    }
    if (a.stars===3) {
      const f=ease(clamp((elapsed-130)/850,0,1),0,0,.58,1);
      const u=clamp(f/.6,0,1),v=clamp((f-.6)/.4,0,1);
      ctx.save();ctx.globalAlpha=f<.6?u:1-.2*v;
      for(const [dx,dy,n] of [[-119,29,3],[122,38,3],[-138,66,2],[142,70,2]]) {
        const fsize=f<.6?.2+1.1*u:1.3-.3*v;
        const d=f<.6?14-18*u:-4+4*v;
        ctx.save();ctx.translate(cx+dx,py+dy+d);ctx.rotate(Math.PI/4+Math.PI/2*(f<.6?u:1-v));
        fill(rect(-n*fsize/2,-n*fsize/2,n*fsize,n*fsize),'#d9a53e');ctx.restore();
      }
      ctx.restore();
      for(const side of [-1,1]){
        const edge=Math.min(cw/2-7,130);
        for(let i=0;i<5;i++){
          const x=cx+side*(edge-16+i*4), y=py+starH-14-i*(i+1);
          fill(rect(x-1,y,3,8),'#ba8238');
          fill(rect(x-4,y-3,4,5),'#dfa23c');
          fill(rect(x+1,y-5,4,6),'#ffc953');
          fill(rect(x+2,y-5,1,3),'#fff0a9');
        }
      }
    }
    const count=(value,delay)=>Math.round(value*(1-(1-clamp((elapsed-delay)/620,0,1))**3));
    const green='#426739',amber='#9b4826',mid={align:'center',weight:850};
    const exactTimeGoal=r.base*.7,timeGoal=Number(exactTimeGoal.toFixed(1));
    const seconds=Math.ceil(r.elapsed),need=Math.ceil(a.total*.6);
    const coverage=a.rate>=.9, quick=r.elapsed<=exactTimeGoal, noRevive=r.revives===0;
    const missing=[!coverage,!quick,!a.challenge,!noRevive].filter(Boolean).length;
    let message='还有 '+missing+' 项三星条件没做到';
    if(!a.passed)message='再浇到 '+Math.max(1,need-a.cnt)+' 格，就能通关';
    else if(a.stars===3)message=a.cnt===a.total?'全浇到了，拿到三星！':'拿到三星啦！';
    else if(missing===1){
      if(!coverage)message='再浇到 '+(Math.ceil(a.total*.9)-a.cnt)+' 格，就能拿到三星';
      else if(!quick)message='再快 '+Math.ceil(r.elapsed-exactTimeGoal)+' 秒，就能拿到三星';
      else if(!a.challenge)message='完成本关挑战，就能拿到三星';
      else message='下次不复活，就能拿到三星';
    }
    py+=starH;
    text('这关浇到的田',cx,py+10,13,'#735731',mid);
    text(count(Math.round(a.rate*100),140)+'%',cx,py+(compact?43:49),compact?43:51,a.passed?green:amber,mid);
    text('已浇到 '+a.cnt+' / '+a.total+' 格',cx,py+(compact?73:83),13,'#684826',mid);
    const meter=rect(body.x+22,py+readingH-21,cw-44,9);
    fill(meter,'#a57d47');fill(inset(meter,1),'#d8ba84');
    fill(rect(meter.x+1,meter.y+1,(meter.w-2)*a.rate,7),a.passed?'#789d48':'#d58938');
    py+=readingH;
    const ribbon=rect(body.x+6,py,cw-12,30);
    const ends=(w,h)=>[[0,0],[w,0],[w-7,h/2],[w,h],[0,h],[7,h/2]];
    shape(ribbon,ends,'#bd8b49');shape(inset(ribbon,1),ends,a.stars===3?'#ffe29a':'#f7dba6');
    text(message,cx,py+15,compact?13:15,a.stars===3?'#765022':amber,mid);
    py+=41;
    const checks=rect(body.x+2,py,cw-4,checkHeight);
    fill(checks,'#c79d63');fill(inset(checks,1),'#f9eac5');
    text(a.passed?'三星条件':'通关目标',cx,py+15,14,'#704927',mid);
    function check(x,y,labels,met){
      shape(rect(x,y-8,15,15),(w,h)=>octagon(w,h,3),met?'#577842':'#a75534');
      text(met?'✓':'×',x+7.5,y,11,'#fff5d8',mid);
      labels.forEach((label,i)=>text(label,x+20,y+15*i,12,met?green:amber,{weight:800}));
    }
    if(a.passed){
      check(firstCol,py+40,['浇到至少 90%'],coverage);
      check(secondCol,py+40,['用时最多 '+timeGoal+' 秒'],quick);
      check(firstCol,py+66,challengeLines,a.challenge);
      check(secondCol,py+66,['没用复活'],noRevive);
    }else{
      check(firstCol,py+34,['浇到至少 60%'],false);
      text('要浇到 '+need+' 格',secondCol,py+34,12,amber,{weight:800});
    }
    py+=checkHeight+10;
    const score=rect(body.x+2,py,cw-4,62);
    fill(score,'#f2dfb4');rule(score.x,score.y,score.w,'#c29b60');rule(score.x,score.y+61,score.w,'#c29b60');
    const shownTime=!Number.isInteger(timeGoal)&&quick&&seconds>timeGoal?r.elapsed.toFixed(1):seconds;
    const values=[shownTime+' 秒',count(a.points,380),'+'+count(a.gold,540)];
    for(const [i,label] of ['本关用时','本关积分','本关金币'].entries()){
      const x=score.x+score.w*(i+.5)/3;
      if(i)fill(rect(score.x+score.w*i/3,py+11,1,39),'#d2b382');
      text(label,x,py+15,12,'#805a32',mid);
      if(i===2)image('coin',rect(x-16-width(values[i],20,850)/2,py+34,14,14));
      text(values[i],x+(i===2?8:0),py+42,20,i===2?'#9a5e22':'#61442c',mid);
    }
    py+=62;
    text(a.firstClear?'第一次过关，金币已收到':a.passed?'这关的金币已经领过了':'用过的道具已放回背包',
      cx,py+15,12,'#725032',mid);
    py+=30;
    if(a.quote){
      const [npc]=a.quote,nh=quoteH,f=clamp((elapsed-170)/500,0,1);
      ctx.save();ctx.globalAlpha=f;ctx.translate(0,6*(1-f));
      image(npc,rect(body.x+4,py,compact?38:47,nh));
      const bubble=rect(body.x+(compact?48:59),py,cw-(compact?53:64),nh);
      shape(bubble,(w,h)=>octagon(w,h,4),'#b99256');shape(inset(bubble,1),(w,h)=>octagon(w,h,3),'#fff0c9');
      text(NPC[npc],bubble.x+8,bubble.y+12,11,'#886338',{weight:800});
      quoteLines.forEach((line,i)=>text(line,bubble.x+8,bubble.y+29+i*15,12,'#584229',{weight:650}));
      ctx.restore();py+=nh+8;
    }
    const wallet=rect(body.x+3,py,cw-6,33);
    fill(wallet,'#354c32');fill(inset(wallet,2),'#4c6842');
    text('累计金币',wallet.x+9,py+17,13,'#f4e6ba',{weight:900});
    const right=wallet.x+wallet.w-12,gold=String(state.profile.gold);
    image('coin',rect(right-width(gold,20,900)-24,py+7,18,18));
    text(gold,right,py+17,20,'#fff0c4',{align:'right',weight:900});
    if(clearedAll)details.push('全部 '+LEVELS.length+' 关已通关。');
    details.forEach((line,i)=>text(line,body.x+3,py+46+i*18,12,'#597646',{weight:750}));
    ctx.restore();
    rule(footer.x,footer.y-10,footer.w,'#b79a62',true);
    if(share)button(share,'share-challenge',state.shareFailed?'分享暂不可用 · 重试':'邀请好友挑战','wood');
    const bw=(footer.w-8)/2;
    button(rect(footer.x,footer.y,bw,footer.h),'retry','重试本关','wood',12);
    const supply=state.campaign.supplyEligible();
    const failedShop=!a.passed&&shopOpen(state.profile)&&r.level.id>=6;
    button(rect(footer.x+bw+8,footer.y,bw,footer.h),a.passed?'next':supply?'supply':failedShop?'failed-shop':'next',
      a.passed?(r.index===LEVELS.length-1?'回杂货铺':'下一关'):supply?'救援补给':failedShop?'补给后重试':'下一关',
      'green',10,!a.passed&&!supply&&!failedShop);
    return;
  }
  if(type==='restart') {
    const b=panel(293), y=heading(b,'重玩本关？');
    const seal=rect(centerX(b)-26,y+8,52,52);
    shape(seal,gear,gradient(seal,['#eed6a0','#cfa96c']));
    text('↻',centerX(b),seal.y+26,34,'#694b2d',{align:'center',weight:900});
    text('第 '+String(state.round.level.id).padStart(2,'0')+' 关 · '+state.round.level.name,centerX(b),y+81,17,'#5b422b',{align:'center',weight:900});
    paragraph('水渠要从头铺，时间和技能次数也会重来。'+
      (state.round.result?.committed?'已经领到的奖励和用掉的道具照旧。':'这局用过的道具会放回背包。'),
    rect(b.x+22,y+100,b.w-44,0),13,'#795b3b',22,500,'center');
    const bw=(b.w-41)/2;
    button(rect(b.x+16,b.y+b.h-59,bw,41),'close','继续游戏','wood');
    button(rect(b.x+25+bw,b.y+b.h-59,bw,41),'restart-confirm','确认重玩');
    return;
  }
  if(type==='settings'){
    const inLevel=!state.home;
    const b=panel(inLevel?310:431),y=heading(b,inLevel?'声音设置':'设置');
    const rows=inLevel?[['soundEnabled','游戏声音'],['effectsEnabled','操作音效'],['musicEnabled','背景音乐']]:
      [['soundEnabled','游戏声音'],['effectsEnabled','操作音效'],['villagersEnabled','村民反馈'],
      ['ambienceEnabled','环境声音'],['musicEnabled','背景音乐'],['reduceMotion','减少动效']];
    for(const [i,[key,label]] of rows.entries()){
      const row=rect(b.x+18,y+9+i*43,b.w-36,37);
      const on=state.profile[key];
      button(row,'setting',label+'  '+(on?'开启':'关闭'),on?'green':'wood',i===5?27:29,false,key);
    }
    if(inLevel&&!state.profile.soundEnabled)
      text('关掉游戏声音后，音乐和音效都会静音。',centerX(b),y+151,12,'#745636',{align:'center'});
    button(rect(b.x+18,b.y+b.h-57,b.w-36,40),'close',inLevel?'继续游戏':'回到村庄','wood',inLevel?11:4);
    return;
  }
  drawCampaign(p,art,state,state.campaign,ui,{panel,heading,button,scroll});
}

module.exports={ overlays };
