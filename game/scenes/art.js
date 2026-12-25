// V36 original Canvas art and FX. Host geometry, clocks and assets are injected.
const { DIRS, key, pos, rng, sourceEntries } = require('../shared/rules');
const { rotateMask } = require('../shared/catalog');
const VILLAGE_WIDTH = 320;
const VILLAGE_HEIGHT = 500;
// Native pixel bounds measured around each building's ground-level anchor.
const VILLAGE_LANDMARKS = {
 shop:[116,96], bag:[109,87], levels:[152,129], rank:[92,74], 'free-supply':[62,39],
};

function drawArt(host, img) {
 let S, now, reduced, placementFX, toolFX;
 const W = 260;
 let H = 264, bx = 59, by = 36, tile = 30, boardW = 180;
 const baseCanvas = host.createCanvas(260, 264);
 const board = host.createCanvas(260, 264);
 const ctx = board.getContext('2d');
 const reducedFX = () => reduced;
function layoutGeometry(level,height){
 const vertical=sourceEntries(level).some(s=>s.side==='N'||s.side==='S');
 const max=level.bonusRow!=null?168:180;
 tile=Math.floor(max/level.n);boardW=tile*level.n;
 bx=level.id===1?59:Math.floor((W-boardW)/2);
 H=Math.max(vertical?302:level.zones?300:264,height);by=Math.floor((H-boardW)/2)-(vertical?0:6);
}
function imgFit(c,k,x,y,w,h){
 const im=img[k],iw=im&&(im.naturalWidth||im.width),ih=im&&(im.naturalHeight||im.height);
 if(!iw||!ih)return;
 const scale=Math.min(w/iw,h/ih),dw=Math.round(iw*scale),dh=Math.round(ih*scale);
 c.drawImage(im,Math.round(x+(w-dw)/2),Math.round(y+(h-dh)/2),dw,dh);
}
function fill(c,color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h)}
function pixelPlant(c,x,y,color='#66823e'){fill(c,'#435a35',x,y+2,1,3);fill(c,color,x-2,y,2,2);fill(c,color,x+1,y-1,2,2);fill(c,'#9bb255',x,y-2,1,3)}
function rock(c,x,y,s){const p=(a,b)=>[x+Math.round(a*s),y+Math.round(b*s)];function poly(points,color){c.fillStyle=color;c.beginPath();points.forEach(([a,b],i)=>{let [px,py]=p(a,b);i?c.lineTo(px,py):c.moveTo(px,py)});c.closePath();c.fill()}poly([[.11,.69],[.14,.27],[.36,.12],[.72,.12],[.92,.36],[.86,.78],[.56,.91],[.25,.83]],'#4b4d43');poly([[.2,.6],[.22,.29],[.39,.18],[.67,.18],[.81,.36],[.72,.59],[.45,.7]],'#a39d87');poly([[.2,.6],[.45,.7],[.72,.59],[.81,.36],[.82,.73],[.55,.81],[.28,.75]],'#777669');poly([[.22,.29],[.39,.18],[.67,.18],[.55,.33],[.29,.42]],'#c1b8a0');fill(c,'#93977b',x+Math.floor(s*.48),y+Math.floor(s*.43),Math.max(1,Math.floor(s*.10)),2)}
const BIOME_PALETTES={
 garden:{ground:'#8ca456',grass:['#8ca456','#9bb05f','#759248','#a8b86c'],path:'#cbb07b',soil:'#c39862',rim:'#855934'},
 courtyard:{ground:'#91a864',grass:['#91a864','#839b58','#9fb46b','#78934c'],path:'#c9b88a',soil:'#cfa572',rim:'#8b633d'},
 gorge:{ground:'#9b9b75',grass:['#969a75','#8c916b','#adb18a','#76865f'],path:'#c6b08b',soil:'#bf9b70',rim:'#816147'},
 forest:{ground:'#698849',grass:['#698849','#75964f','#577841','#8fa95b'],path:'#ae966e',soil:'#bc965e',rim:'#604c32'},
 drought:{ground:'#c2ab6a',grass:['#bda46a','#cdb873','#aa965b','#dcc486'],path:'#d5b882',soil:'#cc9b5e',rim:'#975b32'},
 creek:{ground:'#85a870',grass:['#85a870','#759863','#9cb877','#638c60'],path:'#c4b484',soil:'#bea56b',rim:'#80643f'},
 terrace:{ground:'#879466',grass:['#879466','#9ca17a','#74835b','#a6a786'],path:'#b8ac86',soil:'#b88d62',rim:'#76583f'},
 lake:{ground:'#82a663',grass:['#82a663','#91b274','#73965d','#9cb77a'],path:'#d1ba87',soil:'#c7a476',rim:'#82613d'},
 harvest:{ground:'#a5a05a',grass:['#a5a05a','#b4ae65','#93964f','#c5b96d'],path:'#d3b88a',soil:'#cb9d61',rim:'#895d35'}
};
function spatialPalette(){return BIOME_PALETTES[S.level.biome]||BIOME_PALETTES.garden}
function pixelWater(c,x,y,w,h,seed){
 const r=rng(seed);fill(c,'#537e73',x,y,w,h);fill(c,'#568f91',x+2,y+2,w-4,h-4);
 fill(c,'#6ca9a8',x+3,y+3,w-6,h-6);
 for(let i=0;i<Math.floor(w*h/45);i++){let a=x+2+Math.floor(r()*Math.max(1,w-5)),b=y+2+Math.floor(r()*Math.max(1,h-5));fill(c,i%3?'#78b2ae':'#95c9ba',a,b,Math.min(w-2-a+x,2+Math.floor(r()*5)),1)}
}
function pixelLine(c,x1,y1,x2,y2,col,width){
 if(x1===x2)fill(c,col,Math.round(x1-width/2),Math.round(Math.min(y1,y2)),width,Math.max(1,Math.round(Math.abs(y2-y1))));
 else fill(c,col,Math.round(Math.min(x1,x2)),Math.round(y1-width/2),Math.max(1,Math.round(Math.abs(x2-x1))),width)
}
function sourceGeometry(l,src){
 const cx=bx+src.col*tile+tile/2,cy=by+src.row*tile+tile/2;
 const edgeX=src.side==='W'?cx-tile/2:src.side==='E'?cx+tile/2:cx,edgeY=src.side==='N'?cy-tile/2:src.side==='S'?cy+tile/2:cy;
 const dx=src.side==='W'?-1:src.side==='E'?1:0,dy=src.side==='N'?-1:src.side==='S'?1:0;
 const margin=dx<0?edgeX:dx>0?W-edgeX:dy<0?edgeY-23:H-edgeY;
 const size=Math.max(18,Math.min(38,margin-9)),dist=size/2+5;
 return {edgeX,edgeY,x:edgeX+dx*dist,y:edgeY+dy*dist,size,dx,dy};
}
// Crisp HTML signs use percentages derived from the pixel scene geometry. They are
// independent of canvas filtering, animation frames, CSS scaling and device DPR.
function mapLabelSpecs(level){
 const entries=[];
 function add(text,kind,x,y){entries.push({text,kind,x,y})}
 function pool(src,reward=false){
  const {x,y,size,dy}=sourceGeometry(level,src);
  // Vertical pools get a side label, clear of the stage controls and bottom edge.
  const lx=dy?x+(x<W/2+25?1:-1)*(size/2+16):x;
  const ly=dy?y:Math.min(H-11,y+size/2+9);
  add(reward?'奖池':'水源',reward?'reward':'source',lx,ly);
 }
 if(level.shape){
  for(const src of sourceEntries(level))pool(src);
  if(level.bonusRow!=null)pool({side:'E',row:level.bonusRow,col:level.n-1},true);
 }else{
  add('水源','source',16,by+level.sourceRow*tile+tile/2+23);
  if(level.bonusRow!=null)add('奖池','reward',W-15,by+level.bonusRow*tile+tile/2+23);
 }
 for(const z of level.zones||[]){
  const [r0,c0,r1,c1]=z.rect;
  add(z.name,'zone',bx+(c0+c1+1)*tile/2,by+r0*tile-11);
 }
 return entries;
}
function paintOutsidePool(c,src,reward=false,wet=false){
 const g=sourceGeometry(S.level,src),{edgeX,edgeY,x,y,size,dx,dy}=g;
 const a=x-dx*size*.28,b=y-dy*size*.28;
 pixelLine(c,a,b,edgeX,edgeY,'#644e35',8);pixelLine(c,a,b,edgeX,edgeY,'#c29b65',6);pixelLine(c,a,b,edgeX,edgeY,wet||!reward?'#57a9bb':'#89754e',3);
 if(wet||!reward)pixelLine(c,a,b,edgeX,edgeY,'#93d8db',1);
 fill(c,'#4b6145',Math.round(x-size/2),Math.round(y-size/2+2),size,size);
 imgFit(c,'pool',x-size/2,y-size/2,size,size);

}
function drawFieldContours(c){
 const n=S.level.n,p=spatialPalette();
 function actual(r,c){return r>=0&&c>=0&&r<n&&c<n&&S.terrain[key(r,c)]!=='void'}
 for(let r=0;r<n;r++)for(let col=0;col<n;col++){if(!actual(r,col))continue;const x=bx+col*tile,y=by+r*tile;
  fill(c,p.rim,x-2,y-2,tile+4,tile+4);
 }
 // Soil is drawn separately; these warm edge lines are visible only around the irregular footprint.
 for(let r=0;r<n;r++)for(let col=0;col<n;col++){if(!actual(r,col))continue;const x=bx+col*tile,y=by+r*tile;
  if(!actual(r-1,col))fill(c,'#dfbc7d',x,y-2,tile,1);
  if(!actual(r,col-1))fill(c,'#d7ad6c',x-2,y,1,tile);
  if(!actual(r+1,col))fill(c,'#5c5036',x,y+tile+1,tile,1);
  if(!actual(r,col+1))fill(c,'#65553b',x+tile+1,y,1,tile);
 }
}
function groveTree(c,x,y,s,autumn=false){
 // Original small painterly pixel foliage; shaded stepped clusters and trunks.
 const colors=autumn?['#80623c','#ad8240','#c6a44e','#dbb45b','#edd17c']:['#365a38','#527a42','#6a8f49','#82a456','#a0b86a'];
 const z=Math.max(1,Math.floor(s/13));
 fill(c,'#4e583a',x+2*z,y+11*z,9*z,3*z);
 fill(c,'#735037',x+6*z,y+7*z,2*z,7*z);fill(c,'#a77b4f',x+6*z,y+8*z,z,5*z);
 for(const [a,b,w,h,q] of [[4,0,5,2,0],[2,2,9,2,0],[0,4,13,5,0],[2,8,10,3,0],[3,1,6,3,2],[1,3,7,5,2],[7,3,5,6,1],[2,7,8,2,1],[4,2,4,2,3],[2,4,4,2,3],[7,4,3,2,3],[4,3,2,1,4],[2,6,2,1,4],[8,5,2,1,4]])fill(c,colors[q],x+a*z,y+b*z,w*z,h*z);
}
function fenceRail(c,x,y,len){
 for(let i=0;i<len;i+=11){fill(c,'#795b3b',x+i,y-7,3,11);fill(c,'#b28c52',x+i,y-7,2,8)}
 fill(c,'#795a39',x,y-5,len,2);fill(c,'#bc965b',x,y-5,len,1);fill(c,'#936e42',x,y,len,2);
}
function gardenPatch(c,x,y,w,h,flower=false){
 fill(c,'#83703f',x-2,y-2,w+4,h+4);fill(c,'#aa854f',x,y,w,h);
 for(let ry=3;ry<h;ry+=6){fill(c,'#765c38',x+1,y+ry,w-2,1);for(let xx=4;xx<w-2;xx+=7){pixelPlant(c,x+xx,y+ry-1,flower?'#d7bd6e':'#83a75a');if(flower)fill(c,xx%2?'#eec67e':'#e7a777',x+xx,y+ry-3,2,2)}}
}
function cliffFace(c,x,y,w,h){
 // Low stepped sandstone ledges, not additional playable terrain.
 fill(c,'#6e6e5b',x+3,y+3,w-3,h-2);fill(c,'#8e8e75',x,y+5,w-3,h-10);fill(c,'#b2ae8d',x+2,y,w-5,7);
 fill(c,'#bdb798',x+5,y-1,w-11,4);
 for(let j=6;j<h-4;j+=7){fill(c,'#777662',x+2,y+j,w-5,2);fill(c,'#a09f85',x+4,y+j-1,w-10,1)}
 fill(c,'#5d674c',x+5,y+h-2,w-10,3);
}
function sceneDecor(c,bio,p){
 if(bio==='garden'){
  gardenPatch(c,8,91,39,29,true);gardenPatch(c,W-48,85,35,25,false);
  fenceRail(c,62,94,100);fenceRail(c,80,H-40,109);
  for(const [x,y,s] of [[23,H-74,20],[13,5,21],[W-32,H-75,26],[W-33,7,21]])groveTree(c,x,y,s)
 }
 if(bio==='courtyard'){
  const x=bx+boardW*.55,y=by+boardW*.33;gardenPatch(c,x+8,y+12,boardW*.29,20,true);
  for(let a=0;a<32;a+=5){fill(c,'#bca781',x+a,y+2,4,3);fill(c,'#998768',x+a,y+4,4,1)}
  fenceRail(c,W-79,H-44,63);groveTree(c,6,10,26);
 }
 if(bio==='gorge'){
  // Jagged escarpments of unequal lengths, plus a worn passage between fields.
  for(const [x,y,w,h] of [[0,36,32,34],[7,75,24,27],[0,H-75,31,40],[W-33,42,31,34],[W-26,89,24,38],[W-29,H-65,28,39]])cliffFace(c,x,y,w,h);
  const xx=bx+3*tile;fill(c,'#797a66',xx+3,by+tile,tile-6,2*tile);fill(c,'#797a66',xx+3,by+4*tile,tile-6,2*tile);
 }
 if(bio==='forest'){
  for(const [x,y,s] of [[0,70,31],[12,H-94,33],[W-41,54,40],[W-35,H-100,32],[bx+4,by+12,27],[bx+boardW-34,by+2,31]])groveTree(c,x,y,s)
  for(let i=0;i<16;i++){const x=5+(i*29)%(W-10),y=H-30+(i*11)%21;pixelPlant(c,x,y,i%2?'#a0b562':'#d2bc75')}
 }
 if(bio==='drought'){
  // Dry creek bed and small scrub plants distinguish the hot, exposed terrain.
  for(let x=0;x<W;x++){let y=31+Math.round(7*Math.sin(x/22));fill(c,'#a98b5b',x,y-2,1,12);fill(c,'#dec18a',x,y,1,8);if(x%5===0)fill(c,'#9f845b',x,y+3,3,1)}
  for(const [x,y] of [[12,76],[W-22,74],[6,H-70],[W-35,H-48],[90,H-37],[145,H-25]]){rock(c,x,y,12);pixelPlant(c,x+12,y+5,'#b7a268')}
  cliffFace(c,11,H-39,51,23);cliffFace(c,W-61,H-35,50,23)
 }
 if(bio==='creek'&&!S.level.horizontalRiver){
  const x=bx+3*tile;
  // Footbridge sits well outside the farm; visually reads as a landscape bridge, not a pipe route.
  const y=Math.min(H-23,by+boardW+12);fill(c,'#654d34',x-12,y,tile+24,15);
  for(let j=0;j<tile+22;j+=4)fill(c,j%8?'#b8945e':'#c9a873',x-11+j,y+2,3,11);
  fenceRail(c,x-12,y,tile+24);fenceRail(c,x-12,y+15,tile+24);
  for(let j=0;j<8;j++){let yy=17+j*33;fill(c,'#547c55',x-7,yy,2,7);fill(c,'#a0b87a',x+tile+5,yy+3,3,6)}
  groveTree(c,2,H-51,28);groveTree(c,W-28,42,26);
 }
 if(bio==='terrace'){
  for(const [x,y,w,h] of [[1,38,30,27],[4,93,25,25],[0,H-62,31,27],[W-32,58,30,28],[W-30,H-68,28,28]])cliffFace(c,x,y,w,h);
  fenceRail(c,bx,H-26,Math.floor(boardW*.6));imgFit(c,'tree',W-40,H-50,34,38)
 }
 if(bio==='lake'){
  const x=bx+2*tile,y=by+2*tile,w=4*tile;
  for(let j=0;j<7;j++){let yy=y+6+j*(w-12)/7;fill(c,'#507761',x+1,yy,3,5);fill(c,'#9db57b',x+w-4,yy+3,3,5)}
  for(const [a,b] of [[x+11,y+13],[x+w-19,y+17],[x+9,y+w-15],[x+w-15,y+w-18]]){fill(c,'#8ba85e',a,b,7,3);fill(c,'#607e54',a+2,b+2,6,2);fill(c,'#eccf91',a+2,b,2,1)}
  groveTree(c,7,41,28);groveTree(c,W-30,H-48,27);
  gardenPatch(c,51,H-32,48,15,true)
 }
 if(bio==='harvest'){
  for(const [x,y,s] of [[11,72,21],[W-40,31,31],[1,H-82,34],[W-65,H-62,25],[67,H-31,25],[132,5,22]])groveTree(c,x,y,s,true);
  fenceRail(c,58,H-18,99);
  gardenPatch(c,8,H-34,40,18,true);
 }
}

