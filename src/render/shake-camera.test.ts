import { beforeEach, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { LEVEL_ROWS } from '../levels/levelBaron.level.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { Juice } from './juice.ts'
import { installPixelCanvas, NOTHING, type Pixels } from './pixel-canvas.ts'
import { Renderer, shakeEdgeBands, type RenderState } from './renderer.ts'

/** 1-B's own map: 24 × 14 tiles, exactly one view tall, so its camera cannot scroll vertically. */
const MAP = parseLevel(LEVEL_ROWS)
const VIEW_W = 398
const VIEW_H = 224

beforeEach(() => {
  installPixelCanvas()
  ;(globalThis as unknown as { window: unknown }).window = { innerWidth: 960, innerHeight: 540 }
})

function makeCanvas(): { canvas: HTMLCanvasElement; px: Pixels } {
  const canvas = document.createElement('canvas') as HTMLCanvasElement & { px: Pixels }
  ;(canvas as unknown as { style: Record<string, string> }).style = {}
  canvas.width = 0
  canvas.height = 0
  return { canvas, px: canvas.px }
}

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

/** Every pixel of the screen rectangle is painted by the level (not left to the sky behind it). */
function opaque(px: Pixels, x: number, y: number, w: number, h: number): boolean {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (px.at(i, j) === NOTHING) return false
  return true
}

describe('the screen shake keeps the view inside the level', () => {
  it('opens a band only past the edge the shake moved the view past', () => {
    // 1-B: the map is one view tall; the painter's widePad columns cover the left and right.
    expect(shakeEdgeBands(0, -2, MAP, VIEW_W, VIEW_H)).toEqual([
      { edge: 'top', sx: 0, sy: 2, sw: VIEW_W, sh: 1, dx: 0, dy: 0, dw: VIEW_W, dh: 2 },
    ])
    expect(shakeEdgeBands(0, 2, MAP, VIEW_W, VIEW_H)).toEqual([
      { edge: 'bottom', sx: 0, sy: 221, sw: VIEW_W, sh: 1, dx: 0, dy: 222, dw: VIEW_W, dh: 2 },
    ])
    expect(shakeEdgeBands(0, 0, MAP, VIEW_W, VIEW_H)).toEqual([])
    // A map at least a view wide has no pad columns: the left and right edges open instead.
    const wide = parseLevel(Array.from({ length: 14 }, () => '#'.repeat(30)))
    expect(shakeEdgeBands(-2, 0, wide, VIEW_W, VIEW_H).map((b) => [b.edge, b.sx, b.dw])).toEqual([['left', 2, 2]])
    const rightCamX = wide.cols * 16 - VIEW_W + 2
    expect(shakeEdgeBands(rightCamX, 0, wide, VIEW_W, VIEW_H).map((b) => [b.edge, b.sx, b.dw])).toEqual([['right', VIEW_W - 3, 2]])
  })

  it('moves the picture during 1-B’s landing and leaves no sky at any edge', () => {
    const game = makeCanvas()
    const sky = makeCanvas()
    const renderer = new Renderer(game.canvas, sky.canvas)
    const landing = state(true)
    // The landing shake is on: the view is drawn 2 px up and 2 px left.
    expect(landing.juice.shakeOffset()).toEqual({ x: 2, y: 2 })
    renderer.draw(landing)
    expect([renderer.drawnCameraX, renderer.drawnCameraY]).toEqual([-2, -2])
    expect(opaque(game.px, 0, 0, renderer.width, 2), 'top band after the shake').toBe(true)
    expect(opaque(game.px, 0, 0, 2, VIEW_H), 'left edge after the shake').toBe(true)
    expect(opaque(game.px, renderer.width - 2, 0, 2, VIEW_H), 'right edge after the shake').toBe(true)
    // One tick on: the shake's other offset moves the view down, and the bottom band is filled.
    landing.juice.tick()
    expect(landing.juice.shakeOffset()).toEqual({ x: -2, y: -2 })
    renderer.draw(landing)
    expect([renderer.drawnCameraX, renderer.drawnCameraY]).toEqual([2, 2])
    expect(opaque(game.px, 0, VIEW_H - 2, renderer.width, 2), 'bottom band after the shake').toBe(true)
    expect(opaque(game.px, 0, 0, 2, VIEW_H), 'left edge, second offset').toBe(true)
    expect(opaque(game.px, renderer.width - 2, 0, 2, VIEW_H), 'right edge, second offset').toBe(true)
  }, 30000)
})
