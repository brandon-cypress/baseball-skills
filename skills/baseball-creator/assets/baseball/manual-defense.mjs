import { BASES, FIELDERS, predictBall } from './defense.mjs';
// Shared authoritative inputs and base-path timing for the first-person
// defense. Presentation maps these coordinates; it never supplies a verdict.
export const MANUAL_DEFENSE = Object.freeze({ firstLegDuration: 8, referenceFirstLegDuration: 10, legDuration: 10, walkSpeed: 4.4, sprintSpeed: 6.2, fieldReach: 2.6, tagReach: 1.6, holdDuration: 40, maxPlayDuration: 45, infieldRadius: 42 * 14 / 19.4 });
const ONLINE_AIR_FLIGHT_RATE = .6;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const distance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
// The automatic read looks for an early interception. A human needs to start
// with the defender responsible for where this final ball flight is going.
// Air balls use their landing; rollers use where they finish rolling. This
// runs after contact conversions and does not draw or change any random roll.
export function selectManualDefender(velocity, bunt, fielders, read, extendAirTime = false) {
  const path = predictBall(velocity), airborne = velocity[1] >= 9;
  const destination = airborne ? path.find(sample => sample.ground) || path.at(-1) : path.at(-1);
  const target = [destination.pos[0], 0, destination.pos[2]];
  const outfield = !bunt && distance(target, BASES[0]) > MANUAL_DEFENSE.infieldRadius + 1e-7;
  const candidates = outfield ? ['LF', 'CF', 'RF'] : ['P', 'C', '1B', '2B', 'SS', '3B'];
  const position = id => fielders?.[id] || FIELDERS[id];
  const nearest = candidates.sort((a, b) => distance(position(a), target) - distance(position(b), target)
    || Number(b === read.active) - Number(a === read.active))[0];
  // Preserve called bunt rotations, which already choose an infield defender.
  const active = bunt && candidates.includes(read.active) ? read.active : nearest;
  const fieldSide = active === 'LF' ? 'left' : active === 'RF' ? 'right' : target[0] < 0 ? 'left' : target[0] > 0 ? 'right' : 'center';
  const playType = read.playType === 'popup' ? 'popup' : outfield && (read.playType === 'extra-base' || distance(target, BASES[0]) >= 52) ? 'extra-base' : 'single';
  const manualRead = { ...read, active, outfield, intercept: target, catchTime: destination.time, fieldSide, playType };
  if (!extendAirTime || path.some(sample => !sample.ground && distance(sample.pos, BASES[0]) > 62)) return manualRead;
  const extendedPath = predictBall(velocity, ONLINE_AIR_FLIGHT_RATE);
  const landing = extendedPath.find(sample => sample.ground) || extendedPath.at(-1);
  return { ...manualRead, airFlightRate: ONLINE_AIR_FLIGHT_RATE, landing: [...landing.pos], catchTime: landing.time };
}
export function manualDefenseEnabled(g) {
  return g.manualFielding === true && (g.networked === true || g.manualFieldingHalf === g.half);
}
export function manualDefenseActive(g) { return manualDefenseEnabled(g) && Boolean(g.play?.manualFielding); }
export function pathTime(runner, path) {
  const start = runner.pathStart ?? runner.from;
  if (!runner.legTiming) return runner.duration * (path - start) / Math.max(1e-9, runner.to - start);
  const firstPart = runner.from === 0 ? Math.max(0, Math.min(path, 1) - Math.min(start, 1)) : 0;
  return firstPart * runner.legTiming.first + Math.max(0, path - start - firstPart) * runner.legTiming.other;
}
export function pathPosition(runner) {
  const start = runner.pathStart ?? runner.from, clock = Math.max(0, runner.clock || 0);
  if (!runner.legTiming) return start + (runner.to - start) * clamp(clock / runner.duration, 0, 1);
  const firstPart = runner.from === 0 ? Math.max(0, Math.min(runner.to, 1) - Math.min(start, 1)) : 0;
  const firstTime = firstPart * runner.legTiming.first;
  return Math.min(runner.to, start + (clock <= firstTime ? clock / runner.legTiming.first : firstPart + (clock - firstTime) / runner.legTiming.other));
}
export function initializeManualDefense(g) {
  if (!manualDefenseEnabled(g)) return;
  const p = g.play, pos = g.fielders[p.origin];
  p.manualFielding = { role: p.origin, fieldedAt: null, fieldedAs: null, selectedBase: p.defense?.recommended || 1, fieldable: false, taggable: false, taggableRunner: null, yaw: Math.atan2(g.ball[0] - pos[0], g.ball[2] - pos[2]), throwAt: null, tagging: null, carryToBase: null,
    runnerTiming: { firstLegDuration: MANUAL_DEFENSE.firstLegDuration, referenceFirstLegDuration: MANUAL_DEFENSE.referenceFirstLegDuration, otherLegDuration: MANUAL_DEFENSE.legDuration } };
  for (const runner of g.runners) {
    runner.legTiming = { first: runner.from === 0 ? MANUAL_DEFENSE.firstLegDuration : MANUAL_DEFENSE.legDuration, other: MANUAL_DEFENSE.legDuration };
    runner.duration = Math.max(1e-9, pathTime(runner, runner.to));
  }
  refreshManualAvailability(g);
}
export function moveManualDefender(g, dt, input) {
  if (!manualDefenseActive(g)) return;
  const m = g.play.manualFielding;
  if (!input || !Number.isFinite(input.yaw)) return;
  m.yaw = Math.atan2(Math.sin(input.yaw), Math.cos(input.yaw));
  const forward = clamp(Number(input.forward) || 0, -1, 1), strafe = clamp(Number(input.strafe) || 0, -1, 1), length = Math.max(1, Math.hypot(forward, strafe));
  const speed = input.sprint === true ? MANUAL_DEFENSE.sprintSpeed : MANUAL_DEFENSE.walkSpeed, pos = g.fielders[m.role];
  // Yaw zero looks toward home (+Z), matching the Three.js adapter.
  pos[0] = clamp(pos[0] + (Math.sin(m.yaw) * forward - Math.cos(m.yaw) * strafe) / length * speed * dt, -65, 65);
  pos[2] = clamp(pos[2] + (Math.cos(m.yaw) * forward + Math.sin(m.yaw) * strafe) / length * speed * dt, -68, 4);
}
export function taggableRunner(g) {
  if (!manualDefenseActive(g)) return null;
  const p = g.play, m = p.manualFielding;
  if (g.phase !== 'field' || !p.possession || p.thrown || p.active !== m.role) return null;
  return g.runners.find(r => !p.retired.includes(r.from) && !(p.caught && r.from === 0) && distance(g.fielders[m.role], r.pos) <= MANUAL_DEFENSE.tagReach && ![0, 1, 2, 3, 4].some(base => distance(r.pos, BASES[base]) <= .65)) || null;
}
export function refreshManualAvailability(g) {
  if (!manualDefenseActive(g)) return;
  const p = g.play, m = p.manualFielding;
  m.fieldable = g.phase === 'field' && !p.possession && !p.thrown && !p.caught && p.time > .15 && g.ball[1] <= (p.ground ? 1.2 : 2.7) && distance(g.fielders[m.role], g.ball) <= MANUAL_DEFENSE.fieldReach;
  const runner = taggableRunner(g);
  m.taggable = Boolean(runner); m.taggableRunner = runner?.from ?? null;
}
