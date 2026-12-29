import { describe, expect, it } from 'vitest'
import { createFistsAutopilot } from '../boss/fists.autopilot.ts'
import type { FistsField } from '../boss/fists-field.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { LEVEL_ROWS as BARON_ROWS } from '../levels/levelBaron.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { keyName } from '../ui/bindings.ts'
import { missingGlyphs } from './art/font.ts'
import {
  BARON_HIT_STOP_F,
  BARON_SHAKE_F,
  DEATH_HOLD_F,
  ECHO_REFUSED_F,
  GHOST_HINT_FADE_F,
  ECHO_REFUSED_TEXT,
  FLAG_GREW_F,
  FLAG_GREW_TEXT,
  NO_CHARGE_TEXT,
  COIN_CUE_F,
  LIFT_SPENT_F,
  NIMBUS_CUE_F,
  NIMBUS_SHOWN_F,
  SECRET_FLASH_F,
  SECRET_FOUND_F,
  SECRET_FOUND_TEXT,
  nimbusGlideText,
  NO_ROOM_TEXT,
  NO_WARP_TEXT,
  ONE_ECHO_TEXT,
  HIT_STOP_STOMP_F,
  Juice,
  SHAKE_F,
  baronHitThisStep,
  SHAKE_PX,
  SLIME_PLATE_TEXT,
  WALL_SIGN_F,
  WALL_SIGN_FADE_F,
  type StepFacts,
} from './juice.ts'

const BOX = { x: 100, y: 178, w: 12, h: 14 }

/** A quiet step: standing on the ground, nothing happening. */
function facts(over: Partial<StepFacts> = {}): StepFacts {
  return {
    inputDir: 0,
    grounded: true,
    wasGrounded: true,
    prevVy: 0,
    vx: 0,
    vy: 0,
    player: BOX,
    stomps: [],
    died: false,
    deathBox: BOX,
    deathSuper: false,
    bigHit: false,
    baronHit: false,
    echoPlaced: null,
    echoRefused: false,
    blockHit: null,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    superForm: false,
    ...over,
  }
}

/** One fixed step the way the shell runs it: a held step only counts down, a normal one ages and observes. */
function step(j: Juice, f: StepFacts = facts()): void {
  if (j.holding()) {
    j.tickHold()
    return
  }
  j.tick()
  j.observe(f)
}

const JUMP = facts({ wasGrounded: true, grounded: false, vy: -5 })
const LAND = facts({ wasGrounded: false, grounded: true, prevVy: 3 })
const STOMP = facts({
  grounded: false,
  wasGrounded: false,
  vy: -4.5,
  stomps: [{ kind: 'gear-goomba', x: 110, y: 176, w: 16, h: 16 }],
})
const DEATH = facts({ died: true, deathBox: { x: 300, y: 150, w: 12, h: 14 } })
const BIG_HIT = facts({ bigHit: true })
const BARON_HIT = facts({ baronHit: true })

function scaledFrames(j: Juice, trigger: StepFacts): number {
  step(j, trigger)
  let n = 0
  for (let i = 0; i < 20; i++) {
    const s = j.pipScale()
    if (s.sx !== 1 || s.sy !== 1) n++
    step(j, facts({ grounded: trigger.grounded, wasGrounded: trigger.grounded }))
  }
  return n
}

function shakeFrames(j: Juice, trigger: StepFacts): { frames: number; peak: number } {
  step(j, trigger)
  let frames = 0
  let peak = 0
  for (let i = 0; i < 40; i++) {
    const o = j.shakeOffset()
    if (o.x !== 0 || o.y !== 0) frames++
    peak = Math.max(peak, Math.abs(o.x), Math.abs(o.y))
    step(j)
  }
  return { frames, peak }
}

