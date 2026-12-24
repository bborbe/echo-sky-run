// The Stormwright's attack as it is drawn (`ox-draw.ts`): his own arm lifts the fist and lands it, the
// shadow band and the bright shock cover exactly the floor band that hurts, and round 3's strip edge
// and steam fill cover exactly the strip that hurts. Every measure is read off the drawn pixels.
import { describe, expect, it } from 'vitest'
import {
  OX_FLOOR_Y,
  OX_LOOK_F,
  OX_RIDE_TOP_Y,
  OX_SLAM_BLOW_F,
  OX_SLAM_H,
  OX_SLAM_HALF_W,
  OX_SLAM_MAX_X,
  OX_SLAM_MIN_X,
  OX_SLAM_TOP_Y,
  OX_SLAM_WINDUP_F,
  OX_STRIP_FROM_F,
  OX_STRIP_TO_F,
  OX_STRIP_X0,
  OX_STRIP_X1,
  OX_STRIP_Y0,
  OX_STRIP_Y1,
  advanceOx,
  createOxState,
  oxLever,
  oxView,
  oxWatch,
  respawnOx,
  type OxState,
  type OxView,
} from '../boss/ox.ts'
import { oxEndingView } from '../boss/ox-show.ts'
import { OX_INK, OX_LEVER_LEN, OX_LEVER_TILT, OX_PIVOT } from './art/ox.ts'
import { drawOx, drawOxHead, drawOxSlam, drawOxSlamStrip, drawPupils, oxPose, oxSlamHand } from './ox-draw.ts'

/** The attack's own inks, unique in the ox's drawing so they can be read back off the pixels. */
const SLAM_SHADE = '#06161F'
const SLAM_HATCH = '#0D2B3A'
const SLAM_EDGE = '#FF5A2A'
const SLAM_SHOCK = '#FFE45C'
const SLAM_CORE = '#FFFFFF'
const STRIP_EDGE = '#FFFFFF'
const STEAM = '#E8E4DC'
const STEAM_SHADE = '#AFC3C8'
const SHADOW_INKS: readonly string[] = [SLAM_SHADE, SLAM_HATCH, SLAM_EDGE]
const IMPACT_INKS: readonly string[] = [SLAM_SHOCK, SLAM_CORE]
const STEAM_INKS: readonly string[] = [STEAM, STEAM_SHADE]
/** His arm's own inks (the fist and sleeve) as drawn by `oxSlamArm`. */
const ARM_INKS: readonly string[] = [
  OX_INK.face, OX_INK.faceLit, OX_INK.faceDark, OX_INK.faceDeep,
  OX_INK.coat, OX_INK.coatLit, OX_INK.coatDark, OX_INK.coatRim,
  OX_INK.collar, OX_INK.collarLit, OX_INK.collarDark, OX_INK.line,
]

interface Pic {
  /** The colour at a room pixel, or undefined where nothing was drawn. */
  readonly at: (x: number, y: number) => string | undefined
  /** Every drawn pixel, keyed y * 1000 + x. */
  readonly px: ReadonlyMap<number, string>
}

/** What a painter leaves on the room's pixels: one colour each, or undefined where nothing was drawn. */
function picture(paint: (ctx: CanvasRenderingContext2D) => void): Pic {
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
    save() {},
    restore() {},
    rect() {},
    clip() {},
    translate() {},
  }
  paint(target as unknown as CanvasRenderingContext2D)
  return { at: (x, y) => px.get(y * 1000 + x), px }
}

interface Bounds {
  readonly x0: number
  readonly x1: number
  readonly y0: number
  readonly y1: number
  readonly n: number
}

/** The bounding box and count of the pixels of `inks` over a region of the picture (inclusive edges). */
function bounds(pic: Pic, inks: readonly string[], x0 = 0, x1 = 383, y0 = 0, y1 = 223): Bounds {
  let bx0 = Infinity
  let bx1 = -1
  let by0 = Infinity
  let by1 = -1
  let n = 0
  for (const [key, c] of pic.px) {
    if (!inks.includes(c)) continue
    const y = Math.floor(key / 1000)
    const x = key - y * 1000
    if (x < x0 || x > x1 || y < y0 || y > y1) continue
    n++
    if (x < bx0) bx0 = x
    if (x > bx1) bx1 = x
    if (y < by0) by0 = y
    if (y > by1) by1 = y
  }
  return { x0: bx0, x1: bx1, y0: by0, y1: by1, n }
}

/** The bounding box of `got` is the rectangle `want` (its own pixel count is checked separately). */
function expectRect(got: Bounds, want: { x0: number; x1: number; y0: number; y1: number }, label = ''): void {
  expect([got.x0, got.x1, got.y0, got.y1], label).toEqual([want.x0, want.x1, want.y0, want.y1])
}

/** The band's exact hit rectangle, inclusive pixels: [place - 48, place + 48) x [194, 208). */
const band = (place: number): Bounds => ({ x0: place - OX_SLAM_HALF_W, x1: place + OX_SLAM_HALF_W - 1, y0: OX_SLAM_TOP_Y, y1: OX_SLAM_TOP_Y + OX_SLAM_H - 1, n: OX_SLAM_HALF_W * 2 * OX_SLAM_H })
/** Round 3's exact hit rectangle, inclusive pixels: [128, 256) x [76, 96). */
const strip = (): Bounds => ({ x0: OX_STRIP_X0, x1: OX_STRIP_X1 - 1, y0: OX_STRIP_Y0, y1: OX_STRIP_Y1 - 1, n: (OX_STRIP_X1 - OX_STRIP_X0) * (OX_STRIP_Y1 - OX_STRIP_Y0) })

