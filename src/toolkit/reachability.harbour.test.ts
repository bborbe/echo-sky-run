import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { LEVEL_ROWS as CRAB_ROWS } from '../levels/test/test-crate-crab.level.ts'
import { LEVEL_ROWS as GULL_ROWS } from '../levels/test/test-hook-gull.level.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { stateKey } from './reachability.ts'

// The exact-search state key must carry the harbour enemies' attack state, and it must not throw
// while a Hook-Gull dives — its normalised dive vector leaves the 1/160 lattice the key encodes.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

function crabOf(sim: SimState): SimState['enemies']['enemies'][number] {
  return sim.enemies.enemies.find((e) => e.kind === 'crate-crab')!
}

function gullOf(sim: SimState): SimState['enemies']['enemies'][number] {
  return sim.enemies.enemies.find((e) => e.kind === 'hook-gull')!
}

describe('the reachability state key carries the harbour enemies', () => {
  it('keys the Crate-Crab snap, facing and cooldown', () => {
    const base = stateKey(createSim(parseLevel(CRAB_ROWS)))

    const snapping = createSim(parseLevel(CRAB_ROWS))
    crabOf(snapping).snap = 5
    expect(stateKey(snapping)).not.toBe(base)

    const facing = createSim(parseLevel(CRAB_ROWS))
    crabOf(facing).snapDir = -(crabOf(facing).snapDir ?? 1) as -1 | 1
    expect(stateKey(facing)).not.toBe(base)

    const cooling = createSim(parseLevel(CRAB_ROWS))
    crabOf(cooling).cooldown = 10
    expect(stateKey(cooling)).not.toBe(base)
  })

  it('keys a Hook-Gull through its dive without throwing off the lattice', () => {
    // Drive the gull's room until it dives: its x and y leave the 1/160 lattice mid-dive.
    const sim = createSim(parseLevel(GULL_ROWS), undefined, { momentumEcho: true })
    let jumped = false
    let placed = false
    let dived = false
    for (let f = 0; f < 240 && !dived; f++) {
      const p = sim.player
      let input: SimInput = IDLE
      if (!jumped) {
        if (p.x < 300) input = { ...IDLE, right: true }
        else if (p.grounded) {
          input = { ...IDLE, right: true, jump: true, jumpPressed: true }
          jumped = true
        }
      } else if (!placed) {
        input = { ...IDLE, right: true, jump: true, echoPressed: true }
        placed = true
      } else if (!p.grounded) {
        input = { ...IDLE, left: true }
      }
      stepSim(sim, input)
      const g = gullOf(sim)
      if ((g.dive ?? 0) > 0 && (g.dive ?? 0) < 80) dived = true
    }
    expect(dived).toBe(true)
    // Mid-dive: the gull is off the lattice, and the key must still encode it.
    expect(() => stateKey(sim)).not.toThrow()
    const before = stateKey(sim)

    // A different lock, dive timer or locked target is a different state.
    const g = gullOf(sim)
    const lock = g.lock
    g.lock = (lock ?? 0) - 1
    expect(stateKey(sim)).not.toBe(before)
    g.lock = lock
    const dive = g.dive
    g.dive = (dive ?? 0) - 1
    expect(stateKey(sim)).not.toBe(before)
    g.dive = dive
    const target = g.targetX
    g.targetX = (target ?? 0) + 1
    expect(stateKey(sim)).not.toBe(before)
    g.targetX = target
    expect(stateKey(sim)).toBe(before)
  })

  it('keys the Hook-Gull’s lock and target even while it hovers', () => {
    const sim = createSim(parseLevel(GULL_ROWS))
    const gull = gullOf(sim)
    const base = stateKey(sim)
    gull.lock = 7
    expect(stateKey(sim)).not.toBe(base)
    gull.lock = 0
    gull.targetX = 400
    expect(stateKey(sim)).not.toBe(base)
  })
})
