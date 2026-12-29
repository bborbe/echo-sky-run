import { describe, expect, it } from 'vitest'
import { INK } from './palette.ts'
import { MUSHROOM_MARK, MUSHROOM_MARK_INK, paintMushroomMark } from './mushroom-mark.ts'

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: string }

function recorder(): { ctx: CanvasRenderingContext2D; rects: Rect[] } {
  const rects: Rect[] = []
  const target: Record<string, unknown> = {
    fillStyle: '',
    fillRect: (x: number, y: number, w: number, h: number): void => {
      rects.push({ x, y, w, h, style: String(target.fillStyle) })
    },
  }
  return { ctx: new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D, rects }
}

describe('the mushroom mark on the flag that makes Pip big', () => {
  it('is a 6×7 cap-and-stem in the Mushroom’s own colours', () => {
    expect(MUSHROOM_MARK).toHaveLength(7)
    for (const row of MUSHROOM_MARK) expect(row).toHaveLength(6)
    // Every ink the mark names is a real palette colour, and the cap is red with white spots.
    for (const name of Object.values(MUSHROOM_MARK_INK)) expect(INK[name], name).toBeTruthy()
    const drawn = MUSHROOM_MARK.join('')
    expect(drawn).toContain('r')
    expect(drawn).toContain('W')
    expect(MUSHROOM_MARK_INK.r).toBe('capRed')
    expect(MUSHROOM_MARK_INK.W).toBe('white')
  })

  it('paints one pixel per mark pixel at its own offset, in the mark’s inks', () => {
    const { ctx, rects } = recorder()
    paintMushroomMark(ctx, 10.4, 20.6, INK)
    const pixels = MUSHROOM_MARK.join('').replace(/\./g, '')
    expect(rects).toHaveLength(pixels.length)
    expect(rects.every((r) => r.w === 1 && r.h === 1)).toBe(true)
    expect(rects.every((r) => Number.isInteger(r.x) && Number.isInteger(r.y))).toBe(true)
    expect(Math.min(...rects.map((r) => r.x))).toBe(10)
    expect(Math.max(...rects.map((r) => r.x))).toBe(15)
    expect(Math.min(...rects.map((r) => r.y))).toBe(21)
    expect(Math.max(...rects.map((r) => r.y))).toBe(27)
    // The red cap is painted in the palette's cap red, not a raw colour of the mark's own.
    expect(rects.some((r) => r.style === INK.capRed)).toBe(true)
    expect(rects.some((r) => r.style === INK.white)).toBe(true)
  })
})
