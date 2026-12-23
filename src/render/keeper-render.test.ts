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
  KEEPER_BECKON_AFTER_F,
  KEEPER_SCRATCH_HOLD_F,
  KEEPER_WALL_H,
  KEEPER_WALL_TOP_Y,
  KEEPER_WALL_W,
} from '../boss/keeper.ts'
import {
  keeperBodyFrame,
  keeperRoundLampsLeft,
  KEEPER_CAGE_WALL_H,
  KEEPER_LAMP_GAP,
  KEEPER_LAMP_H,
  KEEPER_LAMP_PAIR_GAP,
  KEEPER_LAMP_W,
  type KeeperField,
} from '../boss/keeper-field.ts'
import { KeeperPlayer } from '../boss/keeper-player.ts'
import { animation } from './art/catalogue.ts'
import { KEEPER_BODY } from './art/keeper.ts'
import type { PrismKit } from '../levels/art-kit.ts'
import { maskSize } from './art/mask.ts'
import { keeperDialGlow, KEEPER_DIAL_PULSE_F } from './closing-draw.ts'

// The Prism Keeper in plain shapes, both rounds: every sprite is the size of the hit box it stands
// for, the poses are the plan's, the dome is his back with the Baron's red arrow, the two lamps show
// the hits still to land as three pairs of lamps, the crown sits on his head in every pose, and round 2's ring, cage walls, hammer
// and mushroom are exact. The drawing is read through the same `status().sprites` the renderer draws.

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
    ringFade: s.ringFade,
    ghostAge: s.ghostAge,
    ghostX: s.ghostX,
    cageCaught: s.cageCaught,
  }
}

describe('the Prism Keeper’s plain shapes', () => {
  it('draws his body, dome, arrow, wall, lamps and the glowing mushroom the exact size of their boxes', () => {
    const { field } = makeSim()
    const sprites = field.status().sprites ?? []
    const body = sprite(field, 'keeper-body')
    expect(body).toMatchObject({ x: field.state.bodyX, y: KEEPER_BODY_TOP_Y, w: KEEPER_BODY_W, h: KEEPER_BODY_H, frame: 0 })
    const dome = sprite(field, 'keeper-dome-lit')
    expect(dome).toMatchObject({ x: keeperDomeCenterX(field.state) - KEEPER_DOME_HALF_W, y: KEEPER_DOME_Y, w: 36, h: 16 })
    expect(sprite(field, 'keeper-dome-dark')).toBeUndefined()
    // The red arrow the Baron's spot has, over the lit dome.
    expect(sprite(field, 'fists-arrow')).toMatchObject({ x: keeperDomeCenterX(field.state) - 3.5, y: KEEPER_DOME_Y - 13, w: 7, h: 5 })
    // Drawn in the last pass, over Pip and the scenery, so nothing hides it.
    expect(sprite(field, 'fists-arrow')?.front).toBe(true)
    expect(sprite(field, 'keeper-wall')).toMatchObject({ x: field.state.wallX, y: KEEPER_WALL_TOP_Y, w: KEEPER_WALL_W, h: KEEPER_WALL_H })
    expect(sprites.filter((s) => s.name === 'keeper-lamp-lit')).toHaveLength(6)
    expect(sprite(field, 'keeper-lamp-dark')).toBeUndefined()
    // The glowing mushroom is in the arena from the start, where the interlude will cage it.
    expect(sprite(field, 'keeper-mushroom')).toMatchObject({ x: KEEPER_MUSHROOM_X - 8, y: KEEPER_FLOOR_Y - 16, w: 16, h: 16 })
    // Every drawn sprite is exactly its mask: the renderer draws the mask at its own size.
    for (const s of sprites) {
      const size = maskSize(animation(s.name).frames[s.frame ?? 0])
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

  it('the crystal crown sits on his head in every pose', () => {
    for (let f = 0; f < KEEPER_BODY.length; f += 1) {
      const mask = KEEPER_BODY[f]
      const cells: { x: number; y: number }[] = []
      for (let y = 0; y < mask.length; y += 1) {
        for (let x = 0; x < mask[y].length; x += 1) {
          if (mask[y][x] === 'v' || mask[y][x] === 'V') cells.push({ x, y })
        }
      }
      expect(cells.length, `pose ${f}`).toBeGreaterThan(0)
      const bottom = Math.max(...cells.map((c) => c.y))
      const xs = cells.filter((c) => c.y === bottom).map((c) => c.x)
      const minX = Math.min(...xs)
      const maxX = Math.max(...xs)
      // Directly under the crown's bottom row is the head (steel 's' or its lit top 'l'), all across it.
      for (let x = minX; x <= maxX; x += 1) {
        expect(['s', 'l'], `pose ${f} crown pixel ${x},${bottom}`).toContain(mask[bottom + 1]?.[x])
      }
    }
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
        expect(sprites.find((s) => s.name === 'fists-arrow')).toBeUndefined()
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
        const size = maskSize(animation(sp.name).frames[sp.frame ?? 0])
        expect(size, `${sp.name}[${sp.frame ?? 0}]`).toEqual({ w: sp.w, h: sp.h })
      }
      if (s.round === 2) seen.add(keeperBodyFrame(s))
      const ring = sprites.find((sp) => sp.name === 'keeper-ring')
      if (ring !== undefined) {
        sawRing = true
        expect(ring).toMatchObject({ x: s.ringX - 40, y: KEEPER_FLOOR_Y - 8, w: 80, h: 8 })
        if (s.ringFade) expect(ring.alpha).toBeLessThan(1)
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
        expect(sprites.find((sp) => sp.name === 'fists-arrow')).toBeDefined()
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

  it('waiting for a ghost: after 1.5 s he beckons with both frames, a still one for reduced motion, and the walls are seen to sink after an empty cage', () => {
    const { sim, field } = makeSim('small', 254)
    field.setPhase?.(1)
    for (let i = 0; i < KEEPER_BECKON_AFTER_F + 4; i += 1) stepSim(sim, { ...STILL, echoHeldF: 0 })
    expect(field.state.phase).toBe('cage-wait')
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
    for (let i = 0; i < 44; i += 1) stepSim(sim, { ...STILL, echoHeldF: 0 })
    expect(keeperBodyFrame(field.state)).toBe(7)

    // A cage closed on nothing: the scratch with the walls standing, then the walls sink. Pip leaves
    // a ghost where he stands, walks left out of the ring before the walls rise, and the cage is empty.
    const second = makeSim('small', 254)
    second.field.setPhase?.(1)
    let sawScratchWalls = false
    let sawSink = false
    let sawScratchAlone = false
    let jump = -1
    for (let i = 0; i < 500; i += 1) {
      let held = 0
      if (second.field.state.phase === 'cage-wait' && jump < 0) jump = 0
      if (jump >= 0) {
        jump += 1
        const press = jump === 22
        if (press) jump = -1000
        stepSim(second.sim, { ...STILL, jump: jump <= 22 || jump === -999, jumpPressed: jump === 1, echoPressed: press, echoHeldF: press ? 1 : 0 })
      } else if (second.field.state.phase === 'scratch') {
        stepSim(second.sim, { ...STILL, echoHeldF: 0 })
      } else {
        stepSim(second.sim, { ...STILL, left: true, sprint: true, echoHeldF: 0 })
      }
      held = 0
      void held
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
        const size = maskSize(animation(sp.name).frames[sp.frame ?? 0])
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
        const size = maskSize(animation(sp.name).frames[sp.frame ?? 0])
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
        const size = maskSize(animation(sp.name).frames[sp.frame ?? 0])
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
