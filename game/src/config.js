// Lanternfall Tactics — static design data: terrain, unit classes and the three maps.
// Everything here is plain data; the engine in engine.js turns it into a battle.

export const COLS = 12;
export const ROWS = 9;

// Terrain letters used by the map strings below.
//  .  meadow   — open ground
//  F  pinewood — cover: defender takes 3 less damage, costs 2 movement to enter
//  H  high rock — +1 attack range and +2 damage for ranged units standing here
//  W  river    — impassable
//  R  boulder  — impassable, blocks nothing else (attacks arc over it)
export const TERRAIN = {
  '.': { name: 'Meadow',    cost: 1,        cover: 0, fill: '#4a6b4f', edge: '#3c5a41' },
  'F': { name: 'Pinewood',  cost: 2,        cover: 3, fill: '#2e5240', edge: '#244334' },
  'H': { name: 'High rock', cost: 2,        cover: 1, fill: '#7a6a55', edge: '#655741' },
  'W': { name: 'River',     cost: Infinity, cover: 0, fill: '#2b5d7d', edge: '#224c66' },
  'R': { name: 'Boulder',   cost: Infinity, cover: 0, fill: '#5b5f6e', edge: '#484c59' },
};

// Player squad: four lantern-keepers with deliberately different jobs.
// move = movement points, range = attack reach in tiles (Manhattan),
// dmg = base damage before terrain, speed = initiative (higher acts earlier).
export const SQUAD = [
  { key: 'warden', name: 'Mara',  title: 'Lantern Warden', glyph: 'W', color: '#ffb347', dark: '#8a5510',
    hp: 32, move: 4, range: 1, dmg: 10, speed: 6,
    blurb: 'Front line. Hits hard up close and shrugs off counters.' },
  { key: 'archer', name: 'Ivo',   title: 'Spark Archer',   glyph: 'A', color: '#7fe0c3', dark: '#1f6b55',
    hp: 21, move: 3, range: 3, dmg: 8,  speed: 9,
    blurb: 'Long reach. Park Ivo on high rock for +1 range, +2 damage.' },
  { key: 'adept',  name: 'Sable', title: 'Ember Adept',    glyph: 'E', color: '#ff8fa3', dark: '#8a2f44',
    hp: 19, move: 3, range: 2, dmg: 9,  speed: 7,
    blurb: 'Ember burst splashes 4 damage onto enemies beside the target.' },
  { key: 'runner', name: 'Pell',  title: 'Tide Runner',    glyph: 'T', color: '#8fc7ff', dark: '#2c5d8a',
    hp: 24, move: 6, range: 1, dmg: 7,  speed: 11,
    blurb: 'Fastest feet on the field. Acts first, finishes stragglers.' },
];

// Enemy kinds: the dusk wisps that snuff lanterns for sport.
export const FOES = {
  wisp:    { name: 'Wisp',    glyph: 'w', color: '#b79cff', dark: '#4b3680',
             hp: 14, move: 4, range: 1, dmg: 6,  speed: 8,  score: 100 },
  spitter: { name: 'Spitter', glyph: 's', color: '#c3e88d', dark: '#4d6b24',
             hp: 16, move: 3, range: 3, dmg: 6,  speed: 5,  score: 150 },
  brute:   { name: 'Brute',   glyph: 'B', color: '#ff7a6b', dark: '#7d2d22',
             hp: 34, move: 3, range: 1, dmg: 11, speed: 3,  score: 300 },
  shade:   { name: 'Shade',   glyph: 'S', color: '#e6e6fa', dark: '#55557a',
             hp: 20, move: 5, range: 2, dmg: 8,  speed: 10, score: 250 },
};

// Three hand-drawn maps. Each ends: clear every wisp to light the next valley.
// squad/foes are [x, y] start tiles; foes carry their kind key first.
export const MAPS = [
  {
    name: 'Map 1 · Ember Ford',
    intro: 'Wisps are dousing the ford lanterns. Drive them off!',
    rows: [
      '....FF......',
      '..F....WW...',
      '.....H.WW.F.',
      '.FF.....W...',
      '....RR..W.F.',
      '..H.....W...',
      '.....FF.WW..',
      '.F......WW..',
      '....FF......',
    ],
    squad: [[1, 2], [0, 4], [1, 6], [2, 4]],
    foes: [
      ['wisp', 9, 1], ['wisp', 10, 4], ['spitter', 9, 7],
      ['wisp', 7, 4], ['brute', 11, 4],
    ],
  },
  {
    name: 'Map 2 · Pinewood Ambush',
    intro: 'Pinewood cover cuts damage by 3. Use the trees, keeper.',
    rows: [
      '..FF....FF..',
      '.FFFF..H....',
      '..FF.FFF.FF.',
      '....F..R....',
      '.H...FF...H.',
      '....F..F....',
      '.FF.FFF.FF..',
      '....H..FFFF.',
      '..FF....FF..',
    ],
    squad: [[1, 4], [0, 2], [0, 6], [2, 4]],
    foes: [
      ['wisp', 8, 2], ['shade', 10, 4], ['spitter', 9, 1],
      ['wisp', 8, 6], ['spitter', 9, 7], ['brute', 11, 4],
    ],
  },
  {
    name: 'Map 3 · The Last Lantern',
    intro: 'Every wisp in the valley, one hill, one lantern left burning.',
    rows: [
      '...WW....F..',
      '.F.WW..H....',
      '...WW...FF..',
      '..H....R....',
      '.....HH..F..',
      '..R....H....',
      '.FF...WW....',
      '....H.WW..F.',
      '..F...WW....',
    ],
    squad: [[0, 2], [0, 4], [0, 6], [1, 4]],
    foes: [
      ['shade', 8, 1], ['wisp', 9, 3], ['spitter', 10, 2],
      ['brute', 9, 4], ['wisp', 9, 6], ['shade', 8, 7],
      ['spitter', 11, 5],
    ],
  },
];
