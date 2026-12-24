import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer, stepPlayer } from '../physics/player.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import {
  createKeeperState,
  keeperBump,
  keeperDomeCenterX,
  keeperDomeLit,
  keeperHitsPlayer,
  keeperPipInCorner,
  keeperShardsUp,
  keeperShutterLamps,
  keeperShutterLeft,
  keeperShutterOpen,
  keeperStrike,
  keeperStrikeAnnounce,
  keeperStrikeThrow,
  startKeeperRound3,
  stepKeeper,
  KEEPER_DIAL_X,
  KEEPER_DIAL_Y,
  KEEPER_DOME_Y,
  KEEPER_ENDING_BOW_F,
  KEEPER_ENDING_CRACK_F,
  KEEPER_ENDING_EXIT_F,
  KEEPER_ENDING_F,
  KEEPER_ENDING_LIGHT_F,
  KEEPER_ENDING_MOLE_F,
  KEEPER_ENDING_OPEN_F,
  KEEPER_EXIT_X,
  KEEPER_FLOOR_Y,
  KEEPER_HITS_PER_ROUND,
  KEEPER_R3_STOP_WALL_X,
  KEEPER_SEARCH_F,
  KEEPER_SHARD_ANNOUNCE_F,
  KEEPER_SHARD_UP_F,
  KEEPER_SHUTTER_LAMPS,
  KEEPER_SHUTTER_OPEN_F,
  KEEPER_THROW_ANNOUNCE_F,
  KEEPER_WALL_W,
  type KeeperState,
} from './keeper.ts'
import { keeperEndingCue, keeperEndingInput, keeperBodyFrame, KEEPER_ARMOR_H, KEEPER_MOLE_DX, KEEPER_MOLE_W, type KeeperField } from './keeper-field.ts'
import { KeeperPlayer, type KeeperKeys, type KeeperView } from './keeper-player.ts'
import { animation } from '../render/art/catalogue.ts'
import { maskSize } from '../render/art/mask.ts'

const STILL: KeeperKeys = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }

function makeSim(tier: 'small' | 'super' = 'small', x0 = 176, round3 = true): { sim: SimState; field: KeeperField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  const h = heightOf(tier)
  sim.player = createPlayer(x0, KEEPER_FLOOR_Y - h, h)
  sim.power = tier
  if (round3) field.setPhase?.(2)
  return { sim, field }
}

function viewOf(sim: SimState, field: KeeperField): KeeperView {
  const s = field.state
  const echoes = sim.field.echoes
  return {
    px: sim.player.x, py: sim.player.y, pw: PLAYER_W, ph: sim.player.h, vx: sim.player.vx, vy: sim.player.vy,
    grounded: sim.player.grounded, frames: sim.frames, echoes: echoes.length,
    echoX: echoes.length > 0 ? echoes[echoes.length - 1].x + 16 : -1,
    phase: s.phase, dir: s.dir, bodyX: s.bodyX, wallX: s.wallX, wallOn: s.wallOn, domeX: keeperDomeCenterX(s),
    domeLit: keeperDomeLit(s), shardsUp: keeperShardsUp(s), strikeAnnounce: keeperStrikeAnnounce(s), hits: s.hitsLanded,
    round: s.round, shutterLeft: keeperShutterLeft(s),
    ringX: s.ringX, ringOn: s.ringOn, ghostAge: s.ghostAge, ghostX: s.ghostX, cageCaught: s.cageCaught,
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
      left: keys.left, right: keys.right, jump: keys.jump, jumpPressed: keys.jumpPressed,
      sprint: keys.sprint, echoPressed: keys.echoPressed, echoHeldF: this.heldF,
    })
  }
  play(player: KeeperPlayer): KeeperKeys {
    const keys = player.next(viewOf(this.sim, this.field))
    this.step(keys)
    return keys
  }
}

/** A fresh round 3 in the rules alone, Pip far from the dial. */
const FAR = { px: 200, py: 178, pw: 12, ph: 14 }
const ON_DIAL = { px: KEEPER_DIAL_X + 2, py: KEEPER_DIAL_Y - 2, pw: 12, ph: 14 }
function rulesSteps(s: KeeperState, n: number, pip = FAR, echoes: readonly { x: number; y: number; w: number }[] = []): void {
  for (let i = 0; i < n; i += 1) stepKeeper(s, pip.px, pip.py, pip.pw, pip.ph, echoes)
}

