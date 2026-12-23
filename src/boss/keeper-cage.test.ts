import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { PLAYER_W, SMALL_H } from '../physics/constants.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import {
  keeperCageLeftX,
  keeperCageRightX,
  keeperDomeCenterX,
  keeperDomeLit,
  keeperShardsUp,
  keeperStrikeAnnounce,
  KEEPER_FLOOR_Y,
  KEEPER_WALL_W,
} from './keeper.ts'
import { KEEPER_CAGE_BROKEN } from '../render/art/keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import { KeeperPlayer, type KeeperKeys, type KeeperView } from './keeper-player.ts'

const STILL: KeeperKeys = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }

function steer(px: number, pw: number, vx: number, target: number): { left: boolean; right: boolean } {
  const want = target - (px + pw / 2) - (vx * Math.abs(vx)) / (2 * 0.09375)
  const go = Math.abs(want) > 1.5
  return { left: go && want < 0, right: go && want > 0 }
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

describe('round 2: the hammer stuck in an empty cage breaks the cage', () => {
  it('while the hammer is still coming the cage is as solid as before; from the stuck frame the walls are gone and only low splinters are drawn', () => {
    const { sim, field } = makeSim('small', 254, true)
    const driver = new Driver(sim, field)
    const player = new KeeperPlayer(36, true)
    let sawHammerCage = false
    let sawStuck = false
    for (let i = 0; i < 900 && !sawStuck; i += 1) {
      const k = player.next(viewOf(sim, field))
      driver.step(k)
      const s = field.state
      const sprites = field.status().sprites ?? []
      if (s.phase === 'hammer-up' || s.phase === 'hammer-down') {
        expect(field.walls![0].box.w).toBe(KEEPER_WALL_W)
        expect(field.walls![0].box.h).toBe(128)
        expect(field.walls![1].box.w).toBe(KEEPER_WALL_W)
        expect(sprites.filter((sp) => sp.name.startsWith('keeper-cage-wall'))).toHaveLength(2)
        expect(sprites.filter((sp) => sp.name === 'keeper-cage-broken')).toHaveLength(0)
        sawHammerCage = true
      }
      if (s.phase === 'stuck') {
        sawStuck = true
        // Both walls are no longer solid: no box for Pip, for the warp, or for a ghost.
        expect(field.walls![0].box.w).toBe(0)
        expect(field.walls![0].box.h).toBe(0)
        expect(field.walls![1].box.w).toBe(0)
        expect(field.walls![1].box.h).toBe(0)
        // Drawn as one picture of low splinters where the cage stood, not as walls.
        const broken = sprites.filter((sp) => sp.name === 'keeper-cage-broken')
        expect(broken).toHaveLength(1)
        expect(broken[0].h).toBeLessThanOrEqual(SMALL_H)
        expect(broken[0].y).toBe(KEEPER_FLOOR_Y - broken[0].h)
        expect(broken[0].x).toBe(keeperCageLeftX(s.ringX))
        expect(broken[0].x + broken[0].w).toBe(keeperCageRightX(s.ringX) + KEEPER_WALL_W)
        expect([KEEPER_CAGE_BROKEN[0].length, KEEPER_CAGE_BROKEN.length]).toEqual([broken[0].w, broken[0].h])
        expect(sprites.filter((sp) => sp.name.startsWith('keeper-cage-wall'))).toHaveLength(0)
        expect(sprites.some((sp) => sp.name === 'keeper-hammer')).toBe(true)
      }
    }
    expect(sawHammerCage).toBe(true)
    expect(sawStuck).toBe(true)
  })

  it('after the blow a ghost left across the broken wall warps through: the walls no longer refuse it', () => {
    // Ghost at 38, bait 138: the stuck dome is at 220 and the broken walls stood at 114 and 162.
    const { sim, field } = makeSim('small', 38 - 6, true)
    const driver = new Driver(sim, field)
    let jump = -1
    let closedFrame = -1
    let hold = 0
    let warpedOut = false
    for (let i = 0; i < 900 && !warpedOut; i += 1) {
      const s = field.state
      const mid = sim.player.x + PLAYER_W / 2
      let k = STILL
      if (s.phase === 'cage-wait') {
        if (jump >= 0) {
          jump += 1
          const press = jump === 22
          k = { ...STILL, jump: jump <= 22, echoPressed: press, echoHeld: press }
        } else if (sim.player.grounded && Math.abs(sim.player.vx) < 0.5) {
          jump = 0
          k = { ...STILL, jump: true, jumpPressed: true }
        }
      } else if (s.phase === 'ring-follow' || s.phase === 'ring-fade') {
        if (Math.abs(mid - 138) > 2 || Math.abs(sim.player.vx) > 0.5) k = { ...STILL, ...steer(sim.player.x, PLAYER_W, sim.player.vx, 138), sprint: true }
      } else if (s.phase === 'ring-stay' || s.phase === 'cage-rise') {
        if (Math.abs(mid - s.ringX) > 4) k = { ...STILL, ...steer(sim.player.x, PLAYER_W, sim.player.vx, s.ringX) }
      } else if (s.phase === 'hammer-up') {
        if (closedFrame < 0) closedFrame = sim.frames
        if (hold > 0) {
          if (sim.field.echoes.length === 0) {
            warpedOut = true
            hold = 0
          } else if (hold < 12) {
            hold += 1
            k = { ...STILL, echoHeld: true }
          } else {
            hold = 0
          }
        } else if (sim.frames >= closedFrame + 36) {
          hold = 1
          k = { ...STILL, echoHeld: true }
        }
      }
      driver.step(k)
    }
    expect(warpedOut).toBe(true)
    // Wait for the blow: the hammer is stuck and the cage broken.
    for (let i = 0; i < 200 && field.state.phase !== 'stuck'; i += 1) driver.step(STILL)
    expect(field.state.phase).toBe('stuck')
    const ring = field.state.ringX
    const leftWallX = keeperCageLeftX(ring)
    // Stand beside where the left wall stood and leave a ghost whose platform covers it.
    sim.player.x = leftWallX - 12
    sim.player.y = KEEPER_FLOOR_Y - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    driver.step({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 0; i < 21; i += 1) driver.step({ ...STILL, jump: true })
    driver.step({ ...STILL, jump: true, echoPressed: true, echoHeld: true })
    expect(sim.field.echoes).toHaveLength(1)
    const ghost = sim.field.echoes[0]
    expect(ghost.x < leftWallX + KEEPER_WALL_W && ghost.x + ghost.w > leftWallX).toBe(true)
    const arrivalX = ghost.x + 10
    for (let i = 0; i < 12; i += 1) driver.step({ ...STILL, echoPressed: i === 0, echoHeld: true })
    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.player.x).toBeCloseTo(arrivalX, 6)
    expect(field.state.phase).toBe('stuck')
  })

  it('a cage closed on nothing keeps its walls standing (only the empty blow breaks them)', () => {
    const { sim, field } = makeSim('small', 254, true)
    const driver = new Driver(sim, field)
    let jump = -1
    for (let i = 0; i < 600 && field.state.phase !== 'scratch'; i += 1) {
      let k = STILL
      if (field.state.phase === 'cage-wait') {
        if (jump >= 0) {
          jump += 1
          const press = jump === 22
          if (press) jump = -1000
          k = { ...STILL, jump: jump <= 22 || jump === -999, jumpPressed: jump === 1, echoPressed: press, echoHeld: press }
        } else if (sim.player.grounded) {
          jump = 0
          k = { ...STILL, jump: true, jumpPressed: true }
        }
      } else if (field.state.phase === 'ring-follow' || field.state.phase === 'ring-fade' || field.state.phase === 'ring-stay' || field.state.phase === 'cage-rise') {
        k = { ...STILL, left: true, sprint: true }
      }
      driver.step(k)
    }
    expect(field.state.phase).toBe('scratch')
    expect(field.walls![0].box.w).toBe(KEEPER_WALL_W)
    expect(field.walls![1].box.w).toBe(KEEPER_WALL_W)
    const sprites = field.status().sprites ?? []
    expect(sprites.filter((sp) => sp.name.startsWith('keeper-cage-wall'))).toHaveLength(2)
    expect(sprites.filter((sp) => sp.name === 'keeper-cage-broken')).toHaveLength(0)
  })
})

describe('round 2: both scripted players win, walking away from the middle and towards it', () => {
  it('as Small and as Super, 0.6 s reaction, from every 10 px across the room: both win the whole fight, every stuck opening a hit, no death', () => {
    const starts: number[] = []
    for (let x0 = 26; x0 <= 340; x0 += 10) starts.push(x0)
    const report: string[] = []
    for (const toward of [false, true]) {
      for (const tier of ['small', 'super'] as const) {
        let won = 0
        let deaths = 0
        const fails: string[] = []
        for (const x0 of starts) {
          const { sim, field } = makeSim(tier, x0, true)
          const driver = new Driver(sim, field)
          const player = new KeeperPlayer(36, true, 22, toward)
          let stucks = 0
          let hitsInStuck = 0
          let prevPhase = ''
          let prevRound: number = 2
          let prevHits = field.state.hitsLanded
          for (let i = 0; i < 6000 && !sim.goalReached; i += 1) {
            driver.step(player.next(viewOf(sim, field)))
            const s = field.state
            if (prevRound === 2) {
              if (s.phase === 'stuck' && prevPhase !== 'stuck') stucks += 1
              if (s.hitsLanded > prevHits && prevPhase === 'stuck') hitsInStuck += 1
            }
            prevPhase = s.phase
            prevRound = s.round
            prevHits = s.hitsLanded
          }
          deaths += sim.deaths
          if (sim.goalReached && field.state.hitsLanded === 6 && hitsInStuck === stucks && stucks === 2) won += 1
          else fails.push(`x0 ${x0}: round ${field.state.round} ${field.state.phase} hits ${field.state.hitsLanded}, stucks ${stucks}, hits in the stuck opening ${hitsInStuck}`)
        }
        report.push(`${toward ? 'towards' : 'away'} the middle ${tier}: ${won}/${starts.length}, deaths ${deaths}`)
        expect(fails, fails.slice(0, 4).join('; ')).toEqual([])
        expect(won).toBe(starts.length)
        expect(deaths).toBe(0)
      }
    }
    console.log(`keeper round 2 both players: ${report.join(' | ')}`)
  }, 120000)
})

