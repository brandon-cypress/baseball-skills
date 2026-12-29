# Baseball Creator

Turn a baseball idea into a story, a coaching session, a shot list or a playable drill. [Baseball Creator](skills/baseball-creator/SKILL.md) gives an AI assistant the baseball details that change the result of a play and the way it looks on screen.

## Install

Run this in the project where you want to use the skill and choose your assistant.

```sh
npx skills add brandon-cypress/baseball-skills --skill baseball-creator
```

For Codex, add `-a codex`. Once installed, start a prompt with `$baseball-creator`. You can use the writing and coaching guidance without a game engine.

## Try a play

> A first baseman fields a grounder, touches first and then throws to second. The throw beats the runner. Write a 20-second explainer for new fans showing why a tag matters. Give me three storyboard panels.

> Plan a vertical slow-motion video of a left-handed pitcher throwing a curveball with a runner on first. Show the glove side, delivery, release and seam rotation. Give me a checklist for reviewing the finished video.

> Build a 20-minute practice for twelve players and two coaches. Run an infield station and an outfield station at the same time. Give each player a job and keep the lines short.

> Make a phone-friendly fielding drill. Let the runner decide whether to take second on a hit to left. Show the throw, the tag and the runner touching the bag in one replay.

## What to check

| Creative task | Skill resources |
| --- | --- |
| Report a real game or teach a ruling | [Rules and evidence](skills/baseball-creator/references/rules.md) and [one play across formats](skills/baseball-creator/references/examples.md) |
| Direct a pitch or a fielding sequence | [Pitch rotation](skills/baseball-creator/references/pitch-rendering.md), [player movement](skills/baseball-creator/references/motion.md) and [glove fit](skills/baseball-creator/references/glove-wear.md) |
| Coach a practice | [Practice structure](skills/baseball-creator/references/coaching.md), [mechanics](skills/baseball-creator/references/mechanics.md) and [reading the field](skills/baseball-creator/references/fieldcraft.md) |
| Build an interactive experience | [Production and mobile layouts](skills/baseball-creator/references/production.md) and [simulation tools](skills/baseball-creator/references/tools.md) |

### One visual check

Follow the thumb from the pocket view to the back view. It changes sides on screen while the glove stays on the same hand.

![Right-handed and left-handed throwers' gloves from the pocket, the back and a ground-ball angle](skills/baseball-creator/assets/glove-orientation.png)

## Optional offline tools

From the repository root, use Node.js 20 or newer. The scripts use standard Node modules. Choose new output filenames each time.

```sh
cd skills/baseball-creator
node scripts/preview-pitches.mjs --out pitch-lab.html
node scripts/preview-pitches.mjs --pitch curveball --hand left --out curve.json
node scripts/create-play.mjs --preset ss-double --out double-play.html
node --test scripts/*.test.mjs
```

Open the generated HTML in a browser. Scrub through pitches to compare the seams or review the order of throws in the double play. The JSON track contains sample times, ball centers and rotations for a renderer. A finished video requires a rendering tool.

The examples use anonymous players and illustrative timing. Use verified game records for reporting, measured tracking data for reconstruction and the appropriate competition rules for official decisions.
