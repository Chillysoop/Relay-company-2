import { playRun } from '../src/run/bot';
const m: Record<string, number[]> = {}; for (const s of ['middle', 'solid'] as const) for (let i = 0; i < 70; i++) for (const f of playRun(5000 + i, s).fights) if (f.kind === 'boss') { const k = f.planet; (m[k] ??= [0, 0, 0]); m[k][0]++; if (f.win) m[k][1]++; m[k][2] += f.t; }
for (const k in m) console.log(k.padEnd(11), 'n' + m[k][0], 'win', Math.round(m[k][1] / m[k][0] * 100) + '%', (m[k][2] / m[k][0]).toFixed(0) + 's');
