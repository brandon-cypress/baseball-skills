import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlay, renderHtml } from './create-play.mjs';
import { createGame, forceTargets, awardWalk, pitch, pitchPosition, swing, step, choosePitchType,
  chooseZone, startFieldPlay, nextPlay, waitingForThrow, throwTo, armLeadOff } from '../assets/baseball/engine.mjs';
import { DEFENSIVE_DRILLS, predictBall } from '../assets/baseball/defense.mjs';
import { zoneContact, advancedTiming } from '../assets/baseball/advanced.mjs';
import { baseballSeamPoint } from '../assets/baseball/baseball-model.mjs';
import { ballSpin, pitchSpin } from '../assets/baseball/pitch-spin.mjs';
import { beginBatterAppearance, currentBatterIdentity } from '../assets/baseball/batter-identity.mjs';
import { currentPitcher, selectPitcher } from '../assets/baseball/pitcher-identity.mjs';
import { createReplay } from '../assets/baseball/replay.mjs';
import { createDrill, startDrill, stepDrill, fieldBall, selectBase, throwBall } from '../assets/baseball/drill.mjs';
import { playerAction } from '../assets/baseball/player-actions.mjs';
import { firstPersonFieldPose } from '../assets/baseball/first-person-poses.mjs';

test('a walk moves only the forced chain and scores once with full bases', () => {
  assert.deepEqual(forceTargets([false,true,true]), [1]);
  assert.deepEqual(forceTargets([true,false,true]), [1,2]);
  assert.deepEqual(awardWalk([true,false,true]), {bases:[true,true,true],runs:0});
  assert.deepEqual(awardWalk([false,true,false]), {bases:[true,true,false],runs:0});
  assert.deepEqual(awardWalk([true,true,true]), {bases:[true,true,true],runs:1});
});

test('a four-zone lefty and righty have mirrored weak grounders', () => {
  const hit = (battingHand, aimZone, pitchZone) =>
    zoneContact({zoneCount:4, battingHand, aimZone, pitchZone, timing:.5, quality:.8});
  for (const i of [1,3]) {
    assert.equal(hit('left',i,i+1).type,'ground');
    assert.equal(hit('right',i+1,i).weak,true);
    assert.equal(hit('right',i,i+1),null);
    assert.equal(hit('left',i+1,i),null);
  }
  assert.ok(advancedTiming(-.2).power);
  assert.equal(zoneContact({zoneCount:9,aimZone:5,pitchZone:5,timing:.725}).guaranteedBases,4);
});

test('release precedes flight with both deliveries and all pitches', () => {
  for (const runner of [true,false]) for (const type of ['fastball','curveball','changeup','slider','knuckleball']) {
    const g=createGame({advanced:true,zoneCount:4,networked:true,guided:true,runnerControl:true});
    g.bases[0]=runner;
    assert.ok(chooseZone(g,1,'batter') && chooseZone(g,1,'pitcher') && choosePitchType(g,type));
    pitch(g,'fast','slow');
    assert.equal(g.pitch.type,type);
    assert.deepEqual(pitchPosition(g.pitch,1),g.pitch.target);
    assert.equal(g.pitch.delivery,runner?'stretch':'windup');
    assert.equal(g.pitch.windupDuration,runner ? .95 : 1.65);
    assert.equal(swing(g),false);
    assert.equal(pitchSpin(g.pitch).angle,0);
    for (let i=0;i<600 && g.phase==='pitch' && g.ball[2]<-.2;i++) step(g,1/120);
    assert.equal(Math.abs(pitchSpin(g.pitch).angle)>0, type!=='knuckleball');
    assert.ok(swing(g));
    assert.equal(g.phase,'field');
  }
});

test('a staged runner leads off and retains the same identity at contact', () => {
  const g=createGame({advanced:true,zoneCount:4,networked:true,runnerControl:true});
  const runner=g.lineups[g.club].at(-1);
  g.bases=[true,false,false];
  g.baseRunnerCharacterIds=[runner,null,null];
  armLeadOff(g);
  assert.ok(g.leadOff.active);
  chooseZone(g,1,'batter');
  chooseZone(g,1,'pitcher');
  choosePitchType(g,'curveball');
  selectPitcher(g,'P07');
  pitch(g);
  assert.equal(g.pitch.delivery,'stretch');
  for (let i=0;i<600 && g.phase==='pitch' && g.ball[2]<-.2;i++) step(g,1/120);
  assert.ok(swing(g));
  const fromFirst=g.runners.find(r=>r.from===1);
  assert.equal(fromFirst.characterId,runner);
  assert.equal(fromFirst.leadOffProgress,1);
});

