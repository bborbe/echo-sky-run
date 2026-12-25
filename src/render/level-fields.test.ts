// The browser's drawing state for a level: every drawing-only field a level or test room declares in
// its metadata reaches the renderer. The read lives in one function (`levelDrawFields`) so a field a
// room declares cannot be dropped by a lookup that only knows shipped levels, and so the assembly is
// a unit test rather than a line in the DOM shell.

import { describe, expect, it } from 'vitest'
import { findLevel } from '../levels/catalogue.ts'
import { findTestRoom } from '../levels/test-rooms.ts'
import { LEVEL_META as META_54 } from '../levels/test/test-5-4.level.ts'
import { LEVEL_META as META_51 } from '../levels/level5-1.level.ts'
import { levelDrawFields, LEVEL_DRAW_FIELDS } from './level-fields.ts'

describe('levelDrawFields: the drawing-only metadata reaches the browser state', () => {
  it('passes every drawing-only field test-5-4 declares (roomPictures, launchStrips, jumpStrips, looks, beetleFold)', () => {
    const room = findTestRoom('test-5-4')
    expect(room).toBeDefined()
    const fields = levelDrawFields(room) as unknown as Record<string, unknown>
    const meta = room as unknown as Record<string, unknown>
    // Every field the room declares must arrive unchanged.
    const declared = LEVEL_DRAW_FIELDS.filter((k) => meta[k] !== undefined)
    expect(declared.length, 'the room declares drawing fields').toBeGreaterThan(0)
    for (const k of declared) expect(fields[k], k).toEqual(meta[k])
    // The crown's launch mark (5-4 step 5) is the one the browser dropped: name it outright.
    expect(fields.launchStrips).toEqual(META_54.launchStrips)
    expect(fields.launchStrips).toEqual([{ firstCol: 179, lastCol: 181, floorRow: 17, dir: 'right', windowF: 32 }])
    expect(fields.roomPictures).toEqual(META_54.roomPictures)
    expect(fields.jumpStrips).toEqual(META_54.jumpStrips)
    expect(fields.looks).toEqual(META_54.looks)
    expect(fields.beetleFold).toBe(true)
  })

  it('reads the same fields from a shipped catalogue level (5-1) and from a plain meta object (5-4 as a catalogue level)', () => {
    const level = findLevel('5-1')
    expect(level).toBeDefined()
    const fields = levelDrawFields(level) as unknown as Record<string, unknown>
    const meta = level as unknown as Record<string, unknown>
    for (const k of LEVEL_DRAW_FIELDS) expect(fields[k], k).toEqual(meta[k])
    // A catalogue-shaped meta with 5-4's own pictures and strips reads them all.
    const asCatalogue = { ...META_54 } as unknown as Parameters<typeof levelDrawFields>[0]
    const f54 = levelDrawFields(asCatalogue) as unknown as Record<string, unknown>
    expect(f54.launchStrips).toEqual(META_54.launchStrips)
    expect(f54.roomPictures).toEqual(META_54.roomPictures)
    expect(f54.jumpStrips).toEqual(META_54.jumpStrips)
    expect(f54.looks).toEqual(META_54.looks)
    // A test room's openings (test-5-3's window) read the same way.
    const room53 = findTestRoom('test-5-3')
    expect(levelDrawFields(room53).openings).toEqual(room53?.openings)
    expect(levelDrawFields(room53).openings).toEqual([{ fromCol: 82, toCol: 82, fromRow: 37, toRow: 40 }])
  })

  it('keeps the other levels unchanged: 5-1 has no launch strips, room pictures or openings, and no beetle fold cue', () => {
    const f = levelDrawFields(findLevel('5-1'))
    expect(f.launchStrips).toBeUndefined()
    expect(f.roomPictures).toBeUndefined()
    expect(f.openings).toBeUndefined()
    expect(f.beetleFold).toBeUndefined()
    expect(levelDrawFields(undefined).launchStrips).toBeUndefined()
    // 5-1's own glass cases still arrive.
    expect(f.glassCases).toEqual(META_51.glassCases)
  })
})
