// Absolute actor-local samples. No renderer, animation mixer or frame history required.
const timings = {
  idle: [2], stance: [1], run: [24 / 30], wave: [1],
  swing: [.4, 'contact', .5],
  bunt: [30 / 30, 'contact', 21 / 30],
  leadOff: [1.05], secondaryLead: [.55],
  infieldThrow: [30 / 30, 'release', 15 / 30],
  crowHop: [42 / 30, 'release', 26 / 42],
  field: [45 / 30, 'secure', 22 / 45],
  catch: [36 / 30, 'secure', 12 / 36],
  throw: [40 / 30, 'release', 21 / 40]
}

export function motionTiming(action, { bases = [], delivery } = {}) {
  if (action === 'pitch') {
    if (delivery !== undefined && !['stretch','windup'].includes(delivery)) throw new RangeError('Choose stretch or windup')
    const before = (delivery ? delivery === 'stretch' : bases.some(Boolean)) ? .95 : 1.65
    return { duration: before + .56, event: 'release', at: before / (before + .56) }
  }
  if (!Object.hasOwn(timings, action)) throw new RangeError('Unknown baseball action')
  const [duration, event = null, at = null] = timings[action]
  return { duration, event, at }
}

const { min, max, sin, cos, PI, sqrt, hypot } = Math
const rad = PI / 180
const clamp = x => min(1, max(0, x))
function smooth(x, start, end) {
  const t = clamp((x - start) / (end - start))
  return t * t * (3 - 2 * t)
}
const add = (a, b, s = 1) => a.map((x, i) => x + s * b[i])
const sub = (a, b) => add(a, b, -1)
const mix = (a, b, t) => add(a, sub(b, a), t)
const unit = v => v.map(x => x / (hypot(...v) || 1))
const step = (a, dir, length) => add(a, unit(dir), length)
const yaw = ([x,y,z], r) => [x*cos(r)+z*sin(r), y, z*cos(r)-x*sin(r)]
const polar = angle => [0, -cos(angle), sin(angle)]

// Smoothly follow authored samples. First column is time in seconds or frames.
function track(keys, t) {
  const i = keys.findIndex(([key]) => key >= t)
  if (i <= 0) return keys[i === 0 ? 0 : keys.length - 1].slice(1)
  const a = keys[i - 1], b = keys[i]
  const u = (t - a[0]) / (b[0] - a[0])
  const prev = keys[i - 2] ?? a, next = keys[i + 1] ?? b
  return a.slice(1).map((x, j) => {
    const k = j + 1
    const m = .9 * (b[k] - prev[k]) * (b[0] - a[0]) / (b[0] - prev[0])
    const n = .9 * (next[k] - x) * (b[0] - a[0]) / (next[0] - a[0])
    return x + (b[k] - x) * u*u*(3-2*u) + u*(1-u)*(m*(1-u)-n*u)
  })
}

// Two-bone IK. Clamp the endpoint as well as the cosine to avoid stretching.
function bend(root, target, pole, a, b) {
  const v = sub(target, root)
  const d = min(a + b - .001, max(Math.abs(a - b) + .001, hypot(...v)))
  const axis = hypot(...v) ? unit(v) : [0,-1,0]
  const along = (a*a - b*b + d*d) / (2*d)
  const project = p => add(p, axis, -p.reduce((s,x,i) => s + x * axis[i], 0))
  let normal = project(pole)
  if (hypot(...normal) < 1e-6) normal = project(Math.abs(axis[0]) < .9 ? [1,0,0] : [0,0,1])
  return [step(add(root, axis, along), normal, sqrt(max(0, a*a - along*along))), add(root, axis, d)]
}

