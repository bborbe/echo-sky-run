// A simulated player who knows nothing about FISTS except what the hint shows, to measure whether the
// first hit can be found. He sees only the boss's sprite list and himself: he walks to the mark, presses
// the key whose cap is lit, and steers the way the cap points until he is over the lamp. Everything he
// does comes 12 to 30 frames late, and he stands and steers up to 8 px off. He never reads the fight's
// state, so a hint that stops showing something also stops him.

import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim } from '../game/sim.ts'
import type { SimInput } from '../game/sim.ts'
import type { BossSprite } from '../game/sim.ts'
import { LEVEL_ROWS } from '../levels/test/test-fists.level.ts'
import { FISTS_CENTER_X, FISTS_FLOOR_Y } from './fists.ts'
import { createFistsField } from './fists-field.ts'

export interface NoviceRun {
  /** The frame of the first hit, counted from the start of the fight, or -1 without one. */
  readonly firstHitFrame: number
  readonly deaths: number
}

export interface NoviceOptions {
  readonly seed: number
  /** Whether he runs out from under the red ring once he has seen it. */
  readonly dodges: boolean
  /** Where his middle starts; the room's own spawn when absent. */
  readonly startX?: number
  readonly maxFrames?: number
}

const LATE_MIN_F = 12
const LATE_MAX_F = 30
const AIM_OFF_PX = 8
const CLEAR_OF_RING_PX = 34
/** A key that stays lit and did nothing is pressed again after this long. */
const TRY_AGAIN_F = 40

/** A small seeded generator (mulberry32), so a run is the same run every time. */
function generator(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** One cap as he sees it: the frame he will press it on, -1 while he does not mean to. */
interface Watch {
  readonly name: string
  pressAt: number
}

export function runFistsNovice(options: NoviceOptions): NoviceRun {
  const random = generator(options.seed)
  const late = (): number => LATE_MIN_F + Math.floor(random() * (LATE_MAX_F - LATE_MIN_F + 1))
  const off = (): number => (random() * 2 - 1) * AIM_OFF_PX
  const field = createFistsField()
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, { boss: field })
  field.entranceStep?.(true)
  if (options.startX !== undefined) sim.player.x = options.startX - 6

  const caps: Watch[] = ['fists-cap-jump', 'fists-cap-echo', 'fists-cap-leap'].map((name) => ({ name, pressAt: -1 }))
  let walkFrom = -1
  let aim = off()
  let steerOff = off()
  let jumpUntil = -1
  let steer: -1 | 0 | 1 = 0
  let fleeFrom = -1
  let fleeTo: -1 | 1 = 1
  const maxFrames = options.maxFrames ?? 900
  for (let f = 1; f <= maxFrames; f += 1) {
    const sprites: readonly BossSprite[] = field.status().sprites ?? []
    const see = (name: string): BossSprite | undefined => sprites.find((s) => s.name === name)
    // Read anew every frame: a death puts another player object at the checkpoint.
    const p = sim.player
    const mid = p.x + 6
    const onFloor = p.grounded && p.y + p.h > FISTS_FLOOR_Y - 1
    let left = false
    let right = false
    let jumpPressed = false
    let echoPressed = false

    // The ring: as late as he is with everything, he runs out from under it, towards the wider side of
    // the room, and stands clear until it is gone.
    const ring = see('fists-ring')
    if (ring === undefined) fleeFrom = -1
    else if (fleeFrom < 0) {
      fleeFrom = f + late()
      fleeTo = mid < FISTS_CENTER_X ? 1 : -1
    }
    const ringOff = ring === undefined ? Infinity : mid - (ring.x + ring.w / 2)
    const flees = options.dodges && f >= fleeFrom && onFloor && Math.abs(ringOff) < CLEAR_OF_RING_PX

    const mark = see('fists-hint-mark')
    if (mark === undefined) walkFrom = -1
    else if (walkFrom < 0) {
      walkFrom = f + late()
      aim = off()
    }
    let there = false
    if (mark !== undefined && f >= walkFrom) {
      const dx = mark.x + mark.w / 2 + aim - mid
      there = Math.abs(dx) <= 2 && p.vx === 0
      if (onFloor && !there) {
        const stop = (p.vx * p.vx) / (2 * 0.09)
        if (Math.abs(dx) > 2 && Math.sign(dx) === Math.sign(p.vx || dx) && Math.abs(dx) > stop) [left, right] = [dx < 0, dx > 0]
        else [left, right] = [p.vx > 0.1, p.vx < -0.1]
      }
    }
    if (flees) [left, right] = [fleeTo < 0, fleeTo > 0]

    // A lit cap is pressed late, and again when it stays lit. On the floor he first goes to the mark.
    for (const cap of caps) {
      const s = see(cap.name)
      const lit = s?.frame === 1 && (there || !onFloor)
      if (lit && cap.pressAt < 0) cap.pressAt = f + late()
      if (cap.pressAt !== f) continue
      // A press he has decided on still comes when the light has just gone out, but he does not repeat it.
      cap.pressAt = lit ? f + TRY_AGAIN_F : -1
      if (cap.name === 'fists-cap-echo') echoPressed = true
      else {
        jumpPressed = true
        jumpUntil = f + 20 + Math.floor(random() * 25)
      }
      if (cap.name === 'fists-cap-leap') {
        steer = s?.flip === true ? -1 : 1
        steerOff = off()
      }
    }
    if (steer !== 0) {
      if (onFloor || (FISTS_CENTER_X + steerOff - mid) * steer <= 0) steer = 0
      else [left, right] = [steer < 0, steer > 0]
    }

    const input: SimInput = { left, right, jump: jumpPressed || f < jumpUntil, jumpPressed, sprint: false, echoPressed }
    stepSim(sim, input)
    if (field.state.hitsLanded > 0) return { firstHitFrame: f, deaths: sim.deaths }
  }
  return { firstHitFrame: -1, deaths: sim.deaths }
}
