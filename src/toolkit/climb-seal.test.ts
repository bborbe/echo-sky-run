/**
 * The no-Echo climb seal's own checks.
 *
 * The seal must never prove a REACHABLE target unreachable, so the tests here are two-sided:
 *   - it proves the three no-Echo lines of the old 1-3 unreachable on its geometry;
 *   - it returns null on a target the Echo-free climb genuinely reaches, and on a target that a
 *     device (windmill) could lift Pip to;
 *   - and that verdict is DERIVED from the map: build a staircase to the niche and the same
 *     target stops being provable, which a seal hard-coded per target would fail.
 *
 * The end-to-end `solve()` verdicts live in `climb-seal.slow.test.ts` — they run the exact search to
 * its cap and belong in the slow tier.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { OLD_LEVEL_1_3_NICHE as LEVEL_1_3_NICHE, OLD_LEVEL_1_3_ROWS as LEVEL_ROWS } from '../levels/fixtures/old-level1-3.ts'
import { LEVEL_ROWS as LEVEL_4_S_ROWS } from '../levels/level4-S.level.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { proveClimbSealed } from './climb-seal.ts'
import type { ReachTarget } from './reachability.ts'

const NICHE: ReachTarget = {
  kind: 'rect',
  x: LEVEL_1_3_NICHE.firstCol * TILE,
  y: (LEVEL_1_3_NICHE.ledgeRow - 1) * TILE,
  w: (LEVEL_1_3_NICHE.lastCol - LEVEL_1_3_NICHE.firstCol + 1) * TILE,
  h: TILE,
}
const GOAL: ReachTarget = { kind: 'goal' }

/** A flat level: one empty row above one solid row, with the tiles the given columns carry. */
function flatRow(top: string): string[] {
  return [top, '#'.repeat(top.length)]
}

describe('the no-Echo climb seal', () => {
  it('proves the old 1-3 goal unreachable without an Echo', () => {
    const proof = proveClimbSealed(parseLevel(LEVEL_ROWS), GOAL)
    expect(proof).not.toBeNull()
    expect(proof?.reason).toContain('static proof')
    // The barrier is well above the run-out: the climb cannot leave the lower level.
    expect(proof?.barrierRow).toBeGreaterThan(LEVEL_1_3_NICHE.ledgeRow)
  })

  it('proves the old 1-3 secret niche unreachable without an Echo', () => {
    const proof = proveClimbSealed(parseLevel(LEVEL_ROWS), NICHE)
    expect(proof).not.toBeNull()
    expect(proof?.reason).toContain('static proof')
  })

  it('refuses on a target the Echo-free climb genuinely reaches, never a false unreachable', () => {
    // A flat floor with the goal eight tiles along it. Walking there needs no Echo at all, so a seal
    // that proved this unreachable would be the one output it must never produce.
    const proof = proveClimbSealed(parseLevel(flatRow('S.......F')), GOAL)
    expect(proof).toBeNull()
  })

  it('refuses when a windmill could lift Pip past the barrier', () => {
    // A windmill one row above the floor, inside the spawn's own reach. The climb closure does not
    // model the wheel, so it must decline rather than claim a proof it cannot stand behind.
    const proof = proveClimbSealed(parseLevel(flatRow('S...m...F')), GOAL)
    expect(proof).toBeNull()
  })

  it('derives the verdict from the map: a staircase to the niche removes the proof', () => {
    // Same target, same seal, different map. If the seal were keyed on the target's identity rather
    // than its geometry, this mutation would leave it proving `unreachable` — a hard-coded seal.
    const staircased = staircaseToNiche(LEVEL_ROWS)
    expect(proveClimbSealed(parseLevel(LEVEL_ROWS), NICHE)).not.toBeNull()
    expect(proveClimbSealed(parseLevel(staircased), NICHE)).toBeNull()
  })
})

/**
 * The old 1-3's rows with a solid staircase cut from the first-lift step (col 86, row 57) up to a flat shelf at
 * row 14 running to the niche's mouth. Every step is one or two rows — trivially within an Echo-free
 * jump — so the niche becomes reachable and the seal must stop proving it.
 *
 * The shelf is at row 14, sixteen rows above the windmill's hub (row 30), so the mutation does not
 * land inside the wheel's influence and the null it produces is reachability, not the device bail-out.
 */
function staircaseToNiche(rows: readonly string[]): string[] {
  const grid = rows.map((row) => row.split(''))
  const startCol = 86
  const startRow = 57
  const shelfCol = 150
  const shelfRow = 14
  const lastCol = LEVEL_1_3_NICHE.firstCol + 2
  for (let col = startCol; col <= lastCol; col++) {
    const top =
      col <= shelfCol
        ? startRow - Math.round(((col - startCol) * (startRow - shelfRow)) / (shelfCol - startCol))
        : shelfRow
    for (let row = top; row < grid.length; row++) grid[row][col] = '#'
  }
  return grid.map((row) => row.join(''))
}

/** A 22-tile runway at row 14, a pit with no floor, and an island at row 4 with the flag and the goal on it. */
function islandRoom(d: number): string[] {
  const cols = 23 + d + 4
  const rows = Array.from({ length: 44 }, () => Array.from({ length: cols }, () => '.'))
  for (let r = 0; r < 44; r++) {
    rows[r]![0] = '#'
    rows[r]![cols - 1] = '#'
  }
  rows[0] = rows[0]!.map(() => '#')
  for (let c = 1; c <= 22; c++) rows[14]![c] = '#'
  rows[13]![2] = 'S'
  const isl = 22 + d
  for (let c = isl; c <= isl + 3; c++) rows[4]![c] = '#'
  rows[3]![isl] = 'C'
  rows[3]![isl + 2] = 'F'
  for (let r = 15; r < 44; r++) for (let c = 1; c <= 22; c++) rows[r]![c] = '#'
  return rows.map((r) => r.join(''))
}

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('the no-Echo climb seal and lifts', () => {
  it('refuses a flag far out over a deep pit: a fall drifts sideways (B3)', () => {
    for (const d of [13, 15, 17, 19]) {
      const rows = islandRoom(d)
      expect(proveClimbSealed(parseLevel(rows), GOAL), `island ${d} tiles away`).toBeNull()
      // The room is finished with one death: sprint off the runway, jump at the edge, pass below the
      // island, die in the pit, respawn on the island and walk to the goal.
      const sim = createSim(parseLevel(rows), undefined, {})
      let jumped = false
      for (let f = 0; f < 600 && !sim.goalReached; f++) {
        const edge = !jumped && sim.player.grounded && sim.player.x >= 20 * TILE
        if (edge) jumped = true
        stepSim(sim, { ...IDLE, right: true, sprint: true, jump: jumped && sim.deaths === 0, jumpPressed: edge })
      }
      expect(sim.goalReached, `island ${d} tiles away`).toBe(true)
      expect(sim.deaths, `island ${d} tiles away`).toBe(1)
    }
  })

  it('refuses when wind or water is in reach of the Echo-free climb (4-S without its flags)', () => {
    const rows = LEVEL_4_S_ROWS.map((row) => row.replace(/C/g, '.'))
    expect(proveClimbSealed(parseLevel(rows), GOAL)).toBeNull()
  })
})
