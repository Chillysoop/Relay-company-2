import { DASH } from '../data/heroes';
import { Rng } from './rng';
import type { AbilityInst, Behavior, Cast, Elem, Ev, HitInfo, Priority, Prop, Shot, Stats, StatusId, Tele, Unit, Zone } from './types';

export const DT = 1 / 60, W = 640, H = 370;
/** Walking scale and basic-attack cadence. */
export const PACE = 1.9, CADENCE = 1.3;
const KDRAG = 5.2, GRAV = 900;
export const NORMAL: Cast = { p: 1, area: 1, knock: 1, kind: 'normal' };
export const PROC: Cast = { p: 1, area: 1, knock: 1, kind: 'proc' };
const DOT: Cast = { p: 1, area: 1, knock: 1, kind: 'dot' };
export const baseStats = (): Stats => ({ hp: 100, power: 20, armor: 0, barrier: 0, as: 1, crit: 0.05, critMul: 1.6, range: 0, ms: 180, evasion: 0.03, lifesteal: 0, regen: 0, haste: 1, normal: 0, ability: 0, dmg: 0, dr: 0, heal: 0, shield: 0, knock: 0, od: 1, area: 0, burn: 0, cryo: 0, shock: 0, poison: 0, void: 0, phys: 0 });
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const angTo = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.atan2(b.y - a.y, b.x - a.x);
const angDiff = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;

export interface Hooks {
  start: () => void; tick: () => void; pre: (h: HitInfo) => number; hit: (h: HitInfo) => void; kill: (h: HitInfo) => void; cast: (u: Unit, a: AbilityInst, t: Unit) => void;
  dash: (u: Unit) => void; heal: (src: Unit, dst: Unit, got: number, over: number) => void; slam: (dst: Unit, src: Unit) => void; hurt: (h: HitInfo) => void; status: (dst: Unit, id: StatusId, src: Unit) => void; lethal: (u: Unit) => boolean; spawn: (u: Unit) => void; evade: (u: Unit, by: Unit) => void; shield: (src: Unit, dst: Unit, amt: number) => void; react: (dst: Unit, name: string, src: Unit) => void;
}
type HookMap = { [K in keyof Hooks]: Hooks[K][] };
export interface HitOpt { kb?: number; ang?: number; stun?: number; root?: number; slow?: [number, number]; pen?: number; crit?: boolean; lift?: number; pull?: boolean; slam?: number; slamStun?: number; noReact?: boolean; heavy?: number }
export interface Wave { t: number; spawn: ((b: Battle) => void) }

export class Battle {
  rng: Rng; t = 0; tick = 0; units: Unit[] = []; shots: Shot[] = []; zones: Zone[] = []; teles: Tele[] = []; props: Prop[] = []; ev: Ev[] = [];
  timers: { t: number; fn: () => void }[] = []; hooks: HookMap = { start: [], tick: [], pre: [], hit: [], kill: [], cast: [], dash: [], heal: [], slam: [], hurt: [], status: [], lethal: [], spawn: [], evade: [], shield: [], react: [] };
  over = false; win = false; nid = 1; priority: Priority = 'nearest'; behavior: Behavior = 'aggressive'; waves: Wave[] = []; waveN = 0; waveOf = 0; marks = 0; started = false; overtime = 95; ot = 0; enemyThink: ((b: Battle, u: Unit) => void) | null = null; summon: ((x: number, y: number) => void) | null = null; bossDef: unknown = null; mark: Record<string, number> = {}; gravity = GRAV; shotSpeed = 1; slowmo = 0; tag = ''; junk = 0; meta = { marks: 0, items: 0, relics: 0, roster: 0 }; depth = 0; biggest = 0;
  constructor(seed: number) { this.rng = new Rng(seed); }
  on<K extends keyof Hooks>(k: K, f: Hooks[K]) { this.hooks[k].push(f); }

  // ---------- queries
  live(team?: 0 | 1) { return this.units.filter(u => u.alive && (team === undefined || u.team === team)); }
  foes(u: Unit) { return this.units.filter(o => o.alive && o.team !== u.team); }
  allies(u: Unit, self = true) { return this.units.filter(o => o.alive && o.team === u.team && (self || o !== u)); }
  near(l: Unit[], x: number, y: number, r: number) { return l.filter(o => Math.hypot(o.x - x, o.y - y) <= r + o.r * 0.6); }
  nearest(l: Unit[], p: { x: number; y: number }, skip?: Unit) { let m: Unit | null = null, d = 1e9; for (const o of l) if (o !== skip) { const q = dist(o, p); if (q < d) { d = q; m = o; } } return m; }
  hurtMost(l: Unit[]) { let m: Unit | null = null, d = 1.01; for (const o of l) { const q = o.hp / o.s.hp; if (q < d) { d = q; m = o; } } return m; }
  /** Unit at the heart of the densest pack in reach. */
  cluster(u: Unit, range: number, r: number, min = 1) { let m: Unit | null = null, best = min - 0.5; const f = this.foes(u); for (const o of f) if (dist(u, o) <= range + o.r) { let n = 0; for (const q of f) if (dist(o, q) <= r) n += q.boss ? 2.5 : q.elite ? 1.6 : 1; n -= dist(u, o) * 0.0003; if (n > best) { best = n; m = o; } } return m; }
  threat(u: Unit) { let n = 0; for (const o of this.foes(u)) if (o.target === u && dist(o, u) < o.range + 90) n++; return n; }
  has(u: Unit, s: StatusId) { return !!u.st[s]; }
  val(u: Unit, s: StatusId) { return u.st[s]?.v ?? 0; }
  can(u: Unit) { return u.alive && !u.st.stun && !u.st.freeze && !u.st.broken && !u.leap; }

  // ---------- status
  add(d: Unit, id: StatusId, t: number, v = 1, src: Unit = d, stack = false) {
    if (!d.alive) return false;
    const cc = id === 'stun' || id === 'root' || id === 'freeze' || id === 'slow' || id === 'silence' || id === 'taunt';
    if (cc && src.team !== d.team) {
      if (d.st.steady || d.st.immune || d.st.broken) return false;
      if (d.boss) { if (id === 'stun' || id === 'freeze' || id === 'root') { this.poise(d, 14 + t * 12, src); return false; } if (id === 'slow') { v *= 0.35; } if (id === 'silence' || id === 'taunt') return false; }
      if (id === 'stun' || id === 'freeze') { // diminishing returns stop permanent lockdown
        const n = d.mem.cc ?? 0; t *= d.elite ? 0.65 : 1; t *= Math.max(0.25, 1 - n * 0.22); d.mem.cc = n + 1; this.interrupt(d); }
    }
    const o = d.st[id];
    if (o) { o.v = stack ? o.v + v : Math.max(o.v, v); o.t = Math.max(o.t, t); o.src = src.id; } else d.st[id] = { t, v, src: src.id };
    if (id === 'fade') { this.ev.push({ k: 'fade', id: d.id }); for (const e of this.foes(d)) if (e.target === d && !e.boss) { e.target = null; e.retarget = 0; } }
    for (const f of this.hooks.status) f(d, id, src);
    return true;
  }
  interrupt(d: Unit) { if (d.act) { d.act = ''; d.wind = 0; d.actFn = undefined; } for (const t of this.teles) if (t.src === d && t.cancel) t.done = true; }
  poise(d: Unit, n: number, src: Unit) {
    if (!d.poiseMax || d.st.broken || !d.alive) return;
    d.poise += n;
    if (d.poise >= d.poiseMax) { d.poise = 0; d.poiseMax *= 1.18; this.interrupt(d); d.st.broken = { t: d.boss ? 4 : 2.6, v: 1, src: src.id }; this.ev.push({ k: 'break', id: d.id }); this.word(d, 'BROKEN', '#ffd45e', true); }
  }
  word(u: { x: number; y: number }, text: string, color = '#9beaff', big = false) { this.ev.push({ k: 'word', x: u.x, y: u.y, text, color, big }); }

