// The look and the sound of 3-3's room, read off what `WorldPainter` hands the canvas and what the sound watcher
// raises. One painter for the whole file: baking the room is the slow part.
import { beforeAll, describe, expect, it } from 'vitest'
import { roomSoundsOf, SoundWatcher } from '../../audio/events.ts'
import { REFLECTION_EVENTS, type SoundEvent } from '../../audio/recipes.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { CHASER_SPEED, MIRROR_SLIME_ANNOUNCE_F, MIRROR_SLIME_LEAP_F, MIRROR_SLIME_REFORM_F, createEnemyField, sendEnemiesHome, stepEnemies, WINDUP_F, type Enemy } from '../../game/enemies.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { LIVE_SLIME, SLIME_H, SLIME_SHAPES, SLIME_W, slimeEyes } from '../../render/art/reflections.ts'
import { paletteFor, PRISM_PAINT } from '../../render/art/palette.ts'
import { VIEW_H } from '../../render/camera.ts'
import { captionBoardBox } from '../../render/closing-draw.ts'
import { Juice } from '../../render/juice.ts'
import { leapBoardBox } from '../../render/leap-board.ts'
import { Changes, drawGuard, laneOf, leapAt, PULSE_F, RUN_F, SLAB_PX, slimePose, SPLASH_F, SWELL_F } from '../../render/reflections-draw.ts'
import { bakeSprites, WARP_BOARD_H, WARP_BOARD_W, WorldPainter, type Sprites, type WorldState } from '../../render/world.ts'
import { captionAt, isCaption, signLineDone } from '../../ui/sign-line.ts'
import type { ArtKit, PrismKit } from '../art-kit.ts'
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { simRulesFor } from '../sim-rules.ts'
import { findTestRoom, TEST_ROOMS } from '../test-rooms.ts'
import { ReflectionsPlayer } from './reflections-player.ts'
import { LEVEL_META, LEVEL_ROWS, REFLECTIONS as C } from './test-reflections.level.ts'

const ID = 'test-reflections'
const MAP = parseLevel(LEVEL_ROWS)
const KIT: PrismKit = LEVEL_META.artKit
const PALETTE = paletteFor(ID)
const VIEW_W = 398

interface Dab { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly ink: string; readonly alpha: number }
interface Blit { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly alpha: number }
interface Seen { readonly dabs: Dab[]; readonly blits: Blit[] }

const names = new Map<unknown, string>()
function recorder(): { ctx: CanvasRenderingContext2D; seen: Seen } {
  const seen: Seen = { dabs: [], blits: [] }
  const gradient = (): unknown => ({ addColorStop: (): void => {} })
  const target: Record<string, unknown> = {
    fillStyle: '', globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      seen.dabs.push({ x, y, w, h, ink: String(target.fillStyle), alpha: Number(target.globalAlpha) })
    },
    drawImage: (img: { width: number; height: number }, ...a: number[]): void => {
      const [x, y, w, h] = a.length > 4 ? a.slice(4) : [a[0], a[1], img.width, img.height]
      seen.blits.push({ name: names.get(img) ?? '', x, y, w, h, alpha: Number(target.globalAlpha) })
    },
    createLinearGradient: gradient, createRadialGradient: gradient,
    createImageData: (w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
  }
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, seen }
}

let sprites: Sprites
let painter: WorldPainter
let canvases = 0
beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => {
      canvases++
      return { width: 0, height: 0, getContext: () => recorder().ctx }
    },
  }
  sprites = bakeSprites(PALETTE)
  for (const [name, baked] of sprites.atlas) for (const img of [...baked.right, ...baked.left]) names.set(img, name)
  painter = new WorldPainter(PALETTE, KIT, sprites)
  look(room(), 12, 0)
}, 30_000)

const room = (): SimState => createSim(MAP, NO_ASSISTS, simRulesFor(ID))
const still = (): Juice => Object.assign(new Juice(), { reducedMotion: true })
function look(sim: SimState, col: number, row: number, over: Partial<WorldState> = {}, p = painter): Seen {
  const { ctx, seen } = recorder()
  p.draw(ctx, VIEW_W, col * TILE - VIEW_W / 2, row * TILE, {
    map: MAP, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: sim.field.echoes, wells: sim.wells,
    enemies: sim.enemies.enemies, mushrooms: sim.powers.mushrooms, switches: sim.switches, timedDoors: sim.timedDoors,
    walls: sim.walls, relicCoins: sim.relicCoins, nimbus: sim.nimbus, props: sim.props, frames: sim.frames,
    usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: sim.power, superCheckpoint: sim.superCheckpoint, invuln: 0,
    checkpointClaimed: false, respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(), ...over,
  })
  return seen
}
const named = (seen: Seen, name: string): Blit[] => seen.blits.filter((b) => b.name === name)
const slimeAt = (sim: SimState, col: number): Enemy => sim.enemies.enemies.find((e) => e.kind === 'mirror-slime' && Math.abs(e.baseX - col * TILE) < 1)!
const guard = (sim: SimState): Enemy => sim.enemies.enemies.find((e) => e.kind === 'chaser-bot')!

