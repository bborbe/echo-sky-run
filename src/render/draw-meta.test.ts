// The browser's drawing state for a level: every drawing-only field a level or test room declares in
// its metadata reaches the renderer, read in one place (`levelDrawMeta`, `src/render/draw-meta.ts`) so
// the shell and the live-level lock cannot drop a field a room declares.

import { describe, expect, it } from 'vitest'
import { findLevel, type LevelMeta } from '../levels/catalogue.ts'
import { findTestRoom } from '../levels/test-rooms.ts'
import { LEVEL_META as META_54 } from '../levels/test/test-5-4.level.ts'
import { LEVEL_META as META_51 } from '../levels/level5-1.level.ts'
import { LEVEL_DRAW_META_FIELDS, levelDrawMeta } from './draw-meta.ts'

describe('levelDrawMeta: the drawing-only metadata reaches the browser state', () => {
  it('passes every drawing-only field test-5-4 declares (roomPictures, launchStrips, jumpStrips, looks, beetleFold, gazeDeckOnly)', () => {
    const room = findTestRoom('test-5-4')
    expect(room).toBeDefined()
    const meta = levelDrawMeta('test-5-4') as unknown as Record<string, unknown>
    const raw = room as unknown as Record<string, unknown>
    // Every field the room declares must arrive unchanged.
    const declared = LEVEL_DRAW_META_FIELDS.filter((k) => raw[k] !== undefined)
    expect(declared.length, 'the room declares drawing fields').toBeGreaterThan(0)
    for (const k of declared) expect(meta[k], k).toEqual(raw[k])
    // The crown's launch mark (5-4 step 5) is the one the browser dropped: name it outright.
    expect(meta.launchStrips).toEqual(META_54.launchStrips)
    expect(meta.launchStrips).toEqual([{ firstCol: 179, lastCol: 181, floorRow: 17, dir: 'right', windowF: 32 }])
    expect(meta.roomPictures).toEqual(META_54.roomPictures)
    expect(meta.jumpStrips).toEqual(META_54.jumpStrips)
    expect(meta.looks).toEqual(META_54.looks)
    expect(meta.beetleFold).toBe(true)
    expect(meta.gazeDeckOnly).toBe(true)
  })

  it('reads the same fields from a shipped catalogue level (5-1) and a test room (test-5-3 openings)', () => {
    const level = findLevel('5-1')
    expect(level).toBeDefined()
    const meta = levelDrawMeta('5-1') as unknown as Record<string, unknown>
    const raw = level as unknown as Record<string, unknown>
    for (const k of LEVEL_DRAW_META_FIELDS) expect(meta[k], k).toEqual(raw[k])
    // 5-1's own glass cases still arrive.
    expect(meta.glassCases).toEqual(META_51.glassCases)
    // A test room's openings (test-5-3's window) read the same way.
    expect(levelDrawMeta('test-5-3').openings).toEqual([{ fromCol: 82, toCol: 82, fromRow: 37, toRow: 40 }])
    // A catalogue LevelMeta declares the same drawing fields: 5-4 as a catalogue level reads them the same.
    const asCatalogue: Pick<LevelMeta, 'roomPictures' | 'launchStrips' | 'jumpStrips' | 'beetleFold' | 'gazeDeckOnly'> = {
      roomPictures: META_54.roomPictures,
      launchStrips: META_54.launchStrips,
      jumpStrips: META_54.jumpStrips,
      beetleFold: true,
      gazeDeckOnly: true,
    }
    expect(asCatalogue.launchStrips).toEqual(META_54.launchStrips)
    expect(asCatalogue.roomPictures).toEqual(META_54.roomPictures)
  })

  it('keeps the other levels unchanged: 5-1 has no launch strips, room pictures or openings, and no beetle fold cue', () => {
    const f = levelDrawMeta('5-1')
    expect(f.launchStrips).toBeUndefined()
    expect(f.roomPictures).toBeUndefined()
    expect(f.openings).toBeUndefined()
    expect(f.beetleFold).toBeUndefined()
    expect(f.gazeDeckOnly).toBeUndefined()
    expect(levelDrawMeta('no-such-level').launchStrips).toBeUndefined()
  })
})

describe('the bonus levels and their accepted rooms draw the same', () => {
  it('gives B-1 and B-2 the same drawing data as test-b-1 and test-b-2, the Echo Goggles badge included', () => {
    for (const [levelId, roomId] of [
      ['B-1', 'test-b-1'],
      ['B-2', 'test-b-2'],
    ] as const) {
      expect(findLevel(levelId), levelId).toBeDefined()
      expect(findTestRoom(roomId), roomId).toBeDefined()
      expect(levelDrawMeta(levelId), levelId).toEqual(levelDrawMeta(roomId))
    }
    // B-2 declares the Echo Goggles, so the level and its room both draw the badge; B-1 declares none.
    expect(levelDrawMeta('B-2').goggles).toBe(true)
    expect(levelDrawMeta('test-b-2').goggles).toBe(true)
    expect(levelDrawMeta('B-1').goggles).toBe(false)
    expect(levelDrawMeta('test-b-1').goggles).toBe(false)
    // 1-S is the other goggles level; and the rule stays narrow: no other room or level gets the badge.
    expect(levelDrawMeta('1-S').goggles).toBe(true)
    for (const id of ['1-1', '2-1', 'test-5-4', 'test-momentum-echo']) {
      expect(levelDrawMeta(id).goggles, id).toBe(false)
    }
  })
})
