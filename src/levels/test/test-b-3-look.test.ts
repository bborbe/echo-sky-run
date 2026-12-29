// B-3 "The Clockmaker's Yard" wears The Thirteenth Hour: the snow ground, the navy starry sky with no
// moon, the sleeping town behind the play layer, its own sky picture (the Clockmaker's Yard behind the
// great clock: the great clock, a crane, a row of big wheels at rest and a lit workshop window) and its
// music (track thirteenth-hour). Its marks stand out from snow and night: the belts (their arrows show
// the way they run), the gears, the gates with their cables, the blades (with the warning outline and
// sound as B-4's), the boards and both kinds of ghost; the speed lines of a moving ghost show on the
// night sky. Drawing and sound only.

import { beforeAll, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim } from '../../game/sim.ts'
import { artKitFor, type ThirteenthHourKit } from '../art-kit.ts'
import { findLevel, LEVEL_CATALOGUE } from '../catalogue.ts'
import { TEST_ROOMS } from '../test-rooms.ts'
import { flagRules } from '../level-rules.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { PLAYER_H, TILE } from '../../physics/constants.ts'
import {
  Camera,
  CAMERA_LOOK_MARGIN_X,
  logicalViewWidth,
  lookBottomMargin,
  lookInAir,
  lookRight,
  lookTop,
  lookTopDown,
  VIEW_H,
} from '../../render/camera.ts'
import {
  CROWN_INK,
  INK,
  MEADOW_TERRAIN,
  paletteFor,
  PRISM_PAINT,
  SKY,
  skyFor,
  THIRTEENTH_PAINT,
  THIRTEENTH_THEME,
  THIRTEENTH_TERRAIN,
} from '../../render/art/palette.ts'
import { decorPaintBoxes } from '../../render/art/thirteenth.ts'
import { paintThirteenthYard, thirteenthClockCentre } from '../../render/thirteenth-scene.ts'
import { Background } from '../../render/background.ts'
import { WorldPainter } from '../../render/world.ts'
import { drawPlates } from '../../render/plate-draw.ts'
import { gateBent, gateCued } from '../../game/switches.ts'
import { previewSourceForRows } from '../../render/preview.ts'
import { musicTrackFor } from '../../audio/score.ts'
import { roomSoundsOf, SoundWatcher } from '../../audio/events.ts'
import { RECIPES } from '../../audio/recipes.ts'
import { peak, renderSound } from '../../audio/synth.ts'
import { EFFECT_SAMPLE_RATE } from '../../audio/bank.ts'
import { ghostMask } from '../../render/art/fx.ts'
import { PIP_SMALL, PIP_SUPER } from '../../render/art/pip.ts'
import { LEVEL_META, LEVEL_ROWS, LOOKS, SIGNS } from './test-b-3.level.ts'
import { LEVEL_META as B2_META } from './test-b-2.level.ts'
import { LEVEL_META as B4_META } from './test-b-4.level.ts'

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)
const kit = LEVEL_META.artKit as ThirteenthHourKit
const palette = paletteFor('test-b-3')
const sky = skyFor('test-b-3')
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

describe('B-3 wears the bonus world\'s look and its music', () => {
  it('declares The Thirteenth Hour kit, its own yard picture, the blade warning and goal strike sounds, and the thirteenth-hour track', () => {
    expect(LEVEL_META.artKit.name).toBe('thirteenth-hour')
    expect(artKitFor('test-b-3')?.name).toBe('thirteenth-hour')
    expect(LEVEL_META.music).toBe('thirteenth-hour')
    expect(musicTrackFor('test-b-3', LEVEL_META.music)).toBe('thirteenth-hour')
    expect(kit.yard).toBeDefined()
    expect(kit.yard!.w).toBe(120)
    expect(kit.yard!.h).toBe(64)
    // B-4's great clock face stays B-4's; the sounds are the blade's warning and the clock's strike at the goal.
    expect(kit.clockFace).toBeUndefined()
    expect(kit.sounds).toEqual({ sawWarn: true, goalStrike: true })
    // The blade's warning outline, the pale cable edge on the night ground and the speed lines are B-3's marks too.
    expect(LEVEL_META.sawWarningOutline).toBe(true)
    expect(LEVEL_META.cableEdge).toBe(true)
    expect(LEVEL_META.echoSpeedLines).toBe(true)
    // B-2 keeps its own look and asks for no room sounds; the yard picture is B-3's alone.
    expect(B2_META.artKit.name).toBe('thirteenth-hour')
    expect((B2_META.artKit as ThirteenthHourKit).yard).toBeUndefined()
    expect((B4_META.artKit as ThirteenthHourKit).yard).toBeUndefined()
    expect(roomSoundsOf(B2_META.artKit)).toEqual({})
    for (const level of LEVEL_CATALOGUE) if (level.id !== 'B-3') expect((level.artKit as ThirteenthHourKit | undefined)?.yard, `${level.id} declares no yard picture`).toBeUndefined()
    for (const room of TEST_ROOMS) if (room.id !== 'test-b-3') expect((room.artKit as ThirteenthHourKit | undefined)?.yard, `${room.id} declares no yard picture`).toBeUndefined()
  })

  it('draws with the look\'s palette and sky: the navy night, the snow lip, the slate brass, no moon layer', () => {
    expect(palette.outline).toBe(THIRTEENTH_THEME.ink.outline)
    expect(palette.brass).toBe(THIRTEENTH_THEME.ink.brass)
    expect(palette.steelDeep).toBe(THIRTEENTH_THEME.ink.steelDeep)
    expect(sky.top).toBe(THIRTEENTH_THEME.sky.top)
    expect(sky.horizon).toBe(THIRTEENTH_THEME.sky.horizon)
    // No live level's look moves: 1-1 keeps the meadow look and its outline.
    expect(findLevel('1-1')?.artKit?.name).toBe('windmill-meadows')
    expect(paletteFor('1-1').outline).toBe(INK.outline)
  })
})

