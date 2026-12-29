// B-1 "never stuck": from every place where Pip can stand (small and big), a witness run on the real
// simulation, the Echo key never pressed, ends at a lamp, at the exit or in a death; after a death the
// respawn is played for real and the run goes on from it until he stands at the flag ground and
// reaches a lamp or the exit. A place without a witness gets an exhaustive search of its own (rounded
// states, the enemies in the key): only a place with no way out is listed, by col,row,height.
// The control: a copy of the rows with a 1-wide, 6-deep pit (deeper than a full jump, no way out, no
// death) must be flagged. The fallback search follows a death through the respawn like the seeded runs
// do, and ends at the place's own room's lamp or the exit, never at an earlier room's lamp.

import { describe, expect, it } from 'vitest'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'
import { noEchoWorld, roomAt, roomEnemyFilter, searchNoEcho, standingPlaces, startAtPlace, touchesRoomLamp, witnessFor } from '../../toolkit/no-echo-ways.ts'

const rules = flagRules(LEVEL_META as never)
const glassCases = (LEVEL_META as { glassCases?: readonly { col: number; row: number; cols: number; rows: number }[] }).glassCases ?? []
const world = noEchoWorld(LEVEL_ROWS, rules, glassCases)

describe('B-1 never stuck: a witness from every standing place, small and big', () => {
  it('every standing place (small and big) has a witness run to a lamp, the exit, or a death that respawns to the exit', () => {
    const places = standingPlaces(world, 0, world.map.cols - 1)
    const unwitnessed: { col: number; row: number; height: 14 | 26 }[] = []
    const via = { lamp: 0, exit: 0, death: 0 }
    for (const place of places) {
      const r = witnessFor(world, place, roomAt(world, place.col))
      if (r.witnessed) via[r.via!]++
      else unwitnessed.push({ ...place })
    }
    process.stdout.write(
      `B-1 never stuck: ${places.length} places, witnessed ${places.length - unwitnessed.length} (lamp ${via.lamp}, exit ${via.exit}, death ${via.death}); unwitnessed ${unwitnessed.length}\n`,
    )
    // A place without a witness gets an exhaustive search of its own: only a place with no way out is stuck.
    const stuck: string[] = []
    for (const p of unwitnessed) {
      const room = roomAt(world, p.col)
      const r = searchNoEcho({
        starts: [startAtPlace(world, p, room)],
        target: (s) => touchesRoomLamp(world, s) || (room >= world.rooms.length - 1 ? s.goalReached : s.echoRoom > room),
        keyEnemies: roomEnemyFilter(world, room),
        followDeaths: true,
        maxStates: 300_000,
        maxMs: 120_000,
      })
      if (!r.found) stuck.push(`${p.col},${p.row},${p.height}${r.exhausted ? '' : ` (unfinished ${r.unfinished ?? '-'}, ${r.states} states)`}`)
    }
    expect(stuck, 'places with no way out (col,row,height)').toEqual([])
  }, 20 * 60_000)

  it('control: a 1-wide, 6-deep pit with no way out and no death is flagged stuck', () => {
    const rows = LEVEL_ROWS.map((r, i) => (i >= 14 && i <= 19 ? r.slice(0, 5) + '.' + r.slice(6) : r))
    const ctrl = noEchoWorld(rows, rules, glassCases)
    for (const height of [14, 26] as const) {
      const place = { col: 5, row: 20, height }
      const w = witnessFor(ctrl, place, roomAt(ctrl, place.col))
      expect(w.witnessed, `control place ${place.col},${place.row},${height}: no witness`).toBe(false)
      const r = searchNoEcho({
        starts: [startAtPlace(ctrl, place, roomAt(ctrl, place.col))],
        target: (s) => touchesRoomLamp(ctrl, s),
        keyEnemies: roomEnemyFilter(ctrl, roomAt(ctrl, place.col)),
        followDeaths: true,
        maxStates: 50_000,
        maxMs: 60_000,
      })
      expect(r.found, `control place ${place.col},${place.row},${height}: no way out`).toBe(false)
      expect(r.exhausted, `control place ${place.col},${place.row},${height}: search exhausted`).toBe(true)
    }
  })

  it('control: the fallback search follows a death through the respawn — a ledge whose only way on is a fall to the death and the respawn at the spawn', () => {
    // A wall (col 6, five tiles) seals the ledge (col 8) from the spawn side; the hole at col 7 drops out
    // of the map (a pit death), the respawn is the spawn (col 1) and the goal F stands at col 4.
    const rows = ['......#...', '......#...', '......#...', '.S..F.#...', '#####.#.#.']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const starts = [startAtPlace(ctrl, { col: 8, row: 4, height: 14 }, 0)]
    const followed = searchNoEcho({ starts, target: (s) => s.goalReached, followDeaths: true, maxStates: 50_000, maxMs: 30_000 })
    expect(followed.found, `death followed through the respawn: ${JSON.stringify({ found: followed.found, unfinished: followed.unfinished, states: followed.states })}`).toBe(true)
    expect(followed.unfinished).toBeNull()
    const stopped = searchNoEcho({ starts, target: (s) => s.goalReached, followDeaths: false, maxStates: 50_000, maxMs: 30_000 })
    expect(stopped.found, 'without following deaths the ledge has no way on').toBe(false)
    expect(stopped.exhausted).toBe(true)
  })
})
