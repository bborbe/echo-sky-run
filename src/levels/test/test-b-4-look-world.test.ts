// B-4 "The Thirteenth Hour" wears the bonus world's look and sound: the snow ground, the navy starry
// sky with no moon, the sleeping town behind the play layer, the level's own sky picture (the great
// clock face with its thirteenth mark, nearer from part to part) and its music; the marks stand out
// from snow and night at least as well as they did on the plain room; the blade's warning and the
// clock's strike at the goal play on existing sound slots, nothing louder than the goal fanfare;
// drawing and sound only.

import { beforeAll, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim } from '../../game/sim.ts'
import { artKitFor, type ThirteenthHourKit } from '../art-kit.ts'
import { findLevel } from '../catalogue.ts'
import { flagRules } from '../level-rules.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { TILE } from '../../physics/constants.ts'
import { CROWN_INK, INK, MEADOW_TERRAIN, paletteFor, PRISM_PAINT, SKY, skyFor, THIRTEENTH_PAINT, THIRTEENTH_THEME, THIRTEENTH_TERRAIN, type Palette } from '../../render/art/palette.ts'
import { decorPaintBoxes } from '../../render/art/thirteenth.ts'
import { thirteenthClockRadius, paintThirteenthClock, THIRTEENTH_LAYERS } from '../../render/thirteenth-scene.ts'
import { Background } from '../../render/background.ts'
import { WorldPainter } from '../../render/world.ts'
import { previewSourceForRows } from '../../render/preview.ts'
import { musicTrackFor } from '../../audio/score.ts'
import { roomSoundsOf, SoundWatcher } from '../../audio/events.ts'
import { RECIPES } from '../../audio/recipes.ts'
import { peak, renderSound } from '../../audio/synth.ts'
import { EFFECT_SAMPLE_RATE } from '../../audio/bank.ts'
import { HOLE_LAMPS, LEVEL_META, LEVEL_ROWS, ROOM_PICTURES, SIGNS } from './test-b-4.level.ts'
import { LEVEL_META as B2_META } from './test-b-2.level.ts'

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)
const kit = LEVEL_META.artKit as ThirteenthHourKit
const palette = paletteFor('test-b-4')
const sky = skyFor('test-b-4')
const NO_INPUT = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const channel = (v: number): number => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}
function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}
/** The strongest contrast any of a mark's inks makes against a background: a mark reads by its brightest or darkest part. */
function reads(inks: readonly string[], bg: string): number {
  return Math.max(...inks.map((ink) => contrast(ink, bg)))
}

describe('B-4 wears the bonus world\'s look and its music', () => {
  it('declares The Thirteenth Hour kit, its own clock-face sky picture, the blade warning and goal strike sounds, and the thirteenth-hour track', () => {
    expect(LEVEL_META.artKit.name).toBe('thirteenth-hour')
    expect(artKitFor('test-b-4')?.name).toBe('thirteenth-hour')
    expect(LEVEL_META.music).toBe('thirteenth-hour')
    expect(musicTrackFor('test-b-4', LEVEL_META.music)).toBe('thirteenth-hour')
    expect(kit.clockFace).toBeDefined()
    expect(kit.sounds).toEqual({ sawWarn: true, goalStrike: true })
    // B-2 keeps its own look and asks for no room sounds: the two sound slots stay B-4's alone.
    expect(B2_META.artKit.name).toBe('thirteenth-hour')
    expect((B2_META.artKit as ThirteenthHourKit).clockFace).toBeUndefined()
    expect((B2_META.artKit as ThirteenthHourKit).sounds).toBeUndefined()
    expect(roomSoundsOf(B2_META.artKit)).toEqual({})
  })

  it('draws with the look\'s palette and sky: the navy night, the snow lip, the slate brass, no moon layer', () => {
    expect(palette.outline).toBe(THIRTEENTH_THEME.ink.outline)
    expect(palette.brass).toBe(THIRTEENTH_THEME.ink.brass)
    expect(palette.steelDeep).toBe(THIRTEENTH_THEME.ink.steelDeep)
    expect(sky.top).toBe(THIRTEENTH_THEME.sky.top)
    expect(sky.horizon).toBe(THIRTEENTH_THEME.sky.horizon)
    expect(THIRTEENTH_LAYERS.some((layer) => /moon/i.test(layer.name)), 'no moon in the sky').toBe(false)
    // No live level's look moves: 1-1 keeps the meadow look and its outline.
    expect(findLevel('1-1')?.artKit?.name).toBe('windmill-meadows')
    expect(paletteFor('1-1').outline).toBe(INK.outline)
  })
})

