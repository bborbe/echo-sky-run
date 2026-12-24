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
  oxView,
  oxWatch,
  respawnOx,
  type OxState,
  type OxView,
} from '../boss/ox.ts'
import { OX_INK } from './art/ox.ts'
import { drawOx, drawOxSlam, drawOxSlamStrip, oxSlamHand } from './ox-draw.ts'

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
const bandView = (s: OxState, reduced = false): Pic => picture((ctx) => drawOxSlam(ctx, oxView(s), reduced))
const fullView = (s: OxState, reduced = false): Pic => picture((ctx) => drawOx(ctx, oxView(s), 192, 194, reduced))
const stripView = (s: OxState, reduced = false): Pic => picture((ctx) => drawOxSlamStrip(ctx, oxView(s), reduced))
/** A snapshot of the hand (the drawing returns one reused object). */
const hand = (s: OxState, reduced = false) => ({ ...oxSlamHand(oxView(s), 192, reduced) })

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
      // The whole hit rectangle is drawn in the picture, and the fist's own pixels sit at its middle.
      const r = band(160)
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) expect(full.at(x, y), `full ${x},${y}`).toBeDefined()
      expect(ARM_INKS, `fist ink at ${h.hx},${h.hy}`).toContain(full.at(h.hx, h.hy))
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

  it('the wind-up leaves his face (eyes and snout) fully visible at every place, the fist above the hat at the place', () => {
    // His face's own inks: the eye whites and the snout. The wind-up arm passes behind his head, never over it.
    const FACE_INKS: readonly string[] = [OX_INK.eye, OX_INK.eyeShade, OX_INK.snout, OX_INK.snoutLit, OX_INK.snoutDark, OX_INK.nostril]
    const FACE = { x0: 160, x1: 224, y0: 66, y1: 150 } as const
    const places = [64, 96, 128, 160, 176, 192, 208, 224, 256, 320] as const
    let sawEye = false
    let sawSnout = false
    for (const round of [1, 2, 3] as const) {
      for (const place of places) {
        for (const f of place === 192 ? [0, OX_SLAM_WINDUP_F - 1] : [0]) {
          const s = windupAt(round, place, f)
          const calm = createOxState()
          calm.round = round
          calm.frames = s.frames
          calm.pipMid = s.pipMid
          const a = fullView(s)
          const b = fullView(calm)
          // His own fist is drawn above the band, and at the end of the rise it stands over the place above the hat.
          const h = hand(s)
          expect(h.hy, `round ${round} place ${place} f ${f} fist above the band`).toBeLessThan(OX_SLAM_TOP_Y)
          expect(ARM_INKS, `round ${round} place ${place} f ${f} fist drawn at ${h.hx},${h.hy}`).toContain(a.at(h.hx, h.hy))
          // Every eye-white and snout pixel of his face is exactly what it is with no attack: nothing covers it.
          for (let y = FACE.y0; y <= FACE.y1; y++) {
            for (let x = FACE.x0; x <= FACE.x1; x++) {
              const was = b.at(x, y)
              if (was === undefined || !FACE_INKS.includes(was)) continue
              if (was === OX_INK.eye) sawEye = true
              if (was === OX_INK.snout || was === OX_INK.snoutLit || was === OX_INK.snoutDark) sawSnout = true
              expect(a.at(x, y), `round ${round} place ${place} f ${f} face ${x},${y}`).toBe(was)
            }
          }
        }
      }
    }
    // The face was really there to cover: the eye whites and the snout are in the box.
    expect(sawEye).toBe(true)
    expect(sawSnout).toBe(true)
    // At the end of every rise the fist stands over the place, high above the band.
    for (const round of [1, 2, 3] as const) {
      for (const place of places) {
        const h = hand(windupAt(round, place, OX_SLAM_WINDUP_F - 1))
        expect(Math.abs(h.hx - place), `round ${round} place ${place} fist at the place`).toBeLessThanOrEqual(1)
        expect(h.hy, `round ${round} place ${place} fist above the band`).toBeLessThan(OX_SLAM_TOP_Y - 100)
      }
    }
  })

  it('reduced motion keeps the whole shadow band and the whole blow shape; only the arm travels less', () => {
    const w0 = windupAt(1, 160, 0)
    const w1 = windupAt(1, 160, OX_SLAM_WINDUP_F - 1)
    const b = blowAt(1, 160, 46)
    // Full shadow band and full blow shape in both modes.
    expectRect(bounds(bandView(w1), SHADOW_INKS), band(160), 'reduced wind-up')
    expectRect(bounds(bandView(w1, true), SHADOW_INKS), band(160), 'reduced wind-up shape')
    expectRect(bounds(bandView(b), IMPACT_INKS), band(160), 'reduced blow')
    expectRect(bounds(bandView(b, true), IMPACT_INKS), band(160), 'reduced blow shape')
    // The arm's travel: normal rises far and drops to the floor; reduced stands above the place and drops only a little.
    const n0 = hand(w0)
    const n1 = hand(w1)
    const nb = hand(b)
    const r0 = hand(w0, true)
    const r1 = hand(w1, true)
    const rb = hand(b, true)
    expect(Math.abs(n1.hy - n0.hy), 'normal wind-up rise').toBeGreaterThan(40)
    expect(Math.abs(nb.hy - n1.hy), 'normal blow drop').toBeGreaterThan(100)
    expect(r1.hy, 'reduced wind-up stands still').toBe(r0.hy)
    expect(Math.abs(rb.hy - r1.hy), 'reduced blow drop is small').toBeLessThanOrEqual(12)
    expect(r1.hy, 'reduced fist stands above the band').toBeLessThan(OX_SLAM_TOP_Y - 100)
    expect(Math.abs(n1.hx - 160)).toBeLessThanOrEqual(1)
    expect(Math.abs(r1.hx - 160)).toBeLessThanOrEqual(1)
    // The reduced fist is still drawn at its hand in the full picture.
    const full = fullView(b, true)
    expect(ARM_INKS).toContain(full.at(rb.hx, rb.hy))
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
      // No warning edge is left on the blow.
      expect(bounds(pic, [STRIP_EDGE]).n).toBe(0)
    }
    // Reduced motion keeps the full steam fill.
    expectRect(bounds(stripView(pulling(OX_STRIP_FROM_F + 2), true), STEAM_INKS), r, 'reduced strip steam')
    // In the full picture the strip reads over him: the whole rectangle is steam on the blow, the white edge on the warning.
    const blow = fullView(pulling(OX_STRIP_FROM_F + 2))
    for (let y = r.y0; y <= r.y1; y++) {
      for (let x = r.x0; x <= r.x1; x++) expect(STEAM_INKS.includes(blow.at(x, y) ?? ''), `full blow ${x},${y}`).toBe(true)
    }
    const warn = fullView(lookFirst())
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
