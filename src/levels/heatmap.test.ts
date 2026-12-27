/**
 * The heatmap script: deaths land in the cell their coordinates name, and a different recording
 * produces a different map.
 *
 * The second assertion is the one that stops a hardcoded SVG from passing — one fixture alone can be
 * satisfied by a renderer that ignores its input.
 */

import { describe, expect, it } from 'vitest'
// @ts-expect-error — the heatmap is a plain-JS CLI under `scripts/`, outside tsconfig's `include`.
import { cellCounts, renderHeatmap } from '../../scripts/heatmap.mjs'

interface Event {
  readonly level: string
  readonly x: number
  readonly y: number
  readonly cause: 'pit' | 'hazard'
  readonly frame: number
}

function death(x: number, y: number, level = '1-2'): Event {
  return { level, x, y, cause: 'pit', frame: 0 }
}

describe('cellCounts', () => {
  it('buckets deaths into the cell their coordinates name', () => {
    // Cell 16: x 0–15 is col 0, x 16–31 is col 1, and the same split on y.
    const events = [death(1, 1), death(4, 2), death(20, 40), death(22, 45)]
    const cells = cellCounts(events, 16)

    expect(cells).toEqual([
      { col: 0, row: 0, count: 2 },
      { col: 1, row: 2, count: 2 },
    ])
  })

  it('counts a stack of deaths in one spot as one hot cell', () => {
    const events = [death(32, 32), death(33, 34), death(40, 40)]
    expect(cellCounts(events, 16)).toEqual([{ col: 2, row: 2, count: 3 }])
  })

  it('honours a custom cell size', () => {
    // At 8 px the two deaths at x=1 and x=20 fall into different columns than they do at 16 px.
    const events = [death(1, 1), death(20, 1)]
    expect(cellCounts(events, 8)).toEqual([
      { col: 0, row: 0, count: 1 },
      { col: 2, row: 0, count: 1 },
    ])
  })
})

describe('renderHeatmap', () => {
  it('writes one rect per occupied cell, carrying that cell count', () => {
    const svg = renderHeatmap([death(1, 1), death(4, 2), death(200, 100)], { cell: 16 })
    expect(svg.startsWith('<svg')).toBe(true)
    expect((svg.match(/<rect /g) ?? []).length).toBe(3) // background + two cells
    expect(svg).toContain('>2</text>')
    expect(svg).toContain('>1</text>')
  })

  it('produces a different map for a different recording', () => {
    const a = renderHeatmap([death(0, 0), death(0, 0), death(16, 0)], { cell: 16 })
    const b = renderHeatmap([death(64, 64)], { cell: 16 })
    expect(a).not.toBe(b)
    expect(cellCounts([death(0, 0), death(0, 0), death(16, 0)], 16)).not.toEqual(
      cellCounts([death(64, 64)], 16),
    )
  })

  it('scopes to one level when asked', () => {
    const events = [death(0, 0, '1-1'), death(0, 0, '1-2'), death(0, 0, '1-2')]
    expect(cellCounts(events.filter((e) => e.level === '1-2'), 16)).toEqual([
      { col: 0, row: 0, count: 2 },
    ])
    expect(renderHeatmap(events, { cell: 16, level: '1-1' })).toContain('level 1-1 (1)')
  })
})

describe('readRecording', () => {
  it('reads the whole-session log too: its death events become the heatmap events', async () => {
    const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    // @ts-expect-error — the heatmap is a plain-JS CLI under `scripts/`.
    const { readRecording } = await import('../../scripts/heatmap.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'esr-heatmap-'))
    try {
      const sessionPath = join(dir, 'session.json')
      writeFileSync(
        sessionPath,
        JSON.stringify({
          format: 'echo-sky-run-session',
          version: 1,
          meta: {},
          runs: [],
          marks: [],
          events: [
            { kind: 'echo', level: '1-1', frame: 10, x: 1, y: 2 },
            { kind: 'death', level: '1-2', frame: 30, x: 64, y: 88, cause: 'pit' },
            { kind: 'note', level: '1-2', frame: 40, x: 5, y: 6, text: 'here' },
          ],
        }),
      )
      expect(readRecording(sessionPath)).toEqual([{ level: '1-2', x: 64, y: 88, cause: 'pit', frame: 30 }])

      // The old death recording still reads exactly as before.
      const oldPath = join(dir, 'deaths.json')
      const oldEvents = [{ level: '1-2', x: 1, y: 2, cause: 'hazard', frame: 3 }]
      writeFileSync(oldPath, JSON.stringify({ format: 'echo-sky-run-deaths', version: 1, events: oldEvents }))
      expect(readRecording(oldPath)).toEqual(oldEvents)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
