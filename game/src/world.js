// The game's rules and state, with no drawing and no browser in it: the seeded
// mountain of nine regions, the quest, the gear that gates danger, the enemies,
// the encounter choices, and the pass changing behind you. Every player action
// goes through act(); it returns the events that happened, so the caller can
// react without the world knowing about screens.
//
// The pass, region by region (1-9, left to right, top to bottom):
//   1 Trailhead   2 Pinefoot   3 Goat Track
//   4 Foxhollow   5 The Hollow 6 Riverbend
//   7 Crag Steps  8 Wind Gap   9 The Summit
// Gear: Rope in Pinefoot, Lantern in Foxhollow, Cloak in Riverbend. The clue
// stone stands in Goat Track. The quest's target waits in region 7, 8 or 9.
import { CHASM_TILE, DARK_REGION, ENEMIES, GEAR, MAP, PLAYER, QUESTS, REGION_NAMES, ROOM, SIGHT, SUMMIT_REGION } from './config.js';
import { createRandom, int, pick } from './random.js';

export const EVENT_MOVED = 'moved';
export const EVENT_BLOCKED = 'blocked';
export const EVENT_ENCOUNTER = 'encounter';
export const EVENT_PICKUP = 'pickup';
export const EVENT_QUEST_DONE = 'quest-done';
export const EVENT_SHIFTED = 'shifted';
export const EVENT_WON = 'won';
export const EVENT_DEAD = 'dead';
export const EVENT_INFO = 'info';

/** Room bounds for region index r (0-based): {x0, y0, x1, y1} inclusive. */
function roomBounds(r) {
  const col = r % 3;
  const row = Math.floor(r / 3);
  const x0 = col * (ROOM.width + ROOM.gapX) + 1;
  const y0 = row * (ROOM.height + ROOM.gapY) + 1;
  return { x0, y0, x1: x0 + ROOM.width - 1, y1: y0 + ROOM.height - 1 };
}

/** Which region a tile belongs to (corridors count for the nearer room). */
export function regionOf(x, y) {
  const col = Math.min(2, Math.max(0, Math.floor((x - 1) / (ROOM.width + ROOM.gapX))));
  const row = Math.min(2, Math.max(0, Math.floor((y - 1) / (ROOM.height + ROOM.gapY))));
  return row * 3 + col;
}

function key(x, y) {
  return `${x},${y}`;
}

