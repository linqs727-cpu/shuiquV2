const { MASKS, NAMES, canPlace, selfPipe, simulate, suggestPlacement, findRepairHints } = require('../shared/rules');
const { ROLES, getItem, rotateMask, skillOpen, bagOpen, itemPlayable, ITEM_CUE } = require('../shared/catalog');

const life = {bomb:680,rotate:400,hammer:510,compass:760,ten:440,real:420,repair:400,
  time:850,cart:460,cross:520,stashIn:520,stashOut:520};
const active = lesson => lesson && lesson.phase!=='done';
const teaching = round => !!(active(round.wrenchLesson)||active(round.roleLesson));
const wrenchTarget = round => {
  const lesson=round.wrenchLesson;
  return active(lesson)?lesson.phase==='first'?lesson.firstKey:lesson.target:null;
};
const roleTarget = round => {
  const l=round.roleLesson;
  if(!active(l))return null;
  if(l.id==='real')return l.phase==='place'||!round.moveFrom?l.wrong:l.target;
  return l.phase==='place-first'?l.firstKey:l.phase==='place-second'?l.secondKey:null;
};
const roleSkillAllowed = round => {
  const l=round.roleLesson;
  return !active(l)||(l.id==='real'?l.phase==='move':l.phase==='stash'||l.phase==='retrieve');
};

function prompt(r){
  const w=r.wrenchLesson,l=r.roleLesson;
  if(active(w)){
    if(w.phase==='first')return '送你一把扳手！先将横渠铺到黄色高亮的田格。';
    if(w.phase==='wrong')return '下一格需要横渠，可手里是竖渠。先把它铺到高亮田格，试试怎么修！';
    if(r.mode?.id!=='rotate')return '竖渠朝上下，和左边接不上。点击高亮的扳手，就能改变它的方向。';
    if(r.moveFrom!==w.target)return '扳手已选中！点击橙色标记的竖渠，预览顺时针旋转 90°。';
    return '横渠的接口对齐啦！再点同一格确认转向，消耗这把扳手。';
  }
  if(!active(l))return '';
  if(l.id==='real'){
    if(l.phase==='place')return '先把手里的'+NAMES[l.mask]+'铺到黄色标记格，咱们试试搬水渠。';
    if(!r.mode)return '这段渠放偏了，接不到水源。点亮上方的「改道」技能，咱们来搬它！';
    if(!r.moveFrom)return '点橙色标记的水渠，选中要搬动的这一件。';
    return '再点绿色标记的缺口，把水渠搬过去。方向不变，不会消耗新材料。';
  }
  if(l.phase==='stash')return '眼下需要'+NAMES[l.needed]+'，手里却是'+NAMES[l.later]+'。点「囤积」，先把它暂存起来！';
  if(l.phase==='place-first')return '收好啦！现在是'+NAMES[l.needed]+'，把它铺到黄色标记的格子。';
  if(l.phase==='retrieve')return '前面的水渠铺好了！点上方「取回」，把刚才暂存的材料放回当前位。';
  return '取回成功！把'+NAMES[l.later]+'铺到黄色标记格，让水渠继续接下去。';
}
function canUseItem(round,slot){
  const id=round.bag[slot],item=getItem(id);
  return !!item&&bagOpen(round.level)&&itemPlayable(round.level,id)&&(!item.once||!round.used[id]);
}
function eligibleMode(r,k){
  const p=r.pipes[k],type=r.mode?.id;
  if(type==='ten')return canPlace(r,k);
  if(type==='shi'||type==='bomb')return r.terrain[k]==='rock'||!!p;
  if(type==='hammer')return selfPipe(p);
  if(type==='rotate')return (!active(r.wrenchLesson)||r.wrenchLesson.phase==='repair'&&k===wrenchTarget(r))
    &&selfPipe(p)&&rotateMask(p.mask)!==p.mask;
  if(type==='real')return (!active(r.roleLesson)||k===roleTarget(r))&&(r.moveFrom?canPlace(r,k):selfPipe(p));
  return false;
}
function cellAllowed(r,k){
  const w=r.wrenchLesson,l=r.roleLesson;
  if(active(w))return k===wrenchTarget(r)&&(w.phase==='repair'?r.mode?.id==='rotate':!r.mode);
  if(!active(l))return true;
  if(k!==roleTarget(r))return false;
  return l.phase==='move'?r.mode?.id==='real':!r.mode;
}

