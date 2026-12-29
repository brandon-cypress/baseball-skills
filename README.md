# Baseball Creator

**Practical baseball knowledge for AI agents.** Give an assistant the instructions to explain rules, teach movement, compare strategies, plan practices, keep score and create accurate baseball content.

Imagine one out, a runner on first and a grounder to the first baseman. The fielder steps on the bag and throws to second. The throw beats the runner. Is a foot on second enough? No. Retiring the batter first removed the force. Now a tag is needed. Change the order of the throws and the answer changes, too.

[Baseball Creator](skills/baseball-creator/SKILL.md) helps an agent find that decisive detail and carry it into a question for a new fan, a game situation for a coach, an article, a video or an interactive drill.

## Install

[Find the skill on skills.sh](https://www.skills.sh/brandon-cypress/baseball-skills/baseball-creator) or run this in your project and select your assistant.

```sh
npx skills add brandon-cypress/baseball-skills --skill baseball-creator
```

For Codex, add `-a codex` and start a prompt with `$baseball-creator`. For an existing project installation, run `npx skills update baseball-creator --project` in the same project.

## What would you like your assistant to do?

| Ask the assistant | Knowledge it can apply |
| --- | --- |
| “Explain a full count to a nine-year-old. What happens to a runner on third if the batter walks?” | [Fundamentals and terminology](skills/baseball-creator/references/fundamentals.md) |
| “Did this run count? What if the defense won an appeal?” | [Common plays](skills/baseball-creator/references/rules.md) and [advanced rulings and league differences](skills/baseball-creator/references/advanced-rules.md) |
| “The ball is deep in left. Where should the throw go, and who covers?” | [Strategy and game management](skills/baseball-creator/references/strategy.md) and [defensive responsibilities](skills/baseball-creator/references/fieldcraft.md) |
| “What's different about an outfielder's crow hop and an infielder's throw? Give me a cue I can try.” | [Player mechanics](skills/baseball-creator/references/mechanics.md), [movement](skills/baseball-creator/references/motion.md) and [individual feedback](skills/baseball-creator/references/player-development.md) |
| “Plan a practice for 12 players and two coaches. Keep lines short and work toward 21 straight outs.” | [High-repetition practices](skills/baseball-creator/references/coaching.md) |
| “Check the box score and explain why a run scored without an RBI.” | [Scorekeeping and analytics](skills/baseball-creator/references/scorekeeping-analytics.md) |
| “Turn the same grounder into a recap, a quiz and a video script.” | [Writing, audio, diagrams, video and games](skills/baseball-creator/references/production.md) and [worked examples](skills/baseball-creator/references/examples.md) |
| “Show a left-handed curveball from the stretch and check the replay.” | [Pitch movement and spin](skills/baseball-creator/references/pitch-rendering.md), [glove fit](skills/baseball-creator/references/glove-wear.md) and [optional simulation tools](skills/baseball-creator/references/tools.md) |

## Build and evaluate a baseball assistant

Use [the assistant guide](skills/baseball-creator/references/baseball-assistant.md) for a starter instruction, a sample game record and follow-up questions that change the outcome. A compatible agent reads the instructions and relevant references as it works. No model training or game engine is required. For a custom integration, make the linked guides available to the assistant and store game state in your application.

Use the applicable competition's current rules and local supplements for a live ruling. Ask for missing facts when division, timing or an unseen tag changes the result. Use verified game records for reporting. Keep private team data out of external searches.

Try the [15 review scenarios](skills/baseball-creator/evals/prompts.json) one turn at a time and evaluate the responses against the [separate reviewer key](skills/baseball-creator/evals/answer-key.md). These checks cover explanations, follow-ups, coaching, strategy, scoring and creative output. The automated tests below exercise the optional tools.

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
