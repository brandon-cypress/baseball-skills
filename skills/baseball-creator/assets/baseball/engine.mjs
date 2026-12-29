// Deterministic arcade simulation. Coordinates are illustrative, not measured baseball speeds.
import { BASES, FIELDERS, DEFENSIVE_DRILLS, readBattedBall, predictBall, planDefense, advanceBall, BASE_NAMES } from './defense.mjs';
import { drawScenario, SCENARIO_LABELS, SCENARIO_HINTS } from './random-scenarios.mjs';
import { sampleContact } from './hitting.mjs';
import { getStrikeZones, PITCH_TYPES, pitchProfile, zoneContact, zoneMatch, sampleGapSingle, sampleRewardCatch, outfieldPopupOnGold, advancedTiming, ADVANCED_TIMING } from './advanced.mjs';
import { MANUAL_DEFENSE, selectManualDefender, manualDefenseActive, manualDefenseEnabled, initializeManualDefense, moveManualDefender, refreshManualAvailability, taggableRunner, pathPosition, pathTime } from './manual-defense.mjs';
import { BATTING_ROSTER, beginBatterAppearance, currentBatterIdentity } from './batter-identity.mjs';
import { currentPitcher } from './pitcher-identity.mjs';
export { BASES, FIELDERS };
export const PLAYER_ROSTER = BATTING_ROSTER;
export const CLUBS = {
  'navy': { name: 'Navy', color: 0x142b4f, uniform: 'Navy blue', contact: 1.2, speed: 5.6, lineup: PLAYER_ROSTER },
  silver: { name: 'Silver', color: 0xb9bec6, uniform: 'Silver', contact: 1.02, speed: 5.1, lineup: PLAYER_ROSTER },
};
export function opponentClub(g) { return CLUBS[g.club === 'navy' ? 'silver' : 'navy']; }
export function batterName(g, half = g.half) {
  const club = half === 1 ? g.club === 'navy' ? 'silver' : 'navy' : g.club;
  const lineup = g.lineups?.[club] || PLAYER_ROSTER;
  return lineup[(g.batter?.[half] || 0) % lineup.length];
}
function shuffledRoster(seed, salt) {
  const lineup = [...PLAYER_ROSTER]; let state = (seed ^ salt) >>> 0;
  // A separate stream keeps presentation choices out of the gameplay RNG.
  for (let index = lineup.length - 1; index > 0; index--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const other = Math.floor(state / 4294967296 * (index + 1));
    [lineup[index], lineup[other]] = [lineup[other], lineup[index]];
  }
  return lineup;
}
export const GAME_LENGTHS = [1, 3, 5, 7, 9];
export const HITTING_LEVELS = { easy: [1.65], medium: [1.65, 1.4], hard: [1.65, 1.4, 1.0] };
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const distance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);
// The compressed field needs separate long-throw timing so an outfield hit
// does not play like a short infield feed. These are simulation units, not mph.
const OUTFIELD_THROW_SPEED = 18;
const OUTFIELD_TRANSFER = .35;
const OUTFIELD_TAG_DURATION = .45;
const ARCADE_RUNNER_WINDOW = 2.5;
export const INFIELD_INTERCEPTION_CHANCE = .3;
// Decide only after the original contact/award and outfield read. Retained
// hits keep their exact trajectory; intercepted hits become ordinary playable
// grounders. Replays use these booleans and never draw again.
export function sampleInfieldInterception(contact, random, { outfield = false, earnedBases = 0 } = {}) {
  if (!contact || contact.infieldInterceptionResolved || !outfield || ![1, 2].includes(earnedBases)
    || (contact.originalContactType || contact.type) !== 'ground' || contact.weakSingleMiss
    || !(contact.type === 'ground' || contact.type === 'line' && contact.guaranteedBases === 2 && contact.awardTrajectory === 'outfield-double')
    || !Array.isArray(contact.velocity) || contact.velocity.length !== 3 || !contact.velocity.every(Number.isFinite)) return contact;
  const intercepted = random() < INFIELD_INTERCEPTION_CHANCE;
  const sampled = { ...contact, infieldInterceptionResolved: true, infieldIntercepted: intercepted, infieldSourceBases: earnedBases };
  if (!intercepted) return sampled;
  // A low hop along the existing side of the field is reachable by the normal
  // infield read/pursuit, rather than teleporting a defender into an outfield gap.
  const direction = clamp(Math.atan2(contact.velocity[0], -contact.velocity[2]), -.75, .75);
  const horizontalSpeed = 32, verticalSpeed = -1.4;
  Object.assign(sampled, {
    originalContactType: 'ground', type: 'ground', guaranteedBases: 0, gapSingle: false,
    exitSpeed: Math.hypot(horizontalSpeed, verticalSpeed), launchAngle: Math.atan2(verticalSpeed, horizontalSpeed) * 180 / Math.PI,
    velocity: [Math.sin(direction) * horizontalSpeed, verticalSpeed, -Math.cos(direction) * horizontalSpeed],
    label: 'Ground ball · The infielder has a play',
  });
  delete sampled.awardTrajectory;
  return sampled;
}
export const PITCH_WINDUP_DURATION = .55;
// Both deliveries land on whole 120 Hz ticks. The flight clock still starts
// at release so velocities, swing windows and replay offsets stay identical.
export const ARCADE_DELIVERY_SECONDS = Object.freeze({ windup: 1.65, stretch: .95 });
export const UMPIRE_CALL_DURATION = .7;
export const LEAD_OFF_DURATION = 1.05;
function releaseClock(game) {
  // Freeze the arm at the start of the delivery. Flight, spin and review all
  // read the same hand even after a substitution or a change of sides.
  const pitcher = currentPitcher(game);
  const clock = { pitcherId: pitcher.id, hand: pitcher.handedness, windupDuration: PITCH_WINDUP_DURATION, windupElapsed: 0, released: false, flightElapsed: 0 };
  // Solo and server-created Arcade games both enable runner control. Lock
  // the delivery when the pitch starts, before any play can change the bases.
  if (game.runnerControl) {
    clock.delivery = game.bases.some(Boolean) ? 'stretch' : 'windup';
    clock.windupDuration = ARCADE_DELIVERY_SECONDS[clock.delivery];
  }
  return clock;
}
function random(g) { g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0; return g.seed / 4294967296; }
function fielders() { return Object.fromEntries(Object.entries(FIELDERS).map(([id, pos]) => [id, [...pos]])); }
// An occupied base can have an unknown runner in a drill or older saved game.
function baseRunnerCharacterId(g, base) {
  return g.baseRunnerCharacterIds?.[base - 1] ?? null;
}
function setBases(g, bases, characterIds = []) {
  g.bases = bases;
  g.baseRunnerCharacterIds = bases.map((occupied, index) => occupied ? characterIds[index] ?? null : null);
}
export function createGame({ seed = 4319, club = 'navy', guided = false, manualSwing = false, advanced = false, zoneCount = 9, difficulty = 'easy', innings = 1, practice = null, mode = 'inning', networked = false, manualFielding = false, manualFieldingHalf = null, runnerControl = false } = {}) {
  const drill = DEFENSIVE_DRILLS.find(d => d.id === practice);
  const g = { mode: mode === 'random' ? 'random' : 'inning', practice: mode === 'random' ? null : drill?.id || null, scenario: null, scenarioBag: [], scenarioNumber: 0, reads: { identified: 0, firstTry: 0 }, seed: seed >>> 0, guided: guided || mode === 'random', club: CLUBS[club] ? club : 'navy', phase: 'ready', half: drill ? 1 : 0, score: [0, 0], outs: drill?.outs || 0, balls: 0, strikes: 0, bases: drill ? [...drill.bases] : [false, false, false], batter: [0, 0], fielders: fielders(), ball: [0, 1.6, -14], runners: [], camera: 'bat', event: null, pitch: null, play: null, elapsed: 0, swingTime: 0, umpireTime: 0, umpireDuration: UMPIRE_CALL_DURATION, stats: { contact: 0, strikeouts: 0, smartThrows: 0, stealsStopped: 0, dives: 0 }, log: [] };
  g.baseRunnerCharacterIds = [null, null, null];
  if(networked===true)g.networked=true;
  if (manualFielding === true && (networked === true || [0, 1].includes(manualFieldingHalf))) {
    g.manualFielding = true;
    if (!g.networked) g.manualFieldingHalf = manualFieldingHalf;
  }
  if (runnerControl === true && g.mode === 'inning' && !drill) {
    g.runnerControl = true;
    g.runnerCommand = 'hold';
  }
  g.lineups = { 'navy': shuffledRoster(g.seed, 0x57455354), silver: shuffledRoster(g.seed, 0x53454157) };
  g.advanced = Boolean(advanced && g.mode === 'inning' && !drill);
  g.zoneCount = g.advanced && zoneCount === 4 ? 4 : 9;
  g.aimZone = null; g.targetZone = g.zoneCount === 4 ? 1 : 5; g.pitchType = 'fastball';
  g.manualSwing = Boolean((manualSwing || g.advanced) && g.mode === 'inning' && !drill);
  g.inning = 1; g.innings = g.mode === 'inning' && !drill && GAME_LENGTHS.includes(innings) ? innings : 1;
  g.difficulty = g.manualSwing && Object.hasOwn(HITTING_LEVELS, difficulty) ? difficulty : 'easy';
  if (g.mode === 'random') prepareScenario(g);
  beginBatterAppearance(g);
  armLeadOff(g);
  return g;
}
function armLeadOff(g) {
  const ready = g.phase === 'ready';
  g.leadOff = { elapsed: 0, duration: LEAD_OFF_DURATION, sequence: (g.leadOff?.sequence || 0) + (ready ? 1 : 0), bases: [...g.bases], active: ready && g.bases.some(Boolean) };
}
function leadProgress(g, base) { return base > 0 && g.leadOff?.bases[base - 1] ? clamp(g.leadOff.elapsed / g.leadOff.duration, 0, 1) : 0; }
function prepareScenario(g) {
  const scenario = drawScenario(g.scenarioBag, () => random(g), g.scenario?.id);
  g.scenario = scenario; g.scenarioNumber++; g.half = scenario.half; g.outs = scenario.outs; setBases(g, [...scenario.bases]);
  g.score = [0, 0]; g.balls = 0; g.strikes = 0; g.swingTime = 0;
  if (scenario.kind === 'inning-over') { g.phase = 'identify'; g.camera = 'field'; g.runners = g.bases.flatMap((occupied, i) => occupied ? [{ from: i + 1, to: i + 1, characterId: null, pos: [...BASES[i + 1]] }] : []); }
}
export function needsScenarioRead(g) {
  return Boolean(g.mode === 'random' && !g.scenario.identified && (g.phase === 'identify' || ['field', 'steal'].includes(g.phase) && g.play?.possession));
}
export function identifyScenario(g, answer) {
  if (!needsScenarioRead(g) || !Object.hasOwn(SCENARIO_LABELS, answer)) return false;
  const scenario = g.scenario; scenario.attempts++;
  if (answer !== scenario.kind) { scenario.feedback = `Try again. ${SCENARIO_HINTS[scenario.kind]}`; return false; }
  scenario.identified = true; g.reads.identified++; if (scenario.attempts === 1) g.reads.firstTry++;
  scenario.feedback = `${SCENARIO_LABELS[scenario.kind]}. ${SCENARIO_HINTS[scenario.kind]}`;
  if (scenario.kind === 'inning-over') result(g, 'CHANGE SIDES', scenario.feedback);
  return true;
}
export function forceTargets(bases) { return [1, ...(bases[0] ? [2] : []), ...(bases[0] && bases[1] ? [3] : []), ...(bases.every(Boolean) ? [4] : [])]; }
export function awardWalk(bases) {
  const next = [...bases]; let run = 0;
  if (next[0]) { if (next[1]) { if (next[2]) run = 1; next[2] = true; } next[1] = true; }
  next[0] = true; return { bases: next, runs: run };
}
export function advanceRunners(bases, steps, retired = null) {
  const next = [false, false, false]; let runs = 0;
  for (let from = 3; from >= 0; from--) {
    if (from > 0 && !bases[from - 1]) continue;
    if (from === retired) continue;
    const to = from + steps;
    if (to >= 4) runs++; else next[to - 1] = true;
  }
  return { bases: next, runs };
}
function resetCount(g) { if(!g.batterIdentity)beginBatterAppearance(g); g.balls = 0; g.strikes = 0; g.batter[g.half]++; }
function result(g, title, note, kind = 'neutral', close = false, tag = false) {
  g.phase = 'result'; g.event = { title, note, kind, close, tag };
  if (g.runnerControl) clearRunnerOrder(g);
  if (g.camera !== 'bat') g.leadOff.active = false;
  g.umpireTime = kind === 'strike' || /^STRIKE THREE/.test(title) ? g.umpireDuration : 0;
  g.log.push({ title, note, half: g.half, inning: g.inning }); if (g.log.length > 8) g.log.shift();
}
export function gameIsOver(g) {
  if (g.mode === 'random' || g.practice || g.inning < g.innings) return false;
  return g.half === 1 ? g.outs >= 3 || g.score[1] > g.score[0] : g.outs >= 3 && g.score[1] > g.score[0];
}
export function nextPlay(g) {
  if (g.phase !== 'result' && g.phase !== 'ready') return;
  g.umpireTime = 0;
  if (g.mode === 'random') {
    if (g.phase !== 'result') return;
    resetField(g); prepareScenario(g); beginBatterAppearance(g); armLeadOff(g); return;
  }
  if (g.practice) { const d = DEFENSIVE_DRILLS.find(d => d.id === g.practice); g.outs = d.outs; setBases(g, [...d.bases]); g.balls = 0; g.strikes = 0; }
  if (gameIsOver(g)) { g.phase = 'final'; g.leadOff.active = false; return; }
  if (g.outs >= 3) {
    if (g.half === 1) g.inning++;
    g.half = 1 - g.half; g.outs = 0; setBases(g, [false, false, false]); g.balls = 0; g.strikes = 0;
  }
  resetField(g);
  beginBatterAppearance(g);
  armLeadOff(g);
}
function resetField(g) { g.phase = 'ready'; g.camera = 'bat'; g.fielders = fielders(); g.ball = [0, 1.6, -14]; g.runners = []; g.event = null; g.play = null; g.pitch = null; g.elapsed = 0; g.baseRunnerCharacterIds ??= [null, null, null]; if (g.advanced) g.aimZone = null; }
export function chooseZone(g, zone, role) {
  if (!g.advanced || g.phase !== 'ready' || !getStrikeZones(g.zoneCount).some(item => item.id === zone)) return false;
  if(g.networked&&role!==undefined&&role!=='batter'&&role!=='pitcher')return false;
  const batting=g.networked&&role!==undefined?role==='batter':g.half===0;
  if (batting) g.aimZone = zone; else g.targetZone = zone;
  return true;
}
export function choosePitchType(g, type) {
  if (!g.advanced || !g.networked && g.half !== 1 || g.phase !== 'ready' || !Object.hasOwn(PITCH_TYPES, type)) return false;
  g.pitchType = type; return true;
}
const pitchNames = Object.keys(PITCH_TYPES);

