// A standalone, deterministic training drill. Positions are metres; +z faces home.
// This module never changes the rules or state of Play the Inning / 1v1.
export const FIELD_BASES = Object.freeze({
  home: Object.freeze([0, 0, 0]),
  first: Object.freeze([19.4, 0, -19.4]),
  second: Object.freeze([0, 0, -38.8]),
  third: Object.freeze([-19.4, 0, -19.4]),
});
// One human-controlled role; the remaining eight positions are teammates.
export const FIELD_POSITIONS = Object.freeze(Object.fromEntries([
  ['SS','Shortstop','shortstop',[-12,0,-28],true],
  ['2B','Second base','second baseman',[9,0,-30],true],
  ['1B','First base','first baseman',[16,0,-22],true],
  ['3B','Third base','third baseman',[-16,0,-22],true],
  ['P','Pitcher','pitcher',[0,0,-17.5],true],
  ['C','Catcher','catcher',[0,0,2],true],
  ['LF','Left field','left fielder',[-27,0,-53],false],
  ['CF','Center field','center fielder',[0,0,-63],false],
  ['RF','Right field','right fielder',[27,0,-53],false],
].map(([id,label,name,start,infield])=>[id,Object.freeze({id,label,name,start:Object.freeze(start),infield})])));
export const normalizePosition = value => typeof value==='string'&&Object.hasOwn(FIELD_POSITIONS,value)?value:'SS';
export const getPosition = value => FIELD_POSITIONS[normalizePosition(value)];
export const FIELD_MOVEMENT_BOUNDS = Object.freeze({minX:-46,maxX:46,minZ:-65,maxZ:5,radius:65});
export const DEFAULT_VARIABLES = Object.freeze({ runnerSpeed:'normal', stealing:false, contact:'grounder', tagUp:true });
const CONTACTS = Object.freeze(['grounder','hard','slow','fly']);
export function normalizeVariables(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    runnerSpeed:source.runnerSpeed === 'fast' ? 'fast' : 'normal',
    stealing:source.stealing === true,
    contact:CONTACTS.includes(source.contact) ? source.contact : 'grounder',
    tagUp:typeof source.tagUp === 'boolean' ? source.tagUp : true,
  };
}
// Each attempt is an independent draw; repeats are valid and no state is retained.
export function randomizeDrillVariables(random = Math.random) {
  const draw = () => {
    const value=random();
    return Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
  };
  const contact=CONTACTS[Math.min(CONTACTS.length-1,Math.floor(draw()*CONTACTS.length))];
  const runnerSpeed=draw()>=.5?'fast':'normal';
  const stealing=draw()>=.5;
  const tagUp=draw()<.5;
  return normalizeVariables({contact,runnerSpeed,stealing,tagUp});
}
export const DEFAULT_PLAY_SETUP = Object.freeze({targetZone:Object.freeze([-9,0,-24]),leadDistance:0});
/** Three new-play draws, independent of the four contact/runner draws. */
function positionForward(position) {
  const role=getPosition(position),p=role.start;
  // Preserve the existing shortstop drill's exact seeded geometry.
  if(role.id==='SS')return [0,1];
  const span=Math.hypot(p[0],p[2]);return [-p[0]/span,-p[2]/span];
}
function targetFromPosition(position,angle,radius) {
  const p=getPosition(position).start,[x,z]=positionForward(position);
  return [p[0]+(x*Math.cos(angle)+z*Math.sin(angle))*radius,0,p[2]+(z*Math.cos(angle)-x*Math.sin(angle))*radius];
}
export function randomizePlaySetup(random = Math.random,position='SS') {
  const draw=()=>{const value=random();return Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;};
  // Charge/lateral spots in front of the chosen fielder. The incoming path stays
  // beyond the starting 2.6m glove reach, so the fielder must move to intercept.
  const angle=(draw()-.5)*Math.PI/2,radius=4+4*Math.sqrt(draw()),leadDistance=.6+2.6*draw();
  return {targetZone:targetFromPosition(position,angle,radius),leadDistance};
}
export function normalizePlaySetup(input,position='SS') {
  const source=input&&typeof input==='object'?input:{},target=source.targetZone;
  const role=getPosition(position),start=role.start;
  let targetZone=role.id==='SS'?[...DEFAULT_PLAY_SETUP.targetZone]:targetFromPosition(role.id,0,5);
  if(Array.isArray(target)&&Number.isFinite(target[0])&&Number.isFinite(target[2])){
    const dx=target[0]-start[0],dz=target[2]-start[2],radius=Math.hypot(dx,dz);
    if(radius<1e-8)targetZone=role.id==='SS'?[-8,0,-28]:targetFromPosition(role.id,0,4);
    else if(radius<4-1e-8||radius>8+1e-8){const scale=Math.max(4,Math.min(8,radius))/radius;targetZone=[start[0]+dx*scale,0,start[2]+dz*scale];}
    else targetZone=[target[0],0,target[2]];
    // Malformed/custom outfield targets must not strand the ring beyond the wall.
    if(role.id!=='SS'&&(targetZone[0]<FIELD_MOVEMENT_BOUNDS.minX||targetZone[0]>FIELD_MOVEMENT_BOUNDS.maxX||targetZone[2]<FIELD_MOVEMENT_BOUNDS.minZ||targetZone[2]>FIELD_MOVEMENT_BOUNDS.maxZ||Math.hypot(targetZone[0],targetZone[2])>FIELD_MOVEMENT_BOUNDS.radius))targetZone=targetFromPosition(role.id,0,5);
  }
  return {targetZone,leadDistance:Number.isFinite(source.leadDistance)?Math.max(0,Math.min(3.2,source.leadDistance)):0};
}
const BASE_KEYS = ['home', 'first', 'second', 'third'];
const RECEIVERS = { 1:'1B', 2:'2B', 3:'3B', 4:'C' };
const COVERS = { '2B':FIELD_BASES.second, '1B':FIELD_BASES.first, '3B':FIELD_BASES.third, C:FIELD_BASES.home, P:[15,0,-15] };
function fieldCoverage(position) {
  const receivers={...RECEIVERS},coverTargets=Object.fromEntries(Object.entries(COVERS).filter(([id])=>id!==position).map(([id,target])=>[id,[...target]]));
  const replacement={'1B':['1','P'],'2B':['2','SS'],'3B':['3','SS'],C:['4','P']}[position];
  if(replacement){const [base,id]=replacement;receivers[base]=id;coverTargets[id]=[...basePosition(Number(base))];}
  return {receivers,coverTargets};
}
const CONTACT_TIMES = { grounder:4, hard:2.45, slow:6, fly:4.6 };
const MAX_STEP = 1/30;
const clamp = (value,low,high) => Math.max(low,Math.min(high,value));
const finite = value => typeof value === 'number' && Number.isFinite(value);
const distance = (a,b) => Math.hypot(a[0]-b[0],a[2]-b[2]);
const mix = (a,b,t) => a.map((value,index) => value+(b[index]-value)*t);
const basePosition = base => FIELD_BASES[base === 4 ? 'home' : BASE_KEYS[base]];
const runnerSpeed = runner => distance(FIELD_BASES.first,FIELD_BASES.second)/runner.runDuration;
const FAIR_LINE_EPSILON = 1e-7;

