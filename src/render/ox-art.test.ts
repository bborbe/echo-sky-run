import { describe, expect, it } from 'vitest'
import {
  OX_FLOOR_Y,
  OX_GEN_REACH,
  OX_GEN_TOP_Y,
  OX_GEN_X,
  OX_LOOK_F,
  OX_MIDDLE_X,
  OX_RIDE_TOP_Y,
  OX_STRIP_X0,
  OX_STRIP_X1,
  OX_STRIP_Y0,
  OX_STRIP_Y1,
  advanceOx,
  createOxState,
  oxView,
  oxWatch,
  respawnOx,
  type OxState,
  type OxView,
} from '../boss/ox.ts'
import { OX_ENDING_F, OX_ENTRANCE_F, oxEndingView, oxEntranceView } from '../boss/ox-show.ts'
import { paletteFor } from './art/palette.ts'
import { PIP_SMALL } from './art/pip.ts'
import { drawOx, drawOxHint } from './ox-draw.ts'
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

// --- Round 3's steam warning: the dashed Pip hops over the frame ---------------------------------

const HINT = '#9FD4E8'
const HINT_RIM = '#0B2530'

interface Dab {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly ink: string
}

/** Everything `drawOxHint` puts down for a view. */
function hintDabs(view: OxView, reducedMotion = false): Dab[] {
  const out: Dab[] = []
  const target = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect(x: number, y: number, w: number, h: number) {
      out.push({ x, y, w, h, ink: String(target.fillStyle) })
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {},
  }
  drawOxHint(target as unknown as CanvasRenderingContext2D, view, reducedMotion)
  return out
}

/** The dashed Pip's pixels (the hint ink), or null when the hint is not drawn. */
function dashedPip(view: OxView, reducedMotion = false): { x0: number; x1: number; y0: number; y1: number; feet: number; n: number } | null {
  const px = hintDabs(view, reducedMotion).filter((r) => r.ink === HINT)
  if (px.length === 0) return null
  let x0 = Infinity
  let x1 = -1
  let y0 = Infinity
  let y1 = -1
  for (const r of px) {
    x0 = Math.min(x0, r.x)
    x1 = Math.max(x1, r.x + r.w - 1)
    y0 = Math.min(y0, r.y)
    y1 = Math.max(y1, r.y + r.h - 1)
  }
  return { x0, x1, y0, y1, feet: y1 + 1, n: px.length }
}

/** The x of the two ear tips on the dashed Pip's top drawn row. */
function ears(view: OxView): number[] {
  const px = hintDabs(view).filter((r) => r.ink === HINT)
  const top = Math.min(...px.map((r) => r.y))
  return px
    .filter((r) => r.y === top)
    .map((r) => r.x)
    .sort((a, b) => a - b)
}

/** A round-1 view through the hint: the shell draws round 1 on a retry, which forgets round 3's hint. */
function resetHint(): void {
  hintDabs(oxView(createOxState()))
}

/** A fresh round-3 fight: the wind at its start and an Echo up in the fan wind. */
function round3(echoX = OX_MIDDLE_X): OxState {
  const s = createOxState()
  s.round = 3
  s.roundsWon = 2
  s.frames = 0
  s.echoAlive = true
  s.echoX = echoX
  return s
}

/** One frame of the room's round-3 step: his clock, then the watch of the Echo up in the fan wind. */
function step3(s: OxState, alive = true, echoX = OX_MIDDLE_X): OxView {
  advanceOx(s)
  oxWatch(s, alive, echoX, OX_RIDE_TOP_Y)
  return oxView(s)
}

