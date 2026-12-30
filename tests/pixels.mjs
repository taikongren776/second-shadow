import assert from 'node:assert/strict';
import { points, edges } from '../src/geometry.js';
import { gauge } from '../src/sculpture.js';

// Check output PNG pixels, not a round-trip through the renderer's projection routine.
// This fixture uses 1440 x 900 @ 1x. The footer starts 74+49.5px above the bottom.
export async function checkPixels(page, png, theta){
  const summary=await page.evaluate(async ({base64,points,edges,theta,gauge})=>{
    const png=Uint8Array.from(atob(base64),x=>x.charCodeAt(0));
    const bitmap=await createImageBitmap(new Blob([png],{type:'image/png'}));
    const W=bitmap.width, H=bitmap.height;
    const buf=document.createElement('canvas');
    buf.width=W;buf.height=H;
    const ctx=buf.getContext('2d');
    ctx.drawImage(bitmap,0,0);
    const rgba=ctx.getImageData(0,0,W,H).data;
    const angle=theta*Math.PI/180;
    const bottom=900-49.5-74-38.7, origin=bottom*.48, scale=(bottom-origin)/4.15;
    const expected=points.map(([x,y,z])=>[720+scale*x,origin-scale*((y-.975)*Math.cos(angle)+(z-1.1)*Math.sin(angle))]);
    const ink=(x,y)=>rgba[4*(y*W+x)+1]<205;
    const margin=new Float32Array(W*H).fill(Infinity);
    let maxCenter=0, probes=0;
    for(const [i,j,kind] of edges){
      const [x,y]=expected[i], [u,v]=expected[j], dx=u-x,dy=v-y;
      const r=scale*(kind==='rib'?gauge.rib:gauge.wire);
      const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)));
      for(let l=0;l<=n;l++){
        const px=x+l*dx/n, py=y+l*dy/n;
        let best=Infinity;
        for(let a=Math.floor(px)-1;a<=Math.floor(px)+1;a++){
          for(let b=Math.floor(py)-1;b<=Math.floor(py)+1;b++){
            if(ink(a,b))best=Math.min(best,Math.hypot(a+.5-px,b+.5-py));
          }
        }
        maxCenter=Math.max(maxCenter,best);
        probes++;
      }
      for(let b=Math.floor(Math.min(y,v)-r-2);b<=Math.max(y,v)+r+2;b++) {
        for(let a=Math.floor(Math.min(x,u)-r-2);a<=Math.max(x,u)+r+2;a++) {
          const px=a+.5-x, py=b+.5-y;
          const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
          const d=Math.hypot(px-dx*t,py-dy*t)-r;
          margin[b*W+a]=Math.min(margin[b*W+a],d);
        }
      }
    }
    let missing=0, extra=0, outside=0, inside=0;
    const ymin=Math.floor(Math.min(...expected.map(v=>v[1])))-8;
    const ymax=Math.ceil(Math.max(...expected.map(v=>v[1])))+8;
    for(let b=ymin;b<=ymax;b++)for(let a=330;a<=1110;a++) {
      const m=margin[b*W+a];
      if(ink(a,b)){
        outside=Math.max(outside,m);
        if(m>1)extra++;
      }else{
        inside=Math.max(inside,-m);
        if(m< -1)missing++;
      }
    }
    return {theta,probes,maxCenter,missing,extra,outside,inside};
  },{base64:png.toString('base64'),points,edges,theta,gauge});
  console.log(summary);
  assert.ok(summary.maxCenter<=1,'centerline pixel');
  assert.equal(summary.missing+summary.extra,0,'outline tolerance exceeded');
  return summary;
}
