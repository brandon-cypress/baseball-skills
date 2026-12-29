// Turn an illustrative contact into one set of positions for any medium.
import { readFile, writeFile, realpath } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { BASES, createGame, step, startFieldPlay, waitingForThrow, throwTo } from '../assets/baseball/engine.mjs';
import { DEFENSIVE_DRILLS, BASE_NAMES, POSITION_NAMES } from '../assets/baseball/defense.mjs';

const presets = [
  ...DEFENSIVE_DRILLS,
  { id:'popup', name:'Tracking a pop fly', velocity:[0,14,-16], bases:[false,false,false], outs:0 },
  { id:'late-throw', name:'Who reached first?', velocity:[-34,0,-65], bases:[false,false,false], outs:0, targetBase:1 }
];
const labels = {
  'ss-double':'The turn at second', 'second-double':'The feed from second',
  'first-grounder':'Who covers first?', 'center-home':'A relay from center',
  'comebacker':'Back to the mound', 'squeeze':'A bunt with a runner on third'
};
const allowed = ['preset','title','subtitle','velocity','bases','outs','bunt','targetBase'];
const validTriple = (x, test) => Array.isArray(x) && x.length === 3 && x.every(test);
function setup(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Expected one JSON object.');
  for (const k of Object.keys(input)) if (!allowed.includes(k)) throw Error('Unknown option ' + k);
  const key = Object.hasOwn(input,'preset') ? input.preset : input.velocity ? null : 'ss-double';
  const d = presets.find(p => p.id === key);
  if (key !== null && !d) throw Error('Unknown preset. Run --list to see available plays.');
  const s = { bases:[false,false,false], outs:0, bunt:false, ...d, ...input };
  if (!validTriple(s.bases, x => typeof x === 'boolean')) throw Error('bases must be three booleans.');
  if (!validTriple(s.velocity, x => Number.isFinite(x) && Math.abs(x) <= 100) || s.velocity[2] >= 0)
    throw Error('Use velocity [x,y,z] toward the outfield with negative z and components within ±100.');
  if (![0,1,2].includes(s.outs) || typeof s.bunt !== 'boolean') throw Error('Use 0–2 outs and a boolean bunt.');
  if (s.targetBase !== undefined && ![1,2,3,4].includes(s.targetBase)) throw Error('Use 1–4 for targetBase.');
  for (const k of ['title','subtitle']) if (k in s && (typeof s[k] !== 'string' || !s[k].trim())) throw Error('Expected text for ' + k);
  return s;
}

