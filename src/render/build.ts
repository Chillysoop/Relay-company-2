import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Every character is one mesh: rigid parts, each bound to a bone, with color/glow/metal/roughness stored per vertex. */
export interface Look { c: string | THREE.Color; glow?: number; metal?: number; rough?: number }
export const M = (c: string, metal = 0.55, rough = 0.42, glow = 0): Look => ({ c, metal, rough, glow });
export const G = (c: string, glow = 2.6): Look => ({ c, glow, metal: 0, rough: 0.6 });
type V3 = [number, number, number];
export class Parts {
  geos: THREE.BufferGeometry[] = []; byBone: THREE.BufferGeometry[][] = []; post: THREE.Matrix4 | null = null;
  /** Parts added after this are authored pointing +Z and turned to point down the forearm, as a gun is held. */
  gun(y: number) { this.post = new THREE.Matrix4().makeTranslation(0, y, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -y, 0)); return this; } free() { this.post = null; return this; }
  add(bone: number, g: THREE.BufferGeometry, look: Look, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1) {
    let q = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
    const sc = typeof s === 'number' ? [s, s, s] : s; q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(sc[0], sc[1], sc[2]))); if (this.post) q.applyMatrix4(this.post);
    if (sc[0] * sc[1] * sc[2] < 0) { const a = q.attributes.position.array, n = q.attributes.normal.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { [a[i + k], a[i + 6 + k]] = [a[i + 6 + k], a[i + k]]; [n[i + k], n[i + 6 + k]] = [n[i + 6 + k], n[i + k]]; } }
    const n = q.attributes.position.count, c = new THREE.Color(look.c), col = new Float32Array(n * 3), mat = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); mat.set([look.glow ?? 0, look.metal ?? 0.5, look.rough ?? 0.5], i * 3); si[i * 4] = bone; sw[i * 4] = 1; }
    q.setAttribute('color', new THREE.BufferAttribute(col, 3)); q.setAttribute('aMat', new THREE.BufferAttribute(mat, 3)); q.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); q.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); this.geos.push(q); (this.byBone[bone] ??= []).push(q); return this;
  }
  /** Same part on both sides. */
  pair(l: number, r: number, g: THREE.BufferGeometry, look: Look, p: V3 = [0, 0, 0], ro: V3 = [0, 0, 0], s: V3 | number = 1) { this.add(l, g, look, p, ro, s); return this.add(r, g, look, [-p[0], p[1], p[2]], [ro[0], -ro[1], -ro[2]], s); }
  merge() { return mergeGeometries(this.geos, false)!; }
  bones() { return this.byBone.map(l => l && l.length ? mergeGeometries(l, false)! : null); }
}
const flat = (g: THREE.BufferGeometry) => { const q = g.index ? g.toNonIndexed() : g; q.computeVertexNormals(); return q; };
export const box = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
/** Tapered armor plate: bottom w0 x d0, top w1 x d1. */
export const plate = (w0: number, d0: number, w1: number, d1: number, h: number) => { const g = new THREE.BoxGeometry(1, h, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) > 0; p.setX(i, p.getX(i) * (t ? w1 : w0)); p.setZ(i, p.getZ(i) * (t ? d1 : d0)); } return flat(g); };
export const cyl = (a: number, b: number, h: number, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
export const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 4, 10);
export const ball = (r: number, d = 14) => new THREE.SphereGeometry(r, d, Math.max(6, d * 0.7 | 0));
export const dome = (r: number, a = Math.PI / 2, d = 16) => new THREE.SphereGeometry(r, d, 8, 0, 6.2832, 0, a);
export const tor = (R: number, r: number, a = 6.2832, n = 20) => new THREE.TorusGeometry(R, r, 6, n, a);
export const spike = (r: number, h: number, n = 5) => flat(new THREE.ConeGeometry(r, h, n));
export const gem = (r: number, s = 1) => { const g = new THREE.OctahedronGeometry(r); g.scale(1, s, 1); return flat(g); };
export const rockG = (r: number, seed = 1) => { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.22 * Math.sin(x * 7.1 / r + seed) * Math.cos(z * 6.3 / r + seed * 2) + 0.12 * Math.sin(y * 9 / r + seed * 3); p.setXYZ(i, x * n, y * n, z * n); } return flat(g); };

export interface UnitUniforms { uFlash: { value: number }; uTint: { value: THREE.Color }; uTintA: { value: number }; uDis: { value: number }; uRim: { value: THREE.Color }; uRimA: { value: number }; uGlow: { value: number }; uTime: { value: number }; uSeam: { value: number } }
export function unitMaterial(rim = '#7fd8ff', rimA = 0.55, seam = 1): THREE.MeshStandardMaterial & { u: UnitUniforms } {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, envMapIntensity: 1.55 }) as THREE.MeshStandardMaterial & { u: UnitUniforms };
  m.u = { uFlash: { value: 0 }, uTint: { value: new THREE.Color('#8fe6ff') }, uTintA: { value: 0 }, uDis: { value: 0 }, uRim: { value: new THREE.Color(rim) }, uRimA: { value: rimA }, uGlow: { value: 1 }, uTime: { value: 0 }, uSeam: { value: seam } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat;varying vec3 vMat;varying vec3 vObj;varying vec3 vObjN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat=aMat;vObj=position;vObjN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vMat;varying vec3 vObj;varying vec3 vObjN;uniform float uFlash,uTintA,uDis,uRimA,uGlow,uTime,uSeam;uniform vec3 uTint,uRim;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float dn=vn(vObj*9.)*.6+vn(vObj*31.)*.4;float edgeD=0.;
if(uDis>0.){float q=vn(vObj*7.+vec3(0.,uTime*.4,0.))+.15*vn(vObj*24.);edgeD=q-uDis*1.2;if(edgeD<0.)discard;}
if(vMat.x<.05){diffuseColor.rgb*=.78+.42*dn;vec3 g=abs(fract(vObj*vec3(3.3,4.1,3.3)+.5)-.5);float sm=min(g.y,abs(vObjN.x)>.5?g.z:g.x);diffuseColor.rgb*=mix(1.,smoothstep(0.,.035,sm)*.45+.55,uSeam);}
diffuseColor.rgb=mix(diffuseColor.rgb,uTint,uTintA*.6);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMat.z+(dn-.5)*.35,.08,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y;')
      .replace('#include <emissivemap_fragment>', `vec3 vd=normalize(vViewPosition);float fr=pow(1.-clamp(dot(normal,vd),0.,1.),2.6);
totalEmissiveRadiance+=vColor.rgb*vMat.x*uGlow;totalEmissiveRadiance+=uRim*fr*uRimA;totalEmissiveRadiance+=uTint*uTintA*(.25+fr*1.3);totalEmissiveRadiance+=vec3(1.,.95,.9)*uFlash*(.22+fr*1.3);
if(uDis>0.)totalEmissiveRadiance+=uRim*smoothstep(.12,0.,edgeD)*6.;`);
  };
  m.customProgramCacheKey = () => 'unit'; return m;
}
