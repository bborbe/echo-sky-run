/**
 * Two recorded runs of the room `test-2-3`, from the start to the goal, in the replay format: one key code per
 * frame, run-length encoded. The pilot of `test-2-3-player.ts` pressed them, so they prove that a way exists,
 * not how a person plays it. Change the physics, an enemy or the layout, and they have to be recorded again.
 */

/** Small Pip from start to goal, past the `?` block and over the flag that would make him Super. */
export const SMALL_RUN: string =
  '50x1,21x0,1x1,17x0,90x01,30x1,5x0,1x1,2xw,30x0,71x1,41xw,2x1,23x0,90x01,279x0,3x1,184x0,41x1,1x11,51x01,53x1,36x0,64x1,36x0,1x7,18x3,1xj,9x11,29x01,27x1,64x01,22x1,2xw,27x0,101x1,1x7,29x3,18x1,16xw,12x0,1xC,27xy,1xO,56x1,189x0,24x1,2xw,129x0,21x1,1x11,63x01,16x1,18x0,1x7,29x3,18x1,35xw,3x0,1xw,15x0,57x11,12x01,1x71,3x31,14x11,32x01,1x71,29x31,2x11,15x01,1x71,29x31,9x11,32x01,1x71,29x31,58x11,80xw,16x0,1xw,1x1,20x0,66x1,36x0,1x7,21x3,1xj,77x0,1x71,29x31,32x11,261x01,177x1'

/** All three Relic Coins in one run. */
export const COIN_RUN: string =
  '50x1,21x0,1x1,17x0,90x01,30x1,5x0,1x1,2xw,30x0,71x1,41xw,2x1,23x0,90x01,279x0,3x1,133x0,1x7,11x3,39x0,34x1,1x11,51x01,53x1,36x0,64x1,36x0,1x7,18x3,1xj,9x11,29x01,27x1,64x01,12x1,15x0,1xC,29xy,20xw,36x0,28x1,4x0,1x1,3xw,29x0,1x7,29x3,18x1,39xw,23x0,100x1,1x7,29x3,18x1,14xw,15x0,1xC,27xy,1xO,56x1,33x0,1x1,237x0,24x1,2xw,129x0,21x1,1x11,63x01,16x1,18x0,1x7,29x3,18x1,35xw,3x0,1xw,15x0,57x11,12x01,1x71,3x31,14x11,32x01,1x71,29x31,2x11,15x01,1x71,29x31,9x11,32x01,1x71,29x31,58x11,80xw,16x0,1xw,1x1,20x0,66x1,36x0,1x7,21x3,1xj,77x0,1x71,29x31,32x11,133x01,1xC1,3xy1,4xw1,51x11,216x01,177x1'
