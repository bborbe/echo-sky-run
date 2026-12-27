// Room 3 with the Echo key: the search that sets ghosts itself (a real momentum ghost), small and big.
// One slow file per room and search group, so that vitest's shards can run them side by side.

import { describe, expect, it } from 'vitest'
import { stepSim } from '../../game/sim.ts'
import { beamClockmaker, cmSearchStart } from '../../toolkit/clockmaker-search.ts'
import { CM_ROOM3, cm3Bob } from '../../boss/clockmaker.ts'
import { ROOM3_BEAM, ROOM3_BEAM_BIG, SEARCH_LIMIT } from './clockmaker-slow.ts'

// Room 3: the search that sets ghosts itself (the Echo key enabled, a real momentum ghost), small
// and big; no win expected. The planned way (the ghost placed on the mark, taken by the bob at
// the 242 pass, set down at the right drop at 362, warped, stomped at 391) and its one-swing-
// earlier twin are excluded: the twin (big, 241 frames) places the ghost at x 149.9 at cycle 32
// (its box 149.9..181.9 overlaps the bob's box 181.9..213.9 at cycle 90), the bob takes it at 90
// (side 1), sets it down at the right drop (350.1, 122.3) at the right turning 202, the warp is
// at 231 and the stomp at 240 (the first key-open frame). Control: the planned way alone (only
// the mark placement allowed) must be found.
describe('§ 5 point 2: room 3 with the Echo key', () => {
  type Ghost = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  const touches = (e: Ghost, b: Ghost): boolean => e.x + e.w > b.x && e.x < b.x + b.w && e.y + e.h > b.y && e.y < b.y + b.h
  const plannedWay3 = (e: Ghost): boolean => touches(e, CM_ROOM3.mark)
  const firstSwingTake = (e: Ghost): boolean => {
    for (let cf = 88; cf <= 95; cf++) if (touches(e, cm3Bob(cf))) return true
    return false
  }
  for (const grown of [false, true]) {
    const size = grown ? 'big' : 'small'
    const beam = grown ? ROOM3_BEAM_BIG : ROOM3_BEAM
    it(`slow room 3 control: the search finds the planned way by itself, ${size}`, () => {
      const kc = beamClockmaker({ room: 3, grown, maxFrames: 960, beam, echoForbidden: (e) => !plannedWay3(e) })
      console.log(`CLOCKMAKER slow room 3 control (${size}, beam ${beam}, Echo key enabled, only the mark placement allowed): ${kc.expansions} expansions, found ${kc.found}${kc.frames !== null ? ` in ${kc.frames} frames` : ''}`)
      expect(kc.found, `room 3 ${size} control: the beam finds the planned way (mark placement only)`).toBe(true)
      // The way found is the planned one: Pip warps to the ghost the bob has carried off the mark.
      const sim = cmSearchStart(3, grown)
      let warpedTo = 0
      for (const inp of kc.path!) {
        const before = sim.warpFired
        const ghostX = sim.field.echoes.at(-1)?.x ?? 0
        stepSim(sim, inp)
        if (sim.warpFired && !before && !sim.warpRefused) warpedTo = ghostX
      }
      expect(warpedTo, `room 3 ${size} control: the warp goes to the ghost right of the mark`).toBeGreaterThan(CM_ROOM3.mark.x + CM_ROOM3.mark.w)
    }, SEARCH_LIMIT)
    it(`slow room 3 search with the planned way forbidden, ${size}`, () => {
      const w = beamClockmaker({ room: 3, grown, maxFrames: 960, beam, echoForbidden: (e) => plannedWay3(e) || firstSwingTake(e) })
      console.log(`CLOCKMAKER slow room 3 search (${size}, beam ${beam}, Echo key enabled, planned way and its one-swing-earlier twin excluded): ${w.expansions} expansions, found ${w.found}${w.frames !== null ? ` in ${w.frames} frames` : ''}`)
      expect(w.found, `room 3 ${size}: no key-press way in ${w.expansions} expansions`).toBe(false)
    }, SEARCH_LIMIT)
  }
})
