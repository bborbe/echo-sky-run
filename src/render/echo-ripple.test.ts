// The ripple of an Echo floating in water: the standalone drawRipple (two light rings wider than the
// 32 px board, spreading slowly, clipped to open water, straddling the surface) and the painter's
// call to it from drawEcho — read off the fill calls the canvas hands out. Deleting the drawRipple
// call in drawEcho leaves every painter test here with no ring pixels, so they go red.
import { beforeAll, describe, expect, it } from 'vitest'
import type { Echo } from '../echo/echo.ts'
import { createSim } from '../game/sim.ts'
import type { ArtKit } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { INK, paletteFor, TEMPEST_PAINT } from './art/palette.ts'
import { Juice } from './juice.ts'
import { drawRipple, SKIN, type RippleInks } from './tempest-afloat.ts'
import { bakeSprites, WorldPainter, type WorldState } from './world.ts'

/** A stream and a pool, level with their banks (rows 4-5 are water: the surface line is y = 64). */
const LEVEL = parseLevel([
  'S..............F',
  '................',
  '................',
  '................',
  '####}}}}~~~~####',
  '####}}}}~~~~####',
  '################',
])
/** A narrow pool (cols 5-8 are water) with solid banks right where the rings would reach. */
const NARROW = parseLevel([
  'S..............F',
  '................',
  '................',
  '................',
  '#####}}~~#######',
  '#####}}~~#######',
  '################',
])
const LINE = 4 * TILE
const ECHO_X = 90
const ECHO_W = 32
const CX = ECHO_X + ECHO_W / 2

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: string }
const rects: Rect[] = []

function context(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      rects.push({ x, y, w, h, style: String(target.fillStyle) })
    },
    createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  }
  return new Proxy(target, { get: (o, key) => (key in o ? o[key as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
}

const RIPPLE: RippleInks = { foam: INK.echo, light: INK.echoRim }

/** The pixels drawRipple lays down for one clock value. */
function rippleRects(map: TileMap, clock: number, ink: RippleInks = RIPPLE, cx = CX): Rect[] {
  rects.length = 0
  drawRipple(context(), map, LINE, cx, clock, ink)
  return rects.slice()
}

const widest = (rs: readonly Rect[], cx = CX): number => Math.max(0, ...rs.map((r) => Math.abs(r.x - cx)))

describe('drawRipple: the two rings of a floating Echo', () => {
  it('draws two light rings, both inks, wider than the 32 px board on both sides', () => {
    const rs = rippleRects(LEVEL, 40)
    expect(rs.some((r) => r.style === RIPPLE.foam), 'the inner ring ink').toBe(true)
    expect(rs.some((r) => r.style === RIPPLE.light), 'the outer ring ink').toBe(true)
    expect(rs.some((r) => r.x < ECHO_X), 'left of the board').toBe(true)
    expect(rs.some((r) => r.x >= ECHO_X + ECHO_W), 'right of the board').toBe(true)
    expect(widest(rs), 'wider than the board half-width of 16').toBeGreaterThanOrEqual(22)
    expect(widest(rs), 'and never past the outer ring radius').toBeLessThanOrEqual(32)
  })

  it('spreads the rings slowly: they move out as the clock goes on', () => {
    expect(widest(rippleRects(LEVEL, 18))).toBeGreaterThan(widest(rippleRects(LEVEL, 0)))
    // A ring reaches its full width over a whole 72-frame life: a few frames move it only a pixel or two.
    expect(widest(rippleRects(LEVEL, 12)) - widest(rippleRects(LEVEL, 0))).toBeLessThanOrEqual(4)
  })

  it('draws only over open water, clipped at the bank', () => {
    for (let clock = 0; clock < 72; clock++) {
      const rs = rippleRects(NARROW, clock, RIPPLE, 6 * TILE + 8)
      // Cols 5-8 are water; col 4 and col 9 are the solid banks the rings would otherwise reach.
      expect(rs.every((r) => r.x >= 5 * TILE && r.x < 9 * TILE), `clock ${clock} stays on the water`).toBe(true)
    }
    expect(rippleRects(NARROW, 40, RIPPLE, 6 * TILE + 8).length).toBeGreaterThan(0)
  })

  it('straddles the surface: pixels above the line and below it', () => {
    const rs = rippleRects(LEVEL, 40)
    expect(rs.some((r) => r.y < LINE), 'a pixel above the surface line').toBe(true)
    expect(rs.some((r) => r.y > LINE + SKIN), 'a pixel below it').toBe(true)
    expect(rs.every((r) => r.y >= LINE + SKIN - 5 && r.y <= LINE + SKIN + 5)).toBe(true)
  })

  it('uses exactly the inks it is given', () => {
    const ink: RippleInks = { foam: '#111111', light: '#222222' }
    const rs = rippleRects(LEVEL, 40, ink)
    expect(new Set(rs.map((r) => r.style))).toEqual(new Set(['#111111', '#222222']))
  })
})

let tempestPainter: WorldPainter
let plainPainter: WorldPainter
beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
  }
  const palette = paletteFor('test-tempest')
  tempestPainter = new WorldPainter(palette, { name: 'tempest-works' } as ArtKit, bakeSprites(palette))
  plainPainter = new WorldPainter(INK)
})

