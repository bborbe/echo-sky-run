import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import { placeEcho } from '../echo/echo.ts'
import { LEVEL_ROWS as ROOM_ROWS } from '../levels/test/test-crate-crab.level.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import {
  CRATE_CRAB_H,
  CRATE_CRAB_W,
  CRATE_CRAB_WINDUP_F,
  createEnemy,
  createEnemyField,
  stepEnemies,
} from './enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

// The Crate-Crab driven through the real fixed step: the rider who stays on his Echo is snapped at
// on the first snap, the rider who leaves the Echo for another platform during the visible wind-up
// is not. Both are run on a synthetic map and on the shipped `test-crate-crab` room.

const W = 24
function row(parts: readonly (readonly [number, string])[]): string {
  const cells = Array.from({ length: W }, () => '.')
  for (const [col, text] of parts) for (let i = 0; i < text.length; i++) cells[col + i] = text[i]
  return cells.join('')
}

/**
 * A crab's platform (cols 15–19, top row 5) beside a second platform (cols 8–11) with a three-tile
 * gap between them. The gap holds an Echo placed at platform height, so an Echo rider parked there
 * is right at the crab's edge — close enough to be snapped at, and one hop from the other platform.
 */
const ROOM = parseLevel([
  row([]),
  row([]),
  row([]),
  row([]),
  row([[16, 'c']]),
  row([[8, '####'], [15, '#####']]),
  row([[1, 'S'], [22, 'F']]),
  row([[0, '#'.repeat(W)]]),
  row([]),
])

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

interface Outcome {
  readonly deaths: number
  /** Which snap the rider died on, 1 for the first — null when he never died. */
  readonly deathSnap: number | null
  /** True once the claw was live at least once. */
  readonly snapActiveSeen: boolean
  /** True once a snap that went live had fully run out again. */
  readonly snapFinished: boolean
  readonly leftEcho: boolean
  readonly landedOffEcho: boolean
  readonly sounds: string[]
}

/**
 * Drive `sim` through the real inputs to the moment the rider is standing on his Echo at the crab's
 * platform, then wait for the wind-up. With `escape`, the rider hops off the Echo for the platform
 * to the left as soon as the wind-up starts; either way the run continues until the snap has fully
 * played out (or the rider dies).
 */
