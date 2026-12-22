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
import { findLevel } from './catalogue.ts'
import { findTestRoom } from './test-rooms.ts'

/** The rules the level or test room `levelId` declares. An unknown id gets none. */
export function simRulesFor(levelId: string): SimRules {
  const level = findLevel(levelId)
  const room = level === undefined ? findTestRoom(levelId) : undefined
  const echoMomentum = level?.echoMomentum ?? room?.echoMomentum ?? false
  // World 3's warp, read the same way: the level or room that declares it is the one that gets it.
  const warp = level?.warp ?? room?.warp ?? false
  // World 5's Echo limit per room: only the level or room that declares it gets the limit.
  const echoLimit = level?.echoLimit ?? room?.echoLimit  // The Echo Goggles ride on the level's own metadata, never on an id branch here: a level that
  // declares them is the level that gets them, and every other level keeps the shipped rules.
  const goggles = level?.goggles
  // A boss is state, not a flag: every sim gets its own fight, so a retry starts from phase 1. The
  // level names which boss; an unnamed one is the Baron, so the first boss's levels needed no edit.
  const boss =
    level?.boss === true
      ? level.bossId === 'ferrier'
        ? createFerrierField()
        : level.bossId === 'stormwright'
          ? createStormwrightField()
        : createBossField()
      : undefined
  return {
    ...(echoMomentum ? { momentumEcho: true } : {}),
    ...(warp ? { warp: true } : {}),
    ...(echoLimit !== undefined ? { echoLimit } : {}),
    ...(room?.oneEcho === true ? { oneEcho: true } : {}),
    ...(room?.wells !== undefined ? { wells: room.wells } : {}),    ...(goggles !== undefined ? { echoBudget: goggles.maxEchoes, echoLifeF: goggles.lifeF } : {}),
    ...(boss !== undefined ? { boss } : {}),
  }
}

/**
 * The rules a shared run is replayed under. A run with the warp cannot be replayed without them: the
 * warp, the one-ghost rule and the wells decide where Pip is. Every other level keeps the bare
 * simulation its links have always been checked with, so no link already shared changes its verdict.
 */
export function replayRulesFor(levelId: string): SimRules {
  const rules = simRulesFor(levelId)
  return rules.warp === true ? rules : {}
}
