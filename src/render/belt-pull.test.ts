// The sign of a belt's pull: that it is there exactly where the simulation pulls, that it says which way, and that it
// looks like nothing one could stand on.

import { beforeAll, describe, expect, it } from 'vitest'
import type { Echo } from '../echo/echo.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { LEVEL_META } from '../levels/test/test-tempest.level.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { paintBeltPull } from './belt-pull.ts'
import { Juice } from './juice.ts'
import { TEMPEST_PULL } from './tempest-machines.ts'
import { WorldPainter, type WorldState } from './world.ts'

const W = 160
const RIGHT = parseLevel(['S........F', '..........', '..........', '..........', '>>>>>>>>>>'])
const LEFT = parseLevel(['S........F', '..........', '..........', '..........', '<<<<<<<<<<'])
const BELT_Y = 64
const ECHO: Echo = { x: 40, y: 12, prevX: 40, prevY: 12, w: 32, h: 4, life: 200 }
const PULLED: Echo = { ...ECHO, pullY: BELT_Y, pullFrom: 40, pullTo: 72 }

/** The pixels of the sign, as `y * W + x`. */
function sign(echo: Echo, frames: number, { map = RIGHT, still = false, alpha = 1 } = {}): Set<number> {
  const lit = new Set<number>()
  const ctx = {
    fillStyle: '',
    fillRect: (x: number, y: number, w: number, h: number): void => {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) lit.add(j * W + i)
    },
  }
  paintBeltPull(ctx as unknown as CanvasRenderingContext2D, echo, { map, frames, alpha, juice: { reducedMotion: still } } as unknown as WorldState, '#FFFFFF')
  return lit
}
const xs = (lit: Set<number>): number[] => [...lit].map((p) => p % W)
const ys = (lit: Set<number>): number[] => [...lit].map((p) => Math.floor(p / W))

/** The most often one pixel lights up within a second, over the pictures of some frames. */
function flashes(pictures: readonly Set<number>[]): number {
  let most = 0
  const rises = new Map<number, number[]>()
  for (let f = 1; f < pictures.length; f++) {
    for (const p of pictures[f]) {
      if (pictures[f - 1].has(p)) continue
      const last = [...(rises.get(p) ?? []).filter((r) => r > f - 60), f]
      rises.set(p, last)
      most = Math.max(most, last.length)
    }
  }
  return most
}

