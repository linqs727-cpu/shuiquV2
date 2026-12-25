const {rng}=require('../shared/rules');

const THEMES={
  garden:{landmarks:['cottage','grove','fence','flowers','grove','fence'],details:['grass','stones','blooms']},
  courtyard:{landmarks:['cottage','wall','flowers','fence','grove','flowers'],details:['stones','crates','blooms']},
  gorge:{landmarks:['ledge','grove','wall','ledge','grove','fence'],details:['stones','grass']},
  forest:{landmarks:['grove','grove','grove','fence','grove','flowers'],details:['mushrooms','grass','stones']},
  drought:{landmarks:['ledge','ledge','fence','wall','ledge','flowers'],details:['scrub','stones']},
  creek:{landmarks:['cottage','grove','jetty','fence','grove','flowers'],details:['reeds','stones','blooms']},
  terrace:{landmarks:['wall','cottage','ledge','fence','wall','grove'],details:['grass','stones','crates']},
  lake:{landmarks:['grove','jetty','flowers','grove','fence','grove'],details:['reeds','blooms','stones']},
  harvest:{landmarks:['cottage','grove','flowers','fence','grove','flowers'],details:['crates','scrub','blooms']},
};

const SIZES={
  cottage:[47,42],fence:[43,15],wall:[34,21],ledge:[30,23],grove:[37,35],flowers:[33,18],jetty:[32,16],
  grass:[12,9],scrub:[12,9],stones:[14,8],blooms:[13,10],crates:[17,11],mushrooms:[14,9],reeds:[13,10],
  woodland:[18,25],hedgerow:[17,14],riverbank:[16,16],rockface:[18,17],
};
const EDGE_PROPS={garden:'hedgerow',courtyard:'hedgerow',gorge:'rockface',forest:'woodland',drought:'rockface',
  creek:'riverbank',terrace:'rockface',lake:'riverbank',harvest:'hedgerow'};

function fill(ctx,color,x,y,w,h){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}

function paintFieldGround(ctx,{width,height,palette,seed}){
  const random=rng(seed);
  fill(ctx,palette.ground,0,0,width,height);
  ctx.save();
  ctx.globalAlpha=.27;
  for(let patch=0;patch<24;patch++){
    const x=Math.floor(random()*width),y=Math.floor(random()*height);
    const rx=18+Math.floor(random()*35),ry=8+Math.floor(random()*17);
    const color=palette.grass[1+patch%3];
    // Broad contours with quiet, stepped edges underneath the playable grid.
    for(let dy=-ry;dy<ry;dy+=2){
      const half=Math.round(rx*Math.sqrt(Math.max(0,1-(dy/ry)**2))/2)*2;
      if(half)fill(ctx,color,x-half,y+dy,half*2,2);
    }
  }
  ctx.globalAlpha=.36;
  for(let i=0;i<Math.floor(width*height/65);i++){
    const x=Math.floor(random()*width),y=Math.floor(random()*height);
    fill(ctx,palette.grass[1+i%3],x,y,i%4===0?3:1,1);
  }
  ctx.globalAlpha=.42;
  for(let cluster=0;cluster<32;cluster++){
    const x=Math.floor(random()*width),y=Math.floor(random()*height);
    for(let dot=0;dot<10;dot++){
      const dx=Math.floor(random()*21)-10,dy=Math.floor(random()*11)-5;
      const color=palette.grass[dot%3+1];
      fill(ctx,color,x+dx,y+dy,2,1);
      if(dot%3===0)fill(ctx,color,x+dx+1,y+dy-1,1,1);
    }
  }
  ctx.restore();
}

