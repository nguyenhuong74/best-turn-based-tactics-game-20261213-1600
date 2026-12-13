// Ember Wardens — the minds of the board: the Ashen Horde's AI and a simple
// player autopilot used to stage screenshots and to play-test in Node.
// Both only call the public rules (map.js / combat.js), never private state.

import { canAttack, resolveAttack, useBulwark, useMend, useRoot, useVolley } from './combat.js';
import { manhattan, reachableTiles } from './map.js';

/** Tiles occupied by living units other than `self`, as "x,y" keys. */
function occupied(units, self) {
  const set = new Set();
  for (const u of units) {
    if (u.alive && u !== self) set.add(`${u.x},${u.y}`);
  }
  return set;
}

/**
 * The best tile for `unit` to move to: the reachable tile that puts it closest
 * to its nearest foe (and in attack range when possible), without standing on
 * an ember vent when a safer tile is just as good.
 */
export function bestMoveTile(unit, foes, allUnits) {
  if (unit.rooted) return null;
  const blocked = occupied(allUnits, unit);
  const reach = reachableTiles(unit.x, unit.y, unit.move, blocked);
  let best = null;
  let bestScore = Infinity;
  for (const [key, cost] of reach) {
    const [x, y] = key.split(',').map(Number);
    let nearest = Infinity;
    let inRange = false;
    for (const foe of foes) {
      if (!foe.alive) continue;
      const d = manhattan(x, y, foe.x, foe.y);
      if (d < nearest) nearest = d;
      if (d <= unit.range) inRange = true;
    }
    // Prefer: in range, then close, then cheap, then not on a vent.
    let score = nearest * 10 + cost;
    if (inRange) score -= 100;
    if (key === '4,3' || key === '5,4') score += 5; // the two ember vents
    if (score < bestScore) {
      bestScore = score;
      best = { x, y, cost };
    }
  }
  return best;
}

/** The foe this unit would rather hit: the weakest one it can reach. */
export function pickTarget(unit, foes) {
  let best = null;
  for (const foe of foes) {
    if (!canAttack(unit, foe)) continue;
    if (best === null || foe.hp < best.hp) best = foe;
  }
  return best;
}

/**
 * Take one horde unit's turn: move toward the nearest warden, then attack the
 * weakest warden in range. Returns the log lines it produced.
 */
export function takeEnemyTurn(unit, wardens, allUnits, rng, log) {
  const lines = [];
  if (!unit.alive) return lines;
  const foes = wardens.filter((w) => w.alive);
  if (foes.length === 0) return lines;
  if (unit.rooted) {
    lines.push(`${unit.name} is snared by thorns and cannot move.`);
  } else if (!pickTarget(unit, foes)) {
    // Only move when no foe is already in range from where it stands.
    const tile = bestMoveTile(unit, foes, allUnits);
    if (tile && (tile.x !== unit.x || tile.y !== unit.y)) {
      const before = Math.min(...foes.map((f) => manhattan(unit.x, unit.y, f.x, f.y)));
      const after = Math.min(...foes.map((f) => manhattan(tile.x, tile.y, f.x, f.y)));
      if (after < before || foes.some((f) => manhattan(tile.x, tile.y, f.x, f.y) <= unit.range)) {
        unit.x = tile.x;
        unit.y = tile.y;
        unit.moved = true;
      }
    }
  }
  const target = pickTarget(unit, foes);
  if (target) {
    const result = resolveAttack(unit, target, rng);
    lines.push(result.text);
  }
  return lines;
}

/**
 * Take one warden's turn for the autopilot: move into range of the weakest
 * foe, attack it; Bram raises Bulwark when hurt, Moth mends when an ally is
 * wounded. `stats` is the battle: kills and shot accuracy are counted there.
 * Returns the log lines it produced.
 */
export function takePlayerTurn(unit, foes, allies, rng, stats = null) {
  const lines = [];
  if (!unit.alive) return lines;
  const living = foes.filter((f) => f.alive);
  if (living.length === 0) return lines;
  // Moth mends before she moves when an ally is badly hurt and in reach.
  if (unit.ability && unit.ability.id === 'mend' && !unit.ability.used) {
    const wounded = allies.some((a) => a.alive && a !== unit && a.hp <= a.maxHp / 2
      && manhattan(unit.x, unit.y, a.x, a.y) <= unit.range);
    if (wounded) {
      const result = useMend(unit, allies);
      lines.push(result.text);
      return lines;
    }
  }
  // Bram raises his Bulwark when he is badly hurt and still has his action.
  if (unit.ability && unit.ability.id === 'bulwark' && !unit.ability.used
    && unit.hp <= unit.maxHp / 2 && unit.shield === 0) {
    const result = useBulwark(unit);
    lines.push(result.text);
    return lines;
  }
  // Pip volleys when two or more foes stand in range.
  if (unit.ability && unit.ability.id === 'volley' && !unit.ability.used) {
    const inRange = living.filter((f) => canAttack(unit, f));
    if (inRange.length >= 2) {
      const result = useVolley(unit, living, rng);
      if (stats) {
        for (const h of result.hits) if (h.killed) stats.kills += 1;
      }
      lines.push(result.text);
      return lines;
    }
  }
  // Fen roots the Brute (or the strongest foe in range) before attacking.
  if (unit.ability && unit.ability.id === 'root' && !unit.ability.used) {
    let prey = null;
    for (const foe of living) {
      if (!canAttack(unit, foe)) continue;
      if (prey === null || foe.hp > prey.hp) prey = foe;
    }
    if (prey && prey.kind === 'brute') {
      const result = useRoot(unit, prey);
      lines.push(result.text);
      return lines;
    }
  }
  // If a foe is already in range from here, strike from where we stand
  // instead of walking up to it — ranged wardens should keep their distance.
  let target = pickTarget(unit, living);
  if (!target) {
    const tile = bestMoveTile(unit, living, allies.concat(foes));
    if (tile && (tile.x !== unit.x || tile.y !== unit.y)) {
      unit.x = tile.x;
      unit.y = tile.y;
      unit.moved = true;
    }
    target = pickTarget(unit, living);
  }
  if (target) {
    const result = resolveAttack(unit, target, rng);
    if (stats) {
      stats.shotsFired += 1;
      if (result.hit) stats.shotsHit += 1;
      if (result.killed) stats.kills += 1;
    }
    lines.push(result.text);
  } else {
    lines.push(`${unit.name} holds position — no foe in reach.`);
  }
  return lines;
}
