import type { Arch, BossDef, EnemyDef, Pattern, Planet } from '../data/planets';
import { AFFIXES } from '../data/planets';
import { angTo, baseStats, dist, H, NORMAL, W, type Battle } from './battle';
import type { Cast, Elem, Unit } from './types';

interface A { hp: number; dmg: number; ms: number; as: number; r: number; mass: number; range: number; role: Unit['role']; armor?: number; back?: boolean; kite?: number; blurb: string }
export const ARCH: Record<Arch, A> = {
  swarm: { hp: 40, dmg: 6, ms: 205, as: 1.05, r: 13, mass: 0.6, range: 34, role: 'melee', blurb: 'Fast and fragile. Arrives in numbers.' },
  grunt: { hp: 92, dmg: 9, ms: 158, as: 0.85, r: 17, mass: 1, range: 40, role: 'melee', armor: 2, blurb: 'Steady front-line fighter.' },
  brute: { hp: 250, dmg: 17, ms: 112, as: 0.55, r: 27, mass: 2.6, range: 52, role: 'melee', armor: 6, blurb: 'Winds up a floor slam that throws everyone around it.' },
  charger: { hp: 130, dmg: 10, ms: 165, as: 0.8, r: 19, mass: 1.5, range: 42, role: 'melee', armor: 3, blurb: 'Charges down a marked lane and bowls heroes over.' },
  leaper: { hp: 74, dmg: 9, ms: 200, as: 1, r: 15, mass: 0.8, range: 38, role: 'melee', back: true, blurb: 'Leaps over the front line onto your back row.' },
  gunner: { hp: 68, dmg: 8, ms: 150, as: 0.8, r: 15, mass: 0.9, range: 270, role: 'ranged', kite: 110, blurb: 'Keeps its distance and shoots.' },
  sniper: { hp: 60, dmg: 7, ms: 140, as: 0.5, r: 15, mass: 0.9, range: 380, role: 'ranged', kite: 170, back: true, blurb: 'Lines up a piercing shot through the whole crew.' },
  mortar: { hp: 78, dmg: 6, ms: 120, as: 0.45, r: 18, mass: 1.2, range: 360, role: 'ranged', kite: 130, blurb: 'Lobs shells onto marked ground.' },
  bulwark: { hp: 190, dmg: 9, ms: 118, as: 0.6, r: 22, mass: 2.2, range: 46, role: 'melee', armor: 5, blurb: 'Its front plate blocks 60%. Flanks and stuns get through.' },
  mender: { hp: 66, dmg: 4, ms: 150, as: 0.5, r: 15, mass: 0.8, range: 240, role: 'support', kite: 180, blurb: 'Repairs the most damaged enemy.' },
  warder: { hp: 88, dmg: 5, ms: 135, as: 0.5, r: 17, mass: 1.1, range: 240, role: 'support', kite: 170, blurb: 'Shields the enemies around it.' },
  bomber: { hp: 44, dmg: 5, ms: 190, as: 0.8, r: 15, mass: 0.7, range: 36, role: 'melee', blurb: 'Runs in and detonates.' },
  caster: { hp: 82, dmg: 7, ms: 135, as: 0.6, r: 16, mass: 0.9, range: 290, role: 'ranged', kite: 140, blurb: 'Leaves burning, freezing or toxic ground under your crew.' },
  beamer: { hp: 125, dmg: 7, ms: 125, as: 0.6, r: 19, mass: 1.3, range: 250, role: 'ranged', kite: 90, armor: 2, blurb: 'Sweeps a beam across a wide arc.' },
  turret: { hp: 135, dmg: 6, ms: 0, as: 1, r: 19, mass: 6, range: 380, role: 'ranged', armor: 4, blurb: 'Rooted in place. Fires in bursts.' },
};
const COL: Record<Elem, number> = { phys: 0xff5a3c, burn: 0xff7a1a, cryo: 0x7fe0ff, shock: 0xffe14a, poison: 0xa6ff3d, void: 0xc05bff };
const X: Cast = { ...NORMAL, kind: 'ability' };
/** Shared growth curve: every enemy of the same threat level uses it, wherever it appears. */
export const hpScale = (l: number) => 1.12 + 0.165 * l + 0.0165 * l * l; export const dmgScale = (l: number) => 1.02 + 0.095 * l + 0.0032 * l * l;

