import { ABILITIES, CLASS_ABILITIES, MODS } from '../data/abilities';
import { CLASSES, HEROES, HERO_IDS } from '../data/heroes';
import { ITEMS, ITEM_IDS, RARITY, SLOTS, type ItemInst, type Rarity, type Slot } from '../data/items';
import { PLANETS, PLANET_IDS } from '../data/planets';
import { RELIC_IDS } from '../data/relics';
import { CONTACT_IDS, CONTACTS, LANDS, type ContactOption } from '../data/ship';
import type { Battle } from '../sim/battle';
import { Rng } from '../sim/rng';
import type { Behavior, Priority, Stats } from '../sim/types';
import { EVENTS } from './events';
import { heroStats, makeEncounter, type Encounter, type HeroState, type NodeKind } from './setup';

export interface MapNode { id: number; col: number; row: number; kind: NodeKind; next: number[]; enc?: Encounter; done?: boolean; event?: string; x: number; y: number }
/** One world on the star chart. A lane can hold a contact, met on the way. */
export interface World { id: number; planet: string; col: number; x: number; y: number; next: number[]; contact: Record<number, string>; done?: boolean }
export interface Upgrade { t: 'learn' | 'mod' | 'stat'; ability?: string; mod?: string; stat?: Partial<Stats>; name: string; rar: number }
export type Step = { t: 'items'; choices: string[]; ranks: number[]; elite: number } | { t: 'relic'; choices: string[] } | { t: 'upgrade'; hero: string; choices: Upgrade[] } | { t: 'recruit'; choices: { id: string; lvl: number; ab: string[] }[] } | { t: 'bazaar'; items: { id: string; rank: number; cost: number; sold?: boolean }[]; relic?: { id: string; cost: number; sold?: boolean }; hire?: { id: string; lvl: number; ab: string[]; cost: number; sold?: boolean }; rolls: number } | { t: 'medbay' } | { t: 'event'; id: string; result?: string } | { t: 'planet' } | { t: 'contact'; id: string; step: number; scene?: string; end?: string; gain?: string };
export interface Run {
  v: 1; seed: number; rs: number; asc: number; act: number; acts: number; planet: string | null; offers: string[]; seen: string[]; nodes: MapNode[]; at: number; level: number; marks: number; heroes: HeroState[]; deployed: string[]; best: number; bag: ItemInst[]; relics: string[]; uid: number;
  behavior: Behavior; priority: Priority; formation: number; queue: Step[]; retries: number; overcharge: boolean; phase: 'sector' | 'map' | 'prep' | 'won' | 'lost'; rerolls: number; time: number; stats: { kills: number; dmg: number; biggest: number; fights: number; elites: number; bosses: number }; perks: Record<string, number>; pool: string[]; log: string[]; snapshot?: string; reached?: string; chart?: World[]; sys?: number;
}
export const FORMATIONS = [
  { name: 'Staggered', pts: [[-300, -70], [-300, 80], [-420, -130], [-430, 140]] }, { name: 'Spearhead', pts: [[-250, 0], [-350, 90], [-430, 0], [-350, -90]] }, { name: 'Upper flank', pts: [[-280, -230], [-330, -140], [-430, -240], [-450, -150]] }, { name: 'Spread', pts: [[-290, -180], [-290, 180], [-400, -40], [-420, 260]] }, { name: 'Lower flank', pts: [[-280, 230], [-330, 140], [-430, 240], [-450, 150]] },
];
const rng = <T>(r: Run, f: (g: Rng) => T): T => { const g = new Rng(r.rs); g.s = r.rs; const v = f(g); r.rs = g.s; return v; };
export const has = (r: Run, flag: string) => r.relics.some(x => ({ medic_ambulance_token: 'rest', medic_supply_crate: 'revive', hive_recruit_beacon: 'recruit', hive_shared_memory: 'reservexp', hoarder_receipt_press: 'discount', baron_bounty_bell: 'bounty', baron_discount_seal: 'reroll', prize_cabinet: 'choice', prospector_claim_ticket: 'luck', refinery_distiller: 'scrap', refinery_reclaimer: 'skip', signature_warranty_stamp: 'combine', signature_blueprint_wallet: 'upgrade' } as Record<string, string>)[x] === flag);
export const hero = (r: Run, id: string) => r.heroes.find(h => h.id === id)!;
export const crew = (r: Run) => r.deployed.map(i => hero(r, i)).filter(h => h && !h.down);
export const distinct = (r: Run) => new Set([...r.bag, ...r.heroes.flatMap(h => Object.values(h.gear))].filter(Boolean).map(i => i!.id)).size;

