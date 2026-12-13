# Ember Wardens

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/nguyenhuong74/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/nguyenhuong74/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Ember Wardens** is an original turn-based tactics game: four lantern-keepers —
Bram the Hearth Warden, Pip the Sparkshot, Moth the Mendling and Fen the
Thorncaller — defend the Last Hearth against the Ashen Horde on a 10×8 grid of
open ground, rock, bramble and burning ember vents.

## How it plays

- **Command with mouse or keyboard.** Click a warden to select them — blue
  tiles are where they can move, red tiles are their attack range. Click a
  blue tile to move, a red tile with a foe on it to strike. Arrow keys / WASD
  move the cursor, Enter confirms, Tab cycles wardens, **E** ends the turn,
  **Q** uses the selected warden's ability, **R** restarts.
- **One move and one action per warden per round.** After your four wardens
  act, the horde takes its turn, then a new round begins. The turn-order panel
  on the right always shows who acts next.
- **Positioning matters.** Bramble costs 2 to enter but hides whoever stands
  in it (−15% to be hit). Ember vents burn anyone ending a turn on them for 3.
  Rock blocks movement and sight. Ranged shots at maximum range lose 10%.
- **Every shot shows its odds.** Hover a foe in range and the game previews
  the hit chance and damage; the battle log tells you why a shot missed.
- **Abilities combine.** Bram's Bulwark soaks damage, Pip's Ember Volley
  scorches every foe in range, Moth's Mend heals the weakest ally, and Fen's
  Root Snare stops a foe from moving next turn.
- **The map ends.** Defeat all six of the horde — three Ashlings, two Cinder
  Fiends and the Gloom Brute — and the Hearth burns on. Lose all four wardens
  and the embers gutter out.

## Running it

No build step, no network: serve `game/` with any static server
(`node serve.ts`, then open http://localhost:8080) or open `game/index.html`
from a local server in desktop Chrome.

## Files

- `game/index.html` — the page; `game/src/` holds the game, one job per file:
  `config.js` (board, terrain, forces), `units.js` (unit state),
  `map.js` (terrain, sight, reachable tiles), `combat.js` (hit chance,
  attacks, abilities), `ai.js` (horde AI and the autopilot),
  `state.js` (battle and turn flow), `render.js` (canvas drawing),
  `input.js` (mouse and keyboard), `shots.js` (screenshot scenes),
  `main.js` (game loop).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json`.
- `screenshots/` — four real renders of the game: the title screen, Pip
  taking aim, a mid-battle turn, and the victory screen.
