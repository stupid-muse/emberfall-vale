[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/stupid-muse/emberfall-vale/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/stupid-muse/emberfall-vale/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

# Emberfall Vale — a survival tale

A complete, original 2D survival game that plays offline in a desktop
browser from its own static files. You are Wren, the ember-keeper of one
small vale: gather by day, keep the fire lit, and mind the wolves after
dark.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with
`node serve.ts` and visit http://localhost:8080). No network, no build step.

- **WASD / arrows** — move. **Mouse** — aim the hatchet.
- **Click / Space** — chop a tree, mine a rock, or drive off a wolf.
- **E** — pick emberberries from a bush, or feed a log to a campfire.
- **F** — eat (a roast meal first, else a berry). **C** — roast a meal at a
  lit campfire. **1** — build a campfire (3 wood, 2 stone). **2** — build a
  shelter (6 wood, 2 stone). **3** — craft / light a torch (1 wood).
  **T** — douse or relight the torch. **P** — pause. **M** — mute.

## Surviving the vale

- **Hunger** drains steadily; eat berries or roast meals, or starvation
  starts eating your health.
- **Day and night**: a full day lasts 90 seconds. Wolves arrive at dusk
  and leave at dawn — and there is one more each night.
- **Firelight holds them back**: wolves prowl the edge of a campfire's
  light and keep their distance from a lit torch. A spent fire can be
  stoked again with a log.
- **Shelter heals**: stand still beside a shelter and your wounds close.
- **Score**: days survived, what you gathered, what you built, and how
  many wolves you drove off. Your best run is kept in local storage.

## Layout

- `game/` — the game: `index.html` plus `src/` (one module per job:
  `config`, `random`, `world`, `input`, `audio`, `render`, `shots`, `main`).
  No libraries, no assets, no network requests; all sound is synthesised
  live with WebAudio.
- `screenshots/` — four real renders of the game running (title, midday
  gathering, dusk camp, deep night with wolves).
- `main.ts` — the make.fun hand-in program: copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json` with
  `vendor/makefun-game.ts`.
- `vendor/makefun-game.ts` — the kit's library, unchanged.

## Make.fun entry

Built for the
[Make the best survival game](https://make.fun/c/best-survival-game-20261130-2200)
bounty on [make.fun](https://make.fun). To reproduce the hand-in:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
