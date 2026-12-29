// Timing supplies contact quality; loft is simulated, not another player input.
// Sample once at contact with the game's seeded RNG. Replays use recorded flight.
export function sampleContact(quality, direction, random) {
  quality = Math.max(0, Math.min(1, quality));
  const roll = random(), loft = random();
  const groundChance = .46 - .17 * quality;
  const lineChance = .29 + .26 * quality;
  const flyChance = .13 - .03 * quality;
  let type, launchAngle;
  if (roll < groundChance) { type = 'ground'; launchAngle = -12 + loft * 17; }
  else if (roll < groundChance + lineChance) { type = 'line'; launchAngle = 6 + loft * 11; }
  else if (roll < groundChance + lineChance + flyChance) { type = 'fly'; launchAngle = 23 + loft * 25; }
  else { type = 'popup'; launchAngle = 65 + loft * 12; }
  // Both clubs share the same power. Getting too far under the ball loses energy.
  // These are compressed-field simulation units, not measured baseball speeds.
  const exitSpeed = (18 + quality * 24) * (type === 'popup' ? .65 : 1);
  const radians = launchAngle * Math.PI / 180;
  const horizontal = exitSpeed * Math.cos(radians);
  const velocity = [Math.sin(direction) * horizontal, exitSpeed * Math.sin(radians), -Math.cos(direction) * horizontal];
  const strength = quality >= .8 ? 'Strong contact' : quality >= .5 ? 'Solid contact' : 'Soft contact';
  const flight = { ground: 'Ground ball', line: 'Line drive', fly: 'Fly ball', popup: 'Pop-up' }[type];
  return { quality, type, exitSpeed, launchAngle, velocity, label: `${strength} · ${flight}` };
}
