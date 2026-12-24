import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import { KEEPER_WALL_W } from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'

// Without a warp nobody gets behind the Prism Keeper's wall in round 1: 20,000 random-key runs with
// fixed seeds, and a bounded search over a named state key. "Found nothing with this key and cap",
// never "impossible": the key quantises, so a state it prunes is a state it never looks at.

const MAP = parseLevel(LEVEL_ROWS)

function fresh(x0: number, tier: 'small' | 'super'): { sim: SimState; field: KeeperField } {
  // A fresh fight every run: a boss is state, not a flag.
  const sim = createSim(MAP, undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  const h = heightOf(tier)
  sim.player = createPlayer(x0, 192 - h, h)
  sim.power = tier
  return { sim, field }
}

/** Behind the wall: Pip's middle on the Keeper's side of it, while the wall is on. */
function behindWall(sim: SimState, field: KeeperField): boolean {
  const s = field.state
  if (!s.wallOn) return false
  const middle = sim.player.x + 6
  return s.dir < 0 ? middle >= s.wallX + KEEPER_WALL_W : middle <= s.wallX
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

describe('without a warp nobody gets behind the wall', () => {
  it('20,000 random-key runs with fixed seeds, with ghosts and no warp, in 260 frames each', () => {
    const rnd = rng(0x5eed1234)
    const runs = 20000
    const frames = 260
    let past = 0
    let airborne = 0
    let steps = 0
    let hits = 0
    for (let k = 0; k < runs; k++) {
      const tier = rnd() < 0.5 ? 'small' : 'super'
      const { sim, field } = fresh(16 + rnd() * 268, tier)
      let input: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 }
      for (let i = 0; i < frames; i++) {
        if (i % 6 === 0) {
          const d = rnd()
          // The key goes down: that frame is the press, and only a press starts a jump.
          const jump = rnd() < 0.6
          input = { left: d < 0.35, right: d > 0.45, jump, jumpPressed: jump && !input.jump, sprint: rnd() < 0.7, echoPressed: false, echoHeldF: 0 }
        }
        const echo = rnd() < 0.04
        // The Echo key is pressed and never held: no hold reaches the 12 frames a warp needs.
        stepSim(sim, { ...input, jumpPressed: input.jumpPressed, echoPressed: echo, echoHeldF: echo ? 1 : 0 })
        input = { ...input, jumpPressed: false }
        steps += 1
        if (!sim.player.grounded) airborne += 1
        if (behindWall(sim, field)) {
          past += 1
          break
        }
      }
      if (field.state.hitsLanded > 0) hits += 1
    }
    console.log(`no warp, random keys: ${past} of ${runs} runs got behind the wall; hits ${hits}; in the air ${Math.round((100 * airborne) / steps)}% of the time`)
    expect(airborne / steps).toBeGreaterThan(0.5)
    expect(past).toBe(0)
    expect(hits).toBe(0)
  }, 600000)

  it('a bounded search over a named state key finds nothing behind the wall within its cap', () => {
    // The state key, and what it merges: every field is rounded to a cell, so two states in the same
    // cell are treated as one and the later is pruned. It merges states that differ only by less than
    // 2 px in Pip's x and y, 0.5 px/f in his speed, 4 px in an Echo's position, 8 frames of its life,
    // 4 frames of the Keeper's phase timer (5 for the shard timer), 2 px of wall position, and 16 of
    // the P-meter. Everything else (grounded, onPlatform, coyote, jump buffer, air charge, power,
    // phase, direction, pushes, hp, the knock) is keyed exactly.
    const keyOf = (sim: SimState, field: KeeperField): string => {
      const p = sim.player
      const s = field.state
      const echoes = sim.field.echoes.map((e) => `${Math.round(e.x / 4)},${Math.round(e.y / 4)},${Math.round(e.life / 8)}`).join(';')
      return [
        Math.round(p.x / 2),
        Math.round(p.y / 2),
        Math.round(p.vx * 2),
        Math.round(p.vy * 2),
        p.grounded ? 1 : 0,
        p.onPlatform ? 1 : 0,
        p.coyote,
        p.jumpBuffer,
        Math.round(p.meter / 16),
        sim.field.airCharges,
        sim.power,
        echoes,
        s.phase,
        s.dir,
        s.pushes,
        s.hp,
        s.knocked ? 1 : 0,
        Math.round(s.strikeFrame / 5),
        Math.round(s.phaseFrame / 4),
        Math.round(s.wallX / 2),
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
        if (behindWall(child, cf) || cf.state.hitsLanded > 0) {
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
      `no-warp search: ${found ? `FOUND behind the wall at ${hit}` : 'found nothing with this key and cap'}; ` +
        `visited ${visited.size} of cap ${MAX_VISITED}, expanded ${expanded} of cap ${MAX_EXPANDED}, depth cap ${MAX_DEPTH}`,
    )
    expect(found).toBe(false)
  }, 600000)
})
