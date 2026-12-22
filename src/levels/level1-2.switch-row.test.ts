/**
 * The 1-2 gears hang where a jump puts an Echo. The Echo's 4 px box rides at Pip's feet (`echoBoxAt`), so
 * a gear is holdable only while that box overlaps its cell. A gear on the floor gives the box the first few
 * frames of take-off; one at the top of the jump gives it the longest dwell of the jump. This is the
 * geometry and dwell evidence for the three gears of The Millrace, driven through the real `stepSim`.
 */

import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F, echoBoxAt } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { switchPressed } from '../game/switches.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { CELLAR_ROW, GATE, GRANARY_ROW, LEVEL_1_2_ROWS, LOFT_ROW, SWITCH } from './level1-2.level.ts'

interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

const MAP = parseLevel(LEVEL_1_2_ROWS)

/** The gears with the floor each is jumped at from. */
const GEARS = [
  { name: 'granary', ...SWITCH.granary, floorRow: GRANARY_ROW },
  { name: 'cellar', ...SWITCH.cellar, floorRow: CELLAR_ROW - 4 },
  { name: 'race', ...SWITCH.race, floorRow: LOFT_ROW },
] as const

function switchCell(col: number, row: number): Box {
  return { x: col * TILE, y: row * TILE, w: TILE, h: TILE }
}

function overlaps(a: Box, b: Box): boolean {
  return a.x + a.w > b.x && a.x < b.x + b.w && a.y + a.h > b.y && a.y < b.y + b.h
}

/** Pip's hitbox as a `Box`, so the Echo's foot-box helper can read it. */
function playerBox(player: { x: number; y: number; h: number }): Box {
  return { x: player.x, y: player.y, w: PLAYER_W, h: player.h }
}

/** A sim with Pip standing on the floor beneath `col`, settled for one frame, and no walker about. */
function standingBeneath(map: TileMap, col: number, floorRow: number): SimState {
  const sim = createSim(map)
  sim.enemies.enemies.length = 0
  sim.player.x = col * TILE + (TILE - PLAYER_W) / 2
  sim.player.y = floorRow * TILE - sim.player.h
  stepSim(sim, IDLE)
  return sim
}

/** True when every door of the gate is open. */
function gateOpen(sim: SimState, name: keyof typeof GATE): boolean {
  const { fromCol, toCol } = GATE[name]
  return sim.switches.doors.filter((d) => d.x >= fromCol * TILE && d.x <= toCol * TILE).every((d) => d.open)
}

/**
 * Drive a real held jump from the floor beneath `col`, with no Echo, and return the longest
 * consecutive run of frames in which the 4 px foot box overlaps `cell`. Measuring the box (not the
 * feet point) is the operative reading: the box is what `switchPressed` sees and what an Echo
 * placement copies into the cell.
 */
function dwellFrames(map: TileMap, col: number, floorRow: number, cell: Box): number {
  const sim = standingBeneath(map, col, floorRow)
  let longest = 0
  let run = 0
  for (let i = 0; i < 200; i++) {
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0 })
    if (overlaps(echoBoxAt(playerBox(sim.player)), cell)) {
      run += 1
      longest = Math.max(longest, run)
    } else {
      run = 0
    }
    // The jump is over once he has landed back on the floor; the run has already ended by then.
    if (i > 5 && sim.player.grounded) break
  }
  return longest
}

/** The shipped rows, with the switch in `col` moved to `row` — the floor cell is the red control. */
function rowsWithSwitchAt(col: number, row: number): readonly string[] {
  return LEVEL_1_2_ROWS.map((line, i) => {
    const chars = [...line]
    if (chars[col] === 's') chars[col] = '.'
    if (i === row) chars[col] = 's'
    return chars.join('')
  })
}

describe.each(GEARS)('the $name gear', ({ name, col, row, floorRow }) => {
  it('hangs four tiles over its floor, alone in its column, with open air to jump through', () => {
    expect(floorRow - row).toBe(4)
    expect(isSolid(tileAt(MAP, col, floorRow))).toBe(true)
    for (let r = 0; r < MAP.rows; r++) expect(tileAt(MAP, col, r) === 's', `row ${r}`).toBe(r === row)
    for (let r = row; r < floorRow; r++) expect(isSolid(tileAt(MAP, col, r)), `row ${r}`).toBe(false)
  })

  it('holds the feet box there for at least 12 consecutive frames', () => {
    const dwell = dwellFrames(MAP, col, floorRow, switchCell(col, row))
    expect(dwell, `dwell ${dwell} frames at col ${col} row ${row}`).toBeGreaterThanOrEqual(12)
  })

  it('would hold it for only a few frames in the floor cell (red control)', () => {
    const map = parseLevel(rowsWithSwitchAt(col, floorRow - 1))
    const dwell = dwellFrames(map, col, floorRow, switchCell(col, floorRow - 1))
    expect(dwell, `dwell ${dwell} frames`).toBeLessThan(12)
  })

  it('is held by an Echo left on a real jump, and its gate shuts on the frame that Echo is gone', () => {
    const sim = standingBeneath(MAP, col, floorRow)
    const cell = switchCell(col, row)
    for (let i = 0; i < 200 && sim.field.echoes.length === 0; i++) {
      const inWindow = i > 0 && overlaps(echoBoxAt(playerBox(sim.player)), cell)
      stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0, echoPressed: inWindow })
    }
    expect(sim.field.echoes, 'the Echo must be accepted mid-jump').toHaveLength(1)
    const sw = sim.switches.switches.find((candidate) => candidate.x === col * TILE)!
    const nobody = { x: -100, y: -100, w: PLAYER_W, h: sim.player.h }
    expect(switchPressed(sw, nobody, sim.field.echoes), 'the Echo alone must press the switch').toBe(true)
    expect(gateOpen(sim, name)).toBe(true)

    // Walk him off the Echo, away from the gate, so only the Echo holds the gear.
    const awayFromGate = col < GATE[name].fromCol ? 'left' : 'right'
    for (let f = 0; f < 60 && switchPressed(sw, playerBox(sim.player), []); f++) stepSim(sim, { ...IDLE, [awayFromGate]: true })
    expect(switchPressed(sw, playerBox(sim.player), []), 'Pip has let go of the gear').toBe(false)

    let shutOn = -1
    for (let f = 0; f < ECHO_LIFE_F + 10 && shutOn < 0; f++) {
      const alive = sim.field.echoes.length > 0
      if (alive) expect(gateOpen(sim, name), 'up while the Echo lives').toBe(true)
      stepSim(sim, IDLE)
      if (alive && sim.field.echoes.length === 0) shutOn = f
    }
    expect(shutOn).toBeGreaterThanOrEqual(0)
    expect(gateOpen(sim, name), 'down on the frame it expires').toBe(false)
  })

  it('does not keep the gate up after a jump with no Echo (red control)', () => {
    const sim = standingBeneath(MAP, col, floorRow)
    for (let i = 0; i < 200; i++) {
      stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0 })
      if (i > 5 && sim.player.grounded) break
    }
    stepSim(sim, IDLE)
    expect(gateOpen(sim, name)).toBe(false)
  })
})
