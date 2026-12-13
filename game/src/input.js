// Ember Wardens — input: mouse clicks and keyboard, translated into battle
// verbs. Nothing here touches game rules; state.js decides what is legal.

import { BOARD_X, BOARD_Y, COLS, PANEL_X, ROWS, TILE, VIEW_H } from './config.js';
import { canAttack } from './combat.js';
import { reachableTiles } from './map.js';
import {
  PHASE_ENEMY, PHASE_LOST, PHASE_PLAYER, PHASE_TITLE, PHASE_WON,
  allUnits, attackWith, beginBattle, checkEnd, endPlayerTurn, living,
  moveSelected, newBattle, useAbility,
} from './state.js';

/** Which board tile is under a canvas pixel? Null when off the board. */
export function tileFromPixel(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

/** The living unit standing on a tile, or null. */
function unitAt(battle, x, y) {
  return allUnits(battle).find((u) => u.alive && u.x === x && u.y === y) ?? null;
}

/** Is the pixel inside the End Turn button? (Must match render.js's btnY.) */
function onEndTurnButton(px, py) {
  const btnY = VIEW_H - 116;
  return px >= PANEL_X + 20 && px <= PANEL_X + 200 && py >= btnY && py <= btnY + 40;
}

/** Is the pixel inside the Begin button on the title screen? */
function onBeginButton(px, py) {
  const bx = 1280 / 2 - 90;
  const by = 800 / 2 + 130;
  return px >= bx && px <= bx + 180 && py >= by && py <= by + 44;
}

/**
 * Handle a click at canvas pixel (px, py). Returns a fresh battle when the
 * player restarts, otherwise the same battle (mutated in place).
 */
export function handleClick(battle, px, py) {
  if (battle.phase === PHASE_TITLE) {
    if (onBeginButton(px, py)) beginBattle(battle);
    return battle;
  }
  if (battle.phase === PHASE_WON || battle.phase === PHASE_LOST) return battle;
  if (battle.phase === PHASE_ENEMY) return battle;
  if (onEndTurnButton(px, py)) {
    endPlayerTurn(battle);
    return battle;
  }
  const tile = tileFromPixel(px, py);
  if (!tile) return battle;
  battle.cursor = tile;
  const clicked = unitAt(battle, tile.x, tile.y);
  const sel = battle.selected;

  // Clicking a foe while a warden is selected: attack if in range.
  if (clicked && clicked.side === 'horde' && sel && sel.alive && !sel.acted) {
    if (canAttack(sel, clicked)) {
      attackWith(battle, clicked);
      return battle;
    }
    battle.log.push(`${sel.name} cannot reach ${clicked.name} from there.`);
    return battle;
  }
  // Clicking a warden: select it (only one that still has something to do).
  if (clicked && clicked.side === 'warden') {
    battle.selected = clicked;
    return battle;
  }
  // Clicking an empty tile: move the selected warden there if it can reach.
  if (sel && sel.alive && !sel.moved) {
    const blocked = new Set(allUnits(battle).filter((u) => u.alive && u !== sel).map((u) => `${u.x},${u.y}`));
    const reach = reachableTiles(sel.x, sel.y, sel.move, blocked);
    if (reach.has(`${tile.x},${tile.y}`)) {
      moveSelected(battle, tile.x, tile.y);
      return battle;
    }
    battle.log.push(`${sel.name} cannot move there.`);
    return battle;
  }
  if (sel && sel.moved) battle.log.push(`${sel.name} has already moved this round.`);
  return battle;
}

/** Track the mouse for hover previews (damage preview over a foe in range). */
export function handleHover(battle, px, py) {
  const tile = tileFromPixel(px, py);
  battle.hover = tile;
  battle.hoverTarget = null;
  if (!tile || battle.phase !== PHASE_PLAYER) return;
  const target = unitAt(battle, tile.x, tile.y);
  if (target && target.side === 'horde' && battle.selected && !battle.selected.acted
    && canAttack(battle.selected, target)) {
    battle.hoverTarget = target;
  }
}

/**
 * Handle a key press. Returns a fresh battle on restart, else the same one.
 * Keys: arrows/WASD move the cursor, Enter selects / confirms, Q ability,
 * E end turn, Tab next warden, Esc deselect, R restart.
 */
export function handleKey(battle, key) {
  if (key === 'r' || key === 'R') {
    if (battle.phase !== PHASE_TITLE) return newBattle(battle.seed + 1);
    return battle;
  }
  if (battle.phase === PHASE_TITLE) {
    if (key === 'Enter' || key === ' ') beginBattle(battle);
    return battle;
  }
  if (battle.phase !== PHASE_PLAYER) return battle;

  const cur = battle.cursor;
  if (key === 'ArrowUp' || key === 'w') cur.y = Math.max(0, cur.y - 1);
  else if (key === 'ArrowDown' || key === 's') cur.y = Math.min(ROWS - 1, cur.y + 1);
  else if (key === 'ArrowLeft' || key === 'a') cur.x = Math.max(0, cur.x - 1);
  else if (key === 'ArrowRight' || key === 'd') cur.x = Math.min(COLS - 1, cur.x + 1);
  else if (key === 'Escape') battle.selected = null;
  else if (key === 'e' || key === 'E') endPlayerTurn(battle);
  else if (key === 'Tab') {
    const ready = living(battle, 'warden').filter((u) => !u.moved || !u.acted);
    if (ready.length > 0) {
      const idx = ready.indexOf(battle.selected);
      const next = ready[(idx + 1) % ready.length];
      battle.selected = next;
      battle.cursor = { x: next.x, y: next.y };
    }
  } else if (key === 'q' || key === 'Q') {
    if (battle.selected) {
      const target = battle.selected.ability?.id === 'root' ? unitAt(battle, cur.x, cur.y) : null;
      const result = useAbility(battle, target);
      if (!result && battle.selected.ability?.id === 'root') {
        battle.log.push('Root Snare needs a foe in range — move the cursor onto one first.');
      }
    }
  } else if (key === 'Enter' || key === ' ') {
    // Enter on a tile is the same as clicking it.
    const rect = { x: BOARD_X + cur.x * TILE + TILE / 2, y: BOARD_Y + cur.y * TILE + TILE / 2 };
    handleClick(battle, rect.x, rect.y);
  }
  return battle;
}
