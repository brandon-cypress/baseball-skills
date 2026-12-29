import { currentBatterIdentity } from './batter-identity.mjs';
// Review is a bounded visual recording, never a second copy of the live simulation.
export function createReplay(limit = 420) {
  let frames = []; let last = -1;
  const copy = value => JSON.parse(JSON.stringify(value));
  return {
    clear() { frames = []; last = -1; },
    capture(game, force = false) {
      if (!game.play) return;
      const time = game.play.time;
      if (!force && time - last < .08) return;
      last = time;
      // Carry the pitcher's identity and seam orientation, never live controls.
      const p = game.pitch;
      const spinPitch = p?.released ? {
        pitcherId:p.pitcherId, type:p.type, hand:p.hand, curve:p.curve, target:p.target, aim:p.aim, released:true,
        flightElapsed:p.flightElapsed, swung:p.swung, releaseQuaternion:p.releaseQuaternion,
      } : undefined;
      frames.push(copy({ half: game.half, club: game.club, pitcherIds: game.pitcherIds, batterIdentity:currentBatterIdentity(game), phase: game.phase, camera: 'field', elapsed: game.elapsed, swingTime: game.swingTime, fielders: game.fielders, ball: game.ball, runners: game.runners, play: { time, spinPitch, throwTime: game.play.throwTime, steal: game.play.steal, turn: game.play.turn, ground: game.play.ground, groundAt: game.play.groundAt, active: game.play.active, possession: game.play.possession, caught: game.play.caught, landing: game.play.landing, dive: game.play.dive, defense: game.play.defense, retired: game.play.retired, thrown: game.play.thrown, outfieldChoice: game.play.outfieldChoice } }));
      if (frames.length > limit) frames.shift();
    },
    get length() { return frames.length; },
    frame(index) { return frames[Math.max(0, Math.min(frames.length - 1, index))] || null; },
  };
}
