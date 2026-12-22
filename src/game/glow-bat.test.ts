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
  stomps,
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
    // The bat's centre is (108, 48); the Echo box (240, 40) has centre (256, 42), about 148 px away —
    // beyond the 96 px range.
    const far = echoBox(240, 40)
    expect(glowBatTarget(bat, [far])).toBeNull()
    const field = fieldWith(bat)
    stepEnemies(field, { x: 104, y: 40, w: PLAYER_W, h: PLAYER_H }, 0, OPEN, [far])
    expect(bat.batState).toBe('hover')
    expect(bat.batEchoes).toEqual([])
  })

  it('locks the nearest Echo in range', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const near = echoBox(120, 40)
    const further = echoBox(60, 90)
    const field = fieldWith(bat)
    stepEnemies(field, FAR, 0, OPEN, [further, near])
    expect(bat.batEchoes).toEqual([near])
    expect(bat.batState).toBe('announce')
  })

  it('is defeated by a stomp while it hangs, like the Gust-Wing', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const events = stepEnemies(field, playerAbove(100, 40, 2), 1, OPEN, [])
    expect(events.stomped).toHaveLength(1)
    expect(field.enemies).toHaveLength(0)
  })
})

describe('Glow-Bat stomp rules', () => {
  it('cannot be stomped while it announces or dives, and any touch hurts', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const echo = echoBox(140, 100)
    stepEnemies(field, FAR, 0, OPEN, [echo])
    expect(bat.batState).toBe('announce')

    // A landing on its head during the announce hurts Pip and leaves the bat alive.
    expect(stomps(playerAbove(100, 40, 2), 1, bat)).toBe(false)
    const onTop = stepEnemies(field, playerAbove(100, 40, 2), 1, OPEN, [echo])
    expect(onTop.stomped).toHaveLength(0)
    expect(onTop.hit).toBe(true)
    expect(field.enemies).toHaveLength(1)

    // Same during the dive.
    while (bat.batState === 'announce') stepEnemies(field, FAR, 0, OPEN, [echo])
    expect(bat.batState).toBe('dive')
    expect(stomps(playerAbove(bat.x, bat.y, 2), 1, bat)).toBe(false)
    // A box overlapping the diving bat's body (it moves ~3 px this frame, so sit inside its box).
    const inside = { x: bat.x + 2, y: bat.y + 2, w: PLAYER_W, h: PLAYER_H }
    const diveHit = stepEnemies(field, inside, 1, OPEN, [echo])
    expect(diveHit.stomped).toHaveLength(0)
    expect(diveHit.hit).toBe(true)
    expect(field.enemies).toHaveLength(1)

    // From the side too, and at once: no wind-up wait while it announces or dives.
    const side = { x: bat.x - 6, y: bat.y + 2, w: PLAYER_W, h: PLAYER_H }
    expect(stepEnemies(field, side, 0, OPEN, [echo]).hit).toBe(true)
    expect(field.enemies).toHaveLength(1)
  })

  it('is stompable again during the pause at the spot', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const echo = echoBox(140, 100)
    let frames = 0
    while ((frames === 0 || bat.batState !== 'recover') && frames < 200) {
      stepEnemies(field, FAR, 0, OPEN, [echo])
      frames += 1
    }
    expect(bat.batState).toBe('recover')
    const events = stepEnemies(field, playerAbove(bat.x, bat.y, 2), 1, OPEN, [echo])
    expect(events.stomped).toHaveLength(1)
    expect(events.hit).toBe(false)
    expect(field.enemies).toHaveLength(0)
  })
})

