// The ghost lamp in test-5-1 "BORROWED TIME", early version with the faster fetch: the rule, the lamp
// rooms and the ways that could get Pip stuck, all through the real stepSim. The full scripts live in
// `test-5-1-long.runs.ts`.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, respawnPlayer, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { ghostCameHome, roomLamp } from '../../game/echo-rooms.ts'
import { findCheckpoints, parseLevel } from '../../physics/tilemap.ts'
import { createPlayer } from '../../physics/player.ts'
import { solve, stripEnemiesAndItems } from '../../toolkit/reachability.ts'
import { TILE } from '../../physics/constants.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_1_COLS as C } from './test-5-1.level.ts'
import { cleanRun, map, playRoomScript, startRoom } from './test-5-1-long.runs.ts'

const rules = flagRules(LEVEL_META as never)
const strippedMap = parseLevel(stripEnemiesAndItems(LEVEL_ROWS))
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
const runMoves = (sim: SimState, moves: readonly Move[]): void => {
  let i = 0
  let at = 0
  let guard = 0
  while (i < moves.length && guard++ < 2000) {
    const input = moves[i]!(sim, at)
    if (input === null) {
      i++
      at = 0
      continue
    }
    stepSim(sim, input)
    at++
  }
}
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
const wait = (n: number): Move => (_, f) => (f < n ? key(0) : null)

/** Walk on the floor until the lamp gives the ghost. */
function takeLamp(sim: SimState, x: number): void {
  let guard = 0
  while (sim.lampGhost !== 'carried' && guard++ < 600) {
    stepSim(sim, key(sim.player.x + 6 < x ? 1 : -1))
  }
  expect(sim.lampGhost, 'touched the lamp').toBe('carried')
}
/** Jump and leave the carried ghost as an Echo; returns after landing or 80 frames. */
function leaveEcho(sim: SimState, at = 6): void {
  stepSim(sim, key(0, true, true))
  for (let i = 1; i < at; i++) stepSim(sim, key(0, true))
  stepSim(sim, key(0, true, false, false, true))
  for (let i = 0; i < 80 && !sim.player.grounded; i++) stepSim(sim, STILL)
}

const S3 = C.step3 * TILE

