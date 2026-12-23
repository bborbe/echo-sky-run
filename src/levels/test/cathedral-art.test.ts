// The look and the sound of 3-4's room, read off what `WorldPainter` hands the canvas and what the sound watcher
// raises. One painter for the whole file: baking the room is the slow part.
import { beforeAll, describe, expect, it } from 'vitest'
import { roomSoundsOf, SoundWatcher } from '../../audio/events.ts'
import { CATHEDRAL_EVENTS, type SoundEvent } from '../../audio/recipes.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import type { Enemy } from '../../game/enemies.ts'
import { PISTON_CYCLE_F, PISTON_HALF_F, pistonBox, pistonSolid } from '../../game/props.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { SWITCH_TIMED_DOOR_OPEN_F } from '../../game/timed-door.ts'
import { MOVING_WALL_PERIOD_F } from '../../game/walls.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { churchPixel, greatWindowPixel, portalPixel, rosePixel } from '../../render/art/cathedral.ts'
import { paletteFor, PRISM_PAINT, PRISM_TERRAIN } from '../../render/art/palette.ts'
import { VIEW_H } from '../../render/camera.ts'
import { PASSED_F, STRIKE_F, SUNRISE_F, windowSays } from '../../render/cathedral-draw.ts'
import { Juice } from '../../render/juice.ts'
import { PASS_BOARD_H, PASS_BOARD_W, passBoardBox } from '../../render/pass-board.ts'
import { bakeSprites, WorldPainter, type Sprites, type WorldState } from '../../render/world.ts'
import type { ArtKit, PrismKit } from '../art-kit.ts'
import { batHomeF, BATS_LATE_F, BATS_WARN_F, FOLLOW_FROM_PX, FOLLOW_TO_PX, hangsIn, LIFT_WARN_FROM_F, liftSays, shutterFollow, windowClear, windowFreeF } from '../cathedral-cues.ts'
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { simRulesFor } from '../sim-rules.ts'
import { TEST_ROOMS } from '../test-rooms.ts'
import { CathedralPlayer } from './cathedral-player.ts'
import { CATHEDRAL as C, LEVEL_META, LEVEL_ROWS } from './test-cathedral.level.ts'

const ID = 'test-cathedral'
const MAP = parseLevel(LEVEL_ROWS)
const KIT: PrismKit = LEVEL_META.artKit
const ART = KIT.cathedral!
const PALETTE = paletteFor(ID)
const VIEW_W = 398
const NONE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 }

interface Dab { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly ink: string; readonly alpha: number }
interface Blit { readonly name: string; readonly img: object; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly alpha: number }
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
      seen.blits.push({ name: names.get(img) ?? '', img, x, y, w, h, alpha: Number(target.globalAlpha) })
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
const windowBats = (sim: SimState): Enemy[] => sim.enemies.enemies.filter((e) => hangsIn(ART.batWindow, e))

