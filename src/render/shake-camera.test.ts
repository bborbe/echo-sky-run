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
/** The pad the painter bakes for 1-B at 16:9: two columns each side. */
const PAD_16_9 = 2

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

/** A canvas that also records every copy it draws from itself — the shake's edge fill. */
function recordingCanvas(): { canvas: HTMLCanvasElement; px: Pixels; copies: number[][] } {
  const made = makeCanvas()
  const real = made.canvas.getContext('2d') as unknown as Record<string, unknown>
  const copies: number[][] = []
  const ctx = new Proxy(real, {
    get(target, prop) {
      if (prop === 'drawImage') {
        return (img: unknown, ...args: number[]): void => {
          if (img === made.canvas) copies.push(args)
          ;(target.drawImage as (...a: unknown[]) => void)(img, ...args)
        }
      }
      const value = target[prop as string]
      return typeof value === 'function' ? value.bind(target) : value
    },
    set(target, prop, value) {
      target[prop as string] = value
      return true
    },
  })
  made.canvas.getContext = (() => ctx) as unknown as typeof made.canvas.getContext
  return { canvas: made.canvas, px: made.px, copies }
}

/** 1-B's opening state, with the shake the Baron's landing raises when `landing` is true. */
function state(landing: boolean, map: TileMap = MAP, pipX?: number): RenderState {
  const sim = createSim(MAP)
  if (pipX !== undefined) sim.player.x = pipX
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

/** Counts the pixels of the rectangle the sky still shows through (fully transparent on the game canvas). */
function clearPixels(px: Pixels, x: number, y: number, w: number, h: number): number {
  let n = 0
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (px.at(i, j) === NOTHING) n++
  return n
}

describe('the screen shake keeps the view inside the level', () => {
  it('opens a band only for the pixels the shake itself newly covers, past the edge the painter drew', () => {
    // 1-B at 16:9: the map is one view tall; the painter's pad columns cover the left and right.
    expect(shakeEdgeBands(0, -2, MAP, VIEW_W, VIEW_H, 0, 2, PAD_16_9)).toEqual([
      { edge: 'top', sx: 0, sy: 2, sw: VIEW_W, sh: 1, dx: 0, dy: 0, dw: VIEW_W, dh: 2 },
    ])
    expect(shakeEdgeBands(0, 2, MAP, VIEW_W, VIEW_H, 0, -2, PAD_16_9)).toEqual([
      { edge: 'bottom', sx: 0, sy: 221, sw: VIEW_W, sh: 1, dx: 0, dy: 222, dw: VIEW_W, dh: 2 },
    ])
    // No shake: nothing is copied, even where the view stands past the level's edge (a stale camera
    // after a resize, or the death animation).
    expect(shakeEdgeBands(0, 0, MAP, VIEW_W, VIEW_H, 0, 0, PAD_16_9)).toEqual([])
    expect(shakeEdgeBands(85, 0, MAP, VIEW_W, VIEW_H, 0, 0, PAD_16_9)).toEqual([])
    expect(shakeEdgeBands(0, 2, MAP, VIEW_W, VIEW_H, 0, 0, PAD_16_9)).toEqual([])
    // A map at least a view wide has no pad columns: the left and right edges open instead.
    const wide = parseLevel(Array.from({ length: 14 }, () => '#'.repeat(30)))
    expect(shakeEdgeBands(-2, 0, wide, VIEW_W, VIEW_H, 2, 0, 0).map((b) => [b.edge, b.sx, b.dw])).toEqual([['left', 2, 2]])
    const rightCamX = wide.cols * 16 - VIEW_W + 2
    expect(shakeEdgeBands(rightCamX, 0, wide, VIEW_W, VIEW_H, -2, 0, 0).map((b) => [b.edge, b.sx, b.dw])).toEqual([['right', VIEW_W - 3, 2]])
    // The pad the painter really baked counts, not what the current view would ask for: after a
    // 16:9 bake a 4:3 view has pad columns painted, so a left shake opens nothing there.
    expect(shakeEdgeBands(-2, 0, MAP, 299, VIEW_H, 2, 0, PAD_16_9)).toEqual([])
    expect(shakeEdgeBands(-2, 0, MAP, 299, VIEW_H, 2, 0, 0).map((b) => b.edge)).toEqual(['left'])
    // A shake smaller than the area the stale camera left exposed fills only the shake's own columns.
    expect(shakeEdgeBands(87, 0, MAP, VIEW_W, VIEW_H, -2, 0, PAD_16_9).map((b) => [b.edge, b.sx, b.dw])).toEqual([['right', 328, 2]])
  })

  it('moves the picture during 1-B’s landing and copies the edge pixels into the band it opens', () => {
    const game = makeCanvas()
    const sky = makeCanvas()
    const renderer = new Renderer(game.canvas, sky.canvas)
    const landing = state(true)
    // The landing shake is on: the view is drawn 2 px up and 2 px left.
    expect(landing.juice.shakeOffset()).toEqual({ x: 2, y: 2 })
    renderer.draw(landing)
    expect([renderer.drawnCameraX, renderer.drawnCameraY]).toEqual([-2, -2])
    // The top two rows are the painter's first row (screen row 2), pixel for pixel.
    for (let x = 0; x < renderer.width; x++) {
      expect([game.px.at(x, 0), game.px.at(x, 1)], `column ${x}`).toEqual([game.px.at(x, 2), game.px.at(x, 2)])
    }
    expect(opaque(game.px, 0, 0, renderer.width, 2), 'top band after the shake').toBe(true)
    expect(opaque(game.px, 0, 0, 2, VIEW_H), 'left edge after the shake').toBe(true)
    expect(opaque(game.px, renderer.width - 2, 0, 2, VIEW_H), 'right edge after the shake').toBe(true)
    // One tick on: the shake's other offset moves the view down, and the bottom band is filled with
    // the painter's last row (screen row 221), pixel for pixel.
    landing.juice.tick()
    expect(landing.juice.shakeOffset()).toEqual({ x: -2, y: -2 })
    renderer.draw(landing)
    expect([renderer.drawnCameraX, renderer.drawnCameraY]).toEqual([2, 2])
    for (let x = 0; x < renderer.width; x++) {
      expect([game.px.at(x, VIEW_H - 2), game.px.at(x, VIEW_H - 1)], `column ${x}`).toEqual([game.px.at(x, VIEW_H - 3), game.px.at(x, VIEW_H - 3)])
    }
    expect(opaque(game.px, 0, VIEW_H - 2, renderer.width, 2), 'bottom band after the shake').toBe(true)
  }, 30000)

  it('copies nothing on a frame without a shake, also after a resize during the death hold', () => {
    ;(globalThis as unknown as { window: unknown }).window = { innerWidth: 1024, innerHeight: 768 }
    const game = recordingCanvas()
    const sky = makeCanvas()
    const renderer = new Renderer(game.canvas, sky.canvas)
    // Pip at the right wall: at 4:3 the camera scrolls to its right limit.
    const dying = state(false, MAP, 352)
    renderer.draw(dying)
    expect(renderer.drawnCameraX).toBe(85)
    // A wider viewport while the death hold keeps the camera where it was: the view now reaches
    // past the painted level on the right. With no shake nothing may be copied there.
    ;(globalThis as unknown as { window: unknown }).window = { innerWidth: 960, innerHeight: 540 }
    renderer.fit()
    dying.juice.deathHold = 1
    game.copies.length = 0
    renderer.draw(dying)
    expect([renderer.width, renderer.drawnCameraX]).toEqual([VIEW_W, 85])
    expect(game.copies, 'copies from the canvas on a frame without a shake').toEqual([])
    // The exposed strip is the sky the painter left, not a stretched copy of the wall.
    expect(clearPixels(game.px, 331, 0, 67, VIEW_H)).toBeGreaterThan(0)
  }, 30000)

  it('leaves the painter’s pad masonry alone when a left shake comes after a 16:9 to 4:3 resize', () => {
    const game = recordingCanvas()
    const sky = makeCanvas()
    const renderer = new Renderer(game.canvas, sky.canvas)
    // 16:9 first: the painter bakes 1-B with two pad columns each side.
    renderer.draw(state(false))
    // Narrower window: the bake is kept, so the painted level still reaches past the map on the left.
    ;(globalThis as unknown as { window: unknown }).window = { innerWidth: 1024, innerHeight: 768 }
    renderer.fit()
    const landing = state(true)
    expect(landing.juice.shakeOffset()).toEqual({ x: 2, y: 2 })
    game.copies.length = 0
    renderer.draw(landing)
    expect([renderer.width, renderer.drawnCameraX, renderer.drawnCameraY]).toEqual([299, -2, -2])
    // Only the top band (the shake's rows above the map) is copied: the left columns are painted pad.
    expect(game.copies).toEqual([[0, 2, 299, 1, 0, 0, 299, 2]])
    expect(opaque(game.px, 0, 0, renderer.width, 2), 'top band after the shake').toBe(true)
  }, 30000)
})