  // ---------- damage
  hit(src: Unit, dst: Unit, base: number, el: Elem = 'phys', c: Cast = NORMAL, o: HitOpt = {}): number {
    if (!dst.alive || dst.st.immune || this.over) { if (dst.alive && dst.st.immune) this.ev.push({ k: 'word', x: dst.x, y: dst.y, text: 'IMMUNE', color: '#ffffff' }); return 0; }
    if (this.depth > 5) return 0;
    if (c.kind === 'normal' && !o.crit) { const ev = Math.min(0.45, dst.s.evasion + (dst.mem.dodge ? 1 : 0)); if (this.rng.next() < ev) { if (dst.mem.dodge) dst.mem.dodge = 0; this.word(dst, 'DODGE', '#b9c6d8'); for (const f of this.hooks.evade) f(dst, src); return 0; } }
    this.depth++;
    const s = src.s; let amt = base * c.p; if (c.kind !== 'dot') amt *= s.power / 20;
    let crit = !!o.crit || (c.kind !== 'dot' && this.rng.next() < s.crit + src.critFlat);
    const h: HitInfo = { src, dst, amt, el, crit, c, killed: false, hpLost: 0, slam: !!o.slam };
    let bonus = 1 + s.dmg + s[el] + (c.kind === 'normal' ? s.normal : c.kind === 'ability' ? s.ability : 0) + this.val(src, 'empower');
    for (const f of this.hooks.pre) bonus += f(h);
    crit = h.crit; if (crit) bonus *= s.critMul;
    let vul = 1 + (dst.st.lock ? 0.15 : 0) + this.val(dst, 'expose') + this.val(dst, 'crack') * 0.06 + this.val(dst, 'lit') + (dst.st.freeze ? 0.15 : 0) + (dst.st.broken ? 0.4 : 0);
    amt = h.amt * bonus * vul * (1 - Math.min(0.6, this.val(src, 'weaken')));
    const pen = o.pen ?? 0, arm = Math.max(0, dst.s.armor * (1 - pen) * (dst.st.frail ? 0.35 : 1));
    if (c.kind !== 'dot') amt *= 45 / (45 + arm);
    amt *= 1 - Math.min(0.6, dst.s.dr + this.val(dst, 'guard'));
    if (dst.mem.front && Math.abs(angDiff(dst.face, angTo(dst, src))) < 1 && !dst.st.stun && !dst.st.broken && c.kind !== 'dot') { amt *= 0.4; this.ev.push({ k: 'shield', dst: dst.id, amt: 0 }); }
    if (src.team === 1) amt *= 1 + this.ot;
    amt = Math.max(1, amt); h.amt = amt;
    let left = amt; if (dst.shield > 0) { const a = Math.min(dst.shield, left); dst.shield -= a; left -= a; if (dst.shield <= 0) dst.mem.shieldBroke = this.t; }
    if (left >= dst.hp && dst.team === 0) { let saved = !!dst.st.undying; if (!saved) for (const f of this.hooks.lethal) if (f(dst)) { saved = true; break; } if (saved) left = Math.max(0, dst.hp - 1); }
    dst.hp -= left; h.hpLost = left; src.stats.dealt += Math.min(amt, left + (amt - left) + 0); dst.stats.taken += amt; if (src.team === 0 && amt > this.biggest) this.biggest = amt;
    dst.react = Math.min(1, dst.react + amt / dst.s.hp * 3 + (o.heavy ?? 0) * 0.3);
    const steal = s.lifesteal + (c.siphon ?? 0); if (steal > 0 && src.alive && c.kind !== 'dot') this.heal(src, src, left * steal, PROC, true);
    if (src.team === 0 && c.kind !== 'proc') src.od = Math.min(100, src.od + (c.kind === 'normal' ? 1.6 : c.kind === 'dot' ? 0.08 : 0.9) * s.od); if (dst.team === 0) dst.od = Math.min(100, dst.od + amt / dst.s.hp * 26 * dst.s.od);
    this.ev.push({ k: 'hit', x: dst.x, y: dst.y, z: dst.z + 24 * dst.scale, src: src.id, dst: dst.id, amt, el, crit, kind: c.kind, heavy: (o.heavy ?? 0) + (o.kb ? 0.5 : 0) });
    if (dst.poiseMax && c.kind !== 'dot') this.poise(dst, (o.kb ? 5 : 0) + (el === 'phys' ? 1.2 : 0.8) * (crit ? 2 : 1), src);
    h.killed = dst.hp <= 0;
    if (!h.killed) {
      if (o.stun) this.add(dst, 'stun', o.stun, 1, src); if (o.root) this.add(dst, 'root', o.root, 1, src); if (o.slow) this.add(dst, 'slow', o.slow[1], o.slow[0], src);
      if (o.kb) this.knock(src, dst, o.ang ?? (o.pull ? angTo(dst, src) : angTo(src, dst)), o.kb * c.knock * (1 + s.knock), o.slam ?? 0, o.slamStun ?? 0, o.lift ?? 0);
      if (c.kind !== 'dot') { this.applyElem(src, dst, el, amt, c, o); if (c.el && c.el !== el) this.applyElem(src, dst, c.el, amt * 0.5, c, o); }
    }
    for (const f of this.hooks.hit) f(h); if (dst.team === 0) for (const f of this.hooks.hurt) f(h);
    if (h.killed && dst.alive) this.kill(h);
    this.depth--; return amt;
  }
  applyElem(src: Unit, dst: Unit, el: Elem, amt: number, c: Cast, o: HitOpt) {
    if (el === 'phys' || el === 'void') { if (el === 'phys' && dst.st.freeze && c.kind !== 'proc') { const f = dst.st.freeze; delete dst.st.freeze; this.ev.push({ k: 'react', x: dst.x, y: dst.y, name: 'SHATTER', el: 'cryo', r: 60 }); this.hit(src, dst, 20 + f.v, 'cryo', PROC, { noReact: true }); for (const g of this.hooks.react) g(dst, 'SHATTER', src); } return; }
    if (!o.noReact && c.kind !== 'proc' && (dst.mem.rx ?? -9) < this.t - 1.6) this.reaction(src, dst, el, amt);
    if (!dst.alive) return;
    const P = src.s.power / 20;
    if (el === 'burn') this.add(dst, 'burn', 4, Math.min(amt * 0.13 + 1, 40 * P), src, false);
    if (el === 'poison') { this.add(dst, 'poison', 6, amt * 0.07 + 0.6, src, true); dst.st.poison!.v = Math.min(dst.st.poison!.v, 26 * P); }
    if (el === 'cryo') { this.add(dst, 'chill', 4, 0.25, src); this.add(dst, 'slow', 2.5, 0.25, src); }
    if (el === 'shock') { this.add(dst, 'charge', 5, 1, src, true); if (dst.st.charge!.v >= 4) { delete dst.st.charge; this.overload(src, dst, c); } }
  }
  overload(src: Unit, dst: Unit, c: Cast) { this.ev.push({ k: 'react', x: dst.x, y: dst.y, name: 'OVERLOAD', el: 'shock', r: 90 }); this.add(dst, 'stun', 0.6, 1, src); for (const o of this.near(this.foes(src), dst.x, dst.y, 90)) this.hit(src, o, 12, 'shock', PROC, { noReact: true }); for (const g of this.hooks.react) g(dst, 'OVERLOAD', src); }
  reaction(src: Unit, dst: Unit, el: Elem, amt: number) {
    const s = dst.st; let name = '';
    if ((el === 'burn' && s.chill) || (el === 'cryo' && s.burn)) { name = 'THERMAL SHOCK'; const extra = s.burn ? s.burn.v * s.burn.t : 0; delete s.burn; delete s.chill; this.rx(dst, name, 'burn', 50); this.hit(src, dst, (amt * 0.9 + extra) * 20 / src.s.power, 'burn', PROC, { noReact: true }); }
    else if ((el === 'shock' && s.chill) || (el === 'cryo' && s.charge)) { name = 'SUPERCONDUCT'; this.rx(dst, name, 'cryo', 110); for (const o of this.near(this.foes(src), dst.x, dst.y, 110)) { this.add(o, 'frail', 5, 1, src); this.add(o, 'slow', 2, 0.35, src); } }
    else if ((el === 'burn' && s.poison) || (el === 'poison' && s.burn)) { name = 'COMBUST'; this.rx(dst, name, 'burn', 105); const v = amt * 0.55 + (s.poison ? s.poison.v * 2 : 0); for (const o of this.near(this.foes(src), dst.x, dst.y, 105)) this.hit(src, o, v * 20 / src.s.power, 'burn', PROC, { noReact: true, kb: 40 }); }
    else if ((el === 'shock' && s.poison) || (el === 'poison' && s.charge)) { name = 'IONIZE'; this.rx(dst, name, 'shock', 60); let n = 3; for (const o of this.near(this.foes(src), dst.x, dst.y, 210)) if (o !== dst && n-- > 0) { this.arc(dst, o, 'shock', 3); this.hit(src, o, amt * 0.45 * 20 / src.s.power, 'poison', PROC, { noReact: true }); } }
    if (name) { dst.mem.rx = this.t; for (const g of this.hooks.react) g(dst, name, src); }
  }
  rx(d: Unit, name: string, el: Elem, r: number) { this.ev.push({ k: 'react', x: d.x, y: d.y, name, el, r }); }
  kill(h: HitInfo) {
    const d = h.dst; d.alive = false; d.hp = 0; h.src.stats.kills++; h.src.od = Math.min(100, h.src.od + 4 * h.src.s.od);
    for (const t of this.teles) if (t.src === d && t.cancel) t.done = true;
    for (const f of this.hooks.kill) f(h);
    if (d.team === 1) this.ev.push({ k: 'death', id: d.id, kx: d.kx + (h.c.kind === 'dot' ? 0 : Math.cos(angTo(h.src, d)) * 160), ky: d.ky + (h.c.kind === 'dot' ? 0 : Math.sin(angTo(h.src, d)) * 160), el: h.el }); else this.ev.push({ k: 'down', id: d.id });
    if (d.boss) this.slowmo = 1.4;
  }
  heal(src: Unit, dst: Unit, amt: number, c: Cast = PROC, raw = false) {
    if (!dst.alive || amt <= 0) return 0; if (!raw) amt *= c.p * src.s.power / 20; amt *= 1 + src.s.heal;
    const got = Math.min(amt, dst.s.hp - dst.hp); dst.hp += got; src.stats.healed += got; if (amt > 3 || got > 1) this.ev.push({ k: 'heal', dst: dst.id, amt: got }); if (!raw) for (const f of this.hooks.heal) f(src, dst, got, amt - got); if (!raw && src.team === 0 && got > 0) src.od = Math.min(100, src.od + got * 0.04 * src.s.od); return got;
  }
  giveShield(src: Unit, dst: Unit, amt: number, t = 5, c: Cast = PROC, raw = false) {
    if (!dst.alive) return; if (!raw) amt *= c.p * (0.5 + src.s.power / 40); amt *= 1 + src.s.shield; const cap = dst.s.hp * 0.75 + dst.s.barrier; amt = Math.min(amt, Math.max(0, cap - dst.shield)); dst.shield += amt; dst.shieldT = Math.max(dst.shieldT, t); src.stats.shielded += amt; if (amt > 1) this.ev.push({ k: 'shield', dst: dst.id, amt }); if (!raw) for (const f of this.hooks.shield) f(src, dst, amt);
  }