describe('round 3’s steam warning shows the jump', () => {
  it('stands the dashed Pip inside the frame at the ride height, on the side away from the real Echo', () => {
    resetHint()
    const s = round3()
    const v = step3(s)
    expect(v.looking).toBe(true)
    expect(v.look).toBe(1)
    expect(v.strip).toBe('warn')
    const pip = dashedPip(v)
    expect(pip).not.toBeNull()
    expect(pip!.feet).toBe(OX_RIDE_TOP_Y)
    expect(pip!.y0).toBe(OX_RIDE_TOP_Y - 15)
    // Inside the frame's rectangle [128, 256) x [76, 96), at the ride height.
    expect(pip!.x0).toBeGreaterThanOrEqual(OX_STRIP_X0)
    expect(pip!.x1).toBeLessThan(OX_STRIP_X1)
    expect(pip!.y0).toBeGreaterThanOrEqual(OX_STRIP_Y0)
    expect(pip!.y1).toBeLessThan(OX_STRIP_Y1)
    // The Echo is at the frame's middle, so the dashed Pip stands in its right half: ears at 220, 228.
    expect(ears(v)).toEqual([OX_MIDDLE_X + 28, OX_MIDDLE_X + 36])
    // Round 1's hint Pip: the dark rim and the dashed hint ink, in Pip's own ears-and-body shape.
    expect(hintDabs(v).some((r) => r.ink === HINT_RIM)).toBe(true)
    expect(pip!.n).toBeGreaterThan(30)
  })

  it('stands clear of the real Pip wherever the Echo rides, and keeps its side while the Echo drifts', () => {
    for (const echoX of [100, 140, 176, 190, 192, 193, 210, 240, 280]) {
      resetHint()
      const s = round3(echoX)
      const v = step3(s, true, echoX)
      const pip = dashedPip(v)
      expect(pip, `echo at ${echoX}`).not.toBeNull()
      // The real Pip's 16 px sprite spans echoX - 8 .. echoX + 8: the dashed Pip never shares a column.
      expect(pip!.x0 > echoX + 8 || pip!.x1 < echoX - 8, `echo at ${echoX}: dashed ${pip!.x0}..${pip!.x1}`).toBe(true)
    }
    // The side is latched at the warning's first frame: an Echo drifting across the middle does not flip it.
    resetHint()
    const s = round3(190)
    const first = dashedPip(step3(s, true, 190))!
    expect(ears(oxView(s))).toEqual([OX_MIDDLE_X + 28, OX_MIDDLE_X + 36])
    for (const echoX of [192, 194, 196, 200]) {
      const v = step3(s, true, echoX)
      expect(v.looking).toBe(true)
      expect(dashedPip(v)!.x0, `echo drifted to ${echoX}`).toBe(first.x0)
    }
  })

  it('takes off as the lever is pulled — inside the window that survives — and is above the strip on every steam blow frame', () => {
    resetHint()
    const s = round3()
    const frames: { p: number; feet: number; strip: OxView['strip']; pull: number; looking: boolean; x0: number; x1: number; y0: number }[] = []
    let started = false
    let ended = false
    for (let i = 0; i < 120 && !ended; i++) {
      const v = step3(s)
      if (v.looking || v.pull >= 0) {
        started = true
        const p = v.looking ? v.look - 1 : OX_LOOK_F - 1 + v.pull
        const pip = dashedPip(v)
        expect(pip, `frame p ${p} draws the dashed Pip`).not.toBeNull()
        frames.push({ p, feet: pip!.feet, strip: v.strip, pull: v.pull, looking: v.looking, x0: pip!.x0, x1: pip!.x1, y0: pip!.y0 })
      } else if (started) ended = true
    }
    expect(ended).toBe(true)
    // The 19 look frames and the 30 pull frames (24 warning, 6 blow): every frame carries the hint.
    expect(frames.map((f) => f.p)).toEqual(Array.from({ length: 49 }, (_, i) => i))
    // The warning frame shows 43 frames: the 19 look frames and 24 pull frames before the blow.
    const warn = frames.filter((f) => f.strip === 'warn')
    expect(warn).toHaveLength(19 + 24)
    expect(warn.at(-1)!.p).toBe(42)
    // Standing on the ghost through the look: the feet at the ride height, the Pip inside the frame.
    for (const f of frames.filter((f) => f.looking)) {
      expect(f.feet, `look p ${f.p}`).toBe(OX_RIDE_TOP_Y)
      expect(f.y0, `look p ${f.p}`).toBeGreaterThanOrEqual(OX_STRIP_Y0)
    }
    // Take-off: the first frame the feet leave the ride height — 20 frames after the frame came (the
    // pull's first step), inside the measured window that survives (15, 20, 25 or 30 f: 7 of 8 live).
    const takeoff = frames.find((f) => f.feet < OX_RIDE_TOP_Y)!
    expect(takeoff.p).toBe(OX_LOOK_F)
    expect(takeoff.p).toBeGreaterThanOrEqual(15)
    expect(takeoff.p).toBeLessThanOrEqual(30)
    // The frame before is the lever's pull at the ride height: the hop starts as the lever is pulled.
    expect(frames.find((f) => f.p === OX_LOOK_F - 1)).toMatchObject({ pull: 0, feet: OX_RIDE_TOP_Y })
    // Every steam blow frame (pull 24..29) has the whole dashed Pip above the strip: feet at or above
    // the strip's top y 76, so his 14 px box clears the 76..96 hitbox.
    const blows = frames.filter((f) => f.strip === 'blow')
    expect(blows).toHaveLength(6)
    for (const f of blows) {
      expect(f.pull).toBeGreaterThanOrEqual(24)
      expect(f.pull).toBeLessThanOrEqual(29)
      expect(f.feet, `blow pull ${f.pull}`).toBeLessThanOrEqual(OX_STRIP_Y0)
      expect(f.y0, `blow pull ${f.pull} on screen`).toBeGreaterThanOrEqual(0)
    }
    // It is the real held jump: at the apex (66.67 px above the ride height) through the blow.
    const apex = OX_RIDE_TOP_Y - 66.67
    for (const f of blows) expect(Math.abs(f.feet - apex), `blow pull ${f.pull}`).toBeLessThan(2)
    // Positive control: before the pull the dashed Pip never leaves the ride height.
    expect(frames.filter((f) => f.p < OX_LOOK_F - 1).every((f) => f.feet === OX_RIDE_TOP_Y)).toBe(true)
    // And the hop stays inside the frame's columns all the way up.
    for (const f of frames) {
      expect(f.x0).toBeGreaterThanOrEqual(OX_STRIP_X0)
      expect(f.x1).toBeLessThan(OX_STRIP_X1)
    }
  })

  it('shows on the first haul, hides after its steam blow is cleared, and returns after a steam death', () => {
    resetHint()
    const s = round3()
    // First haul: the hint on all 49 warning and blow frames, and none once the blow has ended.
    let shown = 0
    let cleared = false
    for (let i = 0; i < 120 && !cleared; i++) {
      const v = step3(s)
      if (v.looking || v.pull >= 0) {
        expect(dashedPip(v), `first haul frame ${i}`).not.toBeNull()
        shown++
      } else if (shown > 0) {
        expect(dashedPip(v), `after the first haul frame ${i}`).toBeNull()
        cleared = true
      }
    }
    expect(shown).toBe(19 + 30)
    expect(cleared).toBe(true)
    expect(oxView(s).answered).toBe(true)
    // A second haul in the same round: the hint stays away (the first haul was cleared).
    oxWatch(s, false, 0, 0)
    let second = 0
    for (let i = 0; i < 400 && second < 49; i++) {
      const v = step3(s)
      if (v.looking || v.pull >= 0) {
        expect(dashedPip(v), `second haul frame ${i}`).toBeNull()
        second++
      }
    }
    expect(second).toBe(49)
    // A steam death on a later haul: the death record (the blow's strip with the pull already
    // cleared) is drawn without the hop, and the hint is owed again.
    const d = round3()
    let h1 = false
    for (let i = 0; i < 120; i++) {
      const v = step3(d)
      if (v.looking || v.pull >= 0) h1 = true
      else if (h1) break
    }
    oxWatch(d, false, 0, 0)
    let died = false
    for (let i = 0; i < 400 && !died; i++) {
      const v = step3(d)
      if ((v.looking || v.pull >= 0) && d.pullF === 24) {
        expect(dashedPip(v), 'cleared: hidden on the second haul').toBeNull()
        respawnOx(d)
        const death = oxView(d)
        expect(death.strip).toBe('blow')
        expect(death.pull).toBe(-1)
        expect(dashedPip(death), 'the death record draws the steam, not the hop').toBeNull()
        died = true
      }
    }
    expect(died).toBe(true)
    // The round restarted: the next haul's warning shows the hint again, all 49 frames.
    let back = 0
    for (let i = 0; i < 120 && back < 49; i++) {
      const v = step3(d)
      if (v.looking || v.pull >= 0) {
        expect(dashedPip(v), `after the steam death frame ${i}`).not.toBeNull()
        back++
      }
    }
    expect(back).toBe(49)
  })

  it('a retry restarts the level in round 1, and round 3’s hint shows again', () => {
    resetHint()
    const s = round3()
    let hauling = false
    for (let i = 0; i < 120; i++) {
      const v = step3(s)
      if (v.looking || v.pull >= 0) hauling = true
      else if (hauling) break
    }
    expect(oxView(s).answered).toBe(true)
    // The retry: the level starts over in round 1, which the shell draws through the same hint.
    resetHint()
    // Round 3 again: the first haul's warning shows the hint.
    const again = round3()
    const v = step3(again)
    expect(v.looking).toBe(true)
    expect(dashedPip(v)).not.toBeNull()
  })

  it('under reduced motion the hop is two still pictures: standing through the look, at the apex from the pull on', () => {
    resetHint()
    const s = round3()
    const moving: { looking: boolean; feet: number }[] = []
    for (let i = 0; i < 120; i++) {
      const v = step3(s)
      if (!(v.looking || v.pull >= 0)) {
        if (moving.length > 0) break
        continue
      }
      moving.push({ looking: v.looking, feet: dashedPip(v)!.feet })
    }
    resetHint()
    const r = round3()
    const still: { looking: boolean; feet: number }[] = []
    for (let i = 0; i < 120; i++) {
      const v = step3(r)
      if (!(v.looking || v.pull >= 0)) {
        if (still.length > 0) break
        continue
      }
      still.push({ looking: v.looking, feet: dashedPip(v, true)!.feet })
    }
    expect(moving).toHaveLength(49)
    expect(still).toHaveLength(49)
    // Reduced motion: the look frames stand at the ride height, the pull frames stand at the apex.
    expect(new Set(still.filter((f) => f.looking).map((f) => f.feet))).toEqual(new Set([OX_RIDE_TOP_Y]))
    expect(new Set(still.filter((f) => !f.looking).map((f) => f.feet))).toEqual(new Set([Math.round(OX_RIDE_TOP_Y - 66.67)]))
    // With motion: the hop passes through many heights.
    expect(new Set(moving.map((f) => f.feet)).size).toBeGreaterThan(20)
  })
})