/** The fill pixels the painter draws round an Echo (at |x - centre| beyond the board's 16 px half). */
function painterRects(echoY: number, frames = 20, tempest = true): Rect[] {
  const sim = createSim(LEVEL, undefined, {})
  Object.assign(sim.player, { x: 20, y: 40, grounded: true })
  const echoes = [{ x: ECHO_X, y: echoY, prevX: ECHO_X, prevY: echoY, w: ECHO_W, h: 4, life: 200 } as Echo]
  const state = {
    map: LEVEL,
    player: sim.player,
    prevX: 20,
    prevY: 40,
    echoes,
    enemies: [],
    mushrooms: [],
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames,
    usedBlocks: sim.usedBlocks,
    tick: 0,
    alpha: 1,
    power: 'small',
    invuln: 0,
    checkpointClaimed: false,
    respawnX: 0,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    juice: new Juice(),
  } as unknown as WorldState
  rects.length = 0
  ;(tempest ? tempestPainter : plainPainter).draw(context(), 256, 0, 0, state)
  return rects.filter(
    (r) =>
      r.w === 1 &&
      r.h === 1 &&
      Math.abs(r.x - CX) > ECHO_W / 2 &&
      Math.abs(r.x - CX) <= 34 &&
      r.y >= LINE - 6 &&
      r.y <= LINE + 8,
  )
}

describe('the floating Echo’s ripple, as the painter draws it', () => {
  it('draws light rings round a floating Echo in Tempest Works’ own water colours', () => {
    const float = painterRects(LINE - 4).filter((r) => r.style === TEMPEST_PAINT.foam || r.style === TEMPEST_PAINT.waterLit)
    expect(float.some((r) => r.x < ECHO_X), 'left of the board').toBe(true)
    expect(float.some((r) => r.x >= ECHO_X + ECHO_W), 'right of the board').toBe(true)
    expect(widest(float), 'the rings reach wider than the board').toBeGreaterThanOrEqual(22)
    expect(float.some((r) => r.y < LINE), 'a ring pixel above the surface').toBe(true)
  })

  it('draws no ring under an Echo hanging above the surface — even with its bottom 1 px above the line', () => {
    const hanging = painterRects(LINE - 5).filter((r) => r.style === TEMPEST_PAINT.foam || r.style === TEMPEST_PAINT.waterLit)
    expect(hanging).toEqual([])
  })

  it('draws the rings in the Echo cyan in every other world (Crown of Hours’ water, the still water of 4-S)', () => {
    const float = painterRects(LINE - 4, 20, false).filter((r) => r.style === INK.echo || r.style === INK.echoRim)
    expect(float.some((r) => r.x < ECHO_X), 'left of the board').toBe(true)
    expect(float.some((r) => r.x >= ECHO_X + ECHO_W), 'right of the board').toBe(true)
    expect(widest(float), 'the rings reach wider than the board').toBeGreaterThanOrEqual(22)
    expect(painterRects(LINE - 5, 20, false).filter((r) => r.style === INK.echo || r.style === INK.echoRim)).toEqual([])
  })
})
