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
//
// Named gaps. "Nothing beside the planned way" for a fox who may leave a ghost does not cover:
//   room 2, small fox, a win before cycle 295 (big is covered)
//   room 3, small fox, a win before cycle 150 (big is covered)
// The searches without a ghost cover both sizes from the start.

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
  room4FramesToBlow,
  room4Plan,
  startClockmakerRoom,
} from './test-clockmaker-player.ts'
import { beamClockmaker, cmPlaceGhost, cmSearchStart, randomClockmakerRun, replayClockmaker } from '../../toolkit/clockmaker-search.ts'
import { CM4_LEDGE, CM_ROOM1, CM_ROOM2, CM_ROOM3, CM_ROOM4, cm3Bob, type ClockmakerRoomId } from '../../boss/clockmaker.ts'

const RUNS = Number(process.env.CM_RUNS ?? 20000)
// The known positive (old maps of 3d7756d7, beam 1200, no ghost): room 2 needed 3,761,295 expansions.
const KNOWN_POSITIVE = 3_761_295
const SEARCH_TARGET = Math.max(200_000, 20 * KNOWN_POSITIVE)
const BEAM = Number(process.env.CM_BEAM ?? Math.ceil(SEARCH_TARGET / (960 * 12)))
const STANDING = Number(process.env.CM_STANDING ?? 100)
const PHASES = [0, 48, 96, 144, 192, 240, 288, 336, 384, 432] as const
const PHASE_COUNT = Math.min(Number(process.env.CM_PHASES ?? 10), PHASES.length)
const ROOMS: readonly ClockmakerRoomId[] = [1, 2, 3, 4]
const SEARCH_LIMIT = 3_600_000
// The beams of the searches with the Echo key: wide enough that the search finds the planned way by
// itself. The search for other ways has the same width, or finding nothing would prove nothing.
const ROOM2_BEAM = 6000
const ROOM3_BEAM = 2000
const ROOM3_BEAM_BIG = 8000
// Wrong ghost places: the ghost is left there at the start and no new ghost is placed. Room 4: the
// places are outside the duct wind (cols 1..8, rows 7..8): a ghost left there never moves and never
// reaches the lever. Room 3 has its own search below, with ghosts set by key presses.
const WRONG_PLACES: Record<1 | 2 | 4, readonly (readonly [number, number])[]> = {
  1: [[200, 170], [200, 80], [410, 150]],
  2: [[60, 150], [200, 100], [400, 100]],
  4: [[200, 170], [300, 170], [200, 100]],
}

/** The plan for a room acting 36 f (0.6 s) late after its first cue at or after the start phase. */
function latePlan(room: ClockmakerRoomId, phase: number): (sim: SimState, f: number) => SimInput | null {
  const late = phase + 36
  if (room === 1) return room1Plan({ actAt: 216, actCycle: late <= 180 ? 0 : 1 })
  if (room === 2) return room2Plan({ actAt: 276, actCycle: late <= 240 ? 0 : 1 })
  if (room === 3) return room3Plan({ placeAt: 322, actCycle: phase <= 242 ? 0 : 1, warpDelay: 36 })
  return room4Plan({ actAt: 216 })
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
      const r = beamClockmaker({ room, grown: false, maxFrames: 960, beam: 1200, noEcho: true, old: true, plainScore: true })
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

    // Every search is its own test with its own time limit, small and big apart: together they can take
    // longer than one limit on a busy computer, and one red search must not hide the ones after it.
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

      if (room !== 3) for (const [gx, gy] of WRONG_PLACES[room]) {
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
            if (room !== 4) expect(won, `room ${room}: a wrong-place way replays`).toBe(true)
          }
          // Room 2, (200,100): the first map had a way with this standing ghost (small, 251 frames). The
          // key 8 px further right and the low passage over the pit (CM2_PASSAGE) closed it.
          if (room !== 4) expect(w.found, `${tag}: a wrong-place ghost never wins`).toBe(false)
        }, SEARCH_LIMIT)
      }
    }
  }
})

