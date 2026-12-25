// Original V36 synthesis and mixer, with the host's native WebAudio API.
function decode(context, bytes) {
 return new Promise((resolve, reject) => {
  const result = context.decodeAudioData(bytes, resolve, reject);
  if (result && typeof result.then === 'function') result.then(resolve, reject);
 });
}
function createSound(host,state,P,isOpening=()=>false) {
 let S,homeActive,overlayType;
 const CELEBRATION_PCM = {};
const SFX=(()=>{
 let audio=null,master=null,noiseBuffer=null,water=null,muted=false,resuming=null,generation=0,interrupted=false,gestureResumed=false;
 const active=new Set(),recent=new Map(),channels=new Map(),epochs={effects:0,villager:0,ambience:0,music:0};
 const reported=new Set();
 const buses={};let route='effects',ambientMode='',ambientNext=0,ambientWind=null,villageNext=0,crowdUntil=0;
 let musicBuffer=null,musicLoading=null,musicFailed=false,music=null,musicOffset=0;const musicTails=new Set();
 const channelOn=ch=>ch==='effects'?P.effectsEnabled!==false:ch==='villager'?P.villagersEnabled!==false:ch==='music'?P.musicEnabled!==false:P.ambienceEnabled!==false;
 const available=()=>P.soundEnabled!==false&&!state().hidden&&!interrupted;
 const PLAY_VOLUME=.45;
 function reportOnce(scope,error){
  if(reported.has(scope))return;
  reported.add(scope);host.report(scope,error);
 }
 function connectOutput(context,gain){
  let limiter;
  try{
   limiter=context.createDynamicsCompressor();
   limiter.threshold.value=-16;limiter.knee.value=12;limiter.ratio.value=4;limiter.attack.value=.004;limiter.release.value=.15;
   limiter.connect(context.destination);gain.connect(limiter);
  }catch(error){
   try{limiter?.disconnect()}catch(e){}
   gain.connect(context.destination);
   reportOnce('audio limiter unavailable',error);
  }
 }
 function initialize(){
  const context=host.createAudioContext?.();
  if(!context)return;
  try{
   const gain=context.createGain();gain.gain.value=PLAY_VOLUME;
   const inputs={};
   for(const ch of Object.keys(epochs)){
    const bus=context.createGain();bus.gain.value=channelOn(ch)?1:0;bus.connect(gain);inputs[ch]=bus;
   }
   connectOutput(context,gain);
   Object.assign(buses,inputs);audio=context;master=gain;
  }catch(error){
   try{Promise.resolve(context.close?.()).catch(()=>{})}catch(e){}
   throw error;
  }
  try{
   const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*2),context.sampleRate);
   const data=buffer.getChannelData(0);let seed=9137;
   for(let i=0;i<data.length;i++){seed=(seed*1664525+1013904223)>>>0;data[i]=(seed/4294967296)*2-1}
   noiseBuffer=buffer;
  }catch(error){reportOnce('audio effects buffer',error)}
 }
 function unlock(retry=false){
  if(!available())return;
  if(!audio){
   try{initialize()}catch(error){reportOnce('audio initialization',error);return}
  }
  if(!audio)return;
  try{
   const status=audio.state;
   // WeChat can report "default" before the native context has ever run.
   const needsResume=status==='default'||status==='suspended'||status==='interrupted'||(retry&&!gestureResumed&&status==='running');
   if(needsResume&&(!resuming||retry)){
    const pending=Promise.resolve(audio.resume()).then(()=>{
     if(resuming===pending&&retry)gestureResumed=audio.state==='running';
    }).catch(error=>reportOnce('audio resume',error)).then(()=>{
     if(resuming!==pending)return;
     resuming=null;
     try{syncAmbience()}catch(error){reportOnce('audio ambience playback',error)}
    });
    resuming=pending;
   }
   else if(status==='running')syncAmbience();
  }catch(error){reportOnce('audio resume',error);}
 }
 function restore(){if(audio)unlock()}
 function interruption(value){
  interrupted=value;
  if(value)halt();else restore();
 }
 function ready(){return !!audio&&!!master&&!muted&&available()&&audio.state==='running'}
 function source(node){active.add(node);channels.set(node,route);node.onended=()=>{active.delete(node);channels.delete(node);try{node.disconnect()}catch(e){}};return node}
 function output(){return buses[route]||master}
 function inChannel(ch,fn){const old=route;route=ch;try{return fn()}finally{route=old}}
 function stopChannel(ch){
  epochs[ch]++;
  if(ch==='villager')crowdUntil=0;
  if(ch==='music')stopMusic(true);
  if(ch==='ambience'){ambientWind=null;ambientMode='';ambientNext=0;villageNext=0}
  if(ch==='effects'){water=null;recent.clear()}
  for(const node of [...active])if(channels.get(node)===ch){try{node.stop()}catch(e){}active.delete(node);channels.delete(node)}
 }
 function dispatch(ch,fn){
  if(!available()||!channelOn(ch))return;
  if(ready()){try{inChannel(ch,fn)}catch(e){};return}
  if(resuming){const stamp=host.now(),epoch=generation,local=epochs[ch];resuming.then(()=>{if(epoch===generation&&local===epochs[ch]&&host.now()-stamp<400&&ready()&&channelOn(ch)){try{inChannel(ch,fn)}catch(e){}}})}
 }
 function cleanup(node,...links){const ended=node.onended;node.onended=()=>{ended?.();for(const link of links){try{link.disconnect()}catch(e){}}}}
 function tone(t,from,to,dur,amp=.1,type='triangle',attack=.006){
  const o=source(audio.createOscillator()),g=audio.createGain();o.type=type;
  o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,to),t+dur);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(amp,t+attack);
  g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g);g.connect(output());cleanup(o,g);o.start(t);o.stop(t+dur+.015);
 }
 function noise(t,dur,amp,fc=1000,type='bandpass',q=.8,fade=.006){
  if(!noiseBuffer)return;
  const n=source(audio.createBufferSource()),f=audio.createBiquadFilter(),g=audio.createGain();
  n.buffer=noiseBuffer;f.type=type;f.frequency.value=fc;f.Q.value=q;
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(amp,t+fade);
  g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  n.connect(f);f.connect(g);g.connect(output());cleanup(n,f,g);n.start(t,Math.random()*.8);n.stop(t+dur+.015);
 }
 function bell(t,hz,d=.23,a=.13){
  tone(t,hz,hz*.994,d,a,'sine');
  tone(t,hz*2.01,hz*2,d*.65,a*.28,'sine');
 }
 // Each cue is short, tactile and deliberately different from the others.
 const cues={
  click(t){noise(t,.035,.075,1450,'bandpass',1.2);tone(t,520,310,.055,.065)},
  villageHover(t){noise(t,.028,.026,980,'bandpass',1.1);bell(t+.008,587.33,.10,.047);tone(t+.035,783.99,783.99,.085,.026,'sine')},
  select(t){tone(t,440,540,.075,.067);tone(t+.035,660,660,.075,.04,'sine')},
  place(t){noise(t,.075,.13,680,'lowpass',.7);tone(t,198,108,.09,.18);tone(t+.035,470,360,.055,.067,'triangle')},
  connect(t,detail={}){
   // A compact rising pentatonic pattern; no time-pressure bonus or score.
   noise(t,.05,.1,1000,'bandpass',.9);tone(t,228,122,.065,.12);
   const notes=[523.25,587.33,659.25,783.99,880],hz=notes[Math.min(4,Math.max(0,(detail.streak||1)-1))];
   bell(t+.025,hz,.16,.12);
   if(detail.count>1)bell(t+.075,hz*1.25,.17,.085);
   if(detail.milestone)bell(t+.12,hz*1.5,.25,.10);
  },
  harvest(t,full){[523.25,659.25,783.99,1046.5].forEach((hz,i)=>bell(t+i*.075,hz,.27,.095));if(full)bell(t+.29,1318.51,.32,.08)},
   fullHarvest(t){bell(t+.78,1046.5,.22,.075);bell(t+.91,1318.51,.30,.085)},
  undo(t){tone(t,300,490,.09,.1);tone(t+.045,620,820,.095,.09);noise(t,.045,.035,1600)},
  discard(t){noise(t,.15,.11,1300,'bandpass',.8);tone(t+.065,280,115,.10,.11);},
  invalid(t){tone(t,183,140,.10,.09,'triangle');noise(t,.035,.055,530,'lowpass')},
  start(t){bell(t,392,.15,.10);bell(t+.09,523.25,.2,.13);bell(t+.18,659.25,.22,.11)},
  flowStart(t){noise(t,.15,.09,800,'bandpass',.65);tone(t,180,120,.13,.11);bell(t+.06,587.33,.17,.08)},
  // Warm, brief marimba-like success and a gentler, lower-pitched failure cue.
  win(t,stars=1){[523.25,659.25,783.99].forEach((hz,i)=>bell(t+i*.095,hz,.29,.14));bell(t+.32,1046.5,.36,.12);if(stars>=2)bell(t+.43,1318.51,.32,.08);if(stars===3){bell(t+.52,1567.98,.35,.085);tone(t+.50,523.25,523.25,.35,.05,'triangle')}},
  fail(t){bell(t,392,.19,.105);bell(t+.15,329.63,.22,.09);bell(t+.31,261.63,.36,.085)},
  coin(t){bell(t,1046.5,.13,.13);bell(t+.085,1567.98,.23,.12);bell(t+.15,2093,.22,.065)},
  gift(t){[587.33,739.99,880,1174.66].forEach((hz,i)=>bell(t+i*.075,hz,.24,.095))},
  clock(t){tone(t,660,640,.07,.075,'sine');noise(t,.04,.04,1300,'bandpass')},
  time(t){for(let i=0;i<3;i++){noise(t+i*.055,.045,.045,1700,'bandpass',1.2);tone(t+i*.055,680,530,.042,.035,'sine')}bell(t+.12,523.25,.17,.075);bell(t+.19,783.99,.21,.10);bell(t+.28,1046.5,.22,.09)},
  bomb(t,detail={}){noise(t,.34,.26,470,'lowpass',.8,.003);tone(t,128,43,.25,.19,'triangle');noise(t+.018,.13,.105,1750,'bandpass',.75);for(let i=0;i<5;i++){const n=t+.085+i*.043;noise(n,.035+i*.005,.055-i*.006,detail.terrain==='rock'?1450+i*120:950+i*100,'bandpass',1.5);tone(n,180+i*55,95+i*23,.064,.038,'triangle')}},
  turn(t){noise(t,.045,.078,2100,'bandpass',2);bell(t+.013,440,.085,.085);noise(t+.082,.05,.06,2900,'bandpass',1.4);tone(t+.09,480,655,.10,.07,'triangle');bell(t+.16,880,.15,.055)},
  hammer(t){tone(t,390,185,.075,.14,'triangle');noise(t,.065,.11,1700,'bandpass',1.25);bell(t+.035,698.46,.15,.09);tone(t+.09,510,880,.16,.073,'sine');bell(t+.22,1046.5,.15,.055)},
  shuffle(t){for(let i=0;i<4;i++){noise(t+i*.05,.09,.086,550+i*160,'bandpass',.85);tone(t+i*.05,210+i*65,150+i*40,.065,.055,'triangle')}bell(t+.23,659.25,.14,.085);bell(t+.3,880,.18,.08)},
  hint(t){tone(t,450,900,.09,.057,'sine');bell(t+.09,880,.23,.083);bell(t+.22,1174.66,.23,.095)},
  cross(t){cues.place(t);bell(t+.065,523.25,.16,.085);bell(t+.12,659.25,.18,.085);bell(t+.2,987.77,.21,.08)},
  move(t){noise(t,.1,.055,1100,'bandpass',.65);tone(t+.015,270,550,.13,.074,'sine');tone(t+.18,220,118,.08,.10);bell(t+.23,660,.16,.085)},
  stashIn(t){noise(t,.13,.085,850,'bandpass',.7);tone(t+.07,440,240,.11,.07);tone(t+.17,205,145,.065,.09)},
  stashOut(t){noise(t,.08,.07,1300,'bandpass',.8);tone(t+.06,290,550,.13,.07);bell(t+.16,880,.18,.08)},
  repair(t){noise(t,.05,.05,1550,'bandpass');tone(t,340,570,.075,.07);bell(t+.12,783.99,.2,.075)},
  revive(t){[329.63,440,523.25,659.25,880].forEach((hz,i)=>bell(t+i*.085,hz,.24,.11));},
 };
 function play(name,detail){
  if(!cues[name]||!available()||!channelOn('effects'))return;
  if(!ready()){
   // A browser may finish resuming sound just after the first click handler.
   if(resuming){const stamp=host.now(),epoch=generation,local=epochs.effects;resuming.then(()=>{if(epoch===generation&&local===epochs.effects&&host.now()-stamp<350&&ready())play(name,detail)})}
   return;
  }
  try{
   const now=audio.currentTime,interval=name==='villageHover'?.13:name==='invalid'?.16:name==='click'?.055:name==='place'?.045:.06;
   if(now-(recent.get(name)??-100)<interval)return;
   recent.set(name,now);inChannel('effects',()=>cues[name](now+.008,detail));
  }catch(error){reportOnce('audio effect playback',error)}
 }
 // A sustained, quietly bubbling flow accompanies (and ends with) the actual water animation.
 function startWater(seconds){
  stopWater();if(!ready()||!channelOn('effects')||!noiseBuffer)return;
  try{
   const t=audio.currentTime+.008,end=t+Math.max(.3,Math.min(4.5,seconds));
   const n=source(audio.createBufferSource()),f=audio.createBiquadFilter(),g=audio.createGain();
   const lfo=source(audio.createOscillator()),lfoDepth=audio.createGain();
   n.buffer=noiseBuffer;n.loop=true;f.type='bandpass';f.Q.value=.65;f.frequency.value=1075;
   lfo.type='sine';lfo.frequency.value=2.8;lfoDepth.gain.value=265;lfo.connect(lfoDepth);lfoDepth.connect(f.frequency);
   g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.105,t+.12);
   g.gain.setValueAtTime(.105,Math.max(t+.13,end-.17));g.gain.linearRampToValueAtTime(.0001,end);
   n.connect(f);f.connect(g);g.connect(buses.effects);cleanup(n,f,g);cleanup(lfo,lfoDepth);n.start(t);lfo.start(t);n.stop(end+.025);lfo.stop(end+.025);
   water={n,lfo,g};
   for(let i=0;i<Math.ceil(seconds/.25);i++){
    const when=t+.09+i*.24;if(when+.13>end)break;
    tone(when,340+(i%4)*120,620+(i%4)*95,.12,.035,'sine');
   }
  }catch(e){}
 }
 function stopWater(){
  if(!water||!audio)return;const w=water;water=null;
  try{const t=audio.currentTime;w.g.gain.cancelScheduledValues(t);w.g.gain.setTargetAtTime(.0001,t,.018);w.n.stop(t+.065);w.lfo.stop(t+.065)}catch(e){}
 }
 function halt(){
  generation++;resuming=null;gestureResumed=false;stopWater();for(const ch of Object.keys(epochs))stopChannel(ch);active.clear();channels.clear();recent.clear();
 }
 function applySetting(){
  muted=P.soundEnabled===false;
  if(muted){halt();if(master)master.gain.value=0}
  else{unlock();if(master)master.gain.value=PLAY_VOLUME}
   for(const ch of Object.keys(epochs)){if(!channelOn(ch))stopChannel(ch);if(buses[ch])buses[ch].gain.value=channelOn(ch)?1:0}
   if(!muted)syncAmbience();
 }

 // Village lobby ambience only; these sounds are NOT used on settlement.
 // These timbres are never used for a playable role, story dialogue or skill.
 const profiles=[
  {base:112,pace:1.16,form:.82,vowels:[0,2,0],wave:'sawtooth'},
  {base:236,pace:.81,form:1.10,vowels:[1,2,1],wave:'triangle'},
  {base:151,pace:1.10,form:.94,vowels:[2,0,2],wave:'triangle'},
  {base:195,pace:.9,form:1.04,vowels:[1,0,1],wave:'sawtooth'}
 ];
 const vowels=[[710,1160,2550],[310,2180,3000],[430,900,2380]];
 const gestures={
  hello:[[1,1.18,.12],[1.27,.93,.17]],
  explain:[[1,.96,.115],[1.12,1.24,.105],[1.03,.83,.15]],
 };
 function syllable(t,profile,from,to,d,vowel,amp){
  // Articulated voiced pulse: harmonics excite three soft resonances; no intelligible words.
  const o=source(audio.createOscillator()),env=audio.createGain(),m=audio.createGain();
  o.type=profile.wave;o.frequency.setValueAtTime(profile.base*from,t);o.frequency.exponentialRampToValueAtTime(profile.base*(from+to)/2*1.035,t+d*.42);o.frequency.exponentialRampToValueAtTime(profile.base*to,t+d);
  env.gain.setValueAtTime(.0001,t);env.gain.exponentialRampToValueAtTime(amp,t+Math.min(.028,d*.22));env.gain.exponentialRampToValueAtTime(amp*.55,t+d*.65);env.gain.exponentialRampToValueAtTime(.0001,t+d);
  o.connect(env);const links=[env,m];m.connect(output());
  for(let i=0;i<3;i++){
   const f=audio.createBiquadFilter(),g=audio.createGain();f.type='bandpass';f.frequency.value=vowels[vowel][i]*profile.form;f.Q.value=[2.8,4,5][i];g.gain.value=[1,.63,.24][i];env.connect(f);f.connect(g);g.connect(m);links.push(f,g);
  }
  // Soft fundamental under the resonances, with a slight breath on the attack.
  tone(t,profile.base*from,profile.base*to,d,amp*.16,'triangle',.009);
  noise(t,Math.min(.052,d*.3),amp*.055,1650*profile.form,'bandpass',.95);
  cleanup(o,...links);o.start(t);o.stop(t+d+.02);
 }
 function phrase(t,profile,kind,amp=.26,variant=0){
  let at=t;const notes=gestures[kind]||gestures.explain;
  for(let i=0;i<notes.length;i++){const [f,e,len]=notes[i],d=len*profile.pace,shift=variant%2?1.045:1;syllable(at,profile,f*shift,e*shift,d,profile.vowels[(i+variant)%3],amp);at+=d+.043*profile.pace}
  return at;
 }
 const celebrationBuffers={};
 function villagers(rate,stars){
  if(rate<.6||stars<1)return;
  dispatch('villager',()=>{
   const tier=Math.max(1,Math.min(3,Number(stars)||1));
   if(!celebrationBuffers[tier]){
    const raw=CELEBRATION_PCM[tier];
    if(!raw)return;
    const buffer=audio.createBuffer(1,raw.length,24000),data=buffer.getChannelData(0);
    for(let i=0;i<raw.length;i++)data[i]=raw[i]/32768;
    celebrationBuffers[tier]=buffer;
   }
   const t=audio.currentTime+.28,n=source(audio.createBufferSource()),g=audio.createGain();
   n.buffer=celebrationBuffers[tier];g.gain.value=.64;n.connect(g);g.connect(output());cleanup(n,g);
   n.start(t);n.stop(t+n.buffer.duration+.01);crowdUntil=t+n.buffer.duration;
  })
 }
 function bird(t,amp=.04,variant=0){
  const h=variant%2?2100:1640;for(let i=0;i<2+variant%2;i++){const u=t+i*.115;tone(u,h+i*230,h*1.34+i*100,.082,amp,'sine',.013);tone(u+.053,h*1.33,h*.78,.059,amp*.47,'sine',.008)}
 }
 function chicken(t){
  for(let i=0;i<3;i++){tone(t+i*.15,430+i*65,290+i*60,.09,.026,'triangle',.008);noise(t+i*.15,.075,.025,1250,'bandpass',1.3,.012)}
 }
 function insect(t){
  for(let i=0;i<3;i++)tone(t+i*.125,3010,2870,.038,.008,'sine',.006);
 }
 function wind(mode){
  if(!noiseBuffer)return;
  const n=source(audio.createBufferSource()),f=audio.createBiquadFilter(),g=audio.createGain(),lfo=source(audio.createOscillator()),deep=audio.createGain(),t=audio.currentTime+.01;
  n.buffer=noiseBuffer;n.loop=true;f.type='lowpass';f.frequency.value=mode==='village'?570:410;f.Q.value=.2;
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(mode==='village'?.074:.036,t+.6);
  lfo.frequency.value=.17;deep.gain.value=110;lfo.connect(deep);deep.connect(f.frequency);
  n.connect(f);f.connect(g);g.connect(output());cleanup(n,f,g);cleanup(lfo,deep);n.start(t);lfo.start(t);ambientWind=n;
 }
 function ambienceScene(){
  if(homeActive&&(overlayType==='home'||overlayType==='intro'))return overlayType==='intro'?'story':'village';
  if(S.level&&!homeActive&&!overlayType&&!S.flowing&&!S.ended&&!S.repair)return 'field';
  return '';
 }
 function syncAmbience(){
  if(isOpening())return;
  syncMusic();
  if(!ready()||!channelOn('ambience')){if(ambientMode)stopChannel('ambience');return}
  const scene=ambienceScene();
  if(scene!==ambientMode){stopChannel('ambience');ambientMode=scene;if(scene){inChannel('ambience',()=>wind(scene));ambientNext=audio.currentTime+(scene==='village'?.18:2.2);villageNext=audio.currentTime+13}}
  if(scene==='village'&&audio.currentTime>=villageNext){
   villageNext=audio.currentTime+18+Math.random()*12;
   if(channelOn('villager')&&audio.currentTime>crowdUntil+.3)inChannel('villager',()=>{
    const t=audio.currentTime+.015,p={...profiles[2],base:126};
    const end=phrase(t,p,'hello',.095,1);
    crowdUntil=phrase(end+.22,{...profiles[1],base:183},'explain',.08,0);
   });
  }
  if(!scene||audio.currentTime<ambientNext)return;
  const t=audio.currentTime+.02;
  ambientNext=t+(scene==='village'?5.5+Math.random()*4:9+Math.random()*6);
  inChannel('ambience',()=>{
   if(scene==='village'){if(Math.random()<.74)bird(t,.045,Math.floor(Math.random()*4));else chicken(t)}
   else if(scene==='field'){if(Math.random()<.78)insect(t);else bird(t,.016,0)}
   // No animal calls over the opening dialogue; ambient bed only.
  });
 }
 function sprout(full){
  dispatch('ambience',()=>{const t=audio.currentTime+.22;bird(t,full?.039:.028,1);if(full)bird(t+.35,.024,0)})
 }
 // BGM transport: one original track, played only inside a level. Keep its playhead
 // across pauses/levels, fade every start/stop, duck under the irrigation sequence.
 function musicTarget(){
  if(!ready()||!channelOn('music')||homeActive||!S.level||S.ended||overlayType)return 0;
  return S.flowing?.16:.37;
 }
 function releaseMusic(m){musicTails.delete(m);try{m.n.disconnect();m.g.disconnect()}catch(e){}}
 function stopMusic(hard=false){
  if(!audio)return;
  const t=audio.currentTime;
  if(music){
   const m=music;music=null;
   const length=m.n.loopEnd||musicBuffer?.duration||51.2;
   musicOffset=(m.offset+Math.max(0,t-m.start))%length;
   if(hard){try{m.n.stop(t)}catch(e){}releaseMusic(m)}
   else{
    musicTails.add(m);
    try{m.g.gain.cancelScheduledValues(t);m.g.gain.setTargetAtTime(0,t,.055);m.n.stop(t+.30)}catch(e){releaseMusic(m)}
   }
  }
  if(hard)for(const m of [...musicTails]){try{m.n.stop(t)}catch(e){}releaseMusic(m)}
 }
 function loadMusic(){
  if(musicBuffer||musicLoading||musicFailed||!audio)return;
  let step='BGM read';
  musicLoading=Promise.resolve().then(()=>host.readBinary('assets/audio/original/田埂微风_BGM.mp3')).then(bytes=>{
   step='BGM decode';return decode(audio,bytes);
  }).then(buffer=>{
   musicBuffer=buffer;musicLoading=null;syncMusic();
  }).catch(error=>{musicFailed=true;musicLoading=null;reportOnce(step,error)});
 }
 function syncMusic(){
  try{
   const target=musicTarget();
   if(!target){stopMusic(!available()||!channelOn('music')||!ready());return}
   if(!musicBuffer){loadMusic();return}
   const t=audio.currentTime;
   if(music){
    if(music.target!==target){music.target=target;music.g.gain.cancelScheduledValues(t);music.g.gain.setTargetAtTime(target,t,.16)}
    return;
   }
   // A rapid re-entry may occur while the old source is fading. Remove the old
   // tail before creating the replacement to ensure no doubled background track.
   for(const old of [...musicTails]){try{old.n.stop(t)}catch(e){}releaseMusic(old)}
   const n=audio.createBufferSource(),g=audio.createGain();
   n.buffer=musicBuffer;n.loop=true;n.loopStart=0;n.loopEnd=Math.min(51.2,musicBuffer.duration);
   n.connect(g);g.connect(buses.music);
   g.gain.setValueAtTime(0,t);g.gain.setTargetAtTime(target,t,.23);
   const offset=musicOffset%n.loopEnd,start=t+.012;
   const m={n,g,start,offset,target};music=m;
   n.onended=()=>{if(music===m)music=null;releaseMusic(m)};
   n.start(start,offset);
  }catch(error){if(music)stopMusic(true);reportOnce('BGM playback',error)}
 }
 function openingMixer(){
  if(!audio||!available())return null;
  return {context:audio,music:buses.music,ambience:buses.ambience,decode:bytes=>decode(audio,bytes)};
 }
 return {unlock,restore,interruption,play,startWater,stopWater,halt,applySetting,villagers,syncAmbience,sprout,stopChannel,openingMixer};
})();

 const names = ['一星_鼓掌','二星_欢呼鼓掌','三星_多人欢呼鼓掌'];
 for (let i = 0; i < names.length; i++) {
  host.readBinary('assets/audio/original/' + names[i] + '.wav').then(bytes => {
   const view = new DataView(bytes);
   for (let p = 12; p + 8 <= view.byteLength;) {
    const size = view.getUint32(p+4,true);
    if (view.getUint32(p,false) === 0x64617461) {
     CELEBRATION_PCM[i+1] = new Int16Array(bytes.slice(p+8,p+8+size));
     return;
    }
    p += 8 + size + (size & 1);
   }
   throw new Error('Missing PCM data');
  }).catch(error => host.report('cheer sample',error));
 }
 function refresh() { const view=state(); S=view.round||{}; homeActive=view.home; overlayType=view.overlay; }
 refresh();
 const sound={};
 for (const name of Object.keys(SFX)) sound[name]=(...args)=>{refresh();return SFX[name](...args);};
 return sound;
}
module.exports = { createSound };
