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
  keeperShardsUp,
  keeperShutterLeft,
  keeperShutterOpen,
  keeperStrikeAnnounce,
  KEEPER_DOME_Y,
  KEEPER_FLOOR_Y,
  KEEPER_R3_STOP_WALL_X,
  KEEPER_SHUTTER_OPEN_F,
  KEEPER_THROW_ANNOUNCE_F,
  KEEPER_WALL_W,
} from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import { KeeperPlayer, type KeeperKeys, type KeeperView } from './keeper-player.ts'

const STILL: KeeperKeys = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }

function makeSim(tier: 'small' | 'super' = 'small', x0 = 176): { sim: SimState; field: KeeperField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  const h = heightOf(tier)
  sim.player = createPlayer(x0, KEEPER_FLOOR_Y - h, h)
  sim.power = tier
  field.setPhase?.(2)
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
    ringX: s.ringX, ringOn: s.ringOn, ringFade: s.ringFade, ghostAge: s.ghostAge, ghostX: s.ghostX, cageCaught: s.cageCaught,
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

interface R3Outcome {
  win: boolean
  frames: number
  deaths: number
  spareWarp: number[]
  spareShutter: number[]
}

/** Play round 3 from `x0` with the scripted player; the plan's own spare clocks: the warp before the shutter shuts or the ghost runs out, and the hit before the shutter shuts. */
function scriptedRound3(x0: number, tier: 'small' | 'super', react: number): R3Outcome {
  const { sim, field } = makeSim(tier, x0)
  const driver = new Driver(sim, field)
  const player = new KeeperPlayer(react, true)
  let placement = -1
  let touch = -1
  let prevEchoes = 0
  let prevDial = 0
  let prevWarpFired = false
  let prevHits = field.state.hitsLanded
  const spareWarp: number[] = []
  const spareShutter: number[] = []
  for (let i = 0; i < 4000 && !sim.goalReached; i += 1) {
    driver.play(player)
    const s = field.state
    if (sim.field.echoes.length > prevEchoes) placement = sim.frames
    prevEchoes = sim.field.echoes.length
    if (s.dialRings > prevDial) {
      touch = sim.frames
      prevDial = s.dialRings
    }
    if (sim.warpFired && !prevWarpFired && !sim.warpRefused) {
      // The warp: before the shutter shuts (touch + 240) and before the ghost runs out (placement + 240).
      spareWarp.push(Math.min(placement + 240, touch + KEEPER_SHUTTER_OPEN_F) - sim.frames)
    }
    prevWarpFired = sim.warpFired
    if (s.hitsLanded > prevHits) {
      spareShutter.push(touch + KEEPER_SHUTTER_OPEN_F - sim.frames)
      prevHits = s.hitsLanded
    }
  }
  return { win: sim.goalReached, frames: sim.frames, deaths: sim.deaths, spareWarp, spareShutter }
}

const stat = (a: number[]): string => {
  if (a.length === 0) return 'none'
  const s = [...a].sort((x, y) => x - y)
  return `min ${s[0]} median ${s[s.length >> 1]} max ${s[s.length - 1]} (n ${s.length})`
}

describe('the scripted player clears round 3', () => {
  it('as Small and as Super, with 0.6 s and 1 s of reaction, from at least 100 start places, and prints its spares beside the plan’s', () => {
    const starts: number[] = []
    for (let x0 = 150; x0 <= 280; x0 += 1) starts.push(x0)
    expect(starts.length).toBeGreaterThanOrEqual(100)
    for (const tier of ['small', 'super'] as const) {
      for (const react of [36, 60]) {
        const sw: number[] = []
        const ss: number[] = []
        let wins = 0
        let deaths = 0
        for (const x0 of starts) {
          const o = scriptedRound3(x0, tier, react)
          if (o.win) wins += 1
          deaths += o.deaths
          sw.push(...o.spareWarp)
          ss.push(...o.spareShutter)
        }
        const sorted = [...ss].sort((x, y) => x - y)
        console.log(
          `keeper round 3 ${tier} react ${react} (${react / 60} s): ${wins}/${starts.length} start places won, deaths ${deaths}; ` +
            `spare warp ${stat(sw)} (plan ${react === 36 ? 69 : 4} f at worst) | spare shutter ${stat(ss)} ` +
            `(plan ${react === 36 ? 52 : 4} f at worst, about 90 in the middle); smallest ${sorted[0]}`,
        )
        expect(wins, `${tier} react ${react}`).toBe(starts.length)
        expect(deaths).toBe(0)
        expect(sorted[0]).toBeGreaterThan(0)
        expect(Math.min(...sw)).toBeGreaterThan(0)
      }
    }
  }, 1_800_000)
})

/**
 * Round 3's warp at each frame from the throw to the shutter closing, with a ghost left in the wall's
 * path and the dial rung by the scripted player's own route. A hold of the Echo key is timed so the
 * warp fires on `warpAt`; the outcome is then observed in the real sim.
 */
function warpAtFrame(warpAt: number): {
  refused: boolean
  warped: boolean
  arrivalX: number
  hit: boolean
  clang: boolean
  landingFrame: number
  resetWall: boolean
  ghostLeft: number
  ringFrame: number
} {
  const { sim, field } = makeSim('small', 176)
  const driver = new Driver(sim, field)
  const player = new KeeperPlayer(36, true)
  let ghostX = -1
  for (let i = 0; i < 200 && ghostX < 0; i += 1) {
    driver.step(player.next(viewOf(sim, field)))
    if (sim.field.echoes.length > 0) ghostX = sim.field.echoes[0].x + 16
  }
  if (ghostX < 0) throw new Error('no ghost placed')
  // The scripted route (to the dial, the jump at it) up to the hold, which starts so the warp fires on warpAt.
  let refused = false
  let warped = false
  let arrivalX = -1
  let guard = 0
  let ringFrame = -1
  let prevDial = 0
  while (sim.frames < warpAt && guard < 4000) {
    guard += 1
    const f = sim.frames + 1
    if (f > warpAt - 12) {
      stepSim(sim, { ...STILL, echoHeldF: f - (warpAt - 12) })
    } else {
      const k = player.next(viewOf(sim, field))
      driver.step({ ...k, echoHeld: false, echoPressed: false })
    }
    if (field.state.dialRings > prevDial) {
      ringFrame = sim.frames
      prevDial = field.state.dialRings
    }
    if (sim.warpFired) {
      refused = sim.warpRefused
      warped = !sim.warpRefused
      arrivalX = sim.player.x
    }
  }
  const ghostLeft = sim.field.echoes.length
  let hit = false
  let clang = false
  let landingFrame = -1
  let resetWall = false
  if (warped) {
    // One second of reaction after the warp before he moves, as the slow scripted player has.
    for (let i = 0; i < 60; i += 1) driver.step(STILL)
    // Drive to the dome in real keys: run under it and jump onto it, as the scripted player does.
    const clangsBefore = field.state.clangs
    const hitsBefore = field.state.hitsLanded
    let holding = false
    let jumpAt = -1
    for (let i = 0; i < 400 && !hit && !clang; i += 1) {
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
      driver.step({
        left: go && want < 0, right: go && want > 0, jump: jumpNow || holding, jumpPressed: jumpNow,
        sprint: true, echoPressed: false, echoHeld: false,
      })
      if (field.state.hitsLanded > hitsBefore) {
        hit = true
        landingFrame = sim.frames
      } else if (field.state.clangs > clangsBefore) {
        clang = true
        landingFrame = sim.frames
      }
    }
    if (clang) {
      // The retry: the wall falls and grows again in front of the Keeper; Pip, pushed off towards the
      // room, walks in front of it and the wall grows between him and the Keeper.
      for (let i = 0; i < 160 && !resetWall; i += 1) {
        driver.step({ ...STILL, left: true })
        if (field.state.wallOn && field.state.wallX === 296 && field.state.phase !== 'clock-reset') resetWall = true
      }
    }
  }
  return { refused, warped, arrivalX, hit, clang, landingFrame, resetWall, ghostLeft, ringFrame }
}

describe('round 3: a warp at each frame from the throw to the shutter closing', () => {
  it('before the wall reaches the ghost: in front of it, the ghost used up; under the wall: refused, the ghost stays; behind it: a hit while the shutter is open, a clang and the retry once it is shut', () => {
    // The clock of one scripted setup: the touch frame T, and the wall's position at a frame.
    const probe = makeSim('small', 176)
    const pd = new Driver(probe.sim, probe.field)
    const pp = new KeeperPlayer(36, true)
    let ghostX = -1
    let touch = -1
    let placement = -1
    for (let i = 0; i < 400 && probe.field.state.dialRings === 0; i += 1) {
      const before = probe.sim.field.echoes.length
      pd.play(pp)
      if (probe.sim.field.echoes.length > before) {
        ghostX = probe.sim.field.echoes[0].x + 16
        placement = probe.sim.frames
      }
      if (probe.field.state.dialRings > 0) touch = probe.sim.frames
    }
    expect(ghostX).toBeGreaterThanOrEqual(144)
    expect(touch).toBeGreaterThan(KEEPER_THROW_ANNOUNCE_F)
    const wallAt = (f: number): number => Math.max(KEEPER_R3_STOP_WALL_X, 296 - 1.2 * (f - KEEPER_THROW_ANNOUNCE_F))
    // The ghost's platform is 32 wide at ghostX-16..ghostX+16: the wall covering any of it refuses the
    // warp, and once its right edge is clear of the platform's left edge the ghost is behind the wall.
    const covered = (f: number): boolean => {
      const w = wallAt(f)
      return w < ghostX + 16 && w + KEEPER_WALL_W > ghostX - 16
    }
    const behind = (f: number): boolean => wallAt(f) + KEEPER_WALL_W <= ghostX - 16
    // The dial is rung before the wall has passed the ghost on this route, so every warp behind the
    // wall finds the shutter open or shut, never un-rung.
    let firstBehind = -1
    for (let f = KEEPER_THROW_ANNOUNCE_F; f <= touch + KEEPER_SHUTTER_OPEN_F && firstBehind < 0; f += 1) if (behind(f)) firstBehind = f
    expect(firstBehind).toBeGreaterThan(touch)
    const first = Math.max(KEEPER_THROW_ANNOUNCE_F, placement + 12)
    const counts = { front: 0, refused: 0, expired: 0, hit: 0, clangOpen: 0, clangShut: 0 }
    for (let w = first; w <= touch + KEEPER_SHUTTER_OPEN_F + 24; w += 1) {
      const o = warpAtFrame(w)
      const closeFrame = o.ringFrame >= 0 ? o.ringFrame + KEEPER_SHUTTER_OPEN_F : -1
      if (w >= placement + 240) {
        // The ghost has run out: nothing to warp to, the warp is refused and no ghost is left.
        counts.expired += 1
        expect(o.refused, `w ${w}`).toBe(true)
        expect(o.warped, `w ${w}`).toBe(false)
        expect(o.ghostLeft, `w ${w}`).toBe(0)
        expect(o.hit, `w ${w}`).toBe(false)
        continue
      }
      if (o.refused) {
        counts.refused += 1
        expect(covered(w), `w ${w}`).toBe(true)
        expect(o.warped, `w ${w}`).toBe(false)
        expect(o.ghostLeft, `w ${w}`).toBe(1)
        expect(o.hit, `w ${w}`).toBe(false)
        continue
      }
      expect(o.warped, `w ${w}`).toBe(true)
      if (!behind(w)) {
        // Before the wall passed the ghost: Pip stands in front of the wall again, the ghost used up, no hit.
        counts.front += 1
        expect(covered(w), `w ${w}`).toBe(false)
        expect(o.arrivalX, `w ${w}`).toBeLessThan(wallAt(w))
        expect(o.ghostLeft, `w ${w}`).toBe(0)
        expect(o.hit, `w ${w}`).toBe(false)
        expect(o.clang, `w ${w}`).toBe(false)
        continue
      }
      // Behind the wall: the landing is a hit while the shutter is open, a clang once it is shut.
      expect(o.arrivalX, `w ${w}`).toBeGreaterThan(wallAt(w) + KEEPER_WALL_W)
      expect(closeFrame, `w ${w}`).toBeGreaterThan(0)
      if (o.hit) {
        counts.hit += 1
        expect(o.landingFrame, `w ${w}`).toBeLessThan(closeFrame)
        expect(o.clang).toBe(false)
      } else {
        // Too late: the landing came after the shutter snapped shut under him — a clang and the retry.
        expect(o.clang, `w ${w}`).toBe(true)
        expect(o.landingFrame, `w ${w}`).toBeGreaterThanOrEqual(closeFrame)
        expect(o.resetWall, `w ${w}`).toBe(true)
        if (w < closeFrame) counts.clangOpen += 1
        else counts.clangShut += 1
      }
    }
    console.log(
      `round 3 warp at each frame (ghost placed ${placement}, earliest warp ${first} .. shutter shut ${touch + KEEPER_SHUTTER_OPEN_F}, touch ${touch}, ghost ${ghostX}): ` +
        `in front ${counts.front}, refused under the wall ${counts.refused}, refused after the ghost ran out ${counts.expired}, behind: hit ${counts.hit}, ` +
        `clang before the close ${counts.clangOpen}, clang at/after the close ${counts.clangShut}`,
    )
    expect(counts.front).toBeGreaterThan(50)
    expect(counts.refused).toBeGreaterThan(10)
    expect(counts.hit).toBeGreaterThan(50)
    expect(counts.clangOpen).toBeGreaterThanOrEqual(1)
    expect(counts.expired).toBeGreaterThanOrEqual(1)
  }, 1_800_000)
})

void keeperShutterOpen
void KEEPER_DOME_Y
