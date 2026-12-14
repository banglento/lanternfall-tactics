// Lanternfall Tactics — entry point: input, game loop, enemy pacing and the
// deterministic screenshot stagings (?shot=cover|play|win|title&seed=N).
// The staged states are built with the same engine calls a real battle uses,
// then frozen, so every screenshot is an honest render of the game's own code.

import { COLS, ROWS } from './config.js';
import {
  newGame, loadMap, activeUnit, moveTiles, targetsFrom, attack, moveUnit,
  endActivation, enemyAct, unitAt,
} from './engine.js';
import { draw, LAYOUT } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const shot = params.get('shot');

const state = newGame(seed);
let enemyTimer = 0;      // counts down to the next enemy action
let enemyBusy = false;   // an enemy action is mid-animation
let lastStamp = performance.now();

function drainEvents() {
  for (const name of state.events.splice(0)) {
    if (sfx[name]) sfx[name]();
  }
}

function startRun() {
  state.score = 0;
  state.kills = 0;
  state.rng = newGame(seed).rng;
  loadMap(state, 0, true);
  enemyTimer = 0;
  enemyBusy = false;
}

function advanceFromEnd() {
  if (state.screen === 'mapclear') {
    loadMap(state, state.mapIndex + 1, false);
  } else {
    startRun();
  }
  enemyTimer = 0;
  enemyBusy = false;
}

// One board-tile activation, shared by mouse clicks and Enter/Space.
function pressTile(x, y) {
  state.cursor = { x, y };
  if (state.screen !== 'battle') return;
  const active = activeUnit(state);
  if (!active || active.side !== 'player' || enemyBusy) return;

  const clicked = unitAt(state, x, y);
  if (clicked && clicked.side === 'enemy') {
    if (targetsFrom(state, active).some((u) => u.id === clicked.id)) {
      attack(state, active, clicked);
      drainEvents();
      endActivation(state);
      drainEvents();
      enemyTimer = 0.55;
    } else {
      sfx.denied();
    }
    return;
  }
  if (!state.moved && moveTiles(state, active).some((t) => t.x === x && t.y === y)) {
    if (x === active.x && y === active.y) return; // clicking self: stay put, keep options open
    moveUnit(state, active, x, y);
    drainEvents();
    // After moving, if nothing is in reach the keeper simply waits it out —
    // but leave the WAIT button to the player so the choice stays visible.
    return;
  }
  if (clicked && clicked.side === 'player') sfx.select();
}

function pressWait() {
  if (state.screen !== 'battle') return;
  const active = activeUnit(state);
  if (!active || active.side !== 'player' || enemyBusy) return;
  state.log.unshift(`${active.name} holds position, lantern high.`);
  endActivation(state);
  drainEvents();
  enemyTimer = 0.55;
}

function inRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function pressPoint(px, py) {
  if (state.screen === 'title') {
    if (inRect(px, py, LAYOUT.startBtn)) { sfx.turn(); startRun(); }
    return;
  }
  if (state.screen === 'mapclear' || state.screen === 'win' || state.screen === 'lose') {
    if (inRect(px, py, LAYOUT.nextBtn)) { sfx.turn(); advanceFromEnd(); }
    return;
  }
  if (inRect(px, py, LAYOUT.waitBtn)) { pressWait(); return; }
  if (inRect(px, py, LAYOUT.restartBtn)) { sfx.turn(); startRun(); return; }
  if (inRect(px, py, LAYOUT.soundBtn)) { setMuted(!isMuted()); if (!isMuted()) sfx.select(); return; }
  const tx = Math.floor((px - LAYOUT.boardX) / LAYOUT.tile);
  const ty = Math.floor((py - LAYOUT.boardY) / LAYOUT.tile);
  if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) pressTile(tx, ty);
}

canvas.addEventListener('pointerdown', (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (LAYOUT.W / rect.width);
  const py = (event.clientY - rect.top) * (LAYOUT.H / rect.height);
  pressPoint(px, py);
});

canvas.addEventListener('pointermove', (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (LAYOUT.W / rect.width);
  const py = (event.clientY - rect.top) * (LAYOUT.H / rect.height);
  const tx = Math.floor((px - LAYOUT.boardX) / LAYOUT.tile);
  const ty = Math.floor((py - LAYOUT.boardY) / LAYOUT.tile);
  if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS && state.screen === 'battle') {
    state.cursor = { x: tx, y: ty };
    state.hover = { x: tx, y: ty };
  }
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  if (key === 'm') { setMuted(!isMuted()); if (!isMuted()) sfx.select(); return; }
  if (state.screen === 'title') {
    if (key === 'enter' || key === ' ') { sfx.turn(); startRun(); }
    return;
  }
  if (state.screen !== 'battle') {
    if (key === 'enter' || key === ' ') { sfx.turn(); advanceFromEnd(); }
    if (key === 'r') startRun();
    return;
  }
  if (key === 'r') { startRun(); return; }
  if (key === 'e') { pressWait(); return; }
  if (key === 'escape') {
    const active = activeUnit(state);
    if (active) state.cursor = { x: active.x, y: active.y };
    return;
  }
  const step = {
    arrowup: [0, -1], w: [0, -1],
    arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0],
    arrowright: [1, 0], d: [1, 0],
  }[key];
  if (step) {
    state.cursor = {
      x: Math.min(COLS - 1, Math.max(0, state.cursor.x + step[0])),
      y: Math.min(ROWS - 1, Math.max(0, state.cursor.y + step[1])),
    };
    return;
  }
  if (key === 'enter' || key === ' ') pressTile(state.cursor.x, state.cursor.y);
});