/** Step a fresh state of `round` with Pip's middle at `pipMid` until `want` holds. */
function stepped(round: 1 | 2 | 3, pipMid: number, want: (s: OxState, v: OxView) => boolean): OxState {
  const s = createOxState()
  s.round = round
  s.pipMid = pipMid
  for (let i = 0; i < 1300; i++) {
    advanceOx(s)
    const v = oxView(s)
    if (want(s, v)) return s
  }
  throw new Error(`never reached round ${round} pipMid ${pipMid}`)
}

const windupAt = (round: 1 | 2 | 3, place: number, f: number): OxState => stepped(round, place, (s, v) => v.slam === 'windup' && s.slamF === f)
const blowAt = (round: 1 | 2 | 3, place: number, f: number): OxState => stepped(round, place, (s, v) => v.slam === 'blow' && s.slamF === f)
/** The view the fight draws from: the live view, which carries the beat's own frame (as `oxField.status()` hands it out). */
const live = (s: OxState): OxView => oxEndingView(s, -1)
const bandView = (s: OxState, reduced = false): Pic => picture((ctx) => drawOxSlam(ctx, live(s), reduced))
const fullView = (s: OxState, reduced = false): Pic => picture((ctx) => drawOx(ctx, live(s), 192, 194, reduced))
const stripView = (s: OxState, reduced = false): Pic => picture((ctx) => drawOxSlamStrip(ctx, live(s), reduced))
/** A snapshot of the hand (the drawing returns one reused object). */
const hand = (s: OxState, reduced = false) => ({ ...oxSlamHand(live(s), 192, reduced) })
/** The hand on the lever for `side` at `lever`, in room px: the arm's starting pose. */
function gripHand(side: 0 | 1, lever: number): { x: number; y: number } {
  const a = lever * OX_LEVER_TILT
  const kx = Math.round(OX_PIVOT.x + Math.sin(a) * OX_LEVER_LEN)
  const ky = Math.round(OX_PIVOT.y - Math.cos(a) * OX_LEVER_LEN)
  const t = side === 0 ? 0.5 : 0.76
  return { x: OX_PIVOT.x + (kx - OX_PIVOT.x) * t, y: OX_PIVOT.y + (ky - OX_PIVOT.y) * t }
}
/** The pixels that differ between two pictures over a region. */
function changed(a: Pic, b: Pic, x0: number, x1: number, y0: number, y1: number): { n: number; x0: number; x1: number; y0: number; y1: number } {
  let n = 0
  let bx0 = Infinity
  let bx1 = -1
  let by0 = Infinity
  let by1 = -1
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (a.at(x, y) === b.at(x, y)) continue
      n++
      if (x < bx0) bx0 = x
      if (x > bx1) bx1 = x
      if (y < by0) by0 = y
      if (y > by1) by1 = y
    }
  }
  return { n, x0: bx0, x1: bx1, y0: by0, y1: by1 }
}
/** The pixels of `ink` inside a rectangle. */
function countInk(pic: Pic, inks: readonly string[], r: { x0: number; x1: number; y0: number; y1: number }): number {
  let n = 0
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (inks.includes(pic.at(x, y) ?? '')) n++
  return n
}
/** Every pixel of the rectangle's 2 px rim (the boundary drawn over the foreground) is one of `inks`. */
function rimIs(pic: Pic, inks: readonly string[], r: { x0: number; x1: number; y0: number; y1: number }, label: string): void {
  for (let y = r.y0; y <= r.y1; y++) {
    for (let x = r.x0; x <= r.x1; x++) {
      const rim = x <= r.x0 + 1 || x >= r.x1 - 1 || y <= r.y0 + 1 || y >= r.y1 - 1
      if (rim) expect(inks.includes(pic.at(x, y) ?? ''), `${label} rim ${x},${y}`).toBe(true)
    }
  }
}

const PLACES = [64, 65, 96, 128, 160, 192, 224, 256, 288, 319, 320] as const

