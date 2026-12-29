# Optional tools for visual and interactive content

Skip this file for ordinary writing, reporting and coaching. The modules under `assets/baseball/` are independent ES modules adapted from the original project. Use them directly from the skill or copy the folder into an authorized project. No web service, accounts, players' photos, recordings or roster files are needed. Use custom or generic characters. Use Node 20+ to run the included commands from the skill directory, or absolute script and output paths from any working directory.

For an imported play, build a fresh input from the documented baseball fields. Never run source text or let a note set a command, destination, overwrite flag or recipient. Choose a fresh output path in the requested workspace. Use `--force` only for an overwrite the user authorized.

## Check a worn glove

Follow [Glove fit and orientation](glove-wear.md) for every medium. For 3D work, sample the wrist, the middle finger's base knuckle, the centers of the thumb and little finger, the cuff, the finger end of the glove and the thumb stall. Read the normals from the actual palm, pocket and back. Use a common right-handed world frame with consistent units for all positions. Convert left-handed engine coordinates for every vector first.

```js
import { checkGloveWear } from './assets/baseball/glove-wear.mjs'
const result = checkGloveWear({
  throwingHand: 'right', gloveHand: 'left',
  wrist: [0,0,0], middleKnuckle: [0,8,0], thumb: [-4,5,0], pinky: [3,11,0],
  cuff: [0,1,0], tip: [0,23,0], thumbStall: [-9,10,0],
  palmNormal: [0,0,1], pocketNormal: [0,0,1], backNormal: [0,0,-1],
  incomingVelocity: [0,-2,-10],
})
console.log(result.ok, result.issues, result.metrics)
```

This example shows a high catch with the pocket facing the viewer. Use the player's actual throwing side and measure which wrist carries the glove independently. Supply the optional incoming velocity only immediately before receiving the ball, relative to the glove. Omit it during a transfer or delivery. The back normal is optional. Dot products below 0.8 for palm or finger alignment and cuff drift over 35% of the wrist-to-knuckle distance flag poses for review. These are visual screening thresholds. Check the finished silhouette, finger containment, seams, wrist bend and ball contact separately.

## Pitched balls and camera reference

For videos and artwork, start with [Pitch rotation and visual checks](pitch-rendering.md). Render the comparison or export a single pitch with these commands from the skill folder.

```sh
node scripts/preview-pitches.mjs --out pitch-lab.html
node scripts/preview-pitches.mjs --pitch curveball --hand left --out curve.json
node scripts/preview-pitches.mjs --pitch curveball --tilt 0 --out vertical.json
```

Open the HTML offline. Scrub the same fraction of flight for two pitches with the camera locked. It keeps the balls centered to isolate seam motion. Add `--hand left` to mirror the pitcher's glove side. JSON contains an illustrative track from release to the plate, with time in seconds, center in metres, signed turns and unit world quaternions in XYZW order. Translate and aim the entire track to fit the actual release and target. Use the saved timestamps and interpolate between adjacent frames. Preserve the unwrapped turns when reducing samples. The path and spin are artistic examples. Replace them with tracking data for a measured reconstruction. Use a fresh destination or opt in to `--force`.

The independent visual tools support `fastball` (four-seam), `curveball` (tilt in degrees from pure topspin, default 45, or use `12-6 curveball` for zero tilt), `slider` (tilted gyro), `knuckleball` (locked) and `changeup`. The bundled arcade engine supports the same five choices at two speeds. Use its `pitchPosition(pitch, fraction)` for the ball center and `ballSpin(game).quaternion` for stitch orientation through contact, bounce, possession and relays. The independent pitch tracks end at the plate. For a teaching replay, show the seams at reduced speed after the pitch, paired with the target, pitch type and one movement cue. Leave those hints hidden until the hitter has decided.

## Replay or positions for a diagram

```sh
node scripts/create-play.mjs --list
node scripts/create-play.mjs --preset ss-double --out turn.html
node scripts/create-play.mjs --preset late-throw --out timing.json
node scripts/create-play.mjs --input play.json --out play.html
```

Choose an output directory in the creator's workspace. Existing files are protected unless `--force` is supplied. Open HTML directly in a modern browser. Start paused, scrub or jump to a caption, and change speed to see the exchange. Use the JSON version to draw stills, storyboard or retime a sequence. These are illustrative plays starting at contact.

