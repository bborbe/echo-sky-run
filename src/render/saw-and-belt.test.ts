// The saw's picture is what the player times his step by, and a belt's arrowheads are how he reads which way
// it runs. Both are checked against the simulation, over their whole clocks.

import { beforeAll, describe, expect, it } from 'vitest'
import type { Echo } from '../echo/echo.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { SAW_CUT_F, SAW_PERIOD_F, findForceZones, sawCutting } from '../game/forces.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { Juice } from './juice.ts'
import { PROP_TILES, SAW_WARN_F, WorldPainter, drawBeltPull, sawLook, type WorldState } from './world.ts'

const TILE = 16
/** Two tall saws of three tiles, and a belt each way: seven tiles, and one alone. */
const MAP = parseLevel(['................', '....z.....z.....', '....z.....z.....', 'S...z.....z....F', '>>>>>>>.>.<<<<<<'])
const SAW_COL = 4
const SAW_TOP = 1

/** What one tile looks like: the ink on each of its pixels, row by row. */
function paint(col: number, row: number, frames: number, reducedMotion = false): string[] {
  const pixels = Array.from({ length: TILE * TILE }, () => '')
  const target: Record<string, unknown> = {
    fillStyle: '',
    fillRect: (x: number, y: number, w: number, h: number): void => {
      for (let py = y; py < y + h; py++) {
        for (let px = x; px < x + w; px++) {
          const [cx, cy] = [px - col * TILE, py - row * TILE]
          if (cx < 0 || cx >= TILE || cy < 0 || cy >= TILE) throw new Error(`${px},${py} lies outside its own tile`)
          pixels[cy * TILE + cx] = String(target.fillStyle)
        }
      }
    },
  }
  const state = { map: MAP, frames, juice: { reducedMotion } } as unknown as WorldState
  PROP_TILES.get(MAP.tiles[row][col])!(target as unknown as CanvasRenderingContext2D, { x: col * TILE, floor: (row + 1) * TILE, wave: 0 }, () => {
    throw new Error('no sprite is needed')
  }, state, INK)
  return pixels
}

/** How wide the drawing of a tile is, from its middle. */
const reach = (pixels: readonly string[]): number =>
  Math.max(...pixels.map((ink, i) => (ink === '' ? 0 : Math.abs((i % TILE) + 0.5 - TILE / 2))))

describe('the saw', () => {
  it('shows the whole blade exactly on the frames a real step cuts', () => {
    const sim = createSim(MAP, { ...NO_ASSISTS, invincible: true })
    const seen = new Set<string>()
    for (let f = 0; f < 3 * SAW_PERIOD_F; f++) {
      sim.player.x = SAW_COL * TILE + 2
      sim.player.y = SAW_TOP * TILE + 20
      sim.player.vy = 0
      stepSim(sim, { ...NO_INPUT, echoPressed: false })
      for (const reducedMotion of [false, true]) {
        for (let row = SAW_TOP; row < SAW_TOP + 3; row++) {
          const pixels = paint(SAW_COL, row, sim.frames, reducedMotion)
          // Out it fills its tile from edge to edge; in, only the slit and the tips are left.
          expect(reach(pixels) > 7, `frame ${sim.frames}, row ${row}`).toBe(sim.forceHit)
          if (!sim.forceHit) expect(reach(pixels)).toBeLessThan(5)
        }
      }
      seen.add(sawLook(sim.frames))
    }
    expect([...seen].sort()).toEqual(['in', 'out', 'warning'])
  })

  it('runs every blade of a map on the one clock its picture reads', () => {
    const saws = findForceZones(MAP).filter((zone) => zone.kind === 'saw-blade')
    expect(saws).toHaveLength(6)
    for (const zone of saws) {
      for (let f = 0; f < 2 * SAW_PERIOD_F; f++) expect(sawLook(f) === 'out').toBe(sawCutting(zone, f))
    }
  })

  it('announces the cut for its last twenty frames: the lamp turns orange and the tips show', () => {
    const lamp = (f: number): boolean => paint(SAW_COL, SAW_TOP, f).includes(INK.amber)
    const tips = (f: number): boolean => paint(SAW_COL, SAW_TOP + 1, f).includes(INK.steelPale)
    expect(SAW_WARN_F).toBe(20)
    for (let f = SAW_CUT_F; f < SAW_PERIOD_F; f++) {
      const warns = f >= SAW_PERIOD_F - SAW_WARN_F
      expect([lamp(f), tips(f)], `frame ${f}`).toEqual([warns, warns])
    }
  })

  it('has one lamp, at the top of a tall one', () => {
    for (const f of [0, 80]) expect([0, 1, 2].map((i) => paint(SAW_COL, SAW_TOP + i, f).includes(INK.amber))).toEqual([true, false, false])
  })

  it('turns while it cuts, and stands still with reduced motion', () => {
    expect(paint(SAW_COL, 2, 5)).not.toEqual(paint(SAW_COL, 2, 15))
    expect(paint(SAW_COL, 2, 5, true)).toEqual(paint(SAW_COL, 2, 15, true))
  })
})

