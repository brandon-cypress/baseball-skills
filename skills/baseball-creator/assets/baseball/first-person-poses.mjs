// Camera equipment poses only. The recorded play clock owns the motion;
// fielding, possession, release and outs remain in the simulation.
const clamp=value=>Math.max(0,Math.min(1,value));
const smooth=value=>{const t=clamp(value);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const blend=(a,b,t)=>a.map((value,index)=>mix(value,b[index],t));
const positive=value=>Number.isFinite(value)?Math.max(0,value):0;
// Camera looks down -Z. Present the pocket to the ball, with the fingertips
// down on a grounder and up on a high catch. Turn it back in for the exchange.
const OPEN=[-.18,.24,.08],GROUND=[-3,.02,-.38],AIR=[.76,2.88,-.05];

/** presentationCatchElapsed is time AFTER catch contact, including its terminal
 * follow-through. All translations are offsets from responsive equipment rest. */
export function firstPersonFieldPose(state={}, {rest={},presentationCatchElapsed,catchDuration=1.2,catchContact=.4}={}) {
  const spacing=Math.abs((rest.rightHandX??.30)-(rest.gloveX??-.40));
  // Portrait framing already raises the resting glove. Preserve the full
  // receiving arc without lifting the sleeve end into the camera's view.
  const portrait=clamp(((rest.gloveY??-.35)+.35)/.15);
  const groundLift=mix(.13,.065,portrait),airLift=mix(.27,.11,portrait),gatherLift=mix(.22,.10,portrait);
  const pose={gloveRotation:[...OPEN],gloveLift:0,rightHandLift:0,rightHandReach:0,gloveInward:0,rightHandInward:0,throwGrip:0,ballInHand:0,waitingAlignment:1};
  const now=positive(state.elapsed),fieldAt=state.fieldedAt??state.caughtAt;
  const air=state.fieldedAs==='air'||state.fieldedAs==='fly'||state.caughtFly===true;
  const held=state.phase==='possession'||state.phase==='result'&&!state.throw&&Number.isFinite(fieldAt);
  let proximity=0;
  const player=state.player?.position,ball=state.ball;
  // Finish turning before the engine allows a catch at 2.6 units away.
  if(Array.isArray(player)&&Array.isArray(ball)&&[player[0],player[2],ball[0],ball[2]].every(Number.isFinite))proximity=smooth((7-Math.hypot(ball[0]-player[0],ball[2]-player[2]))/(7-2.6));
  function cover(amount){
    const height=Math.max(.20,(rest.gloveY??-.35)-(rest.rightHandY??-.44)+gatherLift);
    // The hand and glove keep their physical sizes as the viewport narrows.
    // Leave room for both palms and let the ball sockets meet between them.
    pose.gloveInward=spacing*.10*amount;
    pose.rightHandInward=-Math.max(0,spacing*.90-.10)*amount;
    pose.rightHandLift=height*amount;pose.rightHandReach=.05*amount;
  }
  if(state.phase==='live'){
    pose.waitingAlignment=1-proximity;
    const fly=state.variables?.contact==='fly'&&!state.ballLanded;
    pose.gloveRotation=blend(OPEN,fly?AIR:GROUND,proximity);
    pose.gloveLift=fly?mix(airLift*.63,airLift,proximity):groundLift*proximity;
    cover(.60*proximity);
  }else if(held){
    pose.waitingAlignment=0;
    const age=Number.isFinite(presentationCatchElapsed)?positive(presentationCatchElapsed):Math.max(0,now-positive(fieldAt));
    const gather=smooth(age/(air?.43:.36));
    pose.gloveRotation=blend(air?AIR:GROUND,OPEN,gather);
    // Hands give with the ball, come together, then relax after the gather.
    const duration=air?Math.max(.43,catchDuration-catchContact):.78;
    const settle=smooth((age-.28)/Math.max(.3,duration-.28));
    pose.gloveLift=mix(mix(air?airLift:groundLift,gatherLift,gather),.07,settle);
    cover(mix(.60,1,gather)*(1-settle));
    // The palm meets the glove before the ball settles between the fingers.
    // Derive both the handoff and grip from the recorded contact time.
    const transferAt=air?.38:.28;
    pose.throwGrip=smooth((age-transferAt+.08)/.28);
    pose.ballInHand=smooth((age-transferAt)/.22);
    // After the transfer, show the ball beside the open glove instead of
    // dropping the throwing hand below the bottom edge of the screen.
    pose.rightHandLift=mix(pose.rightHandLift,mix(.24,.18,portrait),pose.ballInHand*settle);
  }else if(state.phase==='throw'){
    const age=positive(state.throw?.elapsed),release=Math.max(0,1-age/.5);
    pose.waitingAlignment=smooth((age-.35)/.65);
    pose.gloveRotation=blend([-.35,.34,.12],OPEN,smooth((age-.25)/.65));
    pose.gloveLift=.09;
    pose.rightHandLift=.25*release;pose.rightHandReach=.20*release;
    pose.throwGrip=1-smooth((age-.03)/.14);
  }
  return pose;
}
