import { describe, expect, it } from 'vitest'
import { createSim } from '../../game/sim.ts'
import { SUPER_H, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { BANK_A, DRAFT_BANK, DRAFT_BANK_ROW, EXIT, EXIT_ROW, GROUND, LEDGE, LEDGE_COL, LEVEL_ROWS, PISTON_COL, ROW_A, WALL_A } from './test-4-3.level.ts'
import { Pilot, RISE, RULES, feedDraft, lastRide, overBlock, rise, works } from './test-4-3-player.ts'
import { hunt } from './test-4-3-search.ts'

// What must not be possible in level 4-3's grey room, tried by a search over key presses with a full sprint.
// A search that finds nothing is no proof, so each one has its control: the same search gets there with what
// the step is about.

const STEPS = 1_000_000
const STEP_5 = { from: [66, GROUND], cols: [58, 80], goal: [LEDGE_COL - 1, LEDGE] } as const
const STEP_5B = { from: [77, LEDGE], cols: [74, 101], goal: [DRAFT_BANK[0], DRAFT_BANK_ROW] } as const
const STEP_6 = { from: [101.2, LEDGE], cols: [101, 117], goal: [EXIT, EXIT_ROW] } as const
const STEP_7 = { from: [125, ROW_A], cols: [116, 149], goal: [WALL_A, BANK_A] } as const

describe('4-3 cannot be cheated', () => {
  // Two Echoes, one above the other, do reach the ledge without the piston: he goes back to the floor for a
  // fresh charge while the first one still hangs there.
  it('step 5: not without an Echo, and not without the piston on one Echo', () => {
    expect(hunt({ ...STEP_5, echoes: 0, steps: STEPS })).toBeNull()
    expect(hunt({ ...STEP_5, echoes: 1, without: 'p', steps: STEPS })).toBeNull()
    expect(hunt({ ...STEP_5, from: [PISTON_COL + 0.6, 28], echoes: 1, steps: STEPS })).not.toBeNull()
  })

  it.each([['step 5b', STEP_5B], ['step 6', STEP_6], ['step 7', STEP_7]] as const)('%s: not without an Echo', (_, step) => {
    for (const start of [1, 2, 4]) expect(hunt({ ...step, echoes: 0, start, steps: STEPS })).toBeNull()
    expect(hunt({ ...step, steps: STEPS })).not.toBeNull()
  })
})

describe('a late player, frame by frame', () => {
  function standing(col: number, row: number, tall: boolean): Pilot {
    // Without the flags, which would make a small Pip Super on his way.
    const p = new Pilot(false, createSim(parseLevel(LEVEL_ROWS.map((r) => r.replaceAll('C', '.'))), undefined, RULES))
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
      'step 5b, the Echo': widest(46, (echoAt) => works(standing(78, LEDGE, tall), (q) => feedDraft(q, { echoAt }))),
      'step 6, the Echo': widest(46, (echoAt) => works(standing(101.2, LEDGE, tall), (q) => overBlock(q, { echoAt }))),
      'step 6, the hop onto the block': widest(200, (wait) => works(standing(101.2, LEDGE, true), (q) => overBlock(q, { wait }))),
      'step 7, the Echo': widest(46, (echoAt) => works(standing(128.5, ROW_A, tall), (q) => lastRide(q, { echoAt }))),
    }
    for (const [what, wide] of Object.entries(windows)) expect(wide, what).toBeGreaterThanOrEqual(20)
    expect(windows).toMatchObject({ 'step 5, the Echo': 30, 'step 5, the jump': 71, 'step 6, the Echo': 20 })
  })
})
