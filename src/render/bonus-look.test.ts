import { describe, expect, it } from 'vitest'
import { BONUS_LOOK, drawBonusGridBand, drawBonusMapPanel } from './bonus-look.ts'

/** A 2d context stand-in that records every fill: its colour and its box. */
function recorder() {
  const fills: { fill: string; x: number; y: number; w: number; h: number }[] = []
  let fill = ''
  const ctx = {
    get fillStyle(): string {
      return fill
    },
    set fillStyle(value: string) {
      fill = value
    },
    fillRect(x: number, y: number, w: number, h: number): void {
      fills.push({ fill, x, y, w, h })
    },
    save(): void {},
    restore(): void {},
    beginPath(): void {},
    moveTo(): void {},
    lineTo(): void {},
    stroke(): void {},
    strokeStyle: '',
    lineWidth: 1,
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills }
}

describe('the bonus look on the level selection', () => {
  it('draws the bonus row band in snow, night and lamps: stars, horizon, snow bank and two lanterns', () => {
    const { ctx, fills } = recorder()
    drawBonusGridBand(ctx, 10, 20, 274, 32)
    const colours = new Set(fills.map((f) => f.fill))
    // Night sky over the strip, stars, the pale-gold horizon, the snow bank, and the lanterns' amber.
    for (const colour of [BONUS_LOOK.nightTop, BONUS_LOOK.nightMid, BONUS_LOOK.horizon, BONUS_LOOK.snow, BONUS_LOOK.lamp, BONUS_LOOK.lampLit]) {
      expect(colours, colour).toContain(colour)
    }
    expect(fills.some((f) => f.fill === BONUS_LOOK.star || f.fill === BONUS_LOOK.starDim || f.fill === BONUS_LOOK.starWarm)).toBe(true)
    // Two lanterns, one near each end of the band.
    const lamps = fills.filter((f) => f.fill === BONUS_LOOK.lamp)
    expect(lamps).toHaveLength(2)
    expect(Math.min(...lamps.map((l) => l.x))).toBeLessThan(20)
    expect(Math.max(...lamps.map((l) => l.x))).toBeGreaterThan(260)
  })

  it('draws the bonus map panel: night sky, snow hills, lanterns, the clock face and the stair behind it', () => {
    const { ctx, fills } = recorder()
    drawBonusMapPanel(ctx, 0, 0, 240, 200)
    const colours = new Set(fills.map((f) => f.fill))
    for (const colour of [
      BONUS_LOOK.nightTop,
      BONUS_LOOK.nightMid,
      BONUS_LOOK.horizon,
      BONUS_LOOK.snow,
      BONUS_LOOK.snowShade,
      BONUS_LOOK.hillMid,
      BONUS_LOOK.lamp,
      BONUS_LOOK.lampLit,
      BONUS_LOOK.clockFace,
      BONUS_LOOK.clockInk,
      BONUS_LOOK.clockRim,
      BONUS_LOOK.stone,
    ]) {
      expect(colours, colour).toContain(colour)
    }
    // The clock's face is a square of the warm face colour and the stair stands behind it.
    expect(fills.some((f) => f.fill === BONUS_LOOK.clockFace && f.w >= 20 && f.h >= 20)).toBe(true)
    // The thirteenth mark: a 2×2 amber dot on the dial, apart from the lantern heads.
    const dots = fills.filter((f) => f.fill === BONUS_LOOK.lamp && f.w === 2 && f.h === 2)
    expect(dots.length).toBeGreaterThanOrEqual(1)
    // Two lanterns hang on the right side of the panel.
    const lampHeads = fills.filter((f) => f.fill === BONUS_LOOK.lamp && f.w === 5 && f.h === 4)
    expect(lampHeads).toHaveLength(2)
    expect(lampHeads.every((l) => l.x > 150)).toBe(true)
  })

  it('is deterministic: the same picture twice is the same pixels', () => {
    const a = recorder()
    const b = recorder()
    drawBonusMapPanel(a.ctx, 0, 0, 240, 200)
    drawBonusMapPanel(b.ctx, 0, 0, 240, 200)
    expect(a.fills).toEqual(b.fills)
    const c = recorder()
    const d = recorder()
    drawBonusGridBand(c.ctx, 10, 20, 274, 32)
    drawBonusGridBand(d.ctx, 10, 20, 274, 32)
    expect(c.fills).toEqual(d.fills)
  })
})
