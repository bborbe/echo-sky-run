// The Clockmaker's slow proofs that are not beam searches: the late-player phases, the old-map known
// positive, the random runs, the standing runs, the room 4 entrance ghost and dodge, and the room 2
// quick way. The beam searches live in test-clockmaker-*.slow.test.ts, one slow file per room and
// search group, so that vitest's shards can run them side by side.

import { describe, expect, it } from 'vitest'
import { stepSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import {
  clockmakerField,
  key,
  playClockmaker,
  room4EntrancePlan,
  room4FramesToBlow,
  startClockmakerRoom,
} from './test-clockmaker-player.ts'
import { beamClockmaker, cmSearchStart, randomClockmakerRun, replayClockmaker } from '../../toolkit/clockmaker-search.ts'
import { CM4_LEDGE, CM4_MOUTH_ZONE, CM_ROOM1, CM_ROOM2, CM_ROOM3, CM_ROOM4 } from '../../boss/clockmaker.ts'
import { echoBoxAt } from '../../echo/echo.ts'
import { PHASES, PHASE_COUNT, ROOMS, RUNS, STANDING, latePlan } from './clockmaker-slow.ts'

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
  }
})

describe('§ 5 point 3: standing still on the floor never wins the room (some places are also safe from every blow; room 4’s ledge is safe from the blows but wins nothing) — 0 of 100 standing runs per room', () => {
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
    // A ghost left while falling past the slit is now pulled into the duct mouth (the room's new rule):
    // those runs hold the lever, so they are the mouth's known positive, not an entrance miss.
    const frames = [-1, 0, 2, 5, 8, 12, 16, 20, 24, 28, 32, 36, 40, 45, 50, 55, 60]
    for (const grown of [false, true]) {
      for (const placeAt of ['flag', 'lamp', 'ledge-edge'] as const) {
        let total = 0
        let pulled = 0
        let pulledWins = 0
        const rows: string[] = []
        for (const jumpFrame of frames) {
          let n = 0
          for (let f0 = 0; f0 < 180; f0++) {
            const sim = startClockmakerRoom(4, grown, f0)
            const base = room4EntrancePlan({ placeAt, jumpFrame, dodges: false })
            let inMouth = false
            const plan = (s: typeof sim, f: number) => {
              const inp = base(s, f)
              if (inp.echoPressed) {
                const b = echoBoxAt({ x: s.player.x, y: s.player.y, w: 12, h: s.player.h })
                inMouth =
                  b.x >= CM4_MOUTH_ZONE.x &&
                  b.x <= CM4_MOUTH_ZONE.x + CM4_MOUTH_ZONE.w &&
                  b.y >= CM4_MOUTH_ZONE.y &&
                  b.y <= CM4_MOUTH_ZONE.y + CM4_MOUTH_ZONE.h
              }
              return inp
            }
            const r = playClockmaker(sim, plan, { cap: 1400 })
            if (inMouth) {
              pulled += 1
              if (r.won) pulledWins += 1
              continue
            }
            if (r.won) n += 1
          }
          total += n
          if (n > 0) rows.push(`j${jumpFrame}: ${n}`)
        }
        console.log(`CLOCKMAKER room 4 entrance ghost ${grown ? 'big' : 'small'} ${placeAt}: ${total} wrong-place wins of ${180 * frames.length}; ${pulledWins} of ${pulled} pulled into the mouth won${rows.length > 0 ? ' — ' + rows.join('; ') : ''}`)
        expect(total, `room 4 entrance ghost ${grown ? 'big' : 'small'} ${placeAt}: 0 of 180 in every row outside the mouth`).toBe(0)
        if (pulled > 0) expect(pulledWins, `room 4 entrance ghost ${grown ? 'big' : 'small'} ${placeAt}: a ghost pulled into the mouth wins`).toBeGreaterThan(0)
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
