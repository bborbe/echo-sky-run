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
import { createBossFor } from './boss-for.ts'
import { findLevel } from './catalogue.ts'
import { flagRules, type RuleMeta } from './level-rules.ts'
import { findTestRoom } from './test-rooms.ts'

// The boss factory lives apart from this module (which reads the catalogue's Vite glob), so the
// plain-node rebuild CLI can import it; re-exported here for the callers that already read it.
export { createBossFor } from './boss-for.ts'

/** The rules the level or test room `levelId` declares. An unknown id gets none. */
export function simRulesFor(levelId: string): SimRules {
  const meta: RuleMeta | undefined = findLevel(levelId) ?? findTestRoom(levelId)
  if (meta === undefined) return {}
  const boss = createBossFor(meta)
  return { ...flagRules(meta), ...(boss !== undefined ? { boss } : {}) }
}
