import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import {
  createKeeperState,
  keeperDomeCenterX,
  keeperDomeLit,
  keeperShardsUp,
  keeperStrikeAnnounce,
  stepKeeper,
  KEEPER_FLOOR_Y,
  KEEPER_PUSH_ANNOUNCE_F,
  KEEPER_SEARCH_F,
  KEEPER_SHARD_ANNOUNCE_F,
  KEEPER_SHARD_UP_F,
  KEEPER_WALL_W,
  type KeeperState,
} from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import { KeeperPlayer, type KeeperKeys, type KeeperView } from './keeper-player.ts'

const STILL: KeeperKeys = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }

function phaseOf(state: KeeperState): KeeperState['phase'] {
  return state.phase
}

function steps(state: KeeperState, n: number, pip = { px: 24, py: 178, pw: 12, ph: 14 }): void {
  for (let i = 0; i < n; i += 1) stepKeeper(state, pip.px, pip.py, pip.pw, pip.ph, [])
}

function makeSim(tier: 'small' | 'super', x0: number, round2 = false): { sim: SimState; field: KeeperField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  const h = heightOf(tier)
  sim.player = createPlayer(x0, KEEPER_FLOOR_Y - h, h)
  sim.power = tier
  if (round2) field.setPhase?.(1)
  return { sim, field }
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

describe('the shard clock holds the promised numbers themselves', () => {
  it('the claw is up 75 frames and the shards stand 8, not the constants read back', () => {
    const s = createKeeperState()
    steps(s, KEEPER_PUSH_ANNOUNCE_F)
    while (phaseOf(s) === 'push') steps(s, 1)
    steps(s, KEEPER_SEARCH_F + 80)
    steps(s, KEEPER_PUSH_ANNOUNCE_F)
    while (phaseOf(s) === 'push') steps(s, 1)
    expect(s.phase).toBe('search')
    let announce = 0
    let up = 0
    for (let i = 0; i < 200; i += 1) {
      if (keeperStrikeAnnounce(s)) announce += 1
      else if (keeperShardsUp(s)) up += 1
      else if (announce > 0 && up > 0) break
      steps(s, 1)
    }
    expect(announce).toBe(75)
    expect(up).toBe(8)
    expect(KEEPER_SHARD_ANNOUNCE_F).toBe(75)
    expect(KEEPER_SHARD_UP_F).toBe(8)
  })
})

describe('the interlude’s demo cage is drawn, not solid', () => {
  it('Pip walks straight through where the mushroom cage walls stand: they never block or push him', () => {
    const { sim, field } = makeSim('small', 176)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    for (let i = 0; i < 2000 && field.state.phase !== 'interlude'; i += 1) driver.step(player.next(viewOf(sim, field)))
    expect(field.state.phase).toBe('interlude')
    // Wait for the demo cage's walls to stand at their full height (drawn, never solid).
    for (let i = 0; i < 80 && !(field.state.cageOn && field.state.cageH >= 128); i += 1) driver.step(STILL)
    expect(field.state.phase).toBe('interlude')
    expect(field.state.cageOn).toBe(true)
    expect(field.state.cageH).toBe(128)
    expect(field.walls![0].box.w).toBe(0)
    expect(field.walls![1].box.w).toBe(0)
    // The left cage wall stands at 192 - 40 = 152..168 while the demo plays.
    sim.player.x = 140
    sim.player.y = KEEPER_FLOOR_Y - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    for (let i = 0; i < 40; i += 1) driver.step({ ...STILL, right: true, sprint: true })
    expect(field.state.phase).toBe('interlude')
    expect(sim.player.x).toBeGreaterThan(168)
  })
})

describe('the boss wall is in the warp’s own list', () => {
  it('still refuses the warp while Pip stands inside the wall: the wall refuses even when it is left out of his solids', () => {
    const { sim, field } = makeSim('small', 290)
    const driver = new Driver(sim, field)
    // Leave the ghost at the top of the jump: its 32 px platform covers the wall's left face.
    driver.step({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 0; i < 21; i += 1) driver.step({ ...STILL, jump: true })
    driver.step({ ...STILL, jump: true, echoPressed: true, echoHeld: true })
    expect(sim.field.echoes).toHaveLength(1)
    const ghost = sim.field.echoes[0]
    const s = field.state
    expect(ghost.x < s.wallX + KEEPER_WALL_W && ghost.x + ghost.w > s.wallX).toBe(true)
    // Pip inside the wall: the wall is not solid to him this frame (the sim leaves it out of his
    // solids so it never squeezes him), so only the warp's own list can refuse the warp.
    sim.player.x = s.wallX + 2
    sim.player.y = KEEPER_FLOOR_Y - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    let refusedAny = false
    for (let i = 0; i < 12; i += 1) {
      driver.step({ ...STILL, echoPressed: i === 0, echoHeld: true })
      if (sim.warpRefused) refusedAny = true
    }
    expect(refusedAny).toBe(true)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.player.x).toBeLessThan(s.wallX + KEEPER_WALL_W)
  })
})