const gripPath = [
  [0,-.12,1.115,.246], [1,-.156,1.126,.238], [2,-.11,1.082,.267],
  [3,.002,.956,.342], [4,.145,.87,.345], [5,.262,.916,.254],
  [6,.332,1.042,.132], [7,.318,1.144,-.042], [8,.255,1.185,-.124]
]
const barrelPath = [
  [0,-.42,.82,-.42], [1,-.5,.73,-.44], [2,-.76,.52,-.31],
  [3,-.83,.15,.42], [4,0,-.28,1], [5,.82,-.04,.43],
  [6,.63,.54,-.67], [7,-.23,.51,-.82], [8,-.86,.15,-.47]
]

// Pitch keys use time relative to release. The elbow leads the hand.
const armPath = [
  [-.48,-.3,-.68,-.47,-.91,-.22,.17], [-.32,-.21,-.52,-.85,-.32,-.78,-.63],
  [-.18,-.27,-.02,-.96,-.57,.74,-.36], [-.097,-.83,.16,-.33,-.14,.63,-.82],
  [-.048,-.88,.32,.39,-.12,.98,.19], [0,-.5,.45,.73,-.24,.43,.88],
  [.067,-.15,-.31,.93,.5,-.44,.75], [.16,.33,-.88,.32,.91,-.39,.18],
  [.32,.23,-.96,-.13,.82,-.45,.36], [.56,-.31,-.9,.22,.06,-.75,.65]
]
const glovePath = [
  [-.48,-.49,-.55,.6,-.68,.55,.5], [-.29,-.28,-.09,.96,.35,.38,.84],
  [-.17,.19,.08,.98,.49,.42,.77], [-.06,.7,-.67,.24,-.43,.41,.72],
  [.065,.68,-.73,-.2,-.42,.14,.86], [.25,.54,-.79,-.29,-.48,-.2,.84],
  [.56,.4,-.87,-.05,-.21,-.52,.82]
]
const drivePath = [
  [-.49,-.075,.704,.115],[-.32,-.062,.635,.247],[-.17,-.04,.566,.42],
  [0,-.012,.581,.568],[.13,.01,.62,.691],[.34,.017,.667,.778],[.56,.005,.654,.796]
]
const stridePath = [[-.49,-.16,.39,.315],[-.34,-.084,.275,.571],[-.23,.007,.164,.804],[-.16,.04,.104,.884]]
const dragPath = [
  [-.205,-.105,.104,0],[-.155,-.111,.116,.041],[-.095,-.121,.168,.109],
  [0,-.134,.225,.196],[.14,-.152,.435,.314],[.28,-.229,.394,.595],[.46,-.282,.104,.8]
]
const throwPath = [
  [8,-.15,.07,-.02,.06,.17,-.03], [15,-.13,.14,-.04,.05,.18,-.02],
  [21,-.02,.16,.14,.04,.015,.18], [29,.04,-.10,.16,.13,-.08,.13]
]
// A shorter hand break and a lower arm slot for a routine infield throw.
const infieldPath = [
  [8,-.18,-.12,.04,.105,.06,.19], [12,-.18,.01,-.06,.035,.18,.06],
  [16,-.15,.065,.025,.01,.14,-.115], [18,-.135,.06,.11,.02,.11,-.085],
  [21,-.07,.045,.18,.043,.01,.18], [25,.06,-.09,.16,.10,-.06,.145],
  [29,.065,-.14,.12,.14,-.11,.08]
]
const gait = [[0,-25,26],[1,-9,30],[2,18,43],[3,25,91],[4,-4,103],[5,-34,68],[6,-38,31],[7,-31,21],[8,-25,26]]
const sweep = t => 1 - 2*smooth(t,.22,.46) + 2*smooth(t,.46,.72) - .9*smooth(t,.75,.94)

