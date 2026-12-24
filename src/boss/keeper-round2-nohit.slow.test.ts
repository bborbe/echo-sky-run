import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import type { KeeperField } from './keeper-field.ts'
import { keeperFreeBlow, KEEPER_ROOM_LEFT, KEEPER_ROOM_RIGHT } from './keeper.ts'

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
  it('20,000 random-key runs with fixed seeds: 10,000 with no warp (no hit at all), 10,000 with warps (every hit after a warp); never inside a wall, never hurt unannounced, the free blow once per start of the round', () => {
    const rnd = rng(0x2c4e6a8)
    let noWarpHits = 0
    let warpRuns = 0
    let hitsWithWarp = 0
    let hitsWithoutWarp = 0
    let insideWall = 0
    let insideRock = 0
    let airborne = 0
    let steps = 0
    let unannounced = 0
    let badFreeBlow = 0
    let blows = 0
    let freeBlows = 0
    const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean =>
      a.x + a.w > b.x + 1e-9 && a.x < b.x + b.w - 1e-9 && a.y + a.h > b.y + 1e-9 && a.y < b.y + b.h - 1e-9
    for (let k = 0; k < 20000; k++) {
      const tier = rnd() < 0.5 ? 'small' : 'super'
      const { sim, field } = fresh(24 + rnd() * 260, tier)
      const allowWarp = k >= 10000
      let input: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 }
      let heldF = 0
      let holdLeft = 0
      let lastWarp = -1
      let lastHit = -1
      let hammerUpRun = 0
      let blowsSinceStart = 0
      let prevDeaths = 0
      let prevPower = sim.power
      for (let i = 0; i < 700; i++) {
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
          if (allowWarp && rnd() < 0.03) holdLeft = 12 + Math.floor(rnd() * 8)
          echoPressed = rnd() < 0.03
          heldF = echoPressed ? 1 : 0
        }
        const hitsBefore = field.state.hitsLanded
        const prePhase = field.state.phase
        const preStrike = field.state.strikeFrame
        const preCageBlows = field.state.cageBlows
        const preBursts = field.state.bursts
        stepSim(sim, { ...input, jumpPressed: input.jumpPressed, echoPressed, echoHeldF: heldF })
        input = { ...input, jumpPressed: false }
        const s = field.state
        if (sim.warpFired && !sim.warpRefused) lastWarp = sim.frames
        // Never inside a wall: neither Pip nor a ghost inside a solid cage wall.
        const pb = { x: sim.player.x, y: sim.player.y, w: 12, h: sim.player.h }
        for (const w of field.walls ?? []) {
          if (w.box.w <= 0 || w.box.h <= 0) continue
          if (overlap(pb, w.box)) insideWall += 1
          for (const e of sim.field.echoes) if (overlap(e, w.box)) insideWall += 1
        }
        // Nor in the rock at either end of the room.
        for (const b of [pb, ...sim.field.echoes]) if (b.x < KEEPER_ROOM_LEFT - 1e-9 || b.x + b.w > KEEPER_ROOM_RIGHT + 1e-9) insideRock += 1
        steps += 1
        if (!sim.player.grounded) airborne += 1
        // Never hurt unannounced: a hurt (death or a lost tier) only from a hazard that announced itself:
        // the hammer after its 92 f rise, or the shards after the claw's 75 f.
        const diedThisFrame = sim.deaths > prevDeaths
        const hurt = diedThisFrame || (prevPower === 'super' && sim.power === 'small')
        if (hurt) {
          const blow = prePhase === 'hammer-down' && hammerUpRun >= 92
          const shards = (prePhase === 'search' || prePhase === 'clock-watch') && preStrike >= 74 && preStrike < 82
          if (!blow && !shards) unannounced += 1
        }
        hammerUpRun = s.phase === 'hammer-up' ? hammerUpRun + 1 : s.phase === 'hammer-down' ? hammerUpRun : 0
        prevDeaths = sim.deaths
        prevPower = sim.power
        // The blow on Pip in the cage: the first since the round started or a death is free, the rest hurt.
        if (s.bursts > preBursts) {
          blows += 1
          const free = keeperFreeBlow(s) || s.cageBlows === 0
          // After a death the state is already a fresh round (cageBlows 0): the killing blow was not free.
          const wasFree = s.cageBlows === 1 && keeperFreeBlow(s)
          if (wasFree) freeBlows += 1
          if (wasFree !== (blowsSinceStart === 0)) badFreeBlow += 1
          blowsSinceStart += 1
          void free
          void preCageBlows
        }
        if (diedThisFrame) blowsSinceStart = 0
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
        `hits ${hitsWithWarp} after a warp, ${hitsWithoutWarp} without one; inside a wall ${insideWall}, in the rock ${insideRock}; in the air ${Math.round((100 * airborne) / steps)}% of the time; ` +
        `hurt unannounced ${unannounced}; blows ${blows} of which free ${freeBlows}, wrong free-blow order ${badFreeBlow}`,
    )
    expect(noWarpHits).toBe(0)
    expect(hitsWithoutWarp).toBe(0)
    // The players do jump, and some of them do warp out and land on the dome: the zeros are not empty.
    expect(airborne / steps).toBeGreaterThan(0.5)
    expect(hitsWithWarp).toBeGreaterThan(0)
    expect(insideWall).toBe(0)
    expect(insideRock).toBe(0)
    expect(unannounced).toBe(0)
    expect(badFreeBlow).toBe(0)
    expect(freeBlows).toBeGreaterThan(0)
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
        s.ringFrame,
        Math.round(s.followFrame / 4),
        s.stayFrames,
        s.ringLockedOnGhost ? 1 : 0,
        s.lessonCages,
        s.ringRestarted ? 1 : 0,
        s.warpRefused ? 1 : 0,
        s.cageBlows,
        s.pipInCage ? 1 : 0,
        s.ghostX.toFixed(1),
        s.ghostAge,
        Math.round(s.ghostLife / 4),
        s.ghostEndAt < 0 ? -1 : Math.round((s.frames - s.ghostEndAt) / 4),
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
