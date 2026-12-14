[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/banglento/lanternfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/banglento/lanternfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Lanternfall Tactics

A turn-based tactics game on a 12×9 dusk grid. Four lantern-keepers — Mara the
Warden, Ivo the Spark Archer, Sable the Ember Adept and Pell the Tide Runner —
cross three valleys (Ember Ford, Pinewood Ambush, The Last Lantern) and snuff
out every wisp that is dousing the lanterns. Clear a map to light the next one;
lose the whole squad and the valley goes dark.

## How it plays

- **Initiative order.** Every unit, keeper and wisp alike, acts once per round,
  fastest first. The turn-order panel lists the whole queue with HP, marks who
  has already acted, and highlights whose activation it is.
- **Move, then strike.** On a keeper's turn, cyan tiles are reachable moves
  (terrain costs apply: pinewood and high rock cost 2, river and boulders are
  impassable) and red tiles are attack range. Enemies ringed in red can be
  struck right now.
- **Honest forecasts.** Hovering a strikeable wisp shows exact damage — cover
  in pinewood cuts it by 3, high rock gives ranged keepers +1 range and +2
  damage — plus whether it dies and what its counterattack would cost you.
  There are no dice: the forecast is what happens.
- **Four distinct jobs.** Mara hits hardest in melee, Ivo shoots from range 3
  (4 off high rock), Sable's ember burst splashes 4 damage onto wisps beside
  her target, and Pell moves 6 tiles and acts first.
- **Wisps think.** The enemy AI takes the best reachable attack (kills first,
  then damage, then cover), otherwise advances on your nearest keeper.
- **Score.** Points per wisp defeated plus a map-clear bonus that rewards
  finishing in fewer rounds. Between maps the squad heals 40% and fallen
  keepers revive at half HP.

## Controls

- **Mouse:** click a cyan tile to move, a red-ringed wisp to strike, WAIT to
  hold position. Hovering previews tiles, units and damage forecasts.
- **Keyboard:** arrows / WASD move the cursor, Enter or Space confirms,
  E waits, Esc returns the cursor to the active keeper, M toggles sound,
  R restarts the run.

## Run it

Static files, no build step, no network requests, no external assets — the art
is canvas-drawn and every sound is synthesised with WebAudio.

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static file server.

Screenshot stagings are built into the game code:
`?shot=cover&seed=7`, `?shot=play&seed=7`, `?shot=title&seed=7`,
`?shot=win&seed=7` (see `shots.json`).

## Hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.
