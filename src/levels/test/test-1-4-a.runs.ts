// Recorded runs of test room 1-4 A as per-frame input (`replay-format.ts`). Record them again when the room changes.

/** From the start to the bell: mushroom, over the turtle, three lifts, two presses. No sprint. */
export const RUN =
  '20x0,35x1,1x7,13x3,22x1,1x7,13x3,22x1,41xw,19x1,1x6,22x2,17x0,16x1,13xw,1x1,2xw,1x7,37x3,2xy,4xw,22x1,1x7,18x3,' +
  '21xy,1xw,15x0,67x1,11xw,1x1,17xw,44x1,1x7,9x3,59x1,22xw,34x0,1x7,31x3,6x1,9xw,1x1,9xw,1x6,35x2,1x6,35x2,23xw,' +
  '10x1,1xw,17x1,1xw,50x0,29xw,3x1,1xw,27x1,40xw,13x1,1xw,14x1,33xw,3x1,33xw,6x1,1xw,8x1,37x0,1x6,23x2,1xi,1x2,2x0,' +
  '1x7,26x3,11xy,4x1,1x7,9x3,35x1,22xw,5x0,1x6,23x2,1xi,1x2,2x0,48x1,21x0,1x7,31x3,18x1,22xw,60x0,95x1,18xw,1x1,' +
  '5xw,40x0,1x6,23x2,1xi,1x2,2x0,1x6,5x2'

/** The first lift goes wrong twice: he jumps off it too early, comes down again and tries once more. It costs time. */
export const MISSED_LIFT =
  '20x0,35x1,1x7,13x3,22x1,1x7,13x3,22x1,41xw,19x1,1x6,22x2,17x0,16x1,13xw,1x1,2xw,1x7,37x3,2xy,4xw,22x1,1x7,18x3,' +
  '21xy,1xw,15x0,67x1,11xw,1x1,17xw,44x1,1x7,9x3,59x1,22xw,109x0,1x7,11x3,23x1,13xw,11x1,36x0,1x7,39x3,8x1,10xw,' +
  '7x1,1xw,2x1,10x0,1x7,29x3,5xy,6x1,14xw,1x6,35x2,1x6,35x2,23xw,12x1,1xw,14x1,46x0,29xw,7x1,1xw,22x1,39xw,19x1,' +
  '1xw,3x1,1xw,2x1,30xw,2x1,41xw,6x1,1xw,8x1,37x0,1x6,23x2,1xi,1x2,2x0,1x7,26x3,11xy,4x1,1x7,9x3,35x1,22xw,5x0,1x6,' +
  '23x2,1xi,1x2,2x0,48x1,21x0,1x7,31x3,18x1,22xw,60x0,95x1,18xw,1x1,5xw,40x0,1x6,23x2,1xi,1x2,2x0,1x6,5x2'

/** He stands under the first press, and again: one hit for the size, one for a life. He comes back at the flag and finishes. */
export const PRESSED =
  '20x0,35x1,1x7,13x3,22x1,1x7,13x3,22x1,41xw,19x1,1x6,22x2,17x0,16x1,13xw,1x1,2xw,1x7,37x3,2xy,4xw,22x1,1x7,18x3,' +
  '21xy,1xw,15x0,67x1,11xw,1x1,17xw,44x1,1x7,9x3,59x1,22xw,34x0,1x7,31x3,6x1,9xw,1x1,9xw,1x6,35x2,1x6,35x2,23xw,' +
  '10x1,1xw,17x1,1xw,54x0,9xw,1x0,12xw,20x1,170x0,11xw,9x1,4x0,29xw,7x1,1xw,11x1,1xw,14x1,4xw,113x0,35xw,6x1,1xw,' +
  '23x1,1xw,1x1,36xw,2x1,32xw,6x1,1xw,8x1,37x0,1x6,23x2,1xi,1x2,2x0,1x7,26x3,11xy,4x1,1x7,9x3,35x1,22xw,5x0,1x6,' +
  '23x2,1xi,1x2,2x0,48x1,21x0,1x7,31x3,18x1,22xw,60x0,95x1,18xw,1x1,5xw,40x0,1x6,23x2,1xi,1x2,2x0,1x6,5x2'

/** The first ride through the gate fails: he dawdles on his Echo, and the gate falls shut before he is up. The second one works. */
export const LATE =
  '20x0,35x1,1x7,13x3,22x1,1x7,13x3,22x1,41xw,19x1,1x6,22x2,17x0,16x1,13xw,1x1,2xw,1x7,37x3,2xy,4xw,22x1,1x7,18x3,' +
  '21xy,1xw,15x0,67x1,11xw,1x1,17xw,44x1,1x7,9x3,59x1,22xw,34x0,1x7,31x3,6x1,9xw,1x1,9xw,1x6,35x2,1x6,35x2,23xw,' +
  '10x1,1xw,17x1,1xw,50x0,29xw,3x1,1xw,27x1,40xw,13x1,1xw,14x1,33xw,3x1,33xw,6x1,1xw,8x1,37x0,1x6,23x2,1xi,1x2,2x0,' +
  '1x7,26x3,11xy,4x1,1x7,9x3,35x1,22xw,5x0,1x6,23x2,1xi,1x2,172x0,91x1,48x0,1x7,39x3,13x1,30x0,43xw,8x1,1xw,21x1,' +
  '2xw,105x0,1x6,23x2,1xi,1x2,2x0,48x1,21x0,1x7,31x3,18x1,22xw,60x0,95x1,18xw,1x1,5xw,40x0,1x6,23x2,1xi,1x2,2x0,' +
  '1x6,5x2'