describe('juice', () => {
  it('stretches Pip on take-off and squashes him on landing, each for at least 4 frames', () => {
    expect(scaledFrames(new Juice(), JUMP)).toBeGreaterThanOrEqual(4)
    expect(scaledFrames(new Juice(), LAND)).toBeGreaterThanOrEqual(4)
    const j = new Juice()
    step(j, JUMP)
    expect(j.pipScale().sy).toBeGreaterThan(1)
    const k = new Juice()
    step(k, LAND)
    expect(k.pipScale().sy).toBeLessThan(1)
  })

  it('kicks up dust on a landing and on a skid, and none while standing', () => {
    const live = (j: Juice): number => j.particles.filter((p) => p.active && p.kind === 'dust').length
    const still = new Juice()
    for (let i = 0; i < 10; i++) step(still)
    expect(live(still)).toBe(0)

    const landing = new Juice()
    step(landing, LAND)
    expect(live(landing)).toBeGreaterThan(0)

    const skid = new Juice()
    step(skid, facts({ inputDir: -1, vx: 2 }))
    expect(live(skid)).toBeGreaterThan(0)
  })

  it('holds the simulation for exactly 3 fixed steps after a stomp', () => {
    const j = new Juice()
    step(j, STOMP)
    let held = 0
    while (j.holding()) {
      held++
      step(j)
    }
    expect(held).toBe(HIT_STOP_STOMP_F)
    expect(HIT_STOP_STOMP_F).toBeGreaterThanOrEqual(2)
    expect(HIT_STOP_STOMP_F).toBeLessThanOrEqual(4)
  })

  it('lays a stomped Gear-Goomba flat for at least 8 frames', () => {
    const j = new Juice()
    step(j, STOMP)
    let flat = 0
    for (let i = 0; i < 40; i++) {
      if (j.effects.some((e) => e.active && e.kind === 'goomba-flat')) flat++
      step(j)
    }
    expect(flat).toBeGreaterThanOrEqual(8)
  })

  it('shakes the screen on a death and on a Super → Small hit — briefly and by at most 2 px', () => {
    for (const trigger of [DEATH, BIG_HIT]) {
      const { frames, peak } = shakeFrames(new Juice(), trigger)
      expect(frames).toBeGreaterThan(0)
      expect(frames).toBeLessThanOrEqual(SHAKE_F)
      expect(peak).toBeLessThanOrEqual(SHAKE_PX)
    }
  })

  it('fires a 2-step hit-stop and a 10-frame shake on a hit to the Baron', () => {
    const j = new Juice()
    step(j, BARON_HIT)
    expect(j.hitStop).toBe(BARON_HIT_STOP_F)
    expect(j.hitStop).toBe(2)
    expect(j.shake).toBe(BARON_SHAKE_F)
    expect(j.shake).toBe(10)
    // The death shake is a different constant: a Baron hit is the heavier blow.
    expect(BARON_SHAKE_F).toBeGreaterThan(SHAKE_F)
    expect(j.holding()).toBe(true)
    // It holds for exactly two steps, then the world runs again.
    j.tickHold()
    expect(j.hitStop).toBe(1)
    j.tickHold()
    expect(j.hitStop).toBe(0)
    expect(j.holding()).toBe(false)
  })

  it('draws a shake offset on a Baron hit, and zero while reduced motion is on', () => {
    const j = new Juice()
    step(j, BARON_HIT)
    const o = j.shakeOffset()
    expect(Math.abs(o.x) + Math.abs(o.y)).toBeGreaterThan(0)
    // Reduced motion zeroes the offset but the counter keeps counting down.
    j.reducedMotion = true
    expect(j.shakeOffset()).toEqual({ x: 0, y: 0 })
    const before = j.shake
    j.tick()
    expect(j.shake).toBe(before - 1)
  })

  it('never shakes on a stomp, a jump or a landing', () => {
    for (const trigger of [STOMP, JUMP, LAND]) {
      expect(shakeFrames(new Juice(), trigger).frames).toBe(0)
    }
  })

  it('plays the death pop for at least 8 distinct frames and gives control back within 18', () => {
    const j = new Juice()
    step(j, DEATH)
    const seen = new Set<string>()
    let held = 0
    while (j.holding()) {
      const death = j.effects.find((e) => e.active && e.kind === 'death')
      if (death) {
        const pose = Juice.deathPose(death.age)
        seen.add(`${pose.frame}:${pose.dy}`)
      }
      held++
      step(j)
    }
    expect(seen.size).toBeGreaterThanOrEqual(8)
    expect(held).toBeLessThanOrEqual(DEATH_HOLD_F)
    // The death step itself, the held steps, then the first controlled step.
    expect(1 + held + 1).toBeLessThanOrEqual(18)
  })

  it('rings and sparks an Echo placement and keeps the ghost in the pose it was placed in', () => {
    const j = new Juice()
    step(j, facts({ echoPlaced: { x: 90, y: 150, w: 32, h: 4 }, pose: 'fall', facing: -1 }))
    expect(j.effects.some((e) => e.active && e.kind === 'spawn-ring')).toBe(true)
    expect(j.particles.filter((p) => p.active && p.kind === 'spark').length).toBeGreaterThanOrEqual(4)
    expect(j.ghosts.at(-1)).toMatchObject({ x: 90, y: 150, pose: 'fall', facing: -1 })
  })

  it('fizzles a refused Echo', () => {
    const j = new Juice()
    step(j, facts({ echoRefused: true }))
    expect(j.effects.some((e) => e.active && e.kind === 'fizzle')).toBe(true)
  })

  // The operator played 1-2 on 2026-11-29 and reported "press c does not work on the current
  // position". The refusal was already wired — fizzle, sprite and sound — so the defect was that a
  // player could not read it. The cue has to say what happened and what to do instead.
  it('carries the fix — jump — and the font can draw every glyph of it', () => {
    expect(ECHO_REFUSED_TEXT).toContain('JUMP')
    expect(missingGlyphs(ECHO_REFUSED_TEXT)).toEqual([])
  })

  it('the slime-only plate refuses a ghost on it: ONLY THE SLIME is up while the ghost sits there, and clears once it is gone', () => {
    expect(missingGlyphs(SLIME_PLATE_TEXT), 'every glyph of the plate refusal is in the font').toEqual([])
    const j = new Juice()
    // Fades in over its first frames (the draw reads the age as ECHO_REFUSED_F - cue) and is held readable.
    step(j, facts({ plateRefused: true }))
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F - 1, SLIME_PLATE_TEXT])
    for (let i = 1; i < GHOST_HINT_FADE_F; i++) step(j, facts({ plateRefused: true }))
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F - GHOST_HINT_FADE_F, SLIME_PLATE_TEXT])
    expect(ECHO_REFUSED_F - j.refusedCue, 'the fade-in has advanced (alpha > 0)').toBeGreaterThanOrEqual(3)
    for (let i = 0; i < 30; i++) step(j, facts({ plateRefused: true }))
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F - GHOST_HINT_FADE_F, SLIME_PLATE_TEXT])
    // The ghost gone (recalled or faded): the bubble counts down like any refusal and clears.
    for (let i = 0; i < ECHO_REFUSED_F; i++) step(j, facts())
    expect(j.refusedCue).toBe(0)
  })

  it('stays up for ECHO_REFUSED_F frames after a grounded refusal, then clears', () => {
    const j = new Juice()
    step(j, facts({ echoRefused: true, grounded: true }))
    expect(j.refusedCue).toBe(ECHO_REFUSED_F)
    for (let i = 0; i < ECHO_REFUSED_F; i++) step(j, facts({ grounded: true }))
    expect(j.refusedCue).toBe(0)
  })

  it('the boss ghost hint is up while it is asked for, fades in so it is seen, and leaves the frame it stops (it does not linger like a refusal)', () => {
    const j = new Juice()
    step(j, facts({ ghostHint: true }))
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F - 1, ECHO_REFUSED_TEXT])
    // Held while asked for, aged over its first frames: the draw fades the bubble in by ECHO_REFUSED_F - cue.
    for (let i = 1; i < GHOST_HINT_FADE_F; i++) step(j, facts({ ghostHint: true }))
    expect(j.refusedCue).toBe(ECHO_REFUSED_F - GHOST_HINT_FADE_F)
    expect(ECHO_REFUSED_F - j.refusedCue).toBeGreaterThanOrEqual(3)
    expect(j.refusedText).toBe(ECHO_REFUSED_TEXT)
    for (let i = 0; i < 30; i++) step(j, facts({ ghostHint: true }))
    expect(j.refusedCue).toBe(ECHO_REFUSED_F - GHOST_HINT_FADE_F)
    // The ring stops following (the cage locks, or a ghost comes out): the label is gone at once.
    step(j, facts({ ghostHint: false }))
    expect(j.refusedCue).toBe(0)
    // Asked for again later, it fades in again.
    step(j, facts({ ghostHint: true }))
    expect(j.refusedCue).toBe(ECHO_REFUSED_F - 1)
  })

  it('is not raised by a successful placement, so the two read differently', () => {
    const j = new Juice()
    step(j, facts({ echoPlaced: { x: 90, y: 150, w: 32, h: 4 } }))
    expect(j.refusedCue).toBe(0)
    expect(j.effects.some((e) => e.active && e.kind === 'spawn-ring')).toBe(true)
  })

  it('is raised on a net as well, where jumping off is the fix', () => {
    const j = new Juice()
    step(j, facts({ echoRefused: true, grounded: false, onNet: true }))
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, ECHO_REFUSED_TEXT])
  })

  it('an airborne press with the charge spent says TOUCH THE GROUND, not JUMP THEN C', () => {
    expect(missingGlyphs(NO_CHARGE_TEXT), 'every glyph of the no-charge reason is in the font').toEqual([])
    expect(NO_CHARGE_TEXT).not.toContain('JUMP')
    const j = new Juice()
    step(j, facts({ echoRefused: true, grounded: false, echoRefusal: 'charge' }))
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_CHARGE_TEXT])
    // The brief fizzle still marks the press.
    expect(j.effects.some((e) => e.active && e.kind === 'fizzle')).toBe(true)
  })

  it('every refusal reason has its own words, and the font can draw each', () => {
    for (const text of [NO_CHARGE_TEXT, NO_ROOM_TEXT, ONE_ECHO_TEXT, ECHO_REFUSED_TEXT]) expect(missingGlyphs(text), text).toEqual([])
    const said = (reason: 'charge' | 'wall' | 'one-echo' | 'ground', over: Partial<StepFacts> = {}): string => {
      const j = new Juice()
      step(j, facts({ echoRefused: true, echoRefusal: reason, ...over }))
      return j.refusedCue > 0 ? j.refusedText : ''
    }
    expect(said('charge', { grounded: false })).toBe(NO_CHARGE_TEXT)
    expect(said('wall', { grounded: false, echoWall: { box: { x: 90, y: 150, w: 32, h: 4 }, parts: [{ x: 112, y: 150, w: 10, h: 4 }] } })).toBe(NO_ROOM_TEXT)
    expect(said('one-echo', { grounded: false })).toBe(ONE_ECHO_TEXT)
    expect(said('ground')).toBe(ECHO_REFUSED_TEXT)
  })

  it('a charge refusal on the ground says TOUCH THE GROUND too, not JUMP THEN C, which would not help', () => {
    const j = new Juice()
    step(j, facts({ echoRefused: true, grounded: true, echoRefusal: 'charge' }))
    expect(j.refusedText).toBe(NO_CHARGE_TEXT)
  })

  it('a press the placement called wall shows the wall sign and NO ROOM even when he has landed by the step end', () => {
    // The press was made in the air, just above the floor: the placement saw the Echo's box stick in
    // the floor tile and said wall. The bubble shows that decision, not the step-end `grounded`.
    const echoWall = { box: { x: 90, y: 150, w: 32, h: 4 }, parts: [{ x: 112, y: 150, w: 10, h: 4 }] }
    const j = new Juice()
    step(j, facts({ echoRefused: true, echoWall, grounded: true, wasGrounded: false, echoRefusal: 'wall' }))
    expect(j.wallSign).toEqual(echoWall)
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
  })

  it('an airborne press whose Echo would stick in the floor just below says NO ROOM beside the wall sign', () => {
    const echoWall = { box: { x: 90, y: 150, w: 32, h: 4 }, parts: [{ x: 90, y: 150, w: 32, h: 4 }] }
    const j = new Juice()
    step(j, facts({ echoRefused: true, echoWall, grounded: false, wasGrounded: false, echoRefusal: 'wall' }))
    expect(j.wallSign).toEqual(echoWall)
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
  })

  it('the flag that grows Pip says why for FLAG_GREW_F frames, then clears', () => {
    expect(missingGlyphs(FLAG_GREW_TEXT), 'every glyph of the flag reason is in the font').toEqual([])
    const j = new Juice()
    step(j, facts({ flagGrew: true }))
    expect([j.grewCue, j.grewText]).toEqual([FLAG_GREW_F, FLAG_GREW_TEXT])
    expect(j.refusedCue).toBe(0)
    for (let i = 0; i < FLAG_GREW_F; i++) step(j, facts())
    expect(j.grewCue).toBe(0)
  })

  it('a refusal pauses the flag-growth reason instead of clearing it, and it shows again after', () => {
    const j = new Juice()
    step(j, facts({ flagGrew: true }))
    expect(j.grewCue).toBe(FLAG_GREW_F)
    step(j, facts({ echoRefused: true, echoRefusal: 'charge', grounded: false }))
    expect([j.refusedCue, j.refusedText, j.grewCue]).toEqual([ECHO_REFUSED_F, NO_CHARGE_TEXT, FLAG_GREW_F - 1])
    // Held while the refusal is up: the count does not run down.
    for (let i = 0; i < ECHO_REFUSED_F - 1; i++) step(j, facts({ grounded: false }))
    expect(j.refusedCue).toBe(1)
    expect(j.grewCue).toBe(FLAG_GREW_F - 1)
    // The refusal ends and the reason still has its whole time left.
    step(j, facts({ grounded: false }))
    expect(j.refusedCue).toBe(0)
    expect(j.grewCue).toBe(FLAG_GREW_F - 1)
    for (let i = 0; i < FLAG_GREW_F - 1; i++) step(j, facts())
    expect(j.grewCue).toBe(0)
    // The other order: a refusal is already up when the flag grows. It keeps the bubble until it
    // expires, and the flag reason — still counting — shows once the refusal is gone.
    const k = new Juice()
    step(k, facts({ echoRefused: true, echoRefusal: 'ground', grounded: true }))
    step(k, facts({ flagGrew: true }))
    expect(k.refusedCue).toBe(ECHO_REFUSED_F - 1)
    expect(k.grewCue).toBe(FLAG_GREW_F)
  })

  it('clears both bubbles on a death and after a room restart; a held step (pause) leaves them', () => {
    for (const ending of [{ died: true }, { roomRestarted: true }] as const) {
      const j = new Juice()
      step(j, facts({ flagGrew: true }))
      step(j, facts({ echoRefused: true, echoRefusal: 'charge', grounded: false }))
      expect(j.refusedCue).toBeGreaterThan(0)
      expect(j.grewCue).toBeGreaterThan(0)
      j.tickHold()
      expect([j.refusedCue > 0, j.grewCue > 0], 'a held step keeps both').toEqual([true, true])
      step(j, facts({ grounded: false, ...ending }))
      expect([j.refusedCue, j.grewCue], JSON.stringify(ending)).toEqual([0, 0])
    }
  })

  it('the Keeper’s ghost hint never covers the answer to C, and returns once the refusal is gone', () => {
    const j = new Juice()
    step(j, facts({ ghostHint: true }))
    expect(j.refusedText).toBe(ECHO_REFUSED_TEXT)
    step(j, facts({ ghostHint: true, echoRefused: true, echoRefusal: 'charge', grounded: false }))
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_CHARGE_TEXT])
    step(j, facts({ ghostHint: true, grounded: false }))
    expect([j.refusedCue, j.refusedText], 'the hint stands down while the refusal counts').toEqual([ECHO_REFUSED_F - 1, NO_CHARGE_TEXT])
    for (let i = 0; i < ECHO_REFUSED_F; i++) step(j, facts({ ghostHint: true, grounded: false }))
    expect(j.refusedText, 'the hint is back after the refusal').toBe(ECHO_REFUSED_TEXT)
  })

  describe('the sign of an Echo a wall refused', () => {
    const echoWall = { box: { x: 90, y: 150, w: 32, h: 4 }, parts: [{ x: 112, y: 150, w: 10, h: 4 }] }
    const WALLED = facts({ echoRefused: true, echoWall, echoRefusal: 'wall', grounded: false, wasGrounded: false })
    const AIR = facts({ grounded: false, wasGrounded: false })

    it('is up on the very step of the press, stays 75 steps, fades over its last 15 and is gone', () => {
      const j = new Juice()
      expect(j.wallSign).toBeNull()
      step(j, WALLED)
      expect(j.wallSign).toEqual(echoWall)
      const alphas: number[] = []
      let up = 0
      while (j.wallSign !== null && up < 100) {
        alphas.push(j.wallSignLook().alpha)
        up++
        step(j, AIR)
      }
      expect(WALL_SIGN_F).toBe(75)
      expect(WALL_SIGN_FADE_F).toBe(15)
      expect(up).toBe(WALL_SIGN_F)
      // 1.25 s at 60 steps a second — long enough to read.
      expect(up / 60).toBeCloseTo(1.25, 2)
      expect(alphas[0]).toBe(1)
      expect(alphas.at(-1)).toBeLessThan(0.2)
      expect(alphas).toEqual([...alphas].sort((a, b) => b - a))
      // Full strength until the last 15 frames, and those fade.
      expect(alphas.filter((a) => a < 1)).toHaveLength(WALL_SIGN_FADE_F)
      expect(alphas.slice(0, WALL_SIGN_F - WALL_SIGN_FADE_F).every((a) => a === 1)).toBe(true)
    })

    it('stays where the ghost would have stood after Pip lands and walks on', () => {
      const j = new Juice()
      step(j, WALLED)
      // Landed on the floor, then walking on: the sign is still where the press put it.
      for (let i = 0; i < 30; i++) step(j, facts({ grounded: true, wasGrounded: true, vx: 2, inputDir: 1 }))
      expect(j.wallSign).toEqual(echoWall)
      // And it still ends on its own frame count.
      let left = 0
      while (j.wallSign !== null && left < 100) {
        left++
        step(j, facts({ grounded: true, wasGrounded: true }))
      }
      expect(left).toBe(WALL_SIGN_F - 30)
    })

    it('an empty press names the lamp while one burns, and says NO ECHOES only when none does', () => {
      const cue = (lampBurns: boolean): string => {
        const j = new Juice()
        step(j, facts({ echoPressed: true, echoLimitRefused: true, lampBurns }))
        return j.refusedText
      }
      expect([cue(true), cue(false)]).toEqual(['TOUCH THE LAMP', 'NO ECHOES'])
    })

    it('ends at once on a new press that does not place a ghost, and starts fresh on one the wall refuses', () => {
      const other = { box: { x: 200, y: 150, w: 32, h: 4 }, parts: [{ x: 200, y: 150, w: 10, h: 4 }] }
      for (const next of [
        facts({ echoPressed: true, echoRefused: true, grounded: false, wasGrounded: false }),
        facts({ echoPressed: true, echoLimitRefused: true, grounded: false, wasGrounded: false }),
      ]) {
        const j = new Juice()
        step(j, WALLED)
        step(j, next)
        expect(j.wallSign).toBeNull()
      }
      // A press the wall refuses again moves the sign to the new spot and restarts its count.
      const j = new Juice()
      step(j, WALLED)
      for (let i = 0; i < 40; i++) step(j, AIR)
      step(j, facts({ echoPressed: true, echoRefused: true, echoWall: other, grounded: false, wasGrounded: false }))
      expect(j.wallSign).toEqual(other)
      expect(j.wallSignF).toBe(WALL_SIGN_F)
    })

    it('stands in for the fizzle and says NO ROOM in the bubble: the red mark alone is not a reason', () => {
      const j = new Juice()
      step(j, WALLED)
      expect(j.effects.some((e) => e.active)).toBe(false)
      expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
    })

    it('says NO WARP HERE in the same refusal bubble when the room has no warp and the key is held past the hold', () => {
      expect(NO_WARP_TEXT).toBe('NO WARP HERE')
      expect(missingGlyphs(NO_WARP_TEXT), 'every glyph of NO WARP HERE is in the font').toEqual([])
      const j = new Juice()
      step(j, facts({ warpRefusedText: NO_WARP_TEXT }))
      expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_WARP_TEXT])
      expect(j.effects.some((e) => e.active && e.kind === 'fizzle')).toBe(true)
      // It counts down like any refusal and clears when the hold ends.
      step(j, facts())
      expect(j.refusedText).toBe(NO_WARP_TEXT)
      for (let i = 0; i < ECHO_REFUSED_F; i++) step(j, facts())
      expect(j.refusedCue).toBe(0)
    })

    it('is absent for a refusal that is not a wall: on the ground it is JUMP THEN C, with the charge spent it is TOUCH THE GROUND', () => {
      const ground = new Juice()
      step(ground, facts({ echoRefused: true, echoWall: null, grounded: true, echoRefusal: 'ground' }))
      expect(ground.wallSign).toBeNull()
      expect([ground.refusedCue, ground.refusedText]).toEqual([ECHO_REFUSED_F, ECHO_REFUSED_TEXT])
      const spent = new Juice()
      step(spent, facts({ echoRefused: true, echoWall: null, grounded: false, echoRefusal: 'charge' }))
      expect(spent.wallSign).toBeNull()
      expect([spent.refusedCue, spent.refusedText]).toEqual([ECHO_REFUSED_F, NO_CHARGE_TEXT])
    })

    it('leaves a grounded press at a wall corner to JUMP THEN C without the room rule: the placement said ground, so no sign', () => {
      const j = new Juice()
      step(j, facts({ echoRefused: true, echoWall: null, grounded: true, wasGrounded: true, echoRefusal: 'ground' }))
      expect(j.wallSign).toBeNull()
      expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, ECHO_REFUSED_TEXT])
    })

    it('stands for a grounded press at a full wall in a room with the wall sign rule, with NO ROOM in place of JUMP THEN C', () => {
      const j = new Juice()
      step(j, facts({ echoRefused: true, echoWall, grounded: true, wasGrounded: true, echoRefusal: 'wall' }))
      expect(j.wallSign).toEqual(echoWall)
      expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
      expect(j.effects.some((e) => e.active && e.kind === 'fizzle')).toBe(false)
    })

    it('shows JUMP THEN C beside a step one tile high with the room rule too, where a jump helps', () => {
      const j = new Juice()
      step(j, facts({ echoRefused: true, echoWall: null, grounded: true, wasGrounded: true, echoRefusal: 'ground' }))
      expect(j.wallSign).toBeNull()
      expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, ECHO_REFUSED_TEXT])
    })

    it('on a rope net the placement said net: JUMP THEN C and no sign, even with a wall beside it', () => {
      const j = new Juice()
      step(j, facts({ echoRefused: true, echoWall: null, grounded: false, wasGrounded: false, onNet: true, echoRefusal: 'net' }))
      expect(j.wallSign).toBeNull()
      expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, ECHO_REFUSED_TEXT])
    })

    it('goes at once when the next press places an Echo, and when Pip dies', () => {
      const after = [facts({ grounded: false, echoPlaced: echoWall.box }), DEATH]
      for (const next of after) {
        const j = new Juice()
        step(j, WALLED)
        step(j, next)
        expect(j.wallSign).toBeNull()
      }
    })

    it('leaves no mark from a press queued during the death pop, and a fresh press on the first step after it shows at once', () => {
      const j = new Juice()
      step(j, WALLED)
      expect(j.wallSign).toEqual(echoWall)
      step(j, DEATH)
      expect(j.wallSign, 'the death clears the mark').toBeNull()
      // The death pop holds the world for DEATH_HOLD_F steps; a press made meanwhile stays queued in
      // the shell and lands on the first step after the hold — the respawn step, flagged queued.
      for (let i = 0; i < DEATH_HOLD_F; i++) step(j, facts())
      expect(j.holding(), 'the hold is over').toBe(false)
      const press = facts({ echoPressed: true, echoRefused: true, echoWall, echoRefusal: 'wall', grounded: false, wasGrounded: false })
      step(j, { ...press, echoQueuedDuringHold: true })
      expect(j.wallSign, 'no mark at the old place from the press made before the death').toBeNull()
      expect(j.refusedCue, 'no refusal bubble from it either').toBe(0)
      // The same for a refusal that is not the wall's: the queued press stays silent there too.
      const charged = new Juice()
      step(charged, DEATH)
      for (let i = 0; i < DEATH_HOLD_F; i++) step(charged, facts())
      step(charged, { ...press, echoWall: null, echoRefusal: 'charge', echoQueuedDuringHold: true })
      expect(charged.refusedCue, 'a queued charge refusal stays quiet').toBe(0)
      expect(charged.effects.some((e) => e.active && e.kind === 'fizzle'), 'and spawns no fizzle').toBe(false)
      // A fresh press on the first step after the hold — no queued flag — shows its mark and its reason at once.
      const fresh = new Juice()
      step(fresh, WALLED)
      step(fresh, DEATH)
      for (let i = 0; i < DEATH_HOLD_F; i++) step(fresh, facts())
      step(fresh, press)
      expect(fresh.wallSign, 'a fresh press shows its mark at once').toEqual(echoWall)
      expect([fresh.refusedCue, fresh.refusedText]).toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
      // And on the step after that, as it always did.
      step(j, press)
      expect(j.wallSign).toEqual(echoWall)
      expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
    })

    it('clears on a room restart, and a fresh press on the next step shows its reason at once', () => {
      const j = new Juice()
      step(j, WALLED)
      expect(j.wallSign).toEqual(echoWall)
      step(j, facts({ roomRestarted: true }))
      expect(j.wallSign, 'the room restart clears the mark').toBeNull()
      expect(j.refusedCue).toBe(0)
      // A room restart holds no step: the next press is fresh and shows at once.
      step(j, facts({ echoPressed: true, echoRefused: true, echoWall, echoRefusal: 'wall', grounded: false, wasGrounded: false }))
      expect(j.wallSign).toEqual(echoWall)
      expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
    })
  })

  it('bumps an emptied ? block up and back down', () => {
    const j = new Juice()
    step(j, facts({ blockHit: { col: 24, row: 9 } }))
    const lifts: number[] = []
    for (let i = 0; i < 10; i++) {
      step(j)
      lifts.push(j.blockLift(24, 9))
    }
    expect(Math.max(...lifts)).toBeGreaterThan(0)
    expect(lifts.at(-1)).toBe(0)
  })

  it('draws the same particles on every run', () => {
    const run = (): string => {
      const j = new Juice()
      step(j, LAND)
      step(j, facts({ echoPlaced: { x: 0, y: 0, w: 32, h: 4 } }))
      for (let i = 0; i < 5; i++) step(j)
      return JSON.stringify(j.particles.filter((p) => p.active))
    }
    expect(run()).toBe(run())
  })
})

