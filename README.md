# SOLSTICE CUP — Tactical Arcade Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/octopus-si-os/solstice-cup-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/octopus-si-os/solstice-cup-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

An original sunlit 6v6 tactical arcade soccer game built offline with pure HTML5 Canvas, ES modules, and procedural WebAudio for [make.fun](https://make.fun/bounty/best-soccer-game-20261207-1600).

## Play Locally

```bash
node serve.ts
# Open http://127.0.0.1:8080
```

## Build Dossier

```bash
mkdir -p /tmp/soccer-out && MAKEFUN_OUTPUT_DIR=/tmp/soccer-out node main.ts
```

## Modes

- **PLAY MATCH (6v6)**: Golden-hour 6v6 match with live tactical formations, radar minimap, sliding tackles, direct free kicks, one-two wall passes, Magnus-spin curling shots, woodwork physics, and dynamic net ripple. Matches level at 90:00 transition automatically into Sudden-Death Penalty Shootout.
- **PENALTY SHOOTOUT**: Dedicated behind-the-ball shootout mode with corner aiming, oscillating composure/power meter, Magnus curl (`Q`/`E`), player-controlled goalkeeper dives (`A`/`W`/`D`), 5-pip scoreboard, and sudden death.

## Controls

- **Move / Aim**: `WASD` or `Arrow Keys` (or mouse pointer)
- **Pass (on-ball) / Sliding Tackle (off-ball)**: `Space`
- **Switch Player / Pass**: `J` / `Left-Click` (`Tab` to switch)
- **One-Two Give-and-Go (on-ball) / Team Press (off-ball)**: `Q` (or `Shift + Space` on-ball)
- **Through Ball / Lob / Magnus Curl Modifier**: `E` / `K` / `Right-Click`
- **Rising Shot (hold to charge, steer or hold `E` for curl)**: `L` / `X`
- **Live Formations**: `[1]` Balanced (`2-2-1`), `[2]` High Press (`1-2-2`), `[3]` Counter (`3-1-1`)
- **Sprint (uses stamina)**: `Shift` · **Mute SFX**: `M`