describe('the belt', () => {
  const ROW = 4
  const RIGHT = [0, 1, 2, 3, 4, 5, 6]
  const LEFT = [10, 11, 12, 13, 14, 15]
  /** The belt's pixels over several tiles, as one picture. */
  const strip = (cols: readonly number[], frames: number, reducedMotion = false): string[] => {
    const tiles = cols.map((col) => paint(col, ROW, frames, reducedMotion))
    return Array.from({ length: TILE }, (_, y) => tiles.map((t) => t.slice(y * TILE, (y + 1) * TILE).map((ink) => (ink === INK.steelPale ? '#' : '.')).join('')).join(''))
  }

  it('moves its arrowheads a pixel a frame, the way it carries Pip', () => {
    for (let f = 0; f < 60; f++) {
      const [r0, r1] = [strip(RIGHT, f), strip(RIGHT, f + 1)]
      const [l0, l1] = [strip(LEFT, f), strip(LEFT, f + 1)]
      for (let y = 0; y < TILE; y++) {
        expect(r1[y].slice(1)).toBe(r0[y].slice(0, -1))
        expect(l1[y].slice(0, -1)).toBe(l0[y].slice(1))
      }
    }
  })

  it('tells both directions apart in a still picture, on a single tile and with reduced motion too', () => {
    const right = strip([3], 0, true)
    const left = strip([12], 0, true)
    const tip = (rows: readonly string[]): number => rows[TILE / 2].indexOf('#')
    const end = (rows: readonly string[]): number => rows[TILE / 2 - 4].indexOf('#')
    expect(tip(right)).toBeGreaterThan(end(right))
    expect(tip(left)).toBeLessThan(end(left))
    expect(right.map((row) => [...row].reverse().join(''))).toEqual(left)
    for (let f = 0; f < 60; f++) {
      expect(strip(RIGHT, f, true)).toEqual(strip(RIGHT, 0, true))
      // One tile alone, between two gaps, never goes blank.
      expect(strip([8], f).join('')).toContain('#')
    }
  })
})