describe('Glow-Bat wind-up across phases', () => {
  it('a wind-up built while it hovers does not carry into the pause', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const echo = echoBox(140, 100)
    // Pip stands inside the wind-up range below the hovering bat, not touching it, for 17 frames.
    const near = { x: 120, y: 110, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < WINDUP_F - 1; i++) expect(stepEnemies(field, near, 0, OPEN, []).hit).toBe(false)
    expect(bat.windup).toBe(WINDUP_F - 1)

    // An Echo appears in range: the bat announces. The old wind-up is cleared at once and stays
    // clear through the announce and the dive, with Pip still in range the whole time.
    stepEnemies(field, near, 0, OPEN, [echo])
    expect(bat.batState).toBe('announce')
    expect(bat.windup).toBe(0)
    let frames = 0
    while ((frames === 0 || bat.batState !== 'recover') && frames < 200) {
      stepEnemies(field, near, 0, OPEN, [echo])
      if (bat.batState === 'announce' || bat.batState === 'dive') expect(bat.windup).toBe(0)
      frames += 1
    }
    expect(bat.batState).toBe('recover')

    // A side touch in the pause starts a fresh wind-up: the pause opens with at most the one frame
    // it has been in the pause, and the contact takes the rest of the WINDUP_F frames to hurt.
    const startWindup = bat.windup
    expect(startWindup).toBeLessThanOrEqual(1)
    const side = { x: bat.x - 6, y: bat.y + 2, w: PLAYER_W, h: PLAYER_H }
    let steps = 0
    while (steps < 40 && !stepEnemies(field, side, 0, OPEN, [echo]).hit) steps += 1
    expect(startWindup + steps + 1).toBe(WINDUP_F)
  })

  it('a wind-up does not survive Pip leaving the range and coming back during the announce', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const echo = echoBox(140, 100)
    const near = { x: 120, y: 110, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < WINDUP_F - 1; i++) stepEnemies(field, near, 0, OPEN, [])
    expect(bat.windup).toBe(WINDUP_F - 1)
    stepEnemies(field, near, 0, OPEN, [echo])
    expect(bat.batState).toBe('announce')
    // Pip leaves the range for a few frames and comes back while the bat is still announcing.
    for (let i = 0; i < 5; i++) stepEnemies(field, FAR, 0, OPEN, [echo])
    for (let i = 0; i < 5; i++) stepEnemies(field, near, 0, OPEN, [echo])
    expect(bat.batState).toBe('announce')
    expect(bat.windup).toBe(0)
    let frames = 0
    while ((frames === 0 || bat.batState !== 'recover') && frames < 200) {
      stepEnemies(field, near, 0, OPEN, [echo])
      frames += 1
    }
    expect(bat.batState).toBe('recover')
    const startWindup = bat.windup
    expect(startWindup).toBeLessThanOrEqual(1)
    const side = { x: bat.x - 6, y: bat.y + 2, w: PLAYER_W, h: PLAYER_H }
    let steps = 0
    while (steps < 40 && !stepEnemies(field, side, 0, OPEN, [echo]).hit) steps += 1
    expect(startWindup + steps + 1).toBe(WINDUP_F)
  })

  it('a wind-up built before the bat flies through a wall does not carry to the far side', () => {
    const WALLED = parseLevel([
      '....................',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '####################',
    ])
    // Home at (100, 40), left of the wall at col 9 (x 144..160). The bat starts on the right of it.
    const bat = createEnemy('glow-bat', 100, 40)
    bat.x = 200
    bat.batState = 'return'
    const field = fieldWith(bat)
    // Pip builds a wind-up on the right of the wall while the bat is still there (it reaches the
    // wall after 20 frames, so all 17 frames are in the open).
    const right = { x: 220, y: 40, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < WINDUP_F - 1; i++) expect(stepEnemies(field, right, 0, WALLED, []).hit).toBe(false)
    expect(bat.windup).toBe(WINDUP_F - 1)
    // The bat flies home through the wall; Pip waits on its far side, where it comes out.
    const left = { x: 116, y: 40, w: PLAYER_W, h: PLAYER_H }
    for (let i = 0; i < 80; i++) {
      expect(stepEnemies(field, left, 0, WALLED, []).hit, `return frame ${i}`).toBe(false)
      if ((bat.batState as string) === 'hover') break
    }
    expect(bat.batState).toBe('hover')
    expect([bat.x, bat.y]).toEqual([100, 40])
  })
})

