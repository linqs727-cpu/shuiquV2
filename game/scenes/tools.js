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
    if(w.phase==='first')return '送你一把扳手！先把横着的水渠铺到黄色格子。';
    if(w.phase==='wrong')return '下一格要横着接，可手里这段是竖的。先铺到亮着的格子，等会儿用扳手转。';
    if(r.mode?.id!=='rotate')return '这段水渠接不上左边。点亮着的扳手，把它转一下。';
    if(r.moveFrom!==w.target)return '点带橙色标记的水渠，看看转过来是什么样。';
    return '接口对上啦！再点这一格就能转好，会用掉一把扳手。';
  }
  if(!active(l))return '';
  if(l.id==='real'){
    if(l.phase==='place')return '先把手里的'+NAMES[l.mask]+'铺到黄色格子，咱们试试怎么搬。';
    if(!r.mode)return '这段渠放偏了，接不到水源。点上面的「改道」，咱们把它搬过去。';
    if(!r.moveFrom)return '点一下带橙色标记的水渠。';
    return '再点绿色标记的缺口，把这段水渠原样搬过去，不用新的材料。';
  }
  if(l.phase==='stash')return '现在要用'+NAMES[l.needed]+'，手里却是'+NAMES[l.later]+'。点「囤积」，先把它收起来。';
  if(l.phase==='place-first')return '收好啦！现在是'+NAMES[l.needed]+'，把它铺到黄色标记的格子。';
  if(l.phase==='retrieve')return '前面的水渠铺好了！点上方「取回」，把刚才暂存的水渠拿回来。';
  return '取回成功！把'+NAMES[l.later]+'铺到黄色格子，把水路接上。';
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

