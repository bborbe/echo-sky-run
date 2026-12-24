import { describe, expect, it } from 'vitest'
import { BEETLE_BOX, BEETLE_H, BEETLE_SHAKE_F, BEETLE_W, GUARD_INKS, CHASER_BOX, CHASER_H, CHASER_HAND, CHASER_TURN_F, CHASER_W, ROLLER_STEPS, beetleFolded, beetleShaking, beetleSpiked, chaserMask, type ChaserPose } from './crown-guards.ts'
import { rollingAt } from '../crown-shown.ts'
import { opaqueBounds, pixelDiff, type Mask } from './mask.ts'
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

describe('the Royal Chaser', () => {
  const pose = (over: Partial<ChaserPose> = {}): ChaserPose => ({ view: 'right', arm: 'down', wheel: 0, lean: 0, prey: 'pip', ...over })
  const poses: readonly (readonly [string, ChaserPose])[] = [
    ['stands', pose()], ['rolls', pose({ lean: 2, wheel: 1 })], ['turns', pose({ view: 'front' })], ['reaches', pose({ arm: 'reach', lean: 2 })], ['looks up', pose({ arm: 'up' })], ['after a ghost', pose({ prey: 'ghost' })],
  ]

  it.each(poses)('%s: whole rows, an ink for every letter, and at most two px over his box but for the hand he reaches with', (_, p) => {
    const mask = chaserMask(p)
    inked(mask)
    expect([mask[0].length, mask.length]).toEqual([CHASER_W, CHASER_H])
    const { side, top, foot } = past(mask, CHASER_BOX.w, CHASER_BOX.h)
    expect(side).toBeLessThanOrEqual(p.arm === 'reach' ? CHASER_HAND : 2)
    expect(top).toBeLessThanOrEqual(3)
    expect(foot).toBe(0)
  })

  it('has all his weight at the bottom: the base is his widest part, without a gap, on every picture', () => {
    for (const [name, p] of poses) {
      const rows = chaserMask(p)
      const wide = rows.map((row) => row.replace(/^\.+|\.+$/g, '').length)
      const base = CHASER_H - 1 - 8
      expect(wide[base], name).toBe(20)
      expect(Math.max(...wide.slice(0, 15)), name).toBeLessThan(wide[base])
      expect(rows[base].replace(/^\.+|\.+$/g, ''), name).not.toContain('.')
      // Three rollers carry him, and nothing hangs between them that could pass for legs.
      expect(rows[CHASER_H - 3].match(/G+/g)?.length, name).toBe(3)
    }
  })

  it('shows what he is after by the shape of his eyes, and each pose apart from standing', () => {
    const eyes = (p: ChaserPose): number => chaserMask(p).filter((row) => row.includes('Y')).length
    expect([eyes(pose()), eyes(pose({ prey: 'ghost' }))]).toEqual([3, 1])
    for (const [name, p] of poses.slice(1, 5)) expect(pixelDiff(chaserMask(pose()), chaserMask(p)), name).toBeGreaterThan(40)
    for (let i = 1; i < ROLLER_STEPS; i++) expect(pixelDiff(chaserMask(pose()), chaserMask(pose({ wheel: i })))).toBeGreaterThan(3)
  })

  it('stands while he turns, and never passes the ends of his floor', () => {
    let turned = 0
    let last = rollingAt(0, 100).at
    for (let f = 1; f < 400; f++) {
      const { at, look } = rollingAt(f, 100)
      expect(at).toBeGreaterThanOrEqual(0)
      expect(at).toBeLessThanOrEqual(100)
      if (look.does === 'turn') {
        turned++
        expect(at).toBe(last)
      }
      last = at
    }
    expect(turned).toBeGreaterThanOrEqual(CHASER_TURN_F * 4)
  })
})
