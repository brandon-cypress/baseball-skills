import test from 'node:test';
import assert from 'node:assert/strict';
import { pitchSpin, PITCH_SPIN_PROFILES } from '../assets/baseball/pitch-spin.mjs';
import { baseballSeamPoint } from '../assets/baseball/baseball-model.mjs';
import { pitchLab, pitchTrack } from './preview-pitches.mjs';

const close = (x,y) => assert.ok(Math.abs(x-y) < 1e-8, x+' != '+y);
const dot = (a,b) => a.reduce((sum,n,i)=>sum+n*b[i],0);
const types = Object.keys(PITCH_SPIN_PROFILES);
const rotate = ([x,y,z,w],[u,v,s]) => [
  (1-2*y*y-2*z*z)*u+2*(x*y-w*z)*v+2*(x*z+w*y)*s,
  2*(x*y+w*z)*u+(1-2*x*x-2*z*z)*v+2*(y*z-w*x)*s,
  2*(x*z-w*y)*u+2*(y*z+w*x)*v+(1-2*x*x-2*y*y)*s
];
const sample = (type,options={}) => pitchSpin({
  type, released:true, releaseQuaternion:[0,0,0,1], ...options
}, .001);

test('Named pitches cannot fall back to a generic fastball', () => {
  for (const [name,type] of [['4-seam fastball','fastball'],['Curve balls','curveball'],['sliders','slider'],['knuckle-ball','knuckleball']]) {
    assert.equal(pitchSpin({type:name}).type,type);
  }
  assert.equal(pitchSpin('slider',.25).type,'slider');
  assert.throws(()=>pitchSpin({type:'knuckle curve'}),/No spin profile/);
  assert.throws(()=>pitchTrack('sinker'),/No spin profile/);
  assert.throws(()=>pitchTrack('curveball','right',100),/tilt/);
  assert.equal(pitchSpin({curve:.4}).type,'curveball');
});

test('A four-seam fastball makes four seam passes per revolution and rolls back', () => {
  const {quaternion} = pitchSpin({type:'fastball'});
  const points = Array.from({length:433},(_,i)=>rotate(quaternion,baseballSeamPoint(i/432,1)));
  assert.equal(points.filter(([x],i)=>i && points[i-1][0]*x<0).length,4);
  const q=sample('fastball').quaternion;
  assert.ok(rotate(q,[0,1,0])[2]<0); // top goes toward mound
  assert.ok(rotate(q,[0,0,1])[1]>0); // leading surface rises
});

test('Curve rolls over the top for each arm and 12–6 removes lateral sweep', () => {
  for (const hand of ['left','right']) {
    const q=sample('curveball',{hand}).quaternion;
    assert.ok(rotate(q,[0,1,0])[2]>0);
    const [x,y]=rotate(q,[0,0,1]);
    assert.ok(y<0 && (hand==='left' ? x<0 : x>0));
    const vertical=pitchTrack('curveball',hand,0);
    assert.deepEqual(pitchTrack('12–6 curveball',hand),vertical);
    assert.ok(vertical.frames.every(f=>f.center[0]===0));
    close(vertical.axis[1],0);
    assert.ok(vertical.frames.at(-1).center[1]<pitchTrack('curveball',hand).frames.at(-1).center[1]);
  }
});

test('Tilted slider has a dominant longitudinal component with a smaller glove-side break', () => {
  for (const hand of ['left','right']) {
    const gyro=sample('slider',{hand});
    assert.ok(Math.abs(gyro.axis[2])>.9 && Math.abs(gyro.axis[2])<1);
    const [x,y]=rotate(gyro.quaternion,[0,0,1]);
    assert.ok(y<0 && (hand==='left' ? x<0 : x>0));
    const slide=pitchTrack('slider',hand), curve=pitchTrack('curveball',hand);
    const [sx,sy]=slide.frames.at(-1).center, [cx,cy]=curve.frames.at(-1).center;
    assert.ok(slide.duration<curve.duration && sy>cy && Math.abs(sx)<Math.abs(cx) && sx*cx>0);
  }
});

