import { OrthographicCamera, Vector3 } from 'three';

// [x, upper y, lower y, upper z]. A repeated x is intentional, even if both D's coincide.
export const rows = Object.freeze([
  [-4,   0.15,          0.15, -0.7],
  [-3.5, 0.25,         -0.65, -0.7],
  [-3.5, 0.25,         -0.65,  0.7],
  [-2.8, 0.3,          -0.95,  0.7],
  [-2.8, 0.3,          -0.95,  1.7],
  [-2,   1.1666666667, -0.95,  1.7],
  [-2,   1.1666666667, -0.95,  0.9],
  [-1.4, 1.8166666667, -0.95,  0.9],
  [-1.4, 1.8166666667, -0.95,  2.4],
  [-0.4, 2.9,          -0.95,  2.4],
  [-0.4, 0.3,          -0.95,  1.2],
  [ 0.2, 0.3,          -0.95,  1.2],
  [ 0.2, 0.3,          -0.95,  2.9],
  [ 1,   0.3,          -0.95,  2.9],
  [ 1,   0.3,          -0.95,  0.6],
  [ 1.8, 0.3,          -0.95,  0.6],
  [ 1.8, 0.3,          -0.95,  1.8],
  [ 2.7, 0.3,          -0.95,  1.8],
  [ 2.7, 0.3,          -0.95,  1],
  [ 3.5, 0.25,         -0.65,  1],
  [ 3.5, 0.25,         -0.65, -0.7],
  [ 4,   0.15,          0.15, -0.7]
].map(Object.freeze));
export const Z0 = -0.7;
export const points = Object.freeze([
  ...rows.map(([x, y, , z]) => [x, y, z]),
  ...rows.map(([x, , y]) => [x, y, Z0])
].map(Object.freeze));

const n = rows.length;
const chain = (offset, kind) => Array.from({length:n-1}, (_,i) => [i+offset,i+offset+1,kind]);
export const edges = Object.freeze([
  ...chain(0,'U'), ...chain(n,'D'),
  ...rows.map((_,i) => [i,i+n,'rib'])
].map(Object.freeze));

export function length([a,b], vertices=points) {
  const [x,y,z] = vertices[a], [u,v,w] = vertices[b];
  return Math.hypot(x-u, y-v, z-w);
}
export function audit() {
  const longitudinal = edges.filter(e => e[2] !== 'rib').length;
  const ribs = edges.length - longitudinal;
  const zeros = edges.filter(e => length(e) === 0).length;
  const incidence = edges.every(([a,b,kind],i) => {
    if (i < 21) return kind === 'U' && a === i && b === i+1;
    if (i < 42) return kind === 'D' && a === i+1 && b === i+2;
    return kind === 'rib' && a === i-42 && b === a+22;
  });
  const valid = rows.length === 22 && points.length === 44 && points.flat().every(Number.isFinite)
    && incidence && ribs === 22 && longitudinal === 42 && zeros === 12;
  return {vertices:points.length, edges:edges.length, longitudinal, ribs, zeros, valid};
}
export const DEG = Math.PI/180;
export const target = Object.freeze([0,0.975,1.1]);
export const radius = 12;
export function sincos(theta) {
  if (theta === 0) return [0,1];
  if (theta === 90) return [1,0];
  return [Math.sin(theta*DEG), Math.cos(theta*DEG)];
}
export function projected([x,y,z], theta) {
  const [s,c] = sincos(theta);
  return [x, y*c+z*s];
}
export function makeCamera(){
  return new OrthographicCamera(-1,1,1,-1,0.1,40);
}
const center = new Vector3(...target);
// Azimuth is zero throughout the entire calibrated arc. Free orbit uses the same camera.
export function orient(camera, theta, azimuth=0) {
  const [s,c] = sincos(theta), [u,v] = sincos(azimuth);
  camera.position.set(u,-s*v,c*v).multiplyScalar(radius).add(center);
  camera.up.set(0,c,s);
  camera.lookAt(center);
  camera.updateMatrixWorld(true);
}
export function frame(camera, width, height, scale, originY) {
  camera.left = -width/2/scale;
  camera.right = -camera.left;
  camera.top = originY/scale;
  camera.bottom = (originY-height)/scale;
  camera.updateProjectionMatrix();
}
