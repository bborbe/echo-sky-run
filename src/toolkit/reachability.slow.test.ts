/**
 * The reachability solver's own checks — deliberately NOT in `make test`.
 *
 * The solver is slow by nature (the exact search runs to its cap on every level whose space it cannot
 * exhaust), so it lives in the slow tier: `npm run test:slow`, `make test-all`, the nightly job and the
 * release job. `make test` — the gate on every PR — never runs it.
 *
 * What is asserted here is the trust contract, not a snapshot:
 *   - a completion must replay through `stepSim` to the goal (a solver whose answer cannot be replayed is
 *     not a solver);
 *   - an unreachable claim must come from an exhausted space or a proof, never from a cap;
 *   - a capped run must say `inconclusive` and name the cap.
 */

import { describe, expect, it } from 'vitest'
import { OLD_LEVEL_1_1_ROWS } from '../levels/fixtures/old-level1-1.ts'
import { OLD_LEVEL_1_2_CEILING, OLD_LEVEL_1_2_LEDGE, OLD_LEVEL_1_2_SPEC } from '../levels/fixtures/old-level1-2.ts'
import { WELL } from '../levels/level1-1.level.ts'
import { LEVEL_1_1_SPEC } from '../levels/level1-1.spec.ts'
import { ATTIC, STAIR, STREET_ROW } from '../levels/level1-2.level.ts'
import { LEVEL_1_2_SPEC } from '../levels/level1-2.spec.ts'
import { flagRules } from '../levels/level-rules.ts'
import { LEVEL_META as SLIME_META, LEVEL_ROWS as SLIME_ROWS } from '../levels/test/test-mirror-slime.level.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { replay, solve, stateKey, stripEnemiesAndItems, type ReachTarget } from './reachability.ts'

const GOAL: ReachTarget = { kind: 'goal' }
/** On the perch in 1-1's well: as far as a run without the Echo gets (`level1-1.well.slow.test.ts`). */
const WELL_PERCH: ReachTarget = { kind: 'rect', x: WELL.fromCol * TILE, y: (WELL.perchRow - 1) * TILE, w: TILE, h: TILE }
const BEAT = OLD_LEVEL_1_2_SPEC.beats[0]

/** A cheap cap for the cases whose point is the cap behaviour, not the space size. */
const SMALL_CAP = { maxStates: 40_000 }

/**
 * A goal sealed behind a solid wall, with Pip in a one-tile cell so the reachable space really is tiny.
 * A bigger "walled-off" room is not enough: velocity and the P-meter still multiply into millions of
 * states even in a three-tile room, and the run would be inconclusive rather than exhausted.
 */
const WALLED_OFF_ROWS: readonly string[] = [
  '#####',
  '#S#F#',
  '#####',
]

describe('the solver drives the real simulation', () => {
  it('replays a found completion through stepSim to the goal', () => {
    const result = solve({ rows: OLD_LEVEL_1_1_ROWS, target: GOAL, echo: true, strip: true, rules: {} })
    expect(result.verdict).toBe('reachable')
    expect(result.inputs).not.toBeNull()

    // Independent replay: a fresh sim, the emitted inputs, the real stepSim, and nothing else.
    const map = parseLevel(stripEnemiesAndItems(OLD_LEVEL_1_1_ROWS))
    const sim = createSim(map)
    let frames = 0
    for (const input of result.inputs ?? []) {
      stepSim(sim, input)
      frames += 1
    }
    expect(sim.goalReached).toBe(true)
    expect(frames).toBe(result.frames)
  })

  it('finds the accepted expert way in 1-1 without the Echo, on a sprint, as far as the well, and replays it there', () => {
    const result = solve({ rows: LEVEL_1_1_SPEC.rows, target: WELL_PERCH, echo: false, strip: true, rules: LEVEL_1_1_SPEC.rules })
    expect(result.verdict).toBe('reachable')
    const inputs = result.inputs ?? []
    expect(inputs.some((input) => input.echoPressed)).toBe(false)
    const map = parseLevel(stripEnemiesAndItems(LEVEL_1_1_SPEC.rows))
    expect(replay(map, inputs, WELL_PERCH, LEVEL_1_1_SPEC.rules).won).toBe(true)
    // Its own keys with the sprint let go do not get there. That no other run without a sprint does is
    // `level1-1.no-sprint.slow.test.ts`.
    expect(replay(map, inputs.map((input) => ({ ...input, sprint: false })), WELL_PERCH, LEVEL_1_1_SPEC.rules).won).toBe(false)
  })

  it('replays the old 1-2 completion to the goal', () => {
    const result = solve({ rows: OLD_LEVEL_1_2_SPEC.rows, target: GOAL, echo: true, strip: true, rules: OLD_LEVEL_1_2_SPEC.rules })
    expect(result.verdict).toBe('reachable')
    const map = parseLevel(stripEnemiesAndItems(OLD_LEVEL_1_2_SPEC.rows))
    expect(replay(map, result.inputs ?? [], GOAL, OLD_LEVEL_1_2_SPEC.rules).won).toBe(true)
  })
})

