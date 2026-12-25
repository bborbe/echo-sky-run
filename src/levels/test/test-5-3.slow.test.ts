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
  settle,
  waitSwing,
  jump,
  waitEchoSetDown,
  type Move,
  room3Plan,
  room7Plan,
  room0CoinPlan,
  room2CoinPlan,
  room7CoinPlan,
  tryRoom2Place,
  clearRoom0,
  clearRoom1,
  clearRoom2,
  clearRoom3,
  clearRoom4,
  room4Plan,
  room4ThrowPlan,
  clearRoom5,
  room5RidePlan,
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

  it('clears step 4 the second correct way: riding the Echo up the wind to the tunnel floor, without the warp', () => {
    for (const grown of [false, true]) {
      const sim = toRoom5(grown)
      let warped = false
      const frames = play(sim, room5RidePlan(), {
        cap: 2500,
        stop: (s) => s.echoRoom >= 6 || s.deaths > 0,
        watch: (s) => {
          if (s.warpFired && !s.warpRefused) warped = true
        },
      })
      expect([sim.echoRoom, sim.deaths], `step 4 ride grown ${grown}: clears room 5`).toEqual([6, 0])
      expect(warped, `step 4 ride grown ${grown}: no warp`).toBe(false)
      console.log(`step 4 ride (${grown ? 'grown' : 'small'}): ${frames} f`)
    }
  })

  it('clears 3b part 2 (room 4) both ways, small and grown: the carried ghost and the warp, or being thrown through the window', () => {
    for (const grown of [false, true]) {
      const intended = toRoom4(grown)
      const fi = play(intended, room4Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
      expect([intended.echoRoom, intended.deaths], `room 4 intended grown ${grown}`).toEqual([5, 0])
      const thrown = toRoom4(grown)
      const ft = play(thrown, room4ThrowPlan(), { cap: 2500, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
      expect([thrown.echoRoom, thrown.deaths], `room 4 second way grown ${grown}`).toEqual([5, 0])
      // Both ways from the same start (the flag at 77,51): the intended way carries the ghost and warps.
      console.log(`room 4 (${grown ? 'grown' : 'small'}): intended ${fi} f, thrown ${ft} f`)
    }
  })

  it('measures the page’s ghost-to-warp range in step 1 (97-140 f)', () => {
    const res = clearRoom0()
    expect(res.ghostToWarp).toBeGreaterThanOrEqual(97)
    expect(res.ghostToWarp).toBeLessThanOrEqual(140)
  })
})

/** The longest run of consecutive frames in a sorted list of delays. */
function longestRun(delays: readonly number[]): { readonly from: number; readonly to: number; readonly length: number } {
  let best = { from: 0, to: 0, length: 0 }
  let from = -1
  let prev = -1
  for (const d of delays) {
    if (d === prev + 1) prev = d
    else {
      if (from >= 0 && prev - from + 1 > best.length) best = { from, to: prev, length: prev - from + 1 }
      from = d
      prev = d
    }
  }
  if (from >= 0 && prev - from + 1 > best.length) best = { from, to: prev, length: prev - from + 1 }
  return best
}

describe('step 3’s Echo placement window and the coins', () => {
  it('step 3 gives at least 30 consecutive frames of successful Echo placement, swept apart from the swing phase', () => {
    for (const grown of [false, true]) {
      // The intended standing place (col 56), braking at once after the blow.
      const good: number[] = []
      for (let after = 0; after <= 80; after++) {
        const r = tryRoom2Place({ stripX: 56 * TILE, after, coast: 0, grown })
        if (r.ok) good.push(r.delay)
      }
      const run = longestRun(good)
      console.log(`step 3 placement (${grown ? 'grown' : 'small'}, col 56, coast 0): ${run.from}..${run.to} = ${run.length} f`)
      expect(run.length, `grown ${grown}: at least 30 consecutive frames`).toBeGreaterThanOrEqual(30)
    }
    // The swing phase swept apart from the delay: standing along the strip changes the blow's swing (38..47).
    for (const stripX of [54 * TILE + 4, 55 * TILE + 8, 56 * TILE + 8, 57 * TILE + 8]) {
      const good: number[] = []
      let swing = -1
      for (let after = 0; after <= 80; after++) {
        const r = tryRoom2Place({ stripX, after, coast: 10 })
        if (r.ok) {
          good.push(r.delay)
          if (swing < 0) swing = r.blowSwing
        }
      }
      const run = longestRun(good)
      console.log(`step 3 placement at strip x ${stripX} (blow swing ${swing}): ${run.from}..${run.to} = ${run.length} f`)
      expect(run.length, `strip x ${stripX} (blow swing ${swing}): at least 30 consecutive frames`).toBeGreaterThanOrEqual(30)
    }
  }, 900_000)

  it('collects all three Relic Coins: step 1 (23,35), step 3 (60,33) and step 5 (189,34)', () => {
    const coin1 = createSim(map, NO_ASSISTS, rules)
    play(coin1, room0CoinPlan(), { cap: 1500, stop: (s) => s.relicCoins.coins.some((c) => c.collected) || s.deaths > 0 })
    expect(coin1.relicCoins.coins.find((c) => c.x === 23 * TILE)?.collected, 'step 1 coin (23,35)').toBe(true)
    expect(coin1.deaths, 'step 1 coin: no death').toBe(0)

    const coin2 = toRoom2(false)
    play(coin2, room2CoinPlan(), { cap: 2500, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
    expect(coin2.relicCoins.coins.find((c) => c.x === 60 * TILE)?.collected, 'step 3 coin (60,33)').toBe(true)
    expect([coin2.echoRoom, coin2.deaths], 'step 3 coin: the room still clears').toEqual([3, 0])

    const coin3 = toRoom7(false)
    play(coin3, room7CoinPlan(), { cap: 3500, stop: (s) => s.goalReached || s.deaths > 0 })
    expect(coin3.relicCoins.coins.find((c) => c.x === 189 * TILE)?.collected, 'step 5 coin (189,34)').toBe(true)
    expect([coin3.goalReached, coin3.deaths], 'step 5 coin: the room still clears').toEqual([true, 0])
  })

  it('step 3’s smooth bob lets an Echo pass through: a deliberate hand-off is never taken and the Echo stays put', () => {
    const sim = toRoom2(false)
    let placed = -1
    let echoX = 0
    let echoY = 0
    let carried = false
    let takenMark = false
    let moved = false
    play(sim, [
      runTo(49 * TILE + 8, 1, false),
      settle(50 * TILE + 8),
      waitSwing(130),
      runTo(56 * TILE, 1, false),
      jump(0, { hold: 40, echoAt: 10 }),
      (s) => (s.field.echoes.length > 0 ? null : key(0)),
      (s) => (placed >= 0 && s.frames >= placed + 170 ? null : key(0)),
    ], {
      cap: 900,
      stop: (s) => s.deaths > 0 || (placed >= 0 && s.frames >= placed + 170),
      watch: (s) => {
        const e = s.field.echoes[0]
        if (placed < 0 && e !== undefined) {
          placed = s.frames
          echoX = e.x
          echoY = e.y
        }
        if (e !== undefined) {
          if (e.pendulumSide !== undefined) carried = true
          if (e.pendulumTaken === true) takenMark = true
          if (e.x !== echoX || e.y !== echoY) moved = true
        }
      },
    })
    expect(placed, 'the Echo was left in the bob’s path').toBeGreaterThan(0)
    // The bob passed over the Echo's place within the watched swing: it stays, and the bob never takes it.
    expect(carried, 'the smooth bob never takes the Echo').toBe(false)
    expect(takenMark, 'the smooth bob never marks the Echo taken').toBe(false)
    expect(moved, 'the Echo stays where it was left').toBe(false)
    expect(sim.field.echoes, 'the Echo is still there after a full swing').toHaveLength(1)
  })

  it('step 1: a carried ghost is set down before its life ends; when it fades the lamp comes home and the room stays winnable', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    let setDown = false
    let lifeAtSetDown = 0
    play(sim, [
      runTo(5 * TILE + 8, 1, false),
      runTo(10 * TILE, 1, false),
      waitSwing(100),
      jump(0, { hold: 30, echoAt: 24 }),
      waitEchoSetDown(),
      (s) => (s.field.echoes.length === 0 ? null : key(0)),
    ], {
      cap: 1200,
      stop: (s) => s.field.echoes.length === 0 && setDown,
      watch: (s) => {
        const e = s.field.echoes[0]
        if (e === undefined) return
        if (e.pendulumTaken === true && e.pendulumSide === undefined && !setDown) {
          setDown = true
          lifeAtSetDown = e.life
        }
      },
    })
    expect(setDown, 'the bob set the ghost down').toBe(true)
    expect(lifeAtSetDown, 'the ghost was set down with life left').toBeGreaterThan(0)
    expect(sim.lampGhost, 'after it fades the lamp is home').toBe('home')
    expect(sim.echoRoom, 'the room never restarts by itself').toBe(0)
    const back = sim.player.x < 5 * TILE + 8 ? 1 : -1
    play(sim, [runTo(5 * TILE + 8, back, false)], { cap: 400, stop: (s) => s.lampGhost === 'carried' })
    expect(sim.lampGhost, 'the ghost is fetchable again').toBe('carried')
  })

  it('step 5: losing the first Echo leaves the second available; fetching the lost one again clears the room', () => {
    const sim = toRoom7(false)
    play(sim, [runTo(C.lamp5a.col * TILE + 12, 1, false), runTo(C.lamp5b.col * TILE + 12, 1, false)], {
      cap: 400,
      stop: (s) => s.lampGhosts.every((l) => l === 'carried'),
    })
    expect([sim.lampGhosts, sim.echoesLeft], 'both lamps taken').toEqual([['carried', 'carried'], 2])
    let seen = false
    play(sim, [
      settle(C.bank5Last * TILE - 28),
      waitSwing(20),
      jump(1, { hold: 30, echoAt: 24, dirTo: 25 }),
      (s) => (s.player.grounded ? null : key(0)),
      (_, f) => (f < 4 ? key(0) : null),
      jump(-1, { hold: 1 }),
      (s) => (s.field.echoes.length === 0 ? null : key(0)),
    ], {
      cap: 1500,
      stop: (s) => s.field.echoes.length === 0 && seen && s.player.grounded,
      watch: (s) => {
        if (s.field.echoes.length > 0) seen = true
      },
    })
    expect(seen, 'the first Echo was left and faded').toBe(true)
    const home = sim.lampGhosts.findIndex((l) => l === 'home')
    expect(home, 'one lamp relit').toBeGreaterThanOrEqual(0)
    expect(sim.lampGhosts.filter((l) => l === 'carried'), 'the second ghost is still in hand').toHaveLength(1)
    expect(sim.echoesLeft, 'one ghost left in hand').toBe(1)
    expect(sim.echoRoom, 'the room never restarts by itself').toBe(7)
    const lamps = [C.lamp5a, C.lamp5b]
    const target = lamps[home]!
    play(sim, [runTo(target.col * TILE + 12, sim.player.x > target.col * TILE + 12 ? -1 : 1, false)], {
      cap: 500,
      stop: (s) => s.lampGhosts.every((l) => l === 'carried'),
    })
    expect([sim.lampGhosts, sim.echoesLeft], 'the lost ghost is fetched again').toEqual([['carried', 'carried'], 2])
    const frames = play(sim, room7Plan(), { cap: 3000, stop: (s) => s.goalReached || s.deaths > 0 })
    expect([sim.goalReached, sim.deaths], `cleared in ${frames} f`).toEqual([true, 0])
  })

  it('step 5: a fall into the pit is a death at the flag, both lamps home, and the room clears again', () => {
    const sim = toRoom7(false)
    const before = sim.deaths
    play(sim, [runTo(176 * TILE, 1, false)], { cap: 600, stop: (s) => s.deaths > before })
    expect(sim.deaths).toBe(before + 1)
    expect([Math.round(sim.player.x / TILE), sim.lampGhosts], 'respawn at the flag, lamps home').toEqual([161, ['home', 'home']])
    expect(sim.echoRoom, 'still step 5').toBe(7)
    const after = sim.deaths
    play(sim, [() => key(0)], { cap: 60, stop: (s) => s.player.grounded })
    const frames = play(sim, room7Plan(), { cap: 3000, stop: (s) => s.goalReached || s.deaths > after })
    expect([sim.goalReached, sim.deaths], `cleared in ${frames} f`).toEqual([true, after])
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
      play(sim, [(s) => (s.lampGhost === 'carried' ? null : key(s.player.x < lampX ? 1 : -1)), runTo(awayX, dir, false), jumpPress, echoPress, landed], { cap: 400, stop: (s) => s.lampGhost === 'out' && s.player.grounded })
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
      play(sim, [(s) => (s.lampGhost === 'carried' ? null : key(s.player.x < lampX ? 1 : -1)), runTo(awayX, dir, false), jumpPress, echoPress], { cap: 400, stop: (s) => s.field.echoes.length === 1 })
      expect(sim.field.echoes.length, `${name}: an Echo is out`).toBe(1)
      play(sim, [(s) => (s.field.echoes.length === 0 ? null : key(0))], { cap: 300, stop: (s) => s.field.echoes.length === 0 })
      expect(sim.field.echoes.length, `${name}: the Echo is gone`).toBe(0)
      expect(sim.lampGhosts.every((l) => l === 'home'), `${name}: the lamp is lit again`).toBe(true)
      expect(sim.echoRoom, `${name}: still the same room`).toBe(room)
      expect(sim.echoesLeft, `${name}: no ghost in hand`).toBe(0)
    }
  })
})