describe('the slime', () => {
  const at = (sim: SimState): Seen => look(sim, 20, 6)
  /** The pupils: small squares of outline ink on the slime's sheet. */
  function pupils(sim: SimState, e: Enemy): Dab[] {
    const x = e.x + e.w / 2 - SLIME_W / 2
    const y = e.y + e.h - SLIME_H
    return at(sim).dabs.filter((d) => d.ink === PALETTE.outline && d.w <= 3 && d.w === d.h && d.x >= x && d.x < x + SLIME_W && d.y >= y && d.y < y + SLIME_H)
  }

  it('has a face with two eyes that follow Pip', () => {
    const sim = room()
    const e = slimeAt(sim, C.slime1)
    sim.frames = 20
    const look1 = (x: number, y: number): Dab[] => {
      Object.assign(sim.player, { x, y })
      return pupils(sim, e)
    }
    const left = look1(e.x - 90, e.y)
    const right = look1(e.x + 90, e.y)
    const above = look1(e.x, e.y - 90)
    const below = look1(e.x, e.y + 90)
    for (const p of [left, right, above, below]) expect(p).toHaveLength(2)
    for (let i = 0; i < 2; i++) {
      expect(right[i].x).toBeGreaterThan(left[i].x)
      expect(below[i].y).toBeGreaterThan(above[i].y)
    }
    expect(named(at(sim), 'mirror-slime-rest')).toEqual([])
  })

  it('keeps every pupil inside its eye', () => {
    const sim = room()
    const e = slimeAt(sim, C.slime1)
    for (let a = 0; a < 12; a++) {
      Object.assign(sim.player, { x: e.x + 80 * Math.cos(a), y: e.y + 80 * Math.sin(a) })
      sim.frames = 20 + a * 14
      const [pose, n] = slimePose(e, sim.frames, 1000, false)
      if (SLIME_SHAPES[pose][n].eyes === 'shut') continue
      const eyes = slimeEyes(SLIME_SHAPES[pose][n])
      pupils(sim, e).forEach((p, i) => {
        const ox = e.x + e.w / 2 - SLIME_W / 2
        const oy = e.y + e.h - SLIME_H
        expect(p.x >= ox + eyes[i].x && p.x + p.w <= ox + eyes[i].x + eyes[i].w, `${a}`).toBe(true)
        expect(p.y >= oy + eyes[i].y && p.y + p.h <= oy + eyes[i].y + eyes[i].h, `${a}`).toBe(true)
      })
    }
  })

  it('breathes and blinks at rest by the run\'s frames, and holds still with reduced motion', () => {
    const e = slimeAt(room(), C.slime1)
    const over = (motionless: boolean): Set<string> => new Set(Array.from({ length: 400 }, (_, f) => slimePose(e, f, 1000, motionless).join()))
    expect([...over(false)].sort()).toEqual(['blink,0', 'rest,0', 'rest,1', 'rest,2'])
    expect(over(true).size).toBe(1)
    // The breath is seen: its poses differ in height.
    expect(new Set(SLIME_SHAPES.rest.map((s) => s.h)).size).toBe(3)
    expect(LIVE_SLIME.rest[0]).not.toEqual(LIVE_SLIME.rest[2])
  })

  function aiming(timer: number): { sim: SimState; e: Enemy } {
    const sim = room()
    const e = slimeAt(sim, C.slime1)
    sim.frames = 100
    Object.assign(e, { slimeState: 'announce', slimeTimer: timer, slimeTargetX: 16 * TILE, slimeTargetY: 16 * TILE })
    return { sim, e }
  }

  it('warns: it crouches, its image stands on the very spot it will land on, and beads mark the way there', () => {
    const { sim, e } = aiming(10)
    const seen = at(sim)
    expect(named(seen, 'live-slime-crouch')).toHaveLength(1)
    const image = named(seen, 'live-slime-image')
    expect(image).toHaveLength(1)
    expect(image[0].x + image[0].w / 2).toBe(e.slimeTargetX + e.w / 2)
    expect(image[0].y + image[0].h).toBe(e.slimeTargetY + e.h)
    const start: Enemy = { ...e, slimeFromX: e.x, slimeFromY: e.y }
    for (const t of [5, 17, 29]) {
      const [x, y] = leapAt(start, t)
      expect(seen.dabs.some((d) => d.w === 2 && d.h === 2 && Math.abs(d.x + 1 - x) <= 1 && Math.abs(d.y + 1 - y) <= 1), `${t}`).toBe(true)
    }
    // The nearer the leap, the clearer; at rest there is none.
    expect(named(at(aiming(28).sim), 'live-slime-image')[0].alpha).toBeGreaterThan(image[0].alpha)
    expect(named(at(room()), 'live-slime-image')).toEqual([])
  })

  it('draws the way the leap really takes', () => {
    const sim = room()
    const e = slimeAt(sim, C.slime1)
    Object.assign(e, { slimeState: 'announce', slimeTimer: MIRROR_SLIME_ANNOUNCE_F - 1, slimeTargetX: 16 * TILE, slimeTargetY: 16 * TILE })
    stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
    expect(e.slimeState).toBe('leap')
    for (let t = 1; t < MIRROR_SLIME_LEAP_F; t++) {
      stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
      const [x, y] = leapAt(e, e.slimeTimer)
      expect(Math.abs(x - e.x - e.w / 2) + Math.abs(y - e.y - e.h / 2)).toBeLessThan(1e-6)
    }
  })

  it('goes through the rock as a gleam of its image, and through the air as itself', () => {
    const sim = room()
    const e = slimeAt(sim, C.slime5.col)
    const inRock = (timer: number): Seen => {
      Object.assign(e, { slimeState: 'leap', slimeTimer: timer, slimeFromX: e.baseX, slimeFromY: e.baseY, slimeTargetX: C.plate5.col * TILE, slimeTargetY: C.plate5.row * TILE })
      const [x, y] = leapAt(e, timer)
      Object.assign(e, { x: x - e.w / 2, y: y - e.h / 2 })
      return look(sim, C.plate5.col, 13)
    }
    const rock = inRock(18)
    expect(isSolid(tileAt(MAP, Math.floor((e.x + 8) / TILE), Math.floor((e.y + 8) / TILE)))).toBe(true)
    expect(named(rock, 'live-slime-leap')).toEqual([])
    expect(named(rock, 'live-slime-image').length).toBeGreaterThan(3)
    const air = inRock(35)
    expect(isSolid(tileAt(MAP, Math.floor((e.x + 8) / TILE), Math.floor((e.y + 8) / TILE)))).toBe(false)
    expect(named(air, 'live-slime-leap')).toHaveLength(1)
    expect(named(air, 'live-slime-image')).toHaveLength(1)
  })

  it('lies flat with bubbles rising, and heaves itself up before it is back', () => {
    const e = slimeAt(room(), C.slime1)
    const pose = (left: number): string => slimePose({ ...e, slimeState: 'squashed', slimeTimer: MIRROR_SLIME_REFORM_F - left }, 0, 1000, false).join()
    expect(pose(MIRROR_SLIME_REFORM_F)).toBe('flat,0')
    expect(pose(SWELL_F + 1)).toBe('flat,0')
    expect(new Set([SWELL_F, 38, 30, 5].map(pose))).toEqual(new Set(['swell,0', 'flat,0', 'swell,1']))
    expect(pose(1)).toBe('swell,1')
    const sim = room()
    Object.assign(slimeAt(sim, C.slime1), { slimeState: 'squashed', slimeTimer: 50 })
    const bubbles = (s: SimState, over = {}): number => look(s, 20, 6, over).dabs.filter((d) => d.ink === PALETTE.roseLight && d.w === 2 && d.x > 20.5 * TILE && d.x < 23 * TILE).length
    expect(bubbles(sim)).toBe(2)
    expect(bubbles(sim, { juice: still() })).toBe(0)
  })

  it('shows its image at home before it rises there, when it was flattened somewhere else', () => {
    const sim = room()
    const e = slimeAt(sim, C.slime1)
    Object.assign(e, { x: 16 * TILE, y: 16 * TILE, slimeState: 'squashed', slimeTimer: MIRROR_SLIME_REFORM_F - 20 })
    const image = named(at(sim), 'live-slime-image')
    expect(image).toHaveLength(1)
    expect(image[0].x + image[0].w / 2).toBe(e.baseX + e.w / 2)
    e.slimeTimer = 10
    expect(named(at(sim), 'live-slime-image')).toEqual([])
  })

  it('splashes as it lands, for a moment', () => {
    const own = new WorldPainter(PALETTE, KIT, sprites)
    const sim = room()
    const e = slimeAt(sim, C.slime1)
    const splash = (): number => look(sim, 20, 6, {}, own).dabs.filter((d) => d.ink === PALETTE.rose && d.w === 3 && d.h === 3).length
    // It comes down at home, from the pit.
    Object.assign(e, { slimeState: 'leap', slimeFromX: 16 * TILE, slimeFromY: 16 * TILE })
    sim.frames = 10
    look(sim, 20, 6, {}, own)
    e.slimeState = 'rest'
    sim.frames = 11
    expect(splash()).toBe(6)
    sim.frames = 11 + SPLASH_F
    expect(splash()).toBe(0)
  })

  it('does not splash at home when a death sends it back there out of the air', () => {
    const own = new WorldPainter(PALETTE, KIT, sprites)
    const sim = room()
    const e = slimeAt(sim, C.slime1)
    Object.assign(e, { slimeState: 'leap', slimeTimer: 12, slimeTargetX: 16 * TILE, slimeTargetY: 16 * TILE })
    sim.frames = 10
    look(sim, 20, 6, {}, own)
    sendEnemiesHome(sim.enemies, e.x + 8, e.y + 8)
    expect(e.slimeState).toBe('rest')
    sim.frames = 11
    expect(look(sim, 20, 6, {}, own).dabs.filter((d) => d.ink === PALETTE.rose && d.w === 3 && d.h === 3)).toEqual([])
  })

  it('is the same creature on the leap board', () => {
    const box = leapBoardBox(KIT.leapBoards![0])
    const seen = look(room(), 28, 10)
    const inside = (b: Blit): boolean => b.x >= box.x && b.x + b.w <= box.x + box.w && b.y >= box.y && b.y + b.h <= box.y + box.h
    const onBoard = (name: string): number => named(seen, name).filter(inside).length
    expect(onBoard('live-slime-board')).toBe(4)
    expect(onBoard('live-slime-board-leap')).toBe(2)
    expect(onBoard('mirror-slime-rest') + onBoard('mirror-slime-leap')).toBe(0)
  })
})

