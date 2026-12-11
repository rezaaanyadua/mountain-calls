# mountain-calls

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rezaaanyadua/mountain-calls/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rezaaanyadua/mountain-calls/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

**When the Mountain Calls** — an original ASCII roguelike in the browser. One `@` adventurer crosses a seeded mountain pass of nine connected regions, one keyboard turn at a time. Each seed sets a single quest: recover a relic, break a curse, or drive out a beast. A true clue points the way, the gear you find gets you past the danger, and the pass is changed when you turn back through it. Death ends the run, and the run reports its outcome.

## The pass

- **9 regions, 1–9**: Trailhead, Pinefoot, Goat Track, Foxhollow, The Hollow, Riverbend, Crag Steps, Wind Gap, The Summit — every seed shuffles the quest, the target region, and the placements.
- **One quest per seed**: `?seed=N` fixes it. A traveller's rumour at the start names the wrong region; only the `?` clue stone in Goat Track tells the truth.
- **Gear gates danger**: the Climbing Rope crosses the gaps into the Summit, the Storm Lantern lights the dark of the Hollow, the Wool Cloak stops the Summit's cold (1 HP a turn without it).
- **Ordinary encounters are the game**: step into a wolf, bear, serpent or the Grey Beast and choose — `[A]`ttack (high ground `^` +2, surprise from brush `%` doubles it, `[B]`race adds +3 next strike), `[T]`hrow a stone (2 damage, no reply), `[D]` step back out of reach, `[B]` brace and take the hit. Every choice changes how the fight ends.
- **The pass changes behind you**: finishing the quest shifts the mountain — rockfalls block the old way (only where the way stays open), snow settles, a fresh crack opens a shortcut, new wolves wake, and a storm closes your sight. Then walk back down to the Trailhead alive.

## Run it

```sh
node serve.ts
# open http://localhost:8080 — arrows / WASD / HJKL move, E examine, R eat a ration, . wait, P pause
```

A run in the browser needs no network and no build step: `game/index.html` plus its ES modules under `game/src/`.

## Screenshots

`shots.json` lists the four staged scenes (`?shot=start|encounter|return|end&seed=1`), each played forward from a fresh world by the autopilot in `game/src/shots.js` — real renders of the game's own code, never edited. Seed 1 is the staged seed: a curse in Region 7, won in 228 turns.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun game library (`vendor/makefun-game.ts`, unchanged from the kit).

## Files

- `game/index.html` — the page: ASCII map on the left, seed / region / quest / clue / gear / log panels on the right.
- `game/src/config.js` — every tuning number, name and colour.
- `game/src/random.js` — the seeded generator (mulberry32): one seed, one mountain.
- `game/src/world.js` — the rules: map generation, quest, gear, enemies, encounters, the shifting pass.
- `game/src/render.js` — drawing only: world state in, coloured characters and panels out.
- `game/src/input.js` — keyboard and pointer input, one action per press.
- `game/src/shots.js` — the screenshot scenes: an autopilot that plays the real rules.
- `game/src/main.js` — boot, screens (title / play / paused / over), `?seed=` and `?shot=`.
- `main.ts`, `serve.ts`, `vendor/makefun-game.ts` — the kit's hand-in and local server, unchanged.

All glyphs are drawn in plain text by the game itself — no external art, no library, no network. MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?ref=rezaaanyadua&utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
