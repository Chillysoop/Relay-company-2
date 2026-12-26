import { playRun, type FightLog, type Skill } from '../src/run/bot';
const N = +(process.argv[2] ?? 24), asc = +(process.argv[3] ?? 0); const t0 = Date.now();
for (const s of ['bare', 'middle', 'solid'] as Skill[]) {
  const all: FightLog[] = []; let wins = 0; const ends: Record<string, number> = {};
  for (let i = 0; i < N; i++) { const q = playRun(1000 + i, s, asc); all.push(...q.fights); if (q.win) wins++; else { const f = q.fights[q.fights.length - 1]; const k = `${f.act + 1}:${f.kind}`; ends[k] = (ends[k] ?? 0) + 1; } }
  const avg = (l: number[]) => l.length ? (l.reduce((a, b) => a + b, 0) / l.length).toFixed(1) : '-';
  console.log(`${s.padEnd(7)} runs won ${(wins / N * 100).toFixed(0)}%  ends ${JSON.stringify(ends)}`);
  for (const k of ['fight', 'elite', 'boss']) console.log('   ', k.padEnd(6), [0, 1, 2, 3].map(a => { const l = all.filter(f => f.act === a && f.kind === k); return `act${a + 1}: ${avg(l.map(f => f.t))}s win ${l.length ? Math.round(l.filter(f => f.win).length / l.length * 100) : '-'}% down ${avg(l.map(f => f.down))} (n${l.length})`; }).join('  | '));
}
console.log(((Date.now() - t0) / 1000).toFixed(0) + 's');