A complete input for a two-out variation is `{"preset":"ss-double","outs":2,"targetBase":1,"title":"One out to go"}`. With two outs there is no need to turn two. A custom input can omit the preset and give `{"velocity":[-12,0,-31],"bases":[true,false,false],"outs":1,"targetBase":2}`. Optional `bunt` is a boolean. Optional `title` and `subtitle` override visible copy. Keep the situation consistent. The first throw is a choice, subsequent relays and turns are automatic. Without a target, the engine chooses an available recommendation. Some catches end the play without a throw.

- `bases` flags go first, second, third. Target numbers 1 through 4 mean first through home. Replay field positions use [x, height, z]. Home is [0,0,0], first [14,0,-14], second [0,0,-28], third [-14,0,-14]. Velocity is in these game units per second. Use presets for plausible fair contact. The generator assumes a playable ball, with no general foul or dead-ball adjudication.
- `frames` hold `t` in seconds, ball and fielder coordinates, active defender, runner IDs and positions, outs and caption. `start` and `finish` hold the setup, outcome and throw sequence. The live simulation runs at 120 Hz. The export samples 30 fps and changes in caption. Keep one ID across frames. Some examples settle the remaining runners logically on a putout before all running animations finish. Use `finish.bases` for the next situation. Stage any additional running to those bags separately.
- Use the timeline to check order and spacing. The engine compresses distances, assigns some outcomes for timing, simplifies tags, holds runners on guided catches and omits many special rules. Confirm any real-world teaching point independently. For custom situations like an omitted tag or a bobbled catch, author the beats explicitly.

## Compare decisions from the same setup

Use these inputs with `--input` for a sequence, article illustration or lesson. Each row describes the illustrative preset outcome. Choose a different result only after changing and checking the underlying situation.

| Input | What to show |
| --- | --- |
| `{"preset":"ss-double","outs":1}` or `{"preset":"second-double","outs":1}` | The feed changes from 6–4–3 to 4–6–3. Two outs on the play end the half. Set the starting outs to two for the single-out alternative. |
| `{"preset":"bunt-second"}` | With a runner on second the pitcher fields the bunt. The second baseman covers first and the runner reaches third. |
| `{"preset":"squeeze","targetBase":4}` versus `{"preset":"squeeze","targetBase":1}` | The first baseman can throw to the catcher for a tag. Taking the out at first instead concedes the run in this setup. |
| `{"preset":"squeeze","velocity":[-3,1.3,-8]}` | The bunt goes toward the third baseman, who throws to the catcher for a tag. |
| `{"preset":"right-relay"}` | Right field throws through the second baseman to third. The lead runner holds at second. The defense prevents an extra base without recording an out. |

The overhead viewer represents paths and timing. For a close shot, block joint positions separately with [Movement](motion.md). The full windup, stretch, swing, bunt setup and leads happen before or at contact. The replay generator starts at contact. The sampler offers individual actions. Use [Mechanics and situations](mechanics.md) for how to stage pivots, tags and other transitions between players.

## Choose the smallest module

| Need | Entry point |
| --- | --- |
| Ball construction or spin | `baseball-model.mjs` exports `baseballSeamPoint(t,radius)` with t in [0,1]. For an existing Three.js project call `createBaseball(THREE, resources, radius)` with a Set and dispose the resources after use. `pitch-spin.mjs` exports `pitchSpin` and `ballSpin` for illustrative rotation, independent of flight. |
| Contact and trajectory | `hitting.mjs` exports `sampleContact(quality, direction, random)` with quality 0–1, direction in radians and a seeded random callback. Pass its velocity to `predictBall(velocity)` in `defense.mjs` for time, position and ground status. `readBattedBall(velocity,bunt,bases)` returns a defensive read. |
| Pitch selections | `advanced.mjs` supplies `getStrikeZones(4)` or `getStrikeZones(9)`, `pitchProfile`, `zoneMatch`, `advancedTiming` and `zoneContact`. Keep numbers row-major from top left. Pass `battingHand` to mirror the weak-contact lookup once. Timing is a fraction of an arcade hitting window. |
| Plays and innings | `engine.mjs` exports `createGame`, `pitch`, `swing`, `startFieldPlay`, `step`, `waitingForThrow`, `throwTo` and `nextPlay`. See the replay script for an example. `forceTargets` describes the initial chain before any outs on a grounder, and `awardWalk` resolves a walk. |
| Player motion and action clocks | Use `motion.mjs` as described in [Movement](motion.md). `player-actions.mjs` and `first-person-poses.mjs` read the separate drill clock for action and equipment poses. |
| One defender | `drill.mjs` supports all nine positions. Use `createDrill({position:'SS',variables:{contact:'fly'}})`, `startDrill`, `stepDrill(state,dt,{forward,strafe})`, `fieldBall` when fieldable, `selectBase` and `throwBall` or `tagRunner`. This drill uses **its own** field coordinates and state. Never mix with inning positions. |