describe('step 1, the lifts', () => {
  const lift = (sim: SimState) => sim.props.props[0]
  const at = (t: number, over: Partial<WorldState> = {}): { sim: SimState; seen: Seen } => {
    const sim = room()
    sim.frames = PISTON_CYCLE_F * 4 + t
    return { sim, seen: look(sim, 12, 20, over) }
  }
  const pane = (seen: Seen): Dab[] => seen.dabs.filter((d) => d.ink === PRISM_TERRAIN.slabLit && d.alpha < 0.3 && d.w === 30)

  it('is a deck exactly on the head Pip stands on, and no box', () => {
    for (const t of [1, 20, 59, 60, 90, 119]) {
      const { sim, seen } = at(t)
      const box = pistonBox(lift(sim), sim.frames)
      const deck = seen.dabs.find((d) => d.ink === PRISM_TERRAIN.lip && d.h === 1 && d.w === 36 && Math.abs(d.x - (box.x - 2)) < 1)
      expect(deck?.y, `${t}`).toBe(Math.round(box.y))
      expect(['piston-head', 'piston-shoe', 'piston-legs'].flatMap((n) => named(seen, n))).toEqual([])
    }
  })

  it('has nothing wide between deck and foot while Pip can walk through it, and a pane while it holds', () => {
    for (let t = 1; t < PISTON_CYCLE_F; t += 7) {
      const { sim, seen } = at(t)
      const box = pistonBox(lift(sim), sim.frames)
      const wide = seen.dabs.filter((d) => d.x >= box.x - 2 && d.x + d.w <= box.x + 34 && d.w > 8 && d.y > box.y + 8 && d.y + d.h < lift(sim).y + 26)
      const holds = pistonSolid(lift(sim), sim.frames)
      if (!holds) expect(wide, `${t}`).toEqual([])
      expect(pane(seen).some((d) => d.x === box.x + 1), `${t}`).toBe(holds)
    }
  })

  /** Pip on the first lift's foot at `x` as its cycle begins, off to the nearer side from frame `go` on. The frame that costs him, or 0. */
  function under(x: number, h: number, go: number): number {
    const sim = room()
    sim.frames = PISTON_CYCLE_F * 4
    Object.assign(sim.player, { x, y: (C.piston1.row + 1) * TILE - h, h, grounded: true })
    sim.power = h > SMALL_H ? 'super' : 'small'
    const left = x + PLAYER_W / 2 < lift(sim).x + lift(sim).w / 2
    for (let t = 0; t < PISTON_CYCLE_F; t++) {
      stepSim(sim, { ...NONE, left: t >= go && left, right: t >= go && !left })
      if (sim.deaths > 0 || (h > SMALL_H && sim.power === 'small')) return t + 1
    }
    return 0
  }
  const FEET = Array.from({ length: 21 }, (_, i) => C.piston1.col * TILE - 10 + 2 * i)

  it.each([
    ['Small', SMALL_H, 80],
    ['Super', SUPER_H, 65],
  ])('gives a %s Pip under it 0.6 s to see the alarm, wherever he stands, and is red whenever it kills', (_, h, last) => {
    for (const x of FEET) {
      expect(under(x, h, LIFT_WARN_FROM_F + 36), `${x}`).toBe(0)
      expect(liftSays(under(x, h, Infinity)), `${x}`).toBe('falls')
    }
    // The last frame that still saves him in the middle, and the alarm no more than a few frames before it has to be.
    const middle = C.piston1.col * TILE + 10
    expect([under(middle, h, last), under(middle, h, last + 1) > 0]).toEqual([0, true])
    if (h > SMALL_H) expect(last - 36 - LIFT_WARN_FROM_F).toBeLessThan(6)
  })

  const lamp = (t: number, over = {}): string => {
    const { sim, seen } = at(t, over)
    return seen.dabs.find((d) => d.w === 4 && d.h === 3 && d.x === lift(sim).x + 2 && d.y === lift(sim).y + 32 - 7)!.ink
  }
  /** The stripes on the foot and on the press, by colour. */
  const stripes = (seen: Seen, y: number, ink: string): number => seen.dabs.filter((d) => d.ink === ink && d.w === 4 && d.h === 3 && d.y === y && d.x >= C.piston1.col * TILE && d.x < C.piston1.col * TILE + 32).length

  it('is dark while it rises, blinks amber before it turns, and is red all the way down', () => {
    const foot = (C.piston1.row + 1) * TILE - 4
    for (const t of [0, 1, 12, LIFT_WARN_FROM_F - 1]) {
      expect(lamp(t), `${t}`).toBe(PALETTE.steelDeep)
      expect(stripes(at(t).seen, foot, PRISM_PAINT.amberDeep), `${t}`).toBe(4)
    }
    const warns = Array.from({ length: PISTON_HALF_F - LIFT_WARN_FROM_F }, (_, i) => LIFT_WARN_FROM_F + i)
    expect(lamp(LIFT_WARN_FROM_F)).toBe(PALETTE.amber)
    expect(new Set(warns.map((t) => lamp(t)))).toEqual(new Set([PALETTE.amber, PALETTE.steelDeep]))
    expect(new Set(warns.map((t) => lamp(t, { juice: still() })))).toEqual(new Set([PALETTE.amber]))
    for (let t = PISTON_HALF_F; t < PISTON_CYCLE_F; t += 1) expect(lamp(t), `${t}`).toBe(PALETTE.refuse)
    expect(stripes(at(80).seen, foot, PALETTE.refuse)).toBe(4)
  })

  it('has a press whose teeth end where it crushes, all the way down, and is folded up while it rises', () => {
    // The tips of the teeth: a pixel wide, eight of them side by side.
    const tips = (seen: Seen, x: number): number[] => {
      const by = new Map<number, number>()
      for (const d of seen.dabs) if (d.w === 1 && d.h === 2 && d.x > x && d.x < x + 32) by.set(d.y + d.h, (by.get(d.y + d.h) ?? 0) + 1)
      return [...by].filter(([, n]) => n === 8).map(([y]) => y)
    }
    for (let t = 1; t < PISTON_CYCLE_F; t++) {
      const { sim, seen } = at(t)
      const box = pistonBox(lift(sim), sim.frames)
      const crush = Math.round(box.y) + box.h
      const [edge] = tips(seen, box.x)
      if (t >= PISTON_HALF_F) expect(edge, `${t}`).toBe(crush)
      else expect(edge, `${t}`).toBeLessThanOrEqual(crush)
      if (t < LIFT_WARN_FROM_F) expect(edge - box.y, `${t}`).toBeLessThan(14)
      // The space under it is red for as long as it comes down.
      const space = seen.dabs.filter((d) => d.ink === PALETTE.refuse && d.w === 30 && d.alpha < 0.5 && d.x === box.x + 1)
      expect(space.map((d) => d.y), `${t}`).toEqual(t >= PISTON_HALF_F ? [crush] : [])
    }
  })
})

describe('step 2, the wall and the slime', () => {
  it('has the slime of 3-3, with its face', () => {
    const seen = look(room(), 26, 14)
    expect(seen.blits.some((b) => b.name.startsWith('live-slime-') && Math.abs(b.x + b.w / 2 - (C.slime * TILE + 8)) < 3)).toBe(true)
    expect(named(seen, 'mirror-slime-rest')).toEqual([])
  })

  it('lights the floor where a ghost works, from the first place that gives him time to the gap', () => {
    const strip = look(room(), 26, 14).dabs.filter((d) => d.ink === PRISM_PAINT.amber && d.h === 4 && d.w > 40)
    expect(strip).toHaveLength(1)
    // 44 px into the lane and more leaves time to warp: /cathedral-room.test.ts/ plays it.
    expect(strip[0].x).toBe(C.sweepFirst * TILE + 44)
    expect(strip[0].x + strip[0].w).toBe(C.slime * TILE)
  })

  it('marks the ghost when the wall has gone over it, once', () => {
    const own = new WorldPainter(PALETTE, KIT, sprites)
    const sim = room()
    const echo = { x: 410, y: 370, w: 32, h: 6, life: 200 }
    ;(sim.field.echoes as unknown[]).push(echo)
    const marks = (frame: number, wallX: number, over = {}): Dab[] => {
      sim.frames = frame
      sim.walls[0].x = wallX
      return look(sim, 26, 14, over, own).dabs.filter((d) => d.ink === PALETTE.echoRim && d.w === 2 && d.h === 20)
    }
    expect(marks(90, 352)).toEqual([])
    // Just come over it: nothing yet.
    expect(marks(100, 432)).toEqual([])
    expect(marks(120, 400)).toEqual([])
    const [left, right] = marks(130, 390)
    expect(left.x).toBeLessThan(echo.x)
    expect(right.x).toBeGreaterThan(echo.x + echo.w)
    expect(marks(130 + PASSED_F, 370)).toEqual([])
    // Back over it, and off it on the wrong side: a warp would bring him out before the wall. Nothing.
    expect(marks(200, 400)).toEqual([])
    expect(marks(230, 441)).toEqual([])
    expect(marks(231, 443)).toEqual([])
    expect(marks(240, 448)).toEqual([])
  })

  it('has its board on the rock over the lane, clear of every open tile, in one view with the pocket', () => {
    expect(ART.passBoards).toHaveLength(1)
    const box = passBoardBox(ART.passBoards[0])
    expect([box.w, box.h]).toEqual([PASS_BOARD_W, PASS_BOARD_H])
    for (let x = box.x; x < box.x + box.w; x += 4) for (let y = box.y; y < box.y + box.h; y += 4) expect(isSolid(tileAt(MAP, Math.floor(x / TILE), Math.floor(y / TILE))), `${x},${y}`).toBe(true)
    expect(C.floor2 * TILE - box.y).toBeLessThan(VIEW_H * 0.65)
    const inside = (b: Blit): boolean => b.x >= box.x && b.x + b.w <= box.x + box.w && b.y >= box.y && b.y + b.h <= box.y + box.h
    const seen = look(room(), 26, 14)
    expect(named(seen, 'live-slime-board').filter(inside)).toHaveLength(2)
    expect(named(seen, 'live-slime-board-leap').filter(inside)).toHaveLength(1)
    expect(named(seen, 'echo-platform').filter(inside)).toHaveLength(2)
    // Pip four times and the outline he leaves: walking, on the mark, back, and gone.
    expect(seen.blits.filter((b) => b.name.startsWith('pip-small') && inside(b))).toHaveLength(4)
  })
})

