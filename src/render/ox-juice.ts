// The Stormwright's shake, read off the fight's status before and after a step. The fist landing on
// the floor shakes the picture a little; the steam strip in the air does not. Reduced motion takes the
// shake out in `Juice.shakeOffset`.

import type { BossStatus } from '../game/sim.ts'
import type { Juice } from './juice.ts'

/** Raise what the step from `before` to `after` calls for. Any other boss (no `ox` view) raises nothing. */
export function oxJuice(juice: Juice, before: BossStatus, after: BossStatus): void {
  const was = before.ox
  const now = after.ox
  if (was === undefined || now === undefined) return
  // The floor slam's blow begins: a small shake. Round 3's steam strip is the same `slam`? no — its
  // own `strip` phase, and it never shakes.
  if (now.slam === 'blow' && was.slam !== 'blow') juice.oxSlam()
}
