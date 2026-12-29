// Straight-up team defense. Responsibilities are shared by simulation and coaching UI.
export const BASES = [[0, 0, 0], [14, 0, -14], [0, 0, -28], [-14, 0, -14], [0, 0, 0]];
export const FIELDERS = { P: [0, 0, -14], C: [0, 0, 2], '1B': [12, 0, -16], '2B': [9, 0, -25], SS: [-9, 0, -25], '3B': [-13, 0, -16], LF: [-24, 0, -41], CF: [0, 0, -49], RF: [24, 0, -41] };
export const POSITION_NAMES = { P: 'Pitcher', C: 'Catcher', '1B': 'First baseman', '2B': 'Second baseman', SS: 'Shortstop', '3B': 'Third baseman', LF: 'Left fielder', CF: 'Center fielder', RF: 'Right fielder' };
export const BASE_NAMES = ['', 'first', 'second', 'third', 'home'];
export const ROLE_COLORS = { ball: 0xffcf54, cover: 0x67b9ff, cutoff: 0xd3a1ff, backup: 0x72dcac };
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const point = (x, z) => [x, 0, z];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const DEFENSIVE_DRILLS = [
  { id: 'ss-double', name: 'Shortstop · 6–4–3 double play', bases: [true, false, false], outs: 0, velocity: [-12, 0, -31] },
  { id: 'second-double', name: 'Second base · 4–6–3 double play', bases: [true, false, false], outs: 0, velocity: [12, 0, -31] },
  { id: 'third-grounder', name: 'Third base · grounder and coverage', bases: [false, false, false], outs: 1, velocity: [-23, 0, -27] },
  { id: 'first-grounder', name: 'First base · pitcher covers first', bases: [false, false, false], outs: 1, velocity: [22, 0, -29] },
  { id: 'comebacker', name: 'Pitcher · true comebacker', bases: [true, false, false], outs: 1, velocity: [0, 0, -32] },
  { id: 'left-relay', name: 'Left field · relay to third', targetBase: 3, bases: [true, false, false], outs: 1, velocity: [-38, 8, -43] },
  { id: 'right-relay', name: 'Right field · relay to third', targetBase: 3, bases: [true, false, false], outs: 1, velocity: [38, 8, -43] },
  { id: 'center-home', name: 'Center field · cutoff to home', bases: [false, true, false], outs: 1, velocity: [0, 10, -70] },
  { id: 'bunt-second', name: 'Bunt · protect third with runner on second', bases: [false, true, false], outs: 0, velocity: [-3, 1.3, -6], bunt: true },
  { id: 'squeeze', name: 'Squeeze · tag at home or out at first', bases: [false, false, true], outs: 1, velocity: [3, 1.3, -8], bunt: true },
];
export function advanceBall(ball, velocity, ground, dt, airFlightRate = 1) {
  const flightStep = ground ? dt : dt * airFlightRate;
  ball[0] += velocity[0] * flightStep; ball[2] += velocity[2] * flightStep;
  if (!ground) { velocity[1] -= 18 * flightStep; ball[1] += velocity[1] * flightStep; }
  if (ball[1] <= .22) { ball[1] = .22; ground = true; velocity[1] = 0; }
  if (ground) { const drag = Math.exp(-.85 * dt); velocity[0] *= drag; velocity[2] *= drag; }
  const radius = Math.hypot(ball[0], ball[2]);
  if (radius > 61 && ball[1] < 3.5) { ball[0] *= 61 / radius; ball[2] *= 61 / radius; velocity[0] *= .1; velocity[2] *= .1; }
  return ground;
}
export function predictBall(velocity, airFlightRate = 1) {
  const ball = [0, 1.1, 0]; const v = [...velocity]; let ground = false; const path = [];
  for (let t = 1 / 120; t <= 9; t += 1 / 120) {
    ground = advanceBall(ball, v, ground, 1 / 120, airFlightRate);
    path.push({ time: t, pos: [...ball], ground });
    if (ground && Math.hypot(v[0], v[2]) < .15) break;
  }
  return path;
}
export function readBattedBall(velocity, bunt, bases, fielders = FIELDERS) {
  const path = predictBall(velocity), end = path.at(-1).pos;
  const landing = path.find(sample => sample.ground)?.pos || end;
  const popup = !bunt && velocity[1] >= 9 && distance(landing, BASES[0]) < 42;
  const popupLane = Math.abs(landing[0]) <= Math.max(5, -landing[2] * .3) ? 'center' : landing[0] < 0 ? 'left' : 'right';
  let candidates;
  if (bunt) {
    // A lone R2 keeps the existing protect-third call; R1/R2 uses the sacrifice rotation.
    candidates = distance(end, BASES[0]) < 4 ? ['C'] : end[0] > 2 ? ['1B'] : end[0] < -2 && (!bases[1] || bases[0] || end[2] < -12) ? ['3B'] : ['P'];
  } else candidates = ['3B', 'SS', '2B', '1B', 'LF', 'CF', 'RF', ...(popup ? [] : ['P'])];
  const options = candidates.map(id => {
    const eligible = sample => {
      if (sample.time < .2 || sample.pos[1] > 2.5) return false;
      if (id === 'P' && !bunt && distance(sample.pos, FIELDERS.P) > 3.2) return false;
      if (!popup && ['LF', 'CF', 'RF'].includes(id) && sample.pos[2] > -26) return false;
      if (['3B', 'SS'].includes(id) && sample.pos[0] > 2) return false;
      if (['1B', '2B'].includes(id) && sample.pos[0] < -2) return false;
      return distance(fielders[id], sample.pos) <= Math.max(0, sample.time - .18) * 8.5 + 1.25;
    };
    const hit = path.find(eligible), air = popup ? path.find(sample => !sample.ground && eligible(sample)) : null;
    return { id, time: hit?.time ?? 99, point: hit ? [...hit.pos] : [...end], airTime: air?.time ?? 99, airPoint: air ? [...air.pos] : null };
  }).sort((a, b) => a.time - b.time || distance(fielders[a.id], a.point) - distance(fielders[b.id], b.point));
  let chosen = options[0];
  if (popup) {
    // PDF pp23/25/26: a reachable outfielder calls the infielders off. An
    // outfielder who cannot reach it before the bounce never gets a free catch.
    const preferred = { left: 'LF', center: 'CF', right: 'RF' }[popupLane];
    const airOptions = options.filter(option => option.airPoint);
    const caller = airOptions.find(option => option.id === preferred)
      || airOptions.filter(option => ['LF', 'CF', 'RF'].includes(option.id)).sort((a, b) => a.airTime - b.airTime)[0]
      || airOptions.filter(option => ['SS', '2B'].includes(option.id)).sort((a, b) => a.airTime - b.airTime)[0];
    if (caller) chosen = { ...caller, time: caller.airTime, point: [...caller.airPoint] };
  }
  chosen.point[1] = 0;
  const outfield = ['LF', 'CF', 'RF'].includes(chosen.id);
  return { active: chosen.id, intercept: chosen.point, catchTime: chosen.time, outfield, fly: velocity[1] >= 9, end: [...end], landing: [...landing], playType: popup ? 'popup' : outfield && distance(chosen.point, BASES[0]) >= 52 ? 'extra-base' : 'single', fieldSide: chosen.id === 'LF' ? 'left' : chosen.id === 'RF' ? 'right' : velocity[0] < 0 ? 'left' : velocity[0] > 0 ? 'right' : 'center', popupLane };
}
export function backupPoint(from, base, depth = 8) {
  const target = BASES[base]; const d = Math.max(1, distance(from, target));
  return [target[0] + (target[0] - from[0]) / d * depth, 0, target[2] + (target[2] - from[2]) / d * depth];
}
export function planDefense({ active, ball, intercept = ball, bases, outs = 0, bunt = false, steal = false, outfield = false, targetBase = null, possession = false, turn = false, read = null, origin = null, batterTarget = 2 }) {
  const roles = {};
  const set = (id, role, target, job, why) => { roles[id] = { id, role, target: [...target], job, why }; };
  const cover = (id, base, why = '') => set(id, 'cover', BASES[base], `Cover ${BASE_NAMES[base]}`, why || `Be ready to receive the throw at ${BASE_NAMES[base]}; keep the runner's path clear until the ball arrives.`);
  const backup = (id, from, base, depth = 8) => set(id, 'backup', backupPoint(from, base, depth), `Back up ${BASE_NAMES[base]}`, `Get beyond ${BASE_NAMES[base]} on the line of the throw so an overthrow does not become an extra base.`);
  const source = origin || read?.active || active;
  const fieldSide = read?.fieldSide || (source === 'LF' ? 'left' : source === 'RF' ? 'right' : intercept[0] <= 0 ? 'left' : 'right');
  const left = fieldSide !== 'right';
  const extraBase = outfield && (read?.playType ? read.playType === 'extra-base' : distance(intercept, BASES[0]) >= 52);
  const popup = !bunt && !steal && !turn && read?.playType === 'popup';
  const lane = read?.popupLane || (source === 'LF' ? 'left' : source === 'RF' ? 'right' : 'center');
  const covers = { 1: '1B', 2: ['SS', '3B'].includes(active) ? '2B' : 'SS', 3: '3B', 4: 'C' };
  const defaultOutfield = extraBase ? bases.some(Boolean) ? 4 : 3 : bases[1] ? 4 : bases[0] ? 3 : bases[2] ? 4 : 2;
  let recommended = targetBase || (steal ? 2 : bunt ? bases[2] ? 4 : 1 : outfield ? defaultOutfield : bases.every(Boolean) && outs < 2 ? 4 : bases[0] && outs < 2 ? 2 : 1);
  let relay = null, relayChain = [], sourcePage = null;
  const applyCovers = () => { for (const [base, id] of Object.entries(covers)) if (id && id !== active) cover(id, Number(base)); };
  const cutoff = (id, base, proportion = .5, from = ball) => {
    const target = mix(from, BASES[base], proportion); target[1] = 0;
    set(id, 'cutoff', target, `Cutoff to ${BASE_NAMES[base]}`, `Line up between ${source} and ${BASE_NAMES[base]}, show a target and give a short, controlled relay. The receiver directs the alignment.`);
    return target;
  };
  const supportFielder = (id, fielder) => {
    const radius = Math.max(1, distance(intercept, BASES[0]));
    const behind = [intercept[0] + intercept[0] / radius * 7, 0, intercept[2] + intercept[2] / radius * 7];
    set(id, 'backup', mix(FIELDERS[id], behind, .75), `Back up ${fielder}`, 'Take a separate angle behind the fielder so a missed catch or pickup does not get past both defenders.');
  };
  // Every outfielder reads the ball. Specific document branches refine these jobs.
  for (const id of ['LF', 'CF', 'RF']) {
    const target = mix(FIELDERS[id], intercept, outfield ? id === 'CF' ? .55 : .35 : .26); target[2] -= 5;
    set(id, 'backup', target, 'Back up the batted ball', 'Read the ball off the bat and stay separated behind the player fielding it.');
  }
  cover('1B', 1); cover('2B', 2); cover('SS', 2); cover('3B', 3); cover('C', 4);
  if (bunt) {
    sourcePage = bases[2] ? null : bases[0] && bases[1] ? 20 : bases[0] ? 19 : null;
    covers[1] = '2B'; covers[2] = 'SS';
    if (active === '3B' || bases[2]) { covers[3] = 'SS'; covers[2] = null; }
    if (active === 'C') covers[4] = 'P';
    cover('2B', 1, 'The first baseman charges the bunt. Rotate early so first stays available for the sure out.');
    if (covers[3] === 'SS') cover('SS', 3, 'Replace the charging third baseman; do not leave the next base open.');
    else cover('SS', 2, 'Cover second while the corners charge the sacrifice bunt.');
    if (active !== '1B') set('1B', 'backup', point(5, -5), 'Charge the right side; support pickup', 'Charge under control, yield to the player calling for the ball and listen to the catcher for the throw.');
    if (active !== '3B') {
      if (bases[1] && !bases[0] && !bases[2]) cover('3B', 3, 'With a lone runner on second, keep the existing protect-third call on a soft bunt.');
      else if (possession && covers[3] === '3B') cover('3B', 3, 'After charging, retreat quickly to third once a teammate secures the bunt.');
      else set('3B', 'backup', point(-5, -5), 'Charge the left side; be ready to retreat', 'Charge the sacrifice bunt, listen to the catcher and retreat quickly to third if a teammate fields it.');
    }
    if (active !== 'P') {
      if (active === 'C') cover('P', 4, 'The catcher fields the short bunt. Replace the catcher at the plate.');
      else if (active === '3B' && !bases[2]) { covers[3] = 'P'; covers[2] = 'SS'; cover('P', 3, 'The third baseman fields the bunt; protect the third-base line behind him.'); cover('SS', 2); }
      else set('P', 'backup', point(bases[0] && bases[1] ? -5 : 0, -8), bases[0] && bases[1] ? 'Protect the third-base line' : 'Cover the middle of the field', 'Support the charging corners and listen to the catcher for the next throw.');
    }
    if (bases[0] && bases[1]) backup('LF', ball, 2, 12);
    else set('LF', 'backup', point(-17, -25), 'Come in to back up poor throws', 'Move toward the infield and stay ready to stop a loose throw.');
    backup('CF', ball, 2, 12); backup('RF', ball, 1, 13);
    if (!covers[2]) { covers[2] = 'CF'; cover('CF', 2, 'The shortstop rotates to third. Come in to protect second behind the play.'); }
    if (active !== 'C') roles.C.why = 'Direct the infielders to the available out while keeping home plate protected.';
  } else if (steal) {
    covers[2] = 'SS'; cover('SS', 2, 'This called steal coverage uses the shortstop at second. Receive the throw and tag the runner; touching the bag is not an out.');
    backup('2B', ball, 2, 6); backup('CF', ball, 2, 14);
    set('P', 'backup', point(3, -13), 'Clear the throwing lane', 'Get out of the catcher-to-second line and stay ready for a deflection or a rundown.');
    backup('LF', ball, 3, 12); backup('RF', ball, 1, 12);
  } else if (popup) {
    // PDF pp23-27: catch priority and the return-throw coverage are distinct
    // from a ground single's cutoff system. Teammates yield instead of converging.
    sourcePage = lane === 'right' ? 23 : lane === 'left' ? 25 : 26;
    covers[2] = active === '2B' ? 'SS' : '2B';
    if (lane === 'right') {
      covers[1] = 'P'; covers[2] = 'SS'; applyCovers();
      cover('P', 1, 'Cover first while the right-side fielders read the popup. Call the reachable outfielder for the catch.');
      for (const id of ['1B', '2B']) if (id !== active) set(id, 'backup', mix(FIELDERS[id], intercept, .45), 'Yield to the right fielder; support catch', 'Call only if you can reach the ball; give way to the right fielder and stay ready behind a bobble.');
      backup('LF', ball, 3, 12); if (active !== 'CF') supportFielder('CF', source);
      if (!bases.some(Boolean)) { covers[4] = null; backup('C', ball, 1, 8); }
    } else if (lane === 'left') {
      covers[3] = 'P'; applyCovers();
      cover('P', 3, 'Cover third while the left-side fielders read the popup. Direct the catch without chasing the ball.');
      for (const id of ['3B', 'SS']) if (id !== active) set(id, 'backup', mix(FIELDERS[id], intercept, .45), 'Yield to the left fielder; support catch', 'The left fielder has priority when reachable; the shortstop has priority over the third baseman. Stay ready for a bobble.');
      if (active !== 'CF') supportFielder('CF', source); backup('RF', ball, 2, 12);
      if (!bases.some(Boolean)) { covers[4] = null; backup('C', ball, 3, 8); }
    } else {
      applyCovers();
      set('P', 'backup', point(0, -18), 'Direct the popup coverage', 'Call the center fielder when reachable. One middle infielder yields and covers second; first base stays protected.');
      const partner = covers[2] === '2B' ? 'SS' : '2B';
      if (partner !== active) set(partner, 'backup', mix(FIELDERS[partner], intercept, .4), 'Yield to center; support catch', 'The center fielder has priority. Keep one middle infielder at second for the return throw.');
      if (active !== 'LF') supportFielder('LF', source); if (active !== 'RF') supportFielder('RF', source);
    }
  } else if (outfield) {
    const laneIndex = source === 'LF' ? 0 : source === 'RF' ? 3 : left ? 1 : 2;
    sourcePage = extraBase ? 11 + laneIndex + (bases.some(Boolean) ? 4 : 0) : bases[2] && !bases[0] && !bases[1] ? null : (bases[1] ? 8 : bases[0] ? 5 : 2) + (source === 'LF' ? 0 : source === 'CF' ? 1 : 2);
    if (extraBase && (!targetBase || [3, 4].includes(recommended))) {
      relay = left ? 'SS' : '2B'; const trail = left ? '2B' : 'SS';
      const homeChain = recommended === 4 && bases.some(Boolean) && source !== 'LF';
      covers[1] = !homeChain && batterTarget <= 1 ? '1B' : null; covers[2] = !homeChain && batterTarget > 1 ? '1B' : null; covers[3] = '3B'; covers[4] = 'C'; applyCovers();
      const leadTarget = cutoff(relay, recommended, homeChain ? .43 : .5);
      const trailTarget = mix(leadTarget, BASES[recommended], Math.min(.35, 6 / Math.max(1, distance(leadTarget, BASES[recommended]))));
      set(trail, 'backup', trailTarget, `Trail the ${relay} relay`, 'Stay behind the lead relay on the throwing line, communicate the next throw and recover a ball that gets past the lead player.');
      if (homeChain) {
        cutoff('1B', 4, Math.max(.65, 1 - 12 / Math.max(1, distance(ball, BASES[4]))));
        relayChain = [relay, '1B'];
      } else {
        set('1B', 'cover', BASES[batterTarget > 1 ? 2 : 1], batterTarget > 1 ? 'Trail the batter; cover second' : 'Hold first; be ready to trail', batterTarget > 1 ? 'Check the batter touches first, then trail the runner toward second and be ready for a return throw.' : 'Check the batter touches first. The batter is holding here; stay available for a back-pick and trail only if the runner advances.');
        if (batterTarget > 1) roles['1B'].checkFirstTouch = true;
        relayChain = [relay];
      }
    } else {
      relay = recommended === 4 ? source === 'LF' ? '3B' : '1B' : recommended === 3 ? 'SS' : source === 'RF' ? '2B' : 'SS';
      covers[1] = relay === '1B' ? null : '1B'; covers[2] = relay === 'SS' || relay === '3B' || relay === '1B' ? '2B' : 'SS'; covers[3] = relay === '3B' ? 'SS' : '3B'; covers[4] = 'C';
      if (!bases.some(Boolean) && source === 'LF' && recommended === 2) { covers[1] = 'C'; covers[4] = null; }
      applyCovers(); cutoff(relay, recommended, recommended === 4 ? Math.max(.45, 1 - 12 / Math.max(1, distance(ball, BASES[4]))) : .5); relayChain = [relay];
      if (bases[1] && source !== 'LF' && recommended === 4) cutoff('SS', 3);
      if (!bases.some(Boolean) && source === 'LF' && recommended === 2) {
        backup('1B', ball, 2, 7); roles['1B'].checkFirstTouch = true;
        roles['1B'].why = 'Check the batter touches first, then back up the incoming throw beyond second base.';
      }
    }
    if (extraBase && bases.some(Boolean) && !possession) set('P', 'backup', point(-7, -3), 'Read the play between third and home', 'Stay outside the base path, follow the developing play, then back up the receiving base as the throw begins.');
    else backup('P', ball, recommended, 9);
    if (source === 'CF') {
      if (extraBase) { supportFielder(left ? 'LF' : 'RF', 'CF'); backup(left ? 'RF' : 'LF', ball, left ? 2 : 3, 15); }
      else { supportFielder('LF', 'CF'); supportFielder('RF', 'CF'); }
    } else {
      supportFielder('CF', source);
      backup(source === 'LF' ? 'RF' : 'LF', ball, source === 'LF' ? 2 : recommended === 2 ? 2 : 3, 15);
    }
  } else {
    if (active === '1B') covers[1] = distance(intercept, BASES[1]) < 3 ? '1B' : 'P';
    if (active === '3B') covers[3] = 'SS';
    if (active === 'P') covers[2] = 'SS';
    if (active === '1B') { cover('P', 1, 'Break toward first on a ball to the right side. Receive the first baseman’s feed when he fields away from the bag.'); backup('2B', intercept, 1, 7); }
    else if (active !== 'P') backup('P', intercept, 1, 7);
    for (const [base, id] of Object.entries(covers)) if (id && id !== active) cover(id, Number(base));
    if (active === 'P') backup('2B', intercept, 2, 6);
    else if (active === '3B') cover('SS', 3, 'Replace the third baseman behind the play; the second baseman handles second.');
    else if (active === '1B') cover('SS', 2);
    else if (active === '2B') cover('SS', 2, 'Meet the second baseman’s feed at second, then look to first for two.');
    else if (active === 'SS') cover('2B', 2, 'Meet the shortstop’s feed at second, then look to first for two.');
    if (!bases.some(Boolean)) backup('C', intercept, 1, 12);
    backup('RF', intercept, 1, 16); if (recommended === 2) backup('CF', intercept, 2, 14);
  }
  if (turn) {
    recommended = targetBase || 1; relay = null; relayChain = []; covers[1] = '1B';
    cover('1B', 1); backup('P', ball, 1, 7); backup('RF', ball, 1, 16);
  }
  set(active, 'ball', possession ? ball : intercept, possession ? 'Secure the ball; make the read' : bunt ? 'Field the bunt' : popup ? 'Call for the popup' : 'Field the batted ball', possession ? outfield ? 'Lead the runner with a controlled relay toward the next base. Attempt a force only when the throw can beat the runner.' : 'Know the outs and runners. Choose an available out; do not throw just because a bag is covered.' : popup ? 'Call clearly, make the catch under control and let lower-priority fielders yield. Teammates protect the return throw.' : 'Call for the ball and get the body under control before the transfer. Teammates cover and back up instead of chasing your ball.');
  return { active, roles, covers, relay, relayChain, recommended, sourcePage, playType: popup ? 'popup' : extraBase ? 'extra-base' : bunt ? 'bunt' : outfield ? 'single' : 'ground', title: steal ? 'Steal coverage' : bunt ? bases[2] ? 'Squeeze defense' : bases[1] && !bases[0] ? 'Bunt · protect third' : 'Sacrifice bunt rotation' : popup ? `Popup · ${lane} field priority` : outfield ? `${extraBase ? 'Extra-base hit' : 'Single'} · cutoff to ${BASE_NAMES[recommended]}` : turn ? 'Turn the double play' : `Ground ball · ${active}`, system: sourcePage ? `Defensive situations and strategies · page ${sourcePage}` : 'Straight-up defense · assignments change with the ball, runners and throw.' };
}
