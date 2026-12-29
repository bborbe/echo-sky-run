/**
 * Layout revisions: which version of its layout each level is on. A level not listed is on its first.
 *
 * Bump a level's number in the change that replaces its layout. Its best time and section bests then
 * start empty, because a time set on another layout cannot be compared with one set on this. Times of
 * an older revision stay in the save and still prove the level was cleared. Do not bump for a small
 * edit: it takes every player's best time off the screen.
 */
export const LEVEL_REVISIONS: Readonly<Record<string, number>> = {
  // First Flight replaced Meadow Ledge, got the well before the pit, and then the well's right wall a tile
  // further with its grass a row higher, and the wheel two rows lower with a one-way roof's end.
  '1-1': 4,
  // The Millrace replaced Gear Garden.
  '1-2': 2,
  // Rooftop Ruse replaced Windmill Rise, and then got the guarded roof before the tower.
  '1-3': 3,
  // The Red Mill replaced Piston Works.
  '1-4': 3,
  // The Clockwork Baron (FISTS) replaced the old Baron fight: its times are not comparable.
  '1-B': 2,
  // Running the Pier got one more step between the stack and the yard. Its coins are the same three, so their count goes on.
  '2-1': 2,
  // The ferry replaced the old Ferrier fight: its times are not comparable.
  '2-B': 2,
  // Updraft replaced Gale Crossing, and then got one more step between the tower and the hall. Its coins are the same
  // three as before that step, so their count goes on.
  '4-1': 3,
  // Assembly Required got one more step between the lift and the slit. Its coins are the same three, so their count goes on.
  '4-3': 2,
  // The ox replaced the old Stormwright fight: its times are not comparable.
  '4-B': 2,
  // The Clockmaker's room 4 was rebuilt: the safe ledge, the start at cycle frame 0, the duct mouth
  // that pulls a ghost in and the clock that stands while the ghost holds the lever. A time set on the
  // old room is not comparable, so 5-B's best time starts afresh; the old time stays in the save and
  // still proves the fight was won.
  '5-B': 2,
}

/**
 * The levels whose Relic Coins were counted on an older layout too, and the revision the count starts anew
 * with. World 1's levels are not here: their coins came with the layouts they have today.
 */
export const RELIC_REVISIONS: Readonly<Record<string, number>> = {
  // Gale Crossing had three coins of its own.
  '4-1': 2,
}

/** Separates a level id from its revision in a save key. No level id contains it. */
const REVISION_MARK = '@'

/** The save key a level's times are stored under today: `1-S` on its first layout, `1-1@2` after. */
export function timesKey(id: string): string {
  return revisedKey(id, LEVEL_REVISIONS)
}

/** The save key a level's Relic Coins are counted under today. */
export function relicsKey(id: string): string {
  return revisedKey(id, RELIC_REVISIONS)
}

function revisedKey(id: string, revisions: Readonly<Record<string, number>>): string {
  const revision = revisions[id] ?? 1
  return revision > 1 ? `${id}${REVISION_MARK}${revision}` : id
}

/** True when `key` holds a whole-level time of `id` on any revision; section keys (`…#0`) do not. */
export function isTimeOfLevel(key: string, id: string): boolean {
  return key === id || (key.startsWith(`${id}${REVISION_MARK}`) && !key.includes('#'))
}