describe("the belt's pull", () => {
  const ECHO: Echo = { x: 40, y: 20, prevX: 40, prevY: 20, w: 32, h: 4, life: 200 }
  const PULLED: Echo = { ...ECHO, pullY: 72, pullFrom: 40, pullTo: 64 }

  interface Rect {
    readonly x: number
    readonly y: number
    readonly w: number
    readonly h: number
  }

  /** Every rectangle of the band, the glow first. */
  function band(echo: Echo, frames: number, reducedMotion = false): Rect[] {
    const rects: Rect[] = []
    const target: Record<string, unknown> = {
      globalAlpha: 1,
      fillRect: (x: number, y: number, w: number, h: number): void => {
        rects.push({ x, y, w, h })
      },
    }
    drawBeltPull(target as unknown as CanvasRenderingContext2D, echo, { frames, alpha: 1, juice: { reducedMotion } } as unknown as WorldState, INK)
    expect(target.globalAlpha).toBe(1)
    return rects
  }

  it('is a band from the belt up to the Echo, over the free stretch, and nothing without a pull', () => {
    expect(band(ECHO, 7)).toEqual([])
    for (let f = 0; f < 60; f++) {
      const [glow, ...sparks] = band(PULLED, f)
      expect(glow).toEqual({ x: 40, y: 24, w: 24, h: 48 })
      expect(sparks.length).toBeGreaterThan(2)
      for (const { x, y, w, h } of sparks) expect(x >= 40 && x + w <= 64 && y >= 24 && y + h <= 72).toBe(true)
    }
  })

  describe('in the whole picture', () => {
    /** Every filled rectangle, with its ink. */
    type Fill = readonly [x: number, y: number, w: number, h: number, ink: string]

    function context(): { ctx: CanvasRenderingContext2D; fills: Fill[] } {
      const fills: Fill[] = []
      const target: Record<string, unknown> = {
        fillStyle: '',
        fillRect: (x: number, y: number, w: number, h: number): void => {
          fills.push([x, y, w, h, String(target.fillStyle)])
        },
      }
      const ctx = new Proxy(target, { get: (o, key) => (key in o ? o[key as string] : (): void => {}) })
      return { ctx: ctx as unknown as CanvasRenderingContext2D, fills }
    }

    beforeAll(() => {
      ;(globalThis as unknown as { document: unknown }).document = {
        createElement: () => ({ width: 0, height: 0, getContext: () => context().ctx }),
      }
    })

    it('is drawn under an Echo a real step pulls, and gone when the belt is', () => {
      const painter = new WorldPainter()
      for (const belt of [true, false]) {
        const sim = createSim(parseLevel(['................', '................', 'S..............F', belt ? '>>>>>>>>>>>>>>>>' : '################']))
        sim.field.echoes.push({ x: 80, y: 4, prevX: 80, prevY: 4, w: 32, h: 4, life: 200 })
        stepSim(sim, { ...NO_INPUT, echoPressed: false })
        const { ctx, fills } = context()
        painter.draw(ctx, 256, 0, 0, {
          map: sim.map, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: sim.field.echoes,
          enemies: [], mushrooms: [], switches: sim.switches, nimbus: sim.nimbus, props: sim.props, frames: sim.frames,
          usedBlocks: sim.usedBlocks, tick: sim.frames, alpha: 1, power: sim.power, invuln: 0, checkpointClaimed: false,
          respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
        })
        const bands = fills.filter(([x, y, , h, ink]) => ink === INK.amber && x >= 80 && y === 8 && h === 40)
        expect(bands).toHaveLength(belt ? 1 : 0)
      }
    })
  })

  it('sends its sparks upward and holds them still with reduced motion', () => {
    const next = band(PULLED, 1).slice(1)
    const sparks = band(PULLED, 0).slice(1)
    // Every spark is a pixel higher on the next frame, but for the ones that have arrived.
    const risen = sparks.filter((a) => next.some((b) => b.x === a.x && b.y === a.y - 1))
    const arrived = sparks.filter((a) => a.y === 24)
    expect(risen).toHaveLength(sparks.length - arrived.length)
    expect(band(PULLED, 0, true)).toEqual(band(PULLED, 33, true))
  })

  it('lights no spot up more than three times a second', () => {
    const lit = (f: number): boolean => band(PULLED, f).slice(1).some(({ x, y, w, h }) => x <= 42 && 42 < x + w && y <= 50 && 50 < y + h)
    let ons = 0
    for (let f = 1; f <= 600; f++) if (lit(f) && !lit(f - 1)) ons += 1
    expect(ons).toBeGreaterThan(0)
    expect(ons / 10).toBeLessThanOrEqual(3)
  })
})

describe('no flashing', () => {
  it.each([['saw', SAW_COL, SAW_TOP], ['saw below its top', SAW_COL, SAW_TOP + 1], ['belt', 3, 4]] as const)('no pixel of the %s changes to and fro more than three times a second', (_, col, row) => {
    const seconds = 6
    const flips = new Array<number>(TILE * TILE).fill(0)
    let before = paint(col, row, 0)
    for (let f = 1; f <= seconds * 60; f++) {
      const now = paint(col, row, f)
      now.forEach((ink, i) => {
        if (ink !== before[i]) flips[i] += 1
      })
      before = now
    }
    expect(Math.max(...flips) / 2 / seconds).toBeLessThanOrEqual(3)
  })
})
