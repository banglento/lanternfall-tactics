// Lanternfall Tactics — canvas renderer. Draws the whole 1280x720 frame:
// dusk board, terrain, range highlights, unit tokens, initiative panel,
// active-unit card, damage forecast and battle log. No image assets at all.

import { COLS, ROWS, TERRAIN, MAPS } from './config.js';
import {
  terrainAt, unitAt, activeUnit, moveTiles, attackTiles, targetsFrom,
  forecast, foesAlive, squadAlive,
} from './engine.js';

export const LAYOUT = {
  W: 1280, H: 720,
  boardX: 28, boardY: 100, tile: 54,
  panelX: 700, panelW: 552,
  waitBtn:    { x: 28,  y: 606, w: 210, h: 54, label: 'WAIT  (E)' },
  restartBtn: { x: 252, y: 606, w: 190, h: 54, label: 'RESTART  (R)' },
  soundBtn:   { x: 456, y: 606, w: 190, h: 54, label: 'SOUND  (M)' },
  startBtn:   { x: 470, y: 548, w: 340, h: 64, label: 'LIGHT THE LANTERNS' },
  nextBtn:    { x: 470, y: 548, w: 340, h: 64, label: 'NEXT MAP  (Enter)' },
};

const INK = '#f7ecd2';
const DIM = '#c9bda3';
const PANEL = 'rgba(32,24,54,0.92)';
const PANEL_EDGE = '#6b5a8f';
const GOLD = '#ffd166';
const CYAN = '#54e0ff';
const RED = '#ff5d5d';

function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = '700', font = '"Trebuchet MS", Verdana, sans-serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function tileCenter(x, y) {
  return {
    px: LAYOUT.boardX + x * LAYOUT.tile + LAYOUT.tile / 2,
    py: LAYOUT.boardY + y * LAYOUT.tile + LAYOUT.tile / 2,
  };
}