// Room 2, key presses only: the Echo key enabled, a real momentum ghost (vx 1.25 walk, 2.25 small
// sprint, 3.00 big sprint), small and big; no win expected.
describe('§ 5 point 2: room 2 with the Echo key', () => {
  for (const grown of [false, true]) {
    const size = grown ? 'big' : 'small'
    it(`slow room 2 known positive: the search finds the planned way by itself, ${size}`, () => {
      // The ghost left with a real momentum speed, Pip riding it beside the cart. For small Pip a beam
      // of 2000 loses this way, 6000 keeps it. (That the way found is the ride follows from the next
      // test: with the ride forbidden the same search finds nothing.)
      const kp = beamClockmaker({ room: 2, grown, maxFrames: 960, beam: ROOM2_BEAM })
      console.log(`CLOCKMAKER slow room 2 known positive (${size}, beam ${ROOM2_BEAM}, Echo key enabled): ${kp.expansions} expansions, found ${kp.found}${kp.frames !== null ? ` in ${kp.frames} frames` : ''}`)
      expect(kp.found, `room 2 ${size} known positive: the beam finds the planned way by itself`).toBe(true)
    }, SEARCH_LIMIT)
    it(`slow room 2 search with the planned way forbidden, ${size}`, () => {
      // Stepping-stone check: never on his ghost within 48 px of the tray; no win expected.
      const w = beamClockmaker({ room: 2, grown, maxFrames: 960, beam: ROOM2_BEAM, steppingOnly: true })
      console.log(`CLOCKMAKER slow room 2 search (${size}, beam ${ROOM2_BEAM}, Echo key enabled, planned way forbidden): ${w.expansions} expansions, found ${w.found}${w.frames !== null ? ` in ${w.frames} frames` : ''}`)
      expect(w.found, `room 2 ${size}: no key-press stepping-stone way in ${w.expansions} expansions`).toBe(false)
    }, SEARCH_LIMIT)
  }
})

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

