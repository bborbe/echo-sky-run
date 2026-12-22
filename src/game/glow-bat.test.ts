import { describe, expect, it } from 'vitest'
import { PLAYER_H, PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { placeEcho } from '../echo/echo.ts'
import { NO_INPUT } from '../physics/player.ts'
import {
  createEnemy,
  createEnemyField,
  GLOW_BAT_ANNOUNCE_F,
  GLOW_BAT_DIVE_SPEED,
  GLOW_BAT_H,
  GLOW_BAT_RANGE,
  GLOW_BAT_RECOVER_F,
  GLOW_BAT_RETURN_SPEED,
  GLOW_BAT_W,
  glowBatTarget,
  stepEnemies,
  WINDUP_F,
  type EnemyField,
} from './enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

/** Open sky: 20 x 12 tiles, no terrain at all, so a dive has nothing to stop on. */
const OPEN = parseLevel(Array.from({ length: 12 }, () => '.'.repeat(20)))

/** A player far off the field, so no enemy ever sees him. */
const FAR = { x: -1000, y: -1000, w: PLAYER_W, h: PLAYER_H }

/** A player box whose feet are `dy` below the top of a box that starts at `top`. */
function playerAbove(x: number, top: number, dy = 0) {
  const feet = top + dy
  return { x, y: feet - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
}

function fieldWith(...enemies: ReturnType<typeof createEnemy>[]): EnemyField {
  const field = createEnemyField()
  field.enemies.push(...enemies)
  return field
}

/** One Echo box in mid-air, 32 x 4 like the real Echo platform. */
function echoBox(x: number, y: number) {
  return { x, y, w: 32, h: 4 }
}

describe('Glow-Bat hovering', () => {
  it('is 16x16, hangs in place and ignores Pip without an Echo', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    expect([bat.w, bat.h]).toEqual([GLOW_BAT_W, GLOW_BAT_H])
    expect(bat.vx).toBe(0)

    const field = fieldWith(bat)
    // Pip stands right below the bat, inside its wind-up range, for five seconds.
    const under = { x: 100, y: 70, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < 300; i++) {
      const events = stepEnemies(field, under, 0, OPEN, [])
      expect(events.hit).toBe(false)
      expect(events.stomped).toHaveLength(0)
    }
    expect(bat.batState).toBe('hover')
    expect([bat.x, bat.y]).toEqual([100, 40])
  })

  it('still hurts on touch like every other enemy, after the wind-up', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const inContact = { x: 100, y: 40, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < WINDUP_F - 1; i++) expect(stepEnemies(field, inContact, 0, OPEN, []).hit).toBe(false)
    expect(stepEnemies(field, inContact, 0, OPEN, []).hit).toBe(true)
  })

  it('locks only an Echo inside its range, never Pip', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    // The bat's centre is (108, 48). This Echo's centre is 148 px away, beyond the 96 px range.
    const far = echoBox(240, 40)
    expect(glowBatTarget(bat, [far])).toBeNull()
    const field = fieldWith(bat)
    stepEnemies(field, { x: 104, y: 40, w: PLAYER_W, h: PLAYER_H }, 0, OPEN, [far])
    expect(bat.batState).toBe('hover')
    expect(bat.batEcho).toBeNull()
  })

  it('locks the nearest Echo in range', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const near = echoBox(120, 40)
    const further = echoBox(60, 90)
    const field = fieldWith(bat)
    stepEnemies(field, FAR, 0, OPEN, [further, near])
    expect(bat.batEcho).toBe(near)
    expect(bat.batState).toBe('announce')
  })

  it('is defeated by a stomp, like the Gust-Wing', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const events = stepEnemies(field, playerAbove(100, 40, 2), 1, OPEN, [])
    expect(events.stomped).toHaveLength(1)
    expect(field.enemies).toHaveLength(0)
  })
})

