import { describe, expect, it } from 'vitest'
import { PLAYER_H, PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_INPUT } from '../physics/player.ts'
import {
  createEnemy,
  createEnemyField,
  MIRROR_SLIME_ANNOUNCE_F,
  MIRROR_SLIME_ARC_PX,
  MIRROR_SLIME_H,
  MIRROR_SLIME_LEAP_F,
  MIRROR_SLIME_RANGE,
  MIRROR_SLIME_REFORM_F,
  MIRROR_SLIME_W,
  mirrorSlimeLanding,
  stepEnemies,
  WINDUP_F,
  type EnemyField,
} from './enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'
import { createTimedDoor, timedDoorOpen, TIMED_DOOR_PERIOD_F } from './timed-door.ts'
import { createDoor, createSwitch, createSwitchField, stepSwitches } from './switches.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** Open sky over a floor at row 11 (top y = 176), 30 x 12 tiles, spawn at col 1, goal at col 28. */
const FLOOR = parseLevel([
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '.S..........................F.',
  '##############################',
])

/** Open sky with no terrain at all, so a column has no ground below it. */
const OPEN = parseLevel(Array.from({ length: 12 }, () => '.'.repeat(30)))

/** A player far off the field, so no enemy ever touches him. */
const FAR = { x: -1000, y: -1000, w: PLAYER_W, h: PLAYER_H }

function fieldWith(...enemies: ReturnType<typeof createEnemy>[]): EnemyField {
  const field = createEnemyField()
  field.enemies.push(...enemies)
  return field
}

