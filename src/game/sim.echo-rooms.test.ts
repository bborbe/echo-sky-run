// World 5's per-room Echo supply (`echoRooms`), driven through the real `stepSim`: counting and
// refusal, checkpoint change, death, the per-room restart and its won places, cargo and net edges,
// the lamp animation counters and the loud load-time validation.

import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { findTestRoom } from '../levels/test-rooms.ts'
import { flagRules, profileRules } from '../levels/level-rules.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import {
  ECHO_LAMP_FLASH_F,
  ECHO_LAMP_RELIGHT_F,
  echoRoomAtColumn,
  lampsLitWhileRelighting,
  roomEchoSupply,
  type EchoRoomRule,
  type EchoTileBox,
} from './echo-rooms.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { createSim, RESTART_GRACE_F, stepSim, type SimInput, type SimState } from './sim.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const RIGHT: SimInput = { ...STILL, right: true }
const RUN_RIGHT: SimInput = { ...RIGHT, sprint: true }

function room(echoes: number | null, won: readonly EchoTileBox[] = []): EchoRoomRule {
  return { echoes, picture: 'stands', sign: { col: 1, row: 1 }, won }
}

/** The whole map as one won place. */
function allWon(cols: number, rows: number): EchoTileBox[] {
  return [{ col: 0, row: 0, cols, rows }]
}

interface FlatOptions {
  readonly width?: number
  readonly rows?: number
  readonly floorRow?: number
  readonly checkpoints?: readonly number[]
  readonly spawnCol?: number
  readonly goalCol?: number
  readonly pitCols?: readonly number[]
}

/** A flat map: solid floor from `floorRow` down, walls at both edges, spawn and checkpoints on the walk row. */
function flatMap(options: FlatOptions = {}): { readonly map: ReturnType<typeof parseLevel>; readonly rows: readonly string[] } {
  const width = options.width ?? 40
  const rows = options.rows ?? 10
  const floorRow = options.floorRow ?? 8
  const spawnCol = options.spawnCol ?? 3
  const goalCol = options.goalCol ?? width - 3
  const grid = Array.from({ length: rows }, () => Array.from({ length: width }, () => '.'))
  for (let r = floorRow; r < rows; r++) for (let c = 0; c < width; c++) grid[r][c] = '#'
  for (let r = 0; r < rows; r++) {
    grid[r][0] = '#'
    grid[r][width - 1] = '#'
  }
  for (const pit of options.pitCols ?? []) for (let r = floorRow; r < rows; r++) grid[r][pit] = '.'
  grid[floorRow - 1][spawnCol] = 'S'
  for (const col of options.checkpoints ?? []) grid[floorRow - 1][col] = 'C'
  grid[floorRow - 1][goalCol] = 'F'
  const rowStrings = grid.map((r) => r.join(''))
  return { map: parseLevel(rowStrings), rows: rowStrings }
}

