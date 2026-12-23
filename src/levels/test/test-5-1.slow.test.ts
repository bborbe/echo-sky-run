// Level 5-1's plain room, "BORROWED TIME" (layout A "Four lamps"), proved through the real `stepSim`:
//
//   1. the intended way clears the whole room in one script, with all three Relic Coins, and one restart
//      for the first coin;
//   2. no step can be passed without an Echo (measured jump apex, the measured sprint-jump reach, the
//      toolkit's static door proof), and every way is wide enough for grown Pip;
//   3. every wasted Echo ends in a restart, and a collected coin stays collected;
//   4. once the spikes are up the Royal Beetle cannot be passed, small or grown Pip (a frame-by-frame
//      search through the real step, with a positive control with the beetle gone);
//   5. `checkEchoRooms` for all four rooms — an inconclusive answer is never counted as a pass.
//
// The searches merge nearly equal states (1 px sideways, 2 px up, 1 px/f velocity), like the design's
// own searches: "not reached" is strong evidence, not a mathematical proof. The static proofs are complete.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { inWonPlace } from '../../game/echo-rooms.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SUPER_H, TILE } from '../../physics/constants.ts'
import { overlapsSolid } from '../../physics/collision.ts'
import { jumpEnvelope } from '../../physics/jump-envelope.ts'
import { createPlayer } from '../../physics/player.ts'
import { findCheckpoints, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { checkEchoRooms } from '../../toolkit/echo-room-check.ts'
import { proveDoorSealed } from '../../toolkit/door-seal.ts'
import { maxJumpReach } from '../../toolkit/level.ts'
import { cloneSim, type ReachTarget } from '../../toolkit/reachability.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_1_COLS as C } from './test-5-1.level.ts'

const rules = flagRules(LEVEL_META as never)
const map = parseLevel(LEVEL_ROWS)
const checkpoints = findCheckpoints(map)
const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const key = (dir: -1 | 0 | 1, jump = false, pressed = false, sprint = false, echo = false): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: pressed,
  sprint,
  echoPressed: echo,
})

type Move = (sim: SimState, f: number) => SimInput | null
const wait = (n: number): Move => (_, f) => (f < n ? key(0) : null)
const runTo = (x: number, dir: -1 | 1, sprint: boolean): Move => (s) => ((dir > 0 ? s.player.x >= x : s.player.x <= x) ? null : key(dir, false, false, sprint))
const settle = (x: number): Move => (s) => {
  const p = s.player
  if (Math.abs(p.x - x) < 2 && p.vx === 0) return null
  const stop = p.x + Math.sign(p.vx) * (p.vx * p.vx) / (2 * 0.0625)
  return Math.abs(stop - x) < 2 ? key(0) : key(stop < x ? 1 : -1)
}
const jump = (dir: -1 | 0 | 1, o: { hold?: number; echoAt?: number; sprint?: boolean; dirFrom?: number; dirTo?: number } = {}): Move => {
  let left = false
  return (s, f) => {
    if (f > 0 && !s.player.grounded) left = true
    if (left && s.player.grounded) return null
    if (f > 200) return null
    const d = f >= (o.dirFrom ?? 0) && f < (o.dirTo ?? 1e9) ? dir : 0
    return key(d, f < (o.hold ?? 1e9), f === 0, o.sprint ?? false, f === o.echoAt)
  }
}
function play(sim: SimState, plan: readonly Move[], o: { cap?: number; stop?: (s: SimState) => boolean; watch?: (s: SimState, f: number, i: number) => void } = {}): number {
  let f = 0
  let i = 0
  let at = 0
  const cap = o.cap ?? 6000
  while (f < cap) {
    let input: SimInput | null = i < plan.length ? plan[i]!(sim, at) : key(0)
    while (input === null && i < plan.length) {
      i++
      at = 0
      input = i < plan.length ? plan[i]!(sim, 0) : key(0)
    }
    stepSim(sim, input as SimInput)
    f++
    at++
    o.watch?.(sim, f, i)
    if (o.stop?.(sim)) break
    if (i >= plan.length && at > 400) break
  }
  return f
}

const L = 512 // step 2's base column (32) in pixels
const S3 = C.step3 * TILE
const B4 = C.step4 * TILE
const HATCH = C.hatchFirst - C.step4

