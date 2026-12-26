import { LINES } from '../data/ship';
import type { Ev } from '../sim/types';
import type { BattleView } from '../render/view';
import { sfx } from '../audio/audio';
/** The ship's robot. He comments; he never gives orders, because the crew fights on its own. */
class P07 {
  line = ''; born = 0; until = 0; pri = 0; recent: string[] = []; bump: () => void = () => { }; planet = 'coast'; chain = 0; chainT = -9; first = false; downs = 0; quietT = 0; warned = new Set<number>();
  /** First key with something fresh to say wins. */
  say(keys: string | string[], pri = 1, hold = 5200) {
    const now = performance.now(); if (now < this.until && pri <= this.pri) return; const l = (typeof keys === 'string' ? [keys] : keys).flatMap(k => [k + ':' + this.planet, k]);
    for (const k of l) { const pool = LINES[k]; if (!pool?.length) continue; if (k.endsWith(':' + this.planet) && !k.startsWith('boss') && !k.startsWith('planet') && Math.random() < 0.5) continue; const fresh = pool.filter(t => !this.recent.includes(t)), t = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))]; this.tell(t, pri, hold); return; }
  }
  tell(t: string, pri = 1, hold = 6000) { const now = performance.now(); this.line = t; this.born = now; this.pri = pri; this.until = now + hold * 0.62; this.recent = [...this.recent.slice(-40), t]; sfx.chirp?.(t.length); this.bump(); setTimeout(() => { if (this.line === t && performance.now() >= now + hold - 60) { this.line = ''; this.bump(); } }, hold); }
  open(kind: string, planet: string) { this.planet = planet; this.chain = 0; this.first = false; this.downs = 0; this.quietT = 0; this.warned.clear(); this.until = 0; this.say(kind === 'boss' ? ['boss', 'fight'] : kind === 'elite' ? ['elite', 'fight'] : 'fight', 2, 7000); }
  hear(e: Ev, v: BattleView) {
    const b = v.b;
    if (e.k === 'death') { const u = b.units.find(x => x.id === e.id); this.chain = b.t - this.chainT < 2.6 ? this.chain + 1 : 1; this.chainT = b.t; this.quietT = b.t; if (u?.boss) this.say('bosskill', 5); else if (this.chain >= 5) this.say('chain5', 4); else if (this.chain === 4) this.say('chain4', 3); else if (this.chain === 3) this.say('chain3', 2); else if (!this.first) { this.first = true; this.say('first', 2); } else if (b.live(1).length === 1 && b.waveN >= b.waves.length && Math.random() < 0.5) this.say('lastfoe', 1); }
    else if (e.k === 'down') { this.downs++; const left = b.live(0).length; this.say(left === 1 ? 'last' : this.downs > 1 ? ['down2', 'down'] : 'down', 4); } else if (e.k === 'phase') this.say('phase', 4); else if (e.k === 'break') this.say('break', 3); else if (e.k === 'wave') this.say('wave', 2);
    else if (e.k === 'hit' && e.amt > 5) { const u = b.units.find(x => x.id === e.dst); if (u && u.team === 0 && u.alive && u.hp < u.s.hp * 0.22 && !this.warned.has(u.id)) { this.warned.add(u.id); this.say('danger', 2); } }
  }
  idle(t: number) { if (t - this.quietT > 8 && Math.random() < 0.004) { this.quietT = t; this.say('observe', 0); } }
}
export const p7 = new P07();
