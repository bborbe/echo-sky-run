/**
 * The 1-2 Echo plates sit above the floor, not on it. The Echo's 4 px box rides at Pip's feet
 * (`echoBoxAt`), so a plate is holdable only while that box overlaps the plate's cell. A floor-level
 * plate gives the box the first few frames of take-off; a raised plate gives it the longest dwell of
 * the jump. This is the geometry + dwell evidence for
 * [[Raise the Echo Sky Run 1-2 Switch to the Roof-Capped Row 11]] (the lesson plate) and
 * [[Raise the Echo Sky Run 1-2 Ground-Level Switches to a Holdable Height]] (beat 4 and beat 6).
 *
 * It is a vitest file in the fast tier, so `make test` runs it; `level1-2.spec.ts` is a data module
 * read only by `make level-check` and cannot carry a runtime assertion.
 */

import { describe, expect, it } from 'vitest'
import { echoBoxAt } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { switchPressed } from '../game/switches.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import {
  LEVEL_1_2_CEILING,
  LEVEL_1_2_GROUND,
  LEVEL_1_2_LEDGE,
  LEVEL_1_2_ROWS,
  LEVEL_1_2_SWITCH_190_COL,
  LEVEL_1_2_SWITCH_190_ROW,
  LEVEL_1_2_SWITCH_97_COL,
  LEVEL_1_2_SWITCH_97_ROW,
  LEVEL_1_2_SWITCH_COL,
  LEVEL_1_2_SWITCH_ROW,
} from './level1-2.level.ts'

interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

const MAP = parseLevel(LEVEL_1_2_ROWS)

/** The floor row under `col`, read from the level's own ground table so the test cannot drift. */
function groundRowAt(col: number): number {
  const ground = LEVEL_1_2_GROUND.find((stretch) => col >= stretch.firstCol && col <= stretch.lastCol)
  if (ground === undefined) throw new Error(`col ${col} has no floor`)
  return ground.row
}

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

/** Put Pip standing on the floor beneath `col`, then settle one frame. */
function standingBeneath(sim: ReturnType<typeof createSim>, col: number, floorRow: number): void {
  sim.player.x = col * TILE + (TILE - PLAYER_W) / 2
  sim.player.y = floorRow * TILE - sim.player.h
  stepSim(sim, IDLE)
}

/**
 * Drive a real held jump from the floor beneath `col`, with no Echo, and return the longest
 * consecutive run of frames in which the 4 px foot box overlaps `cell`. Measuring the box (not the
 * feet point) is the operative reading: the box is what `switchPressed` sees and what an Echo
 * placement copies into the cell.
 */
function dwellFrames(map: TileMap, col: number, floorRow: number, cell: Box): number {
  const sim = createSim(map)
  standingBeneath(sim, col, floorRow)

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

/**
 * Drive the same jump, place an Echo on the first frame its box is in `cell`, and report whether the
 * Echo then holds the plate. This is the placement a player makes, through the real `stepSim` path —
 * no hand-constructed overlap.
 */
/** The door `stepSwitches` binds to this switch: the nearest by horizontal centre. */
function nearestDoor(
  sim: ReturnType<typeof createSim>,
  sw: { x: number; w: number },
): { open: boolean } | undefined {
  let nearest: { open: boolean } | undefined
  let best = Number.POSITIVE_INFINITY
  for (const door of sim.switches.doors) {
    const distance = Math.abs(sw.x + sw.w / 2 - (door.x + door.w / 2))
    if (distance < best) {
      best = distance
      nearest = door
    }
  }
  return nearest
}

function placeEchoInWindow(
  map: TileMap,
  col: number,
  floorRow: number,
  cell: Box,
): { placed: boolean; holds: boolean; doorOpen: boolean } {
  const sim = createSim(map)
  standingBeneath(sim, col, floorRow)
  const sw = sim.switches.switches.find((candidate) => candidate.x === col * TILE)
  if (sw === undefined) return { placed: false, holds: false, doorOpen: false }
  const door = nearestDoor(sim, sw)

  for (let i = 0; i < 200; i++) {
    const inWindow = overlaps(echoBoxAt(playerBox(sim.player)), cell)
    const place = inWindow && sim.field.echoes.length === 0 && i > 0
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0, echoPressed: place })
    if (place) {
      // One more step so `stepSwitches` sees the Echo in the field.
      stepSim(sim, IDLE)
      const placed = sim.field.echoes.length > 0
      const holds =
        placed &&
        switchPressed(sw, { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }, sim.field.echoes)
      return { placed, holds, doorOpen: door?.open === true }
    }
    if (i > 5 && sim.player.grounded) break
  }
  return { placed: false, holds: false, doorOpen: false }
}