describe('B-3 decor: the sleeping town stands in open stretches on the floor, never behind a play marker', () => {
  it('four houses, the bell tower and eight snow pines, clear of the signs, gears, gates, flags, boards, blades and the Dream-Eater', () => {
    const decor = kit.decor ?? []
    expect(decor.filter((d) => d.kind === 'house')).toHaveLength(4)
    expect(decor.filter((d) => d.kind === 'belltower')).toHaveLength(1)
    expect(decor.filter((d) => d.kind === 'snowpine')).toHaveLength(7)
    expect(decor.filter((d) => d.kind === 'lantern')).toHaveLength(0)
    const sim = createSim(map, NO_ASSISTS, rules)
    type Box = { name: string; x0: number; y0: number; x1: number; y1: number }
    const markers: Box[] = []
    for (const sg of SIGNS) {
      const cx = sg.sign.col * TILE + TILE / 2
      const bottom = (sg.sign.row + 1) * TILE - 6
      markers.push({ name: `sign ${sg.sign.col}`, x0: cx - 22, y0: bottom - 28, x1: cx + 22, y1: bottom })
    }
    for (const sw of sim.switches.switches) markers.push({ name: `gear ${Math.round(sw.x / TILE)}`, x0: sw.x, y0: sw.y, x1: sw.x + sw.w, y1: sw.y + sw.h })
    for (const d of sim.switches.doors) markers.push({ name: `gate ${Math.round(d.x / TILE)}`, x0: d.x, y0: d.y, x1: d.x + d.w, y1: d.y + d.h })
    for (const z of sim.forceZones) if (z.kind === 'saw-blade') markers.push({ name: `blade ${Math.round(z.x / TILE)},${Math.round(z.y / TILE)}`, x0: z.x, y0: z.y, x1: z.x + z.w, y1: z.y + z.h })
    for (const e of sim.enemies.enemies) if (e.kind === 'dream-eater') markers.push({ name: 'Dream-Eater', x0: e.x, y0: e.y, x1: e.x + e.w, y1: e.y + e.h })
    LEVEL_ROWS.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const ch = row[c]!
        if (ch === 'C' || ch === 'F' || ch === 'f') markers.push({ name: `${ch} ${c},${r}`, x0: c * TILE, y0: (r + 1) * TILE - 48, x1: c * TILE + TILE, y1: (r + 1) * TILE })
        if (ch === 'S') markers.push({ name: `${ch} ${c},${r}`, x0: c * TILE, y0: r * TILE, x1: c * TILE + TILE, y1: r * TILE + TILE })
        if (ch === '=') markers.push({ name: `board ${c},${r}`, x0: c * TILE, y0: r * TILE, x1: c * TILE + TILE, y1: r * TILE + TILE })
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

// ---------------------------------------------------------------------------------------------------
// B-3's own sky picture: the Clockmaker's Yard
// ---------------------------------------------------------------------------------------------------
type MarkBox = readonly [number, number, number, number]
const YARD_MARKS: Readonly<Record<string, MarkBox>> = {
  hand: [18, 6, 22, 23],
  crane: [66, 26, 74, 34],
  window: [97, 43, 105, 51],
}
/** Where each part starts: the flag column and the floor row the player stands on. */
const STEP: readonly (readonly [number, number])[] = [
  [2, 13],
  [28, 9],
  [55, 9],
  [81, 16],
  [107, 12],
  [128, 9],
]

describe('B-3\'s own sky picture: the Clockmaker\'s Yard behind the great clock', () => {
  const yard = kit.yard!

  it('paints the great clock (13 marks, the thirteenth amber and longer), the crane, the wheels at rest and the lit workshop window', () => {
    type Stroke = { x1: number; y1: number; x2: number; y2: number; width: number; ink: string }
    type Fill = { x: number; y: number; w: number; h: number; ink: string }
    const strokes: Stroke[] = []
    const fills: Fill[] = []
    const arcs: { x: number; y: number; r: number }[] = []
    let cur = { x: 0, y: 0, ink: '', width: 0 }
    let fill = ''
    const ctx = new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: '',
        globalAlpha: 1,
        setTransform: (): void => {},
        beginPath: (): void => {},
        closePath: (): void => {},
        fill: (): void => {},
        stroke: (): void => {},
        ellipse: (): void => {},
        arc: (x: number, y: number, r: number): void => {
          arcs.push({ x, y, r })
        },
        fillRect: (x: number, y: number, w: number, h: number): void => {
          fills.push({ x, y, w, h, ink: fill })
        },
        moveTo: (x: number, y: number): void => {
          cur.x = x
          cur.y = y
        },
        lineTo: (x: number, y: number): void => {
          strokes.push({ x1: cur.x, y1: cur.y, x2: x, y2: y, width: cur.width, ink: cur.ink })
          cur.x = x
          cur.y = y
        },
      },
      {
        get: (o, k) => (k === 'fillStyle' ? fill : k === 'strokeStyle' ? cur.ink : k === 'lineWidth' ? cur.width : k in o ? (o as Record<string | symbol, unknown>)[k] : (): void => {}),
        set: (_o, k, v) => {
          if (k === 'fillStyle') fill = String(v)
          else if (k === 'strokeStyle') cur.ink = String(v)
          else if (k === 'lineWidth') cur.width = Number(v)
          return true
        },
      },
    ) as unknown as CanvasRenderingContext2D
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
    }
    paintThirteenthYard(yard.w, yard.h)
    // The dial's marks: twelve in the pale-gold mark ink and the thirteenth in amber, longer and thicker.
    const marks = strokes.filter((s) => s.ink === '#E9D8A6' || s.ink === THIRTEENTH_PAINT.window)
    expect(marks, 'thirteen marks round the dial').toHaveLength(13)
    const thirteenth = marks.filter((s) => s.ink === THIRTEENTH_PAINT.window)
    expect(thirteenth, 'the thirteenth mark is amber').toHaveLength(1)
    const others = marks.filter((s) => s.ink === '#E9D8A6')
    const len = (s: Stroke): number => Math.hypot(s.x2 - s.x1, s.y2 - s.y1)
    expect(len(thirteenth[0]!), 'the thirteenth mark is longer').toBeGreaterThan(Math.max(...others.map(len)))
    expect(thirteenth[0]!.width, 'the thirteenth mark is thicker').toBeGreaterThan(Math.max(...others.map((s) => s.width)))
    // The hand stands on the thirteenth mark, straight up.
    const hand = strokes.find((s) => s.ink === '#FFE9A8' && s.x1 === s.x2 && s.y2 < s.y1)
    expect(hand, 'the hand stands straight up').toBeDefined()
    // The lit workshop window: amber glass with a bright core, at the workshop's wall.
    expect(fills.some((f) => f.ink === THIRTEENTH_PAINT.window && f.x === 97 && f.y === 43 && f.w === 8 && f.h === 8), 'the amber window').toBe(true)
    expect(fills.some((f) => f.ink === THIRTEENTH_PAINT.windowLit && f.x === 99 && f.y === 45 && f.w === 4 && f.h === 4), 'its bright core').toBe(true)
    // The crane's rope and the wheel hanging from it; the three big wheels at rest (their rims are arcs).
    expect(fills.some((f) => f.ink === THIRTEENTH_PAINT.roofSnowShade && f.x === 69 && f.y === 15 && f.w === 1 && f.h === 12), 'the crane\'s rope').toBe(true)
    for (const [x, y, r] of [[70, 30, 3.4], [54, 46, 7.4], [68, 47, 6.4], [82, 45, 8.4]] as const) {
      expect(arcs.some((a) => Math.abs(a.x - x) < 0.01 && Math.abs(a.y - y) < 0.01 && Math.abs(a.r - r) < 0.01), `the wheel at ${x},${y}`).toBe(true)
    }
  })

  it('the clock\'s hand and thirteenth mark, the crane\'s wheel and the lit workshop window stand in open sky at the camera rest positions of all six parts, at 960x540 and 640x480', () => {
    const worldW = map.cols * TILE
    const worldH = map.rows * TILE
    const sim = createSim(map, NO_ASSISTS, rules)
    type Box = { name: string; x0: number; y0: number; x1: number; y1: number }
    const markers: Box[] = []
    for (const sg of SIGNS) {
      const cx = sg.sign.col * TILE + TILE / 2
      const bottom = (sg.sign.row + 1) * TILE - 6
      markers.push({ name: `sign ${sg.sign.col}`, x0: cx - 22, y0: bottom - 28, x1: cx + 22, y1: bottom })
    }
    for (const sw of sim.switches.switches) markers.push({ name: `gear ${Math.round(sw.x / TILE)}`, x0: sw.x, y0: sw.y, x1: sw.x + sw.w, y1: sw.y + sw.h })
    for (const d of sim.switches.doors) markers.push({ name: `gate ${Math.round(d.x / TILE)}`, x0: d.x, y0: d.y, x1: d.x + d.w, y1: d.y + d.h })
    for (const z of sim.forceZones) if (z.kind === 'saw-blade') markers.push({ name: `blade ${Math.round(z.x / TILE)},${Math.round(z.y / TILE)}`, x0: z.x, y0: z.y, x1: z.x + z.w, y1: z.y + z.h })
    for (const e of sim.enemies.enemies) if (e.kind === 'dream-eater') markers.push({ name: 'Dream-Eater', x0: e.x, y0: e.y, x1: e.x + e.w, y1: e.y + e.h })
    for (const d of kit.decor ?? []) for (const b of decorPaintBoxes(d)) markers.push({ name: `decor ${d.kind} ${d.col}`, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 })
    LEVEL_ROWS.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const ch = row[c]!
        if (ch === 'C' || ch === 'F' || ch === 'f') markers.push({ name: `${ch} ${c},${r}`, x0: c * TILE, y0: (r + 1) * TILE - 48, x1: c * TILE + TILE, y1: (r + 1) * TILE })
        if (ch === 'S') markers.push({ name: `${ch} ${c},${r}`, x0: c * TILE, y0: r * TILE, x1: c * TILE + TILE, y1: r * TILE + TILE })
        if (ch === '=') markers.push({ name: `board ${c},${r}`, x0: c * TILE, y0: r * TILE, x1: c * TILE + TILE, y1: r * TILE + TILE })
      }
    })
    for (const viewW of [logicalViewWidth(960, 540), logicalViewWidth(640, 480)]) {
      for (let k = 0; k < STEP.length; k++) {
        const [c, r] = STEP[k]!
        const px = c * TILE + 2
        const py = r * TILE - PLAYER_H
        const cam = new Camera()
        cam.setViewWidth(viewW)
        cam.reset()
        for (let i = 0; i < 400; i++) {
          cam.update(px, py, PLAYER_H, worldW, worldH, 0, true, 1, undefined, lookRight(LOOKS as never, px, py), lookTop(LOOKS as never, px, py), CAMERA_LOOK_MARGIN_X, lookTopDown(LOOKS as never, px, py), lookInAir(LOOKS as never, px, py), lookBottomMargin(LOOKS as never, px, py))
        }
        const centre = thirteenthClockCentre(yard, cam.x, viewW)
        for (const [name, b] of Object.entries(YARD_MARKS)) {
          const x0 = cam.x + centre.x - yard.w / 2 + b[0]
          const y0 = cam.y + centre.y - yard.h / 2 + b[1]
          const x1 = cam.x + centre.x - yard.w / 2 + b[2]
          const y1 = cam.y + centre.y - yard.h / 2 + b[3]
          const where = `part ${k + 1} at ${viewW}px: the ${name}`
          expect(x0, `${where} on screen`).toBeGreaterThanOrEqual(cam.x)
          expect(x1, `${where} on screen`).toBeLessThanOrEqual(cam.x + viewW)
          expect(y0, `${where} on screen`).toBeGreaterThanOrEqual(cam.y)
          expect(y1, `${where} on screen`).toBeLessThanOrEqual(cam.y + VIEW_H)
          for (let rr = Math.floor(y0 / TILE); rr <= Math.floor((y1 - 0.001) / TILE); rr++) {
            for (let cc = Math.floor(x0 / TILE); cc <= Math.floor((x1 - 0.001) / TILE); cc++) {
              expect(isSolid(tileAt(map, cc, rr)), `${where} behind solid tile ${cc},${rr} (centre ${centre.x.toFixed(0)},${centre.y.toFixed(0)})`).toBe(false)
            }
          }
          for (const m of markers) {
            const overlap = Math.max(x0, m.x0) < Math.min(x1, m.x1) && Math.max(y0, m.y0) < Math.min(y1, m.y1)
            expect(overlap, `${where} behind ${m.name}`).toBe(false)
          }
        }
      }
    }
  })

  it('glides without a jump as the camera runs: no screen step over 2.5 px per camera pixel', () => {
    const worldW = map.cols * TILE
    for (const viewW of [logicalViewWidth(960, 540), logicalViewWidth(640, 480)]) {
      let prev = thirteenthClockCentre(yard, 0, viewW)
      let max = 0
      for (let camX = 1; camX <= worldW - viewW; camX++) {
        const cur = thirteenthClockCentre(yard, camX, viewW)
        max = Math.max(max, Math.hypot(cur.x - prev.x, cur.y - prev.y))
        prev = cur
      }
      expect(max, `${viewW}px: the largest step per camera pixel`).toBeLessThanOrEqual(2.5)
    }
  })

  it('the background draws the baked picture each frame without allocating: the same canvas at the anchored centre, and none for a room without one', () => {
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
    bg.setSky(skyFor('test-b-3'), kit)
    const before = created
    draws.length = 0
    bg.draw(0, 0, [], 10)
    const at0 = draws.filter((d) => d.args.length === 4)
    draws.length = 0
    bg.draw(2000, 0, [], 20)
    const at2000 = draws.filter((d) => d.args.length === 4)
    expect(created, 'no canvas allocated while drawing').toBe(before)
    expect(at0, 'the yard picture is drawn at the level start').toHaveLength(1)
    expect(at2000, 'the yard picture is drawn at part 6').toHaveLength(1)
    expect(at0[0]!.img, 'the same baked canvas every frame').toBe(at2000[0]!.img)
    expect(at0[0]!.args[2], 'the picture\'s width at BG_SCALE').toBe(yard.w * 3)
    expect(at0[0]!.args[3], 'the picture\'s height at BG_SCALE').toBe(yard.h * 3)
    expect(at2000[0]!.args[0], 'the picture stands right of its start as the camera runs').toBeGreaterThan(at0[0]!.args[0])
    // A room without a yard picture draws none: B-2's kit.
    const plain = new Background({ width: 0, height: 0, style: {}, getContext: () => make() } as unknown as HTMLCanvasElement)
    plain.fit(398, 960, 540)
    plain.setSky(skyFor('test-b-2'), B2_META.artKit)
    draws.length = 0
    plain.draw(0, 0, [], 10)
    expect(draws.filter((d) => d.args.length === 4), 'no yard picture for B-2').toHaveLength(0)
  })

  it('stays calmer and darker than everything one plays with: every ink is dimmer than the snow lip, the lit window its one warm light', () => {
    // Every ink the yard painter uses, recorded from the recipe itself.
    const inks = new Set<string>()
    let fill = ''
    let stroke = ''
    const ctx = new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: '',
        globalAlpha: 1,
        setTransform: (): void => {},
        beginPath: (): void => {},
        closePath: (): void => {},
        fill: (): void => {},
        stroke: (): void => {},
        ellipse: (): void => {},
        arc: (): void => {},
        moveTo: (): void => {},
        lineTo: (): void => {},
        fillRect: (): void => {},
      },
      {
        get: (o, k) => (k === 'fillStyle' ? fill : k === 'strokeStyle' ? stroke : k in o ? (o as Record<string | symbol, unknown>)[k] : (): void => {}),
        set: (_o, k, v) => {
          if (k === 'fillStyle') {
            fill = String(v)
            inks.add(fill)
          } else if (k === 'strokeStyle') {
            stroke = String(v)
            inks.add(stroke)
          }
          return true
        },
      },
    ) as unknown as CanvasRenderingContext2D
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
    }
    paintThirteenthYard(yard.w, yard.h)
    const nightSky = THIRTEENTH_THEME.sky.mid!
    const snowLip = palette.grassLip
    const echoRim = palette.echoRim
    expect(inks.size, 'the picture uses its own inks').toBeGreaterThan(5)
    for (const ink of inks) {
      expect(contrast(ink, nightSky), `${ink} is dimmer than the play snow lip on the night sky`).toBeLessThan(contrast(snowLip, nightSky))
      expect(contrast(ink, nightSky), `${ink} is dimmer than the Echo's rim on the night sky`).toBeLessThan(contrast(echoRim, nightSky))
    }
    // The one warm light: the lit workshop window is the brightest ink of the picture.
    const brightest = [...inks].sort((a, b) => luminance(b) - luminance(a))[0]!
    expect([THIRTEENTH_PAINT.windowLit, THIRTEENTH_PAINT.window], `the brightest ink is the lit window (${brightest})`).toContain(brightest)
  })
})

