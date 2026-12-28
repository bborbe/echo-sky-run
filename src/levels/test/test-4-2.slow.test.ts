import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../../echo/echo.ts'
import { overlaps } from '../../game/enemies.ts'
import { createSim, type SimState } from '../../game/sim.ts'
import { METER_MAX, PLAYER_W, SUPER_H, TILE } from '../../physics/constants.ts'
import { simRulesFor } from '../sim-rules.ts'
import { BRINK, DECK, FIRST, GATES, GROUND, LAST, LEDGE, STREAM } from './test-4-2.level.ts'
import { MAP, Pilot, allPlaces, leadsOn } from './test-4-2-player.ts'
import { hunt, type Hunt } from './test-4-2-search.ts'

// What must not be possible in level 4-2's grey room, tried by a search over key presses with a full
// sprint. A search that finds nothing is no proof, so each step has its control: with all he may use, the
// same search gets there. Proven is one thing only, that the level cannot be finished without an Echo: by the
// map, in `level4-2.test.ts`.

/** The shipped level's rules (the room's own plus `wholeGhostPresses`), passed explicitly to every search here. */
const SHIPPED = simRulesFor('4-2')
const STEPS = 400_000
const past = (col: number) => (sim: SimState): boolean => sim.player.x > col * TILE
const touches = (n: number) => ({ player: p, switches }: SimState): boolean => overlaps({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, switches.switches[n])
const standsBy = (col: number, row: number) => ({ player: p }: SimState): boolean => p.grounded && !p.onPlatform && p.x + PLAYER_W > col * TILE && p.y + p.h <= row * TILE

/** One search for small Pip, one for Super, each from two seeds. True when any of them gets there. */
const found = (h: Omit<Hunt, 'steps' | 'tall' | 'seed' | 'rules'>, steps = STEPS): boolean =>
  [false, true].some((tall) => [1, 2].some((seed) => hunt({ ...h, tall, seed, steps, rules: SHIPPED }) !== null))

const POOL_ROOM = { from: [59, DECK], cols: [57, 78] } as const
/** From the ledge behind the pit, the highest place he can set out from. */
const LAST_ROOM = { from: [BRINK.far + 0.2, LEDGE], cols: [BRINK.far, 164] } as const

describe('4-2 cannot be cheated', () => {
  it.each([['step 4', POOL_ROOM, 0], ['step 7', LAST_ROOM, 1]] as const)('%s: no switch on foot or by swimming, no gate without an Echo', (_, room, n) => {
    expect(found({ ...room, echoes: 0, goal: touches(n) })).toBe(false)
    expect(found({ ...room, echoes: 0, goal: past(GATES[n] + 1) })).toBe(false)
  })

  it.each([['step 4', POOL_ROOM, 0], ['step 7', LAST_ROOM, 1]] as const)('%s: no Echo opens the gate but one the updraft has lifted, however many he leaves', (_, room, n) => {
    expect(found({ ...room, without: '^', goal: past(GATES[n] + 1) })).toBe(false)
    expect(found({ ...room, goal: past(GATES[n] + 1) }, 4 * STEPS)).toBe(true)
  })

  it('step 7: without a sprint he cannot swim past the eel, leave the Echo there and be back in time', () => {
    const beyond = ({ field }: SimState): boolean => field.echoes.some((e) => e.life >= ECHO_LIFE_F - 2 && e.x < LAST.eel * TILE)
    expect(found({ ...LAST_ROOM, run: false, foul: beyond, goal: past(GATES[1] + 1) }, 3 * STEPS)).toBe(false)
  })

  it('step 2: only an Echo left in the water gets him up the wall', () => {
    const room = { from: [21, GROUND], cols: [20, 46], goal: standsBy(FIRST.end, DECK) } as const
    const dry = ({ field }: SimState): boolean => field.echoes.some((e) => e.y > GROUND * TILE - 5)
    expect(found({ ...room, echoes: 0 })).toBe(false)
    expect(found({ ...room, foul: dry })).toBe(false)
    expect(found(room, 2 * STEPS)).toBe(true)
  })

  it('step 6: not without an Echo', () => {
    const room = { from: [122, STREAM], cols: [116, 143], goal: standsBy(BRINK.far, LEDGE) } as const
    // The bank to the ledge at a full sprint, with the fan at every point of its clock.
    expect(found({ ...room, echoes: 0 }, 4 * STEPS)).toBe(false)
    expect(found(room)).toBe(true)
  })

  // An Echo left while he falls is a step to jump out from: the game's own first move. It must not be the easy way.
  it('step 6: an Echo left while falling into the pit saves next to nobody who walks, and one sprinter in ten', () => {
    const saved = (run: boolean, tall: boolean): number => {
      let there = 0
      let tries = 0
      for (let echoAt = 0; echoAt < 40; echoAt++) {
        for (let pause = 1; pause < 16; pause += 2) {
          for (const hold of [12, 30]) {
            tries += 1
            const p = new Pilot(run, createSim(MAP, undefined, SHIPPED))
            const { player } = p.sim
            if (tall) {
              p.sim.power = 'super'
              player.h = SUPER_H
            }
            if (run) player.meter = METER_MAX
            player.x = 118.5 * TILE
            player.y = STREAM * TILE - player.h
            p.pass(BRINK.end)
            for (let f = 0; f < echoAt; f++) p.step({ right: true, sprint: run })
            p.step({ right: true, sprint: run, echoPressed: true })
            if (p.echoes.length === 0) continue
            p.wait(pause)
            for (let t = 0; t < 120 && !p.onSolid; t++) p.step({ right: true, sprint: run, jump: t < hold, jumpPressed: t === 0 })
            if (standsBy(BRINK.far, STREAM)(p.sim)) there += 1
          }
        }
      }
      return (100 * there) / tries
    }
    for (const tall of [false, true]) {
      expect(saved(false, tall)).toBeLessThan(2)
      expect(saved(true, tall)).toBeLessThan(15)
    }
  })
})

describe('no dead end', () => {
  it('leads from every place he can stand on or swim in to the flag, small and Super', () => {
    const places = allPlaces()
    expect(places.length).toBeGreaterThan(300)
    for (const from of places) for (const tall of [false, true]) expect(leadsOn(from, tall, SHIPPED), `from ${from.col},${from.row}`).toBe(true)
  })
})
