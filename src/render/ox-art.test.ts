import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  OX_FLOOR_Y,
  OX_GEN_REACH,
  OX_GEN_TOP_Y,
  OX_GEN_X,
  OX_LOOK_F,
  OX_MIDDLE_X,
  OX_PAUSE_F,
  OX_RIDE_TOP_Y,
  OX_STRIP_FROM_F,
  OX_STRIP_TO_F,
  OX_STRIP_X0,
  OX_STRIP_X1,
  OX_STRIP_Y0,
  OX_STRIP_Y1,
  advanceOx,
  createOxState,
  oxNoticeHop,
  oxStrike,
  oxView,
  oxWatch,
  type OxState,
  type OxView,
} from '../boss/ox.ts'
import type { OxField } from '../boss/ox-field.ts'
import { IDLE, oxField, oxSim } from '../boss/ox-player.ts'
import { OX_ENDING_F, OX_ENTRANCE_F, oxEndingView, oxEntranceView } from '../boss/ox-show.ts'
import { stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { paletteFor } from './art/palette.ts'
import { PIP_SMALL } from './art/pip.ts'
import { drawOx, drawOxHint, drawOxLamps, drawOxSlamStrip } from './ox-draw.ts'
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

/** Everything a painter puts down for a view, in order. */
function paintDabs(paint: (ctx: CanvasRenderingContext2D) => void): Dab[] {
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
    save() {},
    restore() {},
    rect() {},
    clip() {},
    translate() {},
  }
  paint(target as unknown as CanvasRenderingContext2D)
  return out
}

/** Everything `drawOxHint` puts down for a view. */
function hintDabs(view: OxView, reducedMotion = false): Dab[] {
  return paintDabs((ctx) => drawOxHint(ctx, view, reducedMotion))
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

/** The round-3 room as the game builds it: Pip on the grate, the wind at its start. */
function room3(): { sim: SimState; field: OxField } {
  const sim = oxSim({ round: 3 })
  return { sim, field: oxField(sim) }
}

/** Wait for the wind's first blowing frames at the spawn, jump, and leave the Echo at the top of the jump. */
function castEcho(sim: SimState, field: OxField): void {
  for (let i = 0; i < 300 && field.state.frames < 30; i++) stepSim(sim, IDLE)
  for (let i = 0; i < 14; i++) stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0 })
  stepSim(sim, { ...IDLE, echoPressed: true })
}

/** Step until the ox's look at the Echo up in the fan wind begins. */
function waitForLook(sim: SimState, field: OxField): void {
  for (let i = 0; i < 200; i++) {
    stepSim(sim, IDLE)
    if (oxView(field.state).looking) return
  }
  throw new Error('the look never started')
}

/** The warning frame's frame: 0 at the look's first frame, 19 at the lever's pull; -1 when none shows. */
function warningFrame(view: OxView): number {
  if (view.looking) return view.look - 1
  if (view.pull >= 0) return OX_LOOK_F - 1 + view.pull
  return -1
}

/** One fixed step of the real room with the player's jump as the hint shows it: press on the pull's next frame, hold 30 f. */
function stepWithHop(sim: SimState, field: OxField, keys: { jumped: boolean; hold: number }): void {
  let inp: SimInput = IDLE
  if (!keys.jumped && field.state.pullF === 0) {
    keys.jumped = true
    keys.hold = 30
  }
  if (keys.jumped && keys.hold > 0) {
    inp = { ...IDLE, jump: true, jumpPressed: keys.hold === 30 }
    keys.hold--
  }
  stepSim(sim, inp)
}

/** Play a round-3 haul through the real step until its steam blow has been jumped over and cleared. */
function clearFirstHaul(sim: SimState, field: OxField): void {
  castEcho(sim, field)
  waitForLook(sim, field)
  const keys = { jumped: false, hold: 0 }
  for (let i = 0; i < 120 && !field.state.hopCleared; i++) stepWithHop(sim, field, keys)
}

/** A view of the same round on a later haul: the Echo leaves, the wind is back, a new look begins. */
function laterHaul(s: OxState): OxView {
  oxWatch(s, false, 0, 0)
  s.frames = 0
  advanceOx(s)
  oxWatch(s, true, OX_MIDDLE_X, OX_RIDE_TOP_Y)
  return oxView(s)
}

