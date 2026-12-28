// Room 2 with the Echo key: the beam search that sets the ghosts itself (a real momentum ghost),
// big. One slow file per room and search group, so that vitest's shards can run them side by side.

import { describe, expect, it } from 'vitest'
import { beamClockmaker } from '../../toolkit/clockmaker-search.ts'
import { ROOM2_BEAM, SEARCH_LIMIT } from './clockmaker-slow.ts'

// Room 2, key presses only: the Echo key enabled, a real momentum ghost (vx 1.25 walk, 3.00 big
// sprint), big; the planned way found by the beam itself.
describe('§ 5 point 2: room 2 with the Echo key', () => {
  it('slow room 2 known positive: the search finds the planned way by itself, big', () => {
    // The ghost left with a real momentum speed, Pip riding it beside the cart. For small Pip a beam
    // of 2000 loses this way, 6000 keeps it. (That the way found is the ride follows from the
    // forbidden test: with the ride forbidden the same search finds nothing.)
    const kp = beamClockmaker({ room: 2, grown: true, maxFrames: 960, beam: ROOM2_BEAM })
    console.log(`CLOCKMAKER slow room 2 known positive (big, beam ${ROOM2_BEAM}, Echo key enabled): ${kp.expansions} expansions, found ${kp.found}${kp.frames !== null ? ` in ${kp.frames} frames` : ''}`)
    expect(kp.found, `room 2 big known positive: the beam finds the planned way by itself`).toBe(true)
  }, SEARCH_LIMIT)
})
