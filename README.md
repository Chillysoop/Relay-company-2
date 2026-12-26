# Relay Company 2

A ground-up rebuild of [Relay Company](https://github.com/Chillysoop/relay-company): a neon-industrial 3D roguelike autobattler. Pick two salvagers, cross four worlds, build a crew that works together, and bring down The Crown. A full run is designed to take 45 to 60 minutes.

Heroes fight on their own. You decide who goes, where they start, what they carry, who they target and how they behave.

## Play

```sh
npm install
npm run dev        # development server
npm run build      # production build in dist/
npm start          # serve the production build
npm run desktop    # build if needed, then open in its own window
npx vite build --mode single   # one self-contained HTML file in dist-single/
```

**Windows shortcut:** put a copy of `desktop/Relay Company 2.cmd` on your desktop. Each launch pulls `main`, rebuilds only if something changed, and opens the game in its own Chrome or Edge window. If the update fails, it starts the last working version. The game installs to `Games\Relay Company 2` in your user folder, and saves live in `%LOCALAPPDATA%\RelayCompany2`, so updates never touch them. Settings shows the version you are playing.

Needs Git, Node 20 or newer and a browser with WebGL 2.

**Controls:** drag heroes before a fight to place them. Click or tap anyone to inspect them. `Space` deploys and pauses, `S` changes speed, `Esc` backs out, the mouse wheel zooms. Target, Behavior and Formation can be changed at any time, including mid-fight.

## The ship and the route

Between fights you live aboard. The rooms, planet surfaces, bazaars and space contacts are the original game's own paintings, drawn as live scenes: lamps flicker, dust drifts, space moves behind the glass, and your crew stands in the room.

- **Star chart:** the whole route is visible from the start. Pick lanes between worlds; a lane with a signal on it holds an encounter.
- **Planet surface:** every stop sits on the painted ground. You walk forward along the roads to the boss.
- **Rooms:** control room, crew deck, medbay, relic gallery, Combobulator, salvage pads, crew quarters and the cockpit.
- **P-07** comments on all of it, using his original script.

Every class has its own dash with its own charges, shown as pips on its card in a fight.

To bring paintings in again after they change in the original repo: `python3 tools/import_art.py <original repo>/defold/assets`. Everything is placed in a shared 1366 x 768 space (`src/data/ship.ts`).

## What carried over

| From the original | Here |
| --- | --- |
| 8 classes, 48 heroes, 10 guilds, 10 disciplines | All of them |
| 84 abilities | All of them, rewritten on the new physics |
| 28 synergy families | All of them, three tiers each |
| 298 items | 204, with their original icons |
| 31 team relics | All of them, some with new effects |
| 10 planets, their enemies and world bosses | Nine worlds plus Worldfall, one law each |
| Elite affixes, Ascension 0 to 10, combining duplicates | Yes |

## What is new

- **Physics combat.** Knockback has momentum. Bodies hit walls and each other for real damage, barrels chain, and fallen enemies break into rigid-body parts.
- **Element reactions.** Burn and cryo make Thermal Shock; cryo and shock, Superconduct; burn and poison, Combust; shock and poison, Ionize. Physical hits shatter frozen enemies.
- **Break.** Elites and bosses have a poise bar. Empty it and they are stunned and take 40% more damage.
- **Overcharge.** Make any ordinary or elite fight 25% harder for better drafts and more Marks.
- **Ability upgrades.** Echo, infusions, Siphon and eleven others stack on individual abilities.
- **Relay network.** Signal earned each run unlocks heroes, supplies and rig upgrades permanently.
- **Everything is generated in code** except the item icons: characters, worlds, effects, music and sound.

## Layout

| Path | Purpose |
| --- | --- |
| `src/sim/` | Deterministic combat at 60 ticks per second. No rendering, no DOM. |
| `src/data/` | Heroes, abilities, synergies, items, relics, planets |
| `src/run/` | Run state, maps, drafts, events, permanent progress, and a bot that plays full runs |
| `src/render/` | Three.js stage, procedural rigs and arenas, effects, Rapier debris |
| `src/ui/` | Preact interface |
| `src/audio/` | Synthesized effects and score |
| `tools/` | Balance simulator and headless screenshot tools |

Enemy stats live in one place, `src/sim/enemies.ts`, and scale by one shared threat curve. The only exceptions are the visible rules: elites, Overcharge, Ascension, and lighter enemies until your company has owned four heroes.

## Checks

```sh
npm test           # every ability, item, synergy, relic, world and boss runs in a real fight
npm run balance    # 24 simulated runs each for weak, average and strong crews
```

The balance bot plays without retries. Weak crews should win no runs, and well-built ones should win most of theirs once retries are counted.
