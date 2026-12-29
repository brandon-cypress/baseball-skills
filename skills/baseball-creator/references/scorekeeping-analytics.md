# Scorekeeping and baseball analytics

Use this guide to keep a book, explain a box score, check a game recap or answer a statistical question. Start with the play the audience cares about. A parent wondering why a hit disappeared needs the scoring decision before the batting average.

## Build a record someone can check

1. Identify the game, teams, competition, rule set and whether the record is live, final or corrected. Follow [Rules and evidence](rules.md) for source handling and disputed calls. The examples below use [2026 Official Baseball Rules, Rule 9](https://mktg.mlbstatic.com/mlb/official-information/2026-official-baseball-rules.pdf#page=118) (OBR). Check the competition's own scoring conventions.
2. Copy each batting order into slots. Track player identity, uniform number and field position separately. When a player enters, mark the inning, count if mid-turn, role and player replaced. Preserve earlier credits. Record defensive switches even when the batting order stays fixed.
3. Keep one event per play, including steals, pickoffs and advances between pitches. Record inning and half, outs, count, batter, pitcher, starting runners, action, defensive touches, umpire ruling, each runner's destination and why, then the new outs and score. Cite a play or clip only for readers authorized to see it. For private footage, use an internal clip ID and timecode in working notes and omit the link from public reports. Keep an unknown value distinct from a recorded zero.
4. Separate the umpire's decision from the scorer's credit. If the runner is safe but the scorekeeper has yet to decide hit or error, report “reached first” and keep the hit total provisional. For a correction, revise the original entry and recalculate affected player lines, pitcher charges, totals and captions.

### Read the marks

Use the supplied scorecard's key. If creating one, define the shorthand. See [MLB's scorecard guide](https://www.mlb.com/official-information/basics/score) and [Little League's scorekeeping guide](https://www.littleleague.org/university/articles/scorekeeping-101/).

| Mark | Read it aloud |
| --- | --- |
| 1, 2, 3, 4, 5, 6 | Pitcher, catcher, first baseman, second baseman, third baseman, shortstop |
| 7, 8, 9 | Left, center, right fielder |
| 6–3, 3U, F8 | Short to first, first baseman unassisted, fly caught in center |
| 1B, 2B, 3B, HR | Single, double, triple, home run in a batting line |
| BB, HBP, K, SH, SF | Walk, hit by pitch, strikeout, sacrifice bunt, sacrifice fly |
| FC, E6, SB, CS | Fielder's choice, error on the shortstop, stolen base, caught stealing |

Draw each advance on the runner's own diamond. Note the play that caused it. If the batter singles and reaches second only because of a throw home, record the single and the separate advance on the throw. Ask where the batter would have stopped without that throw before judging a close case (OBR 9.06).

## Work a half-inning

Fictional example, top of the second, tied 0–0, bases empty. One pitcher works the half. The letters identify batting slots.

| Batter | Record | Runners and outs after the play |
| --- | --- | --- |
| A | BB | A on first, no outs |
| B | 1B to right | A to third, B on first, no outs |
| C | Grounded into a 6–4–3 double play | B forced at second, C retired at first. A touches home legally. Two outs, bases empty |
| D | 2B to left | D on second, two outs |
| E | F8 | Third out. D left on second |

**Why did the run count without a run batted in (RBI)?** The defense made outs one and two. A scored, but OBR 9.04(b) excludes an RBI on this force double play. With one out **before** C batted, the out at first would end the inning and erase the run even if A crossed earlier. D would lead off the next inning.

**Check the totals.** Five completed plate appearances (PA), four at-bats (AB), two hits, three total bases on hits, one walk, one run, zero RBI and one runner left on base (LOB). The defense recorded three putouts. The second baseman and first baseman each earned one on the double play. The shortstop and second baseman each earned an assist. The center fielder made the final putout. The pitcher completed 1.0 inning with one earned run.

For an ordinary half starting empty, check `PA = runs + team LOB + opposing putouts`. Here `5 = 1 + 1 + 3`. Never sum individual hitters' stranded-runner totals to find team LOB. Account separately for any runner placed on base by rule. Check the official box under OBR 9.03(c). A caught stealing that ends a half during an unfinished turn gives the hitter no [plate appearance](https://www.mlb.com/glossary/standard-stats/plate-appearance) for that turn.

## Resolve common scoring questions

- **Hit, error or choice?** On a grounder, ask whether ordinary effort would have produced an out. A diving attempt that falls short can still be a hit. A routine misplay that lets the batter reach can be an error. If the defense forces a preceding runner, the batter gets an AB and no hit. If the throw there fails, consider whether first was attainable with ordinary effort (OBR 9.05, 9.12).
- **What allowed the advance?** Check defensive indifference and the timing of the runner's break. A lone runner breaks for second before delivery on a steal attempt. The pitch gets away and the runner stops at second. Credit the steal alone. If the loose pitch lets that runner take third too, add a wild pitch or passed ball for the extra base. Use ordinary effort to judge whether the catcher should have controlled the pitch. A third strike can yield both a strikeout and a runner safely on first (OBR 9.07, 9.13, 9.15).
- **Who allowed the run?** Preserve inherited runners across pitching changes. For earned runs, reconstruct the inning without errors and passed balls. A wild pitch remains part of that reconstruction. Check OBR 9.16 for inherited counts, replacement runners on fielder's choices and separate team and relief-pitcher calculations. Mark earned runs unresolved if the sequence is incomplete.

## Calculate from totals

Sum opportunities and outcomes before dividing. Round once for display. If the denominator is zero, show an undefined rate. Keep the period, competition and sample visible.

| Question | Calculation |
| --- | --- |
| How often did the batter hit safely per [at-bat](https://www.mlb.com/glossary/standard-stats/at-bat)? | Batting average = hits / AB |
| How often did the batter reach by hit, walk or hit pitch? | [OBP](https://www.mlb.com/glossary/standard-stats/on-base-percentage) = (hits + BB + HBP) / (AB + BB + HBP + SF). Sacrifice bunts stay out of both terms. |
| How many bases did hits produce per AB? | [SLG](https://www.mlb.com/glossary/standard-stats/slugging-percentage) = (singles + 2 × doubles + 3 × triples + 4 × home runs) / AB. [OPS](https://www.mlb.com/glossary/standard-stats/on-base-plus-slugging) adds OBP and SLG. |
| What did the pitcher allow? | Store innings pitched as outs. MLB [ERA](https://www.mlb.com/glossary/standard-stats/earned-run-average) = 27 × earned runs / outs. [WHIP](https://www.mlb.com/glossary/standard-stats/walks-and-hits-per-inning-pitched) = 3 × (walks + hits allowed) / outs. Confirm the local ERA inning standard. |

The example offense hit .500 with a .600 OBP and .750 SLG, yielding 1.350 OPS. For a separate pitching line of 5.2 innings, two earned runs, four hits and two walks, use 17 outs. ERA is 54/17 = 3.18 and WHIP is 18/17 = 1.06.

## Explain advanced numbers

- [wOBA](https://www.mlb.com/glossary/advanced-stats/weighted-on-base-average) weights offensive events by run value. Use the season's coefficients and treatment of intentional walks. [wRC+](https://www.mlb.com/glossary/advanced-stats/weighted-runs-created-plus) adjusts for context including park and league. A 120 indicates offensive production per opportunity about 20% above league average.
- [FIP](https://www.mlb.com/glossary/advanced-stats/fielding-independent-pitching) focuses on strikeouts, walks, hit batters and home runs. Use the appropriate season constant. A gap from ERA invites a look at contact, defense and sequencing. It cannot establish a cause by itself.
- For MLB Statcast, six of 15 tracked batted balls at or above 95 mph give a [hard-hit rate](https://www.mlb.com/glossary/statcast/hard-hit-rate) of 40%. A [barrel](https://www.mlb.com/glossary/statcast/barrel) also depends on launch angle. An [xBA](https://www.mlb.com/glossary/statcast/expected-batting-average) of .700 on a caught liner describes how often comparable contact became a hit. The out stays in the book.

Report tracking coverage and missing measurements. Avoid applying professional thresholds to children. For a youth practice, count observable opportunities such as eight accurate cutoff throws in ten attempts. Show the next drill and compare under similar conditions.
