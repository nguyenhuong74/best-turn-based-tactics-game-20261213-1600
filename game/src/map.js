// Ember Wardens — the map: terrain lookups and line-of-sight helpers.
import { COLS, MAP, ROWS, TERRAIN } from './config.js';

/** The terrain character at (x, y), or '#' outside the board. */
export function terrainAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';
  return MAP[y][x];
}

/** The terrain record at (x, y). */
export function terrainInfo(x, y) {
  return TERRAIN[terrainAt(x, y)];
}

/** True when a unit may stand on (x, y): inside the board and not rock. */
export function walkable(x, y) {
  return terrainInfo(x, y).moveCost !== Infinity;
}

/** Manhattan distance between two tiles. */
export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * True when a straight line between two tiles is not blocked by rock.
 * Only straight (same row / column) lines are checked: diagonal sight is
 * blocked when either of the two corner tiles it clips is rock.
 */
export function hasLineOfSight(ax, ay, bx, by) {
  if (ax === bx) {
    const step = ay < by ? 1 : -1;
    for (let y = ay + step; y !== by; y += step) {
      if (terrainAt(ax, y) === '#') return false;
    }
    return true;
  }
  if (ay === by) {
    const step = ax < bx ? 1 : -1;
    for (let x = ax + step; x !== bx; x += step) {
      if (terrainAt(x, ay) === '#') return false;
    }
    return true;
  }
  // Diagonal: blocked if either corner tile is rock.
  return terrainAt(bx, ay) !== '#' && terrainAt(ax, by) !== '#';
}

/**
 * All tiles a unit can reach from (x, y) with `movePoints` of movement,
 * as a map "x,y" -> cost spent. Bramble costs 2, open ground 1.
 * `blocked` is a Set of "x,y" tiles occupied by other units.
 */
export function reachableTiles(x, y, movePoints, blocked) {
  const costs = new Map();
  const queue = [[x, y, 0]];
  costs.set(`${x},${y}`, 0);
  while (queue.length > 0) {
    const [cx, cy, spent] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!walkable(nx, ny)) continue;
      const key = `${nx},${ny}`;
      if (blocked.has(key)) continue;
      const cost = spent + terrainInfo(nx, ny).moveCost;
      if (cost > movePoints) continue;
      if (!costs.has(key) || cost < costs.get(key)) {
        costs.set(key, cost);
        queue.push([nx, ny, cost]);
      }
    }
  }
  costs.delete(`${x},${y}`);
  return costs;
}
