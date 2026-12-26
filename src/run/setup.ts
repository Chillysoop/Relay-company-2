import { ABILITIES, ULT } from '../data/abilities';
import { CLASSES, DASH, HEROES } from '../data/heroes';
import { ITEMS, RANK, SLOTS, type ItemInst, type Slot } from '../data/items';
import { AFFIXES, PLANETS, type Arch, type EnemyDef, type Planet } from '../data/planets';
import { RELICS } from '../data/relics';
import { FAMILIES, installCore, tierOf } from '../data/synergies';
import { Battle, H, PROC, W } from '../sim/battle';
import { ARCH, blank, spawnBoss, spawnEnemy, think } from '../sim/enemies';
import { Rng } from '../sim/rng';
import type { Priority, StatKey, Stats, Unit } from '../sim/types';

export interface HeroState { id: string; lvl: number; xp: number; hp: number; od: number; down: boolean; gear: Partial<Record<Slot, ItemInst>>; abilities: { id: string; mods: string[] }[]; ultMods: string[]; bonus: Partial<Stats>; pos: { x: number; y: number }; priority?: Priority; pending: number; rested?: number }
export type NodeKind = 'fight' | 'elite' | 'event' | 'bazaar' | 'medbay' | 'cache' | 'recruit' | 'boss';
export interface Encounter { planet: string; level: number; kind: 'fight' | 'elite' | 'boss'; seed: number; roster: { key: string; from: string; n: number; elite?: boolean; affix?: string[] }[][]; layout: number }

export function heroStats(h: HeroState): Stats {
  const c = CLASSES[HEROES[h.id].cls], b: Stats = { hp: c.hp, power: 20, armor: c.armor, barrier: 0, as: c.as, crit: 0.05, critMul: 1.6, range: 0, ms: c.ms, evasion: 0.03, lifesteal: 0, regen: 0, haste: 1, normal: 0, ability: 0, dmg: 0, dr: 0, heal: 0, shield: 0, knock: 0, od: 1, area: 0, burn: 0, cryo: 0, shock: 0, poison: 0, void: 0, phys: 0 };
  const add = (s: Partial<Stats>, k = 1) => { for (const q in s) { const key = q as StatKey; if (key === 'as') b.as += c.as * s.as! * k; else b[key] += s[key]! * k; } };
  if (c.bonus) add(c.bonus); add(h.bonus); for (const s of SLOTS) { const g = h.gear[s]; if (g) add(ITEMS[g.id].stats, RANK[g.rank]); }
  const l = h.lvl - 1; b.hp = Math.round(b.hp * (1 + 0.075 * l)); b.power *= 1 + 0.06 * l; return b;
}
export interface SynCount { key: string; n: number; tier: number }
export function countSynergies(hs: HeroState[]): SynCount[] {
  const m: Record<string, number> = {}; const add = (k: string) => { m[k] = (m[k] ?? 0) + 1; };
  for (const h of hs) { const d = HEROES[h.id]; add('class:' + d.cls); add('guild:' + d.guild); for (const a of h.abilities) add('disc:' + ABILITIES[a.id].disc); for (const s of SLOTS) { const g = h.gear[s]; const t = g && ITEMS[g.id].tag; if (t) add(t); } }
  return FAMILIES.filter(f => m[f.key]).map(f => ({ key: f.key, n: m[f.key], tier: tierOf(f, m[f.key]) })).sort((a, b) => b.tier - a.tier || b.n - a.n);
}
export function makeHero(b: Battle, h: HeroState): Unit {
  const d = HEROES[h.id], c = CLASSES[d.cls], u = blank(b, 0, h.pos.x, h.pos.y), s = heroStats(h);
  Object.assign(u, { name: d.name, key: d.id, heroId: d.id, cls: d.cls, guild: d.guild, role: c.melee ? 'melee' : d.cls === 'sustainer' ? 'support' : 'ranged', r: c.r, mass: c.mass, range: c.range, el: c.el, coef: c.coef, s, scale: 1, priority: h.priority, od: Math.min(90, h.od) });
  u.hp = Math.max(1, Math.round(s.hp * h.hp)); u.face = 0; u.abilities = h.abilities.map((a, i) => ({ id: a.id, mods: a.mods, def: ABILITIES[a.id], cd: a.mods.includes('opener') ? 0 : 1.2 + i * 1.4, uses: 0 })); u.ult = { id: ULT[d.cls], mods: h.ultMods, def: ABILITIES[ULT[d.cls]], cd: 0, uses: 0 };
  for (const q of SLOTS) { const g = h.gear[q]; if (g && ITEMS[g.id].el) u.el = ITEMS[g.id].el!; }
  u.dash = DASH[d.cls].n; u.dashCd = 0.12 + b.rng.next() * 0.35; b.units.push(u); return u;
}
const enemy = (p: Planet, key: string): EnemyDef => p.enemies.find(e => e.key === key) ?? p.enemies[0];

