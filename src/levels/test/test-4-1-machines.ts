// What both looks of level 4-1 have in the same place: the fans' wheels and signals, the lit windows round the last
// shaft and the light that falls into it. All of it is painted on solid wall or behind Pip.
import type { FanSignal, FanWheel, LightShaft, LitPane } from '../art-kit.ts'
import { FAR_BANK, HALL_BANK, SHAFT_FOOT, SHAFT_TOP } from './test-4-1.level.ts'

/** Step 4's fan in the wall of its bank, and step 5's in the wall across the pit. Wheel and signal both show from where he waits and from the ride. */
export const WHEELS: readonly FanWheel[] = [
  { col: 84.5, row: HALL_BANK + 7, reach: 28 },
  { col: 107, row: FAR_BANK + 11.2, reach: 38 },
]
export const SIGNALS: readonly FanSignal[] = [
  { col: 82.7, row: HALL_BANK + 9.6 },
  { col: 104.8, row: FAR_BANK + 6.9 },
]

/** Lit windows all the way up beside the last ride, along the wall under the flag, and a few on the way. */
export const PANES: readonly LitPane[] = [
  ...[49.2, 51.4].map((col) => ({ col, row: 22.2, tiles: 1.5, height: 2.8 })),
  ...[112.4, 115, 117.6].map((col) => ({ col, row: FAR_BANK + 2.2, tiles: 1.5, height: 2.4 })),
  ...[1.4, 5.6, 10.4].map((row) => ({ col: 127, row, tiles: 1.9, height: 3 })),
  ...[1.4, 5.6].map((row) => ({ col: 130.7, row, tiles: 1.9, height: 3 })),
  ...[139.2, 142.2, 145.2, 148.2].map((col) => ({ col, row: SHAFT_TOP + 1.7, tiles: 1.9, height: 2.9 })),
]

/** From the open sky down to the shaft's foot. */
export const LIGHT: LightShaft = { fromCol: 130, toCol: 150, fromRow: 0, toRow: SHAFT_FOOT - 1 }