export function newHero(g: Rng, id: string, lvl = 1, abilities?: string[]): HeroState { const c = HEROES[id].cls; const ab = abilities ?? g.sample(CLASS_ABILITIES[c], 2); return { id, lvl, xp: 0, hp: 1, od: 30, down: false, gear: {}, abilities: ab.map(a => ({ id: a, mods: [] })), ultMods: [], bonus: {}, pos: { x: CLASSES[c].melee ? -280 : -400, y: 0 }, pending: Math.max(0, lvl - 1) }; }
export function newRun(seed: number, asc: number, starters: { id: string; ab: string[] }[], pool: string[], perks: Record<string, number>, relic?: string): Run {
  const g = new Rng(seed); const r: Run = { v: 1, seed, rs: 0, asc, act: 0, acts: 4, planet: null, offers: [], seen: [], nodes: [], at: -1, level: 0, marks: 60 + 30 * (perks.stash ?? 0), heroes: starters.map(s => newHero(g, s.id, 1 + (perks.training ?? 0), s.ab)), deployed: starters.map(s => s.id), best: starters.length, bag: [], relics: relic ? [relic] : [], uid: 1, behavior: 'aggressive', priority: 'nearest', formation: 0, queue: [], retries: 1 + (perks.beacon ?? 0), overcharge: false, phase: 'sector', rerolls: 0, time: 0, stats: { kills: 0, dmg: 0, biggest: 0, fights: 0, elites: 0, bosses: 0 }, perks, pool, log: [] };
  r.rs = g.s; if (perks.toolbelt) for (let i = 0; i < perks.toolbelt; i++) give(r, rollItem(r, 1, i ? 'rare' : 'uncommon')); applyFormation(r, 0); r.chart = buildChart(r); r.sys = -1; offerPlanets(r); queueUpgrades(r); return r;
}
/** The whole route, drawn once: two worlds, then three, then three, then Worldfall. */
export function buildChart(r: Run): World[] {
  return rng(r, g => {
    const fresh = g.shuffle(PLANET_IDS.filter(p => !r.seen.includes(p))), size = [2, 3, 3, 1], X = [336, 590, 846, 1120], Y: Record<number, number[]> = { 1: [286], 2: [222, 374], 3: [180, 292, 404] }, out: World[] = []; let id = 0; const lanes = g.shuffle([...CONTACT_IDS]);
    const cols = size.map((n, c) => Array.from({ length: c < r.act ? 1 : n }, (_, i) => { const m = c < r.act ? 1 : n; const w: World = { id: id++, planet: c < r.act ? r.seen[c] ?? fresh.pop()! : c === 3 ? 'worldfall' : fresh.pop()!, col: c, x: X[c] + (c < 3 ? g.int(-34, 34) : 0), y: Y[m][i] + (c < 3 ? g.int(-7, 7) : 0), next: [], contact: {}, done: c < r.act }; out.push(w); return w; }));
    const link = (a: World | null, b: World) => { if (a && !a.next.includes(b.id)) a.next.push(b.id); };
    for (let c = 0; c < 3; c++) { const A = cols[c], B = cols[c + 1]; A.forEach((a, i) => { if (B.length === 1) return link(a, B[0]); const k = A.length === 1 ? 1 : Math.round(i / (A.length - 1) * (B.length - 1)); link(a, B[k]); if (A.length < 3) link(a, B[k === 0 ? 1 : k === B.length - 1 ? k - 1 : g.pick([0, 2])]); else if (g.chance(0.75)) link(a, B[Math.max(0, Math.min(B.length - 1, k + (k === 0 ? 1 : k === B.length - 1 ? -1 : g.pick([-1, 1]))))]); }); B.forEach((q, i) => { if (!A.some(a => a.next.includes(q.id))) link(A[Math.min(A.length - 1, Math.round(i / Math.max(1, B.length - 1) * (A.length - 1)))], q); }); }
    for (const w of out) for (const n of w.next) if (g.chance(0.55) && lanes.length) w.contact[n] = lanes.pop()!; return out;
  });
}
export const world = (r: Run) => r.chart?.find(w => w.id === r.sys);
export const lanesFrom = (r: Run): World[] => { const c = r.chart ?? []; const w = world(r); return w ? w.next.map(i => c.find(q => q.id === i)!) : c.filter(q => q.col === 0); };
/** Runs saved before the star chart existed get one that agrees with where they have been. */
export function ensureChart(r: Run) { if (r.chart) return; r.chart = buildChart(r); const at = r.chart.filter(w => w.done).pop(); r.sys = at ? at.id : -1; if (r.phase !== 'sector' && r.planet) { const l = r.chart.filter(w => w.col === r.act); if (l[0]) { l[0].planet = r.planet; r.sys = l[0].id; } } for (const n of r.nodes) if (n.x === undefined) place(r.planet ?? 'coast', r.nodes, new Rng(r.seed)); if (r.phase === 'sector') r.offers = lanesFrom(r).map(w => w.planet); }
export function offerPlanets(r: Run) { r.phase = 'sector'; r.offers = lanesFrom(r).map(w => w.planet); }
export function choosePlanet(r: Run, id: string) { const w = lanesFrom(r).find(q => q.planet === id), from = world(r), hail = w && from?.contact[w.id]; if (w) r.sys = w.id; r.planet = id; r.seen.push(id); r.nodes = buildMap(r, id); r.at = -1; r.phase = 'map'; if (hail) r.queue.push({ t: 'contact', id: hail, step: 0 }); }
/** Pay for and carry out one contact choice. Returns what the crew got, in words. */
export function answer(r: Run, s: Extract<Step, { t: 'contact' }>, o: ContactOption): void {
  r.marks -= o.cost ?? 0; const got: string[] = []; if (o.marks) { r.marks += o.marks; got.push(`+${o.marks} Marks`); } const f = o.fx, up = r.heroes.filter(h => !h.down);
  if (f?.heal) { for (const h of up) h.hp = 1; got.push('Crew fully repaired'); } if (f?.hp) { for (const h of r.heroes) h.bonus.hp = (h.bonus.hp ?? 0) + f.hp; got.push(`Everyone gains ${f.hp} max HP`); } if (f?.od) { for (const h of up) h.od = 90; got.push('Everyone starts the next fight near full Overdrive'); } if (f?.xp) { for (const h of crew(r)) grantXp(r, h, f.xp); got.push(`Deployed heroes gain ${f.xp} experience`); }
  if (f?.item) { const it = give(r, rollItem(r, 0, f.item)); if (!mates(r, it)) autoEquip(r, it); got.push(`${ITEMS[it.id].name} aboard`); } if (f?.recruit) { r.queue.push(recruitStep(r)); got.push('Someone wants to join'); }
  if (f?.risk) { if (rng(r, g => g.chance(f.p ?? 0.5))) { r.queue.push(relicDraft(r)); got.push('A relic, still warm'); } else { for (const h of crew(r)) h.hp = Math.max(0.15, h.hp - 0.2); got.push('It bites. The crew loses 20% HP'); } }
  s.scene = o.scene; s.gain = got.join('. '); if (o.finish) s.end = CONTACTS[s.id].endings[o.finish] ?? CONTACTS[s.id].endings.gear; else if (o.next) s.step = o.next - 1; if (f?.xp) queueUpgradesAfter(r, s);
}
const queueUpgradesAfter = (r: Run, s: Step) => { const rest = r.queue.filter(q => q !== s); r.queue = rest; queueUpgrades(r); r.queue.unshift(s); };
/** Pin every stop to a clear patch of the painted ground. */
function place(planet: string, nodes: MapNode[], g: Rng) { const L = LANDS[planet] ?? LANDS.coast; for (const n of nodes) { if (n.kind === 'boss') { n.x = L.boss.x; n.y = L.boss.y; continue; } const c = nodes.filter(q => q.col === n.col).length, y = c === 1 ? 372 : c === 2 ? [286, 470][n.row] : [226, 372, 518][n.row]; n.x = L.cols[n.col] + g.int(-24, 24) + (n.row === 1 && c === 3 ? 20 : 0); n.y = y + g.int(-20, 20); } }

