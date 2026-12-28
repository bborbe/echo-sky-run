import { describe, expect, it } from 'vitest'
import { artKitFor, type ThirteenthHourKit } from '../../levels/art-kit.ts'
import { LEVEL_ROWS, PLACES } from '../../levels/test/test-thirteenth-hour.level.ts'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { DREAM_EATER_KEYS, DREAM_EATER_SQUASH, DREAM_EATER_WALK } from './enemies.ts'
import { isThirteenth, thirteenthColours, thirteenthGrid } from './thirteenth.ts'
import { INK, THIRTEENTH_DECOR, THIRTEENTH_PAINT, THIRTEENTH_THEME, paletteFor, skyFor } from './palette.ts'
import { maskSize } from './mask.ts'

const ID = 'test-thirteenth-hour'

function kit(): ThirteenthHourKit {
  const own = artKitFor(ID)
  if (!isThirteenth(own)) throw new Error(`${ID} is not drawn as The Thirteenth Hour`)
  return own
}

/** Relative luminance per WCAG, from a `#rrggbb` string. */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const channel = (v: number): number => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

describe('The Thirteenth Hour kit', () => {
  it('is a dark kit of its own: its own palette, its own sky, and no earlier kit colour', () => {
    expect(isThirteenth(kit())).toBe(true)
    expect(paletteFor(ID)).not.toEqual(INK)
    expect(skyFor(ID).top).toBe(THIRTEENTH_THEME.sky.top!)
    expect(skyFor(ID).horizon).toBe(THIRTEENTH_THEME.sky.horizon!)
  })

  it('draws the snow lip on the floor and the snow ground under it', () => {
    const map = parseLevel(LEVEL_ROWS)
    const grid = thirteenthGrid(map, kit())
    const colours = thirteenthColours(paletteFor(ID))
    const y = PLACES.floor * TILE + 1
    // A column with no decoration in front of it: the goal column's snow lip is the lip white.
    const x = 26 * TILE + 8
    expect(colours[grid.data[y * grid.w + x]]).toBe(THIRTEENTH_THEME.ink.grassLip!)
    // Two rows deeper the ground is slate, not the sky.
    expect(colours[grid.data[(y + 2 * TILE) * grid.w + x]]).toBeDefined()
    expect(colours[grid.data[(y + 2 * TILE) * grid.w + x]]).not.toBe(colours[0])
  })

  it('keeps the Echo and the lamp at a contrast of at least 3 against every sky colour', () => {
    const sky = skyFor(ID)
    for (const [name, colour] of Object.entries(sky)) {
      expect(contrast(INK.echo, colour), `Echo glass vs sky.${name} ${colour}`).toBeGreaterThanOrEqual(3)
      expect(contrast(INK.lampGlass, colour), `lit lamp glass vs sky.${name} ${colour}`).toBeGreaterThanOrEqual(3)
      expect(contrast(INK.lampGlassLit, colour), `lit lamp core vs sky.${name} ${colour}`).toBeGreaterThanOrEqual(3)
      expect(contrast(INK.iceBlue, colour), `lamp post edge vs sky.${name} ${colour}`).toBeGreaterThanOrEqual(3)
      expect(contrast(INK.snowShade, colour), `lamp rim vs sky.${name} ${colour}`).toBeGreaterThanOrEqual(3)
      expect(contrast(THIRTEENTH_PAINT.windowLit, colour), `closing ring vs sky.${name} ${colour}`).toBeGreaterThanOrEqual(3)
    }
  })

  it('keeps the closing ring and the lit glass dark-edged against the snow and the house wall', () => {
    expect(contrast(INK.outline, THIRTEENTH_PAINT.windowLit)).toBeGreaterThanOrEqual(3)
    expect(contrast(INK.outline, INK.lampGlass)).toBeGreaterThanOrEqual(3)
    expect(contrast(INK.outline, THIRTEENTH_THEME.ink.grassLip!)).toBeGreaterThanOrEqual(3)
    expect(contrast(INK.lampGlass, THIRTEENTH_DECOR.wallLit)).toBeGreaterThanOrEqual(3)
  })

  it('gives the Dream-Eater two walk frames and a squash, all the same size and outlined', () => {
    expect(DREAM_EATER_WALK).toHaveLength(2)
    expect(maskSize(DREAM_EATER_WALK[0])).toEqual({ w: 18, h: 17 })
    expect(maskSize(DREAM_EATER_WALK[1])).toEqual({ w: 18, h: 17 })
    expect(maskSize(DREAM_EATER_SQUASH)).toEqual({ w: 18, h: 17 })
    // The eyes are the pale lamp ink; the body is dark plum.
    expect(Object.values(DREAM_EATER_KEYS)).toEqual(expect.arrayContaining(['outline', 'plum', 'plumDark', 'plumLight', 'plumEye']))
  })
})
