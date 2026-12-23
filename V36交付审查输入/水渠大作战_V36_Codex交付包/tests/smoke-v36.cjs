const fs=require('fs'),vm=require('vm'),assert=require('assert'),{createCanvas,Image:NativeImage}=require('@napi-rs/canvas');
const path=require('path'); const original=fs.readFileSync(path.join(__dirname,'../reference/V36_Demo.html'),'utf8'); const source=original.split('<script>')[1].split('</script>')[0];
let now=1000, jobs=[],frames=[],nodes=new Map(),classes=new Map(),saved=new Map();
class E{
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.style={};this.dataset={};this.children=[];this.hidden=false;this.disabled=false;this.classList={add(){},remove(){},toggle(){},contains(){return false}};this._text='';this._html='';this.parentElement=null;this.isConnected=true;this.offsetWidth=50;this.offsetHeight=100;this.clientWidth=390; if(tag==='canvas')this.canvas=createCanvas(260,264)}
 set id(v){this._id=v;nodes.set(v,this)} get id(){return this._id}
 set width(v){if(this.canvas)this.canvas.width=v;this._width=v} get width(){return this.canvas?.width||this._width}
 set height(v){if(this.canvas)this.canvas.height=v;this._height=v} get height(){return this.canvas?.height||this._height}
 set innerHTML(v){this._html=v;this.children=[];for(const m of v.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"/gi)){let e=new E(m[1]);e.id=m[2];this.append(e)}}get innerHTML(){return this._html}
 set textContent(v){this._text=v}get textContent(){return this._text}
 append(e){e.parentElement=this;this.children.push(e)}appendChild(e){this.append(e)}
 setAttribute(){} addEventListener(){} removeEventListener(){}focus(){} remove(){} getClientRects(){return [this.getBoundingClientRect()]}getBoundingClientRect(){return {left:30,top:120,width:32,height:32}}
 querySelector(){return null}querySelectorAll(){return []}getContext(){const c=this.canvas.getContext('2d');return new Proxy(c,{get(t,k){if(k==='drawImage')return (im,...a)=>t.drawImage(im.canvas||im,...a);const v=t[k];return typeof v==='function'?v.bind(t):v},set(t,k,v){t[k]=v;return true}})}
}
const html=original.split('<script>')[0];
for(const m of html.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"/gi)){let e=new E(m[1]);e.id=m[2]}
const document={getElementById(id){return nodes.get(id)||null},createElement(t){return new E(t)},querySelector(sel){if(!classes.has(sel))classes.set(sel,new E());return classes.get(sel)},querySelectorAll(){return []},body:new E(),addEventListener(){},hidden:false};
const context={document,window:{innerWidth:390,innerHeight:844,addEventListener(){},matchMedia(){return {matches:false}}},localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)},Image:class extends NativeImage{},performance:{now:()=>now},requestAnimationFrame:f=>{frames.push(f);return frames.length},cancelAnimationFrame(){},setInterval(){},clearInterval(){},setTimeout(){},clearTimeout(){},queueMicrotask:f=>jobs.push(f),console};
vm.createContext(context);
const code=source.slice(0,source.lastIndexOf('imagesReady.then('));vm.runInContext(code,context);
const run=(s)=>vm.runInContext(s,context),flush=()=>{let n=0;while(jobs.length){if(++n>30)throw Error('microtask loop');jobs.shift()()}};
run('initItems(); startLevel(0,0)');flush();assert.equal(run('overlayType'),'lesson35');assert.equal(run('v35Lesson.key'),'first-place');let rem=run('S.remaining');now+=3000;run('tickClock()');assert.equal(run('S.remaining'),rem);
run('v35AcceptLesson()');flush();assert.equal(run('overlayType'),'');assert.equal(run('v35Seen.has("first-place")'),true);
run('operate(S.tutorialRoute[0])');flush();assert.equal(run('v35Lesson.key'),'first-undo');run('v35AcceptLesson()');flush();run('operate(S.last.k)');flush();assert.equal(run('S.tutorialStep'),2);
run('for(const k of S.tutorialRoute.slice(0,8)) operate(k)');flush();assert.equal(run('v35Lesson.key'),'first-flow');run('v35AcceptLesson()');flush();assert.equal(run('S.v35FlowCue'),true);run('for(const k of S.tutorialRoute.filter(k=>!S.pipes[k])) operate(k)');flush();
run('beginFlow();finishFlow(flowToken)');flush();assert.equal(run('S.result.passed'),true);assert.equal(run('S.result.stars'),3);assert.equal(run('S.result.committed'),true);
assert(!run('$("modalContent").innerHTML').includes('result-field-preview'));assert(run('$("modalContent").innerHTML').includes('v35-stars'));assert(run('$("modalContent").innerHTML').includes('village-feedback'));console.log('PASS first level click/undo, paused timer, actual flow, 3 stars, result layout.');
// All twenty original maps rendered with real Canvas (DOM layout only mocked).
for(let i=0;i<20;i++){run('startLevel('+i+',validRole(LEVELS['+i+'],0),true)');flush();assert.equal(run('S.level.id'),i+1);assert.equal(run('landCount(S.level,S.terrain)'),run('landCount(LEVELS['+i+'],levelTerrain(LEVELS['+i+']))'));assert.equal(run('Array.from($("grid").children).length'),run('S.level.n**2'))}
console.log('PASS rendered 20 original maps, land counts, grid counts.');
// First-use wrench teaching, repair, and role tutorials. Fresh test state (no real user saved data).
run('unlockedLevel=4;P.unlocked=4;P.rewards=[1,2,3,4];startLevel(4,0)');flush();assert.equal(run('v35Lesson.key'),'level5');run('v35AcceptLesson()');flush();
run('operate(wrenchLessonTarget())');flush();run('operate(wrenchLessonTarget())');flush();assert.equal(run('v35Lesson.key'),'wrench-turn');run('v35AcceptLesson()');flush();
run('item(getItem("rotate"),S.bag.indexOf("rotate"));operate(wrenchLessonTarget());operate(wrenchLessonTarget())');flush();assert.equal(run('S.wrenchLesson.phase'),'done');console.log('PASS wrench lesson actual 2-stage rotation.');
run('P.rewards=[1];unlockedLevel=13;P.unlocked=13');for(const [i,role] of [[2,0],[7,1],[9,2],[11,3],[13,0]]){run('startLevel('+i+','+role+')');flush();assert.equal(run('v35Lesson.key'),'level'+(i+1));run('v35AcceptLesson()');flush();assert.equal(run('overlayType'),'')}
console.log('PASS role and multi-source introduction at 3/8/10/12/14.');
for(let i=0;i<20;i++){
 run('startLevel('+i+',validRole(LEVELS['+i+'],0),true);help()');flush();
 assert.equal(run('overlayType'),'help');
 const markup=run('$("modalContent").innerHTML');
 assert(markup.includes('v36-help-steps')&&markup.includes('明白啦，开工！')&&markup.includes('60%')&&markup.includes('90%'));
 assert.equal(markup.includes('本关挑战：'),true);
 assert.equal(markup.includes('的技能：'),i>=2);
 assert.equal(markup.includes('<b>道具：</b>'),i>=4);
 assert(!markup.includes('金币=')&&!markup.includes('广告'));
 let rem=run('S.remaining');now+=5000;run('tickClock()');assert.equal(run('S.remaining'),rem);run('$("helpOK").onclick()');flush();assert.equal(run('overlayType'),'');
}
run('S.revives=1;help()');flush();assert(run('$("modalContent").innerHTML').includes('最高可得两星'));console.log('PASS 20 help dialogs, dynamic unlocked content, pause/resume, revival cap.');
