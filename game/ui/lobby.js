const {rect,inset,centerX,contains,craft,octagon}=require('./paint');
const {LEVELS,clamp,landCount,levelTerrain}=require('../shared/rules');
const {ROLES,ROLE_LEVEL,ITEMS,ITEM_UNLOCK,EXPAND_PRICES,allowedRoles,fixedRole,getItem,itemArt,unlockedItem}=require('../shared/catalog');
const {nextIndex,pendingGifts}=require('../shared/progress');
const {levelTip,levelChallenge}=require('../shared/level-copy');
const {todayKey}=require('../scenes/campaign');

const TITLES={shop:'村庄杂货铺',bag:'我的背包',prepare:'开工前',levels:'选关',rank:'村庄排行榜'};
const LABEL='#523b27', BODY='#68503a', NOTE='#806540';
const landTotals=LEVELS.map(l=>landCount(l,levelTerrain(l)));
const farm=l=>l.rows+'×'+l.cols+' · 目标田格 '+landTotals[l.id-1]+' 格';
const difficulty=l=>'难度 '+'★'.repeat(l.difficulty||1)+'☆'.repeat(5-(l.difficulty||1));
const levelName=l=>'第 '+String(l.id).padStart(2,'0')+' 关 · '+l.name;
const ico=n=>'icon_'+String(n).padStart(2,'0');
const silhouette=[[33,4],[67,4],[67,10],[77,10],[77,31],[70,31],[70,43],[61,43],[61,49],[78,49],
  [78,56],[89,56],[89,67],[96,67],[96,94],[4,94],[4,67],[11,67],[11,56],[22,56],[22,49],[39,49],
  [39,43],[30,43],[30,31],[23,31],[23,10],[33,10]];

