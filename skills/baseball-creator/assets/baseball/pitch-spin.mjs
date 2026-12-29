const TAU = Math.PI * 2;
const normalize = ([x, y, z]) => {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
};
const positiveTime = value => Number.isFinite(value) ? Math.max(0, value) : 0;

export const BASELINE_DEPLOYED_SPIN_RATES = Object.freeze({fastball:3.4,curveball:2.7,changeup:1.85});
export const SPIN_SPEED_MULTIPLIER = 4;
// Illustrative animation rates only.
export const PITCH_SPIN_PROFILES = Object.freeze({
  fastball: Object.freeze({
    title:'Four-seam fastball',
    cyclesPerSecond:BASELINE_DEPLOYED_SPIN_RATES.fastball*SPIN_SPEED_MULTIPLIER, speedMultiplier:SPIN_SPEED_MULTIPLIER,
    anchorQuaternion:Object.freeze([.4891743850167349,-.4940218250224979,.6218999679887316,-.36040433857065873]),
    axisKind:'transverse backspin', axisTiltDegrees:0,
    cue:'The top of the ball rolls back toward the mound. Its leading face turns up, helping it drop less than a gravity-only pitch.',
  }),
  curveball: Object.freeze({
    title:'Curveball',
    cyclesPerSecond:BASELINE_DEPLOYED_SPIN_RATES.curveball*SPIN_SPEED_MULTIPLIER, speedMultiplier:SPIN_SPEED_MULTIPLIER,
    anchorQuaternion:Object.freeze([.3314310104316836,-.3517160744033795,.7386247042878626,-.4699817385241443]),
    axisKind:'tilted topspin', axisTiltDegrees:45,
    cue:'The top rolls toward home. Follow a stitch down the leading face as the ball breaks down and toward the glove side.',
  }),
  slider: Object.freeze({
    title:'Slider',
    cyclesPerSecond:12,
    anchorQuaternion:Object.freeze([0,Math.sin(.24),0,Math.cos(.24)]),
    axisKind:'gyro spin with tilt', axisComponents:Object.freeze([-.13,.37,.92]),
    cue:'From behind home, the seams spiral around the flight line. This tilted slider has a small glove-side break.',
  }),
  knuckleball: Object.freeze({
    title:'Knuckleball',
    cyclesPerSecond:0,
    anchorQuaternion:Object.freeze([Math.sin(.45),0,0,Math.cos(.45)]),
    axisKind:'no rotation',
    cue:'Pick a red stitch. It stays put in this zero-spin example. The ball can drift in flight even when its seams barely turn.',
  }),
  changeup: Object.freeze({
    title:'Change-up',
    cue:'This example mixes side spin with a little backspin. Look for an oblique turn with a slight change of axis.',
    cyclesPerSecond:BASELINE_DEPLOYED_SPIN_RATES.changeup*SPIN_SPEED_MULTIPLIER, speedMultiplier:SPIN_SPEED_MULTIPLIER,
    anchorQuaternion:Object.freeze([.0211293039051098,-.817662235369959,.07497615643145664,-.5704038896545613]),
    axisKind:'arm-side sidespin with slight backspin and visual precession', axisComponents:Object.freeze([.24,-.94,.23]),
  }),
});

function axisQuaternion(axis, angle) { const sine=Math.sin(angle/2);return [...axis.map(value=>value*sine),Math.cos(angle/2)]; }
function multiplyQuaternion([ax,ay,az,aw],[bx,by,bz,bw]) {
  return [aw*bx+ax*bw+ay*bz-az*by,aw*by+ay*bw+az*bx-ax*bz,aw*bz+az*bw+ax*by-ay*bx,aw*bw-ax*bx-ay*by-az*bz];
}

// Keep the anonymous arcade pitch heuristic. Never substitute a fastball for a named pitch.
function resolvePitch(pitch) {
  if (pitch?.type == null) return {type:Math.abs(pitch?.curve || 0) > .3 ? 'curveball' : 'fastball'};
  const key = String(pitch.type).toLowerCase().replace(/[\s‐–-]+/g, '').replace(/s$/, '');
  if (['fourseamfastball','4seamfastball','fourseamer','4seamer','fourseam','4seam'].includes(key)) return {type:'fastball'};
  if (/^12(?:to)?6(?:curve(?:ball)?)?$/.test(key)) {
    if (pitch.tiltDegrees != null && pitch.tiltDegrees !== 0) throw new RangeError('A 12–6 illustration uses zero tilt.');
    return {type:'curveball', tiltDegrees:0};
  }
  if (Object.hasOwn(PITCH_SPIN_PROFILES, key)) return {type:key, tiltDegrees:pitch.tiltDegrees};
  throw new RangeError('No spin profile for ' + pitch.type + '. Choose a supported pitch or specify a custom rotation.');
}