function buildSpatialBase(){
 const c=baseCanvas.getContext('2d'),p=spatialPalette(),n=S.level.n,bio=S.level.biome,r=rng(73+S.index*241);c.imageSmoothingEnabled=false;
 fill(c,p.ground,0,0,W,H);
 for(let i=0;i<4200;i++){let x=Math.floor(r()*W),y=Math.floor(r()*H);fill(c,p.grass[Math.floor(r()*p.grass.length)],x,y,1+Math.floor(r()*3),1+Math.floor(r()*2))}
 // Different paths and landmark compositions, rather than one universal background.
 if(['garden','courtyard','harvest'].includes(bio)){
  const pathY=bio==='garden'?Math.round(H*.72):H-27;
  for(let x=0;x<W;x++){const y=pathY+Math.round(4*Math.sin(x/23));fill(c,'#9d925e',x,y-2,1,13);fill(c,p.path,x,y,1,10);fill(c,'#e1c89a',x,y+1,1,2)}
  if(bio==='garden'){
   imgFit(c,'house',21,34,58,54);
   for(let j=0;j<3;j++){let x=105+j*43;imgFit(c,'tree',x,35,34,38)}
   for(let j=0;j<4;j++){let x=35+j*49;imgFit(c,'tree',x,H-57,34,38)}
  }else if(bio==='courtyard'){
   imgFit(c,'house',bx+boardW*.50,by+boardW*.03,boardW*.43,boardW*.43);
   imgFit(c,'tree',W-41,H-55,40,42);imgFit(c,'tree',1,H-58,39,41);
  }else{
   imgFit(c,'house',6,25,47,45);imgFit(c,'house',W-53,H-58,48,44);
   imgFit(c,'tree',W-37,28,34,39);imgFit(c,'tree',12,H-62,41,44);
  }
 }
 if(bio==='gorge'||bio==='terrace'){
  for(let j=0;j<6;j++){let y=30+j*(H-45)/6;rock(c,4+Math.floor(r()*12),y,23+Math.floor(r()*12));rock(c,W-32-Math.floor(r()*8),y+9,24+Math.floor(r()*9))}
  if(bio==='terrace')for(let y=32;y<H-20;y+=19){imgFit(c,'high',1,y,29,20);imgFit(c,'high',W-29,y+8,29,20)}
 }
 if(bio==='forest'){
  // Tall trees wrap the three separate clearings without occupying actual cells.
  for(const [x,y,s] of [[-11,18,63],[30,23,45],[W-58,12,64],[W-38,H-67,53],[-15,H-65,62],[28,H-35,40],[W-100,H-40,43]])imgFit(c,'tree',x,y,s,s);
 }
 if(bio==='drought'){
  for(let i=0;i<30;i++){let x=Math.floor(r()*W),y=Math.floor(r()*H);if(i%3===0)rock(c,x,y,8+Math.floor(r()*8));else imgFit(c,'dry',x,y,8+Math.floor(r()*10),9)}
 }
 if(bio==='creek'){
  // Orthographic continuous river through the central nonfarm column.
  const x=bx+3*tile;if(S.level.horizontalRiver)pixelWater(c,0,by+2*tile,W,2*tile,1603);else pixelWater(c,x-2,0,tile+4,H,1603);
  for(let y=20;y<H;y+=13){fill(c,'#607b59',x-4,y,3,5);fill(c,'#b3b985',x+tile+1,y+5,2,4)}
  imgFit(c,'tree',2,26,34,39);imgFit(c,'tree',W-35,H-45,32,34);
 }
 if(bio==='lake'){
  const x=bx+2*tile,y=by+2*tile;pixelWater(c,x-1,y-1,4*tile+2,4*tile+2,822);
  for(let j=0;j<9;j++){const a=x+4+Math.floor(r()*(4*tile-8)),b=y+4+Math.floor(r()*(4*tile-8));fill(c,'#457e6e',a,b,4,2);fill(c,'#8eaf6d',a+2,b-1,4,2)}
  imgFit(c,'tree',2,H-53,43,45);imgFit(c,'tree',W-44,28,39,42);
 }
 // Void squares are decorative only, and never painted as farm tiles.
 for(let rr=0;rr<n;rr++)for(let cc=0;cc<n;cc++){
  if(S.terrain[key(rr,cc)]!=='void')continue;const x=bx+cc*tile,y=by+rr*tile;
  if(bio==='gorge'&&cc===3){rock(c,x+2,y+3,tile-4);continue}
  if(bio==='forest'&&((rr+cc)%2===0)){imgFit(c,'tree',x-2,y-3,tile+4,tile+5);continue}
  if(bio==='harvest'&&rr<3&&cc>=6){pixelWater(c,x,y,tile,tile,94+rr*13+cc);continue}
  if(bio==='drought'&&(rr+cc)%3===0){imgFit(c,'dry',x+4,y+4,tile-8,tile-8)}
 }
 for(let i=0;i<65;i++){const x=Math.floor(r()*W),y=Math.floor(r()*H);if(x>bx-4&&x<bx+boardW+4&&y>by-4&&y<by+boardW+4)continue; if(bio==='drought'){if(i%4===0)rock(c,x,y,5)}else if(i%3===0)pixelPlant(c,x,y,i%2?'#648545':'#e5c772')}
 sceneDecor(c,bio,p);
 v35SceneDecoration(c,bio,p);
 drawFieldContours(c);
 for(const source of sourceEntries(S.level))paintOutsidePool(c,source);
 if(S.level.bonusRow!=null)paintOutsidePool(c,{side:'E',row:S.level.bonusRow,col:n-1},true,false)
}

