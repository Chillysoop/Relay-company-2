import { FAM } from '../data/synergies';
import { ITEMS } from '../data/items';
import { PLANETS } from '../data/planets';
import type { Unit } from '../sim/types';
import { sfx } from '../audio/audio';
import { HangarView, SectorView } from '../render/menu';
import type { Stage } from '../render/stage';
import { BattleView } from '../render/view';
import * as M from '../run/meta';
import * as R from '../run/run';
import { makeBattle, countSynergies } from '../run/setup';
export type Screen = 'boot' | 'title' | 'new' | 'sector' | 'map' | 'prep' | 'battle' | 'result' | 'step' | 'crew' | 'over' | 'network' | 'codex' | 'history';
export interface Result { win: boolean; marks: number; t: number; rows: { id: string; name: string; dealt: number; taken: number; healed: number; kills: number; down: boolean }[]; best: number; canRetry: boolean }
type View = BattleView | HangarView | SectorView;
class Game {
  st!: Stage; view: View | null = null; run: R.Run | null = null; meta = M.loadMeta(); set = M.loadSettings(); screen: Screen = 'boot'; back: Screen = 'title'; settings = false; result: Result | null = null; sel: string | null = null; bagSel: number | null = null; toast: { text: string; color: string; t: number }[] = []; tick = 0; listeners = new Set<() => void>(); inspect: Unit | null = null; earned = 0; starters: { id: string; ab: string[] }[] = []; hover: string | null = null; fightEnd = 0; tactics = false; overSeen = false; confirm = false;
  bump = () => { this.tick++; this.listeners.forEach(f => f()); };
  get battle() { return this.view instanceof BattleView ? this.view : null; }
  say(text: string, color = '#46c8ff') { this.toast = [...this.toast.slice(-2), { text, color, t: performance.now() }]; setTimeout(() => { this.toast = this.toast.filter(t => performance.now() - t.t < 2500); this.bump(); }, 2600); this.bump(); }
  save() { M.saveRun(this.run); M.saveMeta(this.meta); }
  goto(s: Screen) { this.screen = s; this.settings = false; this.scene(); this.bump(); }
  hangar(planet: string) { if (!(this.view instanceof HangarView) || this.view.planet !== planet) { this.view?.dispose(); this.view = new HangarView(this.st, planet); } return this.view as HangarView; }
  /** Put the right 3D scene behind the current screen. */
  scene() {
    const r = this.run, port = this.st.portrait, planet = r?.planet ?? 'coast'; sfx.mood = this.screen === 'battle' || this.screen === 'prep' ? (r && R.node(r)?.kind === 'boss' ? 'boss' : 'fight') : 'menu'; sfx.inten = this.screen === 'battle' ? 0.5 : 0; sfx.root = 41 + (planet.length % 5);
    switch (this.screen) {
      case 'boot': break; case 'title': case 'network': case 'codex': case 'history': { const ids = r?.deployed.length ? r.deployed : ['bastion', 'rook', 'rue', 'relay']; this.hangar('coast').show(ids.slice(0, 4), 'title', this.screen === 'title' && !port ? 0.55 : 0); break; }
      case 'new': this.hangar('coast').show(this.starters.map(s => s.id), 'line', 0); break;
      case 'sector': if (!(this.view instanceof SectorView) || this.view.list.map(l => l.id).join() !== r!.offers.join()) { this.view?.dispose(); this.view = new SectorView(this.st, r!.offers); } break;
      case 'prep': case 'battle': case 'result': if (!this.battle) this.mount(); break;
      case 'map': this.hangar(planet).show([], 'map'); break;
      case 'over': this.hangar(planet).show(r!.deployed, 'line'); break;
      case 'crew': this.sel = this.sel && r!.heroes.some(h => h.id === this.sel) ? this.sel : r!.deployed[0]; this.hangar(planet).show([this.sel], 'crew', port ? 0.42 : 0.0); break;
      case 'step': { const s = r!.queue[0]; if (s?.t === 'upgrade') this.hangar(planet).show([s.hero], 'crew', port ? 0.55 : -0.5); else this.hangar(planet).show(r!.deployed, 'line'); break; }
      default: this.hangar(planet).show(r!.deployed, 'line');
    }
  }
  /** Decide where the player belongs right now. */
  flow() { const r = this.run; if (!r) return this.goto('title'); this.save(); if (r.phase === 'won' || r.phase === 'lost') return this.finish(r.phase === 'won'); if (r.queue.length) return this.goto('step'); this.goto(r.phase === 'sector' ? 'sector' : r.phase === 'map' ? 'map' : 'prep'); }
  start(asc: number, relic?: string) { const n = this.meta.nodes; this.run = R.newRun((Math.random() * 2 ** 31) | 0, asc, this.starters, M.pool(this.meta), { ...n }, relic); this.meta.runs++; this.view?.dispose(); this.view = null; this.flow(); }
  mount() { const r = this.run!, n = R.node(r)!; this.view?.dispose(); const b = makeBattle(n.enc!, R.crew(r), { asc: r.asc, relics: r.relics, marks: r.marks, items: R.distinct(r), behavior: r.behavior, priority: r.priority, best: r.best, overcharge: r.overcharge, meta: { hp: 0.04 * (r.perks.plating ?? 0), dmg: 0.03 * (r.perks.calib ?? 0) } }); const v = this.view = new BattleView(this.st, b, r.planet!, n.enc!.seed); v.prep = true; v.numbers = this.set.numbers; v.speed = this.set.speed; this.inspect = null; for (const u of b.units) if (u.team && !this.meta.seenEnemies.includes(u.key)) this.meta.seenEnemies.push(u.key); }
  enter(id: number) { const r = this.run!; R.enter(r, id); sfx.ui('ok'); this.save(); if (r.phase === 'prep') { this.view?.dispose(); this.view = null; } this.flow(); }
  remount() { if (this.screen === 'prep') { this.view?.dispose(); this.view = null; this.scene(); this.bump(); } }
  deploy() { const v = this.battle; if (!v || !v.prep) return; const r = this.run!; for (const u of v.b.units) if (u.team === 0) R.hero(r, u.heroId!).pos = { x: u.x, y: u.y }; v.prep = false; v.b.begin(); this.screen = 'battle'; this.fightEnd = 0; this.inspect = null; this.meta.tips.fights = (this.meta.tips.fights ?? 0) + 1; sfx.ui('ok'); sfx.roar(); this.save(); this.scene(); this.bump(); }
  /** Called every frame while fighting. */
  watch(dt: number) { const v = this.battle; if (!v || this.screen !== 'battle') return; const b = v.b, e = b.live(1).length; sfx.inten = Math.min(1, 0.3 + e * 0.05 + (b.live(0).some(u => u.hp < u.s.hp * 0.35) ? 0.3 : 0)); if (b.over) { this.fightEnd += dt; if (this.fightEnd > (b.win ? (v.boss ? 3.4 : 1.7) : 2.2)) this.conclude(); } }
  conclude() { const v = this.battle!, b = v.b, r = this.run!; const rows = b.units.filter(u => u.team === 0).map(u => ({ id: u.heroId!, name: u.name, dealt: u.stats.dealt, taken: u.stats.taken, healed: u.stats.healed + u.stats.shielded, kills: u.stats.kills, down: !u.alive })); const o = R.resolveBattle(r, b); this.result = { win: o.win, marks: o.marks, t: b.t, rows, best: b.biggest, canRetry: !o.win && r.retries > 0 }; this.screen = 'result'; if (o.win) this.save(); this.bump(); }
  proceed() { const q = this.result; this.result = null; this.view?.dispose(); this.view = null; if (q?.win) this.flow(); else { R.abandon(this.run!); this.flow(); } }
  retry() { this.run = R.retry(this.run!); this.result = null; this.view?.dispose(); this.view = null; this.say('Checkpoint restored', '#ffc94a'); this.flow(); }
  finish(win: boolean) { const r = this.run!; if (!this.overSeen) { this.overSeen = true; this.earned = M.signalFor(r, win); const m = this.meta; m.signal += this.earned; if (win) { m.wins++; if (r.asc >= m.asc && m.asc < 10) m.asc = r.asc + 1; } m.history = [{ win, asc: r.asc, act: r.act, crew: r.heroes.map(h => h.id), time: Math.round(r.time), signal: this.earned, planet: r.planet ?? r.seen[r.seen.length - 1] ?? 'coast' }, ...m.history].slice(0, 20); M.saveMeta(m); M.saveRun(null); } this.goto('over'); }
  leave() { this.run = null; this.overSeen = false; this.view?.dispose(); this.view = null; this.goto('title'); }
  done() { const r = this.run!; r.queue.shift(); this.flow(); }
  take(id: string, rank: number) { const r = this.run!, i = R.give(r, id, rank); if (!this.meta.seenItems.includes(id)) this.meta.seenItems.push(id); const m = R.mates(r, i); const h = m ? null : R.autoEquip(r, i); sfx.ui('equip'); this.say(m ? `${ITEMS[id].name}: match found. Combine it on the Crew screen.` : h ? `${ITEMS[id].name} equipped` : `${ITEMS[id].name} stowed`, '#ffc94a'); }
  syn(extra?: string) { const r = this.run!; const c = countSynergies(R.crew(r)); if (extra) return { now: c.find(q => q.key === extra)?.n ?? 0, f: FAM[extra] }; return { now: 0, f: null }; }
  planet() { return PLANETS[this.run?.planet ?? 'coast']; }
}
export const G = new Game();