/** Drive the jump with no Echo and report whether the plate's door is open once Pip has landed. */
function doorAfterJumpWithoutEcho(map: TileMap, col: number, floorRow: number): boolean {
  const sim = createSim(map)
  standingBeneath(sim, col, floorRow)
  const sw = sim.switches.switches.find((candidate) => candidate.x === col * TILE)
  if (sw === undefined) return true
  const door = nearestDoor(sim, sw)
  for (let i = 0; i < 200; i++) {
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0 })
    if (i > 5 && sim.player.grounded) break
  }
  stepSim(sim, IDLE)
  return door?.open === true
}

/** The shipped rows, with the switch in `col` moved to `row` — the old cell is the red control. */
function rowsWithSwitchAt(col: number, row: number): readonly string[] {
  return LEVEL_1_2_ROWS.map((line, i) => {
    const chars = [...line]
    if (chars[col] === 's') chars[col] = '.'
    if (i === row) chars[col] = 's'
    return chars.join('')
  })
}

describe('level 1-2 lesson switch geometry', () => {
  it('sits at row 11 under the unchanged row-9 roof, with open air between', () => {
    expect(LEVEL_1_2_SWITCH_ROW).toBe(11)
    expect(LEVEL_1_2_CEILING.row).toBe(9)

    // The switch tile is written in the declared row and nowhere else in its column.
    expect(tileAt(MAP, LEVEL_1_2_SWITCH_COL, LEVEL_1_2_SWITCH_ROW)).toBe('s')
    for (let row = 0; row < MAP.rows; row++) {
      if (row === LEVEL_1_2_SWITCH_ROW) continue
      expect(tileAt(MAP, LEVEL_1_2_SWITCH_COL, row), `row ${row}`).not.toBe('s')
    }

    // No solid tile between the switch cell and the roof: the take-off column is open.
    for (let row = LEVEL_1_2_CEILING.row + 1; row < LEVEL_1_2_SWITCH_ROW; row++) {
      expect(isSolid(tileAt(MAP, LEVEL_1_2_SWITCH_COL, row)), `row ${row}`).toBe(false)
    }

    // The ledge below is still solid — there is something to jump from.
    expect(isSolid(tileAt(MAP, LEVEL_1_2_SWITCH_COL, LEVEL_1_2_LEDGE.row))).toBe(true)
  })
})