const home: Move = (() => {
  let at = -99
  return (s, n) => {
    const p = s.player
    if (p.x >= S3 + 290) return null
    if (p.grounded && !p.onPlatform && p.x > S3 + 148 && p.x < S3 + 182 && n - at > 8) at = n
    return key(1, n - at < 6, n === at, false)
  }
})()

/** The intended way through the whole room, taking all three Relic Coins. Step 1's first Echo goes to the
 * coin and the room gives itself back; the second reaches the ledge. Step 4 takes the nook coin too. */
function intendedPlan(): Move[] {
  return [
    // step 1: the coin, then wait for the empty lamp to give the room back
    settle(194), jump(0, { echoAt: 24, hold: 24 }), wait(20), jump(0), wait(5),
    wait(400),
    // step 1: the ledge, then walk across it to C0 and drop into step 2
    settle(290), jump(0, { echoAt: 24, hold: 24 }), wait(20), jump(1), wait(30), runTo(540, 1, false), wait(60),
    // step 2: onto the plank, over the gate, and the Echo bridge over the pit with the coin
    settle(150 + L), jump(0), runTo(150 + L, 1, true), runTo(192 + L, 1, true), jump(1, { sprint: true }),
    runTo(420 + L, 1, true), jump(1, { sprint: true, echoAt: 30, hold: 30, dirTo: 30 }), jump(1, { sprint: true }), wait(5),
    // step 3: stomp the beetle, walk back, Echo on the switch under the stone, through the tunnel and gate
    wait(0), runTo(1450, 1, false), (_s, f) => (f < 8 ? key(1, true, f === 0, false) : null), wait(8),
    runTo(S3 + 140, -1, false), settle(S3 + 104), jump(0, { echoAt: 16, hold: 16 }), wait(20), home,
    // step 4: the Echo on the tall switch is the step up to the gallery; the nook coin, then the chamber
    settle(150 + B4), jump(0, { echoAt: 16, hold: 16, sprint: true }), jump(1, { sprint: true }),
    runTo(B4 + (HATCH - 1) * 16, 1, true), jump(1, { sprint: true, dirTo: 40, hold: 14 }),
    runTo(B4 + (HATCH + 4) * 16 - 8, 1, true), runTo(B4 + (HATCH + 3) * 16 + 2, -1, true), wait(10),
    runTo(1e9, 1, true), wait(10),
  ]
}

/** The intended way up to the start of room `room` (0 = fresh sim). */
function toRoom(room: number): SimState {
  const sim = createSim(map, NO_ASSISTS, rules)
  if (room === 0) return sim
  play(sim, intendedPlan(), {
    cap: 4000,
    stop: (s) => s.echoRoom >= room && s.player.grounded,
  })
  expect(sim.echoRoom, `reached room ${room}`).toBe(room)
  return sim
}

