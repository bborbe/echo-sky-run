// Room 4's picture (version A) through the game's own painters (`drawClockmaker`, `drawClockmakerFloor`
// and `WorldPainter`), not the plain test-room copy: warning line, blow wave at true height on exactly
// the 18 hurting frames and never on the ledge, lamps, ring on the column (never on the key), gold mouth
// whenever C works, miss advice, wind streaks after a capture, and the hammer at the hare's hand.
import { beforeAll, describe, expect, it } from 'vitest'
import { drawClockmaker, drawClockmakerFloor, type ClockmakerLook } from './clockmaker-draw.ts'
import { installPixelCanvas, Pixels } from './pixel-canvas.ts'
import { WorldPainter } from './world.ts'
import { worldStateOf } from './preview.ts'
import { INK } from './art/palette.ts'
import { joinedField, startJoinedRoom } from '../levels/test/test-5-B-player.ts'
import {
  CM4_BLOW_H,
  CM4_LEDGE,
  CM4_MOUTH_ZONE,
  CM4_SLIT,
  CM_FLOOR_Y,
  clockmakerHit,
} from '../boss/clockmaker.ts'

beforeAll(() => installPixelCanvas())

const WALL = CM4_SLIT.x + CM4_SLIT.w
const WAVE_COLORS = ['#f03b2e', '#a82018', '#ffffff']
const WARN_LINE = '#ff9a2e'
const WARN_SPARK = '#ffd34a'
const WARN_RIM = '#2a1e14'
const GOLD = '#ffd34a'
const GOLD_LIGHT = '#fff2a8'
const LAMP_GREEN = '#55d66b'
const LAMP_AMBER = '#c98a2a'
const LAMP_RED = '#ff4438'
const WHITE = '#ffffff'
const LAMP_GLOW = '#fff2a8'

interface LookOptions {
  readonly gold?: boolean
  readonly reducedMotion?: boolean
  readonly lampGhost?: 'home' | 'carried' | 'out'
  readonly echoes?: ClockmakerLook['echoes']
  readonly leverHeld?: boolean
  readonly missHint?: 'higher' | 'lower' | 'closer' | null
  readonly echoKey?: string
}

/** Draw room 4 at a cycle frame through the game's own painters, into a 432 x 224 local-room canvas. */
function drawAt(cycleF: number, o: LookOptions = {}) {
  const sim = startJoinedRoom(4, false, 0)
  const field = joinedField(sim)
  field.prime?.(sim.cargo, sim.player.x)
  field.startAtPhase(cycleF)
  const state = field.stateOf(4)!
  state.entryHint = cycleF < 42
  state.outlineShown = cycleF >= 180 && cycleF < 420
  if (o.leverHeld === true) state.leverHeld = true
  if (o.missHint !== undefined) {
    state.echoMissHint = o.missHint
    state.echoMiss = o.missHint !== null
  }
  const draw = field.draw!
  const look: ClockmakerLook = {
    reducedMotion: o.reducedMotion ?? false,
    lampGhost: o.lampGhost ?? 'out',
    echoes: o.echoes ?? [],
    gold: o.gold ?? false,
    ...(o.echoKey !== undefined ? { echoKey: o.echoKey } : {}),
  }
  const origin = field.originOf(4)
  const px = new Pixels(432, 224)
  px.ctx.save()
  px.ctx.translate(-origin, 0)
  drawClockmaker(px.ctx, draw, false, look)
  drawClockmakerFloor(px.ctx, draw, look)
  px.ctx.restore()
  return { px, draw, field, origin }
}

const waveAt = (px: Pixels, x: number, y: number): boolean => WAVE_COLORS.includes(px.at(x, y).toLowerCase())
const at = (px: Pixels, x: number, y: number): string => px.at(Math.round(x), Math.round(y)).toLowerCase()
const region = (px: Pixels, x0: number, y0: number, x1: number, y1: number): string => {
  let out = ''
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out += px.at(x, y)
  return out
}

