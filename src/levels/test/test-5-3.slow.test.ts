// Level 5-3's plain room, "THE PENDULUM" (its eight echo rooms: step 1, step 2, step 3, 3b's two
// rooms, step 4, 4b and step 5, the shaft), proved through the real `stepSim`:
//
//   1. the scripted way clears every room small and grown, and all eight in one run;
//   2. the measured numbers beside each scripted room;
//   3. the ghost is needed: random-key runs that never press the Echo key (and runs that carry a ghost
//      but never leave it) never clear the rooms that need one;
//   4. after a wasted ghost the lamp relights and the ghost comes home — or the Chaser catches him —
//      and the ghost gone at any moment never leaves a lamp room that cannot be won.

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { ROOM_5_3_COLS as C } from './test-5-3.level.ts'
import {
  rules,
  map,
  key,
  play,
  runTo,
  type Move,
  room3Plan,
  clearRoom0,
  clearRoom1,
  clearRoom2,
  clearRoom3,
  clearRoom4,
  clearRoom5,
  clearRoom6,
  clearRoom7,
  fullRun,
  randomRun,
  toRoom1,
  toRoom2,
  toRoom3,
  toRoom4,
  toRoom5,
  toRoom6,
  toRoom7,
} from './test-5-3-player.ts'
import { createSim } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'

describe('the intended way through THE PENDULUM', () => {
  it('clears every room small and grown, with no death, and all eight in one run', () => {
    const fns = [clearRoom0, clearRoom1, clearRoom2, clearRoom3, clearRoom4, clearRoom5, clearRoom6, clearRoom7]
    const frames: number[][] = []
    for (let r = 0; r < fns.length; r++) {
      const row: number[] = []
      for (const grown of [false, true]) {
        const res = fns[r]!({ grown })
        expect([res.ok, res.deaths], `room ${r} grown ${grown}`).toEqual([true, 0])
        row.push(res.frames)
      }
      frames.push(row)
      console.log(`THE PENDULUM room ${r}: small ${row[0]} f, grown ${row[1]} f`)
    }
    const run = fullRun(false)
    expect(run.goal).toBe(true)
    expect(run.deaths).toBe(0)
    console.log(`THE PENDULUM whole run: ${run.total} f = ${(run.total / 60).toFixed(1)} s; per room ${run.frames.join(', ')}`)
    expect(run.total).toBe(run.frames.reduce((n, f) => n + f, 0))
    // The joined map's midpoint flag is (110,49), so the run is grown from room 5 on (as the page's steps 4 and 5 are).
    // Page: raw sum about 47 s (2820 f) before the human factor; the engine's scripted way is 55.7 s.
    expect(run.total).toBeGreaterThan(2400)
    expect(run.total).toBeLessThan(4200)
  })

  it('measures the page’s ghost-to-warp range in step 1 (97-140 f)', () => {
    const res = clearRoom0()
    expect(res.ghostToWarp).toBeGreaterThanOrEqual(97)
    expect(res.ghostToWarp).toBeLessThanOrEqual(140)
  })
})

describe('the ghost is needed', () => {
  const spawn = (): import('../../game/sim.ts').SimState => createSim(map, NO_ASSISTS, rules)
  const cases: readonly [string, (grown: boolean) => import('../../game/sim.ts').SimState, number, number][] = [
    ['room 0', spawn, 0, C.fence1 * TILE],
    ['room 1', toRoom1, 1, C.gate2.col * TILE],
    ['room 2', toRoom2, 2, C.ledge3First * TILE],
    ['room 4', toRoom4, 4, C.gate3b.col * TILE],
    ['room 5', toRoom5, 5, C.checkpoint4.col * TILE],
    ['room 6', toRoom6, 6, C.ledge4bFirst * TILE],
    ['room 7', toRoom7, 7, C.fence5 * TILE],
  ]
  it('no way through without the ghost: 120 random runs per room never clear it', () => {
    for (const [name, enter, room, barrier] of cases) {
      for (const grown of [false, true]) {
        const start = enter(grown)
        let farthest = 0
        let cleared = 0
        for (let i = 0; i < 120; i++) {
          const sim = randomRun(start, 5300 + i, 600)
          if (sim.echoRoom > room || (room === 7 && sim.goalReached)) cleared += 1
          farthest = Math.max(farthest, sim.player.x)
        }
        console.log(`THE PENDULUM ${name} (${grown ? 'grown' : 'small'}): no-echo random runs cleared ${cleared}, farthest x ${farthest.toFixed(0)}`)
        expect(cleared, `${name} grown ${grown}: no random run clears it without a ghost`).toBe(0)
        expect(farthest, `${name}: the barrier stops him`).toBeLessThan(barrier + 16)
      }
    }
  })

  it('room 3 (3b part 1) is the one room the blow alone wins; the ghost is needed to leave 3b (room 4)', () => {
    // Room 3's scripted way places no Echo at all: the bob's throw carries him into the left chamber.
    const sim = toRoom3(false)
    let echoes = 0
    play(sim, room3Plan(), { cap: 1200, stop: (s) => s.echoRoom >= 4 || s.deaths > 0, watch: (s) => { echoes = Math.max(echoes, s.field.echoes.length) } })
    expect([sim.echoRoom, sim.deaths, echoes]).toEqual([4, 0, 0])
  })

  it('carrying a ghost but never leaving it clears no room either: 60 random runs', () => {
    for (const [name, enter, room] of cases.slice(1)) {
      const start = enter(false)
      let cleared = 0
      for (let i = 0; i < 60; i++) {
        const sim = randomRun(start, 9100 + i, 500)
        if (sim.echoRoom > room || (room === 7 && sim.goalReached)) cleared += 1
      }
      expect(cleared, `${name}: no random run clears it without leaving the ghost`).toBe(0)
    }
  })
})