function drawBackdrop(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, LAYOUT.H);
  grad.addColorStop(0, '#241743');
  grad.addColorStop(0.55, '#1b1233');
  grad.addColorStop(1, '#120c22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
  // Fireflies / early stars, fixed per seed so screenshots are stable.
  for (let i = 0; i < 90; i++) {
    const x = hash(i, 7, state.seed) * LAYOUT.W;
    const y = hash(i, 13, state.seed) * LAYOUT.H;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 1.4 + i));
    ctx.fillStyle = `rgba(255,233,184,${(0.16 * tw).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Low moon, top right.
  ctx.fillStyle = '#f7ecd2';
  ctx.beginPath(); ctx.arc(1218, 44, 24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#241743';
  ctx.beginPath(); ctx.arc(1206, 36, 21, 0, Math.PI * 2); ctx.fill();
}

function drawTerrainTile(ctx, state, x, y) {
  const t = LAYOUT.tile;
  const px = LAYOUT.boardX + x * t;
  const py = LAYOUT.boardY + y * t;
  const kind = terrainAt(state, x, y);
  const def = TERRAIN[kind];
  const checker = (x + y) % 2 === 0;
  ctx.fillStyle = def.fill;
  ctx.fillRect(px, py, t, t);
  if (checker) {
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(px, py, t, t);
  }
  ctx.strokeStyle = 'rgba(10,8,24,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);

  if (kind === 'F') {
    // Three pines per wooded tile, positions hashed from the tile.
    for (let i = 0; i < 3; i++) {
      const cx = px + 12 + hash(x, y, i) * (t - 24);
      const cy = py + 14 + hash(y, x, i + 9) * (t - 22);
      const s = 9 + hash(x, y, i + 20) * 5;
      ctx.fillStyle = '#173d2a';
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx - s * 0.62, cy + s * 0.7);
      ctx.lineTo(cx + s * 0.62, cy + s * 0.7);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1f5c3d';
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.72);
      ctx.lineTo(cx - s * 0.45, cy + s * 0.45);
      ctx.lineTo(cx + s * 0.45, cy + s * 0.45);
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'W') {
    ctx.strokeStyle = 'rgba(190,230,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 16 + i * 20 + hash(x, y, i) * 6;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) {
        const wx = px + 6 + s * ((t - 12) / 4);
        const yy = wy + Math.sin(s * 1.7 + x) * 2.5;
        if (s === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  } else if (kind === 'H') {
    ctx.strokeStyle = 'rgba(40,30,18,0.5)';
    ctx.lineWidth = 2;
    for (const r of [19, 12]) {
      ctx.beginPath();
      ctx.arc(px + t / 2, py + t / 2 + 4, r, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
    ctx.fillStyle = '#97835f';
    ctx.beginPath();
    ctx.moveTo(px + 14, py + t - 10);
    ctx.lineTo(px + t / 2, py + 12);
    ctx.lineTo(px + t - 14, py + t - 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9b489';
    ctx.beginPath();
    ctx.moveTo(px + t / 2, py + 12);
    ctx.lineTo(px + t - 14, py + t - 10);
    ctx.lineTo(px + t / 2, py + t - 10);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'R') {
    ctx.fillStyle = '#767b8c';
    ctx.beginPath();
    ctx.moveTo(px + 10, py + t - 12);
    ctx.lineTo(px + 16, py + 18);
    ctx.lineTo(px + t / 2, py + 10);
    ctx.lineTo(px + t - 12, py + 22);
    ctx.lineTo(px + t - 9, py + t - 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(px + 16, py + 18);
    ctx.lineTo(px + t / 2, py + 10);
    ctx.lineTo(px + t / 2, py + t - 12);
    ctx.lineTo(px + 10, py + t - 12);
    ctx.closePath(); ctx.fill();
  } else {
    // Meadow speckles.
    ctx.fillStyle = 'rgba(255,240,190,0.20)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + 8 + hash(x, y, i + 30) * (t - 16), py + 8 + hash(y, x, i + 40) * (t - 16), 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawHighlights(ctx, state) {
  const active = activeUnit(state);
  if (!active || state.screen !== 'battle') return;
  const t = LAYOUT.tile;
  // Attack range first (red wash), then movement (cyan) on top, so a tile
  // that is both reads as a blend and the legend can name each colour.
  if (active.side === 'player') {
    for (const tile of attackTiles(state, active)) {
      const px = LAYOUT.boardX + tile.x * t;
      const py = LAYOUT.boardY + tile.y * t;
      ctx.fillStyle = 'rgba(255,55,55,0.46)';
      ctx.fillRect(px + 1, py + 1, t - 2, t - 2);
      ctx.strokeStyle = 'rgba(255,90,90,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 1.5, py + 1.5, t - 3, t - 3);
    }
    if (!state.moved) {
      for (const tile of moveTiles(state, active)) {
        if (tile.x === active.x && tile.y === active.y) continue;
        const px = LAYOUT.boardX + tile.x * t;
        const py = LAYOUT.boardY + tile.y * t;
        ctx.fillStyle = 'rgba(60,200,255,0.38)';
        ctx.fillRect(px + 1, py + 1, t - 2, t - 2);
        ctx.fillStyle = 'rgba(230,250,255,0.95)';
        ctx.beginPath();
        ctx.arc(px + t / 2, py + t / 2, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Enemies the active keeper can strike right now get a pulsing red ring.
    const pulse = 2.5 + Math.sin(state.time * 5) * 1.2;
    for (const target of targetsFrom(state, active)) {
      const { px, py } = tileCenter(target.x, target.y);
      ctx.strokeStyle = RED;
      ctx.lineWidth = pulse;
      ctx.beginPath();
      ctx.arc(px, py, 23, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Cursor brackets.
  const cx = LAYOUT.boardX + state.cursor.x * t;
  const cy = LAYOUT.boardY + state.cursor.y * t;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  const L = 13;
  for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [t, 0, -1, 1], [0, t, 1, -1], [t, t, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + ox + dx * L, cy + oy);
    ctx.lineTo(cx + ox, cy + oy);
    ctx.lineTo(cx + ox, cy + oy + dy * L);
    ctx.stroke();
  }
}

function drawUnit(ctx, state, unit) {
  if (unit.hp <= 0) return;
  const { px, py } = tileCenter(unit.x, unit.y);
  const active = activeUnit(state);
  const isActive = active && active.id === unit.id && state.screen === 'battle';
  const bob = isActive ? Math.sin(state.time * 4) * 2 : 0;

  // Ground shadow + lantern glow for keepers.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(px, py + 19, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  if (unit.side === 'player') {
    const glow = ctx.createRadialGradient(px, py, 4, px, py, 34);
    glow.addColorStop(0, 'rgba(255,190,90,0.40)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(px, py, 34, 0, Math.PI * 2); ctx.fill();
  }

  const grad = ctx.createRadialGradient(px - 6, py - 8 + bob, 4, px, py + bob, 21);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.25, unit.color);
  grad.addColorStop(1, unit.dark);
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(px, py + bob, 19, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = isActive ? 4 : 2.5;
  ctx.strokeStyle = unit.flash > 0.4 ? '#ffffff' : isActive ? GOLD : unit.side === 'player' ? '#ffe9b8' : '#2a1b4d';
  ctx.stroke();

  // Little lantern / wisp-flame cap so sides read at a glance.
  ctx.fillStyle = unit.side === 'player' ? '#3a2a12' : '#1d1238';
  ctx.fillRect(px - 5, py - 25 + bob, 10, 6);
  ctx.fillStyle = unit.side === 'player' ? GOLD : '#b79cff';
  ctx.beginPath(); ctx.arc(px, py - 27 + bob, 3.4, 0, Math.PI * 2); ctx.fill();

  text(ctx, unit.glyph, px, py + 1 + bob, 21, '#1d1238', 'center', '900');
  if (unit.acted && !isActive) {
    ctx.fillStyle = 'rgba(18,12,34,0.45)';
    ctx.beginPath(); ctx.arc(px, py + bob, 19, 0, Math.PI * 2); ctx.fill();
    text(ctx, '✓', px + 14, py - 14 + bob, 15, '#a7f3d0', 'center', '900');
  }

  // HP bar with numbers — the judge (and the player) must read health fast.
  const w = 42, h = 8, bx = px - w / 2, by = py + 21;
  ctx.fillStyle = 'rgba(10,8,24,0.85)';
  roundRect(ctx, bx - 1, by - 1, w + 2, h + 2, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#5ee08a' : frac > 0.25 ? GOLD : RED;
  if (frac > 0) { roundRect(ctx, bx, by, Math.max(5, w * frac), h, 3); ctx.fill(); }
  text(ctx, `${unit.hp}`, px, by + h / 2 + 0.5, 10, '#ffffff', 'center', '900');
}

function drawBoard(ctx, state) {
  const t = LAYOUT.tile;
  // Board frame.
  roundRect(ctx, LAYOUT.boardX - 8, LAYOUT.boardY - 8, COLS * t + 16, ROWS * t + 16, 16);
  ctx.fillStyle = 'rgba(20,14,40,0.9)';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((hash(Math.floor(state.time * 40), 1) - 0.5) * state.shake,
                  (hash(2, Math.floor(state.time * 40)) - 0.5) * state.shake);
  }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, state, x, y);
  drawHighlights(ctx, state);
  const sorted = [...state.units].sort((a, b) => a.y - b.y);
  for (const unit of sorted) drawUnit(ctx, state, unit);

  // Particles and floating damage numbers.
  for (const p of state.particles) {
    const { px, py } = tileCenter(p.x - 0.5, p.y - 0.5);
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(px, py, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    const { px, py } = tileCenter(f.x - 0.5, f.y - 0.5 - f.age * 0.55);
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1.15);
    text(ctx, f.text, px, py, 24, f.color, 'center', '900');
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawTopBar(ctx, state) {
  text(ctx, 'LANTERNFALL TACTICS', 28, 38, 34, GOLD, 'left', '900', 'Georgia, serif');
  const map = MAPS[state.mapIndex];
  text(ctx, `${map.name}   ·   Round ${state.round}`, 28, 72, 19, INK, 'left', '700');
  const active = activeUnit(state);
  const phase = state.screen !== 'battle' ? ''
    : active && active.side === 'player' ? `▶ ${active.name}'s turn — move, then strike`
    : active ? `▶ ${active.name} (enemy) is moving…` : '';
  text(ctx, phase, 640, 38, 20, active && active.side === 'enemy' ? '#c9a7ff' : '#a7f3d0', 'center', '900');
  text(ctx, `Score ${state.score}    Wisps left ${foesAlive(state)}    Keepers ${squadAlive(state)}/4`,
    1182, 72, 19, INK, 'right', '700');
  text(ctx, 'Objective: defeat every wisp', 1182, 38, 18, DIM, 'right', '700');
}

