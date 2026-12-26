const {rect,inset,centerX,craft,octagon}=require('./paint');
const {LEVELS,sourceEntries,levelTerrain,landCount}=require('../shared/rules');
const {ROLES,unlockedItem,itemArt,getItem}=require('../shared/catalog');
const {levelTip,levelChallenge}=require('../shared/level-copy');
const {replacementNeed,DAILY_CHEST_GOLD}=require('../shared/progress');
const {reviveSeconds,REVIVES_PER_ROUND,todayKey}=require('../scenes/campaign');

const TITLES={challenge:'好友邀请',preview:'地形预览',revive:'还差一点',supply:'重试补给','free-supply':'额外补给',
  'daily-chest':'每日补给',reward:'领取道具',ad:'正在加载广告'};
const LEVEL_NAME=l=>'第 '+String(l.id).padStart(2,'0')+' 关  '+l.name;

function drawCampaign(p,art,state,view,ui,{panel,heading,button,scroll}){
  const type=state.overlay,title=TITLES[type];
  if(!title)return;
  const {ctx,fill,shape,text,image,gradient,paragraph,plate}=p;
  const profile=state.profile,r=state.round,notice=state.notice;
  const available=kind=>view.adAvailable(kind);
  const h={challenge:245,preview:660,revive:available('rewarded')?365:330,
    supply:420,'free-supply':390,'daily-chest':306,reward:430,ad:190}[type];
  const b=panel(h), y=heading(b,title,{close:type==='ad'?null:'close'});
  const x=b.x+16,w=b.w-32,bottom=b.y+b.h-16;
  const row=(y,h=39)=>rect(x,y,w,h);
  const split=(y,i,n,h=39,gap=7)=>rect(x+i*((w-gap*(n-1))/n+gap),y,(w-gap*(n-1))/n,h);
  const footer=(label,action,disabled=false)=>button(row(bottom-41,41),action,label,'green',null,disabled);
  const copy=(str,y,options={})=>paragraph(str,rect(x,y,w,0),options.size||13,options.color||'#6c5134',options.line||19,options.weight||650,options.align||'left');
  const tile=(box,selected=false)=>{shape(box,craft,selected?'#7b9154':'#b69359');shape(inset(box,1),craft,gradient(box,selected?['#e2ebbc','#bdce93']:['#faebc5','#e6c890']));};
  const scrolling=(start,natural,draw,end=bottom-48)=>{
    const box=rect(x,start,w,Math.max(0,end-start));
    const top=scroll(box,natural);
    ui.hitClip=box;draw(top);ui.hitClip=null;ctx.restore();
  };
  function bagRow(y,chosen){
    const n=6;
    for(let i=0;i<n;i++){
      const box=split(y,i,n,50,5),item=getItem(profile.bag[i]),locked=i>=profile.capacity;
      plate(box,'',{kind:chosen.includes(i)?'green':'wood',disabled:locked});
      if(item){
        image(itemArt(item),rect(centerX(box)-14,box.y+2,28,29));
        text(item.name,centerX(box),box.y+40,9,'#62462a',{align:'center',weight:850});
        ui.hit('reward-slot',box,i);
      }else text(locked?'锁':'空',centerX(box),box.y+24,12,'#886b47',{align:'center'});
    }
  }
  function itemCard(box,item,action,detail,desc,disabled){
    tile(box);
    const stock=rect(box.x+7,box.y+9,34,35);
    image(itemArt(item),stock);
    text(item.name,box.x+47,box.y+18,13,'#5c4228',{weight:900});
    paragraph(desc,rect(box.x+47,box.y+29,box.w-51,0),10,'#74583b',13,650);
    button(rect(box.x+7,box.y+box.h-33,box.w-14,27),action,detail,'green',null,disabled,item.id);
  }

  if(type==='challenge'){
    const {level,stars}=state.shareChallenge,unlocked=level-1<=profile.unlocked;
    copy(LEVEL_NAME(LEVELS[level-1]),y+9,{size:17,weight:900});
    copy('好友在这关拿到了 '+stars+' 星。',y+42);
    if(!unlocked)copy('这关还没解锁，先从村庄继续闯关吧。',y+72,{size:12});
    footer(unlocked?'挑战本关':'返回村庄',unlocked?'challenge-enter':'close');
    return;
  }
  if(type==='preview'){
    const i=state.previewIndex||0,l=LEVELS[i],{canvas:preview,labels}=art.preview(i);
    const start=y+3, end=bottom-48, mapY=60, noteLine=16;
    const columns=5, rowHeight=31, buttonHeight=26;
    const tip=levelTip(l)||'';
    const challenge='三星挑战 · '+levelChallenge(l);
    const tipHeight=p.wrap(tip,w,11,650).length*noteLine;
    const challengeHeight=p.wrap(challenge,w,11,850).length*noteLine;
    const belowMap=8+tipHeight+4+challengeHeight+12;
    const mapSpace=end-start-mapY;
    const maxMapHeight=Math.max(1,mapSpace*.6,mapSpace-belowMap-buttonHeight-4);
    const aspect=preview.height/preview.width;
    const size=Math.min(270,w-14,maxMapHeight/aspect),mapH=size*aspect;
    const tipY=mapY+mapH+8;
    const challengeY=tipY+tipHeight+4;
    const gridY=mapY+mapH+belowMap;
    const gridHeight=(Math.ceil(LEVELS.length/columns)-1)*rowHeight+buttonHeight;
    scrolling(start,gridY+gridHeight+4,top=>{
      copy('看看这关的地形和已有的水渠。',top,{size:12});
      const yName=top+26;
      text(LEVEL_NAME(l),x,yName,16,'#664726',{weight:900});
      text(l.rows+'×'+l.cols+' · 要浇的田 '+landCount(l,levelTerrain(l))+' 格 · '+sourceEntries(l).length+' 处水池入口',x,yName+19,11,'#795b3b');
      const at=centerX(b)-size/2,mapTop=top+mapY,f=size/preview.width;
      ctx.imageSmoothingEnabled=false;
      fill(rect(at-1,mapTop-1,size+2,mapH+2),'#705333');ctx.drawImage(preview,at,mapTop,size,mapH);
      for(const label of labels){
        const tw=p.width(label.text,10,900)+6;
        fill(rect(at+label.x*f-tw/2,mapTop+label.y*f-7,tw,14),'#efd499');
        text(label.text,at+label.x*f,mapTop+label.y*f,10,'#51391f',{align:'center',weight:900});
      }
      copy(tip,top+tipY,{size:11,line:noteLine});
      copy(challenge,top+challengeY,{size:11,line:noteLine,weight:850});
      for(const [j,level] of LEVELS.entries()){
        const buttonY=top+gridY+Math.floor(j/columns)*rowHeight;
        if(buttonY+buttonHeight<start||buttonY>end)continue;
        button(split(buttonY,j%columns,columns,buttonHeight,6),
          'preview-level',String(level.id).padStart(2,'0'),i===j?'green':'wood',null,j>profile.unlocked,j);
      }
    },end);
    button(split(bottom-41,0,2),'close','返回','wood');
    button(split(bottom-41,1,2),'preview-level','下一张地图','green',null,i>=profile.unlocked,i+1);return;
  }
  if(type==='revive'){
    const withAd=available('rewarded'),can=view.reviveEligible();
    const actionY=bottom-44;
    scrolling(y+3,withAd&&notice?217:195,top=>{
      image(ROLES[r.role].id,rect(x+4,top+2,46,58));
      text(Math.round(r.result.rate*100)+'% 的田浇到了',x+59,top+20,23,'#507046',{weight:900});
      text('浇到 60% 就能过关',x+59,top+45,11,'#8c704c',{weight:750});
      fill(row(top+66,9),'#a88651');fill(rect(x+1,top+67,(w-2)*r.result.rate,7),'#7c9b57');
      const benefit=row(top+83,83);tile(benefit,true);
      text('复活后可以',x+9,top+96,14,'#587041',{weight:900});
      paragraph('加 '+reviveSeconds(r)+' 秒，可免费换两段水渠。水渠、材料和道具保留，最多拿两星。',
        rect(x+9,top+111,w-18,0),12,'#5b4a31',18,750);
      const remaining=REVIVES_PER_ROUND-r.revives;
      copy(withAd?'本局已复活 '+r.revives+' / '+REVIVES_PER_ROUND+' 次 · 今日 '+view.dailyStatus().revive+' / 4 次':
        '这局还能免费复活 '+remaining+' / '+REVIVES_PER_ROUND+' 次',top+173,{size:11});
      if(withAd&&notice)copy(notice,top+192,{size:11});
    },actionY-8);
    button(split(actionY,0,2,44),withAd?'revive-ad':'revive-free',withAd?'看广告复活':'免费复活','green',null,!can);
    button(split(actionY,1,2,44),'revive-skip','直接看结果','wood');return;
  }
  if(type==='daily-chest'){
    const ready=view.dailyChestStatus()==='ready';
    const extra=available('rewarded');
    scrolling(y+4,140,top=>{
      const card=row(top,130);
      tile(card,ready);
      image('coin',rect(centerX(card)-18,top+12,36,36));
      text('金币 ×'+DAILY_CHEST_GOLD,centerX(card),top+68,21,'#824b25',{align:'center',weight:900});
      copy(notice||(ready?'每天可免费领取一次。':'今日已领取，明天再来吧。'),top+87,{align:'center'});
    },bottom-(extra?90:49));
    if(extra)button(row(bottom-82,35),'chest-extra','额外补给','wood');
    footer(ready?'领取补给':'返回村庄',ready?'chest-claim':'close');
    return;
  }
  if(type==='free-supply'||type==='supply'){
    const free=type==='free-supply',can=available('rewarded'),ids=free?['time','cross']:['cross','bomb'];
    const counter=view.dailyStatus();
    copy(free?'沙漏和十字水渠每天各能领一次。':'选一样道具，领两个，方便下次再试。',y+8);
    if(!can||notice)copy(notice||'现在还看不了广告。',y+45,{size:12});
    scrolling(y+78,132,top=>{
      for(const [i,id] of ids.entries()){
        const item=getItem(id),open=!free||unlockedItem(profile,id),used=free&&counter[todayKey(id)]>=1;
        itemCard(split(top,i,2,120),item,free?'free-reward':'supply-choice',!open?'尚未解锁':used?'今日已领':'领取 ×'+(free?1:2),
          item.desc,!can||!open||used||(counter.exposures||0)>=12);
      }
    });
    footer('返回','close');return;
  }
  if(type==='reward'){
    const op=state.reward;if(!op)return;
    const need=replacementNeed(profile,op.n),gift=op.kind==='gift',can=gift||available('rewarded');
    copy(getItem(op.id).name+' ×'+op.n,y+8,{size:17,weight:900,color:'#57713f'});
    scrolling(y+42,165,top=>{
      copy(need?'背包装不下了，选 '+need+' 个旧道具腾出位置。':'背包还有空位，可以直接领。',top);
      bagRow(top+47,op.slots);
      if(notice)copy(notice,top+118,{size:12});
    });
    footer(gift?'确认领取':'看完视频领取','reward-confirm',!can||op.slots.length!==need);return;
  }
  copy('正在加载广告，看完会回到游戏。',y+13,{align:'center'});
}

module.exports={drawCampaign};
