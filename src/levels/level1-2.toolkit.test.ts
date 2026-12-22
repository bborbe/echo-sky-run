/**
 * The level toolkit, applied to level 1-2. Same checks as 1-1, with one difference the level itself
 * forces: 1-2's Echo use is the switch holding a door, not a mid-air Echo over a gap, so the level
 * has no pit-based Echo beat and `sweepNoEcho` — which sweeps pits — has nothing to sweep. The Echo
 * requirement lives in the door instead, and the door and seal tests below carry it.
 *
 *   A. the autopilot clears the *populated* level, with no deaths
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from, and a long fall shows
 *      five tiles below the landing
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   L. every mechanic is met safely before its first lethal use
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in
 * `scripts/e2e.mjs` and `make test` runs it beside this file.
 */

import { describe, expect, it } from 'vitest'
import {
  LEVEL_1_2_CEILING,
  LEVEL_1_2_CHECKPOINT_COL,
  LEVEL_1_2_COLS,
  LEVEL_1_2_DOOR_COL,
  LEVEL_1_2_EARLY_CHECKPOINT_COL,
  LEVEL_1_2_LEDGE,
  LEVEL_1_2_PITS,
  LEVEL_1_2_ROWS,
  LEVEL_1_2_SWITCH_COL,
  LEVEL_META,
} from './level1-2.level.ts'
import { profileRules } from './level-rules.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { stepSwitches } from '../game/switches.ts'
import { ECHO_LIFE_F, echoBoxAt } from '../echo/echo.ts'
import { WINDUP_F, WINDUP_RANGE_PX } from '../game/enemies.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { runAutopilot, TOOLKIT_VIEWPORT, type Takeoff } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { encounterList, firstLethalBeforeSafe } from '../toolkit/encounters.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { echoBeats, profileMap, type LevelToolkitProfile } from '../toolkit/level.ts'
import { powerUpReport } from '../toolkit/powerup.ts'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { WALK_MAX } from '../physics/constants.ts'
import { findTile, GOAL, SPAWN } from '../physics/tilemap.ts'

const LEVEL: LevelToolkitProfile = {
  id: '1-2',
  rows: LEVEL_1_2_ROWS,
  // 1-2's Echo use is the switch, not a mid-air Echo over a pit: the level has no Echo beat, so it
  // declares no answer. `requireEchoAnswer` refuses a level that has a beat and no answer, which is
  // what keeps this honest once the switch stretch is laid out.
  echoAtX: null,
  rules: profileRules(LEVEL_META),
}

const MAP = profileMap(LEVEL)

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

