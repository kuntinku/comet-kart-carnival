# comet-kart-carnival

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/kuntinku/comet-kart-carnival/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/kuntinku/comet-kart-carnival/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Comet Kart Carnival.** A complete kart racer in the browser: eight karts on
a starting grid, three laps, three original carnival circuits (Sunset Bay,
Pinewood Loop, Neon Harbor Nights), drift-charged boosts, item boxes with
comeback-weighted items (comet rockets, bubble shields, slick oil, star and
triple boosts, a magnet glove), boost pads, a shortcut on every track,
rubber-banded rival AI that drifts hairpins and dodges oil, a live standings
board and minimap, and a podium finish. All art is drawn in code and all
sound is synthesized with WebAudio — no assets, no network.

## Controls

- Arrow keys / WASD — steer, accelerate, brake
- SHIFT — drift (hold through a corner, release for a boost)
- SPACE — fire your item
- P — pause · M — mute · ESC — back to track select

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

No build step, no dependencies, no network: `game/` is plain static files
(canvas 2D + synthesized WebAudio), split into one-job modules under
`game/src/` (tracks, physics, AI, items, rendering, audio, input).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
