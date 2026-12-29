import { describe, expect, it } from 'vitest'
import { findLevel, LEVEL_CATALOGUE } from './catalogue.ts'
import { MAP_NODE_IDS, mapNodes } from './map.ts'
import { resolveLevel } from './resolve.ts'
import { TEST_ROOMS, findTestRoom, isTestRoomId } from './test-rooms.ts'

describe('the test rooms', () => {
  it('loads at least the sample room', () => {
    expect(TEST_ROOMS.length).toBeGreaterThan(0)
    expect(findTestRoom('test-echo-door')).toBeDefined()
  })

  it('gives every room an id in the test namespace, exactly once', () => {
    const ids = TEST_ROOMS.map((room) => room.id)
    expect(ids).toEqual([...new Set(ids)])
    for (const id of ids) expect(isTestRoomId(id)).toBe(true)
  })

  it('gives every room rows, and a name', () => {
    for (const room of TEST_ROOMS) {
      expect(room.name).not.toBe('')
      expect(room.rows.length).toBeGreaterThan(0)
      // Every row the same width: a ragged room is a typo in the tile grid, not a level.
      const width = room.rows[0].length
      for (const row of room.rows) expect(row.length).toBe(width)
    }
  })

  it('keeps every test room off the overworld map', () => {
    expect(MAP_NODE_IDS.every((id) => !isTestRoomId(id))).toBe(true)
    expect(mapNodes(() => true).every((node) => !isTestRoomId(node.id))).toBe(true)
  })

  it('keeps every test room out of the level catalogue', () => {
    expect(LEVEL_CATALOGUE.every((level) => !isTestRoomId(level.id))).toBe(true)
  })

  it('ships the sample room as a playable grey-box: spawn, goal, one switch, one door, closed edges', () => {
    const room = findTestRoom('test-echo-door')
    expect(room).toBeDefined()
    const rows = room?.rows ?? []
    const cells = rows.join('')

    expect(rows.length).toBe(14)
    expect(cells.split('S').length - 1).toBe(1)
    expect(cells.split('F').length - 1).toBe(1)
    expect(cells.split('s').length - 1).toBe(1)
    // One door cell: the door is three tiles tall, anchored by its bottom cell alone.
    expect(cells.split('D').length - 1).toBe(1)

    for (const row of rows) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
  })

  it('resolves the piston gym from its debug id, so `?level=test-piston-gym` loads that room', () => {
    const room = findTestRoom('test-piston-gym')
    expect(room).toBeDefined()

    const resolution = resolveLevel('test-piston-gym')
    expect(resolution.kind).toBe('test')
    if (resolution.kind === 'unknown') throw new Error('test-piston-gym did not resolve')
    expect(resolution.id).toBe('test-piston-gym')
    expect(resolution.rows).toEqual(room?.rows)
    // Every interaction the gym shows is physically in the room: nineteen pistons (four of them phase
    // tiles, plus the three D5 underside stations at cols 66/69/72) and one walker.
    const joined = (room?.rows ?? []).join('')
    expect([...joined].filter((ch) => ch === 'p' || ch === 'P' || ch === 'q' || ch === 'Q')).toHaveLength(19)
    expect(joined.split('g').length - 1).toBe(1)
  })

  it('resolves the windmill gym from its debug id, so `?level=test-windmill-gym` loads that room', () => {
    const room = findTestRoom('test-windmill-gym')
    expect(room).toBeDefined()

    const resolution = resolveLevel('test-windmill-gym')
    expect(resolution.kind).toBe('test')
    if (resolution.kind === 'unknown') throw new Error('test-windmill-gym did not resolve')
    expect(resolution.id).toBe('test-windmill-gym')
    expect(resolution.rows).toEqual(room?.rows)
    // Every interaction the gym shows is physically in the room: four wheels.
    expect((room?.rows ?? []).join('').split('m').length - 1).toBe(4)
  })

  it('resolves the momentum Echo room from its debug id, so `?level=test-momentum-echo` loads it', () => {
    const room = findTestRoom('test-momentum-echo')
    expect(room).toBeDefined()

    const resolution = resolveLevel('test-momentum-echo')
    expect(resolution.kind).toBe('test')
    if (resolution.kind === 'unknown') throw new Error('test-momentum-echo did not resolve')
    expect(resolution.id).toBe('test-momentum-echo')
    expect(resolution.rows).toEqual(room?.rows)
    // The flag is what makes the room worth loading at all: without it the sim places a static Echo.
    expect(room?.echoMomentum).toBe(true)

    // One spawn, one goal, both edges closed — a run that leaves the corridor sideways would measure
    // nothing, and an Echo could only stop by expiring or meeting the room's own wall.
    const rows = room?.rows ?? []
    const cells = rows.join('')
    expect(rows.length).toBe(14)
    expect(cells.split('S').length - 1).toBe(1)
    expect(cells.split('F').length - 1).toBe(1)
    for (const row of rows) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    // The floor is unbroken from the spawn to the goal: the 30 s beat is walked, not jumped, so a
    // hole in it would make the room's own shortness a jump-distance claim instead.
    const floor = rows.slice(10)
    for (const row of floor) expect(row.split('').every((ch) => ch === '#')).toBe(true)
  })

  it('gives no other room the momentum flag', () => {
    // The Hook-Gull only locks on to a MOVING Echo; the cargo rooms and levels 2-1 to 2-4 are about riding one.
    const riding = ['test-momentum-echo', 'test-hook-gull', 'test-cargo', 'test-riding', 'test-rising', 'test-2-1', 'test-2-2', 'test-2-3', 'test-2-4', 'test-harbour-joined', 'test-ferrier', 'test-5-2', 'test-b-3']
    for (const room of TEST_ROOMS) {
      if (riding.includes(room.id)) continue
      expect(room.echoMomentum).toBeUndefined()
    }
  })

  it('resolves the rigging room from its debug id, so `?level=test-rigging` loads it', () => {
    const room = findTestRoom('test-rigging')
    expect(room).toBeDefined()
    const resolution = resolveLevel('test-rigging')
    expect(resolution.kind).toBe('test')
    if (resolution.kind === 'unknown') throw new Error('test-rigging did not resolve')
    expect(resolution.id).toBe('test-rigging')
    expect(resolution.rows).toEqual(room?.rows)
    expect(room?.artKit?.name).toBe('brasswater-harbour')
    // A low net (3), the tall net to the airship deck (9) and the far net across the gap (10).
    const rows = room?.rows ?? []
    expect(rows).toHaveLength(22)
    expect(rows[0]).toHaveLength(48)
    const cells = rows.join('')
    expect(cells.split('S').length - 1).toBe(1)
    expect(cells.split('F').length - 1).toBe(1)
    expect(cells.split('R').length - 1).toBe(22)
  })

  it('resolves the fair-warp room from its debug id: four checkpoints in x order, warp and the Echo limit', () => {
    const room = findTestRoom('test-fair-warp')
    expect(room).toBeDefined()
    const resolution = resolveLevel('test-fair-warp')
    expect(resolution.kind).toBe('test')
    if (resolution.kind === 'unknown') throw new Error('test-fair-warp did not resolve')
    expect(resolution.id).toBe('test-fair-warp')
    expect(resolution.rows).toEqual(room?.rows)
    expect(room?.warp).toBe(true)
    expect(room?.echoLimit).toBe(2)
    const rows = room?.rows ?? []
    // One spawn, one goal, and one checkpoint per part, in increasing x so the checkpoint order is
    // the play order (the sim sorts checkpoints by x).
    const cells = rows.join('')
    expect(cells.split('S').length - 1).toBe(1)
    expect(cells.split('F').length - 1).toBe(1)
    const checkpointCols: number[] = []
    rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) if (row[c] === 'C') checkpointCols.push(c)
      void r
    })
    expect(checkpointCols).toHaveLength(4)
    expect([...checkpointCols].sort((a, b) => a - b)).toEqual(checkpointCols)
    // Every edge column is closed full height.
    for (const row of rows) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
  })

  it('resolves the FISTS room from its debug id: the 1-B arena, the FISTS boss', () => {
    const room = findTestRoom('test-fists')
    expect(room).toBeDefined()
    const resolution = resolveLevel('test-fists')
    expect(resolution.kind).toBe('test')
    if (resolution.kind === 'unknown') throw new Error('test-fists did not resolve')
    expect(resolution.id).toBe('test-fists')
    expect(resolution.rows).toEqual(room?.rows)
    expect(room?.boss).toBe(true)
    expect(room?.bossId).toBe('fists')
    const rows = room?.rows ?? []
    const cells = rows.join('')
    expect(rows).toHaveLength(14)
    for (const row of rows) {
      expect(row).toHaveLength(24)
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    expect(cells.split('S').length - 1).toBe(1)
    expect(cells.split('C').length - 1).toBe(1)
    expect(cells.split('F').length - 1).toBe(1)
    // No pistons: the room is the fight's arena, nothing else.
    expect(cells.includes('p')).toBe(false)
    expect(cells.includes('q')).toBe(false)
  })

  it('resolves the ferry’s room from its debug id: three flags, two walls, Nimbus and the new boss', () => {
    const room = findTestRoom('test-ferrier')
    expect([room?.boss, room?.bossId, room?.echoMomentum, room?.echoByRunKey]).toEqual([true, 'ferry', true, true])
    expect(resolveLevel('test-ferrier').kind).toBe('test')
    const rows = room?.rows ?? []
    expect([rows.length, rows[0]?.length]).toEqual([24, 196])
    const cells = rows.join('')
    for (const [ch, count] of [['S', 1], ['C', 3], ['n', 1], ['F', 1]] as const) expect(cells.split(ch).length - 1, ch).toBe(count)
    // Level 2-B is the same room and the same ferry.
    expect(findLevel('2-B')?.bossId).toBe('ferry')
    expect(findLevel('2-B')?.rows).toEqual(rows)
    expect([findLevel('2-B')?.echoMomentum, findLevel('2-B')?.echoByRunKey, findLevel('2-B')?.music]).toEqual([true, true, 'ferrier'])
  })

  it('resolves the ox’s room from its debug id: level 4-B is the same room, kit, music and fight', () => {
    const room = findTestRoom('test-stormwright')
    expect([room?.boss, room?.bossId, room?.wallSignOnGround, room?.music]).toEqual([true, 'ox', true, 'stormwright'])
    expect(resolveLevel('test-stormwright').kind).toBe('test')
    const level = findLevel('4-B')
    expect([level?.bossId, level?.set, level?.role, level?.unlisted, level?.music, level?.wallSignOnGround]).toEqual(['ox', 'WORLD 4', 'exam', undefined, 'stormwright', true])
    expect(level?.name).toBe("THE STORMWRIGHT'S RIG")
    expect(level?.rows).toEqual(room?.rows)
    expect(level?.artKit).toEqual(room?.artKit)
    expect(level?.hero).toEqual({ x: 12 * 16, y: 12 * 16 })
    // The arena is the ox's own: a 24 x 14 room with the grate, its updraft, the fans' air and two belts.
    const rows = room?.rows ?? []
    expect([rows.length, rows[0]?.length]).toEqual([14, 24])
    const cells = rows.join('')
    for (const [ch, count] of [['S', 1], ['F', 1], ['^', 27], ['E', 44], ['>', 8], ['<', 8]] as const) expect(cells.split(ch).length - 1, ch).toBe(count)
  })

  it('resolves the Echo gym from its debug id, so `?level=test-echo-gym` loads that room', () => {
    const room = findTestRoom('test-echo-gym')
    expect(room).toBeDefined()

    const resolution = resolveLevel('test-echo-gym')
    expect(resolution.kind).toBe('test')
    if (resolution.kind === 'unknown') throw new Error('test-echo-gym did not resolve')
    expect(resolution.id).toBe('test-echo-gym')
    expect(resolution.rows).toEqual(room?.rows)
    // Every interaction the gym shows is physically in the room: one rod, two switches, two doors.
    const joined = (room?.rows ?? []).join('')
    expect(joined.split('p').length - 1).toBe(1)
    expect(joined.split('s').length - 1).toBe(2)
    expect(joined.split('D').length - 1).toBe(2)
  })
})