/** The four dials for fight length and danger. */
export const FOE = { hp: 1.8, dmg: 0.64, bossHp: 1.5, bossDmg: 0.86 };
export function blank(b: Battle, team: 0 | 1, x: number, y: number): Unit {
  return { id: b.nid++, team, name: '', key: '', role: 'melee', x, y, z: 0, vx: 0, vy: 0, vz: 0, kx: 0, ky: 0, kSrc: 0, kDmg: 0, kStun: 0, kHits: 0, r: 17, mass: 1, face: team ? Math.PI : 0, s: baseStats(), hp: 100, shield: 0, shieldT: 0, range: 40, el: 'phys', coef: 0.5, atkCd: 0.3 + b.rng.next() * 0.5, wind: 0, windT: 0, act: '', recover: 0, target: null, retarget: 0, st: {}, abilities: [], od: 0, gcd: 0.4 + b.rng.next() * 0.5, dash: 0, dashCd: 1 + b.rng.next() * 2, dashT: 0, dvx: 0, dvy: 0, strafe: b.rng.chance(0.5) ? 1 : -1, strafeT: 1, home: { x, y }, alive: true, boss: false, elite: false, affixes: [], poise: 0, poiseMax: 0, ai: {}, immuneKb: false, born: b.t, scale: 1, mem: {}, stats: { dealt: 0, taken: 0, healed: 0, shielded: 0, kills: 0 }, react: 0, phase: 0, noDodge: new Set(), critFlat: 0 };
}
export function spawnEnemy(b: Battle, p: Planet, d: EnemyDef, level: number, x: number, y: number, o: { elite?: boolean; affix?: string[]; hpMul?: number; summoned?: boolean; dmg?: number; from?: Planet } = {}): Unit {
  const a = ARCH[d.arch], u = blank(b, 1, x, y), src = o.from ?? p; const el = o.elite ? 1 : 0;
  Object.assign(u, { name: d.name, key: d.key, arch: d.arch, role: a.role, r: a.r * (el ? 1.3 : 1) * Math.sqrt(d.scale), mass: a.mass * (el ? 1.7 : 1), range: a.range, coef: a.dmg / 20, el: a.role !== 'melee' || d.arch === 'bomber' ? src.el : b.rng.chance(0.4) ? src.el : 'phys', scale: d.scale * (el ? 1.35 : 1), elite: !!el, rig: d.rig, summoned: o.summoned, affixes: o.affix ?? [] });
  u.s.hp = Math.round(a.hp * FOE.hp * hpScale(level) * (el ? 3.1 : 1) * (o.hpMul ?? 1)); u.hp = u.s.hp; u.s.power = 20 * FOE.dmg * dmgScale(level) * (el ? 1.2 : 1) * (o.dmg ?? 1); u.s.armor = (a.armor ?? 0) + level * 0.35; u.s.ms = a.ms * (el ? 0.95 : 1); u.s.as = a.as; u.s.crit = 0; u.s.evasion = 0; u.ai = { back: a.back ? 1 : 0, kite: a.kite ?? 90, cd: 1.6 + b.rng.next() * 2.2, level }; if (el) u.poiseMax = 95; if (d.arch === 'bulwark' || u.affixes.includes('shielded')) u.mem.front = 1; if (d.arch === 'turret') u.immuneKb = true;
  b.units.push(u); b.ev.push({ k: 'spawn', id: u.id }); for (const f of b.hooks.spawn) f(u); return u;
}
export function spawnBoss(b: Battle, p: Planet, level: number, asc = 0): Unit {
  const d = p.boss, u = blank(b, 1, 330, 0); Object.assign(u, { name: d.name, key: d.key, role: 'boss', boss: true, r: d.r, mass: 14, range: d.range, coef: 13 / 20, el: d.el, scale: d.scale, rig: d.rig });
  u.s.hp = Math.round(d.hp * FOE.bossHp * hpScale(level) * 1.22); u.hp = u.s.hp; u.s.power = 20 * FOE.bossDmg * dmgScale(level) * (0.76 + Math.min(0.12, level * 0.008)); u.s.armor = 6 + level * 0.4; u.s.ms = d.ms; u.s.as = 0.62; u.s.crit = 0; u.s.evasion = 0; u.poiseMax = 170 + level * 9; u.ai = { cd: 2.4, i: 0, level, kite: 0, asc, back: 0 }; b.units.push(u); b.ev.push({ k: 'spawn', id: u.id }); for (const f of b.hooks.spawn) f(u); return u;
}