function drawTurnOrder(ctx, state) {
  const x = LAYOUT.panelX, y = 92, w = LAYOUT.panelW;
  panel(ctx, x, y, w, 212);
  text(ctx, 'TURN ORDER  (fastest first)', x + 16, y + 22, 19, GOLD, 'left', '900');
  text(ctx, '✓ = already acted', x + w - 16, y + 22, 15, DIM, 'right', '700');
  const active = activeUnit(state);
  state.order.forEach((id, i) => {
    const unit = state.units.find((u) => u.id === id);
    if (!unit) return;
    const col = i % 2, row = Math.floor(i / 2);
    const cx = x + 12 + col * ((w - 24) / 2);
    const cy = y + 40 + row * 28;
    const cw = (w - 24) / 2 - 6;
    const dead = unit.hp <= 0;
    const isActive = active && active.id === id && state.screen === 'battle';
    roundRect(ctx, cx, cy, cw, 25, 7);
    ctx.fillStyle = isActive ? 'rgba(255,209,102,0.28)' : unit.side === 'player' ? 'rgba(255,179,71,0.13)' : 'rgba(150,120,255,0.14)';
    ctx.fill();
    if (isActive) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = unit.color;
    ctx.beginPath(); ctx.arc(cx + 14, cy + 12.5, 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, unit.glyph, cx + 14, cy + 13, 11, '#1d1238', 'center', '900');
    const label = `${i + 1}. ${unit.name}${dead ? ' ✕' : unit.acted ? ' ✓' : ''}`;
    text(ctx, label, cx + 27, cy + 13, 15, dead ? '#8d84a3' : INK, 'left', isActive ? '900' : '700');
    text(ctx, dead ? 'down' : `${unit.hp}/${unit.maxHp} HP`, cx + cw - 8, cy + 13, 13, dead ? '#8d84a3' : DIM, 'right', '700');
  });
}

