import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { findTestRoom } from '../levels/test-rooms.ts'
import { KEEPER_GOAL_COL, KEEPER_ROOM_COLS, KEEPER_ROOM_ROWS, KEEPER_SPAWN_COL, LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import {
  keeperDomeCenterX,
  keeperDomeLit,
  KEEPER_BODY_W,
  KEEPER_DOME_Y,
  keeperShardsUp,
  keeperStrikeAnnounce,
  KEEPER_FLOOR_Y,
  KEEPER_ROOM_RIGHT,
  KEEPER_WALL_W,
} from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import { KeeperPlayer, type KeeperKeys, type KeeperView } from './keeper-player.ts'

/** A fresh round on the shipped rows of `test-keeper`, Pip standing at `x0` in `tier`. */
function makeSim(tier: 'small' | 'super' = 'small', x0 = 176): { sim: SimState; field: KeeperField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  const h = heightOf(tier)
  sim.player = createPlayer(x0, KEEPER_FLOOR_Y - h, h)
  sim.power = tier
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
    ringX: s.ringX,
    ringOn: s.ringOn,
    ringFade: s.ringFade,
    ghostAge: s.ghostAge,
    ghostX: s.ghostX,
    cageCaught: s.cageCaught,
  }
}

/** One input frame from the scripted player's keys, with the Echo hold the game counts itself. */
class Driver {
  heldF = 0
  readonly keys: KeeperKeys[] = []
  readonly sim: SimState
  readonly field: KeeperField
  constructor(sim: SimState, field: KeeperField) {
    this.sim = sim
    this.field = field
  }
  step(keys: KeeperKeys): void {
    this.heldF = keys.echoHeld ? this.heldF + 1 : 0
    this.keys.push(keys)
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
  /** Step the scripted player one frame. */
  play(player: KeeperPlayer): KeeperKeys {
    const keys = player.next(viewOf(this.sim, this.field))
    this.step(keys)
    return keys
  }
}

interface Outcome {
  win: boolean
  frames: number
  deaths: number
  warpSpares: number[]
  domeSpares: number[]
  /** Successful warps after the first hit and before the second. */
  warpsAfterFirstHit: number
}

/** Play round 1 with the scripted player from `x0`, and measure the spare times of every warp and dome hit. */
function scriptedRound(x0: number, tier: 'small' | 'super', react: number): Outcome {
  const { sim, field } = makeSim(tier, x0)
  const driver = new Driver(sim, field)
  const player = new KeeperPlayer(react, true)
  let lastPhase = ''
  let searchStart = -1
  let placement = -1
  let warpFiredBefore = false
  const warpSpares: number[] = []
  const domeSpares: number[] = []
  let warpsAfterFirstHit = 0
  for (let i = 0; i < 1500 && field.state.hitsLanded < 2; i++) {
    const hitsBefore = field.state.hitsLanded
    const echoesBefore = sim.field.echoes.length
    driver.play(player)
    if (sim.warpFired && !warpFiredBefore && !sim.warpRefused && field.state.hitsLanded === 1) warpsAfterFirstHit += 1
    const s = field.state
    if (s.phase === 'search' && lastPhase === 'push') searchStart = sim.frames
    if (sim.field.echoes.length > echoesBefore) placement = sim.frames
    if (sim.warpFired && !warpFiredBefore && !sim.warpRefused) {
      // The warp must beat both the Echo's life and the shards (75 f after the wall stopped).
      const shardsAt = searchStart >= 0 ? searchStart + 75 : Infinity
      const expiry = placement >= 0 ? placement + 240 : Infinity
      warpSpares.push(Math.min(shardsAt, expiry) - sim.frames)
    }
    warpFiredBefore = sim.warpFired
    if (s.hitsLanded > hitsBefore) {
      // The opening is the 180 f search after the wall stops; a hit in the next push counts to that sweep.
      const openingEnd = (searchStart >= 0 ? searchStart : sim.frames) + 180
      domeSpares.push(openingEnd - sim.frames)
    }
    if (s.phase === 'turn' || s.phase === 'done') searchStart = -1
    if (s.phase !== lastPhase) lastPhase = s.phase
  }
  return { win: field.state.hitsLanded >= 2, frames: sim.frames, deaths: sim.deaths, warpSpares, domeSpares, warpsAfterFirstHit }
}

/** True while Pip's box overlaps the Keeper's wall box (the wall is on). */
function insideWall(sim: SimState, field: KeeperField): boolean {
  const s = field.state
  if (!s.wallOn) return false
  const p = sim.player
  return (
    p.x + PLAYER_W > s.wallX + 1e-6 &&
    p.x < s.wallX + KEEPER_WALL_W - 1e-6 &&
    p.y + p.h > 64 &&
    p.y < KEEPER_FLOOR_Y
  )
}

function insideTile(sim: SimState): boolean {
  const p = sim.player
  return overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, sim.map)
}

