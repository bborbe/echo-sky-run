import { describe, expect, it } from 'vitest'
import { SUPER_H, TILE } from '../../physics/constants.ts'
import { BANK_A, BANK_B, BED_A, GROUND, LEDGE, LEDGE_COL, PISTON_COL, ROW_A, SHAFT, SHAFT_TOP, SLOT_BELT, WALL_A, WALL_B } from './test-4-3.level.ts'
import { Pilot, RISE, rise, rowA, rowB, throughSlot, works } from './test-4-3-player.ts'
import { hunt } from './test-4-3-search.ts'

// What must not be possible in level 4-3's grey room, tried by a search over key presses with a full sprint.
// A search that finds nothing is no proof, so each one has its control: the same search gets there with what
// the step is about.

const STEPS = 1_000_000
const STEP_5 = { from: [90, GROUND], cols: [84, 105], goal: [LEDGE_COL - 1, LEDGE] } as const
const STEP_6 = { from: [104, LEDGE], cols: [98, 118], goal: [SHAFT + 1, SHAFT_TOP] } as const
const ROW_7A = { from: [131, ROW_A], cols: [117, 152], goal: [WALL_A, BANK_A] } as const
const ROW_7B = { from: [148, BANK_A], cols: [145, 172], goal: [WALL_B, BANK_B] } as const

describe('4-3 cannot be cheated', () => {
  // Two Echoes, one above the other, do reach the ledge without the piston: he goes back to the floor for a
  // fresh charge while the first one still hangs there.
  it('step 5: not without an Echo, and not without the piston on one Echo', () => {
    expect(hunt({ ...STEP_5, echoes: 0, steps: STEPS })).toBeNull()
    expect(hunt({ ...STEP_5, echoes: 1, without: 'p', steps: STEPS })).toBeNull()
    expect(hunt({ ...STEP_5, from: [PISTON_COL + 0.6, 28], echoes: 1, steps: STEPS })).not.toBeNull()
  })

  it('step 6: not without an Echo that went through the slot, however many others he leaves', () => {
    expect(hunt({ ...STEP_6, echoes: 0, steps: STEPS })).toBeNull()
    // The way through the slot is long for a search without a plan, so it gets three starts.
    for (const start of [1, 2, 3]) {
      expect(hunt({ ...STEP_6, offBelt: SLOT_BELT, start, steps: STEPS })).toBeNull()
      expect(hunt({ ...STEP_6, start, steps: STEPS })).not.toBeNull()
    }
  })

  // Even with every blade out of the room.
  it.each([['step 7a', ROW_7A], ['step 7b', ROW_7B]] as const)('%s: not on foot, nor by jumps from the belt or the bank', (_, row) => {
    expect(hunt({ ...row, echoes: 0, without: 'z', steps: STEPS })).toBeNull()
    expect(hunt({ ...row, steps: STEPS })).not.toBeNull()
  })
})

describe('a late player, frame by frame', () => {
  function standing(col: number, row: number, tall: boolean): Pilot {
    const p = new Pilot()
    const { player } = p.sim
    if (tall) {
      p.sim.power = 'super'
      player.h = SUPER_H
    }
    player.x = col * TILE
    player.y = row * TILE - player.h
    p.wait(2)
    return p
  }

  /** The longest run of neighbouring frames for which `good` holds. */
  function widest(to: number, good: (n: number) => boolean): number {
    let best = 0
    let now = 0
    for (let n = 0; n <= to; n++) {
      now = good(n) ? now + 1 : 0
      best = Math.max(best, now)
    }
    return best
  }

  it.each([['small', false], ['Super', true]] as const)('%s', (_, tall) => {
    const head = (): Pilot => standing(PISTON_COL + 0.6, 28, tall)
    const windows = {
      'step 5, the Echo': widest(46, (echoAt) => works(head(), (q) => rise(q, { ...RISE, echoAt }))),
      'step 5, the jump': widest(119, (call) => works(head(), (q) => rise(q, { ...RISE, call }))),
      'step 6, after the press': widest(160, (late) => works(standing(103.5, LEDGE, tall), (q) => throughSlot(q, { late }))),
      'step 7a, from a tile and a half': widest(46, (echoAt) => works(standing(134, ROW_A, tall), (q) => rowA(q, { fromCol: BED_A[0] - 1.5, echoAt }))),
      'step 7b, the Echo': widest(46, (echoAt) => works(standing(149, BANK_A, tall), (q) => rowB(q, { call: 175, echoAt }))),
      'step 7b, the start': widest(239, (call) => works(standing(149, BANK_A, tall), (q) => rowB(q, { call, echoAt: 26 }))),
    }
    expect(windows).toMatchInlineSnapshot(`
      {
        "step 5, the Echo": 30,
        "step 5, the jump": 71,
        "step 6, after the press": 109,
        "step 7a, from a tile and a half": 22,
        "step 7b, the Echo": 32,
        "step 7b, the start": 86,
      }
    `)
  })
})
