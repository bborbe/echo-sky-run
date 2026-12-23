import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../../echo/echo.ts'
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

  // Two Glow-Bats since the first look was added: the one in the wall pocket (the look, cols 46-47) and
  // the one at the wall (step 3's bait). The room's enemy list read one bat before that.
  it('holds three Relic Coins, two Glow-Bats, three switch doors, one moving wall and no other enemy or machine', () => {
    const sim = room()
    expect(sim.relicCoins.coins).toHaveLength(3)
    expect(sim.enemies.enemies.map((e) => e.kind)).toEqual(['glow-bat', 'glow-bat'])
    expect(sim.enemies.enemies.map((e) => e.baseX)).toEqual([C.lookBat * TILE, C.bat * TILE])
    expect(sim.timedDoors.map((d) => d.switched)).toEqual([true, true, true])
    expect(sim.walls).toHaveLength(1)
    expect(sim.checkpoints).toHaveLength(3)
    expect(LEVEL_ROWS.join('')).not.toMatch(/[^.#=SFCciGKsj]/)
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

  // Both of step 4's coins are taken with a plain jump from the ledge; the one in the wall's path leaves
  // Pip where the wall can reach him, on its near side.
  it.each([
    ['in the wall\'s path', C.coinWall],
    ['past the wall, over its shelf', C.coinShelf],
  ])('gives up the coin %s to a jump', (_, col) => {
    for (const height of [14, 26]) {
      const sim = room()
      const wall = sim.walls[0]
      const past = col > C.sweepLast
      // Stand under it while the wall is at the far end of its track from there.
      while (past ? wall.x > wall.minX + TILE : wall.x < wall.maxX - TILE) stepSim(sim, STILL)
      Object.assign(sim.player, { x: col * TILE + 2, y: C.ledgeRow * TILE - height, h: height, grounded: true })
      for (let f = 0; f < 40; f++) stepSim(sim, { ...STILL, jump: f < 30, jumpPressed: f === 0 })
      expect(sim.relicCoins.collected, `height ${height}`).toBe(1)
      expect(sim.deaths).toBe(0)
      expect(sim.player.x > wall.x + wall.w, 'side of the wall').toBe(past)
    }
  })

  it('pairs every door with its own switch, by the nearest column', () => {
    const sim = room()
    const doors = [...sim.timedDoors].sort((a, b) => a.x - b.x)
    const pairs = doors.map((d) => switchOf(sim.switches, d)!.x / TILE)
    expect(pairs).toEqual([C.switch1, C.chute2, C.dropFirst])
  })

  it('is cleared with no sprint and no death, with 0.6 s to react, ghost to warp within 3 s', () => {
    const { sim, player, sprinted } = play()
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(sprinted).toBe(false)
    expect(player.warps).toBe(3)
    expect(sim.signSeen).toBe(true)
    for (const step of ['step2', 'step5'] as const) {
      const t = player.times[step]!
      expect(t.warpedAt - t.ghostAt, step).toBeLessThanOrEqual(180)
      expect(t.throughAt - t.touchedAt, step).toBeLessThan(SWITCH_TIMED_DOOR_OPEN_F)
    }
    // Step 4 has no door: the ghost has to be there when the warp comes, and Pip ends up past the track.
    const wall = player.times.step4!
    expect(wall.warpedAt - wall.ghostAt).toBeLessThan(ECHO_LIFE_F)
    expect(wall.throughAt).toBeGreaterThan(wall.warpedAt)
  })

  it('is cleared with a full second to react: the wall refuses the first warp, and the next ghost gets him across', () => {
    const { sim, player } = play({ reactF: 60 })
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(player.warps).toBe(3)
  })

  it('is cleared as Small Pip too, without the growth at the middle flag', () => {
    const sim = room()
    Object.assign(sim, { superCheckpoint: null })
    play({}, sim)
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(sim.power).toBe('small')
  })

  // `?level=test-closing-time&x=1104&y=210` starts Pip at the flag before step 4, as a spawn URL does.
  it('can be finished from the start address before step 4', () => {
    const sim = room()
    const start = { x: (C.ledgeFace - 3) * TILE, y: FLOOR_ROW * TILE - sim.player.h }
    expect(start).toEqual({ x: 1104, y: 210 })
    Object.assign(sim.player, start)
    sim.respawn = start
    play({ fromStep4: true }, sim)
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
  })

  // At least 30 frames more than the door's 3 s, on a bound that gives Pip far more than he has.
  it.each(WARP_STEPS)('cannot be passed on foot at $name', (step) => {
    const bound = footBound(step)
    expect(bound.frames).toBeGreaterThanOrEqual(SWITCH_TIMED_DOOR_OPEN_F + 30)
  })

  it('has no way at all back up from the switch over the drop', () => {
    const bound = footBound(WARP_STEPS[1])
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
    // The bat of step 3, at the wall. (The look bat's pocket is sealed by rock: see the first-look tests.)
    const bat = sim.enemies.enemies.find((e) => e.baseX === C.bat * TILE)!
    // It locks an Echo no further than 96 px from its place; the nearest flag is well outside that.
    for (const c of sim.checkpoints) expect(Math.abs(c.x - bat.baseX)).toBeGreaterThan(96 + 2 * TILE)
  })
})