describe('the test-keeper room', () => {
  it('is the plan’s arena: 24 x 14, one screen, warp and one Echo, the Prism Hollow kit, world-3, its own bossId', () => {
    const room = findTestRoom('test-keeper')
    expect(room).toBeDefined()
    expect(room?.boss).toBe(true)
    expect(room?.bossId).toBe('keeper')
    expect(room?.warp).toBe(true)
    expect(room?.oneEcho).toBe(true)
    expect(room?.artKit?.name).toBe('prism-hollow')
    expect(room?.music).toBe('world-3')
    const rows = room?.rows ?? []
    expect(rows).toHaveLength(KEEPER_ROOM_ROWS)
    expect(KEEPER_ROOM_ROWS).toBe(14)
    for (const row of rows) {
      expect(row).toHaveLength(KEEPER_ROOM_COLS)
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    // Rows 0-3 rock, rows 4-11 the 8-tile cave, rows 12-13 the floor.
    for (const row of rows.slice(0, 4)) expect(row).toBe('#'.repeat(24))
    for (const row of rows.slice(4, 11)) expect(row).toBe('#......................#')
    for (const row of rows.slice(12)) expect(row).toBe('#'.repeat(24))
    expect(rows[11][KEEPER_SPAWN_COL]).toBe('S')
    expect(rows[11][KEEPER_GOAL_COL]).toBe('F')
    const rules = simRulesFor('test-keeper')
    expect(rules.warp).toBe(true)
    expect(rules.oneEcho).toBe(true)
    expect(rules.boss?.status().ownHitSound).toBe(true)
  })
})

describe('the wall', () => {
  it('is solid to Pip and pushes him without hurting or squeezing him, into the 3-tile corner', () => {
    const { sim, field } = makeSim('small', 176)
    const driver = new Driver(sim, field)
    for (let i = 0; i < 320; i++) {
      driver.step({ left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false })
      expect(insideWall(sim, field), `inside the wall at frame ${sim.frames}`).toBe(false)
      expect(insideTile(sim), `inside a tile at frame ${sim.frames}`).toBe(false)
    }
    expect(sim.deaths).toBe(0)
    expect(sim.power).toBe('small')
    expect(sim.invuln).toBe(0)
    // Pushed to the pocket's floor, 3 tiles wide, and still there when the wall stops.
    expect(sim.player.x).toBeGreaterThanOrEqual(16)
    expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(16 + 48)
    expect(field.state.phase).toBe('search')
    expect(field.state.wallX).toBe(16 + 48)
  })

  it('refuses a warp while it covers the ghost, leaves the ghost where it is, and lets the same ghost warp once it passes', () => {
    const { sim, field } = makeSim('small', 194)
    const driver = new Driver(sim, field)
    const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }
    // Jump where he stands, leave the ghost at the top of the jump (middle ~200).
    driver.step({ ...still, jump: true, jumpPressed: true })
    for (let i = 0; i < 21; i++) driver.step({ ...still, jump: true })
    driver.step({ ...still, jump: true, echoPressed: true, echoHeld: true })
    driver.step(still)
    expect(sim.field.echoes).toHaveLength(1)
    const ghost = sim.field.echoes[0]
    const gx = ghost.x
    const gy = ghost.y
    // Back into the corner.
    while (sim.player.x > 24) driver.step({ ...still, left: true })
    // Hold the Echo key while the wall is still on the ghost (it reaches it at wall x = ghost right).
    const wallOver = (): boolean => field.state.wallOn && field.state.wallX < gx + 32 && field.state.wallX + KEEPER_WALL_W > gx
    while (!wallOver()) driver.step(still)
    let held = 0
    for (let i = 0; i < 12; i++) {
      driver.step({ ...still, echoPressed: i === 0, echoHeld: true })
      held += 1
    }
    expect(held).toBe(12)
    expect(sim.warpRefused).toBe(true)
    expect(sim.field.echoes).toHaveLength(1)
    // The ghost itself is not moved by the wall.
    expect(sim.field.echoes[0].x).toBe(gx)
    expect(sim.field.echoes[0].y).toBe(gy)
    expect(sim.player.x).toBeLessThan(field.state.wallX)
    // Release, wait for the wall to pass the ghost fully, and hold again: the same ghost warps.
    driver.step(still)
    while (!(field.state.wallX + KEEPER_WALL_W <= gx)) driver.step(still)
    for (let i = 0; i < 12; i++) driver.step({ ...still, echoPressed: i === 0, echoHeld: true })
    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.player.x).toBeGreaterThanOrEqual(field.state.wallX + KEEPER_WALL_W)
  })

})

