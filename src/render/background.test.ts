import { afterEach, describe, expect, it, vi } from 'vitest'
import { artKitFor, type ArtKitName } from '../levels/art-kit.ts'
import { skyFor } from './art/palette.ts'
import { BG_SCALE, Background, KIT_SCENES, paintedSpan, preloadScenery } from './background.ts'
import { CROWN_LAYERS } from './crown-scene.ts'
import { HARBOUR_LAYERS, HARBOUR_SUN, paintHarbourLight } from './harbour-scene.ts'
import { MEADOW_LAYERS, SUN, VALLEY, paintMorning } from './meadow-scene.ts'
import { PRISM_BARE_SHORE, PRISM_LAYERS, paintPrismLight } from './prism-scene.ts'
import { TEMPEST_LAYERS } from './tempest-scene.ts'
import { THIRTEENTH_LAYERS } from './thirteenth-scene.ts'

/** A canvas that accepts every call and paints nothing: only which layers are asked to paint matters. */
function blankCanvas(): HTMLCanvasElement {
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: () => () => ({ addColorStop: () => undefined, data: [] }),
    set: () => true,
  })
  return { width: 0, height: 0, style: {}, getContext: () => ctx } as unknown as HTMLCanvasElement
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const SCENES = { 'windmill-meadows': MEADOW_LAYERS, 'brasswater-harbour': HARBOUR_LAYERS, 'prism-hollow': PRISM_LAYERS, 'tempest-works': TEMPEST_LAYERS, 'crown-of-hours': CROWN_LAYERS, 'thirteenth-hour': THIRTEENTH_LAYERS } as const

describe('each art kit gets its own background scene', () => {
  it.each([
    ['test-meadow', 'windmill-meadows', 'brasswater-harbour'],
    ['test-harbour', 'brasswater-harbour', 'windmill-meadows'],
    ['test-prism-hollow', 'prism-hollow', 'windmill-meadows'],
    ['test-tempest-roof', 'tempest-works', 'prism-hollow'],
    ['test-crown', 'crown-of-hours', 'tempest-works'],
    ['test-thirteenth-hour', 'thirteenth-hour', 'crown-of-hours'],
  ] as const)('%s paints the %s strips and none of %s', (level, own: ArtKitName, other: ArtKitName) => {
    vi.stubGlobal('document', { createElement: blankCanvas })
    const spies = (kit: ArtKitName) => SCENES[kit].map((layer) => vi.spyOn(layer, 'paint').mockImplementation(() => undefined))
    const mine = spies(own)
    const theirs = spies(other)
    new Background(blankCanvas()).setSky(skyFor(level), artKitFor(level))
    for (const paint of mine) expect(paint).toHaveBeenCalled()
    for (const paint of theirs) expect(paint).not.toHaveBeenCalled()
  })

  it('leaves the giant glowcaps off the shore only for a room that asks', () => {
    vi.stubGlobal('document', { createElement: blankCanvas })
    const bare = vi.spyOn(PRISM_BARE_SHORE, 'paint').mockImplementation(() => undefined)
    const background = new Background(blankCanvas())
    background.setSky(skyFor('test-leave-a-light'), artKitFor('test-leave-a-light'))
    expect(bare).not.toHaveBeenCalled()
    background.setSky(skyFor('test-closing-time'), artKitFor('test-closing-time'))
    expect(bare).toHaveBeenCalled()
    // The strip the glowcaps grow on keeps them for everyone else: they are what the two shores differ in.
    vi.restoreAllMocks()
    const curves = (paint: (c: CanvasRenderingContext2D) => void): number => {
      let n = 0
      const ctx = new Proxy({} as Record<string, unknown>, {
        get: (_, key) => (key === 'quadraticCurveTo' ? () => void n++ : () => ({ addColorStop: () => undefined })),
        set: () => true,
      })
      paint(ctx as unknown as CanvasRenderingContext2D)
      return n
    }
    expect(curves(PRISM_BARE_SHORE.paint)).toBe(0)
    expect(curves(PRISM_LAYERS.find((l) => l.name === 'shore')!.paint)).toBeGreaterThan(4)
  })

  it('lights each scene with its own sun, over one of its own strips, and the cavern with none', () => {
    expect(KIT_SCENES['windmill-meadows']).toMatchObject({ sun: SUN, light: paintMorning })
    expect(KIT_SCENES['prism-hollow']).toMatchObject({ light: paintPrismLight })
    expect(KIT_SCENES['prism-hollow'].sun).toBeUndefined()
    expect(KIT_SCENES['brasswater-harbour']).toMatchObject({ sun: HARBOUR_SUN, light: paintHarbourLight })
    for (const { layers, lightOver } of Object.values(KIT_SCENES)) expect(layers.map((l) => l.name)).toContain(lightOver)
  })
})

describe('the valley under a chasm level', () => {
  it('is painted once, when the first such level comes up', () => {
    const canvases: HTMLCanvasElement[] = []
    vi.stubGlobal('document', { createElement: () => canvases[canvases.push(blankCanvas()) - 1] })
    const valleys = () => canvases.filter((c) => c.width === VALLEY.width * BG_SCALE && c.height === VALLEY.height * BG_SCALE).length
    const background = new Background(blankCanvas())
    preloadScenery('windmill-meadows')
    for (const id of ['1-1', '1-4']) background.setSky(skyFor(id), artKitFor(id))
    expect(valleys()).toBe(0)
    for (const id of ['1-S', '1-1', '1-B', '1-S']) background.setSky(skyFor(id), artKitFor(id))
    expect(valleys()).toBe(1)
  })
})

describe('a kit strip is cut to its painted part', () => {
  const span = (row: string) => paintedSpan(row.length, (i) => row[i] === '#')

  it('keeps one empty pixel on each side, so the edge is filtered as on the full canvas', () => {
    expect(span('...##.#...')).toEqual([2, 7])
  })

  it('stays inside the canvas and leaves a full or an empty one alone', () => {
    expect(span('#...')).toEqual([0, 1])
    expect(span('...#')).toEqual([2, 3])
    expect(span('####')).toEqual([0, 3])
    expect(span('....')).toBeNull()
  })
})