describe('round 3’s steam warning shows the jump', () => {
  it('stands the dashed Pip inside the frame at the ride height, clear of the real Pip, and keeps its side while the Echo drifts', () => {
    const { sim, field } = room3()
    castEcho(sim, field)
    waitForLook(sim, field)
    const v = oxView(field.state)
    expect(v.looking).toBe(true)
    expect(v.look).toBe(1)
    expect(v.strip).toBe('warn')
    expect(v.hopCleared).toBe(false)
    const pip = dashedPip(v)
    expect(pip).not.toBeNull()
    expect(pip!.feet).toBe(OX_RIDE_TOP_Y)
    expect(pip!.y0).toBe(OX_RIDE_TOP_Y - 15)
    // Inside the frame's rectangle [128, 256) x [76, 96), at the ride height.
    expect(pip!.x0).toBeGreaterThanOrEqual(OX_STRIP_X0)
    expect(pip!.x1).toBeLessThan(OX_STRIP_X1)
    expect(pip!.y0).toBeGreaterThanOrEqual(OX_STRIP_Y0)
    expect(pip!.y1).toBeLessThan(OX_STRIP_Y1)
    // The real Echo rides near the middle, so the dashed Pip stands in the frame's right half: ears at 220, 228.
    expect(v.hopSide).toBe(1)
    expect(ears(v)).toEqual([OX_MIDDLE_X + 28, OX_MIDDLE_X + 36])
    // Round 1's hint Pip: the dark rim and the dashed hint ink; it never shares a column with the real Pip.
    expect(hintDabs(v).some((r) => r.ink === HINT_RIM)).toBe(true)
    expect(pip!.n).toBeGreaterThan(30)
    const realMid = sim.player.x + 6
    expect(pip!.x0 > realMid + 8 || pip!.x1 < realMid - 8, `dashed ${pip!.x0}..${pip!.x1}, real ${realMid}`).toBe(true)

    // The side is latched at the look's first frame: an Echo drifting across the middle does not flip it.
    const s = createOxState()
    s.round = 3
    s.roundsWon = 2
    s.echoAlive = true
    s.echoX = 190
    s.lookWind = 1
    s.lookSpan = OX_LOOK_F
    s.lookF = 1
    oxNoticeHop(s, 0, 0, 12, 14)
    expect(oxView(s).hopSide).toBe(1)
    s.lookF = 2
    s.echoX = 210
    oxNoticeHop(s, 0, 0, 12, 14)
    expect(oxView(s).hopSide).toBe(1)
    // An Echo left of the middle gets the right half, right of it the left half, always clear of the real Pip.
    for (const echoX of [100, 140, 176, 190, 192, 193, 210, 240, 280]) {
      const st = createOxState()
      st.round = 3
      st.roundsWon = 2
      st.echoAlive = true
      st.echoX = echoX
      st.lookWind = 1
      st.lookSpan = OX_LOOK_F
      st.lookF = 1
      oxNoticeHop(st, 0, 0, 12, 14)
      const p = dashedPip(oxView(st))!
      expect(p.x0 > echoX + 8 || p.x1 < echoX - 8, `echo at ${echoX}: dashed ${p.x0}..${p.x1}`).toBe(true)
    }
  })

  it('takes off as the lever is pulled — inside the window that survives — and is above the strip on every steam blow frame', () => {
    const { sim, field } = room3()
    castEcho(sim, field)
    waitForLook(sim, field)
    const frames: { p: number; feet: number; strip: OxView['strip']; pull: number; looking: boolean; x0: number; x1: number; y0: number }[] = []
    const record = (v: OxView): void => {
      if (!(v.looking || v.pull >= 0)) return
      const p = warningFrame(v)
      const pip = dashedPip(v)
      expect(pip, `frame p ${p} draws the dashed Pip`).not.toBeNull()
      frames.push({ p, feet: pip!.feet, strip: v.strip, pull: v.pull, looking: v.looking, x0: pip!.x0, x1: pip!.x1, y0: pip!.y0 })
    }
    record(oxView(field.state))
    const keys = { jumped: false, hold: 0 }
    for (let i = 0; i < 120 && frames.length < 49; i++) {
      stepWithHop(sim, field, keys)
      record(oxView(field.state))
    }
    expect(frames).toHaveLength(49)
    expect(sim.deaths).toBe(0)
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
      expect(f.pull).toBeGreaterThanOrEqual(OX_STRIP_FROM_F)
      expect(f.pull).toBeLessThanOrEqual(OX_STRIP_TO_F)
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

  it('clears only when Pip is above the strip through the blow: a jump clears it, standing or the Echo alone does not', () => {
    // The jump: Pip is above the strip on the six blow frames, and the haul is cleared after the blow.
    const jump = room3()
    clearFirstHaul(jump.sim, jump.field)
    expect(jump.sim.deaths).toBe(0)
    expect(jump.field.state.hopCleared).toBe(true)
    // A later haul in the same round: the hint stays away.
    const later = laterHaul(jump.field.state)
    expect(later.looking).toBe(true)
    expect(later.hopCleared).toBe(true)
    expect(dashedPip(later)).toBeNull()

    // Standing on the ghost inside the strip: the steam kills him; the round restarts with the hint
    // owed, however many fixed steps pass between two pictures (1, 2 and 4).
    for (const k of [1, 2, 4]) {
      const stand = room3()
      castEcho(stand.sim, stand.field)
      waitForLook(stand.sim, stand.field)
      let deathSeen = false
      for (let i = 0; i < 200 && !deathSeen; i++) {
        stepSim(stand.sim, IDLE)
        if (stand.sim.deaths > 0) deathSeen = true
        // The picture only sees every k-th step: the death record is one step and may never be drawn.
        if ((i + 1) % k === 0) dashedPip(oxView(stand.field.state))
      }
      expect(deathSeen, `death with ${k} steps per picture`).toBe(true)
      expect(stand.field.state.hopCleared, `cleared with ${k} steps per picture`).toBe(false)
      // A new Echo after the respawn: the next warning shows the hint again.
      castEcho(stand.sim, stand.field)
      waitForLook(stand.sim, stand.field)
      expect(dashedPip(oxView(stand.field.state)), `hint after the death with ${k} steps per picture`).not.toBeNull()
    }

    // The Echo up there without him: Pip walks off the rising Echo and falls to the floor; the haul
    // passes while he stands below the strip, alive, and is not cleared.
    const alone = room3()
    castEcho(alone.sim, alone.field)
    for (let i = 0; i < 40; i++) stepSim(alone.sim, { ...IDLE, left: true })
    waitForLook(alone.sim, alone.field)
    let blowFrames = 0
    let onFloorAtBlow = true
    for (let i = 0; i < 120; i++) {
      stepSim(alone.sim, IDLE)
      const v = oxView(alone.field.state)
      if (v.strip === 'blow' && v.pull >= 0) {
        blowFrames++
        if (alone.sim.player.y + alone.sim.player.h <= OX_STRIP_Y0) onFloorAtBlow = false
      }
      if (v.pull < 0 && blowFrames > 0) break
    }
    expect(blowFrames).toBe(6)
    expect(onFloorAtBlow).toBe(true)
    expect(alone.sim.deaths).toBe(0)
    expect(alone.field.state.hopCleared).toBe(false)
    // The hint is still owed: the next warning shows it.
    const owed = laterHaul(alone.field.state)
    expect(owed.looking).toBe(true)
    expect(dashedPip(owed)).not.toBeNull()
  })

  it('keeps the memory in the one run: two runs in a row, and a preview drawn between two pictures of the fight', () => {
    // Run A clears its haul.
    const a = room3()
    clearFirstHaul(a.sim, a.field)
    expect(a.field.state.hopCleared).toBe(true)
    const aLater = laterHaul(a.field.state)
    expect(dashedPip(aLater)).toBeNull()
    // A second run of the level, one after the other: its own fight, its own hint.
    const b = room3()
    castEcho(b.sim, b.field)
    waitForLook(b.sim, b.field)
    const bLook = oxView(b.field.state)
    expect(dashedPip(bLook)).not.toBeNull()
    // A preview drawn between two pictures of fight A changes neither: the memory is the fight's own.
    const preview = oxSim({ round: 3 })
    const previewView = oxView(oxField(preview).state)
    expect(dashedPip(previewView)).toBeNull()
    expect(dashedPip(aLater)).toBeNull()
    expect(dashedPip(bLook)).not.toBeNull()
    expect(dashedPip(aLater)).toBeNull()
    // And a preview of a warning shows its own hint: two fights hold opposite states at once.
    const previewWarn = oxSim({ round: 3 })
    castEcho(previewWarn, oxField(previewWarn))
    waitForLook(previewWarn, oxField(previewWarn))
    const previewLook = oxView(oxField(previewWarn).state)
    expect(dashedPip(previewLook)).not.toBeNull()
    expect(dashedPip(aLater)).toBeNull()
    expect(dashedPip(bLook)).not.toBeNull()
  })

  it('drawing never changes the fight, the pause menu keeps a clear, and pausing is the pause between rounds', () => {
    // A cleared fight: the shell's pause menu draws the same view frame after frame without stepping.
    const { sim, field } = room3()
    clearFirstHaul(sim, field)
    expect(field.state.hopCleared).toBe(true)
    const later = laterHaul(field.state)
    const before = JSON.stringify(field.state)
    for (let i = 0; i < 20; i++) expect(dashedPip(later)).toBeNull()
    expect(JSON.stringify(field.state)).toBe(before) // drawing never touches the fight
    expect(oxView(field.state).hopCleared).toBe(true)
    // While the warning shows, repeated draws keep showing it.
    const w = room3()
    castEcho(w.sim, w.field)
    waitForLook(w.sim, w.field)
    const warn = oxView(w.field.state)
    const beforeW = JSON.stringify(w.field.state)
    for (let i = 0; i < 20; i++) expect(dashedPip(warn)).not.toBeNull()
    expect(JSON.stringify(w.field.state)).toBe(beforeW)
    // `pausing` is the pause between two rounds: winning round 2 starts it with the round still 2,
    // and round 3 begins after it with a fresh hint.
    const s = createOxState()
    s.round = 2
    s.roundsWon = 1
    s.hits = 1
    s.frames = 0
    expect(oxStrike(s, 290, 48, 12, 14, true, OX_GEN_TOP_Y)).toBe(true)
    const paused = oxView(s)
    expect(paused.pausing).toBe(true)
    expect(paused.round).toBe(2)
    for (let i = 0; i < OX_PAUSE_F - 1; i++) advanceOx(s)
    expect(oxView(s).round).toBe(2)
    expect(oxView(s).pausing).toBe(true)
    advanceOx(s)
    const r3 = oxView(s)
    expect(r3.round).toBe(3)
    expect(r3.pausing).toBe(false)
    expect(r3.hopCleared).toBe(false)
  })

  it('under reduced motion the hop is two still pictures: standing through the look, at the apex from the pull on', () => {
    const { sim, field } = room3()
    castEcho(sim, field)
    waitForLook(sim, field)
    const still: { looking: boolean; feet: number }[] = []
    const moving: { looking: boolean; feet: number }[] = []
    const keys = { jumped: false, hold: 0 }
    for (let i = 0; i < 120 && moving.length < 49; i++) {
      const v0 = oxView(field.state)
      if (v0.looking || v0.pull >= 0) {
        moving.push({ looking: v0.looking, feet: dashedPip(v0)!.feet })
        still.push({ looking: v0.looking, feet: dashedPip(v0, true)!.feet })
      }
      stepWithHop(sim, field, keys)
    }
    expect(moving).toHaveLength(49)
    expect(still).toHaveLength(49)
    // Reduced motion: the look frames stand at the ride height, the pull frames stand at the apex.
    expect(new Set(still.filter((f) => f.looking).map((f) => f.feet))).toEqual(new Set([OX_RIDE_TOP_Y]))
    expect(new Set(still.filter((f) => !f.looking).map((f) => f.feet))).toEqual(new Set([Math.round(OX_RIDE_TOP_Y - 66.67)]))
    // With motion: the hop passes through many heights.
    expect(new Set(moving.map((f) => f.feet)).size).toBeGreaterThan(20)
  })

  it('rounds 1 and 2 draw exactly as on master (origin/master b690dcbf)', () => {
    const digest = createHash('sha256')
    const paint = (view: OxView, reduced: boolean): void => {
      const dabs = paintDabs((ctx) => {
        drawOx(ctx, view, 192, 194, reduced)
        drawOxLamps(ctx, view)
        drawOxHint(ctx, view, reduced)
        drawOxSlamStrip(ctx, view, reduced)
      })
      digest.update(dabs.map((d) => `${d.x},${d.y},${d.w},${d.h},${d.ink}`).join(';'))
      digest.update('|')
    }
    for (const round of [1, 2] as const) {
      const s = createOxState()
      s.round = round
      s.roundsWon = round - 1
      for (let f = 0; f < 720; f++) {
        advanceOx(s)
        if (f % 7 !== 0) continue
        const v = oxView(s)
        paint(v, false)
        if (f % 21 === 0) paint(v, true)
      }
    }
    expect(digest.digest('hex')).toBe('85ae3b616149d7d8f7bccc0c319e85c4791b5e7f1ad0792e9b122d084a2c5f11')
  })
})
