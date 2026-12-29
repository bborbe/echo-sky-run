// After a warp back the frame may show the warp's own animation, but no picture of a well's light
// above where that light really is. The old wake cue drew climbing light at the ghost's height, and
// a later rim glow still drew light-coloured bands far above the real light's surface.

import { beforeEach, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { lightHeight } from '../game/glow-well.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { paletteFor } from './art/palette.ts'
import { prismWarmWell } from './art/prism.ts'
import { Juice } from './juice.ts'
import { WarpFx } from './warp-fx.ts'
import { wellLook } from './well-draw.ts'
import { WorldPainter, type WorldState } from './world.ts'

interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly ink: string
  readonly alpha: number
}

/** A 2d context that records only the fillRects in `inks`; everything else is a no-op. */
function makeContext(rects: Rect[], inks: ReadonlySet<string>): CanvasRenderingContext2D {
  const gradient = { addColorStop: (): void => {} }
  const pixels = (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } =>
    ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
  const target: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    font: '',
    globalAlpha: 1,
    fillRect(x: number, y: number, w: number, h: number): void {
      const ink = String(target.fillStyle)
      if (inks.has(ink)) rects.push({ x, y, w, h, ink, alpha: target.globalAlpha as number })
    },
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => null,
    createImageData: pixels,
    getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h),
  }
  const noop = (): void => {}
  return new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : noop) }) as unknown as CanvasRenderingContext2D
}

const NO_INKS: ReadonlySet<string> = new Set()

class StubCanvas {
  width = 0
  height = 0
  getContext(): CanvasRenderingContext2D {
    return makeContext([], NO_INKS)
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): StubCanvas => new StubCanvas(),
  }
})

/** Ghost heights to check: at the rim, high above the hole, and deep in the chamber. */
const GHOST_HEIGHTS = [98, 16, 290] as const
/** Cue ages from 0 to 90: the trip's own frames, the old climb window, and past any cue. */
const AGES = [0, 24, 50, 72, 90] as const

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

const IDLE = { ...NO_INPUT, echoPressed: false }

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

/** One frame's light-coloured rects, with the warp at `fx` (or no warp at all). */
function lightRects(painter: WorldPainter, sim: SimState, fx: WarpFx, camX: number, inks: ReadonlySet<string>): Rect[] {
  const rects: Rect[] = []
  painter.draw(makeContext(rects, inks), 398, camX, 0, stateOf(sim, fx))
  return rects
}

/** A WarpFx whose trip fired back to a ghost at `ghostY`, `age` frames ago. */
function warpTrip(sim: SimState, gateCol: number, ghostX: number, ghostY: number, age: number): WarpFx {
  const fx = new WarpFx()
  // On the old cue builds the room's kit asked for the cue through this field; the cue no longer exists.
  ;(fx as unknown as { wakeGateCols?: readonly number[] }).wakeGateCols = [gateCol]
  fx.rope.on = true
  fx.rope.x = ghostX
  fx.rope.y = ghostY
  fx.rope.prevX = ghostX
  fx.rope.prevY = ghostY
  fx.rope.life = 200
  const fired = sim.warpFired
  sim.warpFired = true
  fx.step(sim, IDLE, sim.player.x - 200, sim.player.y - 200, 'idle', 1)
  sim.warpFired = fired
  expect(fx.trip.age, 'the warp fired').toBe(0)
  for (let a = 0; a < age; a++) fx.ageTrip()
  return fx
}

/** The rects in `frame` that the baseline does not have. */
function addedRects(frame: readonly Rect[], baseline: readonly Rect[]): Rect[] {
  const counts = new Map<string, number>()
  for (const r of baseline) {
    const key = JSON.stringify(r)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const added: Rect[] = []
  for (const r of frame) {
    const key = JSON.stringify(r)
    const n = counts.get(key) ?? 0
    if (n > 0) counts.set(key, n - 1)
    else added.push(r)
  }
  return added
}

describe('after a warp back no light is painted above where the well’s light really is', () => {
  it('checks every level and room with a well that has light', () => {
    expect(WITH_LIGHT.map((entry) => entry.id).sort()).toEqual(['3-1', 'test-leave-a-light', 'test-warp-well'])
  })

  it.each(WITH_LIGHT.map((entry) => [entry.id, entry] as const))('%s: the frame after a warp adds no light-coloured rect above the real light’s surface', (id, entry) => {
    const sim = createSim(parseLevel(entry.rows), NO_ASSISTS, simRulesFor(id))
    const painter = painterFor(entry)
    const palette = paletteFor(id)
    const lit = sim.wells.map((well, i) => ({ well, i })).filter(({ well }) => well.spec.light !== undefined)
    expect(lit.length).toBeGreaterThan(0)
    for (const { well, i } of lit) {
      well.coin.collected = true
      well.sinceF = 100
      const light = well.spec.light!
      const gateCol = Math.round(well.gate.x / TILE)
      const warm = prismWarmWell(entry.artKit, gateCol)
      const look = wellLook(well, palette, warm)
      const inks = new Set([look.lightBody, look.lightBright, look.lightRim, look.lightSpark])
      const lightTop = light.floorRow * TILE - lightHeight(well)
      const ghostX = ((light.firstCol + light.lastCol + 1) / 2) * TILE
      const camX = Math.max(0, Math.round(well.gate.x - 10 * TILE))
      const baseline = lightRects(painter, sim, new WarpFx(), camX, inks)
      // Control: the well's own light is drawn, so the filter sees its colours.
      expect(baseline.length, `${id} well ${i}: the real light is drawn`).toBeGreaterThan(0)
      for (const ghostY of GHOST_HEIGHTS) {
        for (const age of AGES) {
          const frame = lightRects(painter, sim, warpTrip(sim, gateCol, ghostX, ghostY, age), camX, inks)
          const added = addedRects(frame, baseline)
          for (const r of added) {
            expect(
              r.y,
              `${id} well ${i}: light above the real surface at ghost ${ghostY}, age ${age} (y ${r.y}, surface ${lightTop})`,
            ).toBeGreaterThanOrEqual(lightTop)
          }
        }
      }
    }
  })
})