function buildMap(r: Run, planet: string): MapNode[] {
  return rng(r, g => {
    const cols = 5, out: MapNode[] = []; let id = 0; const col: MapNode[][] = [];
    for (let c = 0; c < cols; c++) {
      const n = c === cols - 1 ? 1 : c === 0 ? 2 : g.int(2, 3); const kinds: NodeKind[] = []; if (c === cols - 1) kinds.push('boss'); else if (c === 0) kinds.push('fight', r.act ? g.pick(['fight', 'elite'] as NodeKind[]) : 'fight'); else if (c === 1) kinds.push(...g.shuffle(['fight', g.pick(['event', 'cache'] as NodeKind[]), 'elite'] as NodeKind[]).slice(0, n)); else if (c === 2) kinds.push(...g.shuffle(['bazaar', 'fight', g.pick(['event', 'recruit'] as NodeKind[])] as NodeKind[])); else kinds.push(...g.shuffle(['elite', 'fight', 'medbay'] as NodeKind[]).slice(0, Math.max(2, n)));
      col.push(kinds.map((kind, row) => ({ id: id++, col: c, row, kind, next: [], x: 0, y: 0 }))); out.push(...col[c]);
    }
    for (let c = 0; c < cols - 1; c++) { const A = col[c], B = col[c + 1]; A.forEach((a, i) => { const t = A.length === 1 ? 0.5 : i / (A.length - 1), k = Math.round(t * (B.length - 1)); a.next.push(B[k].id); if (B.length > 1) { const j = k + (k === 0 ? 1 : k === B.length - 1 ? -1 : g.chance(0.5) ? 1 : -1); if (g.chance(0.6)) a.next.push(B[j].id); } }); B.forEach((q, i) => { if (!A.some(a => a.next.includes(q.id))) A[Math.min(A.length - 1, Math.round(i / Math.max(1, B.length - 1) * (A.length - 1)))].next.push(q.id); }); }
    const used = new Set(r.log); for (const n of out) { if (n.kind === 'fight' || n.kind === 'elite' || n.kind === 'boss') n.enc = makeEncounter(g, planet, r.act * 5 + n.col, n.kind, r.asc, Math.max(r.best, r.act ? 4 : 2)); if (n.kind === 'event') { const l = Object.keys(EVENTS).filter(e => !used.has(e)); n.event = g.pick(l.length ? l : Object.keys(EVENTS)); used.add(n.event); } } place(planet, out, g); return out;
  });
}
export const node = (r: Run) => r.nodes.find(n => n.id === r.at); export const reachable = (r: Run) => r.at < 0 ? r.nodes.filter(n => n.col === 0) : (node(r)?.done ? node(r)!.next.map(i => r.nodes.find(n => n.id === i)!) : []);
export function enter(r: Run, id: number) {
  const n = r.nodes.find(q => q.id === id)!; r.at = id; if (n.enc) { if (r.act === 0 && r.best < 4) { n.enc = rng(r, g => makeEncounter(g, r.planet!, n.enc!.level, n.enc!.kind, r.asc, r.best)); } r.phase = 'prep'; r.overcharge = false; r.snapshot = undefined; r.snapshot = JSON.stringify(r); return; }
  n.done = true; if (n.kind === 'bazaar') r.queue.push(makeBazaar(r)); if (n.kind === 'medbay') r.queue.push({ t: 'medbay' }); if (n.kind === 'cache') { r.queue.push(itemDraft(r, 1)); r.marks += 25; } if (n.kind === 'recruit') r.queue.push(recruitStep(r)); if (n.kind === 'event') { r.queue.push({ t: 'event', id: n.event! }); r.log.push(n.event!); }
}

