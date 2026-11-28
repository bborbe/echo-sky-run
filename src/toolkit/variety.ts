/**
 * The two structural measures behind [[Platformer Level Rating Guide]] criterion 13 (idea density):
 * how many distinct ideas a level's own segment metadata declares, and whether its floor repeats one
 * height change until the climb becomes a staircase.
 *
 * Both are read off the level's authored data — the segment table and the ground table — never off a
 * play session, so the measurement is deterministic and cheap. The criterion exists because the
 * previous rebuilds passed a "longest flat run" test while remaining one repeated step; a staircase
 * has no flat run worth measuring, but it does have a run of identical height-deltas.
 *
 * Pure and DOM-free, like the rest of the toolkit.
 */

/** A stretch of columns and the idea it teaches there — a level's authored beat table. */
export interface LabelledSegment {
  readonly firstCol: number
  readonly lastCol: number
  readonly label: string
}

/** One flat run of ground: its columns and the row its surface sits on. */
export interface GroundRun {
  readonly firstCol: number
  readonly lastCol: number
  readonly row: number
}

/** What a level's segment table says about its idea density. */
export interface IdeaReport {
  /** The distinct labels, in first-seen order. */
  readonly distinct: readonly string[]
  /** How many segments carry each label. */
  readonly counts: Readonly<Record<string, number>>
  /** Labels of the segments that start at or before `firstThirdEndCol`, excluding `excludedLabel`. */
  readonly earlyLabels: readonly string[]
}

/**
 * Read a segment table: the distinct ideas, how often each is used, and which ones appear in the
 * level's first third. `earlyLabels` is the measure that turns "only the opening has something real
 * in it" into a number — a level whose only early idea is its opener fails it.
 */
export function ideaReport(
  segments: readonly LabelledSegment[],
  firstThirdEndCol: number,
  excludedLabel: string,
): IdeaReport {
  const counts: Record<string, number> = {}
  const distinct: string[] = []
  const early = new Set<string>()
  for (const segment of segments) {
    if (!(segment.label in counts)) {
      counts[segment.label] = 0
      distinct.push(segment.label)
    }
    counts[segment.label] += 1
    if (segment.firstCol <= firstThirdEndCol && segment.label !== excludedLabel) early.add(segment.label)
  }
  return { distinct, counts, earlyLabels: [...early] }
}

/** The longest run of one repeated value in a list — 3 means three in a row, which is the bar. */
export function longestRepeat<T>(values: readonly T[]): number {
  let longest = 0
  let run = 0
  let previous: T | undefined
  for (const value of values) {
    run = value === previous ? run + 1 : 1
    previous = value
    longest = Math.max(longest, run)
  }
  return longest
}

/** The height change from each ground run to the next: `to.row − from.row`, so a climb is negative. */
export function heightDeltas(ground: readonly GroundRun[]): number[] {
  const deltas: number[] = []
  for (let i = 1; i < ground.length; i++) deltas.push(ground[i].row - ground[i - 1].row)
  return deltas
}
