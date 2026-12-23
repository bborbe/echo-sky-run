import { describe, expect, it } from 'vitest'
import type { SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { Run, attempt, attemptStanding, feet, mid, standingAt, type Aim, type StandingTry, type Try } from './test-2-4-player.ts'
import { CARGO_INDEX, DOCK_ROW, MOMENT, PRACTICE } from './test-2-4.level.ts'

// The two departures of level 2-4, swept: which launches catch a ship, and which never do. Every sweep is a
// grid of key presses, so "never" means never on that grid.

const MOLE: Aim = {
  deck: { x: MOMENT.mole.from * TILE, w: (MOMENT.boxCol + MOMENT.boxCols - MOMENT.mole.from) * TILE },
  there: (sim) => sim.player.grounded && feet(sim) === DOCK_ROW * TILE && sim.player.x > MOMENT.mole.from * TILE - 12,
}
const aboard = (sim: SimState, index: number): Aim => ({ deck: sim.cargo.cargo[index], there: (s) => s.cargoRiding === index })

/** Standing on the container, far out over the channel. */
function onBox(options?: Parameters<typeof standingAt>[2]): Run {
  const run = standingAt((MOMENT.boxCol + 1) * TILE, DOCK_ROW, options)
  run.wait(220)
  return run
}
const BOX_EDGE = (MOMENT.boxCol + MOMENT.boxTiles + MOMENT.boxCols) * TILE
const DOCK_EDGE = (PRACTICE.dockEnd + 1) * TILE
const PIER_EDGE = (MOMENT.pierEnd + 1) * TILE

const BEFORE = [2, 8, 20, 60]
const ECHO_AT = [2, 8, 14, 20, 26, 32]
const LEAVE = ['step', 0, 60, 120, 180, 205, 212, 218] as const

interface Caught {
  readonly try: Try
  readonly echoF: number
}

function sweep(base: Run, edge: number, aim: (sim: SimState) => Aim, echo: Try['echo'], leaves: readonly Try['leave'][] = LEAVE): { tries: number; caught: Caught[] } {
  const caught: Caught[] = []
  let tries = 0
  for (const sprint of [false, true]) {
    for (const before of BEFORE) {
      for (const echoAt of echo === 'none' ? [0] : ECHO_AT) {
        for (const leave of echo === 'none' ? [0] : leaves) {
          tries += 1
          const run = new Run(cloneSim(base.sim))
          const t: Try = { echo, sprint, jumpAt: edge - before, echoAt, leave }
          const got = attempt(run, t, aim(run.sim))
          if (got !== null) caught.push({ try: t, echoF: got.echoF })
        }
      }
    }
  }
  return { tries, caught }
}

const SPOTS = [
  ['the tender, from the dock', (o?: Parameters<typeof standingAt>[2]) => standingAt(mid(121), DOCK_ROW, o), DOCK_EDGE, CARGO_INDEX.tender],
  ['the ship, from the container', onBox, BOX_EDGE, CARGO_INDEX.ship],
] as const

describe.each(SPOTS)('%s', (_name, from, edge, ship) => {
  it.each([[false, false], [false, true], [true, false], [true, true]])('is never caught by a plain jump or a standing Echo (big %s, run meter full %s)', (tall, full) => {
    const base = from({ tall, full })
    for (const echo of ['none', 'standing'] as const) {
      const { tries, caught } = sweep(base, edge, (s) => aboard(s, ship), echo)
      expect(tries).toBeGreaterThan(5)
      expect(caught, echo).toEqual([])
    }
  })

  // Known gap: jumping off a slow Echo at once, or out of a jump at a full sprint, can still reach her. Whoever
  // rides a slow Echo and waits to come over her deck never does, and without the sprint jump nor does anybody
  // who stays on it for a second.
  it('is never caught by a slow Echo he rides, only by some quick jumps off one', () => {
    const { tries, caught } = sweep(from({ full: true }), edge, (s) => aboard(s, ship), 'slow')
    process.stdout.write(`slow: ${caught.length} of ${tries}\n`)
    expect(caught.filter((c) => c.try.leave === 'step' || (!c.try.sprint && c.try.leave >= 60))).toEqual([])
    expect(caught.length / tries).toBeLessThan(0.15)
  })

  // The run key held throughout: a jump, braked to a stop in the air, an Echo at every height, a wait of any
  // length on it, a run over it and a jump off its far end.
  it('is never caught off a standing Echo he comes down on, whatever its height and however long he waits', () => {
    const base = from({ full: true })
    const caught: StandingTry[] = []
    let tries = 0
    for (let before = -4; before <= 60; before += 4) {
      for (let brakeAt = 0; brakeAt <= 30; brakeAt += 2) {
        for (const waitF of [0, 2, 5, 10, 30, 90]) {
          tries += 1
          const t = { before, brakeAt, waitF }
          if (attemptStanding(new Run(cloneSim(base.sim)), edge, t, (s) => s.cargoRiding === ship)) caught.push(t)
        }
      }
    }
    expect(tries).toBeGreaterThan(1500)
    expect(caught).toEqual([])
  })

  // Known gap at the practice: an Echo left standing over the dock's very end as a step, a run-up of its own,
  // a sprint jump up onto it and another off it. The container is too short for that run-up.
  it('is caught off a standing Echo set up as a step hardly ever, and the ship never', () => {
    const base = from({ full: true })
    let caught = 0
    let tries = 0
    for (let before = 4; before <= 116; before += 8) {
      for (const brakeAt of [0, 4, 8, 12, 16, 20]) {
        for (const runUp of ship === CARGO_INDEX.ship ? [80, 100, 120] : [80, 110, 140, 170]) {
          for (let under = -10; under <= 70; under += 10) {
            tries += 1
            if (attemptStanding(new Run(cloneSim(base.sim)), edge, { before, brakeAt, waitF: 0, again: { runUp, under } }, (s) => s.cargoRiding === ship)) caught += 1
          }
        }
      }
    }
    process.stdout.write(`standing step: ${caught} of ${tries}\n`)
    if (ship === CARGO_INDEX.ship) expect(caught).toBe(0)
    else expect(caught / tries).toBeLessThan(0.02)
  })

  it('is caught by every fast Echo he steps off over her deck, in 180 frames after a jump within a tile of the edge', () => {
    for (const full of [false, true]) {
      for (const tall of [false, true]) {
        const { caught } = sweep(from({ full, tall }), edge, (s) => aboard(s, ship), 'fast', ['step'])
        const slowest = Math.max(...caught.filter((c) => edge - c.try.jumpAt <= 20).map((c) => c.echoF))
        const all = Math.max(...caught.map((c) => c.echoF))
        process.stdout.write(`fast: big ${tall} full ${full}: ${caught.length} caught, ${slowest} frames within a tile of the edge, ${all} at worst\n`)
        for (const sprint of [false, true]) {
          for (const echoAt of [2, 8, 14, 20]) {
            expect(caught.filter((c) => c.try.sprint === sprint && c.try.echoAt === echoAt).length, `sprint ${sprint} echo ${echoAt}`).toBeGreaterThanOrEqual(BEFORE.length - 1)
          }
        }
        expect(slowest).toBeLessThanOrEqual(180)
      }
    }
  })
})

describe('the way out over the channel', () => {
  it.each([false, true])('no plain jump and no standing Echo reaches the mole (run meter full %s)', (full) => {
    for (const echo of ['none', 'standing'] as const) {
      expect(sweep(standingAt(mid(184), DOCK_ROW, { full }), PIER_EDGE, () => MOLE, echo).caught, echo).toEqual([])
    }
  })

  it('no Echo from the pier reaches the ship past the container', () => {
    const base = standingAt(mid(184), DOCK_ROW, { full: true })
    for (const echo of ['slow', 'fast'] as const) {
      expect(sweep(base, PIER_EDGE, (s) => aboard(s, CARGO_INDEX.ship), echo).caught, echo).toEqual([])
    }
  })
})
