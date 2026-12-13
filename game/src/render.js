// Ember Wardens — rendering: everything the player sees, drawn on one canvas.
// Board on the left (10×8 tiles), the command panel on the right. All art is
// drawn in code: no images, no fonts loaded, no network.

import {
  BOARD_X, BOARD_Y, COLS, PANEL_W, PANEL_X, ROWS, TILE, VIEW_H, VIEW_W,
} from './config.js';
import { canAttack, damagePreview } from './combat.js';
import { manhattan, reachableTiles, terrainAt, terrainInfo } from './map.js';
import { PHASE_ENEMY, PHASE_LOST, PHASE_PLAYER, PHASE_TITLE, PHASE_WON, allUnits, currentUnit, living } from './state.js';

const FONT = 'system-ui, sans-serif';

// ---- small drawing helpers ----

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = '400') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

/** Pixel rect of tile (x, y) on the board. */
function tileRect(x, y) {
  return { px: BOARD_X + x * TILE, py: BOARD_Y + y * TILE };
}

// ---- terrain ----

function drawTerrain(ctx, battle) {
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const { px, py } = tileRect(x, y);
      const t = terrainAt(x, y);
      // Checkerboard ground so the grid reads at a glance.
      ctx.fillStyle = (x + y) % 2 === 0 ? '#2b2417' : '#262015';
      ctx.fillRect(px, py, TILE, TILE);
      if (t === '#') {
        ctx.fillStyle = '#4a463e';
        ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
        ctx.fillStyle = '#6b6558';
        ctx.beginPath();
        ctx.moveTo(px + 12, py + 52);
        ctx.lineTo(px + 26, py + 18);
        ctx.lineTo(px + 44, py + 40);
        ctx.lineTo(px + 54, py + 52);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#8d8676';
        ctx.fillRect(px + 20, py + 12, 8, 8);
      } else if (t === 'B') {
        ctx.fillStyle = '#2e4423';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = '#5c8a3c';
        ctx.lineWidth = 2;
        for (let i = 0; i < 5; i += 1) {
          const bx = px + 10 + i * 11;
          ctx.beginPath();
          ctx.moveTo(bx, py + 54);
          ctx.quadraticCurveTo(bx + 5, py + 30, bx + 2, py + 12);
          ctx.stroke();
        }
        text(ctx, 'cover', px + TILE / 2, py + TILE - 6, 9, '#9dc08a', 'center');
      } else if (t === 'E') {
        ctx.fillStyle = '#3d1f10';
        ctx.fillRect(px, py, TILE, TILE);
        const flicker = 0.7 + 0.3 * Math.sin(Date.now() / 240 + x + y);
        ctx.fillStyle = `rgba(255, ${Math.floor(120 * flicker)}, 40, 0.85)`;
        ctx.beginPath();
        ctx.moveTo(px + 32, py + 12);
        ctx.quadraticCurveTo(px + 48, py + 34, px + 40, py + 50);
        ctx.quadraticCurveTo(px + 32, py + 42, px + 24, py + 50);
        ctx.quadraticCurveTo(px + 16, py + 34, px + 32, py + 12);
        ctx.fill();
        text(ctx, 'burn 3', px + TILE / 2, py + TILE - 6, 9, '#ffb060', 'center');
      }
      ctx.strokeStyle = 'rgba(255, 235, 200, 0.10)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
  // The Last Hearth: a glowing brazier behind the wardens' line.
  const hx = BOARD_X + 4.5 * TILE;
  const hy = BOARD_Y + ROWS * TILE + 14;
  ctx.fillStyle = 'rgba(255, 170, 60, 0.25)';
  ctx.beginPath();
  ctx.ellipse(hx, hy, 90, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'THE LAST HEARTH — defend it', hx, hy + 26, 12, '#e8a33d', 'center', '600');
}

// ---- range overlays ----

function drawRanges(ctx, battle) {
  const unit = battle.selected;
  if (!unit || !unit.alive || battle.phase !== PHASE_PLAYER) return;
  const blocked = new Set(allUnits(battle).filter((u) => u.alive && u !== unit).map((u) => `${u.x},${u.y}`));
  // Attack range: every tile within range that has line of sight.
  if (!unit.acted) {
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const d = manhattan(unit.x, unit.y, x, y);
        if (d === 0 || d > unit.range) continue;
        const { px, py } = tileRect(x, y);
        ctx.fillStyle = 'rgba(226, 87, 76, 0.20)';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(226, 87, 76, 0.55)';
        ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
      }
    }
  }
  // Move range: reachable tiles, blue, with the cost in the corner.
  if (!unit.moved) {
    const reach = reachableTiles(unit.x, unit.y, unit.move, blocked);
    for (const [key, cost] of reach) {
      const [x, y] = key.split(',').map(Number);
      const { px, py } = tileRect(x, y);
      ctx.fillStyle = 'rgba(96, 165, 250, 0.28)';
      ctx.fillRect(px, py, TILE, TILE);
      text(ctx, String(cost), px + 6, py + 14, 10, '#bcd8ff', 'left', '600');
    }
  }
}

