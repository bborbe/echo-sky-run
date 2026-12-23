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
import type { SimRules } from '../game/sim.ts'
import { createBossField } from '../boss/field.ts'
import { createFerrierField } from '../boss/ferrier-field.ts'
import { createStormwrightField } from '../boss/stormwright-field.ts'
import { createFistsField } from '../boss/fists-field.ts'
import { createFerryField } from '../boss/ferry-field.ts'
import { findLevel } from './catalogue.ts'
import { flagRules, type RuleMeta } from './level-rules.ts'
import { findTestRoom } from './test-rooms.ts'

/** The rules the level or test room `levelId` declares. An unknown id gets none. */
export function simRulesFor(levelId: string): SimRules {
  const meta: RuleMeta | undefined = findLevel(levelId) ?? findTestRoom(levelId)
  if (meta === undefined) return {}
  // A boss is state, not a flag: every sim gets its own fight, so a retry starts from phase 1. The
  // level names which boss; an unnamed one is the Baron, so the first boss's levels needed no edit.
  const boss =
    meta.boss === true
      ? meta.bossId === 'ferrier'
        ? createFerrierField()
        : meta.bossId === 'stormwright'
          ? createStormwrightField()
          : meta.bossId === 'fists'
            ? createFistsField()
            : meta.bossId === 'ferry'
              ? createFerryField()
              : createBossField()
      : undefined
  return { ...flagRules(meta), ...(boss !== undefined ? { boss } : {}) }
}
