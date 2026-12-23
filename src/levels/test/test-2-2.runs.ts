/**
 * Two recorded runs of the room `test-2-2`, from the start to the goal, in the replay format: one key code per
 * frame, run-length encoded. They were found by a search over key presses through the real step, so they prove
 * that a way exists, not how a person plays it. Change the physics, an enemy, the layout or a clock, and they
 * have to be found again.
 */

/** Small Pip from start to goal, past the `?` block and over the flag that would make him Super. */
export const SMALL_RUN: string =
  '30x1,1x7,39x3,8x1,30x9,1x6,13x2,26x0,1xe,39xa,6x8,1x7,33x3,1xf,39xb,17x9,1xf,13xb,9x9,282x0,30x9,198x0,17x9,1x7,39x3,38x1,1xf,39xb,17x9,1xf,13xb,32x9,1xf,13xb,7x9,1xf,13xb,32x9,1xw,11x1,17x0,1x1,1xw,19x0,1x7,7x3,1xj,3x3,13x9,1xf,23xb,54x9,13xw,18x0,71x1,1x0,11x1,1x0,12x1,1x0,11x1,1x0,8x1,1x0,6x1,1x0,4x1,1x0,3x1,1x0,1x7,10x3,1xh,117x0,1x7,29x3,37x1,36x0,93x1,1x0,11x1,1x0,12x1,1x0,11x1,1x0,8x1,1x0,6x1,1x0,4x1,1x0,2x1,1x0,1x7,18x3,1xh,105x0,1x7,34x3,159x1'

/** All three Relic Coins in one run. */
export const COIN_RUN: string =
  '82x1,5x0,12x1,1xw,1x0,12x1,1x0,9x1,1x0,6x1,1x0,5x1,1x0,3x1,1x0,79x1,4x0,1x1,3xw,411x0,1x7,29x3,45x1,191x0,2x6,17x2,25x0,62x1,31x0,1x1,7x0,1xf,24xb,29x9,157x0,1xf,44xb,12x9,16x1,2x7,22x3,27x1,2x7,22x3,39x1,36x0,1x6,7x2,1xi,6x2,105x0,18x9,1xf,30xb,55x9,15xw,50x0,60x1,4x0,1x1,3xw,1x0,11x1,1x0,11x1,1x0,9x1,1x0,6x1,1x0,4x1,1x0,3x1,1x0,1x7,29x3,1xh,49x0,1x7,29x3,53x1,36x0,93x1,1x0,11x1,1x0,12x1,1x0,11x1,1x0,8x1,1x0,6x1,1x0,4x1,1x0,3x1,1x0,1x7,15x3,1xh,38x0,1x7,19x3,40x0,1x7,32x3,171x1'