describe('wading', () => {
  const drops = (j: Juice): number => j.particles.filter((p) => p.active && p.kind === 'drop').length
  const dust = (j: Juice): number => j.particles.filter((p) => p.active && p.kind === 'dust').length

  it('throws up water instead of dust when he lands in the shallows', () => {
    const wet = new Juice()
    step(wet, { ...LAND, wading: true })
    expect([drops(wet) > 6, dust(wet)]).toEqual([true, 0])
    const dry = new Juice()
    step(dry, LAND)
    expect([drops(dry), dust(dry) > 0]).toEqual([0, true])
  })

  it('kicks up a few drops as he runs through them, and none while he stands', () => {
    const j = new Juice()
    for (let i = 0; i < 20; i++) step(j, facts({ wading: true }))
    expect(drops(j)).toBe(0)
    for (let i = 0; i < 20; i++) step(j, facts({ wading: true, vx: 2, inputDir: 1 }))
    expect(drops(j)).toBeGreaterThan(3)
    for (let i = 0; i < 40; i++) step(j, facts({ wading: true }))
    expect(drops(j), 'they fall back').toBe(0)
  })
})

describe('a boss hit reaches the juice through the real step', () => {
  it('moves the hit count the shell watches on a landed hit, and leaves it alone on every other step', () => {
    const sim = createSim(parseLevel(BARON_ROWS), undefined, simRulesFor('1-B'))
    const field = sim.boss as FistsField
    field.entranceStep?.(true)
    const autopilot = createFistsAutopilot(sim, field)
    let quiet = 0
    let landed = 0
    for (let f = 0; f < 2000 && field.state.hitsLanded === 0; f += 1) {
      const before = field.state.hitsLanded
      stepSim(sim, autopilot.next())
      const after = field.state.hitsLanded
      if (baronHitThisStep(before, after)) landed += 1
      else quiet += 1
    }
    expect(field.state.hitsLanded).toBe(1)
    expect(landed).toBe(1)
    expect(quiet).toBeGreaterThan(0)
    // A step that lands nothing moves no count, so the juice cannot fire on a refusal.
    const before = field.state.hitsLanded
    stepSim(sim, autopilot.next())
    expect(baronHitThisStep(before, field.state.hitsLanded)).toBe(false)
  })
})

