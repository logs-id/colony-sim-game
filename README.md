# colony-sim-game

[![make.fun · best-colony-sim-game-20261203-0200](https://make.fun/badge/best-colony-sim-game-20261203-0200.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200?utm_source=github&utm_medium=readme&utm_campaign=best-colony-sim-game-20261203-0200)
[![rank](https://make.fun/badge/best-colony-sim-game-20261203-0200/logs-id/colony-sim-game/rank.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-colony-sim-game-20261203-0200)
[![reward](https://make.fun/badge/best-colony-sim-game-20261203-0200/logs-id/colony-sim-game/reward.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-colony-sim-game-20261203-0200)

# Teluk Senja — Colony Sim

A coastal fishing-village colony sim. Five founders land on a beach and
build Teluk Senja into a thriving village: chop wood, mine stone, farm,
fish, turn wood into planks at the workshop, sell surplus food at the
market, and grow to 12 villagers — while keeping everyone fed.

## Play

Open `game/index.html` in desktop Chrome (or `node serve.ts` from the
kit and visit http://localhost:8080). No network, no build step.

- **Click** a tile to select a villager or building; **B** opens the build
  menu, then click a tile to place.
- **Space** pauses, **1/2/3** set the speed, **R** recruits a villager
  for 20 coins, **M** mutes.
- Click a villager to reassign their job. Villagers get hungry and tired:
  hungry villagers leave if the pantry is empty.

## Files

- `game/index.html` — page shell, top bar and build menu
- `game/main.js` — boot, game loop, day cycle, events
- `game/config.js` — seasons, win goal, tuning
- `game/map.js` — coastal map generation
- `game/resources.js` — the pantry (wood, food, stone, planks, coins)
- `game/buildings.js` — catalog, placement, production chains
- `game/colonists.js` — named villagers and their job state machine
- `game/render.js` — canvas painting
- `game/ui.js` — top bar, build menu, side panel, log
- `game/audio.js` — synthesized WebAudio sounds
- `game/shots.js` — screenshot scene staging

## Hand in

`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`

## License

MIT — see LICENSE.