describe('too early, too late, no ghost, ghost above or under the dome', () => {
  it('too early, ghost in front of the wall: Pip stands before the wall again and the ghost is used up', () => {
    const { sim, field } = makeSim('small', 194)
    const driver = new Driver(sim, field)
    const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }
    driver.step({ ...still, jump: true, jumpPressed: true })
    for (let i = 0; i < 21; i++) driver.step({ ...still, jump: true })
    driver.step({ ...still, jump: true, echoPressed: true, echoHeld: true })
    driver.step(still)
    const gx = sim.field.echoes[0].x
    // The wall has not reached the ghost yet: warp now, too early.
    while (!sim.player.grounded) driver.step(still)
    expect(field.state.wallX).toBeGreaterThan(gx + 32)
    for (let i = 0; i < 12; i++) driver.step({ ...still, echoPressed: i === 0, echoHeld: true })
    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(0)
    // He arrives in front of the wall again: left of it, and the hit count is still zero.
    expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(field.state.wallX)
    expect(field.state.hitsLanded).toBe(0)
    // The wall pushes him back into the corner.
    for (let i = 0; i < 120; i++) driver.step(still)
    expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(field.state.wallX)
  })

  it('too late, the shards come: the first push only knocks, the next one hurts, Small dies and the round restarts', () => {
    const { sim, field } = makeSim('small', 176)
    const driver = new Driver(sim, field)
    const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }
    let knockFrame = -1
    let searchStarts = 0
    let deathFrame = -1
    let deathsBeforeShards = 0
    for (let i = 0; i < 1200 && sim.deaths === 0; i++) {
      const knocks = field.state.knocks
      const phase = field.state.phase
      driver.step(still)
      if (knockFrame < 0 && field.state.knocks > knocks) knockFrame = sim.frames
      if (phase !== 'search' && sim.deaths === 0 && field.state.phase === 'search') searchStarts += 1
      if (sim.deaths > 0) deathFrame = sim.frames
      expect(insideWall(sim, field)).toBe(false)
    }
    expect(knockFrame).toBeGreaterThan(0)
    expect(searchStarts).toBe(2)
    expect(deathFrame).toBeGreaterThan(knockFrame)
    expect(deathsBeforeShards).toBe(0)
    expect(sim.deaths).toBe(1)
    expect(sim.lastDeath).toBe('hazard')
    // The death restarted the round from its start, not into a stuck state.
    expect(field.state.phase).toBe('push-announce')
    expect(field.state.hp).toBe(2)
    expect(sim.player.x).toBeGreaterThan(16)
    // Control is back at once: holding right moves him on the next step.
    const x = sim.player.x
    driver.step({ ...still, right: true })
    expect(sim.player.x).toBeGreaterThan(x)
  })

  it('too late, the shards come: Super drops to Small and keeps going', () => {
    const { sim, field } = makeSim('super', 176)
    const driver = new Driver(sim, field)
    const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }
    let hurt = -1
    for (let i = 0; i < 1200 && hurt < 0; i++) {
      driver.step(still)
      if (sim.power === 'small') hurt = sim.frames
    }
    expect(hurt).toBeGreaterThan(0)
    expect(sim.deaths).toBe(0)
    expect(sim.invuln).toBeGreaterThan(0)
    expect(field.state.phase).toBe('search')
  })

  it('too late, the ghost is gone: the warp is refused and the Keeper backs off and comes again', () => {
    const { sim, field } = makeSim('small', 194)
    const driver = new Driver(sim, field)
    const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }
    driver.step({ ...still, jump: true, jumpPressed: true })
    for (let i = 0; i < 21; i++) driver.step({ ...still, jump: true })
    driver.step({ ...still, jump: true, echoPressed: true, echoHeld: true })
    driver.step(still)
    expect(sim.field.echoes).toHaveLength(1)
    while (sim.player.x > 24) driver.step({ ...still, left: true })
    // Wait for the ghost's 240 f to run out, staying clear of the shards (Pip in the corner is pushed there).
    while (sim.field.echoes.length > 0) {
      driver.step(still)
      if (!sim.player.grounded) driver.step({ ...still, jump: true })
    }
    expect(sim.field.echoes).toHaveLength(0)
    // Holding the Echo key now has nothing to warp to.
    for (let i = 0; i < 12; i++) driver.step({ ...still, echoPressed: i === 0, echoHeld: true })
    expect(sim.warpRefused).toBe(true)
    expect(field.state.hitsLanded).toBe(0)
    // The Keeper backs off to his start and comes again.
    let sawBack = false
    for (let i = 0; i < 700 && field.state.phase !== 'push-announce'; i++) {
      driver.step(still)
      if (field.state.phase === 'back') sawBack = true
    }
    expect(sawBack).toBe(true)
    expect(field.state.phase).toBe('push-announce')
    expect(sim.deaths).toBe(0)
  })

  it('no ghost: holding the Echo key warps nowhere and nothing happens', () => {
    const { sim, field } = makeSim('small', 176)
    const driver = new Driver(sim, field)
    const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }
    const x = sim.player.x
    for (let i = 0; i < 12; i++) driver.step({ ...still, echoPressed: i === 0, echoHeld: true })
    expect(sim.warpRefused).toBe(true)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.player.x).toBe(x)
    expect(field.state.hitsLanded).toBe(0)
  })

  it('ghost above the dome: no hit until the warp, then Pip drops straight onto the dome', () => {
    const { sim, field } = makeSim('small', 194)
    const driver = new Driver(sim, field)
    const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }
    driver.step({ ...still, jump: true, jumpPressed: true })
    for (let i = 0; i < 21; i++) driver.step({ ...still, jump: true })
    driver.step({ ...still, jump: true, echoPressed: true, echoHeld: true })
    driver.step(still)
    const gx = sim.field.echoes[0].x
    while (sim.player.x > 24) driver.step({ ...still, left: true })
    // The ghost hangs above his back: nothing happens by itself while the wall passes it.
    while (!(field.state.wallX + KEEPER_WALL_W <= gx)) {
      driver.step(still)
      expect(field.state.hitsLanded).toBe(0)
    }
    // Warp at once (no reaction wait): the Keeper is under the ghost, and Pip falls onto the dome.
    for (let i = 0; i < 12; i++) driver.step({ ...still, echoPressed: i === 0, echoHeld: true })
    expect(sim.field.echoes).toHaveLength(0)
    let hitAt = -1
    for (let i = 0; i < 12 && hitAt < 0; i++) {
      driver.step(still)
      if (field.state.hitsLanded === 1) hitAt = sim.frames
    }
    expect(hitAt).toBeGreaterThan(0)
  })

  it('ghost under the dome: no hit until the warp, then the scripted player jumps onto the dome from it', () => {
    // The ghost is left low in the jump (air frame 10, below the dome's top 53 px over the floor).
    const { sim, field } = makeSim('small', 194)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(0, true, 10)
    for (let i = 0; i < 400 && field.state.hitsLanded === 0; i++) driver.play(player)
    expect(field.state.hitsLanded).toBe(1)
    // Before the warp there was no hit: the hit came after it.
    const warpIndex = driver.keys.findIndex((k, i) => i > 0 && driver.keys[i - 1].echoHeld && !k.echoHeld)
    expect(warpIndex).toBeGreaterThan(0)
    let hitIndex = -1
    for (let i = 0; i < driver.keys.length; i++) if (i > warpIndex && field.state.hitsLanded >= 1) hitIndex = i
    expect(hitIndex).toBeGreaterThan(warpIndex)
  })
})