describe('the guard', () => {
  function watch(pip: [number, number], ghost: [number, number] | null, frames = 100, motionless = false): Dab[] {
    return drawnGuard(pip, ghost, frames, motionless).filter((d) => d.w * d.h === 24)
  }
  function drawnGuard(pip: [number, number], ghost: [number, number] | null, frames = 100, motionless = false, at = 60 * TILE): Dab[] {
    const sim = room()
    const g = guard(sim)
    Object.assign(g, { x: at, y: 18 * TILE })
    Object.assign(sim.player, { x: pip[0] * TILE, y: pip[1] * TILE })
    const echoes = ghost === null ? [] : [{ x: ghost[0] * TILE, y: ghost[1] * TILE, w: 32, h: 6 }]
    const { ctx, seen } = recorder()
    const state = { map: MAP, player: sim.player, echoes, frames } as unknown as WorldState
    drawGuard(ctx, { x: 0, y: 0, w: 2000, h: 500 }, g, state, () => ({}) as HTMLCanvasElement, motionless, PALETTE)
    return seen.dabs
  }

  it('looks at Pip in red, and at the ghost in the ghost\'s own colour', () => {
    const left = watch([57, 22], null)
    const right = watch([63, 22], null)
    expect(left).toHaveLength(2)
    for (const d of [...left, ...right]) expect([d.ink, d.alpha]).toEqual([PALETTE.refuse, 1])
    expect(right[0].x).toBeGreaterThan(left[0].x)
    // Pip is on the right and further away, the ghost on the left: it follows the ghost.
    const lured = watch([64, 23], [58, 20])
    expect(lured).toHaveLength(2)
    for (const d of lured) expect(d.ink).toBe(PALETTE.glowCyan)
    expect(lured[0].x).toBe(left[0].x)
    const seen = look(room(), 60, 12)
    expect(named(seen, 'guard-roll')).toHaveLength(1)
    expect(named(seen, 'chaser-bot-walk')).toEqual([])
  })
})