/** Announce, wait, then strike. Everything enemies do beyond a basic attack goes through here. */
function windup(b: Battle, u: Unit, t: number, fn: () => void, pose = 'special') { u.act = 'special'; u.wind = u.windT = t; u.actT = u.target; u.pose = pose; u.actFn = fn; }
const strike = (b: Battle, u: Unit, q: Parameters<Battle['teleHits']>[0], dmg: number, el: Elem, o = {}) => { for (const h of b.teleHits(q)) b.hit(u, h, dmg, el, X, { ang: angTo(q, h), ...o }); };
function circle(b: Battle, u: Unit, x: number, y: number, r: number, t: number, dmg: number, el: Elem, o: Record<string, unknown> = {}, after?: () => void) { const q = b.tele(u, { shape: 'circle', x, y, r, t, color: COL[el], fire: () => { b.ev.push({ k: 'boom', x, y, r, el, pow: Math.min(1, dmg / 40) }); strike(b, u, q, dmg, el, o); after?.(); } }); return q; }
function lane(b: Battle, u: Unit, x: number, y: number, ang: number, len: number, w: number, t: number, dmg: number, el: Elem, o: Record<string, unknown> = {}) { const q = b.tele(u, { shape: 'line', x, y, ang, r: len, w, t, color: COL[el], fire: () => { b.ev.push({ k: 'line', x, y, ang, len, w, el }); strike(b, u, q, dmg, el, { ...o, ang }); } }); return q; }
function wedge(b: Battle, u: Unit, ang: number, r: number, half: number, t: number, dmg: number, el: Elem, o: Record<string, unknown> = {}) { const q = b.tele(u, { shape: 'cone', x: u.x, y: u.y, ang, r, half, t, color: COL[el], fire: () => { b.ev.push({ k: 'cone', x: u.x, y: u.y, ang, half, r, el }); strike(b, u, q, dmg, el, o); } }); return q; }
function pool(b: Battle, u: Unit, x: number, y: number, r: number, t: number, dmg: number, el: Elem) { b.zone(u, { x, y, r, t, every: 0.6, kind: el === 'burn' ? 'fire' : el === 'poison' ? 'goo' : el === 'cryo' ? 'frost' : 'rift', el, fn: z => { for (const o of b.near(b.foes(u), z.x, z.y, z.r)) if (o.z < 30) { b.hit(u, o, dmg, el, X); if (el === 'cryo') b.add(o, 'slow', 0.8, 0.3, u); } } }); }

