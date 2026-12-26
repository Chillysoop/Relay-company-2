// Small seeded generator. Every random choice in a run goes through one of these so runs can be replayed.
export class Rng {
  s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 1; }
  next() { this.s = (this.s + 0x6d2b79f5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(l: readonly T[]): T { return l[Math.floor(this.next() * l.length)]; }
  shuffle<T>(l: readonly T[]): T[] { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  sample<T>(l: readonly T[], n: number): T[] { return this.shuffle(l).slice(0, n); }
  weighted<T>(l: readonly T[], w: (t: T) => number): T { let s = 0; for (const x of l) s += w(x); let r = this.next() * s; for (const x of l) { r -= w(x); if (r <= 0) return x; } return l[l.length - 1]; }
}
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
