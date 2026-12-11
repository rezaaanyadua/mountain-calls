// Keyboard and pointer input for a turn-based game: every keypress is handed to
// the game at once as one action, so a press between two frames is never lost
// and never counted twice.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const EXAMINE = new Set(['KeyE']);
const EAT = new Set(['KeyR']);
const WAIT = new Set(['Period', 'KeyX']);
const ENCOUNTER_KEYS = {
  KeyA: 'attack',
  KeyT: 'throw',
  KeyD: 'retreat',
  KeyB: 'brace',
};

/**
 * `onAction(action)` receives every player action:
 * {type:'move',dx,dy} | {type:'confirm'} | {type:'pause'} |
 * {type:'examine'} | {type:'eat'} | {type:'wait'} | {type:'encounter',choice}.
 * While an encounter is open, A/T/D/B answer it instead of moving.
 */
export function createInput(target, onAction, isEncounterOpen) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (isEncounterOpen() && ENCOUNTER_KEYS[event.code]) {
      onAction({ type: 'encounter', choice: ENCOUNTER_KEYS[event.code] });
      event.preventDefault();
      return;
    }
    if (MOVES[event.code]) {
      const [dx, dy] = MOVES[event.code];
      onAction({ type: 'move', dx, dy });
      event.preventDefault();
    } else if (CONFIRM.has(event.code)) {
      onAction({ type: 'confirm' });
      event.preventDefault();
    } else if (PAUSE.has(event.code)) {
      onAction({ type: 'pause' });
      event.preventDefault();
    } else if (EXAMINE.has(event.code)) {
      onAction({ type: 'examine' });
      event.preventDefault();
    } else if (EAT.has(event.code)) {
      onAction({ type: 'eat' });
      event.preventDefault();
    } else if (WAIT.has(event.code)) {
      onAction({ type: 'wait' });
      event.preventDefault();
    }
  });
  // A key released while the tab is hidden never sends keyup: nothing is held here,
  // so there is nothing to let go of.
  target.addEventListener('pointerdown', () => {
    onAction({ type: 'confirm' });
  });
}
