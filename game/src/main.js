// Boot and the one loop: this is a turn-based game, so there is no frame loop —
// every keypress acts once and the renderer repaints. The game moves between
// four screens: title, play, paused and game over.
//
// ?seed=N fixes the mountain. ?shot=start|encounter|return|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const world = createWorld(createRandom(seed), seed);
const renderer = createRenderer({
  map: document.getElementById('map'),
  meta: document.getElementById('meta'),
  quest: document.getElementById('quest'),
  gear: document.getElementById('gear'),
  stats: document.getElementById('stats'),
  encounter: document.getElementById('encounter'),
  log: document.getElementById('log'),
  overlay: document.getElementById('overlay'),
});
const status = document.getElementById('status');

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce('Playing. Climb the pass.');
    renderer.draw(world, screen, best);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.outcome === 'won' && (best === 0 || world.state.turns < best)) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(world.state.outcomeText);
    renderer.draw(world, screen, best);
  }

  function handleAction(action) {
    if (action.type === 'confirm' && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) {
      if (action.type === 'pause' && screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
        renderer.draw(world, screen, best);
      }
      return;
    }
    if (action.type === 'pause') {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      renderer.draw(world, screen, best);
      return;
    }
    if (action.type === 'confirm') return;
    const events = world.act(action);
    if (events.includes('dead') || events.includes('won')) endGame();
    else renderer.draw(world, screen, best);
  }

  createInput(document.getElementById('game'), handleAction, () => world.state.encounter !== null);

  // Leaving the tab pauses a running game rather than letting the mountain move unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      renderer.draw(world, screen, best);
    }
  });

  announce('When the Mountain Calls. Press Space or click to start.');
  renderer.draw(world, screen, best);
}

if (shot) runShot(shot);
else runGame();