describe('Echo necessity', () => {
  it('reaches the old 1-2’s Echo beat with the Echo', () => {
    const result = solve({ rows: OLD_LEVEL_1_2_SPEC.rows, target: BEAT.target, echo: true, strip: true, via: BEAT.via, rules: OLD_LEVEL_1_2_SPEC.rules })
    expect(result.verdict).toBe('reachable')
    const map = parseLevel(stripEnemiesAndItems(OLD_LEVEL_1_2_SPEC.rows))
    expect(replay(map, result.inputs ?? [], BEAT.target, OLD_LEVEL_1_2_SPEC.rules).won).toBe(true)
  })

  it('cannot reach the old 1-2’s Echo beat without the Echo, and says how it knows', () => {
    const result = solve({
      rows: OLD_LEVEL_1_2_SPEC.rows,
      target: BEAT.target,
      echo: false,
      strip: true,
      via: BEAT.via,
      caps: SMALL_CAP,
      rules: LEVEL_1_2_SPEC.rules,
    })
    expect(result.verdict).toBe('unreachable')
    expect(result.reason).toContain('static proof')
  })

  it('records the old 1-2’s goal as reachable without the Echo — the running line is by design', () => {
    // The level's own toolkit test says "a player who never climbs still finishes". A solver that
    // reported this unreachable would be sending someone to redesign a level that is fine.
    const result = solve({ rows: OLD_LEVEL_1_2_SPEC.rows, target: GOAL, echo: false, strip: true, rules: OLD_LEVEL_1_2_SPEC.rules })
    expect(result.verdict).toBe('reachable')
    const map = parseLevel(stripEnemiesAndItems(OLD_LEVEL_1_2_SPEC.rows))
    expect(replay(map, result.inputs ?? [], GOAL, OLD_LEVEL_1_2_SPEC.rules).won).toBe(true)
  })

  it('cannot reach 1-2’s flag, its long cellar or the shaft behind its first gate without the Echo, by proof', () => {
    const { rows, beats, forbiddenSolutions, rules } = LEVEL_1_2_SPEC
    for (const target of [GOAL, ...beats.map((beat) => beat.target), forbiddenSolutions[0]!.target]) {
      const result = solve({ rows, target, echo: false, strip: true, caps: SMALL_CAP, rules })
      expect(result.verdict).toBe('unreachable')
      expect(result.reason).toContain('static proof')
    }
    // The control: on the map as it was, without the attic's wall, with its whole hatch of planks and with the ledge right
    // beside the gear, the same search finds the way over the gate.
    const { target } = forbiddenSolutions[0]!
    const put = (row: string, col: number, tile: string): string => row.slice(0, col) + tile + row.slice(col + 1)
    const open = rows.map((row, r) => (r >= 5 && r <= 7 ? put(row, ATTIC.wallCol, '.') : r === ATTIC.floorRow ? put(row, ATTIC.openCol, '=') : r >= STREET_ROW && r < STAIR.stepRow ? row.slice(0, STAIR.stepCol) + '#'.repeat(STAIR.ledgeCol - STAIR.stepCol) + row.slice(STAIR.ledgeCol) : row))
    const bypass = solve({ rows: open, target, echo: false, strip: true, rules })
    expect(bypass.verdict).toBe('reachable')
    const map = parseLevel(stripEnemiesAndItems(open))
    const inputs = bypass.inputs ?? []
    expect(replay(map, inputs, target, rules).won).toBe(true)
    // It is the sprint that does it: the same keys without it stay in front of the gate.
    expect(replay(map, inputs.map((input) => ({ ...input, sprint: false })), target, rules).won).toBe(false)
  })

  it('records the old 1-1 without the Echo honestly — inconclusive, never a guessed unreachable', () => {
    const result = solve({ rows: OLD_LEVEL_1_1_ROWS, target: GOAL, echo: false, strip: true, caps: SMALL_CAP, rules: {} })
    expect(result.verdict).toBe('inconclusive')
    // The old 1-1's flag can be passed at another height and a later death lifts Pip back to it, so
    // the cap named is the death (or the state cap when the search stops before reaching that death).
    expect(['states', 'deaths']).toContain(result.cap)
    expect(result.reason).toMatch(/states cap|death/)
  })
})

describe('the three-valued contract', () => {
  it('reports a walled-off goal as unreachable, by exhausting the space', () => {
    const result = solve({ rows: WALLED_OFF_ROWS, target: GOAL, echo: true, strip: true, rules: {} })
    expect(result.verdict).toBe('unreachable')
    expect(result.stats.engine).toBe('exact')
    expect(result.reason).toContain('exhausted')
  })

  it('reports the same walled-off goal unreachable with the warp rule on: a warp cannot cross a wall', () => {
    const result = solve({ rows: WALLED_OFF_ROWS, target: GOAL, echo: true, strip: true, rules: { warp: true } })
    expect(result.verdict).toBe('unreachable')
    expect(result.stats.engine).toBe('exact')
    expect(result.reason).toContain('exhausted')
  })

  it('reports a capped run as inconclusive and names the cap, never unreachable', () => {
    const result = solve({
      rows: OLD_LEVEL_1_1_ROWS,
      target: GOAL,
      echo: false,
      strip: true,
      caps: { maxStates: 5_000 },
      rules: LEVEL_1_1_SPEC.rules,
    })
    expect(result.verdict).toBe('inconclusive')
    // Same old 1-1: the search meets a death that lifts Pip to the flag, so the cap is `deaths`.
    expect(['states', 'deaths']).toContain(result.cap)
    expect(result.reason).toMatch(/states cap|death/)
    expect(result.frames).toBeNull()
    expect(result.inputs).toBeNull()
  })
})

