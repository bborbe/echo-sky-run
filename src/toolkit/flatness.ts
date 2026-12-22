/**
 * The level-variety measurement behind [[Rebuild the Repetitive Stretches in Echo Sky Run Levels 1-2
 * and 1-3]]: how long a level's flat ground runs.
 *
 * The tile audit measured "repetitive" the only way a grid can be measured: a maximal run of columns
 * whose floor is at one height, with no pit and no height change to break it. A level can carry
 * hundreds of tiles and still be one long run of the same decision when its floor never moves — that
 * is exactly the defect 1-2 had (its floor sat on one row for hundreds of columns) and the reason the
 * pairwise comparison could not see it.
 *
 * Pure and DOM-free, like the rest of the toolkit: it reads a parsed map and nothing else.
 */

import { isOneWay, isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'

/** A maximal run of columns sharing one floor row, with a floor present on every column. */
export interface FlatRun {
  readonly firstCol: number
  readonly lastCol: number
  /** Width in columns — the number a "no flat stretch longer than N" criterion is read against. */
  readonly cols: number
  /** The floor row the run sits on (the first solid row at or below the spawn row). */
  readonly row: number
}

/**
 * The running floor's row in `col`: the top of the contiguous solid block that is anchored at the
 * bottom of the map. A raised terrace is solid from its surface all the way down, so its surface is
 * the top of that block; an overhead ledge or a roof is a separate block with air beneath it and is
 * correctly ignored. A pit has no bottom-anchored solid block and reports null.
 */
function groundRowAt(map: TileMap, col: number): number | null {
  const bottom = map.rows - 1
  if (!isSolid(tileAt(map, col, bottom))) return null
  let row = bottom
  while (row - 1 >= 0 && isSolid(tileAt(map, col, row - 1))) row -= 1
  return row
}

/**
 * Every maximal run of columns that share a running-floor row. A pit (no floor) or a height change
 * ends the run, so this is the measure the task's "longest flat run" criterion reads: enemies
 * standing on the ground do not change its height and so do not break a run, which is why the audit
 * could count a stretch full of walkers as flat ground.
 */
export function flatRuns(map: TileMap): FlatRun[] {
  const runs: FlatRun[] = []
  let first = -1
  let row = -1

  const close = (endCol: number): void => {
    if (first < 0) return
    runs.push({ firstCol: first, lastCol: endCol, cols: endCol - first + 1, row })
    first = -1
    row = -1
  }

  for (let col = 0; col < map.cols; col++) {
    const current = groundRowAt(map, col)
    if (current !== null && first >= 0 && current === row) continue
    close(col - 1)
    if (current !== null) {
      first = col
      row = current
    }
  }
  close(map.cols - 1)

  return runs
}

/** The longest flat run in the level, or null when no column has a floor. */
export function longestFlatRun(map: TileMap): FlatRun | null {
  let longest: FlatRun | null = null
  for (const run of flatRuns(map)) {
    if (longest === null || run.cols > longest.cols) longest = run
  }
  return longest
}

/**
 * The same measure for a level on several storeys, where the running floor above says nothing: its ground is
 * one unbroken block and every room hangs in it. Here a floor is any solid or one-way tile with open air over
 * it, on whatever storey, and a run is a maximal stretch of them side by side in one row. A step, a kerb or
 * an edge ends it; a gate does not, because an open gate is walked straight through.
 */
export function storeyRuns(map: TileMap): FlatRun[] {
  const isFloor = (col: number, row: number): boolean => {
    const tile = tileAt(map, col, row)
    return (isSolid(tile) || isOneWay(tile)) && !isSolid(tileAt(map, col, row - 1))
  }
  const runs: FlatRun[] = []
  for (let row = 1; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (!isFloor(col, row)) continue
      const firstCol = col
      while (col + 1 < map.cols && isFloor(col + 1, row)) col += 1
      runs.push({ firstCol, lastCol: col, cols: col - firstCol + 1, row })
    }
  }
  return runs
}
