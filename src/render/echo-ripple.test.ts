// The ripple of an Echo floating in Tempest Works' water, read off the fill calls the painter makes:
// two light rings round its board, wider than the board, and none under an Echo hanging above the
// surface.
import { beforeAll, describe, expect, it } from 'vitest'
import type { Echo } from '../echo/echo.ts'
import { createSim } from '../game/sim.ts'
import type { ArtKit } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { paletteFor, TEMPEST_PAINT } from './art/palette.ts'
import { Juice } from './juice.ts'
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
const LINE = 4 * TILE
const ECHO_X = 90
const ECHO_W = 32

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

let painter: WorldPainter
beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
  }
  const palette = paletteFor('test-tempest')
  painter = new WorldPainter(palette, { name: 'tempest-works' } as ArtKit, bakeSprites(palette))
})

/** The light-water pixels outside the board's own width (|x - centre| > 16), at an Echo's height. */
function ringPixels(echoY: number, frames = 20): Rect[] {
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
  painter.draw(context(), 256, 0, 0, state)
  const cx = ECHO_X + ECHO_W / 2
  return rects.filter(
    (r) =>
      (r.style === TEMPEST_PAINT.foam || r.style === TEMPEST_PAINT.waterLit) &&
      r.w === 1 &&
      r.h === 1 &&
      Math.abs(r.x - cx) > ECHO_W / 2 &&
      Math.abs(r.x - cx) <= 44,
  )
}

describe('the floating Echo’s ripple', () => {
  it('draws light rings on both sides of a floating Echo, wider than its 32 px board', () => {
    const float = ringPixels(LINE - 4)
    const cx = ECHO_X + ECHO_W / 2
    expect(float.some((r) => r.x < ECHO_X), 'left of the board').toBe(true)
    expect(float.some((r) => r.x >= ECHO_X + ECHO_W), 'right of the board').toBe(true)
    const widest = Math.max(...float.map((r) => Math.abs(r.x - cx)))
    expect(widest, 'the rings reach wider than the board').toBeGreaterThanOrEqual(22)
  })

  it('spreads the rings slowly: the rings move outward as the frames go on', () => {
    const cx = ECHO_X + ECHO_W / 2
    const widestAt = (frames: number): number => Math.max(...ringPixels(LINE - 4, frames).map((r) => Math.abs(r.x - cx)))
    // Over a ring's life the widest light pixel moves out; no frame is static.
    const early = widestAt(0)
    const later = widestAt(18)
    expect(later).toBeGreaterThan(early)
  })

  it('draws no ring under an Echo hanging above the surface', () => {
    expect(ringPixels(LINE - 16)).toEqual([])
  })
})