// The diamond is rotated 45 degrees: both chalk lines and the bases are fair.
export function isFairTerritory(point) {
  return Array.isArray(point)&&finite(point[0])&&finite(point[2])&&point[2]<=FAIR_LINE_EPSILON&&Math.abs(point[0])<=-point[2]+FAIR_LINE_EPSILON;
}
function deadFoul(state) {
  state.deadBall=true;state.foul=true;state.fairBall=false;state.foulAt=state.elapsed;
  state.outs=state.inningMode?state.inning.outs:state.startOuts??state.initialOuts??1;
  state.infieldFly=false;state.infieldFlyDeclaredAt=null;state.lastOutAt=null;
  state.caughtFly=false;state.caughtAt=null;state.foulCaught=false;state.fieldedAt=null;state.fieldedAs=null;state.throw=null;state.tagging=null;
  for(const runner of state.runners){
    const base=runner.originalBase,point=basePosition(base);
    Object.assign(runner,{from:base,to:base,position:[...point],pathStart:[...point],pathEnd:[...point],progress:0,startAt:null,arrivalAt:null,arrived:true,out:false,active:base>0,forced:false,returning:false,returnRequired:false,preCatchRetreat:false,taggedUp:false,eligibleAdvance:false,retouchAt:null,retouchedAt:null,pendingOut:false,scoredAt:null,leadDistance:0});
  }
  // A foul is another attempt for the same batter, even after a steal lead.
  if(state.inningMode)state.nextRunnerId=state.inning.nextRunnerId;
  finish(state,{outcome:'foul',outType:'foul',deadBall:true,title:'Foul ball — reset',message:'The uncaught ball is foul. No out, run or advance counts. Runners return to their starting bases and the batter stays up.',base:null,runnerId:null});
}
function ruleOnBall(state,{touched=false,settled=false}={}) {
  state.ballTerritory=isFairTerritory(state.ball)?'fair':'foul';
  state.foul=state.ballTerritory==='foul'&&!state.fairBall;
  // An airborne foul is still catchable. It is not a dead ball before a catch
  // or its uncaught landing, where this drill's straight flight comes to rest.
  if(state.variables.contact==='fly'&&!state.ballLanded)return false;
  if(state.fairBall)return false;
  // Before first/third a roller can still return fair. The current path is
  // straight, but wait for a touch, a settled ball, or the actual bag plane.
  const passedBag=Math.abs(state.ball[0])-state.ball[2]>=FIELD_BASES.first[0]*2-FAIR_LINE_EPSILON;
  if(!touched&&!settled&&!passedBag)return false;
  if(state.ballTerritory==='fair'){state.fairBall=true;return false;}
  deadFoul(state);return true;
}

function coach(state,id,text) { state.coaching = { id,text }; }
function updateFieldable(state) {
  const air = state.variables.contact === 'fly' && !state.ballLanded;
  const reachableHeight = air ? state.ball[1] <= 2.2 && state.elapsed >= state.ballTravelDuration/2 : state.ball[1] <= 1.2;
  // Behind the plate, the ball begins close to the catcher. Let it leave the
  // bat before offering a pickup, rather than fielding at time zero by reach.
  const leftTheBat=state.position!=='C'||state.elapsed>=state.ballTravelDuration/2;
  state.fieldable = state.phase === 'live' && leftTheBat && reachableHeight && distance(state.player.position,state.ball) <= 2.6;
}
function setPath(runner, { from=runner.from, to=runner.to, start, destination, at, duration }) {
  runner.from=from; runner.to=to; runner.pathStart=[...start]; runner.pathEnd=[...destination];
  runner.startAt=at; runner.arrivalAt=at+duration; runner.progress=0; runner.arrived=false;
}
function advanceLead(runner,at) {
  runner.returning=false;
  setPath(runner,{from:1,to:2,start:FIELD_BASES.first,destination:FIELD_BASES.second,at,duration:runner.runDuration});
}
function completePreCatchRetreat(runner) {
  if(!runner.preCatchRetreat||!runner.arrived)return false;
  runner.preCatchRetreat=false;runner.returning=false;runner.returnRequired=false;
  runner.startAt=null;runner.arrivalAt=null;runner.from=runner.to=runner.originalBase;runner.progress=0;
  runner.position=[...basePosition(runner.originalBase)];runner.pathStart=[...runner.position];runner.pathEnd=[...runner.position];
  return true;
}
function applyPlaySetup(state,input) {
  const setup=normalizePlaySetup(input,state.position);state.setup=setup;state.targetZone=[...setup.targetZone];
  for(const runner of state.runners){
    if(runner.originalBase<1||runner.originalBase>3)continue;
    runner.leadDistance=setup.leadDistance;
    if(!setup.leadDistance)continue;
    const from=basePosition(runner.originalBase),to=basePosition(runner.originalBase+1),span=distance(from,to);
    if(runner.startAt!==null){
      const seconds=setup.leadDistance/runnerSpeed(runner);runner.startAt-=seconds;runner.arrivalAt-=seconds;
      runner.progress=clamp(-runner.startAt/runner.runDuration,0,1);runner.position=mix(from,to,runner.progress);
    }else runner.position=mix(from,to,setup.leadDistance/span);
  }
}
function startLeadRetreats(state) {
  if(state.variables.contact!=='fly'||!state.variables.tagUp||state.variables.stealing)return;
  for(const runner of state.runners){
    if(runner.out||runner.originalBase<1||runner.startAt!==null||!runner.leadDistance)continue;
    const destination=basePosition(runner.originalBase),span=distance(runner.position,destination);
    if(span<.01)continue;
    runner.preCatchRetreat=true;runner.returning=true;
    setPath(runner,{from:runner.originalBase+1,to:runner.originalBase,start:runner.position,destination,at:0,duration:span/runnerSpeed(runner)});
  }
}
function updateRunners(state) {
  if (state.inningMode) { updateInningRunners(state); return; }
  for (const runner of state.runners) {
    if (runner.out || runner.startAt === null) continue;
    const span=runner.arrivalAt-runner.startAt;
    runner.progress=span > 0 ? clamp((state.elapsed-runner.startAt)/span,0,1) : 1;
    runner.position=mix(runner.pathStart,runner.pathEnd,runner.progress);
    runner.arrived=runner.progress>=1;
    if(completePreCatchRetreat(runner))continue;
    if (runner.returning && runner.arrived) {
      runner.returning=false; runner.returnRequired=false; runner.taggedUp=true; runner.retouchedAt=runner.retouchAt;
      if (state.variables.tagUp && (!runner.pendingOut || runner.pendingOut==='tag')) {
        runner.eligibleAdvance=true;
        advanceLead(runner,runner.retouchedAt+.2);
        // Preserve the exact retouch point during this step; the next tick moves on.
        runner.position=[...FIELD_BASES.first];
      }
      if (state.phase==='possession'&&state.caughtFly) {
        if (runner.eligibleAdvance) coach(state,'tagged','The runner retouched first and is now advancing legally. There is no force at second: your teammate must make a tag.');
        else coach(state,'retouch-safe','The runner retouched first safely. Your fly catch retired the batter, and there is no force at second. Keep the ball under control.');
      }
    }
  }
}
function finish(state,result) {
  if (state.inningMode) { finishInningPlay(state,result); return; }
  state.phase='result'; state.fieldable=false; state.result={...result,doublePlay:result.outType==='foul'?false:state.outs>=3,outsRecorded:result.outType==='foul'?0:state.outs-1};
  const cue=result.outType === 'appeal' ? 'result-double-off' : result.outType === 'tag' ? 'result-tag-out' : result.outType === 'fly' ? 'result-fly-out' : `result-${result.outcome}`;
  coach(state,cue,result.message);
}
function flyOnlyResult(state,message) {
  finish(state,{outcome:'out',outType:'fly',title:'Fly caught — one out',message,base:null,runnerId:state.batterId||'batter'});
}

