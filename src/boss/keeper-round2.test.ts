import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import {
  keeperDomeCenterX,
  keeperDomeLit,
  keeperPipInCage,
  keeperShardsUp,
  keeperStrikeAnnounce,
  keeperStuckDomeCenterX,
  KEEPER_FLOOR_Y,
  KEEPER_RING_STAY_F,
  KEEPER_CAGE_RISE_F,
  KEEPER_HAMMER_UP_F,
  KEEPER_HAMMER_DOWN_F,
  KEEPER_WALL_W,
  KEEPER_CAGE_HALF,
  KEEPER_MUSHROOM_X,
  KEEPER_STUCK_F,
  KEEPER_RING_GHOST_FAR,
  keeperImpatient,
  keeperShutterLeft,
} from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import { KeeperPlayer, type KeeperKeys, type KeeperView } from './keeper-player.ts'

const STILL: KeeperKeys = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }

/** A fresh sim on the shipped rows of `test-keeper`, round 1 or started at round 2 (`?phase=2`). */
function makeSim(tier: 'small' | 'super' = 'small', x0 = 176, round2 = false): { sim: SimState; field: KeeperField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  const h = heightOf(tier)
  sim.player = createPlayer(x0, KEEPER_FLOOR_Y - h, h)
  sim.power = tier
  if (round2) field.setPhase?.(1)
  return { sim, field }
}

function viewOf(sim: SimState, field: KeeperField): KeeperView {
  const s = field.state
  const echoes = sim.field.echoes
  return {
    px: sim.player.x,
    py: sim.player.y,
    pw: PLAYER_W,
    ph: sim.player.h,
    vx: sim.player.vx,
    vy: sim.player.vy,
    grounded: sim.player.grounded,
    frames: sim.frames,
    echoes: echoes.length,
    echoX: echoes.length > 0 ? echoes[echoes.length - 1].x + 16 : -1,
    phase: s.phase,
    dir: s.dir,
    bodyX: s.bodyX,
    wallX: s.wallX,
    wallOn: s.wallOn,
    domeX: keeperDomeCenterX(s),
    domeLit: keeperDomeLit(s),
    shardsUp: keeperShardsUp(s),
    strikeAnnounce: keeperStrikeAnnounce(s),
    hits: s.hitsLanded,
    round: s.round,
    shutterLeft: keeperShutterLeft(s),
    ringX: s.ringX,
    ringOn: s.ringOn,
    ghostAge: s.ghostAge,
    ghostX: s.ghostX,
    cageCaught: s.cageCaught,
  }
}

class Driver {
  heldF = 0
  readonly sim: SimState
  readonly field: KeeperField
  constructor(sim: SimState, field: KeeperField) {
    this.sim = sim
    this.field = field
  }
  step(keys: KeeperKeys): void {
    this.heldF = keys.echoHeld ? this.heldF + 1 : 0
    stepSim(this.sim, {
      left: keys.left,
      right: keys.right,
      jump: keys.jump,
      jumpPressed: keys.jumpPressed,
      sprint: keys.sprint,
      echoPressed: keys.echoPressed,
      echoHeldF: this.heldF,
    })
  }
  play(player: KeeperPlayer): KeeperKeys {
    const keys = player.next(viewOf(this.sim, this.field))
    this.step(keys)
    return keys
  }
}