test('each defense keeps its pitcher and recorded plays keep the throwing arm', () => {
  const g=createGame({advanced:true,zoneCount:4,networked:true,runnerControl:true});
  const batter=currentBatterIdentity(g);
  assert.equal(selectPitcher(g,'unknown'),false);
  assert.ok(selectPitcher(g,'P07'));
  g.half=1;
  assert.equal(currentPitcher(g).handedness,'right');
  assert.ok(selectPitcher(g,'P03'));
  g.half=0;
  assert.equal(currentPitcher(g).id,'P07');
  assert.deepEqual(currentBatterIdentity(g),batter);
  chooseZone(g,1,'batter');
  chooseZone(g,1,'pitcher');
  choosePitchType(g,'curveball');
  pitch(g);
  assert.equal(selectPitcher(g,'P03'),false);
  assert.equal(g.pitch.hand,'left');
  for (let i=0;i<600 && g.phase==='pitch' && g.ball[2]<-.2;i++) step(g,1/120);
  assert.ok(swing(g));
  const replay=createReplay();
  replay.capture(g,true);
  const frame=replay.frame(0);
  assert.equal(frame.play.spinPitch.hand,'left');
  assert.deepEqual(pitchSpin(frame.play.spinPitch).quaternion,pitchSpin(g.pitch).quaternion);
  g.pitcherIds[1]='P03';
  assert.equal(currentPitcher(g).id,'P07');
  assert.equal(currentPitcher(frame).id,'P07');
  assert.equal(frame.pitcherIds[1],'P07');
});

test('switching arms reflects lateral movement about the same target line', () => {
  for (const type of ['curveball','slider','changeup']) {
    const target=[.5,1,0];
    const point=(hand,t)=>pitchPosition({type,hand,target,arc:.2},t);
    const right=point('right',.5),left=point('left',.5);
    assert.ok(Math.abs(right[0]+left[0]-target[0])<1e-10);
    assert.ok(type==='changeup' ? right[0]>left[0] : right[0]<left[0]);
    assert.deepEqual(right.slice(1),left.slice(1));
    for (const hand of ['left','right']) assert.deepEqual(point(hand,1),target);
  }
});

test('a relay spins through flight and settles in the receiving glove', () => {
  const play={possession:true, landing:[10,0,-17], throwTime:1};
  const pose=()=>ballSpin({play}).quaternion;
  const held=pose();
  play.thrown={release:true, from:[10,1,-17], to:[0,1,0], duration:.6, time:0};
  assert.deepEqual(pose(),held);
  play.thrown.time=.03;
  assert.notDeepEqual(pose(),held);
  play.thrown.time=.6;
  const dot=pose().reduce((sum,n,i)=>sum+n*held[i],0);
  assert.ok(Math.abs(1-Math.abs(dot))<1e-9);
});

test('seam stays on the sphere and ball motion settles after contact',()=>{
  for(let i=0;i<=100;i++) assert.ok(Math.abs(Math.hypot(...baseballSeamPoint(i/100,.32))-.32)<1e-9);
  const path=predictBall([-12,0,-31]);
  assert.ok(!path[0].ground && path.at(-1).ground);
  assert.ok(path.every(p=>p.pos[1]>=.22));
});

test('each preset resolves with a strictly increasing clock, finite positions and nine fielders',()=>{
  for (const preset of [...DEFENSIVE_DRILLS.map(s=>s.id),'late-throw','popup']) {
    const play = createPlay({preset});
    assert.equal(play.frames[0].t,0);
    assert.equal(play.frames.at(-1).caption,play.result);
    for(const [i,f] of play.frames.entries()){
      if (i) assert.ok(play.frames[i-1].t<f.t);
      assert.equal(Object.keys(f.fielders).length,9);
      assert.ok([f.ball,...Object.values(f.fielders),...f.runners.map(r=>r.pos)].flat().every(Number.isFinite));
    }
  }
});

test('same grounder changes decision at two outs and a retry is deterministic',()=>{
  const a=createPlay({preset:'ss-double',outs:1});
  assert.equal(a.finish.outs,3);
  assert.deepEqual(a.finish.throws,['SS → 2B','2B → 1B']);
  assert.deepEqual(a,createPlay({preset:'ss-double',outs:1}));
  const b=createPlay({preset:'ss-double',outs:2});
  assert.equal(b.finish.outs,3);
  assert.deepEqual(b.finish.throws,['SS → 1B']);
  assert.deepEqual(createPlay({preset:'second-double'}).finish.throws,['2B → SS','SS → 1B']);
});