/** A single defensive half-inning, independent of the inning engine. */
export function createInning() {
  return {number:1,outs:0,runs:0,bases:[null,null,null],play:1,nextRunnerId:1,complete:false,lastPlayId:null};
}
function inningSnapshot(input) {
  const seen=new Set();
  const bases=Array.from({length:3},(_,index)=>{
    const id=input.bases?.[index];
    if (typeof id!=='string'||!id||seen.has(id)) return null;
    seen.add(id);return id;
  });
  return {number:Number.isInteger(input.number)&&input.number>0?input.number:1,outs:Number.isInteger(input.outs)?clamp(input.outs,0,3):0,runs:Number.isInteger(input.runs)&&input.runs>=0?input.runs:0,bases,play:Number.isInteger(input.play)&&input.play>0?input.play:1,nextRunnerId:Number.isInteger(input.nextRunnerId)&&input.nextRunnerId>0?input.nextRunnerId:1,complete:input.complete===true||input.outs>=3};
}
function advanceInningRunner(runner,at) {
  runner.returning=false;
  setPath(runner,{from:runner.originalBase,to:runner.originalBase+1,start:basePosition(runner.originalBase),destination:basePosition(runner.originalBase+1),at,duration:runner.runDuration});
}
function createInningDrill({seed,variables:inputVariables,inning:input,setup,position}) {
  const inning=inningSnapshot(input),variables=normalizeVariables(inputVariables);
  const state=createDrill({seed,variables,position});
  const occupied=new Set(inning.bases.map((id,index)=>id?index+1:null));
  let nextId=inning.nextRunnerId;
  while (inning.bases.includes(`runner-${nextId}`)) nextId++;
  const batterId=`runner-${nextId}`,runners=[];
  for (let base=1;base<=3;base++) {
    const id=inning.bases[base-1];if(!id)continue;
    const forced=Array.from({length:base},(_,index)=>index+1).every(value=>occupied.has(value));
    const duration=variables.runnerSpeed==='fast'?7.6:12;
    const running=variables.contact==='fly'?(!variables.tagUp||variables.stealing):(forced||variables.stealing);
    const headStart=variables.stealing?2:0;
    const runner={id,isBatter:false,originalBase:base,from:base,to:running?base+1:base,position:[...basePosition(base)],progress:0,arrivalAt:running?duration-headStart:null,startAt:running?-headStart:null,runDuration:duration,pathStart:[...basePosition(base)],pathEnd:[...basePosition(running?base+1:base)],arrived:!running,out:false,active:true,forced,returning:false,returnRequired:false,taggedUp:false,eligibleAdvance:false,retouchAt:null,retouchedAt:null,pendingOut:false,scoredAt:null};
    if(running&&headStart){runner.progress=headStart/duration;runner.position=mix(runner.pathStart,runner.pathEnd,runner.progress);}
    runners.push(runner);
  }
  runners.push({id:batterId,isBatter:true,originalBase:0,from:0,to:1,position:[...FIELD_BASES.home],progress:0,arrivalAt:10,startAt:0,runDuration:10,pathStart:[...FIELD_BASES.home],pathEnd:[...FIELD_BASES.first],arrived:false,out:false,active:true,forced:true,scoredAt:null});
  const defaultBase=occupied.has(1)?2:1;
  Object.assign(state,{inningMode:true,inning,inningPlayId:`${inning.number}:${inning.play}`,initialOuts:inning.outs,outs:inning.outs,batterId,nextRunnerId:nextId+1,runners,selectedBase:defaultBase,throwTarget:[...basePosition(defaultBase)],infieldFlyEligible:getPosition(state.position).infield&&variables.contact==='fly'&&inning.outs<2&&occupied.has(1)&&occupied.has(2),infieldFly:false,infieldFlyDeclaredAt:null});
  applyPlaySetup(state,setup);
  const baseText=inning.bases.every(id=>!id)?'Bases empty.':`Runners on ${inning.bases.map((id,index)=>id?['first','second','third'][index]:null).filter(Boolean).join(' and ')}.`;
  coach(state,'ready',`You are the ${getPosition(state.position).name}. ${inning.outs} ${inning.outs===1?'out':'outs'}. ${baseText} Get set, then read the ball and the runners.`);
  if(inning.complete){state.outs=3;finishInningPlay(state,{outcome:'out',outType:'fly',title:'Inning complete',message:'Three outs. Start another inning when you are ready.',base:null,runnerId:null});}
  return state;
}
function updateInningRunners(state) {
  for(const runner of state.runners) {
    if(runner.out||runner.startAt===null)continue;
    const span=runner.arrivalAt-runner.startAt;
    runner.progress=span>0?clamp((state.elapsed-runner.startAt)/span,0,1):1;
    runner.position=mix(runner.pathStart,runner.pathEnd,runner.progress);runner.arrived=runner.progress>=1;
    if(completePreCatchRetreat(runner))continue;
    if(runner.returning&&runner.arrived){
      runner.returning=false;runner.returnRequired=false;runner.taggedUp=true;runner.retouchedAt=runner.retouchAt;
      if(state.variables.tagUp&&(!runner.pendingOut||runner.pendingOut==='tag')){
        runner.eligibleAdvance=true;advanceInningRunner(runner,runner.retouchedAt+.2);runner.position=[...basePosition(runner.originalBase)];
      }
      if(state.phase==='possession'&&state.caughtFly)coach(state,runner.eligibleAdvance?'tagged':'retouch-safe',runner.eligibleAdvance?'The runner retouched and is advancing legally. There is no force after a caught fly: make a tag play.':'The runner returned and retouched safely. Your catch retired the batter; keep the ball under control.');
    }
    if(runner.arrived&&runner.to===4&&!runner.returning&&!runner.returnRequired&&runner.scoredAt===null)runner.scoredAt=runner.arrivalAt;
  }
}
function declareInfieldFly(state) {
  // Only a routine infield popup can trigger the infield-fly rule.
  // OBR/Little League infield fly: the batter is out even if it drops;
  // the live runners retain their bases and all force obligations disappear.
  if(!state.infieldFlyEligible||state.infieldFly||!isFairTerritory(state.ball)||!isFairTerritory(state.targetZone))return;
  state.infieldFly=true;state.infieldFlyDeclaredAt=state.elapsed;
  const batter=state.runners.find(runner=>runner.isBatter);
  if(!batter.out){batter.out=true;batter.active=false;state.outs=Math.min(3,state.outs+1);state.lastOutAt=state.elapsed;}
  for(const runner of state.runners)runner.forced=false;
  coach(state,'infield-fly','Infield fly — the batter is out, caught or dropped. The ball stays live. Runners are not forced; if you catch it, they must retouch before advancing.');
}
function infieldFlyResult(state) {
  finish(state,{outcome:'out',outType:'infield-fly',title:'Infield fly — batter out',message:'The infield fly call retired the batter. The ball stayed live, but the runners were not forced to advance. Read the new situation before the next play.',base:null,runnerId:state.batterId});
}
function catchInningFly(state) {
  state.caughtFly=true;state.caughtAt=state.elapsed;state.fieldedAs='air';
  const batter=state.runners.find(runner=>runner.isBatter);
  if(!batter.out){batter.out=true;batter.active=false;state.outs=Math.min(3,state.outs+1);state.lastOutAt=state.caughtAt;}
  if(state.outs>=3)return;
  const live=state.runners.filter(runner=>!runner.isBatter&&!runner.out);
  for(const runner of live){
    runner.forced=false;
    if(distance(runner.position,basePosition(runner.originalBase))<=.01){
      runner.taggedUp=true;runner.eligibleAdvance=state.variables.tagUp;
      if(runner.eligibleAdvance)advanceInningRunner(runner,state.caughtAt+.2);
    }else{
      runner.returning=true;runner.returnRequired=true;runner.taggedUp=false;runner.eligibleAdvance=false;runner.scoredAt=null;
      runner.retouchAt=state.caughtAt+distance(runner.position,basePosition(runner.originalBase))/runnerSpeed(runner);
      setPath(runner,{from:runner.originalBase+1,to:runner.originalBase,start:runner.position,destination:basePosition(runner.originalBase),at:state.caughtAt,duration:runner.retouchAt-state.caughtAt});
    }
  }
  if(live.some(runner=>runner.returnRequired))coach(state,'retouch','Catch made! A runner left early and must return. Throw to that runner\'s original base before they retouch for an appeal out.');
  else coach(state,'tagged',live.length?'Catch made! The runners tagged up. There is no force now: throw ahead of a runner so your teammate can make a tag.':'Catch made! The batter is out.');
}
function inningRunnersSettled(state) {
  return state.runners.every(runner=>runner.out||runner.startAt===null||runner.arrived&&!runner.returning);
}
function finishInningPlay(state,result) {
  if(state.phase==='result')return;
  const inningComplete=state.outs>=3,outsRecorded=Math.max(0,state.outs-state.initialOuts);
  // OBR 5.08(a)/5.09(d): a retouch appeal is a time play. A legally
  // scoring preceding runner may count, but runners following the appealed
  // third-out runner may not. Force outs and the third-out fly cancel runs.
  const runAllowed=!(inningComplete&&(['force','fly'].includes(result.outType)||result.forceOut||result.batterBeforeFirst));
  const appealed=result.outType==='appeal'?state.runners.find(runner=>runner.id===result.runnerId):null;
  const runsScored=runAllowed?state.runners.filter(runner=>!runner.out&&finite(runner.scoredAt)&&(!inningComplete||runner.scoredAt<(state.lastOutAt??Infinity)-1e-8&&(!appealed||runner.originalBase>appealed.originalBase))).length:0;
  const nextBases=[null,null,null];
  if(!inningComplete)for(const runner of state.runners){
    if(runner.out||finite(runner.scoredAt))continue;
    const base=runner.startAt===null?runner.originalBase:runner.to;
    if(base>=1&&base<=3&&!nextBases[base-1])nextBases[base-1]=runner.id;
  }
  state.phase='result';state.fieldable=false;
  state.result=Object.freeze({...result,outsRecorded,doublePlay:outsRecorded>=2,inningComplete,runsScored,nextBases:Object.freeze(nextBases),totalRuns:state.inning.runs+runsScored});
  const cue=result.outType==='appeal'?'result-double-off':result.outType==='tag'?'result-tag-out':result.outType==='fly'?'result-fly-out':`result-${result.outcome}`;
  coach(state,cue,result.message);
}
/** Apply a completed original play once; reviewing/replaying never calls this. */
export function advanceInning(inning,state) {
  if(!inning||!state?.inningMode||state.phase!=='result'||!state.result||inning.complete)return false;
  const current=inningSnapshot(inning),snapshot=state.inning;
  if(state.inningPlayId!==`${current.number}:${current.play}`||current.outs!==snapshot.outs||current.runs!==snapshot.runs||current.bases.some((id,index)=>id!==snapshot.bases[index]))return false;
  Object.assign(inning,{outs:Math.min(3,state.outs),runs:current.runs+state.result.runsScored,bases:[...state.result.nextBases],play:current.play+1,nextRunnerId:state.nextRunnerId,complete:state.result.inningComplete,lastPlayId:state.inningPlayId});
  return true;
}
function receiveInningThrow(state) {
  const thrown=state.throw;
  thrown.received=distance(state.fielders[thrown.receiver],basePosition(thrown.base))<=1;thrown.resolved=true;
  let runner=null,outType='force',runnerArrivalAt=null;
  if(thrown.received&&state.outs<3){
    if(state.caughtFly){
      runner=state.runners.find(item=>!item.isBatter&&!item.out&&item.originalBase===thrown.base&&finite(item.retouchAt)&&thrown.arrivalAt<item.retouchAt-1e-8);
      if(runner){outType='appeal';runnerArrivalAt=runner.retouchAt;}
      else{
        runner=state.runners.find(item=>!item.isBatter&&!item.out&&item.originalBase+1===thrown.base&&(item.eligibleAdvance||state.variables.tagUp&&item.returnRequired));
        if(runner){outType='tag';runnerArrivalAt=runner.returnRequired?runner.retouchAt+.2+runner.runDuration:runner.arrivalAt;}
      }
    }else{
      runner=state.runners.find(item=>!item.out&&item.startAt!==null&&item.to===thrown.base);
      if(runner){outType=runner.forced?'force':'tag';runnerArrivalAt=runner.arrivalAt;}
    }
  }
  Object.assign(thrown,{runnerId:runner?.id||null,outType,runnerArrivalAt,out:Boolean(runner&&finite(runnerArrivalAt)&&(outType==='appeal'?thrown.arrivalAt<runnerArrivalAt-1e-8:thrown.arrivalAt<=runnerArrivalAt))});
  if(thrown.out){runner.pendingOut=outType;coach(state,outType==='appeal'?'appeal-ready':outType==='tag'?'tag-ready':'ball-beats-runner',outType==='appeal'?'The throw beat the runner back to the original base. Watch the runner return to complete the appeal.':outType==='tag'?'The receiver has the ball ahead of the runner. Watch the tag at the bag.':'The ball beat the runner to the force base. Watch the runner finish at the bag.');}
}
function completeInningThrow(state) {
  const thrown=state.throw,runner=state.runners.find(item=>item.id===thrown.runnerId);
  if(thrown.out&&!thrown.retired){
    if(state.elapsed+1e-8<thrown.runnerArrivalAt)return;
    if(thrown.outType==='tag'&&state.caughtFly&&(!runner.taggedUp||runner.returnRequired))thrown.out=false;
    if(thrown.out){runner.out=true;runner.arrived=true;runner.pendingOut=false;runner.position=[...basePosition(thrown.base)];state.outs=Math.min(3,state.outs+1);state.lastOutAt=thrown.outType==='appeal'?thrown.arrivalAt:thrown.runnerArrivalAt;thrown.retired=true;}
  }
  if(state.outs<3&&!inningRunnersSettled(state))return;
  if(thrown.retired){
    const name={1:'first',2:'second',3:'third',4:'home'}[thrown.base],appeal=thrown.outType==='appeal',tag=thrown.outType==='tag';
    finish(state,{outcome:'out',outType:thrown.outType,title:appeal?`Doubled off at ${name}!`:tag?`Tagged out at ${name}!`:thrown.base===1?'Out at first!':`Force out at ${name}!`,message:appeal?'You caught the batter and threw to the runner\'s original base before the retouch. The appeal completes a double play.':tag?'Your teammate secured the throw and tagged the runner at the bag. With no force, the tag makes the out.':`Your teammate covered ${name}, secured the throw and beat the runner for the force out.`,base:thrown.base,runnerId:runner.id,arrivalAt:thrown.arrivalAt,runnerArrivalAt:thrown.runnerArrivalAt});
  }else if(state.caughtFly)flyOnlyResult(state,thrown.received?'The fly catch retired the batter. The runners completed their legal return or advance; there was no extra out on this throw.':'The fly catch retired the batter, but the throw went to an uncovered base. Throw to a teammate and keep the ball under control.');
  else if(state.infieldFly)infieldFlyResult(state);
  else finish(state,{outcome:'safe',title:!thrown.received?'No receiver at the bag':runner?'Safe at the bag':'The runners advance',message:!thrown.received?'The throw reached an uncovered base. A defender must secure the ball to make an out.':runner?'The runner reached the base before the throw. Get into position and release the ball sooner.':'There was no runner approaching that bag. Read the occupied bases and choose a play on a runner.',base:thrown.base,runnerId:runner?.id||null,arrivalAt:thrown.arrivalAt,runnerArrivalAt:thrown.runnerArrivalAt});
}

