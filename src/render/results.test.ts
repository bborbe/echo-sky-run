import { beforeEach, describe, expect, it } from 'vitest'
import { coinsLine, formatDelta, medalLine, panelHeight, panelMetrics, resultsHeading, sectionLine, worldClearLine, Renderer, type RenderState } from './renderer.ts'
import { VIEW_H } from './camera.ts'
import { missingGlyphs } from './art/font.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { createSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Juice } from './juice.ts'

describe('the results screen lines', () => {
  it('formats a signed delta in tenths of a second', () => {
    expect(formatDelta(1.2)).toBe('+1.2')
    expect(formatDelta(-0.3)).toBe('-0.3')
    expect(formatDelta(0)).toBe('0.0')
    // A sub-tenth difference is even, not a spurious +0.0.
    expect(formatDelta(0.04)).toBe('0.0')
    expect(formatDelta(-0.04)).toBe('0.0')
  })

  it('draws the medal the clear earned, or a dash when it earned none', () => {
    expect(medalLine('GOLD')).toBe('MEDAL GOLD')
    expect(medalLine('AUTHOR')).toBe('MEDAL AUTHOR')
    expect(medalLine(null)).toBe('MEDAL --')
  })

  it('draws a section with its time and its delta, or a dash before a best exists', () => {
    expect(sectionLine({ label: 'S1', seconds: 4.2, delta: -0.3 })).toBe('S1 0:04.2 -0.3')
    expect(sectionLine({ label: 'S2', seconds: 12, delta: 1.2 })).toBe('S2 0:12.0 +1.2')
    expect(sectionLine({ label: 'S3', seconds: 3, delta: null })).toBe('S3 0:03.0 --')
  })

  it('every line is drawable by the pixel font, including the delta sign', () => {
    for (const line of [
      medalLine('AUTHOR'),
      medalLine('GOLD'),
      medalLine('SILVER'),
      medalLine('BRONZE'),
      medalLine(null),
      sectionLine({ label: 'S4', seconds: 10.1, delta: -7.2 }),
      sectionLine({ label: 'S1', seconds: 0.5, delta: 0 }),
    ]) {
      expect(missingGlyphs(line)).toEqual([])
    }
  })

  // The world-completion moment, two-sided: a world's last level heads the screen differently and
  // names the world under the stats; every other clear keeps today's heading and draws no extra line.
  it('gives a world clear its own heading and one line naming the world', () => {
    expect(resultsHeading(undefined)).toBe('LEVEL CLEAR')
    expect(resultsHeading('WORLD 1')).toBe('WORLD CLEAR')
    expect(worldClearLine(undefined)).toBeNull()
    expect(worldClearLine('WORLD 1')).toBe('WORLD 1 COMPLETE')
  })

  it('draws the world-clear heading and line with the pixel font', () => {
    for (const line of [resultsHeading(undefined), resultsHeading('WORLD 1'), worldClearLine('WORLD 1') ?? '']) {
      expect(missingGlyphs(line), line).toEqual([])
    }
  })

  it('writes the Relic Coin line as the word COINS and the level selection’s own slots', () => {
    expect(coinsLine({ found: 2, total: 3 })).toBe('COINS ◆◆◇')
    expect(coinsLine({ found: 0, total: 3 })).toBe('COINS ◇◇◇')
    expect(coinsLine({ found: 3, total: 3 })).toBe('COINS ◆◆◆')
    // A level that places no coins draws no line at all.
    expect(coinsLine({ found: 0, total: 0 })).toBeNull()
    expect(coinsLine(undefined)).toBeNull()
    for (const line of ['COINS ◆◆◇', 'COINS ◇◇◇', 'COINS ◆◆◆']) expect(missingGlyphs(line), line).toEqual([])
  })
})

