import { beforeEach, describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_W } from '../echo/echo.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Juice } from './juice.ts'
import { WarpFx } from './warp-fx.ts'
import { WorldPainter, type WorldState } from './world.ts'

interface Draw {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

function makeContext(): { ctx: CanvasRenderingContext2D; draws: Draw[] } {
  const draws: Draw[] = []
  const target: Record<string, unknown> = { fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1 }
  const proxy = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'drawImage') {
        return (img: { width: number; height: number }, x: number, y: number): void => {
          draws.push({ x, y, w: img.width, h: img.height })
        }
      }
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  })
  return { ctx: proxy as unknown as CanvasRenderingContext2D, draws }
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

function stateFor(sim: SimState, alpha: number): WorldState {
  return {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames: sim.frames,
    usedBlocks: sim.usedBlocks,
    tick: sim.frames,
    alpha,
    power: sim.power,
    invuln: sim.invuln,
    checkpointClaimed: false,
    respawnX: sim.respawn.x,
    pose: 'run',
    poseFrame: 0,
    facing: 1,
    juice: new Juice(),
  }
}

const MAP = parseLevel(['................', 'S^^^^^^^^^^^^^^F', '################'])

describe('an Echo raised by an updraft is blended vertically', () => {
  it('draws its platform at the interpolated height between prevY and y', () => {
    const sim = createSim(MAP)
    sim.field.echoes.push({ x: 32, y: 16, prevX: 32, prevY: 16, w: ECHO_W, h: ECHO_H, life: 200 })
    stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
    const echo = sim.field.echoes[0]
    expect(echo.prevY).not.toBe(echo.y)
    const painter = new WorldPainter()
    for (const alpha of [0, 0.5, 1]) {
      const { ctx, draws } = makeContext()
      painter.draw(ctx, 320, 0, 0, stateFor(sim, alpha))
      const platform = draws.find((d) => d.w === 32 && d.h === 4)
      expect(platform, `alpha ${alpha}`).toBeDefined()
      expect(platform?.y, `alpha ${alpha}`).toBe(Math.round((echo.prevY ?? echo.y) + (echo.y - (echo.prevY ?? echo.y)) * alpha))
    }
  })

  it('the warp rope remembers the Echo’s previous height', () => {
    const sim = createSim(MAP, undefined, { warp: true })
    sim.field.echoes.push({ x: 32, y: 16, prevX: 32, prevY: 16, w: ECHO_W, h: ECHO_H, life: 200 })
    stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
    const echo = sim.field.echoes[0]
    const fx = new WarpFx()
    fx.step(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }, sim.player.x, sim.player.y, 'idle', 1)
    expect(fx.rope.on).toBe(true)
    expect(fx.rope.y).toBe(echo.y)
    expect(fx.rope.prevY).toBe(echo.prevY)
  })
})
