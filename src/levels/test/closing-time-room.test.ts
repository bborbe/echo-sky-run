import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { switchOf } from '../../game/switches.ts'
import { SWITCH_TIMED_DOOR_OPEN_F } from '../../game/timed-door.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { resolveLevel } from '../resolve.ts'
import { VIEW_H } from '../../render/camera.ts'
import { simRulesFor } from '../sim-rules.ts'
import { findTestRoom } from '../test-rooms.ts'
import { footBound } from './closing-time-bound.ts'
import { ClosingTimePlayer, type ClosingTimeOptions } from './closing-time-player.ts'
import { CLOSING, FLOOR_ROW, LEVEL_META, LEVEL_ROWS, SIGN_TEXT } from './test-closing-time.level.ts'

const ID = 'test-closing-time'
const MAP = parseLevel(LEVEL_ROWS)
const C = CLOSING
const room = (): SimState => createSim(MAP, NO_ASSISTS, simRulesFor(ID))
const STILL = { ...NO_INPUT, echoPressed: false }

/** Play the room until the flag, a death or `limitF`, or until `stop` says so. */
function play(options: ClosingTimeOptions = {}, sim = room(), stop: (p: ClosingTimePlayer) => boolean = () => false, limitF = 60 * 60) {
  const player = new ClosingTimePlayer(options)
  let sprinted = false
  for (let f = 0; f < limitF && !sim.goalReached && sim.deaths === 0 && !stop(player); f++) {
    const input = player.input(sim)
    sprinted ||= input.sprint
    stepSim(sim, input)
  }
  return { sim, player, sprinted }
}

/** The door's switch, the frames between the two, for every warp step. */
const WARP_STEPS = [
  { name: 'step2', door: { col: C.door2, row: FLOOR_ROW - 1 }, switch: { col: C.chute2, row: C.lower2Row - 1 } },
  { name: 'step4', door: { col: C.door4, row: C.ledgeRow - 1 }, switch: { col: C.chute4, row: C.lower4Row - 1 } },
  { name: 'step5', door: { col: C.door5, row: FLOOR_ROW - 1 }, switch: { col: C.dropFirst, row: C.switch5Row }, midAir: true },
] as const

