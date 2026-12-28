/**
 * The fresh boss a level's metadata asks for, or undefined when it has none.
 *
 * A boss is state, not a flag: every sim gets its own fight, so a retry starts from round 1. Kept in
 * its own module — apart from `sim-rules.ts`, which reads the catalogue — so a plain-node CLI that
 * loads a level module directly can build the same rules without Vite's `import.meta.glob`.
 */
import type { BossHook } from '../game/sim.ts'
import { createFistsField } from '../boss/fists-field.ts'
import { createFerryField } from '../boss/ferry-field.ts'
import { createKeeperField } from '../boss/keeper-field.ts'
import { createOxField } from '../boss/ox-field.ts'
import { createClockmakerJoinedField } from '../boss/clockmaker-joined.ts'

export interface BossMeta {
  readonly id: string
  readonly boss?: boolean
  readonly bossId?: string
}

/**
 * The boss for a level's metadata, or undefined when it declares none. A level with `boss: true` must
 * name one — there is no default fight, and an unnamed one is a clear error rather than a silent choice.
 */
export function createBossFor(meta: Pick<BossMeta, 'id' | 'boss' | 'bossId'>): BossHook | undefined {
  if (meta.boss !== true) return undefined
  switch (meta.bossId) {
    case 'fists':
      return createFistsField()
    case 'ferry':
      return createFerryField()
    case 'keeper':
      return createKeeperField()
    case 'ox':
      return createOxField()
    case 'clockmaker':
      return createClockmakerJoinedField()
    default:
      throw new Error(`level ${meta.id} has boss: true but names no bossId (one of 'fists', 'ferry', 'keeper', 'ox', 'clockmaker')`)
  }
}
