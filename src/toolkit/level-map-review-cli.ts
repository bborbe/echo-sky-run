/**
 * The whole-level map review's two halves: print the shape a reviewer must fill, and gate an answer
 * against the level it claims to describe.
 *
 *   node --experimental-strip-types src/toolkit/level-map-review-cli.ts --level 1-4 --template
 *   node --experimental-strip-types src/toolkit/level-map-review-cli.ts --level 1-4 --check review/lists/<sha>/1-4.map.json
 *
 * The section edges come from the same `measureFun` call the map draws its section overlay from, so a
 * review's spans are checked against the boundaries a reader actually sees — never a second, drifting
 * cut.
 */

import { readFileSync, readdirSync } from 'node:fs'
import { FUN_LEVELS } from '../levels/fun-levels.ts'
import { measureFun } from './fun.ts'
import { validateMapReview, type MapReviewLevel } from './level-map-review.ts'

/**
 * The level's tile rows, without the catalogue.
 *
 * `src/levels/catalogue.ts` and `test-rooms.ts` build their lists with Vite's `import.meta.glob`,
 * which does not exist under plain `node --experimental-strip-types` — importing either throws
 * `glob is not a function`. So the CLI walks the two level directories and imports each module
 * directly, which is the same set the glob would have produced and needs no hand-kept list.
 */
async function loadRows(id: string): Promise<readonly string[] | null> {
  const roots = [new URL('../levels/', import.meta.url), new URL('../levels/test/', import.meta.url)]
  for (const root of roots) {
    for (const name of readdirSync(root)) {
      if (!name.endsWith('.level.ts')) continue
      const module = (await import(new URL(name, root).href)) as {
        LEVEL_META?: { id?: string }
        LEVEL_ROWS?: readonly string[]
      }
      if (module.LEVEL_META?.id === id && module.LEVEL_ROWS !== undefined) return module.LEVEL_ROWS
    }
  }
  return null
}

function flag(name: string): string | undefined {
  const at = process.argv.indexOf(name)
  return at === -1 ? undefined : process.argv[at + 1]
}

const levelId = flag('--level')
if (levelId === undefined) {
  console.error('usage: level-map-review-cli --level <id> (--template | --check <path>)')
  process.exit(2)
}

const rows = await loadRows(levelId)
if (rows === null) {
  console.error(`unknown level: ${levelId}`)
  process.exit(2)
}
const cols = rows.reduce((n, row) => Math.max(n, row.length), 0)

const profile = FUN_LEVELS.find((entry) => entry.id === levelId)?.profile
const sections: { index: number; fromCol: number; toCol: number }[] = []
if (profile === undefined) {
  sections.push({ index: 0, fromCol: 0, toCol: cols - 1 })
} else {
  const edges = measureFun({ id: levelId, profile }).edgesCols
  for (let i = 0; i < edges.length - 1; i++) {
    sections.push({ index: i, fromCol: Math.round(edges[i]!), toCol: Math.round(edges[i + 1]!) })
  }
}

const level: MapReviewLevel = { id: levelId, cols, sections }

if (process.argv.includes('--template')) {
  const template = {
    level: levelId,
    sha: '<build sha>',
    sections: sections.map((section) => ({
      index: section.index,
      fromCol: section.fromCol,
      toCol: section.toCol,
      entries: [],
    })),
  }
  process.stdout.write(`${JSON.stringify(template, null, 2)}\n`)
  process.exit(0)
}

const checkPath = flag('--check')
if (checkPath === undefined) {
  console.error('usage: level-map-review-cli --level <id> (--template | --check <path>)')
  process.exit(2)
}

let raw: unknown
try {
  raw = JSON.parse(readFileSync(checkPath, 'utf8'))
} catch (err) {
  console.error(`cannot read ${checkPath}: ${String(err)}`)
  process.exit(2)
}

const problems = validateMapReview(raw, level)
if (problems.length > 0) {
  console.error(`map review REJECTED — ${problems.length} problem(s):`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

const entries = (raw as { sections: { entries: unknown[] }[] }).sections.reduce((n, s) => n + s.entries.length, 0)
console.log(`map review ok — ${entries} ranked entries across ${sections.length} sections, ${levelId} (${cols} cols)`)