describe('the intended way through BORROWED TIME', () => {
  it('clears the whole room in one script, takes all three Relic Coins, and needs one restart for the first coin', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    const echoAt: (number | null)[] = [null, null, null, null]
    const need: (number | null)[] = [null, null, null, null]
    let lastLeft = sim.echoesLeft
    let lastRestarts = 0
    let lastRoom = 0
    let superAtStep3 = false
    const total = play(sim, intendedPlan(), {
      cap: 4000,
      stop: (s) => s.goalReached || s.deaths > 0,
      watch: (s, f) => {
        if (s.echoesLeft < lastLeft) echoAt[s.echoRoom] = f
        lastLeft = s.echoesLeft
        if (s.roomRestarts !== lastRestarts) {
          echoAt[s.echoRoom] = null
          lastRestarts = s.roomRestarts
        }
        if (s.echoRoom !== lastRoom) {
          if (s.echoRoom === 2) superAtStep3 = s.power === 'super'
          lastRoom = s.echoRoom
        }
        const rule = LEVEL_META.echoRooms[s.echoRoom]
        if (need[s.echoRoom] === null && echoAt[s.echoRoom] !== null && s.player.grounded && inWonPlace(rule, s.player.x, s.player.y, s.player.h)) {
          need[s.echoRoom] = f - (echoAt[s.echoRoom] as number)
        }
      },
    })
    expect(sim.goalReached, 'the goal was reached').toBe(true)
    expect(sim.deaths, 'no death on the way').toBe(0)
    expect(sim.roomRestarts, 'only the first coin costs a restart').toBe(1)
    expect(sim.relicCoins.coins.map((c) => c.collected)).toEqual([true, true, true])
    expect(sim.power, 'the goal is reached big, as the midpoint flag left him').toBe('super')
    expect(superAtStep3, 'step 3 starts with grown Pip').toBe(true)
    // The 3-second rule on the way every player takes: 180 frames from leaving the Echo to the won place.
    expect(need[0], 'step 1 ledge').toBeLessThanOrEqual(180)
    expect(need[1], 'step 2 pit').toBeLessThanOrEqual(180)
    expect(need[2], 'step 3 tunnel').toBeLessThanOrEqual(180)
    // Step 4 with the optional coin fits the Echo's 240 frames (the design: 173-192, spare 12 to 240).
    expect(need[3], 'step 4 with the nook coin').toBeLessThanOrEqual(240)
    expect(need[0]! + need[1]! + need[2]! + need[3]!).toBeGreaterThan(0)
    // eslint-disable-next-line no-console
    console.log(`BORROWED TIME clear: ${total} f (${(total / 60).toFixed(1)} s); Echo to won: step 1 ${need[0]} f, step 2 ${need[1]} f, step 3 ${need[2]} f, step 4 with coin ${need[3]} f`)
  })

  it('step 4 without the optional coin fits in 180 frames from leaving the Echo to the chamber', () => {
    const sim = toRoom(3)
    const echoAt: number[] = []
    let need: number | null = null
    let placed: number | null = null
    const plan: Move[] = [
      settle(150 + B4), jump(0, { echoAt: 16, hold: 16, sprint: true }), wait(20), jump(1, { sprint: true }),
      runTo(1e9, 1, true), wait(10),
    ]
    play(sim, plan, {
      cap: 1500,
      stop: (s) => s.goalReached || s.deaths > 0,
      watch: (s, f) => {
        if (s.echoesLeft === 0 && placed === null && s.field.echoes.length > 0) {
          placed = f
          echoAt.push(f)
        }
        if (need === null && placed !== null && s.player.grounded && inWonPlace(LEVEL_META.echoRooms[3], s.player.x, s.player.y, s.player.h)) need = f - placed
      },
    })
    expect(sim.goalReached, 'the goal was reached without the coin').toBe(true)
    expect(sim.deaths).toBe(0)
    expect(sim.relicCoins.coins.filter((c) => c.collected)).toHaveLength(2)
    expect(need, 'step 4 plain').toBeLessThanOrEqual(180)
  })
})