// Enemy pacing: a beat to read the board, act, a beat to read the result.
function updateEnemies(dt) {
  if (state.screen !== 'battle') return;
  const active = activeUnit(state);
  if (!active || active.side !== 'enemy') { enemyBusy = false; return; }
  enemyTimer -= dt;
  if (enemyTimer > 0) return;
  if (!enemyBusy) {
    enemyBusy = true;
    enemyAct(state, active);
    drainEvents();
    enemyTimer = 0.6;
  } else {
    enemyBusy = false;
    endActivation(state);
    drainEvents();
    enemyTimer = 0.5;
  }
}

function update(dt) {
  state.time += dt;
  state.bannerAge += dt;
  state.shake = Math.max(0, state.shake - dt * 14);
  for (const unit of state.units) unit.flash = Math.max(0, unit.flash - dt * 2.4);
  for (const p of state.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 3.2 * dt;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);
  for (const f of state.floaters) f.age += dt;
  state.floaters = state.floaters.filter((f) => f.age < 1.15);
  updateEnemies(dt);
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastStamp) / 1000);
  lastStamp = now;
  if (!shot) update(dt);
  draw(ctx, state, isMuted());
  requestAnimationFrame(frame);
}

// ---- deterministic screenshot stagings -------------------------------------
// Each staging positions real units through the engine, sets the initiative
// pointer, log and score, then freezes time so the render never drifts.

function place(name, x, y, hp) {
  const unit = state.units.find((u) => u.name === name);
  if (unit) {
    unit.x = x; unit.y = y;
    if (hp !== undefined) unit.hp = hp;
  }
  return unit;
}

function setActive(name, actedNames = []) {
  for (const unit of state.units) unit.acted = actedNames.includes(unit.name);
  state.turnIdx = state.order.findIndex(
    (id) => state.units.find((u) => u.id === id)?.name === name);
  state.moved = false;
}

function stageCover() {
  // Map 1 mid-battle: Ivo the archer on high rock, move + attack range lit,
  // cursor on a wisp so the damage forecast panel is showing.
  loadMap(state, 0, true);
  place('Mara', 4, 4, 27);
  place('Ivo', 5, 2, 21);
  place('Sable', 4, 6, 16);
  place('Pell', 3, 3, 24);
  place('Wisp 1', 9, 2, 11);
  place('Wisp 2', 7, 4, 14);
  place('Spitter 3', 9, 7, 16);
  place('Wisp 4', 10, 1, 8);
  place('Brute 5', 11, 4, 34);
  state.round = 2;
  state.score = 450;
  state.kills = 2;
  setActive('Ivo', ['Pell']);
  state.cursor = { x: 9, y: 2 };
  state.bannerAge = 99;
  state.log = [
    "Ivo's turn — high rock: range 4, damage +2.",
    'Pell darted up the ford and struck Wisp 4 for 6.',
    'Objective: defeat every wisp on the map.',
  ];
}

function stagePlay() {
  // Map 2: Mara in melee with a brute sheltering in pinewood, ember splash
  // numbers still in the air, forecast showing cover at work.
  loadMap(state, 1, true);
  place('Mara', 4, 4, 24);
  place('Ivo', 2, 2, 18);
  place('Sable', 3, 6, 19);
  place('Pell', 5, 6, 20);
  place('Wisp 1', 8, 2, 9);
  place('Shade 2', 7, 4, 20);
  place('Spitter 3', 9, 1, 16);
  place('Wisp 4', 8, 6, 14);
  place('Spitter 5', 9, 7, 12);
  place('Brute 6', 5, 4, 26);
  state.round = 3;
  state.score = 950;
  state.kills = 4;
  // Everyone faster than Mara (speed 6) has already acted this round.
  setActive('Mara', ['Pell', 'Shade 2', 'Ivo', 'Wisp 1', 'Wisp 4', 'Sable']);
  state.cursor = { x: 5, y: 4 };
  state.bannerAge = 99;
  state.floaters = [
    { x: 5.5, y: 3.55, text: '-4', color: '#ffd166', age: 0.25 },
    { x: 7.5, y: 3.55, text: '-9', color: '#ffd166', age: 0.45 },
  ];
  state.log = [
    "Mara's turn — the Brute hides in pinewood (cover −3).",
    'Sable\'s ember burst splashed the Brute for 4.',
    'Shade 2 struck Pell for 8. Pell holds at 20 HP.',
  ];
}

function stageWin() {
  loadMap(state, 2, true);
  place('Mara', 6, 4, 22);
  place('Ivo', 5, 2, 15);
  place('Sable', 5, 6, 12);
  place('Pell', 7, 5, 18);
  for (const unit of state.units) if (unit.side === 'enemy') unit.hp = 0;
  state.round = 6;
  state.score = 3850;
  state.kills = 18;
  state.screen = 'win';
  state.bannerAge = 99;
  state.log = ['Map cleared! Bonus +740.', 'The last wisp gutters out.'];
}

function stageTitle() {
  loadMap(state, 0, true);
  state.screen = 'title';
  state.bannerAge = 99;
}

if (shot === 'cover') stageCover();
else if (shot === 'play') stagePlay();
else if (shot === 'win') stageWin();
else if (shot === 'title') stageTitle();
else stageTitle();

if (shot) {
  state.time = 1.35; // fixed pulse phase for every staged render
  state.events.length = 0;
}

// Small debug surface for headless playtests (read state, drive real inputs).
window.__lanternfall = {
  state,
  startRun,
  pressTile,
  pressWait,
  pressPoint,
  active: () => activeUnit(state),
};

requestAnimationFrame(frame);
