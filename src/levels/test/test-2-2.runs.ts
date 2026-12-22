/**
 * Two recorded runs of the room `test-2-2`, from the start to the goal, in the replay format: one key code per
 * frame, run-length encoded. They were found by a search over key presses through the real step, so they prove
 * that a way exists, not how a person plays it. Change the physics, an enemy, the layout or a clock, and they
 * have to be found again.
 */

/** Small Pip from start to goal, past the `?` block and over the flag that would make him Super. */
export const SMALL_RUN: string =
  '30x1,1x7,39x3,8x1,30x9,1x6,13x2,26x0,1xe,39xa,6x8,1x7,33x3,1xf,39xb,17x9,1xf,13xb,56x9,1x7,39x3,38x1,1xf,39xb,17x9,1xf,13xb,32x9,1xf,13xb,7x9,1xf,13xb,' +
  '32x9,1x7,39x3,25x1,25x0,1x1,13x0,1x6,7x2,1xg,17x1,1x7,32x3,74x1,14x9,30xE,1xf,39xb,17x9,23xE,1xf,27xb,1xj,2x8,14x1,14xw,40x0,1xf,39xb,15x9,1xf,13xb,' +
  '56x9,23x1,158x0,1x7,18x3,1xh,105x0,1x7,34x3,1xf,39xb,37x9,4xw,1xC,39xy,8xw,1xf,39xb,41x9,' +
  '16xE'

/** All three Relic Coins in one run. */
export const COIN_RUN: string =
  '30x1,1x7,39x3,8x1,30x9,1x6,13x2,26x0,1xe,39xa,6x8,1x7,33x3,1xf,39xb,17x9,1x6,7x2,1xi,18x0,1xf,13xb,87x9,1xw,1xf,39xb,17x9,1xf,39xb,17x9,1xw,30x1,1xf,' +
  '39xb,41x9,1xw,17x1,1x0,1x1,2xw,33x0,1x6,7x2,1xg,17x1,1x7,32x3,34x1,1x7,32x3,31x1,30x9,14xw,1xf,13xb,32x9,26xE,1xf,27xb,1xj,2x8,1x6,2x2,24x0,1xf,27xb,' +
  '1xj,2x8,14x1,14xw,20x0,1x7,2x3,54x1,1xe,27xa,14x1,10x0,1xf,39xb,41x9,23x1,8x0,1x1,2xw,40x0,1x7,18x3,1xh,26x0,1x7,7x3,12x2,59x0,1x7,34x3,1xf,39xb,17x9,' +
  '4xw,16x0,1xf,13xb,' +
  '48x9'
