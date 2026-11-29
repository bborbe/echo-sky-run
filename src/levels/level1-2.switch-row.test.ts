/**
 * The 1-2 lesson switch sits at row 11 — the highest cell the corridor's roof allows the Echo's 4 px
 * box to overlap — not on the ledge floor. This is the geometry + dwell evidence for
 * [[Raise the Echo Sky Run 1-2 Switch to the Roof-Capped Row 11]]. It is a vitest file in the fast
 * tier, so `make test` runs it; `level1-2.spec.ts` is a data module read only by `make level-check`
 * and cannot carry a runtime assertion.
 *
 * The Echo's box rides at Pip's feet (`echoBoxAt`), so the switch is holdable only while that 4 px
 * box overlaps the switch cell. On the ledge floor that window is the first few frames of take-off;
 * at row 11 the box dwells under the roof cap for a first-time-readable stretch.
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
  LEVEL_1_2_LEDGE,
  LEVEL_1_2_ROWS,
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

function switchCell(row: number): Box {
  return { x: LEVEL_1_2_SWITCH_COL * TILE, y: row * TILE, w: TILE, h: TILE }
}

function overlaps(a: Box, b: Box): boolean {
  return a.x + a.w > b.x && a.x < b.x + b.w && a.y + a.h > b.y && a.y < b.y + b.h
}

/** Pip's hitbox as a `Box`, so the Echo's foot-box helper can read it. */
function playerBox(player: { x: number; y: number; h: number }): Box {
  return { x: player.x, y: player.y, w: PLAYER_W, h: player.h }
}

/** Put Pip standing on the corridor ledge directly beneath the switch, then settle one frame. */
function standingBeneath(sim: ReturnType<typeof createSim>): void {
  sim.player.x = LEVEL_1_2_SWITCH_COL * TILE + (TILE - PLAYER_W) / 2
  sim.player.y = LEVEL_1_2_LEDGE.row * TILE - sim.player.h
  stepSim(sim, IDLE)
}

/**
 * Drive a real held jump from the ledge beneath the switch, with no Echo, and return the longest
 * consecutive run of frames in which the 4 px foot box overlaps the switch cell. Measuring the box
 * (not the feet point) is the operative reading: the box is what `switchPressed` sees and what an
 * Echo placement copies into the cell.
 */
function dwellFrames(map: TileMap, cell: Box): number {
  const sim = createSim(map)
  standingBeneath(sim)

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
    // The jump is over once he has landed back on the ledge; the run has already ended by then.
    if (i > 5 && sim.player.grounded) break
  }
  return longest
}

/**
 * Drive the same jump, place an Echo on the first frame its box is in the switch cell, and report
 * whether the Echo then holds the switch. This is the placement a player makes, through the real
 * `stepSim` path — no hand-constructed overlap.
 */
function placeEchoInWindow(map: TileMap, cell: Box): { placed: boolean; holds: boolean } {
  const sim = createSim(map)
  standingBeneath(sim)
  const sw = sim.switches.switches.find((candidate) => candidate.x === LEVEL_1_2_SWITCH_COL * TILE)
  if (sw === undefined) return { placed: false, holds: false }

  for (let i = 0; i < 200; i++) {
    const inWindow = overlaps(echoBoxAt(playerBox(sim.player)), cell)
    const place = inWindow && sim.field.echoes.length === 0 && i > 0
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0, echoPressed: place })
    if (place) {
      const placed = sim.field.echoes.length > 0
      const holds = placed && switchPressed(sw, { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }, sim.field.echoes)
      return { placed, holds }
    }
    if (i > 5 && sim.player.grounded) break
  }
  return { placed: false, holds: false }
}

/** The shipped rows, with the lesson switch moved to `row` — the old floor cell is the red control. */
function rowsWithSwitchAt(row: number): readonly string[] {
  return LEVEL_1_2_ROWS.map((line, i) => {
    const chars = [...line]
    if (chars[LEVEL_1_2_SWITCH_COL] === 's') chars[LEVEL_1_2_SWITCH_COL] = '.'
    if (i === row) chars[LEVEL_1_2_SWITCH_COL] = 's'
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

describe('the standing-jump window at the switch', () => {
  it('holds the feet box in the row-11 cell for at least 12 consecutive frames', () => {
    const dwell = dwellFrames(MAP, switchCell(LEVEL_1_2_SWITCH_ROW))
    expect(dwell, `dwell ${dwell} frames at row ${LEVEL_1_2_SWITCH_ROW}`).toBeGreaterThanOrEqual(12)
  })

  it('holds it for only a few frames on the old ledge-floor cell (red control)', () => {
    const oldRow = LEVEL_1_2_LEDGE.row - 1
    const oldMap = parseLevel(rowsWithSwitchAt(oldRow))
    const dwell = dwellFrames(oldMap, switchCell(oldRow))
    expect(dwell, `dwell ${dwell} frames at old row ${oldRow}`).toBeLessThan(12)
  })

  it('lets an Echo placed on the real jump overlap the switch and hold it', () => {
    const result = placeEchoInWindow(MAP, switchCell(LEVEL_1_2_SWITCH_ROW))
    expect(result.placed, 'the Echo must be accepted mid-jump').toBe(true)
    expect(result.holds, 'the placed Echo must press the switch').toBe(true)
  })
})
