// The map's layout half: crop windows, tick columns and the two-SHA stamp. Pure, so it is a unit test
// rather than a browser run — the drawing itself is exercised by `make level-map`.

import { describe, expect, it } from 'vitest'
import {
  CROP_COLS,
  CROP_OVERLAP,
  LEGEND,
  MAP_TILE_PX,
  OVERLAY_ALL,
  cropWindows,
  overlayLegend,
  stampText,
  tickColumns,
} from './level-map.ts'

describe('cropWindows', () => {
  it('covers every column of a level, first to last', () => {
    const windows = cropWindows(292)
    expect(windows[0]!.fromCol).toBe(0)
    expect(windows.at(-1)!.toCol).toBe(291)
    for (const window of windows) {
      expect(window.toCol).toBeGreaterThanOrEqual(window.fromCol)
      expect(window.toCol - window.fromCol + 1).toBeLessThanOrEqual(CROP_COLS)
      expect(window.x).toBe(window.fromCol * MAP_TILE_PX)
      expect(window.width).toBe((window.toCol - window.fromCol + 1) * MAP_TILE_PX)
    }
  })

  it('overlaps its neighbour so a feature on an edge is whole in one crop', () => {
    const windows = cropWindows(292)
    expect(windows.length).toBeGreaterThan(1)
    for (let i = 1; i < windows.length; i++) {
      const previous = windows[i - 1]!
      expect(windows[i]!.fromCol - previous.toCol).toBe(1 - CROP_OVERLAP)
    }
  })

  it('gives a level narrower than one crop a single window', () => {
    const windows = cropWindows(50)
    expect(windows).toHaveLength(1)
    expect(windows[0]).toEqual({ index: 0, fromCol: 0, toCol: 49, x: 0, width: 50 * MAP_TILE_PX })
  })

  it('returns nothing for an empty level', () => {
    expect(cropWindows(0)).toEqual([])
  })
})

describe('tickColumns', () => {
  it('labels from column 0 to the last whole multiple below the width', () => {
    const cols = tickColumns(292)
    expect(cols[0]).toBe(0)
    expect(cols.at(-1)).toBe(290)
    for (let i = 1; i < cols.length; i++) expect(cols[i]! - cols[i - 1]!).toBe(10)
  })
})

describe('stampText', () => {
  it('carries both SHAs, so a pre-rebuild render is distinguishable from HEAD', () => {
    const stamp = stampText('1-4', 292, '3cb17cd', '225bedf')
    expect(stamp).toContain('renderer 3cb17cd')
    expect(stamp).toContain('level 225bedf')
    expect(stamp).toContain('292 cols')
    expect(stamp).toContain('16px/tile')
  })
})

describe('LEGEND', () => {
  it('names every mark the tile format uses', () => {
    const keys = LEGEND.map((entry) => entry.key)
    for (const key of ['#', '=', 'S', 'F', 'C', 'g', 't', 'b', 'r', 'p', '?']) expect(keys).toContain(key)
  })
})

describe('overlayLegend', () => {
  it('names each overlay that is drawn, so none is left to guess at', () => {
    const labels = overlayLegend(OVERLAY_ALL).map((entry) => entry.label)
    for (const label of ['section', 'checkpoint', 'sprint path', 'echo place/use/expiry', 'death pit/hazard', 'human trace']) {
      expect(labels).toContain(label)
    }
  })

  it('names only the overlays that are on', () => {
    const labels = overlayLegend({ sections: true, path: true }).map((entry) => entry.label)
    expect(labels).toEqual(['section', 'sprint path'])
  })

  it('names nothing when every overlay is off', () => {
    expect(overlayLegend({ sections: false, checkpoints: false, path: false, echoes: false, deaths: false, human: false })).toEqual([])
  })
})