describe('the floor band covers exactly the area that hurts', () => {
  it('the shadow band at the wind-up covers exactly [place - 48, place + 48] x [194, 208], all of it, nothing outside', () => {
    expect([OX_SLAM_MIN_X, OX_SLAM_MAX_X]).toEqual([64, 320])
    for (const place of PLACES) {
      for (const round of [1, 2, 3] as const) {
        const s = windupAt(round, place, 0)
        const v = oxView(s)
        expect(v.slamPlace, `round ${round} place ${place}`).toBe(place)
        const pic = bandView(s)
        const got = bounds(pic, SHADOW_INKS)
        expectRect(got, band(place), `round ${round} place ${place} shadow bounds`)
        expect(got.n, `round ${round} place ${place} shadow pixels`).toBe(band(place).n)
        // Every pixel of the hit band is drawn (shadow, hatch or edge), none of it left undrawn.
        const r = band(place)
        for (let y = r.y0; y <= r.y1; y++) {
          for (let x = r.x0; x <= r.x1; x++) expect(SHADOW_INKS.includes(pic.at(x, y) ?? ''), `round ${round} place ${place} ${x},${y}`).toBe(true)
        }
        // A clear top edge at y 194 and clear ends at place - 48 and place + 48.
        for (let x = r.x0; x <= r.x1; x++) expect(pic.at(x, OX_SLAM_TOP_Y), `top edge ${x}`).toBe(SLAM_EDGE)
        for (let y = r.y0; y <= r.y1; y++) {
          expect(pic.at(r.x0, y), `left end ${y}`).toBe(SLAM_EDGE)
          expect(pic.at(r.x1, y), `right end ${y}`).toBe(SLAM_EDGE)
        }
        // The blow's bright shape is not drawn in the wind-up.
        expect(bounds(pic, IMPACT_INKS).n).toBe(0)
      }
    }
  })

  it('the blow covers exactly the hit rectangle, across places and both clamps, every blow frame', () => {
    for (const place of PLACES) {
      const s = blowAt(1, place, OX_SLAM_WINDUP_F)
      const pic = bandView(s)
      expectRect(bounds(pic, IMPACT_INKS), band(place), `place ${place} impact bounds`)
      const r = band(place)
      // Every pixel of the hit rectangle is drawn in the impact's own bright colour; nothing bright outside.
      let drawn = 0
      for (let y = r.y0; y <= r.y1; y++) {
        for (let x = r.x0; x <= r.x1; x++) {
          if (IMPACT_INKS.includes(pic.at(x, y) ?? '')) drawn++
        }
      }
      expect(drawn, `place ${place} impact pixels`).toBe(r.n)
      expect(bounds(pic, IMPACT_INKS).n, `place ${place} nothing bright outside`).toBe(r.n)
      // No shadow band is left on the blow.
      expect(bounds(pic, [SLAM_SHADE, SLAM_HATCH]).n, `place ${place} shadow`).toBe(0)
    }
    // All 6 blow frames draw the full band, and the fist is at its middle on the floor.
    for (let f = OX_SLAM_WINDUP_F; f < OX_SLAM_WINDUP_F + OX_SLAM_BLOW_F; f++) {
      const s = blowAt(2, 160, f)
      const v = oxView(s)
      const pic = bandView(s)
      expectRect(bounds(pic, IMPACT_INKS), band(160), `blow frame ${f}`)
      const h = oxSlamHand(v, 192)
      expect(Math.abs(h.hx - 160), `fist at the middle frame ${f}`).toBeLessThanOrEqual(1)
      expect(h.hy, `fist on the floor frame ${f}`).toBe(OX_FLOOR_Y - 9)
      const full = fullView(s)
      // In the full picture the impact's 2 px rim runs unbroken over the fist and the lever, the fist's own
      // pixels sit at the middle on the floor, and the bright band is visible over the foreground parts.
      const r = band(160)
      rimIs(full, IMPACT_INKS, r, `blow frame ${f}`)
      expect(ARM_INKS, `fist ink at ${h.hx},${h.hy}`).toContain(full.at(h.hx, h.hy))
      const visible = countInk(full, IMPACT_INKS, r)
      expect(visible, `blow frame ${f} visible impact pixels`).toBeGreaterThanOrEqual(750)
      expect(bounds(full, IMPACT_INKS).n, `blow frame ${f} nothing bright outside`).toBe(visible)
    }
  })

  it('in the full picture the impact boundary is continuous over the arm and the lever, and the fist stays at its middle', () => {
    for (const [round, place] of [[1, 64], [1, 104], [1, 192], [1, 320], [2, 160], [3, 192]] as const) {
      const s = blowAt(round, place, OX_SLAM_WINDUP_F + 2)
      const h = hand(s)
      const full = fullView(s)
      const r = band(place)
      rimIs(full, IMPACT_INKS, r, `round ${round} place ${place}`)
      expect(ARM_INKS, `round ${round} place ${place} fist at middle`).toContain(full.at(h.hx, h.hy))
      const visible = countInk(full, IMPACT_INKS, r)
      // The rim alone is 424 px; the fist covers the middle; the bright band still shows well over a thousand px.
      expect(visible, `round ${round} place ${place} visible impact pixels`).toBeGreaterThanOrEqual(750)
      expect(bounds(full, IMPACT_INKS).n, `round ${round} place ${place} nothing bright outside`).toBe(visible)
    }
    // Reduced motion keeps the same continuous boundary and fist contact.
    const rb = blowAt(1, 192, 46)
    const full = fullView(rb, true)
    rimIs(full, IMPACT_INKS, band(192), 'reduced blow')
    expect(countInk(full, IMPACT_INKS, band(192)), 'reduced visible impact pixels').toBeGreaterThanOrEqual(750)
    expect(ARM_INKS).toContain(full.at(hand(rb, true).hx, hand(rb, true).hy))
  })

  it('in the full picture the wind-up warning edge stays continuous over the lever and the arm', () => {
    for (const [round, place] of [[1, 64], [1, 192], [1, 320], [2, 160], [3, 192]] as const) {
      for (const f of [0, OX_SLAM_WINDUP_F - 1]) {
        const s = windupAt(round, place, f)
        const full = fullView(s)
        const r = band(place)
        // Top edge (2 px) and both ends (2 px) are the warn edge, over whatever foreground the lever and arm put there.
        for (let x = r.x0; x <= r.x1; x++) {
          expect(full.at(x, r.y0), `round ${round} place ${place} f ${f} top ${x}`).toBe(SLAM_EDGE)
          expect(full.at(x, r.y0 + 1), `round ${round} place ${place} f ${f} top2 ${x}`).toBe(SLAM_EDGE)
        }
        for (let y = r.y0; y <= r.y1; y++) {
          expect(full.at(r.x0, y), `round ${round} place ${place} f ${f} left ${y}`).toBe(SLAM_EDGE)
          expect(full.at(r.x1, y), `round ${round} place ${place} f ${f} right ${y}`).toBe(SLAM_EDGE)
        }
      }
    }
  })

  it('the blow reads on the frame of a lethal hit, and the fist sits on the floor in the full picture', () => {
    for (const place of [64, 192, 320] as const) {
      const s = blowAt(1, place, 46)
      respawnOx(s)
      const v = oxView(s)
      expect(v.slam, `lethal place ${place}`).toBe('blow')
      expect(v.slamPlace).toBe(place)
      expectRect(bounds(bandView(s), IMPACT_INKS), band(place), `lethal place ${place}`)
      const full = fullView(s)
      const h = oxSlamHand(v, 192)
      expect(Math.abs(h.hx - place)).toBeLessThanOrEqual(1)
      expect(ARM_INKS).toContain(full.at(h.hx, h.hy))
    }
  })

  it('draws the shadow from the first wind-up frame and the bright shock only in the blow frames, every round', () => {
    for (const round of [1, 2, 3] as const) {
      const s = createOxState()
      s.round = round
      s.pipMid = 192
      let prev = 'none'
      let windups = 0
      let blows = 0
      for (let f = 0; f < 700; f++) {
        advanceOx(s)
        const v = oxView(s)
        const pic = bandView(s)
        if (v.slam === 'windup') {
          windups++
          expectRect(bounds(pic, SHADOW_INKS), band(v.slamPlace), `round ${round} f ${f} windup shadow`)
          expect(bounds(pic, IMPACT_INKS).n, `round ${round} f ${f} no shock in the wind-up`).toBe(0)
        } else if (v.slam === 'blow') {
          blows++
          if (prev !== 'blow') expect(prev, `round ${round} f ${f} first blow frame is preceded by the wind-up`).toBe('windup')
          expectRect(bounds(pic, IMPACT_INKS), band(v.slamPlace), `round ${round} f ${f} blow`)
          expect(bounds(pic, [SLAM_SHADE, SLAM_HATCH]).n, `round ${round} f ${f} no shadow on the blow`).toBe(0)
        } else {
          expect(bounds(pic, SHADOW_INKS).n, `round ${round} f ${f} nothing of the band without a slam`).toBe(0)
          expect(bounds(pic, IMPACT_INKS).n, `round ${round} f ${f} nothing bright without a blow`).toBe(0)
        }
        prev = v.slam
      }
      expect(windups, `round ${round} wind-ups`).toBeGreaterThan(0)
      expect(blows, `round ${round} blows`).toBeGreaterThan(0)
    }
    // Round 1's heads-up draws no band and no blow: only his fist closing.
    const up = stepped(1, 192, (_s, v) => v.headsUp)
    expect(oxView(up).headsUp).toBe(true)
    expect(oxView(up).slam).toBe('none')
    const pic = bandView(up)
    expect(bounds(pic, SHADOW_INKS).n).toBe(0)
    expect(bounds(pic, IMPACT_INKS).n).toBe(0)
  })

  it('the wind-up keeps his face fully visible, the fist raised beside his head, and the strain face from wind-up to blow', () => {
    // His face's own inks: the eye whites and the snout. The wind-up arm passes behind his head, never over it.
    const FACE_INKS: readonly string[] = [OX_INK.eye, OX_INK.eyeShade, OX_INK.snout, OX_INK.snoutLit, OX_INK.snoutDark, OX_INK.nostril]
    const FACE = { x0: 160, x1: 224, y0: 66, y1: 150 } as const
    const places = [64, 96, 128, 160, 176, 192, 208, 224, 256, 320] as const
    let sawEye = false
    let sawSnout = false
    let sawTeeth = false
    for (const round of [1, 2, 3] as const) {
      for (const place of places) {
        for (const f of place === 192 ? [0, OX_SLAM_WINDUP_F - 1] : [0]) {
          const s = windupAt(round, place, f)
          const a = fullView(s)
          // The face as his head draws it in this pose (the strain face): every eye/snout pixel of that face is
          // exactly what it is in the full picture, so neither the arm nor the fist covers it.
          const ref = picture((ctx) => {
            const pose = oxPose(live(s))
            drawOxHead(ctx, pose)
            drawPupils(ctx, pose, 192, 194)
          })
          expect(oxPose(live(s)).mood, `round ${round} place ${place} f ${f} strain face`).toBe('strain')
          const h = hand(s)
          expect(h.hy, `round ${round} place ${place} f ${f} fist above the band`).toBeLessThan(OX_SLAM_TOP_Y)
          expect(ARM_INKS, `round ${round} place ${place} f ${f} fist drawn at ${h.hx},${h.hy}`).toContain(a.at(h.hx, h.hy))
          for (let y = FACE.y0; y <= FACE.y1; y++) {
            for (let x = FACE.x0; x <= FACE.x1; x++) {
              const was = ref.at(x, y)
              if (was === undefined || !FACE_INKS.includes(was)) continue
              if (was === OX_INK.eye) sawEye = true
              if (was === OX_INK.snout || was === OX_INK.snoutLit || was === OX_INK.snoutDark) sawSnout = true
              expect(a.at(x, y), `round ${round} place ${place} f ${f} face ${x},${y}`).toBe(was)
            }
          }
          // The angry teeth show on the strain face, in every round.
          if (countInk(a, [OX_INK.tooth], FACE) > 0) sawTeeth = true
        }
      }
    }
    // The face was really there to cover: the eye whites, the snout and the bared teeth are in the box.
    expect(sawEye).toBe(true)
    expect(sawSnout).toBe(true)
    expect(sawTeeth).toBe(true)
    // The tired face shows only in between: a calm frame between beats.
    expect(oxPose(live(stepped(2, 104, (s, v) => v.slam === 'none' && s.elapsedF === 289))).mood).toBe('tired')
    // The blow keeps the strain face too.
    for (const round of [1, 2, 3] as const) {
      const b = blowAt(round, 192, OX_SLAM_WINDUP_F)
      expect(oxPose(live(b)).mood, `round ${round} blow strain face`).toBe('strain')
      expect(countInk(fullView(b), [OX_INK.tooth], FACE), `round ${round} blow teeth`).toBeGreaterThan(0)
    }
    // At the end of every rise the fist is high beside his head: at the place when it lies beside him, else beside
    // his head on the nearer side (x 132 left, 252 right) — and the blow brings it down to the place.
    for (const round of [1, 2, 3] as const) {
      for (const place of places) {
        const side: 0 | 1 = place <= 192 ? 0 : 1
        const want = side === 0 ? Math.min(place, 132) : Math.max(place, 252)
        const h = hand(windupAt(round, place, OX_SLAM_WINDUP_F - 1))
        expect(Math.abs(h.hx - want), `round ${round} place ${place} raised fist beside his head`).toBeLessThanOrEqual(1)
        expect(h.hy, `round ${round} place ${place} fist above the band`).toBeLessThan(OX_SLAM_TOP_Y - 100)
        const b = hand(blowAt(round, place, OX_SLAM_WINDUP_F))
        expect(Math.abs(b.hx - place), `round ${round} place ${place} blow lands at the place`).toBeLessThanOrEqual(1)
        expect(b.hy, `round ${round} place ${place} blow on the floor`).toBe(OX_FLOOR_Y - 9)
      }
    }
  })

  it('reduced motion keeps the whole shadow band and the whole blow shape; the arm stays close to its start pose', () => {
    const w0 = windupAt(1, 160, 0)
    const w1 = windupAt(1, 160, OX_SLAM_WINDUP_F - 1)
    const b = blowAt(1, 160, 46)
    // Full shadow band and full blow shape in both modes.
    expectRect(bounds(bandView(w1), SHADOW_INKS), band(160), 'reduced wind-up')
    expectRect(bounds(bandView(w1, true), SHADOW_INKS), band(160), 'reduced wind-up shape')
    expectRect(bounds(bandView(b), IMPACT_INKS), band(160), 'reduced blow')
    expectRect(bounds(bandView(b, true), IMPACT_INKS), band(160), 'reduced blow shape')
    // The arm's travel: normal rises far and drops to the floor; reduced lifts a little from its start and, at the
    // blow, simply switches to the fist on the floor at the place (a cut, no movement in between).
    const n0 = hand(w0)
    const n1 = hand(w1)
    const nb = hand(b)
    const r0 = hand(w0, true)
    const r1 = hand(w1, true)
    const rb = hand(b, true)
    expect(Math.abs(n1.hy - n0.hy), 'normal wind-up rise').toBeGreaterThan(40)
    expect(Math.abs(nb.hy - n1.hy), 'normal blow drop').toBeGreaterThan(100)
    expect(Math.abs(r1.hy - r0.hy), 'reduced wind-up lift is small').toBeLessThanOrEqual(14)
    expect(Math.abs(r1.hx - r0.hx), 'reduced wind-up drift is small').toBeLessThanOrEqual(16)
    expect(r1.hy, 'reduced fist above the band').toBeLessThan(OX_SLAM_TOP_Y)
    expect(r1.hy, 'reduced fist clear of the hat').toBeGreaterThan(76)
    expect(Math.abs(n1.hx - 132), 'normal raised fist beside his head').toBeLessThanOrEqual(1)
    expect(Math.abs(rb.hx - 160), 'reduced blow fist at the place').toBeLessThanOrEqual(1)
    expect(rb.hy, 'reduced blow fist on the floor').toBe(OX_FLOOR_Y - 9)
    // The reduced fist is still drawn at its hand in the full picture, at the blow (on the floor, at its middle)
    // and at the wind-up; the blow keeps the continuous rim and the fist contact.
    const fullBlow = fullView(b, true)
    expect(ARM_INKS).toContain(fullBlow.at(rb.hx, rb.hy))
    rimIs(fullBlow, IMPACT_INKS, band(160), 'reduced blow')
    expect(countInk(fullBlow, IMPACT_INKS, band(160)), 'reduced visible impact pixels').toBeGreaterThanOrEqual(750)
    expect(ARM_INKS).toContain(fullView(w1, true).at(r1.hx, r1.hy))
  })

  it('reduced motion: calm → cue → blow → recovery has no jump at the onset, the full band, and the arm back on the lever', () => {
    // Round 2's first floor beat, place 104 on the left belt: calm (elapsed 289), cue (290, wind-up frame 0), blow (334), recovery (340).
    const calm = stepped(2, 104, (s, v) => v.slam === 'none' && s.elapsedF === 289)
    const cue = windupAt(2, 104, 0)
    const blow = blowAt(2, 104, OX_SLAM_WINDUP_F)
    const recovery = stepped(2, 104, (s, v) => v.slam === 'none' && s.elapsedF === 340)
    const side: 0 | 1 = 0
    const g = gripHand(side, oxLever(cue.frames))
    const hc = hand(cue, true)
    const hb = hand(blow, true)
    // The cue starts at the lever hand it had the frame before: no jump at the onset.
    expect(Math.abs(hc.hx - g.x), 'reduced cue at the lever hand x').toBeLessThanOrEqual(1)
    expect(Math.abs(hc.hy - g.y), 'reduced cue at the lever hand y').toBeLessThanOrEqual(1)
    // Above the band, the cue differs from the calm frame only around the arm at the lever (a 1 px raster shift and
    // the closing fist), not by a travel: normal motion's wind-up lifts the fist far, reduced stays near the lever.
    // (Below the head sheet's bottom, y 163: the strain face is the intended change above that.)
    const delta = changed(fullView(calm, true), fullView(cue, true), 0, 383, 163, OX_SLAM_TOP_Y - 1)
    expect(delta.n, 'reduced cue change above the band').toBeGreaterThan(0)
    expect(delta.n, 'reduced cue change above the band stays small').toBeLessThan(600)
    expect(delta.y0, 'reduced cue change stays down by the arm').toBeGreaterThanOrEqual(163)
    const nCue = hand(cue)
    const nLast = hand(windupAt(2, 104, OX_SLAM_WINDUP_F - 1))
    const rLast = hand(windupAt(2, 104, OX_SLAM_WINDUP_F - 1), true)
    expect(Math.abs(nLast.hy - nCue.hy), 'normal wind-up lifts far').toBeGreaterThan(100)
    expect(Math.abs(rLast.hy - hc.hy), 'reduced wind-up stays close to the lever').toBeLessThanOrEqual(16)
    // The full shadow band is shown at the cue, and the full shock band at the blow; the wind-up stays near the
    // lever and the blow switches to the fist on the floor at the place (a cut at the blow, no movement in between).
    expectRect(bounds(bandView(cue, true), SHADOW_INKS), band(104), 'reduced cue band')
    expectRect(bounds(bandView(blow, true), IMPACT_INKS), band(104), 'reduced blow band')
    expect(Math.abs(hb.hx - 104), 'reduced blow fist at the place').toBeLessThanOrEqual(1)
    expect(hb.hy, 'reduced blow fist on the floor').toBe(OX_FLOOR_Y - 9)
    const fullBlow = fullView(blow, true)
    rimIs(fullBlow, IMPACT_INKS, band(104), 'reduced blow')
    expect(countInk(fullBlow, IMPACT_INKS, band(104)), 'reduced visible impact pixels').toBeGreaterThanOrEqual(750)
    expect(ARM_INKS, 'reduced blow fist drawn at its middle').toContain(fullBlow.at(hb.hx, hb.hy))
    // Recovery: no band, no impact, the near hand back on the lever at the grip.
    expect(live(recovery).slam).toBe('none')
    const rec = fullView(recovery, true)
    expect(bounds(rec, SHADOW_INKS).n, 'recovery shadow').toBe(0)
    expect(bounds(rec, IMPACT_INKS).n, 'recovery impact').toBe(0)
    expect(ARM_INKS).toContain(rec.at(Math.round(g.x), Math.round(g.y)))
  })

  it('the heads-up shows a distinct raised, closing fist on its first tick, against the calm frame before it', () => {
    const calm = stepped(1, 192, (s, v) => s.elapsedF === 269 && !v.headsUp)
    const first = stepped(1, 192, (s, v) => v.headsUp && s.elapsedF === 270)
    const last = stepped(1, 192, (s, v) => v.headsUp && s.elapsedF === 309)
    expect(live(calm).headsUp).toBe(false)
    expect(live(first).headsUp).toBe(true)
    const h = hand(first)
    // Raised at his shoulder (the near arm to Pip, left at 192), not on the lever, and already closing.
    expect(Math.abs(h.hx - 112), 'heads-up fist x').toBeLessThanOrEqual(1)
    expect(h.hy, 'heads-up fist raised at the shoulder').toBe(122)
    expect(h.clench, 'heads-up fist closing on the first tick').toBeGreaterThanOrEqual(0.25)
    expect(hand(last).clench, 'heads-up fist fully shut by the end').toBe(1)
    const a = fullView(first)
    const b = fullView(calm)
    expect(ARM_INKS, 'fist drawn at the raised hand on the first tick').toContain(a.at(h.hx, h.hy))
    // The whole drawing differs from the calm frame before it, in the raised arm's own place.
    const delta = changed(b, a, 0, 383, 0, OX_SLAM_TOP_Y - 1)
    expect(delta.n, 'first heads-up tick differs from the calm frame').toBeGreaterThan(120)
    const near = changed(b, a, h.hx - 16, h.hx + 16, h.hy - 16, h.hy + 16)
    expect(near.n, 'change around the raised fist').toBeGreaterThan(60)
    // No band and no strip in the heads-up.
    expect(bounds(a, SHADOW_INKS).n).toBe(0)
    expect(bounds(a, IMPACT_INKS).n).toBe(0)
  })

  it('a round 3 haul that jumps the wind clock does not erase the next fist lift: the hand rises from the beat frame', () => {
    const s = createOxState()
    s.round = 3
    let haulAt = -1
    let beatFrames = -1
    const rise: { f: number; hx: number; hy: number }[] = []
    let blowHand: { hx: number; hy: number } | null = null
    for (let i = 0; i < 420; i++) {
      advanceOx(s)
      const alive = s.elapsedF >= 150 && s.elapsedF <= 390
      if (oxWatch(s, alive, 192, OX_RIDE_TOP_Y)) haulAt = s.elapsedF
      const v = live(s)
      if (s.elapsedF >= 310 && s.elapsedF < 310 + OX_SLAM_WINDUP_F) {
        if (s.elapsedF === 310) beatFrames = v.frames
        const h = hand(s)
        rise.push({ f: s.elapsedF - 310, hx: h.hx, hy: h.hy })
      }
      if (s.elapsedF === 310 + OX_SLAM_WINDUP_F) blowHand = { ...hand(s) }
    }
    // The haul happened at 169 and moved the wind clock; the next beat's wind frames (110..153) are outside the old windows.
    expect(haulAt).toBe(169)
    expect(beatFrames).toBe(110)
    expect(rise).toHaveLength(OX_SLAM_WINDUP_F)
    const place = 182
    // Frame 0: the hand is at its lever grip (no snap to the floor, no jump); it rises to the raised fist beside
    // his head (x 132, the nearer side), and the blow brings it down to the place on the floor.
    const g = gripHand(0, oxLever(beatFrames))
    expect(Math.abs(rise[0].hx - g.x), 'lift starts at the lever hand x').toBeLessThanOrEqual(1)
    expect(Math.abs(rise[0].hy - g.y), 'lift starts at the lever hand y').toBeLessThanOrEqual(1)
    const last = rise[rise.length - 1]
    expect(Math.abs(last.hx - 132), 'raised fist beside his head by the end of the rise').toBeLessThanOrEqual(1)
    expect(last.hy, 'fist raised high').toBeLessThan(OX_SLAM_TOP_Y - 100)
    // It rises monotonically over the first frames and never sits at the lever for the whole wind-up.
    for (let i = 1; i < rise.length; i++) expect(rise[i].hy, `rise frame ${rise[i].f}`).toBeLessThanOrEqual(rise[i - 1].hy)
    expect(rise[0].hy - last.hy, 'full rise travelled').toBeGreaterThan(100)
    // The blow lands the fist on the floor at the place.
    expect(blowHand).not.toBeNull()
    expect(blowHand!.hy, 'fist on the floor on the blow').toBe(OX_FLOOR_Y - 9)
    expect(Math.abs(blowHand!.hx - place)).toBeLessThanOrEqual(1)
  })
})

