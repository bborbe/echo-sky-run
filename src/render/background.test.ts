import { afterEach, describe, expect, it, vi } from 'vitest'
import { artKitFor, type ArtKitName } from '../levels/art-kit.ts'
import { skyFor } from './art/palette.ts'
import { Background, KIT_SCENES, paintedSpan } from './background.ts'
import { HARBOUR_LAYERS, HARBOUR_SUN, paintHarbourLight } from './harbour-scene.ts'
import { MEADOW_LAYERS, SUN, paintMorning } from './meadow-scene.ts'
import { PRISM_LAYERS, paintPrismLight } from './prism-scene.ts'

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

const SCENES = { 'windmill-meadows': MEADOW_LAYERS, 'brasswater-harbour': HARBOUR_LAYERS, 'prism-hollow': PRISM_LAYERS } as const

describe('each art kit gets its own background scene', () => {
  it.each([
    ['test-meadow', 'windmill-meadows', 'brasswater-harbour'],
    ['test-harbour', 'brasswater-harbour', 'windmill-meadows'],
    ['test-prism-hollow', 'prism-hollow', 'windmill-meadows'],
  ] as const)('%s paints the %s strips and none of %s', (level, own: ArtKitName, other: ArtKitName) => {
    vi.stubGlobal('document', { createElement: blankCanvas })
    const spies = (kit: ArtKitName) => SCENES[kit].map((layer) => vi.spyOn(layer, 'paint').mockImplementation(() => undefined))
    const mine = spies(own)
    const theirs = spies(other)
    new Background(blankCanvas()).setSky(skyFor(level), artKitFor(level))
    for (const paint of mine) expect(paint).toHaveBeenCalled()
    for (const paint of theirs) expect(paint).not.toHaveBeenCalled()
  })

  it('lights each scene with its own sun, over one of its own strips, and the cavern with none', () => {
    expect(KIT_SCENES['windmill-meadows']).toMatchObject({ sun: SUN, light: paintMorning })
    expect(KIT_SCENES['prism-hollow']).toMatchObject({ light: paintPrismLight })
    expect(KIT_SCENES['prism-hollow'].sun).toBeUndefined()
    expect(KIT_SCENES['brasswater-harbour']).toMatchObject({ sun: HARBOUR_SUN, light: paintHarbourLight })
    for (const { layers, lightOver } of Object.values(KIT_SCENES)) expect(layers.map((l) => l.name)).toContain(lightOver)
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