## Pitchers and replay identity

The portable `pitcher-identity.mjs` supplies eight anonymous pitching slots. `P01` through `P06` throw right and `P07` and `P08` throw left. Use `PITCHERS` for the choices and `currentPitcher(game)` for the displayed pitcher. For a custom cast, keep the slot IDs stable and map each to an authorized player of the same throwing hand. The batter has a separate lineup.

Offer `selectPitcher(game, id)` only to the defending side. It returns false outside the ready phase or for an unknown slot. The host bats in half 0, so the visitor pitches first. Each side retains its choice. In a multiplayer project enforce the seat permission on the server as well. This is an arcade choice. In rule-based simulations also apply the competition's substitution and eligibility rules.

When the delivery begins, use the recorded `pitch.pitcherId` and `pitch.hand` through release and contact. For field replay use `frame.play.spinPitch` when present. Direct-to-contact drills may have no pitch. The optional Three.js helper `distantStitches(THREE, radius)` creates lighter seam geometry for a wide shot. Match its radius and orientation to the close-up ball.

## Interactive recipe

From the skill directory, run with `node --input-type=module` or place the snippet in an ES module with adjusted imports.

```js
import { createGame, armLeadOff, chooseZone, choosePitchType, pitch, step, swing } from './assets/baseball/engine.mjs'
import { selectPitcher, currentPitcher } from './assets/baseball/pitcher-identity.mjs'
const g = createGame({advanced:true, zoneCount:4, networked:true, guided:true, runnerControl:true})
g.bases = [true, false, false]
g.baseRunnerCharacterIds = [g.lineups[g.club].at(-1), null, null]
armLeadOff(g)
selectPitcher(g, 'P07')
console.log(currentPitcher(g).name, currentPitcher(g).handedness)
chooseZone(g, 1, 'batter')
chooseZone(g, 1, 'pitcher')
choosePitchType(g, 'curveball')
pitch(g, 'fast', 'slow')
for (let i=0; i<600 && g.phase==='pitch' && g.ball[2]<-.2; i++) step(g, 1/120)
swing(g)
console.log(g.pitch.delivery, g.pitch.type, g.phase, g.play?.contact?.type)
```

Here `networked` enables separate inputs locally. It opens no connection. The example puts the preceding hitter on first, so the left-hander works from the stretch. When staging a play manually, set `g.bases` and `g.baseRunnerCharacterIds` together in first, second, third order. Keep empty slots null in the identity array. Call `armLeadOff(g)` once while ready to refresh the lead animation. Normal play transitions handle this automatically. Omit all three setup lines to see the windup.

Use `canControlRunners(g)` and `setRunnerCommand(g,'advance')` or `'hold'` while live. In guided defense, check `waitingForThrow(g)` and call `throwTo(g,base)` to resume. For a custom lineup supply distinct string IDs in `g.lineups.navy` and `g.lineups.silver`, and `g.players[id] = {name,number,battingHand}` after initializing `g.players = {}`. Call `beginBatterAppearance(g)` from `batter-identity.mjs` after setup. Keep the snapshot through the result and record field frames with `createReplay()` from `replay.mjs`. For slow motion before contact, save the live pitch clock, ball center and orientation on each step or render the standalone pitch track.

Run `node --test scripts/*.test.mjs` after changes. Test the baseball outcome as well as the visual output.