describe('the guard with nobody near', () => {
  const AWAY: [number, number] = [40, 15]
  function drawn(frames: number, motionless = false): { iris: Dab[]; beads: Dab[]; glass: Dab[] } {
    const sim = room()
    const g = guard(sim)
    Object.assign(sim.player, { x: AWAY[0] * TILE, y: AWAY[1] * TILE })
    const { ctx, seen } = recorder()
    drawGuard(ctx, { x: 0, y: 0, w: 2000, h: 500 }, g, { map: MAP, player: sim.player, echoes: [], frames } as unknown as WorldState, () => ({}) as HTMLCanvasElement, motionless, PALETTE)
    return { iris: seen.dabs.filter((d) => d.w * d.h === 24), beads: seen.dabs.filter((d) => d.w === 2 && d.h === 2 && d.alpha < 1), glass: seen.dabs.filter((d) => d.w === 8 && d.h === 8) }
  }

  it('is awake: its eye is open on every frame, dim, and wanders both ways along its lane', () => {
    const xs = new Set<number>()
    for (let f = 0; f < 400; f += 5) {
      const { iris, beads, glass } = drawn(f)
      expect(iris, `${f}`).toHaveLength(2)
      // Dimmer than the eye that has seen somebody, whose glass is lit and which draws a line to him.
      for (const d of iris) expect(d.ink === PALETTE.refuse && d.alpha > 0.4 && d.alpha < 0.8, `${d.ink} ${d.alpha}`).toBe(true)
      expect([beads, glass]).toEqual([[], []])
      xs.add(iris[0].x)
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(3)
    expect(new Set([0, 60, 130].map((f) => drawn(f, true).iris[0].x)).size).toBe(1)
  })

  it('looks no further than its lane', () => {
    expect(laneOf(MAP, guard(room()))).toEqual([C.laneFirst * TILE, C.out4 * TILE])
  })
})

describe('the reach of the guard from below', () => {
  /**
   * Hurt by the game's own rule: his head at `head`, coming up under a guard that stands at `at` as the rule looks.
   * It takes its step first, so it starts a step away. Null when no step ends there.
   */
  function hurt(at: number, x: number, head: number, height: number): boolean | null {
    const g = guard(room())
    for (const from of [at, at - CHASER_SPEED, at + CHASER_SPEED]) {
      Object.assign(g, { x: from, y: C.laneRow4 * TILE - 16, vx: 0, vy: 0, windup: WINDUP_F })
      const { hit } = stepEnemies(Object.assign(createEnemyField(), { enemies: [g] }), { x, y: head, w: PLAYER_W, h: height }, -3, MAP, [])
      if (g.x === at) return hit
    }
    return null
  }
  const grip = (at: number): Dab[] => {
    const sim = room()
    const g = Object.assign(guard(sim), { x: at, y: C.laneRow4 * TILE - 16 })
    const { ctx, seen } = recorder()
    drawGuard(ctx, { x: 0, y: 0, w: 2000, h: 500 }, g, { map: MAP, player: sim.player, echoes: [], frames: 1 } as unknown as WorldState, () => ({}) as HTMLCanvasElement, false, PALETTE)
    return seen.dabs.filter((d) => d.y >= C.laneRow4 * TILE)
  }
  const LIP = C.laneRow4 * TILE
  const SHAFT = [C.shaft4 * TILE, C.out4 * TILE - PLAYER_W] as const

  it('is red on the slab exactly as far as he is hurt when his head comes over it', () => {
    let red = 0
    let clear = 0
    for (let at = C.shaft4 * TILE - 24; at <= C.out4 * TILE - 16; at += 2.5) {
      const spans = grip(at).filter((d) => d.ink === PALETTE.refuse)
      const from = Math.min(...spans.map((d) => d.x))
      const to = Math.max(...spans.map((d) => d.x + d.w))
      for (let x = SHAFT[0]; x <= SHAFT[1]; x += 1) {
        for (const height of [SMALL_H, SUPER_H]) {
          const marked = spans.length > 0 && x < to && x + PLAYER_W > from
          const hits = hurt(at, x, LIP - 1, height)
          // The picture is in whole pixels.
          const near = spans.length > 0 && (Math.abs(x - to) < 1 || Math.abs(x + PLAYER_W - from) < 1)
          if (hits === null || near) continue
          expect(marked, `guard ${at} pip ${x}`).toBe(hits)
          if (hits) red++
          else clear++
        }
      }
    }
    expect(red).toBeGreaterThan(200)
    expect(clear).toBeGreaterThan(200)
  })

  it('begins at the lip: under the slab nothing hurts him, and nothing is drawn there', () => {
    const at = C.shaft4 * TILE + 4
    for (const height of [SMALL_H, SUPER_H]) {
      for (const head of [LIP, LIP + 2, LIP + SLAB_PX]) expect(hurt(at, at, head, height), `${head}`).toBe(false)
      expect(hurt(at, at, LIP - 0.5, height)).toBe(true)
    }
    const dabs = grip(at)
    expect(dabs.length).toBeGreaterThan(3)
    for (const d of dabs) expect(d.y + d.h).toBeLessThanOrEqual(LIP + SLAB_PX)
  })

  it('leaves the rock of the lane alone, which keeps him out by itself', () => {
    expect(grip(C.laneFirst * TILE + 4)).toEqual([])
  })
})

describe('the lamplit place for the ghost', () => {
  const [spot] = KIT.ghostSpots!
  const from = Math.round(spot.fromCol * TILE)
  const to = Math.round(spot.toCol * TILE)
  /** He leaves his ghost with his middle at `middle`, `tapF` frames into his hop. Past the guard, unhurt? */
  function past(middle: number, tapF: number): boolean {
    const sim = room()
    Object.assign(sim.player, { x: 53 * TILE, y: C.floor4 * TILE - SMALL_H, grounded: true })
    const pl = new ReflectionsPlayer({ ghost4: (middle - PLAYER_W / 2) / TILE, tapF, hopF: tapF })
    let left = false
    for (let f = 0; f < 700 && sim.deaths === 0 && pl.step !== 'step5'; f++) {
      stepSim(sim, pl.input(sim))
      left ||= sim.field.echoes.some((e) => Math.abs(e.x + e.w / 2 - middle) < 3 && e.y < spot.floorRow * TILE)
    }
    return left && pl.step === 'step5' && sim.deaths === 0
  }
  const TAPS = [2, 4, 7, 10, 13, 16, 20]

  it('is good all over: from end to end the sim takes the ghost and he gets past the guard, however he taps', () => {
    expect(to - from).toBeGreaterThanOrEqual(PLAYER_W + 8)
    for (let middle = from; middle <= to; middle += 2) for (const tapF of TAPS) expect(past(middle, tapF), `${middle} tap ${tapF}`).toBe(true)
  })

  it('and ends where that ends: half a tile further left some taps fail, and the ledge is over on the right', () => {
    expect(TAPS.every((tapF) => past(from - TILE / 2, tapF))).toBe(false)
    expect(isSolid(tileAt(MAP, Math.floor((to - 1) / TILE), spot.floorRow))).toBe(true)
    expect(isSolid(tileAt(MAP, Math.floor(to / TILE), spot.floorRow))).toBe(false)
  })

  it('is drawn on just that floor, with its light over it and a lamp above', () => {
    const seen = look(room(), 58, 12)
    const edge = seen.dabs.filter((d) => d.ink === PRISM_PAINT.amberLit && d.y === spot.floorRow * TILE && d.h === 1)
    expect(edge.map((d) => [d.x, d.x + d.w])).toEqual([[from, to]])
    expect(seen.blits.some((b) => b.x === from && b.w === to - from && b.y + b.h === spot.floorRow * TILE)).toBe(true)
    const lamp = KIT.decor!.find((d) => d.kind === 'chain' && d.lamp === 'amber' && d.col * TILE > from && d.col * TILE < to)
    expect(lamp).toBeDefined()
  })

  it('is the only one: nothing amber stands on the floor of the shaft, where a ghost is refused or keeps the guard over it', () => {
    expect(KIT.ghostSpots).toHaveLength(1)
    const inShaft = KIT.decor!.filter((d) => d.kind === 'crystals' && d.floorRow === C.floor4 && d.col >= C.shaft4 && d.col < C.out4)
    expect(inShaft).toEqual([])
    // Refused: over the right half of the shaft's floor the ghost would be in the rock.
    const sim = room()
    Object.assign(sim.player, { x: (C.shaft4 + 1.5) * TILE - PLAYER_W / 2, y: C.floor4 * TILE - SMALL_H - 8, grounded: false })
    stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: true })
    expect(sim.field.echoes).toEqual([])
  })
})

