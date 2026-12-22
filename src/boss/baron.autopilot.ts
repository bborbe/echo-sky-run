// A scripted player for the Clockwork Baron: the fight's own "can it be finished" test.
//
// The general toolkit autopilot walks right and jumps gaps — it has no idea what a phase wants. This
// one is boss-shaped: each frame it reads the phase's weak point and does the one thing the phase
// demands — stand under it and jump, hold an Echo over a rod and jump off it, or stomp the body —
// placing an Echo so the hit is an Echo use at all. It drives the real `stepSim`, so a win here is a
// win in the game.

import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { LEVEL_ROWS } from '../levels/levelBaron.level.ts'
import { pistonDescending, PISTON_EXTEND_PX, PISTON_H, PISTON_W, type BoxOut } from '../game/props.ts'
import { PLAYER_W } from '../physics/constants.ts'
import {
  BARON_ARENA_ORIGIN,
  BARON_FLOOR_Y,
  baronDefeated,
  baronInIntro,
  baronPhase,
  baronWeakPoint,
  type BaronState,
} from './baron.ts'
import { createBossField, type BossField } from './field.ts'
import { BARON_INTRO_PISTON_X } from './intro.ts'

export interface BaronAutopilotRun {
  readonly won: boolean
  readonly hits: number
  readonly damageTaken: number
  readonly frames: number
  /** Every phase the run entered, in order — a test can read the progression off it. */
  readonly phases: readonly number[]
  /** True when the real step set `goalReached` on the 9th hit — the level-completion hand-off. */
  readonly goalReached: boolean
}

/** A sim on the arena level with a boss attached, the way `simRulesFor('1-B')` builds one. */
export function createBaronSim(): { sim: SimState; field: BossField } {
  const field = createBossField()
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, { boss: field })
  return { sim, field }
}

const NO_INPUT: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/**
 * The one thing the phase asks for, as this frame's input. Phase 2's first beat is the jam, so it
 * holds an Echo over a rod before it goes for the head.
 */
export function bossInput(sim: SimState, state: BaronState, scratch: BoxOut): SimInput {
  const p = sim.player
  if (baronDefeated(state)) return NO_INPUT
  const phase = baronPhase(state)
  if (phase === null) return NO_INPUT

  // The jam beat: hold an Echo above a rod's head so it stops at the Echo's underside. The intro
  // uses its own rod; phase 2 uses the arena's. Placing while the feet are in the band just above
  // the rest top is what makes the travel positive but under the full stroke.
  const jamRod = baronInIntro(state)
    ? { x: BARON_ARENA_ORIGIN + BARON_INTRO_PISTON_X, w: PISTON_W, y: BARON_FLOOR_Y - PISTON_H }
    : (sim.props.props.find((prop) => prop.kind === 'piston') ?? null)
  if (jamRod !== null && phase.echoUse === 'piston-jam-jump') {
    const held = 'stop' in jamRod ? (jamRod.stop ?? PISTON_EXTEND_PX) < PISTON_EXTEND_PX : false
    if (!held) {
      const feet = p.y + p.h
      // With no charge, stand clear of the old Echo's platform: an air charge refills only on the
      // tile floor, and standing on an Echo is exactly what stops it.
      // An Echo holds only a head that is below it, so a live rod is jammed on its way down: he waits at
      // the rod's near edge while it rises — clear of the hazard — and jumps once it descends.
      const live = 'stop' in jamRod
      const middle = jamRod.x + jamRod.w / 2
      const edge = p.x > middle ? jamRod.x + jamRod.w - 4 : jamRod.x + 4
      const target = sim.field.airCharges > 0 ? (live ? edge : middle) : jamRod.x - 30
      const dx = target - (p.x + PLAYER_W / 2)
      const under = sim.field.airCharges > 0 && Math.abs(dx) <= 6
      // An air charge refills only while standing on the tile floor, so the beat walks in, waits on
      // the ground for the charge, and only then jumps to place.
      const canJump = under && p.grounded && (!live || pistonDescending(jamRod, sim.frames))
      return {
        ...NO_INPUT,
        left: dx < -2,
        right: dx > 2,
        jump: p.vy < 0,
        jumpPressed: canJump,
        // No `echoes.length === 0` here: a stale Echo from an earlier phase can be sitting in the
        // room and still not be over the rod, so the beat needs to be allowed to place a fresh one.
        echoPressed:
          // Place on the DESCENT, low over the rod: the head lands at `rod.y - (echo.y + 4)`, and an
          // Echo left at the apex puts it far below the player, so the fall passes beside it. Coming
          // down puts him over the rod's columns at the height that makes the head land under him.
          !p.grounded && p.vy > 0 && sim.field.airCharges > 0 && feet > 136 && feet <= jamRod.y - 6,
      }
    }
  }

  // Between hits the rods and the bots are still live. Run to the room's far right, past the second
  // rod: the bots drop from the Baron at the arena's centre and walk, so distance is the only thing
  // that buys the 60-frame window.
  if (state.invulnFrames > 0 && state.phaseIndex >= 1) {
    const safe = 296 - (p.x + PLAYER_W / 2)
    return { ...NO_INPUT, left: safe < -2, right: safe > 2, jump: p.vy < 0, jumpPressed: p.grounded }
  }

  baronWeakPoint(state, scratch, sim.props.props)
  const dx = scratch.x + scratch.w / 2 - (p.x + PLAYER_W / 2)
  return {
    ...NO_INPUT,
    // A wide deadband: once he is under the weak point he must stop drifting and hop in place, or
    // the horizontal wobble keeps carrying him past the box on every descent.
    left: dx < -8,
    right: dx > 8,
    jump: p.vy < 0,
    // Time the hop to the wave: the band is live for 24 frames after a 30-frame windup and a hop is
    // ~40 frames, so taking off late in the windup keeps him above the floor for the whole window.
    // A free-running hop drifts out of phase and clips the band on a landing every few cycles.
    jumpPressed: p.grounded && (state.phaseIndex > 0 || state.attackFrame >= 22),
    // An Echo must be live for any hit to count, so place one at the top of the jump.
    echoPressed: !p.grounded && sim.field.airCharges > 0 && sim.field.echoes.length === 0,
  }
}

/** Run the fight with the scripted player. Deterministic: the same run twice gives the same result. */
export function runBaronAutopilot(maxFrames = 6000): BaronAutopilotRun {
  const { sim, field } = createBaronSim()
  const scratch: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
  const phases: number[] = []
  let frames = 0
  let status = field.status()
  while (frames < maxFrames && status.phase < 3) {
    if (status.phase !== phases[phases.length - 1]) phases.push(status.phase)
    stepSim(sim, bossInput(sim, field.state, scratch))
    status = field.status()
    frames += 1
  }
  return {
    won: status.phase >= 3,
    hits: status.hitsLanded,
    damageTaken: status.damageTaken,
    frames,
    phases,
    goalReached: sim.goalReached,
  }
}
