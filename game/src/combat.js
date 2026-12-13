// Ember Wardens — combat: hit chances, damage previews, attacks and abilities.
// A tiny seeded RNG (mulberry32) keeps screenshot runs deterministic; live
// play seeds it from the clock. Every roll goes through `rng()` so a whole
// battle can be replayed from one seed.

import {
  BASE_HIT, BURN_DAMAGE, BULWARK_SHIELD, COVER_HIT_PENALTY,
  LONG_SHOT_PENALTY, MEND_AMOUNT, VOLLEY_DAMAGE,
} from './config.js';
import { hasLineOfSight, manhattan, terrainInfo } from './map.js';
import { heal, hurt } from './units.js';

/** A seeded random function: mulberry32. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Can `attacker` shoot at `target` from where it stands? Range + line of sight. */
export function canAttack(attacker, target) {
  if (!attacker.alive || !target.alive) return false;
  if (attacker.side === target.side) return false;
  const dist = manhattan(attacker.x, attacker.y, target.x, target.y);
  if (dist === 0 || dist > attacker.range) return false;
  return hasLineOfSight(attacker.x, attacker.y, target.x, target.y);
}

/**
 * The hit chance for `attacker` against `target`, with the reasons why it is
 * what it is. Returns { chance, reasons: string[] }.
 */
export function hitChance(attacker, target) {
  let chance = BASE_HIT;
  const reasons = [];
  const dist = manhattan(attacker.x, attacker.y, target.x, target.y);
  if (terrainInfo(target.x, target.y).cover) {
    chance -= COVER_HIT_PENALTY;
    reasons.push(`target in bramble cover (−${COVER_HIT_PENALTY}%)`);
  }
  if (attacker.range > 1 && dist === attacker.range) {
    chance -= LONG_SHOT_PENALTY;
    reasons.push(`long shot at max range (−${LONG_SHOT_PENALTY}%)`);
  }
  return { chance: Math.max(5, Math.min(95, chance)), reasons };
}

/**
 * Resolve one attack. Rolls the hit chance, applies damage, and returns a
 * result object the log and the renderer can describe.
 */
export function resolveAttack(attacker, target, rng) {
  const { chance, reasons } = hitChance(attacker, target);
  const roll = Math.floor(rng() * 100) + 1;
  attacker.acted = true;
  if (roll > chance) {
    return {
      hit: false, damage: 0, chance, roll,
      text: `${attacker.name} shoots at ${target.name}… MISS (${roll} vs ${chance}%) — ${reasons.join('; ') || 'a clean shot, badly timed'}.`,
    };
  }
  const lost = hurt(target, attacker.damage);
  const killed = !target.alive;
  return {
    hit: true, damage: attacker.damage, hpLost: lost, chance, roll, killed,
    text: `${attacker.name} hits ${target.name} for ${attacker.damage} damage (${roll} vs ${chance}%)${killed ? ' — ' + target.name + ' falls!' : ''}.`,
  };
}

/** The damage preview shown when hovering a target: "75% · 6 dmg". */
export function damagePreview(attacker, target) {
  const { chance, reasons } = hitChance(attacker, target);
  return { chance, damage: attacker.damage, reasons };
}

// ---- Abilities (one per warden, once per round) ----

/** Bulwark: Bram raises a shield that soaks damage. */
export function useBulwark(unit) {
  unit.shield += BULWARK_SHIELD;
  unit.acted = true;
  if (unit.ability) unit.ability.used = true;
  return { text: `${unit.name} raises a Bulwark shield of ${BULWARK_SHIELD}.` };
}

/**
 * Ember Volley: Pip hits every enemy in range for VOLLEY_DAMAGE (no hit roll).
 * Returns the per-target results.
 */
export function useVolley(unit, enemies, rng) {
  const hits = [];
  for (const foe of enemies) {
    if (!foe.alive) continue;
    if (!canAttack(unit, foe)) continue;
    const lost = hurt(foe, VOLLEY_DAMAGE);
    hits.push({ target: foe, damage: VOLLEY_DAMAGE, hpLost: lost, killed: !foe.alive });
  }
  unit.acted = true;
  if (unit.ability) unit.ability.used = true;
  const names = hits.map((h) => `${h.target.name} ${h.damage}`).join(', ');
  return {
    hits,
    text: hits.length > 0
      ? `${unit.name}'s Ember Volley scorches ${names}.`
      : `${unit.name}'s Ember Volley finds no target in range.`,
  };
}

/** Mend: Moth heals the weakest wounded ally within her range. */
export function useMend(unit, allies) {
  let patient = null;
  for (const ally of allies) {
    if (!ally.alive || ally === unit || ally.hp >= ally.maxHp) continue;
    if (manhattan(unit.x, unit.y, ally.x, ally.y) > unit.range) continue;
    if (patient === null || ally.hp < patient.hp) patient = ally;
  }
  unit.acted = true;
  if (unit.ability) unit.ability.used = true;
  if (patient === null) {
    return { healed: null, text: `${unit.name} looks for a wounded ally — none in reach.` };
  }
  const restored = heal(patient, MEND_AMOUNT);
  return { healed: patient, restored, text: `${unit.name} mends ${patient.name} for ${restored} health.` };
}

/** Root Snare: Fen stops one foe in range from moving next turn. */
export function useRoot(unit, target) {
  target.rooted = true;
  unit.acted = true;
  if (unit.ability) unit.ability.used = true;
  return { text: `${unit.name} snares ${target.name} in thorns — it cannot move next turn.` };
}

/** Ember-vent burn at the end of a unit's turn, if it stands on a vent. */
export function applyVentBurn(unit) {
  if (!unit.alive) return null;
  if (terrainInfo(unit.x, unit.y).burn > 0) {
    const lost = hurt(unit, BURN_DAMAGE);
    return { hpLost: lost, killed: !unit.alive, text: `Ember vent scorches ${unit.name} for ${BURN_DAMAGE} burn damage${!unit.alive ? ' — ' + unit.name + ' falls!' : ''}.` };
  }
  return null;
}
