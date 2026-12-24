// The Stormwright's shake, read off the fight's status before and after a step. The fist landing on
// the floor shakes the picture a little; the steam strip in the air does not. Reduced motion takes the
// shake out in `Juice.shakeOffset`.
//
// The shell's step and hold live here too, so the tests drive the same path the browser does: one
// fixed step's juice in the shell's order (`oxStepJuice`), and one held fixed step of the death hold
// (`oxHoldTick`), which clears the killing blow's picture on the first held tick.

import type { BossHook, BossStatus } from '../game/sim.ts'
import type { Juice, StepFacts } from './juice.ts'

/** Raise what the step from `before` to `after` calls for. Any other boss (no `ox` view) raises nothing. */
export function oxJuice(juice: Juice, before: BossStatus, after: BossStatus): void {
  const was = before.ox
  const now = after.ox
  if (was === undefined || now === undefined) return
  // The floor slam's blow begins: a small shake. Round 3's steam strip is the same `slam`? no — its
  // own `strip` phase, and it never shakes.
  if (now.slam === 'blow' && was.slam !== 'blow') juice.oxSlam()
}

/**
 * True when the Stormwright's blow killed Pip on this step: the step's status carries the one-step
 * record of the killing blow — `slam === 'blow'` for the floor band, `strip === 'blow'` for the
 * steam strip — which the respawn sets and the next step clears.
 */
export function oxBlowKilled(after: BossStatus | null): boolean {
  const ox = after?.ox
  return ox !== undefined && (ox.slam === 'blow' || ox.strip === 'blow')
}

/**
 * One fixed step's juice, in the shell's own order: his blow's shake, the tick, then the facts. A
 * death his blow caused keeps the blow's shake (the floor impact, none for the steam strip) — the
 * death's standard shake does not overwrite it — while the death hold and the death pose still run.
 */
export function oxStepJuice(juice: Juice, before: BossStatus | null, after: BossStatus | null, facts: StepFacts): void {
  if (before !== null && after !== null) oxJuice(juice, before, after)
  juice.tick()
  juice.observe(facts.died && oxBlowKilled(after) ? { ...facts, oxBlow: true } : facts)
}

/**
 * One held fixed step: the hold runs down, and the killing blow's picture is cleared on the first
 * held tick, so it shows for exactly the step he died — the death pose and the hold stay.
 */
export function oxHoldTick(juice: Juice, boss: BossHook | null): void {
  juice.tickHold()
  boss?.clearImpact?.()
}
