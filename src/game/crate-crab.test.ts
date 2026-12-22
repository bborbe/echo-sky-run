import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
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

// The Crate-Crab driven through the real fixed step: the rider who stays on his Echo is snapped at,
// the rider who leaves the Echo for another platform during the visible wind-up is not.

const W = 24
function row(parts: readonly (readonly [number, string])[]): string {
  const cells = Array.from({ length: W }, () => '.')
  for (const [col, text] of parts) for (let i = 0; i < text.length; i++) cells[col + i] = text[i]
  return cells.join('')
}

/**
 * A crab's platform (cols 15–19, top row 5) beside a second platform (cols 8–11) with a three-tile
 * gap between them. The gap holds an Echo placed at platform height, so an Echo rider parked there
 * is right at the crab's edge — close enough to be snapped at, and one jump from the other platform.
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
  readonly snapAtDeath: number | null
  readonly snapActiveSeen: boolean
  readonly leftEcho: boolean
  readonly sounds: string[]
}

/**
 * Walk to the gap, jump and place an Echo at platform height, land on it, then wait for the crab's
 * wind-up. With `escape`, the rider jumps off the Echo for the platform to the left the moment the
 * wind-up starts; without, he stays put.
 */
function run(escape: boolean): Outcome {
  const sim: SimState = createSim(ROOM)
  const watcher = new SoundWatcher()
  const crab = (): SimState['enemies']['enemies'][number] | undefined =>
    sim.enemies.enemies.find((e) => e.kind === 'crate-crab')
  const sounds: string[] = []
  let phase = 0
  let snapAtDeath: number | null = null
  let snapActiveSeen = false
  let leftEcho = false
  let jumpFrames = 0
  let escapeFrames = 0

  for (let f = 0; f < 460; f++) {
    const p = sim.player
    const c = crab()
    let input: SimInput = IDLE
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
    } else if (phase === 5) {
      if (escape && c !== undefined && (c.snap ?? 0) === 1) {
        phase = 6
        leftEcho = true
        escapeFrames = 0
        input = { ...IDLE, jump: true, left: true, jumpPressed: true }
      }
    } else if (phase === 6) {
      if (p.grounded && !p.onPlatform) phase = 7
      else {
        // A short hop left lands on the platform across the gap; holding jump longer would sail over it.
        escapeFrames += 1
        input = { ...IDLE, jump: escapeFrames <= 6, left: true }
      }
    }

    watcher.before(sim, input)
    stepSim(sim, input)
    for (const s of watcher.after(sim, input)) sounds.push(s)

    const snap = c?.snap ?? 0
    if (snap > CRATE_CRAB_WINDUP_F) snapActiveSeen = true
    if (sim.deaths > 0 && snapAtDeath === null) snapAtDeath = snap
    if (sim.deaths > 0 || (phase === 7 && snapActiveSeen)) break
    if (phase === 4 && jumpFrames > 60 && sim.field.echoes.length === 0) break
  }
  return { deaths: sim.deaths, snapAtDeath, snapActiveSeen, leftEcho, sounds }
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

  it('snaps at an Echo rider who stays: the wind-up telegraphs it, then the claw lands', () => {
    const outcome = run(false)
    expect(outcome.deaths).toBe(1)
    expect(outcome.snapAtDeath).toBeGreaterThan(CRATE_CRAB_WINDUP_F)
    expect(outcome.snapActiveSeen).toBe(true)
    expect(outcome.sounds).toContain('crate-crab-snap')
  })

  it('does not hit an Echo rider who leaves the Echo for another platform during the wind-up', () => {
    const outcome = run(true)
    expect(outcome.leftEcho).toBe(true)
    expect(outcome.snapActiveSeen).toBe(true)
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