/** Step 3 from a ghost at column 38.5 on, one sim a call. */
function lured(): SimState {
  const sim = room()
  Object.assign(sim.player, { x: 38.5 * TILE, y: C.floor2 * TILE - SMALL_H, grounded: true })
  for (let f = 0; f <= 14; f++) stepSim(sim, { ...NONE, jump: true, jumpPressed: f === 0, echoPressed: f === 14, echoHeldF: f === 14 ? 1 : 0 })
  expect(sim.field.echoes).toHaveLength(1)
  return sim
}

describe('step 3, the bats\' window', () => {
  it('knows to the frame when they are home, from the first frame of their dive', () => {
    const sim = lured()
    const said: { f: number; home: number }[] = []
    let home = -1
    for (let f = 0; f < 300 && home < 0; f++) {
      stepSim(sim, NONE)
      const free = windowFreeF(ART.batWindow, sim.enemies.enemies)
      if (free > 0) said.push({ f, home: f + free })
      else if (said.length > 0) home = f
    }
    expect(said.length).toBeGreaterThan(90)
    for (const s of said) expect(Math.abs(s.home - home), `${s.f}`).toBeLessThan(3)
  })

  it('counts both as one danger: free only when neither hangs there, and by the first that comes home', () => {
    const [a, b] = windowBats(room())
    expect(windowBats(room())).toHaveLength(2)
    const away = (e: Enemy, d: number): Enemy => ({ ...e, batState: 'return', x: e.baseX - d })
    expect(windowFreeF(ART.batWindow, [away(a, 100), b])).toBe(0)
    expect(windowFreeF(ART.batWindow, [away(a, 100), away(b, 60)])).toBe(batHomeF(away(b, 60)))
    // The bat of step 4 has its own place, and a dead one never comes back.
    expect(room().enemies.enemies.filter((e) => e.kind === 'glow-bat')).toHaveLength(3)
    expect(windowFreeF(ART.batWindow, [{ ...a, dead: true }])).toBe(Infinity)
  })

  // What the colour promises: up to `late` he still gets through from right under them.
  it('turns late only when it is: a jump just before that gets through, one well after does not', () => {
    const jumpAt = (free: number): boolean => {
      const sim = lured()
      let go = -1
      for (let f = 0; f < 400 && sim.deaths === 0 && sim.player.x < (C.roomLast + 2) * TILE; f++) {
        const left = windowFreeF(ART.batWindow, sim.enemies.enemies)
        if (go < 0 && windowBats(sim).every((e) => e.batState !== 'hover' && e.batState !== 'announce') && left <= free) go = f
        const p = sim.player
        const under = (C.roomLast - 1) * TILE
        const rest = p.x + (p.vx * Math.abs(p.vx)) / 0.2
        const up = p.y + p.h <= C.ledge * TILE
        stepSim(sim, go < 0 ? { ...NONE, right: p.grounded && rest < under - 2 } : { ...NONE, jump: f - go < 40, jumpPressed: f === go, right: up || p.x < under })
      }
      return sim.deaths === 0 && sim.player.x >= (C.roomLast + 2) * TILE
    }
    expect(jumpAt(BATS_WARN_F)).toBe(true)
    expect(jumpAt(BATS_LATE_F + 1)).toBe(true)
    expect(jumpAt(BATS_LATE_F - 15)).toBe(false)
    // Two thirds of a second between the first warning and too late.
    expect(BATS_WARN_F - BATS_LATE_F).toBeGreaterThanOrEqual(40)
  })

  /** The window as it is `free` frames before they are home. */
  function away(free: number, over: Partial<WorldState> = {}, frames = 301): Seen {
    const sim = room()
    sim.frames = frames
    for (const e of windowBats(sim)) {
      e.batState = 'return'
      e.x = e.baseX - free * 2 * 0.8
      e.y = e.baseY + free * 2 * 0.6
    }
    return look(sim, 40, 14, over)
  }
  const cell = (d: { x: number; y: number }): boolean => d.x > C.roomLast * TILE - 8 && d.x < (C.roomLast + 1) * TILE + 8 && d.y > (C.ledge - 3) * TILE - 4 && d.y < C.ledge * TILE + 2
  const lights = (seen: Seen, ink: string): number => seen.dabs.filter((d) => d.ink === ink && d.w === 2 && d.h === 2 && cell(d)).length
  const eyes = (seen: Seen): Dab[] => seen.dabs.filter((d) => (d.ink === PALETTE.refuse || d.ink === PALETTE.white) && d.w === 3 && d.h === 3 && cell(d))
  const shadows = (seen: Seen): Blit[] => named(seen, 'glow-bat-hover').filter((b) => b.x > C.roomLast * TILE - 10 && b.x < (C.roomLast + 1) * TILE)

  it('says four things in four looks', () => {
    expect([0, BATS_WARN_F + 1, BATS_WARN_F, BATS_LATE_F].map((f) => windowSays(f, true))).toEqual(['held', 'free', 'warn', 'late'])
    expect(windowSays(BATS_WARN_F + 20, false)).toBe('held')
    const looks = { held: look(room(), 40, 14), free: away(90), warn: away(50), late: away(15, {}, 307) }
    const ground = (seen: Seen): string => seen.dabs.find((d) => d.w === TILE + 6 && d.h === 2 * TILE && d.x === C.roomLast * TILE - 3)!.ink
    // Marks that run through it say that he still gets through, and only then.
    const marks = (seen: Seen, ink: string): number => seen.dabs.filter((d) => d.ink === ink && d.w === 2 && d.h === 2 && d.x >= C.roomLast * TILE && d.x < (C.roomLast + 1) * TILE - 1 && d.y > (C.ledge - 2) * TILE && d.y < C.ledge * TILE).length
    expect(lights(looks.free, PALETTE.echoRim)).toBeGreaterThan(10)
    expect(marks(looks.free, PALETTE.glowCyan)).toBeGreaterThan(10)
    expect(marks(looks.warn, PALETTE.amber)).toBeGreaterThan(10)
    for (const seen of [looks.held, looks.late]) for (const ink of [PALETTE.glowCyan, PALETTE.amber]) expect(marks(seen, ink)).toBe(0)
    expect([looks.free, looks.warn].map(ground)).toEqual([PRISM_TERRAIN.crack, PRISM_TERRAIN.crack])
    expect(ground(looks.late)).toBe(PRISM_PAINT.roseDeep)
    expect(lights(looks.late, PRISM_PAINT.rose)).toBeGreaterThan(20)
    expect([looks.held, looks.free, looks.warn, looks.late].map((s) => eyes(s).length)).toEqual([0, 0, 0, 4])
    expect(shadows(looks.warn)).not.toEqual([])
    // At rest: nothing of the alarm's rose, a third of its lights, and a roost no other look has.
    const perches = (seen: Seen): number => seen.dabs.filter((d) => d.ink === PRISM_PAINT.chain && d.w === TILE + 6 && d.h === 1).length
    expect(ground(looks.held)).toBe(PRISM_PAINT.violetDeep)
    expect(lights(looks.held, PRISM_PAINT.rose) + lights(looks.held, PRISM_PAINT.roseLit)).toBe(0)
    expect(lights(looks.held, PRISM_PAINT.violet)).toBeLessThan(lights(looks.late, PRISM_PAINT.rose) / 2)
    expect([looks.held, looks.free, looks.warn, looks.late].map(perches)).toEqual([3, 0, 0, 0])
  })

  it('keeps its signs with reduced motion: shadows, eyes, marks and the way home', () => {
    const calm = { juice: still() }
    const beads = (seen: Seen): number => seen.dabs.filter((d) => d.ink === PRISM_PAINT.roseLit && d.w === 2 && d.x > 36 * TILE && d.x < C.roomLast * TILE).length
    for (const free of [50, 15]) {
      const seen = away(free, calm)
      expect(shadows(seen), `${free}`).toHaveLength(4)
      expect(eyes(seen), `${free}`).toHaveLength(free > BATS_LATE_F ? 0 : 4)
      expect(beads(seen), `${free}`).toBe(beads(away(free, {}, 304)))
      expect(beads(seen), `${free}`).toBeGreaterThan(free > 30 ? 8 : 1)
    }
    expect(lights(away(90, calm), PALETTE.glowCyan)).toBeGreaterThan(10)
  })

  it('runs out like a glass of light, and their shadows fill as they come', () => {
    const lit = [98, 88, 78].map((f) => lights(away(f), PALETTE.echoRim))
    expect(lit[0]).toBeGreaterThan(lit[1])
    expect(lit[1]).toBeGreaterThan(lit[2])
    const tall = [60, 40, 10].map((f) => shadows(away(f)).map((b) => b.h).sort((a, b) => a - b)[0])
    expect(tall[1]).toBeGreaterThan(tall[0])
    expect(tall[2]).toBeGreaterThan(tall[1])
  })

  it('has the eyes open exactly where the bats will hang, both of them', () => {
    const ys = new Set(eyes(away(15)).map((d) => Math.floor(d.y / TILE)))
    expect([...ys].sort()).toEqual([C.ledge - 2, C.ledge - 1])
    for (const d of eyes(away(15))) expect(Math.floor(d.x / TILE)).toBe(C.roomLast)
  })

  it('shows the way they come by while they are on it, and not before', () => {
    const beads = (free: number): number => away(free).dabs.filter((d) => d.ink === PRISM_PAINT.roseLit && d.w === 2 && d.x > 36 * TILE && d.x < C.roomLast * TILE).length
    expect(beads(50)).toBeGreaterThan(8)
    expect(beads(80)).toBe(0)
  })

  it('blinks only when it is late, and never with reduced motion', () => {
    const over = (free: number, more = {}): number => new Set(Array.from({ length: 8 }, (_, f) => lights(away(free, more, 304 + f), PRISM_PAINT.rose))).size
    expect(over(15)).toBe(2)
    expect(over(15, { juice: still() })).toBe(1)
    expect(over(50)).toBe(1)
  })
})