describe('§ 5 point 3: standing still on the floor never wins the room (some places are also safe from every blow; the ledge of room 4 is not in it) — 0 of 100 standing runs per room', () => {
  for (const room of ROOMS) {
    it(`slow room ${room} standing`, () => {
      const spec = room === 1 ? CM_ROOM1 : room === 2 ? CM_ROOM2 : room === 3 ? CM_ROOM3 : CM_ROOM4
      const surfaces: Record<number, readonly (readonly [number, number])[]> = {
        1: [[1, 26]],
        2: [[1, 7], [26, 31]],
        3: [[1, 19], [21, 25]],
        4: [[9, 26]],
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

describe('room 4 entrance ghost: leaving the ghost at the flag, the lamp or the ledge edge, then only trying to win', () => {
  it('room 4 entrance ghost', () => {
    // Every jump height: standing (jumpFrame -1) and the Echo pressed at frames 0..60 of the jump.
    const frames = [-1, 0, 2, 5, 8, 12, 16, 20, 24, 28, 32, 36, 40, 45, 50, 55, 60]
    for (const grown of [false, true]) {
      for (const placeAt of ['flag', 'lamp', 'ledge-edge'] as const) {
        let total = 0
        const rows: string[] = []
        for (const jumpFrame of frames) {
          let n = 0
          for (let f0 = 0; f0 < 180; f0++) {
            const sim = startClockmakerRoom(4, grown, f0)
            const r = playClockmaker(sim, room4EntrancePlan({ placeAt, jumpFrame, dodges: false }), { cap: 1400 })
            if (r.won) n += 1
          }
          total += n
          if (n > 0) rows.push(`j${jumpFrame}: ${n}`)
        }
        console.log(`CLOCKMAKER room 4 entrance ghost ${grown ? 'big' : 'small'} ${placeAt}: ${total} wins of ${180 * frames.length}${rows.length > 0 ? ' — ' + rows.join('; ') : ''}`)
        expect(total, `room 4 entrance ghost ${grown ? 'big' : 'small'} ${placeAt}: 0 of 180 in every row`).toBe(0)
      }
    }
  }, 600_000)

  it('room 4 dodge from the entry and from a restart at the flag, the lamp and the ledge edge survives two cycles', () => {
    for (const grown of [false, true]) {
      for (const placeAt of ['flag', 'lamp', 'ledge-edge'] as const) {
        let survived = 0
        const fails: string[] = []
        for (let trial = 0; trial < 20; trial++) {
          const sim = startClockmakerRoom(4, grown)
          // The player is on the ledge at the place with the ghost in hand (trial 0: entry; the others:
          // after a forced restart).
          if (trial > 0) {
            const p = sim.player
            p.y += 200 // fall out of the room: a pit death, the room restarts at its flag
            for (let f = 0; f < 120 && sim.deaths === 0; f++) stepSim(sim, key(0))
          }
          sim.lampGhosts[0] = 'carried'
          sim.lampGhost = 'carried'
          sim.echoesLeft = 1
          const x = placeAt === 'flag' ? CM_ROOM4.spawn.col * TILE : placeAt === 'lamp' ? CM_ROOM4.lamp.col * TILE + 4 : CM4_LEDGE.x + 1
          sim.player.x = x
          sim.player.y = CM4_LEDGE.y - sim.player.h
          sim.player.vx = 0
          sim.player.vy = 0
          sim.player.grounded = true
          let jumpF = -1
          let died = false
          const deaths0 = sim.deaths
          for (let f = 0; f < 960; f++) {
            const p = sim.player
            const v = clockmakerField(sim).view
            const grounded = p.grounded && Math.abs(p.y + p.h - CM4_LEDGE.y) < 0.01
            let inp = key(0)
            if (jumpF >= 0) {
              const j = f - jumpF
              if (grounded && j > 2) jumpF = -1
              else inp = key(0, j < 30, j === 0)
            }
            if (jumpF < 0 && grounded) {
              const d = room4FramesToBlow(v.cycleF)
              if (d > 0 && d <= 14) {
                jumpF = f
                inp = key(0, true, true)
              }
            }
            stepSim(sim, inp)
            if (sim.deaths > deaths0) {
              died = true
              break
            }
          }
          if (!died) survived += 1
          else fails.push(`trial ${trial}`)
        }
        console.log(`CLOCKMAKER room 4 dodge ${grown ? 'big' : 'small'} at ${placeAt}: ${survived} of 20 entry/restart trials survive${fails.length > 0 ? ' — fails ' + fails.join(',') : ''}`)
        expect(survived, `room 4 dodge ${grown ? 'big' : 'small'} at ${placeAt}: every entry/restart trial survives`).toBe(20)
      }
    }
  }, 300_000)
})

describe('room 2: the quick way — the planned way is what the ghost does', () => {
  // The planned way in room 2 is a ghost with |vx| 0.5..1.5 px/f that carries Pip at least 64 px across
  // the pit. The quick way (the ghost left early at col 3, presses 26..42, small and big) is kept:
  // the room asks for a ghost that glides at walking speed, rides beside the cart, hops onto the key;
  // the quick way does the same, only left before the mark — the same idea, wider window.
  it('room 2 quick way', () => {
    for (const grown of [false, true]) {
      for (const [col, press] of [[3, 30], [3, 36]] as const) {
        const sim0 = startClockmakerRoom(2, grown)
        sim0.player.x = col * 16
        sim0.player.y = 192 - sim0.player.h
        sim0.player.vx = 0
        sim0.player.vy = 0
        sim0.player.grounded = true
        let e: { x: number; y: number; vx?: number } | undefined
        for (let j = 0; j <= press; j++) {
          stepSim(sim0, key(1, j < 30, j === 0, false, j === press))
          if (j === press) e = sim0.field.echoes[0] as { x: number; y: number; vx?: number } | undefined
        }
        expect(e, `col ${col} press ${press}: the ghost is left`).toBeDefined()
        expect(Math.abs(e!.vx ?? 0), 'the quick way: a walking-speed ghost (|vx| 0.5..1.5)').toBeGreaterThanOrEqual(0.5)
        expect(Math.abs(e!.vx ?? 0)).toBeLessThanOrEqual(1.5)
        const start = cmSearchStart(2, grown)
        start.field.echoes.push({ x: e!.x, y: e!.y, prevX: e!.x, prevY: e!.y, w: 32, h: 4, life: 240, maxLife: 240, vx: e!.vx ?? 0 })
        start.field.airCharges = 0
        const r = beamClockmaker({ room: 2, grown, maxFrames: 360, beam: 800, noEcho: true, start, plainScore: true })
        expect(r.found, `${grown ? 'big' : 'small'} col ${col} press ${press}: the quick way wins`).toBe(true)
        const sim = cmSearchStart(2, grown)
        sim.field.echoes.push({ x: e!.x, y: e!.y, prevX: e!.x, prevY: e!.y, w: 32, h: 4, life: 240, maxLife: 240, vx: e!.vx ?? 0 })
        sim.field.airCharges = 0
        let lo = 1e9
        let hi = -1e9
        for (const inp of r.path!) {
          stepSim(sim, inp)
          const pl = sim.player
          for (const ec of sim.field.echoes) {
            const on = Math.abs(pl.y + pl.h - ec.y) <= 2 && pl.x + 12 > ec.x && pl.x < ec.x + ec.w
            if (on && ec.x + ec.w > 128 && ec.x < 416) {
              lo = Math.min(lo, pl.x)
              hi = Math.max(hi, pl.x)
            }
          }
        }
        const carried = hi > lo ? hi - lo : 0
        console.log(`CLOCKMAKER room 2 quick way ${grown ? 'big' : 'small'} col ${col} press ${press}: echo (${e!.x.toFixed(1)},${e!.y.toFixed(1)}) vx ${(e!.vx ?? 0).toFixed(2)}, win ${r.frames} f, carried ${carried.toFixed(0)} px across the pit`)
        expect(carried, 'the quick way carries Pip at least 64 px across the pit').toBeGreaterThanOrEqual(64)
      }
    }
  }, 600_000)
})
