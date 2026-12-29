// One closed seam divides the sphere into the two opposed leather panels.
// With a+b=radius, this curve stays exactly on the sphere at every parameter.
export function baseballSeamPoint(t, radius = .32) {
  const angle = t * Math.PI * 2, a = radius * .75, b = radius * .25;
  return [a * Math.cos(angle) + b * Math.cos(angle * 3), a * Math.sin(angle) - b * Math.sin(angle * 3), 2 * Math.sqrt(a * b) * Math.sin(angle * 2)];
}

function leatherTextures(THREE, resources) {
  const width = 512, height = 256, color = new Uint8Array(width * height * 4), grain = new Uint8Array(color.length), roughness = new Uint8Array(color.length);
  const hash = (x, y) => ((Math.imul((x + 512) % 128, 374761393) ^ Math.imul(y + 1009, 668265263)) >>> 0) / 4294967295;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = x / 4, v = y / 4, cellX = Math.floor(u), cellY = Math.floor(v);
    let nearest = 9, second = 9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = cellX + dx, cy = cellY + dy, px = cx + .2 + hash(cx, cy) * .6, py = cy + .2 + hash(cx + 37, cy + 61) * .6;
      const distance = (u - px) ** 2 + (v - py) ** 2;
      if (distance < nearest) { second = nearest; nearest = distance; } else second = Math.min(second, distance);
    }
    const pebble = Math.min(1, (second - nearest) * 4), noise = hash(x * 7, y * 11), shade = (pebble - .5) * 2.2 + (noise - .5) * 1.5;
    const offset = (y * width + x) * 4;
    color.set([Math.round(245 + shade), Math.round(244 + shade), Math.round(238 + shade), 255], offset);
    const relief = Math.round(160 + pebble * 50 + noise * 8), matte = Math.round(215 + pebble * 25);
    grain.set([relief, relief, relief, 255], offset);roughness.set([matte, matte, matte, 255], offset);
  }
  function texture(data, srgb = false) {
    const map = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
    map.minFilter = THREE.LinearMipmapLinearFilter;map.magFilter = THREE.LinearFilter;map.generateMipmaps = true;map.wrapS = THREE.RepeatWrapping;map.anisotropy = 4;
    if (srgb) map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;resources.add(map);return map;
  }
  return { map:texture(color, true), bumpMap:texture(grain), roughnessMap:texture(roughness) };
}

// Merge the small static thread pieces once. The ball still uses only a few
// draw calls, rather than hundreds of individual stitch meshes on mobile.
function mergeGeometry(THREE, geometries) {
  const vertexCount = geometries.reduce((sum, geometry) => sum + geometry.attributes.position.count, 0);
  const indexCount = geometries.reduce((sum, geometry) => sum + geometry.index.count, 0);
  const position = new Float32Array(vertexCount * 3), normal = new Float32Array(vertexCount * 3), uv = new Float32Array(vertexCount * 2), index = new Uint32Array(indexCount);
  let vertices = 0, indices = 0;
  for (const geometry of geometries) {
    position.set(geometry.attributes.position.array, vertices * 3);normal.set(geometry.attributes.normal.array, vertices * 3);uv.set(geometry.attributes.uv.array, vertices * 2);
    for (let i = 0; i < geometry.index.count; i++) index[indices + i] = geometry.index.array[i] + vertices;
    indices += geometry.index.count;vertices += geometry.attributes.position.count;geometry.dispose();
  }
  const geometry = new THREE.BufferGeometry();geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));geometry.setIndex(new THREE.BufferAttribute(index, 1));geometry.computeBoundingSphere();return geometry;
}

function seamCurve(THREE, radius) {
  class SeamCurve extends THREE.Curve {
    constructor() { super();this.arcLengthDivisions = 1024; }
    getPoint(t, target = new THREE.Vector3()) { return target.set(...baseballSeamPoint(t, radius)); }
  }
  return new SeamCurve();
}

function stitchGeometry(THREE, radius, seam, segments, sides, hole) {
  const threads = [], stitchCount = 108, threadRadius = radius * .0069;
  const project = (position, lift = 0) => position.normalize().multiplyScalar(radius + lift);
  for (let i = 0; i < stitchCount; i++) {
    const at = seam.getPointAt((i + .5) / stitchCount), normal = at.clone().normalize(), tangent = seam.getTangentAt((i + .5) / stitchCount).normalize();
    const across = new THREE.Vector3().crossVectors(normal, tangent).normalize();
    const inner = project(at.clone().addScaledVector(tangent, radius * .018), -radius * .002);hole?.(inner);
    for (const side of [-1,1]) {
      const outer = project(at.clone().addScaledVector(across, side * radius * .027).addScaledVector(tangent, -radius * .018), -radius * .002);
      const middle = project(outer.clone().lerp(inner, .5), radius * .006);hole?.(outer);
      const thread = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([outer, middle, inner]), segments, threadRadius, sides, false);threads.push(thread);
    }
  }
  return mergeGeometry(THREE, threads);
}

// Keep all 108 red pairs aligned with the same seam and holes. At field
// distance two segments and a triangular cross section are subpixel.
export function distantStitches(THREE, radius) {
  return stitchGeometry(THREE, radius, seamCurve(THREE, radius), 2, 3);
}

export function createBaseball(THREE, resources, radius = .32) {
  const textures = leatherTextures(THREE, resources);
  const leather = new THREE.MeshStandardMaterial({ color:0xffffff, ...textures, bumpScale:.0013, roughness:.86, metalness:0 });resources.add(leather);
  const geometry = new THREE.SphereGeometry(radius, 64, 48);resources.add(geometry);
  const ball = new THREE.Mesh(geometry, leather);ball.name = 'baseball';ball.castShadow = false;ball.receiveShadow = false;
  const seam = seamCurve(THREE, radius), grooveGeometry = new THREE.TubeGeometry(seam, 384, radius * .004, 5, true);resources.add(grooveGeometry);
  const grooveMaterial = new THREE.MeshStandardMaterial({color:0x82776a,roughness:.98,metalness:0});resources.add(grooveMaterial);
  const groove = new THREE.Mesh(grooveGeometry, grooveMaterial);groove.name = 'baseball-seam-groove';ball.add(groove);
  const holes = [];
  function hole(at) {
    const geometry = new THREE.CircleGeometry(radius * .0074, 7);
    const normal = at.clone().normalize(), rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1), normal);
    geometry.applyQuaternion(rotation);geometry.translate(...normal.multiplyScalar(radius + radius * .0006).toArray());holes.push(geometry);
  }
  const threadGeometry = stitchGeometry(THREE, radius, seam, 6, 5, hole);resources.add(threadGeometry);
  const threadMaterial = new THREE.MeshStandardMaterial({color:0xad1726,roughness:.68,metalness:0});resources.add(threadMaterial);
  const stitching = new THREE.Mesh(threadGeometry, threadMaterial);stitching.name = 'baseball-stitches';ball.add(stitching);
  const holeGeometry = mergeGeometry(THREE, holes);resources.add(holeGeometry);
  const holeMaterial = new THREE.MeshStandardMaterial({color:0x6c6055,roughness:1,metalness:0});resources.add(holeMaterial);
  const punctures = new THREE.Mesh(holeGeometry, holeMaterial);punctures.name = 'baseball-stitch-holes';ball.add(punctures);
  return ball;
}
