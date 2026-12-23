const FONT = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",system-ui,sans-serif';
const craft = (w,h) => [[7,0],[w-10,0],[w-10,2],[w-4,2],[w-4,5],[w,5],[w,h-7],[w-3,h-7],
  [w-3,h-3],[w-9,h-3],[w-9,h],[6,h],[6,h-3],[2,h-3],[2,h-7],[0,h-7],[0,6],[3,6],[3,2],[7,2]];
const gear = (w,h) => [[.32,0],[.68,0],[.68,.08],[.83,.08],[.83,.17],[.92,.17],[.92,.32],[1,.32],
  [1,.68],[.92,.68],[.92,.83],[.83,.83],[.83,.92],[.68,.92],[.68,1],[.32,1],[.32,.92],[.17,.92],
  [.17,.83],[.08,.83],[.08,.68],[0,.68],[0,.32],[.08,.32],[.08,.17],[.17,.17],[.17,.08],[.32,.08]]
  .map(([x,y])=>[x*w,y*h]);
const octagon = (w,h,n=5) => [[n,0],[w-n,0],[w,n],[w,h-n],[w-n,h],[n,h],[0,h-n],[0,n]];
const actionCut = (w,h) => [[6,0],[w-13,0],[w-4,8],[w,8],[w,h-8],[w-7,h],[7,h],[0,h-8],[0,6]];
const waterCut = (w,h) => [[13,0],[w-13,0],[w-13,4],[w-5,4],[w-5,10],[w,10],[w,h-10],
  [w-5,h-10],[w-5,h-4],[w-13,h-4],[w-13,h],[13,h],[13,h-4],[5,h-4],[5,h-10],[0,h-10],[0,10],[5,10],[5,4],[13,4]];
const speechCut = (w,h) => [[24,0],[w-20,0],[w-20,3],[w-9,3],[w-9,9],[w-4,9],[w-4,17],[w,17],
  [w,h-18],[w-5,h-18],[w-5,h-8],[w-13,h-8],[w-13,h-3],[w-24,h-3],[w-24,h],
  [25,h],[25,h-3],[17,h-3],[17,h-9],[11,h-9],[11,h*.56],[0,h*.47],[5,h*.42],
  [11,h*.38],[11,14],[16,14],[16,7],[24,7]];
const rect = (x,y,w,h) => ({x,y,w,h});
const inset = (b,n) => rect(b.x+n,b.y+n,b.w-2*n,b.h-2*n);
const centerX = b => b.x + b.w/2;
const contains = (b,x,y) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h;
const shifted = (b,x,y) => rect(b.x+x,b.y+y,b.w,b.h);