describe('room 4 picture through the real painter: the warning line grows, then the blow wave at its true height', () => {
  it('the warning is a bright orange line with a dark rim and a small spark at its tip: half-grown at 20, full at 41, gone at 42', () => {
    const w20 = drawAt(20).px
    expect(at(w20, 300, CM_FLOOR_Y - 2), 'half-grown bright core').toBe(WARN_LINE)
    expect(at(w20, 300, CM_FLOOR_Y - 5), 'dark rim above the core').toBe(WARN_RIM)
    expect(at(w20, 300, CM_FLOOR_Y - 1), 'dark rim below the core').toBe(WARN_RIM)
    expect(at(w20, 280, CM_FLOOR_Y - 4), 'the growing tip is a bright spark').toBe(WARN_SPARK)
    expect(at(w20, 278, CM_FLOOR_Y - 5), 'the spark has a dark rim').toBe(WARN_RIM)
    expect(at(w20, 160, CM_FLOOR_Y - 2), 'not yet at the wall').not.toBe(WARN_LINE)
    expect(at(drawAt(41).px, 160, CM_FLOOR_Y - 2), 'full line at the wall').toBe(WARN_LINE)
    expect(at(drawAt(42).px, 160, CM_FLOOR_Y - 2), 'the warning is gone when the blow lands').not.toBe(WARN_LINE)
  })

  it('the wave is drawn at its true height on every hurting frame 42..59 and never before, and the ledge stays clear', () => {
    for (let c = 0; c <= 59; c++) {
      const px = drawAt(c).px
      const hurting = c >= 42
      expect(waveAt(px, 250, CM_FLOOR_Y - 1), `cycle ${c}: wave drawn at the floor`).toBe(hurting)
      if (hurting) {
        const h = CM4_BLOW_H[0]!
        expect(waveAt(px, 250, CM_FLOOR_Y - h + 1), `cycle ${c}: true height ${h}`).toBe(true)
        expect(waveAt(px, 250, CM_FLOOR_Y - h - 1), `cycle ${c}: nothing above the true height`).toBe(false)
        expect(waveAt(px, 146, CM_FLOOR_Y - h + 1), `cycle ${c}: reaches the wall`).toBe(true)
        expect(waveAt(px, 410, CM_FLOOR_Y - h + 1), `cycle ${c}: reaches the right wall`).toBe(true)
      }
    }
    const state = startJoinedRoom(4, false, 0)
    const field = joinedField(state)
    field.prime?.(state.cargo, state.player.x)
    const s = field.stateOf(4)!
    for (let c = 0; c < 60; c++) {
      s.cycleF = c
      const hurts = clockmakerHit(s, 250, CM_FLOOR_Y - 14, 12, 14, true) === 'blow'
      expect(hurts, `model hurts at ${c}`).toBe(c >= 42)
    }
    const blow = drawAt(42).px
    for (const [x, y] of [[CM4_LEDGE.x + 2, CM4_LEDGE.y - 1], [CM4_LEDGE.x + 20, CM4_LEDGE.y - 2], [CM4_LEDGE.x + 40, CM4_LEDGE.y - 1]] as const) {
      expect(waveAt(blow, x, y), `ledge ${x},${y} clear`).toBe(false)
    }
    expect(CM4_LEDGE.y, 'the ledge is above the floor wave').toBeLessThan(CM_FLOOR_Y - 20)
  })

  it('the second and third blows reach their own heights (10 and 14 px)', () => {
    for (const [c, h] of [
      [102, CM4_BLOW_H[1]!],
      [162, CM4_BLOW_H[2]!],
    ] as const) {
      const px = drawAt(c).px
      expect(waveAt(px, 250, CM_FLOOR_Y - h + 1), `cycle ${c}: true height ${h}`).toBe(true)
      expect(waveAt(px, 250, CM_FLOOR_Y - h - 1), `cycle ${c}: above height ${h}`).toBe(false)
    }
  })
})

