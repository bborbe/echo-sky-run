// A scripted player for FISTS: the fight's own "can it be finished" test. It drives the real
// `stepSim` through the test room `test-fists`, so a win here is a win in the game.
//
// Round 1: walk to 52 px left of his middle, jump, leave the Echo under its apex, land on it, jump
// again and land on the lamp; after a hit walk clear of the ring while the lamp is dark.
// Round 2: the same Echo jump, then leave the Echo before the clap closes, wait for the near fist to
// hold the caught Echo, climb the near fist and jump from it onto the lamp.
// Round 3: the same Echo jump, stay on the Echo above the charge (he trips on it), then drop to the
// floor 60 px beside the lying lamp and jump onto it.

import { parseLevel } from '../physics/tilemap.ts'
import type { AutopilotDriver } from '../autopilot-driver.ts'
import { createSim, stepSim, type BossHook, type SimInput, type SimState } from '../game/sim.ts'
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
  /** The frame of every hit, in order (six when the run wins). */
  readonly hitFrames: readonly number[]
  /** True when the real step set `goalReached` on the sixth hit — the level-completion hand-off. */
  readonly goalReached: boolean
  /** The hits landed when `goalReached` was first set, or -1 when it never was. */
  readonly goalAtHits: number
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
/** Where round 2's clap leaves a safe spot on the floor: clear of the closing fists at x 140. */
const R2_SAFE_X = 64

type Mode =
  | 'approach' | 'jump1' | 'land' | 'jump2' | 'dodge'
  | 'r2-idle' | 'r2-jump1' | 'r2-leave' | 'r2-evade' | 'r2-climb' | 'r2-hit'
  | 'r3-idle' | 'r3-jump1' | 'r3-wait' | 'r3-off' | 'r3-hit'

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

