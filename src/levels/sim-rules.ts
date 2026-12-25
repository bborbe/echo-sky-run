/**
 * The simulation rules a level's own metadata opts it into.
 *
 * `main.ts` builds the sim with these, so the flag a level declares is the flag the sim runs. The read
 * lives here rather than inline in the browser shell for two reasons. The shell is a DOM entry — it
 * touches `document` and `window` at module scope — so a rule read there cannot be unit-tested; and a
 * rule read only from `findLevel` cannot see a test room, whose modules are globbed from `./test/` and
 * never enter `LEVEL_CATALOGUE` (`catalogue.ts` globs `./*.level.ts`, which does not descend). A test
 * room declaring `echoMomentum` would then ship a static Echo while every check of its flag went green.
 *
 * Both namespaces are consulted in `resolveLevel`'s order: a shipped level wins an id collision.
 */
import type { BossHook, SimRules } from '../game/sim.ts'
import { createFistsField } from '../boss/fists-field.ts'
import { createFerryField } from '../boss/ferry-field.ts'
import { createKeeperField } from '../boss/keeper-field.ts'
import { createOxField } from '../boss/ox-field.ts'
import { createClockmakerJoinedField } from '../boss/clockmaker-joined.ts'
import { findLevel } from './catalogue.ts'
import { flagRules, type RuleMeta } from './level-rules.ts'
import { findTestRoom } from './test-rooms.ts'

/**
 * The fresh boss a level's metadata asks for, or undefined when it has none. A boss is state, not a
 * flag: every sim gets its own fight, so a retry starts from round 1. A level with `boss: true` must
 * name its `bossId` — there is no default fight to fall back to, and an unnamed one is a clear error
 * rather than a silent choice.
 */
export function createBossFor(meta: Pick<RuleMeta, 'id' | 'boss' | 'bossId'>): BossHook | undefined {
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

/** The rules the level or test room `levelId` declares. An unknown id gets none. */
export function simRulesFor(levelId: string): SimRules {
  const meta: RuleMeta | undefined = findLevel(levelId) ?? findTestRoom(levelId)
  if (meta === undefined) return {}
  const boss = createBossFor(meta)
  return { ...flagRules(meta), ...(boss !== undefined ? { boss } : {}) }
}