describe('B-4 decor: the sleeping town stands in open stretches on the ground row 16, never behind a play marker', () => {
  it('one bell tower, four houses and two snow pines, clear of the sign, gears, gates, flags, blades, lamps and floor mark', () => {
    const decor = kit.decor ?? []
    expect(decor.filter((d) => d.kind === 'belltower')).toHaveLength(1)
    expect(decor.filter((d) => d.kind === 'house')).toHaveLength(4)
    expect(decor.filter((d) => d.kind === 'snowpine')).toHaveLength(2)
    expect(decor.filter((d) => d.kind === 'lantern')).toHaveLength(0)
    const sim = createSim(map, NO_ASSISTS, rules)
    type Box = { name: string; x0: number; y0: number; x1: number; y1: number }
    const markers: Box[] = []
    for (const sg of LEVEL_META.signs ?? []) {
      const cx = sg.sign.col * TILE + TILE / 2
      const bottom = (sg.sign.row + 1) * TILE - 6
      markers.push({ name: `sign ${sg.sign.col}`, x0: cx - 22, y0: bottom - 28, x1: cx + 22, y1: bottom })
    }
    for (const sw of sim.switches.switches) markers.push({ name: `gear ${Math.round(sw.x / TILE)}`, x0: sw.x, y0: sw.y, x1: sw.x + sw.w, y1: sw.y + sw.h })
    for (const d of sim.switches.doors) markers.push({ name: `gate ${Math.round(d.x / TILE)}`, x0: d.x, y0: d.y, x1: d.x + d.w, y1: d.y + d.h })
    for (const z of sim.forceZones) if (z.kind === 'saw-blade') markers.push({ name: `blade ${Math.round(z.x / TILE)},${Math.round(z.y / TILE)}`, x0: z.x, y0: z.y, x1: z.x + z.w, y1: z.y + z.h })
    for (const l of HOLE_LAMPS) markers.push({ name: `lamp ${l.col}`, x0: l.col * TILE + 3, y0: l.row * TILE - 10, x1: l.col * TILE + 13, y1: l.row * TILE })
    for (const p of ROOM_PICTURES) if (p.kind === 'plank-outline') markers.push({ name: `plank ${p.col}`, x0: p.col * TILE + 8 - 17, y0: p.row * TILE - 5, x1: p.col * TILE + 8 + 17, y1: p.row * TILE + 1 })
    LEVEL_ROWS.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const ch = row[c]!
        if (ch === 'C' || ch === 'F') markers.push({ name: `${ch} ${c},${r}`, x0: c * TILE, y0: (r + 1) * TILE - 48, x1: c * TILE + TILE, y1: (r + 1) * TILE })
        if (ch === 'S') markers.push({ name: `${ch} ${c},${r}`, x0: c * TILE, y0: r * TILE, x1: c * TILE + TILE, y1: r * TILE + TILE })
      }
    })
    for (const d of decor) {
      const cols = d.kind === 'house' || d.kind === 'belltower' ? d.tiles : 1
      const need = Math.ceil(d.height / TILE)
      for (let c = d.col; c < d.col + cols; c++) {
        expect(tileAt(map, c, d.floorRow), `${d.kind} col ${c}: the floor row ${d.floorRow}`).toBe('#')
        for (let r = d.floorRow - need; r < d.floorRow; r++) {
          expect(tileAt(map, c, r), `${d.kind} col ${c} row ${r}: open air`).toBe('.')
          expect(isSolid(tileAt(map, c, r)), `${d.kind} col ${c} row ${r}: not solid`).toBe(false)
        }
      }
      for (const box of decorPaintBoxes(d)) {
        for (const m of markers) {
          const ox0 = Math.max(box.x0, m.x0)
          const ox1 = Math.min(box.x1, m.x1)
          const oy0 = Math.max(box.y0, m.y0)
          const oy1 = Math.min(box.y1, m.y1)
          expect(ox0 >= ox1 || oy0 >= oy1, `${d.kind} at col ${d.col} (painted x ${box.x0}..${box.x1 - 1}, y ${box.y0}..${box.y1 - 1}) overlaps ${m.name}`).toBe(true)
        }
      }
    }
  })
})

