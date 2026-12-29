/**
 * Check H: the difficulty-curve proxies the rating guide uses until recorder data exists.
 *
 *   1. Jitter clear — the autopilot's critical path with every jump press up to 3 frames late. The
 *      guide's ±3 f is half the 6 f coyote and jump-buffer windows. An early press is absorbed by the
 *      buffer, so the late direction is the one that can eat a run-up: at a sprint a 3 f delay is 9 px
 *      further into the next riser, and a section that only clears on the exact frame is flagged.
 *   2. Safe-spot spacing — a hazard-free spot every ≤ 20 s of continuous platforming. Measured on the
 *      autopilot's route: a frame is safe when Pip is grounded on a tile, no live enemy is within the
 *      enemy wind-up range, and no pit is within two tiles ahead. The gaps between safe frames are the
 *      stretches with nowhere to breathe.
 *
 * Both are proxies, and the guide says so. Neither guesses a pass: a route that never finishes is
 * `applicable: false` (n/r), never a pass.
 */

import { eelStrikes, type ForceZone } from '../game/forces.ts'
import { groundUnder } from '../physics/collision.ts'
import { EPS, PLAYER_W, TILE } from '../physics/constants.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { autopilotDecision, resolveEchoPlacements } from './autopilot.ts'
import { findPits, profileMap, requireEchoAnswer, type LevelToolkitProfile, type ScriptedDriver } from './level.ts'

/**
 * Whether the run holds the sprint key: `true` or `false` forces it on every frame, and `'route'` lets
 * a scripted route press it itself — a route that holds the key for some jumps and lets it go for
 * others (2-2's slow Echoes) can be played no other way.
 */
export type SprintMode = boolean | 'route'

/** Half the 6 f coyote and jump-buffer windows: the guide's jitter tolerance. */
export const JITTER_F = 3
/** The delays the clear must survive: 0 through `JITTER_F` frames late. */
export const JUMP_DELAYS: readonly number[] = Array.from(
  { length: JITTER_F + 1 },
  (_, delay) => delay,
)
/** A safe, hazard-free spot every ≤ 20 s of continuous platforming. */
export const SAFE_SPOT_MAX_S = 20
/** An enemy inside this range is winding up; a spot there is not a breather. */
export const SAFE_ENEMY_RADIUS_PX = 64
/** How far ahead the route must be floor for a stop to be safe. */
export const SAFE_PIT_LOOKAHEAD_PX = 2 * TILE

export interface JitterRun {
  readonly delayF: number
  readonly won: boolean
  readonly deaths: number
  readonly frames: number
  /** The first frame a jump press actually fired — the evidence the delay was applied. */
  readonly firstJumpFrame: number | null
  /** Jump presses scheduled to fire late and how many actually fired (equal unless one was replaced). */
  readonly scheduled: number
  readonly delivered: number
  /** True when the run held the run key on any step. */
  readonly sprinted: boolean
}

export interface SafeSpotGap {
  readonly fromFrame: number
  readonly toFrame: number
  readonly seconds: number
}

export interface SafeSpotReport {
  /** False when the route never finished: the spacing cannot be judged, so it is n/r. */
  readonly applicable: boolean
  readonly gaps: readonly SafeSpotGap[]
  readonly longestSeconds: number
  readonly passes: boolean
}

/**
 * True when a World 4 force zone makes a spot no place to stop: a blade or an eel's stretch can hurt
 * there, water or a current moves him, wind or a fan pushes him off — a fan's still time is part of
 * its cycle, so a spot in its air is only safe over a whole turn — and a belt carries him away. An
 * updraft acts only in the air, so standing on the ground in one is safe.
 */
export function unsafeForce(
  box: { x: number; y: number; w: number; h: number },
  zones: readonly ForceZone[],
): boolean {
  for (const z of zones) {
    const overlaps = box.x + box.w > z.x + EPS && box.x < z.x + z.w - EPS && box.y + box.h > z.y + EPS && box.y < z.y + z.h - EPS
    switch (z.kind) {
      case 'saw-blade':
        if (overlaps) return true
        break
      case 'spark-eel':
        if (eelStrikes(z, box, false)) return true
        break
      case 'water':
      case 'flowing-water':
        if (overlaps) return true
        break
      case 'wind':
        if (overlaps) return true
        break
      case 'fan':
        if (overlaps) return true
        break
      case 'conveyor':
        // A belt carries what stands on it: the box sits on its top and never overlaps it.
        if (Math.abs(box.y + box.h - z.y) <= 0.01 && box.x + box.w > z.x + EPS && box.x < z.x + z.w - EPS) return true
        break
      case 'updraft':
        break
    }
  }
  return false
}

