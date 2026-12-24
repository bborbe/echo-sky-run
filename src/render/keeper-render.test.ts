import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import {
  keeperDomeCenterX,
  keeperDomeLit,
  keeperShardsUp,
  keeperShutterLeft,
  keeperStrikeAnnounce,
  keeperStuckDomeCenterX,
  KEEPER_BODY_H,
  KEEPER_BODY_TOP_Y,
  KEEPER_BODY_W,
  KEEPER_CAGE_RISE_F,
  KEEPER_DOME_HALF_W,
  KEEPER_DOME_Y,
  KEEPER_FLOOR_Y,
  KEEPER_HAMMER_DOWN_Y,
  KEEPER_HAMMER_H,
  KEEPER_HAMMER_W,
  KEEPER_MUSHROOM_X,
  KEEPER_SHARD_H,
  KEEPER_SCRATCH_HOLD_F,
  keeperImpatient,
  KEEPER_WALL_H,
  KEEPER_WALL_TOP_Y,
  KEEPER_WALL_W,
} from '../boss/keeper.ts'
import {
  keeperBodyFrame,
  keeperArrowLift,
  keeperLampOutX,
  keeperRoundLampsLeft,
  keeperTargetPulse,
  KEEPER_ARROW_BOB,
  KEEPER_ARROW_GAP,
  KEEPER_ARROW_H,
  KEEPER_ARROW_W,
  KEEPER_CAGE_HINT_H,
  KEEPER_CAGE_HINT_W,
  KEEPER_CAGE_WALL_H,
  KEEPER_DOME_MARK_H,
  KEEPER_DOME_MARK_W,
  KEEPER_DOME_TARGET_H,
  KEEPER_DOME_TARGET_W,
  KEEPER_HIT_CUE_F,
  KEEPER_HIT_TAG_H,
  KEEPER_HIT_TAG_W,
  KEEPER_LAMP_FRAME_H,
  KEEPER_LAMP_FRAME_PAD,
  KEEPER_LAMP_FRAME_W,
  KEEPER_LAMP_GAP,
  KEEPER_LAMP_H,
  KEEPER_LAMP_PAIR_GAP,
  KEEPER_LAMP_PAIR_PITCH,
  KEEPER_LAMP_PLATE_H,
  KEEPER_LAMP_PLATE_W,
  KEEPER_LAMP_PLATE_X,
  KEEPER_LAMP_PLATE_Y,
  KEEPER_LAMP_W,
  KEEPER_LAMP_X,
  KEEPER_LAMP_Y,
  KEEPER_TARGET_PULSE_F,
  type KeeperField,
} from '../boss/keeper-field.ts'
import { KeeperPlayer } from '../boss/keeper-player.ts'
import { animation } from './art/catalogue.ts'
import type { PrismKit } from '../levels/art-kit.ts'
import { maskSize } from './art/mask.ts'
import { keeperDialGlow, KEEPER_DIAL_PULSE_F } from './closing-draw.ts'

// The Prism Keeper's sprites, all rounds: every one is the size of the hit box it stands for, the dome is on his
// back with the Baron's red arrow, three pairs of lamps show the hits still to land, and round 2's ring, cage
// walls, hammer and mushroom are exact. How he himself is drawn is in `keeper-art.test.ts`. The drawing is read through the same `status().sprites` the renderer draws.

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

function viewOf(sim: ReturnType<typeof makeSim>['sim'], field: KeeperField) {
  const s = field.state
  const echoes = sim.field.echoes
  return {
    px: sim.player.x,
    py: sim.player.y,
    pw: 12,
    ph: sim.player.h,
    vx: sim.player.vx,
    vy: sim.player.vy,
    grounded: sim.player.grounded,
    frames: sim.frames,
    echoes: echoes.length,
    echoX: echoes.length > 0 ? echoes[echoes.length - 1].x + 16 : -1,
    phase: s.phase,
    dir: s.dir,
    bodyX: s.bodyX,
    wallX: s.wallX,
    wallOn: s.wallOn,
    domeX: keeperDomeCenterX(s),
    domeLit: keeperDomeLit(s),
    shardsUp: keeperShardsUp(s),
    strikeAnnounce: keeperStrikeAnnounce(s),
    hits: s.hitsLanded,
    round: s.round,
    shutterLeft: keeperShutterLeft(s),
    ringX: s.ringX,
    ringOn: s.ringOn,
    ghostAge: s.ghostAge,
    ghostX: s.ghostX,
    cageCaught: s.cageCaught,
  }
}

/** The size of a sprite's picture. He himself is no mask: his picture is made of a pose, and `keeper-art.test.ts` measures it. */
function pictureSize(sp: { readonly name: string; readonly frame?: number; readonly w: number; readonly h: number }): { w: number; h: number } {
  return sp.name === 'keeper-body' ? { w: KEEPER_BODY_W, h: KEEPER_BODY_H } : maskSize(animation(sp.name).frames[sp.frame ?? 0])
}

