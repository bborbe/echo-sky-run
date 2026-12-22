/**
 * The exact state key on a level with rules or forces. Two states with one key are one state to the exact
 * search, so anything that can change a later step has to be in the key: a merge of two different states
 * can hide a completion, and the search then says `unreachable` about a level that is fine.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { SAW_CUT_F, SAW_PERIOD_F } from '../game/forces.ts'
import { TIMED_DOOR_PERIOD_F } from '../game/timed-door.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { mulberry32, randomInput } from './fuzz.ts'
import type { ProfileRules } from './level.ts'
import { cloneSim, stateKey } from './reachability.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** Every force, a timed door and a coin in one closed room. */
const FORCE_ROOM = [
  '####################',
  '#..................#',
  '#....AAAA..BBB..c..#',
  '#....AAAA..BBB.....#',
  '#..~~........T.....#',
  '#..~~..............#',
  '#S.~~.....z.......F#',
  '#######>>>>##<<<####',
] as const

function simOf(rows: readonly string[], rules: ProfileRules = {}): SimState {
  return createSim(parseLevel(rows), undefined, rules)
}

function afterIdle(sim: SimState): string {
  const next = cloneSim(sim)
  stepSim(next, IDLE)
  return stateKey(next)
}

describe('the state key tells apart what a rule or a force does', () => {
  it('a momentum Echo’s speed', () => {
    const withSpeed = (vx: number): SimState => {
      const sim = simOf(['............', '............', '............', 'S.........F.', '############'], { momentumEcho: true })
      sim.field.echoes.push({ x: 64, y: 16, w: 32, h: 4, life: 200, vx })
      return sim
    }
    // The next step already differs, so the two are not one state.
    expect(afterIdle(withSpeed(1))).not.toBe(afterIdle(withSpeed(2)))
    expect(stateKey(withSpeed(1))).not.toBe(stateKey(withSpeed(2)))
  })

  it('a momentum Echo a wall stopped, from a static Echo: wind moves them differently', () => {
    const inWind = (vx?: number): SimState => {
      const sim = simOf(FORCE_ROOM, { momentumEcho: true })
      sim.field.echoes.push({ x: 88, y: 40, w: 32, h: 4, life: 200, ...(vx === undefined ? {} : { vx }) })
      return sim
    }
    expect(afterIdle(inWind(0))).not.toBe(afterIdle(inWind()))
    expect(stateKey(inWind(0))).not.toBe(stateKey(inWind()))
  })

  it('where a saw blade is in its cycle', () => {
    const atFrame = (frames: number): SimState => {
      const sim = simOf(FORCE_ROOM)
      sim.player.x = 10 * 16
      // One door period further on is the same moment for the timed door, so only the blade differs.
      sim.frames = frames
      return sim
    }
    const cutting = TIMED_DOOR_PERIOD_F * 3
    const retracted = TIMED_DOOR_PERIOD_F
    expect((cutting + 1) % SAW_PERIOD_F).toBeLessThan(SAW_CUT_F)
    expect((retracted + 1) % SAW_PERIOD_F).toBeGreaterThanOrEqual(SAW_CUT_F)
    const step = (frames: number): number => {
      const sim = atFrame(frames)
      stepSim(sim, IDLE)
      return sim.deaths
    }
    expect([step(cutting), step(retracted)]).toEqual([1, 0])
    expect(stateKey(atFrame(cutting))).not.toBe(stateKey(atFrame(retracted)))
    // The key holds the phase, not the frame: one joint period later is the same state.
    expect(stateKey(atFrame(0))).toBe(stateKey(atFrame(TIMED_DOOR_PERIOD_F * SAW_PERIOD_F)))
  })

  it('leaves the key of a level without rules or forces as it was', () => {
    const sim = simOf(['########', '#......#', '#S....F#', '########'])
    sim.field.echoes.push({ x: 32, y: 16, w: 32, h: 4, life: 200 })
    expect(stateKey(sim)).toBe('2560|5120|0|0|14|0|0|0|0|0|1|5120:2560:200||small|0||||-|0|0|16|32|0|||')
  })
})

describe('the key is exact under forces', () => {
  it.each<[string, ProfileRules]>([
    ['static Echo', {}],
    ['momentum Echo', { momentumEcho: true }],
    ['momentum Echo with goggles', { momentumEcho: true, echoBudget: 2, echoLifeF: 360 }],
  ])('every position and speed stays on the lattice: %s', (_name, rules) => {
    let moved = 0
    for (let seed = 1; seed <= 8; seed++) {
      const rand = mulberry32(seed)
      const sim = simOf(FORCE_ROOM, rules)
      let input = randomInput(rand)
      for (let frame = 0; frame < 1500 && !sim.goalReached; frame++) {
        if (frame % 8 === 0) input = randomInput(rand)
        stepSim(sim, input)
        // `stateKey` throws on a value it cannot encode exactly.
        stateKey(sim)
        moved += sim.field.echoes.filter((e) => e.prevX !== e.x).length
      }
    }
    expect(moved).toBeGreaterThan(100)
  })
})