describe('the state key', () => {
  it('strips enemies and items and leaves the geometry alone', () => {
    expect(stripEnemiesAndItems(['S.g?tF#=Cn'])).toEqual(['S....F#=C.'])
  })

  it('throws rather than rounding a value that is off the 1/160 lattice', () => {
    const sim = createSim(parseLevel(WALLED_OFF_ROWS))
    sim.player.x = 1 / 3 // not a multiple of 1/160
    expect(() => stateKey(sim)).toThrow(/off the 1\/160 lattice/)
  })
})

/**
 * Held-out cases: the verdict must follow the GEOMETRY, not the level id.
 *
 * Every other test here names a shipped level and a known expected value, which a lookup table keyed
 * on the level id could satisfy without searching at all. These two change one cell of the map and
 * require the opposite verdict from the same code, so a table cannot pass them:
 *
 *   - the sealed room, opened by one tile, flips `unreachable` -> `reachable`;
 *   - the old 1-2's corridor, sealed at its only mouth, stops being `reachable` for the Echo beat.
 */
describe('held-out: the verdict follows the geometry', () => {
  /** Replace one character of one row. */
  const withCell = (rows: readonly string[], col: number, row: number, ch: string): readonly string[] =>
    rows.map((r, i) => (i === row ? r.slice(0, col) + ch + r.slice(col + 1) : r))

  it('flips the sealed room to reachable when the wall is opened', () => {
    const sealed = solve({ rows: WALLED_OFF_ROWS, target: GOAL, echo: true, strip: true, rules: {} })
    expect(sealed.verdict).toBe('unreachable')

    // Row 1 is `#S#F#`; open the wall at col 2 and the same goal becomes reachable.
    const opened = withCell(WALLED_OFF_ROWS, 2, 1, '.')
    const result = solve({ rows: opened, target: GOAL, echo: true, strip: true, rules: {} })
    expect(result.verdict).toBe('reachable')
    expect(replay(parseLevel(stripEnemiesAndItems(opened)), result.inputs ?? [], GOAL, {}).won).toBe(true)
  })

  it('stops reaching the old 1-2’s Echo beat when the corridor mouth is sealed', () => {
    // The corridor's only entrance is its near end: the gap between the roof (row `CEILING.row`) and
    // the ledge (row `LEDGE.row`) at the ledge's first column. Wall that column and the alcove has no
    // entrance at all — the beat must stop being reachable, though the level id is unchanged.
    //
    // The cells are derived from the level's own constants, not hardcoded: that 1-2 was once rebuilt around
    // distinct ideas and the corridor moved, which silently turned the old fixed cells into a no-op
    // (walling open air, so the verdict stayed `reachable` and this case failed).
    let sealed = OLD_LEVEL_1_2_SPEC.rows
    for (let row = OLD_LEVEL_1_2_CEILING.row + 1; row < OLD_LEVEL_1_2_LEDGE.row; row++) {
      sealed = withCell(sealed, OLD_LEVEL_1_2_LEDGE.firstCol, row, '#')
    }

    const before = solve({ rows: OLD_LEVEL_1_2_SPEC.rows, target: BEAT.target, echo: true, strip: true, via: BEAT.via, rules: OLD_LEVEL_1_2_SPEC.rules })
    expect(before.verdict).toBe('reachable')

    const after = solve({ rows: sealed, target: BEAT.target, echo: true, strip: true, via: BEAT.via, caps: SMALL_CAP, rules: {} })
    expect(after.verdict).not.toBe('reachable')
  })
})

describe('the warp on a level that needs it', () => {
  it('test-mirror-slime needs its warp: reachable with the room’s rules, capped without them', () => {
    const rules = flagRules(SLIME_META)
    const withWarp = solve({ rows: SLIME_ROWS, target: GOAL, echo: true, strip: false, rules })
    expect(withWarp.verdict).toBe('reachable')
    const sim = createSim(parseLevel(SLIME_ROWS), undefined, rules)
    let warps = 0
    for (const input of withWarp.inputs ?? []) {
      const fired = sim.warpFired
      stepSim(sim, input)
      if (sim.warpFired && !fired && !sim.warpRefused) warps += 1
    }
    expect(sim.goalReached).toBe(true)
    expect(warps).toBeGreaterThan(0)

    const without = solve({ rows: SLIME_ROWS, target: GOAL, echo: true, strip: false, caps: { maxStates: 150 }, rules: {} })
    expect(without.verdict).toBe('inconclusive')
    expect(['states', 'deaths']).toContain(without.cap)
    expect(without.reason).toMatch(/states cap|death/)
  })
})
