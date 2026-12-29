import { describe, expect, it } from 'vitest'
import { createEchoField, ECHO_LIFE_F, placeEcho, tickEchoes, type EchoField } from '../echo/echo.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { PLAYER_H, PLAYER_W } from '../physics/constants.ts'
import { createSim } from '../game/sim.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import { simRulesFor } from './sim-rules.ts'
import { LEVEL_ROWS as ROWS_1_S } from './level1-S.level.ts'
import { LEVEL_ROWS as ROWS_1_1 } from './level1-1.level.ts'

/**
 * The Echo Goggles: two live Echoes, each lasting 6 s (360 f), scoped to 1-S.
 *
 * The rules ride on the level's own metadata (`LevelMeta.goggles`), read by `simRulesFor`, so the
 * mechanic is a property of the level rather than a branch on its id. These checks drive the same
 * `placeEcho` / `tickEchoes` the fixed step calls, and assert the sim 1-S and 1-1 are built with, so a
 * leak of the goggles into another level fails here as well as in the catalogue.
 */

// A flat strip: the player's feet at y=16 rest over an empty row with solid ground below, so a
// placement is never refused for being inside a wall.
const MAP = parseLevel(['..........', '..........', '##########'])

function playerAt(x: number) {
  return { x, y: 0, w: PLAYER_W, h: PLAYER_H }
}

/** Place at `x`, with a charge available — the same path a mid-air press takes. */
function placeAt(field: EchoField, x: number, maxEchoes: number, lifeFrames: number): boolean {
  field.airCharges = 1
  return placeEcho(field, playerAt(x), MAP, lifeFrames, false, null, maxEchoes)
}

describe('the Echo Goggles', () => {
  it('lets a second Echo be placed while the first is alive', () => {
    const field = createEchoField()
    expect(placeAt(field, 16, 2, 360)).toBe(true)
    expect(placeAt(field, 64, 2, 360)).toBe(true)
    expect(field.echoes).toHaveLength(2)
  })

  it('replaces the oldest Echo when a third is placed', () => {
    const field = createEchoField()
    placeAt(field, 16, 2, 360) // box x = 6
    placeAt(field, 64, 2, 360) // box x = 54
    placeAt(field, 112, 2, 360) // box x = 102
    expect(field.echoes).toHaveLength(2)
    // The first placement (box x 6) is gone; the second and third remain.
    expect(field.echoes.map((e) => e.x)).toEqual([54, 102])
  })

  it('lives 360 frames with the goggles', () => {
    const field = createEchoField()
    placeAt(field, 16, 2, 360)
    for (let i = 0; i < 359; i++) tickEchoes(field)
    expect(field.echoes).toHaveLength(1) // one frame of life left
    tickEchoes(field)
    expect(field.echoes).toHaveLength(0) // removed on its 360th frame
  })

  it('keeps the shipped 240 f lifetime outside the goggle level', () => {
    const field = createEchoField()
    placeAt(field, 16, Infinity, ECHO_LIFE_F)
    for (let i = 0; i < 239; i++) tickEchoes(field)
    expect(field.echoes).toHaveLength(1)
    tickEchoes(field)
    expect(field.echoes).toHaveLength(0)
    expect(ECHO_LIFE_F).toBe(240)
  })

  it('wires the goggles into the sim for 1-S, B-2 and B-3 (the Echo Goggles levels), and for no other catalogue level', () => {
    // The level's metadata reaches the sim through simRulesFor, so the browser and the tests agree.
    expect(simRulesFor('1-S')).toEqual({ echoBudget: 2, echoLifeF: 360 })
    // B-2 The Sleeping Fountain and B-3 The Clockmaker's Yard are the bonus world's Echo Goggles levels:
    // the same two Echoes at once, 6 s each, as their accepted rooms `test-b-2` and `test-b-3` declare
    // (`goggles: { maxEchoes: 2, lifeF: 360 }`).
    expect(simRulesFor('B-2')).toMatchObject({ echoBudget: 2, echoLifeF: 360 })
    expect(simRulesFor('B-3')).toMatchObject({ echoBudget: 2, echoLifeF: 360 })
    // No other catalogue level has them. It may have rules of its own.
    for (const { id } of LEVEL_CATALOGUE) {
      if (id === '1-S' || id === 'B-2' || id === 'B-3') continue
      expect(simRulesFor(id).echoBudget, `${id} echo budget`).toBeUndefined()
      expect(simRulesFor(id).echoLifeF, `${id} echo life`).toBeUndefined()
    }

    // End to end: a sim built for 1-S carries the goggle rules; one built for 1-1 carries none.
    const simS = createSim(parseLevel(ROWS_1_S), NO_ASSISTS, simRulesFor('1-S'))
    expect(simS.rules).toEqual({ echoBudget: 2, echoLifeF: 360 })
    const sim1 = createSim(parseLevel(ROWS_1_1), NO_ASSISTS, simRulesFor('1-1'))
    expect(sim1.rules).toEqual({})
  })
})