describe('a wasted ghost and a ghost gone', () => {
  /** Each lamp room, entered with the lamp a short walk from the flag, and the lamp's x. */
  const spawn = (): import('../../game/sim.ts').SimState => createSim(map, NO_ASSISTS, rules)
  const lampRooms: readonly [string, (g: boolean) => import('../../game/sim.ts').SimState, number, number, -1 | 1, number][] = [
    ['room 0', spawn, 0, 88, 1, 150],
    ['room 1', toRoom1, 1, 488, 1, 508],
    ['room 2', toRoom2, 2, 792, 1, 848],
    ['room 4', toRoom4, 4, 1256, -1, 1196],
    ['room 5', toRoom5, 5, 1800, 1, 1856],
    ['room 6', toRoom6, 6, 2024, 1, 2036],
  ]
  const jumpPress: Move = (_, f) => (f === 0 ? key(0, true, true) : null)
  const echoPress: Move = (_, f) => (f === 0 ? key(0, true, false, false, true) : null)
  const landed: Move = (s) => (s.player.grounded ? null : key(0))

  it('after a wasted ghost the lamp relights (or the Chaser catches him), and the ghost is fetchable again', () => {
    for (const [name, enter, room, lampX, dir, awayX] of lampRooms) {
      const sim = enter(false)
      // Take the lamp, walk clear of it, jump and leave the ghost in the air (a wasted ghost).
      play(sim, [runTo(lampX, dir, false), (s) => (s.lampGhost === 'carried' ? null : key(0)), runTo(awayX, dir, false), jumpPress, echoPress, landed], { cap: 400, stop: (s) => s.lampGhost === 'out' && s.player.grounded })
      expect(sim.lampGhost, `${name}: the ghost was left`).toBe('out')
      // Wait out the Echo's life: the lamp comes home again (or he was caught and respawned at the flag).
      play(sim, [(s) => (s.deaths > 0 || s.lampGhosts.every((l) => l === 'home') ? null : key(0))], { cap: 400, stop: (s) => s.deaths > 0 || s.lampGhosts.every((l) => l === 'home') })
      const caught = sim.deaths > 0
      expect(caught || sim.lampGhosts.every((l) => l === 'home'), `${name}: lamp home or caught`).toBe(true)
      expect(sim.echoRoom, `${name}: the room never restarts by itself`).toBe(room)
      // Back at the lamp (he respawned at the flag, or walked back): touching it gives the ghost again.
      play(sim, [(s) => (s.lampGhost === 'carried' ? null : key(0))], { cap: 1 })
      const backDir = sim.player.x < lampX ? 1 : -1
      play(sim, [runTo(lampX, backDir, false), (s) => (s.lampGhost === 'carried' ? null : key(0))], { cap: 400, stop: (s) => s.lampGhost === 'carried' })
      expect(sim.lampGhost, `${name}: the ghost is fetchable again`).toBe('carried')
    }
  })

  it('a ghost gone at any moment leaves the lamp room winnable: the lamp relights once no Echo lives', () => {
    for (const [name, enter, room, lampX, dir, awayX] of lampRooms) {
      const sim = enter(false)
      play(sim, [runTo(lampX, dir, false), (s) => (s.lampGhost === 'carried' ? null : key(0)), runTo(awayX, dir, false), jumpPress, echoPress], { cap: 400, stop: (s) => s.field.echoes.length === 1 })
      expect(sim.field.echoes.length, `${name}: an Echo is out`).toBe(1)
      play(sim, [(s) => (s.field.echoes.length === 0 ? null : key(0))], { cap: 300, stop: (s) => s.field.echoes.length === 0 })
      expect(sim.field.echoes.length, `${name}: the Echo is gone`).toBe(0)
      expect(sim.lampGhosts.every((l) => l === 'home'), `${name}: the lamp is lit again`).toBe(true)
      expect(sim.echoRoom, `${name}: still the same room`).toBe(room)
      expect(sim.echoesLeft, `${name}: no ghost in hand`).toBe(0)
    }
  })
})
