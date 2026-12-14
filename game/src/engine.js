// Lanternfall Tactics — battle engine: initiative order, movement flood-fill,
// attack ranges, damage forecasts, counterattacks and the wisp AI.
// Pure logic only: no canvas, no DOM, so the same code drives play and screenshots.

import { COLS, ROWS, TERRAIN, SQUAD, FOES, MAPS } from './config.js';

let nextId = 1;

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newGame(seed = 1) {
  return {
    screen: 'title',           // title | battle | mapclear | win | lose
    seed,
    rng: makeRng(seed),
    mapIndex: 0,
    round: 1,
    score: 0,
    kills: 0,
    units: [],
    order: [],                 // unit ids in initiative order for this round
    turnIdx: 0,
    moved: false,              // active unit has spent its movement
    cursor: { x: 0, y: 0 },
    hover: null,
    log: [],
    floaters: [],              // {x,y,text,color,age} damage numbers
    particles: [],             // {x,y,vx,vy,age,life,color,size}
    banner: '',
    bannerAge: 99,
    events: [],                // sound cues queued for main.js
    shake: 0,
    time: 0,
  };
}

export function terrainAt(state, x, y) {
  const rows = MAPS[state.mapIndex].rows;
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return 'R';
  return rows[y][x];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

export function activeUnit(state) {
  const id = state.order[state.turnIdx];
  return state.units.find((u) => u.id === id && u.hp > 0) || null;
}

function log(state, text) {
  state.log.unshift(text);
  if (state.log.length > 6) state.log.length = 6;
}

function burst(state, x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = state.rng() * Math.PI * 2;
    const speed = 0.6 + state.rng() * 2.2;
    state.particles.push({
      x: x + 0.5, y: y + 0.5,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.8,
      age: 0, life: 0.45 + state.rng() * 0.4,
      color, size: 2 + state.rng() * 3,
    });
  }
}

function floater(state, x, y, text, color) {
  state.floaters.push({ x: x + 0.5, y: y + 0.1, text, color, age: 0 });
}

// Load a map: fresh wisps, squad carried over (healed, fallen revived at half).
export function loadMap(state, mapIndex, freshSquad) {
  const map = MAPS[mapIndex];
  state.mapIndex = mapIndex;
  state.round = 1;
  const kept = freshSquad ? null : state.units.filter((u) => u.side === 'player');
  state.units = [];
  SQUAD.forEach((def, i) => {
    const old = kept && kept.find((u) => u.key === def.key);
    const hp = old ? Math.min(def.hp, Math.max(Math.ceil(def.hp / 2), old.hp + Math.ceil(def.hp * 0.4))) : def.hp;
    state.units.push({
      id: nextId++, side: 'player', key: def.key, name: def.name, title: def.title,
      glyph: def.glyph, color: def.color, dark: def.dark, blurb: def.blurb,
      x: map.squad[i][0], y: map.squad[i][1],
      hp, maxHp: def.hp, move: def.move, range: def.range, dmg: def.dmg, speed: def.speed,
      acted: false, flash: 0,
    });
  });
  map.foes.forEach(([kind, x, y], i) => {
    const def = FOES[kind];
    state.units.push({
      id: nextId++, side: 'enemy', key: kind, name: `${def.name} ${i + 1}`, title: def.name,
      glyph: def.glyph, color: def.color, dark: def.dark, blurb: '',
      x, y, hp: def.hp, maxHp: def.hp, move: def.move, range: def.range,
      dmg: def.dmg, speed: def.speed, score: def.score, acted: false, flash: 0,
    });
  });
  state.log = [];
  log(state, map.intro);
  log(state, 'Objective: defeat every wisp on the map.');
  state.banner = map.name;
  state.bannerAge = 0;
  startRound(state);
  state.screen = 'battle';
}

