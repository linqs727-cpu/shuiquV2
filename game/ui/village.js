const {rect,inset,centerX,shifted,craft,octagon}=require('./paint');
const {clamp,LEVELS}=require('../shared/rules');
const {nextIndex,shopOpen,rankOpen}=require('../shared/progress');
const {VILLAGE_WIDTH,VILLAGE_LANDMARKS}=require('../scenes/art');

const icon=n=>'icon_'+String(n).padStart(2,'0');
const bump=(period,now)=>.5-.5*Math.cos(Math.PI*(now%(period*2))/period);
const artId=action=>action==='daily-chest'?'free-supply':action;
// Align using the visible artwork inside the approved PNG's transparent margins.
const TITLE_ART={left:101,top:138,width:1972,height:456,imageWidth:2172,imageHeight:724};

function homeLayout(m){
  const b=m.stage;
  const mapScale=b.w/VILLAGE_WIDTH;
  const small=m.w<=350;
  const header=rect(m.x+Math.max(12,m.w*.04),m.safeTop+10,m.w-Math.max(24,m.w*.08),40);
  const titleY=header.y+(small?68:75);
  const margin=Math.max(12,m.w*.046);
  const panelH=small?112:124;
  const questY=b.h-m.safeBottom-12-panelH;
  const lift=clamp(Math.round((b.h-420)*.05),8,20);
  const quest=rect(m.x+margin,questY-lift,m.w-2*margin,panelH);
  const top=titleY+(small?32:38);
  const bottom=questY-15;
  const span=Math.max(1,bottom-top);
  const signH=small?26:28;
  const upperY=top+span*.38;
  const lowerY=bottom-signH-2;
  const supplyY=upperY+signH+clamp((lowerY-upperY-signH)*.19,38,54);
  const lowerTop=supplyY+signH+10;
  const positions={
    shop:[.284,upperY,top,.37],
    bag:[.743,upperY,top,.36],
    levels:[.274,lowerY-lift,lowerTop,.43],
    rank:[.745,lowerY-lift,lowerTop,.35],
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
  const {plate,shape}=p, plot=plots[artId(action)];
  const [baseW,baseH]=VILLAGE_LANDMARKS[artId(action)],w=baseW*plot.scale*mapScale,h=baseH*plot.scale*mapScale;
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

function villageDetails(p,layout,state,now,supply){
  const {ctx,fill}=p,{plots,mapScale:scale,b}=layout;
  const x=plots.shop.x-20*plots.shop.scale;
  const y=plots.shop.y-100*plots.shop.scale;
  const t=state.reduceMotion||state.overlay!=='home'?1500:now;
  const pixel=(px,py,w,h,color)=>fill(rect(Math.round(px*scale),Math.round(py*scale),
    Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))),color);
  ctx.save();
  for(let i=0;i<4;i++){
    const age=((t+i*740)%3000)/3000, size=2+2*age;
    const left=x-16*age,top=y-age*35;
    ctx.globalAlpha=(.72-.57*age)*Math.min(1,age*14);
    pixel(left,top,size*3,size*2,'#f4efd4');
    pixel(left+size*.5,top-size*.7,size*2,size*3,'#fff6db');
  }
  for(let i=0;i<14;i++){
    const streamY=(23+37*i+t*.019)%(b.h/scale),streamX=11+12*Math.sin(streamY/44)+6*Math.sin(streamY/18);
    if(Math.abs(streamY-plots.shop.y-4)<13)continue;
    ctx.globalAlpha=.35+.35*bump(620,t+i*230);
    pixel(streamX-4+i%4,streamY,5+i%3,1,'#d5fff0');
    pixel(streamX,streamY+3,4,1,'#91e1d8');
  }
  ctx.globalAlpha=1;
  for(const [i,id] of ['shop','bag','rank'].entries()){
    if(state.profile.rewards.length<5+i*5)continue;
    const plot=plots[id],phase=t/1000+i*2,wing=1+Math.round(2*Math.abs(Math.sin(phase*6)));
    const bx=plot.x+(i===1?-1:1)*(19+11*Math.cos(phase)), by=plot.y-(i===2?9:104)*plot.scale+7*Math.sin(phase*1.4);
    const color=i%2?'#74e8dd':'#ffc057';
    pixel(bx-1-wing,by,wing,3,color);pixel(bx+1,by,wing,3,color);
    pixel(bx-wing,by-2,2,2,i%2?'#dbfff6':'#fff0b1');pixel(bx+wing-1,by-2,2,2,color);
    pixel(bx,by,1,4,'#614730');
  }
  if(supply==='ready'){
    const chest=plots['free-supply'];
    for(const [dx,dy] of [[-34,-26],[33,-15],[22,-42]]){
      const sx=chest.x+dx*chest.scale,sy=chest.y+dy*chest.scale;
      ctx.globalAlpha=.62+.38*bump(700,t+dx*20);
      pixel(sx-2,sy,5,1,'#fff097');pixel(sx,sy-2,1,5,'#fff9cf');
    }
  }
  ctx.restore();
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
  text(level?'第 '+String(level.id).padStart(2,'0')+' 关 · '+level.name:'所有关卡都过了',x,inner.y+13,13,'#fff1c8',{weight:900});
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
  plate(proceed,target==null?'再玩一关':profile.cleared?'继续闯关':profile.introSeen?'继续教学':'开始游戏',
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
  const cleared=profile.rewards.length;
  const growth=cleared>=50?4:cleared>=30?3:cleared>=10?2:cleared>=1?1:0;
  const {ground,layers}=art.village(growth,artHeight,plots,Math.round(b.w*m.ratio));
  const id=artId(ui.lastHotspot);
  const lift=state.reduceMotion?0:Math.round(3*ui.hotspotAlpha);
  const pixel=value=>Math.round(value*m.ratio)/m.ratio;
  ctx.save();ctx.beginPath();ctx.rect(0,0,b.w,b.h);ctx.clip();
  ctx.imageSmoothingEnabled=false;ctx.drawImage(ground,0,0,pixel(b.w),pixel(artHeight*mapScale));
  for(const [key,{canvas,x,y,width,height}] of Object.entries(layers)){
    const offset=key===id?lift:0;
    const left=pixel(x*mapScale),top=pixel(y*mapScale-offset);
    ctx.drawImage(canvas,left,top,pixel((x+width)*mapScale)-left,pixel((y+height)*mapScale-offset)-top);
  }
  fill(b,gradient(b,[[0,'#19331d58'],[.20,'#293b2118'],[.42,'#0000'],[.80,'#0000'],[1,'#19332178']]));
  const light=ctx.createRadialGradient(b.w*.67,titleY,0,b.w*.67,titleY,b.w*.53);
  light.addColorStop(0,'#ffe7a825');light.addColorStop(1,'#ffe7a800');
  ctx.save();ctx.globalAlpha=state.reduceMotion?.62:.40+bump(8000,now)*.45;fill(b,light);ctx.restore();

  const shopUnlocked=shopOpen(profile);
  const supply=state.campaign.dailyChestStatus();
  const locations=[
    ['levels','农田关卡',8,'#78974c'],
    ['shop','杂货铺',5,'#b76f43',!shopUnlocked],
    ['bag',shopUnlocked?'仓库 '+profile.bag.filter(Boolean).length+'/'+profile.capacity:'仓库',6,'#76956c',!shopUnlocked],
    ['rank','排行榜',7,'#c3984b',!rankOpen(profile)],
    ['daily-chest',supply==='ready'?'每日补给':supply==='claimed'?'今日已领':'免费领取',15,'#c68e43',supply==='locked'],
  ];
  const active=locations.some(([action])=>action===ui.lastHotspot)?layers[id]:null;
  if(active&&ui.hotspotAlpha>0){
    const {x,y,scale}=plots[id], [w,h]=VILLAGE_LANDMARKS[id];
    ctx.save();ctx.globalAlpha=ui.hotspotAlpha*.85;
    const glow=ctx.createRadialGradient(x*mapScale,(y-h*scale*.48)*mapScale,0,x*mapScale,
      (y-h*scale*.48)*mapScale,w*scale*mapScale*.54);
    glow.addColorStop(0,'#fff2b830');glow.addColorStop(1,'#fff2b800');fill(b,glow);
    ctx.restore();
  }
  villageDetails(p,layout,state,now,supply);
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
  const visibleWidth=Math.min(small?212:270,m.w*(small?.66:.69));
  const scale=visibleWidth/TITLE_ART.width;
  const logoTop=header.y+header.h+8;
  const logoBottom=logoTop+TITLE_ART.height*scale;
  const imageBox=rect(centerX(b)-(TITLE_ART.left+TITLE_ART.width/2)*scale,logoTop-TITLE_ART.top*scale,
    TITLE_ART.imageWidth*scale,TITLE_ART.imageHeight*scale);
  image('villageTitle',imageBox);
  const subtitle='连通水渠，灌溉农田';
  const subtitleY=Math.round(logoBottom+(small?13:16)),subtitleSize=12;
  const subtitleEdge=p.width(subtitle,subtitleSize)/2+11;
  text(subtitle,centerX(b),subtitleY,subtitleSize,'#f7e5b9',{align:'center',shadow:'#34452a'});
  rule(centerX(b)-subtitleEdge-26,subtitleY,26,'#e4c484be');
  rule(centerX(b)+subtitleEdge,subtitleY,26,'#e4c484be');
  drawQuest(p,ui,state,layout);
  ctx.restore();
}

module.exports={drawHome};