function createTools(state,{ sound, say, sayAfterPaving, now, random, startClock }){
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
  const instructions={shi:'点石块或水渠就能炸掉。树、房子、泉眼和土坎不能炸。',
    ten:'点一块空田，放下十字水渠。',real:'先点自己铺的水渠，再点要搬去的空田格。',
    bomb:'点石块或水渠。树、房子、泉眼、土坎和水池不能炸。',
    hammer:'点自己铺的水渠，就能收回来再用。',rotate:'点自己铺的水渠看看转向效果。再点一次，就转过去。'};
  function select(r,kind,id,slot=null){
    if(r.mode?.id===id&&r.mode.kind===kind&&r.mode.slot===slot){
      sound.play('click');clearMode(r);say(prompt(r)||'已取消，继续铺渠。');return;
    }
    r.mode={kind,id,slot};r.moveFrom=null;
    sound.play('select');say(prompt(r)||(instructions[id]||'点亮着的格子。')+' 想取消就再点一次图标。');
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
      settled(r,prompt(r)||'收着的水渠回来了，手里那段往后排一位。');
      state.queueMotion={kind:'return',time:now()};feedback('stashOut',{mask});return;
    }
    if(r.stashCycle||!r.queue.length)return;
    startClock(r,now());r.stash=r.queue.shift();r.stashCycle=true;r.last=null;r.streak=0;
    if(active(r.roleLesson))r.roleLesson.phase='place-first';
    settled(r,prompt(r)||'这根我先替你收着。想用时再点一下。');
    state.queueMotion={kind:'advance',time:now()};feedback('stashIn',{mask:r.stash});
  }
  function useItem(slot){
    const r=state.round,id=r.bag[slot];
    if(r.ended||r.flowing||state.overlay||r.repair||!canUseItem(r,slot)||r.remaining<=0)return;
    if(active(r.roleLesson)||active(r.wrenchLesson)&&(r.wrenchLesson.phase!=='repair'||id!=='rotate')){reject();return;}
    if(id==='time'){
      if(!consume(r,'item',slot))return;
      r.remaining+=15;settled(r,'用掉一个沙漏，多了 15 秒。');feedback('time',{slot});return;
    }
    if(id==='cross'){
      if(!consume(r,'item',slot))return;
      r.queue.unshift(15);r.streak=0;
      settled(r,'下一段先铺十字水渠，其他材料往后排。这关扣 50 分。');
      state.queueMotion={kind:'return',time:now()};feedback('cross',{slot,mask:15});return;
    }
    if(id==='cart'){
      if(!consume(r,'item',slot))return;
      const oldMasks=r.queue.slice(0,4);
      r.queue.splice(0,4,...Array.from({length:4},()=>MASKS[Math.floor(random()*MASKS.length)]));
      r.streak=0;settled(r,'推车随机换掉了手里这段和后面三段水渠。');
      state.queueMotion={kind:'shuffle',time:now()};feedback('cart',{slot,oldMasks});return;
    }
    if(id==='compass'){
      const k=suggestPlacement(r);
      if(!k){settled(r);reject('没找到能接上水的位置，指南针还在。');return;}
      if(!consume(r,'item',slot))return;
      settled(r,'把手里的水渠铺到蓝绿色格子，就能接上水。');
      r.hint=k;feedback('compass',{k,slot});return;
    }
    select(r,'item',id,slot);
  }
  function operate(k){
    const r=state.round,{kind,id,slot}=r.mode,pipe=r.pipes[k],terrain=r.terrain[k];
    if(!eligibleMode(r,k)){
      reject(['house','tree','spring','high','void'].includes(terrain)&&['shi','bomb'].includes(id)?
        '这个不能炸，换个地方试试。':pipe?.source==='pre'?'原来就有的水渠不能搬、不能收，也不能转。':
        id==='rotate'&&pipe?.mask===15?'十字水渠转了也一样，扳手还在。':'点亮着的格子试试。');
      return;
    }
    if((id==='real'&&!r.moveFrom)||(id==='rotate'&&r.moveFrom!==k)){
      r.moveFrom=k;sound.play('select');say(prompt(r)||(id==='real'?'再点你想搬过去的空田格。':'再点这一格确认转向。'));return;
    }
    const from=r.moveFrom,isTeaching=teaching(r);
    if(!consume(r,kind,slot))return;
    r.streak=0;
    if(id==='real'){
      r.pipes[k]=r.pipes[from];delete r.pipes[from];
      if(isTeaching){r.roleLesson.phase='done';r.lastTick=now();}
      settled(r,isTeaching?'搬对啦！缺口接上了，接着铺吧。':ROLES[r.role].use);
      feedback(id,{k,from,mask:r.pipes[k].mask});
    }else if(id==='rotate'){
      const oldMask=pipe.mask;pipe.mask=rotateMask(oldMask);
      if(isTeaching){r.wrenchLesson.phase='done';r.lastTick=now();}
      settled(r,isTeaching?'修好啦！竖渠变成横渠，水路接上了。':'水渠转好了，用掉一把扳手。');
      feedback(id,{k,slot,pipe,mask:pipe.mask,oldMask});
    }else if(id==='hammer'){
      delete r.pipes[k];r.queue.unshift(pipe.mask);
      settled(r,'收回来啦！这段水渠现在可以再铺一次。');feedback(id,{k,mask:pipe.mask,slot});
      state.queueMotion={kind:'return',time:now()};
    }else if(id==='ten'){
      r.pipes[k]={mask:15,source:'skill'};
      settled(r);sayAfterPaving(ROLES[r.role].use);feedback(id,{k,mask:15});
    }else{
      if(terrain==='rock')delete r.terrain[k];else delete r.pipes[k];
      settled(r,terrain==='rock'?'石块炸开啦！底下这格也算在内，可以铺水渠了。':ROLES[r.role].use);
      feedback(id,{k,slot,terrain,mask:pipe?.mask});
    }
  }
  function repairAction(action,value){
    const r=state.round,repair=r.repair;
    if(!repair)return;
    if(action==='repair-finish'){
      r.repair=null;r.wet=new Set();r.lastTick=now();state.toolFX.length=0;
      sound.play('select');sayAfterPaving('接着铺吧！倒计时继续，这局最多拿两星。');return;
    }
    if(!repair.left)return;
    if(action==='cell'){
      if(!selfPipe(r.pipes[value])){reject('点一段自己铺的水渠。空格和原来就有的水渠不能换。');return;}
      repair.selected=value;repair.mask=null;
      sound.play('select');say('选个新形状，再点「确认替换」。');return;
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
      say(repair.left?'换好了！还可以再换一段，也可以接着铺。':'两次机会都用完了，点「完成维修」接着铺。');
      feedback('repair',{k,mask});
    }
  }
  return {useSkill,useItem,operate,repairAction,reject,clearMode};
}
module.exports={createTools,teaching,prompt,wrenchTarget,roleTarget,roleSkillAllowed,canUseItem,eligibleMode,cellAllowed};
