// Ember Wardens — the battle: one whole game of it, from the first round to
// the last hearth ember. Owns the units, the turn order, the log and the
// win/lose checks; render.js only reads it, input.js only calls its verbs.

import { HORDE, HORDE_STARTS, WARDEN_STARTS, WARDENS } from './config.js';
import {
  applyVentBurn, canAttack, makeRng, resolveAttack,
  useBulwark, useMend, useRoot, useVolley,
} from './combat.js';
import { reachableTiles } from './map.js';
import { makeUnit, resetRoundFlags } from './units.js';
import { takeEnemyTurn, takePlayerTurn } from './ai.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAYER = 'player';
export const PHASE_ENEMY = 'enemy';
export const PHASE_WON = 'won';
export const PHASE_LOST = 'lost';

/** A fresh battle. `seed` drives every combat roll (default: the clock). */
export function newBattle(seed = (Date.now() % 2147483647) + 1) {
  const rng = makeRng(seed);
  const wardens = WARDENS.map((def, i) => makeUnit(def, 'warden', WARDEN_STARTS[i].x, WARDEN_STARTS[i].y));
  const horde = HORDE.map((def, i) => makeUnit(def, 'horde', HORDE_STARTS[i].x, HORDE_STARTS[i].y));
  const battle = {
    rng,
    seed,
    wardens,
    horde,
    round: 1,
    phase: PHASE_TITLE,
    selected: null,   // the warden the player is commanding right now
    hover: null,      // tile under the mouse {x, y} or null
    hoverTarget: null, // enemy under the mouse when one is in attack range
    cursor: { x: 4, y: 7 },
    log: [
      'The Ashen Horde marches on the Last Hearth.',
      'Four wardens stand between the embers and the dark.',
      'Click a warden to command them — blue tiles are moves, red is attack range.',
    ],
    // The turn order for this round: highest initiative first, wardens before
    // horde on a tie. Rebuilt every round.
    order: [],
    orderIndex: 0,
    enemyQueue: [],
    kills: 0,
    shotsFired: 0,
    shotsHit: 0,
  };
  rebuildOrder(battle);
  return battle;
}

export function allUnits(battle) {
  return [...battle.wardens, ...battle.horde];
}

export function living(battle, side) {
  return (side === 'warden' ? battle.wardens : battle.horde).filter((u) => u.alive);
}

/** Rebuild the round's turn order: initiative, wardens first on a tie. */
export function rebuildOrder(battle) {
  const alive = allUnits(battle).filter((u) => u.alive);
  alive.sort((a, b) => {
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    return a.side === 'warden' ? -1 : 1;
  });
  battle.order = alive;
  battle.orderIndex = 0;
}

/** The unit whose turn it is right now, or null between phases. */
export function currentUnit(battle) {
  return battle.order[battle.orderIndex] ?? null;
}

/** Start the battle (from the title screen). */
export function beginBattle(battle) {
  battle.phase = PHASE_PLAYER;
  battle.log.push(`Round 1 — the wardens move first.`);
}

/** Has the battle ended? Sets the phase and logs it. */
export function checkEnd(battle) {
  if (battle.phase === PHASE_WON || battle.phase === PHASE_LOST) return battle.phase;
  if (living(battle, 'horde').length === 0) {
    battle.phase = PHASE_WON;
    battle.log.push('The last Ashling crumbles. The Hearth burns on — victory!');
    return PHASE_WON;
  }
  if (living(battle, 'warden').length === 0) {
    battle.phase = PHASE_LOST;
    battle.log.push('The wardens have fallen. The Hearth gutters out…');
    return PHASE_LOST;
  }
  return null;
}

