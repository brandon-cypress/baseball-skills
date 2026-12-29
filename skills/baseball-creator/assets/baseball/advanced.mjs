// Arcade training choices, not measured pitch speeds or player evaluations.
// Rows run from the top of the strike zone down, as seen by the batter.
const ROWS = ['High', 'Middle', 'Low'];
const COLUMNS = ['left', 'center', 'right'];
export const STRIKE_ZONES = Object.freeze(Array.from({ length: 9 }, (_, index) => {
  const row = Math.floor(index / 3), column = index % 3;
  return Object.freeze({ id: index + 1, row, column, label: `${ROWS[row]} ${COLUMNS[column]}`, target: Object.freeze([(column - 1) * .62, 2.05 - row * .55, 0]) });
}));

const FOUR_STRIKE_ZONES = Object.freeze(Array.from({ length: 4 }, (_, index) => {
  const row = Math.floor(index / 2), column = index % 2;
  return Object.freeze({ id: index + 1, row, column, label: `${row === 0 ? 'High' : 'Low'} ${column === 0 ? 'left' : 'right'}`, target: Object.freeze([-.95 + (column + .5) * 1.9 / 2, 2.35 - (row + .5) * 1.7 / 2, 0]) });
}));

export function getStrikeZones(zoneCount = 9) { return zoneCount === 4 ? FOUR_STRIKE_ZONES : STRIKE_ZONES; }
export function getZoneGridSize(zoneCount = 9) { return zoneCount === 4 ? 2 : 3; }

export const PITCH_TYPES = Object.freeze({
  fastball: Object.freeze({ label: 'Fastball', slow: 72, fast: 88, slowDuration: 1.35, fastDuration: .95, arc: .12, cue: 'Backspin limits the drop.' }),
  curveball: Object.freeze({ label: 'Curveball', slow: 55, fast: 65, slowDuration: 1.75, fastDuration: 1.5, arc: .68, cue: 'Topspin adds drop.' }),
  changeup: Object.freeze({ label: 'Change-up', slow: 42, fast: 52, slowDuration: 2.15, fastDuration: 1.9, arc: .35, cue: 'Watch it fade arm-side.' }),
  slider: Object.freeze({ label: 'Slider', slow: 66, fast: 78, slowDuration: 1.45, fastDuration: 1.15, arc: .28, cue: 'Watch it break glove-side.' }),
  knuckleball: Object.freeze({ label: 'Knuckleball', slow: 38, fast: 48, slowDuration: 2.3, fastDuration: 2, arc: .42, cue: 'Still seams, uneven drift.' }),
});