describe('Glow-Bat dive cycle', () => {
  it('locks, announces for the full time, dives at the locked spot, pauses, then returns', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const echo = echoBox(140, 100)
    // The Echo's top centre is (156, 100); with open sky below, the bat dives to rest its body on
    // that spot: its own centre ends at (156, 100 - 8) = (156, 92).
    const targetX = 156
    const targetY = 100 - GLOW_BAT_H / 2

    // Frame 1: the Echo appears in range and the bat locks it.
    stepEnemies(field, FAR, 0, OPEN, [echo])
    expect(bat.batState).toBe('announce')
    expect(bat.batTimer).toBe(0)
    expect([bat.batTargetX, bat.batTargetY]).toEqual([targetX, targetY])
    expect([bat.x, bat.y]).toEqual([100, 40])

    // The spot is fixed when the announcement starts: moving the Echo now changes nothing.
    echo.x = 220
    echo.y = 40

    // Announce: the bat holds its place for the full GLOW_BAT_ANNOUNCE_F frames (this one included).
    let announceFrames = 1
    while (bat.batState === 'announce') {
      stepEnemies(field, FAR, 0, OPEN, [echo])
      if (bat.batState === 'announce') {
        announceFrames += 1
        expect([bat.x, bat.y]).toEqual([100, 40])
      }
    }
    expect(announceFrames).toBe(GLOW_BAT_ANNOUNCE_F)

    // Dive: straight at the locked spot, DIVE_SPEED per frame, ending centred on it.
    expect(bat.batState).toBe('dive')
    const startDist = Math.hypot(targetX - (bat.x + bat.w / 2), targetY - (bat.y + bat.h / 2))
    let diveFrames = 0
    while (bat.batState === 'dive') {
      stepEnemies(field, FAR, 0, OPEN, [echo])
      diveFrames += 1
    }
    expect(diveFrames).toBe(Math.ceil(startDist / GLOW_BAT_DIVE_SPEED))
    expect(bat.batState).toBe('recover')
    expect(bat.x + bat.w / 2).toBeCloseTo(targetX, 6)
    expect(bat.y + bat.h / 2).toBeCloseTo(targetY, 6)

    // Recover: a clear pause at the spot for the full GLOW_BAT_RECOVER_F frames.
    let recoverFrames = 1
    while (bat.batState === 'recover') {
      stepEnemies(field, FAR, 0, OPEN, [echo])
      if (bat.batState === 'recover') {
        recoverFrames += 1
        expect(bat.x + bat.w / 2).toBeCloseTo(targetX, 6)
        expect(bat.y + bat.h / 2).toBeCloseTo(targetY, 6)
      }
    }
    expect(recoverFrames).toBe(GLOW_BAT_RECOVER_F)

    // Return: home at RETURN_SPEED, then hover again at its place.
    expect(bat.batState).toBe('return')
    const homeDist = Math.hypot(targetX - (100 + bat.w / 2), targetY - (40 + bat.h / 2))
    let returnFrames = 0
    while (bat.batState === 'return') {
      stepEnemies(field, FAR, 0, OPEN, [echo])
      returnFrames += 1
    }
    expect(returnFrames).toBe(Math.ceil(homeDist / GLOW_BAT_RETURN_SPEED))
    expect(bat.batState).toBe('hover')
    expect([bat.x, bat.y]).toEqual([100, 40])

    // One Echo draws one dive: the same Echo, still alive, does not re-lock it.
    for (let i = 0; i < 120; i++) stepEnemies(field, FAR, 0, OPEN, [echo])
    expect(bat.batState).toBe('hover')

    // A fresh Echo is a fresh target.
    const fresh = echoBox(120, 60)
    stepEnemies(field, FAR, 0, OPEN, [echo, fresh])
    expect(bat.batState).toBe('announce')
    expect(bat.batEcho).toBe(fresh)
  })

  it('dives at the spot even when the Echo is gone before the dive starts', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    stepEnemies(field, FAR, 0, OPEN, [echoBox(140, 100)])
    const target = [bat.batTargetX, bat.batTargetY]

    // The Echo is consumed (a warp) or expires while the bat is still announcing.
    for (let i = 0; i < GLOW_BAT_ANNOUNCE_F + 40; i++) stepEnemies(field, FAR, 0, OPEN, [])
    expect(bat.batState).toBe('recover')
    expect([bat.batTargetX, bat.batTargetY]).toEqual(target)
    expect(bat.x + bat.w / 2).toBeCloseTo(target[0], 6)
    expect(bat.y + bat.h / 2).toBeCloseTo(target[1], 6)
  })

  it('does not destroy or move the Echo it locks', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const echo = echoBox(140, 100)
    const echoes = [echo]
    for (let i = 0; i < 300; i++) stepEnemies(field, FAR, 0, OPEN, echoes)
    expect(echoes).toHaveLength(1)
    expect(echoes[0]).toBe(echo)
    expect([echo.x, echo.y]).toEqual([140, 100])
  })

  it('lands on the surface beneath the Echo spot, so it comes down where a warping Pip lands', () => {
    // A floor at row 9 (y = 144) with the Echo placed 68 px above it: the bat dives down the Echo's
    // column to the floor, its body resting on y = 144 at the Echo's centre column.
    const FLOORED = parseLevel([
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '####################',
    ])
    const bat = createEnemy('glow-bat', 100, 20)
    const field = fieldWith(bat)
    stepEnemies(field, FAR, 0, FLOORED, [echoBox(140, 76)])
    expect([bat.batTargetX, bat.batTargetY]).toEqual([156, 144 - GLOW_BAT_H / 2])
    for (let i = 0; i < GLOW_BAT_ANNOUNCE_F + 80; i++) stepEnemies(field, FAR, 0, FLOORED, [echoBox(140, 76)])
    expect(bat.batState).toBe('recover')
    expect(bat.y + bat.h).toBeCloseTo(144, 6)
    expect(bat.x + bat.w / 2).toBeCloseTo(156, 6)
  })

  it('is deterministic: the same Echo and the same steps give the same trace twice', () => {
    const trace = () => {
      const bat = createEnemy('glow-bat', 100, 40)
      const field = fieldWith(bat)
      const out: string[] = []
      for (let i = 0; i < 260; i++) {
        stepEnemies(field, FAR, 0, OPEN, i >= 5 && i < 5 + 240 ? [echoBox(140, 100)] : [])
        out.push(`${bat.batState}:${bat.x.toFixed(4)}:${bat.y.toFixed(4)}`)
      }
      return out
    }
    expect(trace()).toEqual(trace())
    expect(GLOW_BAT_RANGE).toBeGreaterThan(0)
  })
})

