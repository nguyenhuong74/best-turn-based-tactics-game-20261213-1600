// Ember Wardens — screenshot scenes behind ?shot=start|select|battle|victory.
// Each scene plays the real rules forward from a fresh battle with a fixed
// seed, steered by the same autopilot that play-tests the game, so every
// frame is what a short real game looks like and the same seed always gives
// the same frame.

import { canAttack } from './combat.js';
import {
  PHASE_LOST, PHASE_WON, autopilotRound, beginBattle, living,
  moveSelected, newBattle,
} from './state.js';

const VICTORY_MAX_ROUNDS = 40;

/**
 * Pose the battle for a ranges shot: pick a warden that can hit a foe from
 * where it stands, select it, and hover that foe so the damage preview shows.
 * Falls back to selecting the first living warden (its move range still shows).
 */
function poseForRanges(battle) {
  const wardens = living(battle, 'warden');
  for (const warden of wardens) {
    for (const foe of living(battle, 'horde')) {
      if (canAttack(warden, foe)) {
        battle.selected = warden;
        battle.hoverTarget = foe;
        battle.hover = { x: foe.x, y: foe.y };
        battle.cursor = { x: foe.x, y: foe.y };
        return;
      }
    }
  }
  if (wardens.length > 0) {
    battle.selected = wardens[0];
    battle.cursor = { x: wardens[0].x, y: wardens[0].y };
  }
}

/**
 * Set `battle` to the named scene (start, select, battle or victory; any
 * other name is start) and return it.
 */
export function stageShot(name, seed) {
  const battle = newBattle(seed);
  if (name !== 'select' && name !== 'battle' && name !== 'victory') {
    return battle; // start: the title screen over the fresh board.
  }
  beginBattle(battle);
  if (name === 'select') {
    // Pip steps up toward the Brute and takes aim: move range behind her,
    // attack range around her, and a damage preview over the Brute.
    const pip = battle.wardens.find((u) => u.id === 'pip');
    battle.selected = pip;
    moveSelected(battle, 3, 4);
    const brute = battle.horde.find((u) => u.id === 'brute');
    battle.hoverTarget = brute;
    battle.hover = { x: brute.x, y: brute.y };
    battle.cursor = { x: brute.x, y: brute.y };
    return battle;
  }
  if (name === 'battle') {
    // Three full rounds in: the lines have met, the turn order is mid-list.
    for (let i = 0; i < 3; i += 1) {
      autopilotRound(battle);
      if (battle.phase === PHASE_WON || battle.phase === PHASE_LOST) break;
    }
    if (battle.phase !== PHASE_WON && battle.phase !== PHASE_LOST) poseForRanges(battle);
    return battle;
  }
  // victory: play the whole battle out with the autopilot.
  for (let i = 0; i < VICTORY_MAX_ROUNDS; i += 1) {
    autopilotRound(battle);
    if (battle.phase === PHASE_WON || battle.phase === PHASE_LOST) break;
  }
  return battle;
}
