const tracks=[
  {file:'stream.mp3',bus:'ambience',setting:'ambienceEnabled'},
  {file:'birds.mp3',bus:'ambience',setting:'ambienceEnabled'},
  {file:'score.mp3',bus:'music',setting:'musicEnabled'},
];

// The stage clock supplies an offset for late decoding or delayed audio authorization.
function createOpeningAudio(host,sound,profile,assetPath){
  let session=null;
  const tails=new Set();
  const report=(file,error)=>host.report('V39 开场音频 '+file,error);

  function begin(){
    stopTails();
    if(profile.soundEnabled===false)return;
    const selected=tracks.filter(track=>profile[track.setting]!==false);
    if(!selected.length)return;
    session={tracks:selected.map(track=>({...track})),started:[],anchor:null};
    sound.unlock();
    prepare(session,sound.openingMixer());
  }

  function prepare(playing,mixer){
    if(!playing||!mixer)return;
    for(const track of playing.tracks){
      if(track.requested)continue;
      track.requested=true;
      Promise.resolve().then(()=>host.readBinary(assetPath+track.file)).then(bytes=>(
        session===playing?mixer.decode(bytes):null
      )).then(buffer=>{
        if(session===playing)track.buffer=buffer;
      }).catch(error=>{if(session===playing)report(track.file,error);});
    }
  }

  function update(elapsed){
    const playing=session,mixer=playing&&sound.openingMixer();
    if(!mixer)return;
    prepare(playing,mixer);
    const context=mixer.context;
    if(context.state!=='running')return;
    if(!playing.tracks.some(track=>track.buffer&&!track.fired))return;
    const now=context.currentTime;
    // Once a track starts, use the same audio-clock origin for any later tracks.
    playing.anchor??=now-elapsed/1000;
    const when=now+.012,offset=when-playing.anchor;
    for(const track of playing.tracks){
      if(track.fired||!track.buffer||offset>=track.buffer.duration)continue;
      track.fired=true;
      let source,gain;
      try{
        source=context.createBufferSource();
        gain=context.createGain();
        source.buffer=track.buffer;
        source.connect(gain);
        gain.connect(mixer[track.bus]);
        const entry={source,gain,context};
        playing.started.push(entry);
        source.onended=()=>{
          tails.delete(entry);
          const index=playing.started.indexOf(entry);
          if(index>=0)playing.started.splice(index,1);
          disconnect(source,gain);
        };
        source.start(when,offset);
      }catch(error){
        disconnect(source,gain);
        report(track.file,error);
      }
      track.buffer=null;
    }
  }

  function disconnect(source,gain){
    try{source?.disconnect();}catch(error){}
    try{gain?.disconnect();}catch(error){}
  }

  function stopTails(){
    for(const {source,gain} of tails){
      try{source.stop();}catch(error){}
      disconnect(source,gain);
    }
    tails.clear();
  }

  function finish(reason){
    const playing=session;
    session=null;
    if(!playing)return;
    for(const track of playing.tracks)track.buffer=null;
    for(const entry of [...playing.started]){
      const {context,source,gain}=entry;
      if(reason==='complete'){tails.add(entry);continue;} // The supplied tracks already fade out.
      try{
        if(reason==='skip'&&context.state==='running'){
          const now=context.currentTime;
          gain.gain.setValueAtTime(gain.gain.value,now);
          gain.gain.linearRampToValueAtTime(0,now+.085);
          source.stop(now+.085);
          tails.add(entry);
        }else{
          source.stop();
          disconnect(source,gain);
        }
      }catch(error){disconnect(source,gain);}
    }
  }

  return {begin,update,finish,stopTails,unlock:()=>{if(session)sound.unlock(true);}};
}

module.exports={createOpeningAudio};
