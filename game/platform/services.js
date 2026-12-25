const config=require('../service.config');

function createServices(wx,settings=config,report=()=>{}){
  const adInstances=new Map();
  let showing=false;
  let banner=null,bannerLayout=null,bannerVisible=false,bannerKey='',bannerHeight=0;
  function setBanner(allowed,view){
    if(settings.adsEnabled!==true||!settings.bannerAdUnitId||typeof wx.createBannerAd!=='function')return 0;
    const key=allowed&&view.width>=300&&view.height-view.safeTop-view.safeBottom>=720?
      [view.width,view.height,view.safeBottom].join(':'):'';
    if(key!==bannerKey){
      bannerKey=key;
      banner?.destroy();banner=null;bannerVisible=false;bannerHeight=0;bannerLayout=null;
      if(key){
        try{
          const current=wx.createBannerAd({adUnitId:settings.bannerAdUnitId,
            style:{left:0,top:view.height,width:view.width}});
          banner=current;
          const reset=()=>{
            if(banner!==current)return;
            current.destroy();banner=null;bannerVisible=false;bannerHeight=0;bannerLayout=null;
          };
          current.onError(reset);
          current.onResize(size=>{
            if(banner!==current)return;
            if(!size.height||size.height>110){reset();return;}
            current.style.left=Math.round((view.width-size.width)/2);
            current.style.top=Math.floor(view.height-view.safeBottom-size.height);
            bannerLayout=size.height+8;
          });
          current.onLoad(()=>{if(banner===current)bannerVisible=true;});
        }catch(error){banner=null;}
      }
    }
    if(banner&&bannerVisible&&bannerLayout){
      if(!bannerHeight){
        const current=banner;bannerHeight=bannerLayout;
        Promise.resolve().then(()=>current===banner&&current.show()).catch(()=>{
          if(current===banner){current.destroy();banner=null;bannerHeight=0;}
        });
      }
      bannerHeight=bannerLayout||0;
    }
    return bannerHeight;
  }
  function options(kind){
    return kind==='interstitial'
      ?{id:settings.interstitialAdUnitId,create:wx.createInterstitialAd}
      :{id:settings.rewardedAdUnitId,create:wx.createRewardedVideoAd};
  }
  function available(kind){
    if(settings.adsEnabled!==true)return false;
    const {id,create}=options(kind);
    return !!id&&typeof create==='function';
  }
  function play(kind){
    if(!available(kind)||showing)return Promise.resolve({status:'error',shown:false});
    const {id,create}=options(kind),interstitial=kind==='interstitial';
    let ad=adInstances.get(interstitial);
    try{
      if(!ad){ad=create.call(wx,{adUnitId:id});adInstances.set(interstitial,ad);}
    }catch(error){report('创建广告组件',error?.errMsg||error);return Promise.resolve({status:'error',shown:false});}
    showing=true;
    return new Promise(resolve=>{
      let done=false,shown=false;
      const finish=(status,exposed=shown)=>{
        if(done)return;
        done=true;showing=false;clearTimeout(timeout);
        ad.offClose?.(close);ad.offError?.(error);
        resolve({status,shown:exposed});
      };
      const close=response=>finish(interstitial||response?.isEnded===true?'complete':'cancel',true);
      const error=detail=>{report('广告组件回调',detail?.errMsg||detail);if(shown)finish('error');};
      const timeout=setTimeout(()=>finish('error'),180000);
      ad.onClose(close);ad.onError?.(error);
      Promise.resolve().then(()=>ad.show()).catch(async first=>{
        if(interstitial||done||typeof ad.load!=='function')throw first;
        await ad.load();
        if(!done)await ad.show();
      }).then(()=>{shown=true;},detail=>{report('展示广告',detail?.errMsg||detail);finish('error');});
    });
  }

  const base=typeof settings.rankingBaseUrl==='string'?settings.rankingBaseUrl.replace(/\/+$/,''):'';
  const rankingAvailable=/^https:\/\/[^/?#]+(?:\/[^?#]*)?$/.test(base)&&typeof wx.request==='function'&&typeof wx.login==='function';
  let loginPending;
  function request(path,data,method='GET',token){
    return new Promise((resolve,reject)=>wx.request({
      url:base+path,method,data,timeout:10000,header:token?{Authorization:'Bearer '+token}:undefined,
      success:res=>res.statusCode>=200&&res.statusCode<300?resolve(res.data):reject(new Error('ranking HTTP '+res.statusCode)),
      fail:reject,
    }));
  }
  function login(){
    if(!loginPending)loginPending=new Promise((resolve,reject)=>wx.login({success:res=>res.code?resolve(res.code):reject(new Error('wx.login')),fail:reject}))
      .then(code=>request('/session',{code},'POST')).then(data=>{
        if(typeof data?.token!=='string'||!data.token)throw new Error('ranking token missing');
        return data.token;
      }).catch(error=>{loginPending=null;throw error;});
    return loginPending;
  }
  async function fetchRanking(tab,level,cursor=''){
    if(!rankingAvailable)return {rows:[],nextCursor:''};
    const token=await login();
    const result=await request('/rank',{tab,level,cursor},'GET',token);
    if(!Array.isArray(result?.rows))throw new Error('rank response');
    const rows=result.rows.slice(0,50).filter(row=>row&&typeof row.name==='string').map(row=>({
      name:row.name.slice(0,24),clear:Math.max(0,Number(row.clear)||0),stars:Math.max(0,Number(row.stars)||0),
      score:Math.max(0,Number(row.score)||0),time:Math.max(0,Number(row.time)||0),revives:Math.max(0,Number(row.revives)||0),
      me:row.me===true,
    }));
    const nextCursor=typeof result.nextCursor==='string'&&result.nextCursor!==cursor?result.nextCursor.slice(0,256):'';
    return {rows,nextCursor};
  }
  async function submitRanking(result){
    if(!rankingAvailable)return;
    return request('/settlement',result,'POST',await login());
  }
  return {available,play,setBanner,rankingAvailable,fetchRanking,submitRanking};
}
module.exports={createServices};
