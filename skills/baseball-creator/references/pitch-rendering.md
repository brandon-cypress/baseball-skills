# Pitch rotation and visual checks

Treat a pitch name as direction for the delivery, ball surface, flight and finish. Use the relevant detail in copy or a diagram. For a video, animation, interactive scene or generated clip, also inspect the finished frames. Keep production notes out of the piece unless requested.

Check [the worn glove](glove-wear.md) at the set, hand break and tuck. From the batter's view the back of the glove should screen the grip while the hands are together. Verify the throwing hand takes the same ball from the pocket.

## Choose the pitch before staging it

Use verified footage or tracking for a specific pitcher. For an original illustration with no other direction, use a right-handed pitcher, empty bases, a windup and a catcher receiving the ball. Follow [delivery mechanics](mechanics.md#pitching-from-the-windup-and-the-stretch) for runner or set situations. Keep one ball. Fix the throwing hand, release point, target, camera and speed before picking a screen direction.

The leading face points toward home. From **behind the catcher** looking at the mound, a right-hander's glove side is screen right, a left-hander's is screen left. A center-field view reverses that screen direction. Preserve physical topspin or backspin when switching hands. A hitter changing sides never changes the pitcher's spin. Describe the surface motion relative to home and the mound so a camera cut cannot reverse the instruction.

| Pitch requested | What the seams should do | What the center should do |
|---|---|---|
| [Fastball](https://www.mlb.com/glossary/pitch-types/four-seam-fastball), default four-seam | Backspin across the line of flight. The top rolls toward the pitcher and the leading face turns up. Show four seam passes per turn in a readable four-seam close-up. | A firm path that drops less than a gravity-only comparison. Avoid a sudden upward jump. Honor an explicitly requested sinker or cutter separately. |
| [Curveball](https://www.mlb.com/glossary/pitch-types/curveball), also “curve ball” | Forward roll with topspin. The top moves toward home and the leading face turns down. Tilt the axis for a glove-side component. A 12–6 curve uses a horizontal transverse axis and pure topspin in the simple example. | Show a smooth accumulating drop with glove-side bend for the tilted example. A 12–6 drops without the sideways sweep. Keep the break continuous even when the hitter recognizes it late. |
| [Slider](https://www.mlb.com/glossary/pitch-types/slider) | For a conventional gyro slider the seams spiral around an axis close to the direction of travel. Use some tilt for the example's lateral break. A sweeper needs more transverse spin. | A tighter, usually faster break than the example curve, with some glove-side movement. Pure gyro spin alone cannot explain a large sweeping break. |
| [Knuckleball](https://www.mlb.com/glossary/pitch-types/knuckleball) | Default to **zero rotation** after release. Lock a recognizable stitch in world orientation, including through any drift. Real knuckleballs can turn very slowly. Preserve a measured slow turn when reconstructing one. | Let the center wander subtly and unevenly while advancing. Avoid a repeated wave, random frame jitter or a spinning texture. A knuckle curve is a spinning breaking ball. |
| Change-up | Match the grip and source. The bundled example uses arm-side spin, a little backspin and slight variation in axis. | Sell the delivery with similar early arm action and later arrival. The example fades arm-side. |

For the relationship between turn direction and movement see [Alan Nathan’s pitch analysis](https://baseball.physics.illinois.edu/Garcia1.html) and [MLB on active spin](https://www.mlb.com/glossary/statcast/active-spin). Spin rate alone cannot identify a pitch or determine its path. Use the requested variant when known. For an unfamiliar pitch, establish its movement and spin from evidence or declare the illustrative choice. Never silently use a stock fastball.

## What a hitter can see

Start behind home plate. Show the pitch at game speed, then let the hitter look again. Ask, “When did you see it start to drop?” or “Which pitch got there sooner?” A hitter can make a good read without seeing a single stitch.

These are five example grips for a right-handed pitcher throwing down the middle. Use them for an illustration or comparison. Follow recorded grips and releases when recreating a real pitch.

| Pitch | At speed | What to show on replay |
|---|---|---|
| Four-seam fastball | A light pink blur, strongest near the sides. | Follow a seam up the front of the ball. Compare its arrival with the changeup. |
| Tilted curveball | The blur runs at an angle. The ball drops and bends to screen right. | Follow the seam rolling down the front. A still can look much like a fastball. |
| Changeup | Two soft bands slant down toward screen right. | Show how the slower pitch fades to screen left. A two-seamer can show similar bands. |
| Gyro slider | A small red spot can appear above and just right of center. | Trace the seam spiraling around the spot as the ball breaks toward screen right. |
| Knuckleball | The stitches stay distinct. One horseshoe seam can face the hitter. | Track the same stitch as the center drifts. In the zero-spin example it stays fixed relative to the ball. |

For the matching left-handed examples, reverse the lateral break, band slant and slider spot's horizontal offset. Keep the spot high and the direction of forward or backward roll intact. Recompute the view from the new throwing side. Changing only the batter's stance leaves the ball's physical rotation alone.

**Why a dot can disappear.** The spin axis meets the cover at two points called poles. A seam through the pole facing the hitter can look like a red dot as the surrounding stitches turn. Move the grip a little and the seam can trace a ring instead. A dot alone cannot identify a slider. See [Bahill, Baldwin and Nathan on grip and spin patterns](https://sabr.org/journal/article/nickel-and-dime-pitches/).

**Render the same pitch twice.** Keep the ball's outline, leather, size, path and timing intact. At game speed, blend the moving seam over the exposure using the chosen grip and spin axis. Avoid painting a dot on the screen. Keep resting and near-stationary stitches sharp. On replay, use the same release orientation and flight clock, slow playback to 1/20 speed for a close look and resolve individual stitches. Label any enlargement or slowdown.

For a game or recognition drill, withhold pitch names and hints until the hitter commits. Reveal one clue and offer another rep. For a reference chart or article, label the grip examples directly and explain what the still cannot show. Give a cue about timing or direction that works even when the reader cannot distinguish red from white.

## A one-sentence video request

“Make a video of a pitcher throwing a curveball” is enough. A working shot direction for an original clip follows.

> Open in three-quarter view with the right-handed pitcher on the rubber. Follow the lift, stride and planted left foot into release. The ball leaves the right fingertips as the throwing arm follows through. Match on release to a slow-motion side tracking view, home to screen right. The red seams turn over the top toward home and down the leading face. Keep the raised stitching fixed to the leather. Widen toward the plate to show the pitch bending down into the catcher's mitt. The pocket gives on impact.

Use a behind-home view if the lateral component matters. Keep time continuous or identify a replay. For a single uninterrupted shot, use a separate close-up for internal checking when needed. Avoid introducing a second ball, a second delivery, a game interface or an unrequested lesson. For other pitches replace **both** the rotation and flight cues. When handing off to a video generator, include the physical cues in its actual prompt and check the returned frames.

## Drive the ball with one clock

1. Parent the held ball to the throwing hand. At final finger separation, preserve its world position and seam orientation. Start free flight there. Bind the leather, seam and stitches to one rigid sphere. Never aim the ball down the tangent each frame. This adds accidental rotation, particularly on a knuckleball.
2. Evaluate travel and turn from the same absolute seconds since release. For a constant measured rate, turns equal RPM × flight seconds / 60. Retime position, rotation, body and sound together. Stop free flight on contact, deflection or possession. Carry the endpoint pose into the next action. Do not reset the seams at camera cuts, pauses or the catch.
3. For a readable insert aim for at least eight distinct motion samples per turn as a practical check. A 2,400 RPM example makes 40 turns per second, so plan 320 or more source samples per second for that insert. Play the samples slowly enough to see forward motion. Repeating undersampled frames cannot recover spin. Use natural blur in a full-speed wide view.

The [offline comparison and track exporter](tools.md#pitched-balls-and-camera-reference) work without a game. For a custom renderer call `pitchSpin({type:'curveball',hand:'right',released:true,flightElapsed:t,duration,releaseQuaternion})` in `assets/baseball/pitch-spin.mjs`. Supply a unit XYZW grip orientation or omit it for the example. Apply the returned `quaternion` as the full world rotation. With a +Y up, +Z toward home convention, backspin turns about −X, pure topspin about +X. Convert axes and quaternion order together for your renderer. The bundled rates are illustrative. Use the pitcher's measured data for factual analysis.

## Check the finished render

Run these checks on **each exported angle, cut, replay and delivery format**, including generative video. Review normally first, then step through consecutive frames around release, early flight, halfway, near the plate and the end of flight. Compare against the pitch row above.

- **Release.** Check the frame before, at and after separation. Verify glove side, grip continuity, one ball, no pop in size or orientation, and a plausible follow-through.
- **Seam motion.** Track a distinctive stitch across neighboring frames in a fixed or camera-compensated view. Confirm direction, axis and progression independently of the center. Compare a no-spin knuckleball against its release orientation across the whole flight. Check for skating textures, flickering seams, reverse spin from temporal aliasing and a frozen spinning pitch. A pair of matching endpoints can conceal full turns.
- **Hitter's view.** Check both throwing hands at the intended display size. On a phone, confirm the strike grid and target highlight stay clear of the ball. A subtle seam cue may only resolve near home. Use the replay for detail instead of enlarging the live ball. Check that any slider spot lines up with the seam near the visible pole in the replay.
- **Path and finish.** Trace the center separately. Check drop and glove side from the correct view, consistent scale and elapsed time, and one contact or catch. Confirm the seams stay in phase across edits. In a game also pause, scrub and replay the same moment. For a still check grip, visible seam geometry and any arrows. A single frame cannot prove spin.
- **Evidence.** Record the pitch, view, inspected time range and pass, failure or unresolved detail in working notes. Fix mismatches and recheck the actual export. If the seams are too small or blurred, inspect a larger crop or a matched high-speed pass. If the requested teaching point is hidden, provide a readable insert. A prompt, transform test or separate example does not prove what appeared in the delivered pixels. Tell the creator what remains unverified.