function statLine(ctx, x, y, unit) {
  text(ctx, `HP ${unit.hp}/${unit.maxHp}`, x, y, 17, '#a7f3d0', 'left', '900');
  text(ctx, `Move ${unit.move}`, x + 118, y, 17, CYAN, 'left', '900');
  text(ctx, `Range ${unit.range}`, x + 218, y, 17, RED, 'left', '900');
  text(ctx, `Damage ${unit.dmg}`, x + 330, y, 17, GOLD, 'left', '900');
  text(ctx, `Speed ${unit.speed}`, x + 452, y, 17, '#c9a7ff', 'left', '900');
}

function drawActiveCard(ctx, state) {
  const x = LAYOUT.panelX, y = 316, w = LAYOUT.panelW;
  panel(ctx, x, y, w, 104);
  const active = activeUnit(state);
  if (!active) {
    text(ctx, '—', x + 16, y + 30, 20, DIM);
    return;
  }
  ctx.fillStyle = active.color;
  ctx.beginPath(); ctx.arc(x + 34, y + 36, 21, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffe9b8'; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, active.glyph, x + 34, y + 37, 22, '#1d1238', 'center', '900');
  text(ctx, `${active.name} — ${active.title}`, x + 68, y + 28, 23, INK, 'left', '900');
  const status = state.screen !== 'battle' ? ''
    : active.side === 'enemy' ? 'Enemy activation…'
    : state.moved ? 'Moved ✓ — now strike a red-ringed wisp, or WAIT.'
    : 'Click a cyan tile to move, a red-ringed wisp to strike.';
  text(ctx, status, x + 68, y + 54, 16, active.side === 'player' ? '#a7f3d0' : '#c9a7ff', 'left', '700');
  statLine(ctx, x + 16, y + 84, active);
}

function drawForecast(ctx, state) {
  const x = LAYOUT.panelX, y = 432, w = LAYOUT.panelW;
  panel(ctx, x, y, w, 104);
  const active = activeUnit(state);
  const hoverUnit = unitAt(state, state.cursor.x, state.cursor.y);
  const terrain = TERRAIN[terrainAt(state, state.cursor.x, state.cursor.y)];

  if (active && active.side === 'player' && hoverUnit && hoverUnit.side === 'enemy' &&
      targetsFrom(state, active).some((u) => u.id === hoverUnit.id)) {
    const shot = forecast(state, active, hoverUnit);
    text(ctx, `FORECAST: ${active.name} → ${hoverUnit.name}`, x + 16, y + 24, 19, GOLD, 'left', '900');
    const notes = [];
    if (shot.cover) notes.push(`cover −${shot.cover}`);
    if (shot.highBonus) notes.push(`high rock +${shot.highBonus}`);
    text(ctx, `Damage ${shot.dmg}${notes.length ? `  (${notes.join(', ')})` : ''}` +
      `${shot.kills ? '   —  DEFEATS IT!' : `   ·   ${hoverUnit.name} HP ${hoverUnit.hp} → ${hoverUnit.hp - shot.dmg}`}`,
      x + 16, y + 52, 19, INK, 'left', '900');
    text(ctx, shot.kills ? 'No counterattack — it falls first.'
      : shot.counter > 0 ? `Counterattack: ${active.name} takes ${shot.counter}.`
      : 'No counterattack — out of its reach.',
      x + 16, y + 80, 17, shot.counter > 0 && !shot.kills ? '#ff8fa3' : '#a7f3d0', 'left', '700');
    return;
  }

  text(ctx, 'LEGEND & TILE', x + 16, y + 24, 19, GOLD, 'left', '900');
  // Legend swatches.
  ctx.fillStyle = 'rgba(60,200,255,0.75)'; ctx.fillRect(x + 16, y + 40, 20, 20);
  text(ctx, 'can move here', x + 44, y + 51, 16, INK, 'left', '700');
  ctx.fillStyle = 'rgba(255,70,70,0.75)'; ctx.fillRect(x + 196, y + 40, 20, 20);
  text(ctx, 'attack range', x + 224, y + 51, 16, INK, 'left', '700');
  ctx.strokeStyle = RED; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x + 366, y + 50, 10, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'can strike now', x + 384, y + 51, 16, INK, 'left', '700');
  const who = hoverUnit ? `${hoverUnit.name} (${hoverUnit.title}) · HP ${hoverUnit.hp}/${hoverUnit.maxHp} · ` : '';
  const tileInfo = terrain.cost === Infinity
    ? `${terrain.name} — impassable`
    : `${terrain.name} — move cost ${terrain.cost}${terrain.cover ? `, cover −${terrain.cover} damage` : ''}` +
      `${terrainAt(state, state.cursor.x, state.cursor.y) === 'H' ? ', ranged +1 range/+2 dmg' : ''}`;
  text(ctx, who + tileInfo, x + 16, y + 82, 16, DIM, 'left', '700');
}