describe('room 4 picture through the real painter: the three lamps over the red column', () => {
  const lampPixel = (px: Pixels, i: number): string => at(px, 339 + i * 5, 7)

  it('lit at 0, one out per blow (50, 110, 170), all green in the calm (200), red one by one in the last 60 frames (430, 450, 470)', () => {
    expect([0, 1, 2].map((i) => lampPixel(drawAt(0).px, i))).toEqual([LAMP_GLOW, LAMP_GLOW, LAMP_GLOW])
    expect([0, 1, 2].map((i) => lampPixel(drawAt(50).px, i))).toEqual(['#5a4a32', LAMP_GLOW, LAMP_GLOW])
    expect([0, 1, 2].map((i) => lampPixel(drawAt(110).px, i))).toEqual(['#5a4a32', '#5a4a32', LAMP_GLOW])
    expect([0, 1, 2].map((i) => lampPixel(drawAt(170).px, i))).toEqual(['#5a4a32', '#5a4a32', '#5a4a32'])
    expect([0, 1, 2].map((i) => lampPixel(drawAt(200).px, i))).toEqual([LAMP_GLOW, LAMP_GLOW, LAMP_GLOW])
    for (const c of [430, 450, 470]) {
      const px = drawAt(c).px
      const reds = [0, 1, 2].filter((i) => at(px, 338 + i * 5, 6) === LAMP_RED)
      expect(reds.length, `cycle ${c}: red lamps`).toBe(c === 430 ? 1 : c === 450 ? 2 : 3)
      for (const i of reds) expect(at(px, 338 + i * 5 + 2, 6), `cycle ${c}: exclamation mark`).toBe(WHITE)
    }
    expect(at(drawAt(0).px, 339, 7), 'attack lamp glow').toBe(LAMP_GLOW)
    expect(at(drawAt(0).px, 340, 6), 'attack lamp amber body').toBe(LAMP_AMBER)
    expect(at(drawAt(200).px, 340, 6), 'calm lamp green body').toBe(LAMP_GREEN)
  })
})

