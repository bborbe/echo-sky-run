import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import { keeperDomeCenterX, keeperDomeLit, keeperShardsUp, keeperStrikeAnnounce } from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import { KeeperPlayer, type KeeperView } from './keeper-player.ts'

// Round 1's gap closed: after the first hit a second hit needs a warp made after the first one. The
// hit throws Pip over the Keeper's head towards the side he turns to, and the Keeper lets the wall
// grow only while Pip is in front of where it will stand. These are the random-key runs of that
// promise; the turn's every-place sweep is in keeper-round1.slow.test.ts.

const MAP = parseLevel(LEVEL_ROWS)

function viewOf(sim: SimState, field: KeeperField): KeeperView {
  const s = field.state
  const echoes = sim.field.echoes
  return {
    px: sim.player.x,
    py: sim.player.y,
    pw: 12,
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
    ghostAge: s.ghostAge,
    ghostX: s.ghostX,
    cageCaught: s.cageCaught,
  }
}

function rng(seed: number): () => number {
  let r = seed
  return () => {
    r = (r + 0x6d2b79f5) | 0
    let t = Math.imul(r ^ (r >>> 15), 1 | r)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A fight just after its first hit (the turn begins), by the scripted player's own real keys. */
function afterFirstHit(tier: 'small' | 'super'): { sim: SimState; field: KeeperField } {
  const sim = createSim(MAP, undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  const h = heightOf(tier)
  sim.player = createPlayer(176, 192 - h, h)
  sim.power = tier
  const player = new KeeperPlayer(36, true)
  let held = 0
  for (let i = 0; i < 600 && field.state.hitsLanded === 0; i++) {
    const k = player.next(viewOf(sim, field))
    held = k.echoHeld ? held + 1 : 0
    stepSim(sim, { ...k, echoHeldF: held })
  }
  if (field.state.hitsLanded !== 1) throw new Error('the scripted player did not land the first hit')
  return { sim, field }
}

describe('after the first hit, a second hit costs a warp', () => {
  it('20,000 random-key runs after the first hit (10,000 without any warp, 10,000 with warps allowed): no second hit without a warp made after the first', () => {
    const base = { small: afterFirstHit('small'), super: afterFirstHit('super') }
    const rnd = rng(0x9a7c0de)
    let noWarpRuns = 0
    let warpRuns = 0
    let hitsWithWarp = 0
    let hitsWithoutWarp = 0
    for (let k = 0; k < 20000; k++) {
      const tier = rnd() < 0.5 ? 'small' : 'super'
      const sim = cloneSim(base[tier].sim)
      ;(sim as { boss: unknown }).boss = base[tier].field.clone()
      const field = sim.boss as KeeperField
      const allowWarp = k >= 10000
      let input: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 }
      let heldF = 0
      let holdLeft = 0
      let warpAfterHit = -1
      const hitFrame = sim.frames
      for (let i = 0; i < 320 && field.state.hitsLanded < 2; i++) {
        if (i % 5 === 0) {
          const d = rnd()
          // The key goes down: that frame is the press, and only a press starts a jump.
          const jump = rnd() < 0.55
          input = { left: d < 0.35, right: d > 0.45, jump, jumpPressed: jump && !input.jump, sprint: rnd() < 0.7, echoPressed: false, echoHeldF: 0 }
        }
        let echoPressed = false
        if (allowWarp && holdLeft > 0) {
          echoPressed = heldF === 0
          holdLeft -= 1
          heldF += 1
        } else {
          if (allowWarp && rnd() < 0.03) holdLeft = 12 + Math.floor(rnd() * 6)
          echoPressed = rnd() < 0.03
          heldF = echoPressed ? 1 : 0
        }
        stepSim(sim, { ...input, jumpPressed: input.jumpPressed, echoPressed, echoHeldF: heldF })
        input = { ...input, jumpPressed: false }
        if (sim.warpFired && !sim.warpRefused && warpAfterHit < 0) warpAfterHit = sim.frames
      }
      if (allowWarp) warpRuns += 1
      else noWarpRuns += 1
      if (field.state.hitsLanded >= 2) {
        if (warpAfterHit > hitFrame) hitsWithWarp += 1
        else hitsWithoutWarp += 1
      }
    }
    console.log(
      `round 1 after the first hit: ${noWarpRuns} runs with no warp and ${warpRuns} with warps allowed; ` +
        `second hits ${hitsWithWarp} after a warp, ${hitsWithoutWarp} without one`,
    )
    expect(hitsWithoutWarp).toBe(0)
  }, 1_800_000)
})
