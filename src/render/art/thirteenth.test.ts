import { describe, expect, it } from 'vitest'
import { artKitFor, type ThirteenthHourKit } from '../../levels/art-kit.ts'
import { LEVEL_ROWS, PLACES } from '../../levels/test/test-thirteenth-hour.level.ts'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { DREAM_EATER_KEYS, DREAM_EATER_SQUASH, DREAM_EATER_WALK } from './enemies.ts'
import { isThirteenth, thirteenthColours, thirteenthGrid } from './thirteenth.ts'
import { INK, THIRTEENTH_DECOR, THIRTEENTH_PAINT, THIRTEENTH_THEME, THIRTEENTH_TERRAIN, paletteFor, skyFor } from './palette.ts'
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
    // A floor cell inside the grid with no decoration in front of it (col 20, clear of the tower and the pine).
    const x = 20 * TILE + 8
    const y = PLACES.floor * TILE + 1
    expect(x).toBeLessThan(grid.w)
    expect(colours[grid.data[y * grid.w + x]]).toBe(THIRTEENTH_THEME.ink.grassLip!)
    // Three rows deeper the ground is slate, never the sky or the lip.
    const slate = Object.values(THIRTEENTH_TERRAIN).filter((c) => c !== THIRTEENTH_TERRAIN.lip && c !== THIRTEENTH_TERRAIN.lipShade && c !== THIRTEENTH_TERRAIN.snowDeep)
    const deep = colours[grid.data[(PLACES.floor * TILE + 3 * TILE + 8) * grid.w + x]]
    expect(slate).toContain(deep)
  })

  it('does not bake snow behind a ? block or a belt', () => {
    const map = parseLevel(['.....', '.....', '?....', '>....', '#####'])
    const grid = thirteenthGrid(map, kit())
    // The cells of the ? block and the belt are left to the game's own prop painter.
    expect(grid.data[2 * TILE * grid.w + 8]).toBe(0)
    expect(grid.data[3 * TILE * grid.w + 8]).toBe(0)
    // The plain floor beside them is snow.
    expect(grid.data[(4 * TILE + 1) * grid.w + 24 * 0 + 3 * TILE + 8]).toBeGreaterThan(0)
  })

  it('runs the snow lip and the shelf on to a padded edge without a repeated end cap', () => {
    const pad = 2
    // A narrow room: a one-way shelf on a solid floor, the map's edge columns repeated into the pad.
    const map = parseLevel(['===', '###'])
    const grid = thirteenthGrid(map, kit(), { left: pad, right: pad })
    const colours = thirteenthColours(paletteFor(ID))
    // The snow lip runs on into the left padded column (grid x 0 = map col -pad).
    const lipY = 1
    expect(colours[grid.data[lipY * grid.w + 4]]).toBe(THIRTEENTH_THEME.ink.grassLip!)
    // The shelf's leftmost padded cell carries no end cap: its second row is the lip, not the outline.
    const boardX = (pad - 1) * TILE
    expect(colours[grid.data[1 * grid.w + boardX]]).toBe(THIRTEENTH_THEME.ink.grassLip!)
  })

  it('draws the thirteenth mark whole and the hand on it', () => {
    const grid = thirteenthGrid(parseLevel(LEVEL_ROWS), kit())
    const colours = thirteenthColours(paletteFor(ID))
    // The look room's tower dial: its geometry as `drawBelltower` lays it out.
    const x = Math.round(PLACES.belltower * TILE)
    const floor = PLACES.floor * TILE
    const w = 4 * TILE
    const top = floor - 112
    const roofH = Math.round(112 * 0.22)
    const bodyTop = top + roofH
    const dialR = Math.min(Math.round(w * 0.32), 14)
    const dialX = x + Math.round(w / 2)
    const dialY = bodyTop + roofH + Math.round((floor - bodyTop - roofH) * 0.38)
    const at = (px: number, py: number): string | undefined => colours[grid.data[py * grid.w + px]]
    // The thirteenth mark at the top is amber on both sides of the hand (its left half was once lost).
    const markY = dialY - Math.round(dialR * 0.68)
    expect(at(dialX - 1, markY)).toBe(THIRTEENTH_DECOR.windowAmber)
    expect(at(dialX + 1, markY)).toBe(THIRTEENTH_DECOR.windowAmber)
    // The hand stands straight up over it in the clock's ink.
    expect(at(dialX, markY)).toBe(THIRTEENTH_DECOR.clockInk)
    expect(at(dialX, dialY - 3)).toBe(THIRTEENTH_DECOR.clockInk)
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
