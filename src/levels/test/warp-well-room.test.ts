import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../../echo/echo.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { LIGHT_GRACE_PX, lightHeight, wellLastsF } from '../../game/glow-well.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { overlapsSolid } from '../../physics/collision.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { mulberry32 } from '../../toolkit/fuzz.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { CELLS, FLOOR_ROW, LEVEL_META, LEVEL_ROWS } from './test-warp-well.level.ts'
import { WellPlayer, type WellPlayerOptions } from './warp-well-player.ts'

const MAP = parseLevel(LEVEL_ROWS)
const room = (): SimState => createSim(MAP, NO_ASSISTS, simRulesFor('test-warp-well'))

interface Trip { readonly placed: number; readonly grabbed: number; warped: number }

/** Play the room to the flag and note, for every coin, when the ghost was left, the coin taken, the warp fired. */
function play(options: WellPlayerOptions, sim = room(), limitF = 60 * 60): { sim: SimState; trips: Trip[] } {
  const player = new WellPlayer(options)
  const trips: Trip[] = []
  let placed = -1
  for (let f = 0; f < limitF && !sim.goalReached; f++) {
    const ghosts = sim.field.echoes.length
    const coins = sim.relicCoins.collected
    const fired = sim.warpFired
    stepSim(sim, player.input(sim))
    if (sim.field.echoes.length > ghosts) placed = sim.frames
    if (sim.relicCoins.collected > coins) trips.push({ placed, grabbed: sim.frames, warped: -1 })
    if (sim.warpFired && !fired && !sim.warpRefused) trips[trips.length - 1].warped = sim.frames
  }
  return { sim, trips }
}

describe('the warp well room', () => {
  it('loads from its debug id with the warp, one ghost at a time, the dark cave and its music', () => {
    expect(resolveLevel('test-warp-well')).toMatchObject({ kind: 'test', id: 'test-warp-well' })
    expect(LEVEL_META).toMatchObject({ artKit: { name: 'prism-hollow' }, music: 'world-3' })
    expect(simRulesFor('test-warp-well')).toMatchObject({ warp: true, oneEcho: true })
    expect(LEVEL_ROWS.join('')).not.toMatch(/[pPqQn]/)
  })

  it('is cleared with three warps, no sprint and no death, each inside about 3 seconds', () => {
    const { sim, trips } = play({ warp: true })
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(trips).toHaveLength(3)
    for (const { placed, warped } of trips) {
      expect(warped).toBeGreaterThan(0)
      expect(warped - placed).toBeLessThanOrEqual(190)
    }
  })

  it('leaves a slower player time: 0.6 s to react, a ghost left early or late', () => {
    for (const tapF of [4, 12, 22]) {
      const { sim, trips } = play({ warp: true, reactF: 36, tapF })
      expect(sim.goalReached, `tap ${tapF}`).toBe(true)
      expect(sim.deaths).toBe(0)
      for (const { placed, warped } of trips) expect(warped - placed).toBeLessThan(ECHO_LIFE_F)
    }
  })

  it('is cleared without the warp too, by the chimneys, ahead of the light', () => {
    const { sim, trips } = play({ warp: false })
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(trips.every((t) => t.warped === -1)).toBe(true)
  })

  it('keeps the way on shut until the coin is taken, even from a ghost', () => {
    const sim = room()
    sim.player.x = 14 * TILE
    sim.player.y = 5 * TILE
    for (let f = 0; f < 200; f++) stepSim(sim, { ...NO_INPUT, right: true, jump: f % 60 < 28, jumpPressed: f % 60 === 0, echoPressed: f % 60 === 20 })
    expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(16 * TILE)
  })
})

describe('the light', () => {
  /** Pip standing on the coin of well `i`, on the step he takes it. */
  const atCoin = (i: number): SimState => {
    const sim = room()
    sim.player.x = CELLS[i].coin.col * TILE
    sim.player.y = (CELLS[i].coin.row + 1) * TILE - sim.player.h
    stepSim(sim, { ...NO_INPUT, echoPressed: false })
    expect(sim.wells[i].sinceF).toBe(0)
    return sim
  }

  it('wakes only when the coin is taken, and never in the first pit', () => {
    const sim = room()
    for (let f = 0; f < 300; f++) stepSim(sim, { ...NO_INPUT, echoPressed: false })
    expect(sim.wells.map((w) => w.sinceF)).toEqual([-1, -1, -1])
    const first = atCoin(0)
    for (let f = 0; f < 600; f++) stepSim(first, { ...NO_INPUT, echoPressed: false })
    expect(first.deaths).toBe(0)
  })

  it.each([1, 2])('gives well %i two seconds, then takes a Pip who stays', (i) => {
    const sim = atCoin(i)
    let f = 0
    while (sim.deaths === 0 && f < 400) {
      stepSim(sim, { ...NO_INPUT, echoPressed: false })
      f++
    }
    expect(f).toBeGreaterThanOrEqual(120)
    expect(f).toBeLessThan(180)
    // The coin stays his.
    expect(sim.wells[i].coin.collected).toBe(true)
  })

  it.each([1, 2])('lets a Pip who stands a whole second at the coin of well %i still climb out', (i) => {
    const sim = atCoin(i)
    for (let f = 0; f < 60; f++) stepSim(sim, { ...NO_INPUT, echoPressed: false })
    const player = new WellPlayer({ warp: false })
    for (let f = 0; f < 600 && sim.player.y + sim.player.h > FLOOR_ROW * TILE; f++) stepSim(sim, player.input(sim))
    expect(sim.deaths).toBe(0)
    expect(sim.player.y + sim.player.h).toBeLessThanOrEqual(FLOOR_ROW * TILE)
  })

  it('never reaches the chimney’s top slab, and sinks back for good', () => {
    for (const i of [1, 2]) {
      const well = room().wells[i]
      const light = well.spec.light!
      let highest = 0
      for (well.sinceF = 0; well.sinceF < wellLastsF(well); well.sinceF++) highest = Math.max(highest, lightHeight(well))
      const top = CELLS[i].slabs[CELLS[i].slabs.length - 1] * TILE
      expect(light.floorRow * TILE - highest).toBeGreaterThan(top - LIGHT_GRACE_PX)
      expect(lightHeight(well)).toBeCloseTo(0, 6)
    }
  })
})

describe('random play', () => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: never inside rock, and always able to finish from where it stops', (seed) => {
    const rand = mulberry32(seed * 7919)
    const sim = room()
    let dir = 1
    let jump = 0
    let echo = 0
    let buried = 0
    for (let f = 0; f < 1500 && !sim.goalReached; f++) {
      if (f % 24 === 0) dir = rand() < 0.62 ? 1 : rand() < 0.8 ? -1 : 0
      const press = jump <= 0 && rand() < 0.06
      jump = press ? 6 + Math.floor(rand() * 24) : jump - 1
      const tap = echo === 0 && rand() < 0.02
      echo = tap ? 1 : echo > 0 && rand() < 0.93 ? echo + 1 : 0
      stepSim(sim, { left: dir < 0, right: dir > 0, jump: jump > 0, jumpPressed: press, sprint: rand() < 0.3, echoPressed: tap, echoHeldF: echo })
      if (overlapsSolid({ x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }, sim.map)) buried += 1
    }
    expect(buried).toBe(0)
    // Hands off the Echo from here: the slow way out has to be enough.
    expect(play({ warp: false }, sim).sim.goalReached, `stopped at ${sim.player.x / TILE},${sim.player.y / TILE}`).toBe(true)
  })
})