export function pitchSpin(pitch, elapsed = 0) {
  if (typeof pitch === 'string') pitch = {type:pitch, released:true};
  const {type,tiltDegrees} = resolvePitch(pitch);
  const profile = PITCH_SPIN_PROFILES[type];
  const target = pitch?.target;
  const forward = normalize([Number.isFinite(target?.[0]) ? target[0] : pitch?.aim || 0, Number.isFinite(target?.[1]) ? target[1] - 1.5 : 0, 14]);
  const backspin = normalize([-forward[2], 0, forward[0]]);
  const [x,y,z] = forward, [a,b,c] = backspin;
  const up = [b*z-c*y,c*x-a*z,a*y-b*x];
  const hand = pitch?.hand ?? 'right';
  if (!['left','right'].includes(hand)) throw new RangeError('Use hand "left" or "right" for the pitcher.');
  const sign = hand === 'left' ? -1 : 1;
  // A spin axis is an axial vector. Mirror glove-side break without flipping topspin.
  let axis = backspin;
  if (type === 'curveball') {
    const tilt = tiltDegrees ?? profile.axisTiltDegrees;
    if (!Number.isFinite(tilt) || tilt < 0 || tilt > 90) throw new RangeError('Curve tilt must be 0–90 degrees.');
    const angle = tilt * Math.PI / 180;
    axis = normalize(backspin.map((n,i) => n * Math.cos(angle) - sign * up[i] * Math.sin(angle)));
  } else if (profile.axisComponents) {
    const [back,vertical,depth] = profile.axisComponents;
    axis = normalize(backspin.map((n,i) => n*back + sign*(up[i]*vertical + forward[i]*depth)));
  }
  const flight = pitch?.released === true ? positiveTime(pitch.flightElapsed ?? elapsed) : 0;
  const time = Number.isFinite(pitch?.duration) ? Math.min(flight, positiveTime(pitch.duration)) : flight;
  const spin = { type, axis, angle: time ? time * TAU * profile.cyclesPerSecond * (type === 'curveball' ? -1 : 1) : 0, time, initialQuaternion:[...profile.anchorQuaternion], profile };
  if (type === 'curveball') spin.tiltDegrees = tiltDegrees ?? profile.axisTiltDegrees;
  if (type === 'changeup') {
    // Small, uneven visual precession uses only the recorded flight clock.
    // It changes seam orientation, never the ball center or the pitch physics.
    const transverse=.06*(Math.sin(TAU*1.35*time)+.3*Math.sin(TAU*2.17*time));
    const gyro=.035*(Math.sin(TAU*.83*time+.7)-Math.sin(.7));
    spin.precessionQuaternion=multiplyQuaternion(axisQuaternion(forward,sign*gyro),axisQuaternion(backspin,transverse));
  }
  // XYZW. Set this absolute world orientation every frame, including seeks and cuts.
  const initial = pitch?.releaseQuaternion ?? spin.initialQuaternion;
  if (!Array.isArray(initial) || initial.length !== 4 || !initial.every(Number.isFinite) || Math.abs(Math.hypot(...initial)-1) > 1e-5) {
    throw new RangeError('Supply a unit XYZW releaseQuaternion.');
  }
  spin.initialQuaternion = [...initial];
  const base = spin.angle ? multiplyQuaternion(axisQuaternion(axis,spin.angle),initial) : [...initial];
  spin.quaternion = spin.precessionQuaternion ? multiplyQuaternion(spin.precessionQuaternion,base) : base;
  return spin;
}

export function ballSpin(game) {
  const play = game.play;
  if (!play) return pitchSpin(game.pitch, game.elapsed);
  const { thrown, landing, groundAt } = play;
  const pitch = game.pitch ?? play.spinPitch;
  // Contact is scored on the tap. In the close-up the barrel arrives halfway
  // through the swing. Keep the same stitches rolling until that instant.
  const meet = pitch?.released && pitch.swung && !play.steal ? (game.swingDuration || .4) / 2 : 0;
  const held = play.possession || play.caught;
  const clock = positiveTime(held ? play.throwTime : play.time);
  let initial = [0,0,0,1];
  if (pitch?.released) {
    const pose = pitchSpin({ ...pitch, duration:undefined, flightElapsed:positiveTime(pitch.flightElapsed) + Math.min(clock, meet) });
    if (clock < meet && !held) return pose;
    initial = pose.quaternion;
  }
  // Preserve seam phase through a bounce, a catch and a camera change.
  const time = Math.max(0, clock - meet);
  const axis = landing && Math.hypot(landing[0], landing[2]) > 0 ? normalize([-landing[2], 0, landing[0]]) : [1, 0, 0];
  const rolling = Number.isFinite(groundAt) ? Math.max(0, clock - Math.max(groundAt, meet)) : 0;
  const angle = (time - 2*rolling) * TAU * 2.4;
  const quaternion = multiplyQuaternion(axisQuaternion(axis,angle),initial);
  // Possession stays true during throws. Count a whole number of turns per
  // leg so a relay can pick up the exact receiving pose from its own clock.
  if (thrown?.release && thrown.to && thrown.from && thrown.duration > 0) {
    const dx = thrown.to[0] - thrown.from[0], dz = thrown.to[2] - thrown.from[2];
    const flight = Math.min(thrown.duration, positiveTime(thrown.time));
    const turns = Math.max(1, Math.round(thrown.duration * PITCH_SPIN_PROFILES.fastball.cyclesPerSecond));
    const turn = TAU * turns * (flight / thrown.duration), back = normalize([-dz, 0, dx]);
    return { type:'throw', axis:back, angle:turn, time:flight, quaternion:multiplyQuaternion(axisQuaternion(back,turn),quaternion) };
  }
  return { type:'contact', axis, angle, time, quaternion };
}