// Initiative: fastest first; ties go to the player, then roster order.
export function startRound(state) {
  for (const u of state.units) u.acted = false;
  state.order = state.units
    .filter((u) => u.hp > 0)
    .sort((a, b) => (b.speed - a.speed) || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map((u) => u.id);
  state.turnIdx = 0;
  state.moved = false;
  const active = activeUnit(state);
  if (active) state.cursor = { x: active.x, y: active.y };
}

// Dijkstra flood-fill of tiles a unit can end its move on, with path costs.
export function moveTiles(state, unit) {
  const dist = new Map();
  const key = (x, y) => y * COLS + x;
  dist.set(key(unit.x, unit.y), 0);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      const step = TERRAIN[terrainAt(state, x, y)].cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.side !== unit.side) continue; // cannot pass through foes
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      if (cost < (dist.get(key(x, y)) ?? Infinity)) {
        dist.set(key(x, y), cost);
        queue.push({ x, y, cost });
      }
    }
  }
  // Occupied tiles can be crossed (allies) but never ended on.
  const tiles = [];
  for (const [k, cost] of dist) {
    const x = k % COLS, y = Math.floor(k / COLS);
    const occupant = unitAt(state, x, y);
    if (occupant && occupant.id !== unit.id) continue;
    tiles.push({ x, y, cost });
  }
  return tiles;
}

// Effective attack reach: high rock extends ranged units by one tile.
export function reachOf(state, unit, fromX = unit.x, fromY = unit.y) {
  const onRock = terrainAt(state, fromX, fromY) === 'H';
  return unit.range + (onRock && unit.range > 1 ? 1 : 0);
}

// Every tile the unit could strike from where it stands (Manhattan ring).
export function attackTiles(state, unit, fromX = unit.x, fromY = unit.y) {
  const reach = reachOf(state, unit, fromX, fromY);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - fromX) + Math.abs(y - fromY);
      if (d >= 1 && d <= reach) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function targetsFrom(state, unit, fromX = unit.x, fromY = unit.y) {
  const reach = reachOf(state, unit, fromX, fromY);
  return state.units.filter((u) => {
    if (u.hp <= 0 || u.side === unit.side) return false;
    const d = Math.abs(u.x - fromX) + Math.abs(u.y - fromY);
    return d >= 1 && d <= reach;
  });
}

// Exact damage forecast: base + high-rock bonus − defender cover, minimum 1.
// No dice: what the forecast panel says is what happens.
export function forecast(state, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const highBonus = terrainAt(state, fromX, fromY) === 'H' && attacker.range > 1 ? 2 : 0;
  const cover = TERRAIN[terrainAt(state, defender.x, defender.y)].cover;
  const dmg = Math.max(1, attacker.dmg + highBonus - cover);
  const kills = dmg >= defender.hp;
  let counter = 0;
  if (!kills) {
    const back = Math.abs(attacker.x - defender.x) + Math.abs(attacker.y - defender.y);
    const dist = Math.abs(fromX - defender.x) + Math.abs(fromY - defender.y);
    if (dist <= reachOf(state, defender) && back >= 0) {
      const counterCover = TERRAIN[terrainAt(state, fromX, fromY)].cover;
      counter = Math.max(1, Math.floor(defender.dmg / 2) - counterCover);
    }
  }
  return { dmg, kills, counter, cover, highBonus };
}

function applyDamage(state, target, amount, sourceName) {
  target.hp = Math.max(0, target.hp - amount);
  target.flash = 1;
  floater(state, target.x, target.y, `-${amount}`, target.side === 'enemy' ? '#ffd166' : '#ff8fa3');
  burst(state, target.x, target.y, target.color, target.hp === 0 ? 26 : 12);
  if (target.hp === 0) {
    log(state, `${target.name} is snuffed out${sourceName ? ` by ${sourceName}` : ''}!`);
    state.events.push('down');
    if (target.side === 'enemy') {
      state.kills += 1;
      state.score += target.score || 100;
      floater(state, target.x, target.y - 0.45, `+${target.score || 100}`, '#a7f3d0');
    }
  }
}

// Resolve one attack, including Sable's ember splash and any counterattack.
export function attack(state, attacker, defender) {
  const shot = forecast(state, attacker, defender);
  state.events.push(attacker.range > 1 ? 'shoot' : 'hit');
  log(state, `${attacker.name} strikes ${defender.name} for ${shot.dmg}.`);
  applyDamage(state, defender, shot.dmg, attacker.name);
  state.shake = Math.max(state.shake, defender.hp === 0 ? 5 : 3);

  if (attacker.key === 'adept') {
    const splashed = state.units.filter((u) =>
      u.hp > 0 && u.side === 'enemy' && u.id !== defender.id &&
      Math.abs(u.x - defender.x) + Math.abs(u.y - defender.y) === 1);
    if (splashed.length) {
      state.events.push('splash');
      for (const u of splashed) {
        log(state, `Ember splash singes ${u.name} for 4.`);
        applyDamage(state, u, 4, attacker.name);
      }
    }
  }

  if (defender.hp > 0 && shot.counter > 0 && attacker.hp > 0) {
    log(state, `${defender.name} counters ${attacker.name} for ${shot.counter}.`);
    applyDamage(state, attacker, shot.counter, defender.name);
  }
  return shot;
}

