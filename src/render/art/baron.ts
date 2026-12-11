// The Clockwork Baron: a brass torso on copper legs, a copper drum head with one cyan eye, and a
// steel gear for a crown. Built as a grid rather than typed row by row, so the pose differences are
// a few lines each and a frame can never be a ragged mask.

import type { Keys, Mask } from './mask.ts'

export const BARON_KEYS: Keys = {
  o: 'outline',
  b: 'brass',
  B: 'brassLight',
  d: 'brassDark',
  c: 'copper',
  C: 'copperLight',
  s: 'steel',
  S: 'steelLight',
  e: 'echo',
  w: 'cream',
}

/** The five Baron animations: the three fight phases, the hit flash and the recovery slump. */
export type BaronPose = 'phase-1' | 'phase-2' | 'phase-3' | 'hit' | 'recovery'

const W = 24
const H = 24

function blank(): string[][] {
  return Array.from({ length: H }, () => new Array<string>(W).fill('.'))
}

function baronFrame(pose: BaronPose, frame: 0 | 1): Mask {
  const grid = blank()
  const put = (x0: number, y0: number, x1: number, y1: number, ch: string): void => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) grid[y][x] = ch
    }
  }

  // The torso: a brass drum with a darker chest plate, on two copper legs.
  const slump = pose === 'recovery' && frame === 1 ? 2 : 0
  put(6, 9 + slump, 17, 20, 'b')
  put(7, 10 + slump, 16, 18, 'B')
  put(8, 12 + slump, 15, 14, 'd')
  put(6, 21, 9, 22, 'c')
  put(14, 21, 17, 22, 'c')

  // The head: a copper drum with one cyan eye. The recovery frame slumps it two rows down.
  put(8, 4 + slump, 15, 9 + slump, 'c')
  put(9, 5 + slump, 14, 8 + slump, 'C')
  put(10, 6 + slump, 13, 7 + slump, 'e')

  if (pose === 'phase-1' || pose === 'hit') {
    // The crown gear, its teeth sliding one pixel between frames so it visibly turns.
    put(9, 0, 14, 3, 's')
    put(10, 1, 13, 2, 'S')
    const teeth = frame === 0 ? [9, 11, 13] : [10, 12, 14]
    for (const x of teeth) put(x, 0, x, 1, 'd')
  }

  if (pose === 'phase-2') {
    // Two piston arms, the second frame a stroke lower.
    const drop = frame === 0 ? 0 : 2
    put(2, 8 + drop, 5, 16 + drop, 's')
    put(18, 8 + drop, 21, 16 + drop, 's')
    put(3, 9 + drop, 4, 15 + drop, 'S')
    put(19, 9 + drop, 20, 15 + drop, 'S')
  }

  if (pose === 'phase-3') {
    // The dive wings, the second frame beating down.
    const drop = frame === 0 ? 0 : 2
    put(1, 6 + drop, 5, 10 + drop, 'S')
    put(18, 6 + drop, 22, 10 + drop, 'S')
    put(2, 7 + drop, 4, 9 + drop, 'w')
    put(19, 7 + drop, 21, 9 + drop, 'w')
  }

  if (pose === 'hit' && frame === 1) {
    // The flash: a cream burst across the chest plate.
    put(9, 12, 14, 14, 'w')
  }

  return grid.map((row) => row.join(''))
}

/** The three phase sprites, the hit flash and the recovery slump, two frames each. */
export const BARON_PHASE_1: readonly Mask[] = [baronFrame('phase-1', 0), baronFrame('phase-1', 1)]
export const BARON_PHASE_2: readonly Mask[] = [baronFrame('phase-2', 0), baronFrame('phase-2', 1)]
export const BARON_PHASE_3: readonly Mask[] = [baronFrame('phase-3', 0), baronFrame('phase-3', 1)]
export const BARON_HIT: readonly Mask[] = [baronFrame('hit', 0), baronFrame('hit', 1)]
export const BARON_RECOVERY: readonly Mask[] = [baronFrame('recovery', 0), baronFrame('recovery', 1)]