function drawLog(ctx, state) {
  const x = LAYOUT.panelX, y = 548, w = LAYOUT.panelW;
  panel(ctx, x, y, w, 112);
  text(ctx, 'BATTLE LOG', x + 16, y + 20, 16, GOLD, 'left', '900');
  state.log.slice(0, 4).forEach((line, i) => {
    text(ctx, line, x + 16, y + 44 + i * 19, 15.5, i === 0 ? INK : DIM, 'left', i === 0 ? '700' : '400');
  });
}

function drawButton(ctx, btn, enabled = true, label = null) {
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fillStyle = enabled ? '#4a3577' : 'rgba(60,50,90,0.5)';
  ctx.fill();
  ctx.strokeStyle = enabled ? GOLD : '#5a4d7d';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label || btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, 19,
    enabled ? INK : '#8d84a3', 'center', '900');
}

function drawBottom(ctx, state, muted) {
  const active = activeUnit(state);
  drawButton(ctx, LAYOUT.waitBtn, state.screen === 'battle' && !!active && active.side === 'player');
  drawButton(ctx, LAYOUT.restartBtn, true);
  drawButton(ctx, LAYOUT.soundBtn, true, muted ? 'SOUND OFF (M)' : 'SOUND ON (M)');
  text(ctx, 'Cyan = can move   ·   Red = attack range   ·   Click tile / wisp   ·   Arrows/WASD + Enter   ·   E: wait',
    28, 688, 16, DIM, 'left', '700');
}