/** Pip's box standing on the floor at `x`. */
function onFloor(x: number): { x: number; y: number; w: number; h: number } {
  return { x, y: 11 * TILE - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
}

/** Run `frames` steps of stepEnemies with no warp and Pip far away. */
function idle(field: EnemyField, frames: number): void {
  for (let i = 0; i < frames; i++) stepEnemies(field, FAR, 0, FLOOR, [])
}

/** Hold the Echo key for `frames` held-frames, with the key going down on the first. */
function holdEchoKey(sim: SimState, frames = 12): void {
  for (let i = 1; i <= frames; i++) stepSim(sim, { ...IDLE, echoPressed: i === 1, echoHeldF: i })
}

/** Let the key up for a frame, which re-arms the hold. */
function releaseEchoKey(sim: SimState): void {
  stepSim(sim, { ...IDLE, echoHeldF: 0 })
}

/**
 * Jump and tap the Echo key at the apex, placing one Echo mid-air, then step off the Echo to the
 * right and land on the floor below. Returns once Pip stands on the floor.
 */
function jumpAndPlaceEcho(sim: SimState, holdJump = 16): void {
  let placed = false
  for (let i = 0; i < 120; i++) {
    const input = { ...IDLE, jump: i < holdJump }
    if (i === 0) input.jumpPressed = true
    if (!placed && !sim.player.grounded && sim.player.vy >= 0) {
      input.echoPressed = true
      input.echoHeldF = 1
      placed = true
    }
    stepSim(sim, input)
    if (placed && sim.player.grounded) break
  }
  if (!placed) throw new Error('never placed the Echo')
  for (let i = 0; i < 120; i++) {
    stepSim(sim, { ...IDLE, right: true })
    if (sim.player.grounded && Math.abs(sim.player.y + sim.player.h - 11 * TILE) < 0.01) return
  }
  throw new Error('never landed on the floor after stepping off the Echo')
}

/** Walk along the floor toward `targetX` and settle there: full speed far away, a slow nudge close. */
function walkTo(sim: SimState, targetX: number, maxFrames = 800): void {
  for (let i = 0; i < maxFrames; i++) {
    const dx = targetX - sim.player.x
    const input = { ...IDLE }
    // Full speed only when far enough that the 40 px slide at run speed stops short of the target.
    if (Math.abs(dx) > 48) {
      if (dx > 0) input.right = true
      else input.left = true
    } else if (dx > 0.6) {
      if (sim.player.vx < 0.6) input.right = true
    } else if (dx < -0.6) {
      if (sim.player.vx > -0.6) input.left = true
    } else if (Math.abs(sim.player.vx) < 0.05) {
      return
    }
    stepSim(sim, input)
  }
  throw new Error(`never settled at ${targetX}: at ${sim.player.x}`)
}

describe('Mirror-Slime resting', () => {
  it('is 16x16, sits in place and ignores Pip without a warp', () => {
    const slime = createEnemy('mirror-slime', 100, 160)
    expect([slime.w, slime.h]).toEqual([MIRROR_SLIME_W, MIRROR_SLIME_H])
    expect(slime.vx).toBe(0)
    expect(slime.slimeState).toBe('rest')

    const field = fieldWith(slime)
    // Pip stands right beside the slime, inside its wind-up range, for five seconds.
    const beside = { x: 80, y: 160, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < 300; i++) stepEnemies(field, beside, 0, FLOOR, [])
    expect(slime.slimeState).toBe('rest')
    expect([slime.x, slime.y]).toEqual([100, 160])
  })

  it('still hurts on touch like every other enemy, after the wind-up', () => {
    const slime = createEnemy('mirror-slime', 100, 160)
    const field = fieldWith(slime)
    const inContact = { x: 100, y: 160, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < WINDUP_F - 1; i++) expect(stepEnemies(field, inContact, 0, FLOOR, []).hit).toBe(false)
    expect(stepEnemies(field, inContact, 0, FLOOR, []).hit).toBe(true)
  })

  it('reacts only to a warp whose departure spot is inside its range', () => {
    // The slime's box is (100, 160) — centre (108, 168); a standing Pip's centre is (x + 6, 168).
    // One pixel past the 128 px range: ignored.
    const far = createEnemy('mirror-slime', 100, 160)
    stepEnemies(fieldWith(far), FAR, 0, FLOOR, [], onFloor(108 + MIRROR_SLIME_RANGE + 1 - PLAYER_W / 2))
    expect(far.slimeState).toBe('rest')
    // Exactly at the range: it locks the spot.
    const edge = createEnemy('mirror-slime', 100, 160)
    stepEnemies(fieldWith(edge), FAR, 0, FLOOR, [], onFloor(108 + MIRROR_SLIME_RANGE - PLAYER_W / 2))
    expect(edge.slimeState).toBe('announce')
  })
})

describe('Mirror-Slime leap', () => {
  it('announces, then leaps along an arc and lands on the spot Pip warped away from', () => {
    const slime = createEnemy('mirror-slime', 40, 160)
    const field = fieldWith(slime)
    const departure = onFloor(100)

    // The warp frame: the slime locks the landing and starts to announce.
    stepEnemies(field, FAR, 0, FLOOR, [], departure)
    expect(slime.slimeState).toBe('announce')
    expect(slime.slimeTimer).toBe(0)
    // The departure centre is 106; the landing box is centred on it, on the floor at y 160.
    expect([slime.slimeTargetX, slime.slimeTargetY]).toEqual([106 - MIRROR_SLIME_W / 2, 11 * TILE - MIRROR_SLIME_H])
    // Announcing: it has not moved yet.
    expect([slime.x, slime.y]).toEqual([40, 160])

    for (let i = 1; i < MIRROR_SLIME_ANNOUNCE_F; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('announce')
    expect([slime.x, slime.y]).toEqual([40, 160])
    stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('leap')
    expect(slime.slimeTimer).toBe(0)

    // Mid-leap the slime is above the straight line between take-off and landing: the visible arc.
    let maxLift = 0
    for (let i = 1; i <= MIRROR_SLIME_LEAP_F; i++) {
      stepEnemies(field, FAR, 0, FLOOR, [])
      const t = i / MIRROR_SLIME_LEAP_F
      const straight = 160 + (slime.slimeTargetY - 160) * t
      if (slime.slimeState === 'leap') maxLift = Math.max(maxLift, straight - slime.y)
    }
    expect(maxLift).toBeGreaterThan(MIRROR_SLIME_ARC_PX * 0.9)
    expect(maxLift).toBeLessThanOrEqual(MIRROR_SLIME_ARC_PX + 0.001)
    // Landed exactly on the locked spot, at rest.
    expect(slime.slimeState).toBe('rest')
    expect([slime.x, slime.y]).toEqual([slime.slimeTargetX, slime.slimeTargetY])
    expect([slime.vx, slime.vy]).toEqual([0, 0])

    // It stays at the new spot until the next warp.
    idle(field, 120)
    expect([slime.x, slime.y]).toEqual([slime.slimeTargetX, slime.slimeTargetY])
  })

  it('lands on the ground below a departure spot in the air', () => {
    const slime = createEnemy('mirror-slime', 40, 160)
    const field = fieldWith(slime)
    // Pip warps away from mid-air at col 6 (centre x 102), 100 px above the floor.
    const air = { x: 96, y: 60, w: PLAYER_W, h: PLAYER_H }
    stepEnemies(field, FAR, 0, FLOOR, [], air)
    expect(slime.slimeState).toBe('announce')
    idle(field, MIRROR_SLIME_ANNOUNCE_F + MIRROR_SLIME_LEAP_F)
    expect(slime.slimeState).toBe('rest')
    expect(slime.x).toBe(102 - MIRROR_SLIME_W / 2)
    expect(slime.y).toBe(11 * TILE - MIRROR_SLIME_H)
  })

  it('does not leap when there is no ground below the departure spot', () => {
    const slime = createEnemy('mirror-slime', 40, 160)
    const field = fieldWith(slime)
    stepEnemies(field, FAR, 0, OPEN, [], onFloor(100))
    expect(slime.slimeState).toBe('rest')
  })

  it('does not leap into a column whose landing spot is inside a wall', () => {
    // Floor at row 11 with a solid block filling rows 9-10 at cols 5-7: the surface below is the
    // floor, but the slime's body would sit inside the block.
    const walled = parseLevel([
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '.....###......',
      '.....###......',
      '##############',
    ])
    expect(mirrorSlimeLanding(walled, onFloor(6 * TILE + 2))).toBeNull()
    // One tile clear of the block, the same column lands on the floor.
    expect(mirrorSlimeLanding(walled, onFloor(3 * TILE + 2))).toEqual({
      x: 3 * TILE + 2 + PLAYER_W / 2 - MIRROR_SLIME_W / 2,
      y: 11 * TILE - MIRROR_SLIME_H,
    })
  })

  it('lands flush against a wall instead of reaching into it, at every standing offset', () => {
    // A full-height wall at col 6 with open floor on its left: Pip stands against it at every offset.
    const map = parseLevel([
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '......#.......',
      '##############',
    ])
    const wallLeft = 6 * TILE
    for (let offset = 0; offset < PLAYER_W; offset++) {
      const from = { x: wallLeft - PLAYER_W - offset, y: 11 * TILE - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
      const landing = mirrorSlimeLanding(map, from)
      expect(landing, `offset ${offset}`).not.toBeNull()
      expect(landing!.x + MIRROR_SLIME_W, `offset ${offset} right edge`).toBeLessThanOrEqual(wallLeft)
      expect(landing!.x, `offset ${offset} left edge`).toBeGreaterThanOrEqual(0)
      expect(landing!.y, `offset ${offset}`).toBe(11 * TILE - MIRROR_SLIME_H)
      // The slime sits on the floor beside the wall: flush against it when Pip's 16 px box would
      // have reached in, and otherwise where its own box already fits.
      expect(landing!.x + MIRROR_SLIME_W).toBe(Math.min(wallLeft, wallLeft + 2 - offset))
    }
    // The mirror case: a wall on the left, Pip standing to its right.
    const mirror = parseLevel([
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '.......#......',
      '##############',
    ])
    const wallRight = 8 * TILE
    for (let offset = 0; offset < PLAYER_W; offset++) {
      const from = { x: wallRight + offset, y: 11 * TILE - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
      const landing = mirrorSlimeLanding(mirror, from)
      expect(landing, `offset ${offset}`).not.toBeNull()
      expect(landing!.x, `offset ${offset} left edge`).toBeGreaterThanOrEqual(wallRight)
      expect(landing!.x, `offset ${offset}`).toBe(Math.max(wallRight, wallRight - 2 + offset))
      expect(landing!.y, `offset ${offset}`).toBe(11 * TILE - MIRROR_SLIME_H)
    }
  })

  it('from mid-air beside a block lands on the floor below Pip, not on the block top', () => {
    // A block sitting on the floor at cols 6-7 (rows 9-10, top y = 144); Pip is beside its left face.
    const map = parseLevel([
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '......##......',
      '......##......',
      '##############',
    ])
    const blockLeft = 6 * TILE
    for (let feet = 100; feet <= 170; feet += 2) {
      for (let gap = 0; gap <= 10; gap++) {
        const from = { x: blockLeft - PLAYER_W - gap, y: feet - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
        const landing = mirrorSlimeLanding(map, from)
        const label = `feet ${feet} gap ${gap}`
        expect(landing, label).not.toBeNull()
        expect(landing!.x + MIRROR_SLIME_W, label).toBeLessThanOrEqual(blockLeft)
        expect(landing!.y, label).toBe(11 * TILE - MIRROR_SLIME_H)
      }
    }
    // Control: Pip directly above the block still lands on the block's top, the ground below him.
    const above = { x: 6 * TILE + 2, y: 100, w: PLAYER_W, h: PLAYER_H }
    expect(mirrorSlimeLanding(map, above)).toEqual({
      x: 6 * TILE + 2 + PLAYER_W / 2 - MIRROR_SLIME_W / 2,
      y: 9 * TILE - MIRROR_SLIME_H,
    })
  })

  it('a one-way floor counts as a landing surface when its top is at or below the departure', () => {
    const oneWay = parseLevel([
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '==============',
      '..............',
      '..............',
    ])
    // Pip mid-air above the one-way floor (top y = 144): the slime lands on the one-way top.
    expect(mirrorSlimeLanding(oneWay, onFloor(100))).toBeNull() // no solid floor below the one-way
    const air = { x: 100, y: 100, w: PLAYER_W, h: PLAYER_H }
    expect(mirrorSlimeLanding(oneWay, air)).toEqual({
      x: 100 + PLAYER_W / 2 - MIRROR_SLIME_W / 2,
      y: 9 * TILE - MIRROR_SLIME_H,
    })
    // Standing on the one-way floor itself (feet at its top): it is the ground below Pip.
    const standing = { x: 100, y: 9 * TILE - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
    expect(mirrorSlimeLanding(oneWay, standing)).toEqual({
      x: 100 + PLAYER_W / 2 - MIRROR_SLIME_W / 2,
      y: 9 * TILE - MIRROR_SLIME_H,
    })
  })

  it('is deterministic: the same inputs give the same slime state every frame, and it really leaps', () => {
    const run = (): { trace: number[]; seen: string; landedX: number; landedY: number; departureCentre: number } => {
      const sim = createSim(FLOOR, undefined, { warp: true })
      // The slime rests at x 224 (centre 232), clear of where Pip stands and lands.
      sim.enemies.enemies.push(createEnemy('mirror-slime', 224, 160))
      const slime = sim.enemies.enemies[0]
      const trace: number[] = []
      const seen = new Set<string>()
      // Place an Echo mid-air at about x 90, step off it to the right (landing at about x 165, inside
      // the slime's range without touching it), and warp back to it: the slime leaps to the spot
      // Pip warps away from while Pip lands at the Echo.
      for (let i = 0; i < 34; i++) stepSim(sim, { ...IDLE, right: true })
      jumpAndPlaceEcho(sim)
      expect(sim.deaths).toBe(0)
      // Hold the key: the warp fires on the 12th held frame, from where Pip stands on that frame.
      for (let i = 1; i <= 11; i++) stepSim(sim, { ...IDLE, echoHeldF: i })
      const departureCentre = sim.player.x + PLAYER_W / 2
      const range = Math.hypot(departureCentre - (slime.x + slime.w / 2), 11 * TILE - 8 - (slime.y + slime.h / 2))
      expect(range).toBeLessThanOrEqual(MIRROR_SLIME_RANGE)
      stepSim(sim, { ...IDLE, echoHeldF: 12 })
      expect(sim.warpRefused).toBe(false)
      expect(sim.field.echoes).toHaveLength(0)
      seen.add(slime.slimeState)
      for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F + MIRROR_SLIME_LEAP_F + 10; i++) {
        stepSim(sim, IDLE)
        seen.add(slime.slimeState)
        trace.push(slime.x, slime.y, slime.slimeState.length, slime.slimeTimer)
      }
      return { trace, seen: [...seen].sort().join(','), landedX: slime.x, landedY: slime.y, departureCentre }
    }
    const first = run()
    const second = run()
    expect(first.trace).toEqual(second.trace)
    // The slime really reacted: it announced, leapt, and now rests at the spot Pip warped away from.
    expect(first.seen).toBe('announce,leap,rest')
    expect(first.landedX).toBe(first.departureCentre - MIRROR_SLIME_W / 2)
    expect(first.landedY).toBe(11 * TILE - MIRROR_SLIME_H)
    expect(first.landedX).not.toBe(224)
  })
})

describe('Mirror-Slime through the simulation', () => {
  /** Floor, slime at col 4 (x 64..80), spawn at col 7, switch at col 9, door at col 16, goal at 20. */
  const ROOM = parseLevel([
    '......................',
    '......................',
    '......................',
    '......................',
    '......................',
    '......................',
    '......................',
    '......................',
    '......................',
    '......................',
    '....M..S.s......D...F.',
    '######################',
  ])

  it('a refused warp moves nobody: no Echo alive, the slime stays at rest', () => {
    const sim = createSim(ROOM, undefined, { warp: true })
    const slime = sim.enemies.enemies[0]
    for (let i = 0; i < 20; i++) stepSim(sim, IDLE)
    holdEchoKey(sim)
    expect(sim.warpRefused).toBe(true)
    expect(slime.slimeState).toBe('rest')
    expect([slime.x, slime.y]).toEqual([4 * TILE, 11 * TILE - MIRROR_SLIME_H])
  })

  it('leaps to where Pip warped from, lands on the plate, opens the gate, and the gate shuts when it leaves', () => {
    const sim = createSim(ROOM, undefined, { warp: true })
    const slime = sim.enemies.enemies[0]
    const door = sim.switches.doors[0]
    const plate = sim.switches.switches[0]
    expect(plate.x).toBe(9 * TILE)

    // Walk to the right of the plate, jump and tap C to place an Echo mid-air, land, walk back onto
    // the plate, and hold C: the warp fires to the Echo while Pip stood on the plate.
    walkTo(sim, 10 * TILE + 8)
    jumpAndPlaceEcho(sim)
    expect(sim.field.echoes).toHaveLength(1)
    const echo = sim.field.echoes[0]
    walkTo(sim, 9 * TILE + 2)
    // Pip stands on the plate: his box overlaps the plate's box.
    expect(sim.player.x + PLAYER_W).toBeGreaterThan(plate.x)
    expect(sim.player.x).toBeLessThan(plate.x + plate.w)
    expect(door.open).toBe(true) // Pip himself presses it while he stands there
    const departureCentre = sim.player.x + PLAYER_W / 2

    holdEchoKey(sim)
    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(0)
    // Pip is at the Echo's spot, off the plate; the slime starts to announce.
    expect(Math.abs(sim.player.x - (echo.x + (echo.w - PLAYER_W) / 2))).toBeLessThanOrEqual(1)
    expect(slime.slimeState).toBe('announce')
    expect(door.open).toBe(false) // Pip left the plate, and the slime has not landed yet

    for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F + MIRROR_SLIME_LEAP_F + 2; i++) stepSim(sim, IDLE)
    expect(slime.slimeState).toBe('rest')
    expect(slime.x).toBe(departureCentre - MIRROR_SLIME_W / 2)
    expect(slime.y).toBe(11 * TILE - MIRROR_SLIME_H)
    // The slime sits on the plate and holds the gate open with nobody else touching it.
    expect(door.open).toBe(true)
    const hold = 120
    for (let i = 0; i < hold; i++) stepSim(sim, IDLE)
    expect(door.open).toBe(true)
    expect(slime.slimeState).toBe('rest')

    // A second warp from near the plate lures the slime off it: the gate shuts again.
    walkTo(sim, 12 * TILE)
    jumpAndPlaceEcho(sim)
    expect(sim.field.echoes).toHaveLength(1)
    walkTo(sim, 11 * TILE)
    expect(slime.slimeState).toBe('rest')
    releaseEchoKey(sim)
    holdEchoKey(sim)
    expect(sim.warpRefused).toBe(false)
    for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F + MIRROR_SLIME_LEAP_F + 2; i++) stepSim(sim, IDLE)
    expect(slime.x).toBeGreaterThan(plate.x + plate.w)
    expect(door.open).toBe(false)
  })

  it('warps away from mid-air and the slime lands on the ground below the departure column', () => {
    const sim = createSim(FLOOR, undefined, { warp: true })
    sim.enemies.enemies.push(createEnemy('mirror-slime', 128, 160))
    const slime = sim.enemies.enemies[0]
    // Jump moving right, tap C at the top to place Echo A (spending the air charge), walk off the
    // Echo and, still in the air, press and hold C: the press cannot place a second Echo, so the
    // hold warps to A from a mid-air departure spot well to the right of it.
    let placed = false
    let holding = false
    let hold = 0
    let departureX = 0
    let departureFeet = 0
    let warped = false
    for (let i = 0; i < 120 && !warped; i++) {
      const input = { ...IDLE, jump: i < 16, right: true }
      if (i === 0) input.jumpPressed = true
      if (!placed && i > 4 && sim.player.vy >= 0) {
        input.echoPressed = true
        input.echoHeldF = 1
        placed = true
      } else if (placed && !sim.player.grounded && hold < 12) {
        holding = true
        input.echoPressed = hold === 0
        input.echoHeldF = hold + 1
        hold += 1
      }
      const before = { x: sim.player.x, feet: sim.player.y + sim.player.h }
      const echoesBefore = sim.field.echoes.length
      stepSim(sim, input)
      if (holding && hold === 12 && echoesBefore === 1 && sim.field.echoes.length === 0) {
        warped = true
        departureX = before.x
        departureFeet = before.feet
      }
    }
    expect(warped).toBe(true)
    expect(departureFeet).toBeLessThan(11 * TILE) // the departure really was in the air
    expect(slime.slimeState).toBe('announce')
    for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F + MIRROR_SLIME_LEAP_F + 2; i++) stepSim(sim, IDLE)
    expect(slime.slimeState).toBe('rest')
    expect(slime.x).toBe(departureX + PLAYER_W / 2 - MIRROR_SLIME_W / 2)
    expect(slime.y).toBe(11 * TILE - MIRROR_SLIME_H)
  })

  it('is stomped, squashes flat and re-forms at home — it never leaves the room uncompletable', () => {
    const slime = createEnemy('mirror-slime', 100, 160)
    const field = fieldWith(slime)
    // A landing from above with downward velocity is a stomp.
    const stomper = { x: 100, y: 160 - PLAYER_H + 2, w: PLAYER_W, h: PLAYER_H }
    const events = stepEnemies(field, stomper, 2, FLOOR, [])
    expect(events.stomped).toHaveLength(1)
    expect(events.hit).toBe(false)
    expect(field.enemies).toHaveLength(1)
    expect(slime.dead).toBe(false)
    expect(slime.slimeState).toBe('squashed')

    // Flat: harmless to touch and pressing nothing.
    const field2 = fieldWith(slime)
    const touching = { x: 100, y: 160, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < WINDUP_F + 5; i++) expect(stepEnemies(field2, touching, 0, FLOOR, []).hit).toBe(false)
    const switches = createSwitchField()
    switches.switches.push(createSwitch(slime.x, slime.y))
    switches.doors.push(createDoor(400, 128))
    stepSwitches(switches, FAR, [], field2.enemies)
    expect(switches.doors[0].open).toBe(false)

    // A warp while squashed does not lure it either.
    stepEnemies(field2, FAR, 0, FLOOR, [], touching)
    expect(slime.slimeState).toBe('squashed')

    // After the re-form time it is back at its home spot, whole and resting.
    for (let i = 0; i < MIRROR_SLIME_REFORM_F; i++) stepEnemies(field2, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('rest')
    expect([slime.x, slime.y]).toEqual([slime.baseX, slime.baseY])
    // And it can be lured again.
    stepEnemies(field2, FAR, 0, FLOOR, [], onFloor(slime.baseX + 30))
    expect(slime.slimeState).toBe('announce')
  })

  it('a sliding shell squashes it rather than removing it', () => {
    const field = createEnemyField()
    const slime = createEnemy('mirror-slime', 100, 160)
    const shell = createEnemy('steam-turtle', 60, 160 - 24 + 16)
    shell.mode = 'sliding'
    shell.vx = 3
    field.enemies.push(shell, slime)
    for (let i = 0; i < 40 && slime.slimeState === 'rest'; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.dead).toBe(false)
    expect(slime.slimeState).toBe('squashed')
    expect(field.enemies).toContain(slime)
  })

  it('re-forms with a fresh wind-up: Pip standing on the home spot gets the full warning', () => {
    const slime = createEnemy('mirror-slime', 100, 160)
    const field = fieldWith(slime)
    // Fill the wind-up: Pip stands inside the wind-up range but does not touch the slime.
    const beside = { x: 80, y: 160, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < WINDUP_F + 5; i++) stepEnemies(field, beside, 0, FLOOR, [])
    expect(slime.windup).toBe(WINDUP_F)
    // Stomp it: flat, and the wind-up it had built is cleared.
    const stomper = { x: 100, y: 160 - PLAYER_H + 2, w: PLAYER_W, h: PLAYER_H }
    expect(stepEnemies(field, stomper, 2, FLOOR, []).stomped).toHaveLength(1)
    expect(slime.slimeState).toBe('squashed')
    expect(slime.windup).toBe(0)
    // Pip now stands exactly on the home spot while it is flat; it re-forms under him.
    const onHome = { x: 100, y: 160, w: PLAYER_W, h: PLAYER_H }
    let reformAt = -1
    let hitAt = -1
    for (let i = 1; i <= MIRROR_SLIME_REFORM_F + WINDUP_F + 5 && hitAt === -1; i++) {
      const events = stepEnemies(field, onHome, 0, FLOOR, [])
      if (reformAt === -1 && slime.slimeState === 'rest') reformAt = i
      if (events.hit) hitAt = i
    }
    // The re-form is at MIRROR_SLIME_REFORM_F and the hurt lands a full wind-up later, not at once:
    // the wind-up starts on the frame it re-forms, so the touch hurts WINDUP_F - 1 frames after it.
    expect(reformAt).toBe(MIRROR_SLIME_REFORM_F)
    expect(hitAt).toBe(reformAt + WINDUP_F - 1)
  })

  it('a flat slime is fully inert: no stomp, no bounce, no score, and the re-form timer never restarts', () => {
    const slime = createEnemy('mirror-slime', 100, 160)
    const field = fieldWith(slime)
    // The first drop squashes it.
    const drop = { x: 100, y: 160 - PLAYER_H + 2, w: PLAYER_W, h: PLAYER_H }
    let events = stepEnemies(field, drop, 2, FLOOR, [])
    expect(events.stomped).toHaveLength(1)
    expect(slime.slimeState).toBe('squashed')
    // Dropping onto the flat puddle again and again gives nothing: no stomp (so no bounce or score),
    // no hurt, and it re-forms exactly MIRROR_SLIME_REFORM_F frames after the first stomp.
    for (let i = 1; i < MIRROR_SLIME_REFORM_F; i++) {
      events = stepEnemies(field, drop, 2, FLOOR, [])
      expect(slime.slimeState, `drop ${i}`).toBe('squashed')
      expect(events.stomped, `drop ${i}`).toHaveLength(0)
      expect(events.hit, `drop ${i}`).toBe(false)
    }
    // The re-form lands exactly MIRROR_SLIME_REFORM_F frames after the first stomp: the timer never
    // restarted.
    events = stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('rest')
    expect([slime.x, slime.y]).toEqual([slime.baseX, slime.baseY])
    // A sliding shell crossing the flat puddle does not restart the timer either.
    const slime2 = createEnemy('mirror-slime', 100, 160)
    const field2 = fieldWith(slime2)
    stepEnemies(field2, drop, 2, FLOOR, [])
    for (let i = 0; i < 100; i++) stepEnemies(field2, FAR, 0, FLOOR, [])
    const shell = createEnemy('steam-turtle', 60, 160 - 24 + 16)
    shell.mode = 'sliding'
    shell.vx = 3
    field2.enemies.push(shell)
    for (let i = 0; i < 30; i++) stepEnemies(field2, FAR, 0, FLOOR, [])
    // The shell really did cross the flat puddle, and its re-form timer kept running (100 + 30).
    expect(shell.x).toBeGreaterThan(slime2.x)
    expect(slime2.slimeState).toBe('squashed')
    expect(slime2.slimeTimer).toBe(130)
  })

  it('stomped in mid-leap it falls to the ground and lies flat there', () => {
    const slime = createEnemy('mirror-slime', 40, 160)
    const field = fieldWith(slime)
    stepEnemies(field, FAR, 0, FLOOR, [], onFloor(160))
    expect(slime.slimeState).toBe('announce')
    for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('leap')
    for (let i = 0; i < 10; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('leap')
    expect(slime.y).toBeLessThan(160 - 5) // in the air
    // Stomp it where it is in the air.
    const above = { x: slime.x, y: slime.y - PLAYER_H + 2, w: PLAYER_W, h: PLAYER_H }
    expect(stepEnemies(field, above, 2, FLOOR, []).stomped).toHaveLength(1)
    expect(slime.slimeState).toBe('squashed')
    // It drops to the floor and stays there flat, not hanging in the air.
    for (let i = 0; i < 60; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('squashed')
    expect(slime.y).toBe(11 * TILE - MIRROR_SLIME_H)
    const landedX = slime.x
    for (let i = 0; i < 20; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.x).toBe(landedX)
    expect(slime.y).toBe(11 * TILE - MIRROR_SLIME_H)
  })

  it('a second warp during the announce replaces the spot and restarts the announce', () => {
    const slime = createEnemy('mirror-slime', 40, 160)
    const field = fieldWith(slime)
    // First warp: departure centre 106.
    stepEnemies(field, FAR, 0, FLOOR, [], onFloor(100))
    expect(slime.slimeState).toBe('announce')
    expect(slime.slimeTargetX).toBe(106 - MIRROR_SLIME_W / 2)
    for (let i = 0; i < 10; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeTimer).toBe(10)
    // Second warp while announcing: departure centre 130. The slime takes the new spot and starts
    // the announce again.
    stepEnemies(field, FAR, 0, FLOOR, [], onFloor(124))
    expect(slime.slimeState).toBe('announce')
    expect(slime.slimeTargetX).toBe(130 - MIRROR_SLIME_W / 2)
    expect(slime.slimeTimer).toBe(0)
    for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F - 1; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('announce')
    stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('leap')
    for (let i = 0; i < MIRROR_SLIME_LEAP_F; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('rest')
    expect([slime.x, slime.y]).toEqual([130 - MIRROR_SLIME_W / 2, 11 * TILE - MIRROR_SLIME_H])
  })

  it('a warp during the leap is not lost: it finishes the leap, then goes to the newest spot', () => {
    const slime = createEnemy('mirror-slime', 40, 160)
    const field = fieldWith(slime)
    // First warp: departure centre 106.
    stepEnemies(field, FAR, 0, FLOOR, [], onFloor(100))
    for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('leap')
    for (let i = 0; i < 10; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    // Two warps during the leap, each from a spot under the slime's current position: the newest wins.
    const firstSpot = Math.round(slime.x + slime.w / 2) - 6
    stepEnemies(field, FAR, 0, FLOOR, [], onFloor(firstSpot))
    expect(slime.slimeState).toBe('leap')
    stepEnemies(field, FAR, 0, FLOOR, [])
    const secondSpot = Math.round(slime.x + slime.w / 2) - 6
    expect(secondSpot).not.toBe(firstSpot)
    stepEnemies(field, FAR, 0, FLOOR, [], onFloor(secondSpot))
    expect(slime.slimeState).toBe('leap')
    // It finishes the first leap, lands on the first spot, and announces the newest spot from there.
    let guard = 0
    while (slime.slimeState === 'leap' && guard++ < MIRROR_SLIME_LEAP_F) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('announce')
    expect([slime.x, slime.y]).toEqual([106 - MIRROR_SLIME_W / 2, 11 * TILE - MIRROR_SLIME_H])
    expect(slime.slimeTargetX).toBe(secondSpot + PLAYER_W / 2 - MIRROR_SLIME_W / 2)
    for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F + MIRROR_SLIME_LEAP_F; i++) stepEnemies(field, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('rest')
    expect([slime.x, slime.y]).toEqual([
      secondSpot + PLAYER_W / 2 - MIRROR_SLIME_W / 2,
      11 * TILE - MIRROR_SLIME_H,
    ])
  })

  it('from mid-air beside a one-way ledge lands on the floor below Pip, not on the ledge', () => {
    // A one-way ledge at cols 6-7, row 9 (top y = 144) over open floor; Pip is beside its left face.
    const map = parseLevel([
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '......==......',
      '..............',
      '##############',
    ])
    const ledgeLeft = 6 * TILE
    for (let feet = 100; feet <= 170; feet += 2) {
      for (let gap = 0; gap <= 10; gap++) {
        const from = { x: ledgeLeft - PLAYER_W - gap, y: feet - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
        const landing = mirrorSlimeLanding(map, from)
        const label = `feet ${feet} gap ${gap}`
        expect(landing, label).not.toBeNull()
        expect(landing!.x + MIRROR_SLIME_W, label).toBeLessThanOrEqual(ledgeLeft)
        expect(landing!.y, label).toBe(11 * TILE - MIRROR_SLIME_H)
      }
    }
    // Control: directly above the ledge it lands on the ledge's top, the ground below him.
    const above = { x: 6 * TILE + 2, y: 100, w: PLAYER_W, h: PLAYER_H }
    expect(mirrorSlimeLanding(map, above)).toEqual({
      x: 6 * TILE + 2 + PLAYER_W / 2 - MIRROR_SLIME_W / 2,
      y: 9 * TILE - MIRROR_SLIME_H,
    })
  })

  it('a second warp during the leap is range-checked from the landing spot, at every leap frame', () => {
    // First warp: departure centre 106, landing centre 106. A second warp from centre 206 is 100 px
    // from where the slime will land — inside the 128 px range — though up to 158 px from the slime's
    // mid-air position at the start of the leap. It must be taken on every leap frame.
    for (let leapFrame = 1; leapFrame < MIRROR_SLIME_LEAP_F; leapFrame++) {
      const slime = createEnemy('mirror-slime', 40, 160)
      const field = fieldWith(slime)
      stepEnemies(field, FAR, 0, FLOOR, [], onFloor(100))
      for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F; i++) stepEnemies(field, FAR, 0, FLOOR, [])
      expect(slime.slimeState).toBe('leap')
      for (let i = 1; i < leapFrame; i++) stepEnemies(field, FAR, 0, FLOOR, [])
      expect(slime.slimeState, `leap frame ${leapFrame}`).toBe('leap')
      stepEnemies(field, FAR, 0, FLOOR, [], onFloor(200))
      // It finishes the first leap, then announces and leaps to the second spot.
      let guard = 0
      while (slime.slimeState === 'leap' && guard++ < MIRROR_SLIME_LEAP_F) stepEnemies(field, FAR, 0, FLOOR, [])
      expect(slime.slimeState, `leap frame ${leapFrame}`).toBe('announce')
      expect(slime.slimeTargetX, `leap frame ${leapFrame}`).toBe(206 - MIRROR_SLIME_W / 2)
      for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F + MIRROR_SLIME_LEAP_F; i++) stepEnemies(field, FAR, 0, FLOOR, [])
      expect(slime.slimeState, `leap frame ${leapFrame}`).toBe('rest')
      expect([slime.x, slime.y], `leap frame ${leapFrame}`).toEqual([
        206 - MIRROR_SLIME_W / 2,
        11 * TILE - MIRROR_SLIME_H,
      ])
    }
  })

  it('a second warp out of range during the announce or the leap is ignored', () => {
    // During the announce: a departure far from the slime leaves its target and timer alone.
    const announcing = createEnemy('mirror-slime', 40, 160)
    const fieldA = fieldWith(announcing)
    stepEnemies(fieldA, FAR, 0, FLOOR, [], onFloor(100))
    for (let i = 0; i < 10; i++) stepEnemies(fieldA, FAR, 0, FLOOR, [])
    stepEnemies(fieldA, FAR, 0, FLOOR, [], onFloor(400))
    expect(announcing.slimeState).toBe('announce')
    expect(announcing.slimeTargetX).toBe(106 - MIRROR_SLIME_W / 2)
    // The ignored warp frame still ticks the announce: 10 frames plus that one.
    expect(announcing.slimeTimer).toBe(11)
    for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F - 11 + MIRROR_SLIME_LEAP_F; i++) stepEnemies(fieldA, FAR, 0, FLOOR, [])
    expect(announcing.slimeState).toBe('rest')
    expect(announcing.x).toBe(106 - MIRROR_SLIME_W / 2)

    // During the leap: far from the landing spot, out of range, so the first spot stands.
    const leaping = createEnemy('mirror-slime', 40, 160)
    const fieldB = fieldWith(leaping)
    stepEnemies(fieldB, FAR, 0, FLOOR, [], onFloor(100))
    for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F; i++) stepEnemies(fieldB, FAR, 0, FLOOR, [])
    expect(leaping.slimeState).toBe('leap')
    stepEnemies(fieldB, FAR, 0, FLOOR, [], onFloor(400))
    for (let i = 0; i < MIRROR_SLIME_LEAP_F; i++) stepEnemies(fieldB, FAR, 0, FLOOR, [])
    expect(leaping.slimeState).toBe('rest')
    expect(leaping.x).toBe(106 - MIRROR_SLIME_W / 2)
  })
})

describe('switch and gate with a Mirror-Slime', () => {
  it('a slime sitting on a switch holds the door open; mid-leap or squashed it does not', () => {
    // Floor row 11; the slime starts on a switch at (64, 160), driven through the real enemy step.
    const field = createSwitchField()
    field.switches.push(createSwitch(64, 160))
    field.doors.push(createDoor(200, 0))
    const slime = createEnemy('mirror-slime', 64, 160)
    const enemies = fieldWith(slime)

    // Resting on the switch: pressed.
    stepSwitches(field, FAR, [], enemies.enemies)
    expect(field.doors[0].open).toBe(true)

    // A warp from a spot in range: the slime announces, still sitting on the switch, so still pressed.
    stepEnemies(enemies, FAR, 0, FLOOR, [], onFloor(100))
    expect(slime.slimeState).toBe('announce')
    stepSwitches(field, FAR, [], enemies.enemies)
    expect(field.doors[0].open).toBe(true)

    // Mid-leap its box still overlaps the switch for the first frames, yet it presses nothing.
    for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F; i++) stepEnemies(enemies, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('leap')
    for (let i = 0; i < 5; i++) stepEnemies(enemies, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('leap')
    expect(slime.x).toBeLessThan(80) // the box (x..x+16) still overlaps the switch at 64..80
    stepSwitches(field, FAR, [], enemies.enemies)
    expect(field.doors[0].open).toBe(false)

    // Landed off the switch: still not pressed.
    for (let i = 0; i < MIRROR_SLIME_LEAP_F; i++) stepEnemies(enemies, FAR, 0, FLOOR, [])
    expect(slime.slimeState).toBe('rest')
    stepSwitches(field, FAR, [], enemies.enemies)
    expect(field.doors[0].open).toBe(false)

    // Squashed on the switch by a real stomp: a flat slime presses nothing either.
    const flat = createEnemy('mirror-slime', 64, 160)
    const flatField = fieldWith(flat)
    const stomper = { x: 64, y: 160 - PLAYER_H + 2, w: PLAYER_W, h: PLAYER_H }
    expect(stepEnemies(flatField, stomper, 2, FLOOR, []).stomped).toHaveLength(1)
    expect(flat.slimeState).toBe('squashed')
    stepSwitches(field, FAR, [], flatField.enemies)
    expect(field.doors[0].open).toBe(false)
  })

  it('leaves every existing switch level as it was: other enemies never press, and no enemy list is unchanged', () => {
    const field = createSwitchField()
    field.switches.push(createSwitch(64, 32))
    field.doors.push(createDoor(200, 0))
    // A Gear-Goomba walking over the plate does not press it.
    const goomba = createEnemy('gear-goomba', 64, 32)
    stepSwitches(field, FAR, [], [goomba])
    expect(field.doors[0].open).toBe(false)
    // The original three-argument call still compiles and reads the same answer.
    stepSwitches(field, FAR, [])
    expect(field.doors[0].open).toBe(false)
    // Pip and an Echo press exactly as before.
    stepSwitches(field, { x: 64, y: 32, w: PLAYER_W, h: PLAYER_H }, [])
    expect(field.doors[0].open).toBe(true)
    stepSwitches(field, FAR, [{ x: 62, y: 32, w: 32, h: 4 }])
    expect(field.doors[0].open).toBe(true)
  })
})

describe('Mirror-Slime with world 4 tiles', () => {
  it('the landing search treats water, a saw and a timed door as air, and a conveyor as ground', () => {
    // Row 10 holds a conveyor at cols 2-3, water at col 6, a saw at col 9 and a timed door at col 12;
    // the floor is row 11.
    const WORLD4 = parseLevel([
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..>>..~..z..T.',
      '##############',
    ])
    // The probe stands on the tile it names: each column is asserted to hold the character, so a
    // probe can never silently test open air.
    expect(WORLD4.tiles[10].slice(2, 4)).toBe('>>')
    expect(WORLD4.tiles[10][6]).toBe('~')
    expect(WORLD4.tiles[10][9]).toBe('z')
    expect(WORLD4.tiles[10][12]).toBe('T')
    const air = (col: number) => ({ x: col * TILE + 2, y: 100, w: PLAYER_W, h: PLAYER_H })
    // Water, a saw blade and a timed door are not surfaces: the slime lands on the floor beneath them.
    for (const col of [6, 9, 12]) {
      expect(mirrorSlimeLanding(WORLD4, air(col)), `col ${col}`).toEqual({
        x: col * TILE + 2 + PLAYER_W / 2 - MIRROR_SLIME_W / 2,
        y: 11 * TILE - MIRROR_SLIME_H,
      })
    }
    // A conveyor is solid ground: the slime lands on the belt's top (row 10, y = 160).
    for (const col of [2, 3]) {
      expect(mirrorSlimeLanding(WORLD4, air(col)), `conveyor col ${col}`).toEqual({
        x: col * TILE + 2 + PLAYER_W / 2 - MIRROR_SLIME_W / 2,
        y: 10 * TILE - MIRROR_SLIME_H,
      })
    }
  })

  it('never presses or opens a timed door: a slime sitting in its box is ignored by it', () => {
    // Floor row 11; slime at col 2; spawn at col 6; a timed door at col 7 (phase 0: open frames 0..59).
    const ROOM = parseLevel([
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '..M...ST........F...',
      '####################',
    ])
    const sim = createSim(ROOM, undefined, { warp: true })
    expect(sim.switches.switches).toHaveLength(0)
    expect(sim.switches.doors).toHaveLength(0)
    const door = sim.timedDoors[0]
    expect(door).toEqual(createTimedDoor(7 * TILE, 10 * TILE + TILE - 48, 0))
    const slime = sim.enemies.enemies[0]
    // Nudge Pip into the open timed door's cell while it is open, and come to rest there.
    for (let i = 0; i < 80; i++) {
      const p = sim.player
      const input = { ...IDLE }
      if (p.x < door.x + 1 && p.vx < 0.4) input.right = true
      stepSim(sim, input)
      if (p.x >= door.x + 1 && Math.abs(p.vx) < 0.05) break
    }
    expect(sim.player.x).toBeGreaterThanOrEqual(door.x + 1)
    expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(door.x + door.w)
    expect(timedDoorOpen(door, sim.frames)).toBe(true)
    expect(slime.slimeState).toBe('rest')
    // An Echo seeded to the right; holding C warps Pip from the timed door's cell to it, and the
    // slime leaps to the spot Pip left — the timed door's own box.
    sim.field.echoes.push({ x: 10 * TILE, y: 100, w: 32, h: 4, life: 240 })
    for (let i = 1; i <= 12; i++) stepSim(sim, { ...IDLE, echoHeldF: i })
    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(0)
    for (let i = 0; i < MIRROR_SLIME_ANNOUNCE_F + MIRROR_SLIME_LEAP_F + 2; i++) stepSim(sim, IDLE)
    expect(slime.slimeState).toBe('rest')
    expect(slime.x).toBeGreaterThan(door.x - 1)
    expect(slime.x + slime.w).toBeLessThan(door.x + door.w + 1)
    expect(slime.x + slime.w).toBeGreaterThan(door.x)
    // The timed door is untouched by the slime: the same object, its cycle purely the frame clock,
    // and while it is shut it is solid to Pip even with the slime sitting inside its box.
    expect(sim.timedDoors[0]).toBe(door)
    for (let i = 0; i < TIMED_DOOR_PERIOD_F; i++) {
      stepSim(sim, IDLE)
      const open = timedDoorOpen(door, sim.frames)
      expect(open, `frame ${sim.frames}`).toBe((sim.frames + door.phase) % TIMED_DOOR_PERIOD_F < 60)
      const solid = sim.solidBoxes.some(
        (b) => b.x === door.x && b.y === door.y && b.w === door.w && b.h === door.h,
      )
      expect(solid, `frame ${sim.frames}`).toBe(!open)
    }
    expect(slime.slimeState).toBe('rest')
  })
})