/**
 * Step 3 as it is played: the ghost with its middle at `middle`, `tap` frames into the hop, then to a place right under
 * the window and there up at frame `go`. When the window turned free and late, and what became of him.
 */
function step3(middle: number, tap: number, under: number, go: number): { through: boolean; hurt: boolean; lured: boolean; free: number; late: number } {
  const sim = room()
  Object.assign(sim.player, { x: middle - PLAYER_W / 2, y: C.floor2 * TILE - SMALL_H, grounded: true })
  sim.nextCheckpointIndex = sim.checkpoints.length - 1
  sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex]
  for (let f = 0; f <= tap; f++) stepSim(sim, { ...NONE, jump: true, jumpPressed: f === 0, echoPressed: f === tap, echoHeldF: f === tap ? 1 : 0 })
  const lured = sim.field.echoes.length === 1
  const end = (C.roomLast + 2) * TILE
  const p = sim.player
  let free = -1
  let late = -1
  for (let f = 0; f < Math.min(go, 160) + 95 && sim.deaths === 0 && p.x < end; f++) {
    const says = windowSays(windowFreeF(ART.batWindow, sim.enemies.enemies), windowClear(ART.batWindow, sim.enemies.enemies))
    if (says === 'free' && free < 0) free = f
    if (says === 'late' && late < 0) late = f
    if (go === Infinity && late >= 0) break
    const rest = p.x + (p.vx * Math.abs(p.vx)) / 0.1875
    const up = p.y + p.h <= C.ledge * TILE
    stepSim(sim, { ...NONE, left: f < go && rest > under + 2, right: f < go ? rest < under - 2 : up || p.x < under, jump: f >= go && f < go + 40, jumpPressed: f === go })
  }
  return { through: sim.deaths === 0 && p.x >= end, hurt: sim.deaths > 0, lured, free, late }
}
/** Where he can stand right under the window and reach the ledge with one jump: from the first such place to the wall. */
const STANDS = [668, 680, 692]
const TAPS = [4, 7, 10, 13, 16, 20, 24, 28]