describe('the Relic Coin cue and the spent-Echo lift sign', () => {
  it('shows the coin cue for a moment when a Relic Coin is taken, then it runs out', () => {
    const j = new Juice()
    step(j, facts({ relicTaken: true }))
    expect(j.coinCue).toBe(COIN_CUE_F)
    for (let i = 0; i < COIN_CUE_F - 1; i++) step(j)
    expect(j.coinCue).toBe(1)
    step(j)
    expect(j.coinCue).toBe(0)
  })

  it('shows the spent-Echo sign on a lift for a moment only, not for as long as he stands there', () => {
    const j = new Juice()
    step(j, facts({ liftSpent: true, onSpentLift: true }))
    expect(j.liftSpentCue).toBe(LIFT_SPENT_F)
    for (let i = 0; i < LIFT_SPENT_F - 1; i++) step(j, facts({ onSpentLift: true }))
    expect(j.liftSpentCue).toBe(1)
    step(j, facts({ onSpentLift: true }))
    expect(j.liftSpentCue).toBe(0)
  })

  it('on a lift the spent-Echo sign shows with the press, and the words are the same as off a lift', () => {
    const off = new Juice()
    step(off, facts({ echoPressed: true, echoRefused: true, echoRefusal: 'charge' }))
    const on = new Juice()
    step(on, facts({ echoPressed: true, echoRefused: true, echoRefusal: 'charge', liftSpent: true, onSpentLift: true }))
    expect(on.liftSpentCue).toBe(LIFT_SPENT_F)
    expect([on.refusedCue, on.refusedText]).toEqual([off.refusedCue, off.refusedText])
    expect(on.refusedText).toBe(NO_CHARGE_TEXT)
    expect(on.refusedJoinedLift).toBe(true)
    expect(off.refusedJoinedLift).toBe(false)
    // It runs its moment with the words beside it: the sign fades in and counts down while the refusal is up.
    step(on, facts({ onSpentLift: true }))
    step(on, facts({ onSpentLift: true }))
    step(on, facts({ onSpentLift: true }))
    expect(on.liftSpentCue).toBe(LIFT_SPENT_F - 3)
    expect(on.refusedCue).toBe(ECHO_REFUSED_F - 3)
  })

  it('ends a joined charge refusal with the lift picture, so it never returns as a red bubble', () => {
    const j = new Juice()
    step(j, facts({ echoPressed: true, echoRefused: true, echoRefusal: 'charge', liftSpent: true, onSpentLift: true }))
    expect([j.refusedCue, j.liftSpentCue, j.refusedJoinedLift]).toEqual([ECHO_REFUSED_F, LIFT_SPENT_F, true])
    for (let i = 0; i < LIFT_SPENT_F - 1; i++) step(j, facts({ onSpentLift: true }))
    expect([j.liftSpentCue, j.refusedCue]).toEqual([1, ECHO_REFUSED_F - (LIFT_SPENT_F - 1)])
    step(j, facts({ onSpentLift: true }))
    expect([j.liftSpentCue, j.refusedCue]).toEqual([0, 0])
  })

  it('the flag-growth reason waits behind the lift sign, as behind a refusal', () => {
    const j = new Juice()
    step(j, facts({ liftSpent: true, onSpentLift: true }))
    step(j, facts({ flagGrew: true, onSpentLift: true }))
    expect(j.grewCue).toBe(FLAG_GREW_F)
    for (let i = 0; i < 10; i++) step(j, facts({ onSpentLift: true }))
    expect(j.grewCue).toBe(FLAG_GREW_F)
    expect(j.liftSpentCue).toBe(LIFT_SPENT_F - 11)
    // The sign's last tick does not eat the reason's first frame either.
    for (let i = 0; i < LIFT_SPENT_F - 11; i++) step(j, facts({ onSpentLift: true }))
    expect(j.liftSpentCue).toBe(0)
    expect(j.grewCue).toBe(FLAG_GREW_F)
    step(j, facts({ onSpentLift: true }))
    expect(j.grewCue).toBe(FLAG_GREW_F - 1)
  })

  it('ends the joined refusal when Pip leaves the lift, but a new air refusal keeps its red bubble', () => {
    const j = new Juice()
    step(j, facts({ echoPressed: true, echoRefused: true, echoRefusal: 'charge', liftSpent: true, onSpentLift: true }))
    expect(j.refusedJoinedLift).toBe(true)
    step(j, facts()) // off the lift (no onSpentLift)
    expect([j.liftSpentCue, j.refusedCue, j.refusedJoinedLift]).toEqual([0, 0, false])
    const k = new Juice()
    step(k, facts({ echoPressed: true, echoRefused: true, echoRefusal: 'charge', liftSpent: true, onSpentLift: true }))
    step(k, facts()) // off the lift
    step(k, facts({ echoPressed: true, echoRefused: true, echoRefusal: 'charge' })) // pressed again in the air
    expect([k.refusedCue, k.refusedCharge, k.refusedJoinedLift, k.liftSpentCue]).toEqual([ECHO_REFUSED_F, true, false, 0])
  })

  it('the lift picture joins only a charge refusal raised on the lift, not one from the air', () => {
    const j = new Juice()
    step(j, facts({ echoPressed: true, echoRefused: true, echoRefusal: 'charge' }))
    expect([j.refusedCharge, j.refusedJoinedLift]).toEqual([true, false])
    // Landing on the lift with the spent Echo while the air refusal is still up: the sign starts, but
    // the refusal keeps its own red bubble and does not join the picture.
    step(j, facts({ liftSpent: true, onSpentLift: true }))
    expect(j.liftSpentCue).toBe(LIFT_SPENT_F)
    expect(j.refusedJoinedLift).toBe(false)
  })

  it('off a lift a charge refusal keeps its words, and no lift sign shows', () => {
    const j = new Juice()
    step(j, facts({ echoPressed: true, echoRefused: true, echoRefusal: 'charge' }))
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_CHARGE_TEXT])
    expect(j.liftSpentCue).toBe(0)
  })

  it('clears both on a death and on a room restart', () => {
    for (const clear of [facts({ died: true }), facts({ roomRestarted: true })]) {
      const j = new Juice()
      step(j, facts({ relicTaken: true, liftSpent: true }))
      step(j, clear)
      expect([j.coinCue, j.liftSpentCue]).toEqual([0, 0])
    }
  })
})

