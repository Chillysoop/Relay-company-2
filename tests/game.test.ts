import { describe, expect, it } from 'vitest';
import { ABILITIES, CLASS_ABILITIES, MODS, ULT } from '../src/data/abilities';
import { CLASS_IDS, HEROES, HERO_IDS } from '../src/data/heroes';
import { ITEMS, ITEM_IDS } from '../src/data/items';
import icons from '../src/data/icons.json';
import { PLANETS } from '../src/data/planets';
import { RELIC_IDS } from '../src/data/relics';
import { FAMILIES } from '../src/data/synergies';
import { playRun } from '../src/run/bot';
import { EVENTS } from '../src/run/events';
import * as R from '../src/run/run';
import { makeBattle, makeEncounter, type HeroState } from '../src/run/setup';
import { Rng } from '../src/sim/rng';

const party = (ids: string[], f: (h: HeroState, i: number) => void = () => { }) => ids.map((id, i) => { const h = R.newHero(new Rng(i + 1), id, 5); h.pos = { x: i % 2 ? -260 : -400, y: (i - 1.5) * 120 }; h.od = 90; f(h, i); return h; });
const opts = { asc: 0, relics: [] as string[], marks: 200, items: 10, behavior: 'aggressive' as const, priority: 'nearest' as const, best: 4 };
const fight = (hs: HeroState[], planet = 'coast', kind: 'fight' | 'elite' | 'boss' = 'fight', o = opts, secs = 40, level = 6) => { const b = makeBattle(makeEncounter(new Rng(9), planet, level, kind, o.asc, 4), hs, o); b.begin(); const used = new Set<string>(); while (!b.over && b.t < secs) { b.step(); for (const e of b.ev) if (e.k === 'cast') used.add(e.ab); b.ev.length = 0; for (const u of b.units) if (!Number.isFinite(u.x + u.y + u.hp + u.s.power + u.shield)) throw new Error(`${u.name} went non-finite at ${b.t}`); } return { b, used }; };

