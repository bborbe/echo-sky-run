import { describe, expect, it } from 'vitest'
import { MAP_NODE_IDS, completeLevel, layoutMap, mapNodes } from './map.ts'
import { isLevelCleared, worldCleared } from './completion.ts'
import { freshSave, isSkipped, markSkipped, type Save } from '../save/save.ts'

/** A save where every id is cleared through the real completion handler. */
function clearAll(ids: readonly string[] = MAP_NODE_IDS): Save {
  let save = freshSave()
  for (const id of ids) save = completeLevel(save, id, 10)
  return save
}

describe('the world-completion predicate', () => {
  it('is false on a fresh save and true once every world-1 level is cleared through the handler', () => {
    expect(worldCleared(freshSave())).toBe(false)
    expect(worldCleared(clearAll())).toBe(true)
  })

  it('turns off when exactly one level is missing', () => {
    // The two-sided case: clearing 1-4 alone must not show the marker.
    expect(worldCleared(completeLevel(freshSave(), '1-4', 10))).toBe(false)
    // Every level but the Baron also falls short.
    const withoutBaron = MAP_NODE_IDS.filter((id) => id !== '1-B').reduce(
      (save, id) => completeLevel(save, id, 10),
      freshSave(),
    )
    expect(worldCleared(withoutBaron)).toBe(false)
  })

  it('treats a skipped level as cleared, with no best time recorded', () => {
    let save = freshSave()
    for (const id of MAP_NODE_IDS) {
      if (id === '1-3') continue
      save = completeLevel(save, id, 10)
    }
    expect(worldCleared(save)).toBe(false)
    expect(isLevelCleared(save, '1-3')).toBe(false)

    save = markSkipped(save, '1-3')
    expect(isSkipped(save, '1-3')).toBe(true)
    expect(worldCleared(save)).toBe(true)
  })

  it('reads a synthetic seventh world-1 level: the marker turns off until it is cleared, with no predicate edit', () => {
    const seven = [...MAP_NODE_IDS, '1-X']
    const save = clearAll()
    // Six cleared, but the set now has seven: the marker is off.
    expect(worldCleared(save, seven)).toBe(false)
    // Clearing the seventh through the same handler turns it on.
    expect(worldCleared(completeLevel(save, '1-X', 10), seven)).toBe(true)
  })

  it('reads the map node set by default, so the marker and the map agree', () => {
    expect(MAP_NODE_IDS).toEqual(['1-1', '1-2', '1-3', '1-4', '1-B', '1-S'])
  })
})

describe('the map reads the Baron-defeated flag', () => {
  it('marks only the Baron node as defeated once the flag is set', () => {
    const nodes = mapNodes(() => true)
    const box = { x: 0, y: 0, w: 320, h: 200 }
    const before = layoutMap(nodes, {}, box)
    expect(before.nodes.find((node) => node.id === '1-B')?.meta).not.toBe('BARON DEFEATED')

    const after = layoutMap(nodes, { baronDefeated: true }, box)
    expect(after.nodes.find((node) => node.id === '1-B')?.meta).toBe('BARON DEFEATED')
    for (const node of after.nodes) {
      if (node.id !== '1-B') expect(node.meta, node.id).not.toBe('BARON DEFEATED')
    }
  })
})
