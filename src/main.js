import { makeCamera, orient, frame, audit } from './geometry.js';
import { makeGL, makeCanvas } from './sculpture.js';
import { layout, drawGallery } from './gallery.js';

const $=id=>document.getElementById(id);
const root=$('exhibit'), stage=$('stage'), slider=$('angle');
const camera=makeCamera(), topology=audit();
const pref=new URLSearchParams(location.search);
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(x,a=0,b=90)=>Math.min(b,Math.max(a,x));
const wrap=x=>((x+180)%360+360)%360-180;
const tidy=n=>+n.toFixed(1);
const timeline=ms=>45*(1-Math.cos(Math.PI*clamp((ms-2000)/5000,0,1)));
const fromAngle=angle=>angle===0?0:2000+5000*Math.acos(1-angle/45)/Math.PI;
let time=0, theta=0, yaw=0, saved=0, free=false, playing=false, request=0, clock=0;
let config, display, drag, lastFrame=0, slow=0;
const presets=[...document.querySelectorAll('[data-angle]')];

function startRenderer(){
  const selected=pref.get('renderer');
  const low=navigator.hardwareConcurrency<=2 || navigator.deviceMemory<=2;
  if(selected!=='canvas' && (!low || selected==='webgl')){
    try{ display=makeGL($('wire')); }catch(e){ console.warn('WebGL2',e.message); }
  }
  if(!display) fallback();
  else $('wire').addEventListener('webglcontextlost',e=>{e.preventDefault();fallback();},{once:true});
}
function fallback(){
  display?.dispose();
  const fresh=$('wire').cloneNode(false);
  $('wire').replaceWith(fresh);
  display=makeCanvas(fresh);
  if(config){display.resize(config);paint();}
}
function resize(){
  const w=root.clientWidth,h=root.clientHeight;
  if(!w||!h)return;
  config=layout(w,h,document.querySelector('footer').getBoundingClientRect().top);
  const {scale,originY}=config;
  root.style.setProperty('--center',originY+'px');
  root.style.setProperty('--topread',Math.max(Math.min(h*.205,139),originY-2.88*scale)+'px');
  drawGallery($('gallery'),config);
  frame(camera,w,h,scale,originY);
  display.resize(config);
  paint();
}
function tickPoint(deg){
  const max=Math.asin(113/176), a=(1-deg/45)*max;
  return [94-176*Math.cos(max)+176*Math.cos(a),125+176*Math.sin(a),a*180/Math.PI];
}
for(let deg=0;deg<=90;deg+=3){
  const [x,y,a]=tickPoint(deg), big=deg%15===0;
  const mark=document.createElementNS('http://www.w3.org/2000/svg','path');
  mark.setAttribute('d','M0 0h'+(big?12:6));
  mark.setAttribute('stroke','currentColor');
  mark.setAttribute('opacity',big?'.88':'.50');
  mark.setAttribute('transform','translate('+x+' '+y+') rotate('+a+')');
  $('ticks').append(mark);
}
function annotate(){
  if($('label').hidden) return;
  $('formula').innerHTML=free?'u = x cosφ + (y sinθ − z cosθ) sinφ<br>v = y cosθ + z sinθ':'(x, y cosθ + z sinθ)';
  $('basis').textContent='略去整体平移　θ = '+tidy(theta)+'°'+(free?'　φ = '+tidy(yaw)+'°':'');
  $('check').textContent=topology.valid?'✓　拓扑校验通过':'拓扑校验异常';
  $('counts').textContent=topology.vertices+' 顶点　·　'+topology.edges+' 条定义边';
  $('breakdown').textContent=topology.longitudinal+' 条纵向边　+　'+topology.ribs+' 条连接肋';
  $('zeros').textContent='含 '+topology.zeros+' 条零长度边，保留定义。';
  $('backend').textContent=(display.name==='webgl'?'Three.js · WebGL 2':'Canvas 2D')+'　/　DPR '+config.dpr;
}
function toggleNotes(visible=$('label').hidden){
  $('label').hidden=!visible;
  $('notes').setAttribute('aria-checked',visible);
  annotate();
}
function controls(){
  const deg=free?saved:theta;
  const done=!free && time>=9000;
  root.classList.toggle('free',free);
  root.classList.toggle('done',done);
  $('hint').hidden=done;
  $('again').hidden=!done;
  $('hint').lastElementChild.textContent=free?'任意方向拖动':'上下拖动旋转';
  $('free').setAttribute('aria-pressed',free);
  $('free').lastElementChild.textContent=free?'返回校准':'自由观察';
  $('play').dataset.state=playing?'pause':'play';
  $('play').setAttribute('aria-label',playing?'暂停':time>=10000?'再转一次':'播放');
  $('degrees').textContent=(playing||free?Math.round(theta):tidy(theta))+'°';
  $('view').textContent=free?'自由观察':theta===0?'帆船':theta===90?'城市':'线雕';
  const [x,y,a]=tickPoint(deg);
  $('needle').setAttribute('transform','translate('+x+' '+y+') rotate('+a+')');
  slider.value=tidy(deg);
  slider.setAttribute('aria-valuetext',tidy(deg)+'°');
  $('track').style.setProperty('--pos',deg/90*100+'%');
  presets.forEach(b=>b.setAttribute('aria-pressed',!free && Number(b.dataset.angle)===theta));
  root.dataset.renderer=display.name;
  root.dataset.theta=String(theta);
  root.dataset.yaw=String(yaw);
  root.dataset.playing=String(playing);
  root.dataset.time=String(time);
  annotate();
}
function paint(){
  orient(camera,theta,yaw);
  display.draw(camera);
  controls();
}
function stop(){
  if(!playing)return;
  cancelAnimationFrame(request);
  request=0;
  playing=false;
  lastFrame=0;
  controls();
}
function seek(angle){
  stop();
  free=false;
  yaw=0;
  theta=clamp(angle);
  time=fromAngle(theta);
  paint();
}
function setFree(){
  stop();
  if (free) {theta=saved;yaw=0;}
  else saved=theta;
  free=!free;
  paint();
}
function loop(now){
  if(!playing || document.hidden)return;
  time=Math.min(10000,Math.max(time,now-clock));
  const next=timeline(time);
  if(next!==theta) {
    theta=next;
    paint();
    if(display.name==='webgl' && pref.get('renderer')!=='webgl'){
      if(lastFrame && now-lastFrame>83) slow++; else slow=Math.max(0,slow-1);
      if(slow>=16) fallback();
    }
    lastFrame=now;
  } else if(root.classList.contains('done') !== (time>=9000)) controls();
  if(time>=10000)stop();
  else request=requestAnimationFrame(loop);
}
function resume(){
  playing=true;
  clock=performance.now()-time;
  controls();
  if(!document.hidden) request=requestAnimationFrame(loop);
}
function replay(){
  seek(0);
  resume();
}
function togglePlay(){
  if(playing)return stop();
  if(free)setFree();
  if(time>=10000 || (theta===90 && time===7000))return replay();
  resume();
}
function suspend(){
  if(!playing)return;
  cancelAnimationFrame(request);
  request=0;
  lastFrame=0;
}
function visibility(){
  suspend();
  if(playing && !document.hidden)resume();
}
function dragSurface(el,isDial){
  // Keep a quick vertical swipe from starting a browser fling that consumes the next tap.
  el.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault();},{passive:false});
  el.addEventListener('pointerdown',e=>{
    if(drag || e.button!==0 || !e.isPrimary)return;
    stop();
    el.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,id:e.pointerId,theta,yaw};
    if(isDial) move(e);
  });
  function move(e){
    if(!drag || drag.id!==e.pointerId)return;
    if(isDial){
      const b=el.getBoundingClientRect();
      seek(tidy(clamp((.5-(e.clientY-b.top)/b.height)*250/226*90+45)));
      return;
    }
    const dx=e.clientX-drag.x,dy=drag.y-e.clientY;
    const speed=90/Math.min(config.h*.38,config.w*.64,360);
    if(free){
      theta=wrap(drag.theta+dy*speed);
      yaw=wrap(drag.yaw-dx*speed);
      paint();
    } else seek(tidy(clamp(drag.theta+dy*speed)));
  }
  el.addEventListener('pointermove',move);
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    el.addEventListener(event,e=>{if(e.pointerId===drag?.id) drag=null;});
  }
}
async function full(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await root.requestFullscreen();
  }catch{ $('full').hidden=true; }
}
$('full').hidden=!document.fullscreenEnabled;
document.addEventListener('fullscreenchange',()=>{
  const on=!!document.fullscreenElement;
  $('full').setAttribute('aria-pressed',on);
  $('full').setAttribute('aria-label',on?'退出全屏':'全屏');
  $('full').title=(on?'退出全屏':'全屏')+' (F)';
});
$('full').onclick=full;
$('play').onclick=togglePlay;
$('again').onclick=replay;
$('free').onclick=setFree;
$('reset').onclick=()=>seek(0);
$('notes').onclick=()=>toggleNotes();
$('close').onclick=()=>{toggleNotes(false);$('notes').focus();};
presets.forEach(b=>b.onclick=()=>seek(Number(b.dataset.angle)));
slider.addEventListener('pointerdown',stop);
slider.oninput=()=>seek(Number(slider.value));
dragSurface(stage,false);
dragSurface($('dial'),true);
document.addEventListener('visibilitychange',visibility);
document.addEventListener('freeze',suspend);
document.addEventListener('resume',visibility);
window.addEventListener('pagehide',suspend);
window.addEventListener('pageshow',e=>{if(e.persisted)visibility();});
reduce.addEventListener('change',e=>{if(e.matches)stop();});
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  const k=e.key.toLowerCase();
  if(k==='escape'){
    if(!$('label').hidden)toggleNotes(false);
    else if(free)setFree();
    return;
  }
  if(k===' ' && e.target.closest('button'))return;
  if(k.startsWith('arrow')){
    const d=(k==='arrowup'||k==='arrowright'?1:-1)*(e.shiftKey?5:1);
    if (free && e.target!==slider){
      if(k==='arrowleft'||k==='arrowright')yaw=wrap(yaw+d);
      else theta=wrap(theta+d);
      paint();
    } else seek(tidy((free?saved:theta)+d));
  } else if(k==='home'||k==='1'||k==='r')seek(0);
  else if(k==='2')seek(45);
  else if(k==='end'||k==='3')seek(90);
  else if(k===' '||k==='k')togglePlay();
  else if(k==='v')setFree();
  else if(k==='g')toggleNotes();
  else if(k==='f')full();
  else return;
  e.preventDefault();
});

startRenderer();
resize();
let resizing=0;
window.addEventListener('resize',()=>{
  cancelAnimationFrame(resizing);
  resizing=requestAnimationFrame(resize);
});
if(!reduce.matches)resume();