describe('step 3, the lamplit place for the ghost', () => {
  const spot = KIT.ghostSpots![1]
  const from = Math.round(spot.fromCol * TILE)
  const to = Math.round(spot.toCol * TILE)
  /** Both bats come, he is safe where he waits, and every jump from the first `free` to the last before `late` gets through. */
  const good = (middle: number, tap: number, under: number, every = 9): boolean => {
    const { free, late, hurt } = step3(middle, tap, under, Infinity)
    if (hurt || free < 0 || late < free) return false
    for (let go = free; go < late; go += every) if (!step3(middle, tap, under, go).through) return false
    return step3(middle, tap, under, late - 1).through
  }

  it('is good all over: from end to end the bats come, the wait is safe for one who goes there at once, and the way is free when the window says so', () => {
    expect(to - from).toBeGreaterThanOrEqual(PLAYER_W)
    for (let middle = from; middle <= to; middle += 5) for (const tap of TAPS) for (const under of STANDS) {
      expect(good(middle, tap, under, under === STANDS[0] ? 9 : 20), `${middle} tap ${tap} under ${under}`).toBe(true)
    }
  })

  it('and ends where that ends: half a tile further left some taps wake no pair, half a tile further right the bats cross his place', () => {
    const all = (middle: number): boolean => TAPS.every((tap) => STANDS.every((under) => good(middle, tap, under, 50)))
    expect(all(from - TILE / 2)).toBe(false)
    expect(all(to + TILE / 2)).toBe(false)
  })

  it('has "free" begin and "too late" begin where the simulation has it, to a few frames, at every place of the ghost', () => {
    for (let middle = from - 4; middle <= to; middle += 4) {
      const { free, late } = step3(middle, 13, STANDS[0], Infinity)
      // Six frames before it is free he is hit, and four after it is too late.
      expect(step3(middle, 13, STANDS[0], free - 6).through, `${middle} before free`).toBe(false)
      expect(step3(middle, 13, STANDS[0], free).through, `${middle} free`).toBe(true)
      expect(step3(middle, 13, STANDS[0], late - 1).through, `${middle} before late`).toBe(true)
      expect(step3(middle, 13, STANDS[0], late + 4).through, `${middle} late`).toBe(false)
    }
  })

  it('is drawn on just that floor, with an amber lamp over its middle', () => {
    const seen = look(room(), 40, 14)
    const edge = seen.dabs.filter((d) => d.ink === PRISM_PAINT.amberLit && d.y === spot.floorRow * TILE && d.h === 1 && d.x > C.roomFirst * TILE)
    expect(edge.map((d) => [d.x, d.x + d.w])).toEqual([[from, to]])
    expect(seen.blits.some((b) => b.x === from && b.w === to - from && b.y + b.h === spot.floorRow * TILE)).toBe(true)
    const lamps = KIT.decor!.filter((d) => d.kind === 'chain' && d.col > C.roomFirst && d.col < C.roomLast && d.lamp === 'amber')
    expect(lamps.map((d) => Math.round(d.col * TILE))).toEqual([(from + to) / 2])
  })
})

const DOOR_X = C.door * TILE
const HALL = C.hallFloor * TILE

