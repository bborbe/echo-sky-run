import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createGlowWells } from '../../game/glow-well.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { findTestRoom } from '../test-rooms.ts'
import { LeaveALightPlayer, type LeaveALightOptions } from './leave-a-light-player.ts'
import { CELLS, LEVEL_META, LEVEL_ROWS, SIGN_TEXT, WELLS } from './test-leave-a-light.level.ts'

const ID = 'test-leave-a-light'
const MAP = parseLevel(LEVEL_ROWS)
const room = (): SimState => createSim(MAP, NO_ASSISTS, simRulesFor(ID))

/** Play the room to the flag, or until a death or the limit. */
function play(options: LeaveALightOptions, sim = room(), limitF = 60 * 120) {
  const player = new LeaveALightPlayer(options)
  /** The frame on which Pip first stood past each well's gate, after its treasure was taken. */
  const through: number[] = []
  let sprinted = false
  for (let f = 0; f < limitF && !sim.goalReached && sim.deaths === 0; f++) {
    const input = player.input(sim)
    sprinted ||= input.sprint
    stepSim(sim, input)
    for (let i = 0; i < CELLS.length; i++) {
      if (through[i] === undefined && sim.wells[i].coin.collected && sim.player.x > (WELLS[i].gate.col + 1) * TILE) through[i] = sim.frames
    }
  }
  return { sim, player, through, sprinted }
}

describe('the room of 3-1 Leave a Light', () => {
  it('loads from its link with the warp, one ghost at a time, four wells, the dark cave, its music and its sign', () => {
    expect(resolveLevel(ID)).toMatchObject({ kind: 'test', id: ID, rows: LEVEL_ROWS })
    expect(LEVEL_CATALOGUE.some((level) => level.id === ID)).toBe(false)
    expect(simRulesFor(ID)).toMatchObject({ warp: true, oneEcho: true, wells: WELLS })
    expect(LEVEL_META).toMatchObject({ artKit: { name: 'prism-hollow' }, music: 'world-3' })
    expect(findTestRoom(ID)?.hint).toBe(SIGN_TEXT)
  })

  it('holds three Relic Coins, two glow seeds, three Spike-Beetles and no other enemy', () => {
    const sim = room()
    expect(sim.relicCoins.coins).toHaveLength(3)
    expect(sim.wells.map((w) => w.seed)).toEqual([false, true, true, false])
    expect(sim.enemies.enemies.map((e) => e.kind)).toEqual(['spike-beetle', 'spike-beetle', 'spike-beetle'])
    // No piston, windmill, door, Glow-Bat, Mirror-Slime or cargo tile.
    expect(LEVEL_ROWS.join('')).not.toMatch(/[^.#=SFCcbi]/)
  })

  it('is cleared with a warp in every well, no sprint and no death, with 0.6 s to react', () => {
    const { sim, player, sprinted } = play({ warp: true, reactF: 36 })
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(sprinted).toBe(false)
    expect(player.warps).toBe(4)
    // He passes the sign on his way, and reads it.
    expect(sim.signSeen).toBe(true)
    // Each drop, treasure and warp fits in 3 s from the frame the ghost is left.
    const ghosts = player.placedAt.filter((p) => p.step.startsWith('cell'))
    expect(ghosts).toHaveLength(4)
    for (const [i, ghost] of ghosts.entries()) expect(player.warpedAt[i] - ghost.frame, `well ${i}`).toBeLessThanOrEqual(180)
  })

  it('is cleared without any warp too, by the chimneys and the way round in step 4', () => {
    const { sim, player } = play({ warp: false })
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(player.warps).toBe(0)
  })

  it('is cleared both ways as Small Pip, without the growth at the middle flag', () => {
    for (const warp of [true, false]) {
      const sim = room()
      Object.assign(sim, { superCheckpoint: null })
      expect(play({ warp }, sim).sim.goalReached, `warp ${warp}`).toBe(true)
      expect(sim.power).toBe('small')
      expect(sim.deaths).toBe(0)
    }
  })

  it('makes the warp about 10 s quicker than the way on foot in step 4', () => {
    const onFoot = play({ warp: false })
    const warped = play({ warp: true })
    const fromTreasure = ({ player, through }: ReturnType<typeof play>) => through[2] - player.grabbedAt[2]!
    expect(fromTreasure(warped)).toBeLessThanOrEqual(150)
    expect(fromTreasure(onFoot) - fromTreasure(warped)).toBeGreaterThanOrEqual(8 * 60)
  })

  it('holds Relic Coin 3 on a ledge that takes an Echo to reach', () => {
    for (const echo of [true, false]) {
      const sim = room()
      Object.assign(sim.player, { x: 92 * TILE, y: 10 * TILE - sim.player.h, grounded: true })
      let held = 0
      let onEcho = false
      for (let f = 0, air = 0, wasDown = false; f < 200 && sim.relicCoins.collected === 0; f++) {
        const p = sim.player
        air = p.grounded ? 0 : air + 1
        // One jump from the floor with the Echo left in it, a second from where he lands on it.
        const landed = p.grounded && f > 0 && p.y + p.h < 9 * TILE && !onEcho
        if (p.grounded && (f === 0 || landed)) held = 28
        if (landed) onEcho = true
        const jump = held-- > 0
        const press = echo && !onEcho && air === 16
        stepSim(sim, { ...NO_INPUT, left: onEcho, jump, jumpPressed: jump && !wasDown, echoPressed: press })
        wasDown = jump
      }
      expect(sim.relicCoins.collected, `echo ${echo}`).toBe(echo ? 1 : 0)
    }
  })

  it('lets a slow climber, a second on every slab, stay ahead of the light in the deep well', () => {
    const { sim } = play({ warp: false, climbPauseF: 60 })
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
  })
})

describe('a glow seed', () => {
  it('is taken by touch, opens its gate for good and is not a Relic Coin', () => {
    const sim = room()
    const well = sim.wells[2]
    const solidGate = (): boolean => sim.gateBoxes.some((g) => g === well.gate)
    stepSim(sim, { ...NO_INPUT, echoPressed: false })
    expect(solidGate()).toBe(true)
    Object.assign(sim.player, { x: well.coin.x + (TILE - PLAYER_W) / 2, y: well.coin.y + TILE - sim.player.h })
    stepSim(sim, { ...NO_INPUT, echoPressed: false })
    expect(well.coin.collected).toBe(true)
    expect(sim.relicCoins.collected).toBe(0)
    for (let f = 0; f < 60 * 60; f++) stepSim(sim, { ...NO_INPUT, echoPressed: false })
    expect(solidGate()).toBe(false)
    expect(well.coin.collected).toBe(true)
  })

  it('stays taken through a death', () => {
    const sim = room()
    sim.wells[2].coin.collected = true
    Object.assign(sim.player, { y: MAP.rows * TILE + 1 })
    stepSim(sim, { ...NO_INPUT, echoPressed: false })
    expect(sim.deaths).toBe(1)
    stepSim(sim, { ...NO_INPUT, echoPressed: false })
    expect(sim.wells[2].coin.collected).toBe(true)
    expect(sim.gateBoxes).not.toContain(sim.wells[2].gate)
  })

  it('is refused together with a coin, or with neither', () => {
    const gate = { col: 1, row: 3 }
    expect(() => createGlowWells([{ gate }], [])).toThrow('exactly one of coin or seed')
    expect(() => createGlowWells([{ gate, coin: { col: 1, row: 1 }, seed: { col: 1, row: 1 } }], [])).toThrow('exactly one of coin or seed')
  })
})
