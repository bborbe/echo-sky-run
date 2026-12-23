import { describe, expect, it } from 'vitest'
import { FAN_BLOW_F, FAN_PERIOD_F, FAN_STILL_F, fanDirection } from '../../game/forces.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { artKitFor, type TempestDecor, type TempestKit } from '../../levels/art-kit.ts'
import { findTestRoom } from '../../levels/test-rooms.ts'
import { LEVEL_ROWS as ROOF_ROWS } from '../../levels/test/test-tempest-roof.level.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { TILE } from '../../physics/constants.ts'
import { FAN_RIGHT, UPDRAFT, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { HAZE_TOP } from '../parallax.ts'
import { ARROW, AIR_INK, SIGNAL_H, SIGNAL_W, TURN_INK, TempestArt, drawTempestForce, fanSays, riseAt, wheelTravel } from '../tempest-draw.ts'
import { ROOF_LAYER, TEMPEST_CHUTES, TEMPEST_LAYERS, drawTempestLive } from '../tempest-scene.ts'
import { STRIKE_EVERY_F, strikeAt } from '../tempest-weather.ts'
import { kitGrid } from '../world.ts'
import { animation } from './catalogue.ts'
import { RING_SIZE } from './fx.ts'
import { CLEAR } from './mask.ts'
import { TEMPEST_PAINT, TEMPEST_TERRAIN, paletteFor, skyFor, type InkName } from './palette.ts'
import { isTempest, isTempestDecorIndex } from './tempest.ts'

/** The kit's halls and its roofs. */
const ROOMS = ['test-4-1', 'test-tempest-roof'] as const

function kitOf(id: string): TempestKit {
  const kit = artKitFor(id)
  if (!isTempest(kit)) throw new Error(`${id} is not drawn as Tempest Works`)
  return kit
}
/** Baking a room is the slow part, so each is baked once. */
const BAKED = new Map(
  ROOMS.map((id) => {
    const map = parseLevel(findTestRoom(id)!.rows)
    return [id, { map, ...kitGrid(map, kitOf(id), paletteFor(id)) }]
  }),
)

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}
function contrast(a: string, b: string): number {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (hi + 0.05) / (lo + 0.05)
}

/** A context that keeps every rectangle with its colour and strength, and accepts everything else. */
interface Dab { x: number; y: number; w: number; h: number; ink: string; alpha: number }
function recorder(): { readonly ctx: CanvasRenderingContext2D; readonly rects: Dab[]; readonly strokes: () => number } {
  const rects: Dab[] = []
  let strokes = 0
  const target: Record<string, unknown> = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => void rects.push({ x, y, w, h, ink: String(target.fillStyle), alpha: Number(target.globalAlpha) }),
    stroke: (): void => void strokes++,
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
  }
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, rects, strokes: () => strokes }
}