describe('content', () => {
  it('keeps the original roster and ability count', () => { expect(HERO_IDS.length).toBe(48); expect(Object.keys(ABILITIES).length).toBe(84); for (const c of CLASS_IDS) { expect(CLASS_ABILITIES[c].length).toBe(10); expect(ABILITIES[ULT[c]].ult).toBe(true); } });
  it('has art for every item and relic', () => { for (const i of ITEM_IDS) expect(icons.idx, i).toHaveProperty(i); for (const r of RELIC_IDS) expect(icons.idx).toHaveProperty([`relic:${r}`]); });
  it('tags items only with real synergies', () => { const k = new Set(FAMILIES.map(f => f.key)); for (const i of ITEM_IDS) if (ITEMS[i].tag) expect(k.has(ITEMS[i].tag!), i).toBe(true); });
});
describe('combat', () => {
  it('casts every ability in a real fight', () => { const seen = new Set<string>(); for (const c of CLASS_IDS) { const ids = HERO_IDS.filter(h => HEROES[h].cls === c); for (let k = 0; k < 10; k += 2) for (const pl of ['coast', 'apocalypse', 'canyon']) { const mates = ['bastion', 'rue'].filter(m => !ids.slice(0, 2).includes(m)); const hs = party([...ids.slice(0, 2), ...mates], (h, i) => { if (i < 2) h.abilities = CLASS_ABILITIES[c].slice(k, k + 2).map(id => ({ id, mods: ['echo', 'potent'] })); h.hp = c === 'sustainer' ? 0.5 : 1; }); fight(hs, pl, 'elite', opts, 50, 9).used.forEach(a => seen.add(a)); } } const miss = Object.keys(ABILITIES).filter(a => !seen.has(a)); expect(miss).toEqual([]); }, 60000);
  it('survives every item, synergy and relic', () => { for (let i = 0; i < ITEM_IDS.length; i += 5) { const hs = party(['rook', 'volt', 'kit', 'sable'], (h, k) => { for (let j = 0; j < 5; j++) { const id = ITEM_IDS[(i + j + k * 5) % ITEM_IDS.length]; h.gear[ITEMS[id].slot] = { uid: j, id, rank: 1 + (j % 3), grow: 100 }; } }); fight(hs, 'frost', 'fight', { ...opts, relics: RELIC_IDS }, 20); } for (const f of FAMILIES) { const hs = party(['rook', 'volt', 'kit', 'sable']); const tag = ITEM_IDS.filter(i => ITEMS[i].tag === f.key); expect(tag.length, f.key).toBeGreaterThan(0); hs.forEach(h => tag.forEach((id, j) => { h.gear[ITEMS[id].slot] = { uid: j, id, rank: 1, grow: 0 }; })); fight(hs, 'haunted', 'elite', opts, 20); } });
  it('runs every world, boss and affix', () => { for (const p of Object.keys(PLANETS)) for (const k of ['fight', 'elite', 'boss'] as const) { const { b } = fight(party(['rook', 'bastion', 'relay', 'lumen'], h => { h.lvl = 10; }), p, k, { ...opts, asc: 10 }, 60, 12); expect(b.t).toBeGreaterThan(2); } });
  it('is deterministic for a seed', () => { const a = fight(party(['rook', 'volt', 'kit', 'sable']), 'fungal', 'elite'), b = fight(party(['rook', 'volt', 'kit', 'sable']), 'fungal', 'elite'); expect(a.b.t).toBe(b.b.t); expect(a.b.units.map(u => [u.x, u.hp])).toEqual(b.b.units.map(u => [u.x, u.hp])); });
});
describe('run', () => {
  const start = () => R.newRun(77, 0, [{ id: 'rook', ab: ['sweep_ram', 'chain_hook'] }, { id: 'rue', ab: ['quarry_shot', 'cryo_pin'] }], HERO_IDS, {});
  it('builds maps where every node can reach the boss', () => { for (let s = 0; s < 40; s++) { const r = R.newRun(s, 0, [{ id: 'rook', ab: ['sweep_ram'] }, { id: 'rue', ab: ['cryo_pin'] }], HERO_IDS, {}); R.choosePlanet(r, r.offers[0]); const boss = r.nodes.find(n => n.kind === 'boss')!; for (const n of r.nodes) { let f = [n.id]; for (let i = 0; i < 5; i++) f = f.flatMap(i => { const q = r.nodes.find(m => m.id === i)!; return q.next.length ? q.next : [i]; }); expect(f.every(i => i === boss.id)).toBe(true); if (n.col) expect(r.nodes.some(m => m.next.includes(n.id))).toBe(true); } } });
  it('combines two copies into one stronger item and never loses one', () => { const r = start(); const a = R.give(r, 'heavy_cutter'); R.equip(r, 'rook', a.uid); const b = R.give(r, 'heavy_cutter'); expect(R.combine(r, b.uid)?.rank).toBe(2); expect(r.bag.length).toBe(0); expect(R.hero(r, 'rook').gear.main?.rank).toBe(2); expect(R.combine(r, a.uid)).toBeNull(); });
  it('survives a save and reload', () => { const r = start(); R.choosePlanet(r, r.offers[0]); R.enter(r, r.nodes[0].id); const c = JSON.parse(JSON.stringify(r)) as R.Run; expect(c).toEqual(r); const q = R.retry(c); expect(q.phase).toBe('prep'); expect(q.retries).toBe(r.retries - 1); });
  it('resolves every choice in every event', () => { for (const [id, e] of Object.entries(EVENTS)) for (const c of e.choices) { const r = start(); r.marks = 200; R.give(r, 'heavy_cutter'); R.equip(r, 'rook', r.bag[0].uid); R.give(r, 'rail_boots'); expect(c.go(r).length, id).toBeGreaterThan(5); expect(Number.isFinite(r.marks)).toBe(true); } });
  it('offers upgrades that can be applied', () => { const r = start(), h = R.hero(r, 'rook'); h.pending = 20; for (let i = 0; i < 20; i++) { const c = R.upgradeChoices(r, h); expect(c.length).toBe(3); R.applyUpgrade(h, c[i % 3]); } expect(h.abilities.length).toBeLessThanOrEqual(4); for (const a of h.abilities) for (const m of a.mods) expect(MODS).toHaveProperty([m]); });
  it('separates weak crews from built ones', () => { const N = 14, w = (s: 'bare' | 'solid') => Array.from({ length: N }, (_, i) => playRun(300 + i, s)).filter(q => q.win).length; expect(w('bare')).toBe(0); expect(w('solid')).toBeGreaterThan(N * 0.35); }, 60000);
});
