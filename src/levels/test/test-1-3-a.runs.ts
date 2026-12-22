// Recorded runs of test room 1-3 A as per-frame input (`replay-format.ts`). Record them again when the room changes.

/** From the start to the flag: Goomba, mushroom, glasshouse, lure, court, dip. No sprint. */
export const RUN =
  '20x0,46x1,1x7,18x3,21xy,6x0,1x7,10x3,6x1,8xw,1x1,9xw,29x0,19x1,16xw,1x1,3xw,1x7,1xy,21x2,19x1,29xw,10x1,1x7,' +
  '22x3,18xy,3xw,8x0,24x1,14xw,1x1,10xw,30x0,1x6,24x2,1xi,7x0,1x7,23x3,17xy,3xw,35x1,23xw,25x0,17x1,2xw,1x1,' +
  '15xw,37x1,1x0,43x1,10xw,1x1,14xw,76x1,18xw,1x1,6xw,12x0,1x6,9x2,1xi,59xw,1xC,12xy,6xw,2x1,1xC,15x3,12x2,1x7,' +
  '9x3,9xy,17x2,18x1,17xw,1x7,22x3,18xy,3xw,14x1,16xw,1x7,21x3,5xy,1x3,13xy,3xw,11x1,13xw,1x7,17x3,9xy,1x3,8xy,' +
  '18x1,20xw,90x0,117x1,1x7,23xy,16x2,1x7,21x3,18xy,24x1,1x7,7x3,23xy,9x2,31x1'

/** The first lure fails: he dawdles until the Echo is gone and climbs into the bot, which costs his mushroom. */
export const FAILED_LURE =
  '20x0,46x1,1x7,18x3,21xy,6x0,1x7,10x3,6x1,8xw,1x1,9xw,29x0,19x1,16xw,1x1,3xw,1x7,1xy,21x2,19x1,29xw,10x1,1x7,' +
  '22x3,18xy,3xw,8x0,24x1,14xw,1x1,10xw,30x0,1x6,24x2,1xi,7x0,1x7,23x3,17xy,3xw,35x1,23xw,25x0,17x1,2xw,1x1,' +
  '15xw,37x1,1x0,43x1,10xw,1x1,14xw,72x1,20xw,10x0,1x6,9x2,1xi,190x0,86xw,1xC,1x3,13xy,3xw,3x1,1xC,4xy,5x2,' +
  '116x0,22xw,83x1,10xw,1x1,14xw,12x0,1x6,13x2,1xi,59xw,1xC,12xy,6xw,9x1,1xC,6x3,21x2,1x7,8x3,8xy,19x2,18x1,' +
  '16xw,1x1,2xw,1x7,22x3,18xy,3xw,14x1,16xw,1x7,21x3,2xy,1x3,16xy,3xw,11x1,13xw,1x7,17x3,17xy,1x3,18x1,20xw,' +
  '90x0,118x1,1x7,23xy,16x2,1x7,21x3,18xy,24x1,1x7,6x3,10xy,1x3,14xy,8x2,30x1'

/** The same without the mushroom: it costs a life, and he comes back on the square. */
export const LOST_LIFE =
  '20x0,46x1,1x7,18x3,21xy,6x0,1x7,10x3,6x1,8xw,1x1,9xw,29x0,25x1,22xw,1x1,2xw,1x7,20x3,9xy,1x3,10xy,3xw,8x0,' +
  '24x1,23xw,30x0,1x6,24x2,1xi,7x0,1x7,23x3,17xy,1x0,2xw,34x1,9xw,1x1,15xw,25x0,17x1,16xw,37x1,1x0,44x1,23xw,' +
  '53x1,19xw,1x1,5xw,10x0,1x6,13x2,1xi,190x0,86xw,1xC,1x3,13xy,3xw,10x1,1xC,1xy,12x2,93x0,23x1,22xw,61x1,23xw,' +
  '12x0,1x6,13x2,1xi,59xw,1xC,12xy,6xw,9x1,1xC,6x3,21x2,1x7,8x3,8xy,19x2,18x1,16xw,1x1,2xw,1x7,22x3,18xy,3xw,' +
  '14x1,16xw,1x7,21x3,2xy,1x3,16xy,3xw,11x1,13xw,1x7,17x3,17xy,1x3,18x1,20xw,90x0,118x1,1x7,23xy,16x2,1x7,21x3,' +
  '18xy,24x1,1x7,6x3,10xy,1x3,14xy,8x2,30x1'