describe.each(ROOMS)('%s', (id) => {
  const kit = kitOf(id)
  const { map, grid, colours } = BAKED.get(id)!
  const at = (x: number, y: number): number => grid.data[y * grid.w + x]
  const solidAt = (x: number, y: number): boolean => isSolid(tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE)))

  it('fills every solid cell but for its outer corner pixels, and paints no decoration into one', () => {
    for (let row = 0; row < map.rows; row++) {
      for (let col = 0; col < map.cols; col++) {
        if (tileAt(map, col, row) !== '#') continue
        let bare = 0
        for (let y = 0; y < TILE; y++) {
          for (let x = 0; x < TILE; x++) {
            const v = at(col * TILE + x, row * TILE + y)
            // What shows through a corner is what lies behind it: the night, or the back wall.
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

  it('marks the top of every floor with the bright line', () => {
    let floor = 0
    for (let x = 0; x < grid.w; x++) {
      for (let y = TILE; y < grid.h; y += TILE) {
        if (!solidAt(x, y) || solidAt(x, y - 1) || at(x, y) === 0 || isTempestDecorIndex(at(x, y))) continue
        floor++
        expect(colours[at(x, y)], `floor at ${x},${y}`).toBe(TEMPEST_TERRAIN.lip)
      }
    }
    expect(floor).toBeGreaterThan(1000)
  })

  it('puts hazard stripes under both ends of a floor, and nowhere else', () => {
    const open = (c: number, r: number): boolean => c >= 0 && c < map.cols && r >= 0 && !isSolid(tileAt(map, c, r))
    for (let row = 1; row < map.rows; row++) {
      for (let col = 0; col < map.cols; col++) {
        if (tileAt(map, col, row) !== '#') continue
        let striped = false
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (colours[at(col * TILE + x, row * TILE + y)] === TEMPEST_TERRAIN.hazard) striped = true
        expect(striped, `cell ${col},${row}`).toBe(open(col, row - 1) && (open(col - 1, row) || open(col + 1, row)))
      }
    }
  })

  it('sets lit windows, wheels and signals wholly into solid wall', () => {
    const boxes = [
      ...(kit.panes ?? []).map((p) => [p.col, p.row, p.col + p.tiles, p.row + p.height]),
      ...(kit.wheels ?? []).map((w) => [w.col - w.reach / TILE, w.row - w.reach / TILE, w.col + w.reach / TILE, w.row + w.reach / TILE]),
      ...(kit.signals ?? []).map((s) => [s.col, s.row, s.col + SIGNAL_W / TILE, s.row + SIGNAL_H / TILE]),
    ]
    expect(boxes.length).toBeGreaterThan(8)
    for (const [x0, y0, x1, y1] of boxes) {
      for (let row = Math.floor(y0); row < Math.min(y1, map.rows); row++) for (let col = Math.floor(x0); col < x1; col++) expect(isSolid(tileAt(map, col, row)), `${x0},${y0} at ${col},${row}`).toBe(true)
    }
  })

  it('stands what stands on solid ground in open air, and hangs a pendant in the open', () => {
    const standing = (d: TempestDecor): d is Extract<TempestDecor, { floorRow: number }> => 'floorRow' in d
    for (const d of kit.decor ?? []) {
      if (standing(d)) {
        expect(isSolid(tileAt(map, Math.floor(d.col), d.floorRow)), `${d.kind} at ${d.col}`).toBe(true)
        expect(isSolid(tileAt(map, Math.floor(d.col), d.floorRow - 1)), `${d.kind} at ${d.col} is buried`).toBe(false)
      } else if (d.kind === 'pendant') expect(solidAt(d.col * TILE, d.row * TILE + d.drop + 9), `pendant at ${d.col}`).toBe(false)
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// Readability, measured
// ---------------------------------------------------------------------------------------------------

/** The limit of `echo-visibility.test.ts`. */
const LIMIT = 3
const INKS = paletteFor('test-4-1')

/** The back wall's colours as they are really baked into the halls, the darkest first. */
const WALL = (() => {
  const { map, grid, colours } = BAKED.get('test-4-1')!
  const seen = new Map<string, number>()
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const v = grid.data[y * grid.w + x]
      if (v !== 0 && !isSolid(tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE)))) seen.set(colours[v], (seen.get(colours[v]) ?? 0) + 1)
    }
  }
  return [...seen].filter(([, n]) => n > 2000).map(([hex]) => hex).sort((a, b) => luminance(a) - luminance(b))
})()
const P = TEMPEST_PAINT
const SKY = Object.values(skyFor('test-4-1'))
/** What a window or the open night can show, the brightest being foam, a lit window, the moon, and the moon in the last shaft's own light. */
const BRIGHT = { foam: P.waterLit, lamp: P.lampLit, cloud: P.cloudLit, moon: P.ray, 'moon in the shaft': '#FFFFFF' }
const NIGHT = [...SKY, ...Object.values(P)]

/** The colours that carry a thing: its lines, and the colours that fill at least a tenth of it. */
function carriers(name: string, extra: readonly string[] = []): string[] {
  const anim = animation(name)
  const count = new Map<InkName, number>()
  let all = 0
  for (const row of anim.frames[0]) {
    for (const ch of row) {
      if (ch === CLEAR) continue
      const ink = anim.keys[ch] as InkName
      count.set(ink, (count.get(ink) ?? 0) + 1)
      all++
    }
  }
  return [...[...count].filter(([, n]) => n >= all / 10).map(([ink]) => INKS[ink]), ...extra]
}
const RIM = new TempestArt(kitOf('test-4-1'), INKS).enemyLight({ x: 0, y: 0, w: 16, h: 16 }).rim
const THINGS: Readonly<Record<string, readonly string[]>> = {
  ghost: [INKS.echo, INKS.echoEdge],
  'wind arrow': [AIR_INK, TEMPEST_TERRAIN.hole],
  'turning arrow': [TURN_INK, TEMPEST_TERRAIN.hole],
  coin: [INKS.brass, INKS.outline],
  'Steam-Turtle': carriers('turtle-walk', [RIM]),
  'Gust-Wing': carriers('gust-wing-fly', [RIM]),
  Pip: carriers('pip-small-idle'),
}
/** How well a thing stands off a colour: by the best of what carries it. */
const reads = (thing: string, behind: string): number => Math.max(...THINGS[thing].map((hex) => contrast(hex, behind)))

describe('what must stand out does, inside and out', () => {
  it.each(Object.keys(THINGS))('%s: against the darkest wall, the brightest window and the moon', (thing) => {
    expect(WALL.length).toBeGreaterThan(4)
    expect(reads(thing, WALL[0]), 'darkest wall').toBeGreaterThanOrEqual(LIMIT)
    for (const [name, hex] of Object.entries(BRIGHT)) expect(reads(thing, hex), name).toBeGreaterThanOrEqual(LIMIT)
  })

  it.each(Object.keys(THINGS))('%s: against every other colour of the wall and of the night', (thing) => {
    for (const hex of [...WALL, ...NIGHT]) expect(reads(thing, hex), hex).toBeGreaterThanOrEqual(LIMIT)
  })

  it('timer ring: lit and spent both stand off the dark plate it always lies on, and off each other', () => {
    const { echoRim: lit, echoDeep: spent } = INKS
    for (const hex of [lit, spent]) expect(contrast(hex, TEMPEST_TERRAIN.hole), hex).toBeGreaterThanOrEqual(LIMIT)
    expect(contrast(lit, spent)).toBeGreaterThanOrEqual(2)
    // The plate is larger than the ring on every side.
    const { ctx, rects } = recorder()
    new TempestArt(kitOf('test-4-1'), INKS).drawRingPlate(ctx, 50, 50, (RING_SIZE - 1) / 2 + 1)
    expect(new Set(rects.map((r) => r.ink))).toEqual(new Set([TEMPEST_TERRAIN.hole]))
    expect([Math.min(...rects.map((r) => r.x)), Math.min(...rects.map((r) => r.y)), Math.max(...rects.map((r) => r.w)), rects.length]).toEqual([43, 43, RING_SIZE + 2, RING_SIZE + 2])
  })

  it('would fail for a thing in one middle tone, so the measure can say no', () => {
    expect(Math.min(...NIGHT.map((hex) => contrast(P.stack, hex)))).toBeLessThan(LIMIT)
  })

  it('has floors that stand off the wall and off the night: the tiles lighter, their top line far lighter', () => {
    for (const hex of WALL.slice(0, 4)) expect(contrast(TEMPEST_TERRAIN.body, hex), hex).toBeGreaterThanOrEqual(2)
    for (const hex of [...WALL.slice(0, 4), ...SKY]) expect(contrast(TEMPEST_TERRAIN.lip, hex), hex).toBeGreaterThanOrEqual(4)
  })

  it('shares no colour between scenery, solids and sprites', () => {
    const solids = new Set<string>([...Object.values(INKS), ...Object.values(TEMPEST_TERRAIN)])
    for (const [name, hex] of Object.entries(P)) expect(solids.has(hex), name).toBe(false)
  })
})

describe('the wind arrow says its direction at a glance', () => {
  const width = (back: number): number => {
    const pieces = ARROW.filter(([from, to]) => back >= from && back < to)
    return pieces.length === 0 ? 0 : Math.max(...pieces.map(([, , , hi]) => hi)) - Math.min(...pieces.map(([, , lo]) => lo))
  }
  const strength = (back: number): number => Math.max(0, ...ARROW.filter(([from, to]) => back >= from && back < to).map(([, , , , a]) => a))

  it('has a head four times as wide as its shaft, in front, and a tail that fades behind it', () => {
    expect(width(0)).toBe(2)
    expect(Math.max(width(3), width(4))).toBe(8)
    for (let back = 6; back < 25; back++) expect(width(back), `${back} px behind the tip`).toBeLessThanOrEqual(2)
    expect([strength(0), strength(8)]).toEqual([1, 1])
    expect(strength(14)).toBeLessThan(0.7)
    expect(strength(24)).toBeLessThan(strength(14))
  })

  /** The pale marks of a row of air cells, as painted. */
  function marks(ch: string, frame: number, ink = AIR_INK): { dabs: Dab[]; inks: Set<string> } {
    const dabs: Dab[] = []
    const inks = new Set<string>()
    for (let i = 0; i < 6; i++) {
      const cell = { x: ch === UPDRAFT ? 160 : 160 + i * TILE, floor: ch === UPDRAFT ? 160 + i * TILE : 160, wave: 0 }
      const { ctx, rects } = recorder()
      expect(drawTempestForce(ctx, ch, cell, frame)).toBe(true)
      for (const r of rects) {
        expect(r.x >= cell.x && r.x + r.w <= cell.x + TILE && r.y >= cell.floor - TILE && r.y + r.h <= cell.floor, `out of its cell on ${frame}`).toBe(true)
        inks.add(r.ink)
        if (r.ink === ink) dabs.push(r)
      }
    }
    return { dabs, inks }
  }
  /** The way the barbs point: they are the only marks that lie off the shaft, and lie behind the tip. */
  function points(ch: string, frame: number, ink = AIR_INK): number {
    const { dabs } = marks(ch, frame, ink)
    const upright = ch === UPDRAFT
    const along = (d: Dab): number => (upright ? d.y + d.h / 2 : d.x + d.w / 2)
    const wide = dabs.filter((d) => (upright ? d.w : d.h) === 6).map(along)
    const narrow = dabs.filter((d) => (upright ? d.w : d.h) === 4).map(along)
    // The narrower part of a head lies towards its tip.
    let sum = 0
    for (const w of wide) for (const n of narrow) if (Math.abs(n - w) < 3) sum += Math.sign(n - w)
    return Math.sign(sum)
  }

  it('points up in an updraft, and the way the fan blows, both ways', () => {
    expect(points(UPDRAFT, 12)).toBe(-1)
    for (const frame of [10, 60, 85]) expect(points(FAN_RIGHT, frame), `frame ${frame}`).toBe(1)
    for (const frame of [130, 180, 205]) expect(points(FAN_RIGHT, frame), `frame ${frame}`).toBe(-1)
  })

  it('has turned round and gone orange before the fan blows again, and only then', () => {
    for (const [half, next] of [[0, -1], [FAN_BLOW_F + FAN_STILL_F, 1]] as const) {
      expect(marks(FAN_RIGHT, half + 40).inks.has(TURN_INK)).toBe(false)
      expect(marks(FAN_RIGHT, half + FAN_BLOW_F + 2).inks.has(TURN_INK)).toBe(false)
      expect(points(FAN_RIGHT, half + FAN_BLOW_F + FAN_STILL_F - 5, TURN_INK)).toBe(next)
    }
  })

  it('leaves the forces it has no drawing for to the common one', () => {
    for (const ch of ['>', '<', '~', '#', 'c']) expect(drawTempestForce(recorder().ctx, ch, { x: 0, floor: TILE, wave: 0 }, 10)).toBe(false)
  })
})

describe('the fan’s signal and wheel', () => {
  it('say what the simulation’s fan does, and what it does next', () => {
    const half = FAN_BLOW_F + FAN_STILL_F
    for (let f = 0; f < 2 * FAN_PERIOD_F; f++) {
      const { now, next, due } = fanSays(f)
      expect(now).toBe(fanDirection(f, 1))
      expect(next).toBe(fanDirection(f - (f % half) + half, 1))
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
  it('strikes seldom and briefly', () => {
    let seen = 0
    const frames = STRIKE_EVERY_F * 5
    for (let f = 0; f < frames; f++) if (strikeAt(f) !== null) seen++
    expect(seen).toBeGreaterThan(0)
    expect(seen / frames).toBeLessThan(0.08)
  })

  it('has neither rain nor lightning on frame 0, which is all that reduced motion shows', () => {
    expect(strikeAt(0)).toBeNull()
    const strokes = (frame: number): number => {
      const r = recorder()
      drawTempestLive(r.ctx, 'masts', frame)
      return r.strokes()
    }
    expect(strokes(0)).toBe(0)
    expect(strokes(1)).toBe(1)
    expect(strokes(Array.from({ length: 900 }, (_, f) => f).find((f) => strikeAt(f) !== null)!)).toBeGreaterThan(1)
  })

  /** Every rectangle and strength the moving parts of a room paint on `frame`. */
  function painted(id: (typeof ROOMS)[number], frame: number, still: boolean): string {
    ;(globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => recorder().ctx }) }
    const { map } = BAKED.get(id)!
    const { ctx, rects } = recorder()
    const alphas: number[] = []
    const watched = new Proxy(ctx, { set: (o, k, v) => { if (k === 'globalAlpha') alphas.push(v as number); return Reflect.set(o, k, v) }, get: (o, k) => Reflect.get(o, k) as unknown })
    new TempestArt(kitOf(id), paletteFor(id)).draw(watched, map, map.cols * TILE, 0, frame, still)
    return JSON.stringify([rects, alphas])
  }

  it.each(ROOMS)('%s: with reduced motion nothing pulses, drips or flashes while the fan’s state stays the same', (id) => {
    // In one step of the countdown: the lamps, drops and beams would all have moved on.
    for (const [a, b] of [[2, 12], [22, 32], [FAN_BLOW_F + 11, FAN_BLOW_F + 27]] as const) {
      expect(painted(id, a, true)).toBe(painted(id, b, true))
      expect(painted(id, a, false)).not.toBe(painted(id, b, false))
    }
    // The signal itself still tells: blowing, half way, and standing still differ.
    expect(new Set([2, 50, FAN_BLOW_F + 11].map((f) => painted(id, f, true))).size).toBe(3)
  })

  it('lets the Echo on the board wait, rise and stay up', () => {
    expect([riseAt(0), riseAt(30), riseAt(150)]).toEqual([0, 0, 1])
    expect(riseAt(80)).toBeGreaterThan(riseAt(50))
  })
})

describe('the painted night', () => {
  it('keeps to the haze line, moves faster as it nears, and stands the near roofs in front', () => {
    for (let i = 1; i < TEMPEST_LAYERS.length; i++) expect(TEMPEST_LAYERS[i].factor).toBeGreaterThan(TEMPEST_LAYERS[i - 1].factor)
    for (const layer of TEMPEST_LAYERS) expect(layer.fadeTo).toBeLessThanOrEqual(HAZE_TOP)
    expect(TEMPEST_LAYERS.at(-1)?.name).toBe(ROOF_LAYER)
    for (const chute of TEMPEST_CHUTES) expect(chute.bottom).toBeLessThan(HAZE_TOP)
  })
})

describe('the roof room', () => {
  it('can be walked and jumped from start to flag, without the Echo and without a loss', () => {
    const map = parseLevel(ROOF_ROWS)
    // Before a gap or a post he jumps; when the turtle or the wing comes close he waits for a better frame to start.
    const run = (start: number): boolean => {
      const sim = createSim(map, undefined, {})
      for (let f = 0; f < start; f++) stepSim(sim, { ...NO_INPUT, echoPressed: false })
      let held = 0
      for (let f = 0; f < 1500 && !sim.goalReached && sim.deaths === 0; f++) {
        const { player: p } = sim
        const row = Math.floor((p.y + p.h) / TILE)
        const ahead = Math.floor((p.x + 20) / TILE)
        const need = !isSolid(tileAt(map, ahead, row)) || isSolid(tileAt(map, ahead, row - 1)) || sim.enemies.enemies.some((e) => e.x > p.x && e.x - p.x < 34 && Math.abs(e.y + e.h - p.y - p.h) < 8)
        const jumpPressed = p.grounded && need
        if (jumpPressed) held = 26
        stepSim(sim, { ...NO_INPUT, echoPressed: false, right: true, sprint: true, jumpPressed, jump: held-- > 0 })
      }
      return sim.goalReached && sim.deaths === 0
    }
    expect(Array.from({ length: 12 }, (_, i) => run(i * 15)).some(Boolean)).toBe(true)
  })
})
