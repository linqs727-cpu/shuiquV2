const { rect, inset, centerX, shifted, craft, gear, octagon, actionCut, waterCut, speechCut } = require('./paint');
const { key, pos, clamp, MASKS, LEVELS, sourceEntries, selfPipe } = require('../shared/rules');
const { ROLES,getItem,itemArt,bagOpen,skillOpen } = require('../shared/catalog');
const { teaching,wrenchTarget,roleTarget,roleSkillAllowed,canUseItem,eligibleMode } = require('../scenes/tools');
const { drawHome } = require('./village');

function metrics(viewport,scroll=0,round=null) {
  const { width, height, safeTop, safeBottom, ratio }=viewport;
  const w=Math.min(width,486), x=(width-w)/2;
  const compact=width<=360;
  const hud=76+safeTop+(round&&bagOpen(round.level)?76:0),talk=compact?105:101;
  const repair=!!round?.repair,dock=(repair?201:81)+safeBottom;
  const vertical=round&&sourceEntries(round.level).some(s=>s.side==='N'||s.side==='S');
  const min=vertical?302:round?.level.zones?300:264;
  const logical=Math.max(min,width<=520?clamp(Math.floor((height-hud-talk-dock)*260/w),264,450):264);
  const base=w/260*logical;
  const stage=rect(0,0,width,height);
  return { x,w,hud,talk,dock,compact,logical,stage,safeTop,safeBottom,ratio,
    total:hud+base+talk+dock, scene:rect(x,hud-scroll,w,base),
    dialogue:rect(x,hud+base-scroll,w,talk), tray:rect(x,repair?height-dock:hud+base+talk-scroll,w,dock),
    header:rect(x,-scroll,w,hud),
  };
}

function icon(n) { return 'icon_'+String(n).padStart(2,'0'); }
const bump=(period,now)=>.5-.5*Math.cos(Math.PI*(now% (2*period))/period);
// Cubic Bezier timing shared by the original card transitions.
function ease(t,x1,y1,x2,y2) {
  const curve=(a,b,u)=>3*(1-u)**2*u*a+3*(1-u)*u*u*b+u**3;
  let lo=0,hi=1;
  for(let i=0;i<12;i++){const u=(lo+hi)/2;if(curve(x1,x2,u)<t)lo=u;else hi=u;}
  return curve(y1,y2,(lo+hi)/2);
}