/** Jump, tap the Echo key on frame 7 and land again (drifting right clears the Echo so the floor refills). */
function placeEchoMidAir(sim: SimState, input: SimInput = STILL, drift = false): void {
  const held: SimInput = drift ? { ...input, right: true } : input
  stepSim(sim, { ...held, jump: true, jumpPressed: true })
  for (let i = 1; i <= 7; i++) stepSim(sim, { ...held, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
  let guard = 0
  while (!sim.player.grounded && guard++ < 200) {
    stepSim(sim, { ...held, jump: sim.player.vy < 0 })
  }
}

/** Step still until the live Echoes have all expired (their 240 f life). */
function untilNoEchoes(sim: SimState, input: SimInput = STILL): void {
  let guard = 0
  while (sim.field.echoes.length > 0 && guard++ < 400) stepSim(sim, input)
  expect(sim.field.echoes.length, 'the Echoes expired').toBe(0)
}

/** Step still until Pip's x reaches `col`, then one more step. */
function walkToCol(sim: SimState, col: number, input: SimInput = RUN_RIGHT): void {
  let guard = 0
  while (sim.player.x < col * TILE && guard++ < 2000) stepSim(sim, input)
  expect(sim.player.x, `reached col ${col}`).toBeGreaterThanOrEqual(col * TILE)
}

describe('a level declares its rooms and the rules carry them', () => {
  it('the test room declares three rooms and the rules carry them to the sim', () => {
    const meta = findTestRoom('test-echo-rooms')
    expect(meta?.echoRooms).toHaveLength(3)
    expect(simRulesFor('test-echo-rooms')).toEqual({ echoRooms: meta?.echoRooms })
    expect(flagRules(meta as never)).toEqual({ echoRooms: meta?.echoRooms })
    expect(profileRules(meta as never)).toEqual({ echoRooms: meta?.echoRooms })
    const sim = createSim(parseLevel(meta!.rows), undefined, simRulesFor('test-echo-rooms'))
    expect(sim.echoesLeft).toBe(1)
    expect(sim.echoRoom).toBe(0)
  })

  it('refuses a list whose length does not match the checkpoints, loudly, when the sim is built', () => {
    const { map } = flatMap({ checkpoints: [15] })
    // One checkpoint is two rooms; three entries is a level declaration error.
    expect(() => createSim(map, undefined, { echoRooms: [room(1), room(1), room(1)] })).toThrow(/echoRooms.*3.*2/)
    expect(() => createSim(map, undefined, { echoRooms: [room(1)] })).toThrow(/echoRooms.*1.*2/)
    expect(() => createSim(map, undefined, { echoRooms: [room(1), room(1)] })).not.toThrow()
  })

  it('refuses a level that declares both echoLimit and echoRooms', () => {
    const meta = {
      id: 'test-both',
      echoLimit: 2,
      echoRooms: [room(1)],
    } as const
    expect(() => flagRules(meta as never)).toThrow(/both echoLimit and echoRooms/)
    const { map } = flatMap()
    expect(() => createSim(map, undefined, { echoLimit: 2, echoRooms: [room(1)] })).toThrow(/both echoLimit and echoRooms/)
  })
})

describe('counting in a room with a limit', () => {
  it('counts a placement, refuses a press at zero and does not count in a room without a limit', () => {
    const { map, rows } = flatMap({ width: 70, checkpoints: [30, 50], goalCol: 65 })
    const rules = {
      echoRooms: [room(2, allWon(70, 10)), room(null, allWon(70, 10)), room(1, allWon(70, 10))],
    } as const
    const sim = createSim(map, undefined, rules)
    expect(sim.echoesLeft).toBe(2)
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)

    placeEchoMidAir(sim, STILL, true)
    expect(sim.echoesLeft).toBe(1)
    placeEchoMidAir(sim, STILL, true)
    expect(sim.echoesLeft).toBe(0)

    // At zero with an Echo alive and no warp in the room: the press cannot begin a hold, so the
    // bubble says why at once (NO ECHOES / TOUCH THE LAMP).
    stepSim(sim, { ...STILL, echoPressed: true })
    expect(sim.echoLimitBlocked).toBe(true)
    expect(sim.echoLimitRefused).toBe(true)
    expect(sim.field.echoes.length).toBeGreaterThanOrEqual(1)
    expect(sim.echoesLeft).toBe(0)

    // In a room with the warp, the same press may begin a warp hold: the reason waits for the
    // release, and a hold that fires a warp says nothing at all.
    const warped = createSim(map, undefined, {
      warp: true,
      echoRooms: [room(2, allWon(70, 10)), room(null, allWon(70, 10)), room(1, allWon(70, 10))],
    })
    for (let i = 0; i < 5; i++) stepSim(warped, STILL)
    placeEchoMidAir(warped, STILL, true)
    placeEchoMidAir(warped, STILL, true)
    expect(warped.echoesLeft).toBe(0)
    stepSim(warped, { ...STILL, echoPressed: true, echoHeldF: 1 })
    expect(warped.echoLimitBlocked).toBe(true)
    expect(warped.echoLimitRefused, 'nothing at the press: a warp may begin').toBe(false)
    stepSim(warped, { ...STILL, echoHeldF: 0 })
    expect(warped.echoLimitRefused, 'the reason at the release of a tap').toBe(true)
    expect(warped.field.echoes.length).toBeGreaterThanOrEqual(1)
    expect(warped.echoesLeft).toBe(0)

    // At zero with none alive: refused, and nothing is placed.
    untilNoEchoes(sim)
    const live = sim.field.echoes.length
    stepSim(sim, { ...STILL, echoPressed: true })
    expect(sim.echoLimitBlocked).toBe(true)
    expect(sim.echoLimitRefused).toBe(true)
    expect(sim.field.echoes.length).toBe(live)
    expect(sim.echoesLeft).toBe(0)

    // The first checkpoint applies the next room's number at once: this room has no limit.
    walkToCol(sim, 30)
    expect(sim.echoRoom).toBe(1)
    expect(sim.echoesLeft).toBe(0)
    placeEchoMidAir(sim)
    expect(sim.echoLimitBlocked).toBe(false)
    expect(sim.echoLimitRefused).toBe(false)
    expect(sim.echoesLeft).toBe(0)
    expect(sim.field.echoes.length).toBe(live + 1)

    // The second checkpoint starts the third room with its own count at once.
    walkToCol(sim, 50)
    expect(sim.echoRoom).toBe(2)
    expect(sim.echoesLeft).toBe(1)
    expect(rows[8][30]).toBe('#')
  })

  it('a death gives the current room its full number back and costs a life', () => {
    const meta = findTestRoom('test-echo-rooms')!
    const sim = createSim(parseLevel(meta.rows), undefined, simRulesFor('test-echo-rooms'))
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    // Room 0's whole room is won: spend its Echo and walk to the first checkpoint.
    placeEchoMidAir(sim)
    expect(sim.echoesLeft).toBe(0)
    walkToCol(sim, 16)
    expect(sim.echoRoom).toBe(1)
    expect(sim.echoesLeft).toBe(1)

    // Spend room 1's Echo, then walk into the gap and fall to death.
    placeEchoMidAir(sim)
    expect(sim.echoesLeft).toBe(0)
    let guard = 0
    while (sim.deaths === 0 && guard++ < 400) stepSim(sim, RUN_RIGHT)
    expect(sim.deaths).toBe(1)
    expect(sim.echoRoom).toBe(1)
    expect(sim.echoesLeft).toBe(1)
    expect(sim.field.echoes.length).toBe(0)
    expect(sim.respawn.x).toBe(16 * TILE)
  })

  it('landing on cargo gives the mid-air charge back, but the new Echo still costs one', () => {
    const rows = [
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '.....S............F.',
      '####################',
      '####################',
    ]
    const map = parseLevel(rows)
    const cargo = [
      { look: 'pallet' as const, col: 5, row: 7, cols: 4, rows: 1, path: { axis: 'x' as const, tiles: 1, speed: 1, holdF: 100000 } },
    ]
    const sim = createSim(map, undefined, { cargo, echoRooms: [room(2, allWon(20, 10))] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    // Jump straight up under the pallet, place an Echo mid-air, and land on the cargo deck.
    stepSim(sim, { ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 7; i++) stepSim(sim, { ...STILL, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
    expect(sim.echoesLeft).toBe(1)
    expect(sim.field.airCharges).toBe(0)
    let guard = 0
    while (!(sim.player.grounded && sim.cargoRiding >= 0) && guard++ < 200) {
      stepSim(sim, { ...STILL, right: true, jump: sim.player.vy < 0 })
    }
    expect(sim.cargoRiding, 'landed on the cargo deck').toBeGreaterThanOrEqual(0)
    expect(sim.field.airCharges, 'the cargo deck refills the mid-air charge').toBe(1)
    // A new Echo placed from the cargo still costs one from the supply.
    stepSim(sim, { ...STILL, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(2)
    expect(sim.echoesLeft).toBe(0)
  })
})

describe('the per-room restart', () => {
  it('restarts a spent limited room at its checkpoint after the grace, with no life lost and its Echoes back', () => {
    const { map } = flatMap({ width: 40, spawnCol: 3 })
    const sim = createSim(map, undefined, { echoRooms: [room(1)] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    placeEchoMidAir(sim)
    expect(sim.echoesLeft).toBe(0)
    untilNoEchoes(sim)
    // The Echo has faded while Pip stood outside any won place: the grace runs, then the room restarts.
    let guard = 0
    while (!sim.player.grounded && guard++ < 100) stepSim(sim, STILL)
    for (let i = 0; i <= RESTART_GRACE_F + 60 && sim.roomRestarts === 0; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(1)
    expect(sim.deaths).toBe(0)
    expect(sim.echoesLeft).toBe(1)
    expect(sim.echoRoom).toBe(0)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.player.x).toBe(3 * TILE)
    expect(sim.echoRelightF).toBeGreaterThanOrEqual(0)
  })

  it('never restarts in a won place', () => {
    const { map } = flatMap({ width: 40 })
    const sim = createSim(map, undefined, { echoRooms: [room(1, allWon(40, 10))] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    placeEchoMidAir(sim)
    untilNoEchoes(sim)
    for (let i = 0; i < RESTART_GRACE_F + 10; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.restartHold).toBe(0)
    expect(sim.echoesLeft).toBe(0)
  })

  it('never restarts with Echoes still left', () => {
    const { map } = flatMap({ width: 40 })
    const sim = createSim(map, undefined, { echoRooms: [room(2)] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    placeEchoMidAir(sim)
    expect(sim.echoesLeft).toBe(1)
    untilNoEchoes(sim)
    for (let i = 0; i < RESTART_GRACE_F + 10; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.restartHold).toBe(0)
    expect(sim.echoesLeft).toBe(1)
  })

  it('does not count the grace in the air: the last Echo fades mid-air, and the landing decides', () => {
    const { map } = flatMap({ width: 40 })
    const sim = createSim(map, undefined, { echoRooms: [room(1)] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    placeEchoMidAir(sim)
    // Wait on the ground until the Echo is close to fading, then jump so it fades while Pip is airborne.
    let guard = 0
    while (sim.field.echoes.length > 0 && sim.field.echoes[0]!.life > 30 && guard++ < 400) stepSim(sim, STILL)
    expect(sim.field.echoes.length).toBe(1)
    stepSim(sim, { ...STILL, jump: true, jumpPressed: true })
    guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 100) stepSim(sim, { ...STILL, jump: sim.player.vy < 0 })
    expect(sim.field.echoes.length, 'the last Echo faded').toBe(0)
    expect(sim.player.grounded, 'it faded while Pip was in the air').toBe(false)
    expect(sim.restartHold, 'no grace accumulates in the air').toBe(0)
    // Land outside any won place: the grace runs now and the room restarts.
    guard = 0
    while (!sim.player.grounded && guard++ < 100) stepSim(sim, STILL)
    expect(sim.player.grounded).toBe(true)
    for (let i = 0; i < RESTART_GRACE_F + 2 && sim.roomRestarts === 0; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(1)
    expect(sim.deaths).toBe(0)
  })

  it('the same mid-air fade that lands inside a won place never restarts', () => {
    const { map } = flatMap({ width: 40 })
    // The won place covers the spawn floor: the landing is inside it.
    const sim = createSim(map, undefined, { echoRooms: [room(1, [{ col: 0, row: 0, cols: 12, rows: 10 }])] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    placeEchoMidAir(sim)
    let guard = 0
    while (sim.field.echoes.length > 0 && sim.field.echoes[0]!.life > 30 && guard++ < 400) stepSim(sim, STILL)
    stepSim(sim, { ...STILL, jump: true, jumpPressed: true })
    guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 100) stepSim(sim, { ...STILL, jump: sim.player.vy < 0 })
    expect(sim.player.grounded).toBe(false)
    guard = 0
    while (!sim.player.grounded && guard++ < 100) stepSim(sim, STILL)
    expect(sim.player.grounded).toBe(true)
    for (let i = 0; i < RESTART_GRACE_F + 10; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.restartHold).toBe(0)
    expect(sim.echoesLeft).toBe(0)
  })

  it('never restarts while Pip hangs in a net', () => {
    // A floor with a net column; Pip grabs the net and holds on while the last Echo fades.
    const rows = [
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '.........R..........',
      '.........R..........',
      '........SR........F.',
      '####################',
      '####################',
    ]
    const map = parseLevel(rows)
    const sim = createSim(map, undefined, { echoRooms: [room(1)] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    // Spend the Echo, then grab the net and wait for it to fade while Pip hangs.
    placeEchoMidAir(sim)
    expect(sim.echoesLeft).toBe(0)
    for (let i = 0; i < 80 && !sim.player.climb; i++) stepSim(sim, { ...STILL, right: true, up: true })
    expect(sim.player.climb, 'Pip hangs on the net').toBe(true)
    expect(sim.player.grounded).toBe(false)
    let guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 400) stepSim(sim, { ...STILL, up: true })
    expect(sim.field.echoes.length).toBe(0)
    expect(sim.player.climb).toBe(true)
    for (let i = 0; i < RESTART_GRACE_F + 10; i++) stepSim(sim, { ...STILL, up: true })
    expect(sim.roomRestarts, 'hanging in a net never restarts').toBe(0)
    expect(sim.restartHold).toBe(0)
    // A positive control: once off the net and on the floor, the same room does restart.
    stepSim(sim, { ...STILL, jump: true, jumpPressed: true })
    guard = 0
    while (!sim.player.grounded && guard++ < 200) stepSim(sim, STILL)
    expect(sim.player.grounded).toBe(true)
    expect(sim.player.climb).toBe(false)
    for (let i = 0; i < RESTART_GRACE_F + 2 && sim.roomRestarts === 0; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(1)
  })
})

describe('the lamp animation state', () => {
  it('flashes the just-spent lamp for 20 frames and relights after a restart within 30', () => {
    const { map } = flatMap({ width: 40 })
    const sim = createSim(map, undefined, { echoRooms: [room(2)] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    stepSim(sim, { ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 7; i++) stepSim(sim, { ...STILL, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
    expect(sim.echoesLeft).toBe(1)
    expect(sim.echoLampFlashF).toBe(ECHO_LAMP_FLASH_F)
    let guard = 0
    while (!sim.player.grounded && guard++ < 200) stepSim(sim, { ...STILL, jump: sim.player.vy < 0 })
    expect(sim.echoLampFlashF).toBeLessThan(ECHO_LAMP_FLASH_F)
    for (let i = 0; i < ECHO_LAMP_FLASH_F; i++) stepSim(sim, STILL)
    expect(sim.echoLampFlashF).toBe(0)

    // Let the first Echo fade so Pip is on the floor with a fresh charge, then spend the last Echo and
    // let the room restart; the lamps then relight one after the other.
    untilNoEchoes(sim)
    guard = 0
    while ((!sim.player.grounded || sim.field.airCharges === 0) && guard++ < 200) stepSim(sim, STILL)
    expect(sim.echoesLeft).toBe(1)
    placeEchoMidAir(sim, STILL, true)
    expect(sim.echoesLeft).toBe(0)
    untilNoEchoes(sim)
    guard = 0
    while (!sim.player.grounded && guard++ < 100) stepSim(sim, STILL)
    for (let i = 0; i <= RESTART_GRACE_F + 60 && sim.roomRestarts === 0; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(1)
    expect(sim.echoesLeft).toBe(2)
    expect(sim.echoRelightF).toBeGreaterThanOrEqual(0)
    // At the restart frame the lamps are still dark and they light sequentially, all lit by frame 30.
    expect(lampsLitWhileRelighting(2, 0)).toBe(0)
    expect(lampsLitWhileRelighting(2, 15)).toBe(1)
    expect(lampsLitWhileRelighting(2, 16)).toBe(2)
    expect(lampsLitWhileRelighting(2, 30)).toBe(2)
    expect(lampsLitWhileRelighting(1, 1)).toBe(1)
    const start = sim.echoRelightF
    for (let i = 0; i < ECHO_LAMP_RELIGHT_F - start - 1; i++) stepSim(sim, STILL)
    expect(sim.echoRelightF).toBeLessThan(ECHO_LAMP_RELIGHT_F)
    stepSim(sim, STILL)
    expect(sim.echoRelightF).toBe(ECHO_LAMP_RELIGHT_F)
    expect(lampsLitWhileRelighting(2, sim.echoRelightF)).toBe(2)
  })
})

describe('the rules the review found missing', () => {
  it('holds the restart for exactly RESTART_GRACE_F frames', () => {
    const { map } = flatMap({ width: 40 })
    const sim = createSim(map, undefined, { echoRooms: [room(1)] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    placeEchoMidAir(sim)
    untilNoEchoes(sim)
    // Let him fall off the Echo that just faded, then start counting from the first grounded frame.
    let guard = 0
    while (sim.player.grounded && guard++ < 100) stepSim(sim, STILL)
    while (sim.restartHold === 0 && guard++ < 300) stepSim(sim, STILL)
    expect(sim.restartHold).toBe(1)
    expect(sim.roomRestarts).toBe(0)
    for (let i = 1; i < RESTART_GRACE_F - 1; i++) {
      stepSim(sim, STILL)
      expect(sim.roomRestarts, `no restart before frame ${RESTART_GRACE_F}`).toBe(0)
    }
    stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(1)
  })

  it('counts the tile under Pip feet as part of a won place', () => {
    const { map } = flatMap({ width: 20 })
    // The won box is the floor row alone: standing on it is standing in it.
    const sim = createSim(map, undefined, { echoRooms: [room(1, [{ col: 0, row: 8, cols: 20, rows: 1 }])] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    placeEchoMidAir(sim)
    untilNoEchoes(sim)
    for (let i = 0; i < RESTART_GRACE_F + 40; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.restartHold).toBe(0)
  })

  it('restarts when Pip floats in water, after the same grace', () => {
    const rows = [
      '....................',
      '....................',
      '....................',
      '.S..........C.....F.',
      '#####......#########',
      '#####......#########',
      '#####......#########',
      '#####......#########',
      '#####......#########',
      '#####......#########',
      '#####......#########',
      '#####~~~~~~#########',
      '#####~~~~~~#########',
      '####################',
    ]
    const map = parseLevel(rows)
    const sim = createSim(map, undefined, { echoRooms: [room(1), room(null)] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    placeEchoMidAir(sim)
    expect(sim.echoesLeft).toBe(0)
    let guard = 0
    while (sim.player.y < 160 && guard++ < 400) stepSim(sim, { ...STILL, right: true })
    expect(sim.player.y, 'Pip fell into the water').toBeGreaterThanOrEqual(160)
    expect(sim.player.grounded).toBe(false)
    guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 400) stepSim(sim, STILL)
    expect(sim.field.echoes.length).toBe(0)
    expect(sim.player.grounded, 'still floating, never grounded').toBe(false)
    for (let i = 0; i <= RESTART_GRACE_F + 2 && sim.roomRestarts === 0; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(1)
    expect(sim.deaths).toBe(0)
  })

  it('restarts when Pip drifts in a flowing current, after the same grace', () => {
    const rows = [
      '....................',
      '....................',
      '....................',
      '.S..........C.....F.',
      '#####......#########',
      '#####......#########',
      '#####......#########',
      '#####......#########',
      '#####......#########',
      '#####......#########',
      '#####......#########',
      '#####}}}}}}#########',
      '#####}}}}}}#########',
      '####################',
    ]
    const map = parseLevel(rows)
    const sim = createSim(map, undefined, { echoRooms: [room(1), room(null)] })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    placeEchoMidAir(sim)
    expect(sim.echoesLeft).toBe(0)
    let guard = 0
    while (sim.player.y < 160 && guard++ < 400) stepSim(sim, { ...STILL, right: true })
    expect(sim.player.y, 'Pip fell into the flowing water').toBeGreaterThanOrEqual(160)
    expect(sim.player.grounded).toBe(false)
    guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 400) stepSim(sim, STILL)
    expect(sim.field.echoes.length).toBe(0)
    expect(sim.player.grounded, 'still floating, never grounded').toBe(false)
    for (let i = 0; i <= RESTART_GRACE_F + 2 && sim.roomRestarts === 0; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(1)
    expect(sim.deaths).toBe(0)
  })

  it('judges a won place by Pip lowest 14 px, so a grown head in a box above him does not count', () => {
    // Walk to the midpoint flag (col 10 of 20), which makes him grown; room 1's won box covers the
    // rows above his head, not the rows his lowest 14 px occupy.
    const rows = [
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '.S........C.......F.',
      '####################',
    ]
    const map = parseLevel(rows)
    const sim = createSim(map, undefined, {
      echoRooms: [room(null, allWon(20, 8)), room(1, [{ col: 0, row: 0, cols: 20, rows: 6 }])],
    })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    let guard = 0
    while (sim.echoRoom === 0 && guard++ < 300) stepSim(sim, { ...STILL, right: true, sprint: true })
    expect(sim.echoRoom).toBe(1)
    expect(sim.power, 'grown at the midpoint flag').toBe('super')
    placeEchoMidAir(sim)
    expect(sim.echoesLeft).toBe(0)
    untilNoEchoes(sim)
    guard = 0
    while (!sim.player.grounded && guard++ < 100) stepSim(sim, STILL)
    for (let i = 0; i <= RESTART_GRACE_F + 60 && sim.roomRestarts === 0; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(1)
    expect(sim.deaths).toBe(0)
  })

  it('refuses a lamp room with more than one Echo and a lamp outside the map', () => {
    const { map } = flatMap({ width: 20 })
    const withLamp = (echoes: number, lamp: { readonly col: number; readonly row: number }): EchoRoomRule => ({
      echoes,
      picture: 'stands',
      sign: { col: 1, row: 1 },
      won: [],
      lamp,
    })
    expect(() => createSim(map, undefined, { echoRooms: [withLamp(2, { col: 3, row: 8 })] })).toThrow(
      /a room with 1 lamp\(s\) must declare echoes 1/,
    )
    for (const lamp of [
      { col: -1, row: 8 },
      { col: 20, row: 8 },
      { col: 3, row: 1 },
      { col: 3, row: 10 },
      { col: 3.5, row: 8 },
    ]) {
      expect(() => createSim(map, undefined, { echoRooms: [withLamp(1, lamp)] }), JSON.stringify(lamp)).toThrow(
        /lamp foot must be a whole tile on the map/,
      )
    }
    expect(() => createSim(map, undefined, { echoRooms: [withLamp(1, { col: 3, row: 8 })] })).not.toThrow()
  })

  it('in a two-lamp room an earlier room\'s lamp gives the first ghost only, and the second lamp keeps its own', () => {
    const { map } = flatMap({ checkpoints: [14] })
    const lampRoom = (lamps: readonly { readonly col: number; readonly row: number }[]): EchoRoomRule => ({
      echoes: lamps.length,
      picture: 'stands',
      sign: { col: 1, row: 1 },
      won: [],
      ...(lamps.length === 1 ? { lamp: lamps[0] } : { lamps }),
    })
    const sim = createSim(map, undefined, {
      echoRooms: [lampRoom([{ col: 8, row: 8 }]), lampRoom([{ col: 20, row: 8 }, { col: 26, row: 8 }])],
    })
    const LEFT: SimInput = { ...STILL, left: true }
    const walk = (input: SimInput, done: () => boolean): void => {
      for (let i = 0; i < 600 && !done(); i++) stepSim(sim, input)
      expect(done()).toBe(true)
    }
    walk(RIGHT, () => sim.echoRoom === 1)
    expect([sim.lampGhosts, sim.echoesLeft], 'the flag starts the room with both ghosts home').toEqual([['home', 'home'], 0])
    walk(LEFT, () => sim.player.x < 7 * TILE)
    expect([sim.lampGhosts, sim.echoesLeft], 'the earlier lamp gives one ghost').toEqual([['carried', 'home'], 1])
    walk(RIGHT, () => sim.player.x > 22 * TILE)
    expect([sim.lampGhosts, sim.echoesLeft], 'the first lamp has no second ghost to give').toEqual([['carried', 'home'], 1])
    walk(RIGHT, () => sim.player.x > 28 * TILE)
    expect([sim.lampGhosts, sim.echoesLeft], 'the second lamp gives its own').toEqual([['carried', 'carried'], 2])
  })

  it('refuses bad numbers and bad won boxes when the sim is built', () => {
    const { map } = flatMap({ width: 20 })
    for (const echoes of [-1, 1.5, Number.NaN]) {
      expect(() => createSim(map, undefined, { echoRooms: [room(echoes)] }), String(echoes)).toThrow(/echoes must be null or a whole number of at least 0/)
    }
    // 0 is a room that gives no Echo at all (5-2's crossing): it starts with none, refuses the Echo key and never restarts.
    const none = createSim(map, undefined, { echoRooms: [room(0)] })
    expect(none.echoesLeft).toBe(0)
    expect(none.echoLimitBlocked).toBe(false)
    for (let i = 0; i < 5; i++) stepSim(none, STILL)
    stepSim(none, { ...STILL, echoPressed: true })
    expect(none.field.echoes).toHaveLength(0)
    expect(none.echoLimitRefused, 'the Echo key is refused: the room gives no Echo').toBe(true)
    for (let i = 0; i < RESTART_GRACE_F + 60; i++) stepSim(none, STILL)
    expect(none.roomRestarts, 'a room with no Echo at all never restarts').toBe(0)
    for (const won of [
      [{ col: 99, row: 0, cols: 1, rows: 1 }],
      [{ col: 0, row: 0, cols: 0, rows: 1 }],
      [{ col: 0, row: 0, cols: 1, rows: 0 }],
      [{ col: 15, row: 0, cols: 10, rows: 1 }],
      [{ col: 0, row: 9, cols: 1, rows: 2 }],
    ]) {
      expect(() => createSim(map, undefined, { echoRooms: [room(1, won)] }), JSON.stringify(won)).toThrow(/won box must be a non-empty whole-tile box on the map/)
    }
  })
})

describe('a debug start and the fuzz spots start in the right room', () => {
  it('picks the room and its supply from the column', () => {
    const meta = findTestRoom('test-echo-rooms')!
    const rooms = meta.echoRooms!
    const checkpoints = [{ x: 16 * TILE }, { x: 35 * TILE }]
    expect(echoRoomAtColumn(rooms, checkpoints, 2 * TILE)).toBe(0)
    expect(roomEchoSupply(rooms, echoRoomAtColumn(rooms, checkpoints, 2 * TILE))).toBe(1)
    expect(echoRoomAtColumn(rooms, checkpoints, 20 * TILE)).toBe(1)
    expect(roomEchoSupply(rooms, echoRoomAtColumn(rooms, checkpoints, 20 * TILE))).toBe(1)
    expect(echoRoomAtColumn(rooms, checkpoints, 40 * TILE)).toBe(2)
    expect(roomEchoSupply(rooms, echoRoomAtColumn(rooms, checkpoints, 40 * TILE))).toBe(0)
  })

  it('fuzz beginAt sets the room and its supply with the flags it claims', () => {
    const meta = findTestRoom('test-echo-rooms')!
    const seen: string[] = []
    const findings = fuzzLevel(meta.rows, {
      runs: 4,
      frames: 1,
      rulesFor: () => simRulesFor('test-echo-rooms'),
      spots: [{ col: 5, row: 11 }],
      watch: (sim) => {
        if (sim.frames === 1) seen.push(`${sim.echoRoom}:${sim.echoesLeft}`)
      },
    })
    expect(findings).toEqual([])
    // run 0: start (room 0, 1 Echo); run 1: first flag (room 1, 1 Echo); run 2: second flag (room 2,
    // no limit); run 3: the spot, with both flags claimed (room 2, no limit).
    expect(seen).toEqual(['0:1', '1:1', '2:0', '2:0'])
  })
})
