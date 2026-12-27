// Recorded runs of level 1-3 as per-frame input (`replay-format.ts`). Record them again when the level changes.

/** From the start to the flag: Goomba, mushroom, glasshouse, guarded roof, lure, court, dip. No sprint. */
export const RUN =
  '20x0,46x1,1x7,18x3,21xy,6x0,1x7,10x3,6x1,8xw,1x1,9xw,29x0,19x1,16xw,1x1,3xw,1x7,1xy,21x2,19x1,29xw,10x1,' +
  '1x7,22x3,18xy,3xw,8x0,24x1,14xw,1x1,10xw,30x0,1x6,24x2,1xi,7x0,1x7,23x3,17xy,3xw,35x1,23xw,25x0,17x1,' +
  '2xw,1x1,15xw,37x1,1x0,21x1,12xw,1x1,12xw,16x1,16xw,1x6,26x3,1x1,12xw,4x1,15xw,28x0,1x7,20x3,1xj,9x3,' +
  '16x1,26x0,10x1,1x7,6x3,1xy,10xw,1x1,6xw,3x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,' +
  '1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,3xw,13x0,' +
  '21x1,1x7,40x3,18x1,19xw,20x0,67x1,23xw,12x0,1x6,9x2,1xi,18x0,39xw,1xC,5xy,9x3,1x1,1xC,14x3,7x2,24x1,1x7,' +
  '35xy,20x1,8xw,1x7,24x3,16xy,1x1,2xw,10x1,8xw,1x1,9xw,1x7,19x3,20xy,1x2,3x0,11x1,2xw,1x1,9xw,1x7,17x3,' +
  '18xy,20x1,20xw,35x0,118x1,1x7,23xy,16x2,1x7,21x3,18xy,24x1,1x7,6x3,19xy,1x3,5xy,8x2,31x1'

/** The first lure fails: he waits until the Echo is gone and climbs into the bot. The mushroom pays for it, and he gets through. */
export const FAILED_LURE =
  '20x0,46x1,1x7,18x3,21xy,6x0,1x7,10x3,6x1,8xw,1x1,9xw,29x0,19x1,16xw,1x1,3xw,1x7,1xy,21x2,19x1,29xw,10x1,' +
  '1x7,22x3,18xy,3xw,8x0,24x1,14xw,1x1,10xw,30x0,1x6,24x2,1xi,7x0,1x7,23x3,17xy,3xw,35x1,23xw,25x0,17x1,' +
  '2xw,1x1,15xw,37x1,1x0,21x1,12xw,1x1,12xw,16x1,16xw,1x6,26x3,1x1,12xw,4x1,15xw,34x0,1x7,20x3,1xj,9x3,' +
  '16x1,26x0,10x1,1x7,6x3,1xy,10xw,1x1,6xw,3x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,' +
  '1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,3xw,13x0,' +
  '21x1,1x7,40x3,18x1,19xw,67x1,23xw,10x0,1x6,9x2,1xi,215x0,22xw,19xy,1xC,15xy,13xw,1x6,1x2,12x3,24x0,25x1,' +
  '1x7,35xy,20x1,8xw,1x7,24x3,10xy,1x3,5xy,3xw,10x1,16xw,1x7,19x3,20xy,1x2,3x0,12x1,11xw,1x7,17x3,8xy,1x3,' +
  '9xy,18x1,20xw,35x0,117x1,1x7,23xy,16x2,1x7,21x3,18xy,24x1,1x7,7x3,23xy,9x2,31x1'

/** The same without the mushroom: it costs a life, and he comes back at the tower. */
export const LOST_LIFE =
  '20x0,46x1,1x7,18x3,21xy,6x0,1x7,10x3,6x1,8xw,1x1,9xw,29x0,25x1,22xw,1x1,2xw,1x7,20x3,9xy,1x3,10xy,3xw,' +
  '8x0,24x1,23xw,30x0,1x6,24x2,1xi,7x0,1x7,23x3,17xy,1x0,2xw,34x1,9xw,1x1,15xw,25x0,17x1,16xw,37x1,1x0,' +
  '22x1,23xw,16x1,4xw,1x1,17xw,2x1,1x6,26x3,1x1,4xw,1x1,7xw,3x1,19xw,1x1,20x0,1x7,20x3,1xj,9x3,16x1,26x0,' +
  '10x1,1x7,6x3,1xy,10xw,1x1,6xw,3x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,' +
  '1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,1x0,1x1,2x0,1x1,3xw,13x0,21x1,1x7,' +
  '40x3,15x1,19xw,67x1,23xw,10x0,1x6,13x2,1xi,215x0,22xw,19xy,1xC,12xy,70x0,1x7,13x3,7x1,20xw,10x0,67x1,' +
  '23xw,12x0,1x6,13x2,1xi,18x0,39xw,1xC,5xy,9x3,18x1,1xC,1xy,34x2,23x1,1x7,35xy,21x1,9xw,1x7,24x3,16xy,3xw,' +
  '12x1,16xw,1x7,19x3,20xy,1x2,3x0,12x1,11xw,1x7,17x3,8xy,1x3,9xy,18x1,20xw,35x0,117x1,1x7,23xy,16x2,1x7,' +
  '21x3,18xy,24x1,1x7,7x3,23xy,9x2,31x1'
