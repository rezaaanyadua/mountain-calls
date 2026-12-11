// Drawing only: the world's state and the current screen in, pixels and text
// out. The map is a grid of coloured characters in a <pre>; the side panel
// names the seed, the region, the quest, the clue and the gear, so the whole
// run reads at a glance — and reads when a screenshot is shrunk.
import { GEAR, MAP, PALETTE, QUESTS, REGION_NAMES } from './config.js';
import { regionOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TILE_CLASS = {
  '#': 't-wall', '.': 't-floor', '~': 't-water', '^': 't-high', '%': 't-brush',
  '*': 't-snow', X: 't-chasm', $: 't-relic', '!': 't-shrine', '?': 't-clue',
  r: 't-gear', l: 't-gear', c: 't-gear',
  '@': 't-player', w: 't-enemy', b: 't-enemy', s: 't-enemy', B: 't-beast',
};

/** What the map shows for one tile: fog hides what the adventurer cannot see. */
function tileChar(world, x, y) {
  const state = world.state;
  if (x === state.player.x && y === state.player.y) return '@';
  const enemy = state.enemies.find((e) => e.x === x && e.y === y && e.hp > 0);
  if (enemy && world.visible(x, y)) return enemy.glyph;
  const item = state.items.find((i) => !i.taken && i.x === x && i.y === y);
  if (item && world.visible(x, y)) return item.glyph;
  if (!world.visible(x, y)) return ' ';
  return state.grid[y][x];
}

function escapeHtml(ch) {
  if (ch === '&') return '&amp;';
  if (ch === '<') return '&lt;';
  if (ch === '>') return '&gt;';
  return ch;
}

export function createRenderer(elements) {
  const { map, meta, quest, gear, stats, encounter, log, overlay } = elements;

  function drawMap(world) {
    const state = world.state;
    let html = '';
    for (let y = 0; y < MAP.height; y += 1) {
      for (let x = 0; x < MAP.width; x += 1) {
        const ch = tileChar(world, x, y);
        const cls = TILE_CLASS[ch] ?? 't-floor';
        html += `<span class="${cls}">${escapeHtml(ch)}</span>`;
      }
      html += '\n';
    }
    map.innerHTML = html;
    const region = regionOf(state.player.x, state.player.y);
    meta.innerHTML =
      `SEED <b>${state.seed}</b> &nbsp;·&nbsp; REGION <b>${region + 1}/9 ${REGION_NAMES[region]}</b>` +
      ` &nbsp;·&nbsp; TURN <b>${state.turns}</b>` +
      (state.storm ? ' &nbsp;·&nbsp; <span class="warn">THE PASS HAS CHANGED — STORM</span>' : '');
  }

  function drawQuest(world) {
    const state = world.state;
    const q = QUESTS[state.quest.type];
    const clue = state.quest.clueFound
      ? `<div class="clue">${world.clueText()}</div>`
      : '<div class="dim">Clue: not found yet — find the ? stone in Goat Track (Region 3).</div>';
    const rumour = state.quest.clueFound ? '' : `<div class="dim">Rumour: ${state.quest.rumour}</div>`;
    quest.innerHTML =
      `<div class="label">QUEST — ${q.verb.toUpperCase()} ${q.noun.toUpperCase()}</div>` +
      `<div>${state.quest.done ? '<span class="good">DONE — return to the Trailhead (Region 1).</span>' : 'One quest per seed. Finish it, then come back down.'}</div>` +
      clue + rumour;
  }

  function drawGear(world) {
    const state = world.state;
    const line = Object.entries(GEAR)
      .map(([k, g]) => `<span class="${state.gear[k] ? 'good' : 'dim'}">${state.gear[k] ? '✓' : '○'} ${g.name}</span>`)
      .join(' &nbsp; ');
    const held = Object.keys(GEAR).filter((k) => state.gear[k]).length;
    gear.innerHTML = `<div class="label">GEAR — ${held}/3 (gear opens the way)</div><div>${line}</div>`;
  }

  function drawStats(world) {
    const state = world.state;
    const hearts = '♥'.repeat(Math.max(0, Math.ceil(state.player.hp / 2))) + '♡'.repeat(Math.max(0, Math.ceil((state.player.maxHp - state.player.hp) / 2)));
    stats.innerHTML =
      `<div class="label">ADVENTURER @</div>` +
      `<div>HP <span class="${state.player.hp <= 6 ? 'warn' : ''}">${state.player.hp}/${state.player.maxHp}</span> ${hearts}</div>` +
      `<div>Stones ${state.stones} &nbsp;·&nbsp; Rations ${state.rations} &nbsp;·&nbsp; Foes beaten ${state.kills} &nbsp;·&nbsp; Regions seen ${state.visited.size}/9</div>`;
  }

  function drawEncounter(world) {
    const state = world.state;
    const enc = state.encounter;
    if (!enc) {
      encounter.innerHTML = '<div class="dim">No foe in reach. Move into a beast to face it — or walk around it.</div>';
      encounter.classList.remove('open');
      return;
    }
    const enemy = enc.enemy;
    const dmg = 3 + (enc.highGround ? 2 : 0) + (state.braced ? 3 : 0);
    const shown = enc.surprise ? dmg * 2 : dmg;
    encounter.classList.add('open');
    encounter.innerHTML =
      `<div class="label warn">ENCOUNTER — ${enemy.name.toUpperCase()} (${enemy.hp} HP)</div>` +
      `<div>It blocks the pass. Every choice below changes how this ends:</div>` +
      `<div><b>[A] Attack</b> — hit for ${shown}${enc.surprise ? ' (surprise from the brush!)' : ''}${enc.highGround ? ' (high ground +2)' : ''}${state.braced ? ' (braced +3)' : ''}, it hits back for ${enemy.dmg + (enc.dark ? 1 : 0)}.</div>` +
      `<div><b>[T] Throw a stone</b> — 2 damage, no reply. (${state.stones} left)</div>` +
      `<div><b>[D] Step back</b> — out of reach, no hit taken, it holds its ground.</div>` +
      `<div><b>[B] Brace</b> — take its hit now, your next strike lands +3.</div>` +
      (enc.dark ? '<div class="warn">Dark here — without a lantern it hits +1.</div>' : '');
  }

  function drawLog(world) {
    const lines = world.state.log.slice(-8);
    log.innerHTML = `<div class="label">LOG</div>` + lines.map((l) => `<div>${escapeHtml(l)}</div>`).join('');
  }

  function drawOverlay(screen, world, best) {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      overlay.style.display = 'flex';
      overlay.innerHTML =
        `<div class="panel"><h1>WHEN THE<br>MOUNTAIN CALLS</h1>` +
        `<p>An ASCII roguelike. One @ adventurer, nine seeded regions, one quest per seed:<br>` +
        `recover a relic, break a curse, or drive out a beast.</p>` +
        `<p>Gear opens the way: rope for the gaps, lantern for the dark, cloak for the cold.<br>` +
        `The pass changes behind you. Death ends the run.</p>` +
        `<p class="dim">Arrows / WASD / HJKL move · E examine · R eat a ration · . wait · P pause</p>` +
        `<p class="cta">Press SPACE or click to climb</p>` +
        (best > 0 ? `<p class="dim">Best run: ${best} turn(s) to finish</p>` : '') +
        `<p class="credits">Original ASCII roguelike · every glyph drawn in plain text by the game itself · no external art · MIT</p></div>`;
      return;
    }
    if (screen === SCREEN_PAUSED) {
      overlay.style.display = 'flex';
      overlay.innerHTML = `<div class="panel"><h1>PAUSED</h1><p>The mountain waits.</p><p class="cta">Press P to carry on</p></div>`;
      return;
    }
    if (screen === SCREEN_OVER) {
      overlay.style.display = 'flex';
      const won = state.outcome === 'won';
      overlay.innerHTML =
        `<div class="panel"><h1>${won ? 'YOU CAME DOWN' : 'THE MOUNTAIN KEEPS YOU'}</h1>` +
        `<p>${escapeHtml(state.outcomeText)}</p>` +
        `<p>Seed ${state.seed} · ${state.turns} turns · ${state.kills} foe(s) beaten · ${state.visited.size}/9 regions seen<br>` +
        `Gear: ${['rope', 'lantern', 'cloak'].filter((k) => state.gear[k]).map((k) => GEAR[k].name).join(', ') || 'none'}.</p>` +
        `<p class="cta">Press SPACE or click to climb again (new seed)</p>` +
        `<p class="credits">Original ASCII roguelike · every glyph drawn in plain text by the game itself · no external art · MIT</p></div>`;
      return;
    }
    overlay.style.display = 'none';
    overlay.innerHTML = '';
  }

  /** Paint one frame: the map, the panels, and the screen overlay. */
  function draw(world, screen, best) {
    drawMap(world);
    drawQuest(world);
    drawGear(world);
    drawStats(world);
    drawEncounter(world);
    drawLog(world);
    drawOverlay(screen, world, best);
  }

  return { draw };
}
