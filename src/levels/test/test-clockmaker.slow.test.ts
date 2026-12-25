// The Clockmaker model's slow proofs (§ 5 points 1 to 4), cut room by room so each part has its own
// log. Env knobs for a small timing sample:
//   CM_RUNS (default 1500)  random runs per room, per size where it says small and big
//   CM_SEARCH (default 1500) search expansions per room
//   CM_STANDING (default 100) standing runs per room and size
//   CM_PHASES (default 10)   late-player phases per room and size
//
// The search (`src/toolkit/clockmaker-search.ts`) is the seeded random-key search with the Echo key
// enabled; its random jumps include coyote-time jumps, and the physics includes walls, the
// full-height barriers and the pit edges (where Codex found the ways the first checks missed).

import { describe, expect, it } from 'vitest'
import { stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import {
  clockmakerField,
  key,
  playClockmaker,
  room1Plan,
  room2Plan,
  room3Plan,
  room4EntrancePlan,
  room4Plan,
  startClockmakerRoom,
} from './test-clockmaker-player.ts'
import { beamClockmaker, cmPlaceGhost, cmSearchStart, randomClockmakerRun, replayClockmaker } from '../../toolkit/clockmaker-search.ts'
import { CM_ROOM1, CM_ROOM2, CM_ROOM3, CM_ROOM4, type ClockmakerRoomId } from '../../boss/clockmaker.ts'

const RUNS = Number(process.env.CM_RUNS ?? 20000)
// The known positive (old maps of 3d7756d7, beam 1200, no ghost): room 2 needed 3,761,295 expansions.
const KNOWN_POSITIVE = 3_761_295
const SEARCH_TARGET = Math.max(200_000, 20 * KNOWN_POSITIVE)
const BEAM = Number(process.env.CM_BEAM ?? Math.ceil(SEARCH_TARGET / (960 * 12)))
const STANDING = Number(process.env.CM_STANDING ?? 100)
const PHASES = [0, 48, 96, 144, 192, 240, 288, 336, 384, 432] as const
const PHASE_COUNT = Math.min(Number(process.env.CM_PHASES ?? 10), PHASES.length)
const ROOMS: readonly ClockmakerRoomId[] = [1, 2, 3, 4]

/** The plan for a room acting 36 f (0.6 s) late after its first cue at or after the start phase. */
function latePlan(room: ClockmakerRoomId, phase: number): (sim: SimState, f: number) => SimInput | null {
  const late = phase + 36
  if (room === 1) return room1Plan({ actAt: 216, actCycle: late <= 180 ? 0 : 1 })
  if (room === 2) return room2Plan({ actAt: 276, actCycle: late <= 240 ? 0 : 1 })
  if (room === 3) return room3Plan({ placeAt: 322, actCycle: phase <= 242 ? 0 : 1, warpDelay: 36 })
  return room4Plan({ actAt: 216, actCycle: late <= 180 ? 0 : 1 })
}

describe('§ 5 point 1: the way through works in at least 6 of 10 cycle phases, 0.6 s late, small and big', () => {
  for (const room of ROOMS) {
    it(`slow room ${room} late`, () => {
      for (const grown of [false, true]) {
        let wins = 0
        const fails: string[] = []
        for (const phase of PHASES.slice(0, PHASE_COUNT)) {
          const sim = startClockmakerRoom(room, grown, phase)
          const r = playClockmaker(sim, latePlan(room, phase), { cap: 2800 })
          if (r.won && r.deaths === 0) wins += 1
          else fails.push(`phase ${phase}: won ${r.won} deaths ${r.deaths} frames ${r.frames} x ${sim.player.x.toFixed(1)} cycle ${clockmakerField(sim).state.cycleF}`)
        }
        console.log(`CLOCKMAKER slow room ${room} late (${grown ? 'big' : 'small'}): ${wins} of ${PHASE_COUNT} phases win${fails.length > 0 ? ' — fails: ' + fails.join('; ') : ''}`)
        if (PHASE_COUNT === PHASES.length) expect(wins, `room ${room} grown ${grown}: at least 6 of 10 phases`).toBeGreaterThanOrEqual(6)
      }
    }, 900_000)
  }
})

describe('known positive: the search finds the old ghostless ways on the pre-review maps', () => {
  it('known positive old maps', () => {
    // The old room 1 route, scripted, on the old geometry: a check that the route itself still wins.
    {
      const sim = cmSearchStart(1, false, 0, true)
      for (let f = 0; f < 420 && !sim.goalReached; f++) {
        const press = f === 80 || f === 169 || f === 250 || f === 290
        const hold = (f >= 80 && f < 92) || (f >= 169 && f < 181) || (f >= 250 && f < 280) || (f >= 290 && f < 320)
        const inp = f >= 290 ? key(-1, hold, press, true) : f >= 240 ? key(1, hold, press, true) : f >= 98 ? key(0, hold, press, true) : key(1, hold, press, true)
        stepSim(sim, inp)
      }
      console.log(`CLOCKMAKER old room 1 scripted route: won ${sim.goalReached} at cycle ${clockmakerField(sim).state.wonF} x ${sim.player.x.toFixed(1)}`)
    }
    for (const room of (process.env.CM_ONLY !== undefined ? [Number(process.env.CM_ONLY)] : [1, 2]) as readonly (1 | 2)[]) {
      const r = beamClockmaker({ room, grown: false, maxFrames: 960, beam: 1200, noEcho: true, old: true })
      console.log(`CLOCKMAKER known positive room ${room} (old map, no ghost, beam): found ${r.found} in ${r.frames} frames after ${r.expansions} expansions, states ${r.states}`)
      if (r.found && r.path !== null) {
        const rs = cmSearchStart(room, false, 0, true)
        let d = 0
        for (const inp of r.path) {
          stepSim(rs, inp)
          d = rs.deaths
        }
        console.log(`CLOCKMAKER known positive room ${room} replay: goal ${rs.goalReached} won ${clockmakerField(rs).state.roomWon} x ${rs.player.x.toFixed(1)} y ${rs.player.y.toFixed(1)} deaths ${d} frames ${rs.frames}`)
        expect(replayClockmaker(room, false, r.path, 0, true), `old room ${room}: the found way replays`).toBe(true)
        console.log(`CLOCKMAKER known positive room ${room} path: ${r.path.length} frames`)
      }
      expect(r.found, `old room ${room}: the search must find the old ghostless way by itself`).toBe(true)
    }
  }, 900_000)
})

describe('§ 5 point 2: random runs without a ghost and the beam search on the new maps', () => {
  for (const room of ROOMS) {
    it(`slow room ${room} random`, () => {
      // Without a ghost: the Echo key is never pressed. Half the seeds favour coyote and edge jumps.
      const half = Math.floor(RUNS / 2)
      let winsPlain = 0
      let winsEdges = 0
      for (let seed = 1; seed <= half; seed++) if (randomClockmakerRun(room, false, seed, 960, undefined, true, false).won) winsPlain += 1
      for (let seed = half + 1; seed <= RUNS; seed++) if (randomClockmakerRun(room, false, seed, 960, undefined, true, true).won) winsEdges += 1
      console.log(`CLOCKMAKER slow room ${room} random: ${winsPlain} of ${half} win plain, ${winsEdges} of ${RUNS - half} win with coyote/edge jumps favoured (no ghost)`)
      expect(winsPlain + winsEdges, `room ${room}: no random run reaches the key without a ghost`).toBe(0)
    }, 900_000)

    it(`slow room ${room} search`, () => {
      // Parts: CM_PART=ghostless (small+big, no ghost) or CM_PART=wrong (CM_PLACE index, CM_GROWN
      // small|big|both); no CM_PART runs everything.
      const part = process.env.CM_PART ?? 'all'
      const grownFilter = process.env.CM_GROWN
      const grownList: readonly boolean[] = grownFilter === 'small' ? [false] : grownFilter === 'big' ? [true] : [false, true]
      if (part !== 'wrong') for (const grown of grownList) {
        const r = beamClockmaker({ room, grown, maxFrames: 960, beam: BEAM, noEcho: true })
        console.log(`CLOCKMAKER slow room ${room} search (${grown ? 'big' : 'small'}, no ghost, beam ${BEAM}): ${r.expansions} expansions, found ${r.found}${r.frames !== null ? ` in ${r.frames} frames` : ''}, states ${r.states}`)
        if (r.found && r.path !== null) {
          expect(replayClockmaker(room, false, r.path), `room ${room}: a found way replays`).toBe(true)
          console.log(`CLOCKMAKER slow room ${room} search win (${grown ? 'big' : 'small'}): ${r.path.length} frames; keys ${JSON.stringify(r.path.map((i) => `${i.left ? 'L' : i.right ? 'R' : '-'}${i.jump ? (i.jumpPressed ? 'J' : 'j') : ''}${i.sprint ? 'S' : ''}${i.echoPressed ? 'E' : ''}${i.echoHeldF ? 'H' + i.echoHeldF : ''}`))}`)
        }
        expect(r.found, `room ${room} ${grown ? 'big' : 'small'}: no ghostless way in ${r.expansions} expansions`).toBe(false)
      }
      // Wrong ghost places: the ghost is left there at the start and no new ghost is placed.
      const places: Record<ClockmakerRoomId, readonly (readonly [number, number])[]> = {
        1: [[200, 170], [200, 80], [410, 150]],
        2: [[60, 150], [200, 100], [400, 100]],
        3: [[280, 120], [60, 170], [400, 100]],
        // Room 4: any ghost left in the wind works (the room's idea, named here); behind the lamp and at
        // the lamp are in the wind, and a place left of the lever is carried out of the room.
        4: [[150, 170], [176, 170], [40, 170]],
      }
      if (part !== 'ghostless') for (const [pi, [gx, gy]] of places[room]!.entries()) {
        if (process.env.CM_PLACE !== undefined && Number(process.env.CM_PLACE) !== pi) continue
        for (const grown of grownList) {
          const start = cmSearchStart(room, grown)
          expect(cmPlaceGhost(start, gx, gy), `room ${room}: wrong-place ghost at ${gx},${gy} placed`).toBe(true)
          // Small at full size; big at a quarter of the beam (a quarter of the expansions): the
          // laptop time budget (one process, 10-minute parts), and the small Pip is the binding one.
          const beam = grown ? Math.max(1, Math.ceil(BEAM / 4)) : BEAM
          const w = beamClockmaker({ room, grown, maxFrames: 960, beam, noEcho: true, start })
          const tag = `room ${room} search (${grown ? 'big' : 'small'}, beam ${beam}, ghost at ${gx},${gy}, no new ghost)`
          console.log(`CLOCKMAKER slow ${tag}: ${w.expansions} expansions, found ${w.found}${w.frames !== null ? ` in ${w.frames} frames` : ''}`)
          if (w.found && w.path !== null) {
            const replay = cmSearchStart(room, grown)
            cmPlaceGhost(replay, gx, gy)
            for (const inp of w.path) stepSim(replay, inp)
            const won = replay.goalReached || clockmakerField(replay).state.roomWon
            console.log(`CLOCKMAKER slow ${tag} win: ${w.path.length} frames, replay won ${won} at cycle ${clockmakerField(replay).state.wonF}`)
            if (room !== 4) expect(won, `room ${room}: a wrong-place way replays`).toBe(true)
          }
          if (room !== 4) expect(w.found, `${tag}: a wrong-place ghost never wins`).toBe(false)
        }
      }
    }, 1_800_000)
  }
})

describe('§ 5 point 3: standing still loses the room at every legal standing place — 0 of 100 standing runs per room', () => {
  for (const room of ROOMS) {
    it(`slow room ${room} standing`, () => {
      const spec = room === 1 ? CM_ROOM1 : room === 2 ? CM_ROOM2 : room === 3 ? CM_ROOM3 : CM_ROOM4
      const surfaces: Record<number, readonly (readonly [number, number])[]> = {
        1: [[1, 26]],
        2: [[1, 7], [26, 31]],
        3: [[1, 19], [21, 25]],
        4: [[10, 27]],
      }
      for (const grown of [false, true]) {
        let wins = 0
        const places: [number, number][] = []
        for (const [a, b] of surfaces[room]!) for (let c = a; c <= b; c++) places.push([c, 12])
        for (let i = 0; i < STANDING; i++) {
          const [col, row] = places[i % places.length]!
          const sim = startClockmakerRoom(room, grown)
          const p = sim.player
          p.x = col * TILE
          p.y = row * TILE - p.h
          p.vx = 0
          p.vy = 0
          p.grounded = true
          for (let f = 0; f < 3 * 480 && !sim.goalReached; f++) stepSim(sim, key(0))
          if (clockmakerField(sim).state.roomWon || sim.goalReached) wins += 1
        }
        console.log(`CLOCKMAKER slow room ${room} standing (${grown ? 'big' : 'small'}): ${wins} of ${STANDING} win`)
        expect(wins, `room ${room} grown ${grown}: 0 of ${STANDING} standing runs win`).toBe(0)
      }
      void spec
    }, 900_000)
  }
})

describe('room 4 entrance ghost: leaving the ghost at the flag or lamp at once, then only holding right', () => {
  it('room 4 entrance ghost', () => {
    const ranges = (wins: number[]): string => {
      const out: string[] = []
      let start = -1
      for (let i = 0; i <= wins.length; i++) {
        const on = i < wins.length && wins[i] === 1
        if (on && start < 0) start = i
        if (!on && start >= 0) {
          out.push(start === i - 1 ? `${start}` : `${start}-${i - 1}`)
          start = -1
        }
      }
      return out.join(',') || 'none'
    }
    for (const grown of [false, true]) {
      for (const placeAt of ['lamp', 'flag'] as const) {
        for (const jump of ['none', 'low', 'apex'] as const) {
          for (const dodges of [false, true]) {
            const wins: number[] = []
            for (let f0 = 0; f0 < 180; f0++) {
              const sim = startClockmakerRoom(4, grown, f0)
              const r = playClockmaker(sim, room4EntrancePlan({ placeAt, jump, dodges }), { cap: 1400 })
              wins.push(r.won ? 1 : 0)
            }
            const total = wins.reduce((a, b) => a + b, 0)
            console.log(`CLOCKMAKER room 4 entrance ghost ${grown ? 'big' : 'small'} place ${placeAt} ${jump === 'none' ? 'standing' : jump === 'low' ? 'low jump' : 'apex jump'}${dodges ? ' dodges' : ' no dodge'}: ${total} of 180 start frames win — frames ${ranges(wins)}`)
            // The weak wind that carries a ghost starts at the standing line: a ghost left at the flag
            // or lamp no longer reaches the lever.
            expect(total, `room 4 entrance ghost ${grown ? 'big' : 'small'} ${placeAt} ${jump} ${dodges ? 'dodges' : 'no dodge'}: 0 of 180`).toBe(0)
          }
        }
      }
      // A ghost left just beyond the standing line (its left edge at or past x 208) is caught by the
      // wind and carried to the lever: report how many start frames the run (hold right plus sprint,
      // one jump at the key) wins with the ghost already left at 208, 220 and 240.
      for (const echoX of [208, 220, 240]) {
        const wins: number[] = []
        for (let f0 = 0; f0 < 180; f0++) {
          const sim = startClockmakerRoom(4, grown, f0)
          if (!cmPlaceGhost(sim, echoX + 10, 170)) continue
          let jumped = -1
          const r = playClockmaker(sim, (s, f) => {
            const p = s.player
            const v = clockmakerField(s).view
            const grounded = p.grounded && Math.abs(p.y + p.h - 192) < 0.01
            if (jumped >= 0) {
              const j = f - jumped
              if (j < 30) return key(1, true, j === 0, true)
              if (grounded) jumped = -1
              return key(1, false, false, true)
            }
            if (grounded && p.x >= 430 && v.keyOpen) {
              jumped = f
              return key(1, true, true, true)
            }
            return key(1, false, false, true)
          }, { cap: 1400 })
          wins.push(r.won ? 1 : 0)
        }
        const total = wins.reduce((a, b) => a + b, 0)
        console.log(`CLOCKMAKER room 4 ghost just beyond the line ${grown ? 'big' : 'small'} echo x ${echoX}: ${total} of 180 start frames win (hold right plus sprint, one jump at the key) — frames ${ranges(wins)}`)
      }
    }
  }, 300_000)
})
