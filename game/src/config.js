// Every tuning number, name and colour in one place. The pass is a fixed 60x24
// character grid: nine rooms in a 3x3 layout, joined by corridors. No rule below
// depends on the screen size; the renderer scales the text to fit.

export const MAP = { width: 60, height: 24 };

// Rooms: region r (0-based) sits at column r%3, row floor(r/3).
export const ROOM = { width: 18, height: 6, gapX: 2, gapY: 2 };
export const REGION_NAMES = [
  'Trailhead', 'Pinefoot', 'Goat Track',
  'Foxhollow', 'The Hollow', 'Riverbend',
  'Crag Steps', 'Wind Gap', 'The Summit',
];

/** Region 5 (index 4, The Hollow) is pitch dark without a lantern. */
export const DARK_REGION = 4;
/** Region 9 (index 8, The Summit) is freezing without a cloak. */
export const SUMMIT_REGION = 8;
/** Every corridor into the Summit crosses a gap: rope required. */
export const CHASM_TILE = 'X';

export const PLAYER = { maxHp: 20, attack: 3, stones: 5, rations: 2, rationHeal: 6 };

/** Enemies: glyph, name, hit points, damage, and how far they notice you. */
export const ENEMIES = {
  wolf: { glyph: 'w', name: 'Grey Wolf', hp: 4, dmg: 2, sense: 7 },
  bear: { glyph: 'b', name: 'Old Bear', hp: 8, dmg: 4, sense: 6 },
  serpent: { glyph: 's', name: 'River Serpent', hp: 3, dmg: 1, sense: 5 },
  beast: { glyph: 'B', name: 'The Grey Beast', hp: 12, dmg: 4, sense: 8 },
};

export const QUESTS = {
  relic: { verb: 'Recover', noun: 'the Sunken Relic', target: 'relic' },
  beast: { verb: 'Drive out', noun: 'the Grey Beast', target: 'beast' },
  curse: { verb: 'Break', noun: 'the Old Curse', target: 'curse' },
};

/** Gear: glyph on the floor, name, and what it opens. */
export const GEAR = {
  rope: { glyph: 'r', name: 'Climbing Rope', opens: 'cross the gaps into the Summit' },
  lantern: { glyph: 'l', name: 'Storm Lantern', opens: 'see in the dark of the Hollow' },
  cloak: { glyph: 'c', name: 'Wool Cloak', opens: 'stand the cold of the Summit' },
};

/** Sight radius: open pass, dark Hollow without a lantern, and after the storm. */
export const SIGHT = { open: 9, dark: 3, storm: 6 };

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'mountain-calls.best';

export const PALETTE = {
  backdrop: '#10131a',
  panel: '#181d29',
  panelEdge: '#2c3448',
  text: '#e8e4d8',
  muted: '#9aa3b2',
  accent: '#f2c94c',
  danger: '#e5534b',
  good: '#7dc383',
  player: '#ffd94d',
  wall: '#6b7280',
  floor: '#3a4152',
  water: '#4f9fd8',
  high: '#c9a86a',
  brush: '#5d8a4f',
  snow: '#dfe9f5',
  chasm: '#8a5a3b',
  relic: '#f2c94c',
  shrine: '#c792ea',
  clue: '#7dd3fc',
  gear: '#7dc383',
  enemy: '#e5534b',
  beast: '#ff7a45',
};

export const FONT = '"IBM Plex Mono", "Cascadia Mono", Consolas, "Courier New", monospace';