/** No input: the door tests hold Pip still and let the Echo age out. */
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('level 1-2 passes the level toolkit', () => {
  it('is cleared by the autopilot on the populated level, with no deaths', () => {
    const run = runAutopilot(LEVEL)

    const summary = JSON.stringify({
      won: run.won,
      died: run.died,
      frames: run.frames,
      deaths: run.deaths,
    })
    expect(run.won, summary).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
  })

  it('has no pit-based Echo beat: the Echo requirement is the door, not a gap', () => {
    // `sweepNoEcho` sweeps pits, and this level has none wide enough to be a beat. The Echo is
    // required by the door instead — the seal and door tests below carry that claim.
    expect(echoBeats(MAP)).toEqual([])
  })

  it('keeps every jump on the critical path inside the view it was made from', () => {
    const run = runAutopilot(LEVEL)
    expect(run.takeoffs.length).toBeGreaterThan(2)

    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
  })

  it('has a blind-jump check that actually fires: a planted off-screen landing is flagged', () => {
    // A check that cannot fire is worse than no check. This is the known-positive control.
    const planted: Takeoff = {
      frame: 0,
      x: 100,
      y: 176,
      viewLeft: 0,
      viewTop: 0,
      apexY: 176,
      landingFrame: 30,
      landingX: 500,
      landingY: 200,
    }
    expect(blindJumps([planted], VIEW_W)).toHaveLength(1)
  })

  it('lands in the rating guide 60-90 s band on the guide own `est.` base', () => {
    const spawn = findTile(MAP, SPAWN)
    const goal = findTile(MAP, GOAL)
    expect(spawn).not.toBeNull()
    expect(goal).not.toBeNull()

    // The guide's sanctioned fallback when no designer run exists yet: path pixels ÷ WALK_MAX.
    const estSeconds = ((goal?.x ?? 0) - (spawn?.x ?? 0)) / (WALK_MAX * 60)
    expect(estSeconds).toBeGreaterThanOrEqual(60)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('measures the view the renderer actually draws at 960x540', () => {
    expect(VIEW_W).toBe(398)
  })

  it('is the width and pit set its own metadata claims', () => {
    expect(MAP.cols).toBe(LEVEL_1_2_COLS)
    expect(LEVEL_1_2_PITS).toHaveLength(2)
  })

  it('places the corridor Echo switch and door, and the door starts closed', () => {
    const sim = createSim(MAP)
    // The level carries three door beats (the corridor lesson and the two forks) and the switch that
    // holds each. The corridor pair is the lesson, so it is looked up by column rather than by list
    // order — a fork door sits on an earlier row and would otherwise be found first.
    expect(sim.switches.switches).toHaveLength(3)
    expect(sim.switches.doors).toHaveLength(3)

    const sw = sim.switches.switches.find((candidate) => candidate.x === LEVEL_1_2_SWITCH_COL * TILE)
    const door = sim.switches.doors.find((candidate) => candidate.x === LEVEL_1_2_DOOR_COL * TILE)
    expect(sw, 'the corridor switch').toBeDefined()
    expect(door, 'the corridor door').toBeDefined()
    if (sw === undefined || door === undefined) return
    expect(door.open).toBe(false)
    // Three tiles tall and feet-anchored: its bottom edge is the ledge's floor.
    expect(door.h).toBe(48)
    expect(door.y + door.h).toBe(LEVEL_1_2_LEDGE.row * TILE)
  })

  it('opens the door only while the switch is pressed, so an Echo is what holds it', () => {
    const sim = createSim(MAP)
    const sw = sim.switches.switches.find((candidate) => candidate.x === LEVEL_1_2_SWITCH_COL * TILE)
    const door = sim.switches.doors.find((candidate) => candidate.x === LEVEL_1_2_DOOR_COL * TILE)
    expect(sw).toBeDefined()
    expect(door).toBeDefined()
    if (sw === undefined || door === undefined) return
    const onSwitch = { x: sw.x, y: sw.y, w: 12, h: 14 }
    // Away is the near side of the door (left of col 17), a spot reachable without an Echo. The old
    // `sw.x + 200` sat on the reward side (col 22.5), which only the Echo gets a player to — and the
    // corridor door now latches open there, so that spot is the wrong place to assert "shut".
    const away = { x: LEVEL_1_2_DOOR_COL * TILE - 30, y: sw.y, w: 12, h: 14 }

    stepSwitches(sim.switches, away, [])
    expect(door.open).toBe(false)

    stepSwitches(sim.switches, onSwitch, [])
    expect(door.open).toBe(true)

    // Pip walks off; the Echo left on the switch keeps pressing, which is the level's whole lesson.
    stepSwitches(sim.switches, away, [onSwitch])
    expect(door.open).toBe(true)

    stepSwitches(sim.switches, away, [])
    expect(door.open).toBe(false)
  })

  it('lets a player walk out of the reward pocket after the Echo expires (SC1/SC4)', () => {
    const sim = createSim(MAP)
    const sw = sim.switches.switches.find((c) => c.x === LEVEL_1_2_SWITCH_COL * TILE)
    const door = sim.switches.doors.find((c) => c.x === LEVEL_1_2_DOOR_COL * TILE)
    expect(sw, 'the corridor switch').toBeDefined()
    expect(door, 'the corridor door').toBeDefined()
    if (sw === undefined || door === undefined) return

    // Setup: the player is inside the pocket on the reward side — col 20, clear of the ? at col 23
    // and the Nimbus at col 24 — standing on the ledge floor at row 13. An Echo sits on the switch,
    // which is how a player who collected the reward got in.
    sim.player.x = 20 * TILE
    sim.player.y = LEVEL_1_2_LEDGE.row * TILE - sim.player.h
    sim.field.echoes.push({ x: sw.x, y: sw.y, w: 16, h: 16, life: 240 })

    const idle = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    // Hold still past the Echo's 240-frame life. The door must stay open via the occupancy latch.
    for (let f = 0; f < 260; f++) stepSim(sim, idle)
    expect(sim.field.echoes.length, 'the Echo has expired').toBe(0)
    expect(door.open, 'the door stays open while the player is on the reward side').toBe(true)

    // Walk left: the player must pass through the open door and off the ledge, out of the pocket.
    const walkLeft = { left: true, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    for (let f = 0; f < 180; f++) stepSim(sim, walkLeft)
    expect(sim.player.x + PLAYER_W, 'the player is past the door').toBeLessThanOrEqual(door.x)
  })

  it('shuts the corridor door on the frame the Echo on the switch expires (SC2/SC5)', () => {
    const sim = createSim(MAP)
    const sw = sim.switches.switches.find((candidate) => candidate.x === LEVEL_1_2_SWITCH_COL * TILE)
    const door = sim.switches.doors.find((candidate) => candidate.x === LEVEL_1_2_DOOR_COL * TILE)
    expect(sw, 'the corridor switch').toBeDefined()
    expect(door, 'the corridor door').toBeDefined()
    if (sw === undefined || door === undefined) return

    // The expiry twin of the `:145` case: that one stops the Echo by dropping it from the list a
    // frame at a time, so it never reaches the transition a player meets. Here Pip stands beneath the
    // lesson plate and jumps, leaving an Echo on it on the frame the Echo's 4 px foot box is in the
    // plate's cell — the placement a player makes, driven through `stepSim`, not a hand-built overlap.
    sim.player.x = LEVEL_1_2_SWITCH_COL * TILE + (TILE - PLAYER_W) / 2
    sim.player.y = LEVEL_1_2_LEDGE.row * TILE - sim.player.h
    stepSim(sim, IDLE)

    const cell = { x: sw.x, y: sw.y, w: TILE, h: TILE }
    let placed = false
    for (let i = 0; i < 200 && !placed; i++) {
      const box = echoBoxAt({ x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h })
      const inWindow =
        box.x + box.w > cell.x && box.x < cell.x + cell.w && box.y + box.h > cell.y && box.y < cell.y + cell.h
      stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0, echoPressed: inWindow && i > 0 })
      placed = sim.field.echoes.length > 0
      if (i > 5 && sim.player.grounded && !placed) break
    }
    expect(placed, 'the Echo is placed on the lesson plate').toBe(true)

    // Walk Pip clear of the plate to the near side of the door — the spot a player stands in while the
    // Echo holds the plate. Walking, not teleporting, keeps the approach on the real path; it also
    // takes him out of the plate's cell, so only the Echo presses it from here on.
    const nearSide = LEVEL_1_2_DOOR_COL * TILE - 4 * TILE
    for (let f = 0; f < 120 && sim.player.x < nearSide; f++) stepSim(sim, { ...IDLE, right: true })
    // Let the walk's momentum bleed off before the expiry window: friction carries a runner ~40 px
    // after the input stops, and a Pip left sliding into the doorway is the one case a closing door
    // must not shut on (it holds open while he overlaps). Settling first keeps this test on the
    // question it asks — the door shuts on the frame the Echo expires — rather than on the slide.
    for (let f = 0; f < 120 && (Math.abs(sim.player.vx) > 0.01 || !sim.player.grounded); f++) stepSim(sim, IDLE)
    expect(sim.player.x + PLAYER_W, 'Pip is clear of the doorway').toBeLessThanOrEqual(door.x)
    expect(sim.player.grounded, 'Pip has landed on the ledge').toBe(true)
    expect(sim.field.echoes.length, 'the Echo is still alive').toBe(1)
    expect(door.open, 'the door is open while the Echo holds the plate').toBe(true)

    // Hold still and let the Echo age out. `stepSim` runs `tickEchoes` then `stepSwitches` in the same
    // step, so the frame the Echo is dropped is the frame the door reads shut.
    let expiredOn = -1
    for (let f = 0; f < ECHO_LIFE_F + 10; f++) {
      stepSim(sim, IDLE)
      if (sim.field.echoes.length === 0) {
        expiredOn = f
        break
      }
    }
    expect(expiredOn, 'the Echo expires within its life').toBeGreaterThanOrEqual(0)
    expect(door.open, 'the door shuts on the frame the Echo expires').toBe(false)
  })

  it('keeps the switch lesson off the running line', () => {
    // The ledge is above the floor the autopilot runs on, so a player who never climbs still
    // finishes, and a player who climbs meets the mechanic with nothing to fall from.
    const spawnRow = LEVEL_1_2_ROWS.findIndex((row) => row.includes('S'))
    expect(spawnRow).toBeGreaterThan(0)
    expect(LEVEL_1_2_LEDGE.row).toBeLessThan(spawnRow)
    expect(LEVEL_1_2_LEDGE.firstCol).toBeLessThan(LEVEL_1_2_SWITCH_COL)
    expect(LEVEL_1_2_SWITCH_COL).toBeLessThan(LEVEL_1_2_DOOR_COL)
  })

  it('seals the door across the corridor, so it cannot be jumped over or walked around', () => {
    const sim = createSim(MAP)
    const door = sim.switches.doors.find((candidate) => candidate.x === LEVEL_1_2_DOOR_COL * TILE)
    expect(door).toBeDefined()
    if (door === undefined) return

    // The roof sits directly on the door's top edge. A jump peaks at about 67 px, which would clear
    // a free-standing 48 px door — the roof caps the rise at the door's own top, so it cannot.
    expect(door.y).toBe((LEVEL_1_2_CEILING.row + 1) * TILE)

    // The corridor is the ledge's full span, so there is no side route around the door either.
    expect(LEVEL_1_2_CEILING.firstCol).toBe(LEVEL_1_2_LEDGE.firstCol)
    expect(LEVEL_1_2_CEILING.lastCol).toBe(LEVEL_1_2_LEDGE.lastCol)
  })

  it('walls the corridor far end, leaving only the near mouth as an entrance', () => {
    const far = LEVEL_1_2_LEDGE.lastCol
    const near = LEVEL_1_2_LEDGE.firstCol
    for (const row of LEVEL_1_2_ROWS.slice(LEVEL_1_2_CEILING.row + 1, LEVEL_1_2_LEDGE.row)) {
      // Solid at the far end, open at the near end: the door is the only way through.
      expect(row[far]).toBe('#')
      expect(row[near]).toBe('.')
    }
  })

  it('claims both respawn points in order, so a death past either does not send Pip back to the spawn', () => {
    const sim = createSim(MAP)
    const spawn = findTile(MAP, SPAWN)
    expect(spawn).not.toBeNull()
    expect(sim.checkpoints).toHaveLength(2)
    expect(sim.checkpoints[0].x).toBe(LEVEL_1_2_EARLY_CHECKPOINT_COL * TILE)
    expect(sim.checkpoints[1].x).toBe(LEVEL_1_2_CHECKPOINT_COL * TILE)

    // The claim is an overlap with the checkpoint column, so standing Pip on it claims it.
    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y
      stepSim(sim, {
        left: false,
        right: false,
        jump: false,
        jumpPressed: false,
        sprint: false,
        echoPressed: false,
      })
      expect(sim.respawn.x).toBe(cp.x)
      expect(sim.respawn.x).not.toBe(spawn?.x)
    }
  })

  it('gives every attack at least 18 frames of wind-up', () => {
    // The engine's wind-up is an approach trigger: the hit lands WINDUP_F frames after the enemy
    // notices Pip. The criterion's 18-frame floor is read off this constant, not guessed.
    expect(WINDUP_F).toBeGreaterThanOrEqual(18)
    expect(WINDUP_RANGE_PX).toBeGreaterThan(0)
  })

  it('passes the checkpoint-gap check (D): both respawn gaps ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('passes the long-fall half of the blind-jump check (E): five tiles below every landing', () => {
    const run = runAutopilot(LEVEL)
    expect(unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
  })

  it('clears with every jump up to 3 frames late, and keeps a safe spot every ≤ 20 s (H)', () => {
    const jitter = jitterClear(LEVEL)
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.perturbationReal).toBe(true)

    const safe = safeSpotReport(LEVEL)
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash (K)', () => {
    const findings = fuzzLevel(LEVEL_1_2_ROWS, { runs: 12, frames: 2400, rulesFor: () => profileRules(LEVEL_META) })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('meets every mechanic safely before its first lethal use (L)', () => {
    const encounters = encounterList(MAP)
    expect(encounters.length).toBeGreaterThan(0)
    expect(firstLethalBeforeSafe(encounters)).toEqual([])
  })

  it('has no dead or marginal power-ups after the tail rebalance (O)', () => {
    // Before the rebalance the `?` at 218 sat after the checkpoint with no enemy between (dead), and
    // 252 sat after the checkpoint with only the goomba at 234 between (marginal — earned only on a
    // hit). Both are removed: the three remaining power-ups all sit before the checkpoint, where Pip
    // can still be Small, so each is earned (rating guide criterion 14, check O).
    const report = powerUpReport(MAP)
    expect(report.dead).toEqual([])
    expect(report.marginal).toEqual([])
    expect(report.earned).toEqual([23, 114, 133])
  })
})
