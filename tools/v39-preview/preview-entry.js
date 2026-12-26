const { createWechat } = require('./platform/wechat');
const { buildGame } = require('./app');

// Local QR preview fixture. Every run uses a new in-memory store and event owner.
function startPreview(wx){
  let environment;
  try{environment=wx.getAccountInfoSync?.()?.miniProgram?.envVersion;}
  catch(error){}
  if(environment==='trial'||environment==='release'){
    wx.showModal?.({title:'V39 扫码验收专用',content:'请从开发者工具点「预览」，再扫码进入。',showCancel:false});
    return;
  }

  const native=createWechat(wx), captured=new Map();
  let current=null;

  function inside(box,x,y){
    return box&&x>=box.x&&x<box.x+box.w&&y>=box.y&&y<box.y+box.h;
  }

  function drawReset(test,state,metrics){
    test.button=null;
    if(current!==test||state.hidden||!state.home||state.overlay!=='home'||test.opening?.active)return;
    const button={x:12,y:Math.min(metrics.stage.h-metrics.safeBottom-56,metrics.safeTop+147),w:128,h:42};
    const ctx=native.screen.getContext('2d');
    ctx.save();
    ctx.fillStyle='#d7ad54';ctx.fillRect(button.x,button.y,button.w,button.h);
    ctx.fillStyle='#253d2e';ctx.fillRect(button.x+1,button.y+1,button.w-2,button.h-2);
    ctx.font='700 13px "Microsoft YaHei","PingFang SC",sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff3cb';
    ctx.fillText('V39 测试 · 重测首播',button.x+button.w/2,button.y+button.h/2);
    ctx.restore();
    test.button=button;
  }

  function freshRun(){
    const previous=current;
    if(previous){
      previous.handlers?.visibility(true);
      try{Promise.resolve(previous.context?.close?.()).catch(()=>{});}
      catch(error){}
    }
    const store=new Map(), test={handlers:null,opening:null,button:null,context:null};
    current=test;
    const privateHost={
      ...native,
      // These methods never delegate to the real WeChat storage or services.
      services:undefined,
      launchChallenge:undefined,
      load:key=>store.get(key),
      save(key,value){if(current===test)store.set(key,value);return true;},
      requestFrame(fn){return native.requestFrame(()=>{if(current===test)fn();});},
      createAudioContext(){
        if(!test.context)test.context=native.createAudioContext();
        return test.context;
      },
      events(handlers){if(current===test)test.handlers=handlers;},
    };
    buildGame(privateHost,{
      opening(value){test.opening=value;},
      frame(state,ui,metrics){drawReset(test,state,metrics);},
    }).catch(error=>native.report('V39 验收工程启动',error));
  }

  native.events({
    down(id,x,y){
      if(inside(current?.button,x,y))captured.set(id,current);
      else current?.handlers?.down(id,x,y);
    },
    move(id,x,y){if(!captured.has(id))current?.handlers?.move(id,x,y);},
    up(id,x,y){
      if(captured.has(id)){
        const owner=captured.get(id);
        captured.delete(id);
        if(owner===current&&inside(current.button,x,y))freshRun();
        return;
      }
      current?.handlers?.up(id,x,y);
    },
    cancel(){captured.clear();current?.handlers?.cancel();},
    resize(){captured.clear();current?.handlers?.resize();},
    visibility(value){
      captured.clear();
      if(current)current.button=null;
      current?.handlers?.visibility(value);
    },
    wheel(...args){current?.handlers?.wheel(...args);},
    audioInterruption(value){current?.handlers?.audioInterruption(value);},
  });
  freshRun();
}

startPreview(wx);