// ---------------------------------------------------------------- loot
const RW: Record<Rarity, number[]> = { common: [52, 26, 10, 4], uncommon: [35, 40, 30, 20], rare: [12, 26, 38, 40], epic: [1, 7, 17, 26], legendary: [0.2, 1.4, 5, 10] };
export function rollRarity(g: Rng, act: number, bonus: number): Rarity { const k = Object.keys(RW) as Rarity[]; return g.weighted(k, x => RW[x][Math.min(3, act)] * (x === 'common' ? Math.max(0, 1 - bonus * 0.45) : x === 'uncommon' ? Math.max(0.2, 1 - bonus * 0.2) : 1 + bonus * (x === 'rare' ? 0.6 : 1.1))); }
export function rollItem(r: Run, bonus = 0, rar?: Rarity, avoid: string[] = []): string {
  return rng(r, g => { const q = rar ?? rollRarity(g, r.act, bonus + (has(r, 'luck') ? 0.7 : 0)); const own = new Set([...r.bag, ...r.heroes.flatMap(h => Object.values(h.gear))].filter(i => i && i.rank < 3).map(i => i!.id)); const guilds = new Set(r.heroes.map(h => 'guild:' + HEROES[h.id].guild)), cl = new Set(r.heroes.map(h => 'class:' + HEROES[h.id].cls)); const l = ITEM_IDS.filter(i => ITEMS[i].rar === q && !avoid.includes(i)); return g.weighted(l, i => { const t = ITEMS[i].tag; return (own.has(i) ? 6 : 1) * (t && t.startsWith('guild:') ? (guilds.has(t) ? 2.6 : 0.12) : t && t.startsWith('class:') ? (cl.has(t) ? 1.5 : 0.35) : 1); }); });
}
export function itemDraft(r: Run, bonus: number): Step { const n = 3 + (bonus >= 1 && has(r, 'choice') ? 1 : 0), c: string[] = []; for (let i = 0; i < n; i++) c.push(rollItem(r, bonus, undefined, c)); return { t: 'items', choices: c, ranks: c.map(() => r.act >= 2 && rng(r, g => g.chance(0.16 * r.act)) ? 2 : 1), elite: bonus }; }
export const relicDraft = (r: Run): Step => ({ t: 'relic', choices: rng(r, g => g.sample(RELIC_IDS.filter(x => !r.relics.includes(x)), 3)) });
export function recruitStep(r: Run): Step { const own = new Set(r.heroes.map(h => h.id)); const lvl = Math.max(1, Math.round(r.heroes.reduce((s, h) => s + h.lvl, 0) / r.heroes.length) + (has(r, 'recruit') ? 1 : 0)); return { t: 'recruit', choices: rng(r, g => { const l = r.pool.filter(i => !own.has(i)), out: string[] = []; for (const i of g.shuffle(l)) { if (out.length === 3) break; if (out.some(o => HEROES[o].cls === HEROES[i].cls)) continue; out.push(i); } return out.map(id => ({ id, lvl, ab: g.sample(CLASS_ABILITIES[HEROES[id].cls], 2) })); }) }; }
export function makeBazaar(r: Run): Step { const f = (has(r, 'discount') ? 0.8 : 1) * (r.asc >= 7 ? 1.25 : 1), items: { id: string; rank: number; cost: number }[] = []; for (let i = 0; i < 5 + (r.perks.stock ?? 0); i++) { const id = rollItem(r, 0.35, undefined, items.map(q => q.id)); items.push({ id, rank: 1, cost: Math.round(RARITY[ITEMS[id].rar].cost * f) }); } const rl = rng(r, g => g.pick(RELIC_IDS.filter(x => !r.relics.includes(x)))); const h = recruitStep(r); const q = h.t === 'recruit' ? h.choices[0] : undefined; return { t: 'bazaar', items, relic: rl ? { id: rl, cost: Math.round(150 * f) } : undefined, hire: q && r.heroes.length < 8 ? { ...q, cost: Math.round(90 * f) } : undefined, rolls: 0 }; }
export function give(r: Run, id: string, rank = 1): ItemInst { const i: ItemInst = { uid: r.uid++, id, rank, grow: 0 }; r.bag.push(i); return i; }
/** Put a fresh item on whoever has that slot free and gains most from it. */
export function autoEquip(r: Run, it: ItemInst): string | null { const s = ITEMS[it.id].slot, tag = ITEMS[it.id].tag, l = r.deployed.map(i => hero(r, i)).filter(h => !h.gear[s]); if (!l.length) return null; const h = l.sort((a, b) => fit(b, tag, it) - fit(a, tag, it))[0]; equip(r, h.id, it.uid); return h.id; }
const fit = (h: HeroState, tag: string | undefined, it: ItemInst) => { const d = HEROES[h.id], st = ITEMS[it.id].stats, c = CLASSES[d.cls]; let v = 0; if (tag === 'guild:' + d.guild || tag === 'class:' + d.cls) v += 4; if (c.melee) v += (st.armor ?? 0) * 0.4 + (st.hp ?? 0) * 0.06 + (st.knock ?? 0) * 3; else v += (st.range ?? 0) * 12; if (d.cls === 'sustainer') v += (st.heal ?? 0) * 20; else v += (st.power ?? 0) * 0.3 + (st.crit ?? 0) * 12; return v; };
export function equip(r: Run, heroId: string, uid: number) { const k = r.bag.findIndex(i => i.uid === uid); if (k < 0) return; const it = r.bag[k], h = hero(r, heroId), s = ITEMS[it.id].slot; r.bag.splice(k, 1); if (h.gear[s]) r.bag.push(h.gear[s]!); h.gear[s] = it; }
export function unequip(r: Run, heroId: string, s: Slot) { const h = hero(r, heroId); if (h.gear[s]) { r.bag.push(h.gear[s]!); delete h.gear[s]; } }
export const scrapValue = (r: Run, it: ItemInst) => Math.round(RARITY[ITEMS[it.id].rar].cost * 0.35 * [0, 1, 2, 4][it.rank] * (has(r, 'scrap') ? 2 : 1));
export function scrap(r: Run, uid: number) { const k = r.bag.findIndex(i => i.uid === uid); if (k >= 0) { r.marks += scrapValue(r, r.bag[k]); r.bag.splice(k, 1); } }
/** A match is any other copy with the same rank, worn or stowed. */
export function mates(r: Run, it: ItemInst) { if (it.rank >= 3) return null; const all: { it: ItemInst; h?: HeroState }[] = [...r.bag.map(i => ({ it: i })), ...r.heroes.flatMap(h => SLOTS.filter(s => h.gear[s]).map(s => ({ it: h.gear[s]!, h })))]; return all.find(q => q.it.uid !== it.uid && q.it.id === it.id && q.it.rank === it.rank) ?? null; }
export function combine(r: Run, uid: number) { let it = r.bag.find(i => i.uid === uid) ?? r.heroes.flatMap(h => Object.values(h.gear)).find(i => i!.uid === uid); if (!it) return null; const m = mates(r, it); if (!m) return null; let keep = it, lose = m.it; if (r.bag.includes(it) && !r.bag.includes(m.it)) { keep = m.it; lose = it; } keep.rank++; keep.grow += lose.grow; const k = r.bag.indexOf(lose); if (k >= 0) r.bag.splice(k, 1); else for (const h of r.heroes) for (const s of SLOTS) if (h.gear[s] === lose) delete h.gear[s]; if (has(r, 'combine')) r.marks += 40; return keep; }
export const anyCombine = (r: Run) => [...r.bag, ...r.heroes.flatMap(h => Object.values(h.gear))].find(i => i && mates(r, i)) ?? null;