/** True when Pip could stop here and be out of every hazard's reach. */
function isSafeFrame(
  player: { x: number; y: number; h: number; grounded: boolean },
  map: ReturnType<typeof profileMap>,
  enemies: readonly { x: number; dead: boolean; mode: string }[],
  pits: ReadonlySet<number>,
  zones: readonly ForceZone[],
): boolean {
  if (!player.grounded) return false
  const box = { x: player.x, y: player.y, w: PLAYER_W, h: player.h }
  if (groundUnder(box, map) !== 'tile') return false
  if (unsafeForce(box, zones)) return false
  for (const enemy of enemies) {
    if (enemy.dead || enemy.mode === 'carried') continue
    if (Math.abs(enemy.x - player.x) < SAFE_ENEMY_RADIUS_PX) return false
  }
  for (const ahead of [TILE, SAFE_PIT_LOOKAHEAD_PX]) {
    const col = Math.floor((player.x + PLAYER_W + ahead) / TILE)
    if (col >= map.cols || pits.has(col)) return false
  }
  return true
}

interface Drive {
  readonly won: boolean
  readonly deaths: number
  readonly frames: number
  readonly safeFrames: readonly number[]
  readonly firstJumpFrame: number | null
  /** True when any step of the run held the run key (after the mode was applied). */
  readonly sprinted: boolean
  /** Jump presses scheduled to fire late (one per rising edge) and how many actually fired. */
  readonly scheduled: number
  readonly delivered: number
}

/**
 * Play the autopilot's route with every jump press delayed by `delayF` frames. The trigger is a
 * rising edge, so a held trigger does not re-schedule the press every frame; a delayed press is
 * queued and fires once. `collectSafe` records the frames that pass `isSafeFrame`.
 */
function drive(
  profile: LevelToolkitProfile,
  delayF: number,
  collectSafe: boolean,
  maxFrames: number,
  driverFactory?: () => ScriptedDriver,
  sprint: SprintMode = true,
): Drive {
  requireEchoAnswer(profile)
  const map = profileMap(profile)
  const sim = createSim(map, undefined, profile.rules)

  const safeFrames: number[] = []
  const pits = new Set(findPits(map).flatMap((pit) => Array.from({ length: pit.lastCol - pit.firstCol + 1 }, (_, i) => pit.firstCol + i)))
  let wasTrigger = false
  let pending = 0
  // The route sprints, so it offers the profile's sprint placements in order, exactly as
  // `runAutopilot` does — a level that needs more than one Echo would otherwise stall at the second
  // and read as a jitter failure.
  const placements = resolveEchoPlacements(profile, {}, true)
  let placementIndex = 0
  let echoUsed = false
  let firstJumpFrame: number | null = null
  let sprinted = false
  let scheduled = 0
  let delivered = 0
  const scripted = driverFactory?.() ?? null

  for (let frame = 0; frame < maxFrames; frame++) {
    let decision: { left: boolean; right: boolean; jump: boolean; jumpPressed: boolean; echoPressed: boolean; sprint?: boolean; up?: boolean; echoHeldF?: number }
    if (scripted !== null) {
      decision = scripted.input(sim)
    } else {
      const nextEchoAtX = placementIndex < placements.length ? placements[placementIndex] : null
      const auto = autopilotDecision(sim, nextEchoAtX, echoUsed)
      if (auto.echoReason === 'spot' && nextEchoAtX !== null) {
        placementIndex += 1
        echoUsed = placementIndex >= placements.length
      } else {
        echoUsed = auto.echoUsed
      }
      decision = auto
    }

    let jumpPressed = false
    if (decision.jumpPressed && !wasTrigger) {
      if (delayF <= 0) jumpPressed = true
      // `+ 1` because the countdown below also runs on this frame: `delayF = 1` must fire on the
      // next frame, not this one. A press scheduled while another is still pending replaces it, so
      // the scheduled and delivered counts are how a caller sees that a perturbation was lost.
      else {
        pending = delayF + 1
        scheduled += 1
      }
    }
    wasTrigger = decision.jumpPressed
    if (pending > 0) {
      pending -= 1
      if (pending === 0) {
        jumpPressed = true
        delivered += 1
      }
    }
    if (jumpPressed && firstJumpFrame === null) firstJumpFrame = frame
    const sprintInput = sprint === 'route' ? decision.sprint === true : sprint
    if (sprintInput) sprinted = true

    stepSim(sim, {
      left: decision.left,
      right: decision.right,
      jump: decision.jump,
      jumpPressed,
      sprint: sprintInput,
      echoPressed: decision.echoPressed,
      ...(decision.up === true ? { up: true } : {}),
      // World 3's warp is a hold: a route that holds the Echo key (the room's own players do) must keep it.
      ...(decision.echoHeldF !== undefined ? { echoHeldF: decision.echoHeldF } : {}),
    })
    if (collectSafe && isSafeFrame(sim.player, map, sim.enemies.enemies, pits, sim.forceZones)) safeFrames.push(frame)

    if (sim.goalReached) {
      return { won: true, deaths: sim.deaths, frames: frame + 1, safeFrames, firstJumpFrame, sprinted, scheduled, delivered }
    }
    if (sim.deaths > 0) {
      return { won: false, deaths: sim.deaths, frames: frame + 1, safeFrames, firstJumpFrame, sprinted, scheduled, delivered }
    }
  }
  return { won: false, deaths: sim.deaths, frames: maxFrames, safeFrames, firstJumpFrame, sprinted, scheduled, delivered }
}

