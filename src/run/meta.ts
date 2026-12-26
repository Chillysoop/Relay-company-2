import { GUILDS, HEROES, HERO_IDS } from '../data/heroes';
import type { GuildId } from '../sim/types';
import type { Run } from './run';
export interface Meta { v: 1; signal: number; nodes: Record<string, number>; asc: number; runs: number; wins: number; seenItems: string[]; seenEnemies: string[]; seenRelics: string[]; history: { win: boolean; asc: number; act: number; crew: string[]; time: number; signal: number; planet: string }[]; tips: Record<string, number> }
export interface Settings { master: number; sfx: number; music: number; quality: 0 | 1 | 2; numbers: boolean; shake: boolean; speed: number }
const load = <T>(k: string, d: T): T => { try { const s = localStorage.getItem(k); return s ? { ...d, ...JSON.parse(s) } : d; } catch { return d; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable: this session only */ } };
export const loadMeta = () => load<Meta>('rc2.meta', { v: 1, signal: 0, nodes: {}, asc: 0, runs: 0, wins: 0, seenItems: [], seenEnemies: [], seenRelics: [], history: [], tips: {} });
export const saveMeta = (m: Meta) => save('rc2.meta', m);
export const loadSettings = () => load<Settings>('rc2.set', { master: 0.8, sfx: 0.8, music: 0.5, quality: (matchMedia?.('(pointer:coarse)').matches ? 1 : 2), numbers: true, shake: true, speed: 1 });
export const saveSettings = (s: Settings) => save('rc2.set', s);
export const loadRun = (): Run | null => { try { const s = localStorage.getItem('rc2.run'); return s ? JSON.parse(s) as Run : null; } catch { return null; } };
export const saveRun = (r: Run | null) => { try { if (r) localStorage.setItem('rc2.run', JSON.stringify(r)); else localStorage.removeItem('rc2.run'); } catch { /* ignore */ } };
const BASE = 'rook torque bastion keel rue finch cinder brine silt null relay volt rivet skitter lumen sable'.split(' ');
export interface NetNode { id: string; name: string; desc: string; cost: number[]; group: 'Supply' | 'Rigs' | 'Channels'; color?: string }
export const NETWORK: NetNode[] = [
  { id: 'stash', name: 'Dock Stash', desc: '+30 starting Marks per rank', cost: [20, 40, 70], group: 'Supply' }, { id: 'toolbelt', name: 'Toolbelt', desc: 'Start with an uncommon item. Rank 2 adds a rare', cost: [50, 110], group: 'Supply' }, { id: 'stock', name: 'Trade Permit', desc: 'Bazaars stock one more item', cost: [60], group: 'Supply' }, { id: 'reroll', name: 'Second Look', desc: 'One free reroll at every draft', cost: [80], group: 'Supply' }, { id: 'relic', name: 'Relic Locker', desc: 'Choose one of three relics at the start of a run', cost: [150], group: 'Supply' },
  { id: 'plating', name: 'Hull Plating', desc: '+4% crew HP per rank', cost: [30, 60, 100], group: 'Rigs' }, { id: 'calib', name: 'Calibration', desc: '+3% crew damage per rank', cost: [30, 60, 100], group: 'Rigs' }, { id: 'training', name: 'Drill Deck', desc: 'Starting heroes begin at level 2', cost: [120], group: 'Rigs' }, { id: 'beacon', name: 'Relay Beacon', desc: '+1 retry per run', cost: [160], group: 'Rigs' },
  ...(Object.keys(GUILDS) as GuildId[]).map(g => ({ id: 'ch_' + g, name: GUILDS[g].name, desc: 'Recruit ' + HERO_IDS.filter(h => HEROES[h].guild === g && !BASE.includes(h)).map(h => HEROES[h].name).join(', '), cost: [35], group: 'Channels' as const, color: GUILDS[g].color })),
];
export const pool = (m: Meta) => HERO_IDS.filter(h => BASE.includes(h) || m.nodes['ch_' + HEROES[h].guild]);
export const signalFor = (r: Run, win: boolean) => Math.round((r.stats.fights * 2 + r.stats.elites * 4 + r.stats.bosses * 12 + (win ? 50 : 0)) * (1 + r.asc * 0.12));
export const ASCENSION = ['Standard contract.', 'Elites carry one more affix.', 'Enemies deal 8% more damage.', 'Ordinary fights bring one more wave.', 'World bosses start one phase angrier.', 'Bosses have 10% more HP.', 'Your crew recovers half as much after a fight.', 'Bazaar prices rise 25%.', 'Every enemy arrives with a shield.', 'Downed heroes return from a world boss at 40% HP.', 'The Crown has 35% more HP.'];
