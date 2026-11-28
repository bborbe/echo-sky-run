/**
 * Level 1-3 varies its terraces: at least three distinct shapes, and no shape repeated more than
 * eight times in a row. The old climb was one 12×3 riser played twenty times; this asserts the
 * rebuild's shape vocabulary off the builder's own terrace list, not a copy of it.
 *
 * A shape is a terrace's width and rise together (`terraceShape`): two terraces with the same key ask
 * the player the same thing, so a long run of one key is the repetition the task removes.
 */

import { describe, expect, it } from 'vitest'
import { LEVEL_1_3_TERRACES, terraceShape } from './level1-3.level.ts'

const SHAPES = LEVEL_1_3_TERRACES.map(terraceShape)

describe('level 1-3 varies its terraces', () => {
  it('uses at least three distinct terrace shapes', () => {
    const distinct = new Set(SHAPES)
    expect(distinct.size, JSON.stringify([...distinct])).toBeGreaterThanOrEqual(3)
  })

  it('never repeats one shape more than eight times consecutively', () => {
    let run = 0
    let longest = 0
    let previous = ''
    for (const shape of SHAPES) {
      run = shape === previous ? run + 1 : 1
      previous = shape
      longest = Math.max(longest, run)
    }
    expect(longest, JSON.stringify(SHAPES)).toBeLessThanOrEqual(8)
  })
})