function affix(b: Battle, u: Unit) {
  for (const a of u.affixes) {
    const k = 'af_' + a; u.ai[k] = (u.ai[k] ?? 2 + b.rng.next() * 2) - 1 / 60;
    if (u.ai[k] > 0) { if (a === 'leech' && b.tick % 30 === 0) { const h = b.nearest(b.foes(u), u); if (h && dist(h, u) < 300) { b.arc(u, h, 'void', 4, true, 0.55); b.hit(u, h, 3.5, 'void', X); b.heal(u, u, u.s.hp * 0.007, X, true); } } continue; }
    if (a === 'stormcaller') { u.ai[k] = 7; const q = b.tele(u, { shape: 'ring', x: u.x, y: u.y, r: 230, r2: 85, t: 1.4, cancel: true, color: COL.shock, fire: () => { b.ev.push({ k: 'boom', x: q.x, y: q.y, r: 230, el: 'shock', pow: 0.8 }); strike(b, u, q, 20, 'shock'); } }); }
    if (a === 'warcaller') { u.ai[k] = 10; windup(b, u, 1.2, () => { b.word(u, 'WARCRY', AFFIXES.warcaller.color, true); for (const o of b.near(b.allies(u), u.x, u.y, 300)) { b.add(o, 'empower', 6, 0.3, u); b.add(o, 'haste', 6, 0.3, u); } }, 'raise'); }
    if (a === 'warden') { u.ai[k] = 9; for (const o of b.near(b.allies(u, false), u.x, u.y, 280)) { b.arc(u, o, 'cryo', 3, true, 0.4); b.giveShield(u, o, o.s.hp * 0.16, 7, X, true); } }
  }
}
export function think(b: Battle, u: Unit) {
  if (u.boss) return bossThink(b, u);
  if (u.affixes.length) { affix(b, u); if (u.act) return; }
  const t = u.target; if (!t) { b.steer(u, 0.3); return; }
  const d = dist(u, t); if (!u.st.silence) u.ai.cd -= 1 / 60;
  if (u.ai.cd <= 0 && b.t > 1.2) {
    const cd = (n: number) => { u.ai.cd = n * (0.85 + b.rng.next() * 0.4); }; const el = u.el; const E = u.elite ? 1.25 : 1;
    switch (u.arch as Arch) {
      case 'brute': if (d < 130) { cd(6); const r = 105 * E; circle(b, u, u.x, u.y, r, 1.05, 24, el, { kb: 130, heavy: 1 }, () => b.ev.push({ k: 'slam', x: u.x, y: u.y, pow: 0.7 })); windup(b, u, 1.05, () => { }, 'slam'); return; } break;
      case 'charger': if (d > 110 && d < 440) { cd(6.5); const a = angTo(u, t); lane(b, u, u.x, u.y, a, 430, 52, 0.9, 0, el); windup(b, u, 0.9, () => { b.dashTo(u, u.x + Math.cos(a) * 420, u.y + Math.sin(a) * 420, 820, undefined, h => b.hit(u, h, 22, el, X, { kb: 140, ang: a, slam: 10, heavy: 1 })); }, 'dash'); return; } break;
      case 'leaper': { const q = b.foes(u).filter(o => o.role !== 'melee' && dist(o, u) < 520 && !o.st.fade).sort((p, r) => dist(p, u) - dist(r, u))[0] ?? t; const g = dist(u, q); if (g > 90) { cd(7); const x = q.x, y = q.y; circle(b, u, x, y, 66, 0.85, 17, el, { kb: 50 }); windup(b, u, 0.4, () => b.leapTo(u, x, y, 120, 0.45, () => { u.target = q; u.retarget = 2; }), 'dash'); return; } break; }
      case 'sniper': if (d < 460) { cd(4.6); const a = angTo(u, t); lane(b, u, u.x, u.y, a, 900, 26, 1.25, 27, el, { heavy: 1 }); u.face = a; windup(b, u, 1.25, () => { u.kx -= Math.cos(a) * 200; u.ky -= Math.sin(a) * 200; }, 'aim'); return; } break;
      case 'mortar': if (d < 480) { cd(4.8); b.repeat(u.elite ? 4 : 2, 0.28, i => { const l = b.foes(u); if (!l.length || !u.alive) return; const q = i ? b.rng.pick(l) : t.alive ? t : l[0], x = q.x + q.vx * 0.3, y = q.y + q.vy * 0.3; b.lob(u, x, y, 'shell', el, () => { }, 1.15, 1.4); circle(b, u, x, y, 72 * E, 1.15, 17, el, { kb: 50 }); }); windup(b, u, 0.5, () => { }, 'throw'); return; } break;
      case 'mender': { const q = b.hurtMost(b.allies(u, false).filter(o => o.hp < o.s.hp * 0.9 && dist(o, u) < 420)); if (q) { cd(4); windup(b, u, 0.5, () => { b.arc(u, q, 'heal', 5, true, 0.5); b.heal(u, q, Math.max(18, q.s.hp * 0.13), X, true); }, 'raise'); return; } break; }
      case 'warder': { const l = b.near(b.allies(u, false), u.x, u.y, 280); if (l.length) { cd(7); windup(b, u, 0.7, () => { for (const o of l.slice(0, 5)) { b.arc(u, o, 'cryo', 3, true, 0.35); b.giveShield(u, o, 16 * u.s.power / 20 + o.s.hp * 0.05, 6, X, true); } }, 'raise'); return; } break; }
      case 'bomber': if (d < 84) { u.ai.cd = 99; circle(b, u, u.x, u.y, 95, 0.75, 26, el, { kb: 120, heavy: 1 }).follow = true; windup(b, u, 0.76, () => { if (u.alive) { u.alive = false; u.hp = 0; b.ev.push({ k: 'death', id: u.id, kx: 0, ky: 0, el }); } }, 'raise'); return; } break;
      case 'caster': if (d < 380) { cd(6.2); const x = t.x, y = t.y; circle(b, u, x, y, 82 * E, 1.15, 13, el, {}, () => pool(b, u, x, y, 82 * E, 3.6, 5, el)); windup(b, u, 0.7, () => { }, 'raise'); return; } break;
      case 'beamer': if (d < 330) { cd(6); const a = angTo(u, t); wedge(b, u, a, 320, 0.5, 1.1, 0, el); windup(b, u, 1.1, () => { const hit = new Set<number>(); b.repeat(10, 0.05, i => { if (!u.alive) return; const g = a - 0.5 + i * 0.11; u.face = g; b.arc(u, { x: u.x + Math.cos(g) * 320, y: u.y + Math.sin(g) * 320 }, el, 6, true, 0.1); for (const o of b.inLine(b.foes(u), u.x, u.y, g, 320, 34)) if (!hit.has(o.id) && o.dashT <= 0) { hit.add(o.id); b.hit(u, o, 20, el, X); } }); }, 'aim'); return; } break;
      case 'gunner': if (u.elite && d < 330) { cd(5); b.repeat(5, 0.12, () => { const l = b.foes(u); if (u.alive && l.length) { const q = b.rng.pick(l); b.shot(u, q, 'bolt', el, 760, h => b.hit(u, h, 8, el, X)); } }); return; } break;
      case 'turret': cd(4); b.repeat(u.elite ? 7 : 4, 0.13, () => { if (u.alive && u.target?.alive && !u.st.stun) b.shot(u, u.target, 'bolt', el, 800, h => b.hit(u, h, 5.5, el, NORMAL)); }); break;
      case 'bulwark': if (d < 100) { cd(6); const a = angTo(u, t); wedge(b, u, a, 120, 0.7, 0.85, 14, 'phys', { kb: 120, stun: 0.4 }); windup(b, u, 0.85, () => { }, 'slam'); return; } break;
    }
    if (u.ai.cd <= 0) u.ai.cd = 0.4;
  }
  b.tryAttack(u); if (u.arch !== 'turret') b.steer(u, 1); else { u.vx = u.vy = 0; u.face = b.turn(u.face, angTo(u, t), 0.1); }
}

