import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import type { KeeperField } from './keeper-field.ts'

// Round 2 without a warp: nobody lands a hit on the stuck dome unless he warped out of the cage
// first. 20,000 random-key runs with fixed seeds (10,000 with no warp at all, 10,000 with warps
// allowed), and a bounded search over a named state key. "Found nothing with this key and cap",
// never "impossible": the key quantises, so a state it prunes is a state it never looks at.

const MAP = parseLevel(LEVEL_ROWS)

function fresh(x0: number, tier: 'small' | 'super'): { sim: SimState; field: KeeperField } {
  const sim = createSim(MAP, undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  const h = heightOf(tier)
  sim.player = createPlayer(x0, 192 - h, h)
  sim.power = tier
  field.setPhase?.(1)
  return { sim, field }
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

describe('round 2 without a warp: no hit on the stuck dome', () => {
  it('20,000 random-key runs with fixed seeds: 10,000 with no warp (no hit at all), 10,000 with warps (every hit after a warp)', () => {
    const rnd = rng(0x2c4e6a8)
    let noWarpHits = 0
    let warpRuns = 0
    let hitsWithWarp = 0
    let hitsWithoutWarp = 0
    for (let k = 0; k < 20000; k++) {
      const tier = rnd() < 0.5 ? 'small' : 'super'
      const { sim, field } = fresh(24 + rnd() * 260, tier)
      const allowWarp = k >= 10000
      let input: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 }
      let heldF = 0
      let holdLeft = 0
      let lastWarp = -1
      let lastHit = -1
      for (let i = 0; i < 420; i++) {
        if (i % 5 === 0) {
          const d = rnd()
          input = { left: d < 0.35, right: d > 0.45, jump: rnd() < 0.55, jumpPressed: false, sprint: rnd() < 0.7, echoPressed: false, echoHeldF: 0 }
        }
        let echoPressed = false
        if (allowWarp && holdLeft > 0) {
          echoPressed = heldF === 0
          holdLeft -= 1
          heldF += 1
        } else {
          if (allowWarp && rnd() < 0.03) holdLeft = 12 + Math.floor(rnd() * 8)
          echoPressed = rnd() < 0.03
          heldF = echoPressed ? 1 : 0
        }
        const hitsBefore = field.state.hitsLanded
        stepSim(sim, { ...input, jumpPressed: input.jumpPressed, echoPressed, echoHeldF: heldF })
        input = { ...input, jumpPressed: false }
        if (sim.warpFired && !sim.warpRefused) lastWarp = sim.frames
        if (field.state.hitsLanded > hitsBefore) {
          if (lastWarp > lastHit) hitsWithWarp += 1
          else hitsWithoutWarp += 1
          if (!allowWarp) noWarpHits += 1
          lastHit = sim.frames
          // Round 2's two hits (3 and 4): the second starts round 3, which is not this test's question.
          if (field.state.hitsLanded >= 4) break
        }
      }
      if (allowWarp) warpRuns += 1
    }
    console.log(
      `round 2 random keys: 10000 runs with no warp (hits ${noWarpHits}); ${warpRuns} with warps allowed: ` +
        `hits ${hitsWithWarp} after a warp, ${hitsWithoutWarp} without one`,
    )
    expect(noWarpHits).toBe(0)
    expect(hitsWithoutWarp).toBe(0)
  }, 1_800_000)

  it('a bounded search over a named state key finds no hit without a warp within its cap', () => {
    // The state key, and what it merges: Pip's x and y rounded to 1 px, his speed to 0.25 px/f, the
    // P-meter to 16, an Echo's x and y to 1 px and its life to 4 frames. Everything else is keyed
    // exactly: grounded, onPlatform, coyote, jump buffer, air charge, power, round, phase and every
    // frame counter (phaseFrame, ringFrame, ghostAge, cageRise, hammerFrame, stuck/scratch/burst/
    // recover frames), hp, hitsLanded, ringX and ghostX to 0.1 px, the ring/cage flags, cageCaught,
    // hammerY to 0.1 px, dir, bodyX and wallX to 0.1 px and wallOn. Two states in one cell are
    // treated as one and the later is pruned.
    const keyOf = (sim: SimState, field: KeeperField): string => {
      const p = sim.player
      const s = field.state
      const echoes = sim.field.echoes.map((e) => `${Math.round(e.x)},${Math.round(e.y)},${Math.round(e.life / 4)}`).join(';')
      return [
        Math.round(p.x),
        Math.round(p.y),
        Math.round(p.vx * 4),
        Math.round(p.vy * 4),
        p.grounded ? 1 : 0,
        p.onPlatform ? 1 : 0,
        p.coyote,
        p.jumpBuffer,
        Math.round(p.meter / 16),
        sim.field.airCharges,
        sim.power,
        echoes,
        s.round,
        s.phase,
        s.phaseFrame,
        s.hp,
        s.hitsLanded,
        s.ringX.toFixed(1),
        s.ringOn ? 1 : 0,
        s.ringFade ? 1 : 0,
        s.ringFrame,
        s.ghostX.toFixed(1),
        s.ghostAge,
        s.cageOn ? 1 : 0,
        s.cageRise,
        s.cageCaught ? 1 : 0,
        s.hammerFrame,
        s.hammerY.toFixed(1),
        s.stuckFrame,
        s.scratchFrame,
        s.burstFrame,
        s.recoverFrame,
        s.dir,
        s.bodyX.toFixed(1),
        s.wallX.toFixed(1),
        s.wallOn ? 1 : 0,
      ].join('|')
    }
    const actions: SimInput[] = []
    for (const [left, right, sprint] of [
      [true, false, false],
      [true, false, true],
      [false, true, false],
      [false, true, true],
      [false, false, false],
    ] as const) {
      for (const jump of [0, 1, 2]) {
        for (const echo of [false, true]) {
          actions.push({
            left,
            right,
            sprint,
            jump: jump > 0,
            jumpPressed: jump === 1,
            echoPressed: echo,
            echoHeldF: echo ? 1 : 0,
          })
        }
      }
    }
    const MAX_DEPTH = 420
    const MAX_VISITED = 120000
    const MAX_EXPANDED = 25000
    const visited = new Set<string>()
    let expanded = 0
    let hit: string | null = null
    const root = fresh(176, 'small')
    visited.add(keyOf(root.sim, root.field))
    const dfs = (sim: SimState, field: KeeperField, depth: number): boolean => {
      if (depth >= MAX_DEPTH || expanded >= MAX_EXPANDED) return false
      expanded += 1
      for (const input of actions) {
        if (visited.size >= MAX_VISITED) return false
        const child = cloneSim(sim)
        ;(child as { boss: unknown }).boss = field.clone()
        const cf = child.boss as KeeperField
        stepSim(child, input)
        if (cf.state.hitsLanded > 2) {
          hit = `depth ${depth + 1}`
          return true
        }
        const key = keyOf(child, cf)
        if (visited.has(key)) continue
        visited.add(key)
        if (dfs(child, cf, depth + 1)) return true
      }
      return false
    }
    const found = dfs(root.sim, root.field, 0)
    console.log(
      `round 2 no-warp search: ${found ? `FOUND a hit at ${hit}` : 'found nothing with this key and cap'}; ` +
        `visited ${visited.size} of cap ${MAX_VISITED}, expanded ${expanded} of cap ${MAX_EXPANDED}, depth cap ${MAX_DEPTH}`,
    )
    expect(found).toBe(false)
  }, 1_800_000)
})