describe('no step can be passed without an Echo', () => {
  const floorRow = 18

  it('step 1: the ledge is six tiles up, above the measured jump apex, and the floor is the only other standing place', () => {
    const apex = jumpEnvelope().apexPx
    const ledgeRise = floorRow * TILE - (floorRow - 6) * TILE
    expect(ledgeRise).toBe(6 * TILE)
    expect(apex, 'the best jump lifts the feet under 96 px').toBeLessThan(ledgeRise)
    // Every standing cell in room 0 is the floor (row 17, cols 1..19) or the ledge top (row 11, cols 20..30):
    // the cage is sealed and nothing else has a top with a free cell above it.
    const standing: string[] = []
    for (let col = 0; col < C.checkpoint0; col++) {
      for (let row = 1; row < map.rows; row++) {
        const ch = tileAt(map, col, row)
        if (ch !== '#' && ch !== '=') continue
        const above = tileAt(map, col, row - 1)
        if (above === '#' || above === '=') continue
        standing.push(`${col},${row}`)
      }
    }
    const cellsAtRow = (row: number): string[] => standing.filter((s) => Number(s.split(',')[1]) === row).map((s) => s.split(',')[0]!)
    // The floor (row 18, cols 1..19), the sealed cage's own floor (row 17, cols 21..24) and the ledge (row 12, cols 20..30)
    // are every standing surface in room 0.
    expect(cellsAtRow(18)).toEqual(Array.from({ length: 19 }, (_, i) => String(i + 1)))
    expect(cellsAtRow(17)).toEqual(['21', '22', '23', '24'])
    expect(cellsAtRow(12)).toEqual(Array.from({ length: 11 }, (_, i) => String(20 + i)))
    expect(standing).toHaveLength(19 + 4 + 11)
    // The cage is sealed on every side, so nobody stands in it and nothing leaves it.
    for (let row = C.cageRowFirst; row <= C.cageRowLast; row++) {
      expect(tileAt(map, C.cageFirst - 1, row)).toBe('#')
      expect(tileAt(map, C.cageLast + 1, row)).toBe('#')
      for (let col = C.cageFirst; col <= C.cageLast; col++) {
        expect(tileAt(map, col, C.cageRowFirst - 1)).toBe('#')
        expect(tileAt(map, col, C.cageRowLast + 1)).toBe('#')
      }
    }
  })

  it('step 2: the 13-tile pit is wider than the measured sprint jump, with nothing to stand on across it', () => {
    expect(maxJumpReach()).toBeLessThan((C.pitLast - C.pitFirst + 1) * TILE)
    for (let col = C.pitFirst; col <= C.pitLast; col++) {
      for (let row = 0; row < floorRow; row++) {
        const ch = tileAt(map, col, row)
        // Only the Relic Coin hangs over the pit: nothing solid or one-way to stand on.
        expect(ch === '.' || ch === 'c', `${col},${row} is ${ch}`).toBe(true)
      }
    }
    // A real jump carries at most maxJumpReach() px horizontally; the pit is 13 tiles = 208 px.
    expect((C.pitLast - C.pitFirst + 1) * TILE).toBe(208)
  })

  it('step 3: the static door proof seals the target; the tunnel gate runs to the map top and its switch is 160 px away', () => {
    const target: ReachTarget = { kind: 'rect', x: C.checkpoint2 * TILE, y: 0, w: TILE, h: map.rows * TILE }
    const proof = proveDoorSealed(map, target, rules)
    expect(proof, 'proveDoorSealed applies').not.toBeNull()
    // The gate and the wall over it run from the floor to the map's top: rows 0..14 solid, rows 15..17 the door.
    for (let col = C.gateWallFirst; col <= C.gateWallLast; col++) {
      for (let row = 0; row <= 14; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
    }
    // The door tile sits on the floor row (17); its 48 px box spans rows 15..17.
    expect(tileAt(map, C.gate3, 17)).toBe('D')
    // Its nearest switch is the room's own, 11 tiles (176 px) away, more than a player box plus a frame of travel.
    const gapPx = (C.gate3 - C.switch3) * TILE
    expect(gapPx).toBeGreaterThan(PLAYER_W + 3)
  })

  it('step 4: the static door proof seals the goal; the hatch is the chamber’s only opening and the gallery is above the jump apex', () => {
    const proof = proveDoorSealed(map, { kind: 'goal' }, rules)
    expect(proof, 'proveDoorSealed applies').not.toBeNull()
    // The chamber below the hatch is closed on every other side: gallery block left, nook and roof over it, the wall right.
    for (let row = 12; row <= 17; row++) expect(tileAt(map, C.galleryLast, row)).toBe('#')
    for (let col = C.nookFirst; col <= C.nookLast; col++) for (let row = 12; row <= 14; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
    for (let col = C.chamberRoofFirst; col <= C.rightWall; col++) for (let row = 0; row <= 14; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
    for (let col = C.hatchFirst; col <= C.hatchLast; col++) {
      expect(tileAt(map, col, 14)).toBe('D')
      for (let row = 12; row <= 13; row++) expect(tileAt(map, col, row)).toBe('.')
      for (let row = 15; row <= 17; row++) expect(tileAt(map, col, row)).toBe('.')
    }
    const gapPx = (C.hatchFirst - C.switch4.col) * TILE
    expect(gapPx).toBeGreaterThan(PLAYER_W + 3)
    // The gallery top is 6 tiles (96 px) above the floor, above the measured apex (85.3 px).
    expect(floorRow * TILE - (floorRow - 6) * TILE).toBe(96)
    expect(jumpEnvelope().apexPx).toBeLessThan(96)
  })

  it('keeps every way wide enough for grown Pip (26 px): tunnel, hatch and chamber each leave 48 px', () => {
    // Step 3's tunnel: rows 14..16 free between the tunnel floor (row 17) and the solid above (row 13).
    for (let col = C.tunnelFirst; col <= C.tunnelLast; col++) {
      for (let row = 14; row <= 16; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || ch === 'y', `${col},${row} is ${ch}`).toBe(true)
      }
      expect(tileAt(map, col, 13)).toBe('#')
      expect(tileAt(map, col, 17)).toBe('#')
    }
    // Step 4's hatch opening and the chamber below it: rows 15..17 free.
    for (let col = C.hatchFirst; col <= C.hatchLast; col++) {
      for (let row = 15; row <= 17; row++) expect(tileAt(map, col, row)).toBe('.')
    }
    for (let col = C.hatchFirst; col <= C.rightWall - 1; col++) {
      for (let row = 15; row <= 17; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || ch === 'F', `${col},${row} is ${ch}`).toBe(true)
      }
    }
    expect(3 * TILE).toBeGreaterThan(SUPER_H)
    // Step 1's cage, where the beetle is shown: also three tiles high (48 px), so its raised spikes fit.
    for (let row = C.cageRowFirst; row <= C.cageRowLast; row++) expect(C.cageRowLast - C.cageRowFirst + 1).toBe(3)
    // Step 3's stone over the switch leaves five free rows (80 px) under it, the switch tile aside.
    for (let col = C.switch3 - 1; col <= C.switch3 + 1; col++) {
      expect(tileAt(map, col, 12)).toBe('#')
      for (let row = 13; row <= 17; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || (col === C.switch3 && row === 14 && ch === 's'), `${col},${row} is ${ch}`).toBe(true)
      }
    }
  })
})