function drawPipe(c,mask,x,y,s,wet=false,phase=0,pre=false){
 const cx=x+Math.floor(s/2),cy=y+Math.floor(s/2),outer=Math.max(7,Math.floor(s*.42)),inner=Math.max(3,Math.floor(s*.23)),o=Math.floor(outer/2),i=Math.floor(inner/2);
 function piece(w,color){let h=Math.floor(w/2);fill(c,color,cx-h,cy-h,w,w);if(mask&1)fill(c,color,cx-h,y,w,cy-y+1);if(mask&2)fill(c,color,cx,cy-h,x+s-cx,w);if(mask&4)fill(c,color,cx-h,cy,w,y+s-cy);if(mask&8)fill(c,color,x,cy-h,cx-x+1,w)}
 piece(outer+2,'#513d2b');piece(outer,'#966136');piece(outer-3,'#d4aa70');piece(inner+2,'#72502e');piece(inner,wet?'#369ab2':'#55442e');
 if(wet){piece(Math.max(1,inner-2),'#79d5e0');let t=phase%Math.max(1,Math.floor(s/2));if(mask&1)fill(c,'#c6f2e5',cx,Math.max(y,cy-i-t),1,3);if(mask&2)fill(c,'#d2f8ef',Math.min(x+s-3,cx+t),cy,3,1);if(mask&4)fill(c,'#c6f2e5',cx,Math.min(y+s-3,cy+t),1,3);if(mask&8)fill(c,'#d2f8ef',Math.max(x,cx-t),cy,3,1)}
 if(pre){fill(c,'#403c2b',x+s-6,y+2,4,4);fill(c,'#dad4ab',x+s-5,y+3,2,2)}
}
// Matched-port feedback is intentionally local. It does not call simulate() or
// reveal whether a disconnected group can actually receive water.
function sparkle(c,x,y,size,color){
 x=Math.round(x);y=Math.round(y);size=Math.round(size);
 fill(c,color,x-size,y,2*size+1,1);fill(c,color,x,y-size,1,2*size+1);
 if(size>2)fill(c,'#fff5cd',x,y,1,1);
}
function drawPlacementFeedback(now){
 if(S.flowing||S.ended||S.repair||reducedFX())return;
 for(const e of placementFX){
  if(S.pipes[e.k]?.mask!==e.mask)continue;
  const f=Math.max(0,Math.min(1,(now-e.start)/e.life));if(f>=1)continue;
  const [r,c]=pos(e.k),cx=bx+c*tile+tile/2,cy=by+r*tile+tile/2;
  ctx.save();ctx.globalAlpha=1-f;
  // A little dust/settle pop, followed by flashes exactly at the matched joints.
  const rise=Math.round(3+f*4),color=e.milestone?'#ffe09a':'#bcebd7';
  for(const d of e.hits){
   let x=cx+d.dc*tile/2,y=cy+d.dr*tile/2;
   const edge=Math.max(2,Math.floor(tile*.12));
   fill(ctx,e.milestone?'#ddac47':'#64c7a8',Math.round(x-edge),Math.round(y-edge),edge*2,edge*2);
   sparkle(ctx,x,y,Math.max(2,edge+1),color);
   sparkle(ctx,x-d.dr*rise,y+d.dc*rise,1,'#f8efc9');
   if(e.hits.length>1||e.milestone)sparkle(ctx,x+d.dr*rise,y-d.dc*rise,2,color);
  }
  if(!e.hits.length&&f<.65){fill(ctx,'#e5c08a',cx-5,cy-6-f*3,2,2);fill(ctx,'#e5c08a',cx+5,cy+5+f*3,2,2)}
  if(e.milestone){
   for(let i=0;i<6;i++){const a=i*Math.PI/3;const dist=tile*(.27+f*.34);sparkle(ctx,cx+Math.cos(a)*dist,cy+Math.sin(a)*dist,2,i%2?'#fff2ae':'#e3b44c')}
  }
  ctx.restore();
 }
}
function cellCenter(k){const [r,c]=pos(k);return {x:bx+c*tile+tile/2,y:by+r*tile+tile/2}}
function pixelDot(c,x,y,size,color){size=Math.max(1,Math.round(size));fill(c,color,Math.round(x-size/2),Math.round(y-size/2),size,size)}
function pixelRing(c,x,y,r,color,alpha=1,segments=16,offset=0){
 c.save();c.globalAlpha=alpha;
 for(let i=0;i<segments;i++){const a=i*Math.PI*2/segments+offset;pixelDot(c,x+Math.cos(a)*r,y+Math.sin(a)*r,2,color)}
 c.restore();
}
function blastEffect(e,f,x,y){
 const rand=rng(e.seed),s=tile,stone=e.terrain==='rock',bits=stone?['#d4c7a7','#a19d87','#716f60']:['#e5b477','#b68248','#765037'];
 ctx.save();
 // Hot pixel burst, then coarse dust and flying debris; no board-wide flash/shake.
 if(f<.43){
  const a=f/.43,rad=tile*(.19+.39*Math.sin(Math.min(1,a)*Math.PI*.8)),pp=Math.max(2,Math.round(s*.08));
  ctx.globalAlpha=Math.max(0,1-a*.8);
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
   const q=Math.abs(i)+Math.abs(j),rr=Math.hypot(i,j);
   if(rr>4.2||q>6)continue;const r=rand();
   if(q>3&&r<.28)continue;
   pixelDot(ctx,x+i*rad/4,y+j*rad/4,pp+(q<3?1:0),q<2?'#fff5c6':q<4?'#ffd06f':r>.4?'#ee934d':'#c66d3d');
  }
 }
 const q=Math.min(1,f*1.8);pixelRing(ctx,x,y,tile*(.22+q*.6),'#ffd68a',Math.max(0,(1-q)*.85),20);
 for(let i=0;i<19;i++){
  const angle=rand()*Math.PI*2,d=rand(),g=rand(),h=rand();
  const fly=Math.min(1,f*1.45),r=tile*(.16+(.34+.48*d)*fly),px=x+Math.cos(angle)*r,py=y+Math.sin(angle)*r-tile*.3*Math.sin(fly*Math.PI)+tile*.26*f*f;
  ctx.globalAlpha=Math.min(1,Math.max(0,(1-f)*1.4));pixelDot(ctx,px,py,1+Math.floor(g*3),bits[Math.floor(h*bits.length)]);
 }
 if(f>.25){
  const a=(f-.25)/.75;for(let i=0;i<7;i++){
   const z=rand(),w=rand(),dir=rand()-.5;ctx.globalAlpha=(1-a)*.45;
   pixelDot(ctx,x+dir*tile*(.9+a),y-z*tile*.22-a*tile*.4,Math.max(2,tile*(.09+.07*w+.10*a)),i%2?'#c3b292':'#8d8b73');
  }
 }
 ctx.restore();
}
function activeRotation(k,p,now){
 if(!toolFX.length||S.flowing||S.ended||S.repair||reducedFX())return null;
 return [...toolFX].reverse().find(e=>e.type==='rotate'&&e.k===k&&e.pipe===p&&p.mask===e.mask&&now-e.start<e.life*.69)||null;
}
function drawRotatingPipe(c,e,x,y,s,now){
 const frac=Math.min(1,Math.max(0,(now-e.start)/(e.life*.69))),a=(Math.round(frac*8)/8)*Math.PI/2;
 c.save();c.beginPath();c.rect(x,y,s,s);c.clip();c.translate(x+s/2,y+s/2);c.rotate(a);drawPipe(c,e.oldMask,-s/2,-s/2,s,false,0,false);c.restore();
}
function drawToolEffects(now){
 if(S.flowing||S.ended||state.home||reducedFX())return;
 for(const e of toolFX){
  if(!e.k||(S.repair&&e.type!=='repair'))continue;
  const f=Math.max(0,Math.min(1,(now-e.start)/e.life));if(f>=1)continue;
  const {x,y}=cellCenter(e.k);
  if(e.type==='bomb'){blastEffect(e,f,x,y);continue}
  if(e.type==='compass'){
   if(S.hint!==e.k)continue;
   for(let j=0;j<2;j++){const q=(f+j*.45)%1;pixelRing(ctx,x,y,tile*(.1+q*.58),'#94eadd',(1-q)*.9,24,q*.7)}
   ctx.save();ctx.globalAlpha=(1-f)*.95;sparkle(ctx,x,y-tile*.34,3,'#e5fff0');ctx.restore();continue
  }
  if(e.type==='real'){
   const a=cellCenter(e.from),q=Math.min(1,f/.86),xx=a.x+(x-a.x)*q,yy=a.y+(y-a.y)*q-tile*.38*Math.sin(q*Math.PI);
   ctx.save();ctx.globalAlpha=(1-q)*.75;pixelRing(ctx,a.x,a.y,tile*(.24+q*.24),'#d1bb86',.8,12);
   const size=Math.max(8,Math.round(tile*.75));
   if(q<1)drawPipe(ctx,e.mask,Math.round(xx-size/2),Math.round(yy-size/2),size,false);
   ctx.restore();pixelRing(ctx,x,y,tile*(.22+f*.28),'#c6e7b2',Math.sin(f*Math.PI),16);
  }
  if(e.type==='rotate'){
   // Stepped brass rotation arc, tip, and spark when it clicks into place.
   ctx.save();ctx.globalAlpha=Math.sin(Math.min(1,f*1.4)*Math.PI/2)*(1-f);
   const rad=tile*.43,turn=f*Math.PI*1.55;
   for(let i=0;i<11;i++){const a=-2.2+i*.18+turn;pixelDot(ctx,x+Math.cos(a)*rad,y+Math.sin(a)*rad,2,'#fbd78b')}
   const a=-2.2+10*.18+turn,ax=x+Math.cos(a)*rad,ay=y+Math.sin(a)*rad;
   pixelDot(ctx,ax,ay,4,'#fff0b5');ctx.restore();
  }
  if(e.type==='hammer'){
   // A quick strike flash followed by little wood-chip flecks.
   if(f<.40){ctx.save();ctx.globalAlpha=1-f*2;imgFit(ctx,'hammer',x-tile*.25,y-tile*.65,tile*.50,tile*.50);ctx.restore()}
   pixelRing(ctx,x,y,tile*(.18+f*.44),'#f7d796',(1-f)*.8,12);
  }
  if(e.type==='ten'){
   ctx.save();ctx.globalAlpha=(1-f)*.8;
   const r=tile*(.18+f*.44);
   for(const d of DIRS){pixelDot(ctx,x+d.dc*r,y+d.dr*r,4,'#ffe59e');sparkle(ctx,x+d.dc*(r+4),y+d.dr*(r+4),2,'#fff0c4')}
   ctx.restore();
  }
  if(e.type==='repair')pixelRing(ctx,x,y,tile*(.18+f*.42),'#a5e5bd',(1-f)*.85,16);
  if(['real','rotate','hammer','ten','repair'].includes(e.type)){
   ctx.save();ctx.globalAlpha=(1-f)*.75;
   for(let i=0;i<4;i++){const a=(i+.5)*Math.PI/2,r=tile*(.23+f*.3);sparkle(ctx,x+Math.cos(a)*r,y+Math.sin(a)*r,1+(i%2),'#f7e7ad')}
   ctx.restore();
  }
 }
}
function wetAge(k){
 if(!S.flowing||!S.flowVisual)return S.wet.has(k)?Infinity:-1;
 const v=S.flowVisual;return v.elapsed-v.lead-S.result.sim.depth[k]*v.step;
}
function mixHex(a,b,t){
 t=Math.max(0,Math.min(1,t));let x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16);
 const vals=[16,8,0].map(i=>Math.round(((x>>i)&255)*(1-t)+((y>>i)&255)*t));
 return '#'+vals.map(v=>v.toString(16).padStart(2,'0')).join('');
}
function drawCrop(c,x,y,stage,golden=false){
 if(stage<.2)return;
 if(stage<.55){pixelPlant(c,x,y,'#a4c96a');return}
 const h=stage<.8?3:5,stem=golden?'#a59448':'#4c7740',leaf=golden?'#e1b456':'#83ac4b';
 fill(c,stem,x,y-h,1,h+2);fill(c,leaf,x-2,y-h+1,2,2);fill(c,leaf,x+1,y-h+2,2,2);
 fill(c,golden?'#ffe0a0':'#b6d57b',x,y-h-1,2,2);
 if(golden&&stage>=.85){fill(c,'#e8b950',x-1,y-h+1,3,2);fill(c,'#f6d17d',x,y-h,2,2)}
}
function drawWaterPipe(c,mask,x,y,s,age,phase,pre,k){
 // Grow the bright water line from the actual upstream edge, before filling
 // the centre and outward arms. The dry pipe remains visible beneath it.
 const v=S.flowVisual;
 if(!S.flowing||!v||age>=v.fill){drawPipe(c,mask,x,y,s,true,phase,pre);return}
 drawPipe(c,mask,x,y,s,false,phase,pre);
 const f=Math.max(0,age/v.fill),half=Math.ceil(s/2),cx=x+Math.floor(s/2),cy=y+Math.floor(s/2),inflow=v.incoming[k]||0;
 c.save();c.beginPath();
 if(f<.5&&inflow){
  const d=Math.max(1,Math.ceil(half*f*2));
  if(inflow&1)c.rect(x,y,s,d);if(inflow&2)c.rect(x+s-d,y,d,s);if(inflow&4)c.rect(x,y+s-d,s,d);if(inflow&8)c.rect(x,y,d,s);
 }else{
  const d=Math.max(1,Math.ceil(half*Math.min(1,inflow?(f-.5)*2:f)));
  c.rect(cx-d,cy-d,2*d+1,2*d+1);
  if(inflow&1)c.rect(x,y,s,half+1);if(inflow&2)c.rect(cx,y,half+1,s);if(inflow&4)c.rect(x,cy,s,half+1);if(inflow&8)c.rect(x,y,half+1,s);
 }
 c.clip();drawPipe(c,mask,x,y,s,true,phase,pre);c.restore();
}
function harvestTier(){
 return !S.repair&&(S.flowing||S.ended)&&S.result?.passed&&S.result.rate>=.8?(S.result.cnt===S.result.total?2:1):0;
}
function drawFlowEffects(){
 const v=S.flowVisual;if(!S.flowing||!v||reducedFX())return;
 const t=v.elapsed;
 for(const src of sourceEntries(S.level)){
  const g=sourceGeometry(S.level,src),f=(t%700)/700;
  ctx.save();ctx.globalAlpha=.65*(1-f);
  const w=Math.round(4+f*g.size*.36);
  fill(ctx,'#b8f0dc',g.x-w,g.y-1,w*2,1);fill(ctx,'#e0f9df',g.x-w*.6,g.y+2,w*1.2,1);
  if(t<v.lead+350)sparkle(ctx,g.edgeX-g.dx*4,g.edgeY-g.dy*4,2,'#d1f7e7');ctx.restore();
 }
 if(t<v.harvestAt||!harvestTier())return;
 const f=Math.min(1,(t-v.harvestAt)/v.harvestHold);
 for(const k of S.wet){
  if(S.terrain[k]==='spring')continue;const [r,c]=pos(k),offset=((r*7+c*11)%9)/14,age=(f-offset)*1.8;if(age<0||age>1)continue;
  ctx.save();ctx.globalAlpha=Math.sin(age*Math.PI)*.9;
  const x=bx+c*tile+tile*(r%2?.24:.76),y=by+r*tile+tile*.29-age*6;
  sparkle(ctx,x,y,harvestTier()===2?3:2,harvestTier()===2?'#ffdf86':'#e3edaf');ctx.restore();
 }
}
function draw(phase=0){
 if(!S.level)return;ctx.imageSmoothingEnabled=false;ctx.drawImage(baseCanvas,0,0);
 let n=S.level.n,rnd=rng(504+S.index);
 for(let r=0;r<n;r++)for(let col=0;col<n;col++){let k=key(r,col),x=bx+col*tile,y=by+r*tile,t=S.terrain[k],wet=S.wet.has(k);if(t==='void')continue;
  const age=wet?wetAge(k):-1,green=wet?Math.min(1,Math.max(0,(age-160)/(t==='dry'?500:330))):0;
  const damp=wet&&green<1,wetSoil=damp?mixHex(t==='dry'?'#74523c':'#705b3c','#7e9c57',green):'#7e9c57';
  fill(ctx,wet?mixHex('#67523a','#577b49',green):'#a27648',x,y,tile,tile);
  fill(ctx,wet?wetSoil:S.level.id===1?'#c1965e':spatialPalette().soil,x+1,y+1,tile-2,tile-2);
  // ordered tilled rows with texture
  for(let j=3;j<tile-2;j+=5){fill(ctx,wet?mixHex('#594a34','#638448',green):'#ad7c4b',x+2,y+j,tile-4,1);fill(ctx,wet?mixHex('#977844','#8ca968',green):'#d7aa6a',x+2,y+j+1,tile-4,1)}
  for(let q=0;q<Math.floor(tile*1.5);q++){let xx=x+2+Math.floor(rnd()*(tile-4)),yy=y+2+Math.floor(rnd()*(tile-4));fill(ctx,wet?(q%2?mixHex('#66513b','#547640',green):mixHex('#9c815a','#a1b969',green)):(q%2?'#a67949':'#e0b576'),xx,yy,1,1)}
  if(t==='tree'||t==='house'){fill(ctx,'#718f4e',x+1,y+1,tile-2,tile-2);imgFit(ctx,t,x+1,y+1,tile-2,tile-2)}
  else if(t==='rock'){rock(ctx,x+2,y+2,tile-4)}
  else if(t==='high'||t==='spring'){fill(ctx,t==='high'?'#976d40':'#688d50',x+1,y+1,tile-2,tile-2);imgFit(ctx,t,x+1,y+1,tile-2,tile-2)}
  else if(t==='dry'&&!wet){fill(ctx,'#bb8b50',x+1,y+1,tile-2,tile-2);imgFit(ctx,'dry',x+1,y+1,tile-2,tile-2)}
  else if(wet){
   // Cracks linger as the dry soil darkens, then fade out distinctly.
   if(t==='dry'&&green<1){ctx.save();ctx.globalAlpha=(1-green)*.65;imgFit(ctx,'dry',x+1,y+1,tile-2,tile-2);ctx.restore()}
   const growth=Math.min(1,Math.max(0,(age-(t==='dry'?400:250))/330));
   const tier=harvestTier(),harvestGrowth=tier&&S.flowVisual?Math.max(0,Math.min(1,(S.flowVisual.elapsed-S.flowVisual.harvestAt-((r+col)%5)*45)/400)):tier?1:0;
   const px=x+Math.max(4,Math.floor(tile*.18)),py=y+Math.max(7,Math.floor(tile*.29)),qx=x+tile-5,qy=y+tile-5;
   if(growth>.1){
    if(harvestGrowth>.05){drawCrop(ctx,px,py,.35+harvestGrowth*.65,tier===2);drawCrop(ctx,qx,qy,.35+harvestGrowth*.65,tier===2)}
    else{drawCrop(ctx,px,py,growth*.54);if(growth>.5)drawCrop(ctx,qx,qy,growth*.54)}
   }
  }
  const p=S.pipes[k];if(p){
   const mask=S.repair?.selected===k&&S.repair.mask?S.repair.mask:S.mode?.id==='rotate'&&S.moveFrom===k?rotateMask(p.mask):p.mask;
   const rotating=activeRotation(k,p,now);
   if(rotating)drawRotatingPipe(ctx,rotating,x,y,tile,now);
   else if(wet&&S.flowing)drawWaterPipe(ctx,mask,x,y,tile,age,phase,p.source==='pre',k);
   else drawPipe(ctx,mask,x,y,tile,wet,phase,p.source==='pre');
  }
 }

 if(S.level.bonusRow!=null){
  const k=key(S.level.bonusRow,n-1);
  if(S.wet.has(k)&&(S.pipes[k]?.mask&2))paintOutsidePool(ctx,{side:'E',row:S.level.bonusRow,col:n-1},true,true);
 }
 if(!S.ended&&!S.flowing&&['bomb','shi'].includes(S.mode?.id)){
  for(const src of sourceEntries(S.level)){
   const g=sourceGeometry(S.level,src);fill(ctx,'rgba(38,43,38,.48)',g.x-g.size/2,g.y-g.size/2,g.size,g.size);
   ctx.fillStyle='#e3d8bc';ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.fillText('×',g.x,g.y+3);
  }
 }

 drawFlowEffects();drawPlacementFeedback(now);drawToolEffects(now);
}
function paintVillage(c,irrigated,layers,height,plots){
 const vw=VILLAGE_WIDTH,vh=Math.min(VILLAGE_HEIGHT,height),rand=rng(84021);c.imageSmoothingEnabled=false;
 const extra=height-vh;
 const foreground=rng(84022);
 function extend(paint){
  if(extra<=0)return;
  c.save();
  c.beginPath();c.rect(0,vh,vw,extra);c.clip();
  paint();
  c.restore();
 }
 // Paint selectable scenery into transparent pixel layers, preserving its original silhouette.
 function landmark(id,originX,originY,paint){
  const plot=plots[id],layer=host.createCanvas(vw,height);
  const main=c,sub=layer.getContext('2d');
  if(!sub)return;
  c=sub;c.imageSmoothingEnabled=false;
  c.save();c.translate(Math.round(plot.x),Math.round(plot.y));c.scale(plot.scale,plot.scale);c.translate(-originX,-originY);
  try{paint()}finally{c.restore();c=main}
  main.drawImage(layer,0,0);layers[id]=layer;
 }
 const F=(col,x,y,w,h)=>fill(c,col,Math.round(x),Math.round(y),Math.round(w),Math.round(h));
 const poly=(col,pts)=>{c.fillStyle=col;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(Math.round(x),Math.round(y)):c.moveTo(Math.round(x),Math.round(y)));c.closePath();c.fill()};
 const shade=(x,y,w,h)=>{F('#607945',x+3,y+h-4,w-6,5);F('#697f46',x+1,y+h-2,w-2,3)};
 F('#829b50',0,0,vw,height);
 // Soft irregular meadows, layered pixel grass and flowers.
 const grass=['#748e46','#8da558','#78954a','#96ac5d','#6c8742','#85a050','#9aaf65'];
 function meadow(top,length,random){
  for(let i=0;i<Math.ceil(36*length/vh);i++){
   const x=random()*vw,y=top+random()*length,rx=22+random()*38,ry=10+random()*35;
   const col=grass[Math.floor(random()*grass.length)];
   for(let dy=-ry;dy<=ry;dy+=2){
    const ww=rx*Math.sqrt(Math.max(0,1-dy*dy/(ry*ry)))+random()*4;
    F(col,x-ww,y+dy,ww*2,2);
   }
  }
  for(let i=0;i<Math.ceil(22500*length/vh);i++){
   const x=random()*vw,y=top+random()*length;
   F(grass[Math.floor(random()*grass.length)],x,y,1+Math.floor(random()*3),1+Math.floor(random()*2));
  }
 }
 meadow(0,vh,rand);
 extend(()=>meadow(vh,extra,foreground));
 // Meandering stream edged with reed beds, stones and shallow water.
 function streamX(y){return 11+12*Math.sin(y/44)+6*Math.sin(y/18)}
 for(let y=0;y<height;y++){const x=streamX(y),r=14+3*Math.sin(y/26);F('#536d3f',x-r-5,y,2*r+10,1);F('#7d8c59',x-r-3,y,2*r+6,1);F('#315c65',x-r,y,2*r,1);F('#438d9a',x-r+2,y,2*r-4,1);F('#69b5b4',x-r+4,y,2*r-8,1)}
 function streamGlints(top,length,random){
  for(let i=0;i<Math.ceil(260*length/vh);i++){
   const y=top+random()*length,x=streamX(y)+(random()-.5)*19;
   F(i%4===0?'#b1dcce':i%3===0?'#8bcbc4':'#579da8',x,y,2+random()*6,1);
  }
 }
 streamGlints(0,vh,rand);
 extend(()=>streamGlints(vh,extra,foreground));
 for(let y=37;y<height;y+=19){const x=streamX(y)+17;pixelPlant(c,x,y,'#6a8b49');if(y%3===0)rock(c,x+2,y+2,5)}
 // Winding village path, side branches and small square, not a rectangular tile grid.
 function pathLine(points,width){for(let k=0;k<3;k++){const col=['#9c895a','#c4ab76','#d7be88'][k],ww=width-k*3;for(let j=1;j<points.length;j++){const [x0,y0]=points[j-1],[x1,y1]=points[j],steps=Math.ceil(Math.hypot(x1-x0,y1-y0));for(let t=0;t<=steps;t++){const f=t/steps,x=x0+(x1-x0)*f,y=y0+(y1-y0)*f;F(col,x-ww/2,y-ww/2,ww,ww)}}}}
 const upper=plots.shop.y,lower=plots.levels.y,mid=plots['free-supply'].y;
 pathLine([[158,0],[171,upper*.34],[162,upper-16],[172,upper+11],[167,mid+9],[179,lower-18],[165,lower+11],[174,height]],23);
 function lane(id,x,k){
  const {x:cx,y}=plots[id];
  pathLine([[x,y+10],[(x+cx)/2,y+14],[cx,y+3]],k);
 }
 lane('shop',171,15);lane('bag',171,15);lane('levels',165,15);lane('rank',165,15);
 const bridge=Math.round(upper+4),crossing=Math.max(26,Math.round(streamX(bridge)+20));
 pathLine([[0,bridge],[crossing+5,bridge],[plots.shop.x,upper+4]],14);
 // Path gravel; soft, scattered pixels only in the main path vicinity.
 for(let i=0;i<135;i++){let y=45+rand()*(height-45),x=167+6*Math.sin(y/37)+(rand()-.5)*12;F(i%3===0?'#b39b6c':'#d9c28c',x,y,1+rand()*2,1)}
 // Wooden bridge, planks and subtle shadow over the little stream.
 F('#374b39',0,bridge-7,crossing,20);F('#735534',0,bridge-9,crossing,18);
 for(let x=0;x<crossing;x+=5){F('#b88d55',x,bridge-8,Math.min(4,crossing-x),16);F('#d3ad6b',x,bridge-8,1,15)}
 F('#75512e',0,bridge-9,crossing,2);F('#60482c',0,bridge+8,crossing,2);
 for(let x=3;x<crossing;x+=13){F('#5c4229',x,bridge-13,3,7);F('#b38b50',x,bridge-13,2,5);F('#5c4229',x,bridge+8,3,5)}
 // A grove behind the village and trees of different ages lining the paths.
 function byPlot(x,y,w,h){
  return Object.entries(plots).some(([id,{x:cx,y:cy,scale}])=>{
   const [pw,ph]=VILLAGE_LANDMARKS[id];
   return x<cx+pw*scale/2+6&&x+w>cx-pw*scale/2-6&&y<cy+25&&y+h>cy-ph*scale-5;
  });
 }
 for(const [x,y,sz] of [[-15,-23,75],[32,-24,72],[79,-35,67],[126,-29,63],[205,-26,69],[259,-23,79],
  [-22,upper*.39,64],[275,upper*.42,54],[16,upper+14,43],[269,mid-26,60],[-21,mid-5,48],
  [-10,lower+17,50],[272,lower+16,58],[42,height-52,49],[240,height-48,62]]){
  if(byPlot(x,y,sz,sz))continue;
  shade(x+4,y,sz-4,sz);imgFit(c,'tree',x,y,sz,sz);
 }
 // Shop cottage: use the user's red tile roof above a timber facade.
 function windowAt(x,y){F('#694b32',x,y,12,13);F('#d3b06d',x+1,y+1,10,11);F('#3d6a65',x+3,y+3,6,7);F('#a7cabb',x+4,y+4,2,2);F('#ab8650',x+6,y+2,1,9);F('#ab8650',x+2,y+6,8,1)}
 function crate(x,y,s){F('#62472b',x,y,s,s-2);F('#b58d4e',x+1,y+1,s-2,s-4);F('#d4aa68',x+2,y+2,s-4,1);F('#8a6539',x+2,y+4,s-4,1);F('#795637',x+3,y+1,1,s-3);F('#e0c08a',x+s-4,y+2,1,s-4)}
 function fence(x,y,w){F('#6d5033',x,y+3,w,3);F('#ac8550',x,y+2,w,1);for(let xx=x;xx<x+w;xx+=11){F('#674b30',xx,y,3,9);F('#c29760',xx,y,2,7)}}
 landmark('shop',82,181,()=>{
  shade(27,110,111,71);
  F('#694a30',42,129,79,43);F('#c29d66',45,129,73,37);F('#a47a49',45,158,73,8);
  for(let x=52;x<116;x+=12)F('#947045',x,133,1,33);
  windowAt(48,144);windowAt(102,144);
  F('#573c28',74,142,17,25);F('#855936',76,144,13,23);F('#e3b369',85,152,2,2);
  imgFit(c,'house',35,85,94,65);
  F('#613d2b',36,143,92,5);F('#a96241',39,143,87,1);
  // A striped awning, broad step and open crates identify the shop from the path.
  F('#59432c',56,148,51,12);
  for(let i=0;i<9;i++){
   const x=58+i*5;
   F(i%2?'#a85436':'#eed198',x,147,5,9);F(i%2?'#823b2a':'#c7a26d',x,156,5,3);
  }
  F('#64492e',54,168,56,8);F('#c79e63',55,168,54,4);F('#ac8151',57,173,50,3);
  crate(35,166,15);crate(111,166,13);crate(119,170,13);
  for(const x of [39,43,115,123,127])F(x%2?'#c1814c':'#879356',x,x<110?168:173,3,3);
 });
 // Storage barn: original green/wood roof, bags and stacked supplies.
 landmark('bag',248,180,()=>{
  shade(197,115,104,65);
  F('#62492f',207,129,82,44);F('#b69a67',211,132,74,36);
  for(let x=214;x<284;x+=7){F('#c5aa72',x,136,1,31);F('#8f704a',x+4,136,1,31);}
  F('#6a5438',212,162,72,6);
  poly('#2f4a3a',[[196,132],[248,93],[300,132]]);
  poly('#61805a',[[201,130],[248,96],[295,130]]);
  poly('#4f6949',[[248,96],[295,130],[248,130]]);
  for(let y=103;y<131;y+=5){
   const half=(y-95)*1.35;
   F('#899c67',248-half,y,half,1);F('#70875b',248,y,half,1);
  }
  F('#314738',196,130,104,5);F('#82945e',199,130,98,1);
  F('#513b2a',231,142,34,29);F('#956f48',234,144,28,25);
  F('#59432e',247,144,2,25);F('#6b4b31',234,151,28,2);F('#6b4b31',234,163,28,2);
  F('#dfbb76',243,156,2,2);F('#dfbb76',251,156,2,2);
  F('#789075',219,143,8,8);F('#d1b480',218,141,10,2);
  crate(211,165,12);crate(218,158,12);crate(275,169,12);imgFit(c,'cart',264,153,23,23);
 });
 // Fertile fields: two asymmetrical allotments, real crop rows and narrow irrigation channels.
 landmark('levels',89,321,()=>{const fx=39,fy=207,fw=124,fh=104;
 F('#63543a',fx-3,fy-4,fw+6,fh+9);F(irrigated?'#a58350':'#bf985d',fx,fy,fw,fh);
 for(let y=fy+5;y<fy+fh-7;y+=14){F(irrigated?'#775b37':'#987443',fx+3,y,fw-6,9);F(irrigated?'#94774a':'#ad8b53',fx+3,y+1,fw-6,2);F(irrigated?'#b29158':'#cda56a',fx+3,y+9,fw-6,3);for(let x=fx+9;x<fx+fw-3;x+=8){if(irrigated&&(x>57&&x<66||x>117&&x<126))continue;if(!irrigated&&(x+y)%3!==0)continue;const dy=y+5+Math.floor(rand()*4);pixelPlant(c,x,dy,irrigated?(y%3?'#6e9f54':'#92ac55'):'#ae954d');if(irrigated&&(x+y)%5===0){F('#d3ad56',x-1,dy-1,2,2);F('#e4c06a',x,dy-2,1,1)}}}
 // Narrow open irrigation troughs, reservoir feed, junctions and stone banks.
 if(irrigated){F('#5d4931',32,218,34,10);F('#ba9259',33,219,32,8);F('#33626e',34,221,30,5);F('#68c3c8',34,222,30,2);
 for(const x of [63,122]){F('#614b2f',x-5,211,10,94);F('#b18b53',x-4,212,8,92);F('#3d8495',x-2,213,4,90);F('#82cac9',x-1,214,1,87)}
 F('#624a2f',61,298,63,9);F('#b48b54',62,299,61,7);F('#3c8493',63,301,60,4);F('#9ed6cc',64,301,57,1);}
 else {for(let y=fy+6;y<fy+fh-3;y+=12)for(let x=fx+7;x<fx+fw-9;x+=19){F('#86613a',x,y,4,1);F('#86613a',x+3,y+1,1,3);F('#d9b77b',x+1,y+3,3,1)}}
 imgFit(c,'pool',13,199,44,44);fence(37,202,128);fence(37,312,127);});
 // Village leaderboard notice board: timber posts, parchment, tiny pinned crowns and ledger.
 landmark('rank',248,273,()=>{
  shade(205,213,88,61);
  for(const x of [213,275]){
   F('#523d2b',x,221,8,49);F('#9d7544',x+2,224,3,42);
   F('#7c7050',x-3,264,14,7);F('#ad9b70',x-2,265,12,2);
  }
  F('#563d2c',208,216,80,41);F('#ad8050',211,219,74,35);F('#d0ad74',213,221,70,29);
  F('#efe0ae',220,223,45,27);F('#bb9b69',221,247,43,2);
  for(const [y,col] of [[228,'#c59946'],[235,'#a49673'],[242,'#af7953']]){
   F(col,225,y,4,4);F('#8e704e',233,y+1,24,2);
  }
  F('#65482d',269,224,12,23);imgFit(c,'icon_07',266,224,18,20);
  poly('#51634a',[[201,217],[211,205],[284,205],[295,217]]);
  F('#81936b',215,207,66,1);F('#374a38',202,216,92,4);
  pixelPlant(c,207,265,'#82a05a');pixelPlant(c,289,265,'#8fa05d');
 });
 // A brass-latched supply chest with two small crates at its base.
 landmark('free-supply',0,0,()=>{
  shade(-31,-9,62,8);
  F('#503b2a',-25,-25,50,23);
  F('#a06b43',-23,-23,46,19);F('#c18b51',-22,-20,44,13);
  F('#8e5c37',-22,-12,44,2);F('#714a31',-23,-6,46,2);
  poly('#503b2a',[[-28,-23],[-25,-32],[-18,-39],[18,-39],[25,-32],[28,-23]]);
  poly('#bc8852',[[-25,-25],[-22,-32],[-16,-37],[16,-37],[22,-32],[25,-25]]);
  F('#e2b577',-16,-36,32,3);F('#8b5e3d',-23,-28,46,3);
  for(const x of [-18,13]){
   F('#725033',x-1,-37,7,33);F('#b88d57',x,-36,5,31);F('#e1b374',x,-35,2,29);
  }
  F('#513d28',-5,-27,10,12);F('#e8bd6c',-4,-26,8,9);F('#fff0a9',-3,-25,6,2);F('#60452e',-1,-22,2,4);
  crate(-31,-12,12);crate(22,-10,9);
 });
 // Pondside tiny stones, flowers and garden tools; intentional gaps leave hotspots readable.
 for(const [x,y,s] of [[41,upper-90,9],[158,upper-24,8],[196,upper-25,7],[195,mid+43,10],[209,lower+25,7],[98,lower+28,8],[254,height-53,8]]){
  if(y>0&&!byPlot(x,y,s,s))rock(c,x,y,s);
 }
 for(let i=0;i<Math.ceil(height*.28);i++){
  const x=rand()*vw,y=rand()*height;
  if(byPlot(x,y,4,4)||(x>147&&x<190)||x<streamX(y)+16)continue;
  if(i%4===0){F('#e9d88d',x,y,2,2);F('#d39c53',x+1,y+1,1,1)}else pixelPlant(c,x,y,i%2?'#71994f':'#92a85d');
 }
 // A little footbridge and split rail fence on the foreground to frame the quest sign.
 fence(49,lower+35,44);fence(220,lower+35,55);
}
function v35SceneDecoration(c,bio,p){
 const n=S.level.n,random=rng(50321+S.level.id*997),occupied=[],pools=[];
 for(let r=0;r<n;r++)for(let col=0;col<n;col++)if(S.terrain[key(r,col)]!=='void')occupied.push([bx+col*tile-5,by+r*tile-5,tile+10,tile+10]);
 for(const src of sourceEntries(S.level).concat(S.level.bonusRow!=null?[{side:'E',row:S.level.bonusRow,col:n-1}]:[])){
  const g=sourceGeometry(S.level,src);pools.push([Math.min(g.x-g.size/2,g.edgeX)-4,Math.min(g.y-g.size/2,g.edgeY)-4,Math.max(g.x+g.size/2,g.edgeX)-Math.min(g.x-g.size/2,g.edgeX)+8,Math.max(g.y+g.size/2,g.edgeY)-Math.min(g.y-g.size/2,g.edgeY)+8]);
 }
 if(bio==='lake')pools.push([bx+2*tile-2,by+2*tile-2,4*tile+4,4*tile+4]);
 if(bio==='creek')pools.push(S.level.horizontalRiver?[0,by+2*tile-2,W,2*tile+4]:[bx+3*tile-3,0,tile+6,H]);
 const overlaps=(a,b)=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];
 const used=[],safe=(x,y,w,h)=>x>=1&&y>=34&&x+w<=W-1&&y+h<=H-1&&![...occupied,...pools,...used].some(b=>overlaps([x,y,w,h],b));
 function f(col,x,y,w,h){fill(c,col,Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
 // Low, irregular grass banks along the true footprint, not a rectangular frame.
 for(let rr=0;rr<n;rr++)for(let cc=0;cc<n;cc++){if(S.terrain[key(rr,cc)]==='void')continue;const x=bx+cc*tile,y=by+rr*tile;
  const outside=(r,q)=>r<0||q<0||r>=n||q>=n||S.terrain[key(r,q)]==='void';
  if(outside(rr+1,cc)){f('#586849',x-2,y+tile+2,tile+4,4);f(p.rim,x-1,y+tile+2,tile+2,2);f('#9d8052',x,y+tile+2,tile,1)}
  if(outside(rr,cc+1)){f('#5d7047',x+tile+2,y-1,3,tile+3);f('#91704a',x+tile+2,y,1,tile)}
  if(outside(rr-1,cc)){f('#d6b97a',x,y-4,tile,2);f('#a28b58',x,y-5,tile,1)}
  if(outside(rr,cc-1)){f('#c3a16b',x-4,y,2,tile);f('#7c754c',x-5,y,1,tile)}
 }
 // Place original sprites and compact hand-painted accents only in free scenery.
 const types={garden:['flowers','basket','hedge','crate','flowers'],courtyard:['crate','basket','hedge','flowers','stone'],gorge:['stone','stone','scrub','cliff'],forest:['hedge','flowers','mushrooms','hedge','scrub'],drought:['scrub','stone','scrub','basket'],creek:['reeds','flowers','basket','reeds'],terrace:['stone','cliff','basket','scrub'],lake:['reeds','hedge','flowers','basket'],harvest:['basket','crate','flowers','hedge','flowers']}[bio]||['flowers','hedge'];
 S.v35Plants=[];
 const candidates=[];
 for(let i=0;i<76;i++){let x=Math.round(5+random()*(W-24)),y=Math.round(35+random()*Math.max(1,H-56));candidates.push([x,y])}
 let count=0;
 for(const [x,y] of candidates){
  if(count>=15)break;const t=types[count%types.length],w=t==='hedge'?23:t==='cliff'?23:18,h=t==='hedge'?18:15;
  if(!safe(x,y,w,h))continue;used.push([x-2,y-2,w+4,h+4]);count++;
  if(t==='hedge'){groveTree(c,x+2,y,18,bio==='harvest');continue}
  if(t==='cliff'){cliffFace(c,x,y+2,w,h);continue}
  if(t==='stone'){rock(c,x+2,y+2,10);rock(c,x+11,y+7,5);continue}
  if(t==='crate'){f('#685038',x+2,y+9,13,4);f('#865d38',x+3,y+3,11,10);f('#c4995e',x+4,y+2,9,4);f('#b88d55',x+4,y+7,9,4);f('#725036',x+8,y+6,1,6);continue}
  if(t==='basket'){f('#826140',x+3,y+8,11,6);f('#b18c51',x+4,y+7,9,5);f('#d7b66e',x+5,y+8,2,4);f('#b87c3a',x+8,y+4,4,4);f('#d8bc6e',x+4,y+5,4,3);continue}
  if(t==='mushrooms'){for(let i=0;i<3;i++){f('#e7d7a6',x+3+i*5,y+7+(i%2)*2,1,4);f('#b87e4e',x+1+i*5,y+5+(i%2)*2,5,3)}continue}
  for(let i=0;i<3;i++){let xx=x+3+i*5,yy=y+8+(i%2)*3;
   if(t==='flowers'){pixelPlant(c,xx,yy,'#547849');f(i%2?'#f0b47c':'#f5d381',xx-1,yy-4,3,2)}
   else if(t==='reeds'){f('#52754d',xx,yy-5,1,9);f('#a9bd73',xx+1,yy-3,1,7);f('#bc995d',xx-1,yy-6,3,2)}
   else{pixelPlant(c,xx,yy,bio==='drought'?'#a39757':'#779b51')}
  }
  S.v35Plants.push({x:x+8,y:y+4,kind:t,phase:random()*6.28});
 }
}
let v35AmbientFrame=0;
function v35AmbientLoop(now){

 if(now-v35AmbientFrame<95)return;v35AmbientFrame=now;
 const a=ambient;
 if(a.width!==W||a.height!==H){a.width=W;a.height=H}
 const c=a.getContext('2d');if(!c)return;c.clearRect(0,0,W,H);
 if(!S.level||state.home||S.ended||S.flowing||state.overlay||state.hidden||reducedFX())return;
 const f=now/1000;c.imageSmoothingEnabled=false;
 for(const src of sourceEntries(S.level)){
  const g=sourceGeometry(S.level,src),t=(f*.28+src.row*.19+src.col*.11)%1,sz=Math.round(g.size*(.10+.17*t));
  c.globalAlpha=.45*Math.sin(t*Math.PI);fill(c,'#e2f6d7',Math.round(g.x-sz),Math.round(g.y+2),2*sz,1);fill(c,'#a7dbcb',Math.round(g.x-sz*.6),Math.round(g.y+5),Math.max(2,Math.round(sz*1.2)),1);
 }
 for(const p of S.v35Plants||[]){const dx=Math.round(Math.sin(f*1.45+p.phase)),dy=Math.round(Math.sin(f*1.1+p.phase)*.5);c.globalAlpha=.36;fill(c,p.kind==='flowers'?'#f6d68c':'#c2d384',p.x+dx,p.y+dy,2,1)}
 c.globalAlpha=1;
}


 const ambient = host.createCanvas(W, H);
 let state;
 let geometry;
 let lastBoard;
 let desiredHeight;
 const scenes = new Map();
 let villageLayout;
 function field(view, height, timestamp) {
  state = view; S = view.round; now = timestamp; reduced = view.reduceMotion;
  placementFX = view.placement; toolFX = view.toolFX || [];
  if (!geometry || lastBoard!==S || desiredHeight!==height) {
   lastBoard=S;desiredHeight=height;
   layoutGeometry(S.level, height);
   board.height = H;
   baseCanvas.height = H;
   ambient.height = H;
   buildSpatialBase();
   geometry = { W, H, bx, by, tile, boardW, labels: mapLabelSpecs(S.level) };
  }
  draw(S.flowVisual ? Math.floor(S.flowVisual.elapsed / 65) : 0);
  if (S.ended || S.flowing || view.overlay || view.hidden || reduced) {
   ambient.getContext('2d').clearRect(0,0,W,H);
  } else v35AmbientLoop(now);
  return { board, geometry, ambient };
 }
 function village(irrigated,height,plots) {
  const layout=JSON.stringify([height,plots]);
  if(villageLayout!==layout){
   scenes.clear();
   villageLayout=layout;
  }
  if (!scenes.has(irrigated)) {
   const canvas = host.createCanvas(VILLAGE_WIDTH,height), layers = {};
   paintVillage(canvas.getContext('2d'), irrigated, layers,height,plots);
   scenes.set(irrigated, {canvas, layers});
  }
  return scenes.get(irrigated);
 }
 const previews=new Map();
 function preview(index=0){
  if(!previews.has(index)){
   const r=require('../shared/rules').freshRound(0,index);
   const old={S,state,now,reduced,placementFX,toolFX};
   try{
    const view=field({round:r,reduceMotion:true,placement:[],overlay:'preview'},264,0);
    const canvas=host.createCanvas(view.geometry.W,view.geometry.H);
    canvas.getContext('2d').drawImage(view.board,0,0);
    previews.set(index,{canvas,labels:view.geometry.labels});
   }finally{
    ({S,state,now,reduced,placementFX,toolFX}=old);
    geometry=null;lastBoard=null;
   }
  }
  return previews.get(index);
 }
 return { field, village, drawPipe, preview };
}
module.exports = { drawArt, VILLAGE_WIDTH, VILLAGE_LANDMARKS };
