// The standard map. [LOCKED]: 8 lanes, 32 tiles each, 12 defence + 4 offence tiles per player.
// The host may choose other numbers of lanes and farm columns for a match: see matchRules.js.
export const MAP = Object.freeze({
  lanes: 8,
  laneTiles: 32,
  sideTiles: 16,
  defenceTiles: 12,
  offenceTiles: 4,
  farmCols: 2, // [DEFAULT] 8 rows x 2 columns of farm tiles
});

// Tile numbers are counted from the owner's own castle, the same for both players:
//   ..., -3, -2  farm columns    -1  castle wall    0..11  defence    12..15  offence
export const WALL_TILE = -1;
export const MAX_TILE = MAP.sideTiles - 1;