// ---------------------------------------------------------------- bosses
function runPattern(b: Battle, u: Unit, p: Pattern, rage: number) {
  const f = b.foes(u); if (!f.length) return 1; const t = u.target ?? f[0], a = angTo(u, t), el = u.el, fast = 1 - rage * 0.08; const T = (s: number) => s * fast; const spread = b.rng.shuffle(f);
  switch (p) {
    case 'nova': circle(b, u, u.x, u.y, 215, T(1.5), 32, el, { kb: 170, slam: 12, heavy: 1 }, () => b.ev.push({ k: 'slam', x: u.x, y: u.y, pow: 1.2 })); windup(b, u, T(1.5), () => { }, 'slam'); return 2.4;
    case 'donut': { const q = b.tele(u, { shape: 'ring', x: u.x, y: u.y, r: 420, r2: 150, t: T(1.9), color: COL[el], fire: () => { b.ev.push({ k: 'boom', x: u.x, y: u.y, r: 420, el, pow: 1 }); strike(b, u, q, 36, el, { heavy: 1 }); } }); windup(b, u, T(1.9), () => { }, 'raise'); return 2.6; }
    case 'cone': wedge(b, u, a, 330, 0.62, T(1.25), 34, el, { kb: 150, slam: 12, heavy: 1 }); windup(b, u, T(1.25), () => { }, 'slam'); if (rage) b.after(T(1.25) + 0.25, () => { if (u.alive && !u.st.broken) wedge(b, u, angTo(u, u.target ?? t), 330, 0.62, T(0.9), 28, el, { kb: 120 }); }); return 2.6 + rage * 0.4;
    case 'lanes': { const n = 3 + rage; const vert = b.rng.chance(0.5); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * (vert ? 230 : 165) + b.rng.range(-30, 30); if (vert) lane(b, u, o, -H, Math.PI / 2, H * 2, 84, T(1.5) + i * 0.12, 27, el, { kb: 60 }); else lane(b, u, W, o, Math.PI, W * 2, 84, T(1.5) + i * 0.12, 27, el, { kb: 60 }); } windup(b, u, T(1.5), () => { }, 'raise'); return 2.7; }
    case 'rain': b.repeat(5 + rage * 2, 0.24, i => { const l = b.foes(u); if (!u.alive || !l.length) return; const q = i % 2 ? b.rng.pick(l) : spread[i % spread.length]; const x = (q.alive ? q.x : 0) + b.rng.range(-60, 60), y = (q.alive ? q.y : 0) + b.rng.range(-60, 60); circle(b, u, x, y, 82, T(1.2), 24, el, { kb: 60 }); b.lob(u, x, y, 'shell', el, () => { }, T(1.2), 1.8); }); windup(b, u, 0.9, () => { }, 'throw'); return 3;
    case 'charge': b.repeat(1 + rage, 1.7, () => { if (!u.alive || u.st.broken) return; const l = b.foes(u); if (!l.length) return; const q = b.rng.pick(l), g = angTo(u, q); lane(b, u, u.x, u.y, g, 780, u.r * 1.9, T(1.1), 0, el); windup(b, u, T(1.1), () => b.dashTo(u, u.x + Math.cos(g) * 700, u.y + Math.sin(g) * 700, 900, () => b.ev.push({ k: 'slam', x: u.x, y: u.y, pow: 1 }), h => b.hit(u, h, 34, el, X, { kb: 200, ang: g + (b.rng.chance(0.5) ? 0.8 : -0.8), slam: 14, heavy: 1.4 })), 'dash'); }); return 2.6 + rage * 1.7;
    case 'summon': { const s = b.summon; if (!s) return 0.6; b.word(u, 'REINFORCEMENTS', '#ff8a7a', true); windup(b, u, 0.9, () => { for (let i = 0; i < 3 + rage; i++) s(u.x + b.rng.range(-160, 60), b.rng.range(-260, 260)); }, 'raise'); return 3.2; }
    case 'beam': { const s = b.rng.chance(0.5) ? 1 : -1, g0 = a - s * 0.95; wedge(b, u, a, 760, 1.0, T(1.5), 0, el); windup(b, u, T(1.5), () => { const last = new Map<number, number>(); u.act = 'special'; u.wind = u.windT = 1.7; u.actFn = () => { }; b.repeat(34, 0.05, i => { if (!u.alive || u.st.broken) return; const g = g0 + s * i * 0.058; u.face = g; u.actT = null; b.arc({ x: u.x, y: u.y, z: 60 }, { x: u.x + Math.cos(g) * 1100, y: u.y + Math.sin(g) * 1100 }, el, 15, true, 0.09); for (const o of b.inLine(b.foes(u), u.x, u.y, g, 1100, 46)) if ((last.get(o.id) ?? -9) < b.t - 0.5 && o.dashT <= 0) { last.set(o.id, b.t); b.hit(u, o, 26, el, X, { heavy: 0.8 }); } }); }, 'aim'); return 4.2; }
    case 'barrage': b.repeat(14 + rage * 4, 0.11, () => { const l = b.foes(u); if (u.alive && l.length && !u.st.broken) b.shot(u, b.rng.pick(l), 'bolt', el, 720, h => b.hit(u, h, 6, el, X), 1.3); }); windup(b, u, 1.6, () => { }, 'aim'); return 2.8;
    case 'cross': { const o = b.rng.next() * 3.14, n = 4 + rage; const go = (off: number, dmg: number) => { for (let i = 0; i < n; i++) lane(b, u, u.x, u.y, off + i / n * 6.283, 900, 66, T(1.45), dmg, el, {}); }; go(o, 27); b.after(T(1.45) + 0.1, () => { if (u.alive && !u.st.broken) go(o + Math.PI / n, 25); }); windup(b, u, T(1.5), () => { }, 'raise'); return 4; }
    case 'waves': b.repeat(3 + (rage > 1 ? 1 : 0), 0.55, i => { if (!u.alive) return; const r1 = 150 + i * 135; const q = b.tele(u, { shape: 'ring', x: u.x, y: u.y, r: r1, r2: Math.max(0, r1 - 120), t: T(1.25), color: COL[el], fire: () => { b.ev.push({ k: 'boom', x: q.x, y: q.y, r: r1, el, pow: 0.6 }); strike(b, u, q, 25, el, { kb: 70 }); } }); }); windup(b, u, T(1.3), () => { }, 'slam'); return 3.6;
    case 'pools': for (const q of spread.slice(0, 3 + rage)) { const x = q.x, y = q.y; circle(b, u, x, y, 92, T(1.3), 18, el, {}, () => pool(b, u, x, y, 92, 5.5, 6, el)); } windup(b, u, 0.9, () => { }, 'raise'); return 2.7;
    case 'leap': b.repeat(1 + Math.min(2, rage), 1.45, () => { if (!u.alive || u.st.broken) return; const l = b.foes(u); if (!l.length) return; const q = l.sort((m, n) => dist(n, u) - dist(m, u))[0], x = q.x, y = q.y; circle(b, u, x, y, 128, T(1.15), 33, el, { kb: 150, heavy: 1.2 }, () => b.ev.push({ k: 'slam', x, y, pow: 1.1 })); windup(b, u, 0.55, () => b.leapTo(u, x, y, 260, T(0.58), () => { }), 'dash'); }); return 2.4 + rage * 1.3;
    case 'grip': { const q = b.rng.pick(f); b.arc(u, q, el, 7, true, 1); b.word(q, 'GRIPPED', '#ff7ab0'); windup(b, u, 0.9, () => { if (!q.alive || q.st.steady) return; b.hit(u, q, 14, el, X); q.kSrc = 0; const g = angTo(q, u); q.kx = Math.cos(g) * dist(q, u) * 4; q.ky = Math.sin(g) * dist(q, u) * 4; q.vz = 150; b.after(0.45, () => { if (u.alive) circle(b, u, u.x, u.y, 175, T(1.05), 32, el, { kb: 170 }); }); }, 'raise'); return 3; }
    case 'fan': { b.repeat(2 + rage, 0.5, j => { const l = b.foes(u); if (!u.alive || !l.length) return; const g = angTo(u, b.rng.pick(l)); for (let i = -2; i <= 2; i++) lane(b, u, u.x, u.y, g + i * 0.3 + (j % 2) * 0.15, 800, 40, T(1.1), 21, el); }); windup(b, u, 1.1, () => { }, 'aim'); return 3.2; }
  }
}
export const PHASE_LINES: Record<string, string> = { dread_admiral: 'ALL HANDS', catacomb_lion: 'THE HUNT TURNS', whitecrown_titan: 'AVALANCHE', king_kabloomb: 'THE KING SWELLS', crowned_lich: 'DEAD CHANNELS OPEN', finger_carousel: 'FASTER', vharos_the_bone_colossus: 'THE FURNACE WAKES', cathedral_of_eyes: 'EVERY EYE OPENS', vermilion_engine: 'SIX BARRELS HOT', the_crown: 'KNEEL' };
function bossThink(b: Battle, u: Unit) {
  const d = b.bossDef as BossDef, f = u.hp / u.s.hp, want = f < 0.33 ? 2 : f < 0.66 ? 1 : 0;
  if (u.phase < want) { u.phase = want; u.ai.cd = 2.2; b.ev.push({ k: 'phase', id: u.id, name: PHASE_LINES[u.key] ?? 'ENRAGED' }); u.act = ''; b.blast(u, u.x, u.y, 240, 8, u.el, X, { kb: 180 }); u.s.as *= 1.12; u.s.ms *= 1.1; b.after(0.9, () => { if (u.alive) u.ai.cd = runPattern(b, u, d.sig, u.phase) + 1.1; }); if (u.key === 'the_crown' && b.summon) for (let i = 0; i < 3; i++) b.summon(300, (i - 1) * 180); return; }
  u.ai.cd -= 1 / 60; if (u.ai.cd <= 0 && b.t > 1.4) { const l = d.patterns, p = u.ai.i % (l.length + 1) === l.length ? d.sig : l[u.ai.i % (l.length + 1)]; u.ai.i++; u.ai.cd = runPattern(b, u, p, Math.min(2, u.phase + (u.ai.asc >= 4 ? 1 : 0))) + 1.35 - u.phase * 0.3; return; }
  b.tryAttack(u); b.steer(u, 1);
}
