const {rect,inset,centerX,shifted,craft,octagon}=require('./paint');
const {clamp,LEVELS}=require('../shared/rules');
const {nextIndex,shopOpen,rankOpen}=require('../shared/progress');
const {VILLAGE_WIDTH,VILLAGE_LANDMARKS}=require('../scenes/art');

const icon=n=>'icon_'+String(n).padStart(2,'0');
const bump=(period,now)=>.5-.5*Math.cos(Math.PI*(now%(period*2))/period);

function homeLayout(m){
  const b=m.stage;
  const mapScale=b.w/VILLAGE_WIDTH;
  const small=m.w<=350;
  const header=rect(m.x+Math.max(12,m.w*.04),m.safeTop+10,m.w-Math.max(24,m.w*.08),40);
  const titleY=header.y+(small?68:75);
  const margin=Math.max(12,m.w*.046);
  const panelH=small?112:124;
  const quest=rect(m.x+margin,b.h-m.safeBottom-12-panelH,m.w-2*margin,panelH);
  const top=titleY+(small?32:38);
  const bottom=quest.y-15;
  const span=Math.max(1,bottom-top);
  const signH=small?26:28;
  const upperY=top+span*.38;
  const lowerY=bottom-signH-2;
  const supplyY=upperY+signH+clamp((lowerY-upperY-signH)*.19,38,54);
  const lowerTop=supplyY+signH+10;
  const positions={
    shop:[.284,upperY,top,.37],
    bag:[.743,upperY,top,.36],
    levels:[.274,lowerY,lowerTop,.43],
    rank:[.745,lowerY,lowerTop,.35],
    'free-supply':[.514,supplyY,upperY+signH+8,.18],
  };
  const plots={};
  for(const [id,[cx,y,minimum,maxW]] of Object.entries(positions)){
    const [w,h]=VILLAGE_LANDMARKS[id];
    const scale=Math.max(.18,Math.min(.99,maxW*b.w/mapScale/w,(y-minimum+3)/mapScale/h));
    plots[id]={x:cx*VILLAGE_WIDTH,y:y/mapScale,scale};
  }
  return {b,mapScale,small,header,titleY,quest,signH,plots};
}

function drawVillageSpot(p,ui,{mapScale,signH,plots,small},action,label,symbol,accent,locked=false){
  const {plate,shape}=p, plot=plots[action];
  const [baseW,baseH]=VILLAGE_LANDMARKS[action],w=baseW*plot.scale*mapScale,h=baseH*plot.scale*mapScale;
  const x=plot.x*mapScale,y=plot.y*mapScale;
  const labelSize=small?11:12, pressed=ui.pressed===action;
  const signW=Math.max(64,p.width(label,labelSize,800)+28);
  const sign=rect(x-signW/2,y+1,signW,signH);
  for(const post of [sign.x+9,sign.x+sign.w-14]){
    shape(rect(post,sign.y+sign.h-6,5,11),(w,h)=>[[0,0],[w,0],[w,h-1],[1,h],[0,h-1]],'#6f5131');
  }
  plate(sign,label,{kind:locked?'wood':'plank',icon:locked?'lock':icon(symbol),iconSize:15,size:labelSize,pressed,disabled:locked});
  if(locked)return;
  p.fill(rect(sign.x+5,sign.y+7,2,signH-14),accent);
  const hitW=Math.max(w,signW);
  ui.hit(action,rect(x-hitW/2,y-h,hitW,h+signH+3));
}