// ---------------------------------------------------------------- heroes
export const xpNeed = (l: number) => 2 + Math.floor(l / 2); export const LEVEL_CAP = 12;
export function grantXp(r: Run, h: HeroState, n: number) { h.xp += n; while (h.lvl < LEVEL_CAP && h.xp >= xpNeed(h.lvl)) { h.xp -= xpNeed(h.lvl); h.lvl++; h.pending++; } }
const STATS: [string, Partial<Stats>][] = [['Hardened Frame', { hp: 20, armor: 2 }], ['Power Cell', { power: 2.4 }], ['Cooling Loop', { haste: 0.1 }], ['Servo Actuators', { as: 0.12 }], ['Targeting Suite', { crit: 0.05, critMul: 0.12 }], ['Field Emitter', { area: 0.1, ability: 0.05 }], ['Overdrive Coil', { od: 0.18 }], ['Mass Driver', { knock: 0.2, phys: 0.06 }], ['Medical Protocol', { heal: 0.14, shield: 0.14 }], ['Gyro Stabilizers', { evasion: 0.035, ms: 10 }], ['Ablative Weave', { dr: 0.05 }], ['Vampire Circuit', { lifesteal: 0.05 }]];
export function upgradeChoices(r: Run, h: HeroState): Upgrade[] {
  return rng(r, g => {
    const out: Upgrade[] = [], c = HEROES[h.id].cls, know = h.abilities.map(a => a.id), cap = 4; const rar = () => g.weighted([1, 2, 3], q => [0, 60, 30, 10 + r.act * 3][q]);
    const learn = () => { const l = CLASS_ABILITIES[c].filter(a => !know.includes(a) && !out.some(o => o.ability === a)); if (!l.length) return; const a = g.pick(l); out.push({ t: 'learn', ability: a, name: ABILITIES[a].name, rar: 2 }); };
    const mod = () => { for (let i = 0; i < 12; i++) { const ult = g.chance(0.16), a = ult ? null : g.pick(h.abilities), m = g.weighted(Object.keys(MODS), k => k === 'potent' ? 3 : k === 'echo' ? 1.2 : k === 'wide' || k === 'swift' ? 2 : 1), list = a ? a.mods : h.ultMods; if (list.filter(q => q === m).length >= (m === 'potent' || m === 'charged' || m === 'wide' ? 3 : 1) || (m.startsWith('infuse') && list.some(q => q.startsWith('infuse')))) continue; if (ult && (m === 'swift' || m === 'charged' || m === 'opener')) continue; const heals = a && /mend|repair|pearl|shift|stitch|harness/.test(a.id); if (heals && (m.startsWith('infuse') || m === 'siphon' || m === 'heavy')) continue; if (out.some(o => o.mod === m && o.ability === (a?.id ?? 'ult'))) continue; out.push({ t: 'mod', ability: a?.id ?? 'ult', mod: m, name: MODS[m].name, rar: m === 'echo' ? 3 : m === 'potent' ? 1 : 2 }); return; } };
    const stat = () => { const heal = c === 'sustainer' || c === 'anchor'; const l = STATS.filter(([n]) => !out.some(o => o.name === n) && (heal || n !== 'Medical Protocol')); const [n, s] = g.pick(l), k = rar(), m = [0, 1, 1.5, 2.2][k]; out.push({ t: 'stat', name: n, rar: k, stat: Object.fromEntries(Object.entries(s).map(([q, v]) => [q, +(v! * m).toFixed(3)])) as Partial<Stats> }); };
    if (know.length < 3) { learn(); learn(); mod(); } else { if (know.length < cap && g.chance(0.45)) learn(); mod(); if (out.length < 2 && g.chance(0.7)) mod(); } while (out.length < 3 + (has(r, 'upgrade') ? 1 : 0)) stat(); return g.shuffle(out);
  });
}
export function applyUpgrade(h: HeroState, u: Upgrade) { h.pending--; if (u.t === 'learn') h.abilities.push({ id: u.ability!, mods: [] }); else if (u.t === 'mod') { if (u.ability === 'ult') h.ultMods.push(u.mod!); else h.abilities.find(a => a.id === u.ability)!.mods.push(u.mod!); } else for (const k in u.stat) h.bonus[k as keyof Stats] = (h.bonus[k as keyof Stats] ?? 0) + u.stat[k as keyof Stats]!; }
export function queueUpgrades(r: Run) { r.queue = r.queue.filter(s => s.t !== 'upgrade'); const up: Step[] = []; for (const h of [...r.heroes].sort((a, b) => (r.deployed.includes(b.id) ? 1 : 0) - (r.deployed.includes(a.id) ? 1 : 0))) if (h.pending > 0) up.push({ t: 'upgrade', hero: h.id, choices: upgradeChoices(r, h) }); r.queue.unshift(...up); }
export function recruit(r: Run, c: { id: string; lvl: number; ab: string[] }) { const h = rng(r, g => newHero(g, c.id, c.lvl, c.ab)); r.heroes.push(h); r.best = Math.max(r.best, r.heroes.length); if (r.deployed.length < 4) r.deployed.push(h.id); if (has(r, 'recruit')) { const it = give(r, rollItem(r, 0.6)); equip(r, h.id, it.uid); } applyFormation(r, r.formation); queueUpgrades(r); }
export function applyFormation(r: Run, i: number) { r.formation = i; const pts = FORMATIONS[i].pts, l = r.deployed.map(d => hero(r, d)).sort((a, b) => (CLASSES[HEROES[b.id].cls].melee ? 1 : 0) - (CLASSES[HEROES[a.id].cls].melee ? 1 : 0)); l.forEach((h, k) => { h.pos = { x: pts[k][0], y: pts[k][1] }; }); }
export function toggleDeploy(r: Run, id: string) { const k = r.deployed.indexOf(id); if (k >= 0) { if (r.deployed.length > 1) r.deployed.splice(k, 1); } else if (r.deployed.length < 4 && !hero(r, id).down) r.deployed.push(id); applyFormation(r, r.formation); }