describe('step 4, the doorway', () => {
  function hall(left: number, pipX = 70 * TILE, frames = 900): SimState {
    const sim = room()
    sim.frames = frames
    sim.timedDoors[0].openUntil = left > 0 ? frames + left : -1
    Object.assign(sim.player, { x: pipX, y: HALL - sim.player.h })
    return sim
  }
  const at = (sim: SimState, over: Partial<WorldState> = {}, p = painter): Seen => look(sim, 74, 16, over, p)
  /** The unnamed pictures, by the box they fill: what the room has painted for itself. */
  const big = (seen: Seen, x: number, bottom: number): Blit[] => seen.blits.filter((b) => b.name === '' && b.x === x && b.y + b.h === bottom)
  const nave = (seen: Seen): Blit[] => big(seen, (C.door + 1) * TILE, HALL)
  const beam = (seen: Seen): Blit[] => big(seen, DOOR_X - 5 * TILE, HALL).filter((b) => b.w === 5 * TILE)
  const portal = (seen: Seen): Blit => seen.blits.find((b) => b.name === '' && b.x < DOOR_X && b.x + b.w > DOOR_X + TILE && b.y + b.h === HALL)!
  const leaves = (seen: Seen): number => named(seen, 'clock-door-leaf').reduce((n, b) => n + b.w, 0)

  it('has a portal round the shutters that is dark while they are shut and lit while they are open', () => {
    const shut = portal(at(hall(0)))
    const open = portal(at(hall(150)))
    expect([open.x, open.y, open.h]).toEqual([shut.x, shut.y, shut.h])
    expect(shut.h).toBeGreaterThan(100)
    expect(open.img).not.toBe(shut.img)
  })

  it('lets the sun out over the ghost and down the hole to where Pip lands, only while it is open', () => {
    expect(beam(at(hall(0)))).toEqual([])
    const [light] = beam(at(hall(150)))
    expect(light.x).toBeLessThanOrEqual(C.hallLast * TILE - 3 * TILE)
    const below = (left: number): Blit[] => look(hall(left, C.hole * TILE), C.hole, 26).blits.filter((b) => b.name === '' && b.y === HALL && b.y + b.h === C.lowerFloor * TILE)
    const wide = (seen: Blit[]): Blit[] => seen.filter((b) => b.w > TILE)
    expect(wide(below(0))).toEqual([])
    expect(wide(below(150))).toHaveLength(1)
    // It weakens with the clock.
    expect(wide(below(20))[0].alpha).toBeLessThan(wide(below(170))[0].alpha)
  })

  it('has the shutters come together behind him, and open again if he turns back', () => {
    const out = (px: number): number => leaves(at(hall(170, DOOR_X + TILE + px)))
    expect(out(-10)).toBe(0)
    expect(out(FOLLOW_FROM_PX)).toBe(0)
    expect(out(40)).toBeGreaterThan(0)
    expect(out(40)).toBeLessThan(10)
    expect(out(70)).toBe(10)
    // Whatever he can touch is as the simulation has it.
    for (let px = -200; px <= FOLLOW_FROM_PX; px += 5) expect(shutterFollow(px)).toBe(0)
  })

  it('brings the sun up in the nave when he is through, from the frame he passes', () => {
    const own = new WorldPainter(PALETTE, KIT, sprites)
    const sim = hall(100, DOOR_X - 20)
    const sky = (): number[] => nave(at(sim, {}, own)).map((b) => b.alpha)
    expect(sky()).toEqual([1, 0.3])
    sim.frames = 901
    sim.player.x = DOOR_X + TILE + 1
    sky()
    const steps = [905, 915, 901 + SUNRISE_F].map((f) => {
      sim.frames = f
      return sky()
    })
    // The dark nave, the sunlit one over it, and the shafts of light.
    for (const s of steps) expect(s).toHaveLength(3)
    expect(steps[0][1]).toBeLessThan(steps[1][1])
    expect(steps[1][1]).toBeLessThan(1)
    expect(steps[2]).toEqual([1, 1, 1])
    // It stays up when the door's clock has run out.
    sim.frames = 1400
    expect(sky()).toEqual([1, 1, 1])
    expect(portal(at(sim, {}, own)).img).toBe(portal(at(hall(150), {}, own)).img)
    // A pause holds it, and a new run begins in the dark.
    const again = hall(0, 70 * TILE, 5)
    expect(nave(at(again, {}, own)).map((b) => b.alpha)).toEqual([1])
  })

  it('has the bat\'s blow run out through the floor, where he sees it from below', () => {
    const blow = (timer: number, over = {}): Dab[] => {
      const sim = hall(150, C.hole * TILE)
      const bat = sim.enemies.enemies.find((e) => e.baseX === C.bat * TILE && e.kind === 'glow-bat')!
      Object.assign(bat, { batState: 'recover', batTimer: timer, x: 72 * TILE, y: HALL - 16 })
      return look(sim, C.hole, 26, over).dabs.filter((d) => d.w === 3 && d.h === 3 && (d.ink === PALETTE.white || d.ink === PRISM_PAINT.roseLit))
    }
    expect(Math.max(...blow(12).map((d) => d.y))).toBeGreaterThan(HALL + 2 * TILE)
    expect(blow(STRIKE_F)).toEqual([])
    expect(blow(5, { juice: still() })).toEqual([])
  })
})

describe('the church', () => {
  it('is on the first screen, and stands taller and brighter in every part', () => {
    const [first, ...rest] = ART.church
    expect(first.col * TILE).toBeLessThan(VIEW_W / 2)
    let was = first
    for (const c of rest) {
      expect(c.col).toBeGreaterThan(was.col)
      expect(c.height).toBeGreaterThan(was.height * 1.3)
      expect(c.light).toBeGreaterThan(was.light)
      was = c
    }
    // The nave's own window is the last of them, and its rose is the largest.
    expect(27).toBeGreaterThan(was.height * 0.15)
  })

  it('has the same rose everywhere, darker asleep than awake', () => {
    const lum = (hex: string): number => [1, 3, 5].reduce((n, i, k) => n + parseInt(hex.slice(i, i + 2), 16) * [0.299, 0.587, 0.114][k], 0)
    for (const at of [(x: number, y: number) => rosePixel(x, y, 27), (x: number, y: number) => greatWindowPixel(x, 80 + y), (x: number, y: number) => portalPixel(x, 66 + y)]) {
      let asleep = 0
      let awake = 0
      for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) {
        const dot = at(x, y)
        if (dot === null) continue
        asleep += lum(PRISM_PAINT[dot.asleep])
        awake += lum(PRISM_PAINT[dot.awake])
      }
      expect(awake).toBeGreaterThan(asleep * 2)
    }
    // No pane and no lead of it looks the same in the dark and in the sun.
    for (let y = -23; y <= 23; y++) for (let x = -23; x <= 23; x++) if (Math.hypot(x, y) < 24) expect(rosePixel(x, y, 27)!.awake, `${x},${y}`).not.toBe(rosePixel(x, y, 27)!.asleep)
    // One tower is whole, the other broken off.
    const top = (side: number): number => Math.max(...Array.from({ length: 100 }, (_, up) => (churchPixel(side * 27, up, 100) === null ? 0 : up)))
    expect(top(-1)).toBeGreaterThan(top(1) + 20)
  })
})