describe('starting at round 2: the ?phase=2 link of the test room', () => {
  it('setPhase(1) starts round 2 with both hits to land, no round 1 wall, and the mushroom already flattened', () => {
    const { sim, field } = makeSim('small', 176, true)
    expect(field.state.round).toBe(2)
    expect(field.state.phase).toBe('ring-follow')
    expect(field.state.ringOn).toBe(true)
    expect(field.state.hp).toBe(2)
    expect(field.state.hitsLanded).toBe(2)
    expect(field.state.wallOn).toBe(false)
    expect(field.state.mushroomFlat).toBe(true)
    expect(sim.goalReached).toBe(false)
    // And setPhase(0) is round 1 again.
    field.setPhase?.(0)
    expect(field.state.round).toBe(1)
    expect(field.state.phase).toBe('push-announce')
    expect(field.state.hp).toBe(2)
    expect(field.state.hitsLanded).toBe(0)
  })

  it('the scripted player clears round 2 from the ?phase=2 start: two hits start round 3, whose two hits end the fight', () => {
    const { sim, field } = makeSim('small', 254, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    let round3At = -1
    for (let i = 0; i < 3000 && !sim.goalReached; i++) {
      driver.play(player)
      if (round3At < 0 && field.state.round === 3) round3At = sim.frames
      // Before round 3's second hit the goal is sealed.
      if (field.state.round === 3 && field.state.hitsLanded < 6) expect(sim.goalReached).toBe(false)
    }
    expect(round3At).toBeGreaterThan(0)
    expect(sim.goalReached).toBe(true)
    expect(field.state.hitsLanded).toBe(6)
    expect(sim.deaths).toBe(0)
    expect(field.state.phase).toBe('done')
  })
})

describe('the interlude in the real sim', () => {
  it('after round 1’s second hit: ring, cage and hammer on the mushroom, nothing hurts, no hit possible, then round 2', () => {
    const { sim, field } = makeSim('small', 176)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    let interludeAt = -1
    let round2At = -1
    let sawRing = false
    let sawCage = false
    let sawHammer = false
    let sawFlat = false
    let hitsDuringInterlude = 0
    let hitsAtInterlude = -1
    for (let i = 0; i < 2000 && round2At < 0; i++) {
      driver.play(player)
      const s = field.state
      if (s.phase === 'interlude') {
        if (interludeAt < 0) {
          interludeAt = sim.frames
          hitsAtInterlude = s.hitsLanded
          // Walk Pip into the demo cage: nothing hurts there.
          sim.player.x = KEEPER_MUSHROOM_X - 6
          sim.player.y = KEEPER_FLOOR_Y - sim.player.h
          sim.player.vx = 0
          sim.player.vy = 0
        }
        const sprites = field.status().sprites ?? []
        if (sprites.some((sp) => sp.name === 'keeper-ring')) sawRing = true
        if (sprites.some((sp) => sp.name.startsWith('keeper-cage-wall'))) sawCage = true
        if (sprites.some((sp) => sp.name === 'keeper-hammer')) sawHammer = true
        if (sprites.some((sp) => sp.name === 'keeper-mushroom-flat')) sawFlat = true
        expect(keeperDomeLit(s)).toBe(false)
        expect(sim.deaths).toBe(0)
        if (s.hitsLanded > hitsAtInterlude) hitsDuringInterlude += 1
      }
      if (interludeAt >= 0 && s.round === 2) round2At = sim.frames
    }
    expect(interludeAt).toBeGreaterThan(0)
    expect(round2At).toBeGreaterThan(interludeAt)
    expect(hitsDuringInterlude).toBe(0)
    expect(sawRing).toBe(true)
    expect(sawCage).toBe(true)
    expect(sawHammer).toBe(true)
    expect(sawFlat).toBe(true)
    expect(field.state.round).toBe(2)
    expect(field.state.hp).toBe(2)
    expect(sim.goalReached).toBe(false)
  })
})

/** The frames the scripted round-2 approach uses: place the ghost at x0, walk away, brake into the ring. */
function steer(px: number, pw: number, vx: number, target: number): { left: boolean; right: boolean } {
  const want = target - (px + pw / 2) - (vx * Math.abs(vx)) / (2 * 0.09375)
  const go = Math.abs(want) > 1.5
  return { left: go && want < 0, right: go && want > 0 }
}

/** Drives Pip to a locked ring around him with a live ghost clear of the cage, as the scripted player does. */
function approach(
  driver: Driver,
  react: number,
  stop: (s: KeeperField['state'], sim: SimState) => boolean,
): { placedAt: number; lockedAt: number } {
  const { sim, field } = driver
  let jump = -1
  let placedAt = -1
  let ghostX = -1
  let walkDir = 1 as -1 | 1
  let lockedAt = -1
  for (let i = 0; i < 1400; i++) {
    const s = field.state
    if (stop(s, sim)) break
    let k: KeeperKeys = STILL
    if (s.phase === 'ring-follow') {
      if (jump >= 0 && jump <= 22) {
        jump += 1
        const press = jump === 22
        if (press) {
          placedAt = sim.frames + 1
          ghostX = sim.player.x + 6
          walkDir = ghostX < 192 ? -1 : 1
        }
        k = { ...STILL, jump: jump <= 22, echoPressed: press, echoHeld: press }
      } else if (sim.field.echoes.length === 0 && s.ghostX < 0 && sim.player.grounded && Math.abs(sim.player.vx) < 0.5) {
        jump = 0
        k = { ...STILL, jump: true, jumpPressed: true }
      } else if (ghostX >= 0 && s.ghostAge + 1 >= react) {
        k = { ...STILL, left: walkDir < 0, right: walkDir > 0, sprint: true }
      }
    } else if (s.phase === 'ring-stay' || s.phase === 'cage-rise') {
      if (lockedAt < 0) lockedAt = sim.frames
      if (Math.abs(sim.player.x + 6 - s.ringX) > 4) k = { ...STILL, ...steer(sim.player.x, PLAYER_W, sim.player.vx, s.ringX) }
    }
    driver.step(k)
  }
  return { placedAt, lockedAt }
}

describe('getting out of the ring on foot', () => {
  it('from a standstill in the locked ring: a handful of frames to spare, and only who runs into the near rock is caught', () => {
    const spares: number[] = []
    let caught = 0
    let free = 0
    for (let x0 = 100; x0 <= 290; x0 += 6) {
      for (const dir of [-1, 1] as const) {
        const { sim, field } = makeSim('small', x0, true)
        const driver = new Driver(sim, field)
        // Leave the ghost at the top of a moving jump towards the room's middle, run on until ghost age
        // 32 and brake to a stop: he stands still when the ring locks around him at ghost age 80.
        const d = x0 <= 192 ? 1 : -1
        let jump = -1
        let ghostX = -1
        let locked = false
        for (let i = 0; i < 400; i++) {
          const s = field.state
          if (s.phase === 'ring-stay') {
            locked = true
            break
          }
          let k: KeeperKeys = STILL
          if (s.phase === 'ring-follow') {
            if (jump < 0 && sim.field.echoes.length === 0) {
              jump = 0
              k = { ...STILL, left: d < 0, right: d > 0, sprint: true, jump: true, jumpPressed: true }
            } else if (jump >= 0 && jump <= 22) {
              jump += 1
              const press = jump === 22
              if (press) ghostX = sim.player.x + 6
              k = { ...STILL, left: d < 0, right: d > 0, sprint: true, jump: jump <= 22, echoPressed: press, echoHeld: press }
            } else if (ghostX >= 0 && s.ghostAge < 32) {
              // Run on until age 32, then brake: he stands still exactly at ghost age 80, 163 px from it.
              k = { ...STILL, left: d < 0, right: d > 0, sprint: true }
            }
          }
          driver.step(k)
        }
        if (!locked) continue
        const ring = field.state.ringX
        // Only a ring that locked around Pip himself, not one clamped at a rock.
        if (Math.abs(sim.player.x + 6 - ring) > 12) continue
        const endOfStay = sim.frames + (KEEPER_RING_STAY_F - field.state.ringFrame)
        let outAt = -1
        let escaped = false
        for (let i = 0; i < 120; i++) {
          driver.step({ ...STILL, left: dir < 0, right: dir > 0, sprint: true })
          const mid = sim.player.x + 6
          if (outAt < 0 && Math.abs(mid - ring) >= KEEPER_CAGE_HALF + KEEPER_WALL_W + 6) outAt = sim.frames
          if (field.state.phase === 'hammer-up') {
            // One more frame: the cage checks who it closed on at the first hammer-up step.
            driver.step(STILL)
            escaped = !field.state.cageCaught
            break
          }
        }
        if (escaped) {
          free += 1
          expect(outAt, `x0 ${x0} dir ${dir}`).toBeGreaterThan(0)
          spares.push(endOfStay - outAt)
        } else {
          caught += 1
          // Caught only against the near rock: the room cannot give 46 px between the ring and the rock.
          const room = dir < 0 ? ring - (16 + 6) : 368 - 6 - ring
          expect(room, `x0 ${x0} dir ${dir} ring ${ring}`).toBeLessThan(KEEPER_CAGE_HALF + KEEPER_WALL_W + 6 + 12)
        }
      }
    }
    spares.sort((a, b) => a - b)
    console.log(
      `keeper round 2 on foot out of the ring: ${free} escaped, ${caught} caught (near rock); ` +
        `spare to the walls rising min ${spares[0]} median ${spares[spares.length >> 1]} max ${spares[spares.length - 1]}`,
    )
    expect(free).toBeGreaterThan(10)
    expect(caught).toBeGreaterThan(0)
    expect(spares[0]).toBeGreaterThanOrEqual(0)
  })
})

describe('ghost inside the ring', () => {
  it('a ghost too near keeps the ring following, never a cage, until it ends; then the lock waits 40 f; a fresh ghost serves', () => {
    const { sim, field } = makeSim('small', 192, true)
    const driver = new Driver(sim, field)
    // Jump in place and leave the ghost right where Pip stands, then stand still beside it.
    driver.step({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 0; i < 21; i++) driver.step({ ...STILL, jump: true })
    driver.step({ ...STILL, jump: true, echoPressed: true, echoHeld: true })
    expect(sim.field.echoes).toHaveLength(1)
    let sawImpatient = false
    for (let i = 0; i < 200; i++) {
      driver.step(STILL)
      expect(field.state.phase).toBe('ring-follow')
      expect(field.state.ringOn).toBe(true)
      expect(field.state.cageOn).toBe(false)
      if (keeperImpatient(field.state)) sawImpatient = true
    }
    expect(sawImpatient).toBe(true)
    // Walk apart while it is still alive: it is past 80 f and too old to serve (less than 160 f to
    // live): the ring keeps following, never locks on it.
    let apart = false
    for (let i = 0; i < 60 && !apart; i++) {
      driver.step({ ...STILL, right: true, sprint: true })
      expect(field.state.phase).toBe('ring-follow')
      expect(field.state.cageOn).toBe(false)
      if (field.state.ghostX >= 0 && Math.abs(field.state.ringX - field.state.ghostX) >= KEEPER_RING_GHOST_FAR) apart = true
    }
    expect(apart).toBe(true)
    expect(keeperImpatient(field.state)).toBe(true)
    // The old ghost ends: the ring locks 40 f later, with no ghost (the lesson: 14 f to the walls' rise).
    let endAt = -1
    let lockAt = -1
    for (let i = 0; i < 300 && lockAt < 0; i++) {
      driver.step(STILL)
      if (endAt < 0 && field.state.ghostX < 0) endAt = sim.frames
      if (field.state.phase === 'ring-stay') lockAt = sim.frames
    }
    expect(endAt).toBeGreaterThan(0)
    expect(lockAt - endAt).toBe(40)
    // A fresh ghost left while the ring follows serves at its age 80.
    const second = makeSim('small', 192, true)
    const d2 = new Driver(second.sim, second.field)
    d2.step({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 0; i < 21; i++) d2.step({ ...STILL, jump: true })
    d2.step({ ...STILL, jump: true, echoPressed: true, echoHeld: true })
    expect(second.sim.field.echoes).toHaveLength(1)
    let locked = false
    for (let i = 0; i < 120 && !locked; i++) {
      d2.step({ ...STILL, left: true, sprint: true })
      if (second.field.state.phase === 'ring-stay') locked = true
    }
    expect(locked).toBe(true)
    expect(second.field.state.ringLockedOnGhost).toBe(true)
  })
})

describe('ghost under a cage wall', () => {
  it('a ghost left overlapping the inner face of the cage wall is pushed into the cage, out of the wall: warping to it leaves Pip in the cage', () => {
    const { sim, field } = makeSim('small', 254, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    // Play until the warp out of the cage during the hammer's rise.
    for (let i = 0; i < 800 && field.state.phase !== 'hammer-up'; i++) driver.play(player)
    expect(field.state.phase).toBe('hammer-up')
    while (field.state.phase === 'hammer-up' && field.state.stuckFrame === 0 && sim.field.echoes.length > 0) driver.play(player)
    expect(sim.field.echoes).toHaveLength(0)
    expect(field.state.phase === 'hammer-up' || field.state.phase === 'hammer-down').toBe(true)
    // Pip stands right beside the inner face of the right cage wall and jumps; the ghost's 32 px
    // platform would overlap the wall.
    const wallX = field.state.ringX + KEEPER_CAGE_HALF
    const leftWallX = field.state.ringX - KEEPER_CAGE_HALF - KEEPER_WALL_W
    sim.player.x = wallX - 12 + 4
    sim.player.y = KEEPER_FLOOR_Y - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    driver.step({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 0; i < 21; i++) driver.step({ ...STILL, jump: true })
    driver.step({ ...STILL, jump: true, echoPressed: true, echoHeld: true })
    expect(sim.field.echoes).toHaveLength(1)
    const ghost = sim.field.echoes[0]
    // The wall pushed it out of itself, into the cage: clear of both walls, never inside one.
    expect(ghost.x < wallX && ghost.x + ghost.w > leftWallX + KEEPER_WALL_W).toBe(true)
    expect(ghost.x + ghost.w <= wallX).toBe(true)
    // It helps nobody: the warp to it is accepted (no wall covers it) and leaves Pip inside the cage,
    // so the blow bursts the cage and the hammer is never stuck (no free hit).
    for (let i = 0; i < 12 && sim.field.echoes.length > 0; i++) {
      driver.step({ ...STILL, echoPressed: i === 0, echoHeld: true })
      expect(sim.warpRefused).toBe(false)
    }
    expect(sim.field.echoes).toHaveLength(0)
    for (let i = 0; i < 40 && field.state.phase !== 'burst' && field.state.phase !== 'stuck'; i++) driver.step(STILL)
    expect(field.state.phase).toBe('burst')
    expect(field.state.stucks).toBe(0)
  })
})

describe('warp at each frame from the ring to the hammer', () => {
  it('before the walls are up: the ring starts again; after: the hammer is stuck; on the blow: it hits him', () => {
    // One run: the scripted approach, then a hold of the Echo key timed so the warp fires at `warpAt`.
    const run = (warpAt: number | null) => {
      const { sim, field } = makeSim('small', 254, true)
      const driver = new Driver(sim, field)
      let jump = -1
      let ghostX = -1
      let walkDir = 1 as -1 | 1
      let wallsUpAt = -1
      let warpFrame = -1
      let holdFrom = -1
      const burstsBefore = field.state.bursts
      for (let i = 0; i < 900 && warpFrame < 0 && sim.deaths === 0; i++) {
        const s = field.state
        let k: KeeperKeys = STILL
        if (s.phase === 'ring-follow') {
          if (jump >= 0 && jump <= 22) {
            jump += 1
            const press = jump === 22
            if (press) {
              ghostX = sim.player.x + 6
              walkDir = ghostX < 192 ? -1 : 1
            }
            k = { ...STILL, jump: jump <= 22, echoPressed: press, echoHeld: press }
          } else if (sim.field.echoes.length === 0 && s.ghostX < 0 && sim.player.grounded && Math.abs(sim.player.vx) < 0.5) {
            jump = 0
            k = { ...STILL, jump: true, jumpPressed: true }
          } else if (ghostX >= 0 && s.ghostAge + 1 >= 36) {
            k = { ...STILL, left: walkDir < 0, right: walkDir > 0, sprint: true }
          }
        } else if (s.phase === 'ring-stay' || s.phase === 'cage-rise') {
          if (Math.abs(sim.player.x + 6 - s.ringX) > 4) k = { ...STILL, ...steer(sim.player.x, PLAYER_W, sim.player.vx, s.ringX) }
        }
        if (wallsUpAt < 0 && s.phase === 'hammer-up') wallsUpAt = sim.frames
        if (warpAt !== null && warpAt > 0 && holdFrom < 0) holdFrom = warpAt - 11
        if (holdFrom >= 0 && sim.frames + 1 >= holdFrom && sim.frames + 1 <= holdFrom + 11 && s.phase !== 'done') {
          k = { ...STILL, echoHeld: true, echoPressed: sim.frames + 1 === holdFrom }
        }
        driver.step(k)
        if (sim.warpFired && !sim.warpRefused && warpFrame < 0) warpFrame = sim.frames
        if (sim.warpFired && sim.warpRefused) warpFrame = -2
      }
      return { sim, field, driver, wallsUpAt, warpFrame, burstsBefore }
    }
    const first = run(null)
    const wallsUpAt = first.wallsUpAt
    expect(wallsUpAt).toBeGreaterThan(0)
    const impactAt = wallsUpAt + KEEPER_HAMMER_UP_F + KEEPER_HAMMER_DOWN_F
    const counts = { early: 0, stuck: 0, hit: 0 }
    for (let delta = -200; delta <= 0; delta += 1) {
      const warpAt = impactAt + delta
      if (warpAt <= 0) continue
      const { sim, field, driver, warpFrame, burstsBefore } = run(warpAt)
      expect(warpFrame, `warpAt ${warpAt}`).toBe(warpAt)
      // Look at the outcome on the frame of the blow.
      for (let i = 0; i < 200 && sim.frames < impactAt && sim.deaths === 0; i++) driver.step(STILL)
      if (warpFrame < wallsUpAt) {
        // A warp before the walls are up takes the ghost: the ring stays out and follows Pip, and
        // the scripted player leaves a new ghost at once. By the old blow frame the ring is still
        // following, or a new cage is closing, or the first blow on the standing Pip has landed free.
        counts.early += 1
        const p = field.state.phase
        expect(['ring-follow', 'ring-stay', 'cage-rise', 'hammer-up', 'hammer-down', 'burst'], `warp ${warpFrame}, walls up ${wallsUpAt}`).toContain(p)
        expect(field.state.ringOn, `warp ${warpFrame}, walls up ${wallsUpAt}`).toBe(true)
        if (p === 'ring-follow') expect(field.state.cageOn).toBe(false)
        expect(sim.deaths).toBe(0)
        expect(field.state.hitsLanded).toBe(2)
        if (p === 'burst') expect(field.state.cageBlows).toBe(1)
      } else if (warpFrame < impactAt) {
        counts.stuck += 1
        // The hammer is stuck: Pip was not hit, though he may already have landed on the stuck dome.
        expect(field.state.bursts, `warp ${warpFrame}, blow ${impactAt}`).toBe(burstsBefore)
        expect(sim.deaths, `warp ${warpFrame}, blow ${impactAt}`).toBe(0)
        expect(['stuck', 'recover'], `warp ${warpFrame}, blow ${impactAt}`).toContain(field.state.phase)
        if (field.state.phase === 'stuck') {
          expect(keeperDomeLit(field.state)).toBe(true)
          expect(keeperDomeCenterX(field.state)).toBe(keeperStuckDomeCenterX(field.state))
        } else {
          expect(field.state.hitsLanded).toBe(3)
        }
      } else {
        counts.hit += 1
        // The first blow on Pip in the cage of the round costs nothing: thrown, blinking, alive.
        expect(sim.deaths, `warp ${warpFrame}, blow ${impactAt}`).toBe(0)
        expect(sim.power, `warp ${warpFrame}, blow ${impactAt}`).toBe('small')
        expect(sim.invuln, `warp ${warpFrame}, blow ${impactAt}`).toBeGreaterThan(0)
        expect(field.state.bursts).toBe(burstsBefore + 1)
        expect(field.state.cageBlows).toBe(1)
        expect(field.state.round).toBe(2)
        expect(field.state.hp).toBe(2)
        expect(field.state.hitsLanded).toBe(2)
      }
    }
    console.log(`keeper round 2 warp at each frame: early ${counts.early}, out before the blow ${counts.stuck}, on the blow ${counts.hit}`)
    expect(counts.early).toBeGreaterThan(10)
    expect(counts.stuck).toBeGreaterThan(50)
    expect(counts.hit).toBe(1)
  })
})

describe('every death restarts the round he died in, and every earned hit stays', () => {
  it('hammer hit as Small in round 2: round 2 again with both hits, round 1 not replayed', () => {
    const { sim, field } = makeSim('small', 254, true)
    const driver = new Driver(sim, field)
    // Let the cage close around him and do nothing: the hammer hits him.
    // The first blow on him costs nothing; the second kills him: the round starts again with both hits.
    approach(driver, 36, () => sim.deaths > 0)
    expect(sim.deaths).toBe(1)
    expect(field.state.round).toBe(2)
    expect(field.state.phase).toBe('ring-follow')
    expect(field.state.ringOn).toBe(true)
    expect(field.state.hp).toBe(2)
    expect(field.state.hitsLanded).toBe(2)
    expect(field.state.wallOn).toBe(false)
    // A death gives the lesson and the free blow again.
    expect(field.state.lessonCages).toBe(0)
    expect(field.state.cageBlows).toBe(0)
    // Round 1 is not replayed: the scripted player wins from here with round 2's two hits and round 3's.
    const player = new KeeperPlayer(36, true)
    for (let i = 0; i < 3000 && !sim.goalReached; i++) driver.play(player)
    expect(sim.goalReached).toBe(true)
    expect(field.state.hitsLanded).toBe(6)
  })

  it('a death in round 2 after the first hit keeps it: one hit left, and the scripted player wins from there', () => {
    const { sim, field } = makeSim('small', 254, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    for (let i = 0; i < 1500 && field.state.hitsLanded < 3; i++) driver.play(player)
    expect(field.state.hitsLanded).toBe(3)
    expect(field.state.hp).toBe(1)
    // Let the cage close around him and do nothing: the hammer hits him.
    approach(driver, 36, () => sim.deaths > 0)
    expect(sim.deaths).toBe(1)
    expect(field.state.round).toBe(2)
    expect(field.state.phase).toBe('ring-follow')
    expect(field.state.hp).toBe(1)
    expect(field.state.hitsLanded).toBe(3)
    // Round 1 is not replayed and the hit is kept: the scripted player wins with round 2's one hit left and round 3's two.
    const again = new KeeperPlayer(36, true)
    for (let i = 0; i < 6000 && !sim.goalReached; i++) driver.play(again)
    expect(sim.goalReached).toBe(true)
    expect(field.state.hitsLanded).toBe(6)
    expect(sim.deaths).toBe(1)
  })

  it('hammer blow as Super in round 2: the first blow costs nothing (Super stays Super); the second drops him to Small', () => {
    const { sim, field } = makeSim('super', 254, true)
    const driver = new Driver(sim, field)
    // The first blow: free. He is thrown and blinks, stays Super.
    let firstBlowAt = -1
    for (let i = 0; i < 1400 && firstBlowAt < 0; i++) {
      approach(driver, 36, (s) => s.phase === 'burst')
      if (field.state.phase === 'burst') firstBlowAt = sim.frames
    }
    expect(firstBlowAt).toBeGreaterThan(0)
    expect(field.state.cageBlows).toBe(1)
    expect(sim.power).toBe('super')
    expect(sim.deaths).toBe(0)
    expect(sim.invuln).toBeGreaterThan(0)
    // The second blow hurts as before: Super drops to Small, the cage bursts, the round starts again.
    let droppedAt = -1
    for (let i = 0; i < 3000 && droppedAt < 0; i++) {
      approach(driver, 36, () => sim.power === 'small' || sim.deaths > 0)
      if (sim.power === 'small') droppedAt = sim.frames
    }
    expect(droppedAt).toBeGreaterThan(0)
    expect(sim.deaths).toBe(0)
    expect(field.state.bursts).toBeGreaterThanOrEqual(2)
    for (let i = 0; i < 60; i++) driver.step(STILL)
    expect(field.state.phase).toBe('ring-follow')
    expect(field.state.round).toBe(2)
    expect(field.state.hp).toBe(2)
  })
})

describe('the stuck opening in the real sim', () => {
  it('the dome is lit for 240 f at the stuck spot, and a landing there is the round 2 hit', () => {
    const { sim, field } = makeSim('small', 254, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    let stuckAt = -1
    let hitAt = -1
    for (let i = 0; i < 800 && hitAt < 0; i++) {
      driver.play(player)
      if (stuckAt < 0 && field.state.phase === 'stuck') stuckAt = sim.frames
      if (stuckAt >= 0 && field.state.hitsLanded >= 3) hitAt = sim.frames
    }
    expect(stuckAt).toBeGreaterThan(0)
    expect(hitAt).toBeGreaterThan(stuckAt)
    expect(hitAt - stuckAt).toBeLessThan(KEEPER_STUCK_F)
    expect(field.state.hitsLanded).toBe(3)
    expect(field.state.hp).toBe(1)
    expect(field.state.phase).toBe('recover')
    expect(sim.deaths).toBe(0)
  })
})

describe('the scripted round 2 leaves the ring alone until it is caught', () => {
  it('the ghost is clear of the cage walls at lock: |ring - ghost| at least the ghost-far distance', () => {
    const { sim, field } = makeSim('small', 254, true)
    const driver = new Driver(sim, field)
    approach(driver, 36, (s) => s.phase === 'ring-stay')
    expect(field.state.ringOn).toBe(true)
    expect(Math.abs(field.state.ringX - field.state.ghostX)).toBeGreaterThanOrEqual(KEEPER_RING_GHOST_FAR)
    expect(keeperPipInCage(field.state, sim.player.x, sim.player.y, PLAYER_W, sim.player.h)).toBe(true)
  })
})

void KEEPER_RING_STAY_F
void KEEPER_CAGE_RISE_F