// ---------------------------------------------------------------- outcomes
export function resolveBattle(r: Run, b: Battle): { win: boolean; marks: number } {
  const n = node(r)!, units = b.units.filter(u => u.team === 0); r.stats.fights++; r.stats.kills += units.reduce((s, u) => s + u.stats.kills, 0); r.stats.dmg += units.reduce((s, u) => s + u.stats.dealt, 0); r.stats.biggest = Math.max(r.stats.biggest, b.biggest); r.time += b.t;
  if (!b.win) return { win: false, marks: 0 };
  for (const u of units) { const h = hero(r, u.heroId!); h.od = u.od * 0.6; if (!u.alive) { h.down = true; h.hp = 0; h.rested = 0; } else h.hp = Math.min(1, u.hp / u.s.hp + (r.asc >= 6 ? 0.22 : 0.42) + (has(r, 'rest') ? 0.2 : 0)); }
  if (has(r, 'revive')) for (const h of r.heroes) if (h.down) { if (h.rested) { h.down = false; h.hp = 0.6; } h.rested = 1; }
  const kind = n.kind, oc = r.overcharge ? 1 : 0; let m = kind === 'boss' ? 85 + r.act * 15 : kind === 'elite' ? 42 + r.act * 7 : 24 + r.act * 5; if (kind !== 'fight' && has(r, 'bounty')) m *= 2; m = Math.round(m * (oc ? 1.5 : 1)) + b.marks; r.marks += m;
  const xp = kind === 'boss' ? 3 : kind === 'elite' ? 2 : 1; for (const h of r.heroes) grantXp(r, h, r.deployed.includes(h.id) || has(r, 'reservexp') ? xp : xp * 0.6);
  n.done = true; r.level = Math.max(r.level, r.act * 5 + n.col + 1); if (kind === 'elite') r.stats.elites++; r.phase = 'map';
  if (kind === 'boss') { r.stats.bosses++; for (const h of r.heroes) { if (h.down) { h.down = false; h.hp = r.asc >= 9 ? 0.4 : 1; } else h.hp = 1; } if (r.act >= r.acts - 1) { r.phase = 'won'; r.queue = []; return { win: true, marks: m }; } r.queue.push({ t: 'relic', choices: (relicDraft(r) as { choices: string[] }).choices }, itemDraft(r, 2 + oc)); if (r.heroes.length < 4) r.queue.push(recruitStep(r)); const w = world(r); if (w) w.done = true; r.act++; r.planet = null; offerPlanets(r); }
  else { r.queue.push(itemDraft(r, (kind === 'elite' ? 1 : 0) + oc)); if (kind === 'elite' && rng(r, g => g.chance(0.3))) r.queue.push(relicDraft(r)); if (r.heroes.length < 3 || (r.heroes.length < 4 && r.act === 0 && n.col >= 2)) r.queue.push(recruitStep(r)); }
  const down = r.deployed.filter(i => hero(r, i).down); for (const d of down) { const s = r.heroes.find(h => !h.down && !r.deployed.includes(h.id)); if (s) r.deployed[r.deployed.indexOf(d)] = s.id; } applyFormation(r, r.formation); queueUpgrades(r); return { win: true, marks: m };
}
export function retry(r: Run): Run { const left = r.retries - 1, st = r.stats, t = r.time; const q = JSON.parse(r.snapshot!) as Run; q.snapshot = r.snapshot; q.retries = left; q.stats = st; q.time = t; for (const h of q.heroes) if (!h.down) h.hp = 1; return q; }
export function abandon(r: Run) { r.phase = 'lost'; }
export function crewPower(r: Run) { return Math.round(crew(r).reduce((s, h) => { const q = heroStats(h); return s + q.hp * 0.5 + q.power * 5 * q.as + h.abilities.reduce((v, a) => v + 14 + a.mods.length * 9, 0); }, 0)); }
export { HERO_IDS, PLANETS };
