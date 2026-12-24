import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { FLOW_LEFT, FLOW_RIGHT, ROYAL_BEETLE, SPARK_EEL } from '../physics/tilemap.ts'
import { KNOWN_TILES } from './level-check.ts'

/**
 * The structure check fails a level that places a tile character it does not know. That list used to
 * be hand-written and drifted from `tilemap.ts`: 1-3's windmill ('m') and 1-4's pistons ('p') were
 * engine tiles the checker called `unknown tiles`, so a level the game loads fine could never pass
 * `make level-check`. This guard reads the shipped levels, not a second copy of the list.
 */
describe('the level-check tile vocabulary', () => {
  it('knows every tile character a shipped level places', () => {
    const unknown = new Map<string, string[]>()
    for (const level of LEVEL_CATALOGUE) {
      for (const row of level.rows) {
        for (const ch of row) {
          if (KNOWN_TILES.has(ch)) continue
          const ids = unknown.get(ch) ?? []
          if (!ids.includes(level.id)) ids.push(level.id)
          unknown.set(ch, ids)
        }
      }
    }
    expect([...unknown.entries()].map(([ch, ids]) => `${ch} in ${ids.join(', ')}`)).toEqual([])
  })

  it('knows World 4’s flowing water and Spark-Eel tiles', () => {
    for (const tile of [FLOW_RIGHT, FLOW_LEFT, SPARK_EEL]) expect(KNOWN_TILES.has(tile), tile).toBe(true)
  })

  it('knows World 5’s Royal Beetle, and still calls a letter the engine does not read unknown', () => {
    expect(KNOWN_TILES.has(ROYAL_BEETLE)).toBe(true)
    expect(KNOWN_TILES.has('!')).toBe(false)
  })
})