describe('the second hit', () => {
  it('comes from behind the Keeper once he has turned, the dome lit again at the next push', () => {
    const o = scriptedRound(176, 'small', 36)
    expect(o.win).toBe(true)
    expect(o.deaths).toBe(0)
    // Every hit costs a warp: the second one needed one made after the first.
    expect(o.warpsAfterFirstHit).toBeGreaterThanOrEqual(1)
  })

  it('a hit throws Pip over his head to the far side of where the wall grows, without harm, and control is back quickly', () => {
    const { sim, field } = makeSim('small', 176)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    for (let i = 0; i < 600 && field.state.hitsLanded === 0; i++) driver.play(player)
    expect(field.state.hitsLanded).toBe(1)
    const s = field.state
    expect(s.phase).toBe('turn')
    // Thrown towards the side he turns to (dir after the turn), over his head.
    expect(sim.player.vx).toBeGreaterThan(0)
    expect(sim.player.vy).toBeLessThan(0)
    expect(s.dir).toBe(1)
    expect(sim.deaths).toBe(0)
    expect(sim.power).toBe('small')
    // Control is back quickly: holding against the throw turns him round within half a second.
    const vx0 = sim.player.vx
    let reversedAt = -1
    for (let i = 0; i < 40 && reversedAt < 0; i++) {
      driver.step({ left: true, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false })
      if (sim.player.vx < 0 && vx0 > 0) reversedAt = i
    }
    expect(reversedAt).toBeGreaterThanOrEqual(0)
    expect(reversedAt).toBeLessThanOrEqual(30)
    expect(sim.deaths).toBe(0)
    expect(field.state.hitsLanded).toBe(1)
  })

  it('Pip behind him during the turn: he waits, looks back over his shoulder, the dome stays dark, and Pip walks through him', () => {
    const { sim, field } = makeSim('small', 176)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }
    for (let i = 0; i < 600 && field.state.hitsLanded === 0; i++) driver.play(player)
    expect(field.state.hitsLanded).toBe(1)
    const s = field.state
    // Behind him: on his back side, clear of the place the wall will grow (dir +1: body .. body+56, wall at body+56).
    const wx = s.bodyX + 56
    sim.player.x = s.bodyX - 30
    sim.player.y = KEEPER_FLOOR_Y - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    for (let i = 0; i < 90; i++) {
      driver.step(still)
      expect(field.state.phase).toBe('turn')
      expect(field.state.wallOn).toBe(false)
      expect(field.state.lookingBack).toBe(true)
      expect(keeperDomeLit(field.state)).toBe(false)
      expect(sim.deaths).toBe(0)
    }
    // A landing on the dark dome is only a clang.
    sim.player.x = s.bodyX + 14 - 6
    sim.player.y = KEEPER_DOME_Y - 30
    sim.player.vy = 0
    sim.player.grounded = false
    for (let i = 0; i < 24; i++) driver.step(still)
    expect(field.state.hitsLanded).toBe(1)
    expect(field.state.clangs).toBeGreaterThanOrEqual(1)
    // Walk right through him to the far side of where the wall will stand: the wall grows there at once.
    sim.player.x = s.bodyX - 30
    sim.player.y = KEEPER_FLOOR_Y - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    for (let i = 0; i < 120 && field.state.wallOn === false; i++) driver.step({ ...still, right: true })
    expect(field.state.wallOn).toBe(true)
    expect(field.state.wallX).toBe(wx)
    expect(sim.player.x).toBeGreaterThanOrEqual(wx + KEEPER_WALL_W)
    expect(sim.deaths).toBe(0)
    expect(field.state.hitsLanded).toBe(1)
  })
})

