// Sample the *posed* surfaces in a common right-handed coordinate frame.
// Positions can be in any consistent unit. Normals point out of the surface.
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = ([x,y,z], [u,v,w]) => [y*w-z*v, z*u-x*w, x*v-y*u];
function unit(v, name) {
  const length = Math.hypot(...v);
  if (!length) throw new RangeError(`Cannot measure ${name} from a zero vector`);
  return v.map(x => x / length);
}

export function checkGloveWear(pose) {
  const { throwingHand, gloveHand } = pose;
  if (![throwingHand, gloveHand].every(h => h === 'left' || h === 'right')) {
    throw new TypeError('Supply throwingHand and gloveHand as left or right');
  }
  const point = name => {
    const v = pose[name];
    if (!Array.isArray(v) || v.length !== 3 || ![v[0],v[1],v[2]].every(Number.isFinite)) {
      throw new TypeError(`Expected three finite coordinates for ${name}`);
    }
    return v;
  };
  const wrist = point('wrist'), cuff = point('cuff');
  const gloveAxis = unit(sub(point('tip'), cuff), 'finger stalls');
  const knuckles = sub(point('middleKnuckle'), wrist);
  const handAxis = unit(knuckles, 'hand');
  const pocket = unit(point('pocketNormal'), 'pocket');
  const palm = unit(point('palmNormal'), 'palm');
  // Looking at a raised left palm, +Z cross +Y points left (-X).
  // Test both thumbs independently so two mirrored meshes cannot pass.
  const side = gloveHand === 'left' ? 1 : -1;
  const across = unit(cross(pocket, gloveAxis), 'glove width');
  const thumbSide = p => side * dot(across, sub(point(p), wrist));
  const metrics = {
    cuffOffset: Math.hypot(...sub(wrist, cuff)) / Math.hypot(...knuckles),
    fingerAlignment: dot(handAxis, gloveAxis),
    palmAlignment: dot(palm, pocket),
    thumbStall: side * dot(across, sub(point('thumbStall'), cuff)),
    thumb: thumbSide('thumb'),
    pinky: thumbSide('pinky'),
  };
  const issues = [];
  if (throwingHand === gloveHand) issues.push('throwing hand covered');
  if (metrics.cuffOffset > .35) issues.push('wrist outside cuff center');
  if (metrics.fingerAlignment < .8) issues.push('fingers miss stalls');
  if (metrics.palmAlignment < .8) issues.push('palm faces away from pocket');
  if (metrics.thumbStall <= 0) issues.push('reversed thumb stall');
  if (metrics.thumb <= 0 || metrics.pinky >= 0) issues.push('reversed hand');
  if (pose.backNormal !== undefined) {
    metrics.backFacing = dot(unit(point('backNormal'), 'back'), pocket);
    if (metrics.backFacing >= 0) issues.push('back faces pocket direction');
  }
  if (pose.incomingVelocity !== undefined) {
    metrics.receiving = -dot(pocket, unit(point('incomingVelocity'), 'approaching ball'));
    if (metrics.receiving <= 0) issues.push('ball meets back or edge');
  }
  return { ok: issues.length === 0, issues, metrics };
}
