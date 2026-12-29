// A long return with room to gather gets a low replacement step. These are
// presentation thresholds, not a delay or a requirement to get an out.
export function longOutfieldThrow(position, from, to) {
  return ['LF','CF','RF'].includes(position) && Array.isArray(from) && Array.isArray(to)
    && Math.hypot(from[0]-to[0], from[2]-to[2]) >= 18;
}

export function hasCrowHop(state) {
  const { position, fieldedAt, fieldedAs } = state;
  const thrown = state.throw ?? state.upcomingThrow;
  if (!Number.isFinite(fieldedAt) || !thrown || thrown.byPlayer === false) return false;
  const gap = thrown.arrivalAt - thrown.duration - fieldedAt;
  return gap >= (fieldedAs === 'air' || fieldedAs === 'fly' ? .65 : .75) - 1e-8
    && longOutfieldThrow(position, thrown.from, thrown.to);
}

// Presentation reads canonical drill times. It never advances play or decides an out.
export function playerAction(state, id, timings = {}) {
  const now = state.elapsed || 0, attempt = state.presentationId || 'drill';
  const fieldContact = timings.fieldContact ?? 22/30, throwRelease = timings.throwRelease ?? 21/30;
  const catchContact = timings.catchContact ?? 12/30;
  const event = (action, key, elapsed) => ({ action, key: `${attempt}:${id}:${key}`, elapsed:Math.max(0,elapsed) });
  if (id === (state.position || 'SS')) {
    const fieldAt = state.fieldedAt ?? state.upcomingFieldAt;
    const fieldedAs = state.fieldedAs ?? state.upcomingFieldedAs;
    const airCatch = fieldedAs === 'air' || fieldedAs === 'fly' || state.caughtFly === true;
    const pickupContact = airCatch ? catchContact : fieldContact;
    const pickupDuration = airCatch ? timings.catchDuration ?? 1.2 : timings.fieldDuration ?? 1.5;
    const throwAt = state.throw ? state.throw.arrivalAt - state.throw.duration : state.upcomingThrowAt;
    // The authored ground scoop secures at frame25 and transfers to the chest
    // at frame31 (.30s after contact). Protect that gather when the recorded
    // gap allows; a quick throw must still release at the actual flight start.
    const gather=Math.max(0,Math.min(pickupDuration-pickupContact,airCatch ? .20 : .30));
    const throwStarts = Number.isFinite(fieldAt)
      ? throwAt - fieldAt <= gather ? throwAt : Math.max(throwAt - throwRelease, fieldAt + gather)
      : throwAt - throwRelease;
    if (Number.isFinite(throwAt) && now >= throwStarts && now <= throwAt + (timings.throwDuration ?? 40/30) - throwRelease) {
      const motion = event('throw', `throw-${throwAt}`, now - throwAt + throwRelease);
      if (hasCrowHop(state)) {
        motion.crowHop = true;
        // Compress only the preparation into the available space. The first
        // frame of flight and the follow-through stay on the recorded clock.
        if (now < throwAt) motion.elapsed = throwRelease * (now - throwStarts) / (throwAt - throwStarts);
      }
      return motion;
    }
    if (Number.isFinite(fieldAt) && now >= fieldAt - pickupContact && now <= fieldAt + pickupDuration - pickupContact) {
      return event(airCatch ? 'catch' : 'field', `${airCatch ? 'air-catch' : 'field'}-${fieldAt}`, now - fieldAt + pickupContact);
    }
  }
  const thrown = state.throw;
  if (thrown?.receiver === id && now >= thrown.arrivalAt - catchContact && now <= thrown.arrivalAt + (timings.catchDuration ?? 1.2) - catchContact) {
    return event('catch', `catch-${thrown.arrivalAt}`, now - thrown.arrivalAt + catchContact);
  }
  return { action:'idle', key:`${attempt}:${id}:locomotion` };
}