// ---- units ----

/** Draw one unit as a distinct silhouette: shape + glyph + colour per class. */
function drawUnit(ctx, unit, battle) {
  const { px, py } = tileRect(unit.x, unit.y);
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  const isSelected = battle.selected === unit;
  const isCurrent = currentUnit(battle) === unit;
  if (isSelected) {
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  } else if (isCurrent && battle.phase === PHASE_PLAYER) {
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, py + TILE - 8, 20, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body silhouette by class.
  ctx.fillStyle = unit.colour;
  ctx.strokeStyle = unit.dark;
  ctx.lineWidth = 2;
  const r = 20;
  ctx.beginPath();
  if (unit.kind === 'warden') {
    // A round shield-bearer: circle with a flat top.
    ctx.arc(cx, cy + 2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = unit.dark;
    ctx.fillRect(cx - 14, cy - 16, 28, 6);
  } else if (unit.kind === 'sparkshot') {
    // A diamond (a spark).
    ctx.moveTo(cx, cy - r - 2);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r + 2);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (unit.kind === 'mendling') {
    // A soft moth: two wings.
    ctx.ellipse(cx - 10, cy, 12, 16, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx + 10, cy, 12, 16, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (unit.kind === 'thorncaller') {
    // A tall thorn: triangle.
    ctx.moveTo(cx, cy - r - 4);
    ctx.lineTo(cx + r, cy + r);
    ctx.lineTo(cx - r, cy + r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (unit.kind === 'brute') {
    // A big square brute.
    roundRect(ctx, cx - r, cy - r, r * 2, r * 2, 6);
    ctx.fill();
    ctx.stroke();
  } else if (unit.kind === 'fiend') {
    // A horned fiend: circle with two horns.
    ctx.arc(cx, cy + 2, r - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = unit.dark;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 12);
    ctx.lineTo(cx - 20, cy - 26);
    ctx.lineTo(cx - 6, cy - 16);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 14, cy - 12);
    ctx.lineTo(cx + 20, cy - 26);
    ctx.lineTo(cx + 6, cy - 16);
    ctx.closePath();
    ctx.fill();
  } else {
    // Ashling: a small wisp, circle with a tail.
    ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = unit.dark;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy + 12);
    ctx.lineTo(cx, cy + 24);
    ctx.lineTo(cx + 6, cy + 12);
    ctx.closePath();
    ctx.fill();
  }
  // Glyph letter.
  text(ctx, unit.glyph, cx, cy + 6, 20, '#fff8ea', 'center', '700');
  // Rooted marker.
  if (unit.rooted) {
    text(ctx, '✕ rooted', cx, py + 12, 10, '#c9a0ff', 'center', '700');
  }
  // Shield pips.
  if (unit.shield > 0) {
    ctx.fillStyle = '#7db8ff';
    roundRect(ctx, px + 4, py + 4, 26, 14, 7);
    ctx.fill();
    text(ctx, `🛡${unit.shield}`, px + 17, py + 15, 10, '#0b1c33', 'center', '700');
  }
  // HP bar.
  const barW = TILE - 16;
  const barX = px + 8;
  const barY = py + TILE - 10;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(barX, barY, barW, 6);
  ctx.fillStyle = unit.side === 'warden' ? '#57c785' : '#e2574c';
  ctx.fillRect(barX, barY, barW * Math.max(0, unit.hp / unit.maxHp), 6);
  text(ctx, `${unit.hp}`, cx, barY - 4, 11, '#fff', 'center', '700');
}

/** The damage preview floating over a hovered enemy in range. */
function drawPreview(ctx, battle) {
  const unit = battle.selected;
  const target = battle.hoverTarget;
  if (!unit || !target || battle.phase !== PHASE_PLAYER) return;
  if (!canAttack(unit, target)) return;
  const prev = damagePreview(unit, target);
  const { px, py } = tileRect(target.x, target.y);
  const label = `${prev.chance}% · ${prev.damage} dmg`;
  const w = 118;
  const bx = Math.min(Math.max(px + TILE / 2 - w / 2, BOARD_X), BOARD_X + COLS * TILE - w);
  const by = py - 30 < BOARD_Y ? py + TILE + 6 : py - 30;
  ctx.fillStyle = 'rgba(10, 8, 5, 0.92)';
  roundRect(ctx, bx, by, w, 24, 6);
  ctx.fill();
  ctx.strokeStyle = '#e8a33d';
  ctx.lineWidth = 1;
  roundRect(ctx, bx, by, w, 24, 6);
  ctx.stroke();
  text(ctx, label, bx + w / 2, by + 17, 13, '#ffd76a', 'center', '700');
  if (prev.reasons.length > 0) {
    text(ctx, prev.reasons.join(' · '), bx + w / 2, by + 40, 10, '#d8c9a8', 'center');
  }
}

// ---- command panel ----

function drawPanel(ctx, battle) {
  const x = PANEL_X;
  const w = PANEL_W;
  ctx.fillStyle = '#1d1712';
  roundRect(ctx, x, 24, w, VIEW_H - 48, 12);
  ctx.fill();
  ctx.strokeStyle = '#3d3222';
  ctx.lineWidth = 1;
  roundRect(ctx, x, 24, w, VIEW_H - 48, 12);
  ctx.stroke();

  let y = 56;
  text(ctx, 'EMBER WARDENS', x + 20, y, 22, '#ffd76a', 'left', '800');
  y += 26;
  text(ctx, 'Turn-based tactics · defend the Last Hearth', x + 20, y, 13, '#b8a888', 'left');
  y += 30;

  // Round + phase line.
  const phaseText = battle.phase === PHASE_PLAYER ? 'Your turn — command the wardens'
    : battle.phase === PHASE_ENEMY ? 'The horde is moving…'
    : battle.phase === PHASE_WON ? 'Victory!'
    : battle.phase === PHASE_LOST ? 'The Hearth is lost…'
    : 'Ready when you are';
  text(ctx, `Round ${battle.round}  ·  ${phaseText}`, x + 20, y, 14, '#e8dcc0', 'left', '600');
  y += 12;
  const aliveW = living(battle, 'warden').length;
  const aliveH = living(battle, 'horde').length;
  ctx.fillStyle = '#57c785';
  ctx.fillRect(x + 20, y, 120 * (aliveW / 4), 8);
  ctx.fillStyle = '#e2574c';
  ctx.fillRect(x + 20, y + 12, 120 * (aliveH / 6), 8);
  text(ctx, `Wardens ${aliveW}/4`, x + 150, y + 8, 12, '#cfe8d8');
  text(ctx, `Horde ${aliveH}/6`, x + 150, y + 20, 12, '#f2c9c4');
  y += 44;

  // Turn order.
  text(ctx, 'TURN ORDER', x + 20, y, 12, '#8d7f66', 'left', '700');
  y += 20;
  for (let i = 0; i < battle.order.length; i += 1) {
    const unit = battle.order[i];
    if (!unit.alive) continue;
    const isCurrent = currentUnit(battle) === unit && battle.phase !== PHASE_TITLE;
    const rowY = y + i * 24;
    if (isCurrent) {
      ctx.fillStyle = 'rgba(255, 215, 106, 0.14)';
      roundRect(ctx, x + 12, rowY - 15, w - 24, 21, 5);
      ctx.fill();
    }
    ctx.fillStyle = unit.colour;
    ctx.beginPath();
    ctx.arc(x + 26, rowY - 5, 6, 0, Math.PI * 2);
    ctx.fill();
    const state = unit.side === 'warden'
      ? (unit.moved && unit.acted ? 'done' : unit.moved ? 'moved' : unit.acted ? 'acted' : 'ready')
      : 'horde';
    text(ctx, `${i + 1}. ${unit.name}${unit.title ? ` — ${unit.title}` : ''}`, x + 40, rowY, 13, isCurrent ? '#ffd76a' : '#e8dcc0', 'left', isCurrent ? '700' : '400');
    text(ctx, `${unit.hp}/${unit.maxHp} · ${state}`, x + w - 20, rowY, 12, '#8d7f66', 'right');
  }
  y += battle.order.length * 24 + 14;

  // Selected unit card.
  const sel = battle.selected;
  if (sel) {
    text(ctx, 'SELECTED', x + 20, y, 12, '#8d7f66', 'left', '700');
    y += 20;
    ctx.fillStyle = 'rgba(255, 215, 106, 0.08)';
    roundRect(ctx, x + 12, y - 16, w - 24, 74, 8);
    ctx.fill();
    text(ctx, `${sel.name} — ${sel.title}`, x + 24, y + 4, 15, sel.colour, 'left', '700');
    text(ctx, `HP ${sel.hp}/${sel.maxHp}${sel.shield > 0 ? ` · shield ${sel.shield}` : ''} · move ${sel.move} · range ${sel.range} · dmg ${sel.damage}`, x + 24, y + 24, 12, '#e8dcc0');
    const ab = sel.ability;
    const abState = !ab ? '' : ab.used ? ' (used)' : sel.acted ? ' (needs an action)' : ' — press Q';
    text(ctx, ab ? `Ability: ${ab.name}${abState}` : 'No ability', x + 24, y + 44, 12, '#b8a888');
    if (ab && !ab.used) text(ctx, ab.text, x + 24, y + 60, 11, '#8d7f66');
    y += 92;
  } else if (battle.phase === PHASE_PLAYER) {
    text(ctx, 'Click a warden on the grid to command them.', x + 20, y, 13, '#b8a888');
    y += 30;
  }

  // Battle log.
  text(ctx, 'BATTLE LOG', x + 20, y, 12, '#8d7f66', 'left', '700');
  y += 20;
  const lines = battle.log.slice(-7);
  for (const line of lines) {
    text(ctx, trimLine(ctx, line, w - 40, 12), x + 20, y, 12, '#cbbd9c');
    y += 17;
  }

  // End Turn button + help, pinned near the bottom (inside the panel).
  const btnY = VIEW_H - 116;
  ctx.fillStyle = battle.phase === PHASE_PLAYER ? '#e8a33d' : '#4a4034';
  roundRect(ctx, x + 20, btnY, 180, 40, 8);
  ctx.fill();
  text(ctx, 'End Turn  (E)', x + 110, btnY + 26, 15, '#1d1408', 'center', '700');
  text(ctx, 'Click: select / move / attack · Tab: next warden', x + 20, btnY + 62, 11, '#8d7f66');
  text(ctx, 'Arrows: move cursor · Enter: select · Q: ability · R: restart', x + 20, btnY + 78, 11, '#8d7f66');
}

/** Trim one log line to the panel width with an ellipsis (one line high each). */
function trimLine(ctx, str, maxWidth, size) {
  ctx.font = `${size}px ${FONT}`;
  if (ctx.measureText(str).width <= maxWidth) return str;
  let line = str;
  while (line.length > 0 && ctx.measureText(`${line}…`).width > maxWidth) {
    line = line.slice(0, -1);
  }
  return `${line}…`;
}

// ---- overlays ----

function drawOverlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(8, 6, 4, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 640;
  const h = 150 + lines.length * 26;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = '#1d1712';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
  text(ctx, title, VIEW_W / 2, y + 56, 34, accent, 'center', '800');
  lines.forEach((line, i) => {
    text(ctx, line, VIEW_W / 2, y + 96 + i * 26, 15, '#e8dcc0', 'center');
  });
}

// ---- main draw ----

export function draw(ctx, battle) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#14100c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawTerrain(ctx, battle);
  drawRanges(ctx, battle);
  // Cursor tile.
  if (battle.phase === PHASE_PLAYER) {
    const { px, py } = tileRect(battle.cursor.x, battle.cursor.y);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
  }
  for (const unit of allUnits(battle)) {
    if (unit.alive) drawUnit(ctx, unit, battle);
  }
  drawPreview(ctx, battle);
  drawPanel(ctx, battle);

  if (battle.phase === PHASE_TITLE) {
    drawOverlay(ctx, 'EMBER WARDENS', [
      'The Ashen Horde marches on the Last Hearth.',
      'Four wardens stand between the embers and the dark.',
      'Click a warden, then a blue tile to move, a red tile to strike.',
      'Bramble hides you. Ember vents burn. Press Enter or click Begin to play.',
    ], '#ffd76a');
    // Begin button.
    const bx = VIEW_W / 2 - 90;
    const by = VIEW_H / 2 + 130;
    ctx.fillStyle = '#e8a33d';
    roundRect(ctx, bx, by, 180, 44, 8);
    ctx.fill();
    text(ctx, 'Begin  (Enter)', VIEW_W / 2, by + 29, 16, '#1d1408', 'center', '700');
  } else if (battle.phase === PHASE_WON) {
    const accuracy = battle.shotsFired === 0 ? 100 : Math.round((battle.shotsHit / battle.shotsFired) * 100);
    drawOverlay(ctx, 'VICTORY', [
      `The horde is broken in ${battle.round} round${battle.round === 1 ? '' : 's'}.`,
      `${battle.kills} foes felled · ${accuracy}% of shots hit their mark.`,
      'The Last Hearth burns on. Press R to play again.',
    ], '#57c785');
  } else if (battle.phase === PHASE_LOST) {
    drawOverlay(ctx, 'THE HEARTH IS LOST', [
      `The wardens fell in round ${battle.round}.`,
      'The embers gutter out — but a new watch can be kept.',
      'Press R to try again.',
    ], '#e2574c');
  }
}
