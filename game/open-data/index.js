const SCORE_KEY='canal.friend.progress.v1';

function validProgress(row){
  return row&&Number.isSafeInteger(row.clear)&&row.clear>0&&Number.isSafeInteger(row.stars)&&
    row.stars>=0&&row.stars<=row.clear*3&&Number.isSafeInteger(row.score)&&row.score>=0;
}
function decodeProgress(list){
  const item=Array.isArray(list)?list.find(entry=>entry?.key===SCORE_KEY):null;
  if(typeof item?.value!=='string')return null;
  try{const row=JSON.parse(item.value);return validProgress(row)?row:null;}
  catch(error){return null;}
}
function compareProgress(a,b){
  return b.stars-a.stars||b.clear-a.clear||b.score-a.score;
}
function friendRows(users){
  const rows=[];
  for(const friend of users){
    const progress=decodeProgress(friend?.KVDataList);
    if(!progress)continue;
    const name=typeof friend.nickname==='string'?Array.from(friend.nickname.trim()).slice(0,24).join(''):'';
    const avatar=typeof friend.avatarUrl==='string'&&/^https:\/\/[\w.-]+\.qlogo\.cn\//i.test(friend.avatarUrl)?
      friend.avatarUrl:'';
    rows.push({clear:progress.clear,stars:progress.stars,score:progress.score,name:name||'微信好友',avatar});
  }
  rows.sort(compareProgress);
  let rank=0;
  return rows.map((row,index)=>{
    if(!index||compareProgress(rows[index-1],row)!==0)rank=index+1;
    return {...row,rank};
  });
}
function callWx(wx,method,options){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('微信接口响应超时')),8000);
    const success=value=>{clearTimeout(timer);resolve(value);};
    const fail=error=>{clearTimeout(timer);reject(error);};
    try{wx[method]({...options,success,fail});}catch(error){fail(error);}
  });
}

function installFriendLeaderboard(wx){
  const canvas=wx.getSharedCanvas(),ctx=canvas.getContext('2d');
  const avatars=new Map();
  let scale=0,rows=[],page=0,request=0,pending=Promise.resolve(),syncFailed=false;
  let status='加载好友成绩…';

  function pageSize(){
    return Math.max(1,Math.floor((canvas.height/scale-56)/38));
  }
  function drawText(value,x,y,color='#65492e',size=12,align='left',weight=600){
    ctx.font=weight+' '+size+'px sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';
    ctx.fillStyle=color;ctx.fillText(value,x,y);
  }
  function shortName(value,width){
    ctx.font='700 12px sans-serif';
    if(ctx.measureText(value).width<=width)return value;
    const letters=Array.from(value);
    while(letters.length&&ctx.measureText(letters.join('')+'…').width>width)letters.pop();
    return letters.join('')+'…';
  }
  function avatar(url,x,y){
    ctx.fillStyle='#c5d198';ctx.fillRect(x,y,24,24);
    if(!url||typeof wx.createImage!=='function')return;
    let entry=avatars.get(url);
    if(!entry){
      try{
        const image=wx.createImage();
        entry={image,ready:false};avatars.set(url,entry);
        image.onload=()=>{entry.ready=true;draw();};
        image.src=url;
      }catch(error){avatars.set(url,{ready:false});}
    }
    if(entry?.ready)ctx.drawImage(entry.image,x,y,24,24);
  }
  function draw(){
    if(!scale||!ctx)return;
    const w=canvas.width/scale,h=canvas.height/scale;
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#f5e6be';ctx.fillRect(0,0,w,h);
    if(status){drawText(status,w/2,h/2,'#725635',12,'center');return;}
    const size=pageSize(),pages=Math.max(1,Math.ceil(rows.length/size));
    page=Math.min(page,pages-1);
    ctx.fillStyle='#e3c895';ctx.fillRect(0,0,w,29);
    drawText('名次',10,14);drawText('微信好友',47,14);
    drawText('通关',w-63,14,'#65492e',11,'right');
    drawText('累计星',w-10,14,'#65492e',11,'right');
    for(const [i,entry] of rows.slice(page*size,(page+1)*size).entries()){
      const top=29+i*38;
      ctx.fillStyle=i%2?'#f8ebcb':'#f0dfb5';ctx.fillRect(0,top,w,38);
      drawText(entry.rank,10,top+19,'#73562e',12,'left',800);
      avatar(entry.avatar,43,top+7);
      drawText(shortName(entry.name,Math.max(12,w-155)),73,top+19,'#5f462b',12,'left',700);
      drawText(entry.clear+' 关',w-63,top+19,'#65492e',12,'right');
      drawText('★ '+entry.stars,w-10,top+19,'#72521e',12,'right',800);
    }
    drawText('第 '+(page+1)+' / '+pages+' 页'+(syncFailed?' · 我的成绩待同步':''),w/2,h-12,'#795e3a',11,'center');
  }
  function sync(record){
    if(!validProgress(record))return;
    pending=pending.then(async()=>{
      const {KVDataList}=await callWx(wx,'getUserCloudStorage',{keyList:[SCORE_KEY]});
      const old=decodeProgress(KVDataList);
      if(!old||compareProgress(record,old)<0){
        await callWx(wx,'setUserCloudStorage',{KVDataList:[{key:SCORE_KEY,value:JSON.stringify(record)}]});
      }
      syncFailed=false;
    }).catch(()=>{syncFailed=true;});
  }
  async function refresh(){
    const current=++request;
    status='加载好友成绩…';rows=[];page=0;draw();
    try{
      await pending;
      if(current!==request)return;
      const result=await callWx(wx,'getFriendCloudStorage',{keyList:[SCORE_KEY]});
      if(current!==request)return;
      avatars.clear();
      rows=friendRows(Array.isArray(result?.data)?result.data:[]);
      status=rows.length?'':syncFailed?'成绩暂未同步，请稍后刷新':'还没有好友成绩，先通一关吧';
    }catch(error){
      if(current!==request)return;
      const reason=error?.errMsg||error?.message||'';
      status=/privacy|auth|permission/i.test(reason)?'好友榜暂未授权，可查看我的成绩':'暂时读不到好友成绩，请稍后刷新';
    }
    draw();
  }
  wx.onMessage(message=>{
    if(message?.type==='layout'&&Number.isFinite(message.scale)&&message.scale>=1&&message.scale<=3){
      scale=message.scale;draw();
    }else if(message?.type==='progress'){
      const {clear,stars,score}=message;
      sync({clear,stars,score});
    }
    else if(message?.type==='refresh')refresh();
    else if(message?.type==='page'&&scale&&!status&&(message.step===1||message.step===-1)){
      page=Math.max(0,page+message.step);draw();
    }
  });
}

if(typeof wx!=='undefined'&&typeof wx.getSharedCanvas==='function')installFriendLeaderboard(wx);
if(typeof module!=='undefined')module.exports={SCORE_KEY,friendRows,installFriendLeaderboard};
