/**
 * Level 5-4 "The Eleventh Hour": what makes the accepted room `test-5-4` a level. The room's own proofs (every
 * room's way, the wrong ideas, what must not be possible) stand in `test/test-5-4*.test.ts` and play the same map.
 */

import { describe, expect, it } from 'vitest'
import { resultsHeading, worldClearLine } from '../render/renderer.ts'
import { clearOutcome, isLastLevelOfWorld, levelSet } from './catalogue.ts'

describe('level 5-4 is not the world’s end', () => {
  it('shows the ordinary level result and no world clear, because the boss 5-B comes after it and is not built', () => {
    // The shell's results screen sets `world` only on a world's last level (main.ts: `world: screen === 'results' &&
    // isLastLevelOfWorld(currentLevel) ? levelSet(currentLevel) : undefined`). 5-B, the Clockmaker, stands after 5-4
    // on World 5's path and is not built, so 5-4 is not the last level and `world` stays undefined.
    const world = isLastLevelOfWorld('5-4') ? levelSet('5-4') : undefined
    expect(world).toBeUndefined()
    expect(resultsHeading(world)).toBe('LEVEL CLEAR')
    expect(worldClearLine(world)).toBeNull()
    expect(clearOutcome('5-4')).toBe('results')
  })
})
