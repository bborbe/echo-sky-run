import { describe, expect, it } from 'vitest'
import { SUPER_H, TILE } from '../../physics/constants.ts'
import { BANK_A, BELT_B, BOARD, BOARD_ROW, GROUND, LAST_BANK, LAST_ROW, LEDGE, LEDGE_COL, PISTON_COL, ROW_A, SHAFT, SHAFT_TOP, WALL_A } from './test-4-3.level.ts'
import { Pilot, RISE, downAgain, mount, overFirst, overLast, rise, rowA, rowB, rowBAgain, sendAlone, works } from './test-4-3-player.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { hunt } from './test-4-3-search.ts'

// What must not be possible in level 4-3's grey room, tried by a search over key presses with a full sprint.
// A search that finds nothing is no proof, so each one has its control: the same search gets there with what
// the step is about.

const STEPS = 1_000_000
const STEP_5 = { from: [78, GROUND], cols: [72, 93], goal: [LEDGE_COL - 1, LEDGE] } as const
const STEP_6 = { from: [91.4, LEDGE], cols: [86, 106], goal: [SHAFT + 1, SHAFT_TOP] } as const
const ROW_7A = { from: [124, ROW_A], cols: [110, 145], goal: [WALL_A, BANK_A] } as const
const ROW_7B = { from: [141, BANK_A], cols: [140, 175], goal: [LAST_BANK, LAST_ROW] } as const

describe('4-3 cannot be cheated', () => {
  // Two Echoes, one above the other, do reach the ledge without the piston: he goes back to the floor for a
  // fresh charge while the first one still hangs there.
  it('step 5: not without an Echo, and not without the piston on one Echo', () => {
    expect(hunt({ ...STEP_5, echoes: 0, steps: STEPS })).toBeNull()
    expect(hunt({ ...STEP_5, echoes: 1, without: 'p', steps: STEPS })).toBeNull()
    expect(hunt({ ...STEP_5, from: [PISTON_COL + 0.6, 28], echoes: 1, steps: STEPS })).not.toBeNull()
  })

  // It need not go over the blades: he can leave it between them while they are in, and a sprinter jumps high enough
  // from one that slid along below them. It always is the Echo on the belt that is his step.
  it('step 6: not without an Echo that lies across the shaft, however many others he leaves', () => {
    for (const start of [1, 2, 4]) {
      expect(hunt({ ...STEP_6, echoes: 0, start, steps: STEPS })).toBeNull()
      expect(hunt({ ...STEP_6, noEchoAt: SHAFT, start, steps: STEPS })).toBeNull()
      expect(hunt({ ...STEP_6, start, steps: STEPS })).not.toBeNull()
    }
  })

  // Its wall is as high as six tiles, so nobody passes the row without an Echo, even with every blade gone. In 7b a
  // sprinter can jump into the bed while the blades are in and run on; that is why 7a comes first.
  it('step 7a: not on foot, nor by jumps from the belt, even with every blade out of the room', () => {
    for (const start of [1, 2, 3]) expect(hunt({ ...ROW_7A, echoes: 0, without: 'z', start, steps: STEPS })).toBeNull()
    expect(hunt({ ...ROW_7A, steps: STEPS })).not.toBeNull()
  })

  it('step 7b: no walker gets across without an Echo', () => {
    for (const start of [1, 2, 3]) expect(hunt({ ...ROW_7B, echoes: 0, walks: true, start, steps: STEPS })).toBeNull()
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

  /** On the Echo of step 7b, held where it takes him. */
  const onEcho = (tall: boolean, echoAt: number): Pilot => {
    const p = standing(142.3, BANK_A, tall)
    mount(p, BELT_B[0] - 0.9, echoAt)
    return p
  }
  const copy = (p: Pilot): Pilot => new Pilot(p.run, cloneSim(p.sim))
  /** How many neighbouring frames in the ride `go` works on, from getting on it to its end. */
  function frames(p: Pilot, go: (q: Pilot) => void): number {
    let best = 0
    let now = 0
    for (let f = 0; f < 240; f++) {
      now = works(copy(p), go) ? now + 1 : 0
      best = Math.max(best, now)
      const echo = p.sim.field.echoes[0]
      if (echo === undefined) break
      p.step(p.sim.player.onPlatform ? p.steer(echo.x + 10) : {})
    }
    return best
  }

  it.each([['small', false], ['Super', true]] as const)('%s', (_, tall) => {
    const head = (): Pilot => standing(PISTON_COL + 0.6, 28, tall)
    const onBoard = (): Pilot => {
      const p = onEcho(tall, 24)
      p.whenClear('the first saw', (q) => overFirst(q), 240, () => p.steer((p.sim.field.echoes[0]?.x ?? 0) + 10))
      return p
    }
    const below = (): Pilot => {
      const p = onBoard()
      p.whenClear('the Echo', (q) => downAgain(q))
      return p
    }
    const windows = {
      'step 5, the Echo': widest(46, (echoAt) => works(head(), (q) => rise(q, { ...RISE, echoAt }))),
      'step 5, the jump': widest(119, (call) => works(head(), (q) => rise(q, { ...RISE, call }))),
      // The flag before it makes him Super; small he rides through on the Echo.
      'step 6, the Echo': widest(46, (echoAt) => works(standing(91.4, LEDGE, tall), (q) => sendAlone(q, { echoAt }))),
      'step 6, off the Echo': widest(160, (late) => works(standing(91.4, LEDGE, true), (q) => sendAlone(q, { late }))),
      'step 7a, the Echo': widest(46, (echoAt) => works(standing(126.5, ROW_A, tall), (q) => rowA(q, { echoAt }))),
      'step 7b, the Echo': widest(46, (echoAt) => works(standing(142.3, BANK_A, tall), (q) => rowB(q, { echoAt }))),
      'step 7b, the first hop': frames(onEcho(tall, 24), (q) => overFirst(q)),
      'step 7b, the first hop, right held to the post': frames(onEcho(tall, 24), (q) => overFirst(q, true)),
      'step 7b, down on the Echo': frames(onBoard(), (q) => downAgain(q)),
      'step 7b, down on the Echo, right held': frames(onBoard(), (q) => downAgain(q, true)),
      'step 7b, the last hop': frames(below(), overLast),
      'step 7b, a fresh Echo from the board': widest(48, (echoAt) => works(standing(BOARD[0] + 0.2, BOARD_ROW, tall), (q) => rowBAgain(q, echoAt))),
    }
    for (const [what, wide] of Object.entries(windows)) expect(wide, what).toBeGreaterThanOrEqual(20)
    // The two hops count the whole ride: with the blade in he may go at any time.
    expect(windows).toMatchObject({
      'step 5, the Echo': 30,
      'step 5, the jump': 71,
      'step 6, the Echo': 20,
      'step 6, off the Echo': 104,
      'step 7a, the Echo': 30,
      'step 7b, the Echo': 30,
      'step 7b, the first hop, right held to the post': 57,
      'step 7b, down on the Echo': 58,
      'step 7b, down on the Echo, right held': 43,
      'step 7b, the last hop': 54,
      'step 7b, a fresh Echo from the board': 38,
    })
  })
})
