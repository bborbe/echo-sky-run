// Room 3: the beam search without a ghost, small and big. One slow file per room and search group,
// so that vitest's shards can run them side by side.

import { describe, expect, it } from 'vitest'
import type { ClockmakerRoomId } from '../../boss/clockmaker.ts'
import { beamClockmaker, replayClockmaker } from '../../toolkit/clockmaker-search.ts'
import { BEAM, SEARCH_LIMIT } from './clockmaker-slow.ts'

describe('§ 5 point 2: random runs without a ghost and the beam search on the new maps', () => {
  for (const room of [3] as readonly ClockmakerRoomId[]) {
    for (const grown of [false, true]) {
      const size = grown ? 'big' : 'small'

      it(`slow room ${room} search without a ghost, ${size}`, () => {
        const r = beamClockmaker({ room, grown, maxFrames: 960, beam: BEAM, noEcho: true, plainScore: true })
        console.log(`CLOCKMAKER slow room ${room} search (${size}, no ghost, beam ${BEAM}): ${r.expansions} expansions, found ${r.found}${r.frames !== null ? ` in ${r.frames} frames` : ''}, states ${r.states}`)
        if (r.found && r.path !== null) {
          expect(replayClockmaker(room, grown, r.path), `room ${room}: a found way replays`).toBe(true)
          console.log(`CLOCKMAKER slow room ${room} search win (${size}): ${r.path.length} frames; keys ${JSON.stringify(r.path.map((i) => `${i.left ? 'L' : i.right ? 'R' : '-'}${i.jump ? (i.jumpPressed ? 'J' : 'j') : ''}${i.sprint ? 'S' : ''}${i.echoPressed ? 'E' : ''}${i.echoHeldF ? 'H' + i.echoHeldF : ''}`))}`)
        }
        expect(r.found, `room ${room} ${size}: no ghostless way in ${r.expansions} expansions`).toBe(false)
      }, SEARCH_LIMIT)
    }
  }
})
