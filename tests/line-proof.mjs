import { mkdirSync, writeFileSync } from 'node:fs';
import { points, edges, projected, audit, length } from '../src/geometry.js';
import assert from 'node:assert/strict';
console.log(audit());
assert.ok(audit().valid);
mkdirSync('proof',{recursive:true});
const panels = [0,45,90].map((t,i) => {
  const p = points.map(v => projected(v,t));
  const at = j => p[j].map(n => +n.toFixed(9)).join(',');
  const lines = edges.map((e,id) => {
    const [a,b,k]=e;
    return length(e) ? '<line data-id="'+id+'" x1="'+p[a][0]+'" y1="'+p[a][1]+'" x2="'+p[b][0]+'" y2="'+p[b][1]+'" stroke="'+(k==='rib'?'#939393':'#111')+'" stroke-width="'+(k==='rib'?0.022:0.041)+'"/>' : '';
  }).reverse().join('\n');
  writeFileSync('proof/'+t+'.csv','id,x,up\n'+p.map((_,j)=>(j<22?'U':'D')+(j%22+1)+','+at(j)).join('\n')+'\n');
  return '<g transform="translate('+(230+460*i)+' 225)"><g transform="scale(49 -49)">'+lines+'</g><text y="111" text-anchor="middle" font-size="18">'+t+'°</text></g>';
});
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1380" height="360"><rect width="100%" height="100%" fill="white"/>'+panels.join('')+'</svg>';
writeFileSync('proof/segments.svg',svg);