test('deep left field relay arrives after the batter touches first',()=>{
  const p=createPlay({preset:'late-throw'});
  assert.deepEqual(p.finish.throws,['LF → SS → 1B']);
  const touch=p.frames.find(f=>f.runners.some(r=>r.pos[0]===14 && r.pos[2]===-14));
  assert.ok(touch.t<p.frames.at(-1).t);
  assert.equal(p.finish.outs,0);
  assert.deepEqual(p.finish.bases,[true,false,false]);
});

test('squeeze requires a tag at home and throwing to first instead concedes the run',()=>{
  const home=createPlay({preset:'squeeze'});
  assert.deepEqual(home.finish.throws,['1B → C']);
  assert.equal(home.finish.runs,0);
  assert.equal(home.finish.outs,2);
  assert.deepEqual(home.finish.bases,[true,false,false]);
  const first=createPlay({preset:'squeeze',targetBase:1});
  assert.deepEqual(first.finish.throws,['1B → 2B']);
  assert.equal(first.finish.outs,2);
  assert.equal(first.finish.runs,1);
  assert.deepEqual(first.finish.bases,[false,false,false]);
  const third=createPlay({preset:'squeeze',velocity:[-3,1.3,-8]});
  assert.deepEqual(third.finish.throws,['3B → C']);
  assert.equal(third.finish.runs,0);
});

test('bunt rotation, covering pitcher and cutoff are distinct assignments',()=>{
  const bunt=createPlay({preset:'bunt-second'});
  assert.deepEqual(bunt.finish.throws,['P → 2B']);
  assert.deepEqual(bunt.finish.bases,[false,false,true]);
  assert.deepEqual(createPlay({preset:'first-grounder'}).finish.throws,['1B → P']);
  const relay=createPlay({preset:'right-relay'});
  assert.deepEqual(relay.finish.throws,['RF → 2B → 3B']);
  assert.equal(relay.finish.outs,relay.start.outs);
  assert.deepEqual(relay.finish.bases,[true,true,false]);
});

test('batter, replay and base runner retain identity across a lineup change',()=>{
  const g=createGame({guided:true});
  g.lineups.navy=['a','b'];
  g.players={a:{name:'Green',number:9,battingHand:'left'}};
  beginBatterAppearance(g);
  startFieldPlay(g,[-34,0,-65]);
  const r=createReplay();
  r.capture(g,true);
  assert.equal(g.runners[0].characterId,'a');
  for(let i=0;i<2000 && g.phase==='field';i++){
    if(waitingForThrow(g)) assert.ok(throwTo(g,1));
    step(g,1/120);
  }
  assert.equal(g.phase,'result');
  assert.equal(currentBatterIdentity(g).characterId,'a');
  nextPlay(g);
  assert.equal(g.baseRunnerCharacterIds[0],'a');
  assert.equal(currentBatterIdentity(g).characterId,'b');
  assert.equal(r.frame(0).batterIdentity.battingHand,'left');
});

test('a defender moves, fields and throws in a standalone shortstop drill',()=>{
  const d=createDrill({position:'SS'});
  assert.ok(startDrill(d));
  assert.ok(firstPersonFieldPose(d));
  assert.ok(selectBase(d,1));
  for(let i=0;i<200 && !d.fieldable;i++){
    const dx=d.targetZone[0]-d.player.position[0], dz=d.targetZone[2]-d.player.position[2];
    const length=Math.max(.25,Math.hypot(dx,dz)), yaw=d.player.yaw;
    stepDrill(d,.025,{forward:(Math.sin(yaw)*dx+Math.cos(yaw)*dz)/length,
      strafe:(-Math.cos(yaw)*dx+Math.sin(yaw)*dz)/length});
  }
  assert.ok(fieldBall(d));
  assert.ok(playerAction(d,'SS'));
  assert.ok(throwBall(d));
  for(let i=0;i<500 && d.phase!=='result';i++) stepDrill(d,.025);
  assert.equal(d.phase,'result');
});

test('malformed plays fail early and embedded text is inert',async()=>{
  assert.throws(()=>createPlay({targetBase:7}));
  assert.throws(()=>createPlay({velocity:[1,2,3]}));
  assert.throws(()=>createPlay({bases:[0,0,0]}));
  assert.throws(()=>createPlay({preset:'popup',targetBase:1}));
  const title='</script><script>throw 1</script> $&';
  const page=await renderHtml(createPlay({title}));
  assert.ok(!page.includes(title));
  assert.equal(JSON.parse(page.match(/type="application\/json">(.*?)<\/script>/s)[1]).title,title);
});
