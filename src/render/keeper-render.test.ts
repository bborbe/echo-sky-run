import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { keeperDomeCenterX, keeperShardsUp, keeperStrikeAnnounce, KEEPER_BODY_H, KEEPER_BODY_TOP_Y, KEEPER_BODY_W, KEEPER_DOME_HALF_W, KEEPER_DOME_Y, KEEPER_FLOOR_Y, KEEPER_SHARD_H, KEEPER_WALL_H, KEEPER_WALL_TOP_Y, KEEPER_WALL_W } from '../boss/keeper.ts'
import { keeperBodyFrame, type KeeperField } from '../boss/keeper-field.ts'
import { KeeperPlayer } from '../boss/keeper-player.ts'
import { animation } from './art/catalogue.ts'
import { maskSize } from './art/mask.ts'

// The Prism Keeper in plain shapes: every sprite is the size of the hit box it stands for, the poses
// are all six the plan names, the dome is his back with the Baron's red arrow, and the two lamps show
// the hits left. The drawing is read through the same `status().sprites` the renderer draws.

const STILL = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }

function makeSim(tier: 'small' | 'super' = 'small', x0 = 176) {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  sim.player.x = x0
  sim.player.y = KEEPER_FLOOR_Y - sim.player.h
  sim.power = tier
  return { sim, field }
}

function sprite(field: KeeperField, name: string) {
  return field.status().sprites?.find((s) => s.name === name)
}