describe('the room', () => {
  it('paints its big pictures with the level: nothing it shows later makes a canvas', () => {
    const own = new WorldPainter(PALETTE, KIT, sprites)
    look(room(), 12, 0, {}, own)
    const loaded = canvases
    const sim = room()
    sim.frames = 900
    for (let col = 12; col < MAP.cols; col += 14) for (const row of [8, 20, 26]) look(sim, col, row, { enemies: [], walls: [] }, own)
    sim.timedDoors[0].openUntil = 1000
    Object.assign(sim.player, { x: DOOR_X + 60, y: HALL - 16 })
    for (sim.frames = 901; sim.frames < 960; sim.frames += 9) look(sim, 76, 16, { enemies: [], walls: [] }, own)
    expect(canvases).toBe(loaded)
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
    expect(KIT.bareShore).toBe(true)
  })

  it('keeps off every level and room but this one and shipped 3-4, which is the room as a level', () => {
    const others: readonly (readonly [string, ArtKit | undefined])[] = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((e) => e.id !== ID && e.id !== '3-4').map((e) => [e.id, e.artKit])
    expect(others.length).toBeGreaterThan(20)
    for (const [id, kit] of others) expect((kit as PrismKit | undefined)?.cathedral, id).toBeUndefined()
    // Shipped 3-4 wears the room's own kit, rows, palette and sounds: the same lifts, pass board, bats' window and last door.
    const shipped = LEVEL_CATALOGUE.find((level) => level.id === '3-4')
    expect(shipped?.artKit).toBe(KIT)
    expect(shipped?.rows).toBe(LEVEL_ROWS)
    expect(paletteFor('3-4')).toEqual(PALETTE)
    expect(roomSoundsOf(shipped?.artKit)).toBe(roomSoundsOf(KIT))
    // Without it the room has the shared lift and no picture of its own.
    const plain = new WorldPainter(PALETTE, { ...KIT, cathedral: undefined }, sprites)
    const seen = look(room(), 12, 20, {}, plain)
    expect(named(seen, 'piston-head').length).toBeGreaterThan(0)
  })
})

