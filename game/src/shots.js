// The screenshot scenes behind ?shot=start|encounter|return|end. Each one plays
// the real rules forward from a fresh world, steered by a simple autopilot that
// walks the pass with the game's own findPath and act() — so the frame is what
// a real run looks like, and the same seed always gives the same frame.
import { EVENT_DEAD, EVENT_ENCOUNTER, EVENT_WON } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The autopilot's plan: gear first, then the clue, then the quest, then home. */
function planStops(world) {
  const state = world.state;
  const stops = [];
  for (const kind of ['rope', 'lantern', 'cloak']) {
    const item = state.items.find((i) => i.kind === kind && !i.taken);
    if (item) stops.push({ x: item.x, y: item.y, what: kind });
  }
  const clue = state.items.find((i) => i.kind === 'clue' && !i.taken);
  if (clue) stops.push({ x: clue.x, y: clue.y, what: 'clue', adjacent: true });
  if (state.quest.type === 'relic') {
    const relic = state.items.find((i) => i.kind === 'relic' && !i.taken);
    if (relic) stops.push({ x: relic.x, y: relic.y, what: 'relic' });
  } else if (state.quest.type === 'curse') {
    const shrine = state.items.find((i) => i.kind === 'shrine' && !i.taken);
    if (shrine) stops.push({ x: shrine.x, y: shrine.y, what: 'shrine', adjacent: true });
  } else {
    const beast = state.enemies.find((e) => e.type === 'beast' && e.hp > 0);
    if (beast) stops.push({ x: beast.x, y: beast.y, what: 'beast' });
  }
  return stops;
}

/** Fight the open encounter to its end. Returns false when the run ended. */
function fightOpenEncounter(world) {
  for (let round = 0; round < 30 && world.state.encounter; round += 1) {
    const state = world.state;
    const enemy = state.encounter.enemy;
    if (state.player.hp <= 6 && !state.braced) {
      // No eating mid-encounter: brace once and hope the next blow lands.
      // (Bracing twice in a row would just stand there getting hit.)
      world.act({ type: 'encounter', choice: 'brace' });
    } else if (state.stones > 0 && enemy.hp > 3) {
      // A thrown stone hurts without an answer: soften big foes first.
      world.act({ type: 'encounter', choice: 'throw' });
    } else {
      world.act({ type: 'encounter', choice: 'attack' });
    }
    if (world.state.outcome) return false;
  }
  return !world.state.outcome;
}

/** Walk one step along the path; fight whatever blocks the way. Returns false when stuck. */
function stepToward(world, tx, ty) {
  const state = world.state;
  if (state.outcome) return false;
  if (state.player.hp <= 8 && state.rations > 0) world.act({ type: 'eat' });
  if (state.outcome) return false;
  const path = world.findPath(state.player.x, state.player.y, tx, ty);
  if (!path || path.length === 0) return false;
  const next = path[0];
  const events = world.act({ type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y });
  if (events.includes(EVENT_ENCOUNTER)) return fightOpenEncounter(world);
  return !state.outcome;
}

/** Chase the nearest foe and fight it: the escape hatch when the walk makes no progress. */
function fightNearest(world) {
  const state = world.state;
  let best = null;
  let bestD = 1e9;
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  if (!best || bestD > 12) return false;
  for (let guard = 0; guard < 40; guard += 1) {
    if (state.outcome) return false;
    const d = Math.abs(best.x - state.player.x) + Math.abs(best.y - state.player.y);
    if (d === 1) {
      const events = world.act({ type: 'move', dx: best.x - state.player.x, dy: best.y - state.player.y });
      if (events.includes(EVENT_ENCOUNTER)) return fightOpenEncounter(world);
      return !state.outcome;
    }
    const path = world.findPath(state.player.x, state.player.y, best.x, best.y);
    if (!path || path.length === 0) return false;
    const next = path[0];
    const events = world.act({ type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y });
    if (events.includes(EVENT_ENCOUNTER)) return fightOpenEncounter(world);
    if (state.outcome) return false;
  }
  return false;
}