export function createPlay(input = {}) {
  const s = setup(input);
  const g = createGame({ guided:true, practice:s.id });
  g.bases = [...s.bases];
  g.baseRunnerCharacterIds = s.bases.map((occupied,i) => occupied ? 'R' + (i+1) : null);
  g.outs = s.outs;
  startFieldPlay(g, s.velocity, s.bunt);
  const frames = [], p = g.play;
  const occupied = s.bases.flatMap((on,i) => on ? [BASE_NAMES[i+1]] : []);
  const situation = (occupied.length ? (occupied.length === 1 ? 'Runner' : 'Runners') + ' on ' +
    new Intl.ListFormat('en').format(occupied) : 'Bases empty') + ' · ' + s.outs + (s.outs === 1 ? ' out' : ' outs');
  const vec = v => v.map(n => +n.toFixed(4));
  const fielder = id => POSITION_NAMES[id] || id;
  let caption = (s.bunt ? 'Bunt' : 'Contact') + '. Watch the ' + fielder(p.active).toLowerCase() + '.';
  function capture(tick) {
    frames.push({
      t:+(tick/120).toFixed(6), ball:vec(g.ball),
      fielders:Object.fromEntries(Object.entries(g.fielders).map(([k,v]) => [k,vec(v)])),
      runners:g.runners.filter(r => !p.retired.includes(r.from) && !(p.caught && !r.from))
        .map(r => ({ id:r.characterId || 'R'+r.from, pos:vec(r.pos) })),
      caption, outs:g.outs, active:p.active
    });
  }
  capture(0);
  let called = false;
  for (let tick=1; tick<=3600 && g.phase==='field'; tick++) {
    const prior = caption;
    if (waitingForThrow(g)) {
      const base = s.targetBase ?? p.outfieldChoice?.correctBase ?? p.defense.recommended;
      if (!throwTo(g,base)) throw Error('No available throw to ' + BASE_NAMES[base] + ' in this setup.');
      called = true;
    }
    const owner = p.active, turn = p.turn, hadBall = p.possession, released = p.thrown?.release;
    const batterArrived = g.runners[0]?.arrived;
    step(g,1/120);
    if (g.phase === 'result') caption = g.event.title;
    else if (!turn && p.turn) caption = 'Force at second. Now the throw to first.';
    else if (!hadBall && p.possession) caption = fielder(p.active) + ' secures the ball.';
    else if (owner !== p.active) caption = fielder(p.active) + ' takes the throw.';
    else if (!released && p.thrown?.release) caption = 'Throw to the ' + fielder(p.thrown.receiver).toLowerCase() + '.';
    else if (!batterArrived && g.runners[0]?.arrived && !p.retired.includes(0))
      caption = 'The batter-runner reaches ' + BASE_NAMES[g.runners[0].to] + '.';
    if (tick % 4 === 0 || prior !== caption || g.phase === 'result') capture(tick);
  }
  if (g.phase !== 'result') throw Error('The play did not resolve in 30 simulation seconds. Adjust the setup.');
  if (Object.hasOwn(input,'targetBase') && !called) throw Error('No throw decision occurred. Remove targetBase.');
  return {
    title:s.title ?? (s.id === 'ss-double' && p.thrown?.base === 1 && !p.turn
      ? 'The throw to first' : labels[s.id] ?? s.name ?? 'Read the play'),
    subtitle:s.subtitle ?? situation, bases:BASES.slice(0,4), frames, result:g.event.title,
    start:{ bases:s.bases, outs:s.outs, velocity:s.velocity, bunt:s.bunt },
    finish:{ outs:g.outs, bases:g.outs >= 3 ? [false,false,false] : g.bases, runs:g.score[g.half],
      throws:p.throwLog, note:g.event.note }
  };
}

export async function renderHtml(play) {
  const template = await readFile(new URL('../assets/replay.html', import.meta.url),'utf8');
  return template.replace('__PLAY_DATA__', () => JSON.stringify(play).replaceAll('<','\\u003c'));
}

async function main() {
  const {values:v} = parseArgs({options:{
    help:{type:'boolean'},list:{type:'boolean'},preset:{type:'string'},
    input:{type:'string'},out:{type:'string'},force:{type:'boolean'}
  }});
  if (v.list) return presets.forEach(p => console.log(p.id.padEnd(18), p.name));
  if (v.help || !v.out) {
    console.log('node scripts/create-play.mjs [--list | --preset ID | --input play.json] --out replay.html|frames.json [--force]');
    if (!v.help) process.exitCode=1;
    return;
  }
  if (v.preset && v.input) throw Error('Use --preset or --input. JSON can include a preset.');
  if (!/\.(json|html)$/i.test(v.out)) throw Error('Choose .json or .html for --out.');
  const data = createPlay(v.input ? JSON.parse(await readFile(v.input,'utf8')) : {preset:v.preset ?? 'ss-double'});
  const content = /\.html$/i.test(v.out) ? await renderHtml(data) : JSON.stringify(data) + '\n';
  await writeFile(v.out,content,{flag:v.force?'w':'wx'});
  console.log(data.result, data.finish.throws.join(', '), v.out);
}

if (process.argv[1] && await realpath(process.argv[1]).catch(() => null) === fileURLToPath(import.meta.url))
  main().catch(e => {console.error(e.message);process.exitCode=1;});
