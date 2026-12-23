import { describe, expect, it } from 'vitest'
import { CROWN_INKS } from './art/crown-machines.ts'
import { opaqueBounds, type Mask } from './art/mask.ts'
import { INK } from './art/palette.ts'
import { PENDULUM, bobMask, linkMask, pendulumAt, pivotMask } from './crown-pendulum.ts'

describe('the pendulum', () => {
  it('swings by the clock alone: left end at 0, lowest at a quarter, right end at half, and the same every time', () => {
    const side = PENDULUM.rod * Math.sin((PENDULUM.half * Math.PI) / 180)
    expect(pendulumAt(0).x).toBeCloseTo(-side)
    expect(pendulumAt(PENDULUM.period / 2).x).toBeCloseTo(side)
    expect(pendulumAt(PENDULUM.period / 4).x).toBeCloseTo(0)
    expect(pendulumAt(PENDULUM.period / 4).y).toBeCloseTo(PENDULUM.rod)
    // Its rules say 98 px to each side and 46 up, 4.4 px a frame at most.
    expect(Math.round(side)).toBe(98)
    expect(Math.round(PENDULUM.rod - pendulumAt(0).y)).toBe(46)
    let fastest = 0
    for (let f = 1; f <= PENDULUM.period; f++) {
      const [a, b] = [pendulumAt(f - 1), pendulumAt(f)]
      fastest = Math.max(fastest, Math.hypot(b.x - a.x, b.y - a.y))
      expect(Math.hypot(b.x, b.y)).toBeCloseTo(PENDULUM.rod)
      expect(pendulumAt(f + PENDULUM.period).x).toBeCloseTo(b.x)
    }
    expect(fastest).toBeCloseTo(4.4, 1)
  })

  it('has a round bob one px over its box on every side, and nothing pointed or blue on it', () => {
    const bob = bobMask()
    expect(opaqueBounds(bob)).toEqual({ x: 0, y: 0, w: PENDULUM.box + 2, h: PENDULUM.box + 2 })
    const masks: readonly Mask[] = [bob, pivotMask(), linkMask(true, 0.4), linkMask(false, -0.4)]
    for (const mask of masks) {
      expect(new Set(mask.map((row) => row.length)).size).toBe(1)
      for (const ch of new Set(mask.join('').replace(/\./g, ''))) {
        expect(CROWN_INKS[ch], ch).toBeDefined()
        expect([INK.echo, INK.echoRim]).not.toContain(CROWN_INKS[ch])
      }
    }
  })

  it('has links that turn with the chain, flat and edge-on by turns', () => {
    const upright = opaqueBounds(linkMask(false, 0))
    const leaning = opaqueBounds(linkMask(false, 0.8))
    expect(upright.h).toBeGreaterThan(upright.w * 2)
    expect(leaning.w).toBeGreaterThan(upright.w + 2)
    expect(opaqueBounds(linkMask(true, 0)).w).toBeGreaterThan(upright.w + 2)
  })
})