describe('every wasted Echo ends in a restart, and a collected coin stays collected', () => {
  it('step 1: the Echo spent on the coin gives the room back with the coin kept', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    play(sim, [settle(194), jump(0, { echoAt: 24, hold: 24 }), wait(20), jump(0), wait(5)], { cap: 400 })
    expect(sim.relicCoins.coins[1]!.collected, 'the coin over the start').toBe(true)
    expect(sim.echoesLeft).toBe(0)
    play(sim, [wait(400)], { cap: 500, stop: (s) => s.roomRestarts > 0 })
    expect(sim.roomRestarts).toBe(1)
    expect(sim.deaths).toBe(0)
    expect(sim.echoesLeft).toBe(1)
    expect(sim.player.x).toBe(C.spawn * TILE)
    expect(sim.relicCoins.coins[1]!.collected, 'the coin stays collected after the restart').toBe(true)
  })

  it('step 2: the Echo spent on the switch opens the gate and leaves the pit; the room restarts at C0', () => {
    const sim = toRoom(1)
    play(sim, [settle(C.switch2 * TILE + 2), jump(0, { echoAt: 10, hold: 10 }), wait(10)], { cap: 200 })
    expect(sim.echoesLeft).toBe(0)
    expect(sim.switches.doors.find((d) => d.x === C.gate2 * TILE)?.open, 'the gate is open').toBe(true)
    play(sim, [wait(500)], { cap: 600, stop: (s) => s.roomRestarts > 1 })
    expect(sim.roomRestarts).toBe(2)
    expect(sim.deaths).toBe(0)
    expect(sim.echoRoom).toBe(1)
    expect(sim.echoesLeft).toBe(1)
    expect(sim.player.x).toBe(C.checkpoint0 * TILE)
    expect(sim.switches.doors.find((d) => d.x === C.gate2 * TILE)?.open, 'the gate shut again').toBe(false)
  })

  it('step 3: the Echo spent on the switch with the beetle alive ends in a restart at C1', () => {
    const sim = toRoom(2)
    play(sim, [settle(C.switch3 * TILE + 2), jump(0, { echoAt: 5, hold: 5 }), wait(10)], { cap: 200 })
    expect(sim.echoesLeft).toBe(0)
    expect(sim.switches.doors.find((d) => d.x === C.gate3 * TILE)?.open, 'the gate is open').toBe(true)
    const beetle = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle' && e.x > S3)!
    expect(beetle.royalState, 'the last lamp is out: the beetle is armed').not.toBe('walk')
    play(sim, [wait(500)], { cap: 600, stop: (s) => s.roomRestarts > 1 })
    expect(sim.roomRestarts).toBe(2)
    expect(sim.deaths).toBe(0)
    expect(sim.echoRoom).toBe(2)
    expect(sim.echoesLeft).toBe(1)
    expect(sim.player.x).toBe(C.checkpoint1 * TILE)
    stepSim(sim, STILL)
    expect(beetle.royalState, 'the lamps lit again: the beetle folded').toBe('walk')
  })

  it('step 4: the Echo on the tall switch, not stepped on, ends in a restart at C2', () => {
    const sim = toRoom(3)
    expect(sim.power, 'grown Pip in step 4').toBe('super')
    play(sim, [settle(C.switch4.col * TILE + 2), jump(0, { echoAt: 5, hold: 5 }), wait(10)], { cap: 200 })
    expect(sim.echoesLeft).toBe(0)
    expect(sim.switches.doors.filter((d) => d.x >= C.hatchFirst * TILE && d.x <= C.hatchLast * TILE).every((d) => d.open), 'the hatch is open').toBe(true)
    play(sim, [wait(500)], { cap: 600, stop: (s) => s.roomRestarts > 1 })
    expect(sim.roomRestarts).toBe(2)
    expect(sim.deaths).toBe(0)
    expect(sim.echoRoom).toBe(3)
    expect(sim.echoesLeft).toBe(1)
    expect(sim.player.x).toBe(C.checkpoint2 * TILE)
    expect(sim.switches.doors.filter((d) => d.x >= C.hatchFirst * TILE && d.x <= C.hatchLast * TILE).every((d) => !d.open), 'the hatch shut again').toBe(true)
  })
})