describe('room 4 picture through the real painter: ring on the column, never on the key; gold mouth; advice; wind', () => {
  it('the shrinking ring is drawn on the column and the key pixels do not change with the ghost life', () => {
    const life = (l: number) => [{ x: 0, y: 0, w: 32, h: 4, life: l, maxLife: 240 }]
    const full = drawAt(240, { leverHeld: true, echoes: life(200) }).px
    const low = drawAt(240, { leverHeld: true, echoes: life(80) }).px
    // The ring's gold top edge sits on the column (x 336..352) at its own height for each life.
    const goldTop = (px: Pixels): number => {
      for (let y = 0; y < CM_FLOOR_Y; y++) if (at(px, 344, y) === GOLD) return y
      return -1
    }
    expect(goldTop(full), 'ring on the column at full life').toBeGreaterThan(0)
    expect(goldTop(low), 'ring on the column shrinks with the ghost life').toBeGreaterThan(goldTop(full))
    // The key region (x 362..408, y 128..160) is identical for the two life values: no ghost-time ring on it.
    expect(region(low, 362, 128, 408, 160), 'the key carries no shrinking ring').toBe(region(full, 362, 128, 408, 160))
    // No ring at all when the lever is not held.
    expect(goldTop(drawAt(240, { leverHeld: false, echoes: life(200) }).px), 'no ring while the lever is not held').toBe(-1)
  })

  it('the gold mouth box is drawn whenever C works (ghost carried), also during the waves and after 420, and not otherwise', () => {
    const top = (px: Pixels) => at(px, 140, CM4_MOUTH_ZONE.y)
    expect(top(drawAt(60, { gold: true, lampGhost: 'carried' }).px), 'gold in the waves, ghost carried').toBe(GOLD)
    expect(top(drawAt(450, { gold: true, lampGhost: 'carried' }).px), 'gold after 420, ghost carried').toBe(GOLD)
    expect(top(drawAt(180, { gold: true, lampGhost: 'carried' }).px), 'gold in the calm, ghost carried').toBe(GOLD)
    expect(top(drawAt(60, { gold: true, lampGhost: 'out' }).px), 'no box when the ghost is out').not.toBe(GOLD)
    expect(top(drawAt(60, { gold: false, lampGhost: 'carried' }).px), 'box is not gold when C would not work').not.toBe(GOLD)
  })

  it('the gold mouth shows the player\'s own Echo key: C unchanged, another key drawn in the box, a long one wrapped inside it', () => {
    const base = { gold: true, lampGhost: 'carried' as const }
    const MX = CM4_MOUTH_ZONE.x
    const MY = CM4_MOUTH_ZONE.y
    const MW = CM4_MOUTH_ZONE.w
    const MH = CM4_MOUTH_ZONE.h
    const inside = (px: Pixels): string => region(px, MX, MY, MX + MW - 1, MY + MH - 1)
    const keyPixels = (px: Pixels): [number, number][] => {
      const out: [number, number][] = []
      for (let y = MY; y < MY + MH; y++) for (let x = MX; x < MX + MW; x++) if (at(px, x, y) === GOLD_LIGHT) out.push([x, y])
      return out
    }
    const outside = (px: Pixels, other: Pixels): number => {
      let diff = 0
      for (let y = 0; y < 224; y++) for (let x = 0; x < 432; x++) {
        if (x >= MX - 3 && x < MX + MW + 3 && y >= MY - 3 && y < MY + MH + 3) continue
        if (at(px, x, y) !== at(other, x, y)) diff++
      }
      return diff
    }
    const c = drawAt(180, { ...base, echoKey: 'C' }).px
    // C is the same picture with the key set or left out: the fixed letter's pixels, unchanged.
    expect(inside(drawAt(180, base).px), 'no key given draws C').toBe(inside(c))
    const cKey = keyPixels(c)
    expect(cKey.length, 'the C is drawn in the gold-light ink').toBeGreaterThan(0)
    for (const [x, y] of cKey) {
      expect(x, 'C in its old columns (x 158..162)').toBeGreaterThanOrEqual(158)
      expect(x, 'C in its old columns (x 158..162)').toBeLessThanOrEqual(162)
      expect(y, 'C in its old rows (y 112..118)').toBeGreaterThanOrEqual(112)
      expect(y, 'C in its old rows (y 112..118)').toBeLessThanOrEqual(118)
    }
    // Another key: another letter, every key pixel inside the box, nothing outside the mouth changed.
    const e = drawAt(180, { ...base, echoKey: 'E' }).px
    expect(inside(e), 'another key draws another letter').not.toBe(inside(c))
    const eKey = keyPixels(e)
    expect(eKey.length, 'E is drawn').toBeGreaterThan(0)
    for (const [x, y] of eKey) {
      expect(x >= MX + 2 && x <= MX + MW - 3, `E x ${x} inside the box`).toBe(true)
      expect(y >= MY + 2 && y <= MY + MH - 3, `E y ${y} inside the box`).toBe(true)
    }
    expect(outside(e, c), 'only the mouth box changes with the key').toBe(0)
    // A long name wraps inside the box: 'CONTEXTMENU' as CONTEXT / MENU on two lines, none below the box.
    const long = drawAt(180, { ...base, echoKey: 'CONTEXTMENU' }).px
    const longKey = keyPixels(long)
    expect(longKey.length, 'the long key is drawn').toBeGreaterThan(eKey.length)
    for (const [x, y] of longKey) {
      expect(x >= MX + 2 && x <= MX + MW - 3, `long key x ${x} inside the box`).toBe(true)
      expect(y >= MY + 2 && y <= MY + MH - 3, `long key y ${y} inside the box`).toBe(true)
    }
    expect(longKey.some(([, y]) => y >= MY + 4 + 8 && y <= MY + 4 + 8 + 6), 'a second line inside the box').toBe(true)
    // 'SPACE' fits on one line at the box's top-right, clear of the bottom line.
    const space = keyPixels(drawAt(180, { ...base, echoKey: 'SPACE' }).px)
    expect(space.length, 'SPACE is drawn').toBeGreaterThan(0)
    expect(space.every(([, y]) => y >= MY + 4 && y <= MY + 4 + 6), 'SPACE on one line').toBe(true)
  })

  it('the miss advice draws its word and arrow over the mouth, not over the lever', () => {
    const px = drawAt(180, { missHint: 'higher', lampGhost: 'carried' }).px
    let light = 0
    for (let y = 70; y < 100; y++) for (let x = 100; x < 190; x++) if (at(px, x, y) === '#fff3b8') light++
    expect(light, 'advice word/arrow pixels above the mouth').toBeGreaterThan(5)
    expect(at(px, 136, 94), 'arrow backing above the mouth').toBe(WARN_RIM)
    const none = drawAt(180, { missHint: null, lampGhost: 'carried' }).px
    let noneLight = 0
    for (let y = 70; y < 100; y++) for (let x = 100; x < 190; x++) if (at(none, x, y) === '#fff3b8') noneLight++
    expect(noneLight, 'no advice when there is no miss').toBe(0)
  })

  it('wind streaks reach from the wall face to where a captured ghost was pressed, for the first frames only, never for a miss', () => {
    const origin = 1952
    const captured = [{ x: origin + 134, y: 126, w: 32, h: 4, life: 230, maxLife: 240, pullFromX: origin + 156, pullFromY: 120 }]
    const px = drawAt(180, { echoes: captured }).px
    const baseline = at(drawAt(180, { echoes: [] }).px, WALL + 2, 121)
    expect(at(px, WALL + 2, 121), 'streak from the wall face toward the press point').not.toBe(baseline)
    const old = [{ ...captured[0]!, life: 200, maxLife: 240 }]
    expect(at(drawAt(180, { echoes: old }).px, WALL + 2, 121), 'no streak after 24 frames').toBe(baseline)
    const miss = [{ x: origin + 156, y: 120, w: 32, h: 4, life: 230, maxLife: 240 }]
    expect(at(drawAt(180, { echoes: miss }).px, WALL + 2, 121), 'no streak for a miss').toBe(baseline)
  })
})

