/**
 * Rebuild a recorded play session exactly: replay its inputs, verify its key frames, print the
 * readable timeline and draw the path with deaths, Echoes, warps and notes on the level map.
 *
 *   node --experimental-strip-types src/toolkit/session-rebuild-cli.ts <session.json> [--out <dir>] [--allow-commit-mismatch]
 *
 * The file is the one `?track=1`'s SAVE LOG button writes. The command compares the build commit the
 * file names with the code it runs on and refuses when they differ, naming the commit to check out —
 * a log fits only the game version it was recorded with. `--allow-commit-mismatch` rebuilds anyway
 * with a loud warning: for a file recorded on an earlier build of the same levels (the files from
 * `52b20ff0` and `95baef76` keep rebuilding on the fixed command). A key-frame mismatch is printed
 * loudly and the command exits non-zero, naming the frame.
 *
 * Exit codes: 0 rebuilt with zero mismatches; 2 usage error; 3 commit mismatch; 4 key-frame mismatch.
 */

import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { flagRules } from '../levels/level-rules.ts'
import { createBossFor } from '../levels/boss-for.ts'
import { rebuildSessionText, type RebuildLevel } from '../game/session-rebuild.ts'
import { parseSessionLog, type SessionLogFile } from '../game/session-log.ts'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))

interface LevelModule {
  LEVEL_META?: {
    id?: string
    boss?: boolean
    bossId?: string
    [key: string]: unknown
  }
  LEVEL_ROWS?: readonly string[]
}

/**
 * The level's tile rows and rules, without the catalogue.
 *
 * `src/levels/catalogue.ts` builds its list with Vite's `import.meta.glob`, which does not exist
 * under plain node, so the CLI walks the two level directories and imports each module directly —
 * the same set the glob produces, with no hand-kept list.
 */
async function loadLevel(id: string): Promise<RebuildLevel | null> {
  const roots = [new URL('../levels/', import.meta.url), new URL('../levels/test/', import.meta.url)]
  for (const root of roots) {
    for (const name of readdirSync(root)) {
      if (!name.endsWith('.level.ts')) continue
      const module = (await import(new URL(name, root).href)) as LevelModule
      if (module.LEVEL_META?.id !== id || module.LEVEL_ROWS === undefined) continue
      const meta = module.LEVEL_META
      // Cache the level's data, never the boss: a boss is state, so every replayed run builds its
      // own rules with a fresh fight, exactly as the browser gives every sim a fresh one.
      return {
        rows: module.LEVEL_ROWS,
        rules: () => {
          const boss = createBossFor(meta as Parameters<typeof createBossFor>[0])
          return { ...flagRules(meta as Parameters<typeof flagRules>[0]), ...(boss !== undefined ? { boss } : {}) }
        },
      }
    }
  }
  return null
}

function headCommit(): string {
  try {
    return execSync('git rev-parse HEAD', { cwd: REPO_ROOT, encoding: 'utf8' }).trim()
  } catch {
    return 'unknown'
  }
}

function flag(name: string): string | undefined {
  const at = process.argv.indexOf(name)
  return at === -1 ? undefined : process.argv[at + 1]
}

const positional = process.argv.slice(2).filter((arg, index, all) => {
  if (arg === '--out' || arg === '--allow-commit-mismatch') return false
  return all[index - 1] !== '--out'
})
const inputPath = positional[0]
if (inputPath === undefined) {
  console.error('usage: session-rebuild-cli <session.json> [--out <dir>] [--allow-commit-mismatch]')
  process.exit(2)
}
const allowCommitMismatch = process.argv.includes('--allow-commit-mismatch')

let file: SessionLogFile
try {
  file = parseSessionLog(readFileSync(inputPath, 'utf8'))
} catch (error) {
  console.error(`cannot read session log ${inputPath}: ${(error as Error).message}`)
  process.exit(2)
}

const head = headCommit()
if (file.meta.commit !== head) {
  if (!allowCommitMismatch) {
    console.error(
      `commit mismatch: the log was recorded on build ${file.meta.commit}, this checkout is ${head}. ` +
        `Check out the recorded build first: git checkout ${file.meta.commit} ` +
        `(or pass --allow-commit-mismatch for a log from an earlier build of the same levels)`,
    )
    process.exit(3)
  }
  console.error(
    `warning: the log was recorded on build ${file.meta.commit}, this checkout is ${head} — ` +
      `rebuilding anyway (--allow-commit-mismatch); check out ${file.meta.commit} for an exact match`,
  )
}

// The level loader is async; resolve every level the log names before rebuilding, so the pure
// rebuild can stay synchronous.
const levelCache = new Map<string, RebuildLevel>()
for (const level of new Set(file.runs.map((run) => run.level))) {
  const loaded = await loadLevel(level)
  if (loaded === null) {
    console.error(`session log names an unknown level: ${level}`)
    process.exit(2)
  }
  levelCache.set(level, loaded)
}

let rebuilt: ReturnType<typeof rebuildSessionText>
try {
  rebuilt = rebuildSessionText(readFileSync(inputPath, 'utf8'), (id) => levelCache.get(id) ?? null)
} catch (error) {
  console.error(`cannot rebuild ${inputPath}: ${(error as Error).message}`)
  process.exit(2)
}

const outDir = flag('--out') ?? dirname(inputPath)
mkdirSync(outDir, { recursive: true })
const stem = basename(inputPath).replace(/\.[^.]+$/, '')
const mapPaths: string[] = []
for (const [level, svg] of rebuilt.maps) {
  const mapPath = join(outDir, `${stem}-${level}.svg`)
  writeFileSync(mapPath, svg)
  mapPaths.push(mapPath)
}

for (const line of rebuilt.result.timeline) console.log(line)
for (const mapPath of mapPaths) console.log(`map: ${mapPath}`)

const mismatches = rebuilt.result.mismatches
if (mismatches.length > 0) {
  for (const mismatch of mismatches) {
    console.error(`KEY FRAME MISMATCH at frame ${mismatch.frame} (run ${mismatch.run}, level ${mismatch.level}): ${mismatch.detail}`)
  }
  console.error(`rebuild FAILED: ${mismatches.length} key-frame mismatch(es) — the log does not rebuild exactly`)
  process.exit(4)
}
const checked = rebuilt.result.runs.reduce((sum, run) => sum + run.keyframesChecked, 0)
const frames = rebuilt.result.runs.reduce((sum, run) => sum + run.replayedFrames, 0)
console.log(`rebuild OK: ${rebuilt.result.runs.length} run(s), ${frames} frames replayed, ${checked} key frames matched, 0 mismatches`)
