// Where the Royal Chaser's gaze (the two eyes over his head) is drawn: over his head, or lifted onto the
// top of the solid deck above him so a player on the deck sees whom he follows before dropping through
// the hole. On master any solid run directly above him lifted the eyes to two tiles above his top; in
// 5-4 the step 2 Chaser sits in the hall under the room 2 bank's rock, where that put the eyes inside
// the rock (4 tiles under the bank's surface). 5-4 opts into `deckOnly`: a lift only onto a real deck (a
// run at most two tiles thick, with at most one tile — a post — above it); every other level keeps the
// master lift.

import { TILE } from '../physics/constants.ts'
import { isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'

/**
 * The gaze's y for a chaser whose box top is `enemyY` at column `col`. `deckOnly` is 5-4's rule (lift
 * only onto a deck); absent keeps master's lift.
 */
export function chaserGazeY(map: TileMap, col: number, enemyY: number, deckOnly: boolean): number {
  const topRow = Math.floor(enemyY / TILE)
  let gazeY = enemyY - 4
  for (let r = topRow - 1; r >= 0; r--) {
    if (!isSolid(tileAt(map, col, r))) continue
    if (!deckOnly) {
      let runTop = r
      if (runTop > 0 && isSolid(tileAt(map, col, runTop - 1))) runTop--
      if (topRow - runTop <= 6) gazeY = runTop * TILE - 5
      break
    }
    // 5-4: the solid run above him; a deck is at most two tiles thick, and at most one tile (a post) may
    // rise above it. A thicker run is rock, not a deck: nothing is lifted onto it.
    let runTop = r
    while (runTop > 0 && isSolid(tileAt(map, col, runTop - 1))) runTop--
    const thickness = r - runTop + 1
    if (thickness <= 3) {
      // A deck with a post: the eyes sit on the deck's top (the two tiles under the post), not the post's.
      const surface = thickness === 3 ? runTop + 1 : runTop
      if (topRow - surface <= 6) gazeY = surface * TILE - 5
    }
    break
  }
  return gazeY
}