// Forward displacement is local to this block. Both throws begin with possession.
// Use the throwing-side step to build momentum, then plant the stride foot
// before release. Keep the stride foot fixed through the follow-through.
function throwingSteps(u, at, long) {
  const p = u / at, after = smooth(u, at, 1)
  const replace = smooth(p, 0, long ? .39 : .26)
  const stride = smooth(p, long ? .29 : .26, .76)
  const drag = smooth(u, at*.84, 1)
  const gather = smooth(p, 0, .48)
  const distance = long ? .32 : .095, length = long ? .56 : .375
  const rear = -.14 + (distance+.14)*replace + (length+.10)*drag
  const front = .14 + (distance+length-.14)*stride
  const center = distance*(.72*replace+.28*gather) + length*(.60*smooth(p,.31,1)+.34*after)
  const height = .637 + (long ? .058 : .012)*sin(PI*replace) - .035*sin(PI*stride) - .023*sin(PI*after)
  return {
    root:[0,height,center],
    front:[.109,.104+(long ? .146 : .057)*sin(PI*stride),front],
    rear:[-.109,.104+(long ? .147 : .049)*sin(PI*replace)+.132*sin(PI*drag),rear],
    coil:gather, hips:smooth(p,.48,.96), turn:smooth(p,.65,1.12),
    recover:smooth(p,1.14,1/at), arm:8+13*(p-.46)/.54,
    open:smooth(p,.28,.56)*(1-smooth(p,1.15,1/at))
  }
}

// Move sideways without crossing. A secondary lead is one additional shuffle.
function leadSteps(u, secondary) {
  const cycles = secondary ? 1 : 2
  const count = Math.min(cycles-1, Math.floor(u*cycles))
  const f = u*cycles-count, out = smooth(f,0,.48), follow = smooth(f,.48,.94)
  const span = secondary ? .31 : .255
  return {
    root:[-span*(count+(out+follow)/2), .597+.025*sin(f*2*PI)**2, 0],
    right:[-.169-span*(count+out),.104+.056*sin(PI*out),0],
    left:[.169-span*(count+follow),.104+.056*sin(PI*follow),0]
  }
}

