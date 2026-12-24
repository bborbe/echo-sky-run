import { describe, expect, it } from 'vitest'
import { animation, type Animation } from './catalogue.ts'
import { CLEAR, type Keys, type Mask } from './mask.ts'
import { INK } from './palette.ts'

/**
 * The hazards a player must be able to tell apart without relying on hue: the five world-1 enemies,
 * and the piston's two parts — the head, and the scissor legs it stands on when extended. The windmill is a lift, not a hazard, so it is not here.
 */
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
  'hook-gull-guard',
  'hook-gull-dive',
  'glow-bat-hover',
  'mirror-slime-rest',
  'royal-beetle-walk',
  'royal-beetle-shake',
  'royal-beetle-spiked',
  'piston-legs',
  'piston-head',
] as const

/** The tile family a hazard must not be confused with. */
const TILES = ['tile-top', 'tile-fill', 'tile-edges'] as const

/**
 * Hue-blind luminance: the average of the three sRGB channels, bucketed to 16 levels. This is the
 * greyscale a player sees with a colour-vision deficiency — two pixels that differ only in hue land
 * on the same bucket, which is exactly the failure the test exists to catch.
 */
function grey(hex: string): number {
  const r = Number.parseInt(hex.slice(1, 3), 16)
  const g = Number.parseInt(hex.slice(3, 5), 16)
  const b = Number.parseInt(hex.slice(5, 7), 16)
  return Math.round((r + g + b) / 3 / 16)
}

/** A frame's silhouette plus its per-pixel grey value — the signature a player reads in greyscale. */
function signature(anim: Animation, frame: Mask): string {
  return frame
    .map((row) =>
      [...row]
        .map((ch) => (ch === CLEAR ? '..' : String(grey(INK[anim.keys[ch]])).padStart(2, '0')))
        .join(''),
    )
    .join('/')
}

/** The signature of a flat-coloured mask, for the control. */
function flatSignature(mask: Mask, hex: string): string {
  const bucket = String(grey(hex)).padStart(2, '0')
  return mask.map((row) => [...row].map((ch) => (ch === CLEAR ? '..' : bucket)).join('')).join('/')
}

/** A hazard's first drawn frame, through the real mask and the real palette keys. */
function hazardSignature(name: string): string {
  const anim = animation(name)
  return signature(anim, anim.frames[0])
}

describe('hazards read in greyscale, not only in colour', () => {
  it('every hazard has a distinct silhouette and luminance signature', () => {
    const seen = new Map<string, string>()
    for (const name of HAZARDS) {
      const sig = hazardSignature(name)
      for (const [other, otherSig] of seen) {
        expect(sig, `${name} is indistinguishable from ${other} in greyscale`).not.toBe(otherSig)
      }
      seen.set(name, sig)
    }
  })

  it('no hazard collapses into the tile family', () => {
    for (const hazard of HAZARDS) {
      const sig = hazardSignature(hazard)
      for (const tile of TILES) {
        const tileAnim = animation(tile)
        for (const frame of tileAnim.frames) {
          expect(sig, `${hazard} reads like ${tile} in greyscale`).not.toBe(signature(tileAnim, frame))
        }
      }
    }
  })

  it('fails the same assertion for a pair that differs only by hue', () => {
    // The known-positive control: two masks of the same shape, coloured by two hexes of equal
    // average luminance. They are different colours and the same greyscale — so the signature above
    // must call them equal. If this pair were distinguishable, the assertion could never fire.
    const mask: Mask = ['xxxx', 'xxxx']
    const keys: Keys = { x: 'refuse' }
    expect(INK[keys.x]).toBe('#FF5A4D')

    const red = '#FF0000'
    const green = '#00FF00'
    expect(red).not.toBe(green)
    expect(flatSignature(mask, red)).toBe(flatSignature(mask, green))
  })
})
