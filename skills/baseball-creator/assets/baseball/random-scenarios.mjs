// Shuffle complete baseball situations; randomization never creates a pitch with three outs.
export const SCENARIO_LABELS = { grounder: 'Ground ball', outfield: 'Outfield ball', bunt: 'Bunt', squeeze: 'Squeeze bunt', steal: 'Steal', 'inning-over': 'Three outs — switch sides' };
export const SCENARIO_HINTS = {
  grounder: 'The ball traveled along the ground to an infielder. Read the force plays before throwing.',
  outfield: 'The ball reached the outfield. Find the lead runner, cutoff and receiving base.',
  bunt: 'The batter deadened the ball in front of the plate. Read the corner coverage and available out.',
  squeeze: 'The batter bunted while the runner from third broke for home. Decide whether there is a play at the plate.',
  steal: 'The runner broke for second on a pitch that was not hit. The catcher needs a receiver and a tag.',
  'inning-over': 'Three outs end the half-inning. The teams change sides; there is no next pitch in this half.',
};
export const RANDOM_TEMPLATES = [
  { id: 'ground-ss', kind: 'grounder', velocity: [-12, 0, -31] },
  { id: 'ground-second', kind: 'grounder', velocity: [12, 0, -31] },
  { id: 'ground-third', kind: 'grounder', velocity: [-23, 0, -27] },
  { id: 'ground-first', kind: 'grounder', velocity: [22, 0, -29] },
  { id: 'comebacker', kind: 'grounder', velocity: [0, 0, -32] },
  { id: 'left-field', kind: 'outfield', velocity: [-38, 8, -43] },
  { id: 'right-field', kind: 'outfield', velocity: [38, 8, -43] },
  { id: 'center-field', kind: 'outfield', velocity: [0, 10, -70] },
  { id: 'bunt-left', kind: 'bunt', velocity: [-3, 1.3, -6] },
  { id: 'bunt-right', kind: 'bunt', velocity: [3, 1.3, -8] },
  { id: 'squeeze', kind: 'squeeze', velocity: [3, 1.3, -8] },
  { id: 'steal-second', kind: 'steal' },
  { id: 'three-outs', kind: 'inning-over' },
];
export function drawScenario(bag, draw, previousId = null) {
  if (!bag.length) {
    bag.push(...RANDOM_TEMPLATES.map(t => t.id));
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(draw() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    if (bag.at(-1) === previousId) [bag[0], bag[bag.length - 1]] = [bag.at(-1), bag[0]];
  }
  const id = bag.pop(); const template = RANDOM_TEMPLATES.find(t => t.id === id);
  const choose = values => values[Math.floor(draw() * values.length)];
  let mask = Math.floor(draw() * 8), outs = Math.floor(draw() * 3);
  if (template.kind === 'bunt') { mask = choose([1, 2, 3]); outs %= 2; }
  if (template.kind === 'squeeze') { mask = choose([4, 5, 6, 7]); outs %= 2; }
  if (template.kind === 'steal') mask = choose([1, 5]);
  if (template.kind === 'inning-over') outs = 3;
  return { ...template, velocity: template.velocity ? [...template.velocity] : null, bases: [1, 2, 4].map(bit => Boolean(mask & bit)), outs, half: draw() < .5 ? 0 : 1, identified: false, attempts: 0, feedback: '' };
}