describe('B-4\'s own sky picture: the great clock face with its thirteenth mark, nearer from part to part', () => {
  const face = kit.clockFace!
  const mid = (from: number, to: number): number => ((from + to) / 2) * TILE - 200
  it('grows across the five parts and clamps at both ends', () => {
    const r1 = thirteenthClockRadius(face, mid(1, 42), 398)
    const r2 = thirteenthClockRadius(face, mid(43, 84), 398)
    const r3 = thirteenthClockRadius(face, mid(85, 104), 398)
    const r4 = thirteenthClockRadius(face, mid(105, 133), 398)
    const r5 = thirteenthClockRadius(face, mid(134, 152), 398)
    expect(r1).toBeLessThan(r2)
    expect(r2).toBeLessThan(r3)
    expect(r3).toBeLessThan(r4)
    expect(r4).toBeLessThan(r5)
    expect(thirteenthClockRadius(face, -10000, 398)).toBe(face.startR)
    expect(thirteenthClockRadius(face, 100000, 398)).toBe(face.endR)
  })

  it('paints thirteen marks, the thirteenth longer, thicker and amber: a shape, not a colour alone', () => {
    type Stroke = { x1: number; y1: number; x2: number; y2: number; width: number; ink: string }
    const strokes: Stroke[] = []
    let cur = { x: 0, y: 0, ink: '', width: 0 }
    const ctx = new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: '',
        scale: (): void => {},
        beginPath: (): void => {},
        fill: (): void => {},
        stroke: (): void => {},
        arc: (): void => {},
        moveTo: (x: number, y: number): void => {
          cur.x = x
          cur.y = y
        },
        lineTo: (x: number, y: number): void => {
          strokes.push({ x1: cur.x, y1: cur.y, x2: x, y2: y, width: Number(cur.width), ink: cur.ink })
          cur.x = x
          cur.y = y
        },
      },
      {
        get: (o, k) => (k === 'strokeStyle' ? cur.ink : k === 'lineWidth' ? cur.width : k in o ? (o as Record<string | symbol, unknown>)[k] : (): void => {}),
        set: (_o, k, v) => {
          if (k === 'strokeStyle') cur.ink = String(v)
          else if (k === 'lineWidth') cur.width = Number(v)
          return true
        },
      },
    ) as unknown as CanvasRenderingContext2D
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
    }
    paintThirteenthClock(face.endR)
    // The marks radiate from the centre and stay inside the dial; the hand is the vertical stroke through the centre.
    const marks = strokes.filter((s) => s.ink === THIRTEENTH_PAINT.window || s.ink === '#E9D8A6')
    expect(marks).toHaveLength(13)
    const thirteenth = marks[0]!
    expect(thirteenth.ink).toBe(THIRTEENTH_PAINT.window)
    const others = marks.slice(1)
    expect(others.every((s) => s.ink === '#E9D8A6')).toBe(true)
    const len = (s: Stroke): number => Math.hypot(s.x2 - s.x1, s.y2 - s.y1)
    expect(len(thirteenth)).toBeGreaterThan(Math.max(...others.map(len)))
    expect(thirteenth.width).toBeGreaterThan(Math.max(...others.map((s) => s.width)))
    const hand = strokes.find((s) => s.ink === THIRTEENTH_PAINT.windowLit)
    expect(hand, 'the hand stands on the thirteenth mark').toBeDefined()
    expect(hand!.x1).toBe(hand!.x2)
    expect(hand!.y2).toBeLessThan(hand!.y1)
  })

  it('the background draws the baked face each frame without allocating: the same canvas, larger at part 5 than part 1', () => {
    const draws: { img: unknown; args: number[] }[] = []
    const make = (): unknown => {
      const target: Record<string, unknown> = {
        fillStyle: '',
        strokeStyle: '',
        globalAlpha: 1,
        lineWidth: 1,
        imageSmoothingEnabled: true,
        scale: (): void => {},
        translate: (): void => {},
        save: (): void => {},
        restore: (): void => {},
        beginPath: (): void => {},
        closePath: (): void => {},
        fill: (): void => {},
        stroke: (): void => {},
        arc: (): void => {},
        moveTo: (): void => {},
        lineTo: (): void => {},
        fillRect: (): void => {},
        drawImage: (img: unknown, ...args: number[]): void => {
          draws.push({ img, args })
        },
        createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
        createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
        createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      }
      return new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}), set: (o, k, v) => ((o[k as string] = v), true) })
    }
    let created = 0
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => {
        created += 1
        return { width: 0, height: 0, style: {}, getContext: () => make() }
      },
    }
    const canvas = { width: 0, height: 0, style: {}, getContext: () => make() } as unknown as HTMLCanvasElement
    const bg = new Background(canvas)
    bg.fit(398, 960, 540)
    bg.setSky(skyFor('test-b-4'), kit)
    const before = created
    draws.length = 0
    bg.draw(mid(1, 42), 0, [], 10)
    const part1 = draws.filter((d) => d.args.length === 4)
    draws.length = 0
    bg.draw(mid(134, 152), 0, [], 20)
    const part5 = draws.filter((d) => d.args.length === 4)
    expect(created, 'no canvas allocated while drawing').toBe(before)
    expect(part1, 'the clock face is drawn at part 1').toHaveLength(1)
    expect(part5, 'the clock face is drawn at part 5').toHaveLength(1)
    expect(part1[0]!.img).toBe(part5[0]!.img)
    expect(part5[0]!.args[3]!).toBeGreaterThan(part1[0]!.args[3]!)
  })
})