// ---------------------------------------------------------------------------------------------------
// The marks stand out from snow and night: contrast
// ---------------------------------------------------------------------------------------------------
describe('B-3\'s marks stand out from snow and night at least as well as they did on the plain room', () => {
  it('belts, gears, gates, cables, blades, boards, both ghosts, the speed lines and the warning outline each keep or beat their plain-room contrast', () => {
    // Plain room backgrounds: the day sky and the brown earth / grass lip.
    const plainSky = SKY.mid
    const plainGround = INK.earth
    const nightSky = THIRTEENTH_THEME.sky.mid!
    const snow = THIRTEENTH_TERRAIN.lip
    const slate = THIRTEENTH_TERRAIN.body
    // Belts: the arrow ink on the belt body, the body on the snow and the arrows on the night sky.
    expect(contrast(palette.steelPale, palette.steelDeep), 'belt arrows on the belt body').toBeGreaterThanOrEqual(contrast(INK.steelPale, INK.steelDeep))
    expect(contrast(palette.steelPale, palette.steelDeep), 'belt arrows read on the belt body (≥ 3:1)').toBeGreaterThanOrEqual(3)
    expect(contrast(palette.steelDeep, snow), 'belt body on snow').toBeGreaterThanOrEqual(contrast(INK.steelDeep, plainGround))
    expect(contrast(palette.steelPale, nightSky), 'belt arrows on the night sky').toBeGreaterThanOrEqual(contrast(INK.steelPale, plainSky))
    // Gears: the look's lighter gear on the night sky and the snow.
    expect(reads([palette.steelLight, palette.steelPale, palette.steelDeep], nightSky), 'gear on the night sky').toBeGreaterThanOrEqual(reads([INK.steelMid, INK.steelPale, INK.steelDeep], plainSky))
    expect(reads([palette.steelLight, palette.steelPale, palette.steelDeep], snow), 'gear on snow').toBeGreaterThanOrEqual(reads([INK.steelMid, INK.steelPale, INK.steelDeep], plainGround))
    // Gates: the same painted stone, its dark outline and pale stone, on the night sky and the snow.
    const gate = [MEADOW_TERRAIN.stoneLit, MEADOW_TERRAIN.stone, MEADOW_TERRAIN.stoneShade, INK.outline]
    expect(reads(gate, nightSky), 'gate on the night sky').toBeGreaterThanOrEqual(reads(gate, plainSky))
    expect(reads(gate, snow), 'gate on snow').toBeGreaterThanOrEqual(reads(gate, plainGround))
    // Cables: the dim cable on the slate, the lit cable on the slate and the sky, and the pale edge of the unlit cable.
    expect(contrast(PRISM_PAINT.cyanDeep, slate), 'dim cable on slate').toBeGreaterThanOrEqual(contrast(PRISM_PAINT.cyanDeep, plainGround))
    expect(contrast(PRISM_PAINT.waterLit, slate), 'lit cable on slate').toBeGreaterThanOrEqual(contrast(PRISM_PAINT.waterLit, plainGround))
    expect(contrast(PRISM_PAINT.waterLit, nightSky), 'lit cable on the night sky').toBeGreaterThanOrEqual(3)
    expect(contrast(palette.steelLight, slate), 'the unlit cable\'s pale edge on slate').toBeGreaterThanOrEqual(contrast(INK.outline, plainGround))
    expect(contrast(PRISM_PAINT.waterLit, slate), 'the lit cable clearly brighter than the pale edge').toBeGreaterThan(contrast(palette.steelLight, slate) * 2)
    // Blades: dark outline and pale teeth and face, on the night sky and on the snow.
    const plainSaw = [INK.white, INK.steelPale, INK.steel, INK.steelDeep, INK.outline]
    const nightSaw = [palette.white, palette.steelPale, palette.steel, palette.steelDeep, palette.outline]
    expect(reads(nightSaw, nightSky), 'blade on the night sky').toBeGreaterThanOrEqual(reads(plainSaw, plainSky))
    expect(reads(nightSaw, snow), 'blade on snow').toBeGreaterThanOrEqual(reads(plainSaw, plainGround))
    // Boards: the one-way shelf's snow lip, ice and dark edge, on the night sky and on the snow.
    const plainBoard = [INK.grassLip, INK.earth, INK.outline]
    const nightBoard = [THIRTEENTH_TERRAIN.lip, THIRTEENTH_TERRAIN.ice, THIRTEENTH_TERRAIN.iceDark, palette.outline]
    expect(reads(nightBoard, nightSky), 'board on the night sky').toBeGreaterThanOrEqual(reads(plainBoard, plainSky))
    expect(reads(nightBoard, snow), 'board on snow').toBeGreaterThanOrEqual(reads(plainBoard, plainGround))
    // Both kinds of ghost (small and Super): the Echo's glass, its rim and its dark edge on the night sky, the snow and the slate.
    const ghostInks = [palette.echoEdge, palette.echoRim, palette.echo, palette.echoDeep, palette.white]
    const plainGhost = [INK.echoEdge, INK.echoRim, INK.echo, INK.white]
    for (const [name, mask] of [['small', ghostMask(PIP_SMALL.idle[0])], ['Super', ghostMask(PIP_SUPER.idle[0])]] as const) {
      const flat = mask.join('')
      expect(flat, `${name} ghost: its dark edge`).toContain('e')
      expect(flat, `${name} ghost: its glass`).toContain('c')
      expect(flat, `${name} ghost: its rim`).toContain('r')
    }
    expect(reads(ghostInks, nightSky), 'ghost on the night sky').toBeGreaterThanOrEqual(reads(plainGhost, plainSky))
    expect(reads(ghostInks, snow), 'ghost on snow').toBeGreaterThanOrEqual(reads(plainGhost, plainGround))
    expect(reads(ghostInks, slate), 'ghost on slate').toBeGreaterThanOrEqual(reads(plainGhost, plainGround))
    // The speed lines behind a moving ghost: the rim and the cream core on the night sky.
    expect(reads([palette.echoRim, palette.cream], nightSky), 'speed lines on the night sky').toBeGreaterThanOrEqual(reads([INK.echoRim, INK.cream], plainSky))
    expect(contrast(palette.echoRim, nightSky), 'speed line rim on the night sky (≥ 3:1)').toBeGreaterThanOrEqual(3)
    expect(contrast(palette.cream, nightSky), 'speed line core on the night sky (≥ 3:1)').toBeGreaterThanOrEqual(3)
    // The blade's warning outline: the pale warm dots and the dark rim together, against the night sky.
    expect(reads([THIRTEENTH_PAINT.windowLit, palette.outline], nightSky), 'warning outline on the night sky').toBeGreaterThanOrEqual(reads([INK.amber, INK.outline], plainSky))
    // The goal flag's gold stays readable on the night sky (as B-2 and B-4 hold it).
    expect(contrast(CROWN_INK.brass, nightSky)).toBeGreaterThanOrEqual(3)
  })
})

