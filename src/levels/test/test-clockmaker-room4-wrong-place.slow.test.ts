// Room 4: the beam search with a ghost left at a wrong place, small and big. One slow file per room
// and search group, so that vitest's shards can run them side by side.

import { describe, expect, it } from 'vitest'
import { stepSim } from '../../game/sim.ts'
import { clockmakerField } from './test-clockmaker-player.ts'
import { beamClockmaker, cmPlaceGhost, cmSearchStart } from '../../toolkit/clockmaker-search.ts'
import { BEAM, SEARCH_LIMIT, WORKING_SEEDS, WRONG_PLACES } from './clockmaker-slow.ts'

describe('§ 5 point 2: random runs without a ghost and the beam search on the new maps', () => {
  for (const room of [4] as readonly (1 | 2 | 4)[]) {
    for (const grown of [false, true]) {
      const size = grown ? 'big' : 'small'


      for (const [gx, gy] of WORKING_SEEDS[room]) {
        it(`slow room ${room} working seed beside a wrong place at ${gx},${gy}, ${size}`, () => {
          const start = cmSearchStart(room, grown)
          expect(cmPlaceGhost(start, gx, gy), `room ${room}: working seed at ${gx},${gy} placed`).toBe(true)
          expect(start.field.echoes[0]?.pullFromX, `room ${room}: the working seed is pulled into the mouth`).toBeDefined()
          const beam = grown ? Math.max(1, Math.ceil(BEAM / 4)) : BEAM
          const w = beamClockmaker({ room, grown, maxFrames: 960, beam, noEcho: true, start, plainScore: true })
          const tag = `room ${room} search (${size}, beam ${beam}, working seed at ${gx},${gy}, no new ghost)`
          console.log(`CLOCKMAKER slow ${tag}: ${w.expansions} expansions, found ${w.found}${w.frames !== null ? ` in ${w.frames} frames` : ''}`)
          if (w.found && w.path !== null) {
            const replay = cmSearchStart(room, grown)
            cmPlaceGhost(replay, gx, gy)
            for (const inp of w.path) stepSim(replay, inp)
            expect(replay.goalReached || clockmakerField(replay).state.roomWon, `room ${room}: the working-seed way replays`).toBe(true)
          }
          expect(w.found, `${tag}: a working seed beside a wrong place wins`).toBe(true)
        }, SEARCH_LIMIT)
      }
      for (const [gx, gy] of WRONG_PLACES[room]) {
        it(`slow room ${room} search with a ghost left at ${gx},${gy}, ${size}`, () => {
          const start = cmSearchStart(room, grown)
          expect(cmPlaceGhost(start, gx, gy), `room ${room}: wrong-place ghost at ${gx},${gy} placed`).toBe(true)
          // Small at full size; big at a quarter of the beam (a quarter of the expansions): the
          // laptop time budget, and the small Pip is the binding one.
          const beam = grown ? Math.max(1, Math.ceil(BEAM / 4)) : BEAM
          const w = beamClockmaker({ room, grown, maxFrames: 960, beam, noEcho: true, start, plainScore: true })
          const tag = `room ${room} search (${size}, beam ${beam}, ghost at ${gx},${gy}, no new ghost)`
          console.log(`CLOCKMAKER slow ${tag}: ${w.expansions} expansions, found ${w.found}${w.frames !== null ? ` in ${w.frames} frames` : ''}`)
          if (w.found && w.path !== null) {
            const replay = cmSearchStart(room, grown)
            cmPlaceGhost(replay, gx, gy)
            for (const inp of w.path) stepSim(replay, inp)
            const won = replay.goalReached || clockmakerField(replay).state.roomWon
            console.log(`CLOCKMAKER slow ${tag} win: ${w.path.length} frames, replay won ${won} at cycle ${clockmakerField(replay).state.wonF}`)
            expect(won, `room ${room}: a wrong-place way replays`).toBe(true)
          }
          // Room 2, (200,100): the first map had a way with this standing ghost (small, 251 frames). The
          // key 8 px further right and the low passage over the pit (CM2_PASSAGE) closed it.
          expect(w.found, `${tag}: a wrong-place ghost never wins`).toBe(false)
        }, SEARCH_LIMIT)
      }
    }
  }
})
