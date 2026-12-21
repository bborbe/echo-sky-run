import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { resolveLevel } from '../resolve.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-meadow.level.ts'

/** The landing's top, in level pixels: the far side of the broken staircase. */
const LANDING_TOP = 3 * TILE
const LANDING_X = 22 * TILE

function input(over: Partial<SimInput>): SimInput {
  return { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, ...over }
}

function onLanding(sim: SimState): boolean {
  return sim.player.grounded && sim.player.y + sim.player.h === LANDING_TOP && sim.player.x + 12 > LANDING_X
}

/**
 * Run right and jump whenever a step blocks the way, then leap from the staircase's top step at
 * `leapX`. With an Echo, place it `echoAfter` frames into that leap and jump again off its top.
 */
function climb(leapX: number, sprint: boolean, echoAfter: number | null): boolean {
  const sim = createSim(parseLevel(LEVEL_ROWS))
  let leapt = -1
  let lastX = -1
  let jumping = false
  for (let f = 0; f < 600; f++) {
    const p = sim.player
    if (onLanding(sim)) return true
    if (leapt >= 0 && p.grounded && p.y + p.h >= 9 * TILE) return false
    const onTop = p.grounded && p.y + p.h === 7 * TILE
    let press = false
    if (leapt < 0 && onTop && p.x >= leapX) {
      leapt = f
      press = true
    } else if (leapt >= 0 && p.grounded) press = true
    else if (leapt < 0 && p.grounded && !onTop && p.x === lastX) press = true
    if (press) jumping = true
    lastX = p.x
    const echo = echoAfter !== null && leapt >= 0 && f === leapt + echoAfter
    // Drift stops over the Echo, then carries on to the landing.
    const waiting = echoAfter !== null && leapt >= 0 && f > leapt + echoAfter && !p.grounded && p.vy > 0 && sim.field.echoes.length > 0
    stepSim(sim, input({ right: !waiting, sprint, jump: jumping, jumpPressed: press, echoPressed: echo }))
  }
  return false
}

const LEAPS = Array.from({ length: 24 }, (_, i) => 14 * TILE - 2 + i)

describe('the Windmill Meadow room', () => {
  it('loads from its debug id with the art kit on', () => {
    expect(resolveLevel('test-meadow')).toEqual({ kind: 'test', id: 'test-meadow', rows: LEVEL_ROWS })
    expect(LEVEL_META.artKit.name).toBe('windmill-meadows')
  })

  it('is about two screens wide and one tall', () => {
    expect(LEVEL_ROWS).toHaveLength(14)
    expect(LEVEL_ROWS[0].length).toBe(50)
  })

  it('breaks the staircase wider than a jump, walked or sprinted, and as wide as a jump off an Echo', () => {
    for (const sprint of [false, true]) {
      for (const x of LEAPS) expect(climb(x, sprint, null), `leap at ${x}, sprint ${sprint}`).toBe(false)
    }
    const answers = LEAPS.flatMap((x) => [10, 15, 20, 25, 30].filter((after) => climb(x, false, after)))
    expect(answers.length).toBeGreaterThan(0)
  })
})
