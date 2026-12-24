import { describe, expect, it } from 'vitest'
import { OX_FLOOR_Y, OX_GEN_REACH, OX_GEN_TOP_Y, OX_GEN_X, OX_RIDE_TOP_Y, advanceOx, createOxState, oxView, type OxState, type OxView } from '../boss/ox.ts'
import { OX_ENDING_F, OX_ENTRANCE_F, oxEndingView, oxEntranceView } from '../boss/ox-show.ts'
import { paletteFor } from './art/palette.ts'
import { PIP_SMALL } from './art/pip.ts'
import { drawOx } from './ox-draw.ts'
import { shaftBesideFace } from './tempest-draw.ts'

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}
function contrast(a: string, b: string): number {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (hi + 0.05) / (lo + 0.05)
}

/** What `drawOx` leaves on the room's pixels: one colour each, or undefined where the hall shows. */
function picture(state: OxState, reducedMotion = false): (x: number, y: number) => string | undefined {
  const px = new Map<number, string>()
  const target = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect(x: number, y: number, w: number, h: number) {
      if (target.globalAlpha < 0.6) return
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px.set((y + j) * 1000 + x + i, target.fillStyle)
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {},
  }
  drawOx(target as unknown as CanvasRenderingContext2D, oxView(state), 192, 85, reducedMotion)
  return (x, y) => px.get(y * 1000 + x)
}

const INKS = paletteFor('test-stormwright')
const LIMIT = 3
/** The pixels just outside small Pip as he stands on an Echo up in the fans' air, from his middle. */
const ROUND_PIP = (() => {
  const mask = PIP_SMALL.idle[0]
  const solid = (x: number, y: number): boolean => (mask[y]?.[x] ?? '.') !== '.'
  const out: (readonly [number, number])[] = []
  for (let y = -1; y < 16; y++) for (let x = -1; x <= 16; x++) if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y + 1) || solid(x, y - 1))) out.push([x - 8, OX_RIDE_TOP_Y - 16 + y])
  return out
})()

/** The share of the ox's pixels round Pip that he stands off, at his worst place of the whole ride. */
function worst(at: (x: number, y: number) => string | undefined, reads: (hex: string) => number): number {
  let low = 1
  for (let mid = OX_GEN_X[0] + 24; mid <= OX_GEN_X[1] - 24; mid++) {
    const behind = ROUND_PIP.map(([x, y]) => at(mid + x, y)).filter((hex) => hex !== undefined)
    // Half of him in front of the ox is enough to count.
    if (behind.length < ROUND_PIP.length / 2) continue
    low = Math.min(low, behind.filter((hex) => reads(hex) >= LIMIT).length / behind.length)
  }
  return low
}

const calm = (round: 1 | 3 = 1): OxState => ({ ...createOxState(), round, frames: 10 })

describe('who rides past the ox stands off him', () => {
  it.each([['in rounds 1 and 2', calm()], ['in round 3', calm(3)], ['while he hauls', { ...calm(3), pullF: 8 }]] as const)('Pip’s dark outline, %s', (_, state) => {
    // The rest are the ox's own dark lines, one pixel wide each.
    expect(worst(picture(state), (hex) => contrast(INKS.outline, hex))).toBeGreaterThanOrEqual(0.6)
  })

  it('no orange lies behind his ears and face: the hat ends above him', () => {
    const at = picture(calm())
    const orange = (hex: string | undefined): boolean => {
      if (hex === undefined) return false
      const n = parseInt(hex.slice(1), 16)
      return n >> 16 > 150 && ((n >> 8) & 255) < 140 && (n & 255) < 70
    }
    for (let y = OX_RIDE_TOP_Y - 14; y < OX_RIDE_TOP_Y; y++) for (let x = 162; x < 222; x++) expect(orange(at(x, y)), `${x},${y}`).toBe(false)
  })

  it('the Echo, by its glass or by its edge, on every colour there is of him', () => {
    const at = picture(calm(3))
    const seen = new Set<string>()
    for (let y = OX_RIDE_TOP_Y - 18; y < OX_RIDE_TOP_Y + 4; y++) for (let x = 110; x < 274; x++) seen.add(at(x, y) ?? INKS.outline)
    expect(seen.size).toBeGreaterThan(8)
    for (const hex of seen) expect(Math.max(contrast(INKS.echo, hex), contrast(INKS.echoEdge, hex)), hex).toBeGreaterThanOrEqual(LIMIT)
  })

  it('the measure can say no: the old face was too dark for Pip’s outline', () => {
    expect(worst(() => '#4A3F50', (hex) => contrast(INKS.outline, hex))).toBe(0)
  })
})

describe('the picture and the rule', () => {
  it('keeps the generators where the rule has them, whatever he does', () => {
    const still = picture(calm(3))
    const haul = picture({ ...calm(3), pullF: 8 })
    for (const x of OX_GEN_X) {
      for (let i = -OX_GEN_REACH; i < OX_GEN_REACH; i++) for (let y = OX_GEN_TOP_Y; y < OX_GEN_TOP_Y + 12; y++) expect(haul(x + i, y), `${x + i},${y}`).toBe(still(x + i, y))
    }
  })

  it('draws nothing of him under the floor, on any frame of a haul', () => {
    const state = calm(3)
    state.pullF = 0
    for (let f = 0; f < 32; f++) {
      const at = picture(state)
      for (let x = 90; x < 294; x += 3) expect(at(x, OX_FLOOR_Y), `frame ${f}, ${x}`).toBeUndefined()
      advanceOx(state)
    }
  })
})

