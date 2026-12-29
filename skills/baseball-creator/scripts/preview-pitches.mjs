// Compare the ball orientations offline or export release-to-plate transforms for a renderer.
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { baseballSeamPoint } from '../assets/baseball/baseball-model.mjs';
import { PITCH_SPIN_PROFILES, pitchSpin } from '../assets/baseball/pitch-spin.mjs';

// One staged example per pitch. Visual timing and offsets are illustrative, not tracking data.
// The plate is z=0. Lengths are metres, the release is at (0, 1.7, -14).
const seconds = { fastball:.4, curveball:.48, slider:.44, knuckleball:.55, changeup:.5 };

export function pitchTrack(type, hand = 'right', tiltDegrees) {
  if (!type) throw new RangeError('Name a pitch for the JSON track.');
  const pitch = { type, hand, tiltDegrees, released:true };
  const initial = pitchSpin(pitch);
  type = initial.type;
  if (tiltDegrees != null && type !== 'curveball') throw new RangeError('--tilt only applies to curveballs.');
  const duration = seconds[type];
  const intervals = Math.ceil(duration * 240);
  const side = hand === 'right' ? 1 : -1;
  const tilt = (initial.tiltDegrees ?? 0) * Math.PI / 180;
  const frames = [];
  for (let i = 0; i <= intervals; i++) {
    const p = i / intervals, t = p * duration;
    const spin = pitchSpin(pitch, t);
    let x = 0, y = 1.7 - 4.905 * t*t;
    // Shape the path separately. Gyro spin alone contributes no Magnus break.
    switch (type) {
      case 'fastball': y += .28 * p*p; break;
      case 'curveball': x = side * .32 * Math.sin(tilt) * p*p; y -= .32 * Math.cos(tilt) * p*p; break;
      case 'slider': x = side * .15 * p*p; y -= .05 * p*p; break;
      case 'knuckleball':
        // Smooth uneven drift, reproducible on scrub. Never perturb the seam orientation.
        x = p*p * (.11*Math.sin(5.3*p) + .055*Math.sin(9*p));
        y += p*p * (.08*Math.sin(6*p+.4) + .04*Math.sin(11.5*p));
        break;
      case 'changeup': x = -side * .22 * p*p; y += .06 * p*p; break;
      default: throw new RangeError('Specify a flight path for ' + type);
    }
    frames.push({ t, center:[x,y,14*(p-1)], quaternion:spin.quaternion, turns:spin.angle/(2*Math.PI) });
  }
  return {
    type, hand, duration, ...(type==='curveball' && {tiltDegrees:initial.tiltDegrees}),
    note:'Illustration only. Seconds from release, metres, +Y up, +Z toward home, +X toward first. Unit XYZW world rotations. Signed turns around axis before change-up precession.',
    axis:initial.axis, frames
  };
}

export async function pitchLab(hand = 'right') {
  const template = await readFile(new URL('../assets/pitch-lab.html', import.meta.url), 'utf8');
  const seam = Array.from({length:432}, (_,i) => baseballSeamPoint(i/432,1));
  const pitches = Object.entries(PITCH_SPIN_PROFILES).map(([type,profile]) => {
    const {frames} = pitchTrack(type,hand);
    return { type, title:profile.title, spin:profile.axisKind, description:profile.cue,
      turns:frames.at(-1).turns, quaternions:frames.map(f=>f.quaternion) };
  });
  const json = JSON.stringify({hand,seam,pitches}, (_,v) => typeof v === 'number' ? +v.toFixed(9) : v);
  return template.replace('__PITCH_DATA__', () => json.replaceAll('<','\\u003c'));
}

if (process.argv[1] && await realpath(process.argv[1]).catch(() => null) === fileURLToPath(import.meta.url)) {
  const {values:opts} = parseArgs({ options:{
    out:{type:'string'}, pitch:{type:'string'}, hand:{type:'string',default:'right'},
    tilt:{type:'string'}, force:{type:'boolean'}
  }});
  let result;
  if (opts.out?.endsWith('.html') && opts.pitch == null && opts.tilt == null) {
    result = await pitchLab(opts.hand);
  } else if (opts.out?.endsWith('.json') && opts.pitch) {
    result = JSON.stringify(pitchTrack(opts.pitch,opts.hand,opts.tilt == null ? undefined : Number(opts.tilt)))+'\n';
  } else {
    throw new Error('Use --out lab.html or --pitch curveball --out curve.json [--tilt 0]. Both accept --hand left or right.');
  }
  await writeFile(opts.out,result,{flag:opts.force?'w':'wx'});
  console.log('Wrote',opts.out);
}