describe('room 4 picture through the real painter: the lamp pulse and the hammer at the hare\'s hand', () => {
  it('the lamp pulse and arrow show while the ghost is home and not once it is out', () => {
    const home = drawAt(100, { lampGhost: 'home' }).px
    const out = drawAt(100, { lampGhost: 'out' }).px
    expect(at(home, 237, 45), 'pulse frame round the lamp').toBe('#e9fbff')
    expect(at(home, 244, 36), 'arrow backing above the lamp').toBe(WARN_RIM)
    expect(at(out, 237, 45), 'no pulse frame when the ghost is out').not.toBe('#e9fbff')
    expect(at(out, 244, 36), 'no arrow when the ghost is out').not.toBe(WARN_RIM)
  })

  it('the room 4 hammer stands at the hare\'s hand and is still under reduced motion', () => {
    const head = (c: number, reduced: boolean): string => region(drawAt(c, { reducedMotion: reduced }).px, 406, 126, 418, 136)
    expect(head(2, false), 'the raised hammer head is at the hare\'s shifted hand (x 395+), not behind the key').not.toBe(region(new Pixels(432, 224), 406, 126, 418, 136))
    expect(head(2, true), 'reduced motion: hammer still at cycle 2').toBe(head(5, true))
    expect(head(2, false), 'with motion the hammer trembles between cycles').not.toBe(head(5, false))
  })
})

