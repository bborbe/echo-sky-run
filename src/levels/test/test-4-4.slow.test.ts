import { describe, expect, it } from 'vitest'
import { overlaps } from '../../game/enemies.ts'
import type { SimState } from '../../game/sim.ts'
import { METER_MAX, TILE } from '../../physics/constants.ts'
import { BELT, BLOCK_ROW, FLOOD, FLOOR, FOOT, GALLERY, GATE, LEDGE, LIFT, LOCH, RIM, SHAFT, STAIR } from './test-4-4.level.ts'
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
const AT_STREAM = { from: [85.5, FLOOR], cols: [74.5, 101], clock: true, goal: behindGate } as const
const ON_RIM = { from: [113.8, RIM], cols: [111.5, 136], clock: true, goal: standsBy(FLOOD.far, RIM) } as const

describe('4-4 cannot be cheated: a random search over key presses finds no way', () => {
  it('step 1: with no Echo the search finds no way up to the ledge, while with an Echo it does', () => {
    const goal = standsBy(SHAFT.end, FLOOR)
    expect(found({ from: [5, FOOT], cols: [0, 20], echoes: 0, goal })).toBe(false)
    expect(found({ from: [5, FOOT], cols: [0, 20], goal })).toBe(true)
  }, 400_000)

  it('steps 3 and 4: with no Echo the search finds no way out of the chimney or the stream, while with an Echo it does', () => {
    const chimney = standsBy(LIFT.ledge, LEDGE)
    expect(found({ from: [29, FLOOR], cols: [27.5, 52], echoes: 0, clock: true, goal: chimney })).toBe(false)
    expect(found({ from: [29, FLOOR], cols: [27.5, 52], clock: true, goal: chimney })).toBe(true)
    const stream = standsBy(LOCH.end, FLOOR)
    expect(found({ from: [LOCH.bank + 1, LOCH.level], cols: [LOCH.bank - 0.5, 74], echoes: 0, goal: stream })).toBe(false)
    expect(found({ from: [LOCH.bank + 1, LOCH.level], cols: [LOCH.bank - 0.5, 74], goal: stream })).toBe(true)
  }, 400_000)

  it('step 2: with the door shut the search finds no way through it, while with the door working it does', () => {
    const past = ({ player: p }: SimState): boolean => p.x > (BELT.door + 1) * TILE
    expect(found({ from: [18, FLOOR], cols: [12, 31], shut: true, goal: past })).toBe(false)
    expect(found({ from: [18, FLOOR], cols: [12, 31], goal: past })).toBe(true)
  }, 400_000)

  it('step 6: with no Echo on the switch the search finds no way through the gate', () => {
    const onSwitch = ({ field, switches }: SimState): boolean => field.echoes.some((e) => overlaps(e, switches.switches[0]))
    expect(found({ ...AT_STREAM, echoes: 0 })).toBe(false)
    expect(found({ ...AT_STREAM, foul: onSwitch }, 2 * STEPS)).toBe(false)
    expect(found(AT_STREAM, 4 * STEPS)).toBe(true)
  }, 400_000)

  it('step 8: with no Echo the search finds no way to the flag, while with one it does', () => {
    expect(found({ ...ON_RIM, echoes: 0 })).toBe(false)
    expect(found(ON_RIM, 4 * STEPS)).toBe(true)
  }, 400_000)

  // From the block and from the rim he has a fresh Echo. In the air it is no way to the flag, whenever he presses.
  it('step 8: with no Echo that has lain on the water past the eel the search finds no way to the flag', () => {
    const ridden = ({ field }: SimState): boolean => field.echoes.some((e) => e.y > RIM * TILE - 5 && e.x + e.w > (FLOOD.eel + 1) * TILE)
    expect(found({ ...ON_RIM, foul: ridden }, 4 * STEPS)).toBe(false)
  }, 400_000)

  it('step 8: no press from the block, walking or sprinting off it, with any jump, leads to the flag', () => {
    let placed = 0
    for (const run of [false, true]) {
      for (const tall of [false, true]) {
        for (const jump of [false, true]) {
          for (const lip of [120.1, 120.6, 120.95]) {
            for (let press = 0; press < 40; press++) {
              for (const pause of [0, 4, 10]) {
                const p = standing(FLOOD.block + 0.1, BLOCK_ROW, tall, run)
                if (run) p.sim.player.meter = METER_MAX
                p.until('the edge', () => p.col >= lip, () => ({ right: true, sprint: run }), 60)
                for (let t = 0; t < press; t++) p.step({ right: true, sprint: run, jump, jumpPressed: jump && t === 0 })
                // In the water it would be a ride past the eel, on a fresh Echo.
                if (p.row >= RIM - 0.4) break
                // Let go of the jump key first, so the press that follows is one a person can make.
                p.step({ right: true, sprint: run })
                const before = p.echoes.length
                p.step({ right: true, sprint: run, echoPressed: true })
                if (p.echoes.length > before) placed += 1
                p.wait(pause)
                for (let t = 0; t < 120 && p.row < RIM + 1; t++) p.step({ right: true, sprint: run, jump: t % 40 < 30, jumpPressed: t % 40 === 0 })
                expect(p.onSolid && p.col > FLOOD.end, `press ${press} from ${lip}`).toBe(false)
              }
            }
          }
        }
      }
    }
    // The presses that placed an Echo, counted: a grid whose presses are all refused proves nothing.
    expect(placed).toBeGreaterThan(700)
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
