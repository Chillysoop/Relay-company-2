import * as THREE from 'three';
import { CLASSES, HEROES } from '../data/heroes';
import { PLANETS } from '../data/planets';
import { art, PH, PW, type RoomDef } from '../data/ship';
import { NOISE } from './fx';
import { Actor, heroTemplate } from './rigs';
import type { Stage } from './stage';

/** Painting space to screen. Near 16:9 it fills exactly; otherwise it keeps the whole painting, or fills a phone and crops the sides. */
export interface Fit { ox: number; oy: number; sx: number; sy: number; k: number; port: boolean }
export function fit(w: number, h: number, focus = PW / 2): Fit {
  const r = w / h / (PW / PH), port = w / h < 0.86; let sx: number, sy: number, ox = 0, oy = 0;
  if (port) { sx = sy = h / PH; ox = Math.min(0, Math.max(w - PW * sx, w / 2 - focus * sx)); }
  else if (r > 1.15) { sy = h / PH; sx = sy * 1.15; ox = (w - PW * sx) / 2; }
  else if (r < 0.87) { sx = w / PW; sy = sx / 0.87; oy = (h - PH * sy) / 2; }
  else { sx = w / PW; sy = h / PH; }
  return { ox, oy, sx, sy, k: Math.min(sx, sy), port };
}
const texs = new Map<string, THREE.Texture>(); const loader = new THREE.TextureLoader();
/** Rooms are kept once seen; the oldest leave when there are too many. */
export function tex(n: string, ready?: (t: THREE.Texture) => void): THREE.Texture | null {
  const got = texs.get(n); if (got) { texs.delete(n); texs.set(n, got); if (got.image) ready?.(got); else (got.userData.wait ??= []).push(ready); return got; }
  const u = art(n); if (!u) return null; const t = loader.load(u, () => { ready?.(t); for (const f of (t.userData.wait as ((t: THREE.Texture) => void)[] | undefined) ?? []) f?.(t); }); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; texs.set(n, t);
  if (texs.size > 12) { const [k, o] = texs.entries().next().value!; texs.delete(k); setTimeout(() => o.dispose(), 4000); } return t;
}
const MOTE: Record<string, [number, number, number, number]> = { spray: [30, 8, 0.5, 1.2], dust: [46, 10, 0.55, 1.6], snow: [-14, 60, 1, 1.8], spore: [8, -14, 0.8, 2], wisp: [10, -10, 0.6, 2.4], ember: [14, -44, 1, 1.4], ash: [-18, 26, 0.6, 1.7], star: [0, -8, 0.6, 1.2], air: [4, -5, 0.34, 1.3] };
export interface Orb { id: string; x: number; y: number; r: number; state: number }
export interface Stand { id: string; x: number; y: number; h: number; face?: number }
interface Man extends Stand { a: Actor; blob: THREE.Mesh; off: number; act: string; pose: string; at: number }
let envTex: THREE.Texture | null = null;
function env(st: Stage) { if (envTex) return envTex; const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), new THREE.MeshBasicMaterial({ color: '#0c141c', side: THREE.BackSide }))); const p = (c: string, k: number, x: number, y: number, z: number, w: number, h: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }; p('#ffb060', 9, -7, 10, 6, 7, 3); p('#ffb060', 6, 8, 9, 4, 5, 3); p('#57d8e8', 4, 12, 2, -5, 3, 8); p('#57d8e8', 3, -12, 1, -6, 3, 8); p('#ffe7c8', 2.6, 0, 3, 14, 14, 5); const g = new THREE.PMREMGenerator(st.r); envTex = g.fromScene(s, 0.03).texture; g.dispose(); return envTex; }

