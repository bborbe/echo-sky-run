import { describe, expect, it } from 'vitest'
import { BEETLE_BOX, BEETLE_H, BEETLE_SHAKE_F, BEETLE_W, GUARD_INKS, beetleFolded, beetleShaking, beetleSpiked } from './crown-guards.ts'
import { opaqueBounds, type Mask } from './mask.ts'
import { INK } from './palette.ts'

const inked = (mask: Mask): void => {
  expect(new Set(mask.map((row) => row.length)).size).toBe(1)
  for (const ch of new Set(mask.join('').replace(/\./g, ''))) expect(GUARD_INKS[ch], ch).toMatch(/^#[0-9A-F]{6}$/i)
}
/** What is drawn past a box whose middle is the picture's and whose foot is its last row. */
const past = (mask: Mask, w: number, h: number): { side: number; top: number; foot: number } => {
  const b = opaqueBounds(mask)
  const left = mask[0].length / 2 - w / 2
  return { side: Math.max(left - b.x, b.x + b.w - left - w), top: mask.length - h - b.y, foot: mask.length - b.y - b.h }
}

describe('the Royal Beetle', () => {
  const folded = [beetleFolded(0), beetleFolded(1)]
  const spiked = [beetleSpiked(0), beetleSpiked(1)]
  const shaking = ([0, 1, 2] as const).flatMap((stage) => ([0, 1] as const).map((side) => beetleShaking(stage, side)))

  it('has whole rows and an ink for every letter, and none of the ghost’s blue', () => {
    for (const mask of [...folded, ...spiked, ...shaking]) {
      inked(mask)
      expect([mask[0].length, mask.length]).toEqual([BEETLE_W, BEETLE_H])
    }
    expect(Object.values(GUARD_INKS)).not.toContain(INK.echo)
  })

  it('is drawn at most two px over the box that hurts, folded and raised, and stands on its floor', () => {
    for (const [masks, h] of [[folded, BEETLE_BOX.h], [spiked, BEETLE_BOX.h + BEETLE_BOX.spikes]] as const) {
      for (const mask of masks) {
        const { side, top, foot } = past(mask, BEETLE_BOX.w, h)
        expect(side).toBeLessThanOrEqual(2)
        expect(top).toBeLessThanOrEqual(2)
        // Nor much smaller: the picture must not promise room the box takes away.
        expect(top).toBeGreaterThanOrEqual(-1)
        expect(foot).toBe(0)
      }
    }
  })

  it('rises step by step while it shakes, and the raised one has no flat back', () => {
    const height = (mask: Mask): number => opaqueBounds(mask).h
    const steps = [folded[0], beetleShaking(0, 0), beetleShaking(1, 0), beetleShaking(2, 0), spiked[0]].map(height)
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1])
    expect(BEETLE_SHAKE_F).toBe(18)
    // Its points are white and one px wide.
    const top = spiked[0].findIndex((row) => row.includes('T'))
    expect(spiked[0][top].replace(/[.o]/g, '')).toBe('T')
  })
})
