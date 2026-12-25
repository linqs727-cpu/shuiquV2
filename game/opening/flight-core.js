'use strict';
// 提取自用户的 V39 飞鸟版。所有时间单位为秒。调用者须提供两张独立的离屏画布。
const v37Clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const v37Ease=t=>{t=v37Clamp(t);return t*t*(3-2*t)};
function flightCamera(s) {
 const ease=(start,end)=>v37Ease((s-start)/(end-start));
 return {
  near:1.08+.032*ease(0,1.9)-.104*ease(1.9,3.88),
  high:1.144-.134*ease(2.56,6.16),
  map:1.085-.085*ease(4.85,6.98),
  first:ease(2.4,3.85),last:ease(4.73,6.25),
  title:ease(6.79,7.33),labels:ease(7.03,7.58),header:ease(7.14,7.65),action:ease(7.34,7.98)
 }
}
// Time, position, instantaneous velocity. The same trajectory and its tangent drive all frames.
const egretTrack=[
 [0.82,-43,358,89,-54],[1.72,57,311,111,-42],[2.72,168,264,88,-55],
 [3.46,208,215,4,-62],[4.12,183,188,-60,-23],[4.97,127,164,-42,-44],
 [5.52,120,133,20,-65],[6.15,162,86,102,-67],[7.17,298,-31,151,-133]
];
function egretAt(s){
 const a=egretTrack;
 if(s<a[0][0]||s>a[a.length-1][0])return null;
 let i=0;while(i<a.length-2&&s>a[i+1][0])i++;
 const p=a[i],q=a[i+1],dt=q[0]-p[0],k=(s-p[0])/dt;
 function axis(j){
  const u=q[j]-p[j],v=p[j+2]*dt,w=q[j+2]*dt;
  const A=v+w-2*u,B=3*u-2*v-w;
  return [p[j]+((A*k+B)*k+v)*k,(3*A*k*k+2*B*k+v)/dt]
 }
 const [x,vx]=axis(1),[y,vy]=axis(2);
 return {x,y,angle:Math.atan2(vx,-vy),size:1.34-.36*v37Ease((s-.9)/2)+.28*v37Ease((s-2.75)/.95)-.83*v37Ease((s-3.72)/3.42)}
}
function paintEgret(c,s) {
 const pos=egretAt(s);if(!pos)return;
 const flap=.5+.5*Math.sin(10.1*s+.6*Math.sin(s*2.8)), glide=v37Ease((s-2.62)/.53)*(1-v37Ease((s-3.77)/.35))+.92*v37Ease((s-5.5)/.46);
 const lift=flap*(1-glide)+.7*glide,bank=.27*Math.sin((s-1.85)*2.1);
 const poly=(pts,fill,edge=null,line=.65)=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=line;c.stroke()}};
 const ink='#364e51',ice='#accbcb',white='#fffbea',sun='#fff4c6';
 c.save();c.translate(pos.x,pos.y+1.3*lift);c.rotate(pos.angle);c.scale(pos.size,pos.size);c.lineJoin='round';
 // Long legs, small fan tail and dark toes behind the body.
 for(const side of [-1,1]){
  const d=side*1.3;c.strokeStyle=ink;c.lineWidth=1.1;c.beginPath();c.moveTo(d,4);c.lineTo(d*1.52,16);c.lineTo(d*2.1,17.5);c.stroke()
 }
 poly([[-2,3],[-4,12],[0,11],[4,12],[2,3]],ice,ink);
 for(const side of [-1,1]){
  c.save();c.scale(side*(1+bank*side),1);
  const h=3-6.5*lift,tip=9-13*lift,reach=19+9*lift;
  // Shoulder, elbow, wrist and separated primary feathers follow different parts of the beat.
  const wing=[[0,-3],[5,-5],[12,h-3],[reach-7,tip-2],[reach+1,tip-1],[reach-2,tip+1],[reach-5,tip+1],[reach-1,tip+3],[reach-4,tip+4],[reach-9,tip+3],[reach-5,tip+6],[reach-9,tip+6],[reach-13,tip+4],[reach-10,tip+7],[reach-14,tip+7],[10,h+7],[6,5],[1,4]];
  poly(wing,side===1?'#dbe6dc':'#ebf0e5',ink,.85);
  poly([[1,-2],[6,-4],[12,h-2],[reach-8,tip-1.4],[reach,tip-1],[reach-8,tip+1],[12,h+1],[8,2],[1,3]],side===1?'#f6f5de':white);
  poly([[3,2],[10,h+1],[reach-9,tip+1],[reach-5,tip+3],[reach-12,tip+2],[reach-10,tip+5],[10,h+4],[5,4]],side===1?'#aecaca':'#c3d6d3');
  poly([[4,-3],[10,h-2],[reach-6,tip-1],[13,h],[8,0]],sun);
  c.restore()
 }
 poly([[-2,-4],[-3.1,1],[-2,6],[0,9],[2.3,6],[3,1],[2,-4]],white,ink,.75);
 poly([[.2,-3],[2,-2],[2.4,2],[1,6],[-1,8],[0,3]],ice);
 poly([[-1.15,-2],[-1.45,-6],[-2.3,-9],[-1.8,-11.5],[.4,-12.3],[2,-11],[2.2,-8],[1,-5],[1.5,-2]],white,ink,.7);
 poly([[-1.1,-11.5],[.2,-17.5],[1.15,-11.5]],'#efae4d','#75542f',.5);
 c.fillStyle='#233f41';c.fillRect(1,-10.6,1,1);c.restore()
}
function paintVista(c,img,s,far,t){
 const z=far?t.high:t.near;
 const x=160+(far?Math.sin((s-2)*1.6)*2.2:-4*Math.sin(s*1.25)),y=250+(far?2.15*Math.sin((s-3.9)*1.4):Math.min(6.1,245*(z-1))*Math.sin((s-1.8)*1.1));
 c.save();c.translate(x,y);c.scale(z,z);c.translate(-160,-250);c.drawImage(img,-6.667,0,333.334,500);
 // A breeze, little chimney puffs and highlights on the water stay attached to the moving picture.
 const [sx,sy]=far?[60,74]:[66,82];
 for(let i=0;i<5;i++){
  const f=(s*.34+i/5)%1;
  c.globalAlpha=.36*Math.sin(f*Math.PI);c.fillStyle='#fff7cf';
  const dx=sx+Math.sin(f*5)*2+12*f,dy=sy-f*33,w=3+4*f;
  c.fillRect(dx,dy,w,w*.72);c.fillRect(dx+2,dy-2,w*.6,3)
 }
 const reflections=far?[[34,209],[10,269],[249,314],[19,333]]:[[34,193],[15,163],[264,290],[24,357]];
 for(const [X,Y] of reflections)for(let i=0;i<5;i++){
  const n=s*3+i*8+X/4;c.globalAlpha=.76*Math.pow(Math.max(0,Math.sin(n)),2);
  c.fillStyle='#fffed9';c.fillRect(X+Math.cos(35*i)*6+Math.sin(n*.5)*2,Y+i*2-4,2+i%3,1)
 }
 c.restore()
}
// A narrow band of moving haze lets only the adjacent parts of two views overlap.
function flyThroughMist(c,p,pass) {
 if(p<=0)return;
 const y=pass===1?-165+825*p:-160+835*p;
 c.save();c.globalCompositeOperation='destination-out';
 const slope=pass===1?.23:-.22;
 const gradient=c.createLinearGradient(160-92*slope,y-92,160+98*slope,y+98);
 for(const [at,alpha] of [[0,1],[.23,.99],[.46,.68],[.60,.22],[.83,.01],[1,0]])gradient.addColorStop(at,'rgba(0,0,0,'+alpha+')');

 c.fillStyle=gradient;c.fillRect(0,0,320,500);
 c.globalCompositeOperation='source-over';
 const fog=c.createLinearGradient(160-112*slope,y-112,160+110*slope,y+110);
 for(const [at,alpha] of [[0,0],[.23,.10],[.47,.50],[.56,.42],[.77,.08],[1,0]])fog.addColorStop(at,'rgba(255,250,214,'+alpha+')');
 c.fillStyle=fog;c.fillRect(0,0,320,500);
 for(let i=0;i<14;i++){
  const fx=-70+(i*109+65*p)%450,fy=y-(fx-160)*slope+35*Math.cos(i*23+p*2.6),r=29+(i%4)*9;
  const g=c.createRadialGradient(fx,fy,0,fx,fy,r);
  g.addColorStop(0,'rgba(255,255,232,.22)');g.addColorStop(1,'rgba(255,247,212,0)');
  c.fillStyle=g;c.fillRect(fx-r,fy-r,r*2,r*2)
 }
 c.restore()
}
function drawFlight(c,layer,s,t,near,high,layerCanvas=layer.canvas) {
 c.clearRect(0,0,320,500);
 if(t.last<1&&(near||high)){
  if(t.first<1&&near&&high){
   if(t.first>0)paintVista(c,high,s,true,t);
   layer.clearRect(0,0,320,500);paintVista(layer,near,s,false,t);
   flyThroughMist(layer,t.first,1);
   c.drawImage(layerCanvas,0,0,320,500)
  }else paintVista(c,high||near,s,!!high,t);
  flyThroughMist(c,t.last,2)
 }
 if(s<3.25&&(near||high)){
  c.save();c.globalAlpha=1-v37Ease((s-1.82)/1.4);
  const sunrise=c.createRadialGradient(100,55,0,100,55,151);
  sunrise.addColorStop(0,'#fff4b744');sunrise.addColorStop(1,'#fff6bf00');
  c.fillStyle=sunrise;c.fillRect(0,0,320,255);c.restore()
 }
 paintEgret(c,s)
}
module.exports={flightCamera,egretAt,drawFlight};