describe('B-4\'s marks stand out from snow and night at least as well as they did on the plain room', () => {
  it('lamps, floor mark, cables, warning outline, blades, gears and gates each keep or beat their plain-room contrast', () => {
    // Plain room backgrounds: the day sky and the brown earth / grass lip.
    const plainSky = SKY.mid
    const plainGround = INK.earth
    const plainLip = INK.grassLip
    // The night look's backgrounds: the navy sky and the snow lip / slate body.
    const nightSky = THIRTEENTH_THEME.sky.mid!
    const snow = THIRTEENTH_TERRAIN.lip
    const slate = THIRTEENTH_TERRAIN.body
    // Lamps: the dark lamp reads by its frame on the sky, the lit one by its white core.
    expect(reads([palette.steelPale], nightSky), 'lamp frame on the night sky').toBeGreaterThanOrEqual(reads([INK.outline], plainSky))
    expect(reads([palette.white, palette.amber], nightSky), 'lit lamp on the night sky').toBeGreaterThanOrEqual(reads([INK.white, INK.amber], plainSky))
    // Floor mark on the floor top: snow lip and slate.
    expect(reads([palette.echo, palette.echoEdge], snow), 'floor mark on snow').toBeGreaterThanOrEqual(reads([INK.echo, INK.echoEdge], plainLip))
    expect(reads([palette.echo, palette.echoEdge], slate), 'floor mark on slate').toBeGreaterThanOrEqual(reads([INK.echo, INK.echoEdge], plainGround))
    // Cables run over the ground fill: slate in the night look, earth in the plain.
    expect(contrast(PRISM_PAINT.cyanDeep, slate), 'dim cable on slate').toBeGreaterThanOrEqual(contrast(PRISM_PAINT.cyanDeep, plainGround))
    expect(contrast(PRISM_PAINT.waterLit, slate), 'lit cable on slate').toBeGreaterThanOrEqual(contrast(PRISM_PAINT.waterLit, plainGround))
    // Warning outline: the pale warm dots and the dark rim together, against the sky.
    expect(reads([THIRTEENTH_PAINT.windowLit, palette.outline], nightSky), 'warning outline on the night sky').toBeGreaterThanOrEqual(
      reads([INK.amber, INK.outline], plainSky),
    )
    // Blades: dark outline and pale teeth/face, on the night sky and on the snow.
    const plainSaw = [INK.white, INK.steelPale, INK.steel, INK.steelDeep, INK.outline]
    const nightSaw = [palette.white, palette.steelPale, palette.steel, palette.steelDeep, palette.outline]
    expect(reads(nightSaw, nightSky), 'blade on the night sky').toBeGreaterThanOrEqual(reads(plainSaw, plainSky))
    expect(reads(nightSaw, snow), 'blade on snow').toBeGreaterThanOrEqual(reads(plainSaw, plainGround))
    // Gears: the look's lighter gear on the night sky and the snow.
    expect(reads([palette.steelLight, palette.steelPale, palette.steelDeep], nightSky), 'gear on the night sky').toBeGreaterThanOrEqual(
      reads([INK.steelMid, INK.steelPale, INK.steelDeep], plainSky),
    )
    expect(reads([palette.steelLight, palette.steelPale, palette.steelDeep], snow), 'gear on snow').toBeGreaterThanOrEqual(
      reads([INK.steelMid, INK.steelPale, INK.steelDeep], plainGround),
    )
    // Gates: the same painted stone, its dark outline and pale stone, on the night sky and snow.
    const gate = [MEADOW_TERRAIN.stoneLit, MEADOW_TERRAIN.stone, MEADOW_TERRAIN.stoneShade, INK.outline]
    expect(reads(gate, nightSky), 'gate on the night sky').toBeGreaterThanOrEqual(reads(gate, plainSky))
    expect(reads(gate, snow), 'gate on snow').toBeGreaterThanOrEqual(reads(gate, plainGround))
    // The look's gold stays on the goal flag, readable on the night sky (as B-2 holds it).
    expect(contrast(CROWN_INK.brass, nightSky)).toBeGreaterThanOrEqual(3)
  })
})