/** A painted room brought to life: lamps breathe, dust drifts, space moves behind the glass and the crew stands inside it. */
export class RoomView {
  key: string; def: RoomDef; quad: THREE.Mesh; u: Record<string, THREE.IUniform>; t = 0; men: Man[] = []; group = new THREE.Group(); key1 = new THREE.DirectionalLight('#ffd9a6', 3.1); rim = new THREE.DirectionalLight('#5fd8ea', 2.4); amb = new THREE.HemisphereLight('#9fc4d4', '#4a3420', 1.1); mx = 0; my = 0; warp = 0; wantWarp = 0; orbs: Orb[] = []; glowA = 0;
  constructor(public st: Stage, key: string, def: RoomDef, o: { mote?: string; tint?: string; land?: boolean; sprite?: string } = {}) {
    this.key = key; this.def = def; const c = (h: string) => new THREE.Color(h); const N = 9, m = MOTE[o.mote ?? 'air'];
    this.u = { uTex: { value: null }, uSpr: { value: null }, uSprR: { value: new THREE.Vector4(0, 0, 0, 0) }, uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uFit: { value: new THREE.Vector4(0, 0, 1, 1) }, uT: { value: 0 }, uM: { value: new THREE.Vector2() }, uIn: { value: 0 }, uWin: { value: def.win === 'space' ? 1 : def.win === 'keep' ? 2 : 0 }, uWarp: { value: 0 }, uMote: { value: new THREE.Vector4(...m) }, uMoteC: { value: c(o.tint ?? '#ffcf96') }, uLand: { value: o.land ? 1 : 0 }, uDim: { value: 1 }, uTint: { value: c(o.tint ?? '#46c8ff') }, uN: { value: 0 }, uPl: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uSt: { value: new Float32Array(N) }, uA: { value: Array.from({ length: N }, () => new THREE.Color()) }, uB: { value: Array.from({ length: N }, () => new THREE.Color()) }, uC: { value: Array.from({ length: N }, () => new THREE.Color()) }, uG: { value: Array.from({ length: N }, () => new THREE.Color()) } };
    const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, fog: false, uniforms: this.u, vertexShader: 'void main(){gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: NOISE + `
uniform sampler2D uTex,uSpr;uniform vec4 uSprR,uFit,uMote,uPl[${N}];uniform vec2 uRes,uM;uniform vec3 uMoteC,uTint,uA[${N}],uB[${N}],uC[${N}],uG[${N}];uniform float uDpr,uT,uIn,uWin,uWarp,uLand,uDim,uSt[${N}];uniform int uN;
// Paint keeps its own colours: undo the film curve the frame gets at the end.
vec3 L(vec3 c){vec3 y=min(pow(max(c,0.),vec3(2.2)),vec3(.93));return (.59*y-.03+sqrt(max(vec3(0.),(.59*y-.03)*(.59*y-.03)+4.*y*.14*(2.51-2.43*y))))/(2.*(2.51-2.43*y));}
float f3(vec3 p){return fbm(p.xy)*.5+fbm(p.yz*1.1+3.)*.5;}
vec3 stars(vec2 p,float par){vec2 q=p*.0066+uM*par;float n=fbm(q+uT*.003),m=fbm(q*2.1+4.);vec3 c=vec3(.003,.007,.018)+uTint*pow(n*m*1.75,2.2)*.34+vec3(.32,.13,.42)*pow(fbm(q*1.3+9.)*m*1.6,2.6)*.3;
 for(int i=0;i<3;i++){float s=float(i);vec2 g=(p+uM*(14.+s*22.)+vec2(uT*(1.2+s*1.6),0.))/(26.-s*6.);float h=h21(floor(g)+s*17.);float d=length(fract(g)-.5);c+=vec3(.75,.88,1.)*step(.972,h)*smoothstep(.03+.05*fract(h*91.),0.,d)*(.6+.4*sin(uT*(1.+h*2.)+h*90.))*(.5+s*.4)*1.7;}
 if(uWarp>.001){vec2 d=p-vec2(683.,290.);float a=atan(d.y,d.x),r=length(d);float id=floor(a*46.);float h=h21(vec2(id,3.));float k=fract(h*7.+uT*(1.1+h*1.8)-r*.0011);float w=smoothstep(.5,.0,abs(fract(a*46.)-.5))*smoothstep(.72,1.,k)*smoothstep(20.,240.,r);c=mix(c,c*.35,uWarp)+mix(vec3(.6,.85,1.3),uTint*1.4,h)*w*uWarp*2.6;c+=vec3(.5,.8,1.2)*exp(-r*r*.00006)*uWarp*.7;}
 return c;}
vec3 planet(vec2 p,int i,vec3 bg){vec4 q=uPl[i];float s=uSt[i];vec2 d=(p+uM*(9.+q.z*.12)-q.xy)/q.z;d.y=-d.y;float r=length(d);float hot=step(1.5,s)*step(s,2.5),dim=s<.5?.3:s>2.5?.42:1.;vec3 o=bg;
 float ring=mod(float(i)+q.w,3.);vec2 e=mat2(.94,-.34,.34,.94)*d;e.y*=3.4;float er=length(e);float ra=ring<.5?smoothstep(1.42,1.5,er)*smoothstep(2.05,1.92,er)*(.45+.4*vn2(vec2(er*26.,1.))):0.;vec3 rc=mix(uB[i],uG[i],.35)*.75*dim;
 o=mix(o,rc,ra*step(0.,d.y+d.x*.36)*step(1.,r));o+=uG[i]*pow(clamp(1.-(r-1.)/(.42+hot*.3),0.,1.),3.)*step(1.,r)*(.42+hot*.9)*dim;
 if(r<1.){float z=sqrt(max(0.,1.-r*r));vec3 n=vec3(d,z);float t=uT*.09+q.w*2.;vec3 v=vec3(n.x*cos(t)+n.z*sin(t),n.y,-n.x*sin(t)+n.z*cos(t));vec3 k=v*2.2+q.w*7.3;float a=f3(k),b=f3(k*2.7+5.);float land=smoothstep(.44,.52,a+b*.12);vec3 c=mix(uC[i]*.4,mix(uA[i],uB[i],b),land);float cr=smoothstep(.05,0.,abs(fract(a*5.+b*1.5)-.5)*.55);float l=smoothstep(-.15,.85,dot(n,normalize(vec3(-.6,.55,.65))));float ni=1.-smoothstep(-.2,.25,dot(n,normalize(vec3(-.6,.55,.65))));c*=.05+l*1.3;c+=uG[i]*cr*(.22+ni*1.4)*(1.+hot);float cl=smoothstep(.52,.72,f3(k*1.4+vec3(uT*.02,0.,uT*.012)));c=mix(c,vec3(.9)*(l+.03),cl*.36);c+=uG[i]*pow(1.-z,3.)*(.5+l)*(1.1+hot);o=mix(o,c*(dim*.9+.1),smoothstep(1.,.985,r));}
 o=mix(o,rc*1.2,ra*step(d.y+d.x*.36,0.));return o;}
float motes(vec2 p,float cell,float s){vec2 g=(p-uMote.xy*uT*(.5+s*.5)+vec2(sin(uT*.4+p.y*.01)*8.,0.)+uM*18.*s)/cell;vec2 i=floor(g);float h=h21(i+s*31.);vec2 c=.5+.32*vec2(sin(h*40.+uT*.6),cos(h*70.+uT*.5));return step(1.-.34*uMote.z,h)*smoothstep(uMote.w*(.6+fract(h*57.)*.7)/cell,0.,length(fract(g)-c))*(.4+.6*h);}
void main(){
 vec2 px=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;vec2 p=(px-uFit.xy)/uFit.zw;p=vec2(683.,384.)+(p-vec2(683.,384.))*(1.-.045*pow(1.-uIn,3.));
 if(uLand>.5)p+=uM*vec2(5.,3.);vec2 uv=clamp(p/vec2(1366.,768.),.001,.999);vec4 t=texture2D(uTex,vec2(uv.x,1.-uv.y));vec3 c=L(t.rgb);
 float lum=dot(t.rgb,vec3(.3,.6,.1));
 if(uLand<.5){float warm=smoothstep(.62,.95,t.r)*smoothstep(.16,.42,t.r-t.b);float h=h21(floor(p/92.));float fl=.92+.08*sin(uT*(2.+h*4.)+h*40.)-.55*step(.988,vn2(vec2(uT*5.+h*90.,h*9.)));c*=1.+warm*.9*fl;c*=mix(1.,.97+.03*fl,step(.06,t.r-t.b));float cy=smoothstep(.34,.75,t.g)*smoothstep(.1,.34,t.b-t.r);c*=1.+cy*(.45+.18*sin(p.y*1.4-uT*5.));float gl=smoothstep(.02,.06,t.b-t.r)*smoothstep(.3,.12,lum);c+=vec3(.0,.0035,.0045)*gl*(.5+.5*sin(p.y*2.1))+vec3(.0,.010,.013)*gl*pow(.5+.5*sin((p.y-p.x*.25)*.008-uT*.7),14.);}
 else{float cs=smoothstep(.46,.72,fbm(p/360.+vec2(uT*.012,uT*.006)));c*=1.-cs*.5;float w=smoothstep(.5,.9,lum);c*=1.+w*.35;c+=uTint*.05*smoothstep(.56,.8,fbm(p/300.+vec2(-uT*.02,3.)))*smoothstep(1.,.2,uv.y);}
 if(uWin>.5&&t.a<.995){vec3 s=uWin>1.5?L(t.rgb)*mix(1.35,.4,uWarp)+stars(p,.02)*mix(.45,1.,uWarp):stars(p,.03);if(uSprR.z>0.){}for(int i=0;i<${N};i++){if(i>=uN)break;if(uSt[i]>=0.&&length((p-uPl[i].xy)/uPl[i].z)<2.9)s=planet(p,i,s);}
  if(uSprR.z>0.){vec2 b=vec2(sin(uT*.5)*5.,sin(uT*.8)*7.)-uM*26.;vec2 q=(p-b-uSprR.xy)/uSprR.zw;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){vec4 k=texture2D(uSpr,vec2(q.x,1.-q.y));float hot=smoothstep(.7,1.,max(k.r,k.b))*smoothstep(.2,.5,abs(k.r-k.b));s=mix(s,L(k.rgb)*(1.15+hot*2.2),k.a);}}
  c=mix(c,s,(1.-t.a));}
 float mt=(motes(p,74.,1.)+motes(p+400.,46.,.6)*.7)*(uWin>.5&&uLand<.5?t.a:1.);c+=uMoteC*mt*(uLand>.5?.6:.2)*(uLand>.5?1.:smoothstep(760.,300.,p.y));
 vec2 o=max(vec2(0.),abs(p-vec2(683.,384.))-vec2(683.,384.));c*=exp(-(o.x+o.y)*.012);float vg=length((uv-.5)*vec2(1.1,1.));c*=1.-smoothstep(.5,1.,vg)*.3;c*=uDim*smoothstep(0.,.55,uIn);
 gl_FragColor=vec4(c,1.);}` });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); this.quad.frustumCulled = false; this.quad.renderOrder = -100; this.group.add(this.quad); this.key1.position.set(-3, 6, 7); this.rim.position.set(4, 4, -5); this.group.add(this.key1, this.rim, this.amb); st.scene.add(this.group); st.scene.fog = null; st.scene.background = null; st.scene.environment = env(st); st.reflect = null; st.snap = true;
    tex(def.img, t => { this.u.uTex.value = t; }); if (o.sprite) this.sprite(o.sprite);
  }
  sprite(n: string | null, x = 0, y = 0, w = 0) { if (!n) { this.u.uSprR.value.z = 0; return; } tex(n, t => { this.u.uSpr.value = t; const i = t.image as { width: number; height: number }; const W = w || 430, H = W * i.height / i.width; this.u.uSprR.value.set((x || 683) - W / 2, (y || 210) - H / 2, W, H); }); }
  planets(l: Orb[]) { this.orbs = l; this.u.uN.value = l.length; l.forEach((o, i) => { const p = PLANETS[o.id]; this.u.uPl.value[i].set(o.x, o.y, o.r, (p.name.length * 7 + i) % 5); this.u.uSt.value[i] = o.state; this.u.uA.value[i].set(p.body); this.u.uB.value[i].set(p.body2); this.u.uC.value[i].set(p.sky[1]); this.u.uG.value[i].set(p.glow); }); }
  /** Crew standing in the room. Feet land on a painted spot; h is how tall they look there. */
  show(l: Stand[]) { const old = this.men; this.men = l.map((s, i) => { const e = old.find(o => o.id === s.id); if (e) return Object.assign(e, s); const a = new Actor(heroTemplate(s.id), 1.34, CLASSES[HEROES[s.id].cls].color, 0.42); const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;void main(){float r=length(v)*2.;gl_FragColor=vec4(0.,0.,0.,.72*pow(max(0.,1.-r),1.4));}' })); blob.rotation.x = -Math.PI / 2; this.group.add(a.group, blob); return { ...s, a, blob, off: 2.2 + i * 0.7, act: '', pose: 'raise', at: 1.4 + Math.random() * 4 }; }); for (const o of old) if (!this.men.includes(o)) { this.group.remove(o.a.group, o.blob); o.a.dispose(); o.blob.geometry.dispose(); (o.blob.material as THREE.Material).dispose(); } }
  cheer(id: string) { const m = this.men.find(o => o.id === id); if (m) { m.act = 'cast'; m.pose = 'raise'; m.at = 0.9; } }
  update(dt: number) {
    const st = this.st, f = fit(st.w, st.h, this.def.focus); this.t += dt; const u = this.u; u.uT.value = this.t + 40; if (u.uTex.value) u.uIn.value = Math.min(1, u.uIn.value + dt * 2.6); u.uDpr.value = st.r.getPixelRatio(); u.uRes.value.set(st.w, st.h); u.uFit.value.set(f.ox, f.oy, f.sx, f.sy); const k = Math.min(1, dt * 3); this.mx += (st.mouse.x - this.mx) * k; this.my += (st.mouse.y - this.my) * k; u.uM.value.set(this.mx, this.my); this.warp += (this.wantWarp - this.warp) * Math.min(1, dt * 4); u.uWarp.value = this.warp;
    st.wantYaw = 0; st.wantPitch = 0.05; st.want.set(0, 1.5, 0); st.wantDist = 14; st.snap = true; st.camera(dt); const cam = st.cam, dir = new THREE.Vector3(), fw = new THREE.Vector3(); cam.getWorldDirection(fw); const tan = 2 * Math.tan(cam.fov * Math.PI / 360);
    for (const m of this.men) {
      const H = m.a.t.height * 1.34, D = H / (m.h * f.k / st.h * tan), X = f.ox + m.x * f.sx, Y = f.oy + m.y * f.sy; dir.set(X / st.w * 2 - 1, -(Y / st.h) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize(); const w = dir.clone().multiplyScalar(D / dir.dot(fw)).add(cam.position);
      const v = m.off > 0 ? Math.min(5.5, m.off * 5 + 0.6) : 0; m.off = Math.max(0, m.off - v * dt); m.at -= dt; if (m.at < 0 && !m.off) { m.act = m.act ? '' : 'cast'; m.pose = ['raise', 'aim', 'throw'][Math.floor(Math.random() * 3)]; m.at = m.act ? 0.8 : 4 + Math.random() * 8; }
      m.a.u.uTime.value = st.time; const F = m.off > 0.02 ? 0 : Math.PI / 2 + (m.face ?? 0) + Math.sin(this.t * 0.4 + m.x) * 0.12; const cur = m.a.group.userData.f ?? 0, nf = cur + (F - cur) * Math.min(1, dt * 7); m.a.group.userData.f = nf;
      m.a.update(dt, { x: w.x - m.off, y: w.z, z: w.y, vx: v, vy: 0, face: nf, act: m.act, pose: m.pose, wind: 0.6, stun: false, dash: false, down: false, air: false, range: 0 }); m.blob.position.set(w.x - m.off, w.y + 0.02, w.z);
    }
    st.decals.begin(st.time); st.decals.end(); st.ribbons.begin(cam.position); st.ribbons.end(); st.shells.begin(st.time); st.shells.end(); st.labels.end(dt); st.update(dt);
  }
  dispose() { this.show([]); this.st.scene.remove(this.group); this.quad.geometry.dispose(); (this.quad.material as THREE.Material).dispose(); this.st.scene.environment = null; }
}