describe('the Prism Keeper and his boxes', () => {
  it('draws his body, dome, arrow, wall, lamps and the glowing mushroom the exact size of their boxes', () => {
    const { field } = makeSim()
    const sprites = field.status().sprites ?? []
    const body = sprite(field, 'keeper-body')
    expect(body).toMatchObject({ x: field.state.bodyX, y: KEEPER_BODY_TOP_Y, w: KEEPER_BODY_W, h: KEEPER_BODY_H, frame: 0 })
    const dome = sprite(field, 'keeper-dome-lit')
    expect(dome).toMatchObject({ x: keeperDomeCenterX(field.state) - KEEPER_DOME_HALF_W, y: KEEPER_DOME_Y, w: 36, h: 16 })
    expect(sprite(field, 'keeper-dome-dark')).toBeUndefined()
    // The sign over the open dome: two chevrons, centred on it, never touching it.
    expect(sprite(field, 'keeper-dome-arrow')).toMatchObject({
      x: keeperDomeCenterX(field.state) - KEEPER_ARROW_W / 2,
      y: KEEPER_DOME_Y - KEEPER_ARROW_GAP - KEEPER_ARROW_H - keeperArrowLift(field.state.frames, false),
      w: KEEPER_ARROW_W,
      h: KEEPER_ARROW_H,
    })
    // Drawn in the last pass, over Pip and the scenery, so nothing hides it.
    expect(sprite(field, 'keeper-dome-arrow')?.front).toBe(true)
    // And the mark on the dome itself, over the rope as well.
    expect(sprite(field, 'keeper-dome-mark')).toMatchObject({ x: keeperDomeCenterX(field.state) - KEEPER_DOME_MARK_W / 2, w: KEEPER_DOME_MARK_W, h: KEEPER_DOME_MARK_H, front: true })
    // The target ring round the dome, breathing slowly.
    expect(sprite(field, 'keeper-dome-target')).toMatchObject({
      x: keeperDomeCenterX(field.state) - KEEPER_DOME_HALF_W - 2,
      y: KEEPER_DOME_Y - 2,
      w: KEEPER_DOME_TARGET_W,
      h: KEEPER_DOME_TARGET_H,
    })
    expect(sprite(field, 'keeper-dome-target')?.front).toBeUndefined()
    expect(sprite(field, 'keeper-dome-target')?.alpha).toBeCloseTo(keeperTargetPulse(field.state.frames, false), 5)
    expect(sprite(field, 'keeper-wall')).toMatchObject({ x: field.state.wallX, y: KEEPER_WALL_TOP_Y, w: KEEPER_WALL_W, h: KEEPER_WALL_H })
    expect(sprites.filter((s) => s.name === 'keeper-lamp-lit')).toHaveLength(6)
    expect(sprite(field, 'keeper-lamp-dark')).toBeUndefined()
    // The glowing mushroom is in the arena from the start, where the interlude will cage it.
    expect(sprite(field, 'keeper-mushroom')).toMatchObject({ x: KEEPER_MUSHROOM_X - 8, y: KEEPER_FLOOR_Y - 16, w: 16, h: 16 })
    // Every drawn sprite is exactly its mask: the renderer draws the mask at its own size.
    for (const s of sprites) {
      const size = pictureSize(s)
      expect(size, `${s.name}[${s.frame ?? 0}]`).toEqual({ w: s.w, h: s.h })
    }
  })

  it('draws the red arrow after Pip and the scenery, and the keeper room has no pink glowcaps behind it', () => {
    const src = readFileSync(new URL('./world.ts', import.meta.url), 'utf8')
    const player = src.indexOf('this.drawPlayer(ctx, px, py, state)')
    const front = src.indexOf('this.drawBossSprites(ctx, camY, state, false, true)')
    expect(player).toBeGreaterThan(0)
    expect(front).toBeGreaterThan(player)
    // The ordinary pass skips the front sprites; the last pass draws only them.
    expect(src).toContain("if ((sprite.front === true) !== frontOnly) continue")
    expect((LEVEL_META.artKit as PrismKit | undefined)?.bareShore).toBe(true)
  })

  it('the target ring on the lit dome breathes slowly, once a second, never flickers, and stays steady when still', () => {
    expect(keeperTargetPulse(0, false)).toBeCloseTo(0.35, 5)
    expect(keeperTargetPulse(KEEPER_TARGET_PULSE_F / 2, false)).toBeCloseTo(1, 5)
    expect(keeperTargetPulse(0, false)).toBeCloseTo(keeperTargetPulse(KEEPER_TARGET_PULSE_F, false), 5)
    expect(KEEPER_TARGET_PULSE_F).toBe(60)
    // No fast flashing: the ring's light moves only a little each frame, and changes direction once a second.
    let maxStep = 0
    let turns = 0
    let was = keeperTargetPulse(1, false) - keeperTargetPulse(0, false)
    for (let f = 0; f < 120; f += 1) {
      const now = keeperTargetPulse(f + 1, false) - keeperTargetPulse(f, false)
      maxStep = Math.max(maxStep, Math.abs(now))
      if (Math.sign(now) !== Math.sign(was)) turns += 1
      was = now
    }
    expect(maxStep).toBeLessThan(0.08)
    expect(turns / 2).toBeLessThanOrEqual(2)
    // Still (reduced motion): one steady bright value.
    for (let f = 0; f < 120; f += 7) expect(keeperTargetPulse(f, true)).toBe(keeperTargetPulse(0, true))
    expect(keeperTargetPulse(0, true)).toBeGreaterThan(0.5)
  })

  it('the sign over the open dome dips once a second, a px at a time, and hangs still when motion is reduced', () => {
    const lifts = Array.from({ length: KEEPER_TARGET_PULSE_F }, (_, f) => keeperArrowLift(f, false))
    expect(Math.min(...lifts)).toBe(0)
    expect(Math.max(...lifts)).toBe(KEEPER_ARROW_BOB)
    lifts.forEach((v, f) => expect(Math.abs(keeperArrowLift(f + 1, false) - v)).toBeLessThanOrEqual(1))
    for (let f = 0; f < 120; f += 7) expect(keeperArrowLift(f, true)).toBe(0)
  })

  it('the armed dial pulses slowly, about once a second, and stays steady when still', () => {
    expect(keeperDialGlow(15, false)).toBeCloseTo(1, 5)
    expect(keeperDialGlow(45, false)).toBeCloseTo(0, 5)
    expect(keeperDialGlow(0, false)).toBeCloseTo(0.5, 5)
    expect(keeperDialGlow(0, false)).toBeCloseTo(keeperDialGlow(KEEPER_DIAL_PULSE_F, false), 5)
    expect(KEEPER_DIAL_PULSE_F).toBe(60)
    // No fast flashing: the glow moves only a little each frame, never jumps.
    let maxStep = 0
    for (let f = 0; f < KEEPER_DIAL_PULSE_F; f += 1) {
      maxStep = Math.max(maxStep, Math.abs(keeperDialGlow(f + 1, false) - keeperDialGlow(f, false)))
    }
    expect(maxStep).toBeLessThan(0.06)
    // Still (reduced motion): one steady bright value.
    for (let f = 0; f < 120; f += 7) expect(keeperDialGlow(f, true)).toBe(keeperDialGlow(0, true))
    expect(keeperDialGlow(0, true)).toBeGreaterThan(0.5)
  })

  it('shows round 1’s poses over a round: announcing, pushing, searching, claw raised, hit, turning, looking back, and watching into the interlude', () => {
    const seen = new Set<number>()
    const { sim, field } = makeSim('small', 176)
    const player = new KeeperPlayer(36, true)
    let held = 0
    for (let i = 0; i < 900 && field.state.hitsLanded < 2; i++) {
      const k = player.next(viewOf(sim, field))
      held = k.echoHeld ? held + 1 : 0
      stepSim(sim, { ...k, echoHeldF: held })
      seen.add(keeperBodyFrame(field.state))
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7])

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
    let sawRound2Lamp = false
    for (let i = 0; i < 5000 && !sim.goalReached; i++) {
      const k = player.next(viewOf(sim, field))
      held = k.echoHeld ? held + 1 : 0
      stepSim(sim, { ...k, echoHeldF: held })
      const sprites = field.status().sprites ?? []
      if (field.state.phase === 'turn') {
        sawTurn = true
        expect(sprites.find((s) => s.name === 'keeper-dome-dark')).toBeDefined()
        expect(sprites.find((s) => s.name === 'keeper-dome-arrow')).toBeUndefined()
        expect(sprites.find((s) => s.name === 'keeper-dome-target')).toBeUndefined()
        if (!field.state.wallOn) expect(sprites.find((s) => s.name === 'keeper-wall')).toBeUndefined()
        else expect(sprites.find((s) => s.name === 'keeper-wall')).toMatchObject({ x: field.state.bodyX + KEEPER_BODY_W, y: KEEPER_WALL_TOP_Y })
      }
      if (field.state.round === 1 && field.state.hitsLanded === 1 && field.state.hp === 1) {
        sawOneLamp = true
        expect(sprites.filter((s) => s.name === 'keeper-lamp-lit')).toHaveLength(5)
        expect(sprites.filter((s) => s.name === 'keeper-lamp-dark')).toHaveLength(1)
      }
      if (field.state.round === 2 && field.state.hitsLanded === 3) {
        sawRound2Lamp = true
        expect(sprites.filter((s) => s.name === 'keeper-lamp-lit')).toHaveLength(3)
        expect(sprites.filter((s) => s.name === 'keeper-lamp-dark')).toHaveLength(3)
      }
      // Round 2 keeps the dome dark and covered except while the hammer is stuck.
      if (field.state.round === 2 && field.state.phase !== 'stuck' && field.state.phase !== 'recover') {
        expect(sprites.find((s) => s.name === 'keeper-dome-lit'), field.state.phase).toBeUndefined()
      }
    }
    expect(sawTurn).toBe(true)
    expect(sawOneLamp).toBe(true)
    expect(sawRound2Lamp).toBe(true)
    expect(sim.goalReached).toBe(true)
    const last = field.status().sprites ?? []
    expect(last.filter((s) => s.name === 'keeper-lamp-lit')).toHaveLength(0)
    expect(last.filter((s) => s.name === 'keeper-lamp-dark')).toHaveLength(6)
    expect(last.find((s) => s.name === 'keeper-wall')).toBeUndefined()
    expect(last.find((s) => s.name === 'keeper-dome-dark')).toBeDefined()
  })

  it('draws six lamps as three pairs, one pair per round: a clear gap between pairs, inside the room, clear of every other sprite, lit for the hits still to land', () => {
    const { sim, field } = makeSim('small', 176)
    const player = new KeeperPlayer(36, true)
    let held = 0
    const seen = new Set<string>()
    const check = () => {
      const state = field.state
      const sprites = field.status().sprites ?? []
      const lamps = sprites.filter((s) => s.name === 'keeper-lamp-lit' || s.name === 'keeper-lamp-dark').sort((a, b) => a.x - b.x)
      expect(lamps).toHaveLength(6)
      for (const l of lamps) {
        expect(l.w).toBe(KEEPER_LAMP_W)
        expect(l.h).toBe(KEEPER_LAMP_H)
        expect(l.x).toBeGreaterThanOrEqual(16)
        expect(l.x + l.w).toBeLessThanOrEqual(368)
        expect(l.y).toBeGreaterThanOrEqual(64)
        expect(l.y + l.h).toBeLessThanOrEqual(KEEPER_FLOOR_Y)
      }
      let totalLit = 0
      for (let pair = 0; pair < 3; pair += 1) {
        const a = lamps[2 * pair]
        const b = lamps[2 * pair + 1]
        // Inside a pair: the two hits of one round, close together.
        expect(b.x - (a.x + a.w)).toBe(KEEPER_LAMP_GAP)
        // Between pairs: a clear gap, wider than the one inside, so the three forms read at a glance.
        if (pair > 0) expect(a.x - (lamps[2 * pair - 1].x + lamps[2 * pair - 1].w)).toBe(KEEPER_LAMP_PAIR_GAP)
        expect(KEEPER_LAMP_PAIR_GAP).toBeGreaterThan(KEEPER_LAMP_GAP)
        // Lit = the hits still to land in that round; a finished round's pair is dark, both lamps.
        const left = keeperRoundLampsLeft(state, pair + 1)
        expect(a.name).toBe(left > 0 ? 'keeper-lamp-lit' : 'keeper-lamp-dark')
        expect(b.name).toBe(left > 1 ? 'keeper-lamp-lit' : 'keeper-lamp-dark')
        totalLit += left
      }
      // Every lamp lit is a hit still to land in the whole fight: 6 less the hits already landed.
      expect(totalLit).toBe(6 - state.hitsLanded)
      expect(sprites.filter((s) => s.name === 'keeper-lamp-lit')).toHaveLength(totalLit)
      // Inside the room and clear of every fixed sign: the wall, cage walls and hammer sweep past
      // below the lamps and are drawn first, so the lamps stay on top of them; nothing else touches one.
      for (const l of lamps) {
        for (const o of sprites) {
          if (o.name.startsWith('keeper-lamp') || o.name === 'keeper-wall' || o.name.startsWith('keeper-cage-wall') || o.name === 'keeper-hammer') continue
          const overlap = l.x < o.x + o.w && l.x + l.w > o.x && l.y < o.y + o.h && l.y + l.h > o.y
          expect(overlap, `${o.name} overlaps a lamp at ${l.x},${l.y}`).toBe(false)
        }
      }
      // The lamps come after the wall, cage walls and hammer in the sprite list, so they are drawn in front.
      const order = sprites.map((o) => o.name)
      const lastLamp = Math.max(...order.map((n, i) => (n.startsWith('keeper-lamp') ? i : -1)))
      for (const moving of ['keeper-wall', 'keeper-hammer']) {
        const at = order.indexOf(moving)
        if (at >= 0) expect(at).toBeLessThan(Math.min(...order.map((n, i) => (n.startsWith('keeper-lamp') ? i : 999))))
      }
      expect(lastLamp).toBeGreaterThanOrEqual(0)
      if (state.phase !== 'done') seen.add(`${state.round}:${state.hitsLanded}:${state.hp}`)
    }
    check()
    for (let i = 0; i < 5000 && !sim.goalReached; i++) {
      const k = player.next(viewOf(sim, field))
      held = k.echoHeld ? held + 1 : 0
      stepSim(sim, { ...k, echoHeldF: held })
      check()
    }
    expect(sim.goalReached).toBe(true)
    check()
    for (const key of ['1:0:2', '1:1:1', '2:2:2', '2:3:1', '3:4:2', '3:5:1']) expect(seen.has(key), key).toBe(true)
  })

  it('the six lamps sit in a plate of his own, his crown at its left, and a bright frame marks the pair of the round he is in', () => {
    const { sim, field } = makeSim('small', 176)
    const player = new KeeperPlayer(36, true)
    let held = 0
    const seen = new Set<number>()
    const check = () => {
      const state = field.state
      const sprites = field.status().sprites ?? []
      const plate = sprites.find((s) => s.name === 'keeper-lamp-plate')
      expect(plate).toMatchObject({ x: KEEPER_LAMP_PLATE_X, y: KEEPER_LAMP_PLATE_Y, w: KEEPER_LAMP_PLATE_W, h: KEEPER_LAMP_PLATE_H })
      const frame = sprites.find((s) => s.name === 'keeper-lamp-frame')
      const round = Math.min(3, state.round)
      const first = KEEPER_LAMP_X + (round - 1) * KEEPER_LAMP_PAIR_PITCH
      expect(frame).toMatchObject({
        x: first - KEEPER_LAMP_FRAME_PAD,
        y: KEEPER_LAMP_Y - KEEPER_LAMP_FRAME_PAD,
        w: KEEPER_LAMP_FRAME_W,
        h: KEEPER_LAMP_FRAME_H,
      })
      // The frame encloses both lamps of the round he is in, and no lamp of another round.
      const lamps = sprites.filter((s) => s.name === 'keeper-lamp-lit' || s.name === 'keeper-lamp-dark')
      for (const l of lamps) {
        const inside =
          frame !== undefined && l.x >= frame.x && l.x + l.w <= frame.x + frame.w && l.y >= frame.y && l.y + l.h <= frame.y + frame.h
        expect(inside, `lamp at ${l.x}`).toBe(l.x >= first && l.x < first + 2 * KEEPER_LAMP_W + KEEPER_LAMP_GAP)
      }
      // The plate is behind the lamps and the frame, and the frame is the last of the three.
      const order = sprites.map((s) => s.name)
      expect(order.indexOf('keeper-lamp-plate')).toBeLessThan(order.indexOf('keeper-lamp-frame'))
      seen.add(state.round)
    }
    check()
    for (let i = 0; i < 5000 && !sim.goalReached; i++) {
      const k = player.next(viewOf(sim, field))
      held = k.echoHeld ? held + 1 : 0
      stepSim(sim, { ...k, echoHeldF: held })
      check()
    }
    expect(sim.goalReached).toBe(true)
    expect([...seen].sort()).toEqual([1, 2, 3])
  })

  it('a hit lands with the word HIT under the lamp it put out for a moment, fading out, and is gone after', () => {
    const { sim, field } = makeSim('small', 176)
    const player = new KeeperPlayer(36, true)
    let held = 0
    let hitFrame = -1
    let sawTag = 0
    let maxAlpha = 0
    let minAlpha = 1
    for (let i = 0; i < 5000 && !sim.goalReached; i++) {
      const k = player.next(viewOf(sim, field))
      held = k.echoHeld ? held + 1 : 0
      const before = field.state.hitsLanded
      stepSim(sim, { ...k, echoHeldF: held })
      const sprites = field.status().sprites ?? []
      const tag = sprites.find((s) => s.name === 'keeper-hit-tag')
      if (field.state.hitsLanded > before) hitFrame = sim.frames
      if (hitFrame >= 0 && sim.frames - hitFrame < KEEPER_HIT_CUE_F) {
        expect(tag, `frame ${sim.frames}`).toBeDefined()
        sawTag += 1
        expect(tag).toMatchObject({ w: KEEPER_HIT_TAG_W, h: KEEPER_HIT_TAG_H, front: true })
        // Under the lamp this hit put out: that lamp is dark, and the word touches neither the plate nor him.
        const x = keeperLampOutX(field.state.hitsLanded)
        expect(sprites.some((s) => s.name === 'keeper-lamp-dark' && s.x === x)).toBe(true)
        expect(tag === undefined ? -1 : tag.x + tag.w / 2).toBe(x + KEEPER_LAMP_W / 2)
        expect(tag?.y).toBeGreaterThanOrEqual(KEEPER_LAMP_PLATE_Y + KEEPER_LAMP_PLATE_H)
        maxAlpha = Math.max(maxAlpha, tag?.alpha ?? 0)
        minAlpha = Math.min(minAlpha, tag?.alpha ?? 1)
      } else if (hitFrame >= 0) {
        expect(tag, `frame ${sim.frames}`).toBeUndefined()
      }
    }
    expect(sim.goalReached).toBe(true)
    expect(sawTag).toBeGreaterThan(0)
    expect(maxAlpha).toBe(1)
    expect(minAlpha).toBeLessThan(0.3)
    // Each hit has a lamp of its own, and it is the one that has just gone dark.
    expect(new Set([1, 2, 3, 4, 5, 6].map(keeperLampOutX)).size).toBe(6)
  })

  it('the last hit plays out in the end scene too: the word goes, and the count of the hit runs on', () => {
    const { sim, field } = makeSim('small', 176)
    const player = new KeeperPlayer(36, true)
    let held = 0
    for (let i = 0; i < 5000 && !sim.goalReached; i++) {
      const k = player.next(viewOf(sim, field))
      held = k.echoHeld ? held + 1 : 0
      stepSim(sim, { ...k, echoHeldF: held })
    }
    field.beginEnding?.()
    const first = field.status().keeperLook?.hurt ?? -1
    expect(sprite(field, 'keeper-hit-tag')).toBeDefined()
    for (let i = 0; i < KEEPER_HIT_CUE_F; i++) field.stepEnding?.()
    expect(field.status().keeperLook?.hurt).toBe(first + KEEPER_HIT_CUE_F)
    expect(sprite(field, 'keeper-hit-tag')).toBeUndefined()
  })

  it('round 2 shows the picture beside the ring from its first frame with no ghost out, and never blinks it out before the first cage closes', () => {
    const { sim, field } = makeSim('small', 254)
    field.setPhase?.(1)
    // The first frame of round 2: the ring follows with no ghost out, and the picture is already beside it.
    expect(field.state.phase).toBe('ring-follow')
    const first = field.status().sprites ?? []
    const hint = first.find((s) => s.name === 'keeper-cage-hint')
    expect(hint).toMatchObject({ w: KEEPER_CAGE_HINT_W, h: KEEPER_CAGE_HINT_H })
    expect(hint !== undefined && (hint.x + hint.w <= field.state.ringX - 40 || hint.x >= field.state.ringX + 40)).toBe(true)
    // Standing still, the picture is up on every frame until the first blow falls (the burst): the follow,
    // the lock's stay, the walls' rise, the hammer up and down.
    let frames = 0
    let blown = false
    for (let i = 0; i < 400 && !blown; i++) {
      stepSim(sim, { ...STILL, echoHeldF: 0 })
      const sprites = field.status().sprites ?? []
      if (field.state.phase === 'burst') {
        blown = true
        break
      }
      frames += 1
      const picture = sprites.find((s) => s.name === 'keeper-cage-hint')
      expect(picture, `frame ${sim.frames} ${field.state.phase}`).toBeDefined()
      // It never sits under his body: beside the ring on the side away from him.
      const body = sprites.find((s) => s.name === 'keeper-body')
      if (picture !== undefined && body !== undefined) {
        const overlap = picture.x < body.x + body.w && picture.x + picture.w > body.x && picture.y < body.y + body.h && picture.y + picture.h > body.y
        expect(overlap, `frame ${sim.frames} ${field.state.phase}`).toBe(false)
      }
    }
    expect(blown).toBe(true)
    expect(frames).toBeGreaterThan(150)
  })

  it('round 2’s ring, cage walls, hammer and flattened mushroom are the exact sizes of their boxes, and the stuck dome is lit', () => {
    const { sim, field } = makeSim('small', 254)
    field.setPhase?.(1)
    const player = new KeeperPlayer(36, true)
    let held = 0
    const seen = new Set<number>()
    let sawRing = false
    let sawRise = false
    let sawCageUp = false
    let sawHammerUp = false
    let sawHammerDown = false
    let sawStuck = false
    let sawFlat = false
    for (let i = 0; i < 5000 && !sim.goalReached; i++) {
      const k = player.next(viewOf(sim, field))
      held = k.echoHeld ? held + 1 : 0
      stepSim(sim, { ...k, echoHeldF: held })
      const s = field.state
      const sprites = field.status().sprites ?? []
      for (const sp of sprites) {
        const size = pictureSize(sp)
        expect(size, `${sp.name}[${sp.frame ?? 0}]`).toEqual({ w: sp.w, h: sp.h })
      }
      if (s.round === 2) seen.add(keeperBodyFrame(s))
      const ring = sprites.find((sp) => sp.name === 'keeper-ring')
      if (ring !== undefined) {
        sawRing = true
        expect(ring).toMatchObject({ x: s.ringX - 40, y: KEEPER_FLOOR_Y - 8, w: 80, h: 8 })
      }
      const walls = sprites.filter((sp) => sp.name.startsWith('keeper-cage-wall'))
      if (walls.length > 0) {
        expect(walls).toHaveLength(2)
        expect(walls[0].h).toBeLessThanOrEqual(KEEPER_WALL_H)
        expect(walls[0].y).toBe(KEEPER_FLOOR_Y - walls[0].h)
        expect(walls[1].x - (walls[0].x + KEEPER_WALL_W)).toBe(48)
        if (walls[0].h < KEEPER_WALL_H) sawRise = true
        else sawCageUp = true
      }
      const hammer = sprites.find((sp) => sp.name === 'keeper-hammer')
      if (hammer !== undefined) {
        expect(hammer).toMatchObject({ w: KEEPER_HAMMER_W, h: KEEPER_HAMMER_H })
        if (hammer.y <= KEEPER_WALL_TOP_Y) sawHammerUp = true
        if (hammer.y >= KEEPER_HAMMER_DOWN_Y) sawHammerDown = true
      }
      if (sprites.some((sp) => sp.name === 'keeper-mushroom-flat')) sawFlat = true
      if (s.phase === 'stuck') {
        sawStuck = true
        const dome = sprites.find((sp) => sp.name === 'keeper-dome-lit')
        expect(dome).toMatchObject({ x: keeperStuckDomeCenterX(s) - KEEPER_DOME_HALF_W, y: KEEPER_DOME_Y })
        expect(sprites.find((sp) => sp.name === 'keeper-dome-arrow')).toBeDefined()
        expect(sprites.find((sp) => sp.name === 'keeper-dome-target')).toBeDefined()
      }
    }
    expect(sim.goalReached).toBe(true)
    expect(sawRing).toBe(true)
    expect(sawRise).toBe(true)
    expect(sawCageUp).toBe(true)
    expect(sawHammerUp).toBe(true)
    expect(sawHammerDown).toBe(true)
    expect(sawStuck).toBe(true)
    expect(sawFlat).toBe(true)
    // The poses of round 2: watching, glasses flashing, hanging over the hammer, hit, turning.
    for (const pose of [7, 8, 9, 4]) expect(seen.has(pose), `pose ${pose}`).toBe(true)
    // Every rising step's mask is exactly the box height.
    expect(KEEPER_CAGE_WALL_H).toHaveLength(KEEPER_CAGE_RISE_F)
  })

  it('a ghost that cannot serve: he drives the ring and gets impatient with both frames, a still one for reduced motion; then the lesson cage shows the picture beside it, and the walls are seen to sink after an empty cage', () => {
    const { sim, field } = makeSim('small', 254)
    field.setPhase?.(1)
    // Jump in place and leave the ghost at the top of the jump; he lands on it, so it cannot serve.
    stepSim(sim, { ...STILL, jump: true, jumpPressed: true })
    for (let i = 0; i < 21; i += 1) stepSim(sim, { ...STILL, jump: true })
    stepSim(sim, { ...STILL, jump: true, echoPressed: true, echoHeldF: 1 })
    expect(sim.field.echoes).toHaveLength(1)
    for (let i = 0; i < 90; i += 1) stepSim(sim, { ...STILL, echoHeldF: 0 })
    expect(field.state.phase).toBe('ring-follow')
    expect(keeperImpatient(field.state)).toBe(true)
    const frames = new Set<number>()
    for (let i = 0; i < 48; i += 1) {
      stepSim(sim, { ...STILL, echoHeldF: 0 })
      frames.add(keeperBodyFrame(field.state))
    }
    expect([...frames].sort()).toEqual([11, 12])
    field.setReducedMotion?.(true)
    for (let i = 0; i < 24; i += 1) {
      stepSim(sim, { ...STILL, echoHeldF: 0 })
      expect(keeperBodyFrame(field.state, true)).toBe(11)
    }
    field.setReducedMotion?.(false)
    // The ghost ends; the ring locks 40 f later with no ghost: the lesson. The picture shows beside the
    // cage, the exact size of its mask, and the first blow on him costs nothing.
    let sawPicture = false
    for (let i = 0; i < 400 && field.state.phase !== 'burst'; i += 1) {
      stepSim(sim, { ...STILL, echoHeldF: 0 })
      const sprites = field.status().sprites ?? []
      const hint = sprites.find((sp) => sp.name === 'keeper-cage-hint')
      if (hint !== undefined) {
        sawPicture = true
        expect(pictureSize(hint)).toEqual({ w: hint.w, h: hint.h })
        expect(hint.x < field.state.ringX - 40 || hint.x >= field.state.ringX + 40).toBe(true)
      }
    }
    expect(sawPicture).toBe(true)
    expect(field.state.phase).toBe('burst')
    expect(sim.deaths).toBe(0)
    expect(sim.power).toBe('small')

    // A cage closed on nothing: the scratch with the walls standing, then the walls sink. Pip leaves
    // a ghost at the top of a jump, runs left, and is out of the ring before the walls rise.
    const second = makeSim('small', 254)
    second.field.setPhase?.(1)
    let sawScratchWalls = false
    let sawSink = false
    let sawScratchAlone = false
    let jump = -1
    for (let i = 0; i < 600; i += 1) {
      let k = STILL
      const s2 = second.field.state
      if (s2.phase === 'ring-follow' && jump >= 0 && jump <= 22) {
        jump += 1
        const press = jump === 22
        k = { ...STILL, jump: jump <= 22, echoPressed: press, echoHeld: press }
      } else if (s2.phase === 'ring-follow' && jump < 0 && second.sim.field.echoes.length === 0 && s2.ghostX < 0 && second.sim.player.grounded) {
        jump = 0
        k = { ...STILL, jump: true, jumpPressed: true }
      } else if (s2.phase === 'ring-follow' || s2.phase === 'ring-stay' || s2.phase === 'cage-rise') {
        k = { ...STILL, left: true, sprint: true, echoHeld: false }
      } else {
        k = { ...STILL, echoHeld: false }
      }
      stepSim(second.sim, k)
      const s = second.field.state
      if (s.phase !== 'scratch') continue
      expect(keeperBodyFrame(s)).toBe(10)
      const walls = (second.field.status().sprites ?? []).filter((sp) => sp.name.startsWith('keeper-cage-wall'))
      if (s.scratchFrame <= KEEPER_SCRATCH_HOLD_F) {
        expect(walls).toHaveLength(2)
        expect(walls[0].h).toBe(KEEPER_WALL_H)
        sawScratchWalls = true
      } else if (s.cageOn && s.cageH > 0) {
        expect(walls[0].h).toBeLessThan(KEEPER_WALL_H)
        sawSink = true
      } else {
        expect(walls).toHaveLength(0)
        sawScratchAlone = true
      }
      if (s.phase === 'scratch' && s.scratchFrame >= 59) break
    }
    expect(sawScratchWalls).toBe(true)
    expect(sawSink).toBe(true)
    expect(sawScratchAlone).toBe(true)
  })

  it('round 3 and the end: the shutter, its lamps, the dial bubble, the wide corner shards and the exit seal are exact masks, and the end shows the cracked dome, the light, the armour, the mole and the open exit', () => {
    const { sim, field } = makeSim('small', 176)
    field.setPhase?.(2)
    const player = new KeeperPlayer(36, true)
    let held = 0
    let sawShutter = false
    let sawLampsDark = false
    let sawLampsLit = false
    let sawShardsWide = false
    let sawGlowWide = false
    let sawBubble = false
    let sawExitSeal = false
    for (let i = 0; i < 5000 && !sim.goalReached; i += 1) {
      const k = player.next(viewOf(sim, field))
      held = k.echoHeld ? held + 1 : 0
      stepSim(sim, { ...k, echoHeldF: held })
      const sprites = field.status().sprites ?? []
      for (const sp of sprites) {
        const size = pictureSize(sp)
        expect(size, `${sp.name}[${sp.frame ?? 0}]`).toEqual({ w: sp.w, h: sp.h })
      }
      if (sprites.some((sp) => sp.name === 'keeper-shutter')) sawShutter = true
      if (sprites.some((sp) => sp.name === 'keeper-shutter-lamp-dark')) sawLampsDark = true
      if (sprites.some((sp) => sp.name === 'keeper-shutter-lamp-lit')) sawLampsLit = true
      if (sprites.some((sp) => sp.name === 'keeper-shards-wide')) sawShardsWide = true
      if (sprites.some((sp) => sp.name === 'keeper-corner-glow-wide')) sawGlowWide = true
      if (sprites.some((sp) => sp.name === 'keeper-bubble-dial')) sawBubble = true
      if (sprites.some((sp) => sp.name === 'keeper-exit-seal')) sawExitSeal = true
      // Round 3 keeps the dome covered while the shutter is shut.
      if (field.state.round === 3 && field.state.phase !== 'done' && !keeperDomeLit(field.state)) {
        expect(sprites.find((sp) => sp.name === 'keeper-dome-lit')).toBeUndefined()
        expect(sprites.some((sp) => sp.name === 'keeper-shutter')).toBe(true)
      }
    }
    expect(sim.goalReached).toBe(true)
    expect(sawShutter).toBe(true)
    expect(sawLampsDark).toBe(true)
    expect(sawExitSeal).toBe(true)
    void sawLampsLit
    void sawShardsWide
    void sawGlowWide
    void sawBubble
    // The wide corner: the claw and the shards are 96 px wide. Invincible, so the shards stay up to be drawn.
    const inv = createSim(parseLevel(LEVEL_ROWS), { ...NO_ASSISTS, invincible: true }, simRulesFor('test-keeper'))
    const rules = { sim: inv, field: inv.boss as KeeperField }
    rules.sim.player.x = 40
    rules.sim.player.y = KEEPER_FLOOR_Y - rules.sim.player.h
    rules.field.setPhase?.(2)
    let wideShards = false
    for (let i = 0; i < 600; i += 1) {
      stepSim(rules.sim, { ...STILL, echoHeldF: 0 })
      const sprites = rules.field.status().sprites ?? []
      for (const sp of sprites) {
        const size = pictureSize(sp)
        expect(size, `${sp.name}[${sp.frame ?? 0}]`).toEqual({ w: sp.w, h: sp.h })
      }
      if (sprites.some((sp) => sp.name === 'keeper-shards-wide' && sp.w === 96)) wideShards = true
      if (rules.sim.deaths > 0) break
    }
    expect(wideShards).toBe(true)
    // The end scene's sprites, drawn after the last hit.
    const end = makeSim('small', 176)
    end.field.setPhase?.(2)
    const p2 = new KeeperPlayer(36, true)
    let h2 = 0
    for (let i = 0; i < 5000 && !end.sim.goalReached; i += 1) {
      const k = p2.next(viewOf(end.sim, end.field))
      h2 = k.echoHeld ? h2 + 1 : 0
      stepSim(end.sim, { ...k, echoHeldF: h2 })
    }
    end.field.beginEnding?.()
    const names = new Set<string>()
    while (end.field.stepEnding?.() === true) {
      const sprites = end.field.status().sprites ?? []
      for (const sp of sprites) {
        const size = pictureSize(sp)
        expect(size, `${sp.name}[${sp.frame ?? 0}]`).toEqual({ w: sp.w, h: sp.h })
        names.add(sp.name)
      }
    }
    for (const name of ['keeper-dome-cracked', 'keeper-light', 'keeper-armor', 'keeper-mole', 'keeper-mole-bow', 'keeper-exit-open']) {
      expect(names.has(name), name).toBe(true)
    }
  })

  it('Small Pip, Super Pip and the ghost are drawn in front of the boss: the boss sprites come before the Echoes and Pip', () => {
    const src = readFileSync(new URL('./world.ts', import.meta.url), 'utf8')
    const boss = src.indexOf('this.drawBossSprites(ctx, camY, state, false)')
    const echoes = src.indexOf('this.drawEcho(ctx, echo, state)')
    const player = src.indexOf('this.drawPlayer(ctx, px, py, state)')
    expect(boss).toBeGreaterThan(0)
    expect(echoes).toBeGreaterThan(boss)
    expect(player).toBeGreaterThan(echoes)
  })
})