function paintProp(ctx,kind,box,image,palette){
  const {x,y,w,h}=box;
  const f=(color,dx,dy,width,height)=>fill(ctx,color,x+dx,y+dy,width,height);
  const sprite=(id,dx,dy,width,height)=>image(ctx,id,x+dx,y+dy,width,height);
  const contact=(dx,dy,width)=>f('#43503945',dx,dy,width,3);
  if(kind==='cottage'){
    contact(2,36,43);contact(5,38,38);
    // Original tiled roof over a plinth, timber facade, door and shuttered glass.
    f('#5d503d',6,17,35,19);f('#caa06e',8,19,31,15);
    f('#edcd92',9,22,29,9);f('#a17a4c',8,32,31,2);
    for(const post of [8,18,28,37])f('#846046',post,22,2,12);
    f('#634939',20,23,8,12);f('#9e7952',21,24,6,10);f('#deb574',25,29,1,2);
    for(const side of [11,31]){
      f('#866848',side,24,5,7);f('#64988e',side+1,25,3,4);
      f('#b3cbb5',side+1,25,2,1);f('#cda46b',side-1,30,7,1);
    }
    f('#baa685',7,35,33,2);f('#756a55',13,36,1,1);f('#756a55',30,36,2,1);
    sprite('house',2,0,43,25);
    f('#85543b',7,22,33,2);f('#c48d5d',9,22,29,1);
    f('#a99a79',18,37,12,2);f('#7c775e',22,39,7,1);
    for(const x of [5,39]){
      f('#8f7550',x,33,4,3);f('#849750',x,31,4,2);f('#e0a278',x+1,30,2,1);
    }
    return;
  }
  if(kind==='fence'||kind==='jetty'){
    contact(1,h-4,w-2);
    if(kind==='jetty'){
      f('#725b42',1,5,w-2,8);
      for(let i=3;i<w-3;i+=4)f(i%8===3?'#a7875b':'#bb9a6b',i,6,3,5);
    }
    for(const rail of [4,8]){
      f('#80583d',3,rail,w-6,3);f('#c2a06a',3,rail,w-6,1);
    }
    for(const post of [2,Math.floor(w/2)-1,w-5]){
      f('#6a4c36',post,2,4,10);f('#ab895c',post,2,2,8);
      f('#d9b77d',post,1,3,2);f('#664836',post+2,6,1,1);
    }
    return;
  }
  if(kind==='wall'){
    contact(1,15,w-2);f('#6a6554',3,5,w-6,12);f('#938973',2,4,w-4,11);
    for(let row=0;row<3;row++){
      for(let i=3+row%2*2;i<w-5;i+=6){
        f(row===0?'#c4b49a':'#aa9e87',i,3+row*4,5,3);
        f('#837963',i+1,5+row*4,4,1);
      }
    }
    f('#78865c',4,4,6,1);f('#76825b',w-11,10,6,2);f('#a4a675',w-10,9,3,1);
    return;
  }
  if(kind==='ledge'){
    contact(1,18,w-2);
    f('#6e6b58',2,10,w-5,8);f('#837c66',4,6,w-7,9);
    f('#9b927a',6,3,w-12,7);f('#b4aa8a',11,1,12,4);
    f('#918872',0,13,7,4);f('#a4997d',19,12,7,2);
    f('#747861',8,15,5,2);f('#7b805c',20,17,8,2);
    return;
  }
  if(kind==='grove'){
    contact(3,29,w-6);contact(1,31,w-2);
    sprite('tree',20,9,16,23);
    sprite('tree',1,0,29,33);
    f('#66874a',1,25,7,4);f('#93a964',2,24,5,2);
    f('#66874a',27,27,8,4);f('#93a964',28,26,5,2);
    f('#bec87b',3,24,1,1);f('#bec87b',31,26,1,1);
    return;
  }
  if(kind==='woodland'||kind==='hedgerow'){
    contact(1,h-4,w-2);
    sprite('tree',0,0,w,h-2);
    f('#6a814f',3,h-6,5,3);f('#839861',4,h-7,3,2);
    f('#abba70',4,h-7,1,1);
    return;
  }
  if(kind==='rockface'){
    contact(1,13,w-2);
    f('#777463',1,8,16,5);f('#9b9680',3,5,12,7);
    f('#ada58a',5,3,8,4);f('#837e68',11,9,5,3);
    f('#838a61',2,11,4,3);f('#b6ad82',6,4,4,1);
    return;
  }
  if(kind==='riverbank'){
    contact(2,12,w-4);
    for(const [rx,ry] of [[3,4],[7,1],[11,5]]){
      f('#6b8a60',rx,ry,1,9);f('#8fa473',rx+1,ry+4,2,3);f('#aa9971',rx,ry,2,2);
    }
    return;
  }
  if(kind==='flowers'){
    contact(1,13,w-2);f('#82704c',1,3,w-2,11);f('#a4885c',2,4,w-4,8);
    for(let i=4;i<w-3;i+=4){
      const row=i%8===0?4:7;
      f('#778f4d',i,row+2,2,4);f(i%8===0?'#e1b665':'#df9a7e',i-1,row,3,2);
      f('#f0ce91',i,row,1,1);
    }
    return;
  }
  if(kind==='crates'){
    contact(1,7,w-2);
    f('#795f44',1,3,8,7);f('#b6996a',2,4,6,4);f('#987b54',4,4,1,4);
    f('#8a795b',10,2,5,7);f('#b7a47b',11,3,3,4);f('#6e654e',12,3,1,1);
    return;
  }
  if(kind==='stones'){
    f('#7e7e68',2,3,5,3);f('#b4ad91',2,2,4,2);f('#928d73',8,5,4,2);f('#c2b696',9,4,3,1);
    return;
  }
  for(let i=0;i<3;i++){
    const px=2+i*4,py=3+i%2*2;
    if(kind==='mushrooms'){
      f('#c1aa82',px,py+2,1,3);f('#b77d61',px-1,py+1,3,2);f('#dcab80',px,py,2,1);
    }else{
      const leaf=kind==='scrub'?'#8b8358':palette.grass[2];
      f(leaf,px,py,1,4);f(leaf,px-1,py+2,3,1);
      if(kind==='blooms'||kind==='reeds')f(kind==='blooms'?'#edc286':'#baa171',px-1,py,2,1);
    }
  }
}

