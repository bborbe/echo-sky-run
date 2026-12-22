/**
 * SC3's Gust-Wing test: the wing in the side room off the chamber's left doorway changes a jump
 * decision, not just a timing.
 *
 * The far ledge (col 30, row 70) sits five tiles above the pit floor — past a plain jump's ~4.2-tile
 * peak and inside a stomp's ~7.5-tile reach — so it is reachable only by stomping the wing mid-air
 * and carrying the second arc to it. The scripted sweep plays the pit floor the way a player would
 * (wait, jump, then move) and records the columns the player can stand on at the far ledge's row
 * band. That set is R₁ with the wing and R₂ with the wing's tile deleted. R₁ contains the far-ledge
 * column; R₂ does not. A wing that merely delays or blocks the jump leaves R₂ equal to R₁ and fails.
 *
 * The sweep is a scripted simulation, not the reachability solver: a moving enemy's phase is part of
 * the state, and the solver's exact search returns inconclusive on a wing pit at any usable cap (the
 * task's Progress records 400k states, inconclusive, in every placement). A fixed input programme
 * stepped through the real `stepSim` is the honest instrument here, and it is deterministic.
 *
 * The side room is deliberately off the main route: the autopilot jumps the pit's mouth (its
 * `enemyAhead` sees the wing on x alone), so the clears stay the pinned 2023 / 2218 / 2125 — the
 * main route and its constants are untouched.
 */

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { parseLevel, tileAt } from '../../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { runAutopilot } from '../../toolkit/autopilot.ts'
import { OLD_LEVEL_1_3_PROFILE, oldLevel13FastRouteSprintAt } from './old-level1-3.route.ts'
import { OLD_LEVEL_1_3_SIDE_ROOM, OLD_LEVEL_1_3_ROWS } from './old-level1-3.ts'

const ROOM = OLD_LEVEL_1_3_SIDE_ROOM
const MAP = parseLevel(OLD_LEVEL_1_3_ROWS)
/** The room's floor row — one below its last carved interior row. */
const PIT_FLOOR_ROW = ROOM.lastRow + 1
/** The far ledge's row band: the ledge top and the row a player standing on it occupies. */
const LEDGE_ROW_BAND: readonly [number, number] = [ROOM.farLedgeRow - 1, ROOM.farLedgeRow]

/** The level rows with the wing's tile deleted — R₂'s map. */
const ROWS_WITHOUT_WING: readonly string[] = OLD_LEVEL_1_3_ROWS.map((row, r) =>
  r === ROOM.wingRow ? row.slice(0, ROOM.wingCol) + '.' + row.slice(ROOM.wingCol + 1) : row,
)

/** A player standing on the pit floor at the entrance column, ready to jump. */
function pitStart(rows: readonly string[]): SimState {
  const sim = createSim(parseLevel(rows))
  const p = sim.player
  p.h = 14
  p.x = ROOM.entranceCol * TILE + 2
  p.y = PIT_FLOOR_ROW * TILE - 14
  p.vx = 0
  p.vy = 0
  p.grounded = true
  p.coyote = 6
  p.jumpBuffer = 0
  return sim
}

/**
 * The columns the scripted player can occupy at the far ledge's row band. For every wait `t` and
 * move-at `m`, the player waits `t` frames, jumps straight up holding jump, then moves left from
 * frame `t + m`. Moving left carries the second arc onto the far ledge at col 30.
 */
function reachableLedgeColumns(rows: readonly string[]): Set<number> {
  const cols = new Set<number>()
  for (let t = 0; t <= 130; t++) {
    for (let moveAt = 0; moveAt <= 90; moveAt += 3) {
      const sim = pitStart(rows)
      for (let f = 0; f < 180; f++) {
        const rising = f >= t && f - t <= 60
        const moving = f >= t + moveAt
        const input: SimInput =
          f < t
            ? { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
            : { left: moving, right: false, jump: rising, jumpPressed: f === t, sprint: false, echoPressed: false }
        stepSim(sim, input)
        const p = sim.player
        const botRow = Math.floor((p.y + p.h - 1) / TILE)
        if (botRow >= LEDGE_ROW_BAND[0] && botRow <= LEDGE_ROW_BAND[1]) {
          cols.add(Math.floor((p.x + 6) / TILE))
        }
        if (sim.deaths > 0) break
      }
    }
  }
  return cols
}

describe('the old level 1-3 — the Gust-Wing changes a decision', () => {
  it('builds the side room: a pit mouth, the wing inside, and a far ledge', () => {
    expect(tileAt(MAP, ROOM.entranceCol, ROOM.entranceRow)).toBe('.')
    expect(tileAt(MAP, ROOM.wingCol, ROOM.wingRow)).toBe('w')
    expect(tileAt(MAP, ROOM.farLedgeCol, ROOM.farLedgeRow)).toBe('#')
    expect(tileAt(MAP, ROOM.entranceCol, PIT_FLOOR_ROW)).toBe('#')
    // The wing is gone from the chamber — there is exactly one Gust-Wing in the level.
    expect(tileAt(MAP, 38, 58)).not.toBe('w')
  })

  it('leaves the main route untouched: the autopilot clears at the pinned frames', () => {
    const profile = { ...OLD_LEVEL_1_3_PROFILE, rows: OLD_LEVEL_1_3_ROWS }
    const sprint = runAutopilot(profile, { sprint: true })
    const noSprint = runAutopilot(profile, { sprint: false })
    const fast = runAutopilot(profile, { sprint: false, sprintPlan: oldLevel13FastRouteSprintAt })
    expect(sprint.won).toBe(true)
    expect(sprint.frames).toBe(2023)
    expect(noSprint.won).toBe(true)
    expect(noSprint.frames).toBe(2218)
    expect(fast.won).toBe(true)
    expect(fast.frames).toBe(2125)
  })

  // Two tests, because one sweep takes about 25 s on a slow machine and both came close to the limit.
  let withWing: Set<number> | undefined

  it('R₁ contains the far-ledge column with the wing', { timeout: 60000 }, () => {
    withWing = reachableLedgeColumns(OLD_LEVEL_1_3_ROWS)
    // The stored constant: with the wing, the far ledge's column is reachable at its row band.
    expect([...withWing].sort((a, b) => a - b)).toContain(ROOM.farLedgeCol)
  })

  it('R₂ lacks the far-ledge column without the wing, and is smaller than R₁', { timeout: 60000 }, () => {
    const r2 = reachableLedgeColumns(ROWS_WITHOUT_WING)
    // Without the wing the plain jump dies a tile short, so the far ledge is not in R₂.
    expect([...r2].sort((a, b) => a - b)).not.toContain(ROOM.farLedgeCol)
    // The wing changes the reachable set, so R₂ is not R₁.
    const r1 = withWing ?? reachableLedgeColumns(OLD_LEVEL_1_3_ROWS)
    expect(r2.size).toBeLessThan(r1.size)
  })
})
