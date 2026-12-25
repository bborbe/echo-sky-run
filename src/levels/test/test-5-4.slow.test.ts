// Level 5-4's plain room, "THE ELEVENTH HOUR", proved through the real `stepSim`:
//
//   1. the scripted way clears every room small and grown, and all of them in one run;
//   2. the page's measured numbers beside each scripted room.

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { LAMP_HINT_F, createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { placeEcho } from '../../echo/echo.ts'
import { LEVEL_ROWS, ROOM_5_4_COLS as C } from './test-5-4.level.ts'
import { startRoom } from './test-5-4-search.ts'
import {
  rules,
  map,
  key,
  play,
  runTo,
  clearRoom0,
  clearRoom1,
  clearRoom2,
  clearStep3b,
  clearStep4,
  clearStep5,
  fullRun,
  randomRun,
  toRoom1,
  toRoom2,
  toRoom3,
  toRoom5,
  toRoom6,
  toDeck3b,
  room2Plan,
  room5Way,
  stair3bWay,
  lure3bWay,
  type Move,
} from './test-5-4-player.ts'

describe('the intended way through THE ELEVENTH HOUR', () => {
  it('clears every room small and grown, with no death, and all six in one run', () => {
    const fns = [clearRoom0, clearRoom1, clearRoom2, clearStep3b, clearStep4, clearStep5]
    const names = ['step 1 the wheel', 'step 2 after him', 'step 3 two leaps', 'step 3b keep one in hand', 'step 4 be there first', 'step 5 the crown']
    const frames: number[][] = []
    for (let r = 0; r < fns.length; r++) {
      const row: number[] = []
      for (const grown of [false, true]) {
        const res = fns[r]!({ grown })
        expect([res.ok, res.deaths], `${names[r]} grown ${grown}`).toEqual([true, 0])
        row.push(res.frames)
      }
      frames.push(row)
      console.log(`THE ELEVENTH HOUR ${names[r]}: small ${row[0]} f, grown ${row[1]} f`)
    }
    const run = fullRun(false)
    expect(run.goal).toBe(true)
    expect(run.deaths).toBe(0)
    console.log(`THE ELEVENTH HOUR whole run: ${run.total} f = ${(run.total / 60).toFixed(1)} s; per room ${run.frames.join(', ')}`)
    expect(run.total).toBe(run.frames.reduce((n, f) => n + f, 0))
    expect(run.total).toBeGreaterThan(2400)
    expect(run.total).toBeLessThan(4200)
  })

  it('plays all six rooms in one scripted run, small through step 3 and grown from the midpoint flag, frames per room and in total', () => {
    const run = fullRun(false)
    expect(run.goal, 'the run reaches the goal').toBe(true)
    expect(run.deaths, 'no death in the whole run').toBe(0)
    expect(run.frames, 'one frame count per room').toHaveLength(6)
    console.log(`THE ELEVENTH HOUR whole run: ${run.total} f = ${(run.total / 60).toFixed(1)} s; per room ${run.frames.join(', ')}`)
    expect(run.total).toBe(run.frames.reduce((n, f) => n + f, 0))
    // Page: raw sum about 40 s plus waiting about 4 s; times the human factor 1.9 about 83 s for a normal clear.
    expect(run.total).toBeGreaterThan(2400)
    expect(run.total).toBeLessThan(4200)
  })

  it('measures the page’s ranges: step 1 ghost to far bank 41-81 f, step 5 the gate open 40-60 f', () => {
    for (const grown of [false, true]) {
      const step1 = clearRoom0({ grown })
      expect(step1.ghostToBank, `step 1 grown ${grown}: ghost to the far bank`).toBeGreaterThanOrEqual(41)
      expect(step1.ghostToBank).toBeLessThanOrEqual(81)
      // The wheel's top: jumping off 65, 75 and 85 f after stepping on clears the room.
      for (const rideF of [65, 75, 85]) expect(clearRoom0({ grown, rideF }).ok, `rideF ${rideF}`).toBe(true)
    }
  })
})

describe('the page’s measured numbers (5-4 § 3, § 11)', () => {
  it('step 2: the moving ghost (2.25 px/f) left 2 to 20 f after a jump from cols 47-53 gets about two thirds of the runs out', () => {
    // Was 37/70 small and 41/70 grown with the ghost at a sprint and the Chaser's floor at col 59. The
    // two-tile threshold (chamber floor to col 60, Chaser's floor from col 61) and the ghost's 2.25 px/f
    // cap give 48/70 and 46/70: about 50 of 70. The rest are runs that leave no ghost in the air (a jump
    // before the lamp, an Echo press on the ground), one placed on the lamp, the echo at lintel height
    // (delay 8) hitting the lintel, and the last columns' late jumps.
    for (const grown of [false, true]) {
      let ok = 0
      let total = 0
      for (let startCol = 47; startCol <= 53; startCol++) {
        for (let echoDelay = 2; echoDelay <= 20; echoDelay += 2) {
          const res = clearRoom1({ grown, startCol, echoDelay })
          total += 1
          if (res.ok && res.deaths === 0) ok += 1
        }
      }
      console.log(`THE ELEVENTH HOUR step 2 (${grown ? 'grown' : 'small'}): ${ok} of ${total} runs get out`)
      expect(ok / total, `step 2 grown ${grown}: about two thirds get out`).toBeGreaterThanOrEqual(0.6)
      expect(ok / total).toBeLessThanOrEqual(0.85)
    }
  })

  it('step 3: the first warp lands 135 f after the ghost is placed (56 % of its 240 f life, was 235 f), the second 120 f', () => {
    // The clean play: leave the ghost at col 91, run back and hop the lamp at col 80 holding the Echo
    // key from col 79.75 on, so the warp fires over the ring 135 f after the ghost was left (was 235 f
    // when the play braked to a stop at col 77.25 first: 5 f before the ghost faded). The second ghost
    // (walk back to the plate at col 84) warps 120 f after it is placed. Margin to the 240 f life:
    // 105 f (1.75 s) for the first ghost, 120 f for the second.
    for (const grown of [false, true]) {
      const sim = toRoom2(grown)
      const placed: number[] = []
      const warped: number[] = []
      let prevEchoes = 0
      let prevWarp = false
      play(sim, room2Plan(), {
        cap: 2500,
        stop: (s) => s.echoRoom >= 3 || s.deaths > 0,
        watch: (s, f) => {
          if (s.field.echoes.length > prevEchoes) placed.push(f)
          if (s.warpFired && !prevWarp) warped.push(f)
          prevEchoes = s.field.echoes.length
          prevWarp = s.warpFired
        },
      })
      expect([sim.echoRoom >= 3, sim.deaths], `${grown ? 'grown' : 'small'}: clears step 3`).toEqual([true, 0])
      expect(placed, 'two ghosts placed').toHaveLength(2)
      expect(warped, 'two warps').toHaveLength(2)
      const first = warped[0]! - placed[0]!
      const second = warped[1]! - placed[1]!
      console.log(`THE ELEVENTH HOUR step 3 (${grown ? 'grown' : 'small'}): warp 1 ${first} f after placing (life 240), warp 2 ${second} f`)
      expect(first, 'first warp: about half the ghost’s life').toBeGreaterThanOrEqual(110)
      expect(first, 'first warp: at most about half the ghost’s life').toBeLessThanOrEqual(150)
      expect(second, 'second warp: about half the ghost’s life').toBeGreaterThanOrEqual(100)
      expect(second).toBeLessThanOrEqual(140)
    }
  })

  it('step 3: the ghost left 2 to 20 f after a jump from cols 87-93 gets 58 of 70 runs out, small and grown', () => {
    // Sensible runs as in step 2: 7 jump columns around the page's col 91 by 10 leave delays. The 12
    // misses per tier are the ghost left late (14-20 f) from cols 91-93, where its 32 px box reaches
    // into the gate's wall at col 94 row 24 (the Echo is refused, no ghost is left).
    for (const grown of [false, true]) {
      let ok = 0
      let total = 0
      for (let ghostCol = 87; ghostCol <= 93; ghostCol++) {
        for (let echoDelay = 2; echoDelay <= 20; echoDelay += 2) {
          const sim = toRoom2(grown)
          play(sim, room2Plan({ ghostCol, echoDelay }), { cap: 2500, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
          total += 1
          if (sim.echoRoom >= 3 && sim.deaths === 0) ok += 1
        }
      }
      console.log(`THE ELEVENTH HOUR step 3 (${grown ? 'grown' : 'small'}): ${ok} of ${total} runs get out`)
      expect(ok / total, `step 3 grown ${grown}: most sensible runs get out`).toBeGreaterThanOrEqual(0.7)
      expect(ok / total).toBeLessThanOrEqual(0.95)
    }
  })

  it('step 3: one warp from the plate does nothing (the slime stays on its shelf, 192 px away)', () => {
    const sim = toRoom2(false)
    let phase = 0
    let jumpF = -1
    let holdCount = 0
    let warped = false
    for (let f = 0; f < 500 && sim.echoRoom < 3 && sim.deaths === 0; f++) {
      const p = sim.player
      let input: SimInput = key(0)
      if (phase === 0) {
        if (sim.lampGhost === 'carried' && p.x >= 90.5 * TILE) {
          jumpF = f
          phase = 1
          input = key(1, true, true)
        } else input = key(1)
      } else if (phase === 1) {
        const jf = f - jumpF
        input = key(0, jf < 20, false, false, jf === 10)
        if (sim.field.echoes.length > 0 && jf > 12) phase = 2
      } else if (phase === 2) {
        const target = 84 * TILE + 8
        const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
        if (Math.abs(p.x - target) < 2 && p.vx === 0) {
          phase = 3
          input = key(0)
        } else input = Math.abs(stop - target) < 2 ? key(0) : key(stop < target ? 1 : -1)
      } else if (phase === 3) {
        holdCount += 1
        input = key(0, false, false, false, false, holdCount)
        if (sim.warpFired) warped = true
        if (holdCount > 14) phase = 4
      } else input = key(0)
      stepSim(sim, input)
    }
    const slime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime')!
    const gate = sim.switches.doors.find((d) => d.x === 94 * TILE)!
    expect(warped, 'the warp fired from the plate').toBe(true)
    expect([slime.x, slime.y, slime.slimeState], 'the slime never moved').toEqual([72 * TILE, 24 * TILE, 'rest'])
    expect(gate.open, 'the gate stays shut').toBe(false)
  })

  it('step 4: the ghost survives left from about 15 f before the end of a shock to about 65 f after it (99 of 240 f)', () => {
    let survive = 0
    for (let phase = 0; phase < 240; phase++) {
      const sim = toRoom5(false)
      let stage = 0
      let f0 = -1
      let gateOpen = -1
      let gateShut = -1
      const gate = (): { open: boolean } => sim.switches.doors.find((d) => d.x === 163 * TILE)!
      for (let f = 0; f < 500 && sim.echoRoom < 6 && sim.deaths === 0; f++) {
        const p = sim.player
        let input: SimInput = key(0)
        if (stage === 0) {
          const target = 150 * TILE
          const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
          if (Math.abs(p.x - target) < 2 && p.vx === 0) {
            stage = 1
            input = key(0)
          } else input = Math.abs(stop - target) < 2 ? key(0) : key(stop < target ? 1 : -1)
        } else if (stage === 1) {
          if (sim.frames % 240 === phase) {
            stage = 2
            input = key(1)
          } else input = key(0)
        } else if (stage === 2) {
          if (p.x >= 152 * TILE) {
            f0 = f
            stage = 3
            input = key(0, false, false, false, true)
          } else input = key(1)
        } else if (stage === 3) {
          if (f - f0 === 5) {
            stage = 4
            input = key(1, true, true)
          } else input = key(0)
        } else if (stage === 4) {
          const d = f - (f0 + 5)
          input = key(1, d < 30)
          if (p.grounded && d > 4) stage = 5
        } else if (stage === 5) {
          if (p.x >= 163 * TILE - 16) {
            stage = 6
            input = key(0)
          } else input = key(1)
        } else if (stage === 6) {
          input = gate().open ? key(1) : key(0)
          if (p.x >= 164 * TILE + 4) stage = 7
        } else input = p.grounded ? key(1, true, true) : key(1, true)
        stepSim(sim, input)
        if (gate().open && gateOpen < 0) gateOpen = f
        if (gateOpen >= 0 && !gate().open && gateShut < 0) gateShut = f
      }
      if (gateOpen >= 0 && gateShut > gateOpen) survive += 1
    }
    console.log(`THE ELEVENTH HOUR step 4: the ghost reaches the switch from ${survive} of 240 moments (page 104)`)
    expect(survive, 'the ghost survives in about two fifths of the eel’s cycle').toBeGreaterThanOrEqual(85)
    expect(survive).toBeLessThanOrEqual(120)
  })

  it('step 4: the gate is open 48 f (40 to 60)', () => {
    for (const grown of [false, true]) {
      const sim = toRoom5(grown)
      let openAt = -1
      let shutAt = -1
      const gate = (): { open: boolean } => sim.switches.doors.find((d) => d.x === 163 * TILE)!
      play(sim, [room5Way()], {
        cap: 800,
        stop: (s) => s.echoRoom >= 6 || s.deaths > 0,
        watch: (_, f) => {
          if (gate().open && openAt < 0) openAt = f
          if (openAt >= 0 && !gate().open && shutAt < 0) shutAt = f
        },
      })
      console.log(`THE ELEVENTH HOUR step 4 (${grown ? 'grown' : 'small'}): gate open ${shutAt - openAt} f`)
      expect(shutAt - openAt, 'gate open frames').toBeGreaterThanOrEqual(40)
      expect(shutAt - openAt).toBeLessThanOrEqual(60)
    }
  })

  it('step 5: on time at least half the sensible moments work, and at least a third when he is 0.6 s late', () => {
    let onTime = 0
    let late = 0
    let total = 0
    for (const grown of [false, true]) {
      for (const startDelay of [0, 8, 16, 24, 32, 36, 44, 52, 60, 68]) {
        for (const echoDelay of [18, 22, 26, 30]) {
          const res = clearStep5({ grown, startDelay, echoDelay })
          total += 1
          if (res.ok && res.deaths === 0) {
            if (startDelay <= 32) onTime += 1
            else late += 1
          }
        }
      }
    }
    console.log(`THE ELEVENTH HOUR step 5: on time ${onTime} of 40, late ${late} of 40 (page: all on time, 38 of 54 late)`)
    expect(onTime / 40, 'on time').toBeGreaterThanOrEqual(0.5)
    expect(late / 40, '0.6 s late').toBeGreaterThanOrEqual(1 / 3)
  })
})

// The cheap no-Echo fuzz: random keys that never press the Echo key never clear a room. It shows the
// rooms are not walked through by accident; it does NOT prove the ghost is needed, because it never
// places one. The ghost-inclusive proof is the shortcut sweep in `test-5-4-shortcut.slow.test.ts`.
describe('random keys that never press Echo clear no room (cheap no-Echo fuzz)', () => {
  const spawn = (): SimState => createSim(map, NO_ASSISTS, rules)
  const cases: readonly [string, (grown: boolean) => SimState, number, (s: SimState) => boolean][] = [
    ['step 1', spawn, 42, (s) => s.echoRoom >= 1],
    ['step 2', toRoom1, 67, (s) => s.echoRoom >= 2],
    ['step 3', toRoom2, 94, (s) => s.echoRoom >= 3],
    ['step 3b', toRoom3, 144, (s) => s.echoRoom >= 5],
    ['step 4', toRoom5, 164, (s) => s.echoRoom >= 6],
    ['step 5', toRoom6, 0, (s) => s.goalReached],
  ]
  it('random keys without the Echo key never clear a room: 120 runs per room', () => {
    for (const [name, enter, barrier, cleared] of cases) {
      for (const grown of [false, true]) {
        const start = enter(grown)
        let farthest = 0
        let clears = 0
        for (let i = 0; i < 120; i++) {
          const sim = randomRun(start, 5300 + i, 600)
          if (cleared(sim)) clears += 1
          farthest = Math.max(farthest, sim.player.x)
        }
        console.log(`THE ELEVENTH HOUR ${name} (${grown ? 'grown' : 'small'}): no-echo random runs cleared ${clears}, farthest x ${farthest.toFixed(0)}`)
        expect(clears, `${name} grown ${grown}: no random run clears it without a ghost`).toBe(0)
        if (barrier > 0) expect(farthest, `${name}: the barrier stops him`).toBeLessThan(barrier * TILE + 16)
      }
    }
  })

  it('random keys with a ghost in hand but the Echo key never pressed clear no room: 60 runs', () => {
    for (const [name, enter, , cleared] of cases.slice(1)) {
      const start = enter(false)
      let clears = 0
      for (let i = 0; i < 60; i++) {
        const sim = randomRun(start, 9100 + i, 500)
        if (cleared(sim)) clears += 1
      }
      expect(clears, `${name}: no random run clears it without leaving the ghost`).toBe(0)
    }
  })
})

describe('a wasted ghost and a ghost gone', () => {
  const spawn = (): SimState => createSim(map, NO_ASSISTS, rules)
  /** Each lamp room: its name, way in, room index, the lamp's x, the walk direction to it, a clear x. */
  const lampRooms: readonly [string, (g: boolean) => SimState, number, number, -1 | 1, number][] = [
    ['step 1', spawn, 0, 5 * TILE + 8, 1, 8 * TILE],
    ['step 2', toRoom1, 1, 49 * TILE + 8, 1, 52 * TILE],
    ['step 3', toRoom2, 2, 80 * TILE + 8, 1, 82 * TILE],
    ['step 3b', toDeck3b, 4, 107 * TILE + 8, 1, 110 * TILE],
    ['step 4', toRoom5, 5, 147 * TILE + 8, 1, 149 * TILE],
    ['step 5', toRoom6, 6, 177 * TILE + 8, 1, 179 * TILE],
  ]
  const jumpPress: (s: SimState, f: number) => SimInput | null = (_, f) => (f === 0 ? key(0, true, true) : null)
  const echoPress: (s: SimState, f: number) => SimInput | null = (_, f) => (f === 0 ? key(0, true, false, false, true) : null)
  const landed: (s: SimState) => SimInput | null = (s) => (s.player.grounded ? null : key(0))
  const allHome = (s: SimState): boolean => s.lampGhosts.every((l) => l === 'home')
  const anyCarried = (s: SimState): boolean => s.lampGhosts.some((l) => l === 'carried')

  it('after a wasted ghost the lamp relights (or the Chaser catches him), and the ghost is fetchable again', () => {
    for (const [name, enter, room, lampX, dir, awayX] of lampRooms) {
      const sim = enter(false)
      // Take the lamp (on 3b's deck the front lamp is already in hand), walk clear, jump and leave the ghost.
      if (!anyCarried(sim)) play(sim, [runTo(lampX, dir, false), (s) => (anyCarried(s) ? null : key(0))], { cap: 400 })
      play(sim, [runTo(awayX, dir, false), jumpPress, echoPress, landed], { cap: 400, stop: (s) => s.field.echoes.length === 1 && s.player.grounded })
      expect(sim.field.echoes.length, `${name}: the ghost was left`).toBe(1)
      // Wait out the Echo's life: the lamp comes home again (or he was caught and respawned at the flag).
      play(sim, [(s) => (s.deaths > 0 || allHome(s) ? null : key(0))], { cap: 500, stop: (s) => s.deaths > 0 || allHome(s) })
      const caught = sim.deaths > 0
      expect(caught || allHome(sim), `${name}: lamp home or caught`).toBe(true)
      expect(sim.echoRoom, `${name}: the room never restarts by itself`).toBe(room)
      // Back at the lamp (he respawned at the flag, or walked back): touching it gives the ghost again.
      play(sim, [(s) => (anyCarried(s) ? null : key(0))], { cap: 1 })
      const backDir = sim.player.x < lampX ? 1 : -1
      play(sim, [runTo(lampX, backDir, false), (s) => (anyCarried(s) ? null : key(0))], { cap: 500, stop: (s) => anyCarried(s) })
      expect(anyCarried(sim), `${name}: the ghost is fetchable again`).toBe(true)
    }
  })

  it('a ghost gone at any moment leaves the lamp room winnable: the lamp relights once no Echo lives', () => {
    for (const [name, enter, room, lampX, dir, awayX] of lampRooms) {
      const sim = enter(false)
      if (!anyCarried(sim)) play(sim, [runTo(lampX, dir, false), (s) => (anyCarried(s) ? null : key(0))], { cap: 400 })
      play(sim, [runTo(awayX, dir, false), jumpPress, echoPress], { cap: 400, stop: (s) => s.field.echoes.length === 1 })
      expect(sim.field.echoes.length, `${name}: an Echo is out`).toBe(1)
      play(sim, [(s) => (s.field.echoes.length === 0 ? null : key(0))], { cap: 400, stop: (s) => s.field.echoes.length === 0 })
      expect(sim.field.echoes.length, `${name}: the Echo is gone`).toBe(0)
      expect(allHome(sim), `${name}: the lamp is lit again`).toBe(true)
      expect(sim.echoRoom, `${name}: still the same room`).toBe(room)
      expect(sim.echoesLeft, `${name}: no ghost in hand`).toBe(0)
    }
  })
})

describe('the way back after a wasted ghost', () => {
  it('lamp hint: 3 s without progress with the lamp home shows it; walking on or taking the ghost clears it', () => {
    // Step 2's room: take the lamp, run to col 50, jump and leave the ghost (it stands where it was left),
    // land and stand still. The ghost fades after 240 f, the lamp comes home, and LAMP_HINT_F (180 f)
    // later the hint shows.
    const sim = toRoom1(false)
    let placed = -1
    let faded = -1
    let hintAt = -1
    let phase = 0
    let jumpF = 0
    let f = 0
    play(sim, [(s) => {
      const p = s.player
      if (phase === 0) {
        if (p.x >= 50 * TILE) { jumpF = f; phase = 1; f++; return key(1, true, true) }
        f++
        return key(1)
      }
      if (phase === 1) {
        const jf = f - jumpF
        f++
        if (s.field.echoes.length > 0 && jf > 12) phase = 2
        return key(0, jf < 12, false, false, jf === 10)
      }
      f++
      return key(0)
    }], { cap: 700, stop: (s) => s.lampHint, watch: (s, fr) => {
      if (placed < 0 && s.field.echoes.length > 0) placed = fr
      if (placed >= 0 && faded < 0 && s.field.echoes.length === 0) faded = fr
      if (hintAt < 0 && s.lampHint) hintAt = fr
    } })
    expect(sim.lampHint, 'the lamp hint shows').toBe(true)
    expect(sim.lampGhost, 'the lamp holds the ghost again').toBe('home')
    expect(hintAt - faded, 'the hint waits LAMP_HINT_F frames after the lamp comes home').toBeGreaterThanOrEqual(LAMP_HINT_F - 1)
    expect(hintAt - faded).toBeLessThanOrEqual(LAMP_HINT_F + 1)
    // Walking on by a tile clears it: he is on his way back to the lamp.
    play(sim, [() => key(-1)], { cap: 40, stop: (s) => !s.lampHint })
    expect(sim.lampHint, 'walking on clears the hint').toBe(false)
    // Walking to the lamp and taking the ghost: the ghost is in hand again and no hint shows.
    play(sim, [(s) => key(s.player.x < C.lamp1.col * TILE + 8 ? 1 : -1)], { cap: 300, stop: (s) => s.lampGhost === 'carried' })
    expect(sim.lampGhost, 'the lamp gives the ghost again').toBe('carried')
    play(sim, [() => key(0)], { cap: 300 })
    expect(sim.lampHint, 'no hint with the ghost in hand').toBe(false)
    // A fresh room where the lamp has not given its ghost yet: standing still shows no hint.
    const fresh = toRoom1(false)
    play(fresh, [() => key(0)], { cap: 400 })
    expect(fresh.lampHint, 'no hint before the lamp has given its ghost').toBe(false)
  })

  it('step 4: a player under the shut gate is pushed out of its column to the left, and the way back to the lamp works', () => {
    for (const grown of [false, true]) {
      const sim = toRoom5(grown)
      let phase = 0
      // The wrong idea: run right into the stream at the surface, leave the ghost at col 152 and keep
      // going right to the stream's end under the gate. The ghost drifts past the switch (the gate
      // opens and shuts again) and the player ends under the shut gate at the stream's end.
      play(sim, [(s) => {
        const p = s.player
        if (phase === 0) {
          const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
          if (Math.abs(p.x - 150 * TILE) < 2 && p.vx === 0) { phase = 1; return key(0) }
          return Math.abs(stop - 150 * TILE) < 2 ? key(0) : key(stop < 150 * TILE ? 1 : -1)
        }
        if (phase === 1) {
          if (s.frames % 240 === 20) { phase = 2; return key(1) }
          return key(0)
        }
        return key(1, false, false, false, p.x >= 152 * TILE && s.field.echoes.length === 0 && s.lampGhost === 'carried')
      }], { cap: 400 })
      const gate = sim.switches.doors.find((d) => d.x === C.gate4.col * TILE)!
      const gateLeft = C.gate4.col * TILE
      expect(gate.open, `${grown ? 'grown' : 'small'}: the gate is shut again`).toBe(false)
      // Pushed out of the gate's column: his right edge is at the gate's left edge (x = 162.25), not
      // inside it (before: 163.25, his box 2612..2624 under the door box 2608..2624).
      expect(sim.player.x + 12, `${grown ? 'grown' : 'small'}: pushed out to the gate's left edge`).toBeLessThanOrEqual(gateLeft + 0.01)
      expect(sim.player.x, 'still at the stream’s end').toBeGreaterThan(160 * TILE)
      // The way back works: walk to the lamp at col 147 (through the stream; the eel may catch him and
      // put him back at the checkpoint at col 144) and take the ghost.
      play(sim, [(s) => key(s.player.x < C.lamp4.col * TILE + 8 ? 1 : -1)], { cap: 900, stop: (s) => s.lampGhost === 'carried' })
      expect(sim.lampGhost, 'the lamp gives the ghost again').toBe('carried')
      expect(sim.echoRoom, 'still in step 4').toBe(5)
    }
  })

  it('step 4: no push while the gate is open; a player in the doorway holds the door open and is not pushed', () => {
    const sim = toRoom5(false)
    const gate = sim.switches.doors.find((d) => d.x === C.gate4.col * TILE)!
    // An Echo on the switch at (160,23) holds the gate open: a player under the gate is left where he is.
    expect(placeEcho(sim.field, { x: 160 * TILE, y: 23 * TILE - 16, w: 12, h: 16 }, sim.map), 'an Echo on the switch').toBe(true)
    sim.player.x = C.gate4.col * TILE + 4
    sim.player.y = 24 * TILE - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    for (let f = 0; f < 3; f++) stepSim(sim, key(0))
    expect(gate.open, 'the Echo holds the gate open').toBe(true)
    expect(sim.player.x, 'not pushed while the gate is open').toBe(C.gate4.col * TILE + 4)
    // The Echo fades: the gate shuts and the player is pushed out to its left.
    play(sim, [() => key(0)], { cap: 300, stop: (s) => s.field.echoes.length === 0 })
    for (let f = 0; f < 3; f++) stepSim(sim, key(0))
    expect(gate.open, 'the gate shuts').toBe(false)
    expect(sim.player.x + 12, 'pushed out when the gate shuts').toBeLessThanOrEqual(C.gate4.col * TILE + 0.01)
    // A player in the doorway on the walk holds the shut gate open (a door never closes on him) and is not pushed.
    const walk = toRoom5(false)
    const walkGate = walk.switches.doors.find((d) => d.x === C.gate4.col * TILE)!
    walk.player.x = C.gate4.col * TILE + 4
    walk.player.y = 21 * TILE - walk.player.h
    walk.player.vx = 0
    walk.player.vy = 0
    walk.player.grounded = true
    for (let f = 0; f < 3; f++) stepSim(walk, key(0))
    expect(walkGate.open, 'the player in the doorway holds the gate open').toBe(true)
    expect(walk.player.x, 'not pushed out of the doorway').toBe(C.gate4.col * TILE + 4)
    play(walk, [() => key(1)], { cap: 60, stop: (s) => s.player.x >= (C.gate4.col + 3) * TILE })
    expect(walk.player.x, 'he can walk on through the doorway').toBeGreaterThan((C.gate4.col + 1) * TILE)
  })
})

describe('step 3’s plate answers only the Mirror-Slime', () => {
  it('Pip and an Echo on the plate leave the gate shut; the slime brought by the two warps opens it', () => {
    const sim = toRoom2(false)
    const plate = sim.switches.switches.find((sw) => sw.x === C.plate3.col * TILE)!
    const gate = sim.switches.doors.find((d) => d.x === C.gate3.col * TILE)!
    expect(plate.slimeOnly, 'the plate is slime-only').toBe(true)
    // Take the lamp at col 80 and walk to the plate at (84,27), standing on it: the gate stays shut.
    play(sim, [(s) => {
      const target = C.plate3.col * TILE + 8
      const p = s.player
      if (Math.abs(p.x - target) < 2 && p.vx === 0) return key(0)
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      return Math.abs(stop - target) < 2 ? key(0) : key(stop < target ? 1 : -1)
    }], {
      cap: 400,
      stop: (s) => s.lampGhost === 'carried' && Math.abs(s.player.x - (C.plate3.col * TILE + 8)) < 2 && s.player.vx === 0,
    })
    expect([sim.lampGhost, Math.abs(sim.player.x - (C.plate3.col * TILE + 8)) < 2], 'Pip stands on the plate with the ghost in hand').toEqual(['carried', true])
    for (let f = 0; f < 3; f++) stepSim(sim, key(0))
    expect(gate.open, 'Pip on the plate does not open the gate').toBe(false)
    // An Echo left low over the plate: jump from the plate and press Echo on the first frames.
    let placed = false
    for (let f = 0; f < 30 && !placed; f++) {
      stepSim(sim, key(0, f < 4, f === 0, false, f === 1))
      if (sim.field.echoes.length > 0) placed = true
    }
    expect(placed, 'an Echo is placed over the plate').toBe(true)
    for (let f = 0; f < 3; f++) stepSim(sim, key(0))
    expect(gate.open, 'an Echo on the plate does not open the gate').toBe(false)
    expect(sim.plateRefused, 'the ghost on the plate is refused (the bubble and the sound)').toBe(true)
    // The room's own way: the slime is brought to the plate by the two warps, and it opens the gate.
    const room = toRoom2(false)
    let openedBy: string | null = null
    play(room, room2Plan(), {
      cap: 2500,
      stop: (s) => s.echoRoom >= 3 || s.deaths > 0,
      watch: (s) => {
        if (openedBy !== null) return
        const g = s.switches.doors.find((d) => d.x === C.gate3.col * TILE)!
        if (!g.open) return
        const pl = s.switches.switches.find((sw) => sw.x === C.plate3.col * TILE)!
        const slime = s.enemies.enemies.find((e) => e.kind === 'mirror-slime')!
        const p = s.player
        const onPlate = p.x + 12 > pl.x && p.x < pl.x + pl.w && p.y + p.h > pl.y && p.y < pl.y + pl.h
        const slimeOn = slime.x + slime.w > pl.x && slime.x < pl.x + pl.w && slime.y + slime.h > pl.y && slime.y < pl.y + pl.h
        openedBy = onPlate ? 'pip' : slimeOn ? 'slime' : 'other'
      },
    })
    expect(openedBy, 'the slime opens the gate').toBe('slime')
    expect([room.echoRoom >= 3, room.deaths], 'the intended way still clears step 3').toEqual([true, 0])
  })
})

describe('3b: two ways through — warp or lure', () => {
  // From the room's entry (the flag at (106,17) claimed, both lamps home), small and grown:
  //   the warp way (the page's way: the front lamp only, the ghost left at the deck's end, the lure
  //     back to col 110, the warp) and the lure way (both lamps, both ghosts left on the deck, the
  //     Chaser parked under them, the wait at the step's foot for the lamps to come home, then out).
  // Both clear with no death. A player who takes both lamps, leaves both ghosts and then changes their
  // mind (walks back to the dark lamps at cols 107 and 105, recalls both ghosts) still gets out by the
  // warp way: there is no dead end on the lure way.
  const frames = (grown: boolean, move: Move): { frames: number; deaths: number; room: number; warps: number } => {
    const sim = startRoom(LEVEL_ROWS, rules, 4, grown)
    let f = 0
    let warps = 0
    let prevWarp = sim.warpFired
    for (; f < 1500 && sim.echoRoom < 5 && sim.deaths === 0; f++) {
      stepSim(sim, move(sim, f) ?? key(0))
      if (sim.warpFired && !prevWarp && !sim.warpRefused) warps += 1
      prevWarp = sim.warpFired
    }
    return { frames: f, deaths: sim.deaths, room: sim.echoRoom, warps }
  }
  it('the warp way and the lure way both clear, small and grown, and changing your mind still gets out', () => {
    for (const grown of [false, true]) {
      const warp = frames(grown, stair3bWay({ deckOnly: true }))
      const lure = frames(grown, lure3bWay())
      const mind = frames(grown, lure3bWay({ changeMind: true }))
      console.log(`3b ${grown ? 'grown' : 'small'} from the room entry: warp ${warp.frames} f, lure ${lure.frames} f, lure then change of mind ${mind.frames} f`)
      expect([warp.room, warp.deaths, warp.warps], `${grown ? 'grown' : 'small'}: the warp way clears with one warp`).toEqual([5, 0, 1])
      expect([lure.room, lure.deaths, lure.warps], `${grown ? 'grown' : 'small'}: the lure way clears with no warp`).toEqual([5, 0, 0])
      expect([mind.room, mind.deaths, mind.warps], `${grown ? 'grown' : 'small'}: changing your mind still gets out, by the warp`).toEqual([5, 0, 1])
      // Measured 2026-12-24 with the beetle's fold: warp 630/614 f, lure 502/520 f (small/grown): the
      // scripted lure is the faster one in both tiers (its wait for the fade is shorter than the warp
      // way's run back and its wait at the tunnel for the beetle).
    }
  })
})
