// 5-3's 4b fence: the Echo-assisted crest bypass and its closure, replayed from the room's normal
// entry on both geometries, small and grown Pip.
//
// On the old 35ea3bfc fence (top row 30, 8 tiles above the deck) the way is: jump the deck gap, leave
// the Echo at the crest beside the fence (col 134), spring onto the Echo, spring from it onto the fence
// top, then jump over the gap to the exit ledge (col 145) and run to the flag — no Chaser, no pendulum.
// On the raised fence (top row 18, 20 tiles above the deck, as step 1's and step 5's) the same inputs
// clear the gap but not the fence: Pip lands back at its foot, still in room 6, unhurt.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import {
  rules,
  play,
  runTo,
  settle,
  jump,
  forceTier,
  type Move,
  room0Plan,
  room1Plan,
  room2Plan,
  room3Plan,
  room4Plan,
  room5Plan,
} from './test-5-3-player.ts'
import { LEVEL_ROWS, ROOM_5_3_COLS as C } from './test-5-3.level.ts'

/** The old 35ea3bfc 4b fence: everything above row 30 at col 136 was open air. */
const OLD_ROWS = LEVEL_ROWS.map((row, r) => (r < 30 ? row.slice(0, 136) + '.' + row.slice(137) : row))

/** The normal way in to room 6 on the given map: the six rooms before it, as `toRoom6` does on the map. */
function enterRoom6(rows: readonly string[], grown: boolean): ReturnType<typeof createSim> {
  const sim = createSim(parseLevel(rows), NO_ASSISTS, rules)
  if (grown) forceTier(sim, true)
  const steps: readonly [readonly Move[], number][] = [
    [room0Plan(), 1],
    [room1Plan(), 2],
    [room2Plan(), 3],
    [room3Plan(), 4],
    [room4Plan(), 5],
    [room5Plan(), 6],
  ]
  for (const [plan, room] of steps) {
    play(sim, plan, { cap: 2500, stop: (s) => s.echoRoom >= room || s.deaths > 0 })
    forceTier(sim, grown)
  }
  return sim
}

/** The known crest-Echo inputs: over the hole, Echo at the crest beside the fence, two springs, the ledge. */
function crestPlan(): Move[] {
  return [
    runTo(2072, 1, false),
    jump(1, { hold: 30, sprint: true }),
    runTo(2150, -1, false),
    settle(2150),
    jump(0, { hold: 30, echoAt: 22, sprint: true }),
    jump(1, { hold: 10, dirTo: 20, sprint: true }),
    jump(1, { hold: 30, sprint: true }),
    runTo(C.checkpoint4b.col * TILE + 8, 1, true),
  ]
}

describe('the 4b crest-Echo bypass is closed by the raised fence', () => {
  it('replays the crest-Echo way: on the old 35ea3bfc fence it clears 4b small and grown; on the raised fence it does not', () => {
    for (const grown of [false, true]) {
      const old = enterRoom6(OLD_ROWS, grown)
      expect([old.echoRoom, old.deaths], `old map: at the room 6 entry, grown=${grown}`).toEqual([6, 0])
      play(old, crestPlan(), { cap: 2000, stop: (s) => s.echoRoom >= 7 || s.deaths > 0 })
      expect([old.echoRoom, old.deaths], `old map grown=${grown}: the crest-Echo way clears 4b`).toEqual([7, 0])

      const raised = enterRoom6(LEVEL_ROWS, grown)
      expect([raised.echoRoom, raised.deaths], `raised map: at the room 6 entry, grown=${grown}`).toEqual([6, 0])
      play(raised, crestPlan(), { cap: 2000, stop: (s) => s.echoRoom >= 7 || s.deaths > 0 })
      expect([raised.echoRoom, raised.deaths], `raised map grown=${grown}: the crest-Echo way cannot clear 4b`).toEqual([6, 0])
    }
  })

  it('keeps the crest-Echo inputs real: the Echo is placed and stood on, and the old fence top is reached', () => {
    const sim = enterRoom6(OLD_ROWS, true)
    let stoodOnEcho = false
    let stoodOnFence = false
    play(sim, crestPlan(), {
      cap: 2000,
      stop: (s) => s.echoRoom >= 7 || s.deaths > 0,
      watch: (s) => {
        if (s.field.echoes.some((e) => s.player.grounded && Math.abs(e.y - (s.player.y + s.player.h)) < 0.6)) stoodOnEcho = true
        if (s.player.grounded && Math.abs(s.player.y + s.player.h - 30 * TILE) < 1) stoodOnFence = true
      },
    })
    expect(stoodOnEcho, 'Pip stood on the Echo at the crest').toBe(true)
    expect(stoodOnFence, 'Pip stood on the old fence top (row 30)').toBe(true)
    expect(sim.echoRoom).toBe(7)
  })

  it('never touches the pendulum blow: the crest-Echo way clears 4b on the old fence without being thrown', () => {
    const sim = enterRoom6(OLD_ROWS, false)
    let blew = false
    play(sim, crestPlan(), {
      cap: 2000,
      stop: (s) => s.echoRoom >= 7 || s.deaths > 0,
      watch: (s) => {
        if (s.thrown) blew = true
      },
    })
    expect([sim.echoRoom, sim.deaths]).toEqual([7, 0])
    expect(blew, 'no pendulum blow on the crest-Echo way').toBe(false)
  })
})
