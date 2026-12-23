import { describe, expect, it } from 'vitest'
import { FAN_BLOW_F, FAN_PERIOD_F, FAN_STILL_F, fanDirection } from '../../game/forces.ts'
import { artKitFor, type TempestKit } from '../../levels/art-kit.ts'
import { simRulesFor } from '../../levels/sim-rules.ts'
import { findTestRoom } from '../../levels/test-rooms.ts'
import { LEVEL_ROWS } from '../../levels/test/test-4-1.level.ts'
import { TILE } from '../../physics/constants.ts'
import { UPDRAFT, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { VIEW_H } from '../camera.ts'
import { HAZE_TOP } from '../parallax.ts'
import { NIGHT_CHUTES, NIGHT_LAYERS, drawNightLive } from '../tempest-night-scene.ts'
import { STORM_CHUTES, STORM_LAYERS, drawStormLive } from '../tempest-storm-scene.ts'
import { SIGNAL_H, SIGNAL_W, TURN_INK, TempestArt, drawTempestAir, fanSays, riseAt, wheelTravel } from '../tempest-draw.ts'
import { STRIKE_EVERY_F, strikeAt } from '../tempest-weather.ts'
import { kitGrid } from '../world.ts'
import { INK, NIGHT_PAINT, NIGHT_TERRAIN, STORM_PAINT, STORM_TERRAIN, paletteFor, skyFor } from './palette.ts'
import { TEMPEST_PAINT, TEMPEST_TERRAIN, isTempest, isTempestDecorIndex } from './tempest.ts'

const LOOKS = ['test-4-1-storm', 'test-4-1-night'] as const
const MAP = parseLevel(LEVEL_ROWS)

function kitOf(id: string): TempestKit {
  const kit = artKitFor(id)
  if (!isTempest(kit)) throw new Error(`${id} is not drawn as Tempest Works`)
  return kit
}
/** Baking the room is the slow part, so each look is baked once. */
const BAKED = new Map(LOOKS.map((id) => [id, kitGrid(MAP, kitOf(id), paletteFor(id))]))

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}
function contrast(a: string, b: string): number {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (hi + 0.05) / (lo + 0.05)
}

/** A context that keeps every rectangle with its colour, and accepts everything else. */
function recorder(): { readonly ctx: CanvasRenderingContext2D; readonly rects: { x: number; y: number; w: number; h: number; ink: string }[]; readonly strokes: () => number } {
  const rects: { x: number; y: number; w: number; h: number; ink: string }[] = []
  let strokes = 0
  const target: Record<string, unknown> = {
    fillStyle: '',
    fillRect: (x: number, y: number, w: number, h: number): void => void rects.push({ x, y, w, h, ink: String(target.fillStyle) }),
    stroke: (): void => void strokes++,
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
  }
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, rects, strokes: () => strokes }
}

