import { ABILITIES, CLASS_ABILITIES } from '../data/abilities';
import { CLASSES, HEROES } from '../data/heroes';
import { AFFIXES, PLANETS } from '../data/planets';
import { RELICS, RELIC_IDS } from '../data/relics';
import { art } from '../data/ship';
import { ARCH } from '../sim/enemies';
import { Rng } from '../sim/rng';
import type { Behavior, Priority } from '../sim/types';
import { sfx } from '../audio/audio';
import { fit } from '../render/room';
import { pool } from '../run/meta';
import * as R from '../run/run';
import { Art, Btn, Face, Ico, Marks } from './bits';
import { G } from './game';
import { p7 } from './p07';
export type Css = Record<string, string | number | undefined>;
export const PRI: [Priority, string][] = [['nearest', 'Nearest'], ['weakest', 'Weakest'], ['strongest', 'Strongest'], ['backline', 'Back line']]; export const BEH: [Behavior, string][] = [['aggressive', 'Aggressive'], ['cautious', 'Cautious'], ['spread', 'Spread']];
export const NODE: Record<string, [string, string]> = { fight: ['Fight', 'An ordinary battle'], elite: ['Elite', 'Harder fight, better drafts'], boss: ['World boss', 'Relic and a top item draft'], event: ['Anomaly', 'Something unknown'], bazaar: ['Bazaar', 'Spend your Marks'], medbay: ['Medbay', 'Repair or train'], cache: ['Cache', 'A free item draft'], recruit: ['Beacon', 'A new recruit'] };
export const go = (s: typeof G.screen) => () => G.goto(s);
export const Head = ({ t, sub, back, right }: { t: string; sub?: string; back?: () => void; right?: preact.ComponentChildren }) => <header class="head">{back ? <Btn kind="ico" snd="back" title="Back" on={back}><Ico n="back" /></Btn> : null}<div><h2>{t}</h2>{sub ? <p>{sub}</p> : null}</div><span class="sp" />{right}</header>;
export function Foes({ n }: { n: R.MapNode }) { const m: Record<string, number> = {}; for (const w of n.enc!.roster) for (const e of w) m[e.from + ':' + e.key + (e.elite ? ':' + e.affix!.join('+') : '')] = (m[e.from + ':' + e.key + (e.elite ? ':' + e.affix!.join('+') : '')] ?? 0) + e.n; return <span class="foes">{Object.entries(m).map(([k, c]) => { const [f, key, af] = k.split(':'), d = PLANETS[f].enemies.find(e => e.key === key)!; return <span key={k} class={af ? 'el' : ''} title={ARCH[d.arch].blurb}>{c > 1 ? c + ' ' : ''}{af ? af.split('+').map(a => AFFIXES[a].name).join(' ') + ' ' : ''}{d.name}</span>; })}</span>; }
export function CrewStrip() { const r = G.run!; return <div class="strip">{r.heroes.map(h => <button key={h.id} class={'mini' + (r.deployed.includes(h.id) ? '' : ' res') + (h.down ? ' down' : '')} onClick={() => { G.sel = h.id; G.goto('crew'); }}><Face id={h.id} s={46} dim={h.down} /><span><b>{HEROES[h.id].name}</b><i>{h.down ? 'Down' : `Level ${h.lvl}`}</i><u><s style={{ width: h.hp * 100 + '%' }} /></u></span></button>)}</div>; }
export const cost = () => { const r = G.run!; const free = (r.perks.reroll ?? 0) + (R.has(r, 'reroll') ? 1 : 0); return r.rerolls < free ? 0 : 15 + 15 * (r.rerolls - free); };
export const Reroll = ({ on }: { on: () => void }) => { const r = G.run!, c = cost(); return <Btn dis={r.marks < c} snd="coin" on={() => { r.marks -= c; r.rerolls++; on(); G.save(); G.bump(); }}><Ico n="dice" />Reroll{c ? <Marks n={c} /> : <small>free</small>}</Btn>; };
export function own(id: string, rank: number) { const r = G.run!; const m = [...r.bag, ...r.heroes.flatMap(h => Object.values(h.gear))].find(i => i!.id === id && i!.rank === rank && rank < 3); return m ? <span class="match"><Ico n="fuse" s={15} />Combines to {'★'.repeat(rank + 1)}</span> : null; }
/** The six people waiting for a contract. */
export const S: { offers: { id: string; ab: string[] }[]; relics: string[]; asc: number; relic?: string; hov: number } = { offers: [], relics: [], asc: 0, relic: undefined, hov: 0 };
export function rollStarters() { const g = new Rng((Math.random() * 1e9) | 0), l = g.shuffle(pool(G.meta)), out: string[] = []; for (const id of l) { if (out.length === 6) break; if (out.some(o => HEROES[o].cls === HEROES[id].cls)) continue; out.push(id); } S.offers = out.map(id => ({ id, ab: g.sample(CLASS_ABILITIES[HEROES[id].cls], 2) })); G.starters = S.offers.slice(0, 2); S.relics = G.meta.nodes.relic ? g.sample(RELIC_IDS, 3) : []; S.relic = S.relics[0]; S.asc = Math.min(S.asc, G.meta.asc); }