describe('Glow-Bat Echo locks', () => {
  it('gives each of two live Echoes exactly one dive, never alternating', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const a = echoBox(130, 60)
    const b = echoBox(100, 120)
    const echoes = [a, b]

    // Frame 1: the nearer Echo, a, is locked.
    stepEnemies(field, FAR, 0, OPEN, echoes)
    expect(bat.batEchoes).toEqual([a])
    expect(bat.batState).toBe('announce')
    let frames = 0
    while ((frames === 0 || bat.batState !== 'hover') && frames < 300) {
      stepEnemies(field, FAR, 0, OPEN, echoes)
      frames += 1
    }
    expect(bat.batState).toBe('hover')

    // Back home with a still alive: the bat locks b, the other Echo, not a again.
    stepEnemies(field, FAR, 0, OPEN, echoes)
    expect(bat.batState).toBe('announce')
    expect(bat.batEchoes).toEqual([a, b])
    frames = 0
    while ((frames === 0 || bat.batState !== 'hover') && frames < 300) {
      stepEnemies(field, FAR, 0, OPEN, echoes)
      frames += 1
    }
    expect(bat.batState).toBe('hover')

    // Both Echoes have had their one dive: the bat hovers and never re-locks either.
    for (let i = 0; i < 200; i++) stepEnemies(field, FAR, 0, OPEN, echoes)
    expect(bat.batState).toBe('hover')
    expect(bat.batEchoes).toEqual([a, b])

    // A third Echo is a new target, once.
    const c = echoBox(120, 40)
    stepEnemies(field, FAR, 0, OPEN, [a, b, c])
    expect(bat.batState).toBe('announce')
    expect(bat.batEchoes).toContain(c)
  })

  it('forgets an Echo once it is gone, so a new Echo in the same place is locked again', () => {
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const first = echoBox(130, 60)
    stepEnemies(field, FAR, 0, OPEN, [first])
    let frames = 0
    while ((frames === 0 || bat.batState !== 'hover') && frames < 300) {
      stepEnemies(field, FAR, 0, OPEN, [first])
      frames += 1
    }
    // The Echo expires; the bat clears its memory of it.
    stepEnemies(field, FAR, 0, OPEN, [])
    expect(bat.batEchoes).toEqual([])
    expect(bat.batState).toBe('hover')
    // A fresh Echo (a new box) is locked.
    const second = echoBox(130, 60)
    stepEnemies(field, FAR, 0, OPEN, [second])
    expect(bat.batState).toBe('announce')
    expect(bat.batEchoes).toEqual([second])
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

    // One Echo draws one dive: the same Echo, back in range and still alive, does not re-lock it —
    // a full announce, dive, pause and return would have re-locked it long before 200 frames.
    echo.x = 140
    echo.y = 100
    for (let i = 0; i < 200; i++) {
      stepEnemies(field, FAR, 0, OPEN, [echo])
      expect(bat.batState, `relock frame ${i}`).toBe('hover')
    }
    expect(bat.batEchoes).toContain(echo)

    // A fresh Echo is a fresh target.
    const fresh = echoBox(120, 60)
    stepEnemies(field, FAR, 0, OPEN, [echo, fresh])
    expect(bat.batState).toBe('announce')
    expect(bat.batEchoes).toContain(fresh)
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

  it('terrain stops the dive short: it recovers where it hit, then flies home', () => {
    // A block between the bat and the Echo's spot: the dive hits its top and stops there, short of
    // the locked spot, and the bat recovers at the stopped position instead of passing through.
    const BLOCKED = parseLevel([
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '.......##...........',
      '.......##...........',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
    ])
    const bat = createEnemy('glow-bat', 100, 40)
    const field = fieldWith(bat)
    const echo = echoBox(140, 100)
    stepEnemies(field, FAR, 0, BLOCKED, [echo])
    expect(bat.batState).toBe('announce')
    expect([bat.batTargetX, bat.batTargetY]).toEqual([156, 92])
    while (bat.batState === 'announce') stepEnemies(field, FAR, 0, BLOCKED, [echo])
    let diveFrames = 0
    while (bat.batState === 'dive' && diveFrames < 200) {
      stepEnemies(field, FAR, 0, BLOCKED, [echo])
      diveFrames += 1
    }
    expect(bat.batState).toBe('recover')
    // Stopped on the block's top (y = 80), short of the locked spot (156, 92) on both axes.
    expect(bat.y + bat.h).toBe(80)
    expect(bat.x + bat.w / 2).toBeLessThan(156)
    expect(bat.y + bat.h / 2).toBeLessThan(92)
    expect(diveFrames).toBeLessThan(Math.ceil(Math.hypot(48, 44) / GLOW_BAT_DIVE_SPEED))
    // It holds the stopped position through the pause, then flies home from there.
    for (let i = 0; i < GLOW_BAT_RECOVER_F - 1; i++) stepEnemies(field, FAR, 0, BLOCKED, [echo])
    expect(bat.batState).toBe('recover')
    expect(bat.y + bat.h).toBe(80)
    for (let i = 0; i < 120 && bat.batState !== 'hover'; i++) stepEnemies(field, FAR, 0, BLOCKED, [echo])
    expect(bat.batState).toBe('hover')
    expect([bat.x, bat.y]).toEqual([100, 40])
  })

  it('flies home through terrain between its spot and its place, and is ready again', () => {
    // A wall between a returning bat and its home. The return flies through terrain, so the bat
    // always gets back to its place and hovers again — it is never left stuck in `return`. A dive on
    // a static map stops at the first wall it meets, so its way home is the dive's own line reversed
    // and clear; a blocked way home cannot arise from the cycle, so the pure step is driven from a
    // returning bat on the far side of the wall.
    const WALLED = parseLevel([
      '....................',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '####################',
    ])
    const bat = createEnemy('glow-bat', 100, 40) // home at (100, 40), left of the wall at col 9
    bat.x = 180
    bat.batState = 'return'
    const field = fieldWith(bat)
    for (let i = 0; i < 120 && (bat.batState as string) !== 'hover'; i++) stepEnemies(field, FAR, 0, WALLED, [])
    expect(bat.batState).toBe('hover')
    expect([bat.x, bat.y]).toEqual([100, 40])

    // Back at its place it is ready again: an Echo in range draws a fresh announce and dive.
    stepEnemies(field, FAR, 0, WALLED, [echoBox(120, 40)])
    expect(bat.batState).toBe('announce')
  })

  it('inside a wall on its way home it can neither hurt Pip nor be stomped', () => {
    // A wall at col 9 (x 144..160, rows 1..10). The returning bat is half inside it and half out,
    // where a Pip standing against the wall's right face touches it — from the side and from above.
    // As above, the pure step is driven from a returning bat, since the dive cannot leave one there.
    const WALLED = parseLevel([
      '....................',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '.........#..........',
      '####################',
    ])
    const bat = createEnemy('glow-bat', 100, 40) // home at (100, 40), left of the wall
    bat.x = 152 // box 152..168: 8 px inside the wall (144..160), 8 px out
    bat.y = 40
    bat.batState = 'return'
    const field = fieldWith(bat)

    // A landing on its exposed top: no stomp, no hit, the bat lives.
    const onTop = stepEnemies(field, playerAbove(160, 40, 2), 1, WALLED, [])
    expect(onTop.stomped).toHaveLength(0)
    expect(onTop.hit).toBe(false)
    expect(field.enemies).toHaveLength(1)

    // A side touch against the wall face: no hit either.
    const side = { x: 160, y: 46, w: PLAYER_W, h: PLAYER_H }
    const sideHit = stepEnemies(field, side, 0, WALLED, [])
    expect(sideHit.hit).toBe(false)
    expect(field.enemies).toHaveLength(1)

    // Once clear of the wall it is a normal flyer again: a landing on its top stomps it.
    let guard = 0
    while (bat.x + bat.w > 144 && guard < 60) {
      stepEnemies(field, FAR, 0, WALLED, [])
      guard += 1
    }
    expect(bat.x + bat.w).toBeLessThanOrEqual(144)
    expect(bat.batState).toBe('return')
    const clear = stepEnemies(field, playerAbove(bat.x, bat.y, 2), 1, WALLED, [])
    expect(clear.stomped).toHaveLength(1)
    expect(clear.hit).toBe(false)
    expect(field.enemies).toHaveLength(0)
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

  it('dives to the top of a one-way floor beneath the Echo, where a warping Pip lands', () => {
    const ONEWAY_MAP = parseLevel([
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '====================',
      '....................',
    ])
    const bat = createEnemy('glow-bat', 100, 20)
    const field = fieldWith(bat)
    // The Echo's top centre is (156, 60); the one-way floor's top is y = 144, so the bat's centre
    // must end at (156, 144 - 8) — resting on the one-way top, not hovering at the Echo.
    stepEnemies(field, FAR, 0, ONEWAY_MAP, [echoBox(140, 60)])
    expect([bat.batTargetX, bat.batTargetY]).toEqual([156, 144 - GLOW_BAT_H / 2])
    for (let i = 0; i < GLOW_BAT_ANNOUNCE_F + 80; i++) stepEnemies(field, FAR, 0, ONEWAY_MAP, [echoBox(140, 60)])
    expect(bat.batState).toBe('recover')
    expect(bat.y + bat.h).toBeCloseTo(144, 6)
    expect(bat.x + bat.w / 2).toBeCloseTo(156, 6)
  })

  it('does not treat a one-way floor whose top is above the Echo as the surface below it', () => {
    // One-way floor at row 9 (top y = 144). An Echo just below its top (y 145..159) has the one-way
    // floor above it, not beneath it: the bat must target the Echo's own height, not the floor's top.
    const ONEWAY_MAP = parseLevel([
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '====================',
      '....................',
    ])
    for (let echoTop = 145; echoTop <= 159; echoTop++) {
      const bat = createEnemy('glow-bat', 100, 76)
      const field = fieldWith(bat)
      stepEnemies(field, FAR, 0, ONEWAY_MAP, [echoBox(140, echoTop)])
      expect(bat.batTargetY, `echo top ${echoTop}`).toBe(echoTop - GLOW_BAT_H / 2)
      // Step the whole announce and dive: coming down from above, the dive is stopped on the
      // one-way floor's top (y = 144) or snaps onto the Echo's own top, one frame short of it; it
      // never passes through the one-way tile to the Echo below and never ends below the Echo's top.
      let frames = 0
      while ((frames === 0 || bat.batState !== 'recover') && frames < 200) {
        stepEnemies(field, FAR, 0, ONEWAY_MAP, [echoBox(140, echoTop)])
        frames += 1
      }
      expect(bat.batState, `echo top ${echoTop}`).toBe('recover')
      const bottom = bat.y + bat.h
      expect(bottom, `echo top ${echoTop}`).toBeGreaterThanOrEqual(144 - 1e-6)
      expect(bottom, `echo top ${echoTop}`).toBeLessThanOrEqual(echoTop + 1e-6)
    }
    // At the floor's top (y 144) the one-way floor is the surface below the Echo, as before.
    const atTop = createEnemy('glow-bat', 100, 76)
    stepEnemies(fieldWith(atTop), FAR, 0, ONEWAY_MAP, [echoBox(140, 144)])
    expect(atTop.batTargetY).toBe(144 - GLOW_BAT_H / 2)
    // And an Echo just below a one-way floor that is beside its column, with open sky beneath it:
    // the bat flies to the Echo's own height and stays there — it is not sent up to the floor's top.
    const SIDE = parseLevel([
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '...........=========',
      '....................',
    ])
    for (let echoTop = 145; echoTop <= 156; echoTop += 1) {
      const bat = createEnemy('glow-bat', 100, 76)
      const field = fieldWith(bat)
      stepEnemies(field, FAR, 0, SIDE, [echoBox(140, echoTop)])
      expect(bat.batTargetY, `side echo top ${echoTop}`).toBe(echoTop - GLOW_BAT_H / 2)
      for (let i = 0; i < GLOW_BAT_ANNOUNCE_F + 35; i++) stepEnemies(field, FAR, 0, SIDE, [echoBox(140, echoTop)])
      expect(bat.batState, `side echo top ${echoTop}`).toBe('recover')
      expect(bat.y, `side echo top ${echoTop}`).toBeCloseTo(echoTop - GLOW_BAT_H, 6)
    }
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

  /**
   * An Echo placed through the real placement path from a player box at (x, y): the Echo box lands at
   * the player's feet, (x - 10, y + PLAYER_H), 32 px wide.
   */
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
    // An Echo placed from a player box at (150, 76): its box lands at (140, 92), its column x = 156.
    // The bat locks it, announces, then dives down that column to the floor.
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

  it('Nimbus: a peck still defeats a Glow-Bat mid-announce, and a touch while riding throws Pip off', () => {
    // Pip spawns above Nimbus, lands on it and mounts for real, then rides right under the bat.
    const NIMBUS_MAP = parseLevel([
      '........................',
      '........................',
      '........................',
      '....S...................',
      '.........G..............',
      '........................',
      '........................',
      '........................',
      '....n..................F',
      '########################',
    ])
    // `releaseAt` is where Pip lets go of right on the floor (he slides a little past it); then he
    // jumps and taps C at feet <= 120 to leave the Echo that draws the bat's announce.
    const ride = (releaseAt: number, mode: 'peck' | 'touch') => {
      const sim = createSim(NIMBUS_MAP, undefined, { warp: true })
      let phase: 'mount' | 'walk' | 'jump' = 'mount'
      let jumped = false
      let placed = false
      let pecked = false
      let mountedAt = -1
      for (let f = 0; f < 300; f++) {
        const p = sim.player
        const feet = p.y + p.h
        const input = { ...IDLE }
        if (phase === 'mount') {
          if (sim.nimbus.mounted) {
            mountedAt = f
            phase = 'walk'
          }
        } else if (phase === 'walk') {
          input.right = p.x < releaseAt
          if (p.grounded && Math.abs(p.vx) < 0.05) phase = 'jump'
        } else {
          if (!jumped) {
            jumped = true
            input.jump = true
            input.jumpPressed = true
          }
          input.jump = true
          if (!placed && !p.grounded && p.vy < 0 && feet <= 120) {
            input.echoPressed = true
            input.echoHeldF = 1
            placed = true
          }
          if (mode === 'peck' && placed && !pecked && p.y <= 80) {
            input.sprint = true
            pecked = true
          }
        }
        stepSim(sim, input)
        if (mode === 'peck' && pecked && !sim.enemies.enemies.some((e) => e.kind === 'glow-bat')) {
          return { sim, mountedAt }
        }
        if (mode === 'touch' && placed && !sim.nimbus.mounted && sim.player.vy < 0) {
          return { sim, mountedAt }
        }
        if (sim.deaths > 0) throw new Error(`Pip died at frame ${f}`)
      }
      throw new Error(`${mode} scenario did not finish`)
    }

    // Peck: Pip stops just left of the bat, jumps beside it and pecks it while it announces.
    const peck = ride(90, 'peck')
    expect(peck.mountedAt).toBeGreaterThan(0)
    expect(peck.sim.deaths).toBe(0)
    expect(peck.sim.nimbus.mounted).toBe(true)
    expect(peck.sim.enemies.enemies.some((e) => e.kind === 'glow-bat')).toBe(false)

    // Touch: a mounted Pip that jumps into the announcing bat is thrown off, not hurt; the bat lives.
    const touch = ride(125, 'touch')
    expect(touch.mountedAt).toBeGreaterThan(0)
    expect(touch.sim.deaths).toBe(0)
    expect(touch.sim.power).toBe('small')
    expect(touch.sim.nimbus.mounted).toBe(false)
    expect(touch.sim.player.vy).toBeLessThan(0)
    expect(touch.sim.enemies.enemies.some((e) => e.kind === 'glow-bat')).toBe(true)
  })

  it('Super Pip: touching an announcing or diving Glow-Bat drops him to Small with invulnerability, not death', () => {
    // A checkpoint at or past the midpoint grants Super on its tile; a bat hangs over the floor to
    // its left. Pip takes Super, walks back under the bat, jumps and taps C to leave the Echo the
    // bat locks, and the dive catches him.
    const SUPER_MAP = parseLevel([
      '........................',
      '........................',
      '........................',
      '........................',
      '.........G..............',
      '........................',
      '........................',
      '........................',
      '.S...........C.........F',
      '########################',
    ])
    const sim = createSim(SUPER_MAP, undefined, { warp: true })
    let phase = 'to-c'
    let jumpFrames = 0
    let jumped = false
    let placed = false
    let wasSuper = false
    for (let f = 0; f < 500; f++) {
      if (sim.power === 'super') wasSuper = true
      if (wasSuper && sim.power !== 'super') break
      const p = sim.player
      const feet = p.y + p.h
      const input = { ...IDLE }
      if (jumpFrames > 0) {
        input.jump = true
        jumpFrames -= 1
      }
      if (phase === 'to-c') {
        input.right = p.x < 205
        if (sim.power === 'super') phase = 'to-bat'
      } else if (phase === 'to-bat') {
        input.left = p.x > 152
        if (p.grounded && p.x <= 152 && Math.abs(p.vx) < 0.05) phase = 'jump'
      } else if (phase === 'jump') {
        if (!jumped && p.grounded) {
          jumped = true
          input.jump = true
          input.jumpPressed = true
          jumpFrames = 20
        }
        if (!placed && !p.grounded && p.vy < 0 && feet <= 122) {
          input.echoPressed = true
          input.echoHeldF = 1
          placed = true
        }
      }
      stepSim(sim, input)
    }
    expect(sim.power).toBe('small')
    expect(sim.deaths).toBe(0)
    expect(sim.invuln).toBeGreaterThan(0)
    expect(sim.enemies.enemies.some((e) => e.kind === 'glow-bat')).toBe(true)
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
