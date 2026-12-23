// A scripted player for FISTS, round 1 of the new Clockwork Baron: the fight's own "can it be
// finished" test. It drives the real `stepSim` through the test room `test-fists`, so a win here is
// a win in the game: it walks to 52 px left of his middle, jumps, leaves the Echo under its apex,
// lands on it, jumps again and lands on the lamp; after a hit it walks clear of the ring while the
// lamp is dark and goes back for the second hit.

import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { LEVEL_ROWS } from '../levels/test/test-fists.level.ts'
import {
  fistsLampLit,
  fistsPhase,
  FISTS_CENTER_X,
  FISTS_FIRST_ANNOUNCE_F,
  FISTS_REST_F,
  FISTS_RING_FOLLOW_F,
  type FistsState,
} from './fists.ts'
import { createFistsField, type FistsField } from './fists-field.ts'

export interface FistsAutopilotRun {
  readonly won: boolean
  readonly hits: number
  readonly damageTaken: number
  /** Frames the run took to win, or ran to its cap. */
  readonly frames: number
  /** The frame of the first hit, or -1 when the autopilot never landed one. */
  readonly firstHitFrame: number
  /** True when the real step set `goalReached` on the second hit — the level-completion hand-off. */
  readonly goalReached: boolean
}

/** A sim on the FISTS test room with the boss attached, the way `simRulesFor('test-fists')` builds one. */
export function createFistsSim(): { sim: SimState; field: FistsField } {
  const field = createFistsField()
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

/** Where he stands to jump: his middle 52 px left of the boss's middle. */
const STAND_X = FISTS_CENTER_X - 52 - 6
/** The frame of the first jump on which the Echo is pressed: the apex. */
const ECHO_PRESS_STEP = 25
/** Frames the jump key is held on the first jump. */
const FIRST_JUMP_HOLD_F = 45
/** How far from the ring the autopilot walks to be clear of a slam. */
const SAFE_FROM_RING_PX = 80

type Mode = 'approach' | 'jump1' | 'land' | 'jump2' | 'dodge'

/** Walk toward `target` with a brake: full speed far away, reverse thrust in the stopping zone. */
function walkTo(x: number, vx: number, target: number): SimInput {
  const dx = target - x
  let left = false
  let right = false
  if (dx > 30) right = true
  else if (dx < -30) left = true
  else if (vx > 0.2) left = true
  else if (vx < -0.2) right = true
  else if (dx > 1.5) right = true
  else if (dx < -1.5) left = true
  return { ...NO_INPUT, left, right }
}

/** Where to stand to be clear of the ring: 80 px to its side with room, clamped to the room. */
function safeTarget(mid: number, ringX: number): number {
  let target = mid <= ringX ? ringX - SAFE_FROM_RING_PX : ringX + SAFE_FROM_RING_PX
  if (target < 22) target = ringX + SAFE_FROM_RING_PX
  if (target > 362) target = ringX - SAFE_FROM_RING_PX
  if (target < 22) target = 22
  if (target > 362) target = 362
  return target
}

/** Run the fight with the scripted player. Deterministic: the same run twice gives the same result. */
export function runFistsAutopilot(maxFrames = 4000): FistsAutopilotRun {
  const { sim, field } = createFistsSim()
  const state: FistsState = field.state
  let mode: Mode = 'approach'
  let step = 0
  let firstHitFrame = -1
  let frames = 0
  while (frames < maxFrames && state.hp > 0) {
    const p = sim.player
    const mid = p.x + 6
    const phase = fistsPhase(state)
    const a = state.cycleFrameNow - (state.cycle === 0 ? FISTS_FIRST_ANNOUNCE_F : FISTS_REST_F)
    let input: SimInput = NO_INPUT
    if (mode === 'dodge') {
      input = walkTo(p.x, p.vx, safeTarget(mid, state.ringX))
      if (fistsLampLit(state) && (phase === 'rest' || phase === 'lie' || phase === 'back')) mode = 'approach'
    } else if (mode === 'approach') {
      // A frozen ring about to slam: get out of its way first.
      if ((phase === 'announce' && a >= FISTS_RING_FOLLOW_F) || phase === 'slam' || phase === 'floor') {
        mode = 'dodge'
        continue
      }
      input = walkTo(p.x, p.vx, STAND_X)
      const atStand = Math.abs(STAND_X - p.x) <= 1.5 && p.grounded && p.vx === 0
      if (atStand && fistsLampLit(state) && (phase === 'rest' || phase === 'lie' || phase === 'back')) {
        mode = 'jump1'
        step = 0
      }
    } else if (mode === 'jump1') {
      input = {
        ...NO_INPUT,
        jump: step < FIRST_JUMP_HOLD_F,
        jumpPressed: step === 0,
        echoPressed: step === ECHO_PRESS_STEP,
      }
      step += 1
      if (step > 3 && p.grounded) {
        mode = 'land'
        step = 0
      }
    } else if (mode === 'land') {
      if (p.grounded && p.onPlatform) {
        mode = 'jump2'
        step = 0
      } else if (p.grounded && step > 5) {
        mode = 'approach'
      } else {
        step += 1
      }
    } else {
      // jump2: rise toward his middle, jump held, and land on the lamp.
      const rising = p.vy < 0
      input = { ...NO_INPUT, right: rising, jump: true, jumpPressed: step === 0 }
      step += 1
      if (p.grounded && step > 3) mode = 'approach'
    }
    const beforeHits = state.hitsLanded
    stepSim(sim, input)
    frames += 1
    if (state.hitsLanded > beforeHits) {
      if (firstHitFrame < 0) firstHitFrame = sim.frames
      if (state.hp > 0) mode = 'dodge'
    }
  }
  return {
    won: state.hp <= 0,
    hits: state.hitsLanded,
    damageTaken: state.damageTaken,
    frames,
    firstHitFrame,
    goalReached: sim.goalReached,
  }
}
