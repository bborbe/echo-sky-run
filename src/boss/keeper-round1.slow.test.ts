import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import {
  keeperDomeCenterX,
  keeperDomeLit,
  keeperShardsUp,
  keeperStrikeAnnounce,
  KEEPER_DOME_Y,
  KEEPER_FLOOR_Y,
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
  round1Warp: number[]
  round1Dome: number[]
  round2Warp: number[]
  round2Dome: number[]
}

/** Play the whole fight (round 1, the interlude, round 2) with the scripted player from `x0`. */
function scriptedFight(x0: number, tier: 'small' | 'super', react: number): Outcome {
  const { sim, field } = makeSim(tier, x0)
  const driver = new Driver(sim, field)
  const player = new KeeperPlayer(react, true)
  let lastPhase = ''
  let searchStart = -1
  let placement = -1
  let warpFiredBefore = false
  let wallsUpAt = -1
  let impactAt = -1
  let round2Placement = -1
  let stuckAt = -1
  let hitBefore = 0
  const round1Warp: number[] = []
  const round1Dome: number[] = []
  const round2Warp: number[] = []
  const round2Dome: number[] = []
  for (let i = 0; i < 4000 && !sim.goalReached; i++) {
    const hitsBefore = field.state.hitsLanded
    const echoesBefore = sim.field.echoes.length
    driver.play(player)
    const s = field.state
    if (s.round === 1) {
      if (s.phase === 'search' && lastPhase === 'push') searchStart = sim.frames
      if (sim.field.echoes.length > echoesBefore) placement = sim.frames
      if (sim.warpFired && !warpFiredBefore && !sim.warpRefused) {
        const shardsAt = searchStart >= 0 ? searchStart + 75 : Infinity
        const expiry = placement >= 0 ? placement + 240 : Infinity
        round1Warp.push(Math.min(shardsAt, expiry) - sim.frames)
      }
      if (s.hitsLanded > hitsBefore) {
        const openingEnd = (searchStart >= 0 ? searchStart : sim.frames) + 180
        round1Dome.push(openingEnd - sim.frames)
      }
      if (s.phase === 'turn' || s.phase === 'interlude') searchStart = -1
    } else {
      if (sim.field.echoes.length > echoesBefore) round2Placement = sim.frames
      if (wallsUpAt < 0 && s.phase === 'hammer-up') {
        wallsUpAt = sim.frames
        impactAt = wallsUpAt + 100
      }
      if (sim.warpFired && !warpFiredBefore && !sim.warpRefused) {
        const lim = Math.min(impactAt > 0 ? impactAt : Infinity, round2Placement > 0 ? round2Placement + 240 : Infinity)
        round2Warp.push(lim - sim.frames)
      }
      if (s.phase === 'stuck' && stuckAt < 0) stuckAt = sim.frames
      if (s.hitsLanded > hitsBefore) {
        // The opening runs 240 f from the blow (the stuck frame).
        round2Dome.push((stuckAt > 0 ? stuckAt : sim.frames) + 240 - sim.frames)
        stuckAt = -1
      }
      if (s.phase === 'cage-wait') {
        wallsUpAt = -1
        impactAt = -1
        stuckAt = -1
      }
    }
    warpFiredBefore = sim.warpFired
    hitBefore = s.hitsLanded
    lastPhase = s.phase
  }
  void hitBefore
  return { win: sim.goalReached, frames: sim.frames, deaths: sim.deaths, round1Warp, round1Dome, round2Warp, round2Dome }
}

const stat = (a: number[]): string => {
  if (a.length === 0) return 'none'
  const s = [...a].sort((x, y) => x - y)
  return `min ${s[0]} median ${s[s.length >> 1]} max ${s[s.length - 1]} (n ${s.length})`
}

describe('the scripted player clears round 1 and round 2', () => {
  it('as Small and as Super, with 0.6 s and 1 s of reaction, from at least 100 start places', () => {
    const starts: number[] = []
    for (let x0 = 163; x0 <= 284; x0 += 1) starts.push(x0)
    expect(starts.length).toBeGreaterThanOrEqual(100)
    for (const tier of ['small', 'super'] as const) {
      for (const react of [36, 60]) {
        const r1w: number[] = []
        const r1d: number[] = []
        const r2w: number[] = []
        const r2d: number[] = []
        let wins = 0
        let deaths = 0
        for (const x0 of starts) {
          const o = scriptedFight(x0, tier, react)
          if (o.win) wins += 1
          deaths += o.deaths
          r1w.push(...o.round1Warp)
          r1d.push(...o.round1Dome)
          r2w.push(...o.round2Warp)
          r2d.push(...o.round2Dome)
        }
        console.log(
          `keeper ${tier} react ${react} (${react / 60} s): ${wins}/${starts.length} start places won the fight, deaths ${deaths}; ` +
            `round 1 warp ${stat(r1w)} | dome ${stat(r1d)} || round 2 warp ${stat(r2w)} | dome ${stat(r2d)}`,
        )
        expect(wins, `${tier} react ${react}`).toBe(starts.length)
        expect(deaths).toBe(0)
        expect(Math.min(...r1w)).toBeGreaterThan(0)
        expect(Math.min(...r1d)).toBeGreaterThan(0)
        expect(Math.min(...r2w)).toBeGreaterThan(0)
        expect(Math.min(...r2d)).toBeGreaterThan(0)
      }
    }
  }, 1_800_000)
})