function drawLobby(p,state,ui,viewport){
  const type=state.overlay;
  if(!Object.prototype.hasOwnProperty.call(TITLES,type))return false;
  const {ctx,fill,shape,text,rule,image,gradient,plate,paper,wrap,width}=p;
  const {profile}=state, campaign=state.campaign;
  const small=viewport.width<=380,levels=type==='levels',shop=type==='shop';
  const fixed=shop||type==='prepare'||levels;
  const padding=small?16:22;
  const panelW=Math.min(460,viewport.width-(small?24:36)),w=panelW-padding*2;
  const title=type==='prepare'?'第 '+String(LEVELS[state.target].id).padStart(2,'0')+' 关 · 开工前':TITLES[type];
  const headH=padding+(fixed?47:53);
  const bagH=small?53:59;
  const {safeTop,safeBottom,height}=viewport;
  const available=height-safeTop-safeBottom,capped=Math.min(760,available*.9);
  const bagCount=profile.bag.filter(Boolean).length;
  const start=shop?headH+58:levels?headH+91:fixed?headH:0;
  const contentWidth=w-(fixed?4:0);
  const ink=(value,x,y,size,color=BODY,weight=400,align='left')=>text(value,x,y,size,color,{weight,align});
  const bodyWidth=contentWidth;
  let y=fixed?0:headH;
  const blocks=[];

  function add(h,draw){blocks.push({y,h,draw});y+=h;}
  function gap(h){y+=h;}
  function frame(b,edge,bg,highlight=null,border=1){
    fill(b,edge);fill(inset(b,border),bg);
    if(highlight){rule(b.x+border,b.y+border,b.w-2*border,highlight);rule(b.x+border,b.y+border+1,b.w-2*border,highlight);}
  }
  function lines(value,max,size,line=1.65*size,weight=400,color=BODY){
    return {rows:String(value).split('\n').flatMap(part=>wrap(part,max,size,weight,true)),size,line,weight,color};
  }
  function paragraph(layout,x,top){
    layout.rows.forEach((s,i)=>ink(s,x,top+(i+.5)*layout.line,layout.size,layout.color,layout.weight));
  }
  function prose(value,size=13,line=size*1.65,weight=400,color=BODY){
    const layout=lines(value,bodyWidth,size,line,weight,color);
    add(layout.line*layout.rows.length,(x,top)=>paragraph(layout,x,top));
  }
  function button(box,label,action,{kind='wood',icon,size=16,disabled=false,detail,iconSize=17}={}){
    const pressed=!disabled&&ui.pressed===action&&ui.pressedDetail===detail;
    plate(box,label,{kind,icon:typeof icon==='number'?ico(icon):icon,size,pressed,disabled,iconSize});
    if(!disabled&&action)ui.hit(action,box,detail);
  }
  function cells(x,top,count,gutter,h){
    const cw=(bodyWidth-(count-1)*gutter)/count;
    return Array.from({length:count},(_,i)=>rect(x+i*(cw+gutter),top,cw,h));
  }
  function buttons(spec,height=44,gutter=8){
    add(height,(x,top)=>cells(x,top,spec.length,gutter,height).forEach((b,i)=>button(b,...spec[i])));
  }
  function section(label,hint){
    add(19,(x,top)=>{
      ink(label,x,top+9.5,14,LABEL,800);
      if(hint)ink(hint,x+bodyWidth,top+9.5,11,'#836748',400,'right');
    });
    gap(6);
  }
  function coins(b,label,size=19){
    frame(b,'#33452e','#4b6745','#81945b',2);
    const gold=String(profile.gold),padding=b.h===42?9:12,tx=b.x+b.w-padding;
    ink(label,b.x+padding,b.y+b.h/2,b.h===42?11:13,'#fff0ce',700);
    ink(gold,tx,b.y+b.h/2,size,'#fff0ce',800,'right');
    image('coin',rect(tx-width(gold,size,800)-23,b.y+(b.h-20)/2,20,20));
  }
  function bag(){
    add(bagH,(x,top)=>{
      const picW=small?27:32,picH=small?28:33,size=small?8:9;
      cells(x,top,6,small?3:5,bagH).forEach((b,i)=>{
        const item=getItem(profile.bag[i]),locked=i>=profile.capacity;
        frame(b,locked?'#b7a78b':item?'#9a6a38':'#b48b55',
          locked?'#cebea3':item?'#e2c087':'#ebd6ad',locked?null:'#f7e4b6',2);
        const iconBox=rect(centerX(b)-picW/2,top+(bagH-picH-size-3)/2,picW,picH);
        if(locked)ink('🔒',centerX(b),iconBox.y+picH/2,22,'#9b8461',400,'center');
        else if(item)image(itemArt(item),iconBox);
        else ink('+',centerX(b),iconBox.y+picH/2,22,'#9b8461',600,'center');
        ink(locked?'未解锁':item?.name||'空位',centerX(b),iconBox.y+picH+3+size/2,size,'#715337',800,'center');
      });
    });
  }
  function productRows(goods){
    const outer=small?5:7,pad=small?7:8,inner=small?4:6,artW=small?31:38,artH=small?34:40;
    const buttonSize=small?10:11,nameSize=small?12:13,nameH=small?17:19,buttonH=32;
    const cardW=(bodyWidth-outer)/2;
    for(let i=0;i<goods.length;i+=2){
      const cards=goods.slice(i,i+2).map(g=>{
        const description=lines(g.desc,cardW-2*pad-artW-inner,10,13.5,400,'#76583e');
        return {...g,description,productH:Math.max(artH,nameH+description.rows.length*13.5+(g.limit?15:0))};
      });
      const height=2*pad+Math.max(...cards.map(c=>c.productH))+outer+buttonH;
      add(height,(x,top)=>cards.forEach((c,j)=>{
        const b=rect(x+j*(cardW+outer),top,cardW,height);
        frame(b,c.locked?'#b4a58b':'#ba955d',c.locked?'#dcd0b5':'#f9e8c1',c.locked?null:'#fff1d0',2);
        const imageB=rect(b.x+pad,b.y+pad+(c.productH-artH)/2,artW,artH);
        shape(imageB,(w,h)=>octagon(w,h,6),'#bb9861');
        shape(inset(imageB,1),(w,h)=>octagon(w,h,5),'#e5c58c');
        ctx.save();
        if(c.locked)ctx.globalAlpha=.55;
        image((c.locked?'muted_':'')+itemArt(c.item),inset(imageB,3));
        ctx.restore();
        const tx=imageB.x+artW+inner,ty=b.y+pad;
        ink(c.name||c.item.name,tx,ty+nameH/2,nameSize,c.locked?'#83725e':'#503921',800);
        paragraph(c.description,tx,ty+nameH);
        if(c.limit)ink('每局用一次',tx,ty+nameH+c.description.rows.length*13.5+8,9,'#789055',800);
        button(rect(b.x+pad,b.y+b.h-pad-buttonH,b.w-2*pad,buttonH),c.label,c.action,
          {kind:'green',icon:c.icon,size:buttonSize,disabled:c.disabled,detail:c.item.id,iconSize:15});
      }));
      if(i+2<goods.length)gap(outer);
    }
  }
  function gifts(){
    const pending=pendingGifts(profile);
    if(!pending.length)return;
    gap(8);section('教学送你的道具','');
    productRows(pending.map(id=>({item:getItem(id),name:getItem(id).name+' ×1',desc:'现在不领也可以',
      label:bagCount===profile.capacity?'腾个位置再领':'领取道具',action:'gift-reward',icon:15})));
  }
  function heading(x,top){
    const label=rect(x,top,width(title,18,900)+22+Array.from(title).length*.5,35);
    shape(label,craft,gradient(label,['#e7c78b','#dabc82']));
    text(title,centerX(label),top+17.5,18,'#5e4229',{weight:900,align:'center',spacing:.5,shadow:'#f9e4b7'});
    plate(rect(x+w-29,top+3,29,29),'',{icon:ico(18),iconSize:18,cut:(w,h)=>octagon(w,h,5),pressed:ui.pressed==='close'});
    ui.hit('close',rect(x+w-29,top+3,29,29));
    rule(x,top+40,w,'#b6965f',true);
  }

  let footer;
  const levelOffsets=new Map();
  if(shop){
    gap(8);section('我的背包',bagCount+' / '+profile.capacity+' 格');bag();gap(8);
    const price=EXPAND_PRICES[profile.capacity],canBuySlot=!!price&&profile.gold>=price;
    add(51,(x,top)=>{
      frame(rect(x,top,bodyWidth,51),'#b59b6a','#e4cc9d');
      ink('加大背包',x+9,top+17,13,LABEL,800);
      ink(price?'多放 1 个道具':'最多放 6 个',x+9,top+35,10,'#785b3e');
      const bw=price?82:65;
      const b=rect(x+bodyWidth-bw-9,top+8,bw,35);
      button(b,price?price+' 加一格':'已加满','expand',{size:11,icon:23,iconSize:14,disabled:!canBuySlot});
    });
    gap(12);section('道具货架','解锁后就能买');
    const full=bagCount===profile.capacity;
    productRows(ITEMS.map(item=>{
      const locked=!unlockedItem(profile,item.id),poor=profile.gold<item.price;
      return {item,desc:item.desc,limit:item.once,locked,disabled:locked||full||poor,
        action:'buy',icon:locked?'lock':'coin',
        label:locked?'第 '+ITEM_UNLOCK[item.id]+' 关解锁':item.price+' · '+(full?'背包已满':poor?'金币不足':'购买')};
    }));
    gap(9);
    prose([state.notice,full?'背包装满了，先用掉一个道具再来买。':state.notice?'':'一个道具占一格，同样的也分开放。',
      pendingGifts(profile).length?'教学送的道具可以换掉旧道具领取。背包有空位时也会自动收到。':''].filter(Boolean).join(' '),11,18.15,700,'#577443');
    gifts();
    if(campaign.adAvailable('rewarded')){
      gap(8);section('每日免费补给','自愿看广告');
      const counter=campaign.dailyStatus();
      productRows(['time','cross'].map(id=>{
        const claimed=counter[todayKey(id)]>=1,locked=!unlockedItem(profile,id);
        return {item:getItem(id),name:getItem(id).name+' ×1',desc:'今日 '+Number(claimed)+' / 1 · 两边都能领，同一天只算一次',
          locked,disabled:!campaign.freeEligible(id),
          action:'free-reward',icon:locked?'lock':claimed?25:full?26:17,label:locked?'第 '+ITEM_UNLOCK[id]+' 关解锁':
            claimed?'今日已领':full?'腾个位置再领':'看广告领取'};
      }));
    }
    const fromPrep=state.shopOrigin==='prepare';
    const failed=state.shopOrigin==='result'&&state.target===state.round?.index&&!state.round?.result?.passed;
    footer=[
      [fromPrep?'回到开工前':state.home?'回到村庄':'返回结算','close',{icon:11}],
      [fromPrep?'回到开工前':state.target==null?'选择关卡':failed?'买好再试':'去选角色','shop-continue',{kind:'green',icon:10}],
    ];
  }else if(type==='prepare'){
    const l=LEVELS[state.target],active=ROLES[state.prepRole],fixedRoleIndex=fixedRole(l),allowed=allowedRoles(l);
    gap(7);prose(l.name+' · '+farm(l));gap(8);
    const tip=lines(levelTip(l)||'',bodyWidth-18,12,18,400,'#634729');
    const stars=lines('三星挑战：'+levelChallenge(l)+' · '+difficulty(l),bodyWidth-18,12,18,400,'#634729');
    const briefH=16+(tip.rows.length+stars.rows.length)*18;
    add(briefH,(x,top)=>{
      frame(rect(x,top,bodyWidth,briefH),'#b18b54','#e7d3a6');
      paragraph(tip,x+9,top+8);
      paragraph(stars,x+9,top+8+tip.rows.length*18);
    });
    gap(8);section(fixedRoleIndex==null?'选择角色':'本关固定角色','开局后就不能换了');
    const portraitH=small?60:clamp(viewport.width*.17,56,91),cardH=portraitH+(small?42:44);
    add(cardH,(x,top)=>cells(x,top,4,small?4:5,cardH).forEach((b,i)=>{
      const role=ROLES[i],known=allowed.includes(i),selected=state.prepRole===i;
      const restricted=known&&fixedRoleIndex!=null&&fixedRoleIndex!==i,offset=small?4:5;
      ctx.save();if(restricted)ctx.globalAlpha*=.7;
      frame(b,selected?'#67834e':known?'#b69363':'#b6a37a',selected?'#dce5bd':known?'#f8e6bf':'#e3d4af',
        selected?'#91ac68':known?'#fff0d0':'#f1e3c4',2);
      const face=rect(b.x+offset,b.y+offset,b.w-2*offset,portraitH);
      if(known){
        fill(face,gradient(face,['#b8a174','#d6b984']));
        image(role.id,face,'cover',.19);
      }else{
        frame(face,'#b3a17a',gradient(face,['#d5c8a4','#c6b58e']));
        for(let dy=2;dy<face.h-1;dy+=6)rule(face.x+1,face.y+dy,face.w-2,'#c2b69523');
        const person=rect(centerX(face)-face.w*.345,face.y+face.h*.10,face.w*.69,face.h*.8);
        shape(person,(w,h)=>silhouette.map(([a,b])=>[w*a/100,h*b/100]),'#8c866b');
      }
      ink(known?role.name:'待解锁',centerX(b),face.y+face.h+10,known?13:12,known?'#44311f':'#8a785a',800,'center');
      ink(known?role.job:'第 '+ROLE_LEVEL[i]+' 关',centerX(b),face.y+face.h+26,10,known?'#70563d':'#8f8064',400,'center');
      if(selected){
        const badge=rect(b.x+b.w-23,b.y+6,19,19);
        shape(badge,(w,h)=>octagon(w,h,3),'#f8e6bf');shape(inset(badge,1),(w,h)=>octagon(w,h,2),'#426b48');
        ink('✓',centerX(badge),badge.y+9.5,11,'#fff1d1',900,'center');
      }
      ctx.restore();
      if(known&&fixedRoleIndex==null)ui.hit('prep-role',b,i);
    }));
    gap(6);
    const skill=lines(active.desc,bodyWidth-55,11,15.4,400,'#6b5239');
    const skillH=16+18+skill.line*skill.rows.length;
    add(skillH,(x,top)=>{
      frame(rect(x,top,bodyWidth,skillH),'#b49765','#e3d4a6');
      image(active.icon,rect(x+9,top+(skillH-29)/2,29,29));
      ink(active.name+' · '+active.skill,x+46,top+16,12,'#486546',800);
      paragraph(skill,x+46,top+26);
    });
    gap(12);section('本关背包',bagCount+' / '+profile.capacity+' 格');
    bag();gap(8);prose('背包里的道具都会带进这关。点「开始本关」前不会计时。',11,18.15,400,NOTE);gap(8);
    add(38,(x,top)=>coins(rect(x,top,bodyWidth,38),'剩余金币'));gap(4);
    footer=[['返回商店','shop',{icon:5}],['开始本关','prep-start',{icon:9,kind:'green'}]];
  }else if(type==='bag'){
    section('背包里的道具',bagCount+' / '+profile.capacity+' 格');
    bag();gap(8);prose('背包里的道具会带进下一局，用掉一个就空出一格。');gap(8);
    const items=[...new Set(profile.bag.filter(Boolean))].map(getItem);
    for(const [i,item] of items.entries()){
      const desc=lines(item.desc,bodyWidth-52,10,13.5,400,'#785b3e'),h=Math.max(44,30+desc.rows.length*13.5);
      add(h,(x,top)=>{
        frame(rect(x,top,bodyWidth,h),'#b69864','#e8d0a3');
        image(itemArt(item),rect(x+7,top+(h-30)/2,30,30));
        ink(item.name+' ×'+profile.bag.filter(id=>id===item.id).length,x+45,top+14,12,'#664a2d',800);
        paragraph(desc,x+45,top+22);
      });
      if(i+1<items.length)gap(6);
    }
    if(!items.length)prose('背包空了，可以去杂货铺买道具。',11,18.15,400,NOTE);
    gifts();
    if(state.notice){gap(7);prose(state.notice,11,18.15,800,NOTE);}
    gap(16);buttons([['回到村庄','close',{icon:4}],['前往商店','shop',{icon:5,kind:'green'}]]);
  }else if(type==='levels'){
    const selected=nextIndex(profile);
    for(const [i,l] of LEVELS.entries()){
      const locked=i>profile.unlocked,active=i===selected,best=profile.bestByLevel[l.id];
      if(state.levelFilter&&(locked||best?.stars===3))continue;
      const badge=locked?'':active?'当前关卡':best?.stars===3?'★ 三星':best?.stars?'★'.repeat(best.stars):'';
      const badgeW=badge?width(badge,11,800)+14:0;
      const height=46;
      levelOffsets.set(i,y);
      add(height,(x,top)=>{
        const b=rect(x,top,bodyWidth,height);
        plate(b,'',{kind:active?'green':'wood',disabled:locked,pressed:ui.pressed==='level-enter'&&ui.pressedDetail===i});
        ctx.save();if(locked)ctx.globalAlpha=.8;
        const mid=top+height/2;
        ink(levelName(l),x+12,mid,15,locked?'#70654f':active?'#fff4d3':'#4c301a',800);
        if(badge){
          const tag=rect(x+bodyWidth-36-badgeW,mid-9,badgeW,18);
          shape(tag,(w,h)=>octagon(w,h,3),active?'#f0d287':best?.stars===3?'#ffde83':'#e3c697');
          ink(badge,centerX(tag),mid,11,'#684421',800,'center');
        }
        image(locked?'lock':'next',rect(x+bodyWidth-30,mid-9.5,19,19));
        ctx.restore();
        if(!locked)ui.hit('level-enter',b,i);
      });
      gap(8);
    }
    if(!levelOffsets.size)prose('已解锁的关卡都拿到三星了。',13,25,750);
    footer=[[state.home?'回到村庄':'返回结算','close',{icon:4,size:13}],
      ['排行榜','rank',{icon:7,size:13}]];
  }else if(type==='rank'){
    if(campaign.friendRankingAvailable){
      const friends=state.rankScope==='friends';
      buttons([['微信好友','rank-scope',{size:13,kind:friends?'green':'wood',detail:'friends'}],
        ['我的成绩','rank-scope',{size:13,kind:friends?'wood':'green',detail:'local'}]],39);
      gap(9);
    }
    if(state.rankScope==='friends')drawFriendRanking();
    else drawLocalRanking();
  }
  function drawFriendRanking(){
    const status=state.friendStatus, ready=status==='ready';
    if(ready){
      const height=Math.max(135,Math.min(318,capped-222));
      add(height,(x,top)=>{
        const box=rect(x,top,bodyWidth,height);
        frame(box,'#bba16c','#f5e6be');
        ink('正在加载好友榜，可点刷新重试',centerX(box),top+height/2,12,NOTE,600,'center');
        campaign.drawFriends(ctx,inset(box,1),viewport.ratio);
      });
      gap(8);
      buttons([['上一页','friend-page',{size:12,detail:-1}],['下一页','friend-page',{size:12,detail:1}]],31);
      gap(8);
      prose('先比累计星数，同星再比通关数、累计最高积分。',11,17,400,NOTE);
    }else{
      const message=status==='loading'?'正在打开好友榜…':
        status==='privacy'?'好友榜需要微信隐私授权。你仍可查看我的成绩。':'暂时读不到好友榜，你可以刷新或查看我的成绩。';
      prose(message,12,20,500,NOTE);
    }
    gap(12);
    buttons([['返回','close',{icon:11,size:13}],['刷新','friend-refresh',{kind:'green',size:13,disabled:status==='loading'}]],39);
  }
  function drawLocalRanking(){
    const progress=state.rankTab!=='single',index=state.rankLevel||1,remote=state.rankRows||[];
    const standard=profile.bestByLevel[index]?.standard;
    const local=progress?(profile.rewards.length?campaign.progressRank():null):standard?{...standard,name:'我',me:true}:null;
    const rows=remote.length?[...remote]:local?[local]:[];
    if(!rows.length||!progress&&!rows.some(r=>r.me)&&!standard)rows.push(null);
    prose(state.rankStatus==='联网排行榜'?'这里显示你通关后留下的成绩。':state.rankStatus||'目前只显示这台设备上的成绩',11,18.15,400,NOTE);
    gap(8);buttons([['闯关排行','rank-tab',{size:12,icon:7,kind:progress?'green':'wood',detail:'progress'}],
      ['单关挑战','rank-tab',{size:12,icon:28,kind:progress?'wood':'green',detail:'single'}]],41,5);
    gap(8);
    if(!progress){
      for(let i=0;i<LEVELS.length;i+=5){
        buttons(LEVELS.slice(i,i+5).map(l=>['第 '+l.id+' 关','rank-level',{
          size:viewport.width<=350?10:12,kind:index===l.id?'green':'wood',detail:l.id}]),31,5);
        if(i+5<LEVELS.length)gap(5);
      }
      gap(8);
    }
    const ranked=[[...(progress?['名次','玩家','通关','累计星']:['名次','玩家','积分','用时'])],...rows];
    for(const [i,r] of ranked.entries()){
      const rowH=!i?35:r?.revives&&!progress?51:37,first=i===0,last=i===ranked.length-1;
      add(rowH+Number(first)+Number(last),(x,top)=>{
        const at=top+Number(first),b=rect(x,top,bodyWidth,rowH+Number(first)+Number(last));
        fill(b,'#bba16c');
        fill(rect(x+1,at,bodyWidth-2,rowH-Number(!last)),first?'#e3c898':r?.me||!r?'#dbe5b8':'#f7e8c3');
        if(!last)rule(x+1,at+rowH-1,bodyWidth-2,'#d7c296');
        const col=(bodyWidth-26)/3.9,pos=[x+7,x+11+col*.55,x+15+col*2.05,x+bodyWidth-7];
        const value=first?r:r?[i,r.name+(r.me&&progress?' · 本地':''),progress?r.clear+' 关':r.score+' 分',
          progress?'★ '+r.stars:r.time+'s']:['—','我 · 还没上榜','—','—'];
        const color=first?'#765437':r?.me||!r?'#41663d':'#61462d',size=first?10:12;
        value.forEach((s,j)=>{
          const label=j===1&&!first?ellipsize(s,col*1.5,size):s;
          ink(label,pos[j],at+rowH/2-(j===1&&rowH===51?6:0),size,color,!first&&j!==1?800:400,j===3?'right':'left');
        });
        if(!first&&rowH===51)ink('复活 '+r.revives+' 次',pos[1],at+rowH/2+9,9,'#937347');
      });
    }
    gap(7);
    prose(progress?'先比谁过的关多，再比星星总数。保护模式过关也算。':
      '先比积分，同分就看谁用时更短。复活后也能上榜，保护模式的成绩不算。',11,18.15,400,NOTE);
    gap(16);
    const actions=[['返回','close',{icon:11}]];
    if(state.rankCursor)actions.push([state.rankLoading?'加载中…':'加载更多','rank-more',{kind:'green',disabled:state.rankLoading}]);
    buttons(actions);
  }
  function ellipsize(input,limit,size){
    if(width(input,size,400)<=limit)return input;
    const letters=Array.from(input);
    while(letters.length&&width(letters.join('')+'…',size,400)>limit)letters.pop();
    return letters.join('')+'…';
  }

  const desired=levels?capped:fixed?start+y+3+59+padding:y+padding;
  const h=Math.min(capped,desired),b=rect((viewport.width-panelW)/2,safeTop+(available-h)/2,panelW,h);
  const x=b.x+padding;
  ui.panelContains=(px,py)=>contains(b,px,py);
  ui.shade(rect(0,0,viewport.width,height),'#122418df',true);
  paper(b);
  const clip=rect(x,b.y+(fixed?start:5),w,Math.max(0,b.h-(fixed?start+59+padding:10)));
  const contentHeight=fixed?y+3:y+padding-5;
  ui.scrollBox=clip;ui.scrollLimit=Math.max(0,contentHeight-clip.h);
  if(levels&&Number.isInteger(state.levelJump)){
    const key=[...levelOffsets.keys()].find(i=>i>=state.levelJump);
    state.modalScroll=clamp(levelOffsets.get(key)??0,0,ui.scrollLimit);
    state.levelJump=null;
  }
  const offset=clamp(state.modalScroll,0,ui.scrollLimit);
  const origin=b.y+start-offset;
  ctx.save();ctx.beginPath();ctx.rect(clip.x,clip.y,clip.w,clip.h);ctx.clip();
  ui.hitClip=clip;
  if(!fixed)heading(x,origin+padding);
  for(const block of blocks){
    const top=origin+block.y;
    if(top+block.h>=clip.y&&top<=clip.y+clip.h)block.draw(x+(fixed?2:0),top);
  }
  ui.hitClip=null;ctx.restore();
  if((shop||type==='levels')&&ui.scrollLimit>0&&clip.h>25){
    ui.scrollContains=ui.panelContains;
    const track=rect(x+w+7,clip.y+3,5,clip.h-6);
    const thumbH=Math.min(track.h-1,Math.max(22,track.h*clip.h/contentHeight));
    const thumb=rect(track.x,track.y+(track.h-thumbH)*offset/ui.scrollLimit,track.w,thumbH);
    fill(track,'#e9d1a6');fill(thumb,'#ae8d58');
    ui.scrollRail={track,thumb};
    ui.hit('list-scroll',rect(track.x-4,track.y,track.w+8,track.h));
  }
  if(fixed){
    heading(x,b.y+padding);
    if(levels){
      const top=b.y+headH+1;
      const nav=cells(x,top,5,4,34);
      const visible=[...levelOffsets].filter(([,top])=>top<=offset+1).at(-1)?.[0];
      for(const [group,box] of nav.entries()){
        const first=group*10,last=Math.min(LEVELS.length,first+10);
        const destination=[...levelOffsets.keys()].find(i=>i>=first&&i<last);
        button(box,(first+1)+'–'+last,'level-jump',{detail:destination,size:11,
          kind:Math.floor(visible/10)===group?'green':'wood',disabled:destination==null});
      }
      const second=cells(x,top+42,2,8,36);
      button(second[0],'地形预览','preview',{size:13});
      button(second[1],state.levelFilter?'显示全部':'未满三星','level-filter',
        {size:13,kind:state.levelFilter?'green':'wood'});
      rule(x,top+85,w,'#b79a67');
    }
    if(shop){
      const navGap=viewport.width<=350?4:6,homeW=viewport.width<=350?58:66;
      const rankW=76,top=b.y+headH,purse=w-homeW-rankW-2*navGap;
      coins(rect(x,top,purse,42),'金币',viewport.width<=350?15:17);
      button(rect(x+purse+navGap,top,homeW,42),'村庄','home',{icon:4,size:viewport.width<=350?11:12,iconSize:15});
      button(rect(x+w-rankW,top,rankW,42),'排行榜','rank',{icon:7,size:12,iconSize:15,kind:'gold'});
      rule(x,top+49,w,'#b79a67');
    }
    const top=b.y+b.h-padding-53;
    fill(rect(x,top,w,53),'#f0dcb1');rule(x,top,w,'#b99a68');
    const half=(w-8)/2;
    footer.forEach((args,i)=>button(rect(x+i*(half+8),top+9,half,44),...args));
  }
  return true;
}

module.exports={drawLobby};