  // ---------- physics
  knock(src: Unit, d: Unit, ang: number, distance: number, slam = 0, stun = 0, lift = 0) {
    if (d.immuneKb || d.st.steady || !d.alive) return; let k = distance / d.mass; if (d.boss) k = Math.min(44, distance * 0.25); if (k < 3) return;
    d.kx += Math.cos(ang) * k * KDRAG; d.ky += Math.sin(ang) * k * KDRAG; const m = Math.hypot(d.kx, d.ky); if (m > 1500) { d.kx *= 1500 / m; d.ky *= 1500 / m; }
    d.kSrc = src.id; d.kDmg = Math.max(slam, 10); d.kStun = stun; d.kHits = 0; if (!d.boss) { if (k > 60 || lift) d.vz = Math.max(d.vz, lift || Math.min(330, 120 + k * 0.9)); if (d.act === 'attack' && k > 50) this.interrupt(d); } d.leap = undefined; d.dashT = 0;
  }
  slam(d: Unit, other: Unit | null, speed: number) {
    const src = this.units.find(u => u.id === d.kSrc) ?? d; if (src === d || src.team === d.team || d.kHits++ > 1) return;
    const dmg = d.kDmg + speed * 0.012; this.ev.push({ k: 'slam', x: d.x, y: d.y, pow: Math.min(1, speed / 900) });
    this.hit(src, d, dmg * (1 + src.s.knock), 'phys', PROC, { stun: d.kStun, slam: 1, heavy: 1 }); for (const f of this.hooks.slam) f(d, src);
    if (other && other.team === d.team) { this.hit(src, other, dmg * 0.7 * (1 + src.s.knock), 'phys', PROC, { stun: d.kStun * 0.6, slam: 1, heavy: 1 }); if (other.alive && !other.boss) { other.kx += d.kx * 0.55 / other.mass; other.ky += d.ky * 0.55 / other.mass; other.kSrc = d.kSrc; other.kHits = 1; } }
  }
  breakBarrel(p: Prop, src: Unit | null) { if (!p.alive || p.kind !== 'barrel') return; p.alive = false; this.ev.push({ k: 'barrel', x: p.x, y: p.y, id: p.id }); const s = src ?? this.units[0]; for (const o of this.near(this.live(), p.x, p.y, 120)) { const e = o.team === 0 ? 0.35 : 1; this.hit(o.team === s.team ? (this.foes(o)[0] ?? s) : s, o, 34 * e, 'burn', PROC, { kb: 130 * e, ang: angTo(p, o), slam: 14, heavy: 1 }); } for (const q of this.props) if (q !== p && q.alive && q.kind === 'barrel' && dist(p, q) < 130) this.after(0.18, () => this.breakBarrel(q, src)); }
  after(t: number, fn: () => void) { this.timers.push({ t: this.t + t, fn }); }
  repeat(n: number, dt: number, fn: (i: number) => void) { for (let i = 0; i < n; i++) i ? this.after(i * dt, () => fn(i)) : fn(0); }
  clampPos(p: { x: number; y: number }, r = 20) { p.x = clamp(p.x, -W + r, W - r); p.y = clamp(p.y, -H + r, H - r); return p; }

