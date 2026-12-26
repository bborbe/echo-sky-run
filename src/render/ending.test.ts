import { beforeEach, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { OLD_LEVEL_1_1_ROWS } from '../levels/fixtures/old-level1-1.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { animation } from './art/catalogue.ts'
import { worldStateOf } from './preview.ts'
import { Renderer, type MenuView, type RenderState } from './renderer.ts'

const MAP = parseLevel(OLD_LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.')))

interface Draw {
  readonly img: { width: number; height: number }
  readonly x: number
  readonly y: number
}

/** A no-op context that records every `drawImage`, so a drawn sprite can be told from a reference. */
function makeCanvas(): { canvas: HTMLCanvasElement; draws: Draw[] } {
  const draws: Draw[] = []
  const target: Record<string, unknown> = { fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1 }
  const gradient = { addColorStop: (): void => {} }
  const ctx = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'createLinearGradient' || property === 'createRadialGradient') {
        return (): typeof gradient => gradient
      }
      if (property === 'createImageData' || property === 'getImageData') {
        return (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        })
      }
      if (property === 'putImageData') return (): void => {}
      if (property === 'drawImage') {
        return (img: { width: number; height: number }, x: number, y: number): void => {
          draws.push({ img, x, y })
        }
      }
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  })
  const canvas = {
    width: 0,
    height: 0,
    style: {},
    getContext: (): CanvasRenderingContext2D => ctx as unknown as CanvasRenderingContext2D,
  } as unknown as HTMLCanvasElement
  return { canvas, draws }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): HTMLCanvasElement => makeCanvas().canvas,
  }
  ;(globalThis as unknown as { window: unknown }).window = { innerWidth: 960, innerHeight: 540 }
})

function endingState(): RenderState {
  const sim = createSim(MAP)
  const menu: MenuView = {
    screen: 'ending',
    items: [{ id: 'menu', label: 'MAP' }],
    index: 0,
    music: 0.5,
    effects: 0.5,
    runSeconds: 12,
    bestSeconds: 10,
  }
  return {
    ...worldStateOf(sim, sim.player.x, sim.player.y),
    level: '1-1',
    paused: false,
    runSeconds: 12,
    bestSeconds: 10,
    menu,
  }
}

describe('the ending screen art', () => {
  it('draws the crown and the star, so a catalogue-only reference cannot pass', () => {
    const { canvas, draws } = makeCanvas()
    const renderer = new Renderer(canvas, makeCanvas().canvas)
    renderer.draw(endingState())

    // The render path emitted both ending entries.
    expect(renderer.endingArt).toEqual(['ending-crown', 'ending-star'])

    // And they were really drawn: the sprites are 24×24, apart from the 16 px tiles, so a 24×24
    // drawImage is one of them and cannot be a tile or Pip.
    const crown = animation('ending-crown').frames[0]
    const star = animation('ending-star').frames[0]
    const sizes = draws.map((d) => `${d.img.width}x${d.img.height}`)
    expect(sizes).toContain(`${crown[0].length}x${crown.length}`)
    expect(sizes).toContain(`${star[0].length}x${star.length}`)
  })

  it('draws no ending art on a non-ending screen', () => {
    const { canvas } = makeCanvas()
    const renderer = new Renderer(canvas, makeCanvas().canvas)
    renderer.draw({ ...endingState(), menu: null })
    expect(renderer.endingArt).toEqual([])
  })

  it('reads WORLD 1 COMPLETE as its heading, not THE END', () => {
    const { canvas } = makeCanvas()
    const renderer = new Renderer(canvas, makeCanvas().canvas)
    renderer.draw(endingState())
    expect(renderer.overlayLines).toContain('WORLD 1 COMPLETE')
    expect(renderer.overlayLines).not.toContain('THE END')
  })
})
