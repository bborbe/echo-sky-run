/**
 * Level sections and the splits the results screen reads.
 *
 * A section is a stretch of a level between two x boundaries: where the floor ends for a gap, where
 * the checkpoint sits, where the level's lesson begins. A run records the time it reaches each
 * boundary; the results screen turns those cumulative split times into per-section durations and
 * compares them with the best durations the save holds, so a player reads which stretch cost time
 * instead of only a total.
 *
 * Pure and DOM-free: the shell feeds it each fixed step, and the arithmetic is unit-tested.
 */

/**
 * Which section boundaries the player's leading edge passed between two x values, in boundary order.
 * Only a forward crossing counts — a respawn teleports the player back to the checkpoint, and that
 * must not re-record a split the run already took.
 */
export function crossedBoundaries(bounds: readonly number[], fromX: number, toX: number): number[] {
  const out: number[] = []
  for (let i = 0; i < bounds.length; i++) {
    if (fromX < bounds[i] && toX >= bounds[i]) out.push(i)
  }
  return out
}

/**
 * The checkpoint claimed on this step, its column x, or undefined when none was claimed. The first
 * claim does not move `checkpoint` (it starts on the first flag), so it is read from the index advance.
 */
export function claimedThisStep(
  before: { readonly checkpoint: { readonly x: number } | null; readonly nextCheckpointIndex: number },
  after: { readonly checkpoint: { readonly x: number } | null; readonly nextCheckpointIndex: number },
): { readonly x: number } | undefined {
  if (after.checkpoint !== null && after.checkpoint !== before.checkpoint && after.checkpoint.x !== before.checkpoint?.x) return { x: after.checkpoint.x }
  if (after.nextCheckpointIndex === before.nextCheckpointIndex + 1 && after.checkpoint !== null && before.checkpoint !== null && after.checkpoint.x === before.checkpoint.x) {
    return { x: before.checkpoint.x }
  }
  return undefined
}

/**
 * Note the time `at` for every boundary this step crossed, in play order: a boundary counts only once
 * the one before it has. On a level that turns round, a boundary's x can also lie on another storey the
 * player walks earlier; without the order, a step back there would store a section of zero length. The
 * first crossing stands.
 *
 * A boundary listed in `claimBounds` does not record on its x crossing but on the flag's claim (`claim`,
 * the checkpoint claimed this step): an at-height flag can be crossed earlier on a storey above (5-3's
 * 3b left-chamber flag on the roof), so the crossing is not the claim.
 */
export function recordSplits(
  splits: (number | null)[],
  bounds: readonly number[],
  fromX: number,
  toX: number,
  at: number,
  claim?: { readonly x: number },
  claimBounds: readonly number[] = [],
): void {
  for (const i of crossedBoundaries(bounds, fromX, toX)) {
    if (splits[i] !== null || (i > 0 && splits[i - 1] === null)) continue
    if (claimBounds.includes(bounds[i]!)) continue
    splits[i] = at
  }
  if (claim !== undefined && claimBounds.includes(claim.x)) {
    const i = bounds.indexOf(claim.x)
    if (i >= 0 && splits[i] === null && (i === 0 || splits[i - 1] !== null)) splits[i] = at
  }
}

/**
 * The duration of every section, in seconds, from cumulative split times. `splits[i]` is the time the
 * run reached boundary `i`, or null when it never did; the last section runs from the final split to
 * `finish`. A missing split is treated as reached at `finish`, so a short run still yields one
 * duration per section and the list never changes length between runs.
 */
export function sectionDurations(splits: readonly (number | null)[], finish: number): number[] {
  const durations: number[] = []
  let previous = 0
  for (const split of splits) {
    const reached = split ?? finish
    durations.push(Math.max(0, reached - previous))
    previous = reached
  }
  durations.push(Math.max(0, finish - previous))
  return durations
}

/**
 * The seconds lost (+) or gained (−) per section against the best, or null for a section with no
 * stored best yet. The caller reads the best *before* recording this run, so the deltas describe the
 * run against the best it was trying to beat.
 */
export function sectionDeltas(
  current: readonly number[],
  best: readonly (number | null)[],
): (number | null)[] {
  return current.map((seconds, i) => {
    const previous = best[i]
    return previous === null || previous === undefined ? null : seconds - previous
  })
}

/**
 * The `bestTimes` key a level's section best is stored under. Section bests live in the existing
 * per-level map rather than in a new schema field, so a save needs no version bump: `1-2` keeps the
 * level total, and `1-2#0` … `1-2#3` hold the four section durations. The save passes the level's
 * `timesKey`, so a rebuilt level's sections carry its revision too (`1-1@2#0`).
 */
export function sectionKey(levelId: string, index: number): string {
  return `${levelId}#${index}`
}
