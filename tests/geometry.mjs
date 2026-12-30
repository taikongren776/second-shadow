import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { Vector3 } from 'three';
import { points, rows, edges, audit, length, makeCamera, frame, orient, projected, target } from '../src/geometry.js';

// An independent transcription for checking the data, also guards against unintended row edits.
const expected = [
  [-4,-3.5,-3.5,-2.8,-2.8,-2,-2,-1.4,-1.4,-0.4,-0.4,0.2,0.2,1,1,1.8,1.8,2.7,2.7,3.5,3.5,4],
  [0.15,0.25,0.25,0.3,0.3,1.1666666667,1.1666666667,1.8166666667,1.8166666667,2.9,...Array(9).fill(0.3),0.25,0.25,0.15],
  [0.15,-0.65,-0.65,...Array(16).fill(-0.95),-0.65,-0.65,0.15],
  [-0.7,-0.7,0.7,0.7,1.7,1.7,0.9,0.9,2.4,2.4,1.2,1.2,2.9,2.9,0.6,0.6,1.8,1.8,1,1,-0.7,-0.7]
];
for (let i=0;i<22;i++) {
  const [x,y,d,z] = expected.map(column=>column[i]);
  assert.deepEqual(rows[i],[x,y,d,z]);
  assert.deepEqual(points[i],[x,y,z]);
  assert.deepEqual(points[i+22],[x,d,-0.7]);
}
assert.ok(audit().valid);
assert.deepEqual(edges.map((e,i)=>length(e)===0?i+1:0).filter(Boolean),[23,25,27,29,31,33,35,37,39,41,43,64]);
const camera = makeCamera();
const width=1440,height=900,scale=99.7, originY=379.2;
frame(camera,width,height,scale,originY);
const fromCamera = p => {
  const q = new Vector3(...p).project(camera);
  assert.ok(q.z > -1 && q.z < 1);
  return [q.x*width/(2*scale), ((q.y-1)*height/2+originY)/scale];
};
const max = {length:0, radial:0, formula:0, xy:0, xz:0};
const distance = (a,b) => Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
const lens = edges.map(e=>length(e));
const base = new Vector3(...target);
let near=Infinity,far=-Infinity;
orient(camera,0);
const start=points.map(fromCamera);
for (let j=0;j<1000;j++) {
  const theta = j*90/999;
  const r = theta*Math.PI/180, c=Math.cos(r), s=Math.sin(r);
  orient(camera,theta);
  max.radial = Math.max(max.radial, Math.abs(base.distanceTo(camera.position)-12));
  assert.ok(distance(camera.position.toArray(),[target[0],target[1]-12*s,target[2]+12*c])<1e-12);
  assert.ok(distance(camera.up.toArray(),[0,c,s])<1e-12);
  const view = points.map(p=>new Vector3(...p).applyMatrix4(camera.matrixWorldInverse).toArray());
  for(let i=0;i<64;i++) max.length=Math.max(max.length,Math.abs(length(edges[i],view)-lens[i]));
  points.forEach((p,i)=>{
    const depth=-view[i][2];
    near=Math.min(near,depth); far=Math.max(far,depth);
    const [x,v]=fromCamera(p);
    const abs=[x+target[0],v+target[1]*c+target[2]*s];
    max.formula=Math.max(max.formula,distance(abs,[p[0],p[1]*c+p[2]*s]),distance(abs,projected(p,theta)));
    const row=rows[i%22];
    if (j===0) max.xy=Math.max(max.xy,distance(abs,[row[0],row[i<22?1:2]]));
    if (j===999) max.xz=Math.max(max.xz,distance(abs,[row[0],i<22?row[3]:-0.7]));
  });
}
orient(camera,0);
assert.deepEqual(points.map(fromCamera),start);
for (const v of Object.values(max)) assert.ok(v<1e-9);
assert.ok(near>camera.near && far<camera.far);
const report={topology:audit(),samples:1000,rigidEdgeChecks:64000,maxError:max,depth:[near,far],clipPlanes:[camera.near,camera.far],exactRoundTrip:true};
console.log(report);
mkdirSync('proof',{recursive:true});
writeFileSync('proof/metrics.json',JSON.stringify(report,null,2)+'\n');