describe('the secret switch’s first touch and the Nimbus glide hint', () => {
  it('the first touch flashes gold for SECRET_FLASH_F frames, and says SECRET LEVEL FOUND when the exit is new', () => {
    expect(missingGlyphs(SECRET_FOUND_TEXT), 'every glyph of the secret message is in the font').toEqual([])
    const j = new Juice()
    step(j, facts({ secretTouched: true, secretFound: true }))
    expect([j.secretFlash, j.secretCue, j.secretText]).toEqual([SECRET_FLASH_F, SECRET_FOUND_F, SECRET_FOUND_TEXT])
    expect([j.nimbusCue, j.coinCue]).toEqual([0, 0])
    // The flash ends first; the message keeps its time.
    for (let i = 0; i < SECRET_FLASH_F - 1; i++) step(j, facts())
    expect(j.secretFlash).toBe(1)
    expect(j.secretCue).toBe(SECRET_FOUND_F - (SECRET_FLASH_F - 1))
    step(j, facts())
    expect(j.secretFlash).toBe(0)
    expect(j.secretCue).toBe(SECRET_FOUND_F - SECRET_FLASH_F)
    for (let i = 0; i < SECRET_FOUND_F - SECRET_FLASH_F; i++) step(j, facts())
    expect(j.secretCue).toBe(0)
  })

  it('a switch whose exit the save already knew goes down with the flash and no message', () => {
    const j = new Juice()
    step(j, facts({ secretTouched: true, secretFound: false }))
    expect([j.secretFlash, j.secretCue]).toEqual([SECRET_FLASH_F, 0])
    for (let i = 0; i < SECRET_FLASH_F; i++) step(j, facts())
    expect(j.secretFlash).toBe(0)
    expect(j.secretCue).toBe(0)
  })

  it('still flashes and counts the flash down under reduced motion', () => {
    const j = new Juice()
    j.reducedMotion = true
    step(j, facts({ secretTouched: true, secretFound: true }))
    expect([j.secretFlash, j.secretCue]).toEqual([SECRET_FLASH_F, SECRET_FOUND_F])
    for (let i = 0; i < SECRET_FLASH_F; i++) step(j, facts())
    expect(j.secretFlash).toBe(0)
    // The message is text, not motion, and keeps its time.
    expect(j.secretCue).toBe(SECRET_FOUND_F - SECRET_FLASH_F)
  })

  it('the glide hint words name the jump control, and the hint shows once per run; a new run re-arms it', () => {
    expect(nimbusGlideText('SPACE')).toBe('HOLD SPACE TO GLIDE')
    expect(nimbusGlideText(keyName('Space'))).toBe('HOLD SPACE TO GLIDE')
    expect(nimbusGlideText(keyName('KeyW'))).toBe('HOLD W TO GLIDE')
    for (const code of ['Space', 'ArrowUp', 'KeyW']) {
      expect(missingGlyphs(nimbusGlideText(keyName(code))), `${code} is in the font`).toEqual([])
    }
    const j = new Juice()
    step(j, facts({ nimbusMounted: true, nimbusRiding: true }))
    expect(j.nimbusCue).toBe(NIMBUS_CUE_F)
    for (let i = 0; i < NIMBUS_CUE_F; i++) step(j, facts({ nimbusRiding: true }))
    expect(j.nimbusCue).toBe(0)
    // Getting on again in the same run says nothing.
    step(j, facts({ nimbusMounted: true, nimbusRiding: true }))
    expect(j.nimbusCue).toBe(0)
    // A new run arms it again.
    j.reset()
    step(j, facts({ nimbusMounted: true, nimbusRiding: true }))
    expect(j.nimbusCue).toBe(NIMBUS_CUE_F)
  })

  it('a death clears the hint, and getting on again after it still says nothing in the same run', () => {
    const j = new Juice()
    step(j, facts({ nimbusMounted: true, nimbusRiding: true }))
    expect(j.nimbusCue).toBe(NIMBUS_CUE_F)
    // NIMBUS_SHOWN_F visible frames: the hint counts as shown.
    for (let i = 0; i < NIMBUS_SHOWN_F; i++) step(j, facts({ nimbusRiding: true }))
    step(j, facts({ died: true, grounded: false, nimbusRiding: false }))
    expect(j.nimbusCue).toBe(0)
    while (j.holding()) j.tickHold()
    step(j, facts({ nimbusMounted: true, nimbusRiding: true }))
    expect(j.nimbusCue).toBe(0)
  })

  it('shows only while Pip rides, and a hint visible for fewer than NIMBUS_SHOWN_F frames is not counted as shown', () => {
    // Visible for the full count, then dismounted: the hint ends, and it has counted as shown.
    const j = new Juice()
    step(j, facts({ nimbusMounted: true, nimbusRiding: true }))
    for (let i = 0; i < NIMBUS_SHOWN_F; i++) step(j, facts({ nimbusRiding: true }))
    step(j, facts({ nimbusRiding: false })) // left Nimbus without dying
    expect(j.nimbusCue).toBe(0)
    step(j, facts({ nimbusMounted: true, nimbusRiding: true }))
    expect(j.nimbusCue).toBe(0)

    // Queued behind the secret message: its clock stands still, so it is never on screen. Losing
    // it there (a death or a dismount) does not count as shown: the next mount shows it again.
    const k = new Juice()
    step(k, facts({ secretTouched: true, secretFound: true }))
    step(k, facts({ nimbusMounted: true, nimbusRiding: true }))
    expect(k.nimbusCue).toBe(NIMBUS_CUE_F)
    for (let i = 0; i < 10; i++) step(k, facts({ nimbusRiding: true }))
    expect(k.nimbusCue, 'queued: its clock does not run').toBe(NIMBUS_CUE_F)
    step(k, facts({ died: true, grounded: false, nimbusRiding: false }))
    expect(k.nimbusCue).toBe(0)
    while (k.holding()) k.tickHold()
    step(k, facts({ nimbusMounted: true, nimbusRiding: true }))
    expect(k.nimbusCue, 'never visible, so it shows again').toBe(NIMBUS_CUE_F)
    // A few visible frames, fewer than the count, then lost: still not counted as shown.
    for (let i = 0; i < NIMBUS_SHOWN_F - 1; i++) step(k, facts({ nimbusRiding: true }))
    step(k, facts({ died: true, grounded: false, nimbusRiding: false }))
    while (k.holding()) k.tickHold()
    step(k, facts({ nimbusMounted: true, nimbusRiding: true }))
    expect(k.nimbusCue, 'fewer than the count, so it shows again').toBe(NIMBUS_CUE_F)
    // On screen for the full count: it counts as shown, and no later mount shows it again.
    for (let i = 0; i < NIMBUS_SHOWN_F; i++) step(k, facts({ nimbusRiding: true }))
    step(k, facts({ died: true, grounded: false, nimbusRiding: false }))
    while (k.holding()) k.tickHold()
    step(k, facts({ nimbusMounted: true, nimbusRiding: true }))
    expect(k.nimbusCue, 'it was visible long enough, so no second hint').toBe(0)
  })

  it('the secret message waits behind the flag reason, and the Nimbus hint behind the secret message', () => {
    const j = new Juice()
    step(j, facts({ flagGrew: true }))
    step(j, facts({ secretTouched: true, secretFound: true }))
    expect([j.grewCue, j.secretCue]).toEqual([FLAG_GREW_F - 1, SECRET_FOUND_F])
    for (let i = 0; i < 10; i++) step(j, facts())
    expect(j.secretCue).toBe(SECRET_FOUND_F)
    expect(j.grewCue).toBe(FLAG_GREW_F - 11)
    // The reason's last tick does not eat the message's first frame either.
    for (let i = 0; i < FLAG_GREW_F - 11; i++) step(j, facts())
    expect(j.grewCue).toBe(0)
    expect(j.secretCue).toBe(SECRET_FOUND_F)
    step(j, facts())
    expect(j.secretCue).toBe(SECRET_FOUND_F - 1)

    const k = new Juice()
    step(k, facts({ secretTouched: true, secretFound: true }))
    step(k, facts({ nimbusMounted: true, nimbusRiding: true }))
    expect([k.secretCue, k.nimbusCue]).toEqual([SECRET_FOUND_F - 1, NIMBUS_CUE_F])
    for (let i = 0; i < SECRET_FOUND_F - 1; i++) step(k, facts({ nimbusRiding: true }))
    expect(k.secretCue).toBe(0)
    expect(k.nimbusCue).toBe(NIMBUS_CUE_F)
    step(k, facts({ nimbusRiding: true }))
    expect(k.nimbusCue).toBe(NIMBUS_CUE_F - 1)
  })

  it('clears both bubbles on a death, a room restart and a level clear; a held step leaves them', () => {
    for (const ending of [{ died: true }, { roomRestarted: true }] as const) {
      const j = new Juice()
      step(j, facts({ secretTouched: true, secretFound: true, nimbusMounted: true, nimbusRiding: true }))
      expect([j.secretCue > 0, j.nimbusCue > 0]).toEqual([true, true])
      j.tickHold()
      expect([j.secretCue > 0, j.nimbusCue > 0], 'a held step keeps both').toEqual([true, true])
      step(j, facts({ grounded: false, ...ending }))
      expect([j.secretCue, j.nimbusCue], JSON.stringify(ending)).toEqual([0, 0])
    }
    const j = new Juice()
    step(j, facts({ secretTouched: true, secretFound: true, nimbusMounted: true, nimbusRiding: true }))
    j.clearOnLevelClear()
    expect([j.secretCue, j.nimbusCue]).toEqual([0, 0])
  })
})