function painter(ctx, images) {
  function fill(box,color) {
    ctx.fillStyle = color;
    ctx.fillRect(box.x,box.y,box.w,box.h);
  }
  function polygon(box,points) {
    ctx.beginPath();
    points.forEach(([x,y],i) => {
      if (i) ctx.lineTo(box.x+x,box.y+y);
      else ctx.moveTo(box.x+x,box.y+y);
    });
    ctx.closePath();
  }
  function shape(box, points, color) {
    polygon(box,points(box.w,box.h));
    ctx.fillStyle=color;
    ctx.fill();
  }
  function gradient(box,stops,diagonal=false) {
    const g=ctx.createLinearGradient(box.x,box.y,box.x+(diagonal?box.w*.4:0),box.y+box.h);
    stops.forEach((item,i) => Array.isArray(item) ? g.addColorStop(item[0],item[1]) :
      g.addColorStop(i/(stops.length-1),item));
    return g;
  }
  function rule(x,y,w,color,dashed=false) {
    if (!dashed) { fill(rect(x,y,w,1),color); return; }
    for (let i=0;i<w;i+=6) fill(rect(x+i,y,Math.min(4,w-i),1),color);
  }
  function font(size, weight) { ctx.font=weight+' '+size+'px '+FONT; }
  function width(text,size,weight=700) { font(size,weight); return ctx.measureText(text).width; }
  function text(value,x,y,size,color,options={}) {
    const { weight=700, align='left', shadow, shadows, spacing=0 } = options;
    font(size,weight);
    ctx.textBaseline='middle';
    ctx.textAlign=align;
    const nativeSpacing='letterSpacing' in ctx;
    if (nativeSpacing) ctx.letterSpacing=spacing+'px';
    if(shadows)for(const [dx,dy,shade] of shadows){
      ctx.fillStyle=shade;ctx.fillText(String(value),x+dx,y+dy);
    }
    ctx.fillStyle=color;
    if (shadow) {
      ctx.shadowColor=shadow;
      ctx.shadowOffsetY=1;
    }
    ctx.fillText(String(value),x,y);
    if (nativeSpacing) ctx.letterSpacing='0px';
    ctx.shadowColor='transparent';
    ctx.shadowOffsetY=0;
  }
  function wrap(value,max,size,weight=700,strict=false) {
    font(size,weight);
    const lines=[];
    let line='';
    const pattern=strict?/(?:[A-Za-z0-9.%×/]+|.)[，。！？；：、）】」》]*/gu:/[A-Za-z0-9.%×/]+|./gu;
    for (const part of String(value).match(pattern) || []) {
      if (line && ctx.measureText(line+part).width>max && (strict||!'，。！？；：、）」。'.includes(part))) {
        lines.push(line.trimEnd());
        line=part.trimStart();
      } else line+=part;
    }
    if (line) lines.push(line);
    return lines;
  }
  function paragraph(value,box,size,color,lineHeight,weight=700,align='left') {
    const lines=wrap(value,box.w,size,weight);
    lines.forEach((line,i) => text(line,align==='center'?centerX(box):box.x,box.y+lineHeight*(i+.5),size,color,{weight,align}));
    return lines.length*lineHeight;
  }
  function image(id,box,fit='contain',alignY=.5) {
    const img=images[id];
    if (!img) return;
    const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
    if (!iw || !ih) return;
    ctx.imageSmoothingEnabled=false;
    if (fit==='cover') {
      const f=Math.max(box.w/iw,box.h/ih);
      const sw=box.w/f,sh=box.h/f;
      ctx.drawImage(img,(iw-sw)/2,(ih-sh)*alignY,sw,sh,box.x,box.y,box.w,box.h);
    } else {
      const f=Math.min(box.w/iw,box.h/ih);
      const w=iw*f,h=ih*f;
      ctx.drawImage(img,box.x+(box.w-w)/2,box.y+(box.h-h)*alignY,w,h);
    }
  }
  function portrait(box,border,clip=octagon,id='shi') {
    shape(shifted(box,0,2),clip,'#283b2b');
    shape(box,clip,border);
    const inner=inset(box,3);
    ctx.save();polygon(inner,clip(inner.w,inner.h));ctx.clip();
    fill(inner,'#ae9c75');image(id,inner,'cover',.17);ctx.restore();
  }
  function plate(box,label,opts={}) {
    const {kind='wood', icon, size=14, pressed=false, disabled=false, centered=true, shiftLabel=0}=opts;
    const green=kind==='green', gold=kind==='gold', plank=kind==='plank'||kind==='restart';
    const rim=disabled&&!plank?'#887b60':green?'#29452e':gold?'#71491f':plank?'#805c36':'#583e29';
    const light=disabled&&!plank?'#e1d6b8':green?'#a6bc78':gold?'#ffe9a0':plank?'#fbe3b0':'#fae1a8';
    const dark=disabled&&!plank?'#ab9b7b':green?'#345836':gold?'#a57431':plank?'#b28850':'#9d6c40';
    const mid=disabled&&!plank?'#cabe9e':green?'#557b43':gold?'#dfb557':'#d3ab6b';
    const cut=opts.cut||(green||plank?craft:(w,h)=>octagon(w,h,2));
    const b=pressed?shifted(box,0,kind==='restart'?1:2):box;
    ctx.save();
    if(disabled) ctx.globalAlpha*=plank?.55:.8;
    if(!pressed)shape(shifted(b,0,2),cut,rim);
    shape(b,cut,rim);
    const inside=inset(b,2);
    ctx.save();polygon(b,cut(b.w,b.h));ctx.clip();
    fill(inside,plank?gradient(inside,kind==='restart'?['#f5dca5','#d6b177']:['#f0d49a','#dcb475']):mid);
    rule(inside.x,inside.y,inside.w,light);
    if(!plank)rule(inside.x,inside.y+1,inside.w,light);
    for(let i=7;i<inside.h;i+=11)rule(inside.x,inside.y+inside.h-i,inside.w,'#55391e0e');
    fill(rect(inside.x,inside.y,2,inside.h),'#fff1bd45');
    fill(rect(inside.x+inside.w-2,inside.y,2,inside.h),'#42271935');
    fill(rect(inside.x,inside.y+inside.h-4,inside.w,4),dark);
    ctx.restore();
    const iw=opts.iconSize||size+2;
    const content=width(label,size,800)+(icon?iw+2:0);
    const x=centered?centerX(b)-content/2+shiftLabel:b.x+9;
    if(icon) image(icon,rect(label?x:centerX(b)-iw/2,b.y+(b.h-iw)/2,iw,iw));
    if(label)text(label,x+(icon?iw+2:0),b.y+b.h/2,size,disabled&&!plank?'#70654f':green?'#fff4d3':'#4c301a',
      {weight:800,shadow:green?'#263c23':'#fff0bfad',spacing:opts.spacing});
    ctx.restore();
  }
  function paper(box, lesson=false) {
    ctx.save();
    ctx.shadowColor='#10231888';ctx.shadowBlur=21;ctx.shadowOffsetY=12;
    shape(inset(box,-2),(w,h)=>octagon(w,h,4),lesson?'#c3a16d':'#bd995f');
    ctx.restore();
    shape(box,(w,h)=>octagon(w,h,4),lesson?'#735033':'#6b4c31');
    shape(inset(box,3),(w,h)=>octagon(w,h,3),'#fff1cc');
    const inner=inset(box,5);
    shape(inner,(w,h)=>octagon(w,h,2),gradient(inner,['#f8e6be',[.46,'#f0dcb1'],'#e9cf9f'],true));
  }
  return { ctx, fill, polygon, shape, gradient, rule, text, width, wrap, paragraph, image, portrait, plate, paper };
}

module.exports = { painter, rect, inset, centerX, contains, shifted, craft, gear, octagon, actionCut, waterCut, speechCut };
