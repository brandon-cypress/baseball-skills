import test from 'node:test'
import assert from 'node:assert/strict'
import { motionTiming, samplePose } from '../assets/baseball/motion.mjs'

const distance = (a,b) => Math.hypot(...a.map((x,i) => x-b[i]))
const near = (actual, expected) => assert.ok(Math.abs(actual-expected)<1e-8, actual+' vs '+expected)
const pose = (action, t, options) => samplePose(action, t, options).joints
const actions = ['idle','stance','swing','bunt','pitch','field','throw','infieldThrow','crowHop',
  'leadOff','secondaryLead','catch','run','wave']

test('absolute samples are finite and symmetric, with fixed arm and leg lengths', () => {
  for (const action of actions) for (let i = 0; i <= 60; i++) {
    const j = pose(action,i/60)
    const mirror = pose(action,i/60,{hand:'left',direction:'left'})
    for (const [name,v] of Object.entries(j)) {
      assert.ok(v.every(Number.isFinite),action+' '+name)
      const mirrored = name.replace(/[LR]$/,s => s === 'L' ? 'R' : 'L')
      near(distance([-v[0],v[1],v[2]],mirror[mirrored]),0)
    }
    near(distance(j.chest,j.neck),.078)
    near(distance(j.neck,j.head),.115)
    for (const side of ['L','R']) {
      near(distance(j.chest,j['shoulder'+side]),.184)
      near(distance(j['shoulder'+side],j['elbow'+side]),.295)
      near(distance(j['elbow'+side],j['wrist'+side]),.265)
      near(distance(j['wrist'+side],j['palm'+side]),.064)
      near(distance(j['hip'+side],j['knee'+side]),.34)
      near(distance(j['knee'+side],j['ankle'+side]),.34)
    }
  }
})

test('explicit delivery overrides occupancy for a scripted pitcher',()=>{
  const loaded = {bases:[true,true,true]}
  for (const delivery of ['windup','stretch']) {
    const expected = delivery === 'stretch' ? loaded : {}
    const actual = delivery === 'windup' ? {...loaded,delivery} : {delivery}
    assert.deepEqual(motionTiming('pitch',actual),motionTiming('pitch',expected))
    for(const t of [0,.25,.55,.72,1]) assert.deepEqual(pose('pitch',t,actual),pose('pitch',t,expected))
  }
  assert.throws(()=>motionTiming('pitch',{delivery:'typo'}))
})

test('outfield replacement gains ground before stride and compact throw has no hop',()=>{
  for (const action of ['crowHop','infieldThrow']) {
    const {at,event} = motionTiming(action)
    assert.equal(event,'release')
    const initial = pose(action,0), planted = pose(action,at*.39)
    const launch = pose(action,at), stride = pose(action,at*.8)
    assert.ok(initial.ankleL[2]>initial.ankleR[2])
    near(planted.ankleR[1],.104)
    if(action==='crowHop') assert.ok(planted.ankleR[2]>initial.ankleL[2])
    near(stride.ankleL[1],.104)
    near(distance(stride.ankleL,launch.ankleL),0)
    assert.ok(launch.palmR[2]>launch.elbowR[2])
    assert.ok(launch.ankleL[2]>launch.ankleR[2])
    let flight = false
    for(let i=0;i<120;i++){
      const j=pose(action,at*i/120)
      if(Math.min(j.ankleL[1],j.ankleR[1])>.11) flight=true
    }
    assert.equal(flight,action==='crowHop')
  }
  assert.ok(pose('crowHop',1).root[2]>pose('infieldThrow',1).root[2]+.25)
})

test('bunt opens from stance, separates the hands and keeps a steady barrel',()=>{
  for(const hand of ['right','left']) for(const aimHeight of [.95,1.5,2.05]){
    const options={hand,aimHeight}, {at}=motionTiming('bunt')
    const {bat,joints}=samplePose('bunt',at,options)
    near(distance(bat.knob,bat.barrel),.806)
    assert.ok(distance(bat.top,bat.bottom)>.3 && bat.barrel[1]>bat.bottom[1])
    near(distance(bat.contact,samplePose('bunt',at+.05,options).bat.contact),0)
    near(distance(bat.top,joints[hand==='right'?'palmR':'palmL']),0)
    near(distance(samplePose('bunt',0,options).bat.barrel,samplePose('stance',0,options).bat.barrel),0)
  }
  assert.ok(pose('bunt',.7,{aimHeight:.95}).root[1]<pose('bunt',.7).root[1]-.1)
})

