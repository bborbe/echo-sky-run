// The cue after a warp back must stay at the well's real rim, whatever height the ghost was left
// at. It used to pass the ghost's height (`trip.toY`) as the well's rim, so a ghost left above the
// hole showed a climbing light in the air instead of only the light down in the well.

import { beforeEach, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { lightHeight } from '../game/glow-well.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { paletteFor } from './art/palette.ts'
import { prismWakeWell } from './art/prism.ts'
import { Juice } from './juice.ts'
import { WarpFx } from './warp-fx.ts'
import { WorldPainter, type WorldState } from './world.ts'

interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly ink: string
  readonly alpha: number
}

/** A 2d context that records every fillRect with its ink and alpha; everything else is a no-op. */
function makeContext(rects: Rect[]): CanvasRenderingContext2D {
  const gradient = { addColorStop: (): void => {} }
  const pixels = (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } =>
    ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
  const target: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    font: '',
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      rects.push({ x, y, w, h, ink: String(target.fillStyle), alpha: target.globalAlpha as number })
    },
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => null,
    createImageData: pixels,
    getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h),
  }
  return new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
}

class StubCanvas {
  width = 0
  height = 0
  getContext(): CanvasRenderingContext2D {
    return makeContext([])
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): StubCanvas => new StubCanvas(),
  }
})

/** Ghost heights to check: standing at the rim, high above the hole, and deep in the chamber. */
const GHOST_HEIGHTS = [7 * TILE - 14, 16, 290] as const
/** Cue ages: the old climb window, and the rim glow. Both are past the trip's own animation. */
const AGES = [24, 50] as const
/** The first frame the cue can draw its rim glow: the spill starts 30 frames after WAKE_START_F. */
const GLOW_AGE = 50

/** Every level and room that has a well whose light wakes. */
const WITH_LIGHT = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((entry) => (entry.wells ?? []).some((well) => well.light !== undefined))

/** One painter per look: 3-1 and its plain room are the same map, palette and kit. */
const PAINTERS = new Map<string, WorldPainter>()
function painterFor(entry: (typeof WITH_LIGHT)[number]): WorldPainter {
  const palette = paletteFor(entry.id)
  const key = `${entry.artKit?.name ?? 'none'}:${JSON.stringify(palette)}`
  let painter = PAINTERS.get(key)
  if (painter === undefined) {
    painter = new WorldPainter(palette, entry.artKit)
    PAINTERS.set(key, painter)
  }
  return painter
}

function stateOf(sim: SimState, fx: WarpFx): WorldState {
  return {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
    wells: sim.wells,
    warp: fx,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames: 0,
    usedBlocks: sim.usedBlocks,
    tick: 0,
    alpha: 1,
    power: sim.power,
    invuln: 0,
    checkpointClaimed: false,
    respawnX: 0,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    juice: new Juice(),
  }
}

/** One frame painted through the world painter with a warp trip at `ghostY` and `age`. */
function frameRects(painter: WorldPainter, sim: SimState, wellIndex: number, ghostY: number, age: number, camX: number): Rect[] {
  const fx = new WarpFx()
  fx.trip.age = age
  fx.trip.fromX = 0
  fx.trip.fromY = 0
  fx.trip.toX = 60 * TILE
  fx.trip.toY = ghostY
  fx.trip.life = 40
  fx.trip.well = wellIndex
  const rects: Rect[] = []
  painter.draw(makeContext(rects), 398, camX, 0, stateOf(sim, fx))
  return rects
}

/** The rects the wake cue adds to the frame, against the same frame with no cue. */
function cueRects(baseline: readonly Rect[], painter: WorldPainter, sim: SimState, wellIndex: number, ghostY: number, age: number, camX: number): Rect[] {
  const counts = new Map<string, number>()
  for (const r of baseline) {
    const key = JSON.stringify(r)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const added: Rect[] = []
  for (const r of frameRects(painter, sim, wellIndex, ghostY, age, camX)) {
    const key = JSON.stringify(r)
    const n = counts.get(key) ?? 0
    if (n > 0) counts.set(key, n - 1)
    else added.push(r)
  }
  return added
}

describe('the wake cue after a warp stays at the well’s real rim', () => {
  it('checks every level and room with a well that has light', () => {
    expect(WITH_LIGHT.map((entry) => entry.id).sort()).toEqual(['3-1', 'test-leave-a-light', 'test-warp-well'])
  })

  it.each(WITH_LIGHT.map((entry) => [entry.id, entry] as const))('%s: nothing of the light is painted above the real light except the rim glow', (id, entry) => {
    const sim = createSim(parseLevel(entry.rows), NO_ASSISTS, simRulesFor(id))
    const painter = painterFor(entry)
    const lit = sim.wells.map((well, i) => ({ well, i })).filter(({ well }) => well.spec.light !== undefined)
    expect(lit.length).toBeGreaterThan(0)
    for (const { well, i } of lit) {
      well.coin.collected = true
      well.sinceF = 100
      const camX = Math.max(0, Math.round(well.gate.x - 10 * TILE))
      const rimY = well.gate.y + well.gate.h
      const lightTop = well.spec.light!.floorRow * TILE - lightHeight(well)
      const wakes = prismWakeWell(entry.artKit, Math.round(well.gate.x / TILE))
      // At age 24 and past the trip's own animation the frame without a cue is the same at any ghost
      // height, so one baseline covers every case below.
      const baseline = frameRects(painter, sim, -1, GHOST_HEIGHTS[0], AGES[0], camX)
      if (!wakes) {
        // No cue is configured for this well: after a warp nothing of it is painted at all.
        expect(cueRects(baseline, painter, sim, i, GHOST_HEIGHTS[1], GLOW_AGE, camX), `${id} well ${i}`).toEqual([])
        continue
      }
      const cueAt = new Map<number, string>()
      for (const ghostY of GHOST_HEIGHTS) {
        for (const age of AGES) {
          const added = cueRects(baseline, painter, sim, i, ghostY, age, camX)
          // Nothing above the rim, and anything above the real light's surface is only the rim glow.
          for (const r of added) {
            expect(r.y, `${id} well ${i}: above the rim at ghost ${ghostY}, age ${age}`).toBeGreaterThanOrEqual(rimY - 4)
            if (r.y < lightTop) expect(r.y + r.h, `${id} well ${i}: not at the rim at ghost ${ghostY}, age ${age}`).toBeLessThanOrEqual(rimY + 1)
          }
          if (age >= GLOW_AGE) {
            // The glow itself: present, and the same whatever height the ghost was left at.
            expect(added.length, `${id} well ${i}: the rim glows at ghost ${ghostY}`).toBeGreaterThan(0)
            const text = JSON.stringify(added)
            const seen = cueAt.get(age)
            if (seen === undefined) cueAt.set(age, text)
            else expect(text, `${id} well ${i}: cue differs at ghost ${ghostY}`).toBe(seen)
          } else {
            expect(added, `${id} well ${i}: no light before the rim glow at ghost ${ghostY}, age ${age}`).toEqual([])
          }
        }
      }
    }
  })
})