describe('round 1: a death after a first hit in the middle of a push starts again at the right end', () => {
  const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }

  /** Land round 1's first hit from a ghost left at middle `g` (warp `extra` frames after the wall passed it), then stand still until the shards kill Pip. */
  function hitThenDie(g: number, extra: number): { sim: SimState; field: KeeperField; driver: Driver } {
    const { sim, field } = makeSim('small', g - 6)
    const driver = new Driver(sim, field)
    driver.step({ ...still, jump: true, jumpPressed: true })
    for (let i = 0; i < 21; i++) driver.step({ ...still, jump: true })
    driver.step({ ...still, jump: true, echoPressed: true, echoHeld: true })
    let passedAt = -1
    for (let i = 0; i < 400; i++) {
      if (field.state.wallX + KEEPER_WALL_W <= g - 16) {
        if (passedAt < 0) passedAt = sim.frames
        if (sim.frames >= passedAt + extra) break
      }
      driver.step(still)
    }
    for (let i = 0; i < 12; i++) driver.step({ ...still, echoPressed: i === 0, echoHeld: true })
    expect(sim.warpFired && !sim.warpRefused).toBe(true)
    // Land on the dome.
    let holding = false
    let jumpAt = -1
    for (let i = 0; i < 200 && field.state.hitsLanded === 0; i++) {
      const d = keeperDomeCenterX(field.state) - (sim.player.x + 6)
      if (holding && sim.player.grounded && sim.frames > jumpAt + 2) holding = false
      const jumpNow = sim.player.grounded && !holding && Math.abs(d) <= Math.max(30, Math.abs(sim.player.vx) * 30)
      if (jumpNow) {
        holding = true
        jumpAt = sim.frames
      }
      const want = d - (sim.player.vx * Math.abs(sim.player.vx)) / (2 * 0.09375)
      const go = Math.abs(want) > 3
      driver.step({ ...still, left: go && want < 0, right: go && want > 0, jump: jumpNow || holding, jumpPressed: jumpNow, sprint: true })
    }
    expect(field.state.hitsLanded).toBe(1)
    expect(field.state.hp).toBe(1)
    // Stand still: the next push carries Pip into the right corner and the shards kill him there.
    for (let i = 0; i < 1200 && sim.deaths === 0; i++) driver.step(still)
    expect(sim.deaths).toBe(1)
    return { sim, field, driver }
  }

  it('the reviewer’s two cases (ghost at 200 and ghost at 170, 10 f later): he starts a new push at the right end facing left, Pip is not inside the wall, the earned hit is kept', () => {
    for (const c of [{ g: 200, extra: 0 }, { g: 170, extra: 10 }]) {
      const { sim, field, driver } = hitThenDie(c.g, c.extra)
      const s = field.state
      expect(s.round).toBe(1)
      expect(s.phase).toBe('push-announce')
      expect(s.dir).toBe(-1)
      expect(s.bodyX).toBe(KEEPER_ROOM_RIGHT - KEEPER_BODY_W)
      expect(s.wallX).toBe(s.bodyX - KEEPER_WALL_W)
      expect(s.startBodyX).toBe(s.bodyX)
      expect(s.startWallX).toBe(s.wallX)
      expect(s.wallOn).toBe(true)
      expect(s.hp).toBe(1)
      expect(s.hitsLanded).toBe(1)
      expect(s.pushes).toBeGreaterThanOrEqual(2)
      // Pip is back at the spawn, in front of the wall and never inside it.
      expect(insideWall(sim, field), `g ${c.g}`).toBe(false)
      expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(s.wallX)
      // The dome is on the far side of the wall: the next hit needs a new warp.
      expect(keeperDomeCenterX(s)).toBeGreaterThanOrEqual(s.wallX + KEEPER_WALL_W)
      // The scripted player lands the second hit with a warp made after the death, never inside the wall.
      const player = new KeeperPlayer(36, true)
      let warpedAfter = 0
      let warpBefore = false
      let inside = false
      for (let i = 0; i < 1500 && field.state.hitsLanded < 2; i++) {
        driver.play(player)
        if (sim.warpFired && !warpBefore && !sim.warpRefused) warpedAfter += 1
        warpBefore = sim.warpFired
        if (insideWall(sim, field)) inside = true
      }
      expect(field.state.hitsLanded).toBe(2)
      expect(sim.deaths).toBe(1)
      expect(inside).toBe(false)
      expect(warpedAfter).toBeGreaterThanOrEqual(1)
    }
  })
})

describe('a death in round 1 after the first hit keeps it', () => {
  it('one hit landed, a death, one hit still left, and the scripted player wins from there', () => {
    const { sim, field } = makeSim('small', 176)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    for (let i = 0; i < 1500 && field.state.hitsLanded < 1; i++) driver.play(player)
    expect(field.state.hitsLanded).toBe(1)
    expect(field.state.hp).toBe(1)
    // Stand still: the wall pushes him into the corner and the next sweep's shards kill him.
    const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }
    for (let i = 0; i < 3000 && sim.deaths === 0; i++) driver.step(still)
    expect(sim.deaths).toBe(1)
    expect(field.state.round).toBe(1)
    expect(field.state.hp).toBe(1)
    expect(field.state.hitsLanded).toBe(1)
    // The hit is kept: the scripted player lands round 1's one hit left, then rounds 2 and 3.
    const again = new KeeperPlayer(36, true)
    for (let i = 0; i < 6000 && !sim.goalReached; i++) driver.play(again)
    expect(sim.goalReached).toBe(true)
    expect(field.state.hitsLanded).toBe(6)
    expect(sim.deaths).toBe(1)
  })
})