describe('Glow-Bat and the warp', () => {
  const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

  /** Open sky over a floor at row 9 (y = 144), spawn at the left, goal far right. */
  const MAP = parseLevel([
    '........................',
    '........................',
    '........................',
    '........................',
    '...........G............',
    '........................',
    '........................',
    '........................',
    '.S....................F.',
    '########################',
  ])

  /** An Echo in mid-air through the real placement path, at a box whose top is (x, y). */
  function seedEcho(sim: SimState, x: number, y: number): void {
    expect(placeEcho(sim.field, { x, y, w: PLAYER_W, h: PLAYER_H }, sim.map)).toBe(true)
  }

  function settle(sim: SimState): void {
    for (let i = 0; i < 30; i++) stepSim(sim, IDLE)
  }

  /** Hold the Echo key for `frames` steps, one held-frame per step. */
  function holdEchoKey(sim: SimState, frames: number): void {
    for (let i = 1; i <= frames; i++) stepSim(sim, { ...IDLE, echoHeldF: i })
  }

  function batOf(sim: SimState) {
    const bat = sim.enemies.enemies.find((e) => e.kind === 'glow-bat')
    if (bat === undefined) throw new Error('no glow-bat in the sim')
    return bat
  }

  it('warping back into the dive hurts', () => {
    const sim = createSim(MAP, undefined, { warp: true })
    settle(sim)
    // A mid-air Echo at box (150, 76): the bat locks it, announces, then dives down its column to the
    // floor at x = 166.
    seedEcho(sim, 150, 76)
    const echo = sim.field.echoes[0]
    const arrivalX = echo.x + (32 - PLAYER_W) / 2

    // Warp straight back while the bat is still announcing and diving.
    holdEchoKey(sim, 12)
    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.player.x).toBe(arrivalX)

    // Pip lands on the floor under the Echo spot, and the bat's dive arrives on top of him.
    let diedAt = -1
    for (let i = 0; i < 120 && diedAt < 0; i++) {
      stepSim(sim, IDLE)
      if (sim.deaths > 0) diedAt = i + 1
    }
    expect(diedAt).toBeGreaterThan(0)
    // The death is a respawn, not a dead end: Pip is back at the start.
    expect(sim.player.x).toBe(sim.respawn.x)
    expect(sim.deaths).toBe(1)
  })

  it('warping after the bat has finished its dive and returned does not hurt', () => {
    const sim = createSim(MAP, undefined, { warp: true })
    settle(sim)
    seedEcho(sim, 150, 76)
    const echo = sim.field.echoes[0]
    const arrivalX = echo.x + (32 - PLAYER_W) / 2

    // Let the bat run its whole cycle: announce, dive, pause, return.
    const bat = batOf(sim)
    let frames = 0
    // At least one step locks the Echo; then step until the bat has dived, paused and come home.
    while ((frames === 0 || bat.batState !== 'hover') && frames < 220) {
      stepSim(sim, IDLE)
      frames += 1
    }
    expect(bat.batState).toBe('hover')
    expect(frames).toBeGreaterThan(GLOW_BAT_ANNOUNCE_F + GLOW_BAT_RECOVER_F)
    expect([bat.x, bat.y]).toEqual([bat.baseX, bat.baseY])

    // The Echo is still alive with room for the 12-frame hold.
    expect(sim.field.echoes).toHaveLength(1)
    holdEchoKey(sim, 12)
    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.player.x).toBe(arrivalX)

    // Pip lands where the bat sat and nothing hurts him; the bat stays home.
    for (let i = 0; i < 90; i++) stepSim(sim, IDLE)
    expect(sim.deaths).toBe(0)
    expect(sim.player.grounded).toBe(true)
    expect(bat.batState).toBe('hover')
  })

  it('without an Echo in range the bat never dives, however close Pip stands', () => {
    const sim = createSim(MAP, undefined, { warp: true })
    settle(sim)
    // Walk Pip right under the bat and stand there.
    for (let i = 0; i < 100; i++) stepSim(sim, { ...IDLE, right: true })
    for (let i = 0; i < 120; i++) stepSim(sim, IDLE)
    const bat = batOf(sim)
    expect(bat.batState).toBe('hover')
    expect([bat.x, bat.y]).toEqual([bat.baseX, bat.baseY])
    expect(sim.deaths).toBe(0)
  })
})
