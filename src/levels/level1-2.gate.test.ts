// 1-2's first gate opens only with its gear. Until now the attic over the granary led round it: up through the hatch, with
// an Echo in free air or at a full sprint without one, and down behind the gate. `BEFORE` is that map, the control.

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { METER_MAX, SMALL_H, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { challengeOfRun, verifyChallenge } from './challenge.ts'
import { ATTIC, GATE, LEVEL_ROWS, STREET_ROW } from './level1-2.level.ts'
import { LEVEL_1_2_PROFILE, LEVEL_1_2_ROUTE } from './level1-2.route.ts'
import { createRouteDriver } from './scripted-route.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const SIZES = [['small', SMALL_H], ['Super', SUPER_H]] as const
const MAP = parseLevel(LEVEL_ROWS)
const put = (rows: readonly string[], col: number, r0: number, r1: number, tile: string): string[] =>
  rows.map((row, r) => (r >= r0 && r <= r1 ? row.slice(0, col) + tile + row.slice(col + 1) : row))
const BEFORE = parseLevel(put(put(LEVEL_ROWS, ATTIC.wallCol, 5, 7, '.'), ATTIC.openCol, ATTIC.floorRow, ATTIC.floorRow, '='))

const standing = (map: TileMap, h: number, x: number, row: number): SimState => {
  const sim = createSim(map, undefined, LEVEL_1_2_PROFILE.rules)
  sim.power = h === SUPER_H ? 'super' : 'small'
  sim.enemies.enemies.length = 0
  Object.assign(sim.player, { h, x, y: row * TILE - h, grounded: true })
  return sim
}
const feet = (sim: SimState): number => sim.player.y + sim.player.h
const inShaft = (sim: SimState): boolean => sim.player.x < GATE.granary.fromCol * TILE && sim.player.y > (ATTIC.floorRow + 1) * TILE
const inAttic = (sim: SimState): boolean => sim.player.grounded && feet(sim) <= ATTIC.floorRow * TILE + 1

/** From the start over the street in three sprint jumps, the third through the hatch, and on to the left. No Echo. */
function sprintJump(map: TileMap, record: SimInput[] = []): { sim: SimState; up: boolean } {
  const sim = createSim(map, undefined, LEVEL_1_2_PROFILE.rules)
  const marks = [560, 475, 302]
  let jumps = 0
  let held = 0
  let up = false
  for (let f = 0; f < 420 && !inShaft(sim); f++) {
    const press = sim.player.grounded && jumps < marks.length && sim.player.x <= marks[jumps]!
    if (press) held = ++jumps === marks.length ? 26 : 14
    const input = { ...IDLE, left: true, sprint: f > 0, jump: held-- > 0, jumpPressed: press }
    record.push(input)
    stepSim(sim, input)
    up ||= inAttic(sim)
  }
  return { sim, up }
}

describe('1-2’s first gate opens only with its gear', () => {
  it('leaves no way behind it while it is shut, not even for one who could fly, with any number of Echoes', () => {
    /** Every cell of air joined to the start with the first gate shut, by its door's own box, and the later ones open. */
    const joined = (map: TileMap): Set<number> => {
      const door = createSim(map, undefined, LEVEL_1_2_PROFILE.rules).switches.doors.find((d) => d.x === GATE.granary.fromCol * TILE)!
      const shut: number[] = []
      for (let y = door.y; y < door.y + door.h; y += TILE) shut.push((y / TILE) * map.cols + door.x / TILE)
      expect(shut).toHaveLength(3)
      const start = map.tiles.findIndex((row) => row.includes('S'))
      const seen = new Set([start * map.cols + map.tiles[start]!.indexOf('S')])
      for (const cell of seen) {
        const col = cell % map.cols
        const row = Math.floor(cell / map.cols)
        for (const [c, r] of [[col + 1, row], [col - 1, row], [col, row + 1], [col, row - 1]] as const) {
          if (c >= 0 && r >= 0 && c < map.cols && r < map.rows && !isSolid(tileAt(map, c, r)) && !shut.includes(r * map.cols + c)) seen.add(r * map.cols + c)
        }
      }
      return seen
    }
    const shaft = 20 * MAP.cols + 4
    const cloud = 7 * MAP.cols + 11
    /** The first flag's column, from the attic's height down to the shaft's floor. */
    const flagCells = (map: TileMap): number[] => {
      const cells: number[] = []
      for (let row = 0; row < map.rows; row++) if (!isSolid(tileAt(map, 6, row))) cells.push(row * map.cols + 6)
      return cells
    }
    expect(joined(MAP).has(shaft)).toBe(false)
    expect(flagCells(MAP).length).toBeGreaterThan(10)
    expect(flagCells(MAP).filter((cell) => joined(MAP).has(cell)), 'the first flag’s column').toEqual([])
    expect(flagCells(BEFORE).every((cell) => joined(BEFORE).has(cell)), 'the control for the flag').toBe(true)
    expect(joined(MAP).has(cloud), 'the cloud in the attic can still be found').toBe(true)
    expect(joined(BEFORE).has(shaft), 'the control').toBe(true)
  })

  it('ends the full sprint jump through the hatch in the attic; before, it came down behind the gate without an Echo', () => {
    const now = sprintJump(MAP)
    expect(now.up).toBe(true)
    expect(inShaft(now.sim)).toBe(false)
    expect(now.sim.player.x).toBe((ATTIC.wallCol + 1) * TILE)
    expect(inShaft(sprintJump(BEFORE).sim)).toBe(true)
  })

  it.each(SIZES)('and so does an Echo left in free air under the hatch (%s)', (_, h) => {
    for (const map of [MAP, BEFORE]) {
      let up = 0
      let behind = 0
      for (let x = 232; x <= 268; x += 4) for (let press = 14; press <= 30; press += 4) {
        const sim = standing(map, h, x, STREET_ROW)
        for (let f = 0; f <= press; f++) stepSim(sim, { ...IDLE, jump: f < 26, jumpPressed: f === 0, echoPressed: f === press })
        for (let f = 0; f < 50 && !sim.player.grounded; f++) stepSim(sim, IDLE)
        for (let f = 0; f < 60 && !(f > 4 && sim.player.grounded); f++) stepSim(sim, { ...IDLE, jump: f < 30, jumpPressed: f === 0 })
        if (!inAttic(sim)) continue
        up++
        for (let f = 0; f < 260 && !inShaft(sim); f++) stepSim(sim, { ...IDLE, left: true })
        if (inShaft(sim)) behind++
      }
      expect(up, 'tries that get up').toBeGreaterThan(15)
      expect(behind).toBe(map === MAP ? 0 : up)
    }
  })

  it.each(SIZES)('lets whoever goes up drop back to the street, walking, running or sprinting (%s)', (_, h) => {
    for (const [pace, sprint] of [[1.25, false], [9, false], [9, true]] as const) for (let x = (ATTIC.wallCol + 1) * TILE; x < ATTIC.openCol * TILE; x += 3) {
      const sim = standing(MAP, h, x, ATTIC.floorRow)
      for (let f = 0; f < 300 && feet(sim) < STREET_ROW * TILE - 1; f++) stepSim(sim, { ...IDLE, right: sim.player.vx < pace, sprint })
      expect(feet(sim), `from x ${x}, pace ${pace}, sprint ${sprint}`).toBeGreaterThanOrEqual(STREET_ROW * TILE - 1)
    }
  })

  it.each(SIZES)('and whoever comes to the opening at a real full sprint (%s)', (_, h) => {
    for (let x = (ATTIC.wallCol + 1) * TILE; x < ATTIC.openCol * TILE - 24; x += 3) {
      const sim = standing(MAP, h, x, ATTIC.floorRow)
      sim.player.vx = SPRINT_MAX
      sim.player.meter = METER_MAX
      let top = 0
      for (let f = 0; f < 300 && feet(sim) < STREET_ROW * TILE - 1; f++) {
        stepSim(sim, { ...IDLE, right: true, sprint: true })
        if (sim.player.grounded && sim.player.x < ATTIC.openCol * TILE) top = Math.max(top, sim.player.vx)
      }
      expect(top, `sprint speed from x ${x}`).toBe(SPRINT_MAX)
      expect(feet(sim), `from x ${x}`).toBeGreaterThanOrEqual(STREET_ROW * TILE - 1)
    }
  })

  it.each(SIZES)('and whoever rides out on the cloud, down to the street (%s)', (_, h) => {
    const sim = standing(MAP, h, 206, ATTIC.floorRow)
    // Over the cloud and down on to it, at a run: under the low ceiling Super gets only just above it.
    sim.player.vx = -2.25
    for (let f = 0; f < 120 && !sim.nimbus.mounted; f++) stepSim(sim, { ...IDLE, left: sim.player.x > 178, jump: f < 24, jumpPressed: f === 0 })
    expect(sim.nimbus.mounted).toBe(true)
    for (let f = 0; f < 400 && !(sim.player.grounded && feet(sim) >= STREET_ROW * TILE - 1); f++) stepSim(sim, { ...IDLE, right: sim.player.x < 262 })
    expect({ mounted: sim.nimbus.mounted, grounded: sim.player.grounded, feet: feet(sim) }).toEqual({ mounted: true, grounded: true, feet: STREET_ROW * TILE })
  })

  it.each(SIZES)('and catches nobody who jumps along the street below it without an Echo or a sprint (%s)', (_, h) => {
    for (let x = 340; x >= 240; x -= 4) for (const hold of [4, 18, 40]) {
      const sim = standing(MAP, h, x, STREET_ROW)
      sim.player.vx = -2.25
      for (let f = 0; f < 90; f++) {
        stepSim(sim, { ...IDLE, left: true, jump: f < hold, jumpPressed: f === 0 })
        expect(inAttic(sim), `from x ${x}, held ${hold}`).toBe(false)
      }
    }
  })

  it('refuses an old challenge link over the attic', () => {
    // A whole run on the old map: over the attic, then the rest of the scripted way.
    const inputs: SimInput[] = []
    const { sim } = sprintJump(BEFORE, inputs)
    const rest = createRouteDriver(LEVEL_1_2_ROUTE.slice(4))
    for (let f = 0; f < 3000 && !sim.goalReached; f++) {
      const input = rest.input(sim)
      inputs.push(input)
      stepSim(sim, input)
    }
    expect(sim.goalReached).toBe(true)
    const link = challengeOfRun('1-2', inputs.length, inputs)
    expect(verifyChallenge(link, BEFORE, '1-2').ok).toBe(true)
    expect(verifyChallenge(link, MAP, '1-2').ok).toBe(false)
  })
})