describe('starting at round 3: the ?phase=3 link of the test room', () => {
  it('setPhase(2) starts round 3: both hits to land, wall beside the Keeper at the right end, shutter shut, the wire light running', () => {
    const { sim, field } = makeSim('small', 176, false)
    field.setPhase?.(2)
    const s = field.state
    expect(s.round).toBe(3)
    expect(s.phase).toBe('clock-announce')
    expect(s.hp).toBe(KEEPER_HITS_PER_ROUND)
    expect(s.hitsLanded).toBe(4)
    expect(s.bodyX).toBe(312)
    expect(s.dir).toBe(-1)
    expect(s.wallX).toBe(296)
    expect(s.wallOn).toBe(true)
    expect(keeperDomeLit(s)).toBe(false)
    expect(keeperShutterOpen(s)).toBe(false)
    expect(s.wirePulse).toBe(0)
    expect(sim.goalReached).toBe(false)
    // The dial and the wire are reported for the drawing, and the exit is sealed.
    const st = field.status()
    expect(st.keeperClock?.dial).toEqual({ x: KEEPER_DIAL_X, y: KEEPER_DIAL_Y, w: 16, h: 16 })
    expect(st.keeperClock?.total).toBe(KEEPER_SHUTTER_OPEN_F)
    expect(st.keeperClock?.left).toBe(0)
    expect(st.keeperClock?.shut).toBe(true)
    expect(st.keeperClock?.pulse).toBeGreaterThanOrEqual(0)
    expect(st.keeperClock?.armed).toBe(true)
    expect(st.keeperClock?.wire.x0).toBe(keeperDomeCenterX(s))
    expect(st.keeperClock?.wire.x1).toBe(KEEPER_DIAL_X + 8)
    expect(st.sprites?.some((sp) => sp.name === 'keeper-shutter')).toBe(true)
    expect(st.sprites?.some((sp) => sp.name === 'keeper-exit-seal')).toBe(true)
    // setPhase(0) is round 1 again, setPhase(1) round 2.
    field.setPhase?.(1)
    expect(field.state.round).toBe(2)
    field.setPhase?.(0)
    expect(field.state.round).toBe(1)
  })

  it('round 2’s second hit starts round 3, and round 3’s second hit wins the fight', () => {
    const { sim, field } = makeSim('small', 254, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    let hits: number[] = []
    let prev = field.state.hitsLanded
    let round3At = -1
    for (let i = 0; i < 4000 && !sim.goalReached; i++) {
      driver.play(player)
      if (round3At < 0 && field.state.round === 3) round3At = sim.frames
      if (field.state.hitsLanded > prev) {
        hits.push(field.state.hitsLanded)
        prev = field.state.hitsLanded
      }
    }
    expect(hits).toEqual([5, 6])
    expect(round3At).toBeGreaterThan(0)
    expect(sim.goalReached).toBe(true)
    expect(field.state.phase).toBe('done')
    expect(sim.deaths).toBe(0)
  })
})

describe('round 3 in the rules: the clock', () => {
  it('pulls the wall back 45 f, throws it left at 1.2 px a frame to 6 tiles from the rock (112), and watches the corner 180 f', () => {
    const s = createKeeperState()
    startKeeperRound3(s)
    expect(s.phase).toBe('clock-announce')
    rulesSteps(s, KEEPER_THROW_ANNOUNCE_F - 1)
    expect(s.phase).toBe('clock-announce')
    rulesSteps(s, 1)
    expect(s.phase).toBe('clock-throw')
    expect(s.wallX).toBe(296)
    let moved = 0
    while (s.phase === 'clock-throw') {
      stepKeeper(s, FAR.px, FAR.py, FAR.pw, FAR.ph)
      moved += 1
    }
    expect(s.wallX).toBe(KEEPER_R3_STOP_WALL_X)
    expect(s.wallX).toBe(112)
    expect(KEEPER_R3_STOP_WALL_X - 16).toBe(96)
    expect(moved).toBe(154)
    expect(s.phase).toBe('clock-watch')
    expect(s.bodyX).toBe(312)
    expect(s.wallStops).toBe(1)
    // The search: 180 f, then the wall falls and grows again in front of the Keeper, then the next pull.
    rulesSteps(s, KEEPER_SEARCH_F - 1)
    expect(s.phase).toBe('clock-watch')
    rulesSteps(s, 1)
    expect(s.phase).toBe('clock-reset')
    expect(s.wallOn).toBe(false)
    rulesSteps(s, 20)
    expect(s.wallOn).toBe(true)
    expect(s.wallX).toBe(296)
    expect(s.wallGrew).toBe(-1)
    rulesSteps(s, 20)
    expect(s.phase).toBe('clock-announce')
    expect(s.clockAnnounces).toBe(2)
  })

  it('the drawing is told when the dial is armed: true while it waits for a touch, false while Pip stands on it', () => {
    const { field } = makeSim('small', 176, false)
    field.setPhase?.(2)
    expect(field.status().keeperClock?.armed).toBe(true)
    stepKeeper(field.state, ON_DIAL.px, ON_DIAL.py, ON_DIAL.pw, ON_DIAL.ph)
    expect(field.status().keeperClock?.armed).toBe(false)
    stepKeeper(field.state, FAR.px, FAR.py, FAR.pw, FAR.ph)
    expect(field.status().keeperClock?.armed).toBe(true)
  })

  it('Pip’s touch opens the shutter for 240 f, one lamp for each second; a ghost on the dial does nothing', () => {
    const s = createKeeperState()
    startKeeperRound3(s)
    rulesSteps(s, KEEPER_THROW_ANNOUNCE_F + 20)
    // A ghost on the dial: no ring, the shutter stays shut, no shards called off.
    rulesSteps(s, 30, FAR, [{ x: KEEPER_DIAL_X, y: KEEPER_DIAL_Y, w: 32 }])
    expect(s.dialRings).toBe(0)
    expect(keeperShutterOpen(s)).toBe(false)
    expect(keeperDomeLit(s)).toBe(false)
    // Pip's touch: open for 240 f.
    stepKeeper(s, ON_DIAL.px, ON_DIAL.py, ON_DIAL.pw, ON_DIAL.ph)
    expect(s.dialRings).toBe(1)
    expect(keeperShutterOpen(s)).toBe(true)
    expect(keeperDomeLit(s)).toBe(true)
    expect(keeperShutterLeft(s)).toBe(KEEPER_SHUTTER_OPEN_F)
    expect(keeperShutterLamps(s)).toBe(KEEPER_SHUTTER_LAMPS)
    // One lamp out each second.
    const lamps = [keeperShutterLamps(s)]
    for (let i = 0; i < KEEPER_SHUTTER_OPEN_F - 1; i += 1) {
      stepKeeper(s, FAR.px, FAR.py, FAR.pw, FAR.ph)
      if ((i + 1) % 60 === 0) lamps.push(keeperShutterLamps(s))
    }
    expect(lamps).toEqual([4, 3, 2, 1])
    expect(keeperShutterOpen(s)).toBe(true)
    stepKeeper(s, FAR.px, FAR.py, FAR.pw, FAR.ph)
    expect(keeperShutterOpen(s)).toBe(false)
    expect(s.shutterCloses).toBe(1)
    expect(keeperDomeLit(s)).toBe(false)
    expect(keeperShutterLamps(s)).toBe(0)
    // The shutter closing with no hit: the wall falls and grows again in front of the Keeper.
    expect(s.phase).toBe('clock-reset')
    expect(s.wallOn).toBe(false)
  })

  it('the dial rings only while the wall stands between it and the Keeper, and not while the wall is melted', () => {
    const s = createKeeperState()
    startKeeperRound3(s)
    // Melt the wall by letting the search end.
    rulesSteps(s, KEEPER_THROW_ANNOUNCE_F + 154 + KEEPER_SEARCH_F)
    expect(s.phase).toBe('clock-reset')
    expect(s.wallOn).toBe(false)
    stepKeeper(s, ON_DIAL.px, ON_DIAL.py, ON_DIAL.pw, ON_DIAL.ph)
    expect(s.dialRings).toBe(0)
    expect(keeperShutterOpen(s)).toBe(false)
  })

  it('the shards stand 75 f after the wall stops when Pip is in the corner, in the 96 px corner; once the dial rings they do not come', () => {
    const s = createKeeperState()
    startKeeperRound3(s)
    const corner = { px: 40, py: 178, pw: 12, ph: 14 }
    rulesSteps(s, KEEPER_THROW_ANNOUNCE_F + 154, corner)
    expect(s.phase).toBe('clock-watch')
    expect(keeperStrikeAnnounce(s)).toBe(true)
    expect(keeperPipInCorner(s, corner.px, corner.pw)).toBe(true)
    rulesSteps(s, KEEPER_SHARD_ANNOUNCE_F - 1, corner)
    expect(keeperShardsUp(s)).toBe(false)
    rulesSteps(s, 1, corner)
    expect(keeperShardsUp(s)).toBe(true)
    expect(keeperHitsPlayer(s, corner.px, corner.py, corner.pw, corner.ph)).toBe(true)
    // 16 px high, 96 wide from the left rock to the stopped wall.
    expect(keeperHitsPlayer(s, 104, 178, 12, 14)).toBe(true)
    expect(keeperHitsPlayer(s, 116, 178, 12, 14)).toBe(false)
    rulesSteps(s, KEEPER_SHARD_UP_F, corner)
    expect(keeperShardsUp(s)).toBe(false)
    // The dial rung while the claw is up: the shards never come.
    const t = createKeeperState()
    startKeeperRound3(t)
    rulesSteps(t, KEEPER_THROW_ANNOUNCE_F + 154, corner)
    expect(keeperStrikeAnnounce(t)).toBe(true)
    rulesSteps(t, 40, corner)
    stepKeeper(t, ON_DIAL.px, ON_DIAL.py, ON_DIAL.pw, ON_DIAL.ph)
    expect(t.dialRings).toBe(1)
    expect(t.strikeFrame).toBe(-1)
    let shards = false
    for (let i = 0; i < 100; i += 1) {
      stepKeeper(t, corner.px, corner.py, corner.pw, corner.ph)
      if (keeperShardsUp(t)) shards = true
    }
    expect(shards).toBe(false)
  })

  it('landing on the shut dome: a clang, the bubble shows the dial, Pip is pushed off to the room and the wall falls and grows again in front of the Keeper', () => {
    const s = createKeeperState()
    startKeeperRound3(s)
    rulesSteps(s, KEEPER_THROW_ANNOUNCE_F + 100)
    const dome = keeperDomeCenterX(s)
    expect(dome).toBe(354)
    const px = dome - 6
    const feet = KEEPER_DOME_Y + 1
    expect(keeperDomeLit(s)).toBe(false)
    expect(keeperStrike(s, px, feet - 14, 12, 14, true, feet - 3)).toBe(false)
    const bump = keeperBump(s, px, feet - 14, 12, 14, true, feet - 3)
    expect(bump).toEqual({ vx: -2.25, vy: -2.5 })
    expect(s.clangs).toBe(1)
    expect(s.lastBump).toBe('lamp-dark')
    expect(s.dialBubble).toBeGreaterThan(0)
    expect(s.phase).toBe('clock-reset')
    expect(s.wallOn).toBe(false)
    // Pip walks through him to the front, then the wall grows again in front of the Keeper.
    const front = { px: 280, py: 178, pw: 12, ph: 14 }
    rulesSteps(s, 40, front)
    expect(s.wallOn).toBe(true)
    expect(s.wallX).toBe(296)
    expect(s.phase).toBe('clock-announce')
  })

  it('the bubble shows the dial until its first ring, and again while he waits with no wall for Pip to come back in front of him', () => {
    const s = createKeeperState()
    startKeeperRound3(s)
    for (let f = 0; f < KEEPER_THROW_ANNOUNCE_F + 60; f += 1) {
      rulesSteps(s, 1)
      expect(s.dialBubble, `f ${f}`).toBeGreaterThan(0)
    }
    stepKeeper(s, ON_DIAL.px, ON_DIAL.py, ON_DIAL.pw, ON_DIAL.ph)
    expect(s.dialRings).toBe(1)
    rulesSteps(s, 2)
    expect(s.dialBubble).toBe(0)
    // The shutter shuts with no hit; Pip stands behind him: no wall, and the bubble for as long as he stands there.
    const behind = { px: 350, py: 178, pw: 12, ph: 14 }
    for (let f = 0; s.phase !== 'clock-reset' && f < 1200; f += 1) rulesSteps(s, 1, behind)
    rulesSteps(s, 60, behind)
    for (let f = 0; f < 600; f += 1) {
      rulesSteps(s, 1, behind)
      expect(s.phase).toBe('clock-reset')
      expect(s.wallOn).toBe(false)
      expect(s.dialBubble).toBeGreaterThan(0)
    }
    rulesSteps(s, 60)
    expect(s.wallOn).toBe(true)
    expect(s.dialBubble).toBe(0)
  })

  it('the warp itself is never the hit: over the dome no ghost can be left, and from any other place beside him he must still jump', () => {
    // Pip stands behind him, so he waits; a ghost at `mid`, `up` px over the floor, then the dial with the wall up, and C held at once.
    const shortcut = (mid: number, up: number): { placed: boolean; hit: boolean } => {
      const { sim, field } = makeSim('small', mid - 6)
      const s = field.state
      const p = sim.player
      p.y = KEEPER_FLOOR_Y - up - p.h
      p.grounded = false
      stepSim(sim, { ...STILL, echoPressed: true, echoHeldF: 1 })
      if (sim.field.echoes.length === 0) return { placed: false, hit: false }
      p.x = ON_DIAL.px
      p.y = ON_DIAL.py
      p.vx = 0
      p.vy = 0
      p.grounded = false
      for (let i = 1; s.dialRings === 0 && i < 10; i += 1) stepSim(sim, { ...STILL, echoHeldF: 0 })
      expect(keeperShutterOpen(s)).toBe(true)
      for (let i = 1; i <= 90; i += 1) stepSim(sim, { ...STILL, echoPressed: i === 1, echoHeldF: i })
      return { placed: true, hit: s.hitsLanded > 4 }
    }
    let placed = 0
    let refused = 0
    for (let mid = 250; mid <= 350; mid += 2) {
      for (const up of [40, 52, 56, 64, 80]) {
        const r = shortcut(mid, up)
        expect(r.hit, `ghost at ${mid}, ${up} up`).toBe(false)
        if (r.placed) placed += 1
        else refused += 1
        if (mid <= 312) expect(r.placed, `ghost at ${mid}, ${up} up`).toBe(true)
      }
    }
    expect(placed).toBeGreaterThan(100)
    expect(refused).toBeGreaterThan(50)
  })

  it('a hit while the shutter is open: the shutter snaps shut, the wall falls and grows again, and Pip is thrown over the Keeper to the left, in front of the wall', () => {
    const s = createKeeperState()
    startKeeperRound3(s)
    rulesSteps(s, KEEPER_THROW_ANNOUNCE_F + 60)
    stepKeeper(s, ON_DIAL.px, ON_DIAL.py, ON_DIAL.pw, ON_DIAL.ph)
    rulesSteps(s, 5)
    expect(keeperDomeLit(s)).toBe(true)
    const dome = keeperDomeCenterX(s)
    const px = dome - 6
    const feet = KEEPER_DOME_Y + 1
    expect(keeperStrike(s, px, feet - 14, 12, 14, true, feet - 3)).toBe(true)
    expect(s.hp).toBe(1)
    expect(s.hitsLanded).toBe(5)
    expect(keeperDomeLit(s)).toBe(false)
    expect(s.phase).toBe('clock-reset')
    expect(keeperStrikeThrow(s)).toEqual({ vx: -4.5, vy: -3.0 })
    // The wall is melted and grows again at the Keeper's side once Pip is in front (left of 296).
    expect(s.wallOn).toBe(false)
    rulesSteps(s, 20, { px: 270, py: 170, pw: 12, ph: 14 })
    expect(s.wallOn).toBe(true)
    expect(s.wallX).toBe(296)
    expect(s.wallGrew).toBe(-1)
    // A second hit ends the fight.
    const t = createKeeperState()
    startKeeperRound3(t)
    t.hp = 1
    t.hitsLanded = 5
    rulesSteps(t, KEEPER_THROW_ANNOUNCE_F + 60)
    stepKeeper(t, ON_DIAL.px, ON_DIAL.py, ON_DIAL.pw, ON_DIAL.ph)
    rulesSteps(t, 5)
    expect(keeperStrike(t, px, feet - 14, 12, 14, true, feet - 3)).toBe(true)
    expect(t.hp).toBe(0)
    expect(t.phase).toBe('done')
    expect(t.endingFrame).toBe(-1)
  })

  it('a death in round 3 with no hit yet restarts round 3 from its start, the hits kept, rounds 1 and 2 not replayed', () => {
    const { sim, field } = makeSim('small', 40, true)
    const driver = new Driver(sim, field)
    // Stand in the corner: the wall stops, the claw goes up, the shards kill him.
    for (let i = 0; i < 1200 && sim.deaths === 0; i += 1) driver.step(STILL)
    expect(sim.deaths).toBe(1)
    expect(field.state.round).toBe(3)
    expect(field.state.hp).toBe(2)
    expect(field.state.hitsLanded).toBe(4)
    expect(field.state.phase).toBe('clock-announce')
    expect(field.state.wallX).toBe(296)
    expect(field.state.wallOn).toBe(true)
    expect(keeperDomeLit(field.state)).toBe(false)
    // The scripted player wins from here: round 3's two hits only.
    const player = new KeeperPlayer(36, true)
    for (let i = 0; i < 4000 && !sim.goalReached; i += 1) driver.play(player)
    expect(sim.goalReached).toBe(true)
    expect(field.state.hitsLanded).toBe(6)
    expect(sim.deaths).toBe(1)
  })

  it('a death in round 3 after the first hit keeps it: round 3 from its start, one hit left, rounds 1 and 2 not replayed', () => {
    const { sim, field } = makeSim('small', 176, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    for (let i = 0; i < 4000 && field.state.hitsLanded < 5; i += 1) driver.play(player)
    expect(field.state.hitsLanded).toBe(5)
    expect(field.state.hp).toBe(1)
    // Pip in the corner, away from the dial: the wall is thrown, stops at 112, the claw goes up and the
    // shards kill him.
    sim.player.x = 40
    sim.player.y = KEEPER_FLOOR_Y - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    for (let i = 0; i < 1500 && sim.deaths === 0; i += 1) driver.step(STILL)
    expect(sim.deaths).toBe(1)
    expect(field.state.round).toBe(3)
    expect(field.state.hp).toBe(1)
    expect(field.state.hitsLanded).toBe(5)
    expect(field.state.phase).toBe('clock-announce')
    expect(field.state.wallX).toBe(296)
    expect(field.state.wallOn).toBe(true)
    expect(keeperDomeLit(field.state)).toBe(false)
    // The scripted player wins from here: round 3's one hit left, six in all.
    const again = new KeeperPlayer(36, true)
    for (let i = 0; i < 6000 && !sim.goalReached; i += 1) driver.play(again)
    expect(sim.goalReached).toBe(true)
    expect(field.state.hitsLanded).toBe(6)
    expect(sim.deaths).toBe(1)
  })

  it('the goal stays sealed through round 3 until the last hit: standing on the goal cell does nothing', () => {
    const { sim, field } = makeSim('small', 352, true)
    for (let i = 0; i < 90; i += 1) stepSim(sim, { ...STILL, echoHeldF: 0 })
    expect(sim.goalReached).toBe(false)
    expect(field.state.phase).toBe('clock-throw')
  })
})

describe('round 3 in the real sim: the warp, the ghost and the wall', () => {
  it('a ghost under the wall refuses the warp and the ghost stays; once the wall passes it the warp fires and arrives behind the wall', () => {
    const { sim, field } = makeSim('small', 176, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    let ghostX = -1
    for (let i = 0; i < 160 && ghostX < 0; i += 1) {
      driver.step(player.next(viewOf(sim, field)))
      if (sim.field.echoes.length > 0) ghostX = sim.field.echoes[0].x + 16
    }
    expect(ghostX).toBeGreaterThanOrEqual(144)
    // Pip runs to the dial and touches it (the scripted player's own route).
    for (let i = 0; i < 300 && field.state.dialRings === 0; i += 1) {
      const k = player.next(viewOf(sim, field))
      // Never hold the Echo key here: the warp is timed by hand below.
      driver.step({ ...k, echoHeld: false, echoPressed: false })
    }
    expect(field.state.dialRings).toBe(1)
    expect(keeperShutterOpen(field.state)).toBe(true)
    // Hold C so the warp fires on the frame the wall's box is over the ghost's middle: wallX = ghostX - 8.
    const wallAt = (f: number): number => Math.max(KEEPER_R3_STOP_WALL_X, 296 - 1.2 * (f - KEEPER_THROW_ANNOUNCE_F))
    const fireFrame = Math.ceil(KEEPER_THROW_ANNOUNCE_F + (296 - (ghostX - 8)) / 1.2)
    expect(wallAt(fireFrame)).toBeLessThan(ghostX + 6)
    expect(wallAt(fireFrame) + KEEPER_WALL_W).toBeGreaterThan(ghostX - 6)
    const dialPipX = sim.player.x
    for (let f = sim.frames + 1; f <= fireFrame; f += 1) {
      const hold = f > fireFrame - 12
      stepSim(sim, { ...STILL, echoHeldF: hold ? 12 - (fireFrame - f) : 0, echoPressed: false })
    }
    expect(sim.frames).toBe(fireFrame)
    expect(sim.warpFired).toBe(true)
    expect(sim.warpRefused).toBe(true)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.player.x).toBeLessThan(field.state.wallX)
    expect(dialPipX).toBeLessThan(field.state.wallX)
    // Let go, then hold again once the wall has passed the ghost: the warp fires and arrives behind the wall.
    stepSim(sim, { ...STILL, echoHeldF: 0 })
    const passFrame = Math.ceil(KEEPER_THROW_ANNOUNCE_F + (296 - (ghostX - 32)) / 1.2) + 1
    let warpedAt = -1
    for (let f = sim.frames + 1; f <= passFrame + 16 && warpedAt < 0; f += 1) {
      const hold = f > passFrame && f <= passFrame + 12
      stepSim(sim, { ...STILL, echoHeldF: hold ? f - passFrame : 0, echoPressed: false })
      if (sim.warpFired && !sim.warpRefused) warpedAt = sim.frames
    }
    expect(warpedAt).toBeGreaterThan(passFrame)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.player.x).toBeGreaterThan(field.state.wallX + KEEPER_WALL_W)
    expect(keeperDomeLit(field.state)).toBe(true)
  })
})

describe('round 3 in the real sim: warped before the dial, and the dome under the shutter', () => {
  it('warped back behind the wall without ringing the dial: landing on the shut dome is a clang, the bubble shows the dial, Pip is pushed off unharmed, the wall falls and grows again in front of the Keeper', () => {
    const { sim, field } = makeSim('small', 176, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    let ghostX = -1
    for (let i = 0; i < 60 && ghostX < 0; i += 1) {
      driver.step(player.next(viewOf(sim, field)))
      if (sim.field.echoes.length > 0) ghostX = sim.field.echoes[0].x + 16
    }
    expect(ghostX).toBeGreaterThanOrEqual(144)
    // Walk under the dial and stand there: on the floor nothing touches the dial. Wait for the wall to pass the ghost.
    for (let i = 0; i < 400; i += 1) {
      const s = field.state
      if (s.wallX + KEEPER_WALL_W <= ghostX - 16 && s.wallOn) break
      driver.step(sim.player.x > 100 ? { ...STILL, left: true, sprint: true } : STILL)
    }
    expect(field.state.dialRings).toBe(0)
    expect(field.state.wallX + KEEPER_WALL_W).toBeLessThanOrEqual(ghostX - 16)
    // Hold the Echo key: the warp fires behind the wall, beside the Keeper, with the dial never rung.
    for (let i = 1; i <= 12; i += 1) stepSim(sim, { ...STILL, echoHeldF: i })
    expect(sim.warpFired).toBe(true)
    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.player.x).toBeGreaterThan(field.state.wallX + KEEPER_WALL_W)
    expect(keeperDomeLit(field.state)).toBe(false)
    // Jump onto the shut dome: a clang, the bubble shows the dial, no hit, no hurt.
    const clangsBefore = field.state.clangs
    const hitsBefore = field.state.hitsLanded
    let clangAt = -1
    let holding = false
    let jumpAt = -1
    for (let i = 0; i < 300 && clangAt < 0; i += 1) {
      const v = viewOf(sim, field)
      const center = v.px + v.pw / 2
      const d = v.domeX - center
      if (holding && v.grounded && sim.frames > jumpAt + 2) holding = false
      const jumpNow = v.grounded && !holding && Math.abs(d) <= Math.max(30, Math.abs(v.vx) * 30)
      if (jumpNow) {
        holding = true
        jumpAt = sim.frames
      }
      const want = d - (v.vx * Math.abs(v.vx)) / (2 * 0.09375)
      const go = Math.abs(want) > 3
      driver.step({ ...STILL, left: go && want < 0, right: go && want > 0, jump: jumpNow || holding, jumpPressed: jumpNow, sprint: true })
      if (field.state.clangs > clangsBefore) clangAt = sim.frames
    }
    expect(clangAt).toBeGreaterThan(0)
    expect(field.state.lastBump).toBe('lamp-dark')
    expect(field.state.dialBubble).toBeGreaterThan(0)
    expect(field.state.hitsLanded).toBe(hitsBefore)
    expect(sim.deaths).toBe(0)
    expect(sim.power).toBe('small')
    expect(field.status().sprites?.some((sp) => sp.name === 'keeper-bubble-dial')).toBe(true)
    // Pushed off unharmed, the wall falls and grows again in front of the Keeper once Pip walks in front of it.
    expect(field.state.phase).toBe('clock-reset')
    expect(field.state.wallOn).toBe(false)
    let grew = false
    for (let i = 0; i < 160 && !grew; i += 1) {
      driver.step({ ...STILL, left: true })
      if (field.state.wallOn && field.state.wallX === 296) grew = true
    }
    expect(grew).toBe(true)
    expect(field.state.hitsLanded).toBe(4)
    expect(sim.deaths).toBe(0)
  })
})

describe('the end: in plain shapes and short, the results wait for it', () => {
  it('the last hit starts it; dome cracked, light left to right, armour falls, a small mole, he bows, the exit opens; stepEnding ends only at the end', () => {
    const { sim, field } = makeSim('small', 176, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    for (let i = 0; i < 4000 && !sim.goalReached; i += 1) driver.play(player)
    expect(sim.goalReached).toBe(true)
    expect(field.state.phase).toBe('done')
    expect(field.status().endingFrame).toBe(-1)
    expect(field.status().endingKind).toBe('keeper')
    // beginEnding starts the end scene, as the shell does on the last hit.
    field.beginEnding?.()
    expect(field.status().endingFrame).toBe(0)
    expect(field.defeated()).toBe(true)
    const lightX: number[] = []
    let sawCrack = false
    let sawArmorFalling = false
    let sawArmorGrounded = false
    let sawMole = false
    let sawBow = false
    let sawSeal = false
    let sawOpen = false
    const cues: (string | null)[] = []
    let frames = 0
    while (field.stepEnding?.() === true) {
      frames += 1
      const f = field.status().endingFrame ?? -1
      const sprites = field.status().sprites ?? []
      for (const sp of sprites) {
        // Every drawn sprite is exactly its mask.
        // He himself is no mask; `keeper-art.test.ts` measures his picture.
        if (sp.name === 'keeper-body') continue
        const size = maskSize(animation(sp.name).frames[sp.frame ?? 0])
        expect(size, `${sp.name}[${sp.frame ?? 0}]`).toEqual({ w: sp.w, h: sp.h })
      }
      if (f < KEEPER_ENDING_CRACK_F) sawCrack = sprites.some((sp) => sp.name === 'keeper-dome-cracked')
      const light = sprites.find((sp) => sp.name === 'keeper-light')
      if (light !== undefined) lightX.push(light.x)
      if (sprites.some((sp) => sp.name === 'keeper-armor' && sp.y < KEEPER_FLOOR_Y - KEEPER_ARMOR_H)) sawArmorFalling = true
      if (sprites.filter((sp) => sp.name === 'keeper-armor' && sp.y === KEEPER_FLOOR_Y - KEEPER_ARMOR_H).length === 8) sawArmorGrounded = true
      if (f >= KEEPER_ENDING_MOLE_F && f < KEEPER_ENDING_BOW_F) {
        sawMole = sprites.some((sp) => sp.name === 'keeper-mole')
        expect(sprites.some((sp) => sp.name === 'keeper-body')).toBe(false)
      }
      if (f >= KEEPER_ENDING_BOW_F && f < KEEPER_ENDING_EXIT_F) sawBow = sprites.some((sp) => sp.name === 'keeper-mole-bow')
      if (f < KEEPER_ENDING_EXIT_F) sawSeal = sprites.some((sp) => sp.name === 'keeper-exit-seal')
      if (f >= KEEPER_ENDING_EXIT_F) sawOpen = sprites.some((sp) => sp.name === 'keeper-exit-open' && sp.x === KEEPER_EXIT_X)
      const cue = keeperEndingCue(f)
      if (cue !== null) cues.push(cue)
    }
    expect(field.status().endingFrame).toBe(KEEPER_ENDING_F)
    expect(frames).toBe(KEEPER_ENDING_F - 1)
    // The door opens at frame 190 as before; the open exit then stays on screen 150 frames before the results.
    expect(KEEPER_ENDING_EXIT_F).toBe(190)
    expect(KEEPER_ENDING_F - KEEPER_ENDING_EXIT_F).toBe(KEEPER_ENDING_OPEN_F)
    expect(KEEPER_ENDING_OPEN_F).toBe(150)
    expect(sawCrack).toBe(true)
    // The light runs from left to right: strictly increasing x, from the left rock to the right.
    expect(lightX.length).toBeGreaterThan(50)
    for (let i = 1; i < lightX.length; i += 1) expect(lightX[i]).toBeGreaterThanOrEqual(lightX[i - 1])
    expect(lightX[0]).toBeLessThan(40)
    expect(lightX[lightX.length - 1]).toBeGreaterThan(340)
    expect(lightX.length).toBe(KEEPER_ENDING_LIGHT_F)
    expect(sawArmorFalling).toBe(true)
    expect(sawArmorGrounded).toBe(true)
    expect(sawMole).toBe(true)
    expect(sawBow).toBe(true)
    expect(sawSeal).toBe(true)
    expect(sawOpen).toBe(true)
    expect(cues).toEqual(['fists-slam', 'fists-lamp-on', 'fists-step', 'fists-step', 'goal'])
    // stepEnding is done: the results screen comes now.
    expect(field.stepEnding?.()).toBe(false)
  })

  it('Pip stands clear of the small mole from the moment the armour is off until the exit opens', () => {
    const { sim, field } = makeSim('small', 176, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    for (let i = 0; i < 4000 && !sim.goalReached; i += 1) driver.play(player)
    expect(sim.goalReached).toBe(true)
    const map = parseLevel(LEVEL_ROWS)
    field.beginEnding?.()
    let armourOffAt = -1
    let checked = 0
    while (field.stepEnding?.() === true) {
      const f = field.status().endingFrame ?? -1
      stepPlayer(sim.player, keeperEndingInput(f), map)
      const sprites = field.status().sprites ?? []
      const armourOnFloor = sprites.filter((sp) => sp.name === 'keeper-armor' && sp.y === KEEPER_FLOOR_Y - KEEPER_ARMOR_H).length === 8
      if (armourOnFloor && armourOffAt < 0) armourOffAt = f
      const mole = sprites.find((sp) => sp.name === 'keeper-mole' || sp.name === 'keeper-mole-bow')
      if (mole !== undefined) expect(mole.x).toBe(field.state.bodyX + KEEPER_MOLE_DX + (f >= KEEPER_ENDING_EXIT_F ? 4 : 0))
      const moleX = mole?.x ?? field.state.bodyX + KEEPER_MOLE_DX
      if (armourOffAt >= 0 && f < KEEPER_ENDING_EXIT_F) {
        // Both stand on the floor, Pip to the left of the mole with a clear gap between their boxes.
        expect(sim.player.grounded, `frame ${f}`).toBe(true)
        expect(moleX - (sim.player.x + PLAYER_W), `frame ${f}`).toBeGreaterThanOrEqual(8)
        expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(moleX - 8)
        checked += 1
      }
    }
    // The armour is off well before the mole appears, and every frame from then to the exit is clear.
    expect(armourOffAt).toBeGreaterThan(0)
    expect(armourOffAt).toBeLessThan(KEEPER_ENDING_MOLE_F)
    expect(checked).toBe(KEEPER_ENDING_EXIT_F - armourOffAt)
    expect(field.state.bodyX + KEEPER_MOLE_DX - (sim.player.x + PLAYER_W)).toBeGreaterThanOrEqual(8)
    expect(KEEPER_MOLE_W).toBeGreaterThan(0)
  })

  it('the player keeps control of Pip through the end scene; an idle player still steps left clear of the mole', () => {
    const idle = keeperEndingInput(KEEPER_ENDING_CRACK_F, { left: false, right: false, jump: false, jumpPressed: false, sprint: false })
    expect(idle.left).toBe(true)
    const after = keeperEndingInput(KEEPER_ENDING_CRACK_F + 20)
    expect(after.left).toBe(false)
    // Holding right steers Pip right: the scene does not take the player's control.
    const steering = keeperEndingInput(KEEPER_ENDING_CRACK_F, { left: false, right: true, jump: true, jumpPressed: true, sprint: true })
    expect(steering).toEqual({ left: false, right: true, jump: true, jumpPressed: true, sprint: true })
    const jumping = keeperEndingInput(0, { left: false, right: false, jump: true, jumpPressed: true, sprint: false })
    expect(jumping.jump).toBe(true)
    expect(jumping.jumpPressed).toBe(true)
    expect(jumping.left).toBe(false)
  })

  it('a skip shortens the end scene to the bow and the exit, never past them', () => {
    const { sim, field } = makeSim('small', 176, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    for (let i = 0; i < 4000 && !sim.goalReached; i += 1) driver.play(player)
    field.beginEnding?.()
    expect(field.stepEnding?.(true)).toBe(true)
    expect(field.status().endingFrame).toBe(KEEPER_ENDING_BOW_F)
    while (field.stepEnding?.(true) === true) {
      // the bow and the exit, then the end
    }
    expect(field.status().endingFrame).toBe(KEEPER_ENDING_F)
  })
})

void keeperBodyFrame
void KEEPER_SHUTTER_LAMPS