/** Move the selected warden to a reachable tile. Returns true on success. */
export function moveSelected(battle, x, y) {
  const unit = battle.selected;
  if (!unit || !unit.alive || battle.phase !== PHASE_PLAYER) return false;
  if (unit.moved) return false;
  const blocked = new Set(allUnits(battle).filter((u) => u.alive && u !== unit).map((u) => `${u.x},${u.y}`));
  const reach = reachableTiles(unit.x, unit.y, unit.move, blocked);
  if (!reach.has(`${x},${y}`)) return false;
  unit.x = x;
  unit.y = y;
  unit.moved = true;
  const burn = applyVentBurn(unit);
  if (burn) battle.log.push(burn.text);
  checkEnd(battle);
  return true;
}

/** The selected warden attacks a foe. Returns the combat result or null. */
export function attackWith(battle, target) {
  const unit = battle.selected;
  if (!unit || !unit.alive || battle.phase !== PHASE_PLAYER) return null;
  if (unit.acted) return null;
  if (!canAttack(unit, target)) return null;
  const result = resolveAttack(unit, target, battle.rng);
  battle.shotsFired += 1;
  if (result.hit) battle.shotsHit += 1;
  if (result.killed) battle.kills += 1;
  battle.log.push(result.text);
  battle.selected = unit.alive ? unit : null;
  checkEnd(battle);
  return result;
}

/** Use the selected warden's ability (target optional). Returns a log line. */
export function useAbility(battle, target = null) {
  const unit = battle.selected;
  if (!unit || !unit.alive || battle.phase !== PHASE_PLAYER) return null;
  if (!unit.ability || unit.ability.used || unit.acted) return null;
  let result = null;
  if (unit.ability.id === 'bulwark') result = useBulwark(unit);
  else if (unit.ability.id === 'volley') result = useVolley(unit, living(battle, 'horde'), battle.rng);
  else if (unit.ability.id === 'mend') result = useMend(unit, living(battle, 'warden'));
  else if (unit.ability.id === 'root') {
    if (!target || target.side !== 'horde' || !canAttack(unit, target)) return null;
    result = useRoot(unit, target);
  }
  if (result) {
    if (result.hits) {
      for (const h of result.hits) if (h.killed) battle.kills += 1;
    }
    battle.log.push(result.text);
    checkEnd(battle);
  }
  return result;
}

/** End the player's round: the horde takes its turns, then a new round. */
export function endPlayerTurn(battle) {
  if (battle.phase !== PHASE_PLAYER) return;
  battle.phase = PHASE_ENEMY;
  battle.selected = null;
  battle.log.push(`— Round ${battle.round}: the horde stirs —`);
  // The horde acts one unit at a time, lowest initiative last in the order.
  const queue = living(battle, 'horde').slice().sort((a, b) => b.initiative - a.initiative);
  for (const foe of queue) {
    if (!foe.alive) continue;
    const lines = takeEnemyTurn(foe, living(battle, 'warden'), allUnits(battle), battle.rng, battle.log);
    for (const line of lines) battle.log.push(line);
    const burn = applyVentBurn(foe);
    if (burn) battle.log.push(burn.text);
    if (checkEnd(battle)) return;
  }
  // New round.
  battle.round += 1;
  for (const u of allUnits(battle)) resetRoundFlags(u);
  rebuildOrder(battle);
  battle.phase = PHASE_PLAYER;
  battle.log.push(`— Round ${battle.round} — the wardens move.`);
  checkEnd(battle);
}

/** Run a whole autopilot round (player phase only) for screenshots/tests. */
export function autopilotPlayerRound(battle) {
  for (const unit of living(battle, 'warden')) {
    if (checkEnd(battle)) return;
    const lines = takePlayerTurn(unit, living(battle, 'horde'), living(battle, 'warden'), battle.rng, battle);
    for (const line of lines) battle.log.push(line);
    const burn = applyVentBurn(unit);
    if (burn) battle.log.push(burn.text);
    if (checkEnd(battle)) return;
  }
}

/** Run one full autopilot round: player phase, then the horde. */
export function autopilotRound(battle) {
  if (battle.phase === PHASE_TITLE) beginBattle(battle);
  autopilotPlayerRound(battle);
  if (battle.phase === PHASE_WON || battle.phase === PHASE_LOST) return;
  endPlayerTurn(battle);
}