  // ---------- areas
  private opts(o: Unit, ox: number, oy: number, opt: HitOpt): HitOpt { return opt.kb && opt.ang === undefined ? { ...opt, ang: opt.pull ? angTo(o, { x: ox, y: oy }) : angTo({ x: ox, y: oy }, o) } : opt; }
  blast(u: Unit, x: number, y: number, r: number, amt: number, el: Elem, c: Cast, opt: HitOpt = {}, skip?: Unit) { r *= c.area * (1 + u.s.area); this.ev.push({ k: 'boom', x, y, r, el, pow: Math.min(1, amt / 60) }); for (const p of this.props) if (p.alive && p.kind === 'barrel' && Math.hypot(p.x - x, p.y - y) < r + p.r) this.breakBarrel(p, u); const v = this.near(this.foes(u), x, y, r).filter(o => o !== skip); for (const o of v) this.hit(u, o, amt, el, c, this.opts(o, x, y, opt)); return v; }
  cone(u: Unit, ang: number, r: number, half: number, amt: number, el: Elem, c: Cast, opt: HitOpt = {}) { r *= c.area * (1 + u.s.area); this.ev.push({ k: 'cone', x: u.x, y: u.y, ang, half, r, el }); const v = this.near(this.foes(u), u.x, u.y, r).filter(o => Math.abs(angDiff(ang, angTo(u, o))) <= half + 0.12 || dist(u, o) < u.r + o.r + 8); for (const o of v) this.hit(u, o, amt, el, c, this.opts(o, u.x, u.y, opt)); return v; }
  inLine(l: Unit[], x: number, y: number, ang: number, len: number, w: number) { const cx = Math.cos(ang), cy = Math.sin(ang); return l.filter(o => { const dx = o.x - x, dy = o.y - y, a = dx * cx + dy * cy, p = Math.abs(-dx * cy + dy * cx); return a > -o.r && a < len + o.r && p < w / 2 + o.r * 0.7; }).sort((a, b) => dist(a, { x, y }) - dist(b, { x, y })); }
  line(u: Unit, x: number, y: number, ang: number, len: number, w: number, amt: number | number[], el: Elem, c: Cast, opt: HitOpt = {}, quiet = false) { w *= 0.5 + c.area * 0.5; if (!quiet) this.ev.push({ k: 'line', x, y, ang, len, w, el }); const v = this.inLine(this.foes(u), x, y, ang, len, w); v.forEach((o, i) => this.hit(u, o, typeof amt === 'number' ? amt : amt[Math.min(i, amt.length - 1)], el, c, opt.kb && opt.ang === undefined ? { ...opt, ang } : opt)); return v; }
  pullTo(u: Unit, x: number, y: number, r: number, d: number, c: Cast) { for (const o of this.near(this.foes(u), x, y, r * c.area)) { const q = Math.hypot(o.x - x, o.y - y); if (q > 14) this.knock(u, o, Math.atan2(y - o.y, x - o.x), Math.min(d, q) * o.mass ** 0.5, 0, 0, 0.01); } }
  arc(a: { x: number; y: number; z?: number }, b: { x: number; y: number; z?: number }, el: Elem | 'heal', w = 3, beam = false, t = 0.18) { this.ev.push({ k: 'arc', x0: a.x, y0: a.y, x1: b.x, y1: b.y, z0: a.z ?? 0, z1: b.z ?? 0, el, w, beam, t }); }
  chain(u: Unit, from: Unit, n: number, range: number, amt: number, grow: number, el: Elem, c: Cast, opt: HitOpt = {}) { let cur = from, a = amt; const seen = new Map<number, number>(); this.arc(u, from, el, 4); this.hit(u, from, a, el, c, opt); seen.set(from.id, 1); const step = (i: number) => { if (i > n) return; a *= grow; const l = this.near(this.foes(u), cur.x, cur.y, range).filter(o => o !== cur).sort((p, q) => (seen.get(p.id) ?? 0) - (seen.get(q.id) ?? 0) || dist(cur, p) - dist(cur, q)); const nx = l[0]; if (!nx) return; this.arc(cur, nx, el, 4); this.hit(u, nx, a, el, c, opt); seen.set(nx.id, (seen.get(nx.id) ?? 0) + 1); cur = nx; this.after(0.09, () => step(i + 1)); }; this.after(0.09, () => step(1)); }