/** Compose a fight. Budget grows with threat; composition stays coherent (front, back, support). */
export function makeEncounter(rng: Rng, planet: string, level: number, kind: Encounter['kind'], asc: number, crew: number): Encounter {
  const p = PLANETS[planet], cost: Record<Arch, number> = { swarm: 0.6, grunt: 1.1, brute: 2.3, charger: 1.5, leaper: 1.2, gunner: 1.1, sniper: 1.3, mortar: 1.3, bulwark: 1.8, mender: 1.2, warder: 1.3, bomber: 0.8, caster: 1.4, beamer: 1.6, turret: 1.5 };
  const waves: Encounter['roster'] = []; const by = (f: (a: Arch) => boolean) => p.enemies.filter(e => f(e.arch)); const front = by(a => ARCH[a].role === 'melee' && a !== 'swarm' && a !== 'leaper' && a !== 'bomber'), sw = by(a => a === 'swarm' || a === 'bomber'), back = by(a => ARCH[a].role === 'ranged'), sup = by(a => ARCH[a].role === 'support'), dive = by(a => a === 'leaper' || a === 'charger');
  if (kind !== 'boss') {
    const size = crew <= 2 ? 0.62 : crew === 3 ? 0.82 : 1; const n = kind === 'elite' ? 2 : level < 1 ? 2 : level > 6 ? 3 : 2; let total = (10.4 + Math.min(8.4, level * 0.55)) * size * (kind === 'elite' ? 0.72 : 1); const extra = asc >= 3 && kind === 'fight' ? 1 : 0;
    const main = rng.pick(sw), f1 = rng.pick(front), b1 = rng.pick(back), special = level > 1 ? rng.pick(rng.chance(0.5) && sup.length ? sup : dive.length ? dive : back) : null;
    for (let w = 0; w < n + extra; w++) { let bud = total / n * (w === n ? 0.7 : 1); const m: Record<string, number> = {}; const add = (e: EnemyDef) => { const c = cost[e.arch]; if (bud < c * 0.6) return false; bud -= c; m[e.key] = (m[e.key] ?? 0) + 1; return true; }; if (special && w > 0) add(special); if (level > 0 || w > 0) add(f1); add(b1); let g = 0; while (bud > 0.35 && g++ < 14) add(rng.weighted([main, f1, b1, rng.pick(p.enemies)], e => e === main ? 3 : (m[e.key] ?? 0) > 1 ? 0.2 : 1)); waves.push(Object.entries(m).map(([key, k]) => ({ key, n: k, from: planet }))); }
    if (kind === 'elite') { const af = rng.sample(Object.keys(AFFIXES), (level > 9 ? 2 : 1) + (asc >= 1 ? 1 : 0)); const e = rng.pick([...front, ...back, ...dive]); waves[0].unshift({ key: e.key, n: 1, elite: true, affix: af, from: planet }); if (level > 8) { const e2 = rng.pick([...front, ...back]); waves[1].unshift({ key: e2.key, n: 1, elite: true, affix: rng.sample(Object.keys(AFFIXES), 1), from: planet }); } }
  }
  return { planet, level, kind, seed: Math.floor(rng.next() * 1e9), roster: waves, layout: Math.floor(rng.next() * 1e6) };
}
export interface BattleOpts { asc: number; relics: string[]; marks: number; items: number; behavior: Battle['behavior']; priority: Priority; best: number; overcharge?: boolean; meta?: { hp: number; dmg: number } }
export function makeBattle(enc: Encounter, crew: HeroState[], o: BattleOpts): Battle {
  const b = new Battle(enc.seed), p = PLANETS[enc.planet]; b.enemyThink = think; b.bossDef = p.boss; b.behavior = o.behavior; b.priority = o.priority; b.meta = { marks: o.marks, items: o.items, relics: o.relics.length, roster: crew.length }; b.tag = enc.kind; b.overtime = enc.kind === 'boss' ? 130 : enc.kind === 'elite' ? 70 : 55;
  const L = new Rng(enc.layout); const n = enc.kind === 'boss' ? Math.min(2, p.cover) : p.cover - 1; const place = (kind: 'rock' | 'barrel', r: number, h: number) => { for (let i = 0; i < 40; i++) { const x = L.range(-W * 0.5, W * 0.62), y = L.range(-H * 0.8, H * 0.8); if (Math.hypot(x + 380, y) < 170 || (enc.kind === 'boss' && Math.hypot(x - 330, y) < 170) || b.props.some(q => Math.hypot(q.x - x, q.y - y) < q.r + r + 70)) continue; b.props.push({ id: b.nid++, x, y, r, kind, hp: 1, alive: true, h }); return; } };
  for (let i = 0; i < n; i++) place('rock', L.range(24, 38), 200); for (let i = 0; i < p.barrels; i++) place('barrel', 14, 60);
  installCore(b); const units = crew.map(h => makeHero(b, h));
  if (o.meta) for (const u of units) { u.hp *= 1 + o.meta.hp; u.s.hp *= 1 + o.meta.hp; u.s.dmg += o.meta.dmg; }
  for (const c of countSynergies(crew)) if (c.tier) { const f = FAMILIES.find(q => q.key === c.key)!; const mem = units.filter(u => f.kind === 'class' ? u.cls === f.id : f.kind === 'guild' ? u.guild === f.id : true); f.run(b, mem.length ? mem : units.slice(0, 1), c.tier, units); }
  crew.forEach((h, i) => { for (const s of SLOTS) { const g = h.gear[s]; if (g) ITEMS[g.id].fx?.(b, units[i], RANK[g.rank], g); } });
  for (const r of o.relics) RELICS[r]?.fx?.(b, units);
  b.on('start', () => { for (const u of units) if (u.s.barrier > 0) b.giveShield(u, u, u.s.barrier, 20, PROC, true); });
  // Shared early-company easing: a two- or three-hero company meets lighter enemies until it has owned four.
  const ease = o.best <= 2 ? 0.68 : o.best === 3 ? 0.85 : 1, oc = o.overcharge ? 1.25 : 1, dmg = ease * oc * (1 + 0.02 * o.asc) * (o.asc >= 2 ? 1.08 : 1), hpM = ease * oc;
  const post = (u: Unit) => { if (o.asc >= 8) u.shield = u.s.hp * 0.15, u.shieldT = 99; law(p, b, u); };
  const wave = (row: Encounter['roster'][number], first: boolean) => { const list: { key: string; from: string; elite?: boolean; affix?: string[] }[] = []; for (const r of row) for (let i = 0; i < r.n; i++) list.push(r); list.forEach((r, i) => { const src = PLANETS[r.from], d = enemy(src, r.key), a = ARCH[d.arch]; const col = r.elite ? 250 : a.role === 'melee' ? 190 : 430; const x = (first ? col : 520) + b.rng.range(-50, 50), y = ((i + 0.5) / list.length - 0.5) * H * 1.5 + b.rng.range(-30, 30); const go = () => { const u = spawnEnemy(b, p, d, enc.level, x, y, { elite: r.elite, affix: r.affix, hpMul: hpM, dmg, from: src }); post(u); }; first ? go() : b.after(i * 0.12, go); }); };
  b.summon = (x, y) => { const d = b.rng.pick(p.enemies.filter(e => e.arch === 'swarm' || e.arch === 'grunt' || e.arch === 'gunner')); const u = spawnEnemy(b, p, d, Math.max(0, enc.level - 1), Math.max(-W + 40, Math.min(W - 40, x)), y, { summoned: true, hpMul: 0.8 * hpM, dmg }); post(u); };
  if (enc.kind === 'boss') { const u = spawnBoss(b, p, enc.level, o.asc); u.s.hp *= hpM * (o.asc >= 5 ? 1.1 : 1); u.hp = u.s.hp; u.s.power *= dmg; post(u); b.waveOf = 0; if (o.asc >= 10 && p.id === 'worldfall') { u.s.hp *= 1.35; u.hp = u.s.hp; } }
  else { wave(enc.roster[0], true); b.waveN = 0; b.waveKeep = 2; b.waveOf = enc.roster.length; b.waves = enc.roster.slice(1).map((r, i) => ({ t: 13 * (i + 1), spawn: () => wave(r, false) })); }
  // Affix deaths
  b.on('kill', h => { const d = h.dst; if (d.team !== 1) return; if (d.affixes.includes('volatile')) { const q = b.tele(d, { x: d.x, y: d.y, r: 150, t: 1.5, cancel: false, color: 0xff8a3d, fire: () => { b.ev.push({ k: 'boom', x: d.x, y: d.y, r: 150, el: 'burn', pow: 1 }); for (const o of b.teleHits(q)) b.hit(d, o, 26, 'burn', PROC, { kb: 140, heavy: 1 }); } }); } if (d.affixes.includes('splitter')) { const def = p.enemies.find(e => e.key === d.key) ?? PLANETS[enc.planet].enemies[0]; for (const s of [-1, 1]) { const u = spawnEnemy(b, p, { ...def, scale: def.scale * 0.85 }, enc.level, d.x, d.y + s * 30, { hpMul: hpM * 0.8, dmg, summoned: true }); u.ky = s * 500; u.vz = 200; } } if (p.id === 'haunted' && !d.boss && !d.mem.rose && !d.summoned) { const w = b.waveN; if (b.meta.relics >= 0 && (b as unknown as { rw?: number }).rw !== w) { (b as unknown as { rw?: number }).rw = w; b.after(1.4, () => { if (b.over && b.win) return; const def = p.enemies.find(e => e.key === d.key); if (def) { const u = spawnEnemy(b, p, def, enc.level, d.x, d.y, { hpMul: 0.35 * hpM, dmg, summoned: true }); u.mem.rose = 1; b.word(u, 'RISES', '#6affd0'); } }); } } });
  for (const u of units) law(p, b, u); if (p.id === 'coast') { let s = 1; b.on('tick', () => { if (b.tick % 720 === 0) { s = -s; b.ev.push({ k: 'word', x: 0, y: 0, text: 'HIGH TIDE', color: '#3fe0ff', big: true }); for (const u of b.live()) if (!u.boss && !u.immuneKb) { u.ky += s * 620 / Math.sqrt(u.mass); u.kSrc = 0; } } }); }
  return b;
}
function law(p: Planet, b: Battle, u: Unit) {
  if (p.id === 'canyon' && u.range > 100) u.s.range -= 0.1; if (p.id === 'frost') u.s.knock += 0.35; if (p.id === 'fungal' && !u.boss) u.s.regen += u.s.hp * 0.006; if (p.id === 'thumb') { u.s.ms *= 0.9; u.mass *= 1.1; }
  if (p.id === 'furnace' && !b.mark.furnace) { b.mark.furnace = 1; b.on('status', (d, id) => { if (id === 'burn' && d.st.burn) d.st.burn.t = Math.max(d.st.burn.t, 8); }); }
  if (p.id === 'eclipse' && !b.mark.eclipse) { b.mark.eclipse = 1; b.on('pre', h => h.dst.z > 14 && !h.dst.leap ? 0.2 : 0); b.gravity = 520; } if (p.id === 'apocalypse') b.shotSpeed = 1.3;
}
