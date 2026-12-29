// Anonymous pitching slots. Batting stance and throwing arm are independent.
// Substitute a fixed authorized roster here before creating any games or replays.
export const PITCHERS = Object.freeze(Array.from({ length: 8 }, (_, index) =>
  Object.freeze({
    id: 'P0' + (index + 1),
    name: 'Pitcher ' + (index + 1),
    number: index + 1,
    handedness: index < 6 ? 'right' : 'left',
  })
));
const byId = new Map(PITCHERS.map(player => [player.id, player]));
const starters = [PITCHERS[0], PITCHERS[1]];

export function currentPitcher(game) {
  const defense = game?.half === 1 ? 0 : 1;
  const recorded = game?.phase !== 'ready' && (game?.pitch?.pitcherId ?? game?.play?.spinPitch?.pitcherId);
  return byId.get(recorded) ?? byId.get(game?.pitcherIds?.[defense]) ?? starters[defense];
}

export function selectPitcher(game, id) {
  if (game?.phase !== 'ready' || ![0, 1].includes(game.half) || !byId.has(id)) return false;
  const ids = starters.map((starter, seat) => byId.get(game.pitcherIds?.[seat])?.id ?? starter.id);
  ids[1 - game.half] = id;
  game.pitcherIds = ids;
  return true;
}
