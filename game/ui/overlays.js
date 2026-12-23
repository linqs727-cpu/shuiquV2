const { rect, inset, centerX, contains, craft, gear, octagon } = require('./paint');
const { icon, ease } = require('./screens');
const { LESSONS } = require('../scenes/session');
const { clamp, LEVELS } = require('../shared/rules');
const { ROLES,skillOpen } = require('../shared/catalog');
const {shopOpen}=require('../shared/progress');
const {drawCampaign}=require('./campaign');
const {drawLobby}=require('./lobby');

const STORY = [
  '嘿，我是阿石。最近村里没怎么下雨，田地都快干透了。',
  '蓄水池里还有水，咱们得修条渠，把水引到田里。',
  '走吧，先跟我铺好第一段水渠！',
];
const HELP = [
  ['水','引水入田','接通水源，让至少 60% 的田地喝到水！'],
  ['┛','动手铺渠','点空田格放下当前水渠，接口要对上。'],
  ['↶','放错不慌','再点最后铺下的普通水渠，即可收回。'],
  ['⇥','灵活变通','材料不合适？点「弃件」换下一件。'],
  ['≋','开闸放水','铺好后点「放水」，看看收成吧！'],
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
    if(l.zones)rows.push(['田','分区灌溉','地图的每片农田独立统计灌溉率。']);
    if(l.blocks.some(([, ,kind])=>kind==='spring'))rows.push(['源','泉眼','泉眼可以从四个方向给相邻水渠供水。']);
    if(l.bonusRow!=null)rows.push(['池','蓄水奖励','把水引到右边的蓄水槽，额外获得 80 分。']);
    const rowH=shortHelp?47:52, head=100, pad=22;
    const b=panel(head+rowH*rows.length+166-(shortHelp?15:0));
    const y=heading(b,'修渠小诀窍',{top:22,pad});
    const footer=rect(b.x+pad,b.y+b.h-63,b.w-pad*2,40);
    const body=rect(b.x+pad,y+4,b.w-pad*2,Math.max(0,footer.y-y-10));
    let py=scroll(body,27+rows.length*rowH+94);
    text('庄稼等着喝水呢，快来帮帮忙！',centerX(b),py+13,13,'#84633c',{align:'center'});
    py+=27;rule(body.x,py,body.w,'#bda16e',true);
    for(const [glyph,title,desc] of rows) {
      const size=shortHelp?29:32,ibox=rect(body.x,py+(rowH-size)/2,size,size);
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
      py+=rowH;
      rule(body.x,py,body.w,'#d6ba85');
    }
    const stars=rect(body.x,py+10,body.w,shortHelp?78:83);
    fill(stars,'#bc9450');fill(inset(stars,1),'#e8ca87');rule(stars.x+1,stars.y+1,stars.w-2,'#f8e4ae');
    text('★ ★ ★　冲击三星',centerX(stars),stars.y+21,17,'#99722b',{align:'center',weight:900,shadow:'#fae8ad'});
    text('灌溉 ≥90% · 用时 ≤'+Math.floor(r.base*.7)+' 秒 · 未复活',centerX(stars),stars.y+47,12,'#735132',{align:'center'});
    text('本关挑战：'+(r.assisted?'保护局已放宽':l.challenge),centerX(stars),stars.y+66,12,'#725333',{align:'center',weight:750});ctx.restore();
    button(footer,'close','明白啦，开工！','green',9);
    return;
  }
  if(result) {
    const r=state.round,a=r.result;
    const height=a.passed?(a.rate>=.8?668:633):598;
    const b=panel(compact?height-52:height);
    const pad=18, cw=b.w-pad*2, cx=centerX(b);
    const y=heading(b,a.passed?'水到田间':'继续加油',{close:'home',home:true,pad,top:16});
    const footer=rect(b.x+pad,b.y+b.h-60,cw,43);
    const by=y+(compact?2:5);
    const body=rect(footer.x,by,footer.w,footer.y-by-10);
    let py=scroll(body,(compact?503:529)-(a.passed?0:60)+(r.index?32:0));
    const elapsed=state.resultAt==null?Infinity:now-state.resultAt;
    const starSmall=compact?45:58,starBig=compact?57:73,starH=compact?63:93;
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
    }
    const count=(value,delay)=>Math.round(value*(1-(1-clamp((elapsed-delay)/620,0,1))**3));
    py+=starH+(compact?7:0);
    text('本关灌溉率',cx,py+13,13,'#866944',{align:'center',weight:800,spacing:1});
    text(count(Math.round(a.rate*100),140)+'%',cx,py+(compact?53:61),compact?44:clamp(m.w*.14,44,61),
      a.passed?'#487349':'#9f7445',{align:'center',weight:900,spacing:-2,shadow:'#fff1c9'});
    py+=compact?82:97;
    text(a.cnt+' / '+a.total+' 格田地已灌溉',cx,py+4,12,'#83623d',{align:'center',weight:650});
    const meter=rect(cx-Math.min(cw*.425,130),py+17,Math.min(cw*.85,260),10);
    shape(meter,(w,h)=>octagon(w,h,2),'#a27e51');fill(inset(meter,2),'#d0b589');
    if(a.rate)fill(rect(meter.x+2,meter.y+2,(meter.w-4)*a.rate,meter.h-4),'#688c52');
    py+=34;
    if(a.passed&&a.rate>=.8){
      const label=rect(cx-87,py,174,25);
      shape(label,(w,h)=>[[0,0],[w,0],[w-6,h/2],[w,h],[0,h],[6,h/2]],a.rate===1?'#efd68e':'#e4e8b5');
      text(a.rate===1?'╫ 全田复苏 · 完美灌溉 ╫':'╫ 大片田地复苏 · 丰收在望 ╫',cx,py+13,12,
        a.rate===1?'#9e691f':'#47653b',{align:'center',weight:800});
      py+=34;
    }else if(!a.passed){
      text('水还没铺满，本关目标为 60%。',cx,py+9,12,'#786041',{align:'center',weight:500});
      py+=37;
    }
    const score=rect(body.x+7,py,cw-14,compact?61:67);
    fill(score,'#f7e8c2');rule(score.x,score.y,score.w,'#d8bc89');rule(score.x,score.y+score.h-1,score.w,'#d8bc89');
    fill(rect(cx,score.y+9,1,score.h-18),'#d6bd91');
    text('本关积分',cx-score.w/4,score.y+17,12,'#90724d',{align:'center',weight:500});
    text('本关金币',cx+score.w/4,score.y+17,12,'#90724d',{align:'center',weight:500});
    text(count(a.points,380),cx-score.w/4,score.y+score.h-21,compact?21:26,'#634c31',{align:'center',weight:900});
    image('coin',rect(cx+score.w/4-26,score.y+score.h-24,13,13));
    const reward=clamp((elapsed-550)/550,0,1),change=reward<.65?reward/.65:(1-reward)/.35;
    ctx.save();ctx.translate(cx+score.w/4+8,score.y+score.h-21+(reward<.65?5-6*change:-change));
    ctx.scale(reward<.65?.9+.17*change:1+.07*change,reward<.65?.9+.17*change:1+.07*change);
    ctx.globalAlpha=reward<.65?.35+.65*change:1;
    text('+'+count(a.gold,540),0,0,compact?21:26,'#a77729',{align:'center',weight:900});ctx.restore();
    py+=score.h;
    text('用时 '+Math.ceil(r.elapsed)+' 秒',body.x+8,py+16,12,'#786041',{weight:500});
    text(r.level.challenge,body.x+cw-50,py+16,r.index?10:12,'#786041',{align:'right',weight:500});
    text(a.challenge?'✓ 达成':'未达成',body.x+cw-6,py+16,12,a.challenge?'#517740':'#895437',{align:'right'});
    py+=compact?34:29;
    text(a.firstClear?'首次通关奖励':a.passed?'本关金币奖励已领取':'失败无金币，已使用道具全部恢复',cx,py+11,11,'#80613e',{align:'center'});
    py+=26;
    if(a.quote){
      const [npc,line]=a.quote,nh=compact?43:58, f=clamp((elapsed-170)/500,0,1);
      ctx.save();ctx.globalAlpha=f;ctx.translate(0,6*(1-f));
      image(npc,rect(body.x+4,py,47,nh));
      const bubble=rect(body.x+59,py+3,cw-64,nh-9);
      shape(bubble,(w,h)=>octagon(w,h,4),'#b99256');
      shape(inset(bubble,1),(w,h)=>octagon(w,h,3),'#fff0c9');
      shape(rect(bubble.x-5,bubble.y+bubble.h/2-4,6,8),()=>[[6,0],[6,8],[0,4]],'#fff0c9');
      text(NPC[npc],bubble.x+8,bubble.y+15,10,'#886338',{weight:800});
      paragraph(line,rect(bubble.x+8,bubble.y+24,bubble.w-14,0),12,'#584229',16.8,600);
      ctx.restore();py+=nh+10;
    }
    const wallet=rect(body.x+3,py,cw-6,33);
    fill(wallet,'#354c32');fill(inset(wallet,2),'#4c6842');
    text('累计金币',wallet.x+9,py+17,13,'#f4e6ba',{weight:900});
    image('coin',rect(wallet.x+wallet.w-47,py+7,18,18));
    text(state.profile.gold,wallet.x+wallet.w-12,py+17,20,'#fff0c4',{align:'right',weight:900});
    py+=43;
    text(a.passed?r.index===LEVELS.length-1?'全部 '+LEVELS.length+' 关已通关。':'下一关继续学习新玩法。':'本局已使用的道具已退回背包。',body.x+2,py+9,12,'#695337',{weight:500});
    if(r.index){
      const info=[r.revives?'已救援 '+r.revives+' 次 · 最高两星':'',r.assisted?'保护局':'',
        (a.bonusConnected||a.sim?.bonusConnected)?'蓄水槽 +80 分':''].filter(Boolean);
      if(info.length)text(info.join('　'),body.x+2,py+29,12,'#597646',{weight:750});
    }
    ctx.restore();
    rule(footer.x,footer.y-10,footer.w,'#b79a62',true);
    const bw=(footer.w-8)/2;
    button(rect(footer.x,footer.y,bw,footer.h),'retry','重试本关','wood',12);
    const supply=state.campaign.supplyEligible();
    const failedShop=!a.passed&&shopOpen(state.profile)&&r.level.id>=6;
    button(rect(footer.x+bw+8,footer.y,bw,footer.h),a.passed?'next':supply?'supply':failedShop?'failed-shop':'next',
      a.passed?(r.index===LEVELS.length-1?'返回小铺':'下一关'):supply?'救援补给':failedShop?'补给后重试':'下一关',
      'green',10,!a.passed&&!supply&&!failedShop);
    return;
  }
  if(type==='restart') {
    const b=panel(293), y=heading(b,'重玩本关？');
    const seal=rect(centerX(b)-26,y+8,52,52);
    shape(seal,gear,gradient(seal,['#eed6a0','#cfa96c']));
    text('↻',centerX(b),seal.y+26,34,'#694b2d',{align:'center',weight:900});
    text('第 '+String(state.round.level.id).padStart(2,'0')+' 关 · '+state.round.level.name,centerX(b),y+81,17,'#5b422b',{align:'center',weight:900});
    paragraph('重新开始后，当前铺设进度、计时与技能次数将重置。'+
      (state.round.result?.committed?'已结算的奖励与道具消耗保持不变。':'本局已使用的道具将退回背包。'),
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
      text('游戏声音关闭时，各声音通道均静音。',centerX(b),y+151,12,'#745636',{align:'center'});
    button(rect(b.x+18,b.y+b.h-57,b.w-36,40),'close',inLevel?'继续游戏':'回到村庄','wood',inLevel?11:4);
    return;
  }
  drawCampaign(p,art,state,state.campaign,ui,{panel,heading,button,scroll});
}

module.exports={ overlays };
