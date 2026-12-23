import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { keeperDomeCenterX, keeperDomeLit, keeperShardsUp, keeperShutterLeft, keeperStrikeAnnounce } from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import { KeeperPlayer, type KeeperView } from './keeper-player.ts'

// Never stuck: after 1,000 runs with random keys, the scripted player still wins round 1 from the
// state each run left behind — mid-push, mid-search, in the air, behind the wall, after a miss, after
// a death, with a ghost still alive or none. The random runs never set a flag the game does not make:
// every one is a real sequence of real inputs through `stepSim`.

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
    shutterLeft: keeperShutterLeft(s),
    ringX: s.ringX,
    ringOn: s.ringOn,
    ringFade: s.ringFade,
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

describe('never stuck', () => {
  it('after 1,000 runs with random keys (round 1, 2 or 3) the scripted player still wins the fight from there', () => {
    const rnd = rng(0xc0ffee)
    let wins = 0
    const fails: string[] = []
    for (let k = 0; k < 1000; k++) {
      const sim = createSim(MAP, undefined, simRulesFor('test-keeper'))
      const field = sim.boss as KeeperField
      const tier = rnd() < 0.5 ? 'small' : 'super'
      const h = heightOf(tier)
      const x0 = 16 + rnd() * 268
      sim.player = createPlayer(x0, 192 - h, h)
      sim.power = tier
      // The runs are left in round 1, started in round 2 (`?phase=2`) or started in round 3 (`?phase=3`).
      const which = k % 3
      if (which === 1) field.setPhase?.(1)
      if (which === 2) field.setPhase?.(2)
      const frames = 20 + Math.floor(rnd() * 380)
      let inp = { left: false, right: false, jump: false, sprint: false }
      let heldF = 0
      let holdLeft = 0
      for (let i = 0; i < frames && !sim.goalReached; i++) {
        if (i % 6 === 0) {
          const d = rnd()
          inp = { left: d < 0.35, right: d > 0.45, jump: rnd() < 0.5, sprint: rnd() < 0.6 }
          if (rnd() < 0.08) holdLeft = 12 + Math.floor(rnd() * 8)
        }
        let echoPressed = false
        if (holdLeft > 0) {
          echoPressed = heldF === 0
          holdLeft -= 1
          heldF += 1
        } else {
          if (rnd() < 0.02) echoPressed = true
          heldF = echoPressed ? 1 : 0
        }
        stepSim(sim, { ...inp, jumpPressed: false, echoPressed, echoHeldF: heldF })
      }
      // Hand over to the scripted player, which has never seen this state before.
      const player = new KeeperPlayer(36, false)
      let hf = 0
      for (let i = 0; i < 6000 && !sim.goalReached; i++) {
        const keys = player.next(viewOf(sim, field))
        hf = keys.echoHeld ? hf + 1 : 0
        const input: SimInput = {
          left: keys.left,
          right: keys.right,
          jump: keys.jump,
          jumpPressed: keys.jumpPressed,
          sprint: keys.sprint,
          echoPressed: keys.echoPressed,
          echoHeldF: hf,
        }
        stepSim(sim, input)
      }
      if (sim.goalReached) wins += 1
      else fails.push(`${k}: x${x0.toFixed(0)} ${tier} start round ${which + 1} after ${frames} f: ${field.state.phase} round ${field.state.round} hp${field.state.hp} hits${field.state.hitsLanded} deaths${sim.deaths}`)
    }
    console.log(`recovery: ${wins}/1000 won the fight after the random run`)
    expect(fails).toEqual([])
    expect(wins).toBe(1000)
  }, 900000)
})