function drive(sim: SimState, plan: { escape: boolean; room: boolean }): Outcome {
  const watcher = new SoundWatcher()
  const crab = (): SimState['enemies']['enemies'][number] | undefined =>
    sim.enemies.enemies.find((e) => e.kind === 'crate-crab')
  const sounds: string[] = []
  let phase = 0
  let deathSnap: number | null = null
  let snapsStarted = 0
  let lastSnap = 0
  let snapActiveSeen = false
  let snapFinished = false
  let leftEcho = false
  let landedOffEcho = false
  let jumpFrames = 0
  let airFrames = 0
  let escapeFrames = 0

  for (let f = 0; f < 900; f++) {
    const p = sim.player
    const c = crab()
    let input: SimInput = IDLE
    if (!plan.room) {
      // Synthetic map: walk to the gap, jump, place the Echo at platform height, land on it.
      if (phase === 0) {
        if (p.x < 175) input = { ...IDLE, right: true }
        else phase = 1
      } else if (phase === 1) {
        if (Math.abs(p.vx) < 0.05) phase = 2
      } else if (phase === 2) {
        input = { ...IDLE, jump: true, jumpPressed: true }
        phase = 3
      } else if (phase === 3) {
        input = { ...IDLE, jump: true }
        jumpFrames += 1
        if (p.y + p.h <= 81) {
          input = { ...input, echoPressed: true }
          phase = 4
        }
      } else if (phase === 4) {
        if (p.grounded && p.onPlatform) phase = 5
      }
    } else {
      // Shipped room: climb the stack, wait for the crab to come back to the quay's edge, then jump
      // across the gap and place the Echo just above quay height, landing on it in front of the crab.
      if (phase === 0) {
        input = { ...IDLE, right: true }
        if (p.grounded && p.x >= 215) {
          input = { ...IDLE, right: true, jump: true, jumpPressed: true }
          phase = 1
        }
      } else if (phase === 1) {
        if (p.grounded && p.y + p.h === 144) {
          phase = 2
          input = IDLE
        } else if (p.grounded) input = { ...IDLE, right: true, jump: true, jumpPressed: true }
        else input = { ...IDLE, right: true, jump: true }
      } else if (phase === 2) {
        if (Math.abs(p.vx) > 0.05) input = IDLE
        else if (c !== undefined && c.x <= 430 && c.vx < 0) phase = 3
      } else if (phase === 3) {
        input = { ...IDLE, right: true, jump: true, jumpPressed: true }
        phase = 4
        airFrames = 0
      } else if (phase === 4) {
        airFrames += 1
        input = { ...IDLE, right: airFrames <= 18, jump: true }
        if (p.vy > 0 && p.y + p.h >= 136 && p.y + p.h <= 143 && p.x >= 384) {
          input = { ...input, echoPressed: true }
          phase = 5
        }
      } else if (phase === 5) {
        input = { ...IDLE, right: airFrames <= 18, jump: true }
        if (p.grounded && p.onPlatform) phase = 6
      }
    }

    const riderPhase = plan.room ? 6 : 5
    if (phase === riderPhase && plan.escape && c !== undefined && (c.snap ?? 0) >= 1 && (c.snap ?? 0) <= 12) {
      leftEcho = true
      escapeFrames = 0
      input = { ...IDLE, jump: true, left: true, jumpPressed: true }
      phase = 20
    } else if (phase === 20) {
      if (p.grounded && !p.onPlatform) {
        landedOffEcho = true
        phase = 21
      } else {
        escapeFrames += 1
        // A short hop lands on the platform across the gap; holding jump longer sails over it.
        input = { ...IDLE, jump: escapeFrames <= 6, left: true }
      }
    }

    watcher.before(sim, input)
    stepSim(sim, input)
    for (const s of watcher.after(sim, input)) sounds.push(s)

    const snap = c?.snap ?? 0
    if (lastSnap === 0 && snap === 1) snapsStarted += 1
    if (snap > CRATE_CRAB_WINDUP_F) snapActiveSeen = true
    if (snapActiveSeen && snap === 0 && lastSnap !== 0) snapFinished = true
    if (sim.deaths > 0 && deathSnap === null) deathSnap = snapsStarted
    lastSnap = snap
    if (sim.deaths > 0) break
    if (phase === 21 && snapFinished) break
    if (phase === riderPhase && f > 700 && !snapActiveSeen) break
  }
  return { deaths: sim.deaths, deathSnap, snapActiveSeen, snapFinished, leftEcho, landedOffEcho, sounds }
}