describe('the sign of the pull', () => {
  it('goes from the Echo to the belt over the free stretch alone, and is not there without a pull', () => {
    expect(sign(ECHO, 5).size).toBe(0)
    for (let f = 0; f < 48; f++) {
      const lit = sign(PULLED, f)
      expect(Math.min(...ys(lit))).toBeGreaterThanOrEqual(16)
      expect(Math.min(...ys(lit))).toBeLessThan(28)
      expect(Math.max(...ys(lit))).toBe(BELT_Y - 1)
      expect([Math.min(...xs(lit)) >= 40, Math.max(...xs(lit)) < 72]).toEqual([true, true])
    }
  })

  it('says by its shape which way the belt runs, in a still picture too', () => {
    const middle = (lit: Set<number>, from: number, to: number): number => {
      const part = [...lit].filter((p) => Math.floor(p / W) >= from && Math.floor(p / W) < to).map((p) => p % W)
      return part.reduce((a, b) => a + b, 0) / part.length
    }
    for (const still of [false, true]) {
      for (const [map, way] of [[RIGHT, 1], [LEFT, -1]] as const) {
        const lit = sign(PULLED, 7, { map, still })
        expect((middle(lit, 52, 64) - middle(lit, 16, 28)) * way).toBeGreaterThan(4)
      }
    }
  })

  it('is nothing to stand on: thin, open, and mostly air', () => {
    for (let f = 0; f < 24; f++) {
      const lit = sign(PULLED, f)
      expect(lit.size / (32 * 48)).toBeLessThan(0.1)
      for (let y = 16; y < BELT_Y - 1; y++) {
        const row = [...lit].filter((p) => Math.floor(p / W) === y).map((p) => p % W).sort((a, b) => a - b)
        // Never more than one pixel side by side, and three in all: no line, no edge.
        expect(row.length).toBeLessThanOrEqual(3)
        for (let i = 1; i < row.length; i++) expect(row[i] - row[i - 1]).toBeGreaterThan(3)
      }
    }
  })

  it('never reaches over a post that cuts the line, also between two steps of a fast Echo', () => {
    const fast: Echo = { ...PULLED, x: 48, prevX: 30, pullFrom: 48, pullTo: 64 }
    for (const alpha of [0, 0.25, 0.5, 0.75, 1]) {
      for (let f = 0; f < 24; f++) for (const x of xs(sign(fast, f, { alpha }))) expect(x >= 48 && x < 64, `${x} on ${f} at ${alpha}`).toBe(true)
    }
  })

  it('runs down to the belt, and stands still with reduced motion', () => {
    expect(sign(PULLED, 2)).not.toEqual(sign(PULLED, 8))
    expect(sign(PULLED, 2, { still: true })).toEqual(sign(PULLED, 45, { still: true }))
  })

  it.each([false, true])('lights no pixel up more than three times a second: while the belt carries it, while a wall holds it, and as it stops (reduced motion: %s)', (still) => {
    for (const map of [RIGHT, LEFT]) {
      const way = map === RIGHT ? 1 : -1
      for (let stop = 0; stop <= 60; stop += 6) {
        const pictures = Array.from({ length: 180 }, (_, f) => {
          const x = 64 + way * Math.min(f, stop)
          return sign({ ...PULLED, x, prevX: x, pullFrom: x, pullTo: x + 32 }, f, { map, still })
        })
        expect(flashes(pictures), `held after ${stop}`).toBeLessThanOrEqual(3)
      }
    }
  })
})

describe('in the whole picture', () => {
  type Fill = readonly [x: number, y: number, w: number, h: number, ink: string]
  function context(fills: Fill[]): CanvasRenderingContext2D {
    const target: Record<string, unknown> = {
      fillStyle: '',
      createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
      createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
      createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      fillRect: (x: number, y: number, w: number, h: number): void => void fills.push([x, y, w, h, String(target.fillStyle)]),
    }
    return new Proxy(target, { get: (o, key) => (key in o ? o[key as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
  }
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => context([]) }) }
  })
  const whole = (sim: SimState, painter: WorldPainter): Fill[] => {
    const fills: Fill[] = []
    painter.draw(context(fills), 256, 0, 0, {
      map: sim.map, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: sim.field.echoes, enemies: [], mushrooms: [],
      switches: sim.switches, nimbus: sim.nimbus, props: sim.props, frames: sim.frames, usedBlocks: sim.usedBlocks, tick: sim.frames, alpha: 1,
      power: sim.power, invuln: 0, checkpointClaimed: false, respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
    })
    return fills
  }

  it.each([['a plain level', undefined, INK.copper], ['a Tempest Works level', LEVEL_META.artKit, TEMPEST_PULL]] as const)('of %s it hangs under an Echo a real step pulls, and is gone when the belt is', (_, kit, ink) => {
    for (const belt of [true, false]) {
      const sim = createSim(parseLevel(['................', '................', 'S..............F', belt ? '>>>>>>>>>>>>>>>>' : '################']))
      sim.field.echoes.push({ x: 80, y: 4, prevX: 80, prevY: 4, w: 32, h: 4, life: 200 })
      stepSim(sim, { ...NO_INPUT, echoPressed: false })
      const threads = whole(sim, new WorldPainter(INK, kit)).filter(([x, y, w, h, c]) => c === ink && w === 1 && h === 1 && x >= 80 && x < 114 && y >= 8 && y < 48)
      expect(threads.length > 20, belt ? 'with a belt' : 'without one').toBe(belt)
    }
  })
})