/** A no-op 2d context, as the renderer tests use: only the recorded lines and box are asserted. */
function makeContext(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = { fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1 }
  const gradient = { addColorStop: (): void => {} }
  return new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'createLinearGradient' || property === 'createRadialGradient') return (): typeof gradient => gradient
      if (property === 'createImageData') return (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
      if (property === 'getImageData') return (_x: number, _y: number, w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
}
function makeCanvas(): HTMLCanvasElement {
  return { width: 0, height: 0, style: {}, getContext: (): CanvasRenderingContext2D => makeContext() } as unknown as HTMLCanvasElement
}

describe('the results panel with the Relic Coin line', () => {
  const MAP = parseLevel(['S........F', '..........', '..........', '..........', '##########'])
  beforeEach(() => {
    ;(globalThis as unknown as { document: unknown }).document = { createElement: (): HTMLCanvasElement => makeCanvas() }
  })

  function resultsState(sections: number, coins: { found: number; total: number } | undefined, feedback = false): RenderState {
    const sim = createSim(MAP)
    const rows = [
      { id: 'continue' as const, label: 'CONTINUE' },
      { id: 'retry' as const, label: 'RETRY' },
      { id: 'share' as const, label: 'SHARE' },
      { id: 'menu' as const, label: 'MENU' },
      ...(feedback ? [{ id: 'feedback' as const, label: 'FEEDBACK' }] : []),
    ]
    return {
      level: '3-1',
      map: sim.map,
      player: sim.player,
      prevX: sim.player.x,
      prevY: sim.player.y,
      echoes: sim.field.echoes,
      enemies: sim.enemies.enemies,
      mushrooms: sim.powers.mushrooms,
      switches: sim.switches,
      nimbus: sim.nimbus,
      props: sim.props,
      frames: 1929,
      usedBlocks: sim.usedBlocks,
      tick: 0,
      alpha: 1,
      power: sim.power,
      invuln: 0,
      checkpointClaimed: false,
      respawnX: 0,
      pose: 'idle',
      poseFrame: 0,
      facing: 1,
      juice: new Juice(),
      paused: false,
      runSeconds: 32.1,
      bestSeconds: 32.1,
      menu: {
        screen: 'results',
        items: rows,
        index: 0,
        music: 0.5,
        effects: 0.5,
        runSeconds: 32.1,
        bestSeconds: 32.1,
        medal: 'AUTHOR',
        sections: Array.from({ length: sections }, (_, i) => ({ label: `S${i + 1}`, seconds: 4.5, delta: null })),
        coins,
      },
    }
  }

  it('draws the COINS line on the results screen, and no line for a level without coins', () => {
    ;(globalThis as unknown as { window: unknown }).window = { innerWidth: 960, innerHeight: 540 }
    const withCoins = new Renderer(makeCanvas(), makeCanvas())
    withCoins.draw(resultsState(7, { found: 2, total: 3 }))
    expect(withCoins.overlayLines).toContain('COINS ◆◆◇')
    expect(withCoins.overlayLines.indexOf('COINS ◆◆◇')).toBe(withCoins.overlayLines.indexOf('MEDAL AUTHOR') + 1)

    const noCoins = new Renderer(makeCanvas(), makeCanvas())
    noCoins.draw(resultsState(7, undefined))
    expect(noCoins.overlayLines.some((line) => line.startsWith('COINS'))).toBe(false)
  })

  it('keeps an ordinary LEVEL CLEAR in the same place and size as before the compact layout', () => {
    // 7 sections + medal + COINS + 4 rows: the full spacing fits (h = 205 <= 222), so nothing moves.
    const lines = 4 + 7
    expect(panelMetrics(lines, 4)).toEqual({ padTop: 9, padBottom: 9, statGap: 4, rowGap: 8 })
    const h = 9 + 10 + lines * 10 + 4 + 4 * 12 + 8 + 7 + 9
    expect(h).toBe(205)
    for (const [innerWidth, innerHeight, viewW] of [[960, 540, 398], [1024, 768, 299]] as const) {
      ;(globalThis as unknown as { window: unknown }).window = { innerWidth, innerHeight }
      const renderer = new Renderer(makeCanvas(), makeCanvas())
      renderer.draw(resultsState(7, { found: 2, total: 3 }, false))
      const box = renderer.overlayBox!
      expect(box.h, `${innerWidth}x${innerHeight} height`).toBe(h)
      expect(box.y, `${innerWidth}x${innerHeight} top`).toBe(Math.round((VIEW_H - h) / 2))
      expect(box.x, `${innerWidth}x${innerHeight} left`).toBe(Math.round((viewW - box.w) / 2))
      expect(renderer.menuRows.rows).toHaveLength(4)
      expect(renderer.menuRows.rows[0].y).toBe(box.y + 9 + 10 + lines * 10 + 4 - 2)
      for (let i = 1; i < 4; i++) expect(renderer.menuRows.rows[i].y - renderer.menuRows.rows[i - 1].y).toBe(12)
    }
  })

  it('fits the tracked clear with the most sections any level has: FEEDBACK row, medal and COINS at 4:3 and 16:9', () => {
    const most = Math.max(...LEVEL_CATALOGUE.map((level) => level.sectionBounds?.length ?? 0)) + 1
    // Heading + time + best + medal + COINS + the sections: the stat block's line count.
    const lines = 4 + most
    expect(panelHeight(lines, 5, panelMetrics(lines, 5))).toBeLessThanOrEqual(VIEW_H - 2)
    for (const [innerWidth, innerHeight, viewW] of [[1024, 768, 299], [960, 540, 398]] as const) {
      ;(globalThis as unknown as { window: unknown }).window = { innerWidth, innerHeight }
      const renderer = new Renderer(makeCanvas(), makeCanvas())
      renderer.draw(resultsState(most, { found: 2, total: 3 }, true))
      const box = renderer.overlayBox!
      expect(box, `${innerWidth}x${innerHeight}`).not.toBeNull()
      expect(box.x, 'left edge').toBeGreaterThanOrEqual(0)
      expect(box.y, 'top edge').toBeGreaterThanOrEqual(0)
      expect(box.x + box.w, 'right edge').toBeLessThanOrEqual(viewW)
      expect(box.y + box.h, 'bottom edge').toBeLessThanOrEqual(VIEW_H)
      expect(renderer.overlayLines).toContain('COINS ◆◆◇')
      expect(renderer.overlayLines).toContain('FEEDBACK')
      // The mouse rows follow the compact layout: five rows, each inside the panel and the view.
      expect(renderer.menuRows.rows).toHaveLength(5)
      for (const row of renderer.menuRows.rows) {
        expect(row.x, 'row left').toBeGreaterThanOrEqual(box.x)
        expect(row.x + row.w, 'row right').toBeLessThanOrEqual(box.x + box.w)
        expect(row.y, 'row top').toBeGreaterThanOrEqual(box.y)
        expect(row.y + row.h, 'row bottom').toBeLessThanOrEqual(box.y + box.h)
      }
    }
  })
})
