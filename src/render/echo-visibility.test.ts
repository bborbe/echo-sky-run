import { describe, expect, it } from 'vitest'
import { PRISM_PAINT, allPalettes } from './art/palette.ts'
import { BACKGROUND_COLOURS, PALETTE } from './renderer.ts'

/** Relative luminance per WCAG, from a `#rrggbb` string. */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const channel = (v: number): number => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const r = channel((n >> 16) & 255)
  const g = channel((n >> 8) & 255)
  const b = channel(n & 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  const hi = Math.max(la, lb)
  const lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

/** The skies an edge of dark glass cannot stand out against: there the glass itself has to, by the same limit. */
const DARK_KITS: readonly string[] = ['kit prism-hollow', 'kit tempest-works', 'kit thirteenth-hour']

describe('Echo visibility', () => {
  // Play gate 2: "the ghost platforms are strange ... i can no see them". The Echo was pale blue on
  // a pale blue sky, which is a contrast failure, not a taste one.
  it('draws an outline that stands out against the sky', () => {
    expect(contrast(PALETTE.echoOutline, PALETTE.sky)).toBeGreaterThanOrEqual(3)
  })

  // Style C paints a sky gradient and three parallax layers behind the Echo, not one flat sky: the
  // dark edge has to hold against every colour back there, or the Echo vanishes over a hill.
  it('draws an edge that stands out against every background colour', () => {
    for (const colour of BACKGROUND_COLOURS) {
      expect(contrast(PALETTE.echoOutline, colour), colour).toBeGreaterThanOrEqual(3)
    }
  })

  it('draws an edge that stands out against every level sky', () => {
    // A theme changes the painted background, so the Echo's dark edge must hold against each
    // level's own sky, not only the base one. The Echo keeps one cyan across every level.
    for (const { id, sky } of allPalettes().filter((p) => !DARK_KITS.includes(p.id))) {
      for (const colour of Object.values(sky)) {
        expect(contrast(PALETTE.echoOutline, colour), `${id} ${colour}`).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('draws glass that glows against the dark skies of Prism Hollow and of Tempest Works', () => {
    // A cavern and World 4's night: a dark edge is lost on them, so the Echo's own cyan has to carry it.
    const dark = allPalettes().filter((p) => DARK_KITS.includes(p.id))
    expect(dark).toHaveLength(DARK_KITS.length)
    for (const { id, sky } of dark) {
      for (const colour of Object.values(sky)) {
        expect(contrast(PALETTE.echoFill, colour), `${id} ${colour}`).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('stands out against Prism Hollow’s waterfall, by its glass or by its edge', () => {
    // The falls run from bright foam to deep blue, right behind the play layer. Foam swallows the glass and
    // leaves the dark edge; the deep water swallows the edge and leaves the glass.
    const { waterLit, water, waterDeep } = PRISM_PAINT
    for (const colour of [waterLit, water]) expect(contrast(PALETTE.echoOutline, colour), colour).toBeGreaterThanOrEqual(3)
    expect(contrast(PALETTE.echoFill, waterDeep), waterDeep).toBeGreaterThanOrEqual(3)
  })

  it('draws a fill that reads against the sky even in greyscale', () => {
    expect(contrast(PALETTE.echoFill, PALETTE.sky)).toBeGreaterThanOrEqual(1.6)
  })
})