test('A knuckleball drifts without moving any seam relative to its center', () => {
  const {frames}=pitchTrack('knuckleball');
  assert.ok(frames.some(f=>Math.abs(f.center[0])>.02));
  for (const frame of frames) {
    assert.equal(frame.turns,0);
    assert.deepEqual(frame.quaternion,frames[0].quaternion);
  }
  const grip=[0,.6,0,.8];
  assert.deepEqual(sample('knuckleball',{releaseQuaternion:grip}).quaternion,grip);
});

test('Grip, release, seeks and arrival are continuous with no extra spin after receipt', () => {
  const grip=[.6,0,0,.8];
  for (const type of types) {
    const props={type,releaseQuaternion:grip,duration:.4};
    assert.deepEqual(pitchSpin(props,4).quaternion,grip);
    const pitch={...props,released:true};
    assert.deepEqual(pitchSpin(pitch,0).quaternion,grip);
    assert.deepEqual(pitchSpin(pitch,.4),pitchSpin(pitch,3));
    assert.deepEqual(pitchSpin({...pitch,flightElapsed:.12},99),pitchSpin(pitch,.12));
    if (type!=='knuckleball') assert.notDeepEqual(pitchSpin(pitch,.02).quaternion,grip);
  }
});

test('Renderer samples are finite, time ordered and dense enough to track signed turns', () => {
  for (const type of types) {
    const {frames,duration} = pitchTrack(type);
    frames[0].center.forEach((v,i)=>close(v,[0,1.7,-14][i]));
    close(frames.at(-1).center[2],0);
    close(frames.at(-1).t,duration);
    for (const [i,f] of frames.entries()) {
      assert.ok(f.center.every(Number.isFinite));
      close(Math.hypot(...f.quaternion),1);
      if (!i) continue;
      const prev=frames[i-1];
      assert.ok(f.t>prev.t && f.center[2]>prev.center[2]);
      assert.ok(Math.abs(f.turns-prev.turns)<1/8);
      assert.ok(dot(f.quaternion,prev.quaternion)>Math.cos(Math.PI/8));
    }
  }
});

test('Offline comparison uses the same seam and rotations as every track', async () => {
  const html=await pitchLab('left');
  assert.doesNotMatch(html,/__PITCH_DATA__|<script[^>]+src=/);
  const {seam,pitches,hand}=JSON.parse(html.match(/id="pitch-data">(.+?)<\/script>/)[1]);
  assert.equal(hand,'left');
  assert.equal(seam.length,432);
  for (const point of seam) close(Math.hypot(...point),1);
  assert.deepEqual(pitches.map(p=>p.type),types);
  for (const {type,quaternions} of pitches) {
    const track=pitchTrack(type,hand);
    assert.equal(track.frames.length,quaternions.length);
    for (const [i,q] of quaternions.entries()) close(dot(q,track.frames[i].quaternion),1);
  }
});

test('Command line works through a linked directory and protects existing exports', async t => {
  const { mkdtemp, readFile, rm, symlink } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  const tmp = await mkdtemp(join(tmpdir(),'pitch-preview-'));
  t.after(() => rm(tmp,{recursive:true,force:true}));
  await symlink(new URL('./',import.meta.url), join(tmp,'linked'), 'junction');
  const run = () => execFileSync(process.execPath, ['linked/preview-pitches.mjs','--pitch','curveball','--out','curve.json'],{cwd:tmp,stdio:'pipe'});
  run();
  const data = await readFile(join(tmp,'curve.json'),'utf8');
  assert.equal(JSON.parse(data).type,'curveball');
  assert.throws(run,/EEXIST/);
  assert.equal(await readFile(join(tmp,'curve.json'),'utf8'),data);
});