describe('the ghost lamp rule with the faster fetch', () => {
  it('1: home -> carried -> out; touching the lamp while out and not yet clear gives nothing; clear then back fetches; death resets', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    expect(sim.lampGhost).toBe('home')
    expect(sim.echoesLeft).toBe(0)
    expect(roomLamp(sim.rules.echoRooms, 0)).toEqual(C.lamp0)
    takeLamp(sim, C.lamp0.col * TILE)
    expect(sim.lampGhost).toBe('carried')
    expect(sim.echoesLeft).toBe(1)
    // Leave the Echo at the lamp (still touching it): not yet clear, so touching gives nothing.
    leaveEcho(sim)
    expect(sim.lampGhost).toBe('out')
    expect(sim.echoesLeft).toBe(0)
    expect(sim.field.echoes).toHaveLength(1)
    for (let i = 0; i < 20; i++) stepSim(sim, STILL)
    expect(sim.lampGhost).toBe('out')
    expect(sim.echoesLeft).toBe(0)
    // Step clear once, then back to the dark lamp: the Echo ends at once and he carries the ghost again.
    let guard = 0
    while (sim.player.x < C.lamp0.col * TILE + 2 * TILE && guard++ < 200) stepSim(sim, key(1))
    expect(sim.lampGhost).toBe('out')
    guard = 0
    while (sim.lampGhost !== 'carried' && guard++ < 300) stepSim(sim, key(-1))
    expect(sim.lampGhost).toBe('carried')
    expect(sim.echoesLeft).toBe(1)
    expect(sim.field.echoes).toHaveLength(0)
    // A second press while out gives nothing; left alone the ghost goes home when the Echo fades.
    guard = 0
    while (sim.player.x < C.lamp0.col * TILE + 2 * TILE && guard++ < 200) stepSim(sim, key(1))
    leaveEcho(sim)
    expect(sim.lampGhost).toBe('out')
    stepSim(sim, key(0, false, false, false, true))
    expect(sim.field.echoes).toHaveLength(1)
    guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 400) stepSim(sim, STILL)
    expect(sim.lampGhost).toBe('home')
    expect(sim.echoesLeft).toBe(0)
    // Death resets the lamp to home and no ghost in hand.
    takeLamp(sim, C.lamp0.col * TILE)
    expect(sim.lampGhost).toBe('carried')
    respawnPlayer(sim)
    expect(sim.lampGhost).toBe('home')
    expect(sim.echoesLeft).toBe(0)
  })

  it('2: room 2 one ghost cannot serve the switch and the pit', () => {
    const sim = startRoom(1, false)
    expect(sim.echoRoom).toBe(1)
    // Fetch the ghost at the lamp (col 35) and leave it on the switch.
    takeLamp(sim, C.lamp1.col * TILE)
    expect(sim.lampGhost).toBe('carried')
    runMoves(sim, [settle(C.switch2 * TILE + 2), jump(0, { echoAt: 10, hold: 10 }), wait(10)])
    expect(sim.lampGhost).toBe('out')
    expect(sim.echoesLeft).toBe(0)
    // Through the open gate to the pit's edge, then the Echo fades: the ghost is home behind the wall.
    let guard = 0
    while (sim.player.x < (C.pitFirst - 1) * TILE && guard++ < 600) stepSim(sim, key(1, false, false, true))
    expect(sim.player.x).toBeGreaterThan((C.pitFirst - 2) * TILE)
    guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 400) stepSim(sim, STILL)
    expect(sim.lampGhost).toBe('home')
    expect(sim.echoesLeft).toBe(0)
    // A sprint jump from the pit's edge cannot cross the 19-tile pit without the ghost.
    stepSim(sim, key(1, true, true, true))
    for (let i = 0; i < 80 && sim.deaths === 0; i++) stepSim(sim, key(1, true, false, true))
    expect(sim.deaths > 0 || sim.player.x < (C.pitLast + 1) * TILE, 'did not cross the pit').toBe(true)
  })

  it('3: never stuck: without a ghost and with every gate shut, he gets back to the lamp (small and grown)', () => {
    const checkpoints = findCheckpoints(map)
    const plainRules = {} as never
    const startAt = (room: number, col: number, row: number, height: number, useRules: boolean): SimState => {
      const sim = createSim(useRules ? map : strippedMap, NO_ASSISTS, useRules ? rules : plainRules)
      const cp = room > 0 ? checkpoints[room - 1]! : null
      sim.echoRoom = room
      sim.echoesLeft = 0
      sim.lampGhost = 'home'
      if (sim.lampGhosts.length > 0) sim.lampGhosts[0] = 'home'
      if (cp !== null) sim.respawn = { x: cp.x, y: cp.y }
      sim.checkpoint = cp ?? checkpoints[0] ?? null
      sim.nextCheckpoint = checkpoints[room] ?? null
      sim.nextCheckpointIndex = room
      const p = createPlayer(col * TILE + 2, row * TILE - height, height)
      p.grounded = true
      sim.player = p
      sim.power = height === 26 ? 'super' : 'small'
      return sim
    }
    // Room 2's way back over the wall: under the second plank, up onto it, to its left edge, then over.
    const backOverWall = (sim: SimState, lampCol: number): void => {
      const walk = (x: number): void => {
        let g = 0
        while (Math.abs(sim.player.x - x) > 2 && g++ < 600) stepSim(sim, key(sim.player.x < x ? 1 : -1))
      }
      runMoves(sim, [settle(53 * TILE + 2)])
      stepSim(sim, key(0, true, true))
      for (let i = 0; i < 20; i++) stepSim(sim, key(0, true))
      let g = 0
      while (!sim.player.grounded && g++ < 120) stepSim(sim, STILL)
      walk(52 * TILE + 2)
      stepSim(sim, key(-1, true, true, true))
      for (let i = 0; i < 45; i++) stepSim(sim, key(-1, true, false, true))
      g = 0
      while (!sim.player.grounded && g++ < 120) stepSim(sim, STILL)
      walk(lampCol * TILE - 6)
    }
    for (const height of [14, 26] as const) {
      for (const [name, col] of [
        ['behind the gate', 53],
        ["the pit's edge", 59],
      ] as const) {
        const sim = startAt(1, col, 18, height, true)
        backOverWall(sim, C.lamp1.col)
        expect(sim.lampGhost, `room 2 ${name}, height ${height}: reached the lamp`).toBe('carried')
      }
    }
    const places: [string, number, number, number][] = [
      ['room 1 floor', 0, 8, 18],
      ['room 3 the pocket between tunnel and gate', 2, 95, 17],
      ['room 4 the gallery', 6, 198, 12],
      ['room 4 the top of the shut hatch', 6, 202, 12],
      ['room 4 the nook', 6, 205, 12],
    ]
    for (const [name, room, col, row] of places) {
      const lamp = LEVEL_META.echoRooms[room]!.lamp!
      for (const height of [14, 26] as const) {
        const start = startAt(room, col, row, height, false)
        const result = solve({
          rows: LEVEL_ROWS,
          target: { kind: 'rect', x: (lamp.col - 1) * TILE, y: (lamp.row - 1) * TILE, w: TILE, h: TILE },
          echo: false,
          strip: true,
          rules: plainRules,
          start,
          caps: { maxStates: 20000, maxFrames: 1500 },
        })
        expect(result.verdict, `${name}, height ${height}: ${result.reason ?? ''}`).toBe('reachable')
      }
    }
  })

  it('4: room 3 beetle alive with the ghost out blocks the tunnel; beaten, the way works', () => {
    const sim = startRoom(2, false)
    expect(sim.echoRoom).toBe(2)
    const beetle = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle' && e.x > S3 && e.x < S3 + 400)!
    expect(beetle).toBeDefined()
    for (let i = 0; i < 2; i++) stepSim(sim, STILL)
    expect(beetle.royalState).toBe('walk')
    // Ghost home: walking about without it does not arm the beetle.
    for (let i = 0; i < 30; i++) stepSim(sim, STILL)
    expect(beetle.royalState).toBe('walk')
    // Take the ghost: carried still does not arm it.
    takeLamp(sim, C.lamp2.col * TILE)
    expect(sim.lampGhost).toBe('carried')
    for (let i = 0; i < 10; i++) stepSim(sim, STILL)
    expect(beetle.royalState).toBe('walk')
    // Leave it: out arms the beetle, and it folds again when the ghost comes home.
    leaveEcho(sim)
    expect(sim.lampGhost).toBe('out')
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    expect(beetle.royalState).not.toBe('walk')
    let guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 400) stepSim(sim, STILL)
    expect(sim.lampGhost).toBe('home')
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    expect(beetle.royalState).toBe('walk')

    // The tunnel itself: with the ghost out and the beetle spiked, walking in kills; with it beaten, the way works.
    const tunnelRun = (beetleDead: boolean): { deaths: number; x: number } => {
      const run = createSim(map, NO_ASSISTS, rules)
      const cp = findCheckpoints(map)[1]!
      run.echoRoom = 2
      run.echoesLeft = 0
      run.lampGhost = 'out'
      if (run.lampGhosts.length > 0) run.lampGhosts[0] = 'out'
      run.respawn = { x: cp.x, y: cp.y }
      run.checkpoint = cp
      run.nextCheckpoint = findCheckpoints(map)[2] ?? null
      run.nextCheckpointIndex = 2
      run.enemies.enemies = run.enemies.enemies.filter((e) => e.kind === 'royal-beetle' && e.x > S3 && e.x < S3 + 400)
      if (beetleDead) run.enemies.enemies.length = 0
      else {
        const b = run.enemies.enemies[0]!
        b.x = 1474
        b.vx = 0.5
        b.vy = 0
        b.royalState = 'spiked'
        b.h = 36
        b.y = 17 * TILE - 16 - 20
      }
      const p = createPlayer(1450, 18 * TILE - 26, 26)
      p.grounded = true
      run.player = p
      run.power = 'super'
      run.field.echoes.push({ x: C.switch3 * TILE + 2, y: 14 * TILE, w: 32, h: 4, prevX: C.switch3 * TILE + 2, prevY: 14 * TILE, ghostH: 14, life: 240, maxLife: 240 })
      for (let i = 0; i < 160 && run.deaths === 0; i++) {
        const hop = run.player.x < C.tunnelFirst * TILE - 4 && i % 12 === 0
        stepSim(run, key(1, hop, hop, true))
      }
      return { deaths: run.deaths, x: run.player.x }
    }
    const alive = tunnelRun(false)
    expect(alive.deaths > 0 || alive.x < C.gate3 * TILE, `alive beetle stopped him: ${JSON.stringify(alive)}`).toBe(true)
    const beaten = tunnelRun(true)
    expect(beaten.deaths).toBe(0)
    expect(beaten.x, `beaten beetle let him through: ${JSON.stringify(beaten)}`).toBeGreaterThan(C.gate3 * TILE + TILE)
  })

  it('5: beetle and coin stay as they are when the ghost comes home', () => {
    // Clear room 1 (its coin is collected), then in room 2 waste the Echo at the gate wall and let it fade.
    const sim = createSim(map, NO_ASSISTS, rules)
    playRoomScript(sim, 0)
    expect(sim.echoRoom).toBe(1)
    expect(sim.relicCoins.collected).toBe(1)
    takeLamp(sim, C.lamp1.col * TILE)
    let guard = 0
    while (sim.player.x < (C.gate2 - 1) * TILE && guard++ < 600) stepSim(sim, key(1, false, false, true))
    leaveEcho(sim)
    guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 400) stepSim(sim, STILL)
    expect(sim.lampGhost).toBe('home')
    expect(sim.relicCoins.collected).toBe(1)
    for (let i = 0; i < 2; i++) stepSim(sim, STILL)
    expect(sim.enemies.enemies.filter((e) => e.kind === 'royal-beetle').every((e) => e.dead || e.royalState === 'walk')).toBe(true)
  })

  it('7: claiming a flag fades a living Echo at once, and the next lamp gets no home flight', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    let echoAliveBeforeClaim = false
    let echoesAfterClaim = -1
    let lampAfterClaim = ''
    let homeFlight = true
    let prevRoom = sim.echoRoom
    let prevLamp = sim.lampGhost
    let prevEchoes = sim.field.echoes.length
    playRoomScript(sim, 0, 0, (s) => {
      if (s.echoRoom !== prevRoom) {
        echoAliveBeforeClaim = prevEchoes > 0
        echoesAfterClaim = s.field.echoes.length
        lampAfterClaim = s.lampGhost
        homeFlight = ghostCameHome(prevLamp, s.lampGhost, prevRoom, s.echoRoom)
        prevRoom = s.echoRoom
      }
      prevEchoes = s.field.echoes.length
      prevLamp = s.lampGhost
    })
    expect(sim.echoRoom).toBe(1)
    // The Echo that climbed to the ledge was still alive when the first flag was claimed.
    expect(echoAliveBeforeClaim, 'an Echo was living when the flag was claimed').toBe(true)
    expect(echoesAfterClaim, 'the living Echo faded on the claim frame').toBe(0)
    expect(lampAfterClaim, 'the next room starts with its lamp lit').toBe('home')
    expect(homeFlight, 'no home flight towards the next room’s lamp').toBe(false)

    // The rule holds for a level with echoRooms and no lamp too.
    const rows = ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#.S....C...F#', '#############']
    const noLamp = flagRules({
      id: 'test-claim-fade',
      echoRooms: [
        { echoes: 1, picture: 'stands', sign: { col: 1, row: 1 }, won: [] },
        { echoes: null, picture: 'stands', sign: { col: 1, row: 1 }, won: [] },
      ],
    } as never)
    const plain = createSim(parseLevel(rows), NO_ASSISTS, noLamp)
    stepSim(plain, key(0, true, true))
    for (let i = 0; i < 4; i++) stepSim(plain, key(0, true))
    stepSim(plain, key(0, true, false, false, true))
    for (let i = 0; i < 20 && !plain.player.grounded; i++) stepSim(plain, STILL)
    expect(plain.field.echoes.length, 'the Echo is alive before the flag').toBe(1)
    let guard = 0
    while (plain.echoRoom === 0 && guard++ < 200) stepSim(plain, key(1))
    expect(plain.echoRoom).toBe(1)
    expect(plain.field.echoes.length, 'the Echo faded at the flag').toBe(0)

    // The home-return cue is for a ghost that comes home in the same room, never for a claim.
    expect(ghostCameHome('out', 'home', 1, 1)).toBe(true)
    expect(ghostCameHome('out', 'home', 1, 2)).toBe(false)
    expect(ghostCameHome('carried', 'home', 1, 1)).toBe(false)
    expect(ghostCameHome('out', 'out', 1, 1)).toBe(false)
  })

  it('8: after flag 0, dropping back to room 0 floor takes lamp 0 and reaches room 1 again', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    playRoomScript(sim, 0)
    expect(sim.echoRoom).toBe(1)
    // Walk back left off the ledge and drop to room 0's floor.
    let guard = 0
    while ((sim.player.x > 19 * TILE || sim.player.y < 17 * TILE) && guard++ < 1200) stepSim(sim, key(-1))
    expect(sim.player.x, 'dropped to the left of the ledge').toBeLessThan(20 * TILE)
    expect(sim.player.y, 'standing on room 0 floor').toBeGreaterThanOrEqual(17 * TILE)
    expect(sim.echoRoom).toBe(1)
    // Walk to room 0's lamp: it gives the ghost even under room 1's rules.
    guard = 0
    while (sim.lampGhost !== 'carried' && guard++ < 600) stepSim(sim, key(-1))
    expect(sim.lampGhost, 'lamp 0 gave the ghost').toBe('carried')
    // Climb the ledge with the ghost, then walk to room 1's lamp and take it.
    runMoves(sim, [
      settle(194), jump(0, { echoAt: 24, hold: 24 }), wait(20), jump(0), wait(5), wait(400),
      settle(290), jump(0, { echoAt: 24, hold: 24 }), wait(20), jump(1), wait(30),
    ])
    expect(sim.player.x, 'back on the ledge').toBeGreaterThanOrEqual(20 * TILE)
    expect(sim.player.y, 'on the ledge top').toBeLessThan(12 * TILE)
    guard = 0
    while (sim.player.x < C.lamp1.col * TILE && guard++ < 900) stepSim(sim, key(1))
    expect(sim.player.x, 'reached room 1').toBeGreaterThanOrEqual(C.lamp1.col * TILE)
    guard = 0
    while (sim.lampGhost !== 'carried' && guard++ < 200) stepSim(sim, key(1))
    expect(sim.lampGhost, 'took room 1 lamp').toBe('carried')
    expect(sim.echoRoom).toBe(1)
  })

  it('9: the ghost comes home while Pip stands in an earlier room', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    playRoomScript(sim, 0)
    let guard = 0
    while ((sim.player.x > 19 * TILE || sim.player.y < 17 * TILE) && guard++ < 1200) stepSim(sim, key(-1))
    expect(sim.echoRoom).toBe(1)
    guard = 0
    while (sim.lampGhost !== 'carried' && guard++ < 600) stepSim(sim, key(-1))
    expect(sim.lampGhost).toBe('carried')
    leaveEcho(sim)
    expect(sim.lampGhost).toBe('out')
    expect(sim.echoRoom).toBe(1)
    let cameHome = false
    let prevLamp = sim.lampGhost
    let prevRoom = sim.echoRoom
    guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 400) {
      stepSim(sim, STILL)
      if (ghostCameHome(prevLamp, sim.lampGhost, prevRoom, sim.echoRoom)) cameHome = true
      prevLamp = sim.lampGhost
      prevRoom = sim.echoRoom
    }
    expect(sim.lampGhost, 'ghost home again').toBe('home')
    expect(sim.echoRoom).toBe(1)
    expect(sim.player.x, 'still in the earlier room').toBeLessThan(C.checkpoint0 * TILE)
    expect(cameHome, 'the home flight played while in the earlier room').toBe(true)
  })

  it('6: the whole room is cleared by one script, all three coins, no death', () => {
    const { sim } = cleanRun()
    expect(sim.goalReached, 'the goal was reached').toBe(true)
    expect(sim.deaths, 'no death on the way').toBe(0)
    expect(sim.roomRestarts, 'no automatic restart').toBe(0)
    expect(sim.relicCoins.coins.map((c) => c.collected)).toEqual([true, true, true])
  })

  it('10: checkpoint 4: back through door K as it shuts, down to room 5’s floor, lamp 3c gives the ghost again', () => {
    const sim = startRoom(4, false)
    playRoomScript(sim, 4)
    expect(sim.echoRoom, 'checkpoint 4 claimed').toBe(5)
    expect(sim.player.x, 'on the ledge behind door K').toBeGreaterThan(C.doorK * TILE)
    // Sprint back left through K while it is still open, off the ledge and down to room 5's floor.
    let guard = 0
    while ((sim.player.x > C.ledge3cFirst * TILE || !sim.player.grounded) && guard++ < 400) {
      stepSim(sim, key(-1, false, false, true))
    }
    expect(sim.player.x, 'dropped to the floor left of the ledge').toBeLessThan(C.ledge3cFirst * TILE)
    expect(sim.player.grounded, 'on the floor').toBe(true)
    expect(sim.echoRoom, 'room 5’s rules').toBe(5)
    // Lamp 3c stands in room 4, one room behind: it gives the ghost again under room 5's rules.
    guard = 0
    while (sim.lampGhost !== 'carried' && guard++ < 600) stepSim(sim, key(-1, false, false, true))
    expect(sim.lampGhost, 'lamp 3c gave the ghost').toBe('carried')
    expect(sim.echoesLeft).toBe(1)
  })

  it('11: checkpoint 3: back through gate 123 as it shuts, lamp 3b (col 109) gives the ghost again', () => {
    const sim = startRoom(3, false)
    playRoomScript(sim, 3)
    expect(sim.echoRoom, 'checkpoint 3 claimed').toBe(4)
    // Take room 4's ghost at lamp 3c, then walk left back to just right of gate 123.
    takeLamp(sim, C.lamp3c.col * TILE)
    expect(sim.lampGhost).toBe('carried')
    let guard = 0
    while (sim.player.x > (C.gate3b + 1) * TILE && guard++ < 600) stepSim(sim, key(-1))
    // Jump right and leave the Echo near gate 123, landing clear of it to the right.
    stepSim(sim, key(1, true, true))
    for (let i = 1; i < 6; i++) stepSim(sim, key(1, true))
    stepSim(sim, key(1, true, false, false, true))
    for (let i = 0; i < 80 && !sim.player.grounded; i++) stepSim(sim, key(1))
    expect(sim.lampGhost, 'the Echo is left near gate 123').toBe('out')
    // The raised beetle walks to switch 3b and opens gate 123.
    const gate = (): { open: boolean } => sim.switches.doors.find((d) => Math.abs(d.x - C.gate3b * TILE) < TILE)!
    guard = 0
    while (!gate().open && guard++ < 400) stepSim(sim, STILL)
    expect(gate().open, 'gate 123 opened by the raised beetle').toBe(true)
    // Run left through the gate as it shuts, to the cage's wall at col 118.
    guard = 0
    while (sim.player.x > (C.cage3bLast + 1) * TILE && guard++ < 600) stepSim(sim, key(-1, false, false, true))
    expect(sim.player.x, 'through gate 123 into room 3b').toBeLessThan(C.gate3b * TILE)
    expect(gate().open, 'gate 123 shut behind him').toBe(false)
    expect(sim.echoRoom).toBe(4)
    // Jump left up onto the cage's roof and over it, down to the floor at lamp 3b (col 109).
    stepSim(sim, key(-1, true, true, true))
    for (let i = 0; i < 25; i++) stepSim(sim, key(-1, i < 20, false, true))
    guard = 0
    while ((sim.player.x > C.cage3bFirst * TILE || !sim.player.grounded) && guard++ < 300) {
      stepSim(sim, key(-1, false, false, true))
    }
    expect(sim.player.x, 'over the cage to its left').toBeLessThan(C.cage3bFirst * TILE)
    expect(sim.player.grounded, 'on the floor left of the cage').toBe(true)
    // Lamp 3b stands in room 3, one room behind: it gives the ghost again under room 4's rules.
    guard = 0
    while (sim.lampGhost !== 'carried' && guard++ < 400) stepSim(sim, key(-1))
    expect(sim.lampGhost, 'lamp 3b gave the ghost').toBe('carried')
  })
})
