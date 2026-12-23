/**
 * Two recorded runs of the room `test-2-4`, from the start to the goal, in the replay format: one key code per
 * frame, run-length encoded. The pilot of `test-2-4-player.ts` pressed them, so they prove that a way exists,
 * not how a person plays it. Change the physics, an enemy or the layout, and they have to be recorded again.
 */

/** Small Pip from start to goal, past the `?` block and over the flag that would make him Super. */
export const SMALL_RUN: string =
  '62x1,10x0,41x1,1xw,58x0,1x71,23x31,69x01,51x1,36x0,12x1,18x0,40x1,1x7,21x3,1xj,8xE,82x0,1x7,29x3,61x1,10x0,1x1,2xw,15x0,3x1,63x0,51x1,36x0,21x1,2xw,195x0,1x7,7x3,27x1,77x0,1x7,13x3,14x1,3x0,5xw,27x0,6x1,1x0,4x1,1x0,2x1,1x0,2x1,23x0,27x1,1x7,29x3,10x1,44xw,30x0,1x7,17x3,12x2,10x0,1x7,15x3,1xy,13x2,15x0,30x1,1x7,23x3,1xj,41xw,32x0,151x1,16x0,1x1,1xw,20x0,76x1,1x7,19x3,1xr,5x8,1x9,1x8,3x9,119x0,39x1,116x0,65x1,29x0,1x1,9x0,1x7,29x3,6x1,12x0,24xw,12x0,62x1,1x7,19x3,1xr,5x8,1x9,1x8,3x9,109x0,39x1,160x0,13xw,1x0,9xw,1x0,7xw,1x0,5xw,1x0,3xw,1x0,60x1,1x7,19x3,1xr,5x8,1x9,1x8,3x9,118x0,39x1,136x0,113x1'

/** All three Relic Coins in one run. */
export const COIN_RUN: string =
  '62x1,10x0,41x1,1xw,58x0,1x71,23x31,69x01,51x1,36x0,12x1,18x0,40x1,1x7,21x3,1xj,8xE,82x0,1x7,29x3,34x1,62xw,382x0,11xw,1x0,1xw,2x0,1xw,1x0,1xw,2x0,1xw,1x0,1xw,2x0,1xw,1x0,1xw,2x0,1xw,1x0,1xw,2x0,1xw,1x0,1xw,2x0,41xw,1xC,25xy,10xw,1xC,25xy,14xw,60x1,36x0,1x6,29x2,18x0,1xC,29xy,10xw,31x1,11x0,41x1,1x7,21x3,1xj,8xE,82x0,1x7,29x3,61x1,28x0,4x1,1x0,3x1,58x0,51x1,35x0,1x1,3x0,20x1,2x0,1x1,2xw,249x0,1x7,7x3,27x1,77x0,1x7,13x3,13x1,4x0,5xw,27x0,7x1,1x0,5x1,1x0,4x1,1x0,2x1,1x0,2x1,16x0,27x1,1x7,29x3,10x1,44xw,30x0,1x7,17x3,12x2,10x0,1x7,15x3,1xy,13x2,10x0,13x1,1xw,23x0,19x1,1x7,29x3,37x1,83xw,15x1,18x0,1xC,10xy,19x2,10x0,1xC,23xy,6x2,10x0,12xw,26x0,30x1,1x7,23x3,1xj,41xw,33x0,151x1,21x0,1x1,17x0,76x1,1x7,19x3,1xr,5x8,1x9,1x8,3x9,119x0,39x1,116x0,65x1,30x0,1x1,8x0,1x7,29x3,6x1,12x0,24xw,12x0,62x1,1x7,19x3,1xr,5x8,1x9,1x8,3x9,23x0,1x7,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x3,1x2,1x1,1x0,1x1,1x0,1x1,1x0,1x1,1x0,1x1,1x0,1x1,1x0,1x1,1x0,1x1,1x0,1x1,39x0,40x1,160x0,14xw,1x0,10xw,1x0,7xw,1x0,5xw,1x0,4xw,1x0,3xw,1x0,60x1,1x7,19x3,1xr,5x8,1x9,1x8,3x9,118x0,39x1,136x0,113x1'
