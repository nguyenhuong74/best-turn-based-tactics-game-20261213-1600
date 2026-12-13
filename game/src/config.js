// Ember Wardens — configuration: board, terrain, and the two forces.
// All art is drawn in code (render.js); no assets are loaded over the network.

export const TILE = 64;
export const COLS = 10;
export const ROWS = 8;
export const BOARD_X = 36;
export const BOARD_Y = 56;
export const PANEL_X = 716;
export const PANEL_W = 528;
export const VIEW_W = 1280;
export const VIEW_H = 800;

// Terrain legend for MAP rows (10 characters each, 8 rows):
//   '.' open ground   '#' rock (blocks movement and sight)
//   'B' bramble (costs 2 to enter, gives cover: -15% to be hit)
//   'E' ember vent (a unit ending its turn here takes 3 burn damage)
export const MAP = [
  '....#.....',
  '.B......B.',
  '..#....#..',
  '....E.....',
  '.....E....',
  '..#....#..',
  '.B......B.',
  '....#.....',
];

export const TERRAIN = {
  '.': { name: 'open ground', moveCost: 1, blocksSight: false, cover: false, burn: 0 },
  '#': { name: 'rock', moveCost: Infinity, blocksSight: true, cover: false, burn: 0 },
  B: { name: 'bramble', moveCost: 2, blocksSight: false, cover: true, burn: 0 },
  E: { name: 'ember vent', moveCost: 1, blocksSight: false, cover: false, burn: 3 },
};

// Player units: the Ember Wardens, keepers of the Last Hearth.
export const WARDENS = [
  {
    id: 'bram', name: 'Bram', title: 'Hearth Warden', kind: 'warden',
    hp: 28, move: 4, range: 1, damage: 7, initiative: 12,
    ability: { id: 'bulwark', name: 'Bulwark', text: 'Raise a shield of 6 that soaks damage.' },
    colour: '#e8a33d', dark: '#8a5a12', glyph: 'B',
  },
  {
    id: 'pip', name: 'Pip', title: 'Sparkshot', kind: 'sparkshot',
    hp: 17, move: 3, range: 4, damage: 6, initiative: 14,
    ability: { id: 'volley', name: 'Ember Volley', text: 'Hit every foe in range for 4 damage.' },
    colour: '#e2574c', dark: '#7e2a22', glyph: 'P',
  },
  {
    id: 'moth', name: 'Moth', title: 'Mendling', kind: 'mendling',
    hp: 19, move: 4, range: 3, damage: 4, initiative: 10,
    ability: { id: 'mend', name: 'Mend', text: 'Heal the weakest nearby ally for 8.' },
    colour: '#7ec8a9', dark: '#2e6b4f', glyph: 'M',
  },
  {
    id: 'fen', name: 'Fen', title: 'Thorncaller', kind: 'thorncaller',
    hp: 16, move: 3, range: 3, damage: 8, initiative: 11,
    ability: { id: 'root', name: 'Root Snare', text: 'Snare a foe: it cannot move next turn.' },
    colour: '#9b7ede', dark: '#4a2f86', glyph: 'F',
  },
];

// The Ashen Horde, spawned at the top of the map.
export const HORDE = [
  { id: 'ash1', name: 'Ashling', kind: 'ashling', hp: 12, move: 3, range: 1, damage: 4, initiative: 9, colour: '#8d8578', dark: '#4a443c', glyph: 'a' },
  { id: 'ash2', name: 'Ashling', kind: 'ashling', hp: 12, move: 3, range: 1, damage: 4, initiative: 8, colour: '#8d8578', dark: '#4a443c', glyph: 'a' },
  { id: 'ash3', name: 'Ashling', kind: 'ashling', hp: 12, move: 3, range: 1, damage: 4, initiative: 7, colour: '#8d8578', dark: '#4a443c', glyph: 'a' },
  { id: 'cind1', name: 'Cinder Fiend', kind: 'fiend', hp: 18, move: 3, range: 2, damage: 5, initiative: 6, colour: '#c96a2e', dark: '#6e3410', glyph: 'c' },
  { id: 'cind2', name: 'Cinder Fiend', kind: 'fiend', hp: 18, move: 3, range: 2, damage: 5, initiative: 5, colour: '#c96a2e', dark: '#6e3410', glyph: 'c' },
  { id: 'brute', name: 'Gloom Brute', kind: 'brute', hp: 34, move: 2, range: 1, damage: 10, initiative: 4, colour: '#5a5f7a', dark: '#2c2f42', glyph: 'G' },
];

// Where each force starts: wardens along the bottom, horde along the top.
// (Every start tile is open ground — none of them is rock, bramble or a vent.)
export const WARDEN_STARTS = [
  { x: 1, y: 7 }, { x: 3, y: 7 }, { x: 6, y: 7 }, { x: 8, y: 7 },
];
export const HORDE_STARTS = [
  { x: 1, y: 0 }, { x: 5, y: 0 }, { x: 8, y: 0 },
  { x: 2, y: 1 }, { x: 7, y: 1 }, { x: 5, y: 2 },
];

// Combat tuning.
export const BASE_HIT = 90;      // base hit chance, percent
export const COVER_HIT_PENALTY = 15; // target standing in bramble
export const LONG_SHOT_PENALTY = 10; // ranged attack at its maximum range
export const BURN_DAMAGE = 3;     // ember vent damage at end of a unit's turn
export const VOLLEY_DAMAGE = 4;
export const MEND_AMOUNT = 8;
export const BULWARK_SHIELD = 6;