describe('plates, wires and gates', () => {
  const GATE = { x: C.gate5.col * TILE, y: (C.gate5.row + 1) * TILE - 48 }
  /** The room with step 5's plate free, or Pip on it, and its gate to match. */
  function held(on: boolean, frames = 500): SimState {
    const sim = room()
    sim.frames = frames
    if (on) Object.assign(sim.player, { x: C.plate5.col * TILE + 2, y: C.floor5 * TILE - sim.player.h })
    for (const d of sim.switches.doors) if (d.x === GATE.x) d.open = on
    return sim
  }
  const at = (sim: SimState, p = painter, over: Partial<WorldState> = {}): Seen => look(sim, 90, 13, over, p)
  const doorway = (seen: Seen): Dab[] => seen.dabs.filter((d) => d.x === GATE.x + 3 && d.w === 10 && d.y >= GATE.y + 10 && d.h > 30)
  const window = (seen: Seen): Dab[] => seen.dabs.filter((d) => d.x === GATE.x + 3 && d.w === 10 && d.h === 3)

  it('shut is a closed shutter with a seal, open an empty lit doorway, in the same frame', () => {
    const shut = at(held(false))
    expect(named(shut, 'weight-gate-leaf').filter((b) => b.x >= GATE.x && b.x < GATE.x + 16)).toHaveLength(2)
    expect(named(shut, 'weight-gate-seal')).toHaveLength(1)
    expect(doorway(shut)).toEqual([])
    expect(window(shut)).toEqual([])
    const open = at(held(true))
    expect(named(open, 'weight-gate-leaf')).toEqual([])
    expect(named(open, 'weight-gate-seal')).toEqual([])
    expect(doorway(open)[0].ink).toBe(PALETTE.glowCyan)
    expect(window(open)[0].ink).toBe(PALETTE.echoRim)
    for (const seen of [shut, open]) expect(named(seen, 'weight-gate-frame').some((b) => b.x === GATE.x && b.y === GATE.y)).toBe(true)
  })

  it('has no clock: an open gate looks the same a minute later', () => {
    const own = new WorldPainter(PALETTE, KIT, sprites)
    const plain = (s: Seen): string => JSON.stringify([doorway(s), window(s)])
    expect(plain(at(held(true, 500), own))).toBe(plain(at(held(true, 4100), own)))
  })

  const wireRuns = (seen: Seen): Dab[] => seen.dabs.filter((d) => d.ink === PALETTE.echoRim && (d.w === 2 || d.h === 2) && d.y >= C.floor5 * TILE - 10 && Math.max(d.w, d.h) > 5)

  it('has a wire from the plate to its gate that is lit only while the plate is held', () => {
    const spec = KIT.plateWires![0]
    const [first, last] = [spec.points[0], spec.points.at(-1)!]
    expect(first[0]).toBeGreaterThan(C.plate5.col)
    expect(first[0]).toBeLessThan(C.plate5.col + 1)
    expect(first[1]).toBe(C.floor5)
    expect(last).toEqual([C.gate5.col + 0.5, C.gate5.row + 1])
    expect(wireRuns(at(held(true))).length).toBeGreaterThan(1)
    expect(wireRuns(at(held(false)))).toEqual([])
    // Step 3's has none of its own: its gate stands right under the plate.
    const under = look(room(), 49, 10).dabs.filter((d) => d.ink === PALETTE.echoRim && d.w === 2 && d.x === C.gate3.col * TILE + 7)
    expect(under).toHaveLength(1)
  })

  it('sends a light along the wire when the plate goes down, which lights the gate as it gets there, once', () => {
    const own = new WorldPainter(PALETTE, KIT, sprites)
    at(held(false, 500), own)
    // `Changes` goes by the objects of one run.
    const sim = held(false, 501)
    at(sim, own)
    const down = (frames: number, over: Partial<WorldState> = {}): Seen => {
      sim.frames = frames
      Object.assign(sim.player, { x: C.plate5.col * TILE + 2, y: C.floor5 * TILE - sim.player.h })
      for (const d of sim.switches.doors) if (d.x === GATE.x) d.open = true
      return at(sim, own, over)
    }
    const light = (seen: Seen): Dab[] => seen.dabs.filter((d) => d.ink === PALETTE.glowCyan && d.w === 12 && d.h === 12)
    const rays = (seen: Seen): Dab[] => seen.dabs.filter((d) => d.ink === PALETTE.glowCyan && d.h === 2 && d.x >= GATE.x + 16 && d.y > GATE.y && d.w > 0)
    const leaves = (seen: Seen): number[] => named(seen, 'weight-gate-leaf').filter((b) => b.x >= GATE.x && b.x < GATE.x + 16).map((b) => b.w)
    // While it runs, the leaves part from the first frame on, and the doorway is still dark.
    const running = Array.from({ length: RUN_F }, (_, i) => down(510 + i))
    const xs = running.map((s) => light(s)[0].x)
    const wide = running.map((s) => leaves(s)[0])
    for (let i = 1; i < RUN_F; i++) {
      expect(xs[i]).toBeGreaterThanOrEqual(xs[i - 1])
      expect(wide[i]).toBeLessThanOrEqual(wide[i - 1])
    }
    expect(Math.max(...wide)).toBeLessThan(5)
    for (const s of running) expect([doorway(s), window(s), rays(s)]).toEqual([[], [], []])
    // It is at the gate as the leaves are gone, and with that frame the gate lights up.
    const last = light(running[RUN_F - 1])[0]
    expect(Math.abs(last.x + 6 - (GATE.x + 8))).toBeLessThanOrEqual(1)
    expect(last.y - (GATE.y + 48)).toBeLessThan(40)
    const there = down(510 + RUN_F)
    expect([light(there), leaves(there)]).toEqual([[], []])
    expect(doorway(there).length).toBeGreaterThan(1)
    expect(window(there)).toHaveLength(1)
    expect(rays(down(520 + RUN_F)).length).toBeGreaterThan(2)
    const calm = down(521 + RUN_F, { juice: still() })
    expect([light(calm), rays(calm)]).toEqual([[], []])
    const after = down(510 + RUN_F + PULSE_F)
    expect([light(after), rays(after)]).toEqual([[], []])
    // With reduced motion it is open and lit at once.
    const plain = new WorldPainter(PALETTE, KIT, sprites)
    const other = held(false, 500)
    at(other, plain, { juice: still() })
    Object.assign(other.player, { x: C.plate5.col * TILE + 2, y: C.floor5 * TILE - other.player.h })
    for (const d of other.switches.doors) if (d.x === GATE.x) d.open = true
    other.frames = 501
    const now = at(other, plain, { juice: still() })
    expect([doorway(now).length, light(now), leaves(now)]).toEqual([1, [], []])
    expect(wireRuns(now).length).toBeGreaterThan(1)
  })

  it('lets a plate stand up free, and sink and shine under a weight', () => {
    const slab = (seen: Seen): Dab => seen.dabs.find((d) => d.ink === PALETTE.steelPale && d.x === C.plate5.col * TILE + 1 && d.h === 1)!
    expect(slab(at(held(true))).y).toBeGreaterThan(slab(at(held(false))).y + 2)
  })
})

