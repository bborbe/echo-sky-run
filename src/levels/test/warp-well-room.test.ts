import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F, WARP_HOLD_F, placeEcho } from '../../echo/echo.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { LIGHT_GRACE_PX, lightHeight, wellLastsF } from '../../game/glow-well.ts'
import { createSim, stepSim, warpReady, type SimState } from '../../game/sim.ts'
import { overlapsSolid } from '../../physics/collision.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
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

describe('a warp always ends in free air', () => {
  const inside = (sim: SimState): boolean => {
    const p = sim.player
    const box = { x: p.x, y: p.y, w: PLAYER_W, h: p.h }
    return (
      overlapsSolid(box, sim.map) ||
      sim.wells.some(({ gate, coin }) => !coin.collected && box.x + box.w > gate.x && box.x < gate.x + gate.w && box.y + box.h > gate.y && box.y < gate.y + gate.h)
    )
  }
  const grow = (sim: SimState): void => {
    sim.power = 'super'
    sim.player.y -= SUPER_H - sim.player.h
    sim.player.h = SUPER_H
  }
  /** Jump against the roof over the path of well `i`, leaving the ghost with his head at the rock. */
  const ghostUnderRoof = (i: number): SimState => {
    const sim = room()
    sim.player.x = (CELLS[i].last + 3) * TILE
    sim.player.y = 3 * TILE + 1
    stepSim(sim, { ...NO_INPUT, echoPressed: true, echoHeldF: 1 })
    expect(sim.field.echoes).toHaveLength(1)
    for (let f = 0; f < 40; f++) stepSim(sim, { ...NO_INPUT, left: true, echoPressed: false })
    return sim
  }
  const hold = (sim: SimState): void => {
    for (let f = 1; f <= WARP_HOLD_F; f++) stepSim(sim, { ...NO_INPUT, echoPressed: f === 1, echoHeldF: f })
  }

  it('sets a Pip who has grown since down under the roof, not in it', () => {
    const sim = ghostUnderRoof(1)
    grow(sim)
    expect(warpReady(sim)).toBe(true)
    hold(sim)
    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(0)
    expect(inside(sim)).toBe(false)
    // Only as low as he needs: his head is at the roof, and he falls free.
    expect(sim.player.y - 3 * TILE).toBeLessThan(2)
    const { y } = sim.player
    for (let f = 0; f < 5; f++) stepSim(sim, { ...NO_INPUT, echoPressed: false })
    expect(sim.player.y).toBeGreaterThan(y)
  })

  it('played: a ghost left small by the open second gate, then grown at the flag, then back', () => {
    let grown = 0
    for (let col = 27; col <= 31; col++) {
      for (let tap = 4; tap <= 28; tap += 2) {
        const sim = room()
        sim.wells[1].coin.collected = true
        sim.player.x = col * TILE
        sim.player.y = 7 * TILE - sim.player.h
        for (let f = 0; f < 10; f++) stepSim(sim, { ...NO_INPUT, echoPressed: false })
        for (let f = 0; f < 200 && sim.power === 'small'; f++) {
          stepSim(sim, { ...NO_INPUT, right: true, jump: f < 28, jumpPressed: f === 0, echoPressed: f === tap, echoHeldF: f === tap ? 1 : 0 })
        }
        if (sim.power !== 'super' || sim.field.echoes.length === 0) continue
        grown += 1
        hold(sim)
        expect(sim.warpRefused, `col ${col} tap ${tap}`).toBe(false)
        expect(inside(sim), `col ${col} tap ${tap}`).toBe(false)
      }
    }
    expect(grown).toBeGreaterThan(40)
  })

  it('a ghost left against a shut gate offers a warp like any other', () => {
    const sim = room()
    const gate = sim.wells[0].gate
    sim.player.x = gate.x - PLAYER_W - 20
    sim.player.y = (7 * TILE) - sim.player.h
    for (let f = 0; f < 30; f++) stepSim(sim, { ...NO_INPUT, right: true, echoPressed: false })
    expect(sim.player.x + PLAYER_W).toBe(gate.x)
    for (let f = 0; f < 12; f++) stepSim(sim, { ...NO_INPUT, right: true, jump: true, jumpPressed: f === 0, echoPressed: f === 11, echoHeldF: f === 11 ? 1 : 0 })
    expect(sim.field.echoes).toHaveLength(1)
    for (let f = 0; f < 50; f++) stepSim(sim, { ...NO_INPUT, left: true, echoPressed: false })
    expect(warpReady(sim)).toBe(true)
    hold(sim)
    expect(sim.warpRefused).toBe(false)
    expect(sim.player.x + PLAYER_W).toBe(gate.x)
    expect(inside(sim)).toBe(false)
  })

  it.each([0, 1, 2])('from every ghost spot in chamber and path %i, small and grown, gate shut and open', (i) => {
    const cell = CELLS[i]
    const sim = room()
    let warps = 0
    let bad = 0
    for (const open of [false, true]) {
      sim.wells[i].coin.collected = open
      for (let x = cell.first * TILE; x <= (cell.pathEnd + 1) * TILE - PLAYER_W; x += 4) {
        for (let y = 2 * TILE; y <= FLOOR_ROW * TILE - SMALL_H; y += 5) {
          sim.power = 'small'
          Object.assign(sim.player, { x, y, h: SMALL_H })
          if (inside(sim)) continue
          for (const h of [SMALL_H, SUPER_H]) {
            sim.field.echoes.length = 0
            sim.field.airCharges = 1
            if (!placeEcho(sim.field, { x, y, w: PLAYER_W, h: SMALL_H }, sim.map)) continue
            // He waits in the middle of the chamber, and the key has been down for the threshold.
            Object.assign(sim.player, { x: (cell.first + 3) * TILE, y: 5 * TILE, h, vx: 0, vy: 0, grounded: false })
            stepSim(sim, { ...NO_INPUT, echoPressed: false })
            stepSim(sim, { ...NO_INPUT, echoPressed: false, echoHeldF: WARP_HOLD_F })
            warps += 1
            if (sim.warpRefused || inside(sim) || Math.abs(sim.player.x - x) > 0.01) bad += 1
          }
        }
      }
    }
    expect(warps).toBeGreaterThan(1000)
    expect(bad).toBe(0)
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
