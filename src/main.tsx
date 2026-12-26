import '@fontsource/saira-condensed/latin-600.css';
import '@fontsource/saira-condensed/latin-700.css';
import '@fontsource/saira-condensed/latin-800.css';
import '@fontsource/saira/latin-400.css';
import '@fontsource/saira/latin-500.css';
import '@fontsource/saira/latin-600.css';
import { render } from 'preact';
import { sfx } from './audio/audio';
import { loadPhysics } from './render/fx';
import { BattleView } from './render/view';
import { SectorView } from './render/menu';
import { Stage } from './render/stage';
import * as R from './run/run';
import { loadRun } from './run/meta';
import type { Unit } from './sim/types';
import { App } from './ui/app';
import { G } from './ui/game';
import './ui/style.css';

const canvas = document.getElementById('c') as HTMLCanvasElement; render(<App />, document.getElementById('ui')!);
async function boot() {
  try { G.st = new Stage(canvas, G.set.quality); } catch { document.getElementById('ui')!.innerHTML = '<div class="boot">This game needs WebGL 2.<br>Turn on hardware acceleration and reload.</div>'; return; }
  await loadPhysics(); await document.fonts?.ready; sfx.vol = { master: G.set.master, sfx: G.set.sfx, music: G.set.music }; G.st.shakeOn = G.set.shake; G.run = loadRun(); G.goto('title'); (window as unknown as { G: typeof G }).G = G;
  let last = performance.now(), n = 0, slow = 0, auto = false; const frame = (now: number) => { requestAnimationFrame(frame); if (auto) return; step(Math.min(0.05, (now - last) / 1000)); const d = now - last; last = now;
    // Drop a quality tier if the device cannot keep up.
    if (d > 34 && d < 400 && document.visibilityState === 'visible') slow++; else slow = Math.max(0, slow - 0.5); if (slow > 150 && G.set.quality > 0) { slow = 0; G.set.quality = (G.set.quality - 1) as 0 | 1; G.st.setQuality(G.set.quality); } };
  const step = (dt: number, draw = true) => { const v = G.view; if (v) { v.update(dt); G.watch(dt); if (draw) G.st.render(); } if (++n % 7 === 0 && (G.screen === 'battle' || G.inspect)) G.bump(); };
  Object.assign(window, { __step: (sec: number) => { auto = true; const k = Math.max(1, Math.round(sec * 30)); for (let i = 0; i < k; i++) step(1 / 30, i === k - 1); G.bump(); }, __live: () => { auto = false; last = performance.now(); } }); requestAnimationFrame(frame);
}
void boot();
addEventListener('resize', () => { if (!G.st) return; const p = G.st.portrait; G.st.resize(); if (p !== G.st.portrait) G.scene(); G.bump(); });
// Dragging heroes before a fight, tapping anyone to inspect.
let drag: Unit | null = null, moved = 0, px = 0, py = 0;
canvas.addEventListener('pointerdown', e => { sfx.start(); const v = G.view; px = e.clientX; py = e.clientY; moved = 0; if (v instanceof SectorView) { const id = v.pick(e.clientX, e.clientY); if (id) { sfx.ult(); R.choosePlanet(G.run!, id); G.flow(); } return; } if (v instanceof BattleView && v.prep) { drag = v.pick(e.clientX, e.clientY, 0); if (drag) canvas.setPointerCapture(e.pointerId); } });
canvas.addEventListener('pointermove', e => { const v = G.view; if (v instanceof SectorView) { v.hot = v.pick(e.clientX, e.clientY); canvas.style.cursor = v.hot ? 'pointer' : ''; return; } if (!(v instanceof BattleView)) { canvas.style.cursor = ''; return; } moved = Math.max(moved, Math.hypot(e.clientX - px, e.clientY - py)); if (drag && moved > 6) { const g = G.st.ground(e.clientX, e.clientY); let x = g.x * 40, y = g.z * 40; x = Math.max(-590, Math.min(-175, x)); y = Math.max(-325, Math.min(325, y)); drag.x = x; drag.y = y; for (const o of v.b.units) if (o !== drag && o.team === 0) { const d = Math.hypot(o.x - x, o.y - y); if (d < 44 && d > 0.1) { drag.x = o.x + (x - o.x) / d * 44; drag.y = o.y + (y - o.y) / d * 44; } } R.hero(G.run!, drag.heroId!).pos = { x: drag.x, y: drag.y }; v.hover = drag.id; } else if (e.pointerType === 'mouse') { const u = v.pick(e.clientX, e.clientY); v.hover = u?.id ?? null; canvas.style.cursor = u ? v.prep && !u.team ? 'grab' : 'pointer' : ''; } });
canvas.addEventListener('pointerup', e => { const v = G.view; if (v instanceof BattleView) { v.hover = null; if (moved < 7) { const u = v.pick(e.clientX, e.clientY); G.inspect = u && G.inspect !== u ? u : null; v.sel = G.inspect?.id ?? null; if (u) sfx.ui('tap'); G.bump(); } } drag = null; });
canvas.addEventListener('wheel', e => { G.st.zoom = Math.max(0.6, Math.min(1.35, G.st.zoom * (1 + e.deltaY * 0.0008))); }, { passive: true });
addEventListener('keydown', e => { if ((e.target as HTMLElement).tagName === 'INPUT') return; const v = G.battle; if (e.code === 'Space' && v) { e.preventDefault(); if (G.screen === 'prep') G.deploy(); else if (G.screen === 'battle') { v.paused = !v.paused; G.bump(); } } if (e.key === 's' && G.screen === 'battle' && v) { const l = [1, 1.5, 2, 3]; v.speed = G.set.speed = l[(l.indexOf(v.speed) + 1) % 4] ?? 1; G.bump(); } if (e.key === 'Escape') { if (G.inspect) { G.inspect = null; if (v) v.sel = null; } else if (G.settings) G.settings = false; else if (G.screen === 'battle' && v) v.paused = !v.paused; else G.settings = true; G.bump(); } });
document.addEventListener('visibilitychange', () => { const v = G.battle; if (document.hidden && v && G.screen === 'battle' && !v.b.over) { v.paused = true; G.bump(); } });