function drawQuest(p,ui,state,{quest,small}){
  const {fill,image,text,plate,shape,gradient,rule}=p;
  const profile=state.profile;
  const target=nextIndex(profile),level=LEVELS[target];
  shape(shifted(quest,0,4),craft,'#233e2eaa');
  shape(quest,craft,'#533a28');
  const wood=inset(quest,3);
  shape(wood,craft,gradient(wood,['#916841','#6e5033']));
  rule(quest.x+11,quest.y+4,quest.w-22,'#bc965d');
  const inner=rect(quest.x+10,quest.y+9,quest.w-20,55);
  shape(inner,(w,h)=>octagon(w,h,3),'#513b29b0');
  const x=inner.x+8,right=inner.x+inner.w-8;
  text(level?'第 '+String(level.id).padStart(2,'0')+' 关 · '+level.name:'全部关卡已完成',x,inner.y+13,13,'#fff1c8',{weight:900});
  rule(x,inner.y+24,right-x,'#a8865766');
  const preview=rect(right-60,inner.y+28,60,24);
  const settlement=profile.checkpoint?rect(preview.x-66,preview.y,61,24):null;
  const railRight=(settlement||preview).x-9;
  text(profile.rewards.length+' / '+LEVELS.length+' 关',x,inner.y+36,10,'#f4dfaf',{weight:800});
  const progress=rect(x,inner.y+45,railRight-x,5);
  fill(progress,'#ab8654');fill(inset(progress,1),'#463728');
  if(profile.rewards.length)fill(rect(progress.x+1,progress.y+1,(progress.w-2)*Math.min(1,profile.rewards.length/LEVELS.length),3),'#9fbc70');
  for(const [box,action,label] of [[preview,'preview','地形预览'],[settlement,'result','上局结算']]){
    if(!box)continue;
    plate(box,label,{kind:'restart',size:10,pressed:ui.pressed===action});
    ui.hit(action,box);
  }
  const proceed=rect(quest.x+11,quest.y+70,quest.w-22,quest.h-81);
  plate(proceed,target==null?'选择复耕关卡':profile.cleared?'继续闯关':profile.introSeen?'继续教学':'开始游戏',
    {kind:'green',size:small?17:19,icon:icon(9),iconSize:22,shiftLabel:-6,spacing:1,pressed:ui.pressed==='continue'});
  image(icon(10),rect(proceed.x+proceed.w-28,proceed.y+(proceed.h-18)/2,18,18));
  ui.hit('continue',proceed);
}

