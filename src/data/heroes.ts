import type { ClassId, DiscId, Elem, GuildId, Stats } from '../sim/types';
export interface ClassDef { id: ClassId; name: string; blurb: string; trait: string; color: string; hp: number; armor: number; ms: number; as: number; coef: number; range: number; melee?: boolean; el: Elem; mass: number; r: number; bonus?: Partial<Stats> }
const C = (id: ClassId, name: string, color: string, blurb: string, trait: string, hp: number, armor: number, ms: number, as: number, coef: number, range: number, el: Elem, mass: number, r: number, bonus: Partial<Stats> = {}): ClassDef => ({ id, name, color, blurb, trait, hp, armor, ms, as, coef, range, el, mass, r, bonus, melee: range < 100 });
export const CLASSES: Record<ClassId, ClassDef> = {
  breaker: C('breaker', 'Breaker', '#ff8a2b', 'Close-range disruption. Throws bodies into bodies.', 'Pressure Work: +2 Power', 160, 9, 186, 0.87, 0.75, 46, 'phys', 1.5, 21, { power: 2 }),
  anchor: C('anchor', 'Anchor', '#5aa9ff', 'Domes, posts and pylons. Holds ground for everyone else.', 'Braced Rig: +12 barrier each fight', 172, 11, 158, 0.74, 0.7, 48, 'phys', 2.1, 23, { barrier: 12 }),
  hunter: C('hunter', 'Hunter', '#4fd6c0', 'Precision fire. Deletes whatever matters most.', 'Survey Eye: +5% critical chance', 108, 3, 194, 0.8, 0.68, 330, 'phys', 0.9, 17, { crit: 0.05 }),
  sweeper: C('sweeper', 'Sweeper', '#ffb03a', 'Burn, poison and pools. Clears groups.', 'Sealed Lines: +8% area', 115, 3, 176, 0.74, 0.55, 235, 'burn', 1.1, 18, { area: 0.08 }),
  controller: C('controller', 'Controller', '#b07bff', 'Gravity, stasis and silence. Decides where enemies stand.', 'Feedback Rig: +8 barrier each fight', 110, 3, 180, 0.8, 0.55, 255, 'void', 1, 18, { barrier: 8 }),
  conduit: C('conduit', 'Conduit', '#46c8ff', 'Chain lightning and overclocks. Charges the whole crew.', 'Copper Bus: +8% ability haste', 110, 3, 188, 0.87, 0.55, 260, 'shock', 1, 17, { haste: 0.08 }),
  harrier: C('harrier', 'Harrier', '#ff5478', 'Never where you left them. Dashes, ricochets, backstabs.', 'Light Rig: +12 speed, +5% critical chance', 105, 2, 236, 1.18, 0.46, 260, 'phys', 0.8, 16, { ms: 12, crit: 0.05 }),
  sustainer: C('sustainer', 'Sustainer', '#7dffb0', 'Repairs, seals and rescues. Never required.', 'Field Practice: +0.8 HP per second', 114, 3, 180, 0.77, 0.52, 260, 'phys', 1, 18, { regen: 0.8 }),
};
/** Every class moves its own way. n charges, each back after cd seconds; T is travel time and d the reach. */
export interface DashDef { name: string; mode: 'leap' | 'skid' | 'shadow' | 'jets' | 'vent' | 'blink' | 'spark' | 'glide'; n: number; cd: number; T: number; d: number; gap: number; text: string }
export const DASH: Record<ClassId, DashDef> = {
  breaker: { name: 'Piston Leap', mode: 'leap', n: 1, cd: 5.5, T: 0.5, d: 420, gap: 0.6, text: 'Leaps onto a target and throws everyone around the landing.' },
  anchor: { name: 'Brace Skid', mode: 'skid', n: 2, cd: 4, T: 0.26, d: 150, gap: 0.6, text: 'Skids shield-first and shoves whatever is in the way.' },
  hunter: { name: 'Shadow Lunge', mode: 'shadow', n: 2, cd: 3.5, T: 0.2, d: 220, gap: 0.4, text: 'A long, low lunge to a clean firing lane.' },
  harrier: { name: 'Jet Skip', mode: 'jets', n: 4, cd: 1.5, T: 0.11, d: 120, gap: 0.2, text: 'Short jet bursts, over and over, usually behind you.' },
  sweeper: { name: 'Vent Slide', mode: 'vent', n: 2, cd: 4.5, T: 0.3, d: 170, gap: 0.5, text: 'Slides on a burst of hot exhaust.' },
  controller: { name: 'Phase Blink', mode: 'blink', n: 1, cd: 6, T: 0.03, d: 420, gap: 0.5, text: 'Gone from one place, standing in another.' },
  conduit: { name: 'Arc Step', mode: 'spark', n: 3, cd: 2.5, T: 0.12, d: 175, gap: 0.3, text: 'Travels as lightning.' },
  sustainer: { name: 'Rescue Glide', mode: 'glide', n: 2, cd: 3.5, T: 0.27, d: 185, gap: 0.5, text: 'Glides to whoever needs help, or away from whoever does not.' },
};
export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];
export const GUILDS: Record<GuildId, { name: string; color: string; line: string }> = {
  death_divers: { name: 'Death Divers', color: '#7a8cff', line: 'They go down first and come up last.' }, iron_choir: { name: 'Iron Choir', color: '#d9b36a', line: 'Every strike lands on the beat.' },
  lantern: { name: 'Lantern Company', color: '#ffe07a', line: 'Light it, study it, bring it down.' }, ash_union: { name: 'Ash Union', color: '#ff6a3c', line: 'Pressure is a promise.' },
  pale_survey: { name: 'Pale Survey', color: '#c9f0ff', line: 'Distance is just another tool.' }, scraphounds: { name: 'Scraphounds', color: '#b9c24a', line: 'Nothing is broken until they say so.' },
  red_line: { name: 'Red Line', color: '#ff3d4f', line: 'Stopping is how you get hit.' }, quiet_hands: { name: 'Quiet Hands', color: '#a5a0c8', line: 'Measured twice. Finished once.' },
  hollow_saints: { name: 'Hollow Saints', color: '#8ff0c9', line: 'Your wound is shared here.' }, stormwrights: { name: 'Stormwrights', color: '#5ad1ff', line: 'They built the storm. They hold the switch.' },
};
export const DISCS: Record<DiscId, { name: string; color: string }> = { shadow: { name: 'Shadow', color: '#9a7bff' }, arc: { name: 'Shock', color: '#46c8ff' }, corrosion: { name: 'Poison', color: '#a6ff3d' }, impact: { name: 'Impact', color: '#ffb16b' }, heat: { name: 'Burn', color: '#ff6a2b' }, cryogenic: { name: 'Cryo', color: '#a8ecff' }, signal: { name: 'Signal', color: '#ffd45e' }, salvage: { name: 'Salvage', color: '#c9b48a' }, spore: { name: 'Spore', color: '#7dffb0' }, void: { name: 'Void', color: '#d05bff' } };
export interface HeroDef { id: string; name: string; cls: ClassId; guild: GuildId }
const R = 'rue:hunter:pale_survey rook:breaker:death_divers torque:breaker:ash_union crag:breaker:death_divers bastion:anchor:scraphounds keel:anchor:lantern finch:hunter:quiet_hands cinder:sweeper:ash_union brine:sweeper:scraphounds silt:controller:hollow_saints null:controller:iron_choir relay:conduit:stormwrights volt:conduit:iron_choir rivet:harrier:red_line skitter:harrier:quiet_hands lumen:sustainer:lantern venn:hunter:lantern knurl:breaker:ash_union latch:breaker:quiet_hands dredge:breaker:stormwrights trestle:anchor:scraphounds vellum:anchor:hollow_saints plinth:anchor:iron_choir moss:sweeper:ash_union orrery:hunter:lantern mica:hunter:quiet_hands gasket:sweeper:scraphounds scree:sweeper:ash_union tallow:sweeper:lantern splice:controller:pale_survey quill:controller:pale_survey ledger:controller:iron_choir fuse:conduit:stormwrights prism:conduit:pale_survey knot:conduit:iron_choir swoop:harrier:red_line iona:conduit:iron_choir gyro:harrier:scraphounds nacre:sustainer:hollow_saints edda:sustainer:lantern tessell:sustainer:iron_choir kit:harrier:red_line whisk:harrier:quiet_hands sable:sustainer:hollow_saints hush:controller:hollow_saints pax:anchor:scraphounds bloom:sustainer:hollow_saints vela:hunter:pale_survey';
export const HEROES: Record<string, HeroDef> = Object.fromEntries(R.split(' ').map(s => { const [id, cls, guild] = s.split(':'); return [id, { id, name: id[0].toUpperCase() + id.slice(1), cls: cls as ClassId, guild: guild as GuildId }]; }));
export const HERO_IDS = Object.keys(HEROES);
