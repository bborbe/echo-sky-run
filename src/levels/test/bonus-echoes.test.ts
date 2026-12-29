// SC1: the four bonus levels exist, each on a new Echo combination. The bonus set's four level
// modules (the plain rooms test-b-1 to test-b-4) each declare their Echo properties in `LEVEL_META`
// (`echoes: readonly string[]`, named as the bonus plan page lists them) with at least two entries;
// no declared pair repeats a pair any level in an earlier set uses; and every declared property is
// really used by the level's own room or machine data, so a bare declaration fails.

import { describe, expect, it } from 'vitest'
import { groupBySet, LEVEL_CATALOGUE } from '../catalogue.ts'
import { TEST_ROOMS, type TestRoomEntry } from '../test-rooms.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { findForceZones } from '../../game/forces.ts'

/** The bonus set's four level modules: the plain rooms, `test-b-1` to `test-b-4`. */
const BONUS: readonly TestRoomEntry[] = TEST_ROOMS.filter((room) => /^test-b-[1-4]$/.test(room.id))

/** The four pairs the bonus plan page lists: B-1 Two lamps + Conveyor, B-2 Goggles + Water, B-3 Goggles + Momentum, B-4 Warp + Saw. */
const PLANNED: Readonly<Record<string, readonly string[]>> = {
  'test-b-1': ['two-lamps', 'conveyor'],
  'test-b-2': ['goggles', 'water'],
  'test-b-3': ['goggles', 'momentum'],
  'test-b-4': ['warp', 'saw'],
}

/** What a level's own room and machine data really uses, by the names the plan page gives. */
function usedBy(meta: { readonly goggles?: unknown; readonly echoMomentum?: boolean; readonly warp?: boolean; readonly echoRooms?: readonly { readonly echoes?: number | null; readonly lamps?: readonly unknown[] | null }[]; readonly rows: readonly string[] }): Set<string> {
  const kinds = new Set(findForceZones(parseLevel(meta.rows)).map((zone) => zone.kind))
  const used = new Set<string>()
  if (meta.goggles !== undefined) used.add('goggles')
  if (meta.echoMomentum === true) used.add('momentum')
  if (meta.warp === true) used.add('warp')
  if (kinds.has('conveyor')) used.add('conveyor')
  if (kinds.has('water') || kinds.has('flowing-water')) used.add('water')
  if (kinds.has('saw-blade')) used.add('saw')
  if ((meta.echoRooms ?? []).some((room) => (room.echoes ?? 1) >= 2 && (room.lamps?.length ?? 0) >= 2)) used.add('two-lamps')
  return used
}

const declared = (room: TestRoomEntry): readonly string[] => room.echoes ?? []

describe('SC1: the bonus set holds four levels, each on a new Echo combination', () => {
  it('four bonus level modules, each declaring its echoes with at least two entries, the plan page\'s pairs', () => {
    expect(BONUS.map((room) => room.id)).toEqual(['test-b-1', 'test-b-2', 'test-b-3', 'test-b-4'])
    for (const room of BONUS) {
      expect(Array.isArray(room.echoes), `${room.id} declares echoes`).toBe(true)
      expect(declared(room).length, `${room.id}: at least two entries`).toBeGreaterThanOrEqual(2)
      expect([...declared(room)].sort(), `${room.id}: the plan page's pair`).toEqual([...PLANNED[room.id]!].sort())
    }
  })

  it('every declared property is really used by the level\'s own room or machine data; a bare declaration fails', () => {
    for (const room of BONUS) {
      const used = usedBy(room)
      for (const prop of declared(room)) expect(used.has(prop), `${room.id}: ${prop} is used by its own data`).toBe(true)
    }
    // Control: the same room with its data taken away (no goggles, no momentum, no warp, no echo
    // rooms, no belt, water or saw tile) fails the check: a bare declaration is not enough.
    const first = BONUS[0]!
    const bare = {
      goggles: undefined,
      echoMomentum: undefined,
      warp: undefined,
      echoRooms: undefined,
      rows: first.rows.map((row) => row.replace(/[<>z{}~]/g, '.')),
    }
    const used = usedBy(bare)
    for (const prop of declared(first)) expect(used.has(prop), `bare declaration: ${prop} is not used`).toBe(false)
  })

  it('no bonus combination repeats a combination any level in an earlier set uses', () => {
    const earlier = groupBySet(LEVEL_CATALOGUE).filter((group) => group.set !== 'BONUS WORLD')
    expect(earlier.length, 'the earlier sets are the live catalogue').toBeGreaterThan(0)
    for (const group of earlier) {
      for (const level of group.levels) {
        const used = usedBy(level)
        for (const room of BONUS) {
          const echoes = declared(room)
          const repeats = echoes.length > 0 && echoes.every((prop) => used.has(prop))
          expect(repeats, `${room.id} ${echoes.join('+')} repeats ${level.id} (${group.set}: ${[...used].join(', ')})`).toBe(false)
        }
      }
    }
  })
})