// ---------------------------------------------------------------------------------------------------
// The marks in the night look: the recorded pixels
// ---------------------------------------------------------------------------------------------------
type Rect = { x: number; y: number; w: number; h: number; style: string; alpha: number }

function record(pal: Palette, state: any, camX: number, camY: number, viewW = 480): Rect[] {
  const rects: Rect[] = []
  const target: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    lineWidth: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      rects.push({ x, y, w, h, style: String(target.fillStyle), alpha: Number(target.globalAlpha) })
    },
    drawImage: (): void => {},
  }
  const ctx = new Proxy(target, {
    get: (o, k) => (k in o ? o[k as string] : (): void => {}),
    set: (o, k, v) => ((o[k as string] = v), true),
  }) as unknown as CanvasRenderingContext2D
  new WorldPainter(pal, pal === palette ? kit : undefined).draw(ctx, viewW, camX, camY, state)
  return rects
}

function drawState(frames: number): any {
  const source = previewSourceForRows(LEVEL_ROWS, rules, {
    signs: SIGNS,
    roomPictures: ROOM_PICTURES,
    holeLamps: HOLE_LAMPS,
    sawWarningOutline: true,
  })
  return { ...source.state, frames }
}

describe('B-4\'s marks in the night look: the pixels the painter draws', () => {
  beforeAll(() => {
    const ctx = new Proxy(
      {
        createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: (): void => {},
      },
      { get: (o, k) => (k in o ? (o as Record<string | symbol, unknown>)[k] : (): void => {}), set: () => true },
    )
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
    }
  })
  const inBox = (r: Rect, x: number, y: number, w: number, h: number): boolean => r.x >= x && r.x < x + w && r.y >= y && r.y < y + h

  it('the shoulder lamps carry a pale frame on the night sky, and the lit lamp still differs in shape from the dark one', () => {
    const lampBox = { x: 137 * TILE, y: 16 * TILE - 12, w: 14, h: 14 }
    const lit = record(palette, drawState(10), 130 * TILE, 120)
    const dark = record(palette, drawState(80), 130 * TILE, 120)
    const frames = (rects: Rect[]): Rect[] => rects.filter((r) => r.style === palette.steelPale && r.w === 10 && inBox(r, lampBox.x, lampBox.y, lampBox.w, lampBox.h))
    expect(frames(lit).length, 'lit lamp: the pale frame').toBeGreaterThan(0)
    expect(frames(dark).length, 'dark lamp: the pale frame').toBeGreaterThan(0)
    const cores = (rects: Rect[]): Rect[] => rects.filter((r) => r.style === palette.white && r.w === 2 && r.h === 2 && inBox(r, lampBox.x, lampBox.y, lampBox.w, lampBox.h))
    expect(cores(lit).length, 'lit lamp: the white core').toBeGreaterThan(0)
    expect(cores(dark).length, 'dark lamp: no white core').toBe(0)
    // The plain look keeps its dark frame: no pale frame is drawn there.
    const plain = record(INK, drawState(80), 130 * TILE, 120)
    expect(plain.filter((r) => r.style === INK.steelPale && r.w === 10 && inBox(r, lampBox.x, lampBox.y, lampBox.w, lampBox.h)).length).toBe(0)
  })

  it('the shaft floor mark draws its dashes in the dark ink on the snow and its edge in the pale ink', () => {
    const rects = record(palette, drawState(10), 80 * TILE, 120)
    const box = { x: 92 * TILE + 8 - 16, y: 16 * TILE - 5, w: 33, h: 9 }
    expect(rects.some((r) => r.style === palette.echoEdge && r.w === 2 && r.h === 1 && inBox(r, box.x, box.y, box.w, box.h)), 'dark dashes on snow').toBe(true)
    expect(rects.some((r) => r.style === palette.echo && r.w === 2 && r.h === 1 && inBox(r, box.x, box.y, box.w, box.h)), 'pale edge').toBe(true)
    const plain = record(INK, drawState(10), 80 * TILE, 120)
    expect(plain.some((r) => r.style === INK.echo && r.w === 2 && r.h === 1 && inBox(r, box.x, box.y, box.w, box.h)), 'plain look: pale dashes').toBe(true)
  })

  it('the tall blade warning outline uses the pale warm dots on the night sky; the plain look keeps the amber', () => {
    const box = { x: 119 * TILE, y: 13 * TILE, w: 48, h: 48 }
    const night = record(palette, drawState(140), 110 * TILE, 120)
    expect(night.filter((r) => r.style === THIRTEENTH_PAINT.windowLit && r.w === 2 && r.h === 2 && inBox(r, box.x - 1, box.y - 1, box.w + 2, box.h + 2)).length).toBeGreaterThan(20)
    expect(night.filter((r) => r.style === INK.amber && r.w === 2 && r.h === 2 && inBox(r, box.x - 1, box.y - 1, box.w + 2, box.h + 2)).length).toBe(0)
    const plain = record(INK, drawState(140), 110 * TILE, 120)
    expect(plain.filter((r) => r.style === INK.amber && r.w === 2 && r.h === 2 && inBox(r, box.x - 1, box.y - 1, box.w + 2, box.h + 2)).length).toBeGreaterThan(20)
  })
})