describe('the room of 3-2 Closing Time', () => {
  it('loads from its link with the warp, one ghost at a time, the dark cave, its music and its sign', () => {
    expect(resolveLevel(ID)).toMatchObject({ kind: 'test', id: ID, rows: LEVEL_ROWS })
    expect(LEVEL_CATALOGUE.some((level) => level.id === ID)).toBe(false)
    expect(simRulesFor(ID)).toMatchObject({ warp: true, oneEcho: true })
    expect(LEVEL_META).toMatchObject({ artKit: { name: 'prism-hollow' }, music: 'world-3' })
    expect(findTestRoom(ID)?.hint).toBe(SIGN_TEXT)
    // The sign's line comes down once Pip is past door 2's column.
    expect(findTestRoom(ID)?.hintGoneAtCol).toBe(C.door2 + 1)
  })

  it('holds three Relic Coins, one Glow-Bat, four switch doors and no other enemy or machine', () => {
    const sim = room()
    expect(sim.relicCoins.coins).toHaveLength(3)
    expect(sim.enemies.enemies.map((e) => e.kind)).toEqual(['glow-bat'])
    expect(sim.timedDoors.map((d) => d.switched)).toEqual([true, true, true, true])
    expect(sim.checkpoints).toHaveLength(3)
    expect(LEVEL_ROWS.join('')).not.toMatch(/[^.#=SFCciGKs]/)
  })

  // A coin and a door on the same screen can be taken for switch and door: the first blind player did.
  it('keeps every coin at least half a screen away from every door', () => {
    const sim = room()
    for (const coin of sim.relicCoins.coins) {
      for (const door of sim.timedDoors) {
        const dx = Math.abs(coin.x + TILE / 2 - (door.x + door.w / 2))
        const dy = Math.abs(coin.y + TILE / 2 - (door.y + door.h / 2))
        // Half of the 16:9 view, 398 by 224 px.
        expect(dx > 199 || dy > VIEW_H / 2, `coin ${coin.x / TILE},${coin.y / TILE} and door ${door.x / TILE}`).toBe(true)
      }
    }
  })

  it('gives up its shelf coin only to a Pip with a ghost to climb on', () => {
    for (const ghost of [true, false]) {
      const sim = room()
      // From the floor under the shelf: a jump, a ghost in it, and a second jump from the ghost.
      Object.assign(sim.player, { x: (C.coinShelf + 1) * TILE, y: FLOOR_ROW * TILE - sim.player.h, grounded: true })
      let wasDown = false
      const step = (jump: boolean, left: boolean, echoPressed = false): void => {
        stepSim(sim, { ...STILL, jump, jumpPressed: jump && !wasDown, left, echoPressed })
        wasDown = jump
      }
      for (let f = 0; f < 80 && !(f > 1 && sim.player.grounded); f++) step(f < 30, false, ghost && f === 22)
      step(false, false)
      for (let f = 0; f < 80 && !(f > 1 && sim.player.grounded); f++) step(f < 30, f >= 12 && sim.player.x > C.coinShelf * TILE + 2)
      expect(sim.relicCoins.collected, `ghost ${ghost}`).toBe(ghost ? 1 : 0)
    }
  })

  it('pairs every door with its own switch, by the nearest column', () => {
    const sim = room()
    const doors = [...sim.timedDoors].sort((a, b) => a.x - b.x)
    const pairs = doors.map((d) => switchOf(sim.switches, d)!.x / TILE)
    expect(pairs).toEqual([C.switch1, C.chute2, C.chute4, C.dropFirst])
  })

  it('is cleared with no sprint and no death, with 0.6 s to react, ghost to warp within 3 s', () => {
    const { sim, player, sprinted } = play()
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(sprinted).toBe(false)
    expect(player.warps).toBe(3)
    expect(sim.signSeen).toBe(true)
    for (const step of ['step2', 'step4', 'step5'] as const) {
      const t = player.times[step]!
      expect(t.warpedAt - t.ghostAt, step).toBeLessThanOrEqual(180)
      expect(t.throughAt - t.touchedAt, step).toBeLessThan(SWITCH_TIMED_DOOR_OPEN_F)
    }
  })

  it('is cleared as Small Pip too, without the growth at the middle flag', () => {
    const sim = room()
    Object.assign(sim, { superCheckpoint: null })
    play({}, sim)
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(sim.power).toBe('small')
  })

  // At least 30 frames more than the door's 3 s, on a bound that gives Pip far more than he has.
  it.each(WARP_STEPS)('cannot be passed on foot at $name', (step) => {
    const bound = footBound(step)
    expect(bound.frames).toBeGreaterThanOrEqual(SWITCH_TIMED_DOOR_OPEN_F + 30)
  })

  it('has no way at all back up from the switch over the drop', () => {
    const bound = footBound(WARP_STEPS[2])
    expect(bound.frames).toBe(Number.POSITIVE_INFINITY)
    expect(bound.highestFeet).toBeGreaterThan(FLOOR_ROW * TILE)
  })

  it('can be passed on foot at step 1, which the same bound sees', () => {
    const bound = footBound({ door: { col: C.door1, row: FLOOR_ROW - 1 }, switch: { col: C.switch1, row: FLOOR_ROW - 4 } })
    expect(bound.frames).toBeLessThan(60)
  })

  // The first blind player missed the hole 5 times of 8 after the hop off the ghost.
  it.each([
    ['Small', 14],
    ['Super', 26],
  ])("takes a %s Pip into step 2's hole when he only holds left after leaving his ghost by the door", (_, height) => {
    // From every spot in the four tiles before the door, at every second tap frame of the jump.
    for (let x = C.door2 * TILE - 4 * TILE; x <= C.door2 * TILE - PLAYER_W; x += 4) {
      for (let tap = 6; tap <= 34; tap += 2) {
        const sim = room()
        Object.assign(sim.player, { x, y: FLOOR_ROW * TILE - height, h: height, grounded: true })
        let wasDown = false
        const step = (jump: boolean, left: boolean, echoPressed = false): void => {
          stepSim(sim, { ...STILL, jump, jumpPressed: jump && !wasDown, left, echoPressed })
          wasDown = jump
        }
        let left = false
        for (let f = 0; f < 90 && !(f > 1 && sim.player.grounded); f++) {
          step(f < 30, false, f === tap)
          left ||= sim.field.echoes.length > 0
        }
        // A tap after he has landed leaves no ghost, and then there is nothing to hop off.
        if (!left) continue
        const door = sim.timedDoors.find((d) => d.x === C.door2 * TILE)!
        for (let f = 0; f < 132 && door.openUntil < 0; f++) step(false, true)
        expect(door.openUntil, `x ${x} tap ${tap}`).toBeGreaterThan(0)
      }
    }
  })

  it.each([
    ['Small', 14],
    ['Super', 26],
  ])('accepts a ghost from right in front of door 2 for a %s Pip, anywhere in the jump', (_, height) => {
    for (let tap = 2; tap <= 24; tap++) {
      const sim = room()
      Object.assign(sim.player, { x: C.door2 * TILE - PLAYER_W, y: FLOOR_ROW * TILE - height, h: height, grounded: true })
      for (let f = 0; f <= tap; f++) stepSim(sim, { ...STILL, jump: true, jumpPressed: f === 0, echoPressed: f === tap })
      expect(sim.player.grounded, `tap ${tap}`).toBe(false)
      expect(sim.field.echoes, `tap ${tap}`).toHaveLength(1)
    }
  })

  it('drops Pip back to the flag beside the door when he leaps without a warp', () => {
    const sim = room()
    const reached = (p: ClosingTimePlayer): boolean => (p.times.step5?.touchedAt ?? 0) > 0
    const { player } = play({}, sim, reached)
    expect(player.times.step5!.touchedAt).toBeGreaterThan(0)
    let frames = 0
    while (sim.deaths === 0 && frames < 240) {
      stepSim(sim, STILL)
      frames++
    }
    // Long enough to react in 0.6 s and hold the key; then he is back beside the door, not at the start.
    expect(frames).toBeGreaterThan(36 + 12)
    expect(sim.lastDeath).toBe('pit')
    expect(sim.player.x).toBe(C.checkpoint5 * TILE)
  })
})

describe('the Glow-Bat of Closing Time', () => {
  /** From the flag before the bat, run at the wall and jump, with no ghost. */
  function jumpAtTheWall(): SimState {
    const sim = room()
    Object.assign(sim.player, { x: (C.wallFirst - 3) * TILE, y: FLOOR_ROW * TILE - sim.player.h, grounded: true })
    for (let f = 0; f < 90 && sim.deaths === 0; f++) stepSim(sim, { ...STILL, right: true, jump: f < 30, jumpPressed: f === 0 })
    return sim
  }

  it('stands in the way of the jump up the wall', () => {
    expect(jumpAtTheWall().deaths).toBe(1)
  })

  it('is passed by leaving the ghost as bait, for a second after it has come down', () => {
    for (const batDelay of [0, 36, 60]) {
      const { sim, player } = play({ batDelay }, room(), (p) => p.step === 'step4')
      expect(sim.deaths, `delay ${batDelay}`).toBe(0)
      expect(player.step).toBe('step4')
    }
  })

  it('cannot reach a Pip who has just come back to a flag', () => {
    const sim = room()
    const bat = sim.enemies.enemies[0]
    // It locks an Echo no further than 96 px from its place; the nearest flag is well outside that.
    for (const c of sim.checkpoints) expect(Math.abs(c.x - bat.baseX)).toBeGreaterThan(96 + 2 * TILE)
  })
})