describe('the Prism Keeper’s plain shapes', () => {
  it('draws his body, dome, arrow, wall and two lamps the exact size of their boxes', () => {
    const { field } = makeSim()
    const sprites = field.status().sprites ?? []
    const body = sprite(field, 'keeper-body')
    expect(body).toMatchObject({ x: field.state.bodyX, y: KEEPER_BODY_TOP_Y, w: KEEPER_BODY_W, h: KEEPER_BODY_H, frame: 0 })
    const dome = sprite(field, 'keeper-dome-lit')
    expect(dome).toMatchObject({ x: keeperDomeCenterX(field.state) - KEEPER_DOME_HALF_W, y: KEEPER_DOME_Y, w: 36, h: 16 })
    expect(sprite(field, 'keeper-dome-dark')).toBeUndefined()
    // The red arrow the Baron's spot has, over the lit dome.
    expect(sprite(field, 'fists-arrow')).toMatchObject({ x: keeperDomeCenterX(field.state) - 3.5, y: KEEPER_DOME_Y - 13, w: 7, h: 5 })
    expect(sprite(field, 'keeper-wall')).toMatchObject({ x: field.state.wallX, y: KEEPER_WALL_TOP_Y, w: KEEPER_WALL_W, h: KEEPER_WALL_H })
    expect(sprites.filter((s) => s.name === 'keeper-lamp-lit')).toHaveLength(2)
    expect(sprite(field, 'keeper-lamp-dark')).toBeUndefined()
    // Every drawn sprite is exactly its mask: the renderer draws the mask at its own size.
    for (const s of sprites) {
      const size = maskSize(animation(s.name).frames[s.frame ?? 0])
      expect(size, `${s.name}[${s.frame ?? 0}]`).toEqual({ w: s.w, h: s.h })
    }
  })

  it('shows all six poses over a round: announcing, pushing, searching, claw raised, hit, turning', () => {
    // A scripted round shows announce, push, search, hit and turn; standing in the corner on the
    // second push shows the claw raised.
    const seen = new Set<number>()
    const { sim, field } = makeSim('small', 176)
    const player = new KeeperPlayer(36, true)
    let held = 0
    for (let i = 0; i < 600 && !sim.goalReached; i++) {
      const k = player.next({
        px: sim.player.x,
        py: sim.player.y,
        pw: 12,
        ph: sim.player.h,
        vx: sim.player.vx,
        vy: sim.player.vy,
        grounded: sim.player.grounded,
        frames: sim.frames,
        echoes: sim.field.echoes.length,
        echoX: sim.field.echoes.length > 0 ? sim.field.echoes[sim.field.echoes.length - 1].x + 16 : -1,
        phase: field.state.phase,
        dir: field.state.dir,
        bodyX: field.state.bodyX,
        wallX: field.state.wallX,
        wallOn: field.state.wallOn,
        domeX: keeperDomeCenterX(field.state),
        domeLit: field.state.phase !== 'turn' && field.state.phase !== 'done',
        shardsUp: keeperShardsUp(field.state),
        strikeAnnounce: keeperStrikeAnnounce(field.state),
        hits: field.state.hitsLanded,
      })
      held = k.echoHeld ? held + 1 : 0
      stepSim(sim, { ...k, echoHeldF: held })
      seen.add(keeperBodyFrame(field.state))
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 4, 5])

    // The claw raised: the first push's knock has no claw, the second push's shards do. Invincible,
    // so the shards stay up to be drawn instead of the hit restarting the round in the same step.
    const secondSim = createSim(parseLevel(LEVEL_ROWS), { ...NO_ASSISTS, invincible: true }, simRulesFor('test-keeper'))
    const second = { sim: secondSim, field: secondSim.boss as KeeperField }
    for (let i = 0; i < 1000 && !keeperStrikeAnnounce(second.field.state); i++) stepSim(second.sim, { ...STILL, echoHeldF: 0 })
    expect(keeperStrikeAnnounce(second.field.state)).toBe(true)
    expect(keeperBodyFrame(second.field.state)).toBe(3)
    expect(sprite(second.field, 'keeper-corner-glow')).toMatchObject({ x: 16, y: KEEPER_FLOOR_Y - 4, w: 48, h: 4 })
    let shards: ReturnType<typeof sprite>
    for (let i = 0; i < 100 && keeperShardsUp(second.field.state) === false; i++) {
      stepSim(second.sim, { ...STILL, echoHeldF: 0 })
      shards = sprite(second.field, 'keeper-shards')
    }
    expect(shards).toMatchObject({ x: 16, y: KEEPER_FLOOR_Y - KEEPER_SHARD_H, w: 48, h: KEEPER_SHARD_H })
  })

  it('shows one lamp per hit left, the dome dark through the turn, and the wall gone once he is beaten', () => {
    const { sim, field } = makeSim('small', 176)
    const player = new KeeperPlayer(36, true)
    let held = 0
    let sawTurn = false
    let sawOneLamp = false
    for (let i = 0; i < 600 && !sim.goalReached; i++) {
      const k = player.next({
        px: sim.player.x,
        py: sim.player.y,
        pw: 12,
        ph: sim.player.h,
        vx: sim.player.vx,
        vy: sim.player.vy,
        grounded: sim.player.grounded,
        frames: sim.frames,
        echoes: sim.field.echoes.length,
        echoX: sim.field.echoes.length > 0 ? sim.field.echoes[sim.field.echoes.length - 1].x + 16 : -1,
        phase: field.state.phase,
        dir: field.state.dir,
        bodyX: field.state.bodyX,
        wallX: field.state.wallX,
        wallOn: field.state.wallOn,
        domeX: keeperDomeCenterX(field.state),
        domeLit: field.state.phase !== 'turn' && field.state.phase !== 'done',
        shardsUp: keeperShardsUp(field.state),
        strikeAnnounce: keeperStrikeAnnounce(field.state),
        hits: field.state.hitsLanded,
      })
      held = k.echoHeld ? held + 1 : 0
      stepSim(sim, { ...k, echoHeldF: held })
      const sprites = field.status().sprites ?? []
      if (field.state.phase === 'turn') {
        sawTurn = true
        expect(sprites.find((s) => s.name === 'keeper-dome-dark')).toBeDefined()
        expect(sprites.find((s) => s.name === 'fists-arrow')).toBeUndefined()
        if (!field.state.wallOn) expect(sprites.find((s) => s.name === 'keeper-wall')).toBeUndefined()
        else expect(sprites.find((s) => s.name === 'keeper-wall')).toMatchObject({ x: field.state.bodyX + KEEPER_BODY_W, y: KEEPER_WALL_TOP_Y })
      }
      if (field.state.hitsLanded === 1 && field.state.hp === 1) {
        sawOneLamp = true
        expect(sprites.filter((s) => s.name === 'keeper-lamp-lit')).toHaveLength(1)
        expect(sprites.filter((s) => s.name === 'keeper-lamp-dark')).toHaveLength(1)
      }
    }
    expect(sawTurn).toBe(true)
    expect(sawOneLamp).toBe(true)
    expect(sim.goalReached).toBe(true)
    const last = field.status().sprites ?? []
    expect(last.filter((s) => s.name === 'keeper-lamp-lit')).toHaveLength(0)
    expect(last.find((s) => s.name === 'keeper-wall')).toBeUndefined()
    expect(last.find((s) => s.name === 'keeper-dome-dark')).toBeDefined()
  })
})