// ---------------------------------------------------------------------------------------------------
// Sound: the blade's warning and the clock's strike at the goal, on existing slots
// ---------------------------------------------------------------------------------------------------
describe('B-4\'s sound: the blade warning and the clock strike at the goal, on the existing slots', () => {
  const room = roomSoundsOf(kit)
  it('the kit asks for the saw warning and the goal strike; B-2 and every other room asks for neither', () => {
    expect(room).toEqual({ sawWarn: true, goalStrike: true })
    expect(roomSoundsOf(undefined)).toEqual({})
    expect(roomSoundsOf({ name: 'thirteenth-hour' })).toEqual({})
  })

  it('a blade in earshot speaks saw-warn once on the first warning frame, and silent without the kit\'s sound', () => {
    const sim = createSim(map, NO_ASSISTS, rules) as any
    const blade = sim.forceZones.find((z: any) => z.kind === 'saw-blade')!
    sim.player.x = blade.x
    sim.player.y = blade.y
    // Phase 0: the warning begins on frame 135 (out 0..44, in 45..134, warning 135..179).
    sim.frames = 134
    const w = new SoundWatcher()
    w.room = room
    expect(w.after(sim, NO_INPUT)).not.toContain('saw-warn')
    sim.frames = 135
    expect(w.after(sim, NO_INPUT)).toContain('saw-warn')
    const off = new SoundWatcher()
    off.room = roomSoundsOf(undefined)
    sim.frames = 314 // 135 + 179: the next cycle's first warning frame
    expect(off.after(sim, NO_INPUT)).not.toContain('saw-warn')
  })

  it('the goal plays the goal fanfare and, with the kit\'s sound, one clock strike beside it', () => {
    const sim = createSim(map, NO_ASSISTS, rules) as any
    sim.player.x = 152 * TILE
    sim.player.y = 12 * TILE - sim.player.h
    sim.goalReached = true
    sim.frames = 1000
    const withStrike = new SoundWatcher()
    withStrike.room = room
    const heard = withStrike.after(sim, NO_INPUT)
    expect(heard).toContain('goal')
    expect(heard).toContain('clock-last')
    expect(heard.filter((e) => e === 'clock-last')).toHaveLength(1)
    const plain = new SoundWatcher()
    plain.room = roomSoundsOf(undefined)
    const plainHeard = plain.after(sim, NO_INPUT)
    expect(plainHeard).toContain('goal')
    expect(plainHeard).not.toContain('clock-last')
  })

  it('neither new sound is louder than the goal fanfare B-2 plays, and both are existing recipes', () => {
    const goalPeak = peak(renderSound(RECIPES['goal'], EFFECT_SAMPLE_RATE))
    const sawPeak = peak(renderSound(RECIPES['saw-warn'], EFFECT_SAMPLE_RATE))
    const strikePeak = peak(renderSound(RECIPES['clock-last'], EFFECT_SAMPLE_RATE))
    expect(sawPeak).toBeLessThanOrEqual(goalPeak)
    expect(strikePeak).toBeLessThanOrEqual(goalPeak)
  })
})