function paintFieldProps(ctx,{width,height,biome,palette,seed,protectedAreas},image){
  const theme=THEMES[biome]||THEMES.garden,random=rng(seed);
  const overlaps=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
  const occupied=[...protectedAreas],plants=[];
  function place(kind,x,y){
    const [w,h]=SIZES[kind],box={x:Math.round(x),y:Math.round(y),w,h};
    if(box.x<3||box.y<32||box.x+w>width-3||box.y+h>height-3||occupied.some(other=>overlaps(box,other)))return false;
    ctx.save();ctx.beginPath();ctx.rect(box.x,box.y,w,h);ctx.clip();
    paintProp(ctx,kind,box,image,palette);
    ctx.restore();
    occupied.push({x:box.x-3,y:box.y-3,w:w+6,h:h+6});
    if(kind==='blooms'||kind==='reeds')plants.push({x:box.x+5,y:box.y+3,kind:kind==='blooms'?'flowers':kind,phase:random()*6});
    return true;
  }
  // Perimeter clusters win over scattered accents. Layout is stable for each level and viewport.
  const positions=[[.10,.08],[.88,.85],[.87,.12],[.12,.83],[.08,.48],[.93,.49],[.46,.96],[.51,0],
    [.29,.91],[.69,.06],[.70,.86],[.29,.10],[.08,.70],[.92,.68],[.17,0],[.88,1]];
  const start=Math.floor(random()*positions.length);
  for(const [i,kind] of theme.landmarks.entries()){
    const [w,h]=SIZES[kind];
    for(let j=0;j<positions.length;j++){
      const [px,py]=positions[(start+i+j)%positions.length];
      if(place(kind,4+px*(width-w-8),32+py*(height-h-36)))break;
    }
  }
  const edge=EDGE_PROPS[biome]||'hedgerow';
  const clusters=biome==='forest'?6:4;
  for(let i=0;i<clusters;i++){
    for(const side of [-1,1]){
      const kind=biome==='forest'&&random()<.28?'hedgerow':edge;
      const [edgeW,edgeH]=SIZES[kind],margin=3+Math.floor(random()*9);
      const x=side<0?margin:width-edgeW-margin;
      const vertical=(height-edgeH-36)/clusters;
      place(kind,x,32+(i+random()*.72)*vertical);
    }
  }
  let details=0;
  for(let i=0;i<100&&details<15;i++){
    const kind=theme.details[details%theme.details.length];
    const x=4+Math.floor(random()*(width-22)),y=33+Math.floor(random()*(height-47));
    if(place(kind,x,y))details++;
  }
  return plants;
}

function paintHouseTile(ctx,x,y,size,image){
  const left=x+Math.floor(size*.19),w=size-2*(left-x),base=y+size-3;
  const wall=y+Math.floor(size*.56),height=base-wall;
  fill(ctx,'#5e4939',left,wall,w,height);
  fill(ctx,'#b69a71',left+1,wall,w-2,height-1);
  fill(ctx,'#76533e',left+Math.floor((w-4)/2),base-6,4,6);
  fill(ctx,'#748983',left+3,base-6,2,3);
  fill(ctx,'#a58c67',left-1,base,w+2,1);
  image(ctx,'house',x+1,y+1,size-2,Math.floor(size*.66));
}

module.exports={paintFieldGround,paintFieldProps,paintHouseTile};
