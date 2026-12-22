import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { animation, type Animation } from './catalogue.ts'
import { CLEAR, type Mask } from './mask.ts'
import { INK, SKY, THEMES, allPalettes, paletteFor, skyFor, type Palette } from './palette.ts'

/** The ground family every theme must shift, or the level's floor still reads as 1-1's. */
const GROUND = [
  'grassLip',
  'grass',
  'grassLit',
  'earth',
  'earthDark',
  'earthLight',
  'earthPale',
  'pebble',
] as const

/** The hazards a player must tell apart without relying on hue (same set as greyscale.test.ts). */
const HAZARDS = [
  'goomba-walk',
  'turtle-walk',
  'spike-beetle-walk',
  'gust-wing-fly',
  'chaser-bot-walk',
  'crate-crab-walk',
  'crate-crab-windup',
  'crate-crab-snap',
  'crate-crab-claw',
  'hook-gull-fly',
  'hook-gull-lock',
  'hook-gull-dive',
  'glow-bat-hover',
  'mirror-slime-rest',
  'piston-legs',
  'piston-head',
] as const

/** The tile family a hazard must not be confused with. */
const TILES = ['tile-top', 'tile-fill', 'tile-edges'] as const

/** Hue-blind luminance: the average of the three sRGB channels, bucketed to 16 levels. */
function grey(hex: string): number {
  const r = Number.parseInt(hex.slice(1, 3), 16)
  const g = Number.parseInt(hex.slice(3, 5), 16)
  const b = Number.parseInt(hex.slice(5, 7), 16)
  return Math.round((r + g + b) / 3 / 16)
}

/** A frame's silhouette plus its per-pixel grey value, through a given palette. */
function signature(anim: Animation, frame: Mask, palette: Palette): string {
  return frame
    .map((row) =>
      [...row]
        .map((ch) => (ch === CLEAR ? '..' : String(grey(palette[anim.keys[ch]])).padStart(2, '0')))
        .join(''),
    )
    .join('/')
}

describe('level themes', () => {
  it('1-1 resolves to the windmill-meadows kit palette; unknown levels resolve to the base', () => {
    expect(paletteFor('1-1')).toEqual(allPalettes().find((p) => p.id === 'kit windmill-meadows')?.ink)
    expect(paletteFor('1-1')).not.toBe(INK)
    expect(paletteFor('')).toBe(INK)
    expect(skyFor('1-1')).toEqual(allPalettes().find((p) => p.id === 'kit windmill-meadows')?.sky)
    expect(skyFor('nope')).toBe(SKY)
  })

  it('gives 1-S its own colours: every key it overrides differs from the old 1-3 and from the kit 1-3 is drawn with', () => {
    // A copy of another level's palette with one hex tweaked would still read as that level's, so the assertion
    // is on the full overridden key set: every one of them has to move.
    const secret = THEMES['1-S']
    expect(secret, '1-S has no theme').toBeDefined()
    const keys = Object.keys(secret.ink) as (keyof Palette)[]
    expect(keys.length).toBeGreaterThan(0)
    for (const id of ['test-old-1-3', '1-3']) {
      const three = paletteFor(id)
      expect(three).not.toBe(INK)
      const unchanged = keys.filter((key) => secret.ink[key] === three[key])
      expect(unchanged, `1-S keeps the colour of ${id} on ${unchanged.join(', ')}`).toEqual([])
    }
    expect(paletteFor('1-S')).not.toBe(INK)
    // The same id must return the same object: the renderer compares palettes by identity.
    expect(paletteFor('1-S')).toBe(paletteFor('1-S'))
  })

  it('every themed level changes the ground family and the sky', () => {
    for (const id of Object.keys(THEMES)) {
      const palette = paletteFor(id)
      for (const key of GROUND) {
        expect(palette[key], `${id}.${key} still reads as the base`).not.toBe(INK[key])
      }
      const sky = skyFor(id)
      expect(sky.top, `${id} sky top`).not.toBe(SKY.top)
      expect(sky.horizon, `${id} sky horizon`).not.toBe(SKY.horizon)
    }
  })

  it('the themed palettes are pairwise different, in both layers', () => {
    const ids = Object.keys(THEMES)
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        expect(paletteFor(ids[i])).not.toEqual(paletteFor(ids[j]))
        expect(skyFor(ids[i])).not.toEqual(skyFor(ids[j]))
      }
    }
  })

  it('only known inks and sky colours are overridden, and every hex is valid', () => {
    for (const [id, theme] of Object.entries(THEMES)) {
      for (const key of Object.keys(theme.ink)) {
        expect(INK, `${id} overrides unknown ink ${key}`).toHaveProperty(key)
      }
      for (const key of Object.keys(theme.sky)) {
        expect(SKY, `${id} overrides unknown sky colour ${key}`).toHaveProperty(key)
      }
      for (const hex of [...Object.values(theme.ink), ...Object.values(theme.sky)]) {
        expect(hex, `${id} has a malformed hex`).toMatch(/^#[0-9A-Fa-f]{6}$/)
      }
    }
  })

  it('renders one fixed mask differently under every palette', () => {
    // The same frame through each palette: geometry is constant, so a difference can only come from
    // the colours. A cross-level shot diff would pass on level geometry alone and prove nothing.
    const anim = animation('goomba-walk')
    const frame = anim.frames[0]
    const render = (palette: Palette): string =>
      frame
        .map((row) =>
          [...row].map((ch) => (ch === CLEAR ? '..' : palette[anim.keys[ch]])).join(''),
        )
        .join('/')
    const seen = new Map<string, string>()
    for (const { id, ink } of allPalettes()) {
      const rendered = render(ink)
      for (const [other, otherRendered] of seen) {
        expect(rendered, `${id} renders like ${other}`).not.toBe(otherRendered)
      }
      seen.set(id, rendered)
    }
  })

  it('has no level-local palette or tileset module', () => {
    // One tileset rule: a theme is a table in `palette.ts`, never a per-level copy of the art. A
    // level-local art module appearing here would mean the mechanism had been bypassed.
    const here = new URL('.', import.meta.url)
    const modules = readdirSync(here).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    expect(modules.filter((f) => /level|tileset/i.test(f))).toEqual([])
  })

  it('every palette keeps the hazards distinguishable in greyscale', () => {
    for (const { id, ink } of allPalettes()) {
      const seen = new Map<string, string>()
      for (const name of HAZARDS) {
        const anim = animation(name)
        const sig = signature(anim, anim.frames[0], ink)
        for (const [other, otherSig] of seen) {
          expect(sig, `${id}: ${name} is indistinguishable from ${other} in greyscale`).not.toBe(otherSig)
        }
        seen.set(name, sig)
      }
      for (const hazard of HAZARDS) {
        const anim = animation(hazard)
        const sig = signature(anim, anim.frames[0], ink)
        for (const tile of TILES) {
          const tileAnim = animation(tile)
          for (const frame of tileAnim.frames) {
            expect(sig, `${id}: ${hazard} reads like ${tile} in greyscale`).not.toBe(
              signature(tileAnim, frame, ink),
            )
          }
        }
      }
    }
  })
})