  // ---------- delivery
  shot(u: Unit, t: Unit, kind: string, el: Elem | 'heal', v: number, hit: (t: Unit) => void, size = 1, from?: { x: number; y: number }) { const o = from ?? { x: u.x + Math.cos(u.face) * u.r, y: u.y + Math.sin(u.face) * u.r }; const s: Shot = { id: this.nid++, x: o.x, y: o.y, z: 22 * u.scale, x0: o.x, y0: o.y, tx: t.x, ty: t.y, t: 0, T: 0, v, kind, el, target: t, arc: 0, hit: q => { if (q && q.alive) hit(q); }, team: u.team, size }; this.shots.push(s); this.ev.push({ k: 'shot', id: s.id, src: u.id }); }
  lob(u: Unit, x: number, y: number, kind: string, el: Elem | 'heal', land: (x: number, y: number) => void, T?: number, size = 1.3) { const d = Math.hypot(x - u.x, y - u.y); const s: Shot = { id: this.nid++, x: u.x, y: u.y, z: 26, x0: u.x, y0: u.y, tx: x, ty: y, t: 0, T: T ?? 0.3 + d / 900, v: 0, kind, el, target: null, arc: 60 + d * 0.22, hit: (_t, a, b) => land(a, b), team: u.team, size }; this.shots.push(s); this.ev.push({ k: 'shot', id: s.id, src: u.id }); }
  zone(u: Unit, z: Partial<Zone> & { x: number; y: number; r: number; t: number; kind: string }, c?: Cast) { const q: Zone = { id: this.nid++, every: 0.5, acc: 0, el: 'phys', team: u.team, src: u, vx: 0, vy: 0, T: z.t, ...z } as Zone; if (c) q.r *= c.area * (1 + u.s.area); this.zones.push(q); return q; }
  tele(u: Unit, o: Partial<Tele> & { t: number; fire: () => void }) { const q: Tele = { id: this.nid++, shape: 'circle', x: u.x, y: u.y, r: 80, r2: 0, w: 40, ang: 0, half: 0.6, src: u, team: u.team, cancel: !u.boss, follow: false, color: 0xff3b30, T: o.t, ...o } as Tele; this.teles.push(q); return q; }
  teleHits(q: Tele) { const f = this.units.filter(o => o.alive && o.team !== q.team && o.z < 45 && !(o.dashT > 0)); return f.filter(o => this.inside(q, o)); }
  inside(q: Tele, o: { x: number; y: number; r?: number }, pad = 0) { const r = (o.r ?? 0) * 0.35 + pad; if (q.shape === 'circle') return dist(q, o) < q.r + r; if (q.shape === 'ring') { const d = dist(q, o); return d < q.r + r && d > q.r2 - r; } const dx = o.x - q.x, dy = o.y - q.y; if (q.shape === 'line') { const a = dx * Math.cos(q.ang) + dy * Math.sin(q.ang), p = Math.abs(-dx * Math.sin(q.ang) + dy * Math.cos(q.ang)); return a > -r && a < q.r + r && p < q.w / 2 + r; } return Math.hypot(dx, dy) < q.r + r && Math.abs(angDiff(q.ang, Math.atan2(dy, dx))) < q.half + pad * 0.01; }
  dashTo(u: Unit, x: number, y: number, speed = 950, end?: () => void, touch?: (t: Unit) => void) { const p = this.clampPos({ x, y }, u.r); const d = Math.hypot(p.x - u.x, p.y - u.y); if (d < 6) { end?.(); return; } u.dashT = d / speed; u.dvx = (p.x - u.x) / d * speed; u.dvy = (p.y - u.y) / d * speed; u.dashEnd = end; u.dashTouch = touch; u.touched = new Set(); u.dm = this.dmode || (u.cls ? DASH[u.cls].mode : 'lunge'); this.ev.push({ k: 'dash', id: u.id, mode: u.dm }); for (const f of this.hooks.dash) f(u); }
  leapTo(u: Unit, x: number, y: number, h: number, T: number, land: () => void) { const p = this.clampPos({ x, y }, u.r); u.leap = { x0: u.x, y0: u.y, x1: p.x, y1: p.y, t: 0, T, h, land }; u.dm = this.dmode || (u.team ? 'pounce' : 'leap'); this.ev.push({ k: 'dash', id: u.id, mode: u.dm }); if (u.team === 0) for (const f of this.hooks.dash) f(u); }
  blink(u: Unit, x: number, y: number) { const p = this.clampPos({ x, y }, u.r); this.ev.push({ k: 'blink', id: u.id, x0: u.x, y0: u.y, x1: p.x, y1: p.y }); u.x = p.x; u.y = p.y; u.vx = u.vy = 0; for (const f of this.hooks.dash) f(u); }
  private dmode = '';
  refund(u: Unit) { if (u.cls) u.dash = Math.min(DASH[u.cls].n, u.dash + 1); u.dashCd = 0; }
  /** Spend a class dash toward a point. False when it is not ready. */
  dashMove(u: Unit, x: number, y: number) {
    if (!u.cls || u.dash < 1 || u.dashCd > 0 || u.act || u.st.root) return false; const D = DASH[u.cls]; const dx = x - u.x, dy = y - u.y, d = Math.hypot(dx, dy); if (d < 24) return false;
    const L = Math.min(d, D.d), px = u.x + dx / d * L, py = u.y + dy / d * L; u.dash--; u.dashCd = D.gap + D.T; this.dmode = D.mode;
    if (D.mode === 'leap') this.leapTo(u, px, py, 70 + L * 0.2, 0.26 + L / 1500, () => { this.ev.push({ k: 'slam', x: u.x, y: u.y, pow: 0.55 }); u.mem.charged = 1; for (const o of this.near(this.foes(u), u.x, u.y, 88)) { this.knock(u, o, angTo(u, o), 75 * (1 + u.s.knock), 8, 0.2); if (!o.elite) this.add(o, 'slow', 0.6, 0.4, u); } });
    else if (D.mode === 'blink') this.blink(u, px, py);
    else this.dashTo(u, px, py, L / D.T, undefined, D.mode === 'skid' ? o => { this.knock(u, o, angTo(u, o), 70 * (1 + u.s.knock), 6); } : undefined);
    this.dmode = ''; return true;
  }
  /** Quietest spot near a unit: far from enemies, still in reach of its target. */
  safeSpot(u: Unit, d: number) { let best = { x: u.x, y: u.y }, bs = -1e9; const f = this.foes(u); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, p = this.clampPos({ x: u.x + Math.cos(a) * d, y: u.y + Math.sin(a) * d }, 40); let s = Math.min(300, ...f.map(o => dist(o, p))); if (u.target) s -= Math.max(0, dist(u.target, p) - u.range * 0.95) * 2; for (const t of this.teles) if (t.team !== u.team && this.inside(t, p, 20)) s -= 400; if (s > bs) { bs = s; best = p; } } return best; }

  // ---------- main step
  begin() { if (this.started) return; this.started = true; for (const u of this.units) if (u.role !== 'melee') u.atkCd = 0.55 * u.s.as * CADENCE + this.rng.next() * 0.08; for (const f of this.hooks.start) f(); }
  step() {
    if (this.over && this.slowmo <= 0 && this.t > 1e6) return;
    this.t += DT; this.tick++;
    if (this.timers.length) { const due = this.timers.filter(q => q.t <= this.t); if (due.length) { this.timers = this.timers.filter(q => q.t > this.t); due.sort((a, b) => a.t - b.t); for (const q of due) q.fn(); } }
    if (this.tick % 30 === 0) this.half();
    this.stepTeles(); this.stepZones(); this.stepShots();
    for (const u of this.units) if (u.alive) this.think(u);
    for (const u of this.units) if (u.alive) this.move(u);
    this.collide();
    if (!this.over) this.referee();
  }
  half() {
    for (const u of this.units) if (u.alive) {
      const s = u.st; for (const id of ['burn', 'poison'] as const) { const q = s[id]; if (q) { const src = this.units.find(o => o.id === q.src) ?? u; this.hit(src, u, q.v * 0.5, id, DOT); if (!u.alive) break; } } if (!u.alive) continue;
      const rg = u.s.regen * 0.5 + (s.regen ? s.regen.v * 0.5 : 0); if (rg > 0 && u.hp < u.s.hp) u.hp = Math.min(u.s.hp, u.hp + rg);
      if (u.mem.cc) u.mem.cc = Math.max(0, u.mem.cc - 0.07);
    }
    for (const f of this.hooks.tick) f();
    if (this.t > this.overtime) this.ot += 0.025;
  }
  stepTeles() { for (const q of this.teles) { if (q.done) continue; if (q.follow) { q.x = q.src.x; q.y = q.src.y; } q.t -= DT; if (q.t <= 0) { q.done = true; if (q.src.alive || !q.cancel) q.fire(); } } if (this.teles.some(q => q.done)) this.teles = this.teles.filter(q => !q.done); }
  stepZones() { for (const z of this.zones) { z.t -= DT; if (z.follow) { if (!z.follow.alive) z.t = 0; z.x = z.follow.x; z.y = z.follow.y; } else { z.x += z.vx * DT; z.y += z.vy * DT; } z.acc += DT; if (z.acc >= z.every && z.t > -DT) { z.acc -= z.every; z.fn?.(z); } if (z.t <= 0) z.end?.(z); } if (this.zones.some(z => z.t <= 0)) this.zones = this.zones.filter(z => z.t > 0); }
  stepShots() {
    for (const s of this.shots) {
      s.t += DT;
      if (s.T) { const k = Math.min(1, s.t / s.T); s.x = s.x0 + (s.tx - s.x0) * k; s.y = s.y0 + (s.ty - s.y0) * k; s.z = 26 * (1 - k) + Math.sin(k * Math.PI) * s.arc; if (k >= 1) { s.v = -1; s.hit(null, s.tx, s.ty); } }
      else { const g = s.target; if (g && g.alive) { s.tx = g.x; s.ty = g.y; } else { s.v = -1; continue; } const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy), st = s.v * this.shotSpeed * DT; s.z += ((g.z + 22 * g.scale) - s.z) * 0.1; if (d <= st + g.r * 0.6) { s.v = -1; s.hit(g, s.tx, s.ty); } else { s.x += dx / d * st; s.y += dy / d * st; } if (s.t > 4) s.v = -1; }
    }
    if (this.shots.some(s => s.v < 0)) this.shots = this.shots.filter(s => s.v >= 0);
  }

  // ---------- behaviour
  pickTarget(u: Unit) {
    let f = this.foes(u); if (!f.length) return null; const tn = u.st.taunt; if (tn) { const q = f.find(o => o.id === tn.v); if (q) return q; }
    const vis = f.filter(o => !o.st.fade); if (vis.length) f = vis;
    const pr = u.team === 0 ? (u.priority ?? this.priority) : u.arch && u.ai.back ? 'backline' : 'nearest';
    let best: Unit | null = null, bs = 1e9;
    for (const o of f) {
      const d = dist(u, o); let s = d; if (pr === 'weakest') s = d * 0.35 + o.hp * 1.2; else if (pr === 'strongest') s = d * 0.35 - o.s.hp * 0.6 - (o.elite ? 200 : 0) - (o.boss ? 300 : 0); else if (pr === 'backline') s = d * 0.3 + (o.role === 'melee' ? 400 : 0);
      if (u.team === 0) { if (o.st.lock) s -= 70; if (o.mem.quarry) s -= 160; if (u.role === 'melee') s += d * 0.5; } if (o === u.target) s -= 60; if (o.mem.decoy) s -= 120; if (s < bs) { bs = s; best = o; }
    } return best;
  }
  think(u: Unit) {
    for (const k in u.st) { const q = u.st[k as StatusId]!; q.t -= DT; if (q.t <= 0) { delete u.st[k as StatusId]; if (k === 'freeze' && u.team === 1) { const src = this.units.find(o => o.id === q.src) ?? u; this.ev.push({ k: 'react', x: u.x, y: u.y, name: 'SHATTER', el: 'cryo', r: 40 }); if (src !== u) this.hit(src, u, q.v * 0.6 + 8, 'cryo', PROC, { noReact: true }); if (!u.alive) return; } } }
    if (u.shieldT > 0) { u.shieldT -= DT; if (u.shieldT <= 0) u.shield = Math.min(u.shield, 0); }
    u.react = Math.max(0, u.react - DT * 4); u.gcd -= DT; u.dashCd -= DT; u.recover -= DT; if (u.cls) { const D = DASH[u.cls]; if (u.dash < D.n) { u.mem.dashR = (u.mem.dashR ?? 0) + DT * (u.mem.dashFast ?? 1) * (1 + this.val(u, 'haste') * 0.4); if (u.mem.dashR >= D.cd) { u.dash++; u.mem.dashR = 0; } } } if (u.mem.dodgeT) { u.mem.dodgeT -= DT; if (u.mem.dodgeT <= 0) u.mem.dodge = 0; }
    const hs = 1 + this.val(u, 'haste') - (u.team === 1 ? this.val(u, 'chill') * 0.5 : 0); u.atkCd -= DT * u.s.as * CADENCE * Math.max(0.3, hs);
    if (!u.st.silence) for (const a of u.abilities) a.cd -= DT * u.s.haste * (1 + this.val(u, 'haste') * 0.5);
    if (!this.can(u) || u.dashT > 0) { u.vx *= 0.9; u.vy *= 0.9; return; }
    if (this.over) { u.vx *= 0.85; u.vy *= 0.85; return; }
    u.retarget -= DT; if (!u.target || !u.target.alive || u.retarget <= 0 || (u.target.st.fade && u.team === 1)) { u.target = this.pickTarget(u); u.retarget = 0.45 + this.rng.next() * 0.2; }
    if (u.act) { u.windT -= DT * (u.act === 'attack' ? Math.max(0.5, hs) : 1); if (u.actT && u.actT.alive && u.act !== 'special') u.face = this.turn(u.face, angTo(u, u.actT), 0.25); if (u.windT <= 0) { const fn = u.actFn; u.act = ''; u.actFn = undefined; fn?.(); } this.steer(u, this.actPace(u)); return; }
    if (u.team === 1 && this.enemyThink) { this.enemyThink(this, u); return; }
    if (this.tryAbility(u)) return;
    if (u.target) this.tryAttack(u); this.steer(u, 1);
  }
  /** Attacks and most casts happen on the move. Only heavy wind-ups plant the feet. */
  actPace(u: Unit) { const heavy = u.mass > 1.9; if (u.act === 'attack') return u.role === 'melee' ? (heavy ? 0.55 : 0.8) : u.cls === 'harrier' ? 0.95 : 0.75; if (u.act === 'cast') return u.pose === 'slam' ? 0.12 : u.cls === 'harrier' ? 0.7 : 0.5; return u.boss || u.pose === 'slam' || u.pose === 'dash' ? 0.08 : 0.35; }
  turn(a: number, b: number, k: number) { return a + angDiff(a, b) * k; }
  tryAbility(u: Unit) {
    if (u.gcd > 0 || u.st.silence) return false;
    if (u.ult && u.od >= 100) { const t = u.ult.def.want(this, u, u.ult.def.range * (1 + u.s.range)); if (t) { u.od = 0; this.startCast(u, u.ult, t); return true; } }
    for (const a of u.abilities) if (a.cd <= 0) { const t = a.def.want(this, u, a.def.range * (1 + u.s.range)); if (t) { this.startCast(u, a, t); return true; } }
    return false;
  }
  startCast(u: Unit, a: AbilityInst, t: Unit) {
    const d = a.def; a.cd = d.cd * (a.mods.includes('swift') ? 0.75 : 1); a.uses++; u.act = 'cast'; u.actAb = a; u.actT = t; u.wind = u.windT = d.cast * (u.mem.quick ? 0.2 : 1); u.mem.quick = 0; u.pose = d.pose ?? 'aim'; if (t !== u) u.face = angTo(u, t);
    this.ev.push({ k: 'cast', id: u.id, ab: d.id, ult: !!d.ult, el: d.disc });
    u.actFn = () => { let q = t; if (!q.alive) { const n = q.team !== u.team ? this.nearest(this.foes(u), q) : u; if (!n) return; q = n; } u.gcd = 0.45; this.release(u, a, q); };
  }
  release(u: Unit, a: AbilityInst, t: Unit, extra = 1) {
    const m = (x: string) => a.mods.filter(q => q === x).length, el = a.mods.find(q => q.startsWith('infuse:'));
    const c: Cast = { p: extra * (1 + 0.35 * m('potent')) * (m('opener') && a.uses === 1 ? 1.6 : 1) * (1 + (u.mem.castPow ?? 0)), area: 1 + 0.3 * m('wide'), knock: 1 + 0.5 * m('heavy'), ab: a, kind: 'ability', siphon: 0.12 * m('siphon'), el: el ? el.slice(7) as Elem : undefined }; u.mem.castPow = 0;
    if (m('charged')) u.od = Math.min(100, u.od + 10 * m('charged')); if (m('surge')) { this.add(u, 'haste', 3, 0.3); this.refund(u); } if (m('ward')) this.giveShield(u, u, 14 * m('ward'), 4);
    if (!a.def.ult) u.od = Math.min(100, u.od + 6 * u.s.od);
    a.def.fx(this, u, t, c); for (const f of this.hooks.cast) f(u, a, t);
    if (m('echo') && extra === 1) this.after(0.55, () => { const q = t.alive ? t : t.team === u.team ? u : this.nearest(this.foes(u), u); if (u.alive && q) a.def.fx(this, u, q, { ...c, p: c.p * 0.4 * m('echo'), echo: true }); });
  }
  inReach(u: Unit, t: Unit) { return dist(u, t) <= u.range * (1 + u.s.range) + t.r + (u.role === 'melee' ? u.r * 0.6 : 0); }
  tryAttack(u: Unit) {
    const t = u.target; if (!t || !t.alive || u.atkCd > 0 || !this.inReach(u, t)) return; const melee = u.role === 'melee'; u.atkCd = 1; u.act = 'attack'; u.actT = t; u.wind = u.windT = (melee ? 0.17 : 0.1) / Math.max(0.7, u.s.as); u.pose = 'attack';
    u.actFn = () => { if (!t.alive) return; this.normal(u, t); };
  }
  /** One basic attack, also used by items and synergies that grant extra ones. */
  normal(u: Unit, t: Unit, pow = 1, c: Cast = NORMAL) {
    let amt = u.coef * 20 * pow / 1.2;
    if (u.role === 'melee' || u.boss) {
      // Three-hit chain: two quick, one that lands.
      const n = u.mem.combo = ((u.mem.combo ?? -1) + 1) % 3, k = angTo(u, t), big = n === 2, charge = !u.mem.charged && this.t < 7; u.mem.charged = 1;
      this.ev.push({ k: 'swing', id: u.id, heavy: big || u.mass > 1.9, n }); amt *= big ? 1.3 : 0.85; if (!u.boss) { u.vx += Math.cos(k) * 150; u.vy += Math.sin(k) * 150; }
      if (dist(u, t) < u.range + t.r + 70) { this.hit(u, t, amt, u.el, c, { heavy: charge ? 1 : big ? 0.7 : 0.3, kb: charge && !u.boss ? (u.team ? 60 : 120) : undefined, ang: k }); if (charge && !u.boss) this.ev.push({ k: 'slam', x: (u.x + t.x) / 2, y: (u.y + t.y) / 2, pow: 0.45 }); const f = big ? 120 : 45; if (!t.boss && !t.immuneKb) { t.kx += Math.cos(k) * f / t.mass; t.ky += Math.sin(k) * f / t.mass; } }
    }
    else this.shot(u, t, u.cls ?? u.arch ?? 'bolt', u.el, u.cls === 'hunter' ? 1500 : 900, q => this.hit(u, q, amt, u.el, c));
  }
  danger(u: Unit) { let worst: Tele | null = null; for (const q of this.teles) if (q.team !== u.team && !q.done && q.T - q.t > 0.3 && this.inside(q, u, 14) && (!worst || q.t < worst.t)) { if (u.noDodge.has(q.id)) continue; if (!u.mem['d' + q.id]) { u.mem['d' + q.id] = 1; if (this.rng.next() > (u.cls === 'anchor' ? 0.35 : u.cls === 'harrier' ? 0.92 : 0.74)) { u.noDodge.add(q.id); continue; } } worst = q; } return worst; }
  escape(q: Tele, u: Unit) { if (q.shape === 'line') { const s = -(u.x - q.x) * Math.sin(q.ang) + (u.y - q.y) * Math.cos(q.ang) >= 0 ? 1 : -1; return q.ang + s * Math.PI / 2; } if (q.shape === 'cone') { const d = angDiff(q.ang, angTo(q, u)); return angTo(q, u) + (d >= 0 ? 1 : -1) * Math.PI / 2; } if (q.shape === 'ring') { const d = dist(q, u); return d - q.r2 < q.r - d ? angTo(u, q) : angTo(q, u); } return dist(q, u) < 4 ? u.id : angTo(q, u); }
  steer(u: Unit, mul: number) {
    const s = u.st, slow = 1 - Math.min(0.8, this.val(u, 'slow')), hero = u.team === 0, base = u.s.ms * (u.boss ? 1.35 : PACE); let wx = 0, wy = 0, sp = base * mul * (1 + this.val(u, 'haste') * 0.6) * slow; if (s.root) sp = 0; const t = u.target;
    const dg = hero ? this.danger(u) : null; const D = u.cls ? DASH[u.cls] : null, ready = !!D && u.dash >= 1 && u.dashCd <= 0 && !u.act && !s.root;
    if (dg && !s.root) { const a = this.escape(dg, u); wx = Math.cos(a); wy = Math.sin(a); sp = Math.max(sp, base * 0.9 * slow); if (dg.t < 0.7 && ready && this.dashMove(u, u.x + wx * Math.min(D!.d, 210), u.y + wy * Math.min(D!.d, 210))) return; }
    else if (u.goal && u.goal.t > this.t) { const d = Math.hypot(u.goal.x - u.x, u.goal.y - u.y); if (d < 22) u.goal = undefined; else { wx = (u.goal.x - u.x) / d; wy = (u.goal.y - u.y) / d; if (d > 150 && ready && this.dashMove(u, u.goal.x, u.goal.y)) return; } }
    else if (t) {
      const d = dist(u, t), a = angTo(u, t), rng = u.range * (1 + u.s.range) + t.r; const beh = hero ? this.behavior : 'aggressive'; u.strafeT -= DT; if (u.strafeT <= 0) { u.strafeT = 0.9 + this.rng.next() * 1.5; u.strafe = this.rng.chance(0.5) ? 1 : -1; }
      if (u.role === 'melee' || u.boss) {
        const stop = u.r + t.r + 6; if (this.t < 1.8 && !u.mem.charged && !u.boss) sp *= 1.4;
        if (d > stop) {
          // Come in from an open side instead of queueing behind friends.
          const off = u.boss ? 0 : (((u.id * 2.399) % 2.4) - 1.2) * clamp((d - stop - 30) / 220, 0, 1), g = a + Math.PI + off, ax = t.x + Math.cos(g) * stop, ay = t.y + Math.sin(g) * stop, q = Math.hypot(ax - u.x, ay - u.y) || 1; wx = (ax - u.x) / q; wy = (ay - u.y) / q;
          if (ready && beh !== 'cautious' && d > (D!.mode === 'leap' ? 150 : 110) && d < D!.d + 190 && (D!.n === 1 || u.dash > 1 || d > 220) && this.dashMove(u, t.x - Math.cos(a) * stop, t.y - Math.sin(a) * stop)) return;
          if (!hero && !u.boss && !u.act && !s.root && this.t > 0.9 && d > 75 && d < 210 && (u.ai.lunge ?? 0) < this.t && u.mass < 2) { const light = u.mass < 1; u.ai.lunge = this.t + (light ? 2.1 : 3.4) * (0.8 + this.rng.next() * 0.6); if (light) this.leapTo(u, ax, ay, 26 + d * 0.16, 0.16 + d / 1100, () => { u.atkCd = Math.min(u.atkCd, 0.05); }); else this.dashTo(u, ax, ay, 760); return; }
        } else { const k = u.strafe * (u.boss ? 0.12 : u.mass > 1.9 ? 0.2 : 0.42); wx = -Math.sin(a) * k; wy = Math.cos(a) * k; }
        if (hero && beh === 'cautious') sp *= 0.8;
      } else {
        const want = rng * (beh === 'cautious' ? 0.95 : 0.8), near = this.nearest(this.foes(u), u), nd = near ? dist(near, u) : 999, kite = hero ? (beh === 'cautious' ? 210 : 150) : (u.ai.kite ?? 90) * 1.15, spare = ready && u.dash > 1;
        if (nd < kite && near) {
          const k = angTo(near, u); wx = Math.cos(k) - Math.sin(k) * u.strafe * 0.7; wy = Math.sin(k) + Math.cos(k) * u.strafe * 0.7; if (hero) sp *= 0.92;
          if (hero && nd < 96 && ready) { const p = this.safeSpot(u, Math.min(D!.d, 260)); if (this.dashMove(u, p.x, p.y)) return; }
          if (!hero && nd < 90 && !u.act && !s.root && (u.ai.hop ?? 0) < this.t && u.s.ms) { u.ai.hop = this.t + 4 + this.rng.next() * 2; this.dashTo(u, u.x + (Math.cos(k) - Math.sin(k) * u.strafe * 0.8) * 95, u.y + (Math.sin(k) + Math.cos(k) * u.strafe * 0.8) * 95, 720); return; }
        } else if (d > want) { wx = Math.cos(a) - Math.sin(a) * u.strafe * 0.25; wy = Math.sin(a) + Math.cos(a) * u.strafe * 0.25; if (spare && d > want + 70 && D!.mode !== 'blink' && this.dashMove(u, u.x + wx * D!.d, u.y + wy * D!.d)) return; }
        else {
          const k = u.strafe * (u.cls === 'harrier' ? 0.95 : hero ? 0.6 : 0.5); wx = -Math.sin(a) * k; wy = Math.cos(a) * k; if (d < want * 0.7) { wx -= Math.cos(a) * 0.6; wy -= Math.sin(a) * 0.6; }
          // Harriers never stop: skip around to the target's back. Conduits re-angle now and then.
          if (spare && (u.cls === 'harrier' || u.cls === 'conduit') && (u.mem.skip ?? 0) < this.t) { u.mem.skip = this.t + (u.cls === 'harrier' ? 0.55 : 2.2) + this.rng.next() * 0.7; const g = angTo(t, u) + u.strafe * (u.cls === 'harrier' ? 0.75 : 0.6), R = clamp(d, 120, want); if (this.dashMove(u, t.x + Math.cos(g) * R, t.y + Math.sin(g) * R)) return; }
        }
        if (u.cls === 'sustainer' && spare) { const h = this.hurtMost(this.allies(u, false)); if (h && h.hp < h.s.hp * 0.5 && dist(h, u) > 230 && this.dashMove(u, h.x - 70, h.y)) return; }
      }
      if (hero && beh === 'cautious' && u.hp < u.s.hp * 0.35 && u.role !== 'melee') { wx -= 0.8; }
      if (hero) { const gap = beh === 'spread' ? 190 : 92; for (const o of this.units) if (o !== u && o.alive && o.team === 0) { const q = dist(o, u); if (q < gap && q > 0.1) { const k = (1 - q / gap) * 0.9; wx += (u.x - o.x) / q * k; wy += (u.y - o.y) / q * k; } } }
    }
    for (const p of this.props) if (p.alive) { const dx = u.x - p.x, dy = u.y - p.y, d = Math.hypot(dx, dy), R = p.r + u.r + 42; if (d < R && d > 0.1) { const k = (1 - d / R) * 2.4, sd = wx * -dy + wy * dx >= 0 ? 1 : -1; wx += dx / d * k * 0.5 - dy / d * k * sd; wy += dy / d * k * 0.5 + dx / d * k * sd; } }
    const e = 80; if (u.x < -W + e) wx += 0.9; if (u.x > W - e) wx -= 0.9; if (u.y < -H + e) wy += 0.9; if (u.y > H - e) wy -= 0.9;
    const m = Math.hypot(wx, wy); if (m > 1) { wx /= m; wy /= m; } const acc = u.boss ? 0.07 : u.mass > 1.6 ? 0.1 : 0.16; u.vx += (wx * sp - u.vx) * acc; u.vy += (wy * sp - u.vy) * acc;
    if (!u.act) { const f = t ? angTo(u, t) : Math.atan2(u.vy, u.vx); u.face = this.turn(u.face, f, u.boss ? 0.06 : 0.2); }
  }
  move(u: Unit) {
    if (u.leap) { const l = u.leap; l.t += DT; const k = Math.min(1, l.t / l.T); u.x = l.x0 + (l.x1 - l.x0) * k; u.y = l.y0 + (l.y1 - l.y0) * k; u.z = Math.sin(k * Math.PI) * l.h; u.vx = (l.x1 - l.x0) / l.T; u.vy = (l.y1 - l.y0) / l.T; if (k >= 1) { u.leap = undefined; u.z = 0; l.land(); } return; }
    if (u.dashT > 0) { u.dashT -= DT; u.x += u.dvx * DT; u.y += u.dvy * DT; u.vx = u.dvx * 0.25; u.vy = u.dvy * 0.25; if (u.dashTouch) for (const o of this.foes(u)) if (!u.touched!.has(o.id) && dist(u, o) < u.r + o.r + 8) { u.touched!.add(o.id); u.dashTouch(o); } if (u.dashT <= 0) { const e = u.dashEnd; u.dashEnd = undefined; u.dashTouch = undefined; e?.(); } }
    else { u.x += u.vx * DT; u.y += u.vy * DT; }
    if (u.vz || u.z > 0) { u.z += u.vz * DT; u.vz -= this.gravity * DT; if (u.z <= 0) { u.z = 0; u.vz = 0; } }
    const ks = Math.hypot(u.kx, u.ky); if (ks > 1) { u.x += u.kx * DT; u.y += u.ky * DT; const d = Math.exp(-KDRAG * DT); u.kx *= d; u.ky *= d; } else u.kx = u.ky = 0;
    const r = u.r; let wall = false; if (u.x < -W + r) { u.x = -W + r; if (u.kx < -260) wall = true; u.kx *= -0.35; } if (u.x > W - r) { u.x = W - r; if (u.kx > 260) wall = true; u.kx *= -0.35; } if (u.y < -H + r) { u.y = -H + r; if (u.ky < -260) wall = true; u.ky *= -0.35; } if (u.y > H - r) { u.y = H - r; if (u.ky > 260) wall = true; u.ky *= -0.35; }
    for (const p of this.props) if (p.alive) { const dx = u.x - p.x, dy = u.y - p.y, d = Math.hypot(dx, dy), R = p.r + r * 0.8; if (d < R && u.z < p.h) { const q = d || 1; u.x = p.x + dx / q * R; u.y = p.y + dy / q * R; const into = -(u.kx * dx + u.ky * dy) / q; if (into > 240) { if (p.kind === 'barrel') this.breakBarrel(p, this.units.find(o => o.id === u.kSrc) ?? null); wall = true; u.kx += dx / q * into * 1.4; u.ky += dy / q * into * 1.4; } } }
    if (wall) this.slam(u, null, ks);
  }
  collide() {
    const l = this.units; for (let i = 0; i < l.length; i++) { const a = l[i]; if (!a.alive || a.z > 40) continue; for (let j = i + 1; j < l.length; j++) { const b = l[j]; if (!b.alive || b.z > 40) continue; const dx = b.x - a.x, dy = b.y - a.y, R = (a.r + b.r) * 0.92, d2 = dx * dx + dy * dy; if (d2 >= R * R || d2 < 1e-4) continue; if (a.dashT > 0 || b.dashT > 0) continue; const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, over = (R - d) * 0.35, tm = a.mass + b.mass; a.x -= nx * over * b.mass / tm; a.y -= ny * over * b.mass / tm; b.x += nx * over * a.mass / tm; b.y += ny * over * a.mass / tm; const ra = a.kx * nx + a.ky * ny, rb = -(b.kx * nx + b.ky * ny); if (ra > 260 && a.team === b.team) this.slam(a, b, ra); else if (rb > 260 && a.team === b.team) this.slam(b, a, rb); } }
  }
  referee() {
    const e = this.live(1).filter(u => !u.mem.ghost).length; if (this.waveN < this.waves.length) { const w = this.waves[this.waveN]; if ((e <= this.waveKeep && this.t > 1) || this.t >= w.t) { this.waveN++; w.spawn(this); if (this.waveOf > 1) this.ev.push({ k: 'wave', n: this.waveN, of: this.waveOf }); return; } }
    if (!this.live(0).length) this.finish(false); else if (!e && this.waveN >= this.waves.length && !this.live(1).length) this.finish(true);
  }
  waveKeep = 1;
  finish(win: boolean) { this.over = true; this.win = win; this.teles = []; this.zones = this.zones.filter(z => z.team === 0); this.ev.push({ k: 'end', win }); }
  regroup(pts: { x: number; y: number }[]) { this.live(0).forEach((u, i) => { const p = pts[i]; if (p) u.goal = { x: p.x, y: p.y, t: this.t + 3.5 }; }); }
}