/** One jitter run: the route with every jump press `delayF` frames late. */
export function runWithJumpDelay(
  profile: LevelToolkitProfile,
  delayF: number,
  driverFactory?: () => ScriptedDriver,
  sprint: SprintMode = true,
): JitterRun {
  const run = drive(profile, delayF, false, 4000, driverFactory, sprint)
  return {
    delayF,
    won: run.won,
    deaths: run.deaths,
    frames: run.frames,
    firstJumpFrame: run.firstJumpFrame,
    scheduled: run.scheduled,
    delivered: run.delivered,
    sprinted: run.sprinted,
  }
}

export interface JitterReport {
  readonly runs: readonly JitterRun[]
  /** True when every run clears with zero deaths. */
  readonly passes: boolean
  /** True when the delays actually changed the run — otherwise the check is vacuous. */
  readonly perturbationReal: boolean
  /** True when the run held the run key on any step (after the sprint mode was applied). */
  readonly sprinted: boolean
}

/**
 * The whole jitter check over the guide's 0–3 frame delays. It holds the sprint key; `sprint: false` plays
 * a scripted route that never sprints at its own speed instead, and `sprint: 'route'` plays a scripted
 * route that presses the key itself.
 */
export function jitterClear(
  profile: LevelToolkitProfile,
  driverFactory?: () => ScriptedDriver,
  sprint: SprintMode = true,
): JitterReport {
  const runs = JUMP_DELAYS.map((delay) => runWithJumpDelay(profile, delay, driverFactory, sprint))
  const base = runs[0].firstJumpFrame
  return {
    runs,
    passes: runs.every((run) => run.won && run.deaths === 0),
    // The perturbation is real only when each delay moved the first jump by exactly its delay.
    // Total frames can coincide when a level absorbs the shift later, so a frame-count comparison
    // would call a real perturbation vacuous — and a set-size check would pass on a coincidental
    // one-frame difference. The exact shift is the property the harness is supposed to provide.
    perturbationReal:
      base !== null &&
      runs.every((run) => run.firstJumpFrame === base + run.delayF),
    sprinted: runs.some((run) => run.sprinted),
  }
}

/** Gaps between safe frames, in seconds. The start and the finish are anchors of their own. */
export function safeSpotGaps(anchors: readonly number[]): SafeSpotGap[] {
  const gaps: SafeSpotGap[] = []
  for (let i = 1; i < anchors.length; i++) {
    gaps.push({
      fromFrame: anchors[i - 1],
      toFrame: anchors[i],
      seconds: (anchors[i] - anchors[i - 1]) / 60,
    })
  }
  return gaps
}

/** The safe-spot spacing over the autopilot's route, or n/r when the route does not finish. */
export function safeSpotReport(
  profile: LevelToolkitProfile,
  driverFactory?: () => ScriptedDriver,
  sprint: SprintMode = true,
): SafeSpotReport {
  const run = drive(profile, 0, true, 4000, driverFactory, sprint)
  if (!run.won) {
    return { applicable: false, gaps: [], longestSeconds: 0, passes: false }
  }
  // Anchor the spacing at the start and the finish, so a breather-free opening or ending is measured
  // rather than hidden by only looking between safe frames.
  const anchors = [0, ...run.safeFrames.filter((frame) => frame > 0 && frame < run.frames), run.frames]
  const gaps = safeSpotGaps(anchors)
  const longestSeconds = gaps.reduce((longest, gap) => Math.max(longest, gap.seconds), 0)
  return {
    applicable: true,
    gaps,
    longestSeconds,
    passes: longestSeconds <= SAFE_SPOT_MAX_S,
  }
}