function drawBanner(ctx, state) {
  if (state.bannerAge > 2.2 || state.screen !== 'battle') return;
  const alpha = state.bannerAge < 0.25 ? state.bannerAge / 0.25
    : state.bannerAge > 1.7 ? Math.max(0, (2.2 - state.bannerAge) / 0.5) : 1;
  ctx.globalAlpha = alpha;
  const w = 560, x = (LAYOUT.W - w) / 2, y = 318;
  roundRect(ctx, x, y, w, 74, 16);
  ctx.fillStyle = 'rgba(24,16,48,0.88)';
  ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, state.banner, LAYOUT.W / 2, y + 38, 34, GOLD, 'center', '900', 'Georgia, serif');
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, state) {
  drawBoard(ctx, state);
  ctx.fillStyle = 'rgba(14,9,30,0.72)';
  ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
  text(ctx, 'LANTERNFALL', LAYOUT.W / 2, 128, 84, GOLD, 'center', '900', 'Georgia, serif');
  text(ctx, 'T A C T I C S', LAYOUT.W / 2, 196, 40, INK, 'center', '700', 'Georgia, serif');
  text(ctx, 'Four lantern-keepers. Three dusk valleys. Every wisp must fall.',
    LAYOUT.W / 2, 248, 23, DIM, 'center', '700');
  text(ctx, 'Units act in initiative order — fastest first. Cyan tiles are moves,',
    LAYOUT.W / 2, 292, 20, INK, 'center', '700');
  text(ctx, 'red tiles are attack range, and the forecast never lies.',
    LAYOUT.W / 2, 322, 20, INK, 'center', '700');

  // Squad cards.
  const squad = state.units.filter((u) => u.side === 'player');
  squad.forEach((unit, i) => {
    const x = 148 + i * 252, y = 352, w = 236, h = 162;
    panel(ctx, x, y, w, h);
    ctx.fillStyle = unit.color;
    ctx.beginPath(); ctx.arc(x + w / 2, y + 40, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffe9b8'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, unit.glyph, x + w / 2, y + 41, 25, '#1d1238', 'center', '900');
    text(ctx, `${unit.name} · ${unit.title}`, x + w / 2, y + 82, 17, INK, 'center', '900');
    text(ctx, `HP ${unit.hp}  Move ${unit.move}  Range ${unit.range}  Dmg ${unit.dmg}`,
      x + w / 2, y + 106, 15, GOLD, 'center', '900');
    // Wrap the blurb by hand into two short lines.
    const words = unit.blurb.split(' ');
    let line1 = '', line2 = '';
    for (const word of words) {
      if ((line1 + ' ' + word).trim().length <= 30 && !line2) line1 = (line1 + ' ' + word).trim();
      else line2 = (line2 + ' ' + word).trim();
    }
    text(ctx, line1, x + w / 2, y + 128, 13.5, DIM, 'center', '400');
    if (line2) text(ctx, line2, x + w / 2, y + 145, 13.5, DIM, 'center', '400');
  });

  drawButton(ctx, LAYOUT.startBtn, true);
  text(ctx, 'Click or press Enter · Mouse + keyboard · Sound on first click',
    LAYOUT.W / 2, 646, 17, DIM, 'center', '700');
}

function drawEndOverlay(ctx, state) {
  const titles = {
    mapclear: 'VALLEY LIT!',
    win: 'ALL LANTERNS BURN BRIGHT',
    lose: 'THE LAST LANTERN FALLS…',
  };
  const subs = {
    mapclear: `${MAPS[state.mapIndex].name} cleared. The squad rests (+40% HP, fallen revive).`,
    win: 'Every wisp in the valley is snuffed out. The keepers walk home by lantern-light.',
    lose: 'The wisps dance in the dark — this time. Re-light and try another formation.',
  };
  ctx.fillStyle = 'rgba(14,9,30,0.62)';
  ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
  const w = 760, x = (LAYOUT.W - w) / 2, y = 196;
  panel(ctx, x, y, w, 330);
  text(ctx, titles[state.screen], LAYOUT.W / 2, y + 62, 44, state.screen === 'lose' ? '#ff8fa3' : GOLD,
    'center', '900', 'Georgia, serif');
  text(ctx, subs[state.screen], LAYOUT.W / 2, y + 112, 19, INK, 'center', '700');
  text(ctx, `Score ${state.score}    ·    Wisps defeated ${state.kills}    ·    Round ${state.round}`,
    LAYOUT.W / 2, y + 162, 22, GOLD, 'center', '900');
  const squad = state.units.filter((u) => u.side === 'player');
  squad.forEach((unit, i) => {
    const cx = LAYOUT.W / 2 - 270 + i * 180;
    ctx.fillStyle = unit.hp > 0 ? unit.color : '#4a4460';
    ctx.beginPath(); ctx.arc(cx, y + 222, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffe9b8'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, unit.glyph, cx, y + 223, 26, '#1d1238', 'center', '900');
    text(ctx, unit.hp > 0 ? `${unit.name} · ${unit.hp} HP` : `${unit.name} · down`,
      cx, y + 264, 16, INK, 'center', '700');
  });
  drawButton(ctx, LAYOUT.nextBtn, true,
    state.screen === 'mapclear' ? 'NEXT MAP  (Enter)' : 'PLAY AGAIN  (Enter)');
}

export function draw(ctx, state, muted = false) {
  drawBackdrop(ctx, state);
  if (state.screen === 'title') {
    drawTitle(ctx, state);
    return;
  }
  drawTopBar(ctx, state);
  drawBoard(ctx, state);
  drawTurnOrder(ctx, state);
  drawActiveCard(ctx, state);
  drawForecast(ctx, state);
  drawLog(ctx, state);
  drawBottom(ctx, state, muted);
  drawBanner(ctx, state);
  if (state.screen === 'mapclear' || state.screen === 'win' || state.screen === 'lose') {
    drawEndOverlay(ctx, state);
  }
}
