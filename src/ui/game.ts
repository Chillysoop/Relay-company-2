import { FAM } from '../data/synergies';
import { ITEMS } from '../data/items';
import { PLANETS } from '../data/planets';
import type { Unit } from '../sim/types';
import { sfx } from '../audio/audio';
import { RoomView, tex, type Stand } from '../render/room';
import { ROOMS } from '../data/ship';
import { p7 } from './p07';
import type { Stage } from '../render/stage';
import { BattleView } from '../render/view';
import * as M from '../run/meta';
import * as R from '../run/run';
import { makeBattle, countSynergies } from '../run/setup';
export type Screen = 'boot' | 'title' | 'new' | 'sector' | 'map' | 'prep' | 'battle' | 'result' | 'step' | 'crew' | 'over' | 'network' | 'codex' | 'history' | 'hq' | 'fuse' | 'gallery' | 'bay';
export interface Result { win: boolean; marks: number; t: number; rows: { id: string; name: string; dealt: number; taken: number; healed: number; kills: number; down: boolean }[]; best: number; canRetry: boolean }
type View = BattleView | RoomView;
class Game {
  st!: Stage; view: View | null = null; run: R.Run | null = null; meta = M.loadMeta(); set = M.loadSettings(); screen: Screen = 'boot'; back: Screen = 'title'; settings = false; result: Result | null = null; sel: string | null = null; bagSel: number | null = null; toast: { text: string; color: string; t: number }[] = []; tick = 0; listeners = new Set<() => void>(); inspect: Unit | null = null; earned = 0; starters: { id: string; ab: string[] }[] = []; hover: string | null = null; fightEnd = 0; tactics = false; overSeen = false; confirm = false; focus = 683; arrive = false; codexTab = 'syn';
  bump = () => { this.tick++; this.listeners.forEach(f => f()); };
  get battle() { return this.view instanceof BattleView ? this.view : null; }
  say(text: string, color = '#46c8ff') { this.toast = [...this.toast.slice(-2), { text, color, t: performance.now() }]; setTimeout(() => { this.toast = this.toast.filter(t => performance.now() - t.t < 2500); this.bump(); }, 2600); this.bump(); }
  save() { M.saveRun(this.run); M.saveMeta(this.meta); }
  goto(s: Screen) { this.screen = s; this.settings = false; this.scene(); this.bump(); }
  /** Walk into a room. Staying in the same one keeps it alive. */
  room(id: string, o: ConstructorParameters<typeof RoomView>[3] & { key?: string; img?: string } = {}) { const def = o.img ? { img: o.img, focus: ROOMS[id]?.focus } : ROOMS[id], key = o.key ?? id; this.focus = def.focus ?? 683; if (!(this.view instanceof RoomView) || this.view.key !== key) { this.view?.dispose(); this.view = new RoomView(this.st, key, def, o); sfx.door(); } return this.view as RoomView; }
  line(ids: string[], x0: number, x1: number, y: number, h: number): Stand[] { const n = ids.length; return ids.map((id, i) => ({ id, x: n === 1 ? (x0 + x1) / 2 : x0 + (x1 - x0) * i / (n - 1), y, h })); }
  /** Put the right place behind the current screen. */
  scene() {
    const r = this.run, port = this.st.portrait, planet = r?.planet ?? 'coast', s = this.screen; sfx.mood = s === 'battle' || s === 'prep' ? (r && R.node(r)?.kind === 'boss' ? 'boss' : 'fight') : 'menu'; sfx.inten = s === 'battle' ? 0.5 : 0; sfx.root = 41 + (planet.length % 5); sfx.room?.(s === 'battle' || s === 'prep' || s === 'map' ? 'field' : 'ship'); p7.planet = planet; p7.bump = this.bump;
    const talk = (k: string) => { if (this.spoke !== s + k) { this.spoke = s + k; p7.until = 0; p7.say(k, 3, 8000); } };
    switch (s) {
      case 'boot': break;
      case 'title': { const v = this.room('title', { sprite: 'ship' }); v.sprite('ship', 470, 262, 420); v.planets([{ id: r?.planet ?? 'eclipse', x: 1010, y: 236, r: 104, state: 1 }]); v.show([]); talk('title'); break; }
      case 'network': this.room('fuel').show([]); break; case 'codex': case 'history': this.room('dispatch').show([]); break;
      case 'new': this.room('company').show(this.starters.map((q, i) => ({ id: q.id, x: 865 + i * 296, y: 478, h: 172 }))); break;
      case 'hq': tex('room-chart'); if (r?.planet) tex('land-' + r.planet); this.room('hq').show([]); talk('hq'); break;
      case 'sector': { const v = this.room('chart'); v.show([]); tex('room-cockpit'); for (const c of Object.values(R.world(r!)?.contact ?? {})) tex('contact-' + c); for (const w of R.lanesFrom(r!)) tex('land-' + w.planet); talk('chart'); break; }
      case 'map': { const p = PLANETS[planet]; this.room('land', { key: 'land-' + planet, img: 'land-' + planet, land: true, mote: p.mote, tint: p.glow }).show([]); tex('room-trade'); talk('planet'); break; }
      case 'bay': this.room('medbay').show(this.line(r!.heroes.filter(h => !h.down).map(h => h.id).slice(0, 5), 330, 1010, 500, 190)); talk('medbay'); break;
      case 'gallery': this.room('relics').show([]); talk('relics'); break; case 'fuse': this.room('combo').show([]); talk('fuse'); break;
      case 'prep': case 'battle': if (!this.battle) this.mount(); break;
      case 'result': this.room('dispatch').show([]); break;
      case 'over': { const v = this.room('bridge'); v.planets([{ id: planet, x: 1010, y: 300, r: 150, state: 1 }]); v.show(this.line(r!.deployed, 430, 940, 676, 250)); break; }
      case 'crew': { this.sel = this.sel && r!.heroes.some(h => h.id === this.sel) ? this.sel : r!.deployed[0]; const rest = r!.heroes.filter(h => h.id !== this.sel && !h.down).map(h => h.id); this.room('deck').show(port ? [{ id: this.sel, x: 683, y: 330, h: 190 }] : [{ id: this.sel, x: 690, y: 690, h: 400, face: -0.2 }, ...this.line(rest.slice(0, 6), 560, 860, 262, 104)]); break; }
      case 'step': { const q = r!.queue[0]; if (!q) break;
        if (q.t === 'upgrade') { this.room('advance').show([{ id: q.hero, x: 208, y: 604, h: 350, face: 0.25 }]); talk('levelup'); } else if (q.t === 'items') { this.room('trade').show([]); talk('trade'); } else if (q.t === 'relic') { this.room('relics').show([]); talk('relics'); } else if (q.t === 'recruit') { this.room('quarters').show(q.choices.map((c, i) => ({ id: c.id, x: [330, 683, 1036][i], y: 476, h: 236 }))); talk('recruit'); }
        else if (q.t === 'bazaar') { this.room('bazaar', { key: 'bazaar-' + planet, img: 'bazaar-' + planet, mote: PLANETS[planet].mote, tint: '#ffcf96' }).show(q.hire && !q.hire.sold ? [{ id: q.hire.id, x: 1016, y: 668, h: 206 }] : []); talk('bazaar'); } else if (q.t === 'medbay') { this.room('medbay').show(this.line(R.crew(r!).map(h => h.id), 250, 640, 560, 176)); talk('medbay'); }
        else if (q.t === 'contact') { const v = this.room('contact', { key: 'c-' + q.id }); v.sprite('contact-' + q.id, 680, 214, 400); talk('contact'); } else if (q.t === 'event') { if (q.id === 'gambler') { this.room('event', { key: 'ev' + planet }).sprite('site-event', 680, 214, 120); } const v = this.room('event', { key: 'ev' + planet }); v.sprite('land-' + planet, 680, 214, 760); v.show([]); talk('contact'); } break; }
      default: this.room('hq').show([]);
    }
    if (this.battle) this.focus = 683;
  }
  spoke = '';
  /** Decide where the player belongs right now. */
  flow() { const r = this.run; if (!r) return this.goto('title'); this.save(); if (r.phase === 'won' || r.phase === 'lost') return this.finish(r.phase === 'won'); if (r.queue.length) return this.goto('step'); this.goto(r.phase === 'sector' ? 'hq' : r.phase === 'map' ? 'map' : 'prep'); }
  start(asc: number, relic?: string) { const n = this.meta.nodes; this.run = R.newRun((Math.random() * 2 ** 31) | 0, asc, this.starters, M.pool(this.meta), { ...n }, relic); this.meta.runs++; this.view?.dispose(); this.view = null; this.flow(); }
  mount() { const r = this.run!, n = R.node(r)!; this.view?.dispose(); const b = makeBattle(n.enc!, R.crew(r), { asc: r.asc, relics: r.relics, marks: r.marks, items: R.distinct(r), behavior: r.behavior, priority: r.priority, best: r.best, overcharge: r.overcharge, meta: { hp: 0.04 * (r.perks.plating ?? 0), dmg: 0.03 * (r.perks.calib ?? 0) } }); const v = this.view = new BattleView(this.st, b, r.planet!, n.enc!.seed); v.prep = true; v.onEvent = e => p7.hear(e, v); p7.open(n.kind, r.planet!); v.numbers = this.set.numbers; v.speed = this.set.speed; this.inspect = null; for (const u of b.units) if (u.team && !this.meta.seenEnemies.includes(u.key)) this.meta.seenEnemies.push(u.key); }
  enter(id: number) { const r = this.run!; R.enter(r, id); sfx.ui('ok'); this.save(); if (r.phase === 'prep') { this.view?.dispose(); this.view = null; } this.flow(); }
  remount() { if (this.screen === 'prep') { this.view?.dispose(); this.view = null; this.scene(); this.bump(); } }
  deploy() { const v = this.battle; if (!v || !v.prep) return; const r = this.run!; for (const u of v.b.units) if (u.team === 0) R.hero(r, u.heroId!).pos = { x: u.x, y: u.y }; v.prep = false; v.b.begin(); this.screen = 'battle'; this.fightEnd = 0; this.inspect = null; this.meta.tips.fights = (this.meta.tips.fights ?? 0) + 1; sfx.ui('ok'); sfx.roar(); this.save(); this.scene(); this.bump(); }
  /** Called every frame while fighting. */
  watch(dt: number) { const v = this.battle; if (!v || this.screen !== 'battle') return; const b = v.b, e = b.live(1).length; sfx.inten = Math.min(1, 0.3 + e * 0.05 + (b.live(0).some(u => u.hp < u.s.hp * 0.35) ? 0.3 : 0)); if (!b.over) p7.idle(b.t); if (b.over) { this.fightEnd += dt; if (this.fightEnd > (b.win ? (v.boss ? 3.4 : 1.7) : 2.2)) this.conclude(); } }
  conclude() { const v = this.battle!, b = v.b, r = this.run!; const rows = b.units.filter(u => u.team === 0).map(u => ({ id: u.heroId!, name: u.name, dealt: u.stats.dealt, taken: u.stats.taken, healed: u.stats.healed + u.stats.shielded, kills: u.stats.kills, down: !u.alive })); const o = R.resolveBattle(r, b); this.result = { win: o.win, marks: o.marks, t: b.t, rows, best: b.biggest, canRetry: !o.win && r.retries > 0 }; p7.until = 0; const low = Math.min(...b.units.filter(u => u.team === 0).map(u => u.hp / u.s.hp)), dn = rows.filter(q => q.down).length; const k = R.node(r)?.kind; p7.say(!o.win ? 'lose' : b.t < 10 ? ['fast', 'win'] : dn ? ['lostone', 'squeaker'] : low > 0.5 ? 'flawless' : b.t > 75 ? 'grind' : low < 0.2 ? 'squeaker' : v.boss ? 'winboss' : k === 'elite' ? ['winelite', 'win'] : 'win', 6, 60000); this.screen = 'result'; if (o.win) this.save(); this.scene(); this.bump(); }
  proceed() { const q = this.result; this.result = null; p7.line = ''; if (q?.win) this.flow(); else { R.abandon(this.run!); this.flow(); } }
  retry() { this.run = R.retry(this.run!); this.result = null; this.view?.dispose(); this.view = null; this.say('Checkpoint restored', '#ffc94a'); this.flow(); }
  finish(win: boolean) { const r = this.run!; if (!this.overSeen) { this.overSeen = true; this.earned = M.signalFor(r, win); const m = this.meta; m.signal += this.earned; if (win) { m.wins++; if (r.asc >= m.asc && m.asc < 10) m.asc = r.asc + 1; } m.history = [{ win, asc: r.asc, act: r.act, crew: r.heroes.map(h => h.id), time: Math.round(r.time), signal: this.earned, planet: r.planet ?? r.seen[r.seen.length - 1] ?? 'coast' }, ...m.history].slice(0, 20); M.saveMeta(m); M.saveRun(null); } this.goto('over'); }
  leave() { this.run = null; this.overSeen = false; this.view?.dispose(); this.view = null; this.goto('title'); }
  done() { const r = this.run!; r.queue.shift(); this.flow(); }
  take(id: string, rank: number) { const r = this.run!, i = R.give(r, id, rank); if (!this.meta.seenItems.includes(id)) this.meta.seenItems.push(id); const m = R.mates(r, i); const h = m ? null : R.autoEquip(r, i); sfx.ui('equip'); this.say(m ? `${ITEMS[id].name}: match found. Combine it on the Crew screen.` : h ? `${ITEMS[id].name} equipped` : `${ITEMS[id].name} stowed`, '#ffc94a'); }
  syn(extra?: string) { const r = this.run!; const c = countSynergies(R.crew(r)); if (extra) return { now: c.find(q => q.key === extra)?.n ?? 0, f: FAM[extra] }; return { now: 0, f: null }; }
  planet() { return PLANETS[this.run?.planet ?? 'coast']; }
}
export const G = new Game();