// ---------------------------------------------------------------------------------------------------
// The marks in the night look: the recorded pixels
// ---------------------------------------------------------------------------------------------------
type Rect = { x: number; y: number; w: number; h: number; style: string; alpha: number }

function record(pal: typeof palette, state: any, camX: number, camY: number, viewW = 480): Rect[] {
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

function drawState(frames: number, extra: { sawOutline?: boolean; speedLines?: boolean } = {}): any {
  const source = previewSourceForRows(LEVEL_ROWS, rules, {
    signs: SIGNS,
    sawWarningOutline: extra.sawOutline === true,
    cableEdge: true,
    echoSpeedLines: extra.speedLines === true,
  })
  return { ...source.state, frames }
}

describe('B-3\'s marks in the night look: the pixels the painter draws', () => {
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

  it('the tall blade\'s warning outline draws its pale warm dots with a dark rim in the warning frames only', () => {
    const camX = 100 * TILE
    const camY = 100
    const box = { x: 117 * TILE, y: 9 * TILE, w: 48, h: 48 }
    const dots = (rects: Rect[], ink: string): number => rects.filter((r) => r.style === ink && r.w === 2 && r.h === 2 && inBox(r, box.x - 1, box.y - 1, box.w + 2, box.h + 2)).length
    const rims = (rects: Rect[]): number => rects.filter((r) => r.style === palette.outline && r.w === 4 && r.h === 4 && inBox(r, box.x - 3, box.y - 3, box.w + 6, box.h + 6)).length
    const warning = record(palette, drawState(140, { sawOutline: true }), camX, camY)
    expect(dots(warning, THIRTEENTH_PAINT.windowLit), 'warning: the pale warm outline is drawn').toBeGreaterThan(20)
    expect(dots(warning, INK.amber), 'warning: not the plain amber on the night sky').toBe(0)
    expect(rims(warning), 'warning: every dot has its dark rim').toBe(dots(warning, THIRTEENTH_PAINT.windowLit))
    const out = record(palette, drawState(10, { sawOutline: true }), camX, camY)
    expect(dots(out, THIRTEENTH_PAINT.windowLit), 'out: no warning outline').toBe(0)
    const inside = record(palette, drawState(80, { sawOutline: true }), camX, camY)
    expect(dots(inside, THIRTEENTH_PAINT.windowLit), 'in: no warning outline').toBe(0)
    const off = record(palette, drawState(140), camX, camY)
    expect(dots(off, THIRTEENTH_PAINT.windowLit), 'without the flag: no outline').toBe(0)
    // A one-tile-tall blade (the flat blade at 139-141, row 14) draws none: only blades at least three tiles tall.
    const flat = record(palette, drawState(140, { sawOutline: true }), 130 * TILE, 180)
    const flatBox = { x: 139 * TILE, y: 14 * TILE, w: 48, h: 16 }
    expect(flat.filter((r) => r.style === THIRTEENTH_PAINT.windowLit && r.w === 2 && r.h === 2 && inBox(r, flatBox.x - 1, flatBox.y - 1, flatBox.w + 2, flatBox.h + 2)).length, 'the flat blade: no outline').toBe(0)
  })

  it('the belt\'s arrows point the way it runs: right on a \'>\' belt, left on a \'<\' belt, in the pale ink on the dark body', () => {
    const belt = (col: number, row: number): Rect[] => {
      const state = drawState(0)
      state.juice.reducedMotion = true
      const rects = record(palette, state, col * TILE - 100, row * TILE - 100, 480)
      const x0 = col * TILE
      const y0 = row * TILE
      const body = rects.find((r) => r.x === x0 && r.y === y0 && r.w === TILE && r.h === TILE && r.style === palette.steelDeep)
      expect(body, `col ${col}, row ${row}: the belt's dark body`).toBeDefined()
      return rects.filter((r) => r.style === palette.steelPale && r.w === 1 && r.h === 1 && r.x >= x0 && r.x < x0 + TILE && r.y >= y0 && r.y < y0 + TILE)
    }
    // The arrowhead: its middle row (row 8 of the cell) reaches furthest along the way the belt runs.
    const tip = (rects: Rect[], row: number): number => {
      const ys = rects.filter((r) => r.y === row).map((r) => r.x)
      return ys.length === 0 ? -1 : Math.max(...ys)
    }
    const right = belt(14, 15)
    expect(tileAt(map, 14, 15), 'a right-running belt').toBe('>')
    expect(right.length, 'the right belt\'s arrow pixels').toBeGreaterThan(4)
    const rightTop = right.filter((r) => r.y === 15 * TILE + 4).map((r) => r.x)
    const rightMid = right.filter((r) => r.y === 15 * TILE + 8).map((r) => r.x)
    expect(rightMid.length, 'the middle row of the right arrow').toBeGreaterThan(0)
    expect(rightTop.length, 'the outer rows of the right arrow').toBeGreaterThan(0)
    expect(tip(right, 15 * TILE + 8), 'the right arrow points right: its middle row leads').toBeGreaterThan(tip(right, 15 * TILE + 4))
    const left = belt(38, 15)
    expect(tileAt(map, 38, 15), 'a left-running belt').toBe('<')
    expect(left.length, 'the left belt\'s arrow pixels').toBeGreaterThan(4)
    expect(tip(left, 15 * TILE + 8), 'the left arrow points left: its middle row leads the other way').toBeLessThan(tip(left, 15 * TILE + 4))
  })

  it('the speed lines of a ghost with its own speed draw behind it in the rim and cream inks; a still ghost draws none', () => {
    const mask = ghostMask(PIP_SMALL.idle[0])
    const gw = mask[0]!.length
    const gh = mask.length
    const draw = (vx: number | undefined, speedLines: boolean): Rect[] => {
      const state = drawState(0, { speedLines })
      const echo = { x: 60 * TILE + 8, y: 15 * TILE, w: 32, h: 4, vx, prevX: 60 * TILE + 8, prevY: 15 * TILE, life: 200, maxLife: 240 }
      state.echoes = [echo]
      return record(palette, state, 50 * TILE, 15 * TILE - 100, 480)
    }
    const moving = draw(2, true)
    const gx = 60 * TILE + 8 + Math.round((32 - gw) / 2) // the ghost sprite's left edge
    const gy = 15 * TILE - gh + 1
    const lines = (rects: Rect[], ink: string): Rect[] => rects.filter((r) => r.style === ink && r.h === 1 && r.x < gx && r.y >= gy && r.y < gy + 16)
    const rim = lines(moving, palette.echoRim)
    const cream = lines(moving, palette.cream)
    expect(rim.length, 'the rim speed lines behind the moving ghost').toBeGreaterThanOrEqual(3)
    expect(cream.length, 'the cream speed lines behind the moving ghost').toBeGreaterThanOrEqual(3)
    expect(rim.map((r) => r.w).sort((a, b) => b - a).slice(0, 3), 'three rim lines of different lengths').toEqual([7, 5, 4])
    expect(cream.map((r) => r.w).sort((a, b) => b - a).slice(0, 3), 'three cream lines of different lengths').toEqual([4, 3, 2])
    expect(lines(draw(undefined, true), palette.echoRim), 'a still ghost draws no speed lines').toHaveLength(0)
    expect(lines(draw(2, false), palette.echoRim), 'without the flag no speed lines').toHaveLength(0)
  })

  it('the unlit cables carry the pale edge on the night ground, this look alone; the lit cable stays clearly brighter', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    const capture = (lit: boolean, pale: boolean): Rect[] => {
      const rects: Rect[] = []
      const target: Record<string, unknown> = {
        fillStyle: '',
        strokeStyle: '',
        globalAlpha: 1,
        lineWidth: 1,
        fillRect: (x: number, y: number, w: number, h: number): void => {
          rects.push({ x, y, w, h, style: String(target.fillStyle), alpha: Number(target.globalAlpha) })
        },
      }
      const ctx = new Proxy(target, {
        get: (o, k) => (k in o ? o[k as string] : (): void => {}),
        set: (o, k, v) => ((o[k as string] = v), true),
      }) as unknown as CanvasRenderingContext2D
      drawPlates(ctx, sim.switches, () => lit, palette, () => null, (d) => gateCued(sim.switches, d, rules), (d) => gateBent(sim.switches, d, rules), pale)
      return rects
    }
    expect(capture(false, true).filter((r) => r.style === palette.steelLight).length, 'unlit cable: the pale edge').toBeGreaterThan(0)
    expect(capture(false, false).filter((r) => r.style === palette.steelLight).length, 'without the flag: no pale edge').toBe(0)
    expect(capture(true, true).filter((r) => r.style === PRISM_PAINT.waterLit).length, 'lit cable: the bright ink').toBeGreaterThan(0)
    expect(capture(true, true).filter((r) => r.style === palette.steelLight).length, 'lit cable: no pale edge').toBe(0)
  })
})