function drawHome(p,art,m,state,ui,now){
  const {ctx,fill,image,text,shape,gradient,rule}=p;
  const profile=state.profile;
  const layout=homeLayout(m);
  const {b,header,titleY,small,mapScale,plots}=layout;
  const artHeight=Math.ceil(b.h/mapScale);
  const {canvas,layers}=art.village(profile.cleared,artHeight,plots);
  ctx.save();ctx.beginPath();ctx.rect(0,0,b.w,b.h);ctx.clip();
  ctx.imageSmoothingEnabled=false;ctx.drawImage(canvas,0,0,b.w,artHeight*mapScale);
  fill(b,gradient(b,[[0,'#152e236e'],[.20,'#293b2120'],[.42,'#0000'],[.80,'#0000'],[1,'#172e25a0']]));
  const light=ctx.createRadialGradient(b.w*.67,titleY,0,b.w*.67,titleY,b.w*.53);
  light.addColorStop(0,'#ffe7a825');light.addColorStop(1,'#ffe7a800');
  ctx.save();ctx.globalAlpha=state.reduceMotion?.62:.40+bump(8000,now)*.45;fill(b,light);ctx.restore();

  const shopUnlocked=shopOpen(profile);
  const free=['time','cross'].filter(id=>state.campaign.freeEligible(id)).length;
  const locations=[
    ['levels','农田关卡',8,'#78974c'],
    ['shop','杂货铺',5,'#b76f43',!shopUnlocked],
    ['bag',shopUnlocked?'仓库 '+profile.bag.filter(Boolean).length+'/'+profile.capacity:'仓库',6,'#76956c',!shopUnlocked],
    ['rank','排行榜',7,'#c3984b',!rankOpen(profile)],
    ['free-supply',free?'免费领取 '+free:'免费领取',15,'#568c9e',!free],
  ];
  const active=locations.some(([id])=>id===ui.lastHotspot)?layers[ui.lastHotspot]:null;
  if(active&&ui.hotspotAlpha>0){
    ctx.save();ctx.globalAlpha=ui.hotspotAlpha;
    if(typeof ctx.filter==='string')ctx.filter='brightness(1.14) drop-shadow(0 0 1.5px #f2d28999)';
    ctx.drawImage(active,0,0,b.w,artHeight*mapScale);ctx.restore();
  }
  locations.forEach(args=>drawVillageSpot(p,ui,layout,...args));

  const stars=Object.values(profile.bestByLevel).reduce((sum,record)=>sum+record.stars,0);
  const starBadge=rect(header.x,header.y+1,38,38);
  shape(shifted(starBadge,0,2),octagon,'#233a2b');
  shape(starBadge,octagon,'#c9a768');
  shape(inset(starBadge,2),octagon,'#344933');
  image('star_lit_58',inset(starBadge,4));
  const starLabelX=starBadge.x+starBadge.w+7;
  text('累计星数',starLabelX,header.y+11,12,'#fff0c4',{weight:800,shadow:'#253720'});
  text(stars+' / '+LEVELS.length*3,starLabelX,header.y+29,15,'#f6d693',{weight:900,shadow:'#253720'});
  const settingsW=72;
  const settings=rect(header.x+header.w-settingsW,header.y,settingsW,40);
  const gold=String(profile.gold),goldSize=14,coinSize=18,coinGap=4;
  const walletContentW=coinSize+coinGap+p.width(gold,goldSize,900);
  const walletW=Math.max(50,Math.ceil(walletContentW)+18);
  const wallet=rect(settings.x-10-walletW,header.y+3,walletW,34);
  shape(wallet,craft,'#aa995d');shape(inset(wallet,2),craft,'#263d30');
  const coinX=centerX(wallet)-walletContentW/2;
  image('coin',rect(coinX,wallet.y+(wallet.h-coinSize)/2,coinSize,coinSize));
  text(gold,coinX+walletContentW,wallet.y+wallet.h/2,goldSize,'#f6d693',{weight:900,align:'right'});

  const settingsFace=ui.pressed==='settings'?shifted(settings,0,2):settings;
  shape(shifted(settings,0,2),craft,'#233a2b');
  shape(settingsFace,craft,'#c9a768');
  const settingsInside=inset(settingsFace,2);
  shape(settingsInside,craft,gradient(settingsInside,['#405c37','#2a422e']));
  const settingsLabel='设置',labelSize=13,gearSize=20,labelGap=5;
  const contentX=centerX(settingsFace)-(p.width(settingsLabel,labelSize,900)+gearSize+labelGap)/2;
  image(icon(19),rect(contentX,settingsFace.y+(settingsFace.h-gearSize)/2,gearSize,gearSize));
  text(settingsLabel,contentX+gearSize+labelGap,settingsFace.y+settingsFace.h/2,labelSize,'#fff0c4',{weight:900});
  ui.hit('settings',settings);
  text('水渠大作战',centerX(b),titleY,clamp(m.w*.096,28,43),'#fff1c7',{
    weight:900,align:'center',spacing:small?2:3,shadows:[[0,5,'#313e27'],[0,3,'#6f4f31'],[2,2,'#59422c'],[-1,1,'#59422c']],
  });
  const subtitle='连通水渠，灌溉农田';
  const subtitleY=titleY+(small?24:29),subtitleSize=12;
  const subtitleEdge=p.width(subtitle,subtitleSize)/2+11;
  text(subtitle,centerX(b),subtitleY,subtitleSize,'#f7e5b9',{align:'center',shadow:'#34452a'});
  rule(centerX(b)-subtitleEdge-26,subtitleY,26,'#e4c484be');
  rule(centerX(b)+subtitleEdge,subtitleY,26,'#e4c484be');
  drawQuest(p,ui,state,layout);
  ctx.restore();
}

module.exports={drawHome};
