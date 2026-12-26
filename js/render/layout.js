// Where things are in the 3D world. Every player sees their own castle on the left: for Red the
// whole field is turned by 180 degrees (never mirrored), which is the same as turning the camera.
import { MAP } from "../config/map.js";
import { STANDARD, tuning } from "../config/matchRules.js";

export const TILE = 2; // world units (metres) per tile along a lane
export const LANE = 2.2; // world units between lanes
export const WALL_TOP = 1.45; // height of the wall walk
export const FARM_SHIFT = 0.45; // farms sit a little behind the wall

export const VISIBLE_TILES = 17.4;
export class Layout {
  constructor(side = 0, rules = STANDARD) {
    this.side = side;
    this.lanes = rules.lanes;
    this.farmCols = rules.farmCols;
    this.offenceFrom = tuning(rules).offenceFrom; // the first tile for attackers
  }
  x(x) {
    const v = this.side === 0 ? x : MAP.laneTiles - x;
    return (v - MAP.laneTiles / 2) * TILE;
  }
  z(lane) {
    const v = this.side === 0 ? lane : this.lanes - 1 - lane;
    return (v - (this.lanes - 1) / 2) * LANE;
  }
  /** +1 when units of that side face right on this player's screen. */
  facing(side) {
    return side === this.side ? 1 : -1;
  }
  /** World position of an owner-relative tile, for drawing. */
  tile(side, lane, tile) {
    const own = side === this.side;
    let v = tile + 0.5;
    if (tile < -1) v -= FARM_SHIFT;
    const x = (v - MAP.laneTiles / 2) * TILE * (own ? 1 : -1);
    return { x, y: tile === -1 ? WALL_TOP : 0, z: this.z(lane) };
  }
}
