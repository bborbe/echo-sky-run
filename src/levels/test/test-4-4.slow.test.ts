import { describe, expect, it } from 'vitest'
import { overlaps } from '../../game/enemies.ts'
import { createSim, type SimState } from '../../game/sim.ts'
import { METER_MAX, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { BELT, FLOOD, FLOOR, GATE, HALL, LEVEL_ROWS, LOFT, PIT, RIM } from './test-4-4.level.ts'
import { Pilot, RULES, allPlaces, playOn, standing } from './test-4-4-player.ts'
import { hunt, type Hunt } from './test-4-4-search.ts'

// What must not be possible in level 4-4's grey room, tried by a search over key presses with a full sprint.
// A search that finds nothing is no proof, so each step has its control: with all he may use, the same search
// gets there.

const STEPS = 400_000
/** Standing on the map's ground from this column on, on this row or higher. */
const standsBy = (col: number, row: number) => ({ player: p }: SimState): boolean => p.grounded && !p.onPlatform && p.x > (col - 0.7) * TILE && p.y + p.h <= row * TILE
/** One search for small Pip, one for Super, each from two seeds. True when any of them gets there. */
const found = (h: Omit<Hunt, 'steps' | 'tall' | 'seed'>, steps = STEPS): boolean =>
  [false, true].some((tall) => [1, 2].some((seed) => hunt({ ...h, tall, seed, steps }) !== null))

const ON_RIM = { from: [118.5, RIM], cols: [96, 141], clock: true, goal: standsBy(FLOOD.far, RIM) } as const
const IN_HALL = { from: [107, HALL], cols: [92, 141], clock: true, goal: standsBy(FLOOD.far, RIM) } as const
const AT_STREAM = { from: [84.4, FLOOR], cols: [83, 99.3], clock: true, goal: standsBy(GATE + 1, HALL) } as const

describe('4-4 cannot be cheated', () => {
  it('step 7: not on foot, and not with one Echo for the roof and the flood together', () => {
    expect(found({ ...IN_HALL, echoes: 0, goal: ({ player: p }) => p.y + p.h <= RIM * TILE })).toBe(false)
    expect(found({ ...ON_RIM, echoes: 0 })).toBe(false)
    expect(found({ ...IN_HALL, echoes: 1 }, 3 * STEPS)).toBe(false)
    expect(found({ ...ON_RIM }, 4 * STEPS)).toBe(true)
  }, 400_000)

  it('step 7: not without an Echo left before the bar, and not without one on the water past the eel', () => {
    const before = ({ field }: SimState): boolean => field.echoes.some((e) => e.life === 239 && e.x + 16 <= FLOOD.bar * TILE)
    const ridden = ({ field }: SimState): boolean => field.echoes.some((e) => e.y > RIM * TILE - 5 && e.x > FLOOD.eel * TILE)
    expect(found({ ...ON_RIM, foul: before }, 3 * STEPS)).toBe(false)
    expect(found({ ...ON_RIM, foul: ridden }, 3 * STEPS)).toBe(false)
  }, 400_000)

  it('step 5: not without an Echo on the switch', () => {
    const onSwitch = ({ field, switches }: SimState): boolean => field.echoes.some((e) => overlaps(e, switches.switches[0]))
    expect(found({ ...AT_STREAM, echoes: 0 })).toBe(false)
    expect(found({ ...AT_STREAM, foul: onSwitch }, 2 * STEPS)).toBe(false)
    expect(found(AT_STREAM, 5 * STEPS)).toBe(true)
  }, 400_000)

  it('no timed door while it is shut, from either side', () => {
    for (const [col, row, from, back, cols] of [
      [BELT.first, LOFT, 20, 27, [14, 45]],
      [BELT.door, FLOOR, 30, 39.5, [26, 50]],
      [PIT.end, FLOOR, 66, 83, [62, 89]],
    ] as const) {
      const start = col === BELT.door ? FLOOR + 1 : row
      expect(found({ from: [from, start], cols, clock: true, shut: true, goal: ({ player: p }) => p.x > (col + 1) * TILE }), `into ${col}`).toBe(false)
      expect(found({ from: [back, row], cols, clock: true, shut: true, goal: ({ player: p }) => p.x < (col - 0.8) * TILE }), `back through ${col}`).toBe(false)
    }
    expect(found({ from: [30, FLOOR + 1], cols: [26, 50], clock: true, goal: standsBy(BELT.door + 1, FLOOR) })).toBe(true)
    expect(found({ from: [66, FLOOR], cols: [62, 89], clock: true, goal: standsBy(PIT.end + 1, FLOOR) }, 4 * STEPS)).toBe(true)
  }, 400_000)

  it('step 4: not without an Echo', () => {
    expect(found({ from: [68, FLOOR], cols: [62, 84], clock: true, without: 'W', echoes: 0, goal: standsBy(PIT.end, FLOOR) })).toBe(false)
  }, 400_000)

  // A jump, an Echo in the air and a second jump are the game's own first move, and nothing forbids them here. The
  // fan has to be the easy way all the same. The door is out, so only the width counts.
  it('step 4: without the fan one careful try in five gets over, and one sprint in two at most', () => {
    const map = parseLevel(LEVEL_ROWS.map((row) => row.replace(/[EW]/g, '.')))
    const over = (run: boolean): number => {
      let there = 0
      let tries = 0
      for (let echoAt = 2; echoAt < 44; echoAt += 2) {
        for (const hold of [8, 20, 30]) {
          for (const pause of [1, 6, 12]) {
            for (const lip of [0.2, 0.8]) {
              tries += 1
              const p = new Pilot(run, createSim(map, undefined, RULES))
              const { player } = p.sim
              if (run) player.meter = METER_MAX
              player.x = 66 * TILE
              player.y = FLOOR * TILE - player.h
              p.pass(PIT.from - lip)
              for (let t = 0; t <= echoAt; t++) p.step({ right: true, sprint: run, jump: t < hold, jumpPressed: t === 0, echoPressed: t === echoAt })
              if (p.echoes.length === 0) continue
              p.wait(pause)
              for (let t = 0; t < 200 && !p.onSolid; t++) p.step({ right: true, sprint: run, jump: true, jumpPressed: t === 0 })
              if (p.sim.deaths === 0 && standsBy(PIT.end, FLOOR)(p.sim)) there += 1
            }
          }
        }
      }
      return there / tries
    }
    expect(over(false)).toBeLessThan(0.2)
    expect(over(true)).toBeLessThan(0.5)
  }, 60_000)
})

describe('no dead end', () => {
  it('leads from every place he can stand on or swim in to the flag, small and Super', () => {
    // Beside the bot he may lose a life, and so he does behind the bar without his Echo.
    const lost = (col: number, row: number): boolean => (row === FLOOR && col > 50 && col < 60) || (row >= RIM && row <= RIM + 2 && col > FLOOD.bar && col < FLOOD.end)
    const places = allPlaces()
    expect(places.length).toBeGreaterThan(180)
    for (const { col, row, water } of places) {
      for (const tall of [false, true]) {
        if (lost(col, row)) continue
        const p = standing(col + 0.1, water ? row + 0.2 : row, tall)
        playOn(p, { run: false, coins: false })
        expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
      }
    }
  }, 200_000)
})