describe('what is heard', () => {
  const heard: { f: number; s: SoundEvent }[] = []
  const plain: SoundEvent[] = []
  const marks: Record<string, number> = {}
  beforeAll(() => {
    const sim = room()
    const ears = new SoundWatcher()
    const deaf = new SoundWatcher()
    ears.room = roomSoundsOf(KIT)
    deaf.room = roomSoundsOf({ ...KIT, cathedral: undefined })
    const pl = new CathedralPlayer({})
    const mark = (name: string, is: boolean): void => {
      if (is) marks[name] ??= sim.frames
    }
    while (!sim.goalReached && sim.frames < 3600) {
      const input = pl.input(sim)
      for (const w of [ears, deaf]) w.before(sim, input)
      const before = sim.player.x
      stepSim(sim, input)
      for (const s of ears.after(sim, input)) heard.push({ f: sim.frames, s })
      plain.push(...deaf.after(sim, input))
      const bats = windowBats(sim)
      mark('leave', bats.some((e) => e.batState === 'dive'))
      mark('home', marks.leave !== undefined && bats.some((e) => e.batState === 'hover'))
      mark('open', sim.timedDoors[0].openUntil > 0)
      mark('through', before < DOOR_X + TILE && sim.player.x >= DOOR_X + TILE)
    }
    expect(sim.goalReached).toBe(true)
  }, 30_000)
  const when = (s: SoundEvent): number[] => heard.filter((h) => h.s === s).map((h) => h.f)

  it('has the bats leave, call before they are back, and come home, as one voice', () => {
    // The two of the window, and later the one of the doorway.
    expect(when('bats-leave')).toHaveLength(2)
    expect(when('bats-leave')[0]).toBe(marks.leave)
    expect(when('bats-home')).toEqual([marks.home])
    expect(when('bats-wake')).toHaveLength(1)
    expect(Math.abs(marks.home - when('bats-wake')[0] - BATS_WARN_F)).toBeLessThan(4)
  })

  it('has the wall let go of the ghost once, before the warp', () => {
    expect(when('slab-pass')).toHaveLength(1)
    expect(when('slab-pass')[0]).toBeLessThan(when('warp')[0])
    expect(when('warp')[0] - when('slab-pass')[0]).toBeLessThan(90)
  })

  it('has the door open on its own note, the sun rise as he comes through, and the shutters meet behind him once', () => {
    expect(when('sun-door')).toEqual([marks.open])
    expect(when('sun-rise')).toEqual([marks.through])
    expect(when('door-shut')).toHaveLength(1)
    expect(when('door-shut')[0]).toBeGreaterThan(marks.through)
    expect(when('door-shut')[0]).toBeLessThanOrEqual(marks.open + SWITCH_TIMED_DOOR_OPEN_F)
    expect(when('echo-door')).toEqual([])
    // Through with time to spare: they meet where the picture has them meet, and the clock's own end is not heard again.
    const sim = room()
    const ears = new SoundWatcher()
    ears.room = roomSoundsOf(KIT)
    sim.timedDoors[0].openUntil = 170
    Object.assign(sim.player, { x: DOOR_X, y: HALL - SMALL_H, grounded: true })
    const shut: number[] = []
    let ran = false
    for (let f = 0; f < 240; f++) {
      const input = { ...NONE, right: sim.player.x < DOOR_X + TILE + 56 }
      ears.before(sim, input)
      stepSim(sim, input)
      ran ||= sim.frames === 170 && !sim.goalReached
      if (ears.after(sim, input).includes('door-shut')) shut.push(sim.player.x - DOOR_X - TILE)
    }
    expect(ran).toBe(true)
    expect(shut).toHaveLength(1)
    expect(shutterFollow(shut[0])).toBe(1)
    expect(shut[0]).toBeLessThan(FOLLOW_TO_PX + 4)
  })

  it('says nothing of the wall when it leaves the ghost on the side where a warp does not help', () => {
    const heardAt = (moves: readonly number[]): boolean[] => {
      const sim = room()
      const ears = new SoundWatcher()
      ears.room = roomSoundsOf(KIT)
      Object.assign(sim.player, { x: C.pocket * TILE + 2, y: C.floor2 * TILE - SMALL_H, grounded: true })
      const wall = sim.walls[0]
      ;(sim.field.echoes as unknown[]).push({ x: 0, y: 370, w: 32, h: 6, life: 200 })
      const echo = sim.field.echoes[0] as { x: number }
      return moves.map((frames) => {
        // The wall goes by the clock: put the ghost half under it, just before it goes off to that side.
        sim.frames = frames
        for (let f = 0; f < 2; f++) stepSim(sim, NONE)
        const right = wall.x > wall.prevX
        echo.x = right ? wall.x - 32 + 2 : wall.x + wall.w - 2
        const out: SoundEvent[] = []
        for (let f = 0; f < 12; f++) {
          ears.before(sim, NONE)
          stepSim(sim, NONE)
          out.push(...ears.after(sim, NONE))
        }
        return out.includes('slab-pass')
      })
    }
    // Off to the left, off to the right.
    expect(heardAt([MOVING_WALL_PERIOD_F * 4 + 60, MOVING_WALL_PERIOD_F * 4 + MOVING_WALL_PERIOD_F / 2 + 60])).toEqual([true, false])
  })

  it('says none of it on the step he dies, whatever his death changes', () => {
    const sim = lured()
    const ears = new SoundWatcher()
    ears.room = roomSoundsOf(KIT)
    for (let f = 0; f < 110; f++) stepSim(sim, NONE)
    expect(windowFreeF(ART.batWindow, sim.enemies.enemies)).toBeGreaterThan(0)
    // The deadly step sends the bats home and lets the wall go of the ghost.
    ears.before(sim, NONE)
    sim.frames += 1
    sim.deaths += 1
    for (const e of windowBats(sim)) Object.assign(e, { batState: 'hover', x: e.baseX, y: e.baseY })
    const said = [...ears.after(sim, NONE)]
    expect(said).toContain('death')
    expect(said.filter((s) => (CATHEDRAL_EVENTS as readonly SoundEvent[]).includes(s))).toEqual([])
    // The same step without a death says that they are home.
    const other = lured()
    for (let f = 0; f < 110; f++) stepSim(other, NONE)
    ears.before(other, NONE)
    other.frames += 1
    for (const e of windowBats(other)) Object.assign(e, { batState: 'hover', x: e.baseX, y: e.baseY })
    expect([...ears.after(other, NONE)]).toContain('bats-home')
  })

  it('has the shutters meet behind him again when he has gone back and opened the door once more', () => {
    const sim = room()
    const ears = new SoundWatcher()
    ears.room = roomSoundsOf(KIT)
    const shut: number[] = []
    const rise: number[] = []
    for (let round = 0; round < 2; round++) {
      Object.assign(sim.player, { x: C.hole * TILE + 2, y: C.switchRow * TILE, vx: 0, vy: 0, grounded: false })
      for (let f = 0; f < 130; f++) {
        if (f === 2) Object.assign(sim.player, { x: DOOR_X - 20, y: HALL - SMALL_H, vy: 0, grounded: true })
        const input = { ...NONE, right: f >= 2 && sim.player.x < DOOR_X + TILE + 40 }
        ears.before(sim, input)
        stepSim(sim, input)
        const said = ears.after(sim, input)
        if (said.includes('door-shut')) shut.push(round)
        if (said.includes('sun-rise')) rise.push(round)
      }
      expect(sim.goalReached).toBe(false)
      expect(sim.player.x).toBeGreaterThan(DOOR_X + TILE + FOLLOW_TO_PX)
    }
    expect(shut).toEqual([0, 1])
    // The sun comes up once.
    expect(rise).toEqual([0])
  })

  it('is silent of all this in a room that does not ask, which keeps its door as it was', () => {
    expect(plain.filter((s) => (CATHEDRAL_EVENTS as readonly SoundEvent[]).includes(s))).toEqual([])
    expect(plain).toContain('echo-door')
  })

  it('says nothing at rest but what the shared lifts say, and is quiet of the wall for whoever is past it', () => {
    const rest = (x: number, row: number): SoundEvent[] => {
      const sim = room()
      const ears = new SoundWatcher()
      ears.room = roomSoundsOf(KIT)
      Object.assign(sim.player, { x, y: row * TILE - SMALL_H, grounded: true })
      const out: SoundEvent[] = []
      for (let f = 0; f < 700; f++) {
        ears.before(sim, NONE)
        stepSim(sim, NONE)
        out.push(...ears.after(sim, NONE))
      }
      return out.filter((s) => s !== 'land' && s !== 'checkpoint')
    }
    expect(new Set(rest(C.spawn * TILE, C.floor1))).toEqual(new Set(['piston', 'piston-warn']))
    expect(rest(36 * TILE, C.floor2)).toEqual([])
    expect(rest(72 * TILE, C.hallFloor)).toEqual([])
    expect(rest(C.pocket * TILE + 2, C.floor2)).toContain('slab-turn')
  })
})