export function createDrill({seed=1,variables:inputVariables,inning,setup,position:inputPosition} = {}) {
  const position=normalizePosition(inputPosition),role=getPosition(position);
  if (inning) return createInningDrill({seed,variables:inputVariables,inning,setup,position});
  const variables=normalizeVariables(inputVariables);
  const fielders=Object.fromEntries(Object.values(FIELD_POSITIONS).filter(entry=>entry.id!==position).map(entry=>[entry.id,[...entry.start]]));
  const leadDuration=variables.runnerSpeed === 'fast' ? 7.6 : 12;
  // This variable changes the runner on first; the batter keeps the same pace.
  const batterDuration=10;
  const headStart=variables.stealing ? 2 : 0;
  const waiting=variables.contact === 'fly' && variables.tagUp && !variables.stealing;
  const lead={id:'lead',originalBase:1,from:1,to:2,position:[...FIELD_BASES.first],progress:0,arrivalAt:waiting?null:leadDuration-headStart,startAt:waiting?null:-headStart,runDuration:leadDuration,pathStart:[...FIELD_BASES.first],pathEnd:[...FIELD_BASES.second],arrived:false,out:false,returning:false,returnRequired:false,taggedUp:false,eligibleAdvance:false,retouchAt:null,retouchedAt:null,pendingOut:false};
  if (!waiting && headStart) { lead.progress=headStart/leadDuration; lead.position=mix(FIELD_BASES.first,FIELD_BASES.second,lead.progress); }
  const batter={id:'batter',originalBase:0,from:0,to:1,position:[...FIELD_BASES.home],progress:0,arrivalAt:batterDuration,startAt:0,runDuration:batterDuration,pathStart:[...FIELD_BASES.home],pathEnd:[...FIELD_BASES.first],arrived:false,out:false,active:true};
  const state={
    seed:finite(seed)?seed>>>0:1, variables,position,...fieldCoverage(position),
    phase:'ready', elapsed:0, outs:1, initialOuts:1,
    player:{position:[...role.start],yaw:position==='SS'?.3:Math.atan2(-role.start[0],-role.start[2]),pitch:0}, fielders,
    ball:[0,.15,0], targetZone:[-9,0,-24], ballTravelDuration:CONTACT_TIMES[variables.contact],
    ballLanded:variables.contact !== 'fly', caughtFly:false, caughtAt:null, fieldedAs:null,
    selectedBase:2, throwTarget:[...FIELD_BASES.second], throw:null, runners:[lead,batter],
    fieldable:false, result:null, fieldedAt:null, fieldAttempts:0,tagging:null,
    ballTerritory:'fair',foul:false,foulCaught:false,deadBall:false,fairBall:false,foulAt:null,
    coaching:{id:'ready',text:`You are the ${role.name}. One out, runner on first. Get set, then read the ball and the runner.`},
  };
  applyPlaySetup(state,setup);return state;
}

