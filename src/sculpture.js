import {
  Color, CylinderGeometry, DirectionalLight, HemisphereLight,
  InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Scene,
  SphereGeometry, Vector3, WebGLRenderer, SRGBColorSpace
} from 'three';
import { points, edges, length } from './geometry.js';

export const gauge = Object.freeze({wire:0.027, rib:0.013});
export const segments = Object.freeze(edges.filter(e=>length(e)>0));

// Build once. All instance transforms stay fixed in world coordinates.
function sculpture() {
  const scene = new Scene();
  const wire = new MeshStandardMaterial({color:0x24221f,metalness:.42,roughness:.48});
  const bronze = new MeshStandardMaterial({color:0xc69766,metalness:.45,roughness:.39});
  const up = new Vector3(0,1,0);
  const vertices=points.map(v=>new Vector3(...v));
  const unitRod = new CylinderGeometry(1,1,1,24,1,false);
  function rods(rib,material,r) {
    const parts = segments.filter(e=>(e[2]==='rib')===rib);
    const mesh = new InstancedMesh(unitRod,material,parts.length);
    mesh.name = rib ? 'U-D' : 'U + D';
    parts.forEach(([a,b],i)=>{
      const mid = vertices[a].clone().lerp(vertices[b],.5);
      const diff = vertices[b].clone().sub(vertices[a]);
      const size = new Vector3(r,diff.length(),r);
      const rot = new Quaternion().setFromUnitVectors(up,diff.normalize());
      mesh.setMatrixAt(i,new Matrix4().compose(mid,rot,size));
    });
    scene.add(mesh);
  }
  rods(false,wire,gauge.wire);
  rods(true,bronze,gauge.rib);
  // Round wire joints, including endpoints that coincide in space.
  const joins = new InstancedMesh(new SphereGeometry(gauge.wire,24,14),wire,points.length);
  vertices.forEach((v,i)=>joins.setMatrixAt(i,new Matrix4().makeTranslation(v)));
  scene.add(joins);
  scene.add(new HemisphereLight(0xfff8e9,0xede5d9,1.78));
  const lamp=(x,y,z,tone,power)=>{
    const light=new DirectionalLight(new Color(tone),power);
    light.position.set(x,y,z);
    scene.add(light);
  };
  lamp(-5,7,4,0xfff1dc,2.25);
  lamp(4,-3,6,0xfffaf5,1.30);
  lamp(2,1,-4,0xfff5e8,1.75);
  lamp(-4,-6,-1,0xfff6e8,1.25);
  return scene;
}

export function makeGL(canvas) {
  const context = canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power',premultipliedAlpha:true});
  if (!context) return null;
  const renderer = new WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setClearColor(0,0);
  renderer.outputColorSpace=SRGBColorSpace;
  const scene=sculpture();
  return {
    name:'webgl',
    resize({w,h,dpr}){
      renderer.setPixelRatio(dpr);
      renderer.setSize(w,h,false);
    },
    draw(camera){renderer.render(scene,camera);},
    dispose(){
      const resources = new Set();
      for(const m of scene.children) if(m.isMesh) {
        resources.add(m.geometry);resources.add(m.material);m.dispose();
      }
      resources.forEach(m=>m.dispose());
      renderer.dispose();
    }
  };
}