/**
 * One step toward a goal that fights its way out when the walk stops making
 * progress. Progress is judged by revisits, not by distance: a wolf shadowing
 * the player down a corridor makes the path flip-flop, so the distance wobbles
 * while the player goes nowhere — but standing on the same tile three times
 * while heading somewhere is stuck, whatever the distance says.
 */
function stepWithStuck(world, tx, ty, stuck) {
  if (!stepToward(world, tx, ty)) {
    // Nowhere to walk (a foe may be standing on the only way out): fight
    // the nearest one, then try the walk once more.
    fightNearest(world);
    if (!stepToward(world, tx, ty)) return false;
  }
  const state = world.state;
  const k = `${state.player.x},${state.player.y}`;
  const n = (stuck.visits.get(k) ?? 0) + 1;
  stuck.visits.set(k, n);
  if (n >= 3) {
    stuck.visits.clear();
    fightNearest(world);
  }
  return !state.outcome;
}

/** Follow the plan's stops in order. Returns true when every stop was reached. */
function followPlan(world, maxSteps) {
  let steps = 0;
  for (const stop of planStops(world)) {
    let guard = 0;
    const stuck = { visits: new Map() };
    while (guard < 400 && steps < maxSteps) {
      const state = world.state;
      if (state.outcome) return false;
      const dx = Math.abs(state.player.x - stop.x) + Math.abs(state.player.y - stop.y);
      if (stop.adjacent ? dx === 1 : dx === 0) break;
      if (stop.what === 'beast') {
        const beast = state.enemies.find((e) => e.type === 'beast' && e.hp > 0);
        if (beast) {
          stop.x = beast.x;
          stop.y = beast.y;
        }
      }
      if (!stepWithStuck(world, stop.x, stop.y, stuck)) return false;
      steps += 1;
      guard += 1;
    }
    if (world.state.outcome) return false;
    if (stop.what === 'clue' || stop.what === 'shrine') world.act({ type: 'examine' });
    if (world.state.outcome) return false;
  }
  return true;
}

/** Walk back toward the Trailhead for a few steps, after the quest is done. */
function walkHome(world, steps) {
  const state = world.state;
  const home = { x: 3, y: 3 };
  const stuck = { visits: new Map() };
  for (let i = 0; i < steps; i += 1) {
    if (state.outcome) return;
    if (state.player.hp <= 8 && state.rations > 0) world.act({ type: 'eat' });
    if (state.outcome) return;
    if (!stepWithStuck(world, home.x, home.y, stuck)) return;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best run to show. start: title over a fresh mountain. encounter: an ordinary
 * fight with its real choice open. return: the quest done, the pass changed,
 * partway home. end: the run's outcome, won or dead.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name === 'encounter') {
    // Walk to the first wolf and step into it, leaving the choice open.
    const wolf = state.enemies.find((e) => e.type === 'wolf');
    let guard = 0;
    while (guard < 400 && !state.encounter && !state.outcome) {
      const dx = Math.abs(state.player.x - wolf.x) + Math.abs(state.player.y - wolf.y);
      if (dx === 1) {
        world.act({ type: 'move', dx: Math.sign(wolf.x - state.player.x), dy: Math.sign(wolf.y - state.player.y) });
        break;
      }
      if (!stepToward(world, wolf.x, wolf.y)) break;
      guard += 1;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'return') {
    followPlan(world, 600);
    if (!state.quest.done) {
      // The plan failed somewhere: show the play screen as it stands.
      return { screen: SCREEN_PLAY, best: 0 };
    }
    walkHome(world, 12);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    followPlan(world, 900);
    if (!state.outcome) walkHome(world, 400);
    return { screen: state.outcome ? SCREEN_OVER : SCREEN_PLAY, best: state.outcome === 'won' ? state.turns : 0 };
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