// ---------------------------------------------------------------------------------------------------
// Sound: the blade's warning and the clock's strike at the goal, on existing slots
// ---------------------------------------------------------------------------------------------------
describe('B-3\'s sound: the blade warning and the clock strike at the goal, on the existing slots', () => {
  const room = roomSoundsOf(kit)
  it('the kit asks for the saw warning and the goal strike; B-2 asks for neither', () => {
    expect(room).toEqual({ sawWarn: true, goalStrike: true })
    expect(roomSoundsOf(undefined)).toEqual({})
    expect(roomSoundsOf({ name: 'thirteenth-hour' })).toEqual({})
    expect(roomSoundsOf(B2_META.artKit)).toEqual({})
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
    sim.player.x = 165 * TILE
    sim.player.y = 9 * TILE - sim.player.h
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

  it('neither new sound is louder than the goal fanfare, and both are existing recipes', () => {
    const goalPeak = peak(renderSound(RECIPES['goal'], EFFECT_SAMPLE_RATE))
    const sawPeak = peak(renderSound(RECIPES['saw-warn'], EFFECT_SAMPLE_RATE))
    const strikePeak = peak(renderSound(RECIPES['clock-last'], EFFECT_SAMPLE_RATE))
    expect(sawPeak).toBeLessThanOrEqual(goalPeak)
    expect(strikePeak).toBeLessThanOrEqual(goalPeak)
  })
})