export function samplePose(action, progress, options = {}) {
  const { hand = 'right', bases = [], aimHeight = 1.5 } = options
  if (!['right','left'].includes(hand) || !Number.isFinite(progress) || !Number.isFinite(aimHeight))
    throw new TypeError('Expected left or right hand and finite progress and aimHeight')
  const { duration, at } = motionTiming(action, options)
  const u = clamp(progress), frame = u*duration*30, phase = 2*PI*u
  const bunting = action === 'bunt'
  const batting = action === 'swing' || action === 'stance' || bunting
  const throwing = action === 'crowHop' || action === 'infieldThrow'
    ? throwingSteps(u,at,action === 'crowHop') : null
  const leading = action === 'leadOff' || action === 'secondaryLead'
    ? leadSteps(u, action === 'secondaryLead') : null
  const direction = options.direction ?? 'right'
  if (leading && !['right','left'].includes(direction)) throw new RangeError('Choose left or right for lead direction')
  const swing = action === 'swing' ? u : 0
  const shift = smooth(swing,.19,.53), turn = smooth(swing,.22,.78)
  const stride = sin(PI*smooth(swing,0,.38)), finish = smooth(swing,.5,1)
  const t = (u-at)*duration, stretch = options.delivery ? options.delivery === 'stretch' : bases.some(Boolean)
  const pivot = stretch ? 1 : smooth(t,-1.31,-.92)
  const overhead = stretch ? 0 : smooth(t,-1.62,-1.18)*(1-smooth(t,-1.06,-.7))
  const lift = stretch ? smooth(t,-.7,-.49) : smooth(t,-1.09,-.735)
  const recover = smooth(t,.176,.56)
  const wave = action === 'wave' ? smooth(u,0,.225)*(1-smooth(u,.758,1)) : 0
  const watch = at ? smooth(u,0,at)-smooth(u,at,1) : 0
  const crouch = action === 'field' ? clamp(track([[0,0],[7,.35],[15,.93],[20,1],[22,1],[25,.94],[31,.35],[37,.05],[45,0]], frame)[0]) : 0
  const run = sin(phase-PI/4)
  let root = [0,.69,0], lean = 14*rad, yawHip = 0, yawChest = 0, gaze = 0, lookDown = .075*crouch
  let bat = null
  if (batting) {
    const reach = (min(2.05,max(.95,aimHeight))-1.5)*smooth(swing,.23,.48)*(1-smooth(swing,.53,.8))
    root = [.039*shift-.028*stride,.674+.02*finish-.014*stride+.054*min(reach,0),-.01]
    lean = .147-.08*finish-.08*min(reach,0)
    yawHip = .85*turn
    yawChest = 1.47*turn-.09*stride
    const trackBall = smooth(swing,.07,.49)-smooth(swing,.58,.95)
    gaze = 1.26-.32*trackBall+.14*finish
    lookDown = .09+.24*trackBall-.04*finish
    const grip = track(gripPath,swing*8), axis = unit(track(barrelPath,swing*8))
    grip[1] += reach*.16
    axis[1] += reach*(reach > 0 ? .78 : 1.12)
    bat = { knob:step(grip,axis,-.124), barrel:step(grip,axis,.682), contact:step(grip,axis,.42),
      bottom:step(grip,axis,-.04), top:step(grip,axis,.04) }
    if (bunting) {
      const square = smooth(u,.04,.49), settle = smooth(u,.29,.65)
      const low = clamp((1.5-aimHeight)/.55)*settle
      const high = clamp((aimHeight-1.5)/.55)*settle
      root[1] -= .043*square+.115*low
      yawHip = .76*square
      yawChest = 1.09*square
      gaze = 1.26-.11*settle
      lookDown = .09+.20*settle+.06*low
      const lower = mix(bat.bottom,[.281,1.04-.13*low+.08*high,.136],square)
      const line = unit(mix(axis,[-.085,.13,1],square))
      bat = {bottom:lower, top:step(lower,line,.08+.237*square),
        contact:step(lower,line,.46), knob:step(lower,line,-.084), barrel:step(lower,line,.722)}
    }
  } else if (action === 'pitch') {
    const rock = stretch ? 0 : smooth(t,-1.59,-1.28)
    const start = stretch ? [-.064,.696,.107] : [.026*rock-.114*pivot,.718-.026*rock+.036*pivot,-.095*rock+.16*pivot]
    root = mix(start,track(drivePath,t),lift)
    yawHip = -1.38*pivot+1.53*smooth(t,-.405,-.025)+.26*smooth(t,-.06,.174)-.39*recover
    yawChest = -1.24*pivot-.22*lift+2.18*smooth(t,-.22,.087)-.61*recover
    lean = .065-.105*overhead+.79*smooth(t,-.173,.146)-.64*recover
    gaze = .13*yawChest
  } else if (throwing) {
    root = throwing.root
    yawHip = -.91*throwing.coil + 1.25*throwing.hips - .30*throwing.recover
    yawChest = -1.12*throwing.coil + 1.91*throwing.turn - .72*throwing.recover
    lean = .20-.12*throwing.coil+.39*throwing.turn-.26*throwing.recover
    gaze = yawChest*.08
  } else if (leading) {
    root = leading.root
    lean = .30
  } else if (action === 'throw') {
    const [y,hip,chest,bend] = track([[0,.69,0,0,14],[8,.71,-9,-31,6],[15,.70,5,-19,11],
      [21,.69,20,38,22],[29,.66,23,44,42],[35,.68,5,12,19],[40,.69,0,0,14]],frame)
    root[1] = y
    yawHip = hip*rad
    yawChest = chest*rad
    lean = bend*rad
    lookDown = .035*watch
  } else if (action === 'run') {
    root = [.009*cos(phase),.762+.018*sin(2*phase)**2+.016*max(0,cos(2*phase-.75*PI))**2,0]
    lean = (13.4-cos(2*phase))*rad
    yawHip = 3*sin(phase)*rad
    yawChest = -8*run*rad
    gaze = yawChest+6.8*run*rad
  } else if (action === 'catch') {
    root[1] = track([[0,.69],[6,.70],[12,.70],[15,.67],[20,.68],[29,.69],[36,.69]],frame)[0]
    lookDown = -.115*watch
  } else {
    root[1] -= .42*crouch
    lean += (24*crouch-4*wave+(action === 'idle' ? sin(phase)*1.3 : 0))*rad
    yawChest = 4*wave*rad
    gaze = (-6*wave+13*smooth(u,.64,.83)*(1-smooth(u,.83,1))*(action === 'wave'))*rad
  }

  // Rotate the head independently while keeping neck and shoulder anchors on the chest.
  const torso = yaw([0,cos(lean),sin(lean)],yawChest)
  const chest = add(root,torso,.37), neck = add(chest,torso,.078)
  const head = step(neck,yaw([0,cos(lookDown),sin(lookDown)],gaze),.115)
  const joints = { root, chest, neck, head, nose:step(head,yaw([0,-sin(lookDown),cos(lookDown)],gaze),.093) }
  for (const s of [1,-1]) {
    const lead = s === 1, suffix = lead ? 'L' : 'R'
    const hip = add(root,yaw([.096*s,0,0],yawHip))
    let ankle = [s*(.205+.02*crouch),.104,.02*s], kneePole = [s*.22,0,1]
    let rise = 0, roll = 0
    let target = lead ? [.105,.74,.22] : [-.085,.735,.19]
    let pole = [s,-.55,-.35], directions, weight = 1
    if (batting) {
      ankle = [s*(.225+(lead ? .032*shift : 0)),.107+(lead ? .059*stride : .041*turn),s*.017]
      kneePole = [s*.24+turn*.73,.05,1]
      roll = lead ? .36*(1-shift) : .07+.41*turn
      rise = lead ? .045+.12*finish : .08+.14*finish
      target = lead ? bat.bottom : bat.top
      pole = [s*(lead ? .81 : 1),lead ? -.85 : -.4-.48*shift,-.22-turn*s*.8]
    } else if (action === 'pitch') {
      const high = stretch ? 0 : smooth(t,-1.08,-.74)*(1-smooth(t,-.74,-.49))
      const rocker = stretch ? 0 : smooth(t,-1.59,-1.28)
      const set = stretch ? [-.021,.104,.304] : [.111,.104+.07*sin(PI*rocker),-.213*rocker]
      ankle = lead ? add(mix(set,track(stridePath,t),lift),[-.062,.261,-.086],high) : track(dragPath,t)
      kneePole = yaw([0,0,1],-1.3*pivot*(1-smooth(t,-.23,.15)))
      weight = smooth(t,-.493,-.302)
      const cock = weight*(1-smooth(t,-.16,-.035)), through = smooth(t,-.17,.04)*(1-recover)
      roll = lead ? .23*cock-.09*through : -.17*cock+.3*through
      rise = .5*overhead+(lead ? .11*cock : .19*cock+.16*through)
      target = add(chest,yaw([lead ? .106 : -.05,(stretch ? .108 : -.025+.14*lift)+.596*overhead-(lead ? .043 : .073),
        .267-.057*overhead**3], yawChest))
      pole = yaw([s,-.82+overhead*.7,-.05],yawChest)
      directions = track(lead ? glovePath : armPath,t)
    } else if (throwing) {
      ankle = lead ? throwing.front : throwing.rear
      kneePole = yaw([s*.15,0,1],yawHip)
      target = add(chest,[s*.037,-.077,.258])
      if (lead) {
        const extend = smooth(u,at*.27,at*.59)
        const tuck = smooth(u,at*.64,at)
        target = mix(target,add(chest,[.105,-.03,.491]),extend)
        target = mix(target,add(chest,[.132,-.135,.085]),tuck)
      } else {
        directions = track(action === 'infieldThrow' ? infieldPath : throwPath,throwing.arm)
        weight = throwing.open
        rise = .19*throwing.open
      }
    } else if (leading) {
      ankle = lead ? leading.left : leading.right
      target = add(root,[s*.27,.052,.32])
    } else if (action === 'throw') {
      ankle[2] = track([[0,.02,-.02],[8,.09,-.08],[15,.22,-.11],[21,.28,-.12],[29,.30,-.15],[40,.02,-.02]],frame)[lead ? 0 : 1]
      if (lead) target = track([[0,...target],[4,.055,1.01,.25],[8,.085,1.10,.36],[15,.065,1.13,.41],[21,.015,1.01,.20],[29,.015,1.01,.20],[40,...target]],frame)
      else {
        directions = track(throwPath,frame)
        weight = smooth(frame,0,8)*(1-smooth(frame,29,40))
      }
    } else if (action === 'run') {
      const [thigh,shin] = track(gait, ((u+(lead ? 0 : .5))%1)*8)
      ankle = add(add(hip,polar(-thigh*rad),.34),polar(-(thigh+shin)*rad),.34)
      ankle[1] = max(.104,ankle[1])
      const arm = (7-s*27*sin(phase+9/24*2*PI)+s*8*run)*rad
      const forearm = arm+(74-s*8*sin(phase+8/24*2*PI))*rad
      directions = [...polar(arm),...polar(forearm)]
      rise = .018*cos(2*phase)
      roll = .043*s*run
    } else if (action === 'field') {
      target = mix(target,lead ? [.026,.242,.348] : [.012,.294,.322],crouch)
      pole = [s,-.35,-.28]
    } else if (action === 'catch') {
      target = mix(target,lead ? [.025,1.00,.41] : [.028,1.065,.355],watch)
    } else if (action === 'wave' && !lead) {
      rise = .31*wave
      const angle = sweep(u)*20*rad
      directions = [-.84,.16,.45-.16*sweep(u), -sin(angle),cos(angle),.26]
      weight = wave
    }
    const shoulder = add(chest,yaw([s*.184*cos(roll)*cos(rise),.184*sin(rise),.184*sin(roll)*cos(rise)],yawChest))
    const [knee,foot] = bend(hip,ankle,kneePole,.34,.34)
    const wristTarget = batting ? step(target,sub(shoulder,target),.064) : target
    let [elbow,wrist] = bend(shoulder,wristTarget,pole,.295,.265)
    if (directions) {
      const upper = mix(unit(sub(elbow,shoulder)),unit(directions.slice(0,3)),weight)
      const lower = mix(unit(sub(wrist,elbow)),unit(directions.slice(3)),weight)
      elbow = step(shoulder,upper,.295)
      wrist = step(elbow,lower,.265)
    }
    const palmDir = mix(mix(unit(sub(wrist,elbow)),[0,0,1],action === 'catch' ? watch : crouch),[-sin(sweep(u-.032)*32*rad),cos(sweep(u-.032)*32*rad),.1],lead ? 0 : wave)
    const palm = batting ? target : step(wrist,palmDir,.064)
    for (const [label,point] of Object.entries({hip,knee,ankle:foot,shoulder,elbow,wrist,palm})) joints[label+suffix] = point
  }

  // Mirror once in actor space and swap anatomical labels. Keep grip roles intact.
  if ((leading ? direction : hand) === 'left') {
    const mirror = ([x,y,z]) => [-x,y,z]
    for (const key of Object.keys(joints)) {
      if (key.endsWith('R')) continue
      if (key.endsWith('L')) {
        const other = key.slice(0,-1)+'R'
        const right = joints[other]
        joints[other] = mirror(joints[key])
        joints[key] = mirror(right)
      } else joints[key] = mirror(joints[key])
    }
    if (bat) for (const key in bat) bat[key] = mirror(bat[key])
  }
  return { joints, bat }
}
