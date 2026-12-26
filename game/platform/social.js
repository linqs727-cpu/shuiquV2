const RANK_OPT_IN='canal-friend-ranking-consent-v1';
const CHALLENGE='canal-level-v1';

function readChallenge(query){
  if(query?.challenge!==CHALLENGE||typeof query.level!=='string'||!/^[1-9]\d{0,3}$/.test(query.level)||
     typeof query.stars!=='string'||!/^[1-3]$/.test(query.stars))return null;
  return {level:Number(query.level),stars:Number(query.stars)};
}

function createSocial(wx,report){
  const friendsAvailable=typeof wx.getOpenDataContext==='function';
  const shareAvailable=typeof wx.shareAppMessage==='function';
  let context,authorized=false,authorizing,opening,layoutKey='';

  function connect(){
    if(context)return context;
    const next=wx.getOpenDataContext();
    if(!next?.canvas||typeof next.postMessage!=='function')throw new Error('好友榜画布不可用');
    context=next;
    return context;
  }
  function post(message){
    try{connect().postMessage(message);return true;}
    catch(error){report('微信好友榜',error);return false;}
  }
  function openFriends(){
    if(!friendsAvailable)return Promise.resolve('unsupported');
    if(opening)return opening;
    const authorize=authorized||typeof wx.requirePrivacyAuthorize!=='function'?Promise.resolve():
      new Promise((resolve,reject)=>wx.requirePrivacyAuthorize({success:resolve,fail:reject}));
    opening=authorize.then(()=>{
      connect();
      authorized=true;
      try{wx.setStorageSync?.(RANK_OPT_IN,true);}catch(error){report('保存好友榜设置',error);}
      return 'ready';
    },()=> 'privacy').catch(error=>{
      report('打开好友榜',error);return 'unavailable';
    }).finally(()=>{opening=null;});
    return opening;
  }
  function priorConsent(){
    if(authorized)return Promise.resolve(true);
    if(authorizing)return authorizing;
    try{
      if(wx.getStorageSync?.(RANK_OPT_IN)!==true)return Promise.resolve(false);
    }catch(error){return Promise.resolve(false);}
    if(typeof wx.getPrivacySetting!=='function')return Promise.resolve(false);
    authorizing=new Promise(resolve=>wx.getPrivacySetting({
      success:res=>resolve(res?.needAuthorization===false),fail:()=>resolve(false),
    })).catch(()=>false).then(allowed=>{
      if(allowed)authorized=true;
      return authorized;
    }).finally(()=>{authorizing=null;});
    return authorizing;
  }
  function syncProgress({clear,stars,score}){
    if(!friendsAvailable||clear<=0)return;
    const message={type:'progress',clear,stars,score};
    if(authorized)post(message);
    else priorConsent().then(allowed=>{if(allowed)post(message);});
  }
  function drawFriends(ctx,box,ratio){
    if(!authorized||!context)return false;
    try{
      const canvas=context.canvas,scale=Math.min(3,Math.max(1,ratio||1));
      const width=Math.round(box.w*scale),height=Math.round(box.h*scale);
      const key=[width,height,scale].join(':');
      if(layoutKey!==key){
        canvas.width=width;canvas.height=height;
        if(!post({type:'layout',scale}))return false;
        layoutKey=key;
      }
      ctx.drawImage(canvas,box.x,box.y,box.w,box.h);
      return true;
    }catch(error){
      report('绘制好友榜',error);
      context=null;layoutKey='';
      return false;
    }
  }
  function shareChallenge(level,stars){
    if(!shareAvailable)return false;
    try{
      wx.shareAppMessage({
        title:'我在《水渠大作战》第 '+level.id+' 关「'+level.name+'」拿了 '+stars+' 星，一起来试试！',
        query:'challenge='+CHALLENGE+'&level='+level.id+'&stars='+stars,
      });
      return true;
    }catch(error){report('分享好友挑战',error);return false;}
  }
  return {
    friendsAvailable,shareAvailable,openFriends,syncProgress,drawFriends,shareChallenge,
    refreshFriends:()=>post({type:'refresh'}),
    pageFriends:step=>post({type:'page',step}),
  };
}

module.exports={createSocial,readChallenge};