function createTools(state,{ sound, say, now, random, startClock }){
  function clearMode(r){r.mode=null;r.moveFrom=null;}
  function reject(message=prompt(state.round)){sound.play('invalid');if(message)say(message);}
  function feedback(id,detail={}){
    sound.play(ITEM_CUE[id]||'select',detail);
    if(state.reduceMotion)return;
    const type=id==='shi'?'bomb':id;
    const time=now();
    const effect={...detail,id,type,start:time,life:life[type]||380,
      seed:detail.k?((detail.k.split(',').reduce((n,v)=>n*13+Number(v),17))*1879+type.length*157)>>>0:0};
    state.toolFX.push(effect);
    if(state.toolFX.length>10)state.toolFX.shift();
  }
  function consume(r,kind,slot){
    if(kind==='skill'){
      if(r.skillUsed)return false;
      r.skillUsed=true;r.last=null;
    }else{
      if(!canUseItem(r,slot))return false;
      const item=getItem(r.bag[slot]);
      r.bag[slot]=null;r.used[item.id]=(r.used[item.id]||0)+1;r.penalty+=item.cost;
      if(item.id==='cross')r.itemCross++;
      if(item.id!=='time')r.last=null;
    }
    startClock(r,now());
    return true;
  }
  function settled(r,text){
    clearMode(r);r.hint=null;
    if(text)say(text);
  }
  const instructions={shi:'选择石块或水渠进行爆破（树木、房屋、泉眼、土坎不可炸）。',
    ten:'点击空田格放置技能十字渠。',real:'选择自铺水渠，再选择目标空格。',
    bomb:'选择石块或水渠。树木、房屋、泉眼、土坎及水池不可炸。',
    hammer:'选择任意自铺水渠，回收至当前材料位。',rotate:'选择自铺水渠预览顺时针改向，再点该格确认。'};
  function select(r,kind,id,slot=null){
    if(r.mode?.id===id&&r.mode.kind===kind&&r.mode.slot===slot){
      sound.play('click');clearMode(r);say(prompt(r)||'已取消，继续铺渠。');return;
    }
    r.mode={kind,id,slot};r.moveFrom=null;
    sound.play('select');say(prompt(r)||(instructions[id]||'请选择有效目标。')+' 再点图标可取消。');
  }
  function useSkill(){
    const r=state.round;
    if(!skillOpen(r.level)||r.ended||r.flowing||state.overlay||r.repair||active(r.wrenchLesson))return;
    if(!roleSkillAllowed(r)){reject();return;}
    const id=ROLES[r.role].id;
    if(id!=='market'){
      if(!r.skillUsed)select(r,'skill',id);
      return;
    }
    if(r.stash){
      startClock(r,now());const mask=r.stash;
      r.queue.unshift(mask);r.stash=null;r.skillUsed=true;r.last=null;r.streak=0;
      if(active(r.roleLesson))r.roleLesson.phase='place-second';
      settled(r,prompt(r)||'取回暂存材料，原当前材料顺延。');
      state.queueMotion={kind:'return',time:now()};feedback('stashOut',{mask});return;
    }
    if(r.stashCycle||!r.queue.length)return;
    startClock(r,now());r.stash=r.queue.shift();r.stashCycle=true;r.last=null;r.streak=0;
    if(active(r.roleLesson))r.roleLesson.phase='place-first';
    settled(r,prompt(r)||'这根我先替你收着。再次点击可取回。');
    state.queueMotion={kind:'advance',time:now()};feedback('stashIn',{mask:r.stash});
  }
  function useItem(slot){
    const r=state.round,id=r.bag[slot];
    if(r.ended||r.flowing||state.overlay||r.repair||!canUseItem(r,slot)||r.remaining<=0)return;
    if(active(r.roleLesson)||active(r.wrenchLesson)&&(r.wrenchLesson.phase!=='repair'||id!=='rotate')){reject();return;}
    if(id==='time'){
      if(!consume(r,'item',slot))return;
      r.remaining+=15;settled(r,'沙漏已使用，本关时间增加 15 秒。');feedback('time',{slot});return;
    }
    if(id==='cross'){
      if(!consume(r,'item',slot))return;
      r.queue.unshift(15);r.streak=0;
      settled(r,'十字水渠已加入当前材料位，原队列后移，本关扣 50 分。');
      state.queueMotion={kind:'return',time:now()};feedback('cross',{slot,mask:15});return;
    }
    if(id==='cart'){
      if(!consume(r,'item',slot))return;
      const oldMasks=r.queue.slice(0,4);
      r.queue.splice(0,4,...Array.from({length:4},()=>MASKS[Math.floor(random()*MASKS.length)]));
      r.streak=0;settled(r,'推车已随机替换当前及后续 3 件材料。');
      state.queueMotion={kind:'shuffle',time:now()};feedback('cart',{slot,oldMasks});return;
    }
    if(id==='compass'){
      const k=suggestPlacement(r);
      if(!k){settled(r);reject('当前材料没有可直接接通水源的推荐位置，未消耗指南针。');return;}
      if(!consume(r,'item',slot))return;
      settled(r,'指南针：蓝绿色高亮处可接通水源。请铺下当前材料。');
      r.hint=k;feedback('compass',{k,slot});return;
    }
    select(r,'item',id,slot);
  }
  function operate(k){
    const r=state.round,{kind,id,slot}=r.mode,pipe=r.pipes[k],terrain=r.terrain[k];
    if(!eligibleMode(r,k)){
      reject(['house','tree','spring','high','void'].includes(terrain)&&['shi','bomb'].includes(id)?
        '这是人家的东西，不能炸。':pipe?.source==='pre'?'预置水渠不能移动、回收或改向。':
        id==='rotate'&&pipe?.mask===15?'十字渠旋转后没有变化，不消耗道具。':'请选择高亮的有效目标。');
      return;
    }
    if((id==='real'&&!r.moveFrom)||(id==='rotate'&&r.moveFrom!==k)){
      r.moveFrom=k;sound.play('select');say(prompt(r)||(id==='real'?'再点击目标空田格。':'已预览顺时针旋转 90°，再次点击此格确认。'));return;
    }
    const from=r.moveFrom,isTeaching=teaching(r);
    if(!consume(r,kind,slot))return;
    r.streak=0;
    if(id==='real'){
      r.pipes[k]=r.pipes[from];delete r.pipes[from];
      if(isTeaching){r.roleLesson.phase='done';r.lastTick=now();}
      settled(r,isTeaching?'搬对啦！水渠已经接上缺口，继续自由铺渠吧。':ROLES[r.role].use);
      feedback(id,{k,from,mask:r.pipes[k].mask});
    }else if(id==='rotate'){
      const oldMask=pipe.mask;pipe.mask=rotateMask(oldMask);
      if(isTeaching){r.wrenchLesson.phase='done';r.lastTick=now();}
      settled(r,isTeaching?'修好啦！竖渠变成横渠，水路接上了。':'水渠已改向，背包中的扳手已消耗。');
      feedback(id,{k,slot,pipe,mask:pipe.mask,oldMask});
    }else if(id==='hammer'){
      delete r.pipes[k];r.queue.unshift(pipe.mask);
      settled(r,'回收成功！原水渠已回到当前材料位。');feedback(id,{k,mask:pipe.mask,slot});
      state.queueMotion={kind:'return',time:now()};
    }else if(id==='ten'){
      r.pipes[k]={mask:15,source:'skill'};
      settled(r,ROLES[r.role].use);feedback(id,{k,mask:15});
    }else{
      if(terrain==='rock')delete r.terrain[k];else delete r.pipes[k];
      settled(r,terrain==='rock'?'石块已清除，灌溉目标总格数不变。请铺渠通水！':ROLES[r.role].use);
      feedback(id,{k,slot,terrain,mask:pipe?.mask});
    }
  }
  function repairAction(action,value){
    const r=state.round,repair=r.repair;
    if(!repair)return;
    if(action==='repair-finish'){
      r.repair=null;r.wet=new Set();r.lastTick=now();state.toolFX.length=0;
      sound.play('select');say('继续修渠！倒计时已恢复。本局最高两星。');return;
    }
    if(!repair.left)return;
    if(action==='cell'){
      if(!selfPipe(r.pipes[value])){reject('请点击已经铺设的水渠，空格和预置渠不可维修。');return;}
      repair.selected=value;repair.mask=null;
      sound.play('select');say('选择新的管件形状，再确认替换。');return;
    }
    const pipe=r.pipes[repair.selected];
    if(!selfPipe(pipe))return;
    if(action==='repair-mask'&&MASKS.includes(value)&&pipe.mask!==value){
      repair.mask=value;sound.play('select');return;
    }
    if(action==='repair-confirm'&&MASKS.includes(repair.mask)&&pipe.mask!==repair.mask){
      const k=repair.selected,mask=repair.mask;
      pipe.mask=mask;repair.left--;repair.mask=null;repair.selected=null;
      r.wet=simulate(r).visited;repair.hints=repair.left?findRepairHints(r):[];
      say(repair.left?'维修成功！可以继续修理，也可以直接续建。':'两次维修已使用，点击完成维修继续铺设。');
      feedback('repair',{k,mask});
    }
  }
  return {useSkill,useItem,operate,repairAction,reject,clearMode};
}
module.exports={createTools,teaching,prompt,wrenchTarget,roleTarget,roleSkillAllowed,canUseItem,eligibleMode,cellAllowed};
