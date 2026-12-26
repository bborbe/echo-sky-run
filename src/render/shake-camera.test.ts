import { beforeEach, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { LEVEL_ROWS } from '../levels/levelBaron.level.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { Juice } from './juice.ts'
import { Renderer, type RenderState } from './renderer.ts'

/** 1-B's own map: 24 × 14 tiles, exactly one view tall, so its camera cannot scroll vertically. */
const MAP = parseLevel(LEVEL_ROWS)

/** A no-op 2d context: the atlas bakes through it and the frame draws through it. */
function makeContext(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = { fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1 }
  const gradient = { addColorStop: (): void => {} }
  return new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'createLinearGradient' || property === 'createRadialGradient') return (): typeof gradient => gradient
      if (property === 'createImageData') {
        return (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        })
      }
      if (property === 'getImageData') {
        return (_x: number, _y: number, w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        })
      }
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
}

function makeCanvas(): HTMLCanvasElement {
  return {
    width: 0,
    height: 0,
    style: {},
    getContext: (): CanvasRenderingContext2D => makeContext(),
  } as unknown as HTMLCanvasElement
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = { createElement: (): HTMLCanvasElement => makeCanvas() }
  ;(globalThis as unknown as { window: unknown }).window = { innerWidth: 960, innerHeight: 540 }
})

/** 1-B's opening state, with the shake the Baron's landing raises when `landing` is true. */
function state(landing: boolean, map: TileMap = MAP): RenderState {
  const sim = createSim(MAP)
  const juice = new Juice()
  if (landing) juice.fistsLand(0, 0, 0)
  return {
    level: '1-B',
    map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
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
    juice,
    paused: false,
    runSeconds: 0,
    bestSeconds: null,
  }
}

describe('the screen shake keeps the view inside the level', () => {
  it('never draws a line of sky above 1-B while the Baron lands', () => {
    const landing = state(true)
    // The landing shake pushes the view up by 2 px before the clamp: the shake really is on.
    expect(landing.juice.shakeOffset()).toEqual({ x: 2, y: 2 })
    const renderer = new Renderer(makeCanvas(), makeCanvas())
    renderer.draw(landing)
    // 1-B's map is one view tall and narrower than the view: the top and left stay at 0.
    expect([renderer.drawnCameraX, renderer.drawnCameraY]).toEqual([0, 0])
  })

  it('still shakes inside a level with room to move', () => {
    // A map taller than the view (40 × 40 tiles): the view sits at 48 px and the shake lifts it by 2.
    const tall = parseLevel(Array.from({ length: 40 }, () => '.'.repeat(40)))
    const renderer = new Renderer(makeCanvas(), makeCanvas())
    renderer.draw(state(false, tall))
    const rest = renderer.drawnCameraY
    renderer.draw(state(true, tall))
    expect(rest).toBeGreaterThanOrEqual(2)
    expect(renderer.drawnCameraY).toBe(rest - 2)
  })
})
