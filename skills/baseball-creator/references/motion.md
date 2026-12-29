# Making a baseball play read clearly

For prose, a still, a storyboard or a game, start with the same three decisions. Who has the ball? Which hand throws or bats? What visible action changes possession? Mark those moments before adding detail. The timings below illustrate how one game stages the movements. Use measured timings when reconstructing real footage.

## Describe the movement

For a pitch, plan [the ball’s spin, flight and render checks](pitch-rendering.md) alongside the motion of the throwing hand.

For a defender or pitcher, set [glove fit and facing](glove-wear.md) before blocking. Wrist and palm points alone do not specify the roll of the hand. Use a palm normal and the thumb side to resolve it.

- **Pitch.** With the bases empty, show a rocker step, pivot over the rubber, lift of the glove-side knee and a stride toward home. With a runner on, the example starts from the stretch. Show the pitcher come set with hands together, then use a smaller lift. In both deliveries the hands separate, the glove reaches toward the target and the stride foot plants. Hips open ahead of shoulders. The elbow leads, the forearm comes through, and the ball leaves the fingers. Let the torso carry forward, the arm finish across the body and the back leg come through. The pitcher can also use the set position with the bases empty. Match the actual delivery when depicting a real play.
- **Hit.** Establish batting side independently of throwing hand. Facing the mound from behind home, a right-handed batter stands on the third-base side. A left-handed batter stands on the first-base side. The lead shoulder faces the pitcher. The lead hand is nearer the knob. Show a small load into the back leg, a short stride, the front foot settling and the hips turning before the barrel reaches the ball. Keep the head tracking the pitch through contact, then extend and finish around the lead shoulder. For a miss, let the ball continue past the bat.
- **Field.** Approach on balance, lower the hips, bend both knees and present the glove out in front. On a ground ball the fingers point down, with the other hand nearby. Let the ball reach the pocket before drawing both hands toward the belt. For a higher catch, move into line under the flight, show the glove rising to the ball, then soften the arms as the catch settles. A reaching catch may need just the glove hand.
- **Throw.** Show the transfer from pocket to throwing hand. Turn the glove shoulder toward the target. Plant the throwing-side foot, step toward the target with the opposite foot, rotate and release. Keep the ball in exactly one place through the handoff. For a close play, track secure possession, contact with the base or runner, and the runner's arrival separately.
- **Run.** Start with a push off the back foot. Drive the opposite arm as each knee rises, keep the shoulders relaxed and let the elbows trail and recover. Carry momentum through first on a run-through. Round the bag on an attempt for extra bases. Keep the same player and uniform from contact to the base.
- **Wave.** Stop and plant both feet before the greeting. Raise the collarbone and elbow together, keep the upper arm visible, and sweep the forearm with a small delay at the wrist. In a one-second pause, lift by 0.225 s, turn inward by 0.46 s, return by 0.72 s and lower before moving on.

## Check continuity

For an article, replace a vague phrase like “a quick play” with a concrete sequence. “The shortstop gathers the grounder out front, brings both hands to the belt and steps toward first as the ball comes out of the glove.” For an animation, inspect the frame before, at and after each transfer. Shoulders stay anchored to the chest, elbows keep a natural bend, sleeves follow the upper arms and a glove encloses its fingers. Move the neck with the chest while letting the eyes track the ball. Do not slide a planted cleat across the ground.

## Optional pose sampler

Choose the move using [Mechanics and situations](mechanics.md). Use `assets/baseball/motion.mjs` to block movement or generate timed reference poses. It needs no models or renderer. Import from the skill root as shown below.

```js
import { motionTiming, samplePose } from './assets/baseball/motion.mjs'
const options = { hand: 'left', bases: [true, false, false] }
const { duration, event, at } = motionTiming('pitch', options)
const release = samplePose('pitch', at, options)
console.log(event, duration * at, release.joints.palmL)
```

Sample with elapsed seconds divided by duration. Progress clamps to 0–1. Loop idle and run by wrapping elapsed time. Trigger events once when crossing `at`, even when the frame clock skips that exact sample. A secure or contact cue locates the action in a clip. The play still decides whether the fielder reached the ball or the batter made contact.

| Action | Duration in seconds | Cue in seconds |
| --- | ---: | --- |
| pitch, bases empty | 2.21 | release 1.65 |
| pitch, any base occupied | 1.51 | release 0.95 |
| stance / swing | 1 held / 0.40 | swing contact 0.20 |
| bunt | 1 | contact 0.70 |
| field / catch | 1.50 / 1.20 | secure 22/30 / 12/30 |
| throw | 40/30 | release 21/30 |
| infieldThrow | 1 | release 0.50 |
| crowHop | 1.40 | release 26/30 |
| leadOff / secondaryLead | 1.05 / 0.55 | none |
| idle / run / wave | 2 / 0.80 / 1 | none |

Coordinates are actor-local [x, y, z] in meters. Y points up, +Z faces the target in a throw and +X points to the actor's left before turning. In a right-handed stance +X points toward the mound and +Z toward the plate. Set world position and facing separately. `hand` defaults to `right` and means the hitting side for stance, swing and bunt, throwing side for throws. Left mirrors X and exchanges anatomical L/R labels. Apply this once. `bases` runs first to third. `aimHeight` is the chosen zone height on the game's 0.95–2.05 scale, centered at 1.5.

- For `pitch`, pass `delivery:'windup'` or `delivery:'stretch'` to override the base-dependent pose. Pass identical options to both functions. The choice affects the sampler. Set any live game delivery clock separately.
- `bunt` begins in the stance, separates the hands and holds the barrel steady through contact. Join the finish to the exit from the box. Animate the ball and bat release separately.
- `crowHop` and `infieldThrow` begin with the ball gathered. Align +Z with the receiving target. These clips include forward travel. Preserve that displacement once when matching world movement. Blend from the pickup to the gather rather than restarting the player at the original spot.
- For `leadOff` and `secondaryLead`, pass `direction:'right'` (default, −X) or `direction:'left'` (+X) relative to the runner facing the pitcher. This is independent of throwing hand. The first clip gives two short shuffles and the second gives one. Start each from the preceding planted position. Set the release cue and distance for the division and situation.
- For a double play, stage separate defenders. Sequence the pickup, feed, receiving foot and force, transfer, turn, return throw, then receipt at first. The inning engine supplies the route and decision. Align the sampled release, catch and plant cues to the timeline. Author the pivot, underhand feed or tag for the actual bag and approach angle. Do not concatenate two full throws for one actor or assume a pose decides the call.

Connect root → chest → neck → head → nose, root → hip → knee → ankle and chest → shoulder → elbow → wrist → palm. Paired keys end in L or R. Use these points as targets for your own rig. Match segment lengths with two-bone inverse kinematics and use the sampled elbow or knee as the bend guide. The sampler approximates a generic skeleton. Apply foot locking, finger poses and mesh-specific glove offsets on the destination rig. For batting, keep both palms on one rigid bat, with the lead hand at `bat.bottom`, the other at `bat.top`, the length from `bat.knob` to `bat.barrel` and the contact point at `bat.contact`. Other actions return a null bat.
