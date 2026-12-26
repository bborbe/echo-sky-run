import { beforeEach, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { OLD_LEVEL_1_1_ROWS } from '../levels/fixtures/old-level1-1.ts'
import { WORLD5_AREA, mapNodes, type MapNode } from '../levels/map.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { CLOCKMAKER_CREDITS, CLOCKMAKER_PICTURE_S, clearClockmakerEndingCache } from './clockmaker-ending.ts'
import { worldStateOf } from './preview.ts'
import { Renderer, type MenuView, type RenderState } from './renderer.ts'

const MAP = parseLevel(OLD_LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.')))

interface Recorded {
  readonly canvas: HTMLCanvasElement
  readonly gold: { x: number; y: number; w: number; h: number }[]
  readonly images: { w: number; h: number; x: number; y: number }[]
}

/** A canvas that records every drawImage and every gold fillRect, so the mark and the layers are told from nothing. */
function makeCanvas(): Recorded {
  const gold: Recorded['gold'] = []
  const images: Recorded['images'] = []
  const target: Record<string, unknown> = { fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1 }
  const gradient = { addColorStop: (): void => {} }
  const ctx = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'createLinearGradient' || property === 'createRadialGradient') return (): typeof gradient => gradient
      if (property === 'createImageData' || property === 'getImageData') {
        return (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
      }
      if (property === 'putImageData') return (): void => {}
      if (property === 'drawImage') {
        return (img: { width: number; height: number }, x: number, y: number): void => {
          images.push({ w: img.width, h: img.height, x, y })
        }
      }
      if (property === 'fillRect') {
        return (x: number, y: number, w: number, h: number): void => {
          if (String(object.fillStyle).toUpperCase() === '#FFD873') gold.push({ x, y, w, h })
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
  return { canvas, gold, images }
}

let lastMade: Recorded

beforeEach(() => {
  clearClockmakerEndingCache()
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): HTMLCanvasElement => {
      lastMade = makeCanvas()
      return lastMade.canvas
    },
  }
  ;(globalThis as unknown as { window: unknown }).window = { innerWidth: 960, innerHeight: 540 }
})

function stateWith(menu: MenuView): RenderState {
  const sim = createSim(MAP)
  return {
    ...worldStateOf(sim, sim.player.x, sim.player.y),
    level: '1-1',
    paused: false,
    runSeconds: 0,
    bestSeconds: null,
    menu,
  }
}

function endingView(clock: number): MenuView {
  return { screen: 'clockending', items: [], index: 0, music: 0.5, effects: 0.5, runSeconds: 0, bestSeconds: null, endingClock: clock }
}

function mapView(finished: boolean): MenuView {
  const nodes: readonly MapNode[] = mapNodes(() => false, undefined, WORLD5_AREA)
  return {
    screen: 'tiles',
    items: [],
    index: 0,
    music: 0.5,
    effects: 0.5,
    runSeconds: 0,
    bestSeconds: null,
    map: {
      nodes,
      counts: {},
      heading: 'WORLD 5 · 5-B',
      finished,
      finishedNode: '5-B',
    },
  }
}

describe("The Clockmaker's ending screen in the renderer", () => {
  it('draws its own picture each frame and records the credits once they rest', () => {
    const made = makeCanvas()
    const renderer = new Renderer(made.canvas, makeCanvas().canvas)
    const starts = CLOCKMAKER_PICTURE_S.map((_, i) => CLOCKMAKER_PICTURE_S.slice(0, i).reduce((a, b) => a + b, 0))
    for (let i = 0; i < starts.length; i++) {
      made.images.length = 0
      renderer.draw(stateWith(endingView(starts[i] + 1.5)))
      expect(renderer.endingPicture).toBe(i + 1)
      // One full-view layer (the baked picture) is blitted each frame.
      expect(made.images.some((img) => img.w === renderer.width && img.h === 224 && img.x === 0 && img.y === 0)).toBe(true)
    }
    renderer.draw(stateWith(endingView(starts[4] + 4)))
    expect(renderer.endingPicture).toBe(5)
    expect(renderer.overlayLines).toEqual(['THE END', ...CLOCKMAKER_CREDITS])
  })

  it('leaves World 1’s ending screen alone', () => {
    const made = makeCanvas()
    const renderer = new Renderer(made.canvas, makeCanvas().canvas)
    renderer.draw(stateWith({ screen: 'ending', items: [{ id: 'menu', label: 'MAP' }], index: 0, music: 0.5, effects: 0.5, runSeconds: 0, bestSeconds: null }))
    expect(renderer.endingPicture).toBe(0)
    expect(renderer.endingArt).toEqual(['ending-crown', 'ending-star'])
  })
})

describe('the finished mark on the map', () => {
  it('sits by the title and on the finished level’s tile when the game is finished', () => {
    const made = makeCanvas()
    const renderer = new Renderer(made.canvas, makeCanvas().canvas)
    renderer.draw(stateWith(mapView(true)))
    expect(renderer.overlayLines).toContain('WORLD 5 · 5-B')
    expect(renderer.overlayLines).toContain('5-B LOCKED')
    expect(renderer.overlayLines).toContain('5-4 LOCKED')
    // Two gold seals: one by the title, one on the 5-B tile.
    const seals = made.gold.filter((r) => r.w === 1 && r.h === 1)
    expect(seals.length).toBeGreaterThan(40)
    const titleSeal = seals.filter((r) => r.y < 60)
    const tileSeal = seals.filter((r) => r.y > 60)
    expect(titleSeal.length).toBeGreaterThan(20)
    expect(tileSeal.length).toBeGreaterThan(20)
  })

  it('draws no finished mark on a game that is not finished', () => {
    const made = makeCanvas()
    const renderer = new Renderer(made.canvas, makeCanvas().canvas)
    renderer.draw(stateWith(mapView(false)))
    expect(made.gold.length).toBe(0)
  })
})

// Whole screens in software: over 5 s for two of them on a busy machine.
describe('the finished mark on the tile screen a player sees', { timeout: 20000 }, () => {
  const groups = [
    {
      set: 'WORLD 5',
      items: [
        { id: 'level' as const, label: '5-1', level: '5-1' },
        { id: 'level' as const, label: '5-2', level: '5-2' },
        { id: 'level' as const, label: '5-3', level: '5-3' },
        { id: 'level' as const, label: '5-4', level: '5-4' },
      ],
    },
  ]

  it('draws the mark by the title and on the 5-B tile when that tile exists', () => {
    const made = makeCanvas()
    const renderer = new Renderer(made.canvas, makeCanvas().canvas)
    const withB = [{ set: 'WORLD 5', items: [...groups[0].items, { id: 'level' as const, label: '5-B', level: '5-B' }] }]
    renderer.draw(stateWith({ screen: 'tiles', items: withB[0].items, index: 0, groups: withB, music: 0.5, effects: 0.5, runSeconds: 0, bestSeconds: null, finished: true, finishedNode: '5-B' }))
    expect(renderer.finishedMarks).toBe(2)
    expect(made.gold.filter((r) => r.w === 1 && r.h === 1).length).toBeGreaterThan(40)
  })

  it('draws only the title mark while 5-B is not a tile', () => {
    const made = makeCanvas()
    const renderer = new Renderer(made.canvas, makeCanvas().canvas)
    renderer.draw(stateWith({ screen: 'tiles', items: groups[0].items, index: 0, groups, music: 0.5, effects: 0.5, runSeconds: 0, bestSeconds: null, finished: true, finishedNode: '5-B' }))
    expect(renderer.finishedMarks).toBe(1)
  })

  it('draws no mark before the game is finished', () => {
    const before = makeCanvas()
    const renderer2 = new Renderer(before.canvas, makeCanvas().canvas)
    renderer2.draw(stateWith({ screen: 'tiles', items: groups[0].items, index: 0, groups, music: 0.5, effects: 0.5, runSeconds: 0, bestSeconds: null }))
    expect(renderer2.finishedMarks).toBe(0)
    expect(before.gold.length).toBe(0)
  })
})