export function pitchProfile(type = 'fastball', speedChoice = 'slow') {
  const key = Object.hasOwn(PITCH_TYPES, type) ? type : 'fastball';
  const profile = PITCH_TYPES[key], fast = speedChoice === 'fast';
  return { type: key, label: profile.label, velocity: profile[fast ? 'fast' : 'slow'], duration: profile[fast ? 'fastDuration' : 'slowDuration'], arc: profile.arc };
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
// Timing is a fraction of the displayed green window, not the whole pitch.
export const ADVANCED_TIMING = Object.freeze({ greenStartZ: -2.8, greenEndZ: .8, tooEarlyEnd: .2, powerStart: .6, powerEnd: .85 });
const TIMING_EPSILON = 1e-9;
export function advancedTiming(tapZ) {
  const position = Number.isFinite(tapZ) ? (tapZ - ADVANCED_TIMING.greenStartZ) / (ADVANCED_TIMING.greenEndZ - ADVANCED_TIMING.greenStartZ) : -Infinity;
  return { position, tooEarly: position < ADVANCED_TIMING.tooEarlyEnd - TIMING_EPSILON, power: position >= ADVANCED_TIMING.powerStart - TIMING_EPSILON && position <= ADVANCED_TIMING.powerEnd + TIMING_EPSILON, inGreen: position >= -TIMING_EPSILON && position <= 1 + TIMING_EPSILON };
}
// Kept for callers that use contact-quality visuals; advanced outcomes use timing.
export const PERFECT_CONTACT_QUALITY = .94;
// Explicit nine-zone near misses. The corrected 8/5 pair overrides its vertical award.
export const WEAK_CONTACT_PAIRS = Object.freeze([
  [2, 1], [5, 4], [8, 7], [3, 1], [3, 2], [8, 4], [8, 5], [9, 7], [9, 8],
].map(pair => Object.freeze(pair)));
export const FOUR_ZONE_WEAK_CONTACT_PAIRS = Object.freeze([[2, 1], [4, 3]].map(pair => Object.freeze(pair)));
export const WEAK_SINGLE_CHANCES = Object.freeze({ gold: .75, green: .35, red: .05 });
function weakTimingBand(timing) {
  if (timing < ADVANCED_TIMING.tooEarlyEnd - TIMING_EPSILON) return 'red';
  return timing >= ADVANCED_TIMING.powerStart - TIMING_EPSILON && timing <= ADVANCED_TIMING.powerEnd + TIMING_EPSILON ? 'gold' : 'green';
}

export function zoneMatch({ aimZone, pitchZone, zoneCount = 9, battingHand = 'right' }) {
  const zones = getStrikeZones(zoneCount);
  const aim = zones.find(zone => zone.id === aimZone);
  const pitch = zones.find(zone => zone.id === pitchZone);
  if (!aim || !pitch) return null;
  // Mirror both columns while leaving the selected zone numbers and rows intact.
  const columns = getZoneGridSize(zoneCount);
  const lookupId = zone => battingHand === 'left' ? (zone.row + 1) * columns - zone.column : zone.id;
  const guessId = lookupId(aim), pitchId = lookupId(pitch);
  const pairs = zones.length === 4 ? FOUR_ZONE_WEAK_CONTACT_PAIRS : WEAK_CONTACT_PAIRS;
  const weak = pairs.some(([guess, target]) => guess === guessId && target === pitchId);
  const under = aim.row - pitch.row;
  return { weak, under, eligible: weak || aim.column === pitch.column && Math.abs(under) <= 1 };
}

// Zone decisions and the displayed green timing window determine arcade awards.
// Invalid guesses consume no randomness and are checked only once per swing.
export function zoneContact({ aimZone, pitchZone, zoneCount = 9, battingHand = 'right', quality, timing = .5, direction = 0, random = () => .5 }) {
  const match = zoneMatch({ aimZone, pitchZone, zoneCount, battingHand });
  if (!Number.isFinite(timing) || !match?.eligible) return null;
  const { weak, under } = match;
  if (weak ? timing < -TIMING_EPSILON || timing > 1 + TIMING_EPSILON : timing < ADVANCED_TIMING.tooEarlyEnd - TIMING_EPSILON) return null;
  quality = clamp(Number.isFinite(quality) ? quality : 0, 0, 1);
  direction = clamp(Number.isFinite(direction) ? direction : 0, -.65, .65);
  const perfect = !weak && timing >= ADVANCED_TIMING.powerStart - TIMING_EPSILON && timing <= ADVANCED_TIMING.powerEnd + TIMING_EPSILON;
  const guaranteedBases = weak ? 0 : under === 0 ? perfect ? 4 : 1 : perfect ? 2 : 0;
  const loft = clamp(random(), 0, 1);
  let type, launchAngle, exitSpeed, label;
  if (weak) {
    type = 'ground'; launchAngle = -4 - loft * 6; exitSpeed = 12 + quality * 6;
    label = `Weak contact · Guess ${aimZone}, pitch ${pitchZone} · Fieldable ground ball`;
  } else if (under === 0) {
    type = perfect ? 'fly' : 'line';
    launchAngle = perfect ? 28 + loft * 7 : 7 + loft * 6;
    exitSpeed = perfect ? 44 : 30 + quality * 5;
    label = perfect ? 'Exact zone · 60–85% timing · Home-run power' : 'Exact zone · Guaranteed base hit';
  } else if (under === 1) {
    type = 'popup';
    launchAngle = perfect ? 44 + loft * 8 : 68 + loft * 9;
    exitSpeed = perfect ? 32 : 18 + quality * 11;
    label = perfect ? 'One zone under · 60–85% timing · Power-window double' : 'One zone under · Pop fly';
  } else {
    type = 'ground';
    launchAngle = perfect ? -8 + loft * 6 : -10 + loft * 9;
    exitSpeed = perfect ? 30 : 20 + quality * 17;
    label = perfect ? 'One zone above · 60–85% timing · Power-window double' : 'One zone above · Ground ball';
  }
  const originalContactType = type;
  if (guaranteedBases === 2) {
    // Both vertical power awards must visibly split the outfield before the double resolves.
    type = 'line'; launchAngle = 19 + loft * 2; exitSpeed = 34;
    direction = (direction < 0 || direction === 0 && loft < .5 ? -1 : 1) * .34;
    label += ' · Outfield gap';
  }
  const radians = launchAngle * Math.PI / 180;
  const horizontal = exitSpeed * Math.cos(radians);
  const velocity = [Math.sin(direction) * horizontal, exitSpeed * Math.sin(radians), -Math.cos(direction) * horizontal];
  const band = weak ? weakTimingBand(timing) : null;
  return { quality, type, originalContactType, exitSpeed, launchAngle, velocity, label, aimZone, pitchZone, zoneCount: getStrikeZones(zoneCount).length, timing, guaranteedBases, perfect, weak, ...(weak ? { weakTimingBand: band, weakSingleChance: WEAK_SINGLE_CHANCES[band] } : {}), ...(guaranteedBases === 2 ? { awardTrajectory: 'outfield-double' } : {}) };
}

export const REWARD_CATCH_CHANCES = Object.freeze({ 2: .2, 4: .25 });
// Decide once when advanced power contact is created. Forecasts and replay use
// this stored result; the replacement flight still needs a real air catch.
export function sampleRewardCatch(contact, random) {
  const sourceBases = contact?.guaranteedBases;
  if (![4, 9].includes(contact?.zoneCount) || ![2, 4].includes(sourceBases)) return { contact, rewardCatch: null };
  const chance = REWARD_CATCH_CHANCES[sourceBases], roll = random(), converted = roll < chance;
  const rewardCatch = { sourceBases, chance, roll, converted, sourceAward: { bases: sourceBases, type: contact.type, originalContactType: contact.originalContactType, label: contact.label, velocity: [...contact.velocity], timing: contact.timing, awardTrajectory: contact.awardTrajectory || null } };
  if (!converted) return { contact, rewardCatch };
  const direction = Math.atan2(contact.velocity[0], -contact.velocity[2]);
  // A robbed home run must carry all the way to the inner edge of the wall
  // (radius61; the rendered fence is62). Keep converted doubles as grass catches.
  const launchAngle = sourceBases === 4 ? 45 : 60, exitSpeed = sourceBases === 4 ? 33.6 : 28;
  const radians = launchAngle * Math.PI / 180, horizontal = exitSpeed * Math.cos(radians);
  const velocity = [Math.sin(direction) * horizontal, exitSpeed * Math.sin(radians), -Math.cos(direction) * horizontal];
  const replacement = { ...contact, type: 'fly', launchAngle, exitSpeed, velocity, guaranteedBases: 0, label: 'Power contact · Outfield fly' };
  delete replacement.awardTrajectory;
  return { contact: replacement, rewardCatch };
}

export const GAP_SINGLE_CHANCE = .25;
// Called only for ordinary sampled contact, once before the defense plans its movement.
export function sampleGapSingle(contact, random) {
  if (!contact || contact.guaranteedBases || contact.weakSingleResolved || !(contact.weak || ['ground', 'popup'].includes(contact.type))) return contact;
  const timedWeak = contact.weak && (contact.zoneCount === 4 || contact.zoneCount === 9);
  if (timedWeak && (!Number.isFinite(contact.timing) || contact.timing < -TIMING_EPSILON || contact.timing > 1 + TIMING_EPSILON)) return contact;
  const chance = timedWeak ? WEAK_SINGLE_CHANCES[weakTimingBand(contact.timing)] : GAP_SINGLE_CHANCE;
  const roll = random(), gapSingle = roll < chance;
  const sampled = { ...contact, gapSingleChance: chance, gapSingleRoll: roll, gapSingle, originalContactType: contact.originalContactType || contact.type, ...(timedWeak ? { weakSingleResolved: true, weakSingleMiss: !gapSingle } : {}) };
  if (!gapSingle) return sampled;
  const bloop = contact.type === 'popup', side = roll < chance / 2 ? -1 : 1;
  const launchAngle = bloop ? 30 : 2, exitSpeed = bloop ? 30 : 24.5, direction = side * (bloop ? .3 : side < 0 ? .46 : .35);
  const radians = launchAngle * Math.PI / 180, horizontal = exitSpeed * Math.cos(radians);
  const velocity = [Math.sin(direction) * horizontal, exitSpeed * Math.sin(radians), -Math.cos(direction) * horizontal];
  return { ...sampled, type: bloop ? 'popup' : 'ground', launchAngle, exitSpeed, velocity, guaranteedBases: 1, perfect: false, awardTrajectory: 'gap-single', label: `Gap single · ${bloop ? 'Bloop drops between the outfielders' : 'Ground ball finds the infield gap'}` };
}

// A golden-window fly out carries to the outfield. Call only when the original
// defensive read is in the infield, after the existing single/award decision.
// Reuse its direction without drawing again, so this changes flight, not odds.
export function outfieldPopupOnGold(contact, timing) {
  if (!contact || contact.guaranteedBases || !['popup', 'fly'].includes(contact.type) || !Number.isFinite(timing) || weakTimingBand(timing) !== 'gold') return contact;
  const direction = Math.atan2(contact.velocity[0], -contact.velocity[2]);
  const launchAngle = 60, exitSpeed = 28, radians = launchAngle * Math.PI / 180;
  const horizontal = exitSpeed * Math.cos(radians);
  const velocity = [Math.sin(direction) * horizontal, exitSpeed * Math.sin(radians), -Math.cos(direction) * horizontal];
  return { ...contact, type: 'popup', originalContactType: contact.originalContactType || contact.type, timing, launchAngle, exitSpeed, velocity, outfieldPopup: true, label: 'Pop fly · Outfield' };
}
