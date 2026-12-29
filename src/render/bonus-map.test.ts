// The bonus area on the overworld map: its title alone (BONUS WORLD OPEN stays on the world's own
// map, where the gate opens), no coin marks under a level that places none, and its step arrow.
import { beforeEach, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { findLevel } from '../levels/catalogue.ts'
import { BONUS_AREA, mapNodes, WORLD5_AREA } from '../levels/map.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { worldStateOf } from './preview.ts'
import { Renderer, type MenuView, type RenderState } from './renderer.ts'

const MAP = parseLevel(findLevel('1-1')!.rows)

/** A canvas whose 2d context accepts every call, enough for the renderer to draw the map screen. */
function makeCanvas(): HTMLCanvasElement {
  const target: Record<string, unknown> = { fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1 }
  const gradient = { addColorStop: (): void => {} }
  const ctx = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'createLinearGradient' || property === 'createRadialGradient') return (): typeof gradient => gradient
      if (property === 'createImageData' || property === 'getImageData') {
        return (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        })
      }
      if (property === 'putImageData') return (): void => {}
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  })
  return {
    width: 0,
    height: 0,
    style: {},
    getContext: (): CanvasRenderingContext2D => ctx as unknown as CanvasRenderingContext2D,
  } as unknown as HTMLCanvasElement
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = { createElement: (): HTMLCanvasElement => makeCanvas() }
  ;(globalThis as unknown as { window: unknown }).window = { innerWidth: 960, innerHeight: 540 }
})

function drawMap(area: typeof WORLD5_AREA, bonusUnlocked: boolean): { lines: readonly string[]; step: Renderer['mapStep'] } {
  const renderer = new Renderer(makeCanvas(), makeCanvas())
  const sim = createSim(MAP)
  const menu: MenuView = {
    screen: 'tiles',
    items: [],
    index: 0,
    music: 0.5,
    effects: 0.5,
    runSeconds: 0,
    bestSeconds: null,
    map: {
      nodes: mapNodes(() => true, undefined, area),
      area,
      counts: { relics: {}, bestTimes: {} },
      heading: area.heading,
      bonusUnlocked,
      bonusStep: bonusUnlocked ? (area === BONUS_AREA ? 'out' : 'in') : undefined,
    },
  }
  const state: RenderState = {
    ...worldStateOf(sim, sim.player.x, sim.player.y),
    level: '1-1',
    paused: false,
    runSeconds: 0,
    bestSeconds: null,
    menu,
  }
  renderer.draw(state)
  return { lines: [...renderer.overlayLines], step: renderer.mapStep }
}

describe('the bonus area on the map', () => {
  it('shows BONUS WORLD alone as its title, and BONUS WORLD OPEN only on the world map', () => {
    const bonus = drawMap(BONUS_AREA, true)
    expect(bonus.lines).toContain('BONUS WORLD')
    expect(bonus.lines).not.toContain('BONUS WORLD OPEN')
    const base = drawMap(WORLD5_AREA, true)
    expect(base.lines).toContain('BONUS WORLD OPEN')
    // Locked: no payoff line anywhere.
    expect(drawMap(WORLD5_AREA, false).lines).not.toContain('BONUS WORLD OPEN')
  })

  it('shows coin marks only under a level that places coins: none under B-1/B-2 or 5-B, slots under 5-1', () => {
    const bonus = drawMap(BONUS_AREA, true)
    expect(bonus.lines).toContain('B-1 --')
    expect(bonus.lines).toContain('B-2 --')
    expect(bonus.lines.some((line) => line.startsWith('B-1 ') && /[◇◆]/.test(line))).toBe(false)
    const base = drawMap(WORLD5_AREA, true)
    // 5-1 places three Relic Coins, so its node carries the three empty slots; 5-B places none.
    expect(base.lines).toContain('5-1 ◇◇◇ · --')
    expect(base.lines).toContain('5-B --')
  })

  it('draws the step arrow at the right edge on the base map and at the left edge on the bonus area', () => {
    expect(drawMap(WORLD5_AREA, true).step?.dir).toBe('in')
    expect(drawMap(BONUS_AREA, true).step?.dir).toBe('out')
    expect(drawMap(WORLD5_AREA, false).step).toBeNull()
  })
})
