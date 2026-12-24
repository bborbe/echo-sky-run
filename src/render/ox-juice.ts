// The Stormwright's shake, read off the fight's status before and after a step. The fist landing on
// the floor shakes the picture a little; the steam strip in the air does not. Reduced motion takes the
// shake out in `Juice.shakeOffset`.
//
// The shell's step and hold live here too, so the tests drive the same path the browser does: one
// fixed step's juice in the shell's order (`oxStepJuice`), and one held fixed step of the death hold
// (`oxHoldTick`), which clears the killing blow's picture on the first held tick.

import type { BossHook, BossStatus } from '../game/sim.ts'
import type { OxView } from '../boss/ox.ts'
import type { Juice, StepFacts } from './juice.ts'

/**
 * The killing blow's picture, latched for one frame's draw. The shell's display callback can run the
 * killing step and a held tick together: the held tick clears the blow's record, so without the latch
 * the blow would never be drawn. `oxStepJuice` latches it; `oxDrawView` shows it for one draw and
 * clears it, so the next frame draws no blow.
 */
export interface OxDeathFlash {
  view: OxView | null
}

export function newOxDeathFlash(): OxDeathFlash {
  return { view: null }
}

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
export function oxStepJuice(
  juice: Juice,
  before: BossStatus | null,
  after: BossStatus | null,
  facts: StepFacts,
  flash?: OxDeathFlash,
): void {
  if (before !== null && after !== null) oxJuice(juice, before, after)
  juice.tick()
  const killed = facts.died && oxBlowKilled(after)
  if (killed && flash !== undefined && after?.ox !== undefined) flash.view = after.ox
  juice.observe(killed ? { ...facts, oxBlow: true } : facts)
}

/**
 * The ox view to draw this frame: the latched killing blow for this one draw, or the status's own.
 * The latch is cleared, so the next draw shows no blow once the held tick has cleared its record.
 */
export function oxDrawView(flash: OxDeathFlash, status: BossStatus | null): OxView | undefined {
  const latched = flash.view
  flash.view = null
  return latched ?? status?.ox
}

/**
 * One held fixed step: the hold runs down, and the killing blow's picture is cleared on the first
 * held tick, so it shows for exactly the step he died — the death pose and the hold stay.
 */
export function oxHoldTick(juice: Juice, boss: BossHook | null): void {
  juice.tickHold()
  boss?.clearImpact?.()
}
