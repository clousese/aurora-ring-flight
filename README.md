# Aurora Ring Run

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/clousese/aurora-ring-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/clousese/aurora-ring-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Bounty: https://make.fun/c/best-flight-game-20261220-1200

A complete little flight game set at dawn in a river valley: take off
from runway 36, thread eight glowing rings — river bend, village
roofline, snowline — then bring the aircraft home and land gently
before the fuel runs out.

![Banking toward the first ring](screenshots/1-cover.jpg)
![Climbing away from runway 36](screenshots/2-takeoff.jpg)
![Hard bank toward the snowline ring](screenshots/3-rings.jpg)
![Final approach](screenshots/4-landing.jpg)

## How to play

Open `game/index.html` in a browser, or run the local server:

```sh
node serve.ts        # http://localhost:4173/
```

Press **Enter** (or click) to start. Throttle up, rotate at 56 kt,
fly the rings in order (the gold one is next; the arrow and minimap
point the way), then return and land on runway 36. Brake to a stop
to finish. Score rewards ring centres, smooth flying, leftover fuel
and hull, a fast run, and a feather-light touchdown.

### Controls

| Input | Action |
| --- | --- |
| Shift / W | throttle up |
| Ctrl / S | throttle down |
| ↑ / ↓ | stick — nose down / nose up |
| ← → or A / D | bank left / right |
| Hold mouse + move | steer with the pointer |
| Q / E | rudder |
| G | landing gear |
| F | flaps |
| B | wheel brakes |
| C | chase / cockpit camera |
| P | pause |
| M | mute |
| R | restart run |

Mind the stall below ~48 kt, the valley wind, and your descent rate
on final: firm arrivals bend the airframe, and terrain at speed
ends the run. A rough-field landing is survivable — throttle up
and fly again.

## Tech notes

- Hand-written pseudo-3D renderer on a 2D canvas: heightfield valley
  with river, fields, village, pine forest and snow peaks, painter's
  sort, no libraries, no images, no network requests, no build step.
- Flight model with throttle, banked turns, stall, gusts, fuel burn,
  gear/flaps drag, damage and graded landings.
- Synthesised WebAudio engine, ring chimes and warnings — no audio
  files.
- Source split by job under `game/src/`: `world.js` (terrain and
  scenery), `flight.js` (model and mission rules), `render.js`
  (3D scene and aircraft), `hud.js` (instruments), `input.js`,
  `audio.js`, `screens.js`, `shots.js`, `main.js` (state machine).
- Deterministic screenshot poses: `?shot=cover`, `?shot=takeoff`,
  `?shot=rings`, `?shot=landing` (see `shots.json`).
- `main.ts` is the grader entry point: it copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json`.
