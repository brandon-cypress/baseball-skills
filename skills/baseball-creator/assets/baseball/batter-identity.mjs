// Anonymous slots preserve the two lineup shuffles and handedness distribution.
export const BATTING_ROSTER = Object.freeze(Array.from({length:12}, (_,i) => 'B' + String(i+1).padStart(2,'0')));
const left = new Set(['B01','B02','B05','B10']);

export function lineupBatterIdentity(game, half = game.half) {
  const club = half === 1 ? (game.club === 'navy' ? 'silver' : 'navy') : game.club;
  const order = game.lineups[club];
  const id = order[game.batter[half] % order.length];
  const player = Object.hasOwn(game.players ?? {}, id) ? game.players[id] : {};
  return {
    characterId: id, name: player.name ?? id,
    number: player.number ?? (BATTING_ROSTER.indexOf(id) + 1 || null),
    battingHand: player.battingHand ?? (left.has(id) ? 'left' : 'right')
  };
}

export function beginBatterAppearance(game) {
  game.batterIdentity = {...lineupBatterIdentity(game), half: game.half};
}

export function currentBatterIdentity(game) {
  if (game.batterIdentity?.half !== game.half) return lineupBatterIdentity(game);
  const { half, ...identity } = game.batterIdentity;
  return identity;
}