describe('round 3’s strip covers exactly the area that hurts', () => {
  const lookFirst = (): OxState => {
    const s = createOxState()
    s.round = 3
    s.frames = 10
    s.echoAlive = true
    s.echoX = 192
    s.echoY = OX_RIDE_TOP_Y
    s.lookWind = 1
    s.lookSpan = OX_LOOK_F
    s.lookF = 1
    s.lookFrom = 1
    return s
  }
  const pulling = (pullF: number): OxState => {
    const s = createOxState()
    s.round = 3
    s.frames = 10
    s.echoAlive = true
    s.echoX = 192
    s.echoY = OX_RIDE_TOP_Y
    s.pullF = pullF
    return s
  }

  it('the warning edge sits on the rectangle’s boundary, never outside it, from the look’s first frame to the blow', () => {
    const r = strip()
    for (const s of [lookFirst(), pulling(0), pulling(OX_STRIP_FROM_F - 1)]) {
      const v = oxView(s)
      expect(v.strip).toBe('warn')
      const pic = stripView(s)
      expectRect(bounds(pic, [STRIP_EDGE]), r, `warn pull ${v.pull}`)
      // The four boundary rows/columns are the edge; nothing outside the rectangle is the edge.
      for (let x = r.x0; x <= r.x1; x++) {
        expect(pic.at(x, r.y0), `top ${x}`).toBe(STRIP_EDGE)
        expect(pic.at(x, r.y1), `bottom ${x}`).toBe(STRIP_EDGE)
      }
      for (let y = r.y0; y <= r.y1; y++) {
        expect(pic.at(r.x0, y), `left ${y}`).toBe(STRIP_EDGE)
        expect(pic.at(r.x1, y), `right ${y}`).toBe(STRIP_EDGE)
      }
      // No steam in the warning.
      expect(bounds(pic, STEAM_INKS).n).toBe(0)
    }
    // Reduced motion keeps the edge.
    expectRect(bounds(stripView(lookFirst(), true), [STRIP_EDGE]), r, 'reduced strip edge')
  })

  it('the blow fills exactly [128, 256] x [76, 96] with steam, nothing outside, all 6 frames and the lethal record', () => {
    const r = strip()
    const states: OxState[] = []
    for (let f = OX_STRIP_FROM_F; f <= OX_STRIP_TO_F; f++) states.push(pulling(f))
    // The lethal record: the blow kept one step through the respawn, its pull cleared.
    const lethal = pulling(OX_STRIP_FROM_F + 2)
    respawnOx(lethal)
    expect(oxView(lethal).strip).toBe('blow')
    states.push(lethal)
    for (const s of states) {
      const v = oxView(s)
      expect(v.strip).toBe('blow')
      const pic = stripView(s)
      expectRect(bounds(pic, STEAM_INKS), r, `pull ${v.pull}`)
      let drawn = 0
      for (let y = r.y0; y <= r.y1; y++) {
        for (let x = r.x0; x <= r.x1; x++) if (STEAM_INKS.includes(pic.at(x, y) ?? '')) drawn++
      }
      expect(drawn, `pull ${v.pull} steam pixels`).toBe(r.n)
      expect(bounds(pic, STEAM_INKS).n, `pull ${v.pull} nothing steam outside`).toBe(r.n)
      // The lighter puff ink is really there inside the strip, not only the flat base fill.
      expect(countInk(pic, [STEAM], r), `pull ${v.pull} puff ink inside`).toBeGreaterThan(60)
      // No warning edge is left on the blow.
      expect(bounds(pic, [STRIP_EDGE]).n).toBe(0)
    }
    // Reduced motion keeps the full steam fill and its puffs.
    const reduced = stripView(pulling(OX_STRIP_FROM_F + 2), true)
    expectRect(bounds(reduced, STEAM_INKS), r, 'reduced strip steam')
    expect(countInk(reduced, [STEAM], r), 'reduced puff ink inside').toBeGreaterThan(60)
    // In the full picture the strip reads over him: the whole rectangle is steam on the blow and nothing of the
    // harmless snort joins it or extends beyond it; the lighter puff ink shows inside; the white edge on the warning.
    for (const s of [pulling(OX_STRIP_FROM_F), pulling(OX_STRIP_FROM_F + 2), pulling(OX_STRIP_TO_F)]) {
      const blow = fullView(s)
      expectRect(bounds(blow, STEAM_INKS), r, `full blow pull ${live(s).pull} steam bounds`)
      for (let y = r.y0; y <= r.y1; y++) {
        for (let x = r.x0; x <= r.x1; x++) expect(STEAM_INKS.includes(blow.at(x, y) ?? ''), `full blow pull ${live(s).pull} ${x},${y}`).toBe(true)
      }
      expect(countInk(blow, [STEAM], r), `full blow pull ${live(s).pull} puff ink inside`).toBeGreaterThan(60)
    }
    const warn = fullView(lookFirst())
    expectRect(bounds(warn, [STRIP_EDGE]), r, 'full warn edge')
    expect(bounds(warn, STEAM_INKS).n, 'full warn no steam').toBe(0)
    for (let x = r.x0; x <= r.x1; x++) {
      expect(warn.at(x, r.y0), `full warn top ${x}`).toBe(STRIP_EDGE)
      expect(warn.at(x, r.y1), `full warn bottom ${x}`).toBe(STRIP_EDGE)
    }
  })

  it('draws the strip edge from the first warning frame before every steam blow frame, and steam only on blow frames', () => {
    const s = createOxState()
    s.round = 3
    let prev = 'none'
    let warns = 0
    let blows = 0
    for (let f = 0; f < 320; f++) {
      advanceOx(s)
      oxWatch(s, true, 192, OX_RIDE_TOP_Y)
      const v = oxView(s)
      const pic = stripView(s)
      if (v.strip === 'warn') {
        warns++
        expectRect(bounds(pic, [STRIP_EDGE]), strip(), `f ${f} edge`)
        expect(bounds(pic, STEAM_INKS).n, `f ${f} no steam in the warning`).toBe(0)
      } else if (v.strip === 'blow') {
        blows++
        if (prev !== 'blow') expect(prev, `f ${f} first steam blow frame is preceded by the warning`).toBe('warn')
        expectRect(bounds(pic, STEAM_INKS), strip(), `f ${f} steam`)
        expect(bounds(pic, [STRIP_EDGE]).n, `f ${f} no edge on the blow`).toBe(0)
      } else {
        expect(bounds(pic, [STRIP_EDGE]).n, `f ${f} nothing of the strip without a strip`).toBe(0)
        expect(bounds(pic, STEAM_INKS).n, `f ${f} no steam without a blow`).toBe(0)
      }
      prev = v.strip
    }
    expect(warns).toBeGreaterThan(0)
    expect(blows).toBe(6)
  })
})

