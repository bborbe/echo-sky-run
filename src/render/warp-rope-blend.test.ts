// The warp rope ends at the Echo, and the Echo is drawn blended between its previous and current
// position. Its end must blend on both axes by the same alpha; at a resting Echo nothing changes.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ECHO_H, ECHO_LIFE_F, ECHO_W } from '../echo/echo.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../game/sim.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Juice } from './juice.ts'
import { drawRope } from './rope.ts'
import { WarpFx } from './warp-fx.ts'
import { WorldPainter, type WorldState } from './world.ts'

vi.mock('./rope.ts', () => ({ drawRope: vi.fn() }))

interface Dab { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function makeContext(): { ctx: CanvasRenderingContext2D; dabs: Dab[] } {
  const dabs: Dab[] = []
  const target: Record<string, unknown> = {
    fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      dabs.push({ x, y, w, h })
    },
    drawImage: (): void => {},
  }
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, dabs }
}

class StubCanvas {
  width = 0
  height = 0
  readonly context = makeContext().ctx
  getContext(): CanvasRenderingContext2D {
    return this.context
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): StubCanvas => new StubCanvas(),
  }
})

/** Baking the art is the slow part, so the tests share one painter. */
let PAINTER: WorldPainter | null = null

const FAN_MAP = parseLevel(['................', 'EEEEEEEEEEEEEEEE', 'S..............F', '################'])
const PLAIN_MAP = parseLevel(['................', '................', 'S..............F', '################'])

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

function stateFor(sim: SimState, fx: WarpFx, alpha: number): WorldState {
  return {
    map: sim.map, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: sim.field.echoes,
    warp: fx, wells: sim.wells, enemies: sim.enemies.enemies, mushrooms: sim.powers.mushrooms,
    switches: sim.switches, nimbus: sim.nimbus, props: sim.props, frames: sim.frames, usedBlocks: sim.usedBlocks,
    tick: 0, alpha, power: sim.power, invuln: 0, checkpointClaimed: false, respawnX: 0,
    pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
  }
}

/** Step one frame with a fixture Echo, let the warp effects read it, and draw at `alpha`. */
function drawAt(map: ReturnType<typeof parseLevel>, rules: SimRules, echoX: number, alpha: number): { bx: number; sim: SimState; fx: WarpFx } {
  vi.mocked(drawRope).mockClear()
  const sim = createSim(map, NO_ASSISTS, rules)
  sim.field.echoes.push({ x: echoX, y: 16, prevX: echoX, prevY: 16, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
  const fx = new WarpFx()
  stepSim(sim, IDLE)
  fx.step(sim, IDLE, sim.player.x, sim.player.y, 'idle', 1)
  expect(fx.rope.on, 'rope up').toBe(true)
  const { ctx } = makeContext()
  const painter = (PAINTER ??= new WorldPainter())
  painter.draw(ctx, 320, 0, 0, stateFor(sim, fx, alpha))
  const calls = vi.mocked(drawRope).mock.calls
  expect(calls.length, 'rope drawn').toBe(1)
  return { bx: calls[0][4], sim, fx }
}

describe('the warp rope blends its end on both axes', () => {
  it('ends at the Echo’s blended x on a drifting Echo', () => {
    const { bx, sim, fx } = drawAt(FAN_MAP, { warp: true }, 40, 0.5)
    const echo = sim.field.echoes[0]
    expect(echo.x).toBeCloseTo(41, 6)
    expect(fx.rope.prevX).toBeCloseTo(40 + ECHO_W / 2, 6)
    expect(fx.rope.x).toBeCloseTo(41 + ECHO_W / 2, 6)
    expect(bx).toBeCloseTo(40.5 + ECHO_W / 2, 6)
    expect(bx).toBeCloseTo(fx.rope.prevX + (fx.rope.x - fx.rope.prevX) * 0.5, 6)
  })

  it('draws the rope at the Echo’s own x at a resting Echo, at every alpha', () => {
    for (const alpha of [0, 0.5, 1]) {
      const { bx, fx } = drawAt(PLAIN_MAP, { warp: true }, 40, alpha)
      expect(fx.rope.prevX, `alpha ${alpha}`).toBe(fx.rope.x)
      expect(bx, `alpha ${alpha}`).toBeCloseTo(fx.rope.x, 6)
    }
  })
})