export function moveUnit(state, unit, x, y) {
  unit.x = x;
  unit.y = y;
  state.moved = true;
  state.cursor = { x, y };
  state.events.push('move');
  burst(state, x, y, '#ffe9b8', 6);
}

// End the active unit's activation; advance initiative, wrap into a new round.
export function endActivation(state) {
  const active = activeUnit(state);
  if (active) active.acted = true;
  if (checkEnd(state)) return;
  state.moved = false;
  do {
    state.turnIdx += 1;
    if (state.turnIdx >= state.order.length) {
      state.round += 1;
      state.banner = `Round ${state.round}`;
      state.bannerAge = 0;
      state.events.push('turn');
      startRound(state);
      return;
    }
  } while (!activeUnit(state));
  const next = activeUnit(state);
  if (next) state.cursor = { x: next.x, y: next.y };
}

// Win / lose / next-map transitions. Returns true when the battle is over.
export function checkEnd(state) {
  const foesLeft = state.units.some((u) => u.side === 'enemy' && u.hp > 0);
  const squadLeft = state.units.some((u) => u.side === 'player' && u.hp > 0);
  if (!squadLeft) {
    state.screen = 'lose';
    state.events.push('lose');
    return true;
  }
  if (!foesLeft) {
    const bonus = 500 + Math.max(0, 12 - state.round) * 40;
    state.score += bonus;
    log(state, `Map cleared! Bonus +${bonus}.`);
    if (state.mapIndex >= MAPS.length - 1) {
      state.screen = 'win';
      state.events.push('win');
    } else {
      state.screen = 'mapclear';
      state.events.push('win');
    }
    return true;
  }
  return false;
}

// Wisp AI: take the best attack reachable this activation (kills first,
// then damage, then cover); otherwise advance on the nearest keeper.
export function enemyAct(state, unit) {
  const spots = moveTiles(state, unit);
  let best = null;
  for (const spot of spots) {
    for (const target of targetsFrom(state, unit, spot.x, spot.y)) {
      const shot = forecast(state, unit, target, spot.x, spot.y);
      const cover = TERRAIN[terrainAt(state, spot.x, spot.y)].cover;
      const value = (shot.kills ? 1000 : 0) + shot.dmg * 10 - shot.counter * 6 + cover * 3 - spot.cost;
      if (!best || value > best.value) best = { spot, target, value };
    }
  }
  if (best) {
    if (best.spot.x !== unit.x || best.spot.y !== unit.y) moveUnit(state, unit, best.spot.x, best.spot.y);
    attack(state, unit, best.target);
    return;
  }
  const keepers = state.units.filter((u) => u.side === 'player' && u.hp > 0);
  if (!keepers.length) return;
  let bestSpot = { x: unit.x, y: unit.y };
  let bestScore = Infinity;
  for (const spot of spots) {
    const nearest = Math.min(...keepers.map((k) => Math.abs(k.x - spot.x) + Math.abs(k.y - spot.y)));
    const cover = TERRAIN[terrainAt(state, spot.x, spot.y)].cover;
    const score = nearest * 10 - cover * 2 + spot.cost * 0.1;
    if (score < bestScore) { bestScore = score; bestSpot = spot; }
  }
  if (bestSpot.x !== unit.x || bestSpot.y !== unit.y) {
    moveUnit(state, unit, bestSpot.x, bestSpot.y);
    log(state, `${unit.name} drifts closer.`);
  } else {
    log(state, `${unit.name} waits in the dark.`);
  }
}

export function foesAlive(state) {
  return state.units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
}

export function squadAlive(state) {
  return state.units.filter((u) => u.side === 'player' && u.hp > 0).length;
}