describe('reduced motion keeps the poses but shrinks the travel', () => {
  /** One pass over the fillRects the ox's painters put down for a view: the top y of each ink, and the inks drawn. */
  function inkTops(view: OxView, reducedMotion: boolean): { top: Map<string, number>; inks: Set<string> } {
    const top = new Map<string, number>()
    let dy = 0
    const target = {
      fillStyle: '',
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      fillRect(_x: number, y: number, w: number, h: number) {
        if (w <= 0 || h <= 0) return
        const ink = target.fillStyle
        const t = y + dy
        const was = top.get(ink)
        if (was === undefined || t < was) top.set(ink, t)
      },
      save() {},
      restore: () => void (dy = 0),
      translate: (_: number, y: number) => void (dy = y),
      beginPath() {},
      moveTo() {},
      lineTo() {},
      closePath() {},
      fill() {},
    }
    drawOx(target as unknown as CanvasRenderingContext2D, view, 192, 194, reducedMotion)
    return { top, inks: new Set(top.keys()) }
  }
  /**
   * How far the top of each ink travels over a run of frames, px: one pass per frame per motion
   * setting. Every tracked ink must be drawn on every sampled frame — a frame that drops an ink
   * would otherwise silently leave the travel calculation.
   */
  function travels(frames: readonly OxView[], reducedMotion: boolean, tracked: readonly string[]): Map<string, number> {
    const low = new Map<string, number>()
    const high = new Map<string, number>()
    for (let f = 0; f < frames.length; f++) {
      const top = inkTops(frames[f], reducedMotion).top
      for (const ink of tracked) expect(top.has(ink), `frame ${f} draws ${ink}`).toBe(true)
      for (const [ink, y] of top) {
        const lo = low.get(ink)
        if (lo === undefined || y < lo) low.set(ink, y)
        const hi = high.get(ink)
        if (hi === undefined || y > hi) high.set(ink, y)
      }
    }
    const out = new Map<string, number>()
    for (const [ink, lo] of low) out.set(ink, (high.get(ink) ?? lo) - lo)
    return out
  }
  const eyes = (view: OxView): boolean => inkTops(view, true).inks.has(EYE)
  const entrance = Array.from({ length: OX_ENTRANCE_F }, (_, f) => oxEntranceView(createOxState(), f))
  const ending = Array.from({ length: OX_ENDING_F }, (_, f) => oxEndingView(createOxState(), f))
  // The snout is drawn in the head sheet only (the hands use the face's other inks), so its top follows
  // the head and nothing else; the coat's deep shade is drawn in the body sheet only (the arms' sleeves
  // use the coat's other inks), so its top follows the shoulders.
  const FACE = '#A88C98'
  const COAT = '#103448'
  const EYE = '#F1EEDC'

  it('in the entrance, with reduced motion: head and body travel stay under 6 px, and the resting picture is reached', () => {
    const still = travels(entrance, true, [FACE, COAT])
    for (const ink of [FACE, COAT]) expect(still.get(ink), ink).toBeLessThanOrEqual(6)
    // Positive control: without it the head and body rise the full 50 and 34 px.
    const moving = travels(entrance, false, [FACE, COAT])
    expect(moving.get(FACE)).toBeGreaterThan(30)
    expect(moving.get(COAT)).toBeGreaterThan(20)
    // He starts asleep (eyes shut) and ends sitting up, eyes open, as before.
    expect(eyes(entrance[0])).toBe(false)
    expect(eyes(entrance[entrance.length - 1])).toBe(true)
  })

  it('in the ending, with reduced motion: head and body travel stay under 6 px, and the sleeping picture is reached', () => {
    const still = travels(ending, true, [FACE, COAT])
    for (const ink of [FACE, COAT]) expect(still.get(ink), ink).toBeLessThanOrEqual(6)
    const moving = travels(ending, false, [FACE, COAT])
    expect(moving.get(FACE)).toBeGreaterThan(30)
    expect(moving.get(COAT)).toBeGreaterThan(20)
    // He looks at the stump with his eyes open, and ends asleep, eyes shut, as before.
    expect(eyes(ending[30])).toBe(true)
    expect(eyes(ending[ending.length - 1])).toBe(false)
  })
})

describe('the updraft in front of him', () => {
  const lanes = [164, 172, 180, 188, 196, 204, 212, 220]
  it('leaves his eyes and his snout free, and is as strong as anywhere below his chin', () => {
    for (let floor = 112; floor <= 144; floor += 16) for (const x of lanes.slice(1, -1)) expect(shaftBesideFace(x, floor), `${x},${floor}`).toBe(0)
    for (let floor = 176; floor <= OX_FLOOR_Y; floor += 16) for (const x of lanes) expect(shaftBesideFace(x, floor), `${x},${floor}`).toBe(1)
  })

  it('is one shaft up to the fans’ air: its outer lanes never break off', () => {
    for (let floor = 112; floor <= OX_FLOOR_Y; floor += 16) for (const x of [lanes[0], lanes[7]]) expect(shaftBesideFace(x, floor), `${x},${floor}`).toBeGreaterThanOrEqual(0.7)
  })
})
