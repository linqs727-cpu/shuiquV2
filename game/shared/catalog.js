// V36 roles, progression and demonstration prices.
const ROLES=[
{id:'shi',name:'阿石',job:'爆破手',skill:'爆破',icon:'bomb',desc:'炸掉一块石头或一段水渠，原来就有的水渠也能炸。每局一次。',enter:'这石头碍事，看我的！',use:'砰——清喽！',success:'水来喽，这田活啦！',fail:'哎呀，还有些田没浇到呢……'},
{id:'ten',name:'阿十',job:'水管匠',skill:'十字',icon:'cross',desc:'多铺一段十字水渠，不用手里的材料，也不扣分。',enter:'管接头我最在行！',use:'四岔口，给您接上嘞！',success:'水都接上啦，快看看田里！',fail:'差一个口，水拐不过弯……'},
{id:'real',name:'阿实',job:'搬运工',skill:'改道',icon:'cart',desc:'把自己铺的一段水渠原样搬到空田格。原来就有的不能搬。',enter:'管子搁哪儿，您说个地儿。',use:'挪过去嘞，稳当！',success:'这水走得顺！',fail:'这块儿不该堵呀……'},
{id:'market',name:'阿市',job:'仓管员',skill:'囤积',icon:'stash',desc:'先收起手里的一段水渠，需要时再拿回来。每局一次。',enter:'先收起来，留着后头准能用上！',use:'这根我先替你收着。',success:'瞧，囤的这根用上啦！',fail:'啧，剩的这根白囤了。'}];
const ITEMS=[
{id:'time',name:'沙漏',desc:'本关增加 15 秒',price:12,cost:0},
{id:'bomb',name:'炸药',desc:'炸掉一块石头或一段水渠，不扣分',price:18,cost:0},
{id:'cross',name:'十字水渠',desc:'下一段换成十字水渠，扣 50 分',price:24,cost:50},
{id:'hammer',name:'回收锤',desc:'收回自己铺的一段水渠，可以再铺',price:30,cost:0,once:true},
{id:'rotate',name:'扳手',desc:'把自己铺的一段水渠顺时针转 90°',price:42,cost:0,once:true,icon:'wrench'},
{id:'compass',name:'指南针',desc:'标出手里这段能接上水的位置',price:36,cost:0,once:true},
{id:'cart',name:'推车',desc:'随机换掉手里这段和后面三段',price:60,cost:0,once:true}
];
const ROLE_LEVEL = [1,8,10,12];
const ITEM_UNLOCK = { rotate:5,time:6,bomb:7,cross:9,hammer:11,compass:13,cart:15 };
const ITEM_CUE = { time:'time',bomb:'bomb',cross:'cross',hammer:'hammer',rotate:'turn',cart:'shuffle',compass:'hint',shi:'bomb',ten:'cross',real:'move',stashIn:'stashIn',stashOut:'stashOut',repair:'repair' };
const EXPAND_PRICES = {4:40,5:60};
const getItem = id => ITEMS.find(item => item.id===id);
const itemArt = item => item.icon || item.id;
const fixedRole = level => level.id<=7?0:level.id===8?1:level.id===10?2:level.id===12?3:null;
const allowedRoles = level => ROLES.map((r,i)=>i).filter(i=>ROLE_LEVEL[i]<=level.id);
const validRole = (level,i) => fixedRole(level) ?? (allowedRoles(level).includes(i)?i:0);
const skillOpen = level => level.id>=3;
const bagOpen = level => level.id>=5;
const itemPlayable = (level,id) => !!id&&(ITEM_UNLOCK[id]<=level.id||(level.id>=6&&['bomb','cross'].includes(id)));
const unlockedItem = (profile,id) => ITEM_UNLOCK[id]<=profile.unlocked+1;
const rotateMask = mask => ((mask<<1)&15)|((mask>>3)&1);
module.exports={ROLES,ITEMS,ROLE_LEVEL,ITEM_UNLOCK,ITEM_CUE,EXPAND_PRICES,getItem,itemArt,fixedRole,allowedRoles,validRole,skillOpen,bagOpen,itemPlayable,unlockedItem,rotateMask};
