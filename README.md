# Baseball Creator

**Give your AI a working knowledge of baseball.**

Baseball Creator helps you build an AI assistant that understands the rules of baseball, how players move and the decisions they make throughout a game.

Use it to plan practices, explain difficult calls, write baseball articles, create instructional videos or build a baseball video game.

## What does it know about baseball?

**Rules and strategy**

Why was the runner safe when the throw beat him to second? Who covers third when the shortstop goes out for a cutoff? How does the defense change with runners on first and third?

**Player mechanics**

From a pitcher's windup to an outfielder's crow hop, Baseball Creator helps your AI understand how players move. It covers throwing, hitting, fielding, baserunning, bunting and the differences between right-handed and left-handed players.

**Pitch movement and ball physics**

A fastball has backspin. A curveball has forward spin. A knuckleball barely rotates. These details matter when you're explaining a pitch, producing an animation or building a simulation.

**Coaching and player development**

Build practice plans that keep players moving. Create drills that teach players to read situations, make decisions and get plenty of repetitions.

**Baseball content and game development**

Create articles, diagrams, videos, interactive lessons and playable baseball experiences with consistent rules, realistic player movements and accurate game situations.

## Try asking your AI

> I've got 12 players, two coaches and 20 minutes. Create an infield drill where we have to make 21 consecutive outs without players standing in line.

> Create a slow-motion video of a left-handed pitcher throwing a curveball from the stretch. Show the grip, release, spin and break.

> Build an interactive baseball game that teaches young players when to throw home and when to hit the cutoff.

> Explain the infield fly rule to a nine-year-old using a diagram.

## Built for anyone who loves baseball

If you're coaching your first team, developing a baseball game or creating content for fans, Baseball Creator gives your AI the baseball knowledge to help you get the details right.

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

[Read the instructions for AI agents](skills/baseball-creator/SKILL.md#instructions-for-ai-agents).

Use [the assistant guide](skills/baseball-creator/references/baseball-assistant.md) for a starter instruction, a sample game record and follow-up questions that change the outcome. A compatible agent reads the instructions and relevant references as it works. No model training or game engine is required. For a custom integration, make the linked guides available to the assistant and store game state in your application.

Use the applicable competition's current rules and local supplements for a live ruling. Ask for missing facts when division, timing or an unseen tag changes the result. Use verified game records for reporting. Keep private team data out of external searches.

Try the [16 review scenarios](skills/baseball-creator/evals/prompts.json) one turn at a time and evaluate the responses against the [separate reviewer key](skills/baseball-creator/evals/answer-key.md). These checks cover explanations, follow-ups, coaching, strategy, scoring and creative output. The automated tests below exercise the optional tools.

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