export function createWorld(random, seed) {
  const state = {
    seed,
    grid: [],
    player: { x: 0, y: 0, hp: PLAYER.maxHp, maxHp: PLAYER.maxHp },
    enemies: [],
    items: [],
    quest: { type: 'relic', targetRegion: 6, clueFound: false, done: false },
    gear: { rope: false, lantern: false, cloak: false },
    stones: PLAYER.stones,
    rations: PLAYER.rations,
    turns: 0,
    kills: 0,
    braced: false,
    shifted: false,
    storm: false,
    outcome: null,
    outcomeText: '',
    visited: new Set([0]),
    encounter: null,
    lastPos: { x: 0, y: 0 },
    log: [],
  };

  function log(message) {
    state.log.push(message);
    if (state.log.length > 40) state.log.shift();
  }

  function at(x, y) {
    return state.grid[y][x];
  }

  function set(x, y, ch) {
    state.grid[y][x] = ch;
  }

  function inBounds(x, y) {
    return x >= 0 && x < MAP.width && y >= 0 && y < MAP.height;
  }

  function enemyAt(x, y) {
    for (const e of state.enemies) if (e.x === x && e.y === y && e.hp > 0) return e;
    return null;
  }

  function itemAt(x, y) {
    for (const item of state.items) if (!item.taken && item.x === x && item.y === y) return item;
    return null;
  }

  /** Can the player step here? Gaps need the rope; rock never opens. */
  function walkableForPlayer(x, y) {
    if (!inBounds(x, y)) return false;
    const ch = at(x, y);
    if (ch === '#') return false;
    if (ch === CHASM_TILE && !state.gear.rope) return false;
    return true;
  }

  /** Enemies never cross the gaps, and never enter rock. */
  function walkableForEnemy(x, y) {
    if (!inBounds(x, y)) return false;
    const ch = at(x, y);
    return ch !== '#' && ch !== CHASM_TILE;
  }

  /** Sight radius right now: the Hollow is dark without a lantern; the storm closes in. */
  function sightRadius() {
    if (regionOf(state.player.x, state.player.y) === DARK_REGION && !state.gear.lantern) return SIGHT.dark;
    return state.storm ? SIGHT.storm : SIGHT.open;
  }

  function visible(x, y) {
    const dx = x - state.player.x;
    const dy = y - state.player.y;
    return dx * dx + dy * dy <= sightRadius() * sightRadius();
  }

  function randomFloorTile(region, avoid) {
    const b = roomBounds(region);
    for (let tries = 0; tries < 200; tries += 1) {
      const x = b.x0 + 1 + int(random, ROOM.width - 2);
      const y = b.y0 + 1 + int(random, ROOM.height - 2);
      if (at(x, y) !== '.') continue;
      if (avoid && avoid.has(key(x, y))) continue;
      if (enemyAt(x, y) || itemAt(x, y)) continue;
      return { x, y };
    }
    return { x: b.x0 + 2, y: b.y0 + 2 };
  }

  function carveCorridor(x0, y0, x1, y1) {
    let x = x0;
    let y = y0;
    while (x !== x1) {
      if (at(x, y) === '#') set(x, y, '.');
      x += Math.sign(x1 - x);
    }
    while (y !== y1) {
      if (at(x, y) === '#') set(x, y, '.');
      y += Math.sign(y1 - y);
    }
    if (at(x, y) === '#') set(x, y, '.');
  }

  function buildMap() {
    state.grid = Array.from({ length: MAP.height }, () => Array(MAP.width).fill('#'));
    // Rooms: floor inside, rock around.
    for (let r = 0; r < 9; r += 1) {
      const b = roomBounds(r);
      for (let y = b.y0; y <= b.y1; y += 1) {
        for (let x = b.x0; x <= b.x1; x += 1) set(x, y, '.');
      }
    }
    // Corridors: right and down neighbours, through the middle of the shared wall.
    for (let r = 0; r < 9; r += 1) {
      const b = roomBounds(r);
      const midX = b.x0 + Math.floor(ROOM.width / 2);
      const midY = b.y0 + Math.floor(ROOM.height / 2);
      if (r % 3 < 2) carveCorridor(b.x1, midY, b.x1 + ROOM.gapX + 1, midY);
      if (r < 6) carveCorridor(midX, b.y1, midX, b.y1 + ROOM.gapY + 1);
    }
    // The Summit is cut off by gaps on both its corridors: rope required.
    const summit = roomBounds(SUMMIT_REGION);
    const sMidX = summit.x0 + Math.floor(ROOM.width / 2);
    const sMidY = summit.y0 + Math.floor(ROOM.height / 2);
    set(summit.x0 - 1, sMidY, CHASM_TILE);
    set(summit.x0 - 2, sMidY, CHASM_TILE);
    set(sMidX, summit.y0 - 1, CHASM_TILE);
    set(sMidX, summit.y0 - 2, CHASM_TILE);
    // A shallow river through Riverbend, home of the serpent.
    const river = roomBounds(5);
    for (let x = river.x0; x <= river.x1; x += 1) set(x, river.y0 + 2, '~');
    // High ground up high, brush down low: terrain the fights turn on.
    for (const region of [6, 7, 8]) {
      for (let i = 0; i < 2; i += 1) {
        const t = randomFloorTile(region);
        set(t.x, t.y, '^');
      }
    }
    for (const region of [1, 2, 3]) {
      for (let i = 0; i < 3; i += 1) {
        const t = randomFloorTile(region);
        set(t.x, t.y, '%');
      }
    }
  }

  function placeEnemy(type, region) {
    const t = randomFloorTile(region);
    const base = ENEMIES[type];
    state.enemies.push({ type, name: base.name, glyph: base.glyph, x: t.x, y: t.y, hp: base.hp, maxHp: base.hp, dmg: base.dmg, sense: base.sense, home: region });
  }

  function placeItem(kind, region, glyph) {
    const t = randomFloorTile(region);
    state.items.push({ kind, glyph, x: t.x, y: t.y, taken: false });
  }

  function questNoun() {
    return QUESTS[state.quest.type].noun;
  }

  function clueText() {
    return `TRUE CLUE: ${questNoun()} waits in Region ${state.quest.targetRegion + 1}, ${REGION_NAMES[state.quest.targetRegion]}.`;
  }

  function setup() {
    buildMap();
    const questTypes = ['relic', 'beast', 'curse'];
    state.quest.type = questTypes[int(random, 3)];
    const targets = [6, 7, 8];
    state.quest.targetRegion = targets[int(random, 3)];
    // A false rumour at the start names some other region; only the clue stone tells the truth.
    const wrong = [3, 4, 5].filter((r) => r !== state.quest.targetRegion);
    const rumourRegion = pick(random, wrong);
    state.quest.rumour = `A traveller swears ${questNoun()} lies in Region ${rumourRegion + 1}, ${REGION_NAMES[rumourRegion]}.`;
    // The adventurer starts at the Trailhead.
    const start = roomBounds(0);
    state.player.x = start.x0 + 2;
    state.player.y = start.y0 + 2;
    state.lastPos = { x: state.player.x, y: state.player.y };
    // Gear, one piece per region, on the way up.
    placeItem('rope', 1, GEAR.rope.glyph);
    placeItem('lantern', 3, GEAR.lantern.glyph);
    placeItem('cloak', 5, GEAR.cloak.glyph);
    // The clue stone in Goat Track.
    placeItem('clue', 2, '?');
    // The quest's target.
    if (state.quest.type === 'relic') placeItem('relic', state.quest.targetRegion, '$');
    else if (state.quest.type === 'curse') placeItem('shrine', state.quest.targetRegion, '!');
    else placeEnemy('beast', state.quest.targetRegion);
    // Ordinary dangers along the way.
    placeEnemy('wolf', 1);
    placeEnemy('wolf', 3);
    placeEnemy('wolf', 5);
    placeEnemy('wolf', 7);
    placeEnemy('bear', 6);
    placeEnemy('serpent', 5);
    log(`Seed ${seed}. ${QUESTS[state.quest.type].verb} ${questNoun()}.`);
    log(state.quest.rumour);
    log('Find the clue stone (?) — it never lies.');
  }

  /** Is the pass still connected from the player to the Trailhead after this change? */
  function connectedAfter(x, y, ch) {
    const old = at(x, y);
    set(x, y, ch);
    const seen = new Set();
    const start = roomBounds(0);
    const queue = [{ x: start.x0 + 2, y: start.y0 + 2 }];
    seen.add(key(queue[0].x, queue[0].y));
    let reachedPlayer = false;
    while (queue.length > 0) {
      const cur = queue.pop();
      if (cur.x === state.player.x && cur.y === state.player.y) reachedPlayer = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (!walkableForPlayer(nx, ny) || enemyAt(nx, ny)) continue;
        const k = key(nx, ny);
        if (seen.has(k)) continue;
        seen.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
    set(x, y, old);
    return reachedPlayer;
  }

  /** The mountain answers the finished quest: rockfalls, snow, new beasts, a fresh crack. */
  function shiftPass() {
    if (state.shifted) return;
    state.shifted = true;
    state.storm = true;
    log('THE MOUNTAIN SHIFTS. The pass behind you is not the pass you climbed.');
    // Rockfalls: two corridor tiles collapse, only where the way stays open.
    let falls = 0;
    for (let tries = 0; tries < 60 && falls < 2; tries += 1) {
      const x = 1 + int(random, MAP.width - 2);
      const y = 1 + int(random, MAP.height - 2);
      if (at(x, y) !== '.') continue;
      if (Math.abs(x - state.player.x) + Math.abs(y - state.player.y) < 3) continue;
      if (!connectedAfter(x, y, '#')) continue;
      set(x, y, '#');
      falls += 1;
      log(`Rockfall! A boulder blocks the way at Region ${regionOf(x, y) + 1}.`);
    }
    // Snow settles on the open floor.
    let snow = 0;
    for (let tries = 0; tries < 120 && snow < 8; tries += 1) {
      const x = 1 + int(random, MAP.width - 2);
      const y = 1 + int(random, MAP.height - 2);
      if (at(x, y) === '.') {
        set(x, y, '*');
        snow += 1;
      }
    }
    // A fresh crack opens a shortcut through the rock.
    for (let tries = 0; tries < 60; tries += 1) {
      const x = 1 + int(random, MAP.width - 2);
      const y = 1 + int(random, MAP.height - 2);
      if (at(x, y) === '#' && walkableForPlayer(x + 1, y) && walkableForPlayer(x - 1, y)) {
        set(x, y, '.');
        log('A fresh crack opens a shortcut through the rock.');
        break;
      }
    }
    // The mountain wakes: two more wolves, close by.
    for (let i = 0; i < 2; i += 1) {
      const t = randomFloorTile(regionOf(state.player.x, state.player.y));
      const base = ENEMIES.wolf;
      state.enemies.push({ type: 'wolf', name: base.name, glyph: base.glyph, x: t.x, y: t.y, hp: base.hp, maxHp: base.hp, dmg: base.dmg, sense: base.sense, home: regionOf(t.x, t.y) });
    }
    log('Wolves howl somewhere behind you. The storm closes in. Get back to the Trailhead.');
  }

  function finishQuest(how) {
    state.quest.done = true;
    log(how);
    log('Quest done. Now get back to the Trailhead, Region 1, alive.');
    shiftPass();
  }

  function checkDeath() {
    if (state.player.hp > 0 || state.outcome) return [];
    state.outcome = 'dead';
    state.outcomeText = `You died on turn ${state.turns} in Region ${regionOf(state.player.x, state.player.y) + 1}, ${REGION_NAMES[regionOf(state.player.x, state.player.y)]}. The mountain keeps you.`;
    log(state.outcomeText);
    return [EVENT_DEAD];
  }

  function checkWin() {
    if (state.outcome || !state.quest.done) return [];
    if (regionOf(state.player.x, state.player.y) !== 0) return [];
    state.outcome = 'won';
    state.outcomeText = `You came down alive on turn ${state.turns}, ${questNoun()} settled, ${state.kills} foe(s) beaten, ${state.visited.size} of 9 regions seen. The mountain lets you go.`;
    log(state.outcomeText);
    return [EVENT_WON];
  }

  /** One enemy's step: attack if adjacent, else close in; the serpent stays by its river. */
  function enemyStep(enemy) {
    if (enemy.hp <= 0) return;
    const dx = state.player.x - enemy.x;
    const dy = state.player.y - enemy.y;
    const dist = Math.abs(dx) + Math.abs(dy);
    if (dist === 1) {
      let dmg = enemy.dmg;
      if (regionOf(enemy.x, enemy.y) === DARK_REGION && !state.gear.lantern) dmg += 1;
      state.player.hp -= dmg;
      log(`${enemy.name} hits you for ${dmg}. (${state.player.hp}/${state.player.maxHp} HP)`);
      return;
    }
    if (dist > enemy.sense) {
      // Too far to notice you: wander, never hunt. (The serpent never leaves its river.)
      if (enemy.type === 'serpent') return;
      if (random() < 0.5) return;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const [sx, sy] = dirs[int(random, 4)];
      const nx = enemy.x + sx;
      const ny = enemy.y + sy;
      if (!walkableForEnemy(nx, ny)) return;
      if (enemyAt(nx, ny) || (nx === state.player.x && ny === state.player.y)) return;
      if (enemy.type === 'serpent' && regionOf(nx, ny) !== 5) return;
      enemy.x = nx;
      enemy.y = ny;
      return;
    }
    const steps = [];
    if (Math.abs(dx) >= Math.abs(dy)) {
      steps.push([Math.sign(dx), 0], [0, Math.sign(dy)]);
    } else {
      steps.push([0, Math.sign(dy)], [Math.sign(dx), 0]);
    }
    for (const [sx, sy] of steps) {
      const nx = enemy.x + sx;
      const ny = enemy.y + sy;
      if (!walkableForEnemy(nx, ny)) continue;
      if (enemyAt(nx, ny) || (nx === state.player.x && ny === state.player.y)) continue;
      if (enemy.type === 'serpent' && regionOf(nx, ny) !== 5) continue;
      enemy.x = nx;
      enemy.y = ny;
      return;
    }
  }

  function enemyTurn(except) {
    for (const enemy of state.enemies) {
      if (enemy === except || enemy.hp <= 0) continue;
      enemyStep(enemy);
      if (state.player.hp <= 0) break;
    }
  }

  function pickup() {
    const item = itemAt(state.player.x, state.player.y);
    if (!item) return [];
    item.taken = true;
    if (item.kind === 'rope' || item.kind === 'lantern' || item.kind === 'cloak') {
      state.gear[item.kind] = true;
      log(`Picked up the ${GEAR[item.kind].name} — now you can ${GEAR[item.kind].opens}.`);
      return [EVENT_PICKUP];
    }
    if (item.kind === 'relic') {
      finishQuest('You lift the Sunken Relic. It is warm, and heavier than it looks.');
      return [EVENT_PICKUP, EVENT_QUEST_DONE, EVENT_SHIFTED];
    }
    return [];
  }

  function coldBite() {
    if (regionOf(state.player.x, state.player.y) === SUMMIT_REGION && !state.gear.cloak) {
      state.player.hp -= 1;
      log('The cold of the Summit bites you. (-1 HP — the Wool Cloak would stop this.)');
    }
  }

  /** Open an encounter when the player steps into a foe. */
  function openEncounter(enemy) {
    const tile = at(state.player.x, state.player.y);
    state.encounter = {
      enemy,
      surprise: tile === '%',
      highGround: tile === '^',
      dark: regionOf(state.player.x, state.player.y) === DARK_REGION && !state.gear.lantern,
    };
    state.lastPos = { x: state.player.x, y: state.player.y };
    log(`${enemy.name} blocks the way! (${enemy.hp} HP)`);
  }

  function attackDamage() {
    let dmg = PLAYER.attack;
    if (state.encounter.highGround) dmg += 2;
    if (state.braced) dmg += 3;
    if (state.encounter.surprise) dmg *= 2;
    return dmg;
  }

  function counterDamage(enemy) {
    let dmg = enemy.dmg;
    if (state.encounter.dark) dmg += 1;
    return dmg;
  }

  function resolveEncounter(choice) {
    const enc = state.encounter;
    if (!enc) return [EVENT_INFO];
    const enemy = enc.enemy;
    const events = [];
    state.turns += 1;
    if (choice === 'attack') {
      const dmg = attackDamage();
      enemy.hp -= dmg;
      log(`You strike the ${enemy.name} for ${dmg}.${enc.surprise ? ' Surprise from the brush!' : ''}${enc.highGround ? ' High ground!' : ''}${state.braced ? ' Braced blow!' : ''}`);
      state.braced = false;
      if (enemy.hp <= 0) {
        state.kills += 1;
        log(`The ${enemy.name} falls. (${state.kills} beaten)`);
        state.encounter = null;
        if (enemy.type === 'beast') {
          finishQuest('The Grey Beast is driven out. The pass breathes again.');
          events.push(EVENT_QUEST_DONE, EVENT_SHIFTED);
        }
        enemyTurn(null);
        events.push(...checkDeath(), ...checkWin());
        return events;
      }
      const back = counterDamage(enemy);
      state.player.hp -= back;
      log(`The ${enemy.name} hits back for ${back}. (${state.player.hp}/${state.player.maxHp} HP)`);
      state.encounter = null;
      enemyTurn(enemy);
      events.push(...checkDeath());
      return events;
    }
    if (choice === 'throw') {
      if (state.stones <= 0) {
        log('No stones left. Choose another move.');
        state.turns -= 1;
        return [EVENT_INFO];
      }
      state.stones -= 1;
      enemy.hp -= 2;
      log(`You throw a stone: 2 damage, no reply. (${state.stones} stones left)`);
      if (enemy.hp <= 0) {
        state.kills += 1;
        log(`The ${enemy.name} falls. (${state.kills} beaten)`);
        state.encounter = null;
        if (enemy.type === 'beast') {
          finishQuest('The Grey Beast is driven out. The pass breathes again.');
          events.push(EVENT_QUEST_DONE, EVENT_SHIFTED);
        }
        enemyTurn(null);
        events.push(...checkDeath(), ...checkWin());
        return events;
      }
      state.encounter = null;
      enemyTurn(enemy);
      events.push(...checkDeath());
      return events;
    }
    if (choice === 'retreat') {
      state.player.x = state.lastPos.x;
      state.player.y = state.lastPos.y;
      state.braced = false;
      log('You step back out of reach. The foe holds its ground.');
      state.encounter = null;
      enemyTurn(enemy);
      events.push(...checkDeath());
      return events;
    }
    if (choice === 'brace') {
      state.braced = true;
      const back = counterDamage(enemy);
      state.player.hp -= back;
      log(`You brace. The ${enemy.name} hits you for ${back} — your next strike will land +3.`);
      state.encounter = null;
      enemyTurn(enemy);
      events.push(...checkDeath());
      return events;
    }
    return [EVENT_INFO];
  }

  function examine() {
    const events = [];
    for (const item of state.items) {
      if (item.taken) continue;
      const near = Math.abs(item.x - state.player.x) + Math.abs(item.y - state.player.y) === 1;
      if (!near) continue;
      if (item.kind === 'clue') {
        item.taken = true;
        state.quest.clueFound = true;
        log(clueText());
        return [EVENT_INFO];
      }
      if (item.kind === 'shrine') {
        if (state.quest.type !== 'curse') return [EVENT_INFO];
        item.taken = true;
        finishQuest('You speak the old words at the shrine. The curse lifts like smoke.');
        return [EVENT_QUEST_DONE, EVENT_SHIFTED];
      }
    }
    log('Nothing here to read. (Stand beside a ? stone or a ! shrine and press E.)');
    return [EVENT_INFO];
  }

  function move(dx, dy) {
    if (state.outcome || state.encounter) return [EVENT_INFO];
    const nx = state.player.x + dx;
    const ny = state.player.y + dy;
    const foe = inBounds(nx, ny) ? enemyAt(nx, ny) : null;
    if (foe) {
      openEncounter(foe);
      return [EVENT_ENCOUNTER];
    }
    if (!walkableForPlayer(nx, ny)) {
      if (inBounds(nx, ny) && at(nx, ny) === CHASM_TILE) {
        log('A gap yawns across the way. You need the Climbing Rope to cross.');
      } else {
        log('Rock. No way through.');
      }
      return [EVENT_BLOCKED];
    }
    state.lastPos = { x: state.player.x, y: state.player.y };
    state.player.x = nx;
    state.player.y = ny;
    state.turns += 1;
    state.visited.add(regionOf(nx, ny));
    const events = [EVENT_MOVED, ...pickup()];
    coldBite();
    if (state.outcome) return [...events, ...checkDeath()];
    enemyTurn(null);
    return [...events, ...checkDeath(), ...checkWin()];
  }

  /**
   * One player action. `action` is {type:'move',dx,dy}, {type:'encounter',choice},
   * {type:'examine'}, {type:'eat'} or {type:'wait'}. Returns the events that happened.
   */
  function act(action) {
    if (state.outcome) return [EVENT_INFO];
    if (action.type === 'move') return move(action.dx, action.dy);
    if (action.type === 'encounter') return resolveEncounter(action.choice);
    if (action.type === 'examine') {
      if (state.encounter) return [EVENT_INFO];
      state.turns += 1;
      const events = examine();
      enemyTurn(null);
      return [...events, ...checkDeath()];
    }
    if (action.type === 'eat') {
      if (state.encounter) return [EVENT_INFO];
      if (state.rations <= 0) {
        log('No rations left.');
        return [EVENT_INFO];
      }
      if (state.player.hp >= state.player.maxHp) {
        log('Already at full health.');
        return [EVENT_INFO];
      }
      state.rations -= 1;
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + PLAYER.rationHeal);
      state.turns += 1;
      log(`You eat a ration. (+${PLAYER.rationHeal} HP, ${state.player.hp}/${state.player.maxHp})`);
      enemyTurn(null);
      return [EVENT_INFO, ...checkDeath()];
    }
    if (action.type === 'wait') {
      if (state.encounter) return [EVENT_INFO];
      state.turns += 1;
      log('You wait, listening to the mountain.');
      coldBite();
      enemyTurn(null);
      return [EVENT_INFO, ...checkDeath()];
    }
    return [EVENT_INFO];
  }

  /** Breadth-first path for the autopilot (and any helper): player-walkable tiles only. */
  function findPath(sx, sy, tx, ty) {
    if (sx === tx && sy === ty) return [];
    const prev = new Map();
    const queue = [{ x: sx, y: sy }];
    prev.set(key(sx, sy), null);
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const k = key(nx, ny);
        if (prev.has(k)) continue;
        if (!walkableForPlayer(nx, ny)) continue;
        if (enemyAt(nx, ny) && !(nx === tx && ny === ty)) continue;
        prev.set(k, cur);
        if (nx === tx && ny === ty) {
          const path = [];
          let node = { x: nx, y: ny };
          while (node && !(node.x === sx && node.y === sy)) {
            path.unshift(node);
            node = prev.get(key(node.x, node.y));
          }
          return path;
        }
        queue.push({ x: nx, y: ny });
      }
    }
    return null;
  }

  function reset() {
    const fresh = createWorld(createRandom(seed), seed);
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, fresh.state);
  }

  setup();
  return {
    state,
    act,
    regionOf,
    visible,
    sightRadius,
    findPath,
    clueText,
    questNoun,
    reset,
    walkableForPlayer,
  };
}