describe('what was seen to change', () => {
  it('is dated by the run\'s frames, not on first sight, and forgotten by a new run', () => {
    const c = new Changes()
    const thing = {}
    expect(c.since(thing, true, 50)).toBeGreaterThan(1000)
    expect(c.since(thing, false, 60)).toBe(0)
    expect(c.since(thing, false, 60)).toBe(0)
    expect(c.since(thing, false, 65)).toBe(5)
    expect(c.since(thing, true, 3)).toBeGreaterThan(1000)
  })
})

describe('the room', () => {
  it('paints its big pictures with the level: nothing it shows later makes a canvas', () => {
    const own = new WorldPainter(PALETTE, KIT, sprites)
    look(room(), 12, 0, {}, own)
    const loaded = canvases
    const sim = room()
    sim.frames = 7
    for (let col = 12; col < MAP.cols; col += 20) look(sim, col, 0, { enemies: [] }, own)
    Object.assign(sim.player, { x: C.plate5.col * TILE + 2, y: C.floor5 * TILE - sim.player.h })
    look(sim, 80, 13, { enemies: [] }, own)
    const terrain = canvases - loaded
    const again = canvases
    look(sim, 80, 13, { enemies: [] }, own)
    expect(canvases).toBe(again)
    expect(terrain).toBe(0)
  })

  it('stands every decoration on rock or hangs it from rock, and lights only open tiles', () => {
    const solid = (c: number, r: number): boolean => isSolid(tileAt(MAP, Math.floor(c), r))
    for (const d of KIT.decor!) {
      const at = JSON.stringify(d)
      if (d.kind === 'chain') expect(solid(d.col, d.row) && !solid(d.col, d.row + 1), at).toBe(true)
      else if (d.kind === 'crystals') expect(solid(d.col, d.floorRow) && !solid(d.col, d.floorRow - 1), at).toBe(true)
      else if (d.kind === 'sling') expect(isOneWay(tileAt(MAP, Math.floor(d.col), d.row)), at).toBe(true)
    }
    for (const a of KIT.airs!) for (let c = a.fromCol; c <= a.toCol; c++) for (let r = a.fromRow; r <= a.toRow; r++) expect(solid(c, r), `${c},${r}`).toBe(false)
    expect(KIT.decor!.some((d) => d.kind === 'glowcaps')).toBe(false)
  })

  it('lights the two ways up and never the open shaft', () => {
    const up = KIT.airs!.filter((a) => a.light === 'up')
    const over = (c: number): boolean => up.some((a) => c >= a.fromCol && c <= a.toCol)
    expect(over(C.ladder5) && over(C.shaft4)).toBe(true)
    for (let c = C.shaftFirst5; c <= C.shaftLast5; c++) expect(over(c)).toBe(false)
  })

  it('hangs its sign line under the board, clear of it and of the leap board, and takes it down past the pit', () => {
    expect(isCaption(KIT)).toBe(true)
    const row = LEVEL_ROWS.findIndex((r) => r.includes('i'))
    const floor = (row + 1) * TILE
    const board = captionBoardBox(KIT, LEVEL_ROWS[row].indexOf('i') * TILE, floor)
    expect(board.w).toBe(WARP_BOARD_W)
    expect(board.h).toBeGreaterThan(WARP_BOARD_H)
    expect(board.y + board.h).toBe(floor)
    // The painted board lies inside that box.
    const paint = look(room(), 12, 0).dabs.filter((d) => d.w === WARP_BOARD_W)
    expect(paint.length).toBeGreaterThan(0)
    for (const d of paint) expect(d.x === board.x && d.y >= board.y && d.y + d.h <= board.y + board.h).toBe(true)
    const page = { w: 960, h: 540 }
    const line = { w: 350, h: 43 }
    const leap = leapBoardBox(KIT.leapBoards![0])
    const gone = LEVEL_META.hintGoneAtCol
    for (let pip = 3 * TILE; pip < gone * TILE; pip += 8) {
      const cam = { x: Math.max(0, pip - VIEW_W / 2), y: 0 }
      const at = captionAt(board, cam, line, page, VIEW_H)
      const right = cam.x + ((at.x + line.w) * VIEW_H) / page.h
      expect(right, `${pip}`).toBeLessThan(leap.x)
      expect(at.y).toBeGreaterThanOrEqual(((board.y + board.h - cam.y) * page.h) / VIEW_H)
    }
    expect(signLineDone(findTestRoom(ID), (gone - 1) * TILE, [])).toBe(false)
    expect(signLineDone(findTestRoom(ID), gone * TILE, [])).toBe(true)
  })

  it('is asked for by this room and by shipped 3-3, in part by 3-4 and its room, and by nothing else of all levels and test rooms', () => {
    // 3-4 has the same slime, the same lamplit floor for a ghost, and light in its gap; its own test holds the list.
    const shared = (id: string, ask: keyof PrismKit): boolean => (id === 'test-cathedral' || id === '3-4') && (ask === 'liveSlimes' || ask === 'airs' || ask === 'ghostSpots')
    const asks: (keyof PrismKit)[] = ['liveSlimes', 'guards', 'weightGates', 'plateWires', 'airs', 'ghostSpots', 'caption', 'leapBoards']
    const others: readonly (readonly [string, ArtKit | undefined])[] = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((e) => e.id !== ID).map((e) => [e.id, e.artKit])
    expect(others.length).toBeGreaterThan(20)
    // Shipped 3-3 is the room as a level: the same kit, every ask of it.
    const shipped = LEVEL_CATALOGUE.find((level) => level.id === '3-3')?.artKit as PrismKit | undefined
    expect(shipped).toEqual(KIT)
    for (const [id, kit] of others) {
      if (id === '3-3') continue
      for (const ask of asks) if (!shared(id, ask)) expect((kit as PrismKit | undefined)?.[ask], `${id} ${ask}`).toBeUndefined()
    }
    for (const ask of [...asks, 'gemCoins', 'bareShore'] as const) expect(KIT[ask], ask).toBeTruthy()
  })
})