// t is elapsed flight / time to the plate. Continue through the plate to the
// catcher's plane on a take. No integration drift, frame RNG or moving targets.
export function pitchPosition(p, t, out = []) {
  const [x, y] = p.target;
  const side = p.hand === 'left' ? -1 : 1;
  // A positive acceleration toward first base (RHP glove side) starts on
  // the opposite side of the straight line, then bends back to the target.
  const bow = 4 * t * (1 - t);
  let across = 0, height = p.arc;
  if (p.type === 'curveball') across = -.35 * side;
  if (p.type === 'slider') across = -.21 * side * (.65 + .7*t);
  if (p.type === 'changeup') across = .18 * side;
  if (p.type === 'knuckleball') {
    // Uneven drift around the aimed path, independent of the fixed stitches.
    const phase = p.flutter ?? 0;
    across = .12*Math.sin(7*t + phase) + .055*Math.sin(13*t - phase);
    height += .09*Math.sin(10*(t-.5))*Math.cos(3*t+phase);
  }
  out[0] = x * t + across * bow;
  out[1] = 1.5 + (y - 1.5) * t + height * bow;
  out[2] = -14 + t * 14;
  return out;
}

export function pitch(g, type = 'fast', speedChoice = 'slow') {
  if (g.phase !== 'ready' || g.advanced && (g.half === 0 || g.networked) && !g.aimZone) return;
  g.umpireTime = 0;
  if (g.advanced) {
    const zones = getStrikeZones(g.zoneCount);
    if(g.networked&&(!zones.some(item=>item.id===g.aimZone)||!zones.some(item=>item.id===g.targetZone)||!Object.hasOwn(PITCH_TYPES,g.pitchType)))return;
    const zone = g.networked ? g.targetZone : g.half === 0 ? 1 + Math.floor(random(g) * zones.length) : g.targetZone;
    const typeId = g.networked ? g.pitchType : g.half === 0 ? pitchNames[Math.floor(random(g) * pitchNames.length)] : g.pitchType;
    const profile = pitchProfile(typeId, !g.networked && g.half === 0 ? random(g) < .5 ? 'slow' : 'fast' : speedChoice);
    g.phase = 'pitch'; g.elapsed = 0; g.camera = 'bat'; g.swingTime = 0;
    beginBatterAppearance(g);
    g.pitch = { ...profile, ...releaseClock(g), speedName: profile.label, zoneCount: g.zoneCount, zone, target: [...zones.find(item => item.id === zone).target], aimZone: g.networked || g.half === 0 ? g.aimZone : 1 + Math.floor(random(g) * zones.length), vx: 0, vy: 0, curve: 0, swung: false, cpuRead: false, steal: false };
    if (typeId === 'knuckleball') {
      // Same hidden RNG stream for all pitches. Use only public game state for drift.
      g.pitch.flutter = (zone * 1.79 + g.strikes * 2.4 + g.batter[g.half] * .93 + profile.velocity * .31) % (2*Math.PI);
    }
    if (g.half === 1 && !g.networked) { g.pitch.timing = random(g); g.pitch.tapZ = ADVANCED_TIMING.greenStartZ + g.pitch.timing * (ADVANCED_TIMING.greenEndZ - ADVANCED_TIMING.greenStartZ); g.pitch.tooEarly = advancedTiming(g.pitch.tapZ).tooEarly; }
    g.ball = [0, 1.5, -14]; return;
  }
  g.phase = 'pitch'; g.elapsed = 0; g.camera = 'bat'; g.swingTime = 0;
  beginBatterAppearance(g);
  const curve = type === 'curve';
  const speeds = HITTING_LEVELS[g.difficulty];
  const speedIndex = g.manualSwing && g.half === 0 && speeds.length > 1 ? Math.floor(random(g) * speeds.length) : 0;
  const duration = g.half === 0 ? (g.manualSwing ? speeds[speedIndex] : 1.65) : speedChoice === 'fast' ? 1.05 : curve ? 1.8 : 1.5;
  const aim = g.half === 0 && !g.guided ? (random(g) - .5) * 1.9 : 0;
  g.pitch = { duration, ...releaseClock(g), speedName: g.half === 0 ? ['Current', 'Slightly faster', 'Fast'][speedIndex] : speedChoice === 'fast' ? 'Fast' : 'Slow', vx: aim * .3, vy: 0, aim, curve: g.half === 0 && !g.guided ? (random(g) - .5) * .9 : curve ? .45 : 0, swung: false, cpuRead: false, steal: g.mode !== 'random' && g.half === 1 && g.bases[0] && !g.bases[1] && g.outs < 2 && random(g) < .5 };
  if (g.guided && !g.manualSwing && g.half === 0 && g.mode !== 'random') {
    g.pitch.quality = .3 + random(g) * .68;
    g.pitch.angle = (random(g) - .5) * 1.5;
  }
  g.ball = [0, 1.5, -14];
}
export function swing(g, bunt = false) {
  if (g.phase !== 'pitch' || !g.pitch.released || g.pitch.swung || !g.networked && g.half !== 0) return false;
  g.pitch.swung = true; g.pitch.swingAge = 0; g.pitch.bunt = bunt; g.pitch.tapZ = g.ball[2]; g.swingTime = .4;
  if (g.advanced) { const timing = advancedTiming(g.pitch.tapZ); g.pitch.timing = timing.position; g.pitch.tooEarly = timing.tooEarly; }
  // A tap starts a swing through the zone, not a one-frame collision test.
  return attemptContact(g);
}
function pitchMatchup(g) {
  return { aimZone: g.pitch.aimZone, pitchZone: g.pitch.zone, zoneCount: g.zoneCount, battingHand: currentBatterIdentity(g)?.battingHand };
}
function attemptContact(g) {
  const p = g.pitch;
  if (!p.swung || p.contactChecked) return false;
  if (g.advanced) {
    p.contactChecked = true;
    const quality = clamp(1 - Math.abs(p.tapZ + .2) / 3.8, 0, 1);
    const hit = zoneContact({ ...pitchMatchup(g), quality, timing: p.timing, direction: clamp(p.tapZ * .25, -.65, .65), random: () => random(g) });
    if (!hit) return false;
    g.stats.contact++; contact(g, quality, false, 0, null, hit); return true;
  }
  if (p.swingAge > .38) return false;
  const reach = CLUBS[g.club].contact + .12;
  const overlap = Math.abs(g.ball[2]) <= 1.65 && Math.hypot(g.ball[0], g.ball[1] - 1.5) <= reach;
  if (!overlap) return false;
  const quality = clamp(1 - Math.abs(p.tapZ + .2) / 3.8 - Math.abs(g.ball[0]) * .08, 0, 1);
  if (quality < .15) { foul(g, p.bunt); return true; }
  g.stats.contact++; contact(g, quality, p.bunt, clamp(p.tapZ * .25, -.65, .65)); return true;
}
function foul(g, bunt) {
  if (bunt && g.strikes === 2) { g.outs++; resetCount(g); result(g, 'STRIKE THREE', 'A foul bunt with two strikes is an out.', 'out'); }
  else { g.strikes = Math.min(2, g.strikes + 1); result(g, 'FOUL BALL', 'A regular foul adds a strike, but cannot be strike three.', 'neutral'); }
}
// Announce only a completed swing miss. Keep this reason separate from the
// result title so strike three and online snapshots retain the same meaning.
// Pure classification consumes no gameplay randomness or additional contact roll.
function pitchMissReason(g) {
  const p = g.pitch;
  if (!p.swung || !Number.isFinite(p.tapZ)) return null;
  if (p.tapZ > ADVANCED_TIMING.greenEndZ + 1e-9) return 'late';
  if (!g.advanced) return null;
  return zoneMatch(pitchMatchup(g))?.eligible === false ? 'wrong-zone' : null;
}
function finishPitch(g) {
  const zoneNote = g.advanced ? ` Pitch: zone ${g.pitch.zone}. ${g.half === 0 ? 'Your guess' : 'Batter guessed'}: zone ${g.pitch.aimZone}. ${g.zoneCount === 9 ? 'Exact and vertical matches can make contact; the listed nine-zone near misses produce fieldable weak ground balls.' : 'Exact and vertical matches can make contact; selected four-zone near misses can produce weak contact.'}` : '';
  const early = g.advanced ? Boolean(g.pitch.tooEarly) : g.pitch.tapZ < -4;
  const late = !g.advanced && g.pitch.tapZ > .8;
  const strike = g.pitch.swung || (Math.abs(g.ball[0]) <= .95 && g.ball[1] >= .65 && g.ball[1] <= 2.35);
  if (strike) {
    g.strikes++;
    if (g.strikes === 3) { g.outs++; if (g.half === 1) g.stats.strikeouts++; resetCount(g); result(g, 'STRIKE THREE!', 'Three strikes retire the batter. Reset and know the outs.', 'out'); }
    else result(g, g.pitch.swung ? (early ? 'TOO EARLY' : late ? 'TOO LATE' : 'SWING & MISS') : 'STRIKE!', g.half === 0 ? (g.pitch.swung && early ? 'You started before the ball reached the hitting window. Wait for the green SWING zone, then tap.' : 'Tap Swing while the timing marker is in the green zone. Let pitches outside the strike zone go.') : g.guided ? 'A pitch in the strike zone counts as a strike. Three strikes retire the batter.' : 'Change the location, then finish in the strike zone.', 'strike');
  } else {
    g.balls++;
    if (g.balls === 4) {
      const walk = awardWalk(g.bases);
      const [onFirst, onSecond] = g.bases;
      const characterIds = [
        currentBatterIdentity(g)?.characterId,
        baseRunnerCharacterId(g, onFirst ? 1 : 2),
        baseRunnerCharacterId(g, onFirst && onSecond ? 2 : 3),
      ];
      setBases(g, walk.bases, characterIds);
      g.score[g.half] += walk.runs; resetCount(g);
      result(g, 'BALL FOUR', 'The batter takes first. Only runners forced by that advance move up.', 'safe'); return;
    }
    result(g, 'BALL!', 'Outside the strike zone. Four balls put the batter on first.', 'neutral');
  }
  const missReason = strike ? pitchMissReason(g) : null;
  if (missReason && g.event) g.event.missReason = missReason;
  if (zoneNote && g.event) { g.event.note = (g.pitch.tooEarly ? 'Too early: wait beyond the first 20% of the green hitting window. ' : '') + (g.event.title === 'STRIKE THREE!' ? 'Three strikes retire the batter. Reset and know the outs.' : g.half === 0 ? 'Your zone guess and swing timing decide the contact.' : 'The batter’s zone guess and timing decide the contact.') + zoneNote; g.log.at(-1).note = g.event.note; }
  if (g.pitch.steal && g.outs < 3) {
    startSteal(g);
  }
}
function startSteal(g) {
  g.phase = 'steal'; g.camera = 'field'; g.elapsed = 0; g.ball = [...g.fielders.C]; g.ball[1] = 1.4;
  g.leadOff.active = false;
  g.play = { time: 0, possession: true, active: 'C', origin: 'C', steal: true, thrown: null, startBases: [...g.bases], retired: [], throwLog: [] };
  refreshDefense(g);
  g.runners = g.bases.flatMap((occupied, i) => {
    if (!occupied) return [];
    const from = i + 1;
    const runner = { from, characterId: baseRunnerCharacterId(g, from), leadOffProgress: leadProgress(g, from) };
    return [from === 1
      ? { ...runner, to: 2, pos: mix(BASES[1], BASES[2], .4), duration: 2.1, clock: 0 }
      : { ...runner, to: from, pos: [...BASES[from]], arrived: true }];
  });
}
export function startFieldPlay(g, velocity, bunt = false) { contact(g, .6, bunt, 0, velocity); }
function contact(g, quality, bunt, angle, override = null, chosenContact = null) {
  beginBatterAppearance(g);
  g.phase = 'field'; g.camera = 'field'; g.elapsed = 0;
  g.leadOff.active = false;
  let contactRead = chosenContact || (override || bunt ? null : sampleContact(quality, angle, () => random(g)));
  if (!override && !bunt) contactRead = sampleGapSingle(contactRead, () => random(g));
  const rewardSample = g.advanced ? sampleRewardCatch(contactRead, () => random(g)) : { contact: contactRead, rewardCatch: null };
  contactRead = rewardSample.contact;
  const rewardCatch = rewardSample.rewardCatch;
  let velocity = override ? [...override] : bunt ? [Math.sin(angle) * 7, 1.3, -Math.cos(angle) * 7] : [...contactRead.velocity];
  let read = readBattedBall(velocity, bunt, g.bases, g.fielders);
  if (!override && !bunt && (!read.outfield || distance(read.intercept, BASES[0]) < 30)) {
    const timing = contactRead.timing ?? advancedTiming(g.pitch?.tapZ ?? g.ball[2]).position;
    const outfieldContact = outfieldPopupOnGold(contactRead, timing);
    if (outfieldContact !== contactRead) {
      contactRead = outfieldContact; velocity = [...contactRead.velocity];
      read = readBattedBall(velocity, bunt, g.bases, g.fielders);
    }
  }
  let firstBounce = null;
  if (contactRead?.awardTrajectory) {
    const path = predictBall(velocity); firstBounce = path.find(sample => sample.ground);
    const marker = contactRead.awardTrajectory === 'outfield-double' || contactRead.originalContactType === 'popup' ? firstBounce : path.find(sample => sample.time >= 2.2);
    read.intercept = [marker.pos[0], 0, marker.pos[2]];
    read.active = ['LF', 'CF', 'RF'].sort((a,b) => distance(g.fielders[a], read.intercept) - distance(g.fielders[b], read.intercept))[0];
    read.outfield = true; read.catchTime = marker.time;
  }
  if (contactRead?.guaranteedBases === 2) read.playType = 'extra-base';
  else if (contactRead?.gapSingle) read.playType = 'single';
  const runSpeed = g.half === 0 ? CLUBS[g.club].speed : 5.4;
  const calledRelay = ['left-relay', 'right-relay', 'center-home'].includes(g.practice);
  let outfieldEarnedBases = !rewardCatch?.converted && read.outfield && contactRead?.guaranteedBases !== 4 ? contactRead?.guaranteedBases || (!calledRelay && read.playType === 'extra-base' ? 2 : 1) : 0;
  if (!override && !bunt && !rewardCatch?.converted) {
    contactRead = sampleInfieldInterception(contactRead, () => random(g), { outfield: read.outfield, earnedBases: outfieldEarnedBases });
    if (contactRead?.infieldIntercepted) {
      velocity = [...contactRead.velocity];
      read = readBattedBall(velocity, false, g.bases, g.fielders);
      firstBounce = predictBall(velocity).find(sample => sample.ground);
      outfieldEarnedBases = 0;
    }
  }
  if (manualDefenseEnabled(g)) {
    // Give the opposing human more time to reach the landing without slowing
    // their movement, the runners, or the ball after it touches the ground.
    const airContact = contactRead ? contactRead.type !== 'ground' : velocity[1] >= 9;
    const extendAirTime = g.networked && !bunt && airContact && contactRead?.guaranteedBases !== 4;
    read = selectManualDefender(velocity, bunt, g.fielders, read, extendAirTime);
    if (read.airFlightRate && firstBounce) firstBounce = predictBall(velocity, read.airFlightRate).find(sample => sample.ground);
    outfieldEarnedBases = !rewardCatch?.converted && read.outfield && contactRead?.guaranteedBases !== 4
      ? contactRead?.guaranteedBases || (!calledRelay && read.playType === 'extra-base' ? 2 : 1) : 0;
  }
  const landing = read.airFlightRate ? [read.landing[0], 0, read.landing[2]] : read.intercept;
  g.play = { time: 0, startBases: [...g.bases], outsBefore: g.outs, active: read.active, origin: read.active, read, contact: contactRead, rewardCatch, guaranteedBases: contactRead?.guaranteedBases || 0, outfieldEarnedBases, outfieldChoice: null, guaranteedDuration: contactRead?.gapSingle ? 2.35 : contactRead?.guaranteedBases === 4 ? 2.4 : contactRead?.guaranteedBases === 2 ? 2.2 : 1.8, pursuitDelay: contactRead?.gapSingle ? .8 : contactRead?.awardTrajectory === 'outfield-double' ? .6 : 0, firstBounceTime: firstBounce?.time ?? null, firstBouncePoint: firstBounce ? [...firstBounce.pos] : null, landing, steps: 1, ground: false, possession: false, thrown: null, velocity, dive: 0, diveUsed: false, bunt, squeeze: bunt && g.bases[2], force: forceTargets(g.bases), throwTime: 0, reaction: .18, retired: [], throwLog: [], turn: false };
  g.ball = [0, 1.1, 0]; g.runners = [];
  for (let from = 0; from <= 3; from++) {
    if (from && !g.bases[from - 1]) continue;
    let to = Math.min(4, from + 1);
    const forced = from === 0 || g.play.force.includes(to);
    if (read.outfield) to = Math.min(4, from + (outfieldEarnedBases || 1));
    else if (!bunt && !forced && from === 3) to = 3;
    else if (!bunt && !forced && from === 2 && (velocity[0] < 0 || g.bases[2])) to = 2;
    if (g.play.guaranteedBases) to = Math.min(4, from + g.play.guaranteedBases);
    // Automatic weak-hit outs hold existing runners. In first-person defense,
    // a forced runner must advance: the human can miss the play and leave the
    // batter safe, so holding both athletes at first would lose a baserunner.
    if (contactRead?.weakSingleMiss && from > 0 && !(manualDefenseEnabled(g) && forced)) to = from;
    const duration = g.play.guaranteedBases ? (contactRead.gapSingle ? 1.8 : g.play.guaranteedDuration) * (to - from) / g.play.guaranteedBases : distance(BASES[0], BASES[1]) * Math.max(1, to - from) / runSpeed;
    const characterId = from === 0 ? currentBatterIdentity(g)?.characterId ?? null : baseRunnerCharacterId(g, from);
    g.runners.push({ from, to, characterId, pos: [...BASES[from]], duration: from === 3 && g.play.squeeze ? duration * .68 : duration, clock: 0, arrived: to === from, leadOffProgress: leadProgress(g, from) });
  }
  if (g.runnerControl) {
    g.runnerCommand = 'hold';
    if (g.play.guaranteedBases !== 4) holdInitialBags(g);
    g.play.batterEarnedBag = g.runners[0].to;
  }
  refreshDefense(g);
  initializeManualDefense(g);
  if (manualDefenseActive(g)) refreshManualAvailability(g);
}
function refreshDefense(g, targetBase = null) {
  const p = g.play;
  targetBase ??= !p.turn ? DEFENSIVE_DRILLS.find(drill => drill.id === g.practice)?.targetBase || null : null;
  // Once a dropped popup is fielded, use the outfield-hit return coverage.
  // Keep the original read so airborne catch priority and replay remain intact.
  const read = p.outfieldChoice && p.read?.playType === 'popup' ? { ...p.read, playType: p.outfieldEarnedBases === 2 ? 'extra-base' : 'single' } : p.read;
  p.defense = planDefense({ active: p.active, origin: p.origin, read, batterTarget: g.runners.find(runner => runner.from === 0)?.to || 1, ball: p.possession ? g.ball : p.read?.intercept || g.ball, intercept: p.read?.intercept || g.ball, bases: p.startBases, outs: g.outs, bunt: p.bunt, steal: p.steal, outfield: p.read?.outfield && !p.turn, possession: p.possession, targetBase, turn: p.turn });
  if (p.read?.outfield && !p.caught) {
    if (p.outfieldChoice) {
      const calledBase = calledOutfieldBase(g);
      const read = calledBase ? `The called relay is to ${BASE_NAMES[calledBase]}.` : `The next bag ahead of the lead runner is ${BASE_NAMES[p.outfieldChoice.correctBase]}.`;
      p.defense.guide = `Read the live runners. ${read} A completed throw that beats an advancing runner records an out; a throw behind the runners or beyond their routes gives up an extra base.`;
      if (p.possession) p.defense.roles[p.active].why = p.defense.guide;
      return;
    }
    p.defense.guide = `Field the outfield hit, then throw through the cutoff to a bag ahead of an advancing runner. The runner and the completed relay race to the base.`;
    if (p.possession) p.defense.roles[p.active].why = p.defense.guide;
  }
}
function moveDefense(g, dt) {
  const p = g.play;
  for (const [id, role] of Object.entries(p.defense?.roles || {})) {
    if (id === p.active || manualDefenseActive(g) && id === p.manualFielding.role) continue;
    if (id === '1B' && role.checkFirstTouch && !p.batterPassedFirst) {
      // Observe the first-base touch only for the documented backup/trail jobs.
      // Keep the final role target intact so a live relay waits for readiness.
      moveToward(g.fielders[id], BASES[1], 8.5, dt); continue;
    }
    moveToward(g.fielders[id], role.target, 8.5, dt);
  }
}
function moveToward(pos, target, speed, dt) {
  const d = distance(pos, target); if (!d) return;
  const amount = Math.min(1, speed * dt / d); pos[0] += (target[0] - pos[0]) * amount; pos[2] += (target[2] - pos[2]) * amount;
}
function updateRunners(g, dt) {
  const p = g.play;
  for (const runner of g.runners) {
    if (p.caught && runner.from > 0) { moveToward(runner.pos, BASES[runner.from], 8.5, dt); continue; }
    const retired = p.retired?.includes(runner.from);
    const putout = retired && p.outfieldChoice?.putout?.runnerFrom === runner.from ? p.outfieldChoice.putout : null;
    if (runner.to === runner.from || retired && !putout) continue;
    runner.clock = (runner.clock || 0) + dt;
    // Snap tiny rounding errors at the bag. Keep the clock advancing after
    // arrival so relay receipts compare against the original touch time.
    if (runner.legTiming && Math.abs(runner.duration - runner.clock) <= 1e-9) runner.clock = runner.duration;
    if (putout) runner.clock = Math.min(runner.clock, putout.runnerClockAtBag);
    let progress = clamp(runner.clock / runner.duration, 0, 1);
    // Read an airborne ball; never jump forward when it lands.
    if (!p.guaranteedBases && !p.ground && !p.possession && !p.steal && !p.bunt && runner.from > 0 && p.outsBefore < 2) {
      progress = Math.min(progress, .35 / (runner.to - runner.from));
      runner.clock = progress * runner.duration;
    }
    if (p.steal) runner.pos = mix(BASES[1], BASES[2], .4 + .6 * progress);
    else {
      const pathStart = runner.pathStart ?? runner.from;
      const path = runner.legTiming ? pathPosition(runner) : pathStart + (runner.to - pathStart) * progress;
      const base = Math.min(3, Math.floor(path));
      runner.pos = mix(BASES[base], BASES[base + 1], path - base);
    }
    runner.arrived = putout ? runner.clock >= putout.runnerClockAtBag - 1e-9 : progress === 1;
    if (putout && runner.arrived) runner.pos = [...BASES[putout.base]];
  }
  if (p.read?.outfield) {
    const batter = g.runners.find(runner => runner.from === 0);
    const start = batter?.pathStart ?? 0;
    p.batterPassedFirst = !batter || (batter.legTiming ? pathPosition(batter) : start + (batter.to - start) * clamp((batter.clock || 0) / batter.duration, 0, 1)) >= 1;
  }
}
export function dive(g) {
  if (g.phase !== 'field' || g.play.possession || g.play.diveUsed || g.half !== 1 || g.play.contact?.weakSingleMiss) return;
  g.play.dive = .5; g.play.diveUsed = true; g.stats.dives++;
}
function fieldedOutfieldHit(p) {
  return Boolean(p?.outfieldEarnedBases && p.read?.outfield && p.ground && p.possession && !p.caught && p.guaranteedBases !== 4);
}
// Continuous position on the base path, including a partially completed extra leg.
function runnerPath(runner) {
  const start = runner.pathStart ?? runner.from;
  return runner.legTiming ? pathPosition(runner) : start + (runner.to - start) * clamp((runner.clock || 0) / runner.duration, 0, 1);
}
function startRunnerLeg(g, runner, start, to, secondsPerBag = basesLegDuration(g)) {
  runner.pathStart = start;
  runner.to = to;
  runner.clock = 0;
  runner.arrived = to === start;
  runner.duration = Math.max(1e-9, runner.legTiming ? pathTime(runner, to) : (to - start) * secondsPerBag);
}
function basesLegDuration(g) {
  return distance(BASES[0], BASES[1]) / (g.half === 0 ? CLUBS[g.club].speed : 5.4);
}
// Reserve bags in batting order. An earned batter destination displaces any
// runner ahead of it. An unforced runner can otherwise stay on their own base.
function holdInitialBags(g) {
  const p = g.play;
  const secondsPerBag = p.guaranteedBases
    ? (p.contact.gapSingle ? 1.8 : p.guaranteedDuration) / p.guaranteedBases
    : basesLegDuration(g);
  let trailingBag = 0;
  for (const runner of g.runners) {
    const to = runner.from === 0 ? runner.to : Math.min(4, Math.max(runner.from, trailingBag + 1));
    if (runner.to !== to) startRunnerLeg(g, runner, runner.from, to, secondsPerBag);
    trailingBag = to;
  }
}
function clearRunnerOrder(g) {
  g.runnerCommand = 'hold';
  if (g.play) delete g.play.runnerOrder;
}
function runnerDecisionLive(g) {
  const p = g.play;
  if (!g.runnerControl || g.phase !== 'field' || !p?.ground || p.caught || p.thrown || p.awarded || p.guaranteedBases === 4) return false;
  // Automatic awarded hits without a live defensive play end at the earned bag.
  if (p.guaranteedBases && !p.outfieldEarnedBases && !manualDefenseActive(g)) return false;
  return p.time + MANUAL_DEFENSE.legDuration < MANUAL_DEFENSE.maxPlayDuration;
}
function runnerOnAdvanceableBag(g) {
  return g.runners.some(runner => runner.arrived && runner.to > 0 && runner.to < 4 && !g.play.retired.includes(runner.from));
}
export function canControlRunners(g) {
  return runnerDecisionLive(g) && (g.runnerCommand === 'advance' || runnerOnAdvanceableBag(g));
}
function runNextBags(g) {
  const p = g.play;
  if (g.runnerCommand !== 'advance') return;
  if (!runnerDecisionLive(g)) { clearRunnerOrder(g); return; }
  const order = p.runnerOrder;
  if (!order) { clearRunnerOrder(g); return; }
  let leadPath = Infinity;
  let moved = false;
  // Trace from home back toward the batter so a trailing runner only leaves
  // after the runner ahead clears their target bag.
  for (let index = g.runners.length - 1; index >= 0; index--) {
    const runner = g.runners[index];
    if (p.retired.includes(runner.from)) { delete order[runner.from]; continue; }
    const next = order[runner.from];
    const position = runnerPath(runner);
    if (next && runner.arrived && (leadPath > next + 1e-9 || leadPath >= 4 - 1e-9)) {
      startRunnerLeg(g, runner, runner.to, next);
      delete order[runner.from];
      moved = true;
    }
    leadPath = position;
  }
  if (moved) {
    delete p.runnersSettledAt;
    if (p.outfieldChoice) refreshOutfieldRead(g);
  }
  if (Object.keys(order).length === 0 && g.runners.every(runner => runner.arrived || p.retired.includes(runner.from))) clearRunnerOrder(g);
}
export function setRunnerCommand(g, command) {
  if ((command !== 'hold' && command !== 'advance') || !canControlRunners(g)) return false;
  if (command === 'hold') { clearRunnerOrder(g); return true; }
  if (g.runnerCommand === 'advance') return true;
  g.play.runnerOrder = Object.fromEntries(g.runners
    .filter(runner => runner.to >= 1 && runner.to < 4 && !g.play.retired.includes(runner.from))
    .map(runner => [runner.from, runner.to + 1]));
  g.runnerCommand = 'advance';
  runNextBags(g);
  return true;
}
function arrivalAtBase(runner, base, now) {
  const start = runner.pathStart ?? runner.from;
  if (base <= start || base > runner.to || runner.to === start) return null;
  return now + pathTime(runner, base) - (runner.clock || 0);
}
function calledOutfieldBase(g) {
  return g.practice === 'center-home' ? 4 : DEFENSIVE_DRILLS.find(drill => drill.id === g.practice)?.targetBase;
}
function outfieldRead(g) {
  const runners = g.runners.filter(runner => !g.play.retired.includes(runner.from) && runnerPath(runner) < 4 - 1e-9);
  const advancing = g.runnerControl ? runners.filter(runner => !runner.arrived) : runners;
  const lead = (advancing.length ? advancing : runners).sort((a, b) => runnerPath(b) - runnerPath(a) || b.from - a.from)[0];
  const anchor = lead ? Math.min(3, Math.floor(runnerPath(lead) + 1e-9)) : 3;
  const calledBase = calledOutfieldBase(g);
  return { anchor, leadFrom: lead?.from ?? null, correctBase: calledBase || Math.min(4, anchor + 1) };
}
function refreshOutfieldRead(g) {
  const p = g.play, choice = p.outfieldChoice;
  Object.assign(choice, outfieldRead(g), { earnedDestinations: g.runners.map(({ from, to }) => ({ from, to })) });
  refreshDefense(g, choice.correctBase);
  if (g.runnerControl && p.manualFielding && !p.manualFielding.baseSelected) {
    p.manualFielding.selectedBase = choice.correctBase;
  }
}
function holdOutfieldHit(g) {
  const p = g.play;
  g.ball = [g.fielders[p.active][0], 1.5, g.fielders[p.active][2]];
  if (!p.outfieldChoice) {
    // Possession opens the decision immediately. Runners must not be awarded
    // their destinations before the defense has had a chance to throw.
    p.outfieldChoice = { selectedBase: null, error: null, extraBase: false, ready: true, resolved: false, readyAt: p.time };
    refreshOutfieldRead(g);
  }
  if (arcadeCpuOutfield(g)) {
    const batter = g.runners[0];
    const earnedBag = p.batterEarnedBag ?? batter.to;
    if (runnerPath(batter) >= earnedBag - 1e-9) p.outfieldChoice.cpuThrowAt ??= p.time + ARCADE_RUNNER_WINDOW;
    if (p.time >= p.outfieldChoice.cpuThrowAt) throwTo(g, outfieldRead(g).correctBase, { automatic: true });
    if (!p.thrown && p.time >= MANUAL_DEFENSE.maxPlayDuration) {
      settle(g);
      p.awarded = true;
      result(g, 'BASE HIT!', 'The runners complete their routes before the defense makes a throw.', 'safe');
    }
  } else if (!g.guided && g.half === 0 && (!g.runnerControl || !manualDefenseActive(g)) && p.time - p.outfieldChoice.readyAt > .24) {
    throwTo(g, outfieldRead(g).correctBase, { automatic: true });
  }
}
function arcadeCpuOutfield(g) { return g.runnerControl && !g.networked && g.half === 0 && fieldedOutfieldHit(g.play); }
function chooseOutfieldThrow(g, base) {
  const p = g.play, choice = p.outfieldChoice;
  Object.assign(choice, outfieldRead(g));
  choice.selectedBase = base;
  // A reachable bag on any advancing runner's route is a play, even if it is
  // behind the lead runner or an intermediate bag in a two-base advance.
  const livePlay = g.runners.some(runner => !p.retired.includes(runner.from) && arrivalAtBase(runner, base, p.time) > p.time + 1e-9);
  choice.error = livePlay ? null : base <= choice.anchor ? 'behind' : base > choice.correctBase ? 'ahead' : null;
  choice.extraBase = Boolean(choice.error && !g.runnerControl);
  if (!choice.extraBase) return;
  const runSpeed = g.half === 0 ? CLUBS[g.club].speed : 5.4;
  for (const runner of g.runners) {
    if (runner.to >= 4 || p.retired.includes(runner.from)) continue;
    // Extend from the actual current path position. Never teleport an early
    // decision's runner to its intended earned destination before the extra leg.
    const start = runnerPath(runner);
    runner.pathStart = start; runner.to++;
    runner.clock = 0; runner.duration = runner.legTiming ? pathTime(runner, runner.to) : (runner.to - start) * distance(BASES[0], BASES[1]) / runSpeed;
    runner.arrived = false;
  }
}
function resolveOutfieldThrow(g) {
  const p = g.play, choice = p.outfieldChoice, base = p.thrown.base;
  if (choice.resolved) return;
  if (!choice.receipt) {
    const at = p.thrown.receivedAt ?? p.time;
    const candidates = g.runners.filter(runner => !p.retired.includes(runner.from)).map(runner => ({ runner, at: arrivalAtBase(runner, base, p.time) }))
      .filter(value => value.at !== null && value.at > at + 1e-9).sort((a, b) => a.at - b.at || b.runner.from - a.runner.from);
    const target = candidates[0], runner = target?.runner;
    const force = Boolean(runner && (runner.from === 0 && base === 1 || runner.from === base - 1 && p.force.includes(base) && !p.retired.some(from => from < base)));
    choice.receipt = { at, base, out: Boolean(runner), runnerFrom: runner?.from ?? null, force, margin: target ? target.at - at : null,
      runsBefore: g.runners.filter(value => value.to === 4 && !p.retired.includes(value.from) && (arrivalAtBase(value, 4, p.time) ?? Infinity) < at - 1e-9).map(value => value.from) };
    if (runner) {
      p.retired.push(runner.from); g.outs++; if (g.guided || g.half === 1) g.stats.smartThrows++;
      // The receiving-bag race is authoritative now. Finish the athlete's
      // visible approach and tag without changing that verdict or run cutoff.
      const runnerClockAtBag = pathTime(runner, base);
      choice.putout = { runnerFrom: runner.from, base, receiver: p.active, arrivalAt: target.at,
        completeAt: target.at + OUTFIELD_TAG_DURATION, runnerClockAtBag };
      // A coarse step may already have crossed an intermediate receiving bag.
      // Clamp this frame too; never show the retired runner running past it.
      if (runner.clock >= runnerClockAtBag - 1e-9) {
        runner.clock = runnerClockAtBag; runner.pos = [...BASES[base]]; runner.arrived = true;
      }
    }
  }
  const receipt = choice.receipt;
  // The verdict is fixed at the final receiving bag, not at a cutoff or after
  // other runners finish. A retired runner finishes its visible bag/tag first,
  // including the third out, while the receipt keeps the original run cutoff.
  if (choice.putout && p.time < choice.putout.completeAt - 1e-9) return;
  if (g.outs < 3 && g.runners.some(runner => !runner.arrived && !p.retired.includes(runner.from))) return;
  choice.resolved = true; p.awarded = true;
  const bases = [false, false, false], characterIds = []; let runs = 0;
  for (const runner of g.runners) {
    if (p.retired.includes(runner.from)) continue;
    if (runner.to < 4) {
      bases[runner.to - 1] = true;
      characterIds[runner.to - 1] = runner.characterId;
    }
    else if (g.outs < 3 || !receipt.force && receipt.runsBefore.includes(runner.from)) runs++;
  }
  setBases(g, bases, characterIds); g.score[g.half] += runs; resetCount(g);
  const route = p.throwLog.join(', then '), baseName = BASE_NAMES[base], correct = BASE_NAMES[choice.correctBase];
  if (receipt.out) {
    result(g, `OUT AT ${baseName.toUpperCase()}!`, `The completed relay reaches ${baseName} before the advancing runner. ${receipt.force ? 'The receiver completes the force.' : 'The receiver controls the ball for the tag.'} ${runs} run${runs === 1 ? '' : 's'} score. Throw sequence: ${route}.`, 'out', receipt.margin < .65, !receipt.force);
    return;
  }
  const extra = choice.extraBase ? ' The runners take one extra base.' : '';
  const reason = choice.error === 'behind' ? `The throw to ${baseName} went behind the runners.${extra}` : choice.error === 'ahead' ? `The throw to ${baseName} skipped the next bag ahead of the lead runner.${extra}` : `The defense throws ahead of the lead runner to ${correct} and holds the hit. A runner who reached the receiving bag first stays safe.`;
  const gap = p.contact?.gapSingle ? p.contact.weakSingleResolved ? 'This weak contact finds a gap. ' : 'This contact found a gap in the 25% placement chance. ' : '';
  const earned = gap + (p.outfieldEarnedBases === 2 ? 'The ball was fielded in the outfield for a double.' : 'The ball was fielded in the outfield for a single.');
  result(g, choice.extraBase ? 'EXTRA BASE!' : p.outfieldEarnedBases === 2 ? 'DOUBLE!' : 'BASE HIT!', `${earned} ${reason} ${choice.error ? `The next-bag throw was ${correct}. ` : ''}${runs} run${runs === 1 ? '' : 's'} score. Throw sequence: ${route}.`, 'safe');
}