describe.each(LOOKS)('%s', (id) => {
  const kit = kitOf(id)
  const { grid, colours } = BAKED.get(id)!
  const at = (x: number, y: number): number => grid.data[y * grid.w + x]
  const solidAt = (x: number, y: number): boolean => isSolid(tileAt(MAP, Math.floor(x / TILE), Math.floor(y / TILE)))

  it('is the accepted room, tile for tile, under the same rules', () => {
    expect(findTestRoom(id)?.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor(id)).toEqual(simRulesFor('test-4-1'))
  })

  it('fills every solid cell but for its outer corner pixels, and paints no decoration into one', () => {
    for (let row = 0; row < MAP.rows; row++) {
      for (let col = 0; col < MAP.cols; col++) {
        if (tileAt(MAP, col, row) !== '#') continue
        let bare = 0
        for (let y = 0; y < TILE; y++) {
          for (let x = 0; x < TILE; x++) {
            const v = at(col * TILE + x, row * TILE + y)
            // What shows through a corner is what lies behind it: the sky, or the back wall.
            if (v === 0 || isTempestDecorIndex(v)) bare++
          }
        }
        expect(bare, `cell ${col},${row}`).toBeLessThanOrEqual(4)
      }
    }
  })

  it('paints nothing in the open that has a solid’s colour, so no picture passes for a place to stand', () => {
    for (let y = 0; y < grid.h; y++) {
      for (let x = 0; x < grid.w; x++) {
        const v = at(x, y)
        if (v !== 0 && !solidAt(x, y)) expect(isTempestDecorIndex(v), `solid ink in the open at ${x},${y}`).toBe(true)
      }
    }
  })

  it('marks the top of every floor with the one line of its look', () => {
    const line = id === 'test-4-1-night' ? NIGHT_TERRAIN.lip : paletteFor(id).outline
    let floor = 0
    for (let x = 0; x < grid.w; x++) {
      for (let y = TILE; y < grid.h; y += TILE) {
        if (!solidAt(x, y) || solidAt(x, y - 1) || at(x, y) === 0 || isTempestDecorIndex(at(x, y))) continue
        floor++
        expect(colours[at(x, y)], `floor at ${x},${y}`).toBe(line)
      }
    }
    expect(floor).toBeGreaterThan(1500)
  })

  it('puts hazard stripes under both ends of a floor, and nowhere else', () => {
    const { hazard } = TEMPEST_TERRAIN[kit.name]
    const open = (c: number, r: number): boolean => c >= 0 && c < MAP.cols && r >= 0 && !isSolid(tileAt(MAP, c, r))
    for (let row = 1; row < MAP.rows; row++) {
      for (let col = 0; col < MAP.cols; col++) {
        if (tileAt(MAP, col, row) !== '#') continue
        let striped = false
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (colours[at(col * TILE + x, row * TILE + y)] === hazard) striped = true
        expect(striped, `cell ${col},${row}`).toBe(open(col, row - 1) && (open(col - 1, row) || open(col + 1, row)))
      }
    }
  })

  it('shares no colour between scenery, solids and sprites', () => {
    const solids = new Set<string>([...Object.values(paletteFor(id)), ...Object.values(TEMPEST_TERRAIN[kit.name])])
    for (const [name, hex] of Object.entries(TEMPEST_PAINT[kit.name])) expect(solids.has(hex), name).toBe(false)
  })

  it('sets windows, wheels and signals wholly into solid wall', () => {
    const boxes = [
      ...(kit.panes ?? []).map((p) => [p.col, p.row, p.col + p.tiles, p.row + p.height]),
      ...(kit.wheels ?? []).map((w) => [w.col - w.reach / TILE, w.row - w.reach / TILE, w.col + w.reach / TILE, w.row + w.reach / TILE]),
      ...(kit.signals ?? []).map((s) => [s.col, s.row, s.col + SIGNAL_W / TILE, s.row + SIGNAL_H / TILE]),
    ]
    expect(boxes.length).toBeGreaterThan(8)
    for (const [x0, y0, x1, y1] of boxes) {
      for (let row = Math.floor(y0); row < y1; row++) for (let col = Math.floor(x0); col < x1; col++) expect(isSolid(tileAt(MAP, col, row)), `${x0},${y0} at ${col},${row}`).toBe(true)
    }
  })

  it('stands every gauge and lamp on solid ground in open air', () => {
    for (const d of kit.decor ?? []) {
      if (d.kind !== 'gauge' && d.kind !== 'lamp') continue
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow)), `${d.kind} at ${d.col}`).toBe(true)
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow - 1)), `${d.kind} at ${d.col} is buried`).toBe(false)
    }
  })

  it('shows the fan’s turn before it acts: streaks turned round and orange, while the air still stands', () => {
    const cell = { x: 160, floor: 160, wave: 0 }
    const inks = (frame: number): Set<string> => {
      let seen = new Set<string>()
      for (let x = 0; x < 3; x++) {
        const { ctx, rects } = recorder()
        expect(drawTempestAir(ctx, kit, 'E', { ...cell, x: 160 + x * TILE }, frame)).toBe(true)
        for (const r of rects) {
          expect(r.x >= 160 + x * TILE && r.x + r.w <= 176 + x * TILE && r.y >= 144 && r.y + r.h <= 160, `out of its cell on ${frame}`).toBe(true)
          seen = seen.add(r.ink)
        }
      }
      return seen
    }
    for (const half of [0, FAN_BLOW_F + FAN_STILL_F]) {
      expect(inks(half + 40).has(TURN_INK)).toBe(false)
      expect(inks(half + FAN_BLOW_F + 2).has(TURN_INK)).toBe(false)
      expect(inks(half + FAN_BLOW_F + FAN_STILL_F - 5).has(TURN_INK)).toBe(true)
    }
    expect(drawTempestAir(recorder().ctx, kit, UPDRAFT, cell, 10)).toBe(true)
    expect(drawTempestAir(recorder().ctx, kit, '#', cell, 10)).toBe(false)
  })
})

describe('what must stand out does, in both looks', () => {
  it('sets the wind off everything behind it: a pale streak with a dark rim', () => {
    for (const behind of Object.values(STORM_PAINT)) {
      expect(Math.max(contrast('#FFFFFF', behind), contrast(STORM_TERRAIN.bodyDeep, behind)), behind).toBeGreaterThanOrEqual(3)
    }
    for (const behind of Object.values(NIGHT_PAINT)) expect(Math.max(contrast('#F4FFFB', behind), contrast(NIGHT_TERRAIN.hole, behind)), behind).toBeGreaterThanOrEqual(3)
  })

  it('keeps the Echo’s edge visible by day, and its glass by night', () => {
    for (const hex of [...Object.values(skyFor('test-4-1-storm')), ...Object.values(STORM_PAINT)]) expect(contrast(INK.echoEdge, hex), hex).toBeGreaterThanOrEqual(3)
    // By night the bright things in the windows, moon and foam, leave the edge; everything else leaves the glass.
    for (const hex of Object.values(NIGHT_PAINT)) expect(Math.max(contrast(INK.echo, hex), contrast(INK.echoEdge, hex)), hex).toBeGreaterThanOrEqual(3)
    for (const hex of [NIGHT_PAINT.wall, NIGHT_PAINT.wallLit, NIGHT_PAINT.wallDark, NIGHT_PAINT.stack, skyFor('test-4-1-night').top]) expect(contrast(INK.echo, hex), hex).toBeGreaterThanOrEqual(4.5)
  })

  it('has steel darker than the day behind it, and tiles lighter than the night’s wall', () => {
    for (const hex of [STORM_TERRAIN.body, STORM_TERRAIN.bodyDark, STORM_TERRAIN.panel]) expect(contrast(hex, STORM_PAINT.water), hex).toBeGreaterThanOrEqual(2.5)
    for (const hex of [NIGHT_PAINT.wall, NIGHT_PAINT.wallLit, NIGHT_PAINT.wallDark]) {
      expect(contrast(NIGHT_TERRAIN.body, hex), hex).toBeGreaterThanOrEqual(2)
      expect(contrast(NIGHT_TERRAIN.lip, hex), hex).toBeGreaterThanOrEqual(7)
    }
  })
})

