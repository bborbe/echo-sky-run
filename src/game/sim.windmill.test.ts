import { describe, expect, it } from 'vitest'
import { overlapsSolid } from '../physics/collision.ts'
import { PLAYER_W, SUPER_H, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { WINDMILL_CYCLE_F, WINDMILL_RADIUS, windmillTreadBox } from './props.ts'
import { createSim, respawnPlayer, stepSim, type SimInput, type SimState } from './sim.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/**
 * The mill wall in miniature: a floor at row 10 (y 160), a wall from col 9 whose top is row 2 (y 32,
 * eight tiles up), and a windmill whose hub cell is (col 8, row 5) → hub centre (136, 88). The low
 * tread sweeps at y 152, half a tile over the floor; the crest tread tops out at y 24, half a tile
 * over the wall.
 */
const MILL_WALL = parseLevel([
  '................',
  '...............F',
  '.........#######',
  '.........#######',
  '.........#######',
  '........m#######',
  '.........#######',
  '.........#######',
  '.........#######',
  'S........#######',
  '################',
  '################',
])
const HUB = { x: 136, y: 88 }
const FLOOR_Y = 10 * TILE
const LEDGE_Y = 2 * TILE
const WALL_X = 9 * TILE
/** The tread that starts frame 0 at 9 o'clock, where the wheel's rising side is. */
const RISING_TREAD = 2

/** A sim with Pip standing on the 9 o'clock tread at frame 0, centred on it and at rest. */
function onRisingTread(): SimState {
  const sim = createSim(MILL_WALL)
  const tread = windmillTreadBox(sim.props.props[0], 0, RISING_TREAD)
  sim.player.x = tread.x + tread.w / 2 - PLAYER_W / 2
  sim.player.y = tread.y - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  return sim
}

describe('a windmill is ridden through the real step', () => {
  it('places the rising tread where the test says it is', () => {
    const sim = createSim(MILL_WALL)
    const tread = windmillTreadBox(sim.props.props[0], 0, RISING_TREAD)
    expect(tread.x + tread.w / 2).toBeCloseTo(HUB.x - WINDMILL_RADIUS, 6)
    expect(tread.y).toBeCloseTo(HUB.y, 6)
  })

  it('catches a player the rising tread passes, and carries him every frame after', () => {
    const sim = onRisingTread()
    expect(sim.riding).toBe(-1)

    // The first step: the tread rises past feet that are not rising, and takes him.
    stepSim(sim, STILL)
    expect(sim.riding).toBe(RISING_TREAD)

    // A quarter turn with no input: he stays on the same tread, feet on its top, and where on the
    // tread he stands never changes — the tread's whole movement is his.
    const before = windmillTreadBox(sim.props.props[0], sim.frames, RISING_TREAD)
    const offset = sim.player.x - before.x
    for (let i = 0; i < WINDMILL_CYCLE_F / 4 - 10; i++) {
      stepSim(sim, STILL)
      const tread = windmillTreadBox(sim.props.props[0], sim.frames, RISING_TREAD)
      expect(sim.riding).toBe(RISING_TREAD)
      expect(sim.player.grounded).toBe(true)
      expect(sim.player.y + sim.player.h).toBeCloseTo(tread.y, 6)
      expect(sim.player.x - tread.x).toBeCloseTo(offset, 6)
    }
    // And the ride went up: he is well above where he boarded.
    expect(sim.player.y + sim.player.h).toBeLessThan(HUB.y - WINDMILL_RADIUS / 2)
  })

  it('sets the rider down on the ledge the tread sinks behind', () => {
    const sim = onRisingTread()
    let crest = Number.POSITIVE_INFINITY
    for (let i = 0; i < WINDMILL_CYCLE_F && (i < 2 || sim.riding >= 0); i++) {
      stepSim(sim, STILL)
      crest = Math.min(crest, sim.player.y + sim.player.h)
      expect(overlapsSolid({ x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }, MILL_WALL)).toBe(false)
    }

    // Over the crest, half a tile above the wall …
    expect(crest).toBeCloseTo(HUB.y - WINDMILL_RADIUS, 1)
    // … and left standing on the wall's top, on tiles, with the tread gone from under him.
    expect(sim.riding).toBe(-1)
    expect(sim.player.grounded).toBe(true)
    expect(sim.player.onPlatform).toBe(false)
    expect(sim.player.y + sim.player.h).toBe(LEDGE_Y)
    expect(sim.player.x + PLAYER_W).toBeGreaterThan(WALL_X)
    expect(sim.deaths).toBe(0)
  })

  it('lets a rider jump off', () => {
    const sim = onRisingTread()
    stepSim(sim, STILL)
    expect(sim.riding).toBe(RISING_TREAD)

    stepSim(sim, { ...STILL, jump: true, jumpPressed: true })
    expect(sim.riding).toBe(-1)
    expect(sim.player.vy).toBeLessThan(0)
  })

  it('hurts nobody and blocks nobody: a player under the wheel is left alone for a full turn', () => {
    const sim = createSim(MILL_WALL)
    // On the floor under the hub's left, where the low treads sweep through his body.
    sim.player.x = HUB.x - 2 * TILE
    sim.player.y = FLOOR_Y - sim.player.h
    const x = sim.player.x

    for (let i = 0; i < WINDMILL_CYCLE_F; i++) {
      stepSim(sim, STILL)
      expect(sim.solidBoxes).toHaveLength(0)
      expect(sim.riding).toBe(-1)
    }
    expect(sim.deaths).toBe(0)
    expect(sim.player.x).toBe(x)
    expect(sim.player.y + sim.player.h).toBe(FLOOR_Y)
  })

  for (const size of ['small', 'super'] as const) {
    it(`${size}: a rising tread never lifts a falling Pip into a ceiling, wherever and whenever it meets him`, () => {
      // The mill wall with a roof over the wheel's rising side: row 3, right to the hub's column.
      const roof = 3
      const map = parseLevel(MILL_WALL.tiles.map((row, r) => (r === roof ? `...######${row.slice(9)}` : row)))
      const under = (roof + 1) * TILE
      // The lift is a pixel or two, so his head has to be that close under the roof when the tread comes.
      let caught = 0
      const stuck: string[] = []
      for (let x = 3 * TILE; x <= 8 * TILE; x += 8) {
        for (let start = 0; start < WINDMILL_CYCLE_F / 4; start++) {
          for (let gap = 0; gap <= 1.5; gap += 0.5) {
            const sim = createSim(map, undefined, {})
            sim.frames = start
            sim.power = size
            const p = sim.player
            p.h = size === 'super' ? SUPER_H : p.h
            p.x = x
            p.y = under + gap
            for (let f = 0; f < 4; f++) {
              stepSim(sim, STILL)
              if (sim.riding !== -1) caught += 1
              if (overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, map)) stuck.push(`x ${x}, wheel at frame ${start}, ${gap} px under the roof, step ${f}`)
            }
          }
        }
      }
      expect(stuck).toEqual([])
      expect(caught, 'the wheel did catch him in some of these').toBeGreaterThan(0)
    })
  }

  it('nor into a closed door over him', () => {
    // The same roof out of closed doors, which are boxes of the switches and no tiles.
    const map = parseLevel(MILL_WALL.tiles.map((row, r) => (r === 3 ? `...DDDDDD${row.slice(9)}` : r === 9 ? `S.s${row.slice(3)}` : row)))
    let caught = 0
    const stuck: string[] = []
    for (let x = 3 * TILE; x <= 8 * TILE; x += 8) {
      for (let start = 0; start < WINDMILL_CYCLE_F / 4; start++) {
        const sim = createSim(map, undefined, {})
        const doors = sim.switches.doors
        const under = Math.max(...doors.map((d) => d.y + d.h))
        sim.frames = start
        const p = sim.player
        p.x = x
        p.y = under + 0.5
        for (let f = 0; f < 4; f++) {
          stepSim(sim, STILL)
          if (sim.riding !== -1) caught += 1
          // Read off the door itself: one he is inside of opens for him, and is no solid box any more.
          if (doors.some((d) => p.x < d.x + d.w && p.x + PLAYER_W > d.x && p.y < d.y + d.h && p.y + p.h > d.y)) stuck.push(`x ${x}, wheel at frame ${start}, step ${f}`)
        }
      }
    }
    expect(stuck).toEqual([])
    expect(caught, 'the wheel did catch him in some of these').toBeGreaterThan(0)
  })

  it('forgets the tread on a respawn', () => {
    const sim = onRisingTread()
    stepSim(sim, STILL)
    expect(sim.riding).toBe(RISING_TREAD)
    respawnPlayer(sim)
    expect(sim.riding).toBe(-1)
  })
})
