// Static exhibition surround. Everything here is independent of the sculpture and camera angle.
// All layout dimensions are in CSS pixels. The same film window is used by both renderers.
export function layout(w, h, footerTop) {
  const portrait = w/h < 1 && h > 540;
  const narrow = w <= 820 && h > 540;
  const short = h <= 540;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const room = footerTop - (short ? 13 : narrow ? 24 : Math.min(h*.043,52));
  const originY = short ? room*.465 : narrow ? room*.52+12 : room*.48;
  const scale = Math.min(w*(portrait ? 0.099 : 0.083), (room-originY)/4.15);
  return {w,h,dpr,scale,originY,portrait,short,narrow};
}

export function drawGallery(canvas, {w,h,dpr,scale:s,originY,portrait}) {
  const c = canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  canvas.width = Math.round(w*dpr);
  canvas.height = Math.round(h*dpr);
  c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  function colors(g, stops) {
    for (const [k,v] of stops) g.addColorStop(k,v);
    return g;
  }
  const ramp = (x1,y1,x2,y2,stops)=> colors(c.createLinearGradient(x1,y1,x2,y2),stops);
  const fill = color => { c.fillStyle=color; c.fillRect(0,0,w,h); };
  fill(ramp(0,0,w,h,[[0,'#ece9e1'],[0.34,'#faf8f2'],[0.73,'#f5f2eb'],[1,'#e8e3da']]));
  // Soft daylight along the wall. The broad edges suggest a high gallery window.
  fill(ramp(0,0,w*.64,h*.63,[
    [0,'#aa987b12'],[.12,'#aa987b0d'],[.205,'#fffffe26'],[.315,'#ffffff5a'],
    [.38,'#ffffff4f'],[.465,'#c3b2930d'],[.54,'#b7a78e13'],[.61,'#ffffff28'],
    [.92,'#ffffff04'],[1,'#ab967b0c']
  ]));
  fill(ramp(0,h*.55,0,h,[[0,'#e5ddce00'],[.34,'#dfd5c52b'],[.69,'#fffef968'],[1,'#f8f6f1d9']]));
  const cx=w/2, cy=originY+3.03*s;
  const a=s*(portrait?4.92:5.33), b=a*.121, depth=a*.083;
  function pool(x,y,rx,ry,color,stops=[1,.66,.24,.04,0]) {
    c.save();
    c.translate(x,y);
    c.scale(rx,ry);
    const g = c.createRadialGradient(0,0,0,0,0,1);
    stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),'rgba('+color+','+v+')'));
    c.fillStyle=g;
    c.fillRect(-1,-1,2,2);
    c.restore();
  }
  pool(cx+a*.23,cy+depth*1.37,a*1.66,b*2.08,'106,87,60',[.27,.23,.14,.035,0]);
  pool(cx+a*.05,cy+depth*1.15,a*1.11,b*1.3,'102,87,62',[.56,.51,.48,.43,.16,.016,0]);
  function ellipse(y,rx,ry,color) {
    c.beginPath();
    c.ellipse(cx,y,rx,ry,0,0,Math.PI*2);
    c.fillStyle=color;
    c.fill();
  }
  const horizontal = stops=>ramp(cx-a,0,cx+a,0,stops);
  // Tiny inset foot and bevel catch a narrow reflection at the lower edge.
  ellipse(cy+depth+.047*b,a*.989,b,'#827461');
  ellipse(cy+depth+.033*b,a*.992,b,horizontal([[0,'#ada291'],[.24,'#dbcdb5'],[.68,'#a8967c'],[1,'#766c60']]));
  function side(y,paint) {
    c.beginPath();
    c.ellipse(cx,y,a,b,0,0,Math.PI);
    c.lineTo(cx-a,cy);
    c.ellipse(cx,cy,a,b,0,Math.PI,2*Math.PI);
    c.closePath();
    c.fillStyle=paint;
    c.fill();
  }
  side(cy+depth,horizontal([[0,'#d4ccbd'],[.14,'#e0d9ca'],[.6,'#bcb1a0'],[1,'#9b907e']]));
  side(cy+depth-1.2,horizontal([
    [0,'#e9e4d8'],[.04,'#f8f5ed'],[.16,'#f1ece3'],[.32,'#e8e2d7'],[.53,'#d9d2c6'],
    [.73,'#c9c1b4'],[.92,'#bfb6a7'],[1,'#d0c9bb']
  ]));
  ellipse(cy+1.7,a,b,horizontal([[0,'#fffef9'],[.26,'#fffef8'],[.76,'#eee9de'],[1,'#e9e2d5']]));
  ellipse(cy,a,b,ramp(cx-a,cy-b,cx+a,cy+b,[[0,'#fdfbf5'],[.25,'#fffcf6'],[.73,'#f1ede4'],[1,'#e1dbce']]));
  // A single diffuse pool of occlusion. It has no lines and conveys no second image.
  c.save();
  c.clip();
  pool(cx+.19*s,cy-.01*s,a*.97,b*.83,'100,79,55',[.155,.148,.093,.027,0]);
  pool(cx+.13*s,cy+.025*s,a*.80,b*.365,'75,59,38',[.18,.169,.109,.025,0]);
  pool(cx-.15*s,cy+.025*s,a*.68,b*.16,'77,55,37',[.10,.085,.043,.018,0]);
  c.restore();

  // Seeded plaster grain. Only regenerated on resize, so it never shimmers during orbit.
  const img=c.getImageData(0,0,canvas.width,canvas.height), data=img.data;
  let seed=0x2e815;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let y=0,i=0;y<img.height;y++){
    const v=(y/dpr-cy);
    for(let x=0;x<img.width;x++,i+=4){
      let noise = (random()+random()-1)*3.4;
      if(v>=-b && v<=depth+b) {
        const u=(x/dpr-cx)/a;
        const edge=b*Math.sqrt(Math.max(0,1-u*u));
        if(Math.abs(u)<1 && v>=-edge && v<=edge+depth) {
          noise *= v>edge ? 3.05 : 1.6;
          if(random()<.014) noise -= random()*22;
        }
      }
      data[i]+=noise; data[i+1]+=noise; data[i+2]+=noise;
    }
  }
  c.putImageData(img,0,0);
}
