import { beforeEach, describe, expect, it } from 'vitest'
import { buildGhostTrace } from '../game/ghost.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { LEVEL_1_1_ROWS } from '../levels/level1-1.level.ts'
import { LEVEL_1_1_REPLAY } from '../levels/level1-1.replay.ts'
import { BEST_GHOST_LABEL } from '../levels/best-run-ghost.ts'
import { decodeInputs } from '../levels/replay-format.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { OVERLAY_TEXT } from './art/font.ts'
import { Juice } from './juice.ts'
import { Renderer, type RenderState } from './renderer.ts'
import type { GhostView } from './world.ts'

/** The same enemy-free map the recorded run was made on. */
const MAP = parseLevel(LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.')))

/**
 * A no-op 2d context. The atlas bakes through it and the frame draws through it; only
 * `overlayLines` is asserted here, so nothing else needs recording.
 */
function makeContext(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = { fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1 }
  const gradient = { addColorStop: (): void => {} }
  return new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      // `Background` builds a fade gradient at construction; anything else is a no-op.
      if (property === 'createLinearGradient' || property === 'createRadialGradient') {
        return (): typeof gradient => gradient
      }
      if (property === 'createImageData') {
        return (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        })
      }
      if (property === 'putImageData' || property === 'getImageData') {
        if (property === 'getImageData') {
          return (_x: number, _y: number, w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => ({
            data: new Uint8ClampedArray(w * h * 4),
            width: w,
            height: h,
          })
        }
        return (): void => {}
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
  // `paint()` needs a document, and `fit()` reads the window; node has neither.
  ;(globalThis as unknown as { document: unknown }).document = { createElement: (): HTMLCanvasElement => makeCanvas() }
  ;(globalThis as unknown as { window: unknown }).window = { innerWidth: 960, innerHeight: 540 }
})

function stateWith(ghosts: readonly GhostView[] | undefined, frames: number): RenderState {
  const sim: SimState = createSim(MAP)
  return {
    level: '1-1',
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
    frames,
    ghosts,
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
    paused: false,
    runSeconds: 0,
    bestSeconds: null,
  }
}

describe('ghost name tags', () => {
  it('draws each tier its own label, so a shared label cannot pass', () => {
    const trace = buildGhostTrace(MAP, decodeInputs(LEVEL_1_1_REPLAY.inputs), {})
    const renderer = new Renderer(makeCanvas(), makeCanvas())

    renderer.draw(
      stateWith(
        [
          { trace, label: OVERLAY_TEXT.ghostAuthor },
          { trace, label: OVERLAY_TEXT.ghostGold },
          { trace, label: OVERLAY_TEXT.ghostSilver },
          { trace, label: OVERLAY_TEXT.ghostBronze },
        ],
        100,
      ),
    )

    // Glyph image identity cannot tell AUTHOR from GOLD; the exact strings can.
    expect(renderer.overlayLines).toEqual(['AUTHOR', 'GOLD', 'SILVER', 'BRONZE'])
  })

  it('draws the best-run tag through the same label path as the medal ghosts', () => {
    const trace = buildGhostTrace(MAP, decodeInputs(LEVEL_1_1_REPLAY.inputs), {})
    const renderer = new Renderer(makeCanvas(), makeCanvas())

    renderer.draw(stateWith([{ trace, label: BEST_GHOST_LABEL }], 100))

    expect(renderer.overlayLines).toEqual(['BEST'])
  })

  it('draws no label when every tier is off', () => {
    const trace = buildGhostTrace(MAP, decodeInputs(LEVEL_1_1_REPLAY.inputs), {})
    const renderer = new Renderer(makeCanvas(), makeCanvas())

    renderer.draw(stateWith([], 100))

    expect(renderer.overlayLines).toEqual([])
    expect(trace.frames.length).toBe(LEVEL_1_1_REPLAY.frames)
  })

  it('draws no label when the set is absent', () => {
    const renderer = new Renderer(makeCanvas(), makeCanvas())

    renderer.draw(stateWith(undefined, 100))

    expect(renderer.overlayLines).toEqual([])
  })
})
