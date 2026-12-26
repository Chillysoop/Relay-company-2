import raw from './contacts.json';
import p07 from './p07.json';
import type { Rarity } from './items';
/** Everything painted lives in one 1366 x 768 space, and every control is placed in it. */
export const PW = 1366, PH = 768;
const files = import.meta.glob('../art/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const art = (n: string) => files[`../art/${n}.webp`];
export interface ContactOption { label: string; next?: number; finish?: string; cost?: number; marks?: number; scene: string; fx?: { xp?: number; heal?: number; hp?: number; od?: number; item?: Rarity; recruit?: number; risk?: 'relic'; p?: number } }
export interface Contact { name: string; tone: string; signal: string; steps: { title: string; text: string; voice: string; crew: string; options: ContactOption[] }[]; endings: Record<string, string> }
export const CONTACTS = raw as unknown as Record<string, Contact>; export const CONTACT_IDS = Object.keys(CONTACTS);
export const LINES = p07 as Record<string, string[]>;
/** Where each planet's painting has room for its four stops, and where its boss lives. */
const std = [274, 470, 666, 862]; const L = (door: [number, number], cols = std) => ({ cols, boss: { x: door[0], y: door[1] } });
export const LANDS: Record<string, { cols: number[]; boss: { x: number; y: number } }> = { coast: L([1078, 322], [242, 418, 594, 770]), canyon: L([1238, 342]), frost: L([1210, 344]), fungal: L([1218, 316]), haunted: L([1208, 338]), thumb: L([1198, 374]), apocalypse: L([1204, 382]), furnace: L([1218, 336]), eclipse: L([1172, 262]), worldfall: L([1262, 292], [270, 470, 670, 865]) };
export type Win = 'none' | 'space' | 'keep';
export interface RoomDef { img: string; win?: Win; focus?: number; dim?: number }
export const ROOMS: Record<string, RoomDef> = { title: { img: 'room-pilot', win: 'space', focus: 640 }, hq: { img: 'room-hq', focus: 700 }, chart: { img: 'room-chart', win: 'keep', focus: 690 }, contact: { img: 'room-cockpit', win: 'space', focus: 680 }, event: { img: 'room-cockpit', win: 'space', focus: 680 }, deck: { img: 'room-deck', focus: 683 }, quarters: { img: 'room-quarters', focus: 680 }, trade: { img: 'room-trade', focus: 632 }, medbay: { img: 'room-medbay', focus: 620 }, combo: { img: 'room-combo', focus: 900 }, relics: { img: 'room-relics', focus: 683 }, casino: { img: 'room-casino', win: 'none', focus: 640 }, fuel: { img: 'room-fuel', focus: 560 }, bridge: { img: 'room-bridge', win: 'space', focus: 683 }, advance: { img: 'room-advance', focus: 683 }, company: { img: 'room-company', focus: 683 }, dispatch: { img: 'room-dispatch', focus: 700 } };