export function throwTo(g, base, { automatic = false } = {}) {
  const p = g.play;
  if (!['field', 'steal'].includes(g.phase) || p?.guaranteedBases && !p.outfieldChoice && !manualDefenseActive(g) || !p?.possession || p.thrown || p.caught || needsScenarioRead(g) || ![1, 2, 3, 4].includes(base)) return false;
  const outfieldHit = fieldedOutfieldHit(p);
  if (outfieldHit && !p.outfieldChoice) return false;
  if (!outfieldHit && p.defense?.covers?.[base] === null) return false;
  if (p.contact?.weakSingleMiss && base !== 1 && !manualDefenseActive(g)) return false;
  if (manualDefenseActive(g) && !automatic && p.active !== p.manualFielding.role) return false;
  refreshDefense(g, base);
  const receiver = p.defense.covers[base]; if (!receiver) return false;
  if (p.outfieldChoice) chooseOutfieldThrow(g, base);
  const relays = p.defense.relayChain || (p.defense.relay ? [p.defense.relay] : []);
  if (receiver !== p.active) Object.assign(p.defense.roles[receiver], { role: 'cover', target: [...BASES[base]], job: `Receive at ${BASE_NAMES[base]}`, why: 'Get to the receiving spot early. Secure the ball, then complete the force or apply a tag.' });
  const route = [...new Set([...relays.filter(id => id !== p.active && id !== receiver), receiver])];
  const longThrow = Boolean(p.read?.outfield);
  let transfer = longThrow ? OUTFIELD_TRANSFER : .16;
  if (longThrow && base === 1 && p.outfieldChoice?.error === 'behind') {
    const batter = g.runners.find(r => r.from === 0);
    // Keep any return throw behind the runner slower than its visible extra leg.
    if (batter) transfer = Math.max(transfer, (batter.duration - batter.clock + .12 - distance(g.ball, BASES[1]) / OUTFIELD_THROW_SPEED) / route.length);
  }
  p.thrown = { base, route, leg: 0, from: [...g.ball], to: null, duration: 0, time: 0, receiver: route[0], release: false, speed: longThrow ? OUTFIELD_THROW_SPEED : 32, transfer, firstChance: false };
  if (g.runnerControl) clearRunnerOrder(g);
  if (automatic) p.thrown.automatic = true;
  if (manualDefenseActive(g)) {
    p.manualFielding.throwAt = p.time; p.manualFielding.selectedBase = base;
    p.manualFielding.carryToBase = route.length === 1 && receiver === p.active && receiver === p.manualFielding.role ? base : null;
    refreshManualAvailability(g);
  }
  p.throwLog ||= []; p.throwLog.push(`${p.active} → ${route.join(' → ')}`);
  return true;
}
function tickThrow(g, dt) {
  const p = g.play, t = p.thrown; const final = t.leg === t.route.length - 1;
  const receiver = t.route[t.leg]; const dest = final ? BASES[t.base] : p.defense.roles[receiver].target;
  if (receiver === p.active) {
    if (!manualDefenseActive(g) || receiver !== p.manualFielding.role) moveToward(g.fielders[receiver], dest, 8.5, dt); g.ball = [g.fielders[receiver][0], 1.4, g.fielders[receiver][2]];
    if (distance(g.fielders[receiver], dest) < .4) {
      if (manualDefenseActive(g)) p.manualFielding.carryToBase = null;
      if (p.outfieldChoice) t.receivedAt ??= p.time; resolveThrow(g);
    }
    return;
  }
  p.defense.roles[receiver].target = [...dest];
  if (!t.release) {
    t.time += dt;
    // Readiness starts at contact; a throw cannot invent a receiver at an empty bag.
    if (t.time < t.transfer || distance(g.fielders[receiver], dest) > 2) return;
    t.from = [...g.ball]; t.to = [dest[0], 1.4, dest[2]]; t.duration = Math.max(.12, distance(t.from, t.to) / t.speed); t.time = 0; t.release = true; t.releasedAt = p.time; t.thrower = p.active;
  }
  t.time += dt; const amount = Math.min(1, t.time / t.duration);
  if (final && p.outfieldChoice && distance(g.fielders[receiver], dest) <= .6 && t.receiverReadyAt === undefined) t.receiverReadyAt = p.time;
  if (final && p.outfieldChoice && amount === 1 && t.ballArrivedAt === undefined) t.ballArrivedAt = p.time - Math.max(0, t.time - t.duration);
  // Keep a quick double-play feed chest high. A longer flight needs more loft.
  // Only height changes, so the ball and runner still race on the same clock.
  g.ball = mix(t.from, t.to, amount);
  g.ball[1] += 4 * amount * (1 - amount) * Math.min(1.8, 1.2 * t.duration ** 2);
  if (amount < 1 || distance(g.fielders[receiver], dest) > .6) return;
  const previous = p.active;
  if (previous !== receiver) Object.assign(p.defense.roles[previous], { role: 'backup', target: mix(g.fielders[previous], dest, .2), job: 'Follow and support the throw', why: 'Follow the throw under control and stay available for the next play.' });
  p.active = receiver;
  if (!final) {
    p.defense.roles[receiver].role = 'ball'; p.defense.roles[receiver].job = 'Receive and relay';
    t.leg++; t.receiver = t.route[t.leg]; t.release = false; t.time = 0;
  } else { if (p.outfieldChoice) t.receivedAt ??= Math.max(t.ballArrivedAt ?? p.time, t.receiverReadyAt ?? p.time); resolveThrow(g); }
}
function settle(g, retired = null, force = false) {
  const p = g.play; p.retired ||= [];
  if (retired !== null && !p.retired.includes(retired)) { g.outs++; p.retired.push(retired); }
  const bases = [false, false, false], characterIds = []; let runs = 0;
  for (const runner of g.runners) {
    if (p.retired.includes(runner.from)) continue;
    if (runner.to < 4) {
      bases[runner.to - 1] = true;
      characterIds[runner.to - 1] = runner.characterId;
    }
    else if (g.outs < 3 || runner.arrived) runs++;
  }
  setBases(g, bases, characterIds);
  if (!(g.outs >= 3 && (force || retired === 0))) g.score[g.half] += runs;
  resetCount(g);
}
function settleSteal(g, safe) {
  setBases(g, [false, safe, g.bases[2]], [null, baseRunnerCharacterId(g, 1), baseRunnerCharacterId(g, 3)]);
}
function resolveThrow(g) {
  const p = g.play, thrown = p.thrown;
  if (p.outfieldChoice) { resolveOutfieldThrow(g); return; }
  if (p.steal) {
    const out = thrown.base === 2 && !g.runners[0].arrived;
    settleSteal(g, !out);
    if (out) { g.outs++; g.stats.stealsStopped++; }
    result(g, out ? 'CAUGHT STEALING!' : 'SAFE AT SECOND', out ? 'The shortstop receives the catcher’s throw and applies a tag. The second baseman and center fielder back up; the pitcher clears the lane.' : 'A steal needs a tag at second. Watch the catcher, middle-infield coverage and backup behind the bag.', out ? 'out' : 'safe', true, true); return;
  }
  const runner = g.runners.find(r => r.to === thrown.base && r.to !== r.from && !p.retired.includes(r.from));
  const contained = p.read.outfield && !runner && thrown.base === p.defense.recommended;
  // A completed containment relay is not a shortcut to a runner's next bag.
  // Hold the ball at its receiver while runners finish their visible paths.
  if (contained && g.runners.some(r => r.to !== r.from && !r.arrived && !p.retired.includes(r.from))) return;
  let receipt = thrown.runnerReceipt;
  if (!receipt) {
    const force = Boolean(runner && runner.from === thrown.base - 1 && p.force.includes(thrown.base) && !p.retired.some(from => from < thrown.base));
    const margin = runner ? runner.duration - (runner.clock ?? p.time) - (force ? 0 : .18) : -2;
    const out = Boolean(runner && !runner.arrived && margin > 0);
    receipt = { force, margin, out };
    if (g.runnerControl) thrown.runnerReceipt = receipt;
    if (out && (g.guided || g.half === 1)) g.stats.smartThrows++;
  }
  const { force, margin, out } = receipt;
  if (out && force && thrown.base === 2 && !p.turn && g.outs < 2 && g.runners.some(r => r.from === 0 && !r.arrived)) {
    g.outs++; p.retired.push(runner.from); p.turn = true; p.possession = true; p.thrown = null;
    refreshDefense(g, 1); throwTo(g, 1, { automatic: true }); return;
  }
  // Keep the original result at the receiving bag while other runners finish
  // their attempts. A third out still ends the play at the receipt.
  if (g.runnerControl && g.outs + Number(out) < 3 && g.runners.some(other =>
    !(out && other === runner) && !other.arrived && !p.retired.includes(other.from))) return;
  settle(g, out ? runner.from : null, force);
  const baseName = BASE_NAMES[thrown.base];
  const double = p.retired.length > 1;
  const route = p.throwLog.join(', then ');
  const note = out ? force ? `The receiver controls the ball and touches ${baseName} before the forced runner. ${double ? 'The middle infielder turns the feed to first for two outs. ' : ''}Throw sequence: ${route}.` : `The receiver tags the runner at ${baseName}; touching the bag alone is not enough. Throw sequence: ${route}.` : contained ? `The defense brings the ball in to ${baseName} and keeps the trailing runner from taking an extra base. The cutoff and backups still have jobs on a base hit.` : runner ? `The runner reaches ${baseName} before the completed ${force ? 'force' : 'tag'}. Review the fielding, coverage and throw path to see why.` : 'That base had no advancing runner. Read the runners and choose a force, a tag opportunity, or the cutoff base that contains the hit.';

  result(g, double ? 'DOUBLE PLAY!' : out ? `OUT AT ${baseName.toUpperCase()}!` : 'SAFE!', note, out ? 'out' : 'safe', Boolean(runner && Math.abs(margin) < .65), !force);
}
function tickGuaranteedContact(g, dt) {
  const p = g.play;
  const gapSingle = p.contact.gapSingle;
  const fieldable = p.outfieldEarnedBases > 0;
  if (fieldable && p.possession && !p.ground) p.possession = false;
  if (fieldable && p.possession) g.ball = [g.fielders[p.active][0], 1.5, g.fielders[p.active][2]];
  else {
    p.ground = advanceBall(g.ball, p.velocity, p.ground, dt);
    if (p.time >= p.pursuitDelay) moveToward(g.fielders[p.active], p.ground ? g.ball : p.landing, 8.5, dt);
    if (fieldable && p.ground && (p.contact.awardTrajectory !== 'outfield-double' || Math.hypot(g.ball[0],g.ball[2]) >= 36) && distance(g.fielders[p.active], g.ball) < 1.65) {
      p.possession = true; p.throwTime = p.time; g.ball = [g.fielders[p.active][0], 1.5, g.fielders[p.active][2]]; refreshDefense(g);
    }
  }
  if (fieldable) { if (p.possession) holdOutfieldHit(g); return; }
  if (p.time < p.guaranteedDuration - 1e-9) return;
  if (p.contact.awardTrajectory === 'outfield-double' && (!p.ground || Math.hypot(g.ball[0],g.ball[2]) < 36)) return;
  if (gapSingle && !p.possession) return;
  const priorRuns = g.score[g.half];
  if (g.runnerControl) {
    if (g.runners.some(runner => !p.retired.includes(runner.from) && !runner.arrived)) return;
    settle(g);
  } else {
    for (const runner of g.runners) { runner.pos = [...BASES[runner.to]]; runner.clock = runner.duration; runner.arrived = true; }
    const earned = advanceRunners(p.startBases, p.guaranteedBases);
    const characterIds = earned.bases.map((_, index) => g.runners.find(runner => runner.from === index + 1 - p.guaranteedBases)?.characterId);
    setBases(g, earned.bases, characterIds); g.score[g.half] += earned.runs; resetCount(g);
  }
  p.awarded = true;
  const runs = g.score[g.half] - priorRuns;
  const percent = Math.round(p.contact.timing * 100);
  const reason = gapSingle ? p.contact.weakSingleResolved ? 'This weak contact finds a gap. The batter reaches first before the outfielder gathers the ball.' : 'This contact found a gap in the 25% placement chance. The batter reaches first before the outfielder gathers the ball.' : p.guaranteedBases === 4 ? 'An exact zone guess in the power window sends this ball over the fence.' : p.guaranteedBases === 2 ? 'Power-window contact sends this double into the outfield gap.' : 'An exact zone guess after the early 20% earns a base hit.';
  const timingNote = Number.isFinite(p.contact.timing) ? ` Timing: ${percent}% of the green window.` : '';
  result(g, p.guaranteedBases === 4 ? 'HOME RUN!' : p.guaranteedBases === 2 ? 'DOUBLE!' : 'BASE HIT!', `${reason}${timingNote} ${runs} run${runs === 1 ? '' : 's'} score.`, p.guaranteedBases === 4 ? 'homer' : 'safe');
}
export function selectFieldingBase(g, base) {
  if (!manualDefenseActive(g) || g.phase !== 'field' || ![1, 2, 3, 4].includes(base)) return false;
  g.play.manualFielding.selectedBase = base;
  if (g.runnerControl) g.play.manualFielding.baseSelected = true;
  return true;
}
export function fieldBall(g) {
  if (!manualDefenseActive(g) || g.phase !== 'field') return false;
  refreshManualAvailability(g);
  const p = g.play, m = p.manualFielding;
  if (!m.fieldable) return false;
  p.active = m.role; p.possession = true; p.throwTime = p.time;
  m.fieldedAt = p.time; m.fieldedAs = p.ground ? 'ground' : 'air';
  const catchPoint = [...g.ball];
  if (!p.ground) {
    p.caught = true; g.outs++; p.retired.push(0);
    if (p.rewardCatch?.converted) Object.assign(p.rewardCatch, { caughtAt: p.time, catcher: m.role, catchPoint });
  }
  g.ball = [g.fielders[m.role][0], 1.5, g.fielders[m.role][2]];
  refreshDefense(g);
  if (fieldedOutfieldHit(p)) holdOutfieldHit(g);
  refreshManualAvailability(g); return true;
}
export function tagRunner(g) {
  if (!manualDefenseActive(g) || g.phase !== 'field') return false;
  const p = g.play, m = p.manualFielding, runner = taggableRunner(g);
  if (!runner) return false;
  p.retired.push(runner.from); g.outs++;
  m.tagging = { at: p.time, runnerId: runner.from, position: [...runner.pos] };
  if (p.caught && g.outs >= 3) { finishManualCatch(g); }
  else if (!p.caught && (g.outs >= 3 || g.runners.every(r => p.retired.includes(r.from) || r.arrived))) {
    settle(g); p.awarded = true;
    result(g, 'TAG! OUT!', 'The fielder controls the ball and tags the runner away from a base.', 'out', false, true);
  }
  refreshManualAvailability(g); return true;
}
function finishManualCatch(g) {
  const p = g.play;
  const bases = p.startBases.map((occupied, i) => occupied && !p.retired.includes(i + 1));
  setBases(g, bases, g.baseRunnerCharacterIds);
  p.awarded = true; resetCount(g);
  result(g, 'CAUGHT! OUT!', 'You caught the ball before it touched the ground. The batter is out; runners return to retouch their bases.', 'out');
}
function runnersReadyToSettle(g) {
  const p = g.play;
  if (g.runners.some(runner => !runner.arrived && !p.retired.includes(runner.from))) return false;
  if (!canControlRunners(g)) return true;
  p.runnersSettledAt ??= p.time;
  return p.time - Math.max(p.runnersSettledAt, p.manualFielding?.fieldedAt ?? 0) >= ARCADE_RUNNER_WINDOW;
}
function tickManualField(g, dt) {
  const p = g.play, m = p.manualFielding;
  // This cap precedes every pending throw/carry branch. A human who does not
  // carry to their own bag, or any incomplete relay, cannot hold the room open.
  // Only a completed catch, tag or receiving-bag race may add an out.
  if (p.time >= MANUAL_DEFENSE.maxPlayDuration) {
    if (p.thrown) p.thrown.incomplete = true;
    m.carryToBase = null;
    if (p.caught) { finishManualCatch(g); return; }
    settle(g); p.awarded = true;
    result(g, 'SAFE!', 'The defense did not complete the play before the runners finished their routes.', 'safe');
    return;
  }
  if (p.thrown) { tickThrow(g, dt); return; }
  if (p.caught) {
    const holder = g.fielders[p.active]; g.ball = [holder[0], 1.5, holder[2]];
    if (g.outs >= 3 || g.runners.filter(r => r.from > 0 && !p.retired.includes(r.from)).every(r => distance(r.pos, BASES[r.from]) < .2)) finishManualCatch(g);
    return;
  }
  if (p.possession) {
    const holder = g.fielders[p.active]; g.ball = [holder[0], 1.5, holder[2]];
    if (fieldedOutfieldHit(p)) holdOutfieldHit(g);
    // A held ball keeps the runners live. End a completed route or a bounded
    // hold without inventing an automatic throw or a putout for the learner.
    if ((!g.runnerControl && p.time - m.fieldedAt > MANUAL_DEFENSE.holdDuration) || runnersReadyToSettle(g)) {
      settle(g); p.awarded = true;
      result(g, p.retired.length ? 'TAG! OUT!' : 'BASE HIT!', 'The runners finish their routes while the defense holds the ball.', p.retired.length ? 'out' : 'safe', false, Boolean(m.tagging));
    }
  } else {
    p.ground = advanceBall(g.ball, p.velocity, p.ground, dt, p.read?.airFlightRate);
    if (!p.ground && Math.hypot(g.ball[0], g.ball[2]) > 62) {
      const runs = p.startBases.filter(Boolean).length + 1;
      g.score[g.half] += runs; setBases(g, [false, false, false]); p.awarded = true; resetCount(g);
      result(g, 'HOME RUN!', `${runs} run${runs === 1 ? '' : 's'} score. The ball clears the fence before the defense can catch it.`, 'homer'); return;
    }
  }
  const routesFinished = p.ground && runnersReadyToSettle(g)
    && p.time >= Math.max(0, ...g.runners.map(r => r.duration)) + .75;
  if (routesFinished && g.phase === 'field') {
    settle(g); p.awarded = true;
    const double = g.runners.some(r => r.from === 0 && r.to === 2);
    result(g, double ? 'DOUBLE!' : 'BASE HIT!', 'The runners complete their routes before the defense can make a play.', 'safe');
  }
}
function tickField(g, dt, input) {
  const p = g.play; p.time += dt; p.dive = Math.max(0, (p.dive || 0) - dt);
  if (manualDefenseActive(g)) moveManualDefender(g, dt, input);
  updateRunners(g, dt);
  if (g.runnerControl) runNextBags(g);
  moveDefense(g, dt);
  if (manualDefenseActive(g)) { tickManualField(g, dt); refreshManualAvailability(g); return; }
  if (p.thrown) { tickThrow(g, dt); return; }
  if (fieldedOutfieldHit(p)) { holdOutfieldHit(g); return; }
  if (p.guaranteedBases) { tickGuaranteedContact(g, dt); return; }
  if (p.caught) {
    if (g.runners.filter(r => r.from > 0).every(r => distance(r.pos, BASES[r.from]) < .2)) {
      resetCount(g); result(g, 'CAUGHT! OUT!', 'The catch retires the batter. Runners return to retouch; this play holds them rather than attempting a tag-up. Review how teammates cover the bags and back up the catch.', 'out');
    }
    return;
  }
  if (p.steal) {
    if (p.time > 2.4) { settleSteal(g, true); result(g, 'STOLEN BASE', 'The runner took second. Use the catcher’s throw to second to attempt the tag.', 'safe', true, true); }
    return;
  }
  const fielder = g.fielders[p.active];
  if (p.possession) {
    g.ball = [fielder[0], 1.5, fielder[2]];
    if (p.contact?.weakSingleMiss && p.time - p.throwTime >= .16) throwTo(g, 1, { automatic: true });
    else if (g.half === 0 && !g.guided && p.time - p.throwTime > .24) {
      const candidates = g.runners.filter(r => r.to !== r.from && r.duration - r.clock > distance(fielder, BASES[r.to]) / 32 + .4);
      const target = p.read.outfield ? p.defense.recommended : candidates.sort((a, b) => b.to - a.to)[0]?.to || 1;
      throwTo(g, target, { automatic: true });
    }
  } else {
    p.ground = advanceBall(g.ball, p.velocity, p.ground, dt);
    if (!p.ground && Math.hypot(g.ball[0], g.ball[2]) > 62) {
      const runs = g.bases.filter(Boolean).length + 1; g.score[g.half] += runs; setBases(g, [false, false, false]); resetCount(g);
      result(g, 'HOME RUN!', `${runs} run${runs === 1 ? '' : 's'} score. Strong contact sent the ball over the fence.`, 'homer'); return;
    }
    const manual = !p.rewardCatch?.converted && !p.contact?.weakSingleMiss && g.half === 1 && (input.x || input.y);
    if (manual) {
      const length = Math.hypot(input.x, input.y) || 1;
      fielder[0] = clamp(fielder[0] + input.x / length * (p.dive ? 24 : 15) * dt, -65, 65);
      fielder[2] = clamp(fielder[2] + input.y / length * (p.dive ? 24 : 15) * dt, -68, 4);
    } else if (g.half === 1 || p.time > p.reaction) moveToward(fielder, p.ground && p.time > p.read.catchTime ? g.ball : p.landing, p.dive ? 16 : 8.5, dt);
    const reach = p.dive ? 3.2 : 1.65;
    if (p.time > .25 && g.ball[1] < (p.dive ? 3.3 : 2.7) && distance(fielder, g.ball) < reach) {
      if (!p.ground) {
        g.outs++; p.caught = true; p.possession = true; p.throwTime = p.time; g.ball = [fielder[0], 1.5, fielder[2]];
        if (p.rewardCatch?.converted) { p.retired.push(0); Object.assign(p.rewardCatch, { caughtAt: p.time, catcher: p.active, catchPoint: [...g.ball] }); }
        refreshDefense(g); return;
      }
      p.possession = true; p.throwTime = p.time; g.ball = [fielder[0], 1.5, fielder[2]]; refreshDefense(g);
      if (fieldedOutfieldHit(p)) holdOutfieldHit(g);
    }
  }
  if (p.time > 16) { settle(g); result(g, 'BASE HIT', 'The runners advance. Get to the ball, then choose a base with a play. Fielding assist helps you reach it.', 'safe'); }
}
// Called once at contact by the presentation layer. Forecast the same ball and
// fielders on an isolated snapshot, so a catch before the fence is not a homer.
export function homeRunPending(g) {
  const p = g.play;
  if (g.phase !== 'field' || !p || p.rewardCatch?.converted || p.ground || p.possession || p.caught || p.thrown || p.steal) return false;
  if (p.guaranteedBases) return p.guaranteedBases === 4;
  const forecast = globalThis.structuredClone(g);
  for (let frame = 0; frame < 8 * 120 && forecast.phase === 'field' && !forecast.play.ground && !forecast.play.possession && !forecast.play.caught; frame++) {
    tickField(forecast, 1 / 120, { x: 0, y: 0 });
  }
  return forecast.phase === 'result' && forecast.event?.kind === 'homer';
}
// The learner coaches both defenses. Freeze at possession in either half.
export function waitingForThrow(g) {
  const p = g.play;
  if (manualDefenseActive(g) || arcadeCpuOutfield(g)) return false;
  return Boolean((!p?.guaranteedBases || p.outfieldChoice) && !p?.contact?.weakSingleMiss && g.guided && ['field', 'steal'].includes(g.phase) && p?.possession && !p.thrown && !p.caught && (!fieldedOutfieldHit(p) || p.outfieldChoice));
}
// UI may finish player, lead-off and umpire gestures while play state stays frozen.
export function stepVisuals(g, dt) {
  dt = clamp(dt, 0, .05);
  g.swingTime = Math.max(0, g.swingTime - dt);
  g.umpireTime = Math.max(0, g.umpireTime - dt);
  if (g.leadOff?.active && (['ready','pitch'].includes(g.phase) || g.phase === 'result' && g.camera === 'bat')) {
    g.leadOff.elapsed = Math.min(g.leadOff.duration, g.leadOff.elapsed + dt);
    if (g.leadOff.duration - g.leadOff.elapsed <= 1e-9) { g.leadOff.elapsed = g.leadOff.duration; g.leadOff.active = false; }
  }
}
export function step(g, dt, input = { x: 0, y: 0 }) {
  if (waitingForThrow(g) || needsScenarioRead(g)) return;
  dt = clamp(dt, 0, .05); stepVisuals(g, dt);
  if (g.phase === 'pitch') {
    const p = g.pitch;
    if (!p.released) {
      const windupStep = Math.min(dt, Math.max(0, p.windupDuration - p.windupElapsed));
      p.windupElapsed += windupStep; dt = Math.max(0, dt - windupStep);
      if (p.windupDuration - p.windupElapsed > 1e-9) return;
      p.windupElapsed = p.windupDuration; p.released = true;
    }
    // Duration and elapsed retain their flight-only meaning, including a split release step.
    g.elapsed += dt; p.flightElapsed = g.elapsed;
    if (g.advanced) {
      pitchPosition(p, clamp(g.elapsed / p.duration, 0, 1.1), g.ball);
    } else {
    if (g.half === 1) { p.vx = clamp(p.vx + (input.x || 0) * 2.6 * dt, -1.6, 1.6); p.vy = clamp(p.vy - (input.y || 0) * 2 * dt, -1.2, 1.2); }
    const breakX = p.hand === 'left' ? -p.curve : p.curve;
    g.ball[0] += (p.vx + breakX * Math.sin(g.elapsed / p.duration * Math.PI)) * dt;
    g.ball[1] = clamp(g.ball[1] + p.vy * dt, .2, 3.3);
    g.ball[2] = -14 + g.elapsed / p.duration * 14;
    }
    if (g.mode === 'random' && g.ball[2] >= -.25) {
      p.cpuRead = true;
      if (g.scenario.kind === 'steal') { g.strikes = 1; startSteal(g); }
      else { g.stats.contact++; g.swingTime = .4; contact(g, .6, ['bunt', 'squeeze'].includes(g.scenario.kind), 0, g.scenario.velocity); }
      return;
    }
    if (!g.networked && g.guided && !g.manualSwing && g.half === 0 && g.ball[2] >= -.25) {
      g.swingTime = .4; p.swung = true; g.stats.contact++;
      contact(g, p.quality, false, p.angle); return;
    }
    if ((g.half === 0 || g.networked) && p.swung) { p.swingAge += dt; if (attemptContact(g)) return; }
    if (!g.networked && g.mode !== 'random' && g.half === 1 && (g.advanced ? g.ball[2] >= p.tapZ : g.ball[2] > -.65) && !p.cpuRead) {
      p.cpuRead = true;
      if (g.practice) { const d = DEFENSIVE_DRILLS.find(d => d.id === g.practice); g.swingTime = .4; contact(g, .6, d.bunt || false, 0, d.velocity); return; }
      if (g.advanced) {
        p.swung = true; g.swingTime = .4;
        p.contactChecked = true;
        const quality = clamp(1 - Math.abs(p.timing - .725), 0, 1);
        const hit = zoneContact({ ...pitchMatchup(g), quality, timing: p.timing, direction: (random(g) - .5) * 1.2, random: () => random(g) });
        if (hit) { g.stats.contact++; contact(g, quality, false, 0, null, hit); return; }
      } else if (Math.abs(g.ball[0]) < 1.05 && g.ball[1] > .5 && g.ball[1] < 2.6 && random(g) < .82) {
        const bunt = g.outs < 2 && (g.bases[0] || g.bases[2]) && random(g) < .55;
        // Favor balls on the ground in learning mode so learners get to choose a throw.
        const quality = g.guided ? .2 + random(g) * .5 : .32 + random(g) * .61;
        g.swingTime = .4; contact(g, quality, bunt, (random(g) - .5) * 1.5); return;
      }
      if (!g.advanced) p.swung = Math.abs(g.ball[0]) < 1.25 && random(g) < .35;
    }
    if (g.ball[2] > .95) finishPitch(g);
  } else if (g.phase === 'field' || g.phase === 'steal') {
    tickField(g, dt, input);
    if (g.play?.ground) g.play.groundAt ??= g.play.time;
  }
}

export { armLeadOff };
