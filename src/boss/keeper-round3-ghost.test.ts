import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { keeperDomeCenterX, keeperDomeLit, keeperShardsUp, keeperStrikeAnnounce, keeperShutterLeft, KEEPER_FLOOR_Y } from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import { KeeperPlayer, type KeeperKeys, type KeeperView } from './keeper-player.ts'

// A ghost left over the dome late in round 2 must not live into round 3: there a warp to it would be the hit by
// itself. When round 2's second hit starts round 3, every live ghost ends. Rounds 1 and 2 are unchanged: a ghost
// alive when round 2's first hit lands stays alive.

function makeSim(tier: 'small' | 'super' = 'small', x0 = 254, round2 = true): { sim: SimState; field: KeeperField } {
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
    px: sim.player.x, py: sim.player.y, pw: PLAYER_W, ph: sim.player.h, vx: sim.player.vx, vy: sim.player.vy,
    grounded: sim.player.grounded, frames: sim.frames, echoes: echoes.length,
    echoX: echoes.length > 0 ? echoes[echoes.length - 1].x + 16 : -1,
    phase: s.phase, dir: s.dir, bodyX: s.bodyX, wallX: s.wallX, wallOn: s.wallOn, domeX: keeperDomeCenterX(s),
    domeLit: keeperDomeLit(s), shardsUp: keeperShardsUp(s), strikeAnnounce: keeperStrikeAnnounce(s), hits: s.hitsLanded,
    round: s.round, shutterLeft: keeperShutterLeft(s),
    ringX: s.ringX, ringOn: s.ringOn, ghostAge: s.ghostAge, ghostX: s.ghostX, cageCaught: s.cageCaught,
  }
}

/**
 * Play round 2 with the scripted player and leave one ghost on the way up to the stuck dome while the hit count
 * is `beforeHits` (2: round 2's first hit; 3: its second, which starts round 3). Returns whether a ghost was left
 * and whether it was still alive on the frame the hit landed.
 */
function playWithLateGhost(beforeHits: number): {
  sim: SimState
  field: KeeperField
  left: boolean
  aliveBeforeHit: boolean
  hitLanded: boolean
  echoesAfterHit: number
  roundAfterHit: number
} {
  const { sim, field } = makeSim('small', 254, true)
  const player = new KeeperPlayer(36, true)
  let heldF = 0
  let left = false
  let injected = false
  let aliveBeforeHit = false
  let hitLanded = false
  let echoesAfterHit = -1
  let roundAfterHit = -1
  for (let i = 0; i < 4000; i++) {
    const v = viewOf(sim, field)
    const keys: KeeperKeys = player.next(v)
    let input: SimInput = { ...keys, echoHeldF: (heldF = keys.echoHeld ? heldF + 1 : 0) }
    if (!injected && !left && v.phase === 'stuck' && v.hits === beforeHits && !v.grounded && v.vy < -1 && v.echoes === 0 && Math.abs(v.px + v.pw / 2 - v.domeX) <= 12) {
      injected = true
      input = { ...input, echoPressed: true, echoHeldF: 0 }
    }
    const before = field.state.hitsLanded
    const ghostsBefore = sim.field.echoes.length
    stepSim(sim, input)
    if (injected && !left && sim.field.echoes.length > 0) left = true
    if (field.state.hitsLanded > before && field.state.hitsLanded > beforeHits) {
      hitLanded = true
      aliveBeforeHit = ghostsBefore > 0
      echoesAfterHit = sim.field.echoes.length
      roundAfterHit = field.state.round
      break
    }
  }
  return { sim, field, left, aliveBeforeHit, hitLanded, echoesAfterHit, roundAfterHit }
}

describe('a ghost from round 2 must not live into round 3', () => {
  it('a ghost left over the dome late in round 2 is gone when round 2’s second hit starts round 3, and no hit comes from it', () => {
    const r = playWithLateGhost(3)
    expect(r.left).toBe(true)
    expect(r.hitLanded).toBe(true)
    expect(r.roundAfterHit).toBe(3)
    // A ghost was alive while the hit was coming, and it is not alive now.
    expect(r.aliveBeforeHit).toBe(true)
    expect(r.echoesAfterHit).toBe(0)
    expect(r.sim.field.echoes.length).toBe(0)
    expect(r.field.state.hitsLanded).toBe(4)
    // Stepping on through round 3: no ghost appears and no hit lands by itself.
    const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    for (let i = 0; i < 120; i++) stepSim(r.sim, STILL)
    expect(r.sim.field.echoes.length).toBe(0)
    expect(r.field.state.hitsLanded).toBe(4)
    expect(r.field.state.round).toBe(3)
  })

  it('rounds 1 and 2 are unchanged: a ghost alive when round 2’s first hit lands stays alive', () => {
    const r = playWithLateGhost(2)
    expect(r.left).toBe(true)
    expect(r.hitLanded).toBe(true)
    expect(r.roundAfterHit).toBe(2)
    expect(r.aliveBeforeHit).toBe(true)
    expect(r.echoesAfterHit).toBeGreaterThan(0)
    expect(r.sim.field.echoes.length).toBeGreaterThan(0)
    expect(r.field.state.hitsLanded).toBe(3)
  })
})