describe('Crate-Crab', () => {
  it('is 20×16 — wider than tall — and patrols at the walker step', () => {
    const crab = createEnemy('crate-crab', 32, 0)
    expect([crab.w, crab.h]).toEqual([CRATE_CRAB_W, CRATE_CRAB_H])
    expect(Math.abs(crab.vx)).toBe(0.5)
  })

  it('turns at the edge of its platform instead of walking off it', () => {
    // A crab on a four-tile shelf with open air either side: it must stay on the shelf.
    const SHELF = parseLevel(['..........', '..........', '...####...', '##########'])
    const field = createEnemyField()
    const crab = createEnemy('crate-crab', 3 * 16 + 16, 2 * 16 - CRATE_CRAB_H, -1)
    field.enemies.push(crab)
    const away = { x: 300, y: 0, w: 12, h: 14 }
    let min = Infinity
    let max = -Infinity
    for (let i = 0; i < 400; i++) {
      stepEnemies(field, away, 0, SHELF)
      min = Math.min(min, crab.x)
      max = Math.max(max, crab.x)
    }
    expect(min).toBeGreaterThanOrEqual(3 * 16)
    expect(max).toBeLessThanOrEqual(7 * 16 - crab.w)
    // It really patrols: both ends of the shelf are reached.
    expect(max - min).toBeGreaterThan(24)
  })

  it('does not walk out on to an Echo platform placed past its shelf edge', () => {
    // A shelf with a lower floor either side, and a live Echo parked right against the shelf's right
    // edge at shelf height. The Echo is a ghost, not ground: the crab must turn at the shelf edge
    // and never stand on the Echo or drop to the floor below.
    const SHELF = parseLevel([
      '..........',
      '....c.....',
      '...####...',
      'S........F',
      '##########',
    ])
    const sim = createSim(SHELF)
    // An Echo box at x 112..144, top y 32 — flush with the shelf top (row 2) and its right edge.
    expect(placeEcho(sim.field, { x: 122, y: 18, w: 12, h: 14 }, sim.map)).toBe(true)
    const echo = sim.field.echoes[0]
    expect([echo.x, echo.y]).toEqual([112, 32])
    // Put Pip far away so no snap ever starts.
    sim.player.x = 0
    sim.player.y = 64
    const crab = sim.enemies.enemies.find((e) => e.kind === 'crate-crab')!
    let max = -Infinity
    let minY = Infinity
    for (let i = 0; i < 300; i++) {
      stepSim(sim, IDLE)
      max = Math.max(max, crab.x)
      minY = Math.min(minY, crab.y)
    }
    expect(max).toBeLessThanOrEqual(7 * 16 - crab.w)
    expect(minY).toBe(2 * 16 - CRATE_CRAB_H)
  })

  it('snaps at an Echo rider who stays: he is hit on the FIRST snap, after the wind-up', () => {
    const sim = createSim(ROOM)
    const outcome = drive(sim, { escape: false, room: false })
    expect(outcome.snapActiveSeen).toBe(true)
    expect(outcome.deaths).toBe(1)
    expect(outcome.deathSnap).toBe(1)
    expect(outcome.sounds).toContain('crate-crab-snap')
  })

  it('does not hit an Echo rider who leaves the Echo during the wind-up, through the whole snap', () => {
    const sim = createSim(ROOM)
    const outcome = drive(sim, { escape: true, room: false })
    expect(outcome.leftEcho).toBe(true)
    expect(outcome.landedOffEcho).toBe(true)
    // The snap really played out: its claw went live and ran its full course.
    expect(outcome.snapActiveSeen).toBe(true)
    expect(outcome.snapFinished).toBe(true)
    expect(outcome.deaths).toBe(0)
  })

  it('in the shipped room, hits the rider who stays on the first snap', () => {
    const sim = createSim(parseLevel(ROOM_ROWS))
    const outcome = drive(sim, { escape: false, room: true })
    expect(outcome.snapActiveSeen).toBe(true)
    expect(outcome.deaths).toBe(1)
    expect(outcome.deathSnap).toBe(1)
  })

  it('in the shipped room, the rider who leaves for the stack during the wind-up survives the whole snap', () => {
    const sim = createSim(parseLevel(ROOM_ROWS))
    const outcome = drive(sim, { escape: true, room: true })
    expect(outcome.leftEcho).toBe(true)
    expect(outcome.landedOffEcho).toBe(true)
    expect(outcome.snapActiveSeen).toBe(true)
    expect(outcome.snapFinished).toBe(true)
    expect(outcome.deaths).toBe(0)
  })

  it('does not wind up at a rider who is not on an Echo', () => {
    const FLOOR = parseLevel(['........', '........', '########'])
    const field = createEnemyField()
    const crab = createEnemy('crate-crab', 48, 16, 1)
    field.enemies.push(crab)
    // Pip standing on the floor right beside the crab, with no Echo under his feet.
    const standing = { x: 68, y: 18, w: 12, h: 14 }
    for (let i = 0; i < 40; i++) stepEnemies(field, standing, 0, FLOOR)
    expect(crab.snap ?? 0).toBe(0)
  })
})