describe('the raised Royal Beetle cannot be passed in the tunnel', () => {
  const S3 = C.step3 * TILE
  const BEETLE_Y = 17 * TILE - 16
  const WON_X = C.gate3 * TILE + TILE

  interface Start {
    readonly power: 'small' | 'super'
    readonly x: number
    readonly hOver: number
    readonly vx: number
    readonly beetleX: number
    readonly dir: -1 | 1
  }

  /** Step 3 with the spikes up, the Echo holding the switch (so the gate is open), Pip on the approach. */
  function startSim(s: Start, beetleDead: boolean): SimState {
    const sim = createSim(map, NO_ASSISTS, rules)
    const cp = checkpoints[1]!
    sim.echoRoom = 2
    sim.echoesLeft = 0
    sim.restartHold = 0
    sim.echoLampFlashF = 0
    sim.echoRelightF = -1
    sim.respawn = { x: cp.x, y: cp.y }
    sim.nextCheckpoint = checkpoints[2] ?? null
    sim.nextCheckpointIndex = 2
    sim.checkpoint = cp
    sim.enemies.enemies = sim.enemies.enemies.filter((e) => e.kind === 'royal-beetle' && e.x > S3)
    if (beetleDead) sim.enemies.enemies.length = 0
    else {
      const b = sim.enemies.enemies[0]!
      b.x = s.beetleX
      b.vx = s.dir * 0.5
      b.vy = 0
      b.royalState = 'spiked'
      b.h = 36
      b.y = BEETLE_Y - 20
    }
    const h = s.power === 'super' ? SUPER_H : 14
    const floorY = s.x >= C.tunnelFirst * TILE ? 17 * TILE : 18 * TILE
    const player = createPlayer(s.x, floorY - s.hOver - h, h)
    player.vx = s.vx
    player.vy = 0
    player.grounded = s.hOver === 0
    sim.player = player
    if (s.power === 'super') sim.power = 'super'
    sim.field.echoes.push({ x: C.switch3 * TILE + 2, y: 14 * TILE, w: PLAYER_W, h: 14, life: 240 })
    return sim
  }

  function overlapsBeetle(s: Start): boolean {
    const h = s.power === 'super' ? SUPER_H : 14
    const floorY = s.x >= C.tunnelFirst * TILE ? 17 * TILE : 18 * TILE
    const y = floorY - s.hOver - h
    // The raised beetle's box is y 236..272 (BEETLE_Y is the folded body's top, 20 px under the spikes' top).
    return s.x + PLAYER_W > s.beetleX + 0.01 && s.x < s.beetleX + 16 - 0.01 && y + h > BEETLE_Y - 20 + 0.01 && y < BEETLE_Y + 20 - 0.01
  }

  /** A frame-by-frame search over the tunnel: every key combination each frame, deaths and restarts discarded. */
  function search(start: SimState, maxStates: number): { found: boolean; states: number; capped: boolean } {
    const seen = new Set<string>()
    const k = (sim: SimState): string => {
      const p = sim.player
      const b = sim.enemies.enemies[0]
      const e = sim.field.echoes[0]
      return (
        `${Math.round(p.x)},${Math.round(p.y / 2)},${Math.round(p.vx)},${Math.round(p.vy)},` +
        `${p.grounded ? 1 : 0}${p.coyote > 0 ? 1 : 0}${p.jumpBuffer > 0 ? 1 : 0},${p.h},${sim.power},${sim.invuln > 0 ? 1 : 0},` +
        (b === undefined ? 'x' : `${Math.round(b.x / 4)},${b.vx > 0 ? 1 : 0}`) +
        ',' +
        (e === undefined ? 'n' : `${e.life >> 4}`)
      )
    }
    let layer: SimState[] = [start]
    seen.add(k(start))
    let frames = 0
    while (layer.length > 0 && frames < 260) {
      const next: SimState[] = []
      frames++
      for (const sim of layer) {
        const p = sim.player
        const can = p.grounded || p.coyote > 0
        const presses: readonly (readonly [boolean, boolean])[] = can
          ? [[false, false], [true, true]]
          : [[false, false], [true, false], [true, true]]
        for (const dir of [1, 0, -1] as const) {
          for (const [jumpHeld, pressed] of presses) {
            for (const sprint of [false, true]) {
              const c = cloneSim(sim)
              stepSim(c, key(dir, jumpHeld, pressed, sprint))
              if (c.deaths > 0 || c.roomRestarts > 0) continue
              if (c.player.x >= WON_X) return { found: true, states: seen.size, capped: false }
              // Retreating far left of the tunnel and losing the Echo (the gate shuts) cannot reach the far side.
              if (c.player.x < 1430 || c.field.echoes.length === 0) continue
              const id = k(c)
              if (seen.has(id)) continue
              seen.add(id)
              next.push(c)
            }
          }
        }
        if (seen.size > maxStates) return { found: false, states: seen.size, capped: true }
      }
      layer = next
    }
    return { found: false, states: seen.size, capped: false }
  }

  it('not with small Pip and not with grown Pip: no start reaches past the gate; with the beetle gone the same search does', () => {
    let runs = 0
    let states = 0
    let capped = 0
    for (const power of ['small', 'super'] as const) {
      for (const x of [1448, 1476]) {
        for (const hOver of [0, 40]) {
          for (const vx of [-2.25, 0, 2.25]) {
            for (const beetleX of [1472, 1484, 1496, 1508]) {
              for (const dir of [-1, 1] as const) {
                const s: Start = { power, x, hOver, vx, beetleX, dir }
                if (overlapsBeetle(s)) continue
                const probe = startSim(s, false)
                if (overlapsSolid({ x: probe.player.x, y: probe.player.y, w: PLAYER_W, h: probe.player.h }, map)) continue
                const r = search(probe, 150000)
                runs++
                states += r.states
                if (r.found) expect.fail(`a start got past the raised beetle: ${JSON.stringify(s)}`)
                if (r.capped) capped++
              }
            }
          }
        }
      }
    }
    expect(runs).toBeGreaterThan(80)
    expect(capped, 'every start settled (no state cap reached)').toBe(0)
    expect(states).toBeGreaterThan(1000)
    // The known-positive control: with the beetle gone, the same search reaches the far side, small and big.
    for (const power of ['small', 'super'] as const) {
      const c = search(startSim({ power, x: 1448, hOver: 0, vx: 0, beetleX: 1472, dir: 1 }, true), 150000)
      expect(c.found, `control with the beetle gone (${power})`).toBe(true)
    }
  })
})

describe('checkEchoRooms for all four rooms', () => {
  it('passes all four rooms; an inconclusive answer is never counted as a pass', () => {
    const report = checkEchoRooms({ rows: LEVEL_ROWS, rules }, { caps: { maxStates: 3000, maxFrames: 400 } })
    const summary = report.rooms
      .map((r) => {
        const bad = r.spots.filter((s) => (s.won && s.verdict !== 'reachable') || (!s.won && s.verdict !== 'unreachable'))
        return `room ${r.room}: ${r.verdict}${r.reason !== null ? ` (${r.reason})` : ''} — ${bad.length} odd spots: ${bad.slice(0, 3).map((s) => `${s.col},${s.row} won=${s.won} ${s.verdict}`).join(' | ')}`
      })
      .join('\n')
    expect(report.rooms).toHaveLength(4)
    expect(report.rooms.map((r) => r.verdict), summary).toEqual(['pass', 'pass', 'pass', 'pass'])
  })
})
