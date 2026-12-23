// The checkpoint of Tempest Works, read off its painted pictures: claimed or not is seen by shape and by brightness.
import { describe, expect, it } from 'vitest'
import { FLAG_H, FLAG_STEPS, FLAG_W, TempestFlags } from './tempest-flag.ts'

type Picture = Map<number, string>
let last: Picture = new Map()
/** The picture a flag at x 0 shows. */
function shown(flags: TempestFlags, claimed: boolean, clock: number): Picture {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => {
      const px: Picture = new Map()
      const ctx = {
        fillStyle: '',
        fillRect: (x: number, y: number, w: number, h: number): void => {
          for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px.set(j * FLAG_W + i, ctx.fillStyle)
        },
      }
      return { px, getContext: () => ctx }
    },
  }
  const ctx = { drawImage: (img: { px: Picture }, x: number, y: number): void => { last = img.px; expect([x, y]).toEqual([0, 0]) } }
  flags.draw(ctx as unknown as CanvasRenderingContext2D, 0, FLAG_H, claimed, clock)
  return last
}
const light = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16)
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
}
/** The pixels right of the pole that are brighter than a dull cloth, and those in the lamp. */
const bright = (p: Picture, fromX: number, toX: number, fromY: number, toY: number): number =>
  [...p].filter(([at, hex]) => at % FLAG_W >= fromX && at % FLAG_W < toX && Math.floor(at / FLAG_W) >= fromY && Math.floor(at / FLAG_W) < toY && light(hex) > 0.55).length

describe('the checkpoint of Tempest Works', () => {
  const flags = new TempestFlags()

  it('is a dark lamp and a limp dull cloth before, a lit lamp and a broad bright flag at the top after, without colour too', () => {
    const [open, claimed] = [shown(flags, false, 0), shown(flags, true, 0)]
    expect([bright(open, 10, FLAG_W, 0, 40), bright(open, 6, 12, 0, 6)]).toEqual([0, 0])
    expect(bright(claimed, 11, FLAG_W, 5, 24)).toBeGreaterThan(150)
    expect(bright(claimed, 6, 12, 1, 6)).toBeGreaterThan(20)
    // The limp cloth hangs under where the flying one is.
    const cloth = (p: Picture): number[] => [...p.keys()].filter((at) => at % FLAG_W > 13).map((at) => Math.floor(at / FLAG_W)).filter((y) => y < 40)
    expect(Math.min(...cloth(open))).toBeGreaterThanOrEqual(20)
    expect(Math.min(...cloth(claimed))).toBeLessThan(10)
  })

  it('flies with the run’s frames, and holds still at clock 0', () => {
    const steps = new Set(Array.from({ length: FLAG_STEPS }, (_, i) => JSON.stringify([...shown(flags, true, i * 9)])))
    expect(steps.size).toBe(FLAG_STEPS)
    expect(shown(flags, true, 0)).toBe(shown(flags, true, 0))
  })

  // The goal's pole is brass, so redder than it is blue.
  it('stands on a steel pole, not on a gilded one like the goal’s', () => {
    const pole = (p: Picture): string => p.get(30 * FLAG_W + 8)!
    const n = parseInt(pole(shown(flags, true, 0)).slice(1), 16)
    expect(n & 255).toBeGreaterThan(n >> 16)
  })
})