describe('the warning reads on the room and over him', () => {
  const lum = (hex: string): number => {
    const n = parseInt(hex.slice(1), 16)
    const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
    return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
  }
  const contrast = (a: string, b: string): number => {
    const [lo, hi] = [lum(a), lum(b)].sort((x, y) => x - y)
    return (hi + 0.05) / (lo + 0.05)
  }
  const WALL = '#223B50'
  const FLOOR = '#3F8583'
  it('the shadow is darker than the floor and the hall, and its edge and the strip edge stand off what is behind them', () => {
    for (const back of [WALL, FLOOR, OX_INK.coat, OX_INK.coatLit]) {
      expect(lum(SLAM_SHADE), `shadow darker than ${back}`).toBeLessThan(lum(back))
      expect(lum(SLAM_HATCH), `hatch darker than ${back}`).toBeLessThan(lum(back))
    }
    for (const back of [WALL, OX_INK.coat, OX_INK.coatDeep]) expect(contrast(SLAM_EDGE, back), `band edge on ${back}`).toBeGreaterThanOrEqual(2)
    for (const back of [OX_INK.face, OX_INK.hat, OX_INK.horn, WALL]) expect(contrast(STRIP_EDGE, back), `strip edge on ${back}`).toBeGreaterThanOrEqual(1.5)
  })
})