/** True while Pip's box overlaps the Keeper's wall box (the wall is on). */
function insideWall(sim: SimState, field: KeeperField): boolean {
  const s = field.state
  if (!s.wallOn) return false
  const p = sim.player
  return p.x + PLAYER_W > s.wallX + 1e-6 && p.x < s.wallX + KEEPER_WALL_W - 1e-6 && p.y + p.h > 64 && p.y < KEEPER_FLOOR_Y
}

function insideTile(sim: SimState): boolean {
  const p = sim.player
  return overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, sim.map)
}

describe('the turn', () => {
  it('Pip at every place while the wall melts and grows: never hurt, squeezed, stuck or inside the wall, and no second hit without a warp', () => {
    const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }
    // Every 4 px of the floor, at four heights: standing, at the dome's height, above his head, mid-air.
    const places: { x: number; feet: number }[] = []
    for (let x = 16; x <= 356; x += 4) {
      places.push({ x, feet: KEEPER_FLOOR_Y })
      places.push({ x, feet: KEEPER_DOME_Y })
      places.push({ x, feet: 104 })
      places.push({ x, feet: 120 })
    }
    for (const tier of ['small', 'super'] as const) {
      const h = heightOf(tier)
      for (const place of places) {
        // The real hit: the scripted player lands it, then Pip is put at this place as the turn begins.
        const { sim, field } = makeSim(tier, 194)
        const driver = new Driver(sim, field)
        const player = new KeeperPlayer(36, true)
        for (let i = 0; i < 600 && field.state.hitsLanded === 0; i++) driver.play(player)
        expect(field.state.hitsLanded).toBe(1)
        expect(field.state.phase).toBe('turn')
        sim.player.x = place.x
        sim.player.y = place.feet - h
        sim.player.vx = 0
        sim.player.vy = 0
        sim.player.grounded = false
        const deaths = sim.deaths
        const power = sim.power
        const invuln = sim.invuln
        // Through the whole turn (the wall melts at once and grows half-way, or waits for Pip), no input.
        for (let i = 0; i < 200 && field.state.phase === 'turn'; i++) {
          driver.step(still)
          expect(insideWall(sim, field), `${tier} at x ${place.x}, feet ${place.feet}: inside the wall`).toBe(false)
          expect(insideTile(sim), `${tier} at x ${place.x}, feet ${place.feet}: inside a tile`).toBe(false)
          expect(sim.deaths, `${tier} at x ${place.x}, feet ${place.feet}: died`).toBe(deaths)
          expect(sim.power, `${tier} at x ${place.x}, feet ${place.feet}: hurt`).toBe(power)
          expect(sim.invuln, `${tier} at x ${place.x}, feet ${place.feet}: hurt`).toBe(invuln)
          expect(field.state.hitsLanded, `${tier} at x ${place.x}, feet ${place.feet}: second hit without a warp`).toBe(1)
        }
        // A turn still waiting means Pip is on his back side: the dome stays dark, he looks back, and Pip
        // can walk through him and out in front.
        if (field.state.phase === 'turn') {
          expect(field.state.wallOn).toBe(false)
          expect(field.state.lookingBack).toBe(true)
          expect(keeperDomeLit(field.state)).toBe(false)
        }
        // Never stuck: walking one way or the other moves him within 30 frames.
        let moved = false
        for (const dir of ['right', 'left'] as const) {
          const x0 = sim.player.x
          for (let i = 0; i < 30 && !moved; i++) {
            driver.step({ ...still, left: dir === 'left', right: dir === 'right' })
            if (Math.abs(sim.player.x - x0) > 2) moved = true
          }
          if (moved) break
        }
        expect(moved, `${tier} at x ${place.x}, feet ${place.feet}: stuck`).toBe(true)
        expect(insideWall(sim, field)).toBe(false)
        expect(sim.deaths).toBe(deaths)
        expect(field.state.hitsLanded).toBe(1)
      }
    }
  }, 1_800_000)
})
