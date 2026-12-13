// Ember Wardens — main: the game loop, canvas setup, and the ?shot= scenes
// used for screenshots. A plain module script; no library, no network.

import { VIEW_H, VIEW_W } from './config.js';
import { draw } from './render.js';
import { handleClick, handleHover, handleKey } from './input.js';
import { newBattle } from './state.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

/** Fit the 1280×800 view to the window while keeping its aspect ratio. */
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = VIEW_W * dpr;
  canvas.height = VIEW_H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

let battle = newBattle();
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  const seed = Number(params.get('seed') || '7');
  battle = stageShot(shot, seed);
}

function announce() {
  const aliveW = battle.wardens.filter((u) => u.alive).length;
  const aliveH = battle.horde.filter((u) => u.alive).length;
  status.textContent = `Round ${battle.round}. ${battle.phase}. Wardens ${aliveW} of 4, horde ${aliveH} of 6. ${battle.log[battle.log.length - 1] ?? ''}`;
}

function frame() {
  draw(ctx, battle);
  announce();
  requestAnimationFrame(frame);
}

function toCanvas(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

canvas.addEventListener('click', (event) => {
  const { x, y } = toCanvas(event);
  const next = handleClick(battle, x, y);
  if (next !== battle) battle = next;
});

canvas.addEventListener('mousemove', (event) => {
  const { x, y } = toCanvas(event);
  handleHover(battle, x, y);
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Tab') event.preventDefault();
  const next = handleKey(battle, event.key);
  if (next !== battle) battle = next;
});

window.addEventListener('resize', resize);
resize();
frame();