describe('the standing-jump window at the lesson switch', () => {
  it('holds the feet box in the row-11 cell for at least 12 consecutive frames', () => {
    const cell = switchCell(LEVEL_1_2_SWITCH_COL, LEVEL_1_2_SWITCH_ROW)
    const dwell = dwellFrames(MAP, LEVEL_1_2_SWITCH_COL, LEVEL_1_2_LEDGE.row, cell)
    expect(dwell, `dwell ${dwell} frames at row ${LEVEL_1_2_SWITCH_ROW}`).toBeGreaterThanOrEqual(12)
  })

  it('holds it for only a few frames on the old ledge-floor cell (red control)', () => {
    const oldRow = LEVEL_1_2_LEDGE.row - 1
    const oldMap = parseLevel(rowsWithSwitchAt(LEVEL_1_2_SWITCH_COL, oldRow))
    const dwell = dwellFrames(
      oldMap,
      LEVEL_1_2_SWITCH_COL,
      LEVEL_1_2_LEDGE.row,
      switchCell(LEVEL_1_2_SWITCH_COL, oldRow),
    )
    expect(dwell, `dwell ${dwell} frames at old row ${oldRow}`).toBeLessThan(12)
  })

  it('lets an Echo placed on the real jump overlap the switch and hold it', () => {
    const cell = switchCell(LEVEL_1_2_SWITCH_COL, LEVEL_1_2_SWITCH_ROW)
    const result = placeEchoInWindow(MAP, LEVEL_1_2_SWITCH_COL, LEVEL_1_2_LEDGE.row, cell)
    expect(result.placed, 'the Echo must be accepted mid-jump').toBe(true)
    expect(result.holds, 'the placed Echo must press the switch').toBe(true)
    expect(result.doorOpen, 'the Echo must hold the corridor door open').toBe(true)
  })
})

/**
 * The two plates the operator found at ground level. Their floors differ by two rows, so their
 * longest-dwell rows differ by two as well: col 97 sits above row 16 and dwells longest at row 12;
 * col 190 sits above row 14 and dwells longest at row 10. Both measured 22 frames; the feet-point
 * apex rows (11 and 9) dwell only 3. A row copied from one column to the other would fail here.
 */
const GROUND_LEVEL_PLATES = [
  { name: 'beat 4', col: LEVEL_1_2_SWITCH_97_COL, row: LEVEL_1_2_SWITCH_97_ROW },
  { name: 'beat 6', col: LEVEL_1_2_SWITCH_190_COL, row: LEVEL_1_2_SWITCH_190_ROW },
] as const

describe('the ground-level plates', () => {
  it('pins both literal rows, so a helper drift cannot lower them silently', () => {
    expect(LEVEL_1_2_SWITCH_97_ROW).toBe(12)
    expect(LEVEL_1_2_SWITCH_190_ROW).toBe(10)
  })

  describe.each(GROUND_LEVEL_PLATES)('$name plate', ({ col, row }) => {
    const floorRow = groundRowAt(col)

    it('sits in the declared row and nowhere else in its column, clear of solids', () => {
      expect(tileAt(MAP, col, row)).toBe('s')
      for (let r = 0; r < MAP.rows; r++) {
        if (r === row) continue
        expect(tileAt(MAP, col, r), `row ${r}`).not.toBe('s')
      }
      // The chosen cell is free of solids, so the Echo box can occupy it.
      expect(isSolid(tileAt(MAP, col, row))).toBe(false)
    })

    it('holds the feet box there for at least 12 consecutive frames', () => {
      const dwell = dwellFrames(MAP, col, floorRow, switchCell(col, row))
      expect(dwell, `dwell ${dwell} frames at col ${col} row ${row}`).toBeGreaterThanOrEqual(12)
    })

    it('holds it for only a few frames on the old floor cell (red control)', () => {
      const oldRow = floorRow - 1
      const oldMap = parseLevel(rowsWithSwitchAt(col, oldRow))
      const dwell = dwellFrames(oldMap, col, floorRow, switchCell(col, oldRow))
      expect(dwell, `dwell ${dwell} frames at old row ${oldRow}`).toBeLessThan(12)
    })

    it('lets an Echo placed on the real jump hold the plate and open its door', () => {
      const result = placeEchoInWindow(MAP, col, floorRow, switchCell(col, row))
      expect(result.placed, 'the Echo must be accepted mid-jump').toBe(true)
      expect(result.holds, 'the placed Echo must press the switch').toBe(true)
      expect(result.doorOpen, 'the Echo on the plate must open its door').toBe(true)
    })

    it('does not keep the door open after a jump with no Echo (red control)', () => {
      expect(doorAfterJumpWithoutEcho(MAP, col, floorRow)).toBe(false)
    })
  })
})
