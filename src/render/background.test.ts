import { afterEach, describe, expect, it, vi } from 'vitest'
import { artKitFor, type ArtKitName } from '../levels/art-kit.ts'
import { skyFor } from './art/palette.ts'
import { Background, KIT_SCENES } from './background.ts'
import { SUN, paintMorning } from './meadow-scene.ts'

/** A canvas that accepts every call and paints nothing: only which layers are asked to paint matters. */
function blankCanvas(): HTMLCanvasElement {
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: () => () => ({ addColorStop: () => undefined }),
    set: () => true,
  })
  return { width: 0, height: 0, style: {}, getContext: () => ctx } as unknown as HTMLCanvasElement
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('each art kit gets its own background scene', () => {
  it.each([
    ['test-meadow', 'windmill-meadows'],
    ['test-prism-a', 'prism-hollow-a'],
    ['test-prism-b', 'prism-hollow-b'],
  ] as const)('%s paints the %s strips and no other kit’s', (level, own: ArtKitName) => {
    vi.stubGlobal('document', { createElement: blankCanvas })
    const spies = Object.entries(KIT_SCENES).flatMap(([kit, scene]) =>
      scene.layers.map((layer) => ({ kit, paint: vi.spyOn(layer, 'paint').mockImplementation(() => undefined) })),
    )
    new Background(blankCanvas()).setSky(skyFor(level), artKitFor(level))
    for (const { kit, paint } of spies) expect(paint.mock.calls.length > 0, kit).toBe(kit === own)
  })

  it('keeps the meadow’s sun, and gives a cavern none', () => {
    expect(KIT_SCENES['windmill-meadows']).toMatchObject({ sun: SUN, light: paintMorning, lightOver: 'ranges' })
    expect(KIT_SCENES['prism-hollow-a'].sun).toBeUndefined()
    expect(KIT_SCENES['prism-hollow-b'].sun).toBeUndefined()
  })
})
