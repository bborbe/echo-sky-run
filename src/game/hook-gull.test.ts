import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import { LEVEL_ROWS } from '../levels/test/test-hook-gull.level.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import {
  createEnemy,
  createEnemyField,
  HOOK_GULL_DIVE_F,
  HOOK_GULL_H,
  HOOK_GULL_LOCK_F,
  HOOK_GULL_W,
  hookGullTarget,
  stepEnemies,
} from './enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

// The Hook-Gull driven through the real fixed step in its own test room: it locks on to a moving
// Echo (and only a moving Echo), shows the lock-on, and dives along that Echo's projected path. A
// ghost thrown ahead is bait; Pip standing on the ground is not a target; a rider on the Echo it
// dives at is hit.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const MOMENTUM = { momentumEcho: true }

interface Outcome {
  readonly deaths: number
  readonly maxLock: number
  readonly dived: boolean
  readonly targetAtDive: readonly [number, number] | null
  readonly echoAtDive: readonly [number, number] | null
  readonly pipAtDive: readonly [number, number] | null
  readonly sounds: string[]
}

/**
 * Run right along the dock, jump, place an Echo while still moving (a momentum Echo), then either
 * ride it (holding right) or brake left so Pip lands on the dock behind it. `momentum` false places
 * the same Echo without the momentum rule — a standing Echo.
 */
function run(ride: boolean, momentum = true): Outcome {
  const sim: SimState = createSim(parseLevel(LEVEL_ROWS), undefined, momentum ? MOMENTUM : {})
  const watcher = new SoundWatcher()
  const gull = (): SimState['enemies']['enemies'][number] =>
    sim.enemies.enemies.find((e) => e.kind === 'hook-gull')!
  const sounds: string[] = []
  let jumped = false
  let placed = false
  let maxLock = 0
  let dived = false
  let targetAtDive: [number, number] | null = null
  let echoAtDive: [number, number] | null = null
  let pipAtDive: [number, number] | null = null

  for (let f = 0; f < 280; f++) {
    const p = sim.player
    const g = gull()
    let input: SimInput = IDLE
    if (!jumped) {
      if (p.x < 300) input = { ...IDLE, right: true }
      else if (p.grounded) {
        input = { ...IDLE, right: true, jump: true, jumpPressed: true }
        jumped = true
      }
    } else if (!placed) {
      input = { ...IDLE, right: true, jump: true, echoPressed: true }
      placed = true
    } else if (!ride && !p.grounded) {
      input = { ...IDLE, left: true }
    }

    watcher.before(sim, input)
    stepSim(sim, input)
    for (const s of watcher.after(sim, input)) sounds.push(s)

    maxLock = Math.max(maxLock, g.lock ?? 0)
    if ((g.dive ?? 0) === HOOK_GULL_DIVE_F && !dived) {
      dived = true
      targetAtDive = [g.targetX ?? 0, g.targetY ?? 0]
      const e = sim.field.echoes[0]
      echoAtDive = e === undefined ? null : [e.x + e.w / 2, e.y + e.h / 2]
      pipAtDive = [p.x + 6, p.y + p.h / 2]
    }
    if (dived && f > 240) break
  }
  return { deaths: sim.deaths, maxLock, dived, targetAtDive, echoAtDive, pipAtDive, sounds }
}

describe('Hook-Gull', () => {
  it('is 16×16 and hovers where it spawned', () => {
    const gull = createEnemy('hook-gull', 64, 32)
    expect([gull.w, gull.h]).toEqual([HOOK_GULL_W, HOOK_GULL_H])
    expect(gull.vx).toBe(0)
    expect([gull.homeX, gull.baseY]).toEqual([64, 32])
  })

  it('locks only on to a MOVING Echo — a standing Echo is ignored', () => {
    const gull = createEnemy('hook-gull', 64, 32)
    const standing = { x: 80, y: 48, w: 32, h: 4 }
    const moving = { x: 80, y: 48, w: 32, h: 4, vx: 2.25 }
    expect(hookGullTarget(gull, [standing])).toBeNull()
    expect(hookGullTarget(gull, [moving])).toBe(moving)
  })

  it('dives at a moving Echo and not at Pip, who is standing on the dock behind it', () => {
    const outcome = run(false)
    expect(outcome.dived).toBe(true)
    expect(outcome.maxLock).toBe(HOOK_GULL_LOCK_F)
    expect(outcome.targetAtDive).not.toBeNull()
    expect(outcome.echoAtDive).not.toBeNull()
    expect(outcome.pipAtDive).not.toBeNull()
    const [tx] = outcome.targetAtDive!
    const [ex] = outcome.echoAtDive!
    const [px] = outcome.pipAtDive!
    // The dive is aimed ahead of the moving Echo, along its path — not at the Echo's old spot and
    // nowhere near where Pip stands.
    expect(tx).toBeGreaterThan(ex)
    expect(Math.abs(tx - px)).toBeGreaterThan(40)
    // Pip on the dock is never hit: the gull never aimed at him.
    expect(outcome.deaths).toBe(0)
    expect(outcome.sounds).toContain('hook-gull-dive')
  })

  it('hits Pip when he is riding the Echo it dives at', () => {
    const outcome = run(true)
    expect(outcome.dived).toBe(true)
    expect(outcome.deaths).toBe(1)
  })

  it('ignores a standing Echo, and never aims at Pip when no Echo is moving', () => {
    const outcome = run(false, false)
    expect(outcome.maxLock).toBe(0)
    expect(outcome.dived).toBe(false)
    expect(outcome.deaths).toBe(0)
  })

  it('never dives at Pip alone', () => {
    const FLOOR = parseLevel(['..........', '..........', '..........', '..........', 'S........F', '##########'])
    const field = createEnemyField()
    const gull = createEnemy('hook-gull', 64, 16)
    field.enemies.push(gull)
    const pip = { x: 40, y: 52, w: 12, h: 14 }
    for (let i = 0; i < 120; i++) stepEnemies(field, pip, 0, FLOOR)
    expect(gull.lock ?? 0).toBe(0)
    expect(gull.dive ?? 0).toBe(0)
  })
})
