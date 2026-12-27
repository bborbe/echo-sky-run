// Recorded runs of level 1-4 as per-frame input (`replay-format.ts`). Record them again when the level changes.

/** From the start to the bell: mushroom, over the turtle, three lifts, the ghost's storey, two presses. No sprint. */
export const RUN =
  '20x0,35x1,1x7,13x3,22x1,1x7,13x3,22x1,41xw,19x1,1x6,22x2,17x0,16x1,13xw,1x1,2xw,1x7,31x3,8xy,4xw,19x1,1x7,25x3,11xy,' +
  '1x3,2xy,15xw,70x1,21xw,1x1,2xw,39x1,1x7,9x3,59x1,16xw,1x1,7xw,43x0,1x7,31x3,6x1,9xw,1x1,9xw,1x6,35x2,1x6,35x2,24x0,' +
  '61xw,4x1,1xw,26x1,3xw,1x6,23x2,1xi,1x2,18x0,1xC,17xy,22x3,16x0,1x7,39x3,12x0,54x1,22xw,1x6,35x2,1x6,27x2,8x1,6xw,' +
  '55x0,23xw,10x1,1xw,17x1,1xw,50x0,29xw,3x1,1xw,27x1,40xw,13x1,1xw,14x1,33xw,3x1,33xw,6x1,1xw,8x1,37x0,1x6,23x2,1xi,' +
  '1x2,2x0,1x7,26x3,11xy,4x1,1x7,9x3,35x1,22xw,5x0,1x6,23x2,1xi,1x2,2x0,48x1,21x0,1x7,31x3,18x1,22xw,60x0,95x1,18xw,' +
  '1x1,5xw,40x0,1x6,23x2,1xi,1x2,2x0,1x6,5x2'

/** The first lift goes wrong twice: he jumps off it too early, comes down again and tries once more. It costs time. */
export const MISSED_LIFT =
  '20x0,35x1,1x7,13x3,22x1,1x7,13x3,22x1,41xw,19x1,1x6,22x2,17x0,16x1,13xw,1x1,2xw,1x7,31x3,8xy,4xw,19x1,1x7,25x3,11xy,' +
  '1x3,2xy,15xw,70x1,21xw,1x1,2xw,39x1,1x7,9x3,59x1,16xw,1x1,7xw,28x0,1x7,9x3,21x1,10xw,7x1,1xw,2x1,69x0,1x7,9x3,21x1,' +
  '10xw,7x1,1xw,2x1,84x0,1x7,31x3,6x1,9xw,1x1,9xw,1x6,35x2,1x6,35x2,24x0,61xw,4x1,1xw,26x1,3xw,1x6,23x2,1xi,1x2,18x0,' +
  '1xC,17xy,22x3,16x0,1x7,39x3,12x0,54x1,22xw,1x6,35x2,1x6,27x2,8x1,6xw,55x0,23xw,10x1,1xw,17x1,1xw,50x0,29xw,3x1,1xw,' +
  '27x1,40xw,13x1,1xw,14x1,33xw,3x1,33xw,6x1,1xw,8x1,37x0,1x6,23x2,1xi,1x2,2x0,1x7,26x3,11xy,4x1,1x7,9x3,35x1,22xw,5x0,' +
  '1x6,23x2,1xi,1x2,2x0,48x1,21x0,1x7,31x3,18x1,22xw,60x0,95x1,18xw,1x1,5xw,40x0,1x6,23x2,1xi,1x2,2x0,1x6,5x2'

/** He stands under the first press, and again: one hit for the size, one for a life. He comes back at the flag and finishes. */
export const PRESSED =
  '20x0,35x1,1x7,13x3,22x1,1x7,13x3,22x1,41xw,19x1,1x6,22x2,17x0,16x1,13xw,1x1,2xw,1x7,31x3,8xy,4xw,19x1,1x7,25x3,11xy,' +
  '1x3,2xy,15xw,70x1,21xw,1x1,2xw,39x1,1x7,9x3,59x1,16xw,1x1,7xw,43x0,1x7,31x3,6x1,9xw,1x1,9xw,1x6,35x2,1x6,35x2,24x0,' +
  '61xw,4x1,1xw,26x1,3xw,1x6,23x2,1xi,1x2,18x0,1xC,17xy,22x3,16x0,1x7,39x3,12x0,54x1,22xw,1x6,35x2,1x6,27x2,8x1,6xw,' +
  '55x0,23xw,10x1,1xw,17x1,1xw,54x0,9xw,1x0,12xw,20x1,170x0,11xw,9x1,4x0,29xw,7x1,1xw,11x1,1xw,14x1,4xw,113x0,35xw,6x1,' +
  '1xw,23x1,1xw,1x1,36xw,2x1,32xw,6x1,1xw,8x1,37x0,1x6,23x2,1xi,1x2,2x0,1x7,26x3,11xy,4x1,1x7,9x3,35x1,22xw,5x0,1x6,' +
  '23x2,1xi,1x2,2x0,48x1,21x0,1x7,31x3,18x1,22xw,60x0,95x1,18xw,1x1,5xw,40x0,1x6,23x2,1xi,1x2,2x0,1x6,5x2'

/** The first ride through the gate fails: he dawdles on his Echo, and the gate falls shut before he is up. The second one works. */
export const LATE =
  '20x0,35x1,1x7,13x3,22x1,1x7,13x3,22x1,41xw,19x1,1x6,22x2,17x0,16x1,13xw,1x1,2xw,1x7,31x3,8xy,4xw,19x1,1x7,25x3,11xy,' +
  '1x3,2xy,15xw,70x1,21xw,1x1,2xw,39x1,1x7,9x3,59x1,16xw,1x1,7xw,43x0,1x7,31x3,6x1,9xw,1x1,9xw,1x6,35x2,1x6,35x2,24x0,' +
  '61xw,4x1,1xw,26x1,3xw,1x6,23x2,1xi,1x2,18x0,1xC,17xy,22x3,16x0,1x7,39x3,12x0,54x1,22xw,1x6,35x2,1x6,27x2,8x1,6xw,' +
  '55x0,23xw,10x1,1xw,17x1,1xw,50x0,29xw,3x1,1xw,27x1,40xw,13x1,1xw,14x1,33xw,3x1,33xw,6x1,1xw,8x1,37x0,1x6,23x2,1xi,' +
  '1x2,2x0,1x7,26x3,11xy,4x1,1x7,9x3,35x1,22xw,5x0,1x6,23x2,1xi,1x2,172x0,91x1,48x0,1x7,39x3,13x1,30x0,43xw,8x1,1xw,' +
  '21x1,2xw,105x0,1x6,23x2,1xi,1x2,2x0,48x1,21x0,1x7,31x3,18x1,22xw,60x0,95x1,18xw,1x1,5xw,40x0,1x6,23x2,1xi,1x2,2x0,' +
  '1x6,5x2'
