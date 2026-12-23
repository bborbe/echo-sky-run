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
  HOOK_GULL_RETURN_SPEED,
  HOOK_GULL_W,
  hookGullMeetF,
  hookGullTarget,
  overlaps,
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
function run(ride: boolean, momentum = true, rows: readonly string[] = LEVEL_ROWS): Outcome {
  const sim: SimState = createSim(parseLevel(rows), undefined, momentum ? MOMENTUM : {})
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

/** One gull hovering in open air above a floor, for the rules a whole run rarely lines up. */
function openAir() {
  const map = parseLevel([...Array.from({ length: 7 }, () => '..........'), 'S........F', '##########'])
  const field = createEnemyField()
  const gull = createEnemy('hook-gull', 64, 32)
  field.enemies.push(gull)
  return { field, gull, map }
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
    // Without the room's Gear-Goomba: it walks into the same rider a moment later, so with it in the
    // room Pip would die even if the gull never hurt him.
    const gullOnly = LEVEL_ROWS.map((row) => row.replaceAll('g', '.'))
    const outcome = run(true, true, gullOnly)
    expect(outcome.dived).toBe(true)
    expect(outcome.deaths).toBe(1)
  })

  it('ignores a standing Echo, and never aims at Pip when no Echo is moving', () => {
    // The room runs with the momentum rule ON, and the Echo is placed standing still (Pip jumps
    // straight up and lets go, so its placement speed is zero) well inside the gull's 140 px range.
    const sim: SimState = createSim(parseLevel(LEVEL_ROWS), undefined, MOMENTUM)
    const gull = (): SimState['enemies']['enemies'][number] =>
      sim.enemies.enemies.find((e) => e.kind === 'hook-gull')!
    let phase = 0
    let maxLock = 0
    let dived = false
    let closest = Infinity
    for (let f = 0; f < 360; f++) {
      const p = sim.player
      const g = gull()
      let input: SimInput = IDLE
      if (phase === 0) {
        if (p.x < 250) input = { ...IDLE, right: true }
        else phase = 1
      } else if (phase === 1) {
        if (Math.abs(p.vx) < 0.05) phase = 2
      } else if (phase === 2) {
        input = { ...IDLE, jump: true, jumpPressed: true }
        phase = 3
      } else if (phase === 3) {
        input = { ...IDLE, jump: true }
        if (p.y + p.h <= 115) {
          input = { ...input, echoPressed: true }
          phase = 4
        }
      }
      stepSim(sim, input)
      maxLock = Math.max(maxLock, g.lock ?? 0)
      if ((g.dive ?? 0) > 0) dived = true
      const e = sim.field.echoes[0]
      if (e !== undefined) {
        // The gull really could see it: the Echo's centre sits well inside HOOK_GULL_RANGE_PX.
        const d = Math.hypot(e.x + e.w / 2 - (g.x + g.w / 2), e.y + e.h / 2 - (g.y + g.h / 2))
        closest = Math.min(closest, d)
        expect(e.vx).toBeUndefined()
      }
    }
    expect(sim.field.echoes.length).toBeGreaterThan(0)
    expect(closest).toBeLessThan(110)
    expect(maxLock).toBe(0)
    expect(dived).toBe(false)
    expect(sim.deaths).toBe(0)
  })

  it('cannot be stomped while it dives: landing on it hurts, and it lives', () => {
    const { field, gull, map } = openAir()
    gull.dive = HOOK_GULL_DIVE_F
    gull.lock = HOOK_GULL_LOCK_F
    gull.dx = 0
    gull.dy = 1
    // Feet four pixels into its back, falling: the shape of a stomp.
    const pip = { x: gull.x + 2, y: gull.y + 4 - 14, w: 12, h: 14 }
    const events = stepEnemies(field, pip, 3, map)
    expect(events.stomped).toHaveLength(0)
    expect(events.hit).toBe(true)
    expect(gull.dead).toBe(false)
  })

  it('can be stomped while it hovers', () => {
    const { field, gull, map } = openAir()
    const pip = { x: gull.x + 2, y: gull.y + 4 - 14, w: 12, h: 14 }
    const events = stepEnemies(field, pip, 3, map)
    expect(events.stomped).toEqual([gull])
    expect(events.hit).toBe(false)
    expect(gull.dead).toBe(true)
  })

  it('harms nobody while it hovers, unless the level lets it guard its place', () => {
    const { field, gull, map } = openAir()
    const beside = { x: gull.x + 4, y: gull.y + 8, w: 12, h: 14 }
    expect(stepEnemies(field, beside, 0, map).hit).toBe(false)
    const guarded = stepEnemies(field, beside, 0, map, [], null, [], [], true)
    expect([guarded.hit, guarded.knocked]).toEqual([true, true])
  })

  it('cannot be stomped while it guards, and is harmless on the way home', () => {
    const { field, gull, map } = openAir()
    const onTop = { x: gull.x + 2, y: gull.y + 4 - 14, w: 12, h: 14 }
    const events = stepEnemies(field, onTop, 3, map, [], null, [], [], true)
    expect([events.stomped.length, events.hit, gull.dead]).toEqual([0, true, false])
    gull.y += 40
    const flying = { x: gull.x + 2, y: gull.y - 4, w: 12, h: 14 }
    expect(stepEnemies(field, flying, 0, map, [], null, [], [], true).hit).toBe(false)
  })

  it('is harmless while it hovers in a level without the rule, and hurts in one with it, through the whole step', () => {
    const rows = [...Array.from({ length: 7 }, (_, i) => (i === 5 ? '....k.....' : '..........')), 'S........F', '##########']
    const meet = (rules: { readonly gullGuards?: boolean }) => {
      const sim = createSim(parseLevel(rows), undefined, rules)
      const gull = sim.enemies.enemies[0]!
      sim.player.x = gull.x + 2
      sim.player.y = gull.y + 6
      stepSim(sim, IDLE)
      return { deaths: sim.deaths, fall: sim.player.vy, touching: overlaps({ x: sim.player.x, y: sim.player.y, w: 12, h: 14 }, gull) }
    }
    const plain = meet({})
    expect([plain.deaths, plain.touching]).toEqual([0, true])
    expect(plain.fall).toBeLessThan(1)
    expect(meet({ gullGuards: true }).deaths).toBe(1)
  })

  it('ends its dive on the ground, drops the lock and flies home without diving again', () => {
    const { field, gull, map } = openAir()
    const home = [gull.x, gull.y]
    gull.dive = HOOK_GULL_DIVE_F
    gull.lock = HOOK_GULL_LOCK_F
    gull.dx = 0
    gull.dy = 2.5
    const pip = { x: 8, y: 114, w: 12, h: 14 }
    // A moving Echo stays in range all the way: bait that must not start a second dive in mid-flight.
    const bait = [{ x: 90, y: 100, w: 32, h: 4, vx: 1 }]
    let f = 0
    for (; f < HOOK_GULL_DIVE_F && (gull.dive ?? 0) > 0; f++) stepEnemies(field, pip, 0, map, bait)
    expect(f).toBeLessThan(HOOK_GULL_DIVE_F)
    expect(gull.y).toBeGreaterThan(home[1])
    expect(gull.lock).toBe(0)
    const back = Math.ceil((gull.y - home[1]) / HOOK_GULL_RETURN_SPEED)
    for (let i = 0; i < back; i++) {
      stepEnemies(field, pip, 0, map, bait)
      expect(gull.lock).toBe(0)
      expect(gull.dive).toBe(0)
    }
    expect(gull.x).toBeCloseTo(home[0], 1)
    expect(gull.y).toBeCloseTo(home[1], 1)
  })

  it('starts its warning again when another Echo becomes the nearest', () => {
    const { field, gull, map } = openAir()
    const pip = { x: 8, y: 114, w: 12, h: 14 }
    const first = { x: 100, y: 90, w: 32, h: 4, vx: 0.5 }
    const step = (echoes: { x: number; vx: number; y: number; w: number; h: number }[]): void => {
      for (const e of echoes) e.x += e.vx
      stepEnemies(field, pip, 0, map, echoes)
    }
    for (let i = 0; i < HOOK_GULL_LOCK_F - 1; i++) step([first])
    expect(gull.lock).toBe(HOOK_GULL_LOCK_F - 1)
    const second = { x: 60, y: 70, w: 32, h: 4, vx: 0.5 }
    step([first, second])
    expect(gull.lock).toBe(1)
    // The full warning for the second one, and only then the dive.
    for (let i = 1; i < HOOK_GULL_LOCK_F; i++) step([first, second])
    expect(gull.lock).toBe(HOOK_GULL_LOCK_F)
    expect(gull.dive).toBe(0)
    step([first, second])
    expect(gull.dive).toBe(HOOK_GULL_DIVE_F)
  })

  it('keeps its warning running on the fastest Echo', () => {
    const { field, gull, map } = openAir()
    const pip = { x: 8, y: 114, w: 12, h: 14 }
    const echo = { x: 10, y: 90, w: 32, h: 4, vx: 3 }
    for (let i = 0; i < HOOK_GULL_LOCK_F; i++) {
      echo.x += echo.vx
      stepEnemies(field, pip, 0, map, [echo])
    }
    expect(gull.lock).toBe(HOOK_GULL_LOCK_F)
  })

  // The Echo moves first, then the gull, as in the sim's step.
  it.each([
    [1.25, 40, 110],
    [1.25, -40, 110],
    [-1.25, 40, 110],
    [-1.25, -40, 110],
    [2.25, 0, 100],
    [2.25, -90, 90],
    [-2.25, 0, 100],
    [-2.25, 90, 90],
    [2.25, 0, 70],
    [-2.25, 0, 70],
    [1.25, -100, 50],
    [-1.25, 100, 50],
  ])('touches the Echo in its dive: speed %f, from %i,%i off the gull', (vx, dx, dy) => {
    const map = parseLevel([...Array.from({ length: 30 }, () => '.'.repeat(60)), `S${'.'.repeat(58)}F`, '#'.repeat(60)])
    const field = createEnemyField()
    const gull = createEnemy('hook-gull', 480, 64)
    field.enemies.push(gull)
    const pip = { x: 8, y: 466, w: 12, h: 14 }
    // Placed so that it stands `dx`, `dy` off the gull when the warning ends.
    const echo = { x: 488 + dx - 16 - vx * HOOK_GULL_LOCK_F, y: 72 + dy - 2, w: 32, h: 4, vx }
    let touched = false
    for (let f = 0; f < HOOK_GULL_LOCK_F + HOOK_GULL_DIVE_F && !touched; f++) {
      echo.x += echo.vx
      stepEnemies(field, pip, 0, map, [echo])
      touched = (gull.dive ?? 0) > 0 && overlaps(gull, echo)
    }
    expect(touched).toBe(true)
  })

  it('has a way out for an Echo it can never catch', () => {
    expect(hookGullMeetF(100, 0, 3)).toBeCloseTo(40)
    expect(hookGullMeetF(-100, 0, 2.5)).toBeCloseTo(20)
    expect(hookGullMeetF(100, 0, 1.25)).toBeCloseTo(80)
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
