// Room 2 with the Echo key: the beam search that sets the ghosts itself (a real momentum ghost),
// small, with the planned way forbidden. One slow file per room and search group, so that vitest's
// shards can run them side by side.

import { describe, expect, it } from 'vitest'
import { beamClockmaker } from '../../toolkit/clockmaker-search.ts'
import { ROOM2_BEAM, SEARCH_LIMIT } from './clockmaker-slow.ts'

// Room 2, key presses only: the Echo key enabled, a real momentum ghost (vx 1.25 walk, 2.25 small
// sprint), small; no win expected.
describe('§ 5 point 2: room 2 with the Echo key', () => {
  it('slow room 2 search with the planned way forbidden, small', () => {
    // Stepping-stone check: never on his ghost within 48 px of the tray; no win expected.
    const w = beamClockmaker({ room: 2, grown: false, maxFrames: 960, beam: ROOM2_BEAM, steppingOnly: true })
    console.log(`CLOCKMAKER slow room 2 search (small, beam ${ROOM2_BEAM}, Echo key enabled, planned way forbidden): ${w.expansions} expansions, found ${w.found}${w.frames !== null ? ` in ${w.frames} frames` : ''}`)
    expect(w.found, `room 2 small: no key-press stepping-stone way in ${w.expansions} expansions`).toBe(false)
  }, SEARCH_LIMIT)
})