// Orthographic software rasterizer. Each projected capsule has interpolated depth.
// Work along the longer axis only, with a narrow band of pixels around the centerline.
export function makeCanvas(canvas) {
  const ctx=canvas.getContext('2d');
  let depth, image, stride, ox, oy, unit, w, h, minY, maxY;
  const world=points.map(p=>new Vector3(...p));
  const palette = (samples)=>Array.from({length:128},(_,i)=>{
    const u=i/127*(samples.length-1), k=Math.min(samples.length-2,Math.floor(u));
    return samples[k].map((v,j)=>Math.round(v+(samples[k+1][j]-v)*(u-k)));
  });
  const bronze=palette([[127,78,41],[181,130,83],[229,186,130],[185,133,83],[150,101,60]]);
  const black=palette([[19,18,17],[35,34,32],[58,56,53],[29,28,26],[16,15,14]]);
  function stroke(a,b,k) {
    const r=unit*(k==='rib'?gauge.rib:gauge.wire);
    const lut=k==='rib'?bronze:black;
    const dx=b.x-a.x, dy=b.y-a.y, dz=b.z-a.z;
    const horizontal=Math.abs(dx)>Math.abs(dy);
    const first=horizontal?a.x:a.y, last=horizontal?b.x:b.y;
    const i0=Math.max(0,Math.floor(Math.min(first,last)-r-1));
    const i1=Math.min((horizontal?stride:image.height)-1,Math.ceil(Math.max(first,last)+r+1));
    const len2=dx*dx+dy*dy, f2=Math.max(1e-18,len2);
    const normal=Math.sign(dx-dy || 1);
    for(let i=i0;i<=i1;i++) {
      const t=last===first?0:Math.min(1,Math.max(0,(i+.5-first)/(last-first)));
      const mid=horizontal?a.y+t*dy:a.x+t*dx;
      const j0=Math.max(0,Math.floor(mid-1.42*(r+1)));
      const j1=Math.min((horizontal?image.height:stride)-1,Math.ceil(mid+1.42*(r+1)));
      for(let j=j0;j<=j1;j++) {
        const x=horizontal?i:j, y=horizontal?j:i;
        const px=x+.5-a.x, py=y+.5-a.y;
        const u=len2<1e-18?(dz>0?1:0):Math.min(1,Math.max(0,(px*dx+py*dy)/f2));
        const d=Math.sqrt((px-dx*u)**2+(py-dy*u)**2);
        const coverage=Math.min(1,r+.5-d,2*r);
        if(coverage<=0) continue;
        const z=a.z+u*dz+Math.sqrt(Math.max(0,r*r-d*d));
        const id=y*stride+x;
        const pos=4*id, rgba=image.data;
        const tint=lut[Math.max(0,Math.min(127,Math.round(63.5*(1+normal*(dx*py-dy*px)/(Math.sqrt(f2)*r)))))];
        const front=z>=depth[id];
        const old=rgba[pos+3]/255;
        if(!front && old===1) continue;
        const alpha=Math.max(coverage,old);
        const weight=(front?coverage:alpha-old)/alpha;
        for(let c=0;c<3;c++) rgba[pos+c]+=weight*(tint[c]-rgba[pos+c]);
        rgba[pos+3]=255*alpha;
        if(front) depth[id]=z;
      }
    }
  }
  return {
    name:'canvas',
    resize({w:width,h:height,dpr,scale,originY}){
      w=canvas.width=Math.round(width*dpr);
      h=canvas.height=Math.round(height*dpr);
      unit=scale*dpr;
      ox=Math.max(0,Math.floor(w/2-unit*4.8));
      oy=Math.max(0,Math.floor(originY*dpr-unit*4.8));
      stride=w-2*ox;
      const rows=Math.min(h-oy,Math.ceil(originY*dpr+unit*4.8)-oy);
      image=ctx.createImageData(stride,rows);
      depth=new Float32Array(stride*rows);
      minY=0;maxY=0;
    },
    draw(camera){
      const p=world.map(v=>{
        const q=v.clone().project(camera);
        return {x:(q.x+1)*w/2-ox,y:(1-q.y)*h/2-oy,z:-q.z*(camera.far-camera.near)*unit/2};
      });
      const lo=Math.max(0,Math.floor(Math.min(...p.map(v=>v.y))-unit*gauge.wire-2));
      const hi=Math.min(image.height,Math.ceil(Math.max(...p.map(v=>v.y))+unit*gauge.wire+2));
      image.data.fill(0,4*stride*lo,4*stride*hi);
      depth.fill(-Infinity,stride*lo,stride*hi);
      for(const [a,b,k] of segments) stroke(p[a],p[b],k);
      ctx.clearRect(ox,oy+minY,stride,maxY-minY);
      ctx.putImageData(image,ox,oy,0,lo,stride,hi-lo);
      minY=lo;maxY=hi;
    },
    dispose(){}
  };
}
