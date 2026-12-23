import { describe, expect, it } from 'vitest'
import { overlaps } from '../../game/enemies.ts'
import type { SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { BELT, FLOOD, FLOOR, FOOT, GALLERY, GATE, HALL, PIT, RIM, ROOF_SHAFT, SHAFT, STAIR } from './test-4-4.level.ts'
import { allPlaces, playOn, standing } from './test-4-4-player.ts'
import { hunt, type Hunt } from './test-4-4-search.ts'

// What must not be possible in level 4-4's room, tried by a search over key presses with a full sprint. A search
// that finds nothing is no proof, so steps 5 and 7 have their control: with all he may use, the same search gets there.

const STEPS = 250_000
/** Standing on the map's ground from this column on, on this row or higher. */
const standsBy = (col: number, row: number) => ({ player: p }: SimState): boolean => p.grounded && !p.onPlatform && p.x > (col - 0.7) * TILE && p.y + p.h <= row * TILE
/** One search for small Pip, one for Super, each from two seeds. True when any of them gets there. */
const found = (h: Omit<Hunt, 'steps' | 'tall' | 'seed'>, steps = STEPS): boolean =>
  [false, true].some((tall) => [1, 2].some((seed) => hunt({ ...h, tall, seed, steps }) !== null))

const behindGate = ({ player: p }: SimState): boolean => p.x < (GATE - 0.8) * TILE && p.x >= STAIR.from * TILE && p.y + p.h <= GALLERY * TILE && p.y > HALL * TILE
const AT_STREAM = { from: [63.5, FLOOR], cols: [62, 95], clock: true, goal: behindGate } as const
const ON_RIM = { from: [101.5, RIM], cols: [92, 126], clock: true, goal: standsBy(FLOOD.far, RIM) } as const

describe('4-4 cannot be cheated', () => {
  it('steps 1 and 4: not without an Echo', () => {
    expect(found({ from: [5, FOOT], cols: [0, 20], echoes: 0, goal: standsBy(SHAFT.end, FLOOR) })).toBe(false)
    expect(found({ from: [47, FLOOR], cols: [44.5, 63], echoes: 0, clock: true, goal: standsBy(PIT.end, FLOOR) })).toBe(false)
  }, 400_000)

  it('step 2: not through the door while it is shut', () => {
    expect(found({ from: [18, FLOOR], cols: [12, 31], shut: true, goal: ({ player: p }) => p.x > (BELT.door + 1) * TILE })).toBe(false)
  }, 400_000)

  it('step 5: not without an Echo on the switch', () => {
    const onSwitch = ({ field, switches }: SimState): boolean => field.echoes.some((e) => overlaps(e, switches.switches[0]))
    expect(found({ ...AT_STREAM, echoes: 0 })).toBe(false)
    expect(found({ ...AT_STREAM, foul: onSwitch }, 2 * STEPS)).toBe(false)
    expect(found(AT_STREAM, 4 * STEPS)).toBe(true)
  }, 400_000)

  it('step 7: not on foot, and not with one Echo for the roof and the flood together', () => {
    expect(found({ ...ON_RIM, from: [91, HALL], cols: [88, 126], echoes: 0, goal: standsBy(ROOF_SHAFT.end, RIM) })).toBe(false)
    expect(found({ ...ON_RIM, echoes: 0 })).toBe(false)
    expect(found({ ...ON_RIM, from: [91, HALL], cols: [88, 126], echoes: 1 }, 2 * STEPS)).toBe(false)
    expect(found(ON_RIM, 4 * STEPS)).toBe(true)
  }, 400_000)
})

describe('no dead end', () => {
  it('leads from every place he can stand on or swim in to the flag, small and Super', () => {
    const places = allPlaces()
    expect(places.length).toBeGreaterThan(200)
    for (const { col, row, water } of places) {
      // Right beside the bot he may lose a life.
      if (row === FLOOR && col > 35 && col < 41) continue
      for (const tall of [false, true]) {
        const p = standing(col + 0.1, water ? row + 0.2 : row, tall)
        playOn(p, { run: false, coins: false })
        expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
      }
    }
  }, 200_000)
})