describe('room 4 picture through WorldPainter: the gold mouth is decided by the shared reach rule', () => {
  interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly fill: string }
  function recorder(): { ctx: CanvasRenderingContext2D; rects: Rect[] } {
    const rects: Rect[] = []
    let dx = 0
    let dy = 0
    const saved: [number, number][] = []
    const target: Record<string, unknown> = { fillStyle: '', globalAlpha: 1, strokeStyle: '', lineWidth: 1 }
    const ctx = new Proxy(target, {
      get(o, prop) {
        if (prop === 'fillRect') return (x: number, y: number, w: number, h: number): void => { rects.push({ x: x + dx, y: y + dy, w, h, fill: String(o.fillStyle).toLowerCase() }) }
        if (prop === 'translate') return (x: number, y: number): void => { dx += x; dy += y }
        if (prop === 'save') return (): void => { saved.push([dx, dy]) }
        if (prop === 'restore') return (): void => { const p = saved.pop(); if (p) [dx, dy] = p }
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return (): unknown => ({ addColorStop: (): void => {} })
        if (prop === 'createImageData' || prop === 'getImageData') return (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
        if (prop in o) return o[prop as string]
        return (): void => {}
      },
      set(o, prop, value) { o[prop as string] = value; return true },
    })
    return { ctx: ctx as unknown as CanvasRenderingContext2D, rects }
  }

  function worldRects(o: { lampGhost: 'carried' | 'out'; grounded: boolean; inMouth: boolean; echoKey?: string }): Rect[] {
    const sim = startJoinedRoom(4, false, 180)
    const field = joinedField(sim)
    const origin = field.originOf(4)
    const p = sim.player
    p.x = origin + 140 + (o.inMouth ? 0 : 60)
    p.y = 112
    p.vx = 0
    p.vy = 0
    p.grounded = o.grounded
    sim.lampGhost = o.lampGhost
    sim.lampGhosts[0] = o.lampGhost
    sim.echoesLeft = o.lampGhost === 'carried' ? 1 : 0
    const state = {
      ...worldStateOf(sim, p.x, p.y),
      clockmaker: field.draw,
      echoMouths: sim.rules.echoMouths,
      lampGhost: o.lampGhost,
      echoRooms: sim.rules.echoRooms,
      echoRoom: 4,
      echoesLeft: sim.echoesLeft,
      echoLimit: 0,
      ...(o.echoKey !== undefined ? { echoKey: o.echoKey } : {}),
    }
    const { ctx, rects } = recorder()
    new WorldPainter(INK).draw(ctx, 432, origin, 0, state)
    return rects
  }

  const hasGoldFrame = (rects: Rect[]): boolean =>
    rects.some((r) => r.fill === GOLD && r.x === CM4_MOUTH_ZONE.x - 1 && r.y === CM4_MOUTH_ZONE.y - 1 && r.w === CM4_MOUTH_ZONE.w + 2 && r.h === 2)

  it('WorldPainter draws the gold frame only while the ghost is carried, Pip is in the air and in the mouth reach', () => {
    expect(hasGoldFrame(worldRects({ lampGhost: 'carried', grounded: false, inMouth: true })), 'gold frame on the mouth top').toBe(true)
    for (const o of [
      { lampGhost: 'out' as const, grounded: false, inMouth: true },
      { lampGhost: 'carried' as const, grounded: true, inMouth: true },
      { lampGhost: 'carried' as const, grounded: false, inMouth: false },
    ]) {
      expect(hasGoldFrame(worldRects(o)), JSON.stringify(o)).toBe(false)
    }
  }, 30000)

  it('WorldPainter hands the player\'s Echo key to the gold mouth box: state.echoKey draws, absent reads C', () => {
    const keyRects = (o: { echoKey?: string }): string =>
      worldRects({ lampGhost: 'carried', grounded: false, inMouth: true, ...o })
        .filter((r) => r.fill === GOLD_LIGHT && r.x >= CM4_MOUTH_ZONE.x && r.x < CM4_MOUTH_ZONE.x + CM4_MOUTH_ZONE.w && r.y >= CM4_MOUTH_ZONE.y && r.y < CM4_MOUTH_ZONE.y + CM4_MOUTH_ZONE.h)
        .map((r) => `${r.x},${r.y}`)
        .sort()
        .join(' ')
    expect(keyRects({}), 'absent echoKey reads C').toBe(keyRects({ echoKey: 'C' }))
    expect(keyRects({ echoKey: 'E' }), 'another key draws another letter').not.toBe(keyRects({ echoKey: 'C' }))
    expect(keyRects({ echoKey: 'E' }).length, 'the key is drawn').toBeGreaterThan(0)
    expect(keyRects({ echoKey: 'CONTEXTMENU' }).length, 'a long key draws more pixels').toBeGreaterThan(keyRects({ echoKey: 'E' }).length)
  }, 30000)
})
