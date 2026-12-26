import type { Battle } from './battle';
export type Elem = 'phys' | 'burn' | 'cryo' | 'shock' | 'poison' | 'void';
export type ClassId = 'breaker' | 'anchor' | 'hunter' | 'sweeper' | 'controller' | 'conduit' | 'harrier' | 'sustainer';
export type GuildId = 'death_divers' | 'iron_choir' | 'lantern' | 'ash_union' | 'pale_survey' | 'scraphounds' | 'red_line' | 'quiet_hands' | 'hollow_saints' | 'stormwrights';
export type DiscId = 'shadow' | 'arc' | 'corrosion' | 'impact' | 'heat' | 'cryogenic' | 'signal' | 'salvage' | 'spore' | 'void';
export type Priority = 'nearest' | 'weakest' | 'strongest' | 'backline';
export type Behavior = 'aggressive' | 'cautious' | 'spread';

export interface Stats {
  hp: number; power: number; armor: number; barrier: number; as: number; crit: number; critMul: number; range: number; ms: number;
  evasion: number; lifesteal: number; regen: number; haste: number; // haste: ability cooldown rate
  normal: number; ability: number; dmg: number; dr: number; heal: number; shield: number; knock: number; od: number; area: number;
  burn: number; cryo: number; shock: number; poison: number; void: number; phys: number;
}
export type StatKey = keyof Stats;
export type StatusId = 'burn' | 'poison' | 'chill' | 'freeze' | 'charge' | 'stun' | 'root' | 'slow' | 'haste' | 'lock' | 'expose' | 'weaken' | 'silence' | 'fade' | 'immune' | 'taunt' | 'guard' | 'empower' | 'frail' | 'regen' | 'crack' | 'undying' | 'steady' | 'broken' | 'poised' | 'lit';
export interface Status { t: number; v: number; src: number }

/** Cast context: one per ability cast, carries the multipliers from upgrades. */
export interface Cast { p: number; area: number; knock: number; ab?: AbilityInst; el?: Elem; siphon?: number; echo?: boolean; kind: 'normal' | 'ability' | 'proc' | 'dot' }
export interface AbilityInst { id: string; mods: string[]; cd: number; def: AbilityDef; uses: number }
export interface AbilityDef {
  id: string; name: string; cls: ClassId; disc: DiscId; cd: number; range: number; cast: number; desc: string; ult?: boolean; pose?: 'aim' | 'slam' | 'raise' | 'dash' | 'throw';
  /** Pick a target, or null when casting now would be a waste. */
  want: (b: Battle, u: Unit, r: number) => Unit | null;
  fx: (b: Battle, u: Unit, t: Unit, c: Cast) => void;
}
export type Role = 'melee' | 'ranged' | 'support' | 'boss';
export interface Unit {
  id: number; team: 0 | 1; name: string; key: string; cls?: ClassId; guild?: GuildId; heroId?: string; arch?: string; role: Role;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; kx: number; ky: number; kSrc: number; kDmg: number; kStun: number; kHits: number;
  r: number; mass: number; face: number; s: Stats; hp: number; shield: number; shieldT: number;
  range: number; el: Elem; coef: number; atkCd: number; wind: number; windT: number; act: '' | 'attack' | 'cast' | 'special'; actAb?: AbilityInst; actT?: Unit | null; actFn?: () => void; recover: number;
  target: Unit | null; retarget: number; st: Partial<Record<StatusId, Status>>; abilities: AbilityInst[]; ult?: AbilityInst; od: number; gcd: number;
  dash: number; dashCd: number; dm?: string; dashT: number; dvx: number; dvy: number; dashEnd?: () => void; dashTouch?: (t: Unit) => void; touched?: Set<number>;
  leap?: { x0: number; y0: number; x1: number; y1: number; t: number; T: number; h: number; land: () => void };
  strafe: number; strafeT: number; goal?: { x: number; y: number; t: number }; priority?: Priority; home: { x: number; y: number };
  alive: boolean; boss: boolean; elite: boolean; affixes: string[]; poise: number; poiseMax: number; ai: Record<string, number>; immuneKb: boolean; born: number; summoned?: boolean;
  scale: number; mem: Record<string, number>; stats: { dealt: number; taken: number; healed: number; shielded: number; kills: number }; pose?: string; react: number; phase: number; pal?: number[]; rig?: string; noDodge: Set<number>; critFlat: number;
}
export type Shape = 'circle' | 'ring' | 'line' | 'cone';
export interface Tele { id: number; shape: Shape; x: number; y: number; r: number; r2: number; w: number; ang: number; half: number; t: number; T: number; src: Unit; team: 0 | 1; fire: () => void; cancel: boolean; follow: boolean; color: number; done?: boolean }
export interface Zone { id: number; x: number; y: number; r: number; t: number; T: number; every: number; acc: number; kind: string; el: Elem | 'heal' | 'guard'; team: 0 | 1; src: Unit; follow?: Unit; vx: number; vy: number; fn?: (z: Zone) => void; end?: (z: Zone) => void; w?: number; ang?: number; pool?: number }
export interface Shot { id: number; x: number; y: number; z: number; x0: number; y0: number; tx: number; ty: number; t: number; T: number; v: number; kind: string; el: Elem | 'heal'; target: Unit | null; arc: number; hit: (t: Unit | null, x: number, y: number) => void; team: 0 | 1; size: number }
export interface Prop { id: number; x: number; y: number; r: number; kind: 'rock' | 'barrel' | 'pylon'; hp: number; alive: boolean; h: number }
export interface HitInfo { src: Unit; dst: Unit; amt: number; el: Elem; crit: boolean; c: Cast; killed: boolean; hpLost: number; slam?: boolean; reaction?: string }
export type Ev =
  | { k: 'hit'; x: number; y: number; z: number; src: number; dst: number; amt: number; el: Elem; crit: boolean; kind: Cast['kind']; heavy: number }
  | { k: 'heal'; dst: number; amt: number } | { k: 'shield'; dst: number; amt: number }
  | { k: 'shot'; id: number; src: number } | { k: 'boom'; x: number; y: number; r: number; el: Elem | 'heal' | 'guard'; pow: number }
  | { k: 'arc'; x0: number; y0: number; x1: number; y1: number; el: Elem | 'heal'; w: number; z0?: number; z1?: number; beam?: boolean; t?: number }
  | { k: 'cone'; x: number; y: number; ang: number; half: number; r: number; el: Elem } | { k: 'line'; x: number; y: number; ang: number; len: number; w: number; el: Elem }
  | { k: 'death'; id: number; kx: number; ky: number; el: Elem } | { k: 'down'; id: number } | { k: 'spawn'; id: number } | { k: 'blink'; id: number; x0: number; y0: number; x1: number; y1: number }
  | { k: 'dash'; id: number; mode: string } | { k: 'cast'; id: number; ab: string; ult: boolean; el: DiscId } | { k: 'swing'; id: number; heavy: boolean; n: number } | { k: 'slam'; x: number; y: number; pow: number } | { k: 'word'; x: number; y: number; text: string; color: string; big?: boolean }
  | { k: 'react'; x: number; y: number; name: string; el: Elem; r: number } | { k: 'barrel'; x: number; y: number; id: number } | { k: 'break'; id: number } | { k: 'phase'; id: number; name: string } | { k: 'wave'; n: number; of: number } | { k: 'fade'; id: number } | { k: 'end'; win: boolean };
