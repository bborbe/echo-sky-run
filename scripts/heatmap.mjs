#!/usr/bin/env node
/**
 * Render an exported death recording to a per-level SVG heatmap.
 *
 * The recording is either the file `?record=1` writes with E (`{ format, version, events }`, one
 * event per death carrying `level`, `x`, `y`, `cause` and `frame`) or the whole-session log the
 * SAVE LOG button writes (`format: 'echo-sky-run-session'`, whose `death` events are drawn the same
 * way). Nothing here reads the network — it takes a path and writes a path.
 *
 * SVG, not PNG: the output is text, so a test can assert a cell's count without an image decoder.
 *
 *   node scripts/heatmap.mjs shots/deaths.json shots/heatmap-1-2.svg --level 1-2 --cell 16
 *
 * Every level in the recording gets its own file when `--level` is omitted.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'

/** Cell size in pixels. One tile is 16 px, so the default buckets deaths per tile. */
export const DEFAULT_CELL = 16

/**
 * Bucket events into `cell`-sized squares. Returns one entry per occupied cell, sorted so the output
 * is stable: a recording with the same events always renders byte-identically.
 */
export function cellCounts(events, cell = DEFAULT_CELL) {
  if (!(cell > 0)) throw new Error(`cell size must be positive, got ${cell}`)
  const counts = new Map()
  for (const event of events) {
    const col = Math.floor(event.x / cell)
    const row = Math.floor(event.y / cell)
    const key = `${col},${row}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts]
    .map(([key, count]) => {
      const [col, row] = key.split(',').map(Number)
      return { col, row, count }
    })
    .sort((a, b) => a.row - b.row || a.col - b.col)
}

/** The heatmap as an SVG document. */
export function renderHeatmap(events, options = {}) {
  const cell = options.cell ?? DEFAULT_CELL
  const level = options.level ?? null
  const scoped = level === null ? events : events.filter((event) => event.level === level)
  const cells = cellCounts(scoped, cell)
  const maxCount = cells.reduce((max, c) => Math.max(max, c.count), 0)
  const cols = cells.reduce((max, c) => Math.max(max, c.col + 1), 1)
  const rows = cells.reduce((max, c) => Math.max(max, c.row + 1), 1)
  const width = cols * cell
  const height = rows * cell
  const title = `deaths${level === null ? '' : ` — level ${level}`} (${scoped.length})`

  const rects = cells
    .map((c) => {
      // Opacity carries the heat: the hottest cell is solid, a single death is faint but visible.
      const heat = maxCount === 0 ? 0 : c.count / maxCount
      const alpha = (0.15 + 0.85 * heat).toFixed(3)
      return (
        `<rect x="${c.col * cell}" y="${c.row * cell}" width="${cell}" height="${cell}" ` +
        `fill="#e03b3b" fill-opacity="${alpha}" stroke="#000" stroke-opacity="0.15"/>` +
        `<text x="${c.col * cell + cell / 2}" y="${c.row * cell + cell / 2}" ` +
        `font-family="ui-monospace,monospace" font-size="${Math.max(6, Math.round(cell * 0.5))}" ` +
        `text-anchor="middle" dominant-baseline="central" fill="#fff">${c.count}</text>`
      )
    })
    .join('')

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
    `viewBox="0 0 ${width} ${height}">` +
    `<title>${escapeXml(title)}</title>` +
    `<rect width="${width}" height="${height}" fill="#101820"/>` +
    rects +
    `</svg>\n`
  )
}

function escapeXml(text) {
  return text.replace(/[<>&"']/g, (ch) => {
    switch (ch) {
      case '<': return '&lt;'
      case '>': return '&gt;'
      case '&': return '&amp;'
      case '"': return '&quot;'
      default: return '&apos;'
    }
  })
}

/**
 * Read a recording and return its death events, refusing a file this script does not understand.
 * Both formats are read: the old death recording (`?record=1`'s E key: `{ format, version, events }`)
 * and the whole-session log the SAVE LOG button writes (`format: 'echo-sky-run-session'`), whose
 * `events` hold every readable event and whose `death` entries are the deaths the heatmap draws.
 */
export function readRecording(path) {
  const parsed = JSON.parse(readFileSync(path, 'utf8'))
  if (parsed === null || typeof parsed !== 'object' || !Array.isArray(parsed.events)) {
    throw new Error(`${path}: not a death recording (no events array)`)
  }
  if (parsed.format === 'echo-sky-run-session') {
    return parsed.events
      .filter((event) => event.kind === 'death')
      .map((event) => ({ level: event.level, x: event.x, y: event.y, cause: event.cause, frame: event.frame }))
  }
  return parsed.events
}

function parseArgs(argv) {
  const positional = []
  const options = {}
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--level') options.level = argv[++i]
    else if (arg === '--cell') options.cell = Number(argv[++i])
    else positional.push(arg)
  }
  return { positional, options }
}

function main() {
  const { positional, options } = parseArgs(process.argv.slice(2))
  const [input, output] = positional
  if (input === undefined) {
    console.error('usage: node scripts/heatmap.mjs <recording.json> [out.svg] [--level <id>] [--cell <px>]')
    process.exit(2)
  }
  const events = readRecording(input)
  const levels = options.level !== undefined ? [options.level] : [...new Set(events.map((e) => e.level))]

  if (output !== undefined) {
    const svg = renderHeatmap(events, options)
    writeFileSync(output, svg)
    console.log(`${output}: ${levels.join(',')} — ${events.length} deaths`)
    return
  }

  // No output path: one file per level beside the input.
  const stem = basename(input).replace(/\.[^.]+$/, '')
  for (const level of levels) {
    const path = `${stem}-${level}.svg`
    writeFileSync(path, renderHeatmap(events, { ...options, level }))
    console.log(`${path}: level ${level} — ${events.filter((e) => e.level === level).length} deaths`)
  }
}

if (process.argv[1] !== undefined && import.meta.url.endsWith(basename(process.argv[1]))) {
  main()
}
