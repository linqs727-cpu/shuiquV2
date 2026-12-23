// Separate developer preview entry. The production game does not import this file.
function createPreviewHost(wx,host){
  let environment;
  try{environment=wx.getAccountInfoSync?.()?.miniProgram?.envVersion;}
  catch(error){host.report('预览环境识别',error);}
  if(environment==='release')return host;

  const memory=new Map();
  const fixture={rewards:[1,2,3,4,5],introSeen:true,bag:['rotate','time',null,null],gifted:['rotate','time']};
  function play(kind){
    if(kind!=='rewarded'||typeof wx.showModal!=='function')return Promise.resolve({status:'error',shown:false});
    return new Promise(resolve=>wx.showModal({
      title:'模拟激励视频',
      content:'复活验收专用。选择模拟看完进入维修，选择取消返回救援页。',
      confirmText:'模拟看完',
      cancelText:'模拟取消',
      success:result=>resolve({status:result.confirm?'complete':'cancel',shown:true}),
      fail:()=>resolve({status:'error',shown:false}),
    }));
  }
  return {...host,
    load:key=>memory.get(key)||fixture,
    save:(key,value)=>memory.set(key,value),
    services:{...host.services,available:kind=>kind==='rewarded'&&typeof wx.showModal==='function',play},
  };
}

module.exports={createPreviewHost};