/** A piece of interface bolted to a spot in the painting: x, y, width, height in painting space. On a phone it joins a scrolling column. */
export function At({ r, c = '', children, style, on, title, dis, id }: { r: [number, number, number, number]; c?: string; children?: preact.ComponentChildren; style?: Css; on?: () => void; title?: string; dis?: boolean; id?: string }) {
  const f = fit(G.st.w, G.st.h, G.focus), k = f.k, [x, y, w, h] = r; const pos: Css = f.port ? {} : { left: (f.ox + x * f.sx) / k + 'px', top: (f.oy + y * f.sy) / k + 'px', width: w * f.sx / k + 'px', height: h * f.sy / k + 'px', zoom: String(k) }; const p = { class: 'at ' + (f.port ? 'flow ' : '') + c, style: { ...style, ...pos } as Css, title, id };
  return on ? <button {...p} disabled={dis} onClick={() => { sfx.start(); on(); }} onMouseEnter={() => { if (!dis) sfx.ui('hover'); }}>{children}</button> : <div {...p}>{children}</div>;
}
/** Something in the room you can use. The object itself is the button. */
export const Hot = ({ r, t, sub, on, k = '', lab = 'b' }: { r: [number, number, number, number]; t: string; sub?: string; on: () => void; k?: string; lab?: string }) => <At r={r} c={'hot l' + lab + ' ' + k} on={() => { sfx.ui('ok'); on(); }} title={t}><i class="br" /><span class="tag2"><b>{t}</b>{sub ? <small>{sub}</small> : null}</span></At>;
/** P-07's speech, typed onto glass. */
export function Say({ r, c = '' }: { r: [number, number, number, number]; c?: string }) { const l = p7.line; return <At r={r} c={'say ' + c + (l ? ' on' : '')}>{l ? <><img src={art('p07')} alt="" /><p key={l}><b>P-07</b>{l}</p></> : null}</At>; }
export function RunBar({ hq = true, crew = true }: { hq?: boolean; crew?: boolean }) { const r = G.run!, fuse = R.anyCombine(r); return <div class="runbar"><Marks n={r.marks} /><span class="lbl">World {Math.min(4, r.act + 1)} of 4{r.asc ? `, Ascension ${r.asc}` : ''}</span><span class="relics">{r.relics.map(x => <span key={x} title={`${RELICS[x].name}: ${RELICS[x].desc}`}><Art id={'relic:' + x} s={26} /></span>)}</span><span class="sp" />{fuse ? <Btn kind="hot" on={go('fuse')}><Ico n="fuse" />Combine</Btn> : null}{crew ? <Btn on={go('crew')}><Ico n="crew" />Crew{r.bag.length ? <small>{r.bag.length}</small> : null}</Btn> : null}{hq ? <Btn on={go('hq')}><Ico n="ship" />Ship</Btn> : null}<Btn kind="ico" title="Settings" on={() => { G.settings = true; G.bump(); }}><Ico n="gear" /></Btn></div>; }
void ABILITIES; void CLASSES;
