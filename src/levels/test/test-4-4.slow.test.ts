import { describe, expect, it } from 'vitest'
import { overlaps } from '../../game/enemies.ts'
import type { SimState } from '../../game/sim.ts'
import { METER_MAX, TILE } from '../../physics/constants.ts'
import { BELT, BLOCK_ROW, FLOOD, FLOOR, FOOT, GALLERY, GATE, LEDGE, LIFT, LOCH, PIT, RIM, SHAFT, STAIR } from './test-4-4.level.ts'
import { allPlaces, playOn, standing } from './test-4-4-player.ts'
import { hunt, type Hunt } from './test-4-4-search.ts'

// What must not be possible in level 4-4's room, tried by a search over key presses with a full sprint. A search
// that finds nothing is no proof, so steps 6 and 8 have their control: with all he may use, the same search gets there.

const STEPS = 250_000
/** Standing on the map's ground from this column on, on this row or higher. */
const standsBy = (col: number, row: number) => ({ player: p }: SimState): boolean => p.grounded && !p.onPlatform && p.x > (col - 0.7) * TILE && p.y + p.h <= row * TILE
/** One search for small Pip, one for Super, each from two seeds. True when any of them gets there. */
const found = (h: Omit<Hunt, 'steps' | 'tall' | 'seed'>, steps = STEPS): boolean =>
  [false, true].some((tall) => [1, 2].some((seed) => hunt({ ...h, tall, seed, steps }) !== null))

/** Between the gate and the step, or on the step. */
const behindGate = ({ player: p }: SimState): boolean => p.x < (GATE - 0.8) * TILE && (p.x >= STAIR.end * TILE ? p.y + p.h <= GALLERY * TILE : p.x >= STAIR.from * TILE && p.y + p.h <= (GALLERY - 2) * TILE)
const AT_STREAM = { from: [89.5, FLOOR], cols: [75.5, 105], clock: true, goal: behindGate } as const
const ON_RIM = { from: [117.8, RIM], cols: [115.5, 140], clock: true, goal: standsBy(FLOOD.far, RIM) } as const

describe('4-4 cannot be cheated', () => {
  it('steps 1 and 5: not without an Echo', () => {
    expect(found({ from: [5, FOOT], cols: [0, 20], echoes: 0, goal: standsBy(SHAFT.end, FLOOR) })).toBe(false)
    // Out of the pit a sprint from its upper step, with the wind at his back, does get over. From the bank none does.
    const down = ({ player: p }: SimState): boolean => p.y + p.h > (FLOOR + 2.5) * TILE
    expect(found({ from: [73, FLOOR], cols: [71, 88], echoes: 0, clock: true, foul: down, goal: standsBy(PIT.end, FLOOR) })).toBe(false)
  }, 400_000)

  it('steps 3 and 4: not without an Echo', () => {
    expect(found({ from: [29, FLOOR], cols: [27.5, 52], echoes: 0, clock: true, goal: standsBy(LIFT.ledge, LEDGE) })).toBe(false)
    expect(found({ from: [LOCH.bank + 1, LOCH.level], cols: [LOCH.bank - 0.5, 74], echoes: 0, goal: standsBy(LOCH.end, FLOOR) })).toBe(false)
  }, 400_000)

  it('step 2: not through the door while it is shut', () => {
    expect(found({ from: [18, FLOOR], cols: [12, 31], shut: true, goal: ({ player: p }) => p.x > (BELT.door + 1) * TILE })).toBe(false)
  }, 400_000)

  it('step 6: not without an Echo on the switch', () => {
    const onSwitch = ({ field, switches }: SimState): boolean => field.echoes.some((e) => overlaps(e, switches.switches[0]))
    expect(found({ ...AT_STREAM, echoes: 0 })).toBe(false)
    expect(found({ ...AT_STREAM, foul: onSwitch }, 2 * STEPS)).toBe(false)
    expect(found(AT_STREAM, 4 * STEPS)).toBe(true)
  }, 400_000)

  it('step 8: not on foot', () => {
    expect(found({ ...ON_RIM, echoes: 0 })).toBe(false)
    expect(found(ON_RIM, 4 * STEPS)).toBe(true)
  }, 400_000)

  // From the block and from the rim he has a fresh Echo. In the air it is no way to the flag, whenever he presses.
  it('step 8: not without an Echo that has lain on the water past the eel', () => {
    const ridden = ({ field }: SimState): boolean => field.echoes.some((e) => e.y > RIM * TILE - 5 && e.x + e.w > (FLOOD.eel + 1) * TILE)
    expect(found({ ...ON_RIM, foul: ridden }, 4 * STEPS)).toBe(false)
  }, 400_000)

  it('step 8: no press from the block, walking or sprinting off it, with any jump, leads to the flag', () => {
    for (const run of [false, true]) {
      for (const tall of [false, true]) {
        for (const jump of [false, true]) {
          for (const lip of [124.1, 124.6, 124.95]) {
            for (let press = 0; press < 40; press++) {
              for (const pause of [0, 4, 10]) {
                const p = standing(FLOOD.block + 0.1, BLOCK_ROW, tall, run)
                if (run) p.sim.player.meter = METER_MAX
                p.until('the edge', () => p.col >= lip, () => ({ right: true, sprint: run }), 60)
                for (let t = 0; t < press; t++) p.step({ right: true, sprint: run, jump, jumpPressed: jump && t === 0 })
                // In the water it would be a ride past the eel, on a fresh Echo.
                if (p.row >= RIM - 0.4) break
                p.step({ right: true, sprint: run, jump, echoPressed: true })
                p.wait(pause)
                for (let t = 0; t < 120 && p.row < RIM + 1; t++) p.step({ right: true, sprint: run, jump: t % 40 < 30, jumpPressed: t % 40 === 0 })
                expect(p.onSolid && p.col > FLOOD.end, `press ${press} from ${lip}`).toBe(false)
              }
            }
          }
        }
      }
    }
  }, 100_000)
})

describe('no dead end', () => {
  it('leads from every place he can stand on or swim in to the flag, small and Super', () => {
    const places = allPlaces()
    expect(places.length).toBeGreaterThan(200)
    for (const { col, row, water } of places) {
      for (const tall of [false, true]) {
        const p = standing(col + 0.1, water ? row + 0.2 : row, tall)
        playOn(p, { run: false, coins: false })
        expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
      }
    }
  }, 200_000)
})
