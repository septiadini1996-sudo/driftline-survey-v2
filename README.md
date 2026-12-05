# DRIFTLINE — A Painted Star-Chart Survey (v-next, playtest build)

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/septiadini1996-sudo/driftline-survey-v2/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/septiadini1996-sudo/driftline-survey-v2/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A make.fun entry for **best-space-exploration-game-20261204-1200** ($175).
This repository is the **v-next playtest build**: everything the first survey
did, plus a bigger ship, a living chart, discovery cards, a storm that eats
the sector, and a rover that lands. The counted v1 entry lives in its own
repository and is untouched.

You command the survey ship *Kestrel* across a hand-painted nebula sector of
48 sites. Fuel is the only map: every jump spends fuel you cannot manufacture,
only find. Scan a site to learn what it holds, land to take it, and let each
discovery rewrite the route. Reach THE CRADLE at the sector's far edge and log
19 discoveries before the tank runs dry — or drift home short and be scored on
what you found.

**FUEL ▸ THRUST ▸ DISTANCE · SCAN ▸ SITES ▸ ROUTES · LAND ▸ FINDS ▸ SCIENCE**
**STORM ▸ SITES SWALLOWED ▸ ROUTE SHRINKS · EMPTY TANK ▸ ADRIFT ▸ SURVEY LOST**

## What v-next adds

- **A sector wider than the screen, and 48 faces for 48 worlds.** The sector
  is a world twice the chart's width and 1.6× its height: the camera pans
  smoothly after the Kestrel (lookahead toward its course and its selected
  site), the sun burns at the world's west edge and THE GATE waits at the
  east, and off-screen objectives ride the chart rim as named edge arrows
  with true distances. The SECTOR MAP shows the whole sector, the storm
  front, the ship — and the camera's viewport window. And no two worlds
  share a face any more: every named site flies its own painted variant —
  banding, rings, moons, craters and palettes differ inside each type
  family, on the chart, in the NAVIGATE thumbnails and in the SELECTED
  SITE portrait alike.
- **A bigger, living chart.** The Kestrel flies 30% larger with engine light;
  painted worlds turn slowly, asteroids cross, nebula motes drift, stars
  twinkle, and the plotted route to your selected site runs with light.
- **Sequences, not teleports.** A scan launches a wave from the ship that
  reveals the site when it arrives; a jump is flown — engines lit, stars
  streaking — before the day, the wind and the storm all turn.
- **Discovery cards.** Every find earns its card: the find's painted face, its
  name, its rarity (COMMON to MYTHIC), what it pays, and what it does to the
  ship or the route.
- **THE STORM.** A wall of weather eats the sector from the west, roughly one
  site a day. A swallowed site is gone, its route with it. The front is drawn
  as weather, counted in the bottom bar's storm box beside the sector map,
  and heard before it is seen.
- **Surface mode.** Dock, then LAND (6 fuel) and drive the Kestrel rover over
  a painted surface. Surface finds pay more than orbit scans — a VEILED world
  landed on blind pays double, and its fog only lifts for a crew that drives
  it. Every metre out is a metre owed back: the RETURN COST is always on
  screen, and the rover will not drive past the last metre it can afford.
- **An end screen that grades you.** Total science, sites landed, artifacts,
  ship condition, the storm's toll, a letter grade, and the route you flew,
  drawn on the sector map.
- **Hero-scale worlds, a whole-universe vista.** The painted sites fly big —
  hero planets that dominate the chart — over violet nebula depths, a second
  starfield, a burning sun limb in the corner, and two giant far-field
  worlds (a banded giant, a ringed giant) hanging behind the route.
- **THE RINGS.** The sector is four concentric pay bands around your start:
  the 12 nearest sites pay ×1, the next 12 ×2, the next 12 ×4, and the far 11
  share ×8 with THE CRADLE. The multiplier rides on a scanned site's dock
  payout and on every surface find (stacking with the VEILED ×2), and the
  bands and prices are drawn on the chart, the NAVIGATE rail and every
  site card.
- **THE ATLAS.** Every surface find is a collectible KIND — 8 families × 12
  forms, 96 in all, each with its own painted icon; a landing uncovers four
  of its world's twelve forms. Take a find to meet its kind; file its
  discovery card to file the kind. The count rides the banner
  (`ATLAS n/96 MET · m FILED`), the full matrix opens from the NAVIGATE rail
  or the title screen, and the same matrix closes the end screen.
- **LOCAL HAZARDS, ANSWERED.** Every world carries a hazard of the day —
  SOLAR GLARE, ASH DRIFT, RIME MASS, HUSK FIELD, at grade I–III — and each
  is answered by an upgrade: LENS, SAIL, TANK, HOLD. Unanswered, it bills
  you in the open: dearer scans, dearer jumps, dearer landings, halved
  finds. The hazard, its grade and its counter ride the site's badge, its
  card, its callout and the banner chain.
- **WORKED SITES PAY A LADE.** A world scanned and stripped of every find
  is WORKED: it seeps science into the hold every day, scaled by its ring
  (2/4/7/12 a day, 60 in all), until its lade runs dry or the storm takes
  it. The sector's seep rides the storm box as `LADE +n/DAY`.
- **THE CALLS.** A site may call in the clear. Answering burns the fuel the
  run there would take — the fuel you get home on — and pays a cache of
  science, fuel or free scans. Let it ring, and the storm hurries for that
  site and takes it sooner.
- **A CAPTAIN, CHOSEN.** A new survey flies under one of the crew: Ada Voss
  (scans cost 1 fuel less), Ilya Ren (jumps cost 20% less), or Tomas Rey
  (surface finds pay +25%). The bonus rides the whole run and is marked
  with a star in CREW & CARGO.
- **A glass instrument frame.** The survey flies inside deep-blue glass
  panels with cyan edges and gold for selection and action: a top bar with
  the ship's numbers (science, fuel, day, score, the Atlas count, the wind),
  site cards with painted faces on the NAVIGATE rail, the chosen world's
  portrait, rewards and gold EXPLORE verb on the right, and the upgrades,
  sector map and storm along the bottom.

## Play

- **Play online:** GitHub Pages serves `game/` from this repository.
- Or serve `game/` locally: `node serve.ts`, then http://localhost:8080
- **WASD / arrows** — thrust (3 fuel/sec). Release to drift; the solar wind
  bends you.
- **Click a site** to select it, **Q** to scan (2 fuel), **E** to jump
  (fuel by distance, 1 day), **F** to dock when in range.
- **L** — land at a docked site; on the surface, **A / D** (or hold the
  on-screen pads) drive the rover, **L / F** at the lander lifts off.
- **1 / 2** — answer a decision card. **1–4** in the shop — buy upgrades
  with science.
- Win: dock at THE CRADLE with 19 discoveries before day 40.
  Lose: fuel 0 between sites (ADRIFT), fuel 0 on a surface away from the
  lander (STRANDED), or day 40.

## Hand in

`main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to
`/output` and writes `/output/dossier.json` with the vendored make.fun
library. Run it twice — the output is byte-identical.

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real renders of the game's own code, staged with
`?shot=cover|title|decision|cradle` from the fixed seed 20261204.
Headless checks: `?selftest=win|adrift|surface|storm|atlas|systems`.

## License

MIT — see LICENSE.