function drawGame(p,art,m,state,ui,now) {
  const {ctx,fill,image,text,plate,portrait,shape,gradient,rule,paragraph,wrap}=p;
  const r=state.round, {header,scene,dialogue,tray,compact}=m;
  if(r.repair){
    // Keep the board scrollable above the repair controls, including its touch targets.
    ui.hitClip=rect(m.x,0,m.w,tray.y);
    ctx.save();ctx.beginPath();ctx.rect(m.x,0,m.w,tray.y);ctx.clip();
  }
  const {board,geometry:g,ambient}=art.field(state,m.logical,now,Math.round(scene.w*m.ratio));
  const scale=scene.w/g.W;
  const cellBox=k=>{
    const [row,col]=pos(k);
    return rect(scene.x+(g.bx+col*g.tile)*scale,scene.y+(g.by+row*g.tile)*scale,g.tile*scale,g.tile*scale);
  };
  const pixel=value=>Math.round(value*m.ratio)/m.ratio;
  const raster=[pixel(scene.x),pixel(scene.y),pixel(scene.w),pixel(scene.h)];
  ctx.imageSmoothingEnabled=false;ctx.drawImage(board,...raster);
  ctx.drawImage(ambient,...raster);
  fill(header,gradient(header,['#405a38','#2a442f']));
  fill(rect(header.x,header.y+header.h-2,header.w,2),'#314a2e');
  const character=ROLES[r.role],withSkill=skillOpen(r.level),withBag=bagOpen(r.level);
  const hudY=header.y+m.safeTop+8;
  let guide;
  let skill;
  const role=rect(m.x+8,hudY+(compact?12:8),compact?34:40,compact?36:43);
  portrait(role,'#e5c68c',(w,h)=>octagon(w,h,7),character.id);
  text(character.name,role.x+role.w+(compact?3:4),hudY+20,compact?17:18,'#ffeec3',{weight:900});
  text(character.job,role.x+role.w+(compact?3:4),hudY+42,compact?11:12,'#e1d6b1');
  const clock=withSkill?rect(m.x+m.w*.37,hudY,m.w*.284,54):
    rect(m.x+(m.w+(compact?3:5))/2,hudY,(m.w-(compact?17:19))/2,54);
  const seconds=Math.max(0,Math.ceil(r.remaining)), warn=seconds<=15;
  shape(shifted(clock,0,2),craft,'#192f2166');shape(clock,craft,warn?'#d9a366':'#a5915b');
  shape(inset(clock,2),craft,gradient(clock,[warn?'#655036':'#354e31',[.75,warn?'#443627':'#233a28'],warn?'#443627':'#233a28']));
  const caption=r.repair?'修渠中 · 不计时':state.overlay==='lesson'||r.tutorialStep===1||teaching(r)?'教学中 · 不计时':'剩余时间';
  const capX=centerX(clock)-p.width(caption,compact?9:10,800)/2-6;
  shape(rect(capX,hudY+9,10,10),(w,h)=>octagon(w,h,2),'#e8d497');
  shape(rect(capX+1,hudY+10,8,8),(w,h)=>octagon(w,h,1),'#344b30');
  fill(rect(capX+4,hudY+11,1,4),'#e8d497');fill(rect(capX+4,hudY+14,3,1),'#e8d497');
  text(caption,capX+13,hudY+14,compact?9:10,'#f6e4b3',{weight:800});
  text(String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'),
    centerX(clock),hudY+38,compact?25:27,warn?'#ffd393':'#fff0b9',{align:'center',weight:900,spacing:.5});
  if(withSkill){
    skill=rect(m.x+m.w*.673,hudY,m.w*.307,54);
    const canSkill=!r.skillUsed&&!r.repair&&!r.ended&&!r.flowing&&roleSkillAllowed(r);
    const selected=r.mode?.kind==='skill';
    if(selected){
      shape(skill,craft,'#f1d082');shape(inset(skill,2),craft,gradient(skill,['#576e42','#354c32']));
    }
    const emblem=rect(skill.x+5,hudY+9,35,35);
    ctx.save();if(!canSkill)ctx.globalAlpha=.58;
    shape(emblem,gear,gradient(emblem,['#e8d096','#a98047']));
    if(r.stash)ui.pipe(r.stash,inset(emblem,4));
    else image(character.icon,inset(emblem,5));
    text(r.stash?'取回':character.skill,skill.x+44,hudY+19,compact?13:15,'#ffecc5',{weight:900});
    text(r.skillUsed?'已用完':r.stash?'已暂存':'剩余 1 次',skill.x+44,hudY+38,compact?9:10,'#e0ce9e',{weight:800});
    ctx.restore();
    if(canSkill)ui.hit('skill',skill);
    const debutSkill=(r.level.id===3||r.level.id===8)&&!state.profile.rewards.includes(r.level.id);
    if(canSkill&&!r.mode&&(debutSkill||r.roleLesson?.phase!=='done'&&r.roleLesson&&!roleTarget(r)))guide=skill;
  }
  const itemBoxes=[];
  if(withBag){
    const y=hudY+70, slots=rect(m.x+29,y,m.w-39,59),w=(slots.w-25)/6;
    fill(rect(m.x,y-6,m.w,73),gradient(header,['#6d5234','#9f794f']));
    image(icon(8),rect(m.x+5,y+19,19,22));
    for(let i=0;i<6;i++){
      const box=rect(slots.x+i*(w+5),y,w,55),item=getItem(r.bag[i]),canItem=canUseItem(r,i)&&!r.repair&&!r.ended&&!r.flowing;
      itemBoxes.push(box);
      if(r.mode?.slot===i||canItem)plate(box,'',{kind:r.mode?.slot===i?'green':'wood'});
      else{
        shape(shifted(box,0,2),craft,'#d8af75');shape(box,craft,'#745033');
        shape(inset(box,2),craft,gradient(box,['#976c43','#bf965f']));
        for(let dy=9;dy<50;dy+=11)rule(box.x+5,box.y+dy,box.w-10,'#79432842');
      }
      ctx.save();if(item&&!canItem)ctx.globalAlpha=.66;
      if(item)image(itemArt(item),rect(centerX(box)-15,y+3,30,32));
      else if(i>=state.profile.capacity)image('lock',rect(centerX(box)-9,y+18,18,19));
      else text('空',centerX(box),y+27,13,'#593b25',{align:'center'});
      if(item)text(item.name,centerX(box),y+44,compact?9:11,canItem?'#53391f':'#fff2d0',{align:'center',weight:900});
      ctx.restore();
      if(canItem)ui.hit('item',box,i);
      if(canItem&&item.id==='rotate'&&r.wrenchLesson?.phase==='repair'&&!r.mode)guide=box;
    }
  }

  for(const label of g.labels) {
    const tw=p.width(label.text,13,800)+10;
    const x=clamp(scene.x+label.x*scale,scene.x+22,scene.x+scene.w-22);
    const y=clamp(scene.y+label.y*scale,scene.y+12,scene.y+scene.h-12);
    const b=rect(x-tw/2,y-10,tw,20);
    fill(shifted(b,0,1),'#62482e');
    fill(b,'#714d2f');
    fill(inset(b,1),gradient(b,['#f5dfa6','#dfbd7d']));
    rule(b.x+1,b.y+1,b.w-2,'#fff0c9');
    text(label.text,x,y,13,'#50371f',{align:'center',weight:800});
  }
  const restart=rect(scene.x+scene.w-(compact?102:108),scene.y+8,compact?60:65,28);
  const audio=rect(restart.x-(compact?58:66),restart.y,compact?52:60,restart.h);
  const stage=rect(scene.x+8,scene.y+8,Math.min(compact?139:r.ended?167:155.5,audio.x-scene.x-14),29.75);
  const stageLabel='第 '+String(r.level.id).padStart(2,'0')+' 关  '+r.level.name+(r.index===0||teaching(r)?' · 教学':r.assisted?' · 保护':'');
  plate(stage,stageLabel+(r.ended?' ▾':''),{kind:'plank',icon:icon(28),iconSize:13,size:compact?10:11,centered:false});
  if(r.ended) ui.hit('levels',stage);
  plate(audio,'声音',{kind:'restart',icon:icon(19),iconSize:15,size:compact?10:11,disabled:r.flowing,pressed:ui.pressed==='settings'});
  if(!r.flowing)ui.hit('settings',audio);
  plate(restart,'↻ 重玩',{kind:'restart',size:compact?11:12,disabled:r.flowing,pressed:ui.pressed==='restart'});
  if(!r.flowing) ui.hit('restart',restart);
  const help=rect(scene.x+scene.w-36,scene.y+8,28,28);
  plate(help,'',{icon:icon(21),iconSize:18,cut:(w,h)=>octagon(w,h,7),pressed:ui.pressed==='help'});
  if(!r.flowing) ui.hit('help',help);
  if(!r.ended&&!r.flowing) {
    const pending=r.tutorialRoute.find(k=>!r.pipes[k]);
    for(let row=0;row<r.level.n;row++)for(let col=0;col<r.level.n;col++){
      const k=key(row,col), b=cellBox(k);
      ui.cells.push({id:k,b});
      if(r.terrain[k]==='void')continue;
      ui.hit('cell',b,{cell:k});
      const lessonCell=wrenchTarget(r)||roleTarget(r);
      const selection=r.repair?.selected===k||r.moveFrom===k&&!!r.mode;
      const recommended=r.hint===k||r.repair?.hints.some(h=>h.k===k);
      const selectable=r.mode?.id!=='ten'&&r.mode&&eligibleMode(r,k)||r.repair&&selfPipe(r.pipes[k])&&r.repair.left;
      if(selection||recommended||selectable||k===lessonCell||k===pending&&r.tutorialStep!==1){
        const pulse=state.reduceMotion?.75:.55+.45*bump(620,now);
        ctx.save();ctx.globalAlpha=pulse;
        ctx.strokeStyle=selection?'#ffd093':recommended?'#8ee3d6':selectable?'#cde999':'#ffe39a';ctx.lineWidth=2;
        ctx.strokeRect(b.x+2,b.y+2,b.w-4,b.h-4);
        ctx.setLineDash?.([3,2]);ctx.strokeStyle='#fff3c0';ctx.lineWidth=1;
        ctx.strokeRect(b.x+6,b.y+6,b.w-12,b.h-12);ctx.restore();
      }
      if(r.last?.k===k){
        const d=1,l=9;
        ctx.save();
        if(r.tutorialStep===1&&!state.reduceMotion)ctx.globalAlpha=1-.55*bump(1000,now);
        for(const [cx,cy,sx,sy] of [[b.x+d,b.y+d,1,1],[b.x+b.w-d,b.y+d,-1,1],[b.x+d,b.y+b.h-d,1,-1],[b.x+b.w-d,b.y+b.h-d,-1,-1]]){
          fill(rect(cx+(sx<0?-l:0),cy+(sy<0?-2:0),l,2),'#fff1a5');
          fill(rect(cx+(sx<0?-2:0),cy+(sy<0?-l:0),2,l),'#fff1a5');
        }
        ctx.restore();
        if(r.level.id===1&&r.tutorialStep===1){
          const dim=clamp(m.w*.034,13,19),tag=rect(b.x+b.w-dim-2,b.y+2,dim,dim);
          fill(shifted(tag,0,1),'#684e31');fill(tag,'#8b6538');fill(inset(tag,1),'#f5d88d');
          text('↶',centerX(tag),tag.y+tag.h/2,clamp(m.w*.03,11,16),'#6b4b2c',{align:'center',weight:900});
        }
      }
    }
    if(r.index===0&&!state.profile.cleared&&!state.overlay&&!r.v35FlowCue) {
      const k=r.tutorialStep===1?r.last?.k:pending;
      if(k)guide=cellBox(k);
    }
    if(!guide&&(wrenchTarget(r)||roleTarget(r)))guide=cellBox(wrenchTarget(r)||roleTarget(r));
  }

  fill(dialogue,gradient(dialogue,['#304b35','#324c35']));rule(dialogue.x,dialogue.y,dialogue.w,'#536747');
  const left=dialogue.x+(compact?7:9), pw=compact?43:46;
  const portraitBox=rect(left,dialogue.y+(dialogue.h-67)/2,pw,compact?45:48);
  portrait(portraitBox,'#d0b477',(w,h)=>octagon(w,h,8),character.id);
  const name=rect(left,portraitBox.y+portraitBox.h-2,pw,21);
  shape(name,(w,h)=>[[5,0],[w,0],[w-4,h/2],[w,h],[0,h],[4,h/2],[0,0]],'#a6794c');
  text(character.name,centerX(name),name.y+11,11,'#fff1c9',{align:'center',weight:900});
  const speech=rect(left+pw+(compact?12:13),dialogue.y+9,dialogue.x+dialogue.w-9-left-pw-(compact?12:13),dialogue.h-18);
  const outer=rect(speech.x-10,speech.y,speech.w+10,speech.h);
  shape(shifted(outer,0,3),speechCut,'#1c382a94');shape(outer,speechCut,'#c2a369');
  const inner=rect(outer.x+2,outer.y+1,outer.w-4,outer.h-3);
  shape(inner,speechCut,gradient(inner,['#fff2d4',[.85,'#f8e8be'],'#f0d9a6'],true));
  const font=16,line=22,weight=700,pad=compact?9:11;
  const lines=wrap(state.speech,speech.w-pad*2,font,weight);
  const pop=state.reduceMotion?1:clamp((now-state.speechAt)/170,0,1);
  ctx.save();ctx.globalAlpha=.78+.22*pop;
  paragraph(state.speech,rect(speech.x+pad,speech.y+(speech.h-lines.length*line)/2+(1-pop)*2,speech.w-pad*2,0),
    font,'#513b28',line,weight);ctx.restore();

  if(r.repair){ctx.restore();ui.hitClip=null;}
  fill(tray,gradient(tray,['#b89160','#a57b4b']));
  fill(rect(tray.x,tray.y,tray.w,2),'#dfbc7d');
  for(let t=15;t<tray.h;t+=15)rule(tray.x,tray.y+t,tray.w,'#79563425');
  if(r.repair){
    const repair=r.repair,pad=9,w=(tray.w-2*pad-25)/6;
    text('应急维修  '+repair.left+'/2',tray.x+pad,tray.y+19,15,'#573b24',{weight:900});
    text('点水渠，再选新形状',tray.x+tray.w-pad,tray.y+19,11,'#594129',{align:'right'});
    for(const [i,mask] of MASKS.entries()){
      const box=rect(tray.x+pad+(i%6)*(w+5),tray.y+35+Math.floor(i/6)*48,w,43);
      const enabled=!!repair.selected&&repair.left>0&&r.pipes[repair.selected]?.mask!==mask;
      plate(box,'',{kind:repair.mask===mask?'green':'wood',disabled:!enabled});
      ui.pipe(mask,inset(box,4),1,enabled?1:.55);
      if(enabled)ui.hit('repair-mask',box,mask);
    }
    const wButton=(tray.w-3*pad)/2;
    const b1=rect(tray.x+pad,tray.y+141,wButton,44),b2=rect(tray.x+2*pad+wButton,b1.y,wButton,44);
    plate(b1,'确认替换',{kind:'green',disabled:!repair.mask,pressed:ui.pressed==='repair-confirm'});
    if(repair.mask)ui.hit('repair-confirm',b1);
    plate(b2,'完成维修',{kind:'wood',pressed:ui.pressed==='repair-finish'});ui.hit('repair-finish',b2);
    return;
  }
  const buttonW=m.w<=350?59:69, flowW=buttonW+1;
  const handW=m.w-10-buttonW-flowW-7;
  const regular=(handW-12)/4.25;
  const hands=[];
  for(let i=0;i<4;i++){
    const current=i===0,w=current?regular*1.25:regular;
    const x=tray.x+5+(i?regular*1.25+(i-1)*regular+i*4:0);
    const b=rect(x,tray.y+(current?11:22),w,current?59:48);
    const motionAge=state.queueMotion?.kind==='return'&&!state.reduceMotion?now-state.queueMotion.time:Infinity;
    const body=current?inset(b,-2):b;
    fill(shifted(body,0,2),'#805832');
    fill(body,current?(motionAge<320?'#d2b56f':'#385438'):'#89633e');
    fill(inset(body,current?2:1),current?'#fff6ae':'#fae2aa');
    fill(inset(body,current?4:2),current?gradient(b,['#fff4c9','#f7d277']):'#e5c58c');
    rule(b.x+2,b.y+b.h-3,b.w-4,current?'#cb9952':'#c09a60');
    if(current){
      shape(b,()=>[[0,0],[11,0],[0,11]],'#d5a658');
      shape(b,(w)=>[[w,0],[w-11,0],[w,11]],'#d5a658');
      text('当前',centerX(b),b.y+b.h-11,compact?10:11,'#664628',{align:'center',weight:850});
      if(!r.ended&&!r.flowing)ui.hit('hand',b);
    } else {
      text(i,centerX(b),b.y+b.h-7,10,'#4f3a26',{align:'center'});
      if(i===1)text('接下来',centerX(b),b.y-4,8,'#4f3a26',{align:'center',weight:800});
    }
    const dim=current?37:30;
    hands.push(rect(centerX(b)-dim/2,b.y+(current?5.5:4),dim,dim));
  }
  ui.current=hands[0];
  const motion=state.reduceMotion?null:state.queueMotion;
  const age=motion?now-motion.time:Infinity;
  for(let i=0;i<4;i++){
    const box=hands[i],duration=175+i*13;
    if(age<duration&&motion.kind==='shuffle'){
      const f=clamp(age/duration,0,1);
      ui.pipe(r.queue[i],shifted(box,0,(1-f)*9),.65+.35*f,f);
    }else if(age<duration){
      const from=motion.kind==='return'?i-1:i+1;
      const offset=hands[from]?centerX(hands[from])-centerX(box):motion.kind==='return'?-15:15;
      const f=ease(clamp(age/duration,0,1),.2,.75,.3,1), a=Math.min(1,f/.8);
      const scale=f<.8?.84+a*((i===0?1.04:1)-.84):1+(i===0?.04:0)*(1-f)/.2;
      const alpha=hands[from] ? .82+.18*a : a;
      ui.pipe(r.queue[i],shifted(box,offset*(1-a),0),scale,alpha);
    }else ui.pipe(r.queue[i],box);
  }
  const discard=rect(tray.x+tray.w-5-flowW-3-buttonW,tray.y+20,buttonW,50);
  const flow=rect(discard.x+discard.w+3,discard.y,flowW,50);
  function action(b,id,label,palette,water=false,disabled=false) {
    const cut=water?waterCut:actionCut;
    const pressed=!disabled&&ui.pressed===id;
    if (pressed) b=shifted(b,0,2);
    ctx.save();if(disabled)ctx.globalAlpha=.58;
    if(!pressed&&!disabled)shape(shifted(b,0,3),cut,water?'#315b5299':'#68492d99');
    shape(b,cut,palette[0]);
    const inner=rect(b.x+2,b.y+2,b.w-4,b.h-5);
    ctx.save();p.polygon(inner,cut(inner.w,inner.h));ctx.clip();
    fill(inner,palette[2]);rule(inner.x,inner.y+1,inner.w,palette[1]);
    fill(rect(inner.x,inner.y+inner.h-3,inner.w,3),palette[3]);
    if(water)rule(inner.x+inner.w*.17,inner.y+inner.h-6,inner.w*.66,'#dbf4de2c');
    else for(let t=9;t<inner.h;t+=13)rule(inner.x,inner.y+t,inner.w,'#593d2916');
    ctx.restore();
    const dim=m.w<=380?23:27;
    image(id==='discard'?icon(14):r.ended?icon(22):icon(13),rect(centerX(b)-dim/2,b.y+4,dim,dim));
    text(label,centerX(b),b.y+36,water&&r.flowing?10:11,water?'#fff6d5':'#5a3b23',{align:'center',weight:800});
    ctx.restore();
    if(!disabled)ui.hit(id,b);
  }
  action(discard,'discard','弃件 '+r.discards,['#664731','#f5dc9d','#dbb779','#b1854f'],false,!r.discards||r.flowing||r.ended);
  action(flow,'flow',r.ended?'结算':r.flowing?'跳过动画':'放水',
    r.ended?['#355337','#c4d795','#64864f','#405f37']:['#234c54','#b3e0d6','#468c9d','#2f5e6e'],true,teaching(r));
  if(!state.overlay&&r.index===0&&!r.ended&&!r.flowing&&!state.profile.cleared&&r.v35FlowCue) guide=flow;
  if(guide&&!state.overlay) {
    ctx.save();ctx.strokeStyle='#8f5f2f';ctx.lineWidth=3;ctx.strokeRect(guide.x-1,guide.y-1,guide.w+2,guide.h+2);
    ctx.strokeStyle='#ffe2a1';ctx.lineWidth=2;ctx.strokeRect(guide.x-1,guide.y-1,guide.w+2,guide.h+2);
    ctx.restore();
    const snap=value=>Math.round(value*m.ratio)/m.ratio;
    const bob=state.reduceMotion?0:2*bump(750,now);
    const arrow=rect(snap(centerX(guide)-7),snap(guide.y-17)-snap(bob),14,14);
    shape(arrow,()=>[[3.5,0],[10.5,0],[10.5,6.3],[14,6.3],[7,14],[0,6.3],[3.5,6.3]],'#ffe2a1');
  }
  if(!state.overlay&&motion?.kind==='return'&&motion.cell&&age<260){
    const start=cellBox(motion.cell),end=hands[0],size=Math.min(start.w,start.h,58);
    const f=ease(clamp(age/260,0,1),.42,0,.58,1);
    const q=clamp((f-.18)/.82,0,1);
    const x=centerX(start)+(centerX(end)-centerX(start))*q;
    const lift=f<.18?-6*f/.18:-6*(1-q);
    const y=start.y+start.h/2+(end.y+end.h*.4-start.y-start.h/2)*q+lift;
    ui.pipe(motion.mask,rect(x-size/2,y-size/2,size,size),f<.18?1+.08*f/.18:1.08-.53*q,1-.9*q);
  }
  if(!state.overlay&&motion?.kind==='discard'&&age<190){
    const f=ease(clamp(age/190,0,1),.42,0,1,1);
    ui.pipe(motion.mask,shifted(hands[0],-8*f,18*f),1-.5*f,1-f,-16*Math.PI/180*f);
  }
  if(!state.overlay)for(const effect of state.toolFX){
    const elapsed=now-effect.start,slot=itemBoxes[effect.slot],hand=hands[0];
    if(elapsed>=effect.life)continue;
    function halo(box,life,color){
      if(!box||elapsed>=life)return;
      const t=ease(elapsed/life,.1,.6,.3,1),d=box.w*(.055*t-.03);
      ctx.save();ctx.strokeStyle=color;ctx.globalAlpha=t<.22?.95*t/.22:.95*(1-t)/.78;ctx.lineWidth=2;
      ctx.strokeRect(box.x-d,box.y-d,box.w+2*d,box.h+2*d);ctx.restore();
    }
    function fly(start,end,life,mask){
      if(!start||!end||elapsed>=life)return;
      const t=ease(elapsed/life,.2,.7,.26,1),size=Math.max(22,Math.min(52,start.w,start.h));
      const lift=-16*Math.sin(Math.PI*t),zoom=t<.45?.92+.2*t/.45:1.12-.60*(t-.45)/.55;
      const x=centerX(start)+(centerX(end)-centerX(start))*t,y=start.y+start.h/2+(end.y+end.h/2-start.y-start.h/2)*t+lift;
      const box=rect(x-size*zoom/2,y-size*zoom/2,size*zoom,size*zoom);
      const alpha=t<.45?.96+.04*t/.45:(1-t)/.55;
      if(mask)ui.pipe(mask,box,1,alpha);
      else{ctx.save();ctx.globalAlpha=alpha;image('time',box);ctx.restore();}
    }
    if(effect.type==='time'){
      fly(slot,clock,350);halo(clock,700,'#c9f1ad');
      const t=ease(elapsed/850,.1,.6,.3,1);
      ctx.save();ctx.globalAlpha=Math.min(1,t/.19,(1-t)/.34);
      text('+15秒',centerX(clock),clock.y+clock.h-4-29*t,16,'#fff1a8',{align:'center',shadow:'#684526',weight:900});ctx.restore();
    }else if(effect.type==='cart'){
      for(const [i,mask] of effect.oldMasks.entries()){
        halo(hands[i],460,'#e5c580');
        const t=ease(clamp(elapsed/(310+i*26),0,1),.1,.6,.3,1),dx=(i-1.5)*11;
        ui.pipe(mask,shifted(hands[i],dx*1.8*t,-28*t),1-.75*t,.95*(1-t),((i-1.5)*18)*Math.PI/180*Math.sin(Math.PI*t));
      }
    }else if(effect.type==='cross'){
      fly(slot,hand,340,15);halo(hand,520,'#ffe29c');
    }else if(effect.type==='hammer'){
      fly(cellBox(effect.k),hand,380,effect.mask);halo(hand,510,'#f1dfa0');
    }else if(effect.type==='stashIn'){
      fly(hand,skill,380,effect.mask);halo(skill,520,'#eac98b');
    }else if(effect.type==='stashOut'){
      fly(skill,hand,380,effect.mask);halo(hand,520,'#f7d993');
    }else if(effect.type==='compass')halo(slot,350,'#a0e2d7');
  }
  if(ui.drag?.moved&&!state.overlay)ui.pipe(r.queue[0],rect(ui.drag.x-20,ui.drag.y-20,40,40),1,.94);
}

module.exports = { metrics, drawHome, drawGame, icon, ease };
