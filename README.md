# Lagoon Legends Kart GP

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Yinzhi0/makefun-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Yinzhi0/makefun-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A top-down kart racer for make.fun's best-kart-racer-game contest. Eight karts line up
on the Lumen Lagoon circuit — a sunlit loop around a turquoise lake, past the grandstand,
tents and flower meadows — for three laps of drift-boosts, item-box scrambles and banana
peels. You are Pip, starting fifth on the grid behind Momo, Rex, Luna and Bolt; cross
the chequered line first to take the Grand Prix crown.

## Play

Serve the folder (`node serve.ts`, then http://localhost:8080) or open `game/index.html`.

- ↑↓←→ / WASD drive · Shift hold in corners to drift (gold sparks = release for a boost)
- Space / E use item · click the item box to use it · hold mouse to accelerate,
  hold low-left / low-right to steer · buttons for pause, help and sound
- P pause · R restart · M sound · H help · Enter start
- Rainbow ? boxes grant a Turbo Boost, Bubble Shield, Banana Peel or the invincible
  Lagoon Star (better items when you are behind). Orange chevron pads boost you,
  grass slows you down, and seven AI rivals fight for the racing line with mild
  rubber-banding, banana-dodging and items of their own.
- HUD: position, lap counter, race clock, live standings, item slot, speedometer
  and a minimap with every kart on it. Full results board at the finish.

## Source layout (`game/src/`)

- `track.js` — the Lumen Lagoon circuit as a Catmull-Rom spline: centerline samples,
  kerb width, item-box rows, boost pads, and seeded scenery placement that keeps
  trees, flowers and rocks clear of the asphalt
- `main.js` — kart physics (grip, drift charge, off-road drag, bumps, spin-outs),
  AI drivers, items and laps, the illustrated world (lake, grandstand, start arch,
  skid marks, particles, confetti), HUD/minimap/results, input, and
  `?shot=grid|race|boost|finish` poses for the entry screenshots
- `audio.js` — synthesized engine hum, countdown, pickups, boosts and fanfare
  (no audio files)

No libraries, no network requests, no assets: every pixel and sound is generated in code.
MIT licensed (see LICENSE).

SPDX-License-Identifier: MIT