describe('the fan’s signal and wheel', () => {
  it('say what the simulation’s fan does, and what it does next', () => {
    for (let f = 0; f < 2 * FAN_PERIOD_F; f++) {
      const { now, next, due } = fanSays(f)
      expect(now).toBe(fanDirection(f, 1))
      const after = f - (f % (FAN_BLOW_F + FAN_STILL_F)) + FAN_BLOW_F + FAN_STILL_F
      expect(next).toBe(fanDirection(after, 1))
      expect(due).toBeGreaterThanOrEqual(0)
      expect(due).toBeLessThan(1)
    }
  })

  it('turns the wheel with the air, lets it coast to a stop, and never makes it jump', () => {
    for (let f = 0; f < 2 * FAN_PERIOD_F; f++) {
      const step = wheelTravel(f + 1) - wheelTravel(f)
      expect(Math.abs(step), `frame ${f}`).toBeLessThanOrEqual(1.5)
      const now = fanDirection(f, 1)
      if (now !== 0 && fanDirection(f + 1, 1) === now) expect(Math.sign(step), `frame ${f}`).toBe(now)
    }
    expect(wheelTravel(FAN_PERIOD_F)).toBeCloseTo(wheelTravel(0), 5)
  })
})

describe('the weather and reduced motion', () => {
  it('strikes seldom and briefly, and never on frame 0, which is all that reduced motion shows', () => {
    expect(strikeAt(0)).toBeNull()
    let seen = 0
    const frames = STRIKE_EVERY_F * 5
    for (let f = 0; f < frames; f++) if (strikeAt(f) !== null) seen++
    expect(seen).toBeGreaterThan(0)
    expect(seen / frames).toBeLessThan(0.08)
    for (const live of [drawStormLive, drawNightLive]) {
      const still = recorder()
      live(still.ctx, 'masts', 0)
      expect(still.strokes()).toBe(0)
      const moving = recorder()
      live(moving.ctx, 'masts', Array.from({ length: frames }, (_, f) => f).find((f) => strikeAt(f) !== null)!)
      expect(moving.strokes()).toBeGreaterThan(0)
    }
  })

  it('still counts down to the fan’s turn when motion is reduced, without a flash', () => {
    ;(globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => recorder().ctx }) }
    const kit = kitOf('test-4-1-storm')
    const art = new TempestArt({ name: kit.name, signals: kit.signals }, paletteFor('test-4-1-storm'))
    const orange = (frame: number, still: boolean): number => {
      const { ctx, rects } = recorder()
      art.draw(ctx, MAP, 398, 80 * TILE, frame, still)
      return rects.filter((r) => r.ink === TURN_INK).length
    }
    const waits = Array.from({ length: FAN_STILL_F }, (_, i) => orange(FAN_BLOW_F + i, true))
    expect(Math.min(...waits)).toBeGreaterThan(6)
    expect(orange(10, true)).toBe(0)
    expect(new Set(Array.from({ length: FAN_STILL_F }, (_, i) => orange(FAN_BLOW_F + i, false) > 6)).size).toBe(2)
  })

  it('lets the Echo on the board wait, rise and stay up', () => {
    expect([riseAt(0), riseAt(30), riseAt(150)]).toEqual([0, 0, 1])
    expect(riseAt(80)).toBeGreaterThan(riseAt(50))
  })
})

describe('the painted distance', () => {
  it.each([['storm', STORM_LAYERS, STORM_CHUTES], ['night', NIGHT_LAYERS, NIGHT_CHUTES]] as const)('%s: keeps to the haze line, but for the flood’s open water', (_, layers, chutes) => {
    for (const layer of layers) {
      expect(layer.factor).toBeGreaterThan(0)
      expect(layer.factor).toBeLessThan(1)
      if (layer.name === 'flood') expect(layer.fadeFrom).toBe(VIEW_H)
      else expect(layer.fadeTo).toBeLessThanOrEqual(HAZE_TOP)
    }
    for (const chute of chutes) expect(chute.bottom).toBeLessThan(HAZE_TOP)
  })
})