export function startDrill(state) {
  if (state.phase !== 'ready') return false;
  state.startOuts=state.outs;
  state.phase='live';
  startLeadRetreats(state);
  if (state.variables.contact === 'fly') coach(state,'fly',state.inningMode&&!state.runners.some(runner=>!runner.isBatter)?'Fly ball! Get under it and catch it for an out.':'Fly ball! Move under it and catch it as it comes down. Watch whether the runners wait at their bases or leave early.');
  else if (state.variables.stealing&&(!state.inningMode||state.runners.some(runner=>!runner.isBatter))) coach(state,'steal','The runner is stealing! Move into the ground ball and make your play quickly.');
  else coach(state,'grounder','Ground ball! Move to the ball. Get close, then field it with your glove.');
  updateFieldable(state); return true;
}
export function lookDrill(state,yawDelta=0,pitchDelta=0) {
  if (!finite(yawDelta)||!finite(pitchDelta)) return false;
  state.player.yaw=Math.atan2(Math.sin(state.player.yaw+clamp(yawDelta,-Math.PI,Math.PI)),Math.cos(state.player.yaw+clamp(yawDelta,-Math.PI,Math.PI)));
  state.player.pitch=clamp(state.player.pitch+clamp(pitchDelta,-.6,.6),-1.1,1.1); return true;
}
export function selectBase(state,base) {
  if (!Number.isInteger(base)||base<1||base>4||!['ready','live','possession'].includes(state.phase)) return false;
  state.selectedBase=base; state.throwTarget=[...basePosition(base)]; return true;
}
function catchFly(state) {
  if (state.inningMode) { catchInningFly(state); return; }
  state.caughtFly=true; state.caughtAt=state.elapsed; state.fieldedAs='air';
  const [lead,batter]=state.runners;
  batter.out=true; batter.active=false; state.outs++;
  if (distance(lead.position,FIELD_BASES.first) <= .01) {
    lead.taggedUp=true; lead.eligibleAdvance=true; advanceLead(lead,state.caughtAt+.2);
    coach(state,'tagged','You caught the batter for an out. The runner tagged up before advancing. There is no force at second now: the receiver needs a tag.');
  } else {
    lead.returning=true; lead.returnRequired=true; lead.taggedUp=false; lead.eligibleAdvance=false;
    lead.retouchAt=state.caughtAt+distance(lead.position,FIELD_BASES.first)/runnerSpeed(lead);
    setPath(lead,{from:2,to:1,start:lead.position,destination:FIELD_BASES.first,at:state.caughtAt,duration:lead.retouchAt-state.caughtAt});
    coach(state,'retouch','You caught the fly! The runner left first early and must return. Throw to first before the runner retouches for an appeal out.');
  }
}
export function fieldBall(state) {
  updateFieldable(state);
  if (state.phase !== 'live') return false;
  state.fieldAttempts++;
  if (!state.fieldable) { coach(state,'move-closer',state.variables.contact === 'fly'&&!state.ballLanded?'Get under the fly ball and wait until it comes down within your reach.':'Get closer to the ground ball before you field it. Keep moving into its path.'); return false; }
  const air=state.variables.contact==='fly'&&!state.ballLanded;
  if(!air&&ruleOnBall(state,{touched:true}))return false;
  if(air){state.ballTerritory=isFairTerritory(state.ball)?'fair':'foul';state.foulCaught=state.ballTerritory==='foul';state.foul=state.foulCaught;state.fairBall=!state.foulCaught;}
  state.phase='possession'; state.fieldable=false; state.fieldedAt=state.elapsed;
  if (state.variables.contact === 'fly'&&!state.ballLanded) catchFly(state);
  else { state.fieldedAs='ground'; coach(state,'choose-throw',state.infieldFly?'You have the ball. The infield fly already retired the batter, so there are no force plays. Make a tag play only if a runner is advancing.':state.inningMode?'You have the ball. Read the runners, choose a covered base, and make your throw.':'You have the ball. Second base is covered. Choose a base, set your feet, and throw to the receiver.'); }
  state.ball=[state.player.position[0],1.05,state.player.position[2]];
  if (state.inningMode&&state.caughtFly&&(state.outs>=3||!state.runners.some(runner=>!runner.isBatter&&!runner.out))) {
    flyOnlyResult(state,state.outs>=3?'Catch made — that is the third out. The inning is complete.':'You caught the batter for an out. With the bases empty, keep the ball under control and get ready for the next hitter.');
  }
  return true;
}
export function throwBall(state) {
  if (state.phase !== 'possession'||state.tagging) return false;
  const base=state.selectedBase, receiver=(state.receivers||RECEIVERS)[base], target=basePosition(base);
  if (!receiver||!target||!state.fielders[receiver]) return false;
  const from=[...state.ball], to=[target[0],1.05,target[2]],duration=.28+distance(from,to)/22;
  state.throw={from,to,base,receiver,elapsed:0,duration,received:false,arrivalAt:state.elapsed+duration};
  state.phase='throw'; state.fieldable=false;
  coach(state,'throwing','Good, follow your throw. Watch the receiver and the runner arrive at the bag.'); return true;
}
/** Query only: a held ball, a nearby living runner, and no protected base. */
export function getTaggableRunner(state) {
  if(state?.phase!=='possession'||state.tagging||state.outs>=3||!Array.isArray(state.player?.position))return null;
  let closest=null,nearest=Infinity;
  for(const runner of state.runners||[]){
    if(runner.out||runner.active===false||finite(runner.scoredAt)||!Array.isArray(runner.position)||!runner.position.every(finite))continue;
    if([1,2,3].some(base=>distance(runner.position,basePosition(base))<=.45))continue;
    const span=distance(state.player.position,runner.position);
    if(span<=1.6&&span<nearest){closest=runner;nearest=span;}
  }
  return closest;
}
export function tagRunner(state) {
  const runner=getTaggableRunner(state);if(!runner)return false;
  const forceOut=runner.forced===true&&!state.caughtFly&&!state.infieldFly;
  const batterBeforeFirst=runner.originalBase===0&&!runner.arrived;
  state.tagging={runnerId:runner.id,at:state.elapsed,position:[...runner.position],forceOut,batterBeforeFirst};
  runner.out=true;runner.active=false;runner.pendingOut=false;state.outs=Math.min(3,state.outs+1);state.lastOutAt=state.elapsed;
  coach(state,'direct-tag','Tag made! You held the ball and reached the runner off the base. Watch the other runners finish the play.');
  return true;
}
function completeDirectTag(state) {
  const tagged=state.tagging;
  if(state.elapsed<tagged.at+.45||state.outs<3&&!inningRunnersSettled(state))return;
  finish(state,{outcome:'out',outType:'tag',directTag:true,title:'You tagged the runner out!',message:'You kept possession and reached the runner while they were off the base. Read the new situation before the next play.',base:null,runnerId:tagged.runnerId,arrivalAt:tagged.at,runnerArrivalAt:tagged.at,forceOut:tagged.forceOut,batterBeforeFirst:tagged.batterBeforeFirst,tagPosition:Object.freeze([...tagged.position])});
}
function movement(state,dt,input) {
  if (!['ready','live','possession'].includes(state.phase)||state.tagging) return;
  let forward=finite(input.forward)?clamp(input.forward,-1,1):0,strafe=finite(input.strafe)?clamp(input.strafe,-1,1):0;
  const length=Math.hypot(forward,strafe); if (length>1) { forward/=length; strafe/=length; }
  const speed=input.sprint === true?6.2:4.4,yaw=state.player.yaw;
  const x=(Math.sin(yaw)*forward-Math.cos(yaw)*strafe)*speed*dt,z=(Math.cos(yaw)*forward+Math.sin(yaw)*strafe)*speed*dt,position=state.player.position;
  const bounds=FIELD_MOVEMENT_BOUNDS;
  position[0]=clamp(position[0]+x,bounds.minX,bounds.maxX); position[2]=clamp(position[2]+z,bounds.minZ,bounds.maxZ);
  const radius=Math.hypot(position[0],position[2]); if (radius>bounds.radius) { position[0]*=bounds.radius/radius;position[2]*=bounds.radius/radius; }
}
function updateBall(state) {
  const progress=Math.min(1,state.elapsed/state.ballTravelDuration);
  state.ball=mix([0,.15,0],state.targetZone,progress);
  if (state.variables.contact === 'fly') {
    state.ball[1]=progress<1?.15*(1-progress)+Math.sin(progress*Math.PI)*6:.12;
    ruleOnBall(state);
    if(state.inningMode&&progress>=.08&&progress<1)declareInfieldFly(state);
    if (!state.ballLanded&&progress>=1) {
      state.ballLanded=true;
      if(ruleOnBall(state,{settled:true}))return;
      if (state.inningMode) {
        if(!state.infieldFly)for (const runner of state.runners) if (!runner.isBatter&&runner.startAt===null&&runner.forced) advanceInningRunner(runner,state.ballTravelDuration);
        coach(state,'dropped',state.infieldFly?'The infield fly dropped, but the batter is already out. The ball stays live and there are no force plays. Runners may hold or advance at their own risk.':'The fly landed before a catch. The batter is still a runner. Read the occupied bases: a runner is forced only when every base behind them is occupied.');
        return;
      }
      const lead=state.runners[0];
      if (lead.startAt === null) advanceLead(lead,state.ballTravelDuration);
      coach(state,'dropped','The fly landed before a catch. The batter is still a runner, so the force at second is back in play.');
    }
  } else {
    state.ball[1]=progress<1?.12+Math.abs(Math.sin(progress*Math.PI*5))*.55*(1-progress*.65):.12;
    ruleOnBall(state,{settled:progress>=1});
  }
}
function receipt(state) {
  if (state.inningMode) { receiveInningThrow(state); return; }
  const thrown=state.throw,covered=distance(state.fielders[thrown.receiver],basePosition(thrown.base))<=1;
  thrown.received=covered;
  if (!covered) {
    if (state.caughtFly) flyOnlyResult(state,'You caught the batter for an out, but the throw went to an uncovered base. Read the runner and make a controlled throw to a teammate.');
    else finish(state,{outcome:'safe',title:'No receiver at the bag',message:'The throw reached an uncovered base. A defender must be there to secure the ball.',base:thrown.base,runnerId:null});
    return;
  }
  let runner=null,outType='force',runnerArrivalAt=null;
  if (state.caughtFly) {
    const lead=state.runners[0];
    if (thrown.base===1 && finite(lead.retouchAt)) { runner=lead; outType='appeal'; runnerArrivalAt=lead.retouchAt; }
    else if (thrown.base===2 && lead.eligibleAdvance && !lead.returnRequired && lead.to===2) { runner=lead;outType='tag';runnerArrivalAt=lead.arrivalAt; }
    else if (thrown.base===2 && state.variables.tagUp && lead.returnRequired && finite(lead.retouchAt)) {
      // A covered second baseman may hold this throw while the stealer returns,
      // retouches first, then makes the configured legal tag-up advance.
      runner=lead;outType='tag';runnerArrivalAt=lead.retouchAt+.2+lead.runDuration;
    }
  } else { runner=state.runners.find(item=>item.to===thrown.base&&!item.out);runnerArrivalAt=runner?.arrivalAt??null; }
  thrown.runnerId=runner?.id||null;thrown.outType=outType;thrown.runnerArrivalAt=runnerArrivalAt;
  thrown.out=Boolean(runner&&finite(runnerArrivalAt)&&(outType==='appeal'?thrown.arrivalAt<runnerArrivalAt-1e-8:thrown.arrivalAt<=runnerArrivalAt));
  if (thrown.out) {
    runner.pendingOut=outType;
    coach(state,outType==='appeal'?'appeal-ready':outType==='tag'?'tag-ready':'ball-beats-runner',outType==='appeal'?'The ball beat the runner back to first. The receiver is holding the base for the appeal.':outType==='tag'?'The ball is at second. The receiver must tag the runner after the legal tag-up.':'The ball beat the runner. The receiver keeps a foot on the bag. Watch the runner finish the play.');
  }
}
function completeReceipt(state) {
  if (state.inningMode) { completeInningThrow(state); return; }
  const thrown=state.throw,runner=state.runners.find(item=>item.id===thrown.runnerId);
  if (thrown.out&&runner&&state.elapsed+1e-8<thrown.runnerArrivalAt) return;
  if (thrown.outType==='tag'&&runner&&(!runner.taggedUp||runner.returnRequired)) thrown.out=false;
  if (thrown.out&&runner) {
    runner.out=true;runner.arrived=true;runner.pendingOut=false;runner.position=[...basePosition(thrown.base)];state.outs++;
    const appeal=thrown.outType==='appeal',tag=thrown.outType==='tag',lead=thrown.base===2;
    finish(state,{outcome:'out',outType:thrown.outType,title:appeal?'Doubled off at first!':tag?'Tagged out at second!':lead?'Force out at second!':'Out at first!',message:appeal?'You caught the batter, then got the ball to first before the runner retouched. The appeal completes a double play.':tag?'The runner tagged up legally, so there was no force. Your teammate secured the throw and tagged the runner at second for the double play.':lead?`You got the lead runner! The ${getPosition(thrown.receiver).name} covered the bag, so your throw beat the runner to second.`:'You got the batter at first. Good out. Next time, look to second to retire the lead runner.',base:thrown.base,runnerId:runner.id,arrivalAt:thrown.arrivalAt,runnerArrivalAt:thrown.runnerArrivalAt});
  } else if (state.caughtFly) {
    const lead=state.runners[0];
    const finishAt=lead.returning?lead.retouchAt:lead.eligibleAdvance?lead.arrivalAt:lead.retouchedAt;
    // Finish the runner's visible return/advance, even when this throw made no extra out.
    if (finite(finishAt)&&state.elapsed+1e-8<finishAt) return;
    flyOnlyResult(state,runner?'You caught the batter for an out, but the runner got to the bag before this throw. After a caught fly, read the retouch and make a tag play or an appeal.':'You caught the batter for an out. There was no force at the bag you chose. Read whether the runner tagged or must return before choosing the next throw.');
  }
  else finish(state,{outcome:'safe',title:runner?'Safe at the bag':'The runner advances',message:runner?'The runner reached the base before the ball. Get into fielding position sooner and make a quicker throw.':'The runner advanced while you threw away from the force play. With a runner on first, second base is the lead force.',base:thrown.base,runnerId:runner?.id||null,arrivalAt:thrown.arrivalAt,runnerArrivalAt:runner?.arrivalAt??null});
}
function tick(state,dt,input) {
  movement(state,dt,input);
  if (state.phase==='ready'||state.phase==='result') return;
  state.elapsed+=dt; updateRunners(state);
  for (const [id,target] of Object.entries(state.coverTargets||COVERS)) {
    if(id===state.position||!state.fielders[id])continue;
    const span=distance(state.fielders[id],target);
    if (span>.001) state.fielders[id]=mix(state.fielders[id],target,Math.min(1,dt*4.8/span));
  }
  if (state.phase==='live') {
    updateBall(state);if(state.phase==='result')return;updateFieldable(state);
    if (state.fieldable&&!['glove-ready','dropped'].includes(state.coaching.id)) coach(state,'glove-ready',state.variables.contact==='fly'&&!state.ballLanded?'Fly in reach. Catch it now!':'Ball in reach. Field it now!');
    if (state.elapsed>=18) {
      if(state.infieldFly)infieldFlyResult(state);
      else finish(state,{outcome:'missed',title:state.inningMode?'Safe on the play':state.variables.contact==='fly'?'Try the fly ball again':'Try the ground ball again',message:state.inningMode?'The runners advance safely. Read the new situation before the next play.':'The runners reached safely. Move into the ball, field it, and make your throw sooner.',base:null,runnerId:null});
    }
  } else if (state.phase==='possession') {
    state.ball=[state.player.position[0],1.05,state.player.position[2]];
    if(state.tagging)completeDirectTag(state);
    else if (state.elapsed>=28) {
      if (state.caughtFly) flyOnlyResult(state,'You caught the batter for an out. The runner had time to retouch safely. Read the tag-up or appeal opportunity before holding the ball.');
      else if(state.infieldFly)infieldFlyResult(state);
      else finish(state,{outcome:'safe',title:'The runners are safe',message:state.inningMode?'The runners advance safely. Read the new situation before the next play.':'You fielded the ball, but held it too long. Try again and get the ball to a covered base.',base:null,runnerId:null});
    }
  } else if (state.phase==='throw') {
    const thrown=state.throw;thrown.elapsed+=dt;
    const progress=Math.min(1,thrown.elapsed/thrown.duration);
    state.ball=progress>=1?[...thrown.to]:mix(thrown.from,thrown.to,progress);
    if (progress<1) state.ball[1]+=Math.sin(progress*Math.PI)*Math.min(3,distance(thrown.from,thrown.to)*.08);
    if (!thrown.received&&!thrown.resolved&&progress>=1) receipt(state);
    if (state.phase==='throw'&&(thrown.received||thrown.resolved)) completeReceipt(state);
  }
}
export function stepDrill(state,dt,input={}) {
  if (!finite(dt)||dt<=0||!state?.player||state.phase==='result') return false;
  const safeInput=input&&typeof input==='object'?input:{};
  let remaining=Math.min(dt,.1);
  while (remaining>1e-8) { const step=Math.min(MAX_STEP,remaining);tick(state,step,safeInput);remaining-=step; }
  return true;
}