test('leads stay balanced, do not cross feet and are independent of the throwing hand',()=>{
  for(const action of ['leadOff','secondaryLead']){
    for(let i=0;i<=80;i++){
      const j=pose(action,i/80)
      near(Math.min(j.ankleL[1],j.ankleR[1]),.104)
      assert.ok(j.ankleL[0]>j.ankleR[0])
      assert.deepEqual(j,pose(action,i/80,{hand:'left'}))
    }
    assert.ok(pose(action,1).root[0]<0 && pose(action,1,{direction:'left'}).root[0]>0)
  }
})

test('a runner on any base shortens the delivery but preserves release', () => {
  const full = motionTiming('pitch')
  near(full.duration*full.at,1.65)
  const release = pose('pitch',full.at)
  for (let i = 0; i < 3; i++) {
    const opts = {bases:[0,1,2].map(k => k === i)}
    const fast = motionTiming('pitch',opts)
    near(fast.at*fast.duration,.95)
    near(distance(pose('pitch',fast.at,opts).palmR,release.palmR),0)
    assert.ok(pose('pitch',.2).palmR[1] > pose('pitch',.2,opts).palmR[1]+.3)
  }
  assert.ok(release.palmR[2] > release.elbowR[2])
  near(release.ankleL[1],.104)
})

test('both palms remain on a single bat through every swing', () => {
  assert.deepEqual(samplePose('stance',1),samplePose('swing',0))
  for (const hand of ['left','right']) for (const aimHeight of [.95,1.5,2.05]) {
    for (let i = 0; i <= 30; i++) {
      const {joints,bat} = samplePose('swing',i/30,{hand,aimHeight})
      near(distance(bat.knob,bat.barrel),.806)
      near(distance(bat.top,bat.bottom),.08)
      near(distance(bat.knob,bat.contact),.544)
      near(distance(bat.top,hand === 'left' ? joints.palmL : joints.palmR),0)
      near(distance(bat.bottom,hand === 'left' ? joints.palmR : joints.palmL),0)
    }
  }
  const meet = aimHeight => samplePose('swing',.5,{aimHeight}).bat.contact[1]
  assert.ok(meet(.95) < meet(1.5) && meet(1.5) < meet(2.05))
})

test('field, catch and throw match authored frame cues', () => {
  for (const [action,end,frame,event] of [['field',45,22,'secure'],['catch',36,12,'secure'],['throw',40,21,'release']]) {
    const clip = motionTiming(action)
    near(clip.duration*30,end)
    near(clip.at*end,frame)
    assert.equal(clip.event,event)
  }
  assert.ok(pose('field',22/45).palmL[1] < .3)
  assert.ok(pose('catch',12/36).palmL[1] > .95)
  assert.ok(pose('throw',21/40).palmR[2] > pose('throw',15/40).palmR[2])
})

test('run counter-swings the arms and wave holds the shoulder up', () => {
  for (const t of [7/24,19/24]) {
    const j = pose('run',t)
    assert.ok((j.ankleR[2]-j.ankleL[2])*(j.palmR[2]-j.palmL[2]) < 0)
  }
  for (const action of ['run','wave','idle']) {
    const end = pose(action,1)
    for (const [key,v] of Object.entries(pose(action,0))) near(distance(v,end[key]),0)
  }
  for (const t of [.225,.46,.72]) {
    const j = pose('wave',t)
    assert.ok(j.shoulderR[1] > j.chest[1])
    assert.ok(j.elbowR[1] > j.shoulderR[1])
    assert.ok(j.palmR[1] > j.head[1])
  }
  assert.ok(pose('wave',.46).palmR[0]-pose('wave',.225).palmR[0] > .2)
})

test('clamps ends and rejects an invalid action, progress or hand', () => {
  assert.deepEqual(pose('throw',-1),pose('throw',0))
  assert.deepEqual(pose('wave',2),pose('wave',1))
  assert.throws(() => pose('unknown',.4),RangeError)
  assert.throws(() => pose('run',NaN),TypeError)
  assert.throws(() => pose('run',0,{hand:'both'}),TypeError)
})