/** Walk straight at `target` and brake on it, for the short moves of rounds 2 and 3. */
function walkExact(x: number, vx: number, target: number): SimInput {
  const dx = target - x
  const stop = (vx * vx) / (2 * 0.09375) + 1.5
  let left = false
  let right = false
  if (dx > stop) right = true
  else if (dx < -stop) left = true
  else if (vx > 0.2) left = true
  else if (vx < -0.2) right = true
  else if (dx > 1.2) right = true
  else if (dx < -1.2) left = true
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

/**
 * The scripted player as one input per frame, for a sim the caller owns — the fight in the browser
 * shell as well as the test. Deterministic: the same fight gives the same inputs.
 */
export interface FistsAutopilot {
  /** The next frame's input, or NO_INPUT once the fight is won or the frame cap is reached. */
  next(): SimInput
  /** Frames of input handed out so far. */
  readonly frames: number
  /** True once the fight is won or the frame cap is reached. */
  readonly done: boolean
}

/** A scripted player over the live `sim` and its FISTS `field`. */
export function createFistsAutopilot(sim: SimState, field: FistsField, maxFrames = 12000): FistsAutopilot {
  const state: FistsState = field.state
  let activeRound = 1
  let mode: Mode = 'approach'
  let step = 0
  let frames = 0
  let lastHits = state.hitsLanded
  function next(): SimInput {
    while (frames < maxFrames && state.hp > 0) {
      if (state.hitsLanded > lastHits) {
        lastHits = state.hitsLanded
        if (state.hp > 0) {
          if (state.round === 1) mode = 'dodge'
          else if (state.round === 2) mode = 'r2-idle'
          else mode = 'r3-idle'
          step = 0
        }
      }
      if (state.round !== activeRound) {
        activeRound = state.round
        mode = state.round === 2 ? 'r2-idle' : 'r3-idle'
        step = 0
      }
      const p = sim.player
      const mid = p.x + 6
      const phase = fistsPhase(state)
      const a = state.cycleFrameNow - (state.cycle === 0 ? FISTS_FIRST_ANNOUNCE_F : FISTS_REST_F)
      let input: SimInput = NO_INPUT
      if (state.round === 1) {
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
      } else if (state.round === 2) {
        if (mode === 'r2-idle') {
          const announcing = phase === 'clap-announce' || phase === 'clap-close' || phase === 'clap-after'
          const atStand = Math.abs(STAND_X - p.x) <= 8
          if ((phase === 'cover' || announcing) && p.grounded && atStand) {
            mode = 'r2-jump1'
            step = 0
          } else if (announcing && state.roundRest === 0) {
            // The clap went for Pip before the Echo was there: step clear of the closing fists.
            const away = mid <= state.targetX ? state.targetX - 90 : state.targetX + 90
            input = walkTo(p.x, p.vx, Math.max(24, Math.min(360, away)))
          } else {
            input = walkTo(p.x, p.vx, STAND_X)
          }
        } else if (mode === 'r2-jump1') {
          input = {
            ...NO_INPUT,
            jump: step < FIRST_JUMP_HOLD_F,
            jumpPressed: step === 0,
            echoPressed: step === ECHO_PRESS_STEP,
          }
          step += 1
          if (step > 3 && p.grounded) {
            mode = p.onPlatform ? 'r2-leave' : 'r2-evade'
            step = 0
          }
        } else if (mode === 'r2-leave') {
          // Jump off the Echo to the left, clear of the closing fists.
          input = { ...NO_INPUT, left: true, jump: step < 20, jumpPressed: step === 0 }
          step += 1
          if (step > 3 && p.grounded) {
            mode = 'r2-evade'
            step = 0
          }
        } else if (mode === 'r2-evade') {
          input = walkExact(p.x, p.vx, R2_SAFE_X)
          if (phase === 'stuck') {
            mode = 'r2-climb'
            step = 0
          } else if (phase === 'miss' || phase === 'loose') {
            mode = 'r2-idle'
            step = 0
          }
        } else if (mode === 'r2-climb') {
          const side = state.stuckSide < 0 ? -1 : 1
          const climbX = side < 0 ? 100 : 272
          const toRight = side < 0
          if (p.onPlatform) {
            mode = 'r2-hit'
            step = 0
          } else if (Math.abs(climbX - p.x) <= 1.5 && p.grounded && p.vx === 0) {
            input = { ...NO_INPUT, right: toRight, left: !toRight, jump: true, jumpPressed: true }
            step = 1
            mode = 'r2-hit'
          } else if (step > 0 && p.grounded && step > 3) {
            // Missed the climb: walk back to the take-off spot and try again.
            step = 0
            input = walkExact(p.x, p.vx, climbX)
          } else if (step > 0) {
            input = { ...NO_INPUT, right: p.vy < 0 && toRight, left: p.vy < 0 && !toRight, jump: true }
            step += 1
          } else {
            input = walkExact(p.x, p.vx, climbX)
          }
          if (phase !== 'stuck' && phase !== 'loose' && phase !== 'miss' && step === 0 && !p.onPlatform && p.grounded) {
            mode = 'r2-idle'
          }
        } else {
          // r2-hit: from the near fist, jump toward the hat and land on the lamp.
          const side = state.stuckSide < 0 ? -1 : 1
          const rising = p.vy < 0
          input = { ...NO_INPUT, right: rising && side < 0, left: rising && side > 0, jump: true, jumpPressed: step === 0 }
          step += 1
          if (p.grounded && step > 3) {
            mode = p.onPlatform ? 'r2-hit' : 'r2-climb'
            step = 0
            if (p.onPlatform) input = NO_INPUT
          }
        }
      } else {
        if (mode === 'r3-idle') {
          const announcing = phase === 'charge-announce' || phase === 'charge' || phase === 'crash'
          const atStand = Math.abs(STAND_X - p.x) <= 8
          if ((phase === 'ready' || announcing) && p.grounded && atStand) {
            mode = 'r3-jump1'
            step = 0
          } else if (announcing && state.roundRest === 0 && state.chargeDir !== 0) {
            // The charge went for Pip before the Echo was there: cross behind him.
            input = walkTo(p.x, p.vx, state.chargeDir < 0 ? 340 : 44)
          } else {
            input = walkTo(p.x, p.vx, STAND_X)
          }
        } else if (mode === 'r3-jump1') {
          input = {
            ...NO_INPUT,
            jump: step < FIRST_JUMP_HOLD_F,
            jumpPressed: step === 0,
            echoPressed: step === ECHO_PRESS_STEP,
          }
          step += 1
          if (step > 3 && p.grounded) {
            mode = p.onPlatform ? 'r3-wait' : 'r3-off'
            step = 0
          }
        } else if (mode === 'r3-wait') {
          // Stand on the Echo above the lowered head: the charge trips on it.
          if (phase === 'lying') {
            mode = 'r3-off'
            step = 0
          } else if (!p.onPlatform && p.grounded && step > 10) {
            mode = 'r3-off'
            step = 0
          } else {
            step += 1
          }
        } else if (mode === 'r3-off') {
          if (phase !== 'lying') {
            mode = 'r3-idle'
            step = 0
          } else {
            const jumpMid = state.bossX - 50 >= 28 ? state.bossX - 50 : state.bossX + 50
            if (p.grounded && Math.abs(jumpMid - 6 - p.x) <= 1.5 && p.vx === 0) {
              mode = 'r3-hit'
              step = 0
            } else {
              input = walkExact(p.x, p.vx, jumpMid - 6)
            }
          }
        } else {
          // r3-hit: jump from the floor onto the lying lamp.
          const jumpMid = state.bossX - 50 >= 28 ? state.bossX - 50 : state.bossX + 50
          const toRight = jumpMid < state.bossX
          const rising = p.vy < 0
          input = { ...NO_INPUT, right: rising && toRight, left: rising && !toRight, jump: true, jumpPressed: step === 0 }
          step += 1
          if (p.grounded && step > 3) {
            mode = phase === 'lying' ? 'r3-off' : 'r3-idle'
            step = 0
          }
        }
      }
      frames += 1
      return input
    }
    return NO_INPUT
  }
  return {
    next,
    get frames(): number {
      return frames
    },
    get done(): boolean {
      return frames >= maxFrames || state.hp <= 0
    },
  }
}

/** Run the fight with the scripted player. Deterministic: the same run twice gives the same result. */
export function runFistsAutopilot(maxFrames = 12000): FistsAutopilotRun {
  const { sim, field } = createFistsSim()
  const state: FistsState = field.state
  const autopilot = createFistsAutopilot(sim, field, maxFrames)
  let firstHitFrame = -1
  const hitFrames: number[] = []
  let goalAtHits = -1
  while (!autopilot.done) {
    const beforeHits = state.hitsLanded
    stepSim(sim, autopilot.next())
    if (goalAtHits < 0 && sim.goalReached) goalAtHits = state.hitsLanded
    if (state.hitsLanded > beforeHits) {
      if (firstHitFrame < 0) firstHitFrame = sim.frames
      hitFrames.push(sim.frames)
    }
  }
  return {
    won: state.round === 3 && state.hp <= 0,
    hits: state.hitsLanded,
    damageTaken: state.damageTaken,
    frames: autopilot.frames,
    firstHitFrame,
    hitFrames,
    goalReached: sim.goalReached,
    goalAtHits,
  }
}

/**
 * The scripted fight as the live preview's driver: the same `AutopilotDriver` shape the route drivers
 * use, so the tile view can play 1-B's fight through the real `stepSim`. The preview builds a fresh
 * sim and a fresh driver on every focus, so `reset` has nothing to undo mid-run.
 */
export function createFistsPreviewDriver(sim: SimState, boss: BossHook): AutopilotDriver {
  if (!('state' in boss)) throw new Error("the preview fight is the Clockwork Baron's (FISTS)")
  const field = boss as FistsField
  const autopilot = createFistsAutopilot(sim, field)
  return {
    input: () => autopilot.next(),
    reset: () => {},
    get echoPlaced(): boolean {
      return false
    },
    get echoesPlaced(): number {
      return 0
    },
  }
}
