import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { switchOf } from '../../game/switches.ts'
import { TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { VIEW_H } from '../../render/camera.ts'
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { findTestRoom } from '../test-rooms.ts'
import { ReflectionsPlayer, type ReflectionsOptions } from './reflections-player.ts'
import { LEVEL_META, LEVEL_ROWS, REFLECTIONS, SIGN_TEXT } from './test-reflections.level.ts'

const ID = 'test-reflections'
const MAP = parseLevel(LEVEL_ROWS)
const C = REFLECTIONS
const room = (): SimState => createSim(MAP, NO_ASSISTS, simRulesFor(ID))
const STILL = { ...NO_INPUT, echoPressed: false }

/** Play the room to the flag, or until a death or the limit. */
function play(options: ReflectionsOptions = {}, sim = room(), limitF = 60 * 90) {
  const player = new ReflectionsPlayer(options)
  let sprinted = false
  for (let f = 0; f < limitF && !sim.goalReached && sim.deaths === 0; f++) {
    const input = player.input(sim)
    sprinted ||= input.sprint
    stepSim(sim, input)
  }
  return { sim, player, sprinted }
}

describe('the room of 3-3 Reflections', () => {
  it('loads from its link with the warp, one ghost at a time, the dark cave, its music and its sign', () => {
    expect(resolveLevel(ID)).toMatchObject({ kind: 'test', id: ID, rows: LEVEL_ROWS })
    expect(LEVEL_CATALOGUE.some((level) => level.id === ID)).toBe(false)
    expect(simRulesFor(ID)).toMatchObject({ warp: true, oneEcho: true })
    expect(LEVEL_META).toMatchObject({ artKit: { name: 'prism-hollow' }, music: 'world-3' })
    expect(findTestRoom(ID)?.hint).toBe(SIGN_TEXT)
  })

  it('holds three Relic Coins, four Mirror-Slimes, one Chaser-Bot, two plates with their gates, and nothing else', () => {
    const sim = room()
    expect(sim.relicCoins.coins).toHaveLength(3)
    expect(sim.enemies.enemies.map((e) => e.kind).sort()).toEqual(['chaser-bot', 'mirror-slime', 'mirror-slime', 'mirror-slime', 'mirror-slime'])
    expect(sim.switches.switches).toHaveLength(2)
    expect(sim.wells.map((w) => w.seed)).toEqual([true])
    expect(LEVEL_ROWS.join('')).not.toMatch(/[^.#=SFCciMrsD]/)
    // Each gate answers its own plate.
    const pairs = [...sim.switches.doors].sort((a, b) => a.x - b.x).map((d) => [d.x / TILE, switchOf(sim.switches, d)!.x / TILE])
    expect(pairs).toEqual([[C.gate4.col, C.shaft4], [C.gate5.col, C.plate5.col]])
  })

  it('has flags before steps 3, 4 and 5, and only the one before step 4 makes Pip Super', () => {
    const sim = room()
    expect(sim.checkpoints.map((c) => c.x / TILE)).toEqual([43, 69, 87])
    expect(sim.superCheckpoint?.x).toBe(69 * TILE)
  })

  // A coin and a gate on the same screen can be taken for switch and door.
  it('keeps every coin at least half a screen away from every gate', () => {
    const sim = room()
    for (const coin of sim.relicCoins.coins) {
      for (const gate of [...sim.switches.doors, ...sim.wells.map((w) => w.gate)]) {
        const dx = Math.abs(coin.x + TILE / 2 - (gate.x + gate.w / 2))
        const dy = Math.abs(coin.y + TILE / 2 - (gate.y + gate.h / 2))
        // Half of the 16:9 view, 398 by 224 px.
        expect(dx > 199 || dy > VIEW_H / 2, `coin ${coin.x / TILE},${coin.y / TILE} and gate ${gate.x / TILE}`).toBe(true)
      }
    }
  })

  it.each([
    ['Super after the middle flag', true],
    ['Small all the way', false],
  ])('is cleared with 0.6 s to react, no sprint and no death, %s', (_, grows) => {
    const sim = room()
    if (!grows) Object.assign(sim, { superCheckpoint: null })
    const { player, sprinted } = play({}, sim)
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(sim.invuln).toBe(0)
    expect(sim.power).toBe(grows ? 'super' : 'small')
    expect(sprinted).toBe(false)
    expect(player.warps).toBe(3)
    expect(sim.signSeen).toBe(true)
    for (const step of ['step1', 'step2', 'step5'] as const) {
      const t = player.times[step]!
      expect(t.warpedAt - t.ghostAt, step).toBeGreaterThan(0)
      expect(t.warpedAt - t.ghostAt, step).toBeLessThanOrEqual(180)
    }
  })

  it('gives up each coin: the first two to a jump off a ghost, the last to a plain one', () => {
    for (const [col, floor, ghost] of [[39, C.slabRow, true], [57, C.yardFloor, true], [110, C.slabs5[3], false]] as const) {
      for (const use of ghost ? [true, false] : [false]) {
        const sim = room()
        sim.enemies.enemies.length = 0
        Object.assign(sim.player, { x: col * TILE + 2, y: floor * TILE - sim.player.h, grounded: true })
        let held = 0
        for (let f = 0, air = 0, was = false; f < 150; f++) {
          const p = sim.player
          air = p.grounded ? 0 : air + 1
          const again = p.grounded && (f === 0 || p.onPlatform)
          if (again) held = 28
          if (use && air === 20) held = 0
          const jump = held-- > 0
          stepSim(sim, { ...STILL, jump, jumpPressed: jump && !was, echoPressed: use && air === 20 })
          was = jump
        }
        expect(sim.relicCoins.collected, `coin ${col}, ghost ${use}`).toBe(use || !ghost ? 1 : 0)
      }
    }
  })
})

describe('step by step', () => {
  it('1: the slime leaps to the spot he warped away from, and it is on screen from the edge he comes back to', () => {
    const sim = room()
    const player = new ReflectionsPlayer()
    const slime = sim.enemies.enemies.find((e) => e.y > C.floor1 * TILE && e.x < C.gate1.col * TILE)!
    let from = 0
    for (let f = 0; f < 600 && player.warps === 0; f++) {
      const x = sim.player.x
      stepSim(sim, player.input(sim))
      if (sim.warpFired && from === 0) from = x
    }
    for (let f = 0; f < 80; f++) stepSim(sim, STILL)
    expect(slime.slimeState).toBe('rest')
    expect(Math.abs(slime.x - (from - 2))).toBeLessThan(3)
    // Standing, the view shows five rows under his feet.
    expect(slime.y + slime.h).toBeLessThanOrEqual((C.floor1 + 5) * TILE)
    expect(sim.player.x).toBeLessThan(C.pitFirst * TILE)
  })

  it('3: the Chaser-Bot goes to the back of the yard, under the ghost, while he runs', () => {
    const sim = room()
    const player = new ReflectionsPlayer()
    const bot = sim.enemies.enemies.find((e) => e.kind === 'chaser-bot')!
    let atDrop = 0
    for (let f = 0; f < 60 * 40 && player.step !== 'step4'; f++) {
      stepSim(sim, player.input(sim))
      if (atDrop === 0 && player.step === 'step3' && sim.player.y > C.slabRow * TILE) atDrop = bot.x
    }
    expect(sim.deaths).toBe(0)
    expect(bot.hp).toBe(2)
    expect(atDrop).toBeGreaterThan(0)
    expect(atDrop).toBeLessThan((C.yardFirst + 4) * TILE)
  })

  it('4: the gate stands open until the slime is flat, is shut for three seconds, and opens as it comes back', () => {
    const sim = room()
    const player = new ReflectionsPlayer()
    const gate = sim.switches.doors.find((d) => d.x === C.gate4.col * TILE)!
    const slime = sim.enemies.enemies.find((e) => e.x === C.shaft4 * TILE)!
    let flatAt = 0
    let openAt = 0
    stepSim(sim, STILL)
    expect(gate.open).toBe(true)
    for (let f = 0; f < 60 * 60 && openAt === 0; f++) {
      stepSim(sim, player.input(sim))
      if (flatAt === 0 && slime.slimeState === 'squashed') flatAt = sim.frames
      if (flatAt > 0 && slime.slimeState === 'rest' && gate.open) openAt = sim.frames
      // Past the plate and not yet through: shut for as long as the slime is flat.
      if (slime.slimeState === 'squashed' && sim.player.x > (C.shaft4 + 1) * TILE) expect(gate.open).toBe(false)
    }
    expect(openAt - flatAt).toBe(180)
    expect(sim.deaths).toBe(0)
    expect(sim.invuln).toBe(0)
  })

  it('5: the slime holds the gate for as long as he likes', () => {
    const sim = room()
    const player = new ReflectionsPlayer()
    const gate = sim.switches.doors.find((d) => d.x === C.gate5.col * TILE)!
    for (let f = 0; f < 60 * 60 && player.warps < 3; f++) stepSim(sim, player.input(sim))
    for (let f = 0; f < 70; f++) stepSim(sim, STILL)
    expect(gate.open).toBe(true)
    for (let f = 0; f < 60 * 20; f++) stepSim(sim, STILL)
    expect(gate.open).toBe(true)
  })
})