describe('what is heard', () => {
  const heard: { f: number; s: SoundEvent }[] = []
  const plain: SoundEvent[] = []
  const changes: { f: number; s: SoundEvent }[] = []
  beforeAll(() => {
    const sim = room()
    const ears = new SoundWatcher()
    const deaf = new SoundWatcher()
    ears.room = roomSoundsOf(KIT)
    const pl = new ReflectionsPlayer({})
    while (!sim.goalReached && sim.frames < 3600) {
      const input = pl.input(sim)
      const was = sim.enemies.enemies.map((e) => e.slimeState)
      const open = sim.switches.doors.map((d) => d.open)
      for (const w of [ears, deaf]) w.before(sim, input)
      stepSim(sim, input)
      for (const s of ears.after(sim, input)) heard.push({ f: sim.frames, s })
      plain.push(...deaf.after(sim, input))
      const now = new Set<SoundEvent>()
      sim.enemies.enemies.forEach((e, i) => {
        if (e.kind !== 'mirror-slime' || was[i] === undefined || e.slimeState === was[i]) return
        if (e.slimeState === 'announce') now.add('slime-warn')
        if (e.slimeState === 'leap') now.add('slime-leap')
        if (e.slimeState === 'rest' && was[i] === 'leap') now.add('slime-land')
      })
      sim.switches.doors.forEach((d, i) => d.open !== open[i] && sim.frames > 1 && now.add(d.open ? 'gate-open' : 'gate-shut'))
      for (const s of now) changes.push({ f: sim.frames, s })
    }
    expect(sim.goalReached).toBe(true)
  }, 30_000)
  const own = (list: readonly { s: SoundEvent }[], names: readonly SoundEvent[]): SoundEvent[] => list.map((h) => h.s).filter((s) => names.includes(s))

  it('is a slime\'s warning, leap and landing and a gate\'s opening and shutting, each on its frame and only then', () => {
    const NAMES: SoundEvent[] = ['slime-warn', 'slime-leap', 'slime-land', 'gate-open', 'gate-shut']
    const key = (l: readonly { f: number; s: SoundEvent }[]): string[] => l.filter((h) => NAMES.includes(h.s)).map((h) => `${h.f} ${h.s}`).sort()
    expect(key(heard)).toEqual(key(changes))
    for (const s of NAMES) expect(own(heard, [s]).length, s).toBeGreaterThan(0)
  })

  it('has the gate answer the slime that lands on step 5\'s plate at once', () => {
    const last = heard.filter((h) => h.s === 'slime-land').at(-1)!
    const next = (s: SoundEvent): number => heard.find((h) => h.s === s && h.f >= last.f)!.f - last.f
    expect(next('plate-down')).toBeLessThan(5)
    expect(next('gate-open')).toBeLessThan(5)
  })

  it('has a plate up before every gate that shuts, and one down before every gate that opens', () => {
    for (const [plate, gate] of [['plate-up', 'gate-shut'], ['plate-down', 'gate-open']] as const) {
      const gates = heard.filter((h) => h.s === gate)
      expect(gates.length, gate).toBeGreaterThan(0)
      for (const g of gates) expect(heard.some((h) => h.s === plate && h.f <= g.f && g.f - h.f < 20), `${gate} ${g.f}`).toBe(true)
    }
  })

  it('is silent of all this in a room that does not ask, which keeps the shared sounds', () => {
    expect(plain.filter((s) => (REFLECTION_EVENTS as readonly SoundEvent[]).includes(s))).toEqual([])
    expect(plain).toContain('echo-door')
    expect(plain).toContain('echo-switch')
    expect(own(heard, ['echo-door', 'echo-switch'])).toEqual([])
  })

  it('does not land when a death sends it home out of the air', () => {
    const sim = room()
    const ears = new SoundWatcher()
    ears.room = roomSoundsOf(KIT)
    const e = slimeAt(sim, C.slime1)
    Object.assign(e, { x: sim.respawn.x + 40, y: sim.respawn.y, slimeState: 'leap', slimeTimer: 12, slimeFromX: sim.respawn.x + 40, slimeFromY: sim.respawn.y, slimeTargetX: sim.respawn.x + 60, slimeTargetY: sim.respawn.y })
    sim.player.y = MAP.rows * TILE + 40
    const none = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    ears.before(sim, none)
    stepSim(sim, none)
    const out = ears.after(sim, none)
    expect(sim.deaths).toBe(1)
    expect([e.slimeState, e.x]).toEqual(['rest', e.baseX])
    expect(out).toContain('death')
    expect(out).not.toContain('slime-land')
  })

  it('is quiet at rest, from the first frame on', () => {
    const sim = room()
    const ears = new SoundWatcher()
    ears.room = roomSoundsOf(KIT)
    const none = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    const out: SoundEvent[] = []
    for (let f = 0; f < 400; f++) {
      ears.before(sim, none)
      stepSim(sim, none)
      out.push(...ears.after(sim, none))
    }
    // Pip's own feet touch the ground once.
    expect(out.filter((s) => s !== 'land')).toEqual([])
    expect(sim.switches.doors.some((d) => d.open)).toBe(true)
  })
})
