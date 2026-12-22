import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { INK, paletteFor } from './art/palette.ts'
import { painterForLevel, spritesFor } from './painters.ts'

let canvases = 0
beforeEach(() => {
  canvases = 0
  const ctx = new Proxy({} as Record<string, unknown>, { get: () => () => undefined, set: () => true })
  vi.stubGlobal('document', { createElement: () => (canvases++, { width: 0, height: 0, getContext: () => ctx }) })
})
afterEach(() => vi.unstubAllGlobals())

describe('the painters of World 1', () => {
  it('share one bake of the sprites, each with a painter of its own', () => {
    const world1 = LEVEL_CATALOGUE.filter((level) => level.set === 'WORLD 1').map((level) => level.id)
    expect(world1).toEqual(expect.arrayContaining(['1-1', '1-2', '1-3', '1-4', '1-B', '1-S']))
    const painters = [painterForLevel(world1[0])]
    const once = canvases
    expect(once).toBeGreaterThan(100)
    for (const id of world1.slice(1)) painters.push(painterForLevel(id))
    expect(canvases).toBe(once)
    expect(new Set(painters).size).toBe(world1.length)
    for (const id of world1) expect(spritesFor(paletteFor(id)), id).toBe(spritesFor(paletteFor('1-1')))
  })

  it('do not lend their sprites to other colours', () => {
    expect(spritesFor(INK)).not.toBe(spritesFor(paletteFor('1-1')))
    expect(canvases).toBeGreaterThan(100)
  })
})
