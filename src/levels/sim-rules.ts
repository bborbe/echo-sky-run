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
import { findLevel } from './catalogue.ts'
import { findTestRoom } from './test-rooms.ts'

/** The rules the level or test room `levelId` declares. An unknown id gets none. */
export function simRulesFor(levelId: string): SimRules {
  const echoMomentum = findLevel(levelId)?.echoMomentum ?? findTestRoom(levelId)?.echoMomentum ?? false
  return echoMomentum ? { momentumEcho: true } : {}
}
