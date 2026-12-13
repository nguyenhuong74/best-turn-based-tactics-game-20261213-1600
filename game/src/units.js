// Ember Wardens — units: the living state of one fighter on the board.
// A unit is a plain object; combat.js and ai.js read and change it, render.js draws it.

let nextSerial = 1;

/** Build a live unit from a definition in config.js, placed at (x, y). */
export function makeUnit(def, side, x, y) {
  return {
    serial: nextSerial++,
    id: def.id,
    name: def.name,
    title: def.title ?? null,
    kind: def.kind,
    side, // 'warden' or 'horde'
    x,
    y,
    hp: def.hp,
    maxHp: def.hp,
    move: def.move,
    range: def.range,
    damage: def.damage,
    initiative: def.initiative,
    ability: def.ability ? { ...def.ability, used: false } : null,
    colour: def.colour,
    dark: def.dark,
    glyph: def.glyph,
    shield: 0,
    rooted: false,
    moved: false, // has this unit moved this round?
    acted: false, // has this unit attacked / used its ability this round?
    alive: true,
  };
}

/** Reset the per-round flags at the start of a new round. */
export function resetRoundFlags(unit) {
  unit.moved = false;
  unit.acted = false;
  if (unit.ability) unit.ability.used = false;
  unit.rooted = false;
}

/** Apply damage, soaking the shield first; returns the HP actually lost. */
export function hurt(unit, amount) {
  let left = amount;
  if (unit.shield > 0) {
    const soaked = Math.min(unit.shield, left);
    unit.shield -= soaked;
    left -= soaked;
  }
  const hpBefore = unit.hp;
  if (left > 0) unit.hp -= left;
  if (unit.hp <= 0) {
    unit.hp = 0;
    unit.alive = false;
  }
  return hpBefore - unit.hp;
}

/** Heal a unit, never above its maximum. Returns the amount restored. */
export function heal(unit, amount) {
  if (!unit.alive) return 0;
  const restored = Math.min(amount, unit.maxHp - unit.hp);
  unit.hp += restored;
  return restored;
}

/** A short label for the turn-order panel, e.g. "Bram · 26/26". */
export function label(unit) {
  return `${unit.name} · ${unit.hp}/${unit.maxHp}`;
}
