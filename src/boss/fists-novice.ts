// A simulated player who knows nothing about FISTS except what the hint shows, to measure whether the
// first hit can be found. He sees only the boss's sprite list and himself: he walks to the mark, presses
// the key whose cap is lit, and steers the way the cap points until he is over the lamp. Everything he
// does comes 12 to 30 frames late, and he stands and steers up to 8 px off. He never reads the fight's
// state, so a hint that stops showing something also stops him.
//
// `runFistsLaterNovice` is the same person in rounds 2 and 3.

import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS } from '../game/assists.ts'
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

export interface LaterNoviceRun {
  /** The frame the first picture of the hint came up on. */
  readonly hintFrame: number
  /** Frames from there to the first hit in this round, or -1 without one. */
  readonly hitAfter: number
  /** Deaths from there on. */
  readonly deaths: number
}

/**
 * Rounds 2 and 3 (`round`). Until the hint comes up he only stands about at `startX` and nothing can hurt
 * him; from then on he does what he is shown, as late and as inexactly as in round 1: he walks to the mark,
 * presses the key whose cap is lit there or over his head, and holds a lit way until its cap has gone. With
 * `dodges` he also runs from a clap he sees announced, the way the white arrows point.
 */
export function runFistsLaterNovice(round: 2 | 3, options: NoviceOptions): LaterNoviceRun {
  const random = generator(options.seed)
  const late = (): number => LATE_MIN_F + Math.floor(random() * (LATE_MAX_F - LATE_MIN_F + 1))
  const off = (): number => (random() * 2 - 1) * AIM_OFF_PX
  const field = createFistsField()
  const sim = createSim(parseLevel(LEVEL_ROWS), { ...NO_ASSISTS, invincible: true }, { boss: field })
  field.setPhase?.(round - 1)
  const hitsBefore = field.state.hitsLanded
  if (options.startX !== undefined) sim.player.x = options.startX - 6

  let hintFrame = -1
  let deathsBefore = 0
  let aim = off()
  let steerOff = off()
  let walkFrom = -1
  let fleeFrom = -1
  let jumpUntil = -1
  let wayUntil = -1
  let wayFrom = -1
  let way: -1 | 0 | 1 = 0
  let leaping: -1 | 0 | 1 = 0
  let leapTo = FISTS_CENTER_X
  const pressAt: Record<string, number> = { 'fists-cap-jump': -1, 'fists-cap-echo': -1, 'fists-cap-leap': -1, 'fists-cap-run': -1 }
  const maxFrames = options.maxFrames ?? 900
  for (let f = 1; f <= 2400; f += 1) {
    const sprites: readonly BossSprite[] = field.status().sprites ?? []
    const see = (name: string): BossSprite | undefined => sprites.find((s) => s.name === name)
    const p = sim.player
    const mid = p.x + 6
    const onFloor = p.grounded && p.y + p.h > FISTS_FLOOR_Y - 1
    if (hintFrame < 0) {
      if (sprites.some((s) => s.name.startsWith('fists-hint') || s.name.startsWith('fists-cap'))) {
        hintFrame = f
        deathsBefore = sim.deaths
        sim.assists = NO_ASSISTS
      } else {
        stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
        continue
      }
    }
    if (f - hintFrame > maxFrames) break
    let left = false
    let right = false
    let jumpPressed = false
    let echoPressed = false

    // The mark: he walks to it and stands on it.
    const mark = see('fists-hint-mark')
    let there = false
    if (mark === undefined) walkFrom = -1
    else {
      if (walkFrom < 0) {
        walkFrom = f + late()
        aim = off()
      }
      const dx = mark.x + mark.w / 2 + aim - mid
      there = Math.abs(dx) <= 2 && p.vx === 0
      if (f >= walkFrom && onFloor && !there) {
        const stop = (p.vx * p.vx) / (2 * 0.09)
        if (Math.abs(dx) > 2 && Math.sign(dx) === Math.sign(p.vx || dx) && Math.abs(dx) > stop) [left, right] = [dx < 0, dx > 0]
        else [left, right] = [p.vx > 0.1, p.vx < -0.1]
      }
    }

    // The clap's white arrows, for somebody who minds the red floor.
    const zone = sprites.filter((s) => s.name === 'fists-ring')
    const arrows = sprites.filter((s) => s.name === 'fists-away')
    const inZone = arrows.length > 0 && zone.some((s) => mid > s.x - 6 && mid < s.x + s.w + 6)
    if (!inZone) fleeFrom = -1
    else if (fleeFrom < 0) fleeFrom = f + late()
    if (options.dodges && inZone && f >= fleeFrom && see('fists-cap-left') === undefined && see('fists-cap-right') === undefined) {
      const nearest = arrows.reduce((a, b) => (Math.abs(b.x - mid) < Math.abs(a.x - mid) ? b : a))
      ;[left, right] = [nearest.flip !== true, nearest.flip === true]
    }

    // A key over his own head, or lit beside the mark he stands on.
    const over = (s: BossSprite | undefined): boolean => s !== undefined && s.frame === 1 && Math.abs(s.x - mid) < 20 && s.y < p.y && s.y > p.y - 50
    for (const name of Object.keys(pressAt)) {
      const s = see(name)
      const lit = s?.frame === 1 && (there || !onFloor || over(s))
      if (lit && pressAt[name] < 0) pressAt[name] = f + late()
      if (pressAt[name] !== f) continue
      pressAt[name] = lit ? f + TRY_AGAIN_F : -1
      if (name === 'fists-cap-echo') echoPressed = true
      else {
        jumpPressed = true
        jumpUntil = f + 20 + Math.floor(random() * 25)
      }
      if (name === 'fists-cap-leap') {
        leaping = s?.flip === true ? -1 : 1
        steerOff = off()
        const lamp = see('fists-lamp-lit')
        if (lamp !== undefined) leapTo = lamp.x + lamp.w / 2
      }
      // Out of round 2's clap: the jump key and the way together — he jumps and steers the way shown.
      if (name === 'fists-cap-run') {
        way = s?.flip === true ? -1 : 1
        wayFrom = f
        wayUntil = f + 20
      }
    }
    const goLeft = over(see('fists-cap-left'))
    const goRight = over(see('fists-cap-right'))
    if (goLeft || goRight) {
      if (wayFrom < 0) wayFrom = f + late()
      way = goLeft ? -1 : 1
      wayUntil = f + 6
    } else if (f > wayUntil) wayFrom = -1
    if (wayFrom >= 0 && f >= wayFrom && f <= wayUntil) [left, right] = [way < 0, way > 0]
    if (leaping !== 0) {
      if ((onFloor && !jumpPressed) || (leapTo + steerOff - mid) * leaping <= 0) leaping = 0
      else [left, right] = [leaping < 0, leaping > 0]
    }

    stepSim(sim, { left, right, jump: jumpPressed || f < jumpUntil, jumpPressed, sprint: false, echoPressed })
    if (field.state.hitsLanded > hitsBefore) return { hintFrame, hitAfter: f - hintFrame, deaths: sim.deaths - deathsBefore }
  }
  return { hintFrame, hitAfter: -1, deaths: sim.deaths - deathsBefore }
}
