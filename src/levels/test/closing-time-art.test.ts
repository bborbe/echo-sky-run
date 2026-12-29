// The look and the sound of 3-2's room, read off what `WorldPainter` hands the canvas and what the sound
// watcher raises. One painter for the whole file: baking the room is the slow part.
import { beforeAll, describe, expect, it } from 'vitest'
import { CLOCK_LAST, CLOCK_TICKS, roomSoundsOf, SoundWatcher } from '../../audio/events.ts'
import { CLOCK_EVENTS, type SoundEvent } from '../../audio/recipes.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { glowBatCrashed } from '../../game/enemies.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { SWITCH_TIMED_DOOR_OPEN_F, timedDoorOpen } from '../../game/timed-door.ts'
import { MOVING_WALL_PERIOD_F, movingWallX } from '../../game/walls.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { GREAT_PETALS, greatClockPixel, slabInk } from '../../render/art/closing.ts'
import { paletteFor, PRISM_PAINT, PRISM_TERRAIN } from '../../render/art/palette.ts'
import { prismColours, prismGrid, prismLights } from '../../render/art/prism.ts'
import { DOOR_BOARD_W, DOOR_LAST_F, doorBoardBox, PANE_LIT_F, SLAB_TURN_F, tunnelTop } from '../../render/closing-draw.ts'
import { VIEW_H } from '../../render/camera.ts'
import { fade } from '../../render/prism-scene.ts'
import { Juice } from '../../render/juice.ts'
import { WarpFx } from '../../render/warp-fx.ts'
import { bakeSprites, WorldPainter, type Sprites, type WorldState } from '../../render/world.ts'
import { captionAt, signLineDone, signLineStyle } from '../../ui/sign-line.ts'
import type { ArtKit, PrismKit } from '../art-kit.ts'
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { simRulesFor } from '../sim-rules.ts'
import { findTestRoom, TEST_ROOMS } from '../test-rooms.ts'
import { ClosingTimePlayer } from './closing-time-player.ts'
import { CLOSING as C, FLOOR_ROW, LEVEL_META, LEVEL_ROWS } from './test-closing-time.level.ts'

const ID = 'test-closing-time'
const MAP = parseLevel(LEVEL_ROWS)
const KIT: PrismKit = LEVEL_META.artKit
const PALETTE = paletteFor(ID)
const FLOOR = FLOOR_ROW * TILE
const VIEW_W = 398

interface Dab { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly ink: string; readonly alpha: number }
interface Blit { readonly img: { width: number; height: number }; readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly alpha: number }
interface Seen { readonly dabs: Dab[]; readonly blits: Blit[] }

const names = new Map<unknown, string>()
/** The colours of every gradient made, one list for each. */
const gradients: string[][] = []
function recorder(): { ctx: CanvasRenderingContext2D; seen: Seen } {
  const seen: Seen = { dabs: [], blits: [] }
  const gradient = (): { addColorStop: (at: number, colour: string) => void } => {
    const stops: string[] = []
    gradients.push(stops)
    return { addColorStop: (_, colour) => void stops.push(colour) }
  }
  const pixels = (w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
  const target: Record<string, unknown> = {
    fillStyle: '', globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      seen.dabs.push({ x, y, w, h, ink: String(target.fillStyle), alpha: Number(target.globalAlpha) })
    },
    drawImage: (img: { width: number; height: number }, ...a: number[]): void => {
      const [x, y, w, h] = a.length > 4 ? a.slice(4) : [a[0], a[1], img.width, img.height]
      seen.blits.push({ img, name: names.get(img) ?? '', x, y, w, h, alpha: Number(target.globalAlpha) })
    },
    createLinearGradient: gradient, createRadialGradient: gradient, createImageData: pixels,
  }
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, seen }
}

let sprites: Sprites
let painter: WorldPainter
/** Canvases made so far, and how many of them the first sight of the slab and of the great clock made. */
let canvases = 0
let madeOnSight = -1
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
  // Measured before any test has looked anywhere else.
  const loaded = canvases
  for (const col of [100, 123]) look(room(), col, 0, { enemies: [] })
  madeOnSight = canvases - loaded
  // Baking the room takes about two seconds, and a busy machine can hold it up for many more.
}, 30_000)

const room = (): SimState => createSim(MAP, NO_ASSISTS, simRulesFor(ID))
function stateOf(sim: SimState, over: Partial<WorldState> = {}): WorldState {
  return {
    map: MAP, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: sim.field.echoes, wells: sim.wells,
    enemies: sim.enemies.enemies, mushrooms: sim.powers.mushrooms, switches: sim.switches, timedDoors: sim.timedDoors,
    walls: sim.walls, relicCoins: sim.relicCoins, nimbus: sim.nimbus, props: sim.props, frames: sim.frames,
    usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: sim.power, superCheckpoint: sim.superCheckpoint, invuln: 0,
    checkpointClaimed: false, respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(), ...over,
  }
}
/** What is drawn with the view's middle on column `col`, its top on row `row`. */
function look(sim: SimState, col: number, row: number, over: Partial<WorldState> = {}, p = painter): Seen {
  const { ctx, seen } = recorder()
  p.draw(ctx, VIEW_W, col * TILE - VIEW_W / 2, row * TILE, stateOf(sim, over))
  return seen
}
const named = (seen: Seen, name: string): Blit[] => seen.blits.filter((b) => b.name === name)

/** The room with door `i`'s clock at `left` frames: 0 is a door that has just shut. */
function clockAt(i: number, left: number, frames = 1000): SimState {
  const sim = room()
  sim.frames = frames
  sim.timedDoors[i].openUntil = frames + left
  return sim
}

describe('a door with a clock', () => {
  const DOOR = { x: C.door1 * TILE, y: FLOOR - 48 }
  const door = (left: number): Seen => look(clockAt(0, left), 10, 2)
  const leaves = (seen: Seen): number[] => named(seen, 'clock-door-leaf').map((b) => b.w)
  const doorway = (seen: Seen): Dab[] => seen.dabs.filter((d) => d.x === DOOR.x + 3 && d.w === 10 && d.y > DOOR.y && d.h > 30)
  const lamps = (seen: Seen): Dab[] => seen.dabs.filter((d) => d.w === 2 && d.h === 4 && d.y === DOOR.y + 3 && d.x > DOOR.x && d.x < DOOR.x + 16)

  it('shut is a closed shutter with a seal and no light', () => {
    const seen = look(room(), 10, 2)
    expect(leaves(seen)).toEqual([5, 5])
    expect(named(seen, 'clock-door-seal')).toHaveLength(1)
    expect(doorway(seen)).toEqual([])
    expect(lamps(seen)).toEqual([])
  })

  it('open is an empty, lit doorway, with one lamp for each second left', () => {
    for (const [left, lit] of [[170, 3], [110, 2], [59, 1]] as const) {
      const seen = door(left)
      expect(leaves(seen), `${left}`).toEqual([])
      expect(named(seen, 'clock-door-seal')).toEqual([])
      expect(doorway(seen)[0].ink).toBe(PALETTE.glowCyan)
      expect(lamps(seen), `${left}`).toHaveLength(lit)
      for (const lamp of lamps(seen)) expect(lamp.ink).toBe(PALETTE.echoRim)
    }
  })

  it('runs out in red, its leaves coming out of the frame but never meeting', () => {
    const widths: number[] = []
    for (let left = DOOR_LAST_F - 1; left > 0; left--) {
      const seen = door(left)
      const [l, r] = leaves(seen)
      expect(r).toBe(l)
      widths.push(l)
      expect(l).toBeLessThan(5)
      expect(doorway(seen)[0].ink).toBe(PALETTE.glowRose)
      for (const lamp of lamps(seen)) expect(lamp.ink).toBe(PALETTE.refuse)
    }
    expect(widths).toEqual([...widths].sort((a, b) => a - b))
    expect(widths.at(-1)).toBeGreaterThan(widths[0])
  })

  it('is drawn shut on the very step that stops him, and open on the last that lets him in', () => {
    const drawnShut = (seen: Seen): boolean => named(seen, 'clock-door-seal').length === 1 && leaves(seen).every((w) => w === 5)
    const seenShut: boolean[] = []
    for (const left of [2, 1, 0, -1]) {
      // One real step, Pip running against the door, that ends with `left` frames on its clock.
      const sim = clockAt(0, left + 1)
      Object.assign(sim.player, { x: DOOR.x - PLAYER_W, y: FLOOR - sim.player.h, vx: 2, grounded: true })
      stepSim(sim, { ...NO_INPUT, right: true, echoPressed: false })
      const letIn = sim.player.x + PLAYER_W > DOOR.x + 0.01
      expect(sim.timedDoors[0].openUntil - sim.frames).toBe(left)
      const seen = look(sim, 10, 2)
      expect(drawnShut(seen), `${left} left`).toBe(!letIn)
      expect(doorway(seen).length > 0, `${left} left`).toBe(letIn)
      expect(timedDoorOpen(sim.timedDoors[0], sim.frames), `${left} left`).toBe(letIn)
      seenShut.push(drawnShut(seen))
    }
    expect(seenShut).toEqual([false, false, true, true])
  })

  it('shakes dust off as it shuts, and a restart leaves none', () => {
    const dust = (sim: SimState): number => look(sim, 10, 2).dabs.filter((d) => d.w === 3 && d.h === 3 && Math.abs(d.x - DOOR.x - 8) < 40 && d.y > FLOOR - 20).length
    expect(dust(clockAt(0, -2))).toBeGreaterThan(3)
    expect(dust(clockAt(0, -40))).toBe(0)
    const again = clockAt(0, -2)
    again.timedDoors[0].openUntil = -1
    expect(dust(again)).toBe(0)
  })
})

describe('the clock on the switch and its wire', () => {
  const SW = { x: C.switch1 * TILE + 8, y: (FLOOR_ROW - 4) * TILE + 8 }
  const seenAt = (left: number): Seen => look(clockAt(0, left), 10, 2)
  const beads = (seen: Seen): number => seen.dabs.filter((d) => d.w === 2 && d.h === 2 && d.ink === PALETTE.echoRim && Math.hypot(d.x + 1 - SW.x, d.y + 1 - SW.y) < 16).length
  /** Length of the wire's light: its two-px core in the lit colour. */
  const light = (seen: Seen): number => seen.dabs.filter((d) => d.ink === PALETTE.echoRim && Math.min(d.w, d.h) === 2 && Math.max(d.w, d.h) > 4).reduce((n, d) => n + Math.max(d.w, d.h), 0)

  it('counts down round the switch, and the light runs out from the switch to the door', () => {
    const whole = (C.door1 - C.switch1) * TILE + (FLOOR - 6 - SW.y)
    const full = seenAt(SWITCH_TIMED_DOOR_OPEN_F)
    const half = seenAt(SWITCH_TIMED_DOOR_OPEN_F / 2)
    expect([beads(full), beads(half), beads(look(room(), 10, 2))]).toEqual([12, 6, 0])
    expect(light(full)).toBeCloseTo(whole, 0)
    expect(light(half)).toBeCloseTo(whole / 2, 0)
    expect(light(look(room(), 10, 2))).toBe(0)
    // What is left of it hangs on the door.
    const lit = half.dabs.filter((d) => d.ink === PALETTE.echoRim && d.h === 2 && d.w > 4)
    expect(Math.max(...lit.map((d) => d.x + d.w))).toBe(C.door1 * TILE + 8)
  })

  it('lights the switch of the running door and no other', () => {
    const sim = clockAt(1, 100)
    expect(named(look(sim, C.chute2, 10), 'clock-switch-lit')).toHaveLength(1)
    expect(named(look(sim, 10, 2), 'clock-switch-lit')).toHaveLength(0)
    expect(named(look(sim, 10, 2), 'clock-switch')).toHaveLength(1)
  })
})

describe('the sweeping slab', () => {
  const at = (frames: number, col = 96): { sim: SimState; seen: Seen } => {
    const sim = room()
    sim.frames = frames
    return { sim, seen: look(sim, col, 0) }
  }

  it('is drawn as wide as the box that pushes, on it, from the tunnel’s roof to its floor', () => {
    for (const frames of [400, 437, 520, 599]) {
      const { sim, seen } = at(frames)
      const wall = sim.walls[0]
      const body = seen.blits.filter((b) => b.img.width === wall.w && b.img.height === wall.h)
      expect(body).toHaveLength(1)
      expect(body[0]).toMatchObject({ x: Math.round(movingWallX(wall, frames)), w: wall.w })
      expect(body[0].y).toBeGreaterThanOrEqual(tunnelTop(MAP, wall))
      expect(body[0].y).toBeLessThan(tunnelTop(MAP, wall) + 8)
      expect(body[0].y + body[0].h).toBe(wall.y + wall.h)
    }
    // The roof is the room's own, one row down, not the top of a slab taller than its tunnel.
    expect(tunnelTop(MAP, room().walls[0])).toBe(TILE)
  })

  it('has the dark edge and the colours of what is solid here, and no light of its own', () => {
    const inks = new Set<string>()
    for (let up = 0; up < 128; up++) {
      expect([slabInk(0, up), slabInk(15, up)]).toEqual(['outline', 'outline'])
      for (let x = 0; x < 16; x++) inks.add(slabInk(x, up))
    }
    for (const ink of ['slab', 'slabLit', 'crust', 'crustDark']) expect(inks).toContain(ink)
    for (const ink of ['echo', 'echoRim', 'glowCyan', 'white']) expect(inks).not.toContain(ink)
    // The plain bar's glow reached past its box; nothing as tall as the slab stands beside this one.
    const { seen, sim } = at(437)
    const x = Math.round(movingWallX(sim.walls[0], 437))
    expect(seen.dabs.filter((d) => d.h > 60 && d.x < x + 24 && d.x + d.w > x - 8)).toEqual([])
  })

  it('turns between two stops, and the stop it has reached lights up', () => {
    const wall = room().walls[0]
    const flash = (frames: number): Dab[] => at(frames).seen.dabs.filter((d) => d.w === 3 && d.h === 3 && d.ink === PALETTE.white)
    const [left, right] = named(at(437).seen, 'track-stop')
    expect(left.x + left.w).toBeLessThan(wall.minX)
    expect(right.x).toBeGreaterThan(wall.maxX + wall.w - 1)
    expect(flash(437)).toEqual([])
    const half = MOVING_WALL_PERIOD_F / 2
    expect(flash(half + 2).every((d) => d.x < wall.minX)).toBe(true)
    expect(flash(half + 2)).toHaveLength(1)
    expect(flash(2 * half + 2).every((d) => d.x > wall.maxX)).toBe(true)
    expect(flash(2 * half + 2)).toHaveLength(1)
    expect(flash(half + SLAB_TURN_F)).toEqual([])
    // It starts a run at its right end, but it has not turned there.
    expect(flash(2)).toEqual([])
  })

  it('grinds up grit behind it that stays where it fell', () => {
    const grit = (frames: number): Dab[] => at(frames).seen.dabs.filter((d) => d.w >= 3 && d.w === d.h && d.w < 6 && d.y > 6 * TILE && d.y < 7 * TILE)
    const wall = room().walls[0]
    // Going left from frame 300 on, so the grit lies to its right.
    const behind = grit(400)
    expect(behind.length).toBeGreaterThan(4)
    for (const d of behind) expect(d.x).toBeGreaterThan(movingWallX(wall, 400) + wall.w - 3)
  })
})

describe('holes that show from above whether they end', () => {
  const [hole, drop] = KIT.shafts!

  it('names the two holes of the map as they are: ground under one, none under the other', () => {
    for (const s of [hole, drop]) {
      for (let col = s.fromCol; col <= s.toCol; col++) {
        for (let row = s.fromRow; row <= s.toRow; row++) expect(isSolid(tileAt(MAP, col, row)), `${col},${row}`).toBe(false)
      }
      for (const beside of [s.fromCol - 1, s.toCol + 1]) expect(isSolid(tileAt(MAP, beside, s.fromRow + 1))).toBe(true)
    }
    expect(hole.end).toBe('lit')
    expect(isSolid(tileAt(MAP, hole.fromCol, hole.toRow + 1))).toBe(true)
    expect(drop.end).toBe('void')
    expect(drop.toRow).toBe(MAP.rows - 1)
  })

  it('sends warm light up out of the one, and the dark out of the other', () => {
    const art = (col: number, cols: number): Blit[] => look(room(), col, 6).blits.filter((b) => b.name === '' && b.x === col * TILE && b.w === cols * TILE && b.h > 60)
    expect(art(hole.fromCol, 1)).toHaveLength(1)
    expect(art(drop.fromCol, 3)).toHaveLength(1)
    // No colour of the one is in the other: amber here, cold violet and black there.
    const hues = (names: readonly string[]): Set<string> => new Set(names.map((hex) => fade(hex, 1).replace(/,[^,]*$/, '')))
    const warm = hues([PRISM_PAINT.amber, PRISM_PAINT.amberLit])
    const cold = hues([PRISM_PAINT.violetDeep, PRISM_TERRAIN.crack])
    const made = gradients.map((stops) => new Set(stops.map((c) => c.replace(/,[^,]*$/, ''))))
    const only = (set: Set<string>, of: Set<string>): boolean => set.size === of.size && [...set].every((c) => of.has(c))
    expect(made.filter((g) => only(g, cold))).toHaveLength(1)
    expect(made.filter((g) => only(g, warm)).length).toBeGreaterThanOrEqual(1)
    // Motes wander up out of the light; crumbs fall into the dark from its rims.
    const specks = (col: number, ink: string, frames: number): number[] => {
      const sim = room()
      sim.frames = frames
      return look(sim, col, 6).dabs.filter((d) => d.ink === ink && d.w === d.h && d.w < 4 && d.alpha < 1 && Math.abs(d.x - col * TILE) < 40).map((d) => d.y)
    }
    const drift = (col: number, ink: string): number => specks(col, ink, 1003)[0] - specks(col, ink, 1000)[0]
    expect(drift(hole.fromCol, PRISM_PAINT.amberLit)).toBeLessThan(0)
    expect(drift(drop.fromCol + 1, PRISM_PAINT.violetLit)).toBeGreaterThan(0)
  })

  it('breaks the floor round the drop alone: splinters in its mouth, cracks beside it, no place to stand', () => {
    // The two holes' surroundings cut out of the room, so that only small grids are baked.
    const colours = prismColours(PALETTE)
    const mouth = (s: (typeof hole)): { readonly splinters: number; readonly cracks: number; readonly lips: number } => {
      const from = s.fromCol - 3
      const map = parseLevel(LEVEL_ROWS.slice(8, 21).map((row) => row.slice(from, s.toCol + 4)))
      const here = { ...s, fromCol: 3, toCol: 3 + s.toCol - s.fromCol, fromRow: s.fromRow - 8, toRow: 12 }
      const grid = prismGrid(map, { name: 'prism-hollow', shafts: [here] })
      let [splinters, cracks, lips] = [0, 0, 0]
      for (let y = here.fromRow * TILE; y < grid.h; y++) {
        for (let x = 0; x < grid.w; x++) {
          const hex = colours[grid.data[y * grid.w + x]]
          const inside = x >= here.fromCol * TILE && x < (here.toCol + 1) * TILE
          if (inside && grid.data[y * grid.w + x] !== 0) splinters++
          if (inside && hex === PRISM_TERRAIN.lip) lips++
          if (!inside && (hex === PRISM_PAINT.violet || hex === PRISM_PAINT.violetLit)) cracks++
        }
      }
      return { splinters, cracks, lips }
    }
    expect(mouth(hole)).toEqual({ splinters: 0, cracks: 0, lips: 0 })
    const broken = mouth(drop)
    expect(broken.splinters).toBeGreaterThan(200)
    expect(broken.cracks).toBeGreaterThan(60)
    // The bright line that marks what he can stand on is nowhere in it.
    expect(broken.lips).toBe(0)
  })
})

describe('the great clock over the last door', () => {
  const clock = KIT.greatClock!
  const box = { x: clock.col * TILE - clock.reach, y: clock.row * TILE - clock.reach, size: 2 * clock.reach }
  /** The crystals drawn: pictures wholly inside the rim, smaller than it, and no sprite. */
  const burning = (left: number): number =>
    look(left < 0 ? room() : clockAt(2, left), 123, 3).blits.filter(
      (b) => b.name === '' && b.w < clock.reach && b.x >= box.x - 1 && b.y >= box.y - 1 && b.x + b.w <= box.x + box.size + 1 && b.y + b.h <= box.y + box.size + 1,
    ).length

  it('belongs to that door, and burns down crystal by crystal while its clock runs', () => {
    expect(clock.door).toBe(C.door5)
    expect([180, 135, 90, 60].map(burning)).toEqual([12, 9, 6, 4])
  })

  it('sleeps in the cavern’s own dark until that door runs, whichever other door does', () => {
    const face = (sim: SimState): Blit[] => look(sim, 123, 3).blits.filter((b) => b.name === '' && b.w === box.size + 1 && b.h === box.size + 1)
    const glow = (sim: SimState): Blit[] => look(sim, 123, 3).blits.filter((b) => b.name === '' && b.w === 2 * box.size && b.h === 2 * box.size)
    const awake = face(clockAt(2, 100))
    expect(awake).toHaveLength(1)
    expect(awake[0].alpha).toBe(1)
    expect(glow(clockAt(2, 100))).toHaveLength(1)
    for (const sim of [room(), clockAt(0, 100), clockAt(1, 100), clockAt(2, 0)]) {
      const [asleep] = face(sim)
      expect(asleep.img).not.toBe(awake[0].img)
      expect(asleep.alpha).toBeLessThan(1)
      expect(glow(sim)).toEqual([])
    }
    expect(burning(-1)).toBe(0)
    // Asleep it has the far rock's colours alone, awake it has crystals of its own.
    const rock = new Set(['rockFar', 'rockMid', 'rockRim'])
    const petals = new Set<number>()
    for (let y = -clock.reach; y <= clock.reach; y++) {
      for (let x = -clock.reach; x <= clock.reach; x++) {
        const pixel = greatClockPixel(x, y, clock.reach)
        if (pixel === null) continue
        expect(rock.has(pixel.asleep), pixel.asleep).toBe(true)
        if (pixel.petal < 0) continue
        petals.add(pixel.petal)
        expect(rock.has(pixel.awake) || rock.has(pixel.lit)).toBe(false)
      }
    }
    expect(petals.size).toBe(GREAT_PETALS)
  })

  it('is painted with the level, not on the frame of the run that first sees it', () => {
    expect(burning(180)).toBe(12)
    expect(madeOnSight).toBe(0)
  })

  it('hangs in the open gallery, from rock', () => {
    // The links of its two chains, by column: each starts right under solid rock.
    const links = look(clockAt(2, 100), 123, 0).dabs.filter((d) => d.w === 2 && d.h === 4 && d.ink === PRISM_PAINT.chain && d.y < box.y)
    const tops = new Map<number, number>()
    for (const d of links) tops.set(d.x, Math.min(d.y, tops.get(d.x) ?? Infinity))
    expect(tops.size).toBe(2)
    for (const [x, y] of tops) {
      expect(isSolid(tileAt(MAP, Math.floor(x / TILE), y / TILE - 1)), `chain at ${x}`).toBe(true)
      expect(isSolid(tileAt(MAP, Math.floor(x / TILE), y / TILE)), `chain at ${x}`).toBe(false)
    }
  })
})

describe('with motion switched off', () => {
  const still = new Juice()
  still.reducedMotion = true
  const clock = KIT.greatClock!
  /** What tells the time in the last stretch of door `i`'s clock, seen from `col`: one line for each frame. */
  const signs = (i: number, col: number, row: number, juice: Juice): Set<string> => {
    const out = new Set<string>()
    // Within one lamp, one bead and one crystal, so that nothing but a blink can change them.
    for (let left = 15; left > 1; left--) {
      const { dabs, blits } = look(clockAt(i, left), col, row, { juice, enemies: [] })
      // The door's lamp and the switch's bead; the wire's own light runs along the floor and does move.
      const red = dabs.filter((d) => d.ink === PALETTE.refuse && Math.max(d.w, d.h) <= 4 && d.y < FLOOR - 10).map((d) => `${d.x},${d.y}`)
      const doorway = dabs.filter((d) => d.ink === PALETTE.glowRose && d.w === 10).map((d) => d.alpha)
      const spark = dabs.filter((d) => d.ink === PALETTE.white && Math.min(d.w, d.h) === 2).map((d) => Math.max(d.w, d.h))
      const crystals = blits.filter((b) => b.name === '' && b.w < clock.reach && Math.hypot(b.x + b.w / 2 - clock.col * TILE, b.y + b.h / 2 - clock.row * TILE) < clock.reach).length
      out.add(JSON.stringify({ red, doorway, spark, crystals }))
    }
    return out
  }

  it('holds the red of the last stretch steady at the door, the switch, the wire and the great clock', () => {
    for (const [i, col, row] of [[0, 10, 2], [2, 123, 3]] as const) {
      const steady = signs(i, col, row, still)
      expect(steady.size, `door ${i}: ${[...steady].join(' ')}`).toBe(1)
      const [line] = steady
      expect(JSON.parse(line)).toMatchObject({ doorway: [0.5], spark: [6, 6], crystals: i === 2 ? 1 : 0 })
      expect(JSON.parse(line).red.length).toBeGreaterThan(0)
      // With motion on, the very same frames blink.
      expect(signs(i, col, row, new Juice()).size).toBeGreaterThan(1)
    }
  })
})

describe('a whole clear, seen and heard', () => {
  const heard: { event: SoundEvent; frame: number }[] = []
  let crash: { sim: SimState; seen: Seen } | null = null
  let diving: Seen | null = null
  const starts: number[] = []
  /** The step on which the sign's line has done its work, and the one on which the ghost by door 2 was left. */
  let lineGoneAt = -1
  let ghostAt = -1
  /** The same run heard by watchers whose room asks for less: for nothing, or for one of the three alone. */
  const PARTS = [roomSoundsOf({ name: 'prism-hollow' }), { clockDoors: true }, { slabWalls: true }, { batCrash: true }]
  const others = PARTS.map(() => new SoundWatcher())
  const partly = PARTS.map(() => new Set<SoundEvent>())
  const OWN = new Set<SoundEvent>([...CLOCK_EVENTS, 'echo-door'])
  const starsOf = (seen: Seen, x: number): number => seen.dabs.filter((d) => d.ink === PALETTE.brassLight && d.w === 2 && d.h === 2 && Math.abs(d.x - x) < 24).length

  beforeAll(() => {
    const sim = room()
    const ears = new SoundWatcher()
    ears.room = roomSoundsOf(KIT)
    for (const [i, only] of PARTS.entries()) others[i].room = only
    const player = new ClosingTimePlayer()
    const bat = sim.enemies.enemies.find((e) => e.baseX === C.lookBat * TILE)!
    let until = -1
    while (!sim.goalReached && sim.frames < 3600) {
      const input = player.input(sim)
      ears.before(sim, input)
      for (const other of others) other.before(sim, input)
      stepSim(sim, input)
      for (const event of ears.after(sim, input)) heard.push({ event, frame: sim.frames })
      for (const [i, other] of others.entries()) for (const event of other.after(sim, input)) if (OWN.has(event)) partly[i].add(event)
      if (lineGoneAt < 0 && signLineDone(findTestRoom(ID), sim.player.x, sim.field.echoes)) lineGoneAt = sim.frames
      if (ghostAt < 0 && sim.field.echoes.length > 0) ghostAt = sim.frames
      const shut = Math.max(...sim.timedDoors.map((d) => d.openUntil))
      if (shut > until) starts.push(sim.frames)
      until = shut
      if (diving === null && bat.batState === 'dive') diving = look(sim, 54, 5)
      if (crash === null && glowBatCrashed(bat) && bat.batTimer === 3) crash = { sim: { ...sim, enemies: { ...sim.enemies, enemies: [{ ...bat }] } }, seen: look(sim, 54, 5) }
    }
    expect(sim.goalReached).toBe(true)
  }, 30_000)
  const framesOf = (event: SoundEvent): number[] => heard.filter((h) => h.event === event).map((h) => h.frame)

  it('shows the first bat crash into the crystal wall, which lights up and holds', () => {
    expect(crash).not.toBeNull()
    const wx = C.lookWall * TILE
    const lit = (seen: Seen): Dab[] => seen.dabs.filter((d) => d.ink === PRISM_TERRAIN.lip && d.x === wx + 8 && d.w === 7)
    expect(lit(crash!.seen).length).toBeGreaterThan(3)
    // Fainter through the whole wall, so that it shows on Pip's side of it.
    const through = crash!.seen.dabs.filter((d) => d.ink === PRISM_TERRAIN.lip && d.x === wx && d.w === TILE)
    expect(through.length).toBeGreaterThan(3)
    expect(through[0].alpha).toBeLessThan(lit(crash!.seen)[0].alpha)
    expect(starsOf(crash!.seen, (C.lookWall + 1) * TILE + 8)).toBe(3)
    // The burst: a white star on the wall's face, and splinters off it into the cave.
    const burst = crash!.seen.dabs.filter((d) => d.w === 3 && d.h === 3 && d.x > wx + TILE - 4 && d.x < wx + 3 * TILE)
    expect(burst.filter((d) => d.ink === PALETTE.white).length).toBeGreaterThan(4)
    expect(burst.filter((d) => d.ink === PRISM_TERRAIN.lip || d.ink === PRISM_TERRAIN.slabLit).length).toBe(6)
    expect(lit(diving!)).toEqual([])
    expect(starsOf(diving!, (C.lookWall + 1) * TILE + 8)).toBe(0)
    // It ages with the bat's own pause: drawn again it is the same, and later it is over.
    expect(look(crash!.sim, 54, 5).dabs).toEqual(look(crash!.sim, 54, 5, { tick: 9 }).dabs)
    crash!.sim.enemies.enemies[0].batTimer = PANE_LIT_F
    expect(lit(look(crash!.sim, 54, 5))).toEqual([])
  })

  it('sets the crystal into the bat’s side of that wall alone: to Pip it is rock like the rest', () => {
    // Cut out of the room, so that only a small grid is baked.
    const map = parseLevel(LEVEL_ROWS.slice(0, 20).map((row) => row.slice(C.shaftFirst, C.caveLast)))
    const col = C.lookWall - C.shaftFirst
    const [pane] = KIT.crystalPanes!
    expect(pane).toMatchObject({ col: C.lookWall, side: 'right' })
    const colours = prismColours(PALETTE)
    const [set, plain] = [[{ ...pane, col }], []].map((crystalPanes) => prismGrid(map, { name: 'prism-hollow', crystalPanes }))
    const crystal = new Set<string>([PRISM_TERRAIN.slab, PRISM_TERRAIN.slabLit, PRISM_TERRAIN.crust, PRISM_TERRAIN.crustDark, PRISM_TERRAIN.lip])
    for (let row = 0; row < map.rows; row++) {
      let changed = 0
      let bright = 0
      for (let y = row * TILE; y < (row + 1) * TILE; y++) {
        for (let x = 0; x < set.w; x++) {
          const at = y * set.w + x
          if (set.data[at] === plain.data[at]) continue
          changed++
          if (crystal.has(colours[set.data[at]])) bright++
          // Only on the cave's half of the wall, and never on the dark edge of the wall itself.
          expect(x >= col * TILE + 8 && x < (col + 1) * TILE - 1, `${x},${y}`).toBe(true)
        }
      }
      const inPane = row >= pane.fromRow && row <= pane.toRow
      expect(changed > 0, `row ${row}`).toBe(inPane)
      if (!inPane) continue
      expect(bright, `row ${row}`).toBeGreaterThan(40)
      expect(isSolid(tileAt(MAP, pane.col, row)), `row ${row}`).toBe(true)
      expect(isSolid(tileAt(MAP, pane.col + 1, row)), `row ${row}`).toBe(false)
    }
    // Its top, which the way on leads over, lies above the pane.
    expect(pane.fromRow).toBeGreaterThan(C.lookRoofRow)
  })

  it('hangs the warm light over the ledge that is the way up, and nowhere else in the look', () => {
    const lights = prismLights(KIT).filter((l) => l.x > C.door2 * TILE && l.x < C.caveLast * TILE)
    const warm = lights.filter((l) => l.colour === PRISM_PAINT.amber)
    expect(warm.length).toBeGreaterThan(0)
    for (const l of warm) {
      expect(l.x >= C.lookFirst * TILE && l.x < C.shaftFirst * TILE && l.y < C.lookLedgeRow * TILE, `${l.x},${l.y}`).toBe(true)
      // On screen from the floor of the shaft, where the view's top is about nine rows over his feet.
      expect(l.y).toBeGreaterThan(FLOOR - 9 * TILE)
    }
  })

  it('is heard once for each crash, and the doors tick, strike and shut on their own clocks', () => {
    expect(framesOf('bat-crash')).toHaveLength(1)
    expect(framesOf('echo-door')).toEqual(starts)
    const last = starts.at(-1)!
    // Every clock but the last runs out before the flag; a switch touched again starts it anew.
    const ran = starts.filter((s, i) => s !== last && !(starts[i + 1] - s < SWITCH_TIMED_DOOR_OPEN_F))
    expect(ran.length).toBeGreaterThanOrEqual(2)
    for (const start of ran) {
      const end = start + SWITCH_TIMED_DOOR_OPEN_F
      const during = (event: SoundEvent): number[] => framesOf(event).filter((f) => f > start && f <= end).map((f) => end - f)
      expect(during('clock-tick')).toEqual([...CLOCK_TICKS])
      expect(during('clock-last')).toEqual([...CLOCK_LAST])
      expect(during('door-shut')).toEqual([0])
    }
  })

  it('is silent about all of it in a room whose kit does not ask, and says only what is asked for', () => {
    expect([...OWN].every((event) => framesOf(event).length > 0)).toBe(true)
    expect(partly.map((events) => [...events].sort())).toEqual([[], ['clock-last', 'clock-tick', 'door-shut', 'echo-door'], ['slab-turn'], ['bat-crash']])
  })

  it('gives each door its own clock when two run at once', () => {
    const sim = room()
    const ears = new SoundWatcher()
    ears.room = roomSoundsOf(KIT)
    const input = { ...NO_INPUT, echoPressed: false }
    sim.timedDoors[0].openUntil = sim.frames + 25
    sim.timedDoors[1].openUntil = sim.frames + 100
    const said: string[] = []
    for (let f = 1; f <= 100; f++) {
      ears.before(sim, input)
      stepSim(sim, input)
      for (const event of ears.after(sim, input)) if (OWN.has(event)) said.push(`${f} ${event}`)
    }
    expect(said).toEqual(['5 clock-last', '10 clock-tick', '15 clock-last', '25 door-shut', '40 clock-tick', '55 clock-tick', '70 clock-last', '80 clock-last', '90 clock-last', '100 door-shut'])
  })

  it('takes the sign’s line down on the very step the ghost stands by the door, and for no ghost elsewhere', () => {
    expect(ghostAt).toBeGreaterThan(0)
    expect(lineGoneAt).toBe(ghostAt)
    const room2 = findTestRoom(ID)
    const ghost = (col: number, row: number): boolean => signLineDone(room2, 0, [{ x: col * TILE - 8, y: row * TILE, w: 32, h: 8 }])
    expect([ghost(42, 10), ghost(30, 6), ghost(C.chute2, 20), ghost(51, 10)]).toEqual([true, false, false, false])
    expect(signLineDone(room2, (C.door2 + 1) * TILE, [])).toBe(true)
    expect(signLineDone(undefined, 9999, [{ x: 42 * TILE, y: 160, w: 32, h: 8 }])).toBe(false)
  })

  it('hears the slab turn only while Pip is near it', () => {
    const turns = framesOf('slab-turn')
    expect(turns.length).toBeGreaterThan(1)
    for (const f of turns) expect(f % (MOVING_WALL_PERIOD_F / 2)).toBe(0)
    expect(turns.length).toBeLessThan(2140 / (MOVING_WALL_PERIOD_F / 2) - 4)
  })
})

describe('the rest of the room', () => {
  it('draws each Relic Coin as a gem until it is taken', () => {
    const sim = room()
    const both = look(sim, C.coinWall + 6, 0)
    expect(named(both, 'relic-gem')).toHaveLength(2)
    // Each in its own soft light, wider than itself.
    for (const gem of named(both, 'relic-gem')) {
      expect(both.blits.some((b) => b.w > 2 * gem.w && b.w < 4 * gem.w && Math.abs(b.x + b.w / 2 - gem.x - gem.w / 2) < 1 && Math.abs(b.y + b.h / 2 - gem.y - gem.h / 2) < 1)).toBe(true)
    }
    sim.relicCoins.coins.find((c) => c.x === C.coinWall * TILE)!.collected = true
    expect(named(look(sim, C.coinWall + 6, 0), 'relic-gem').map((b) => Math.floor(b.x / TILE))).toEqual([C.coinShelf])
  })

  it('leaves clear air between the second flag and the step over it, which hangs from chains', () => {
    const flag = named(look(room(), C.checkpoint4, 4), 'cave-flag-super-open').filter((b) => b.x === C.checkpoint4 * TILE)
    const step = (FLOOR_ROW - 3) * TILE + 6
    expect(Math.min(...flag.map((b) => b.y)) - step).toBeGreaterThanOrEqual(10)
    expect(Math.max(...flag.map((b) => b.y + b.h))).toBe(FLOOR)
    const slings = KIT.decor!.filter((d) => d.kind === 'sling').map((d) => `${d.col},${d.row}`)
    expect(slings).toContain(`${C.checkpoint4},${FLOOR_ROW - 3}`)
    expect(slings).toContain(`${C.ledgeFace - 2},${FLOOR_ROW - 5}`)
  })

  it('changes that flag when it is claimed', () => {
    const sim = room()
    sim.checkpoint = sim.checkpoints[1]
    const flags = (over: Partial<WorldState>): string[] => look(sim, C.checkpoint4, 4, over).blits.filter((b) => b.name.startsWith('cave-flag-') && b.x === C.checkpoint4 * TILE).map((b) => b.name)
    expect(new Set(flags({ checkpointClaimed: true, respawnX: 0 }))).toEqual(new Set(['cave-flag-super-open']))
    expect(new Set(flags({ checkpointClaimed: true, respawnX: C.checkpoint4 * TILE }))).toEqual(new Set(['cave-flag-super-claimed']))
  })

  it('stands every piece of decoration on solid ground in open air, and grows no glowcaps', () => {
    expect(KIT.bareShore).toBe(true)
    for (const d of KIT.decor ?? []) {
      expect(d.kind).not.toBe('glowcaps')
      const col = Math.floor(d.col)
      if (d.kind === 'sling') {
        for (let c = col; c < d.col + d.tiles; c++) expect(isOneWay(tileAt(MAP, c, d.row)), `sling at ${c},${d.row}`).toBe(true)
        continue
      }
      const [rock, air] = 'floorRow' in d ? [d.floorRow, d.floorRow - 1] : [d.row, d.row + 1]
      expect(isSolid(tileAt(MAP, col, rock)), `${d.kind} at ${d.col} holds on to nothing`).toBe(true)
      expect(isSolid(tileAt(MAP, col, air)), `${d.kind} at ${d.col} is buried`).toBe(false)
      // Nothing grows where the slab sweeps.
      if ('floorRow' in d && d.floorRow === C.ledgeRow) expect(d.col < C.sweepFirst - 1 || d.col > C.sweepLast + 1, `${d.kind} at ${d.col}`).toBe(true)
    }
  })

  it('shows the door board at the sign, inside its walkway, and the warp hint beside it', () => {
    const sim = room()
    const sign = { col: LEVEL_ROWS[7].indexOf('i'), floor: 8 * TILE }
    const warp = new WarpFx()
    warp.hintF = 30
    for (const [off, aside] of [[6, true], [0, false]] as const) {
      Object.assign(sim.player, { x: (sign.col + off) * TILE, y: sign.floor - sim.player.h })
      const board = look(sim, sign.col + off, 0, { warp }).blits.find((b) => b.w === DOOR_BOARD_W)!
      expect(board.y).toBeGreaterThanOrEqual(5 * TILE)
      expect(board.y + board.h).toBe(sign.floor)
      const hint = painter.warpHint()!
      // Beside it over his head, or, right under it, below his feet.
      if (aside) expect(hint.x).toBeGreaterThanOrEqual(board.x + board.w)
      else expect(hint.y).toBeGreaterThan(sign.floor)
    }
  })

  it('ages by the run’s own frame count, not by the tick the goal flag waves to', () => {
    // The last door's clock runs in one of the two rooms and rests in the other.
    const resting = room()
    resting.frames = 1000
    // The goal flag waves, and enemies beat their wings, by `tick`, one step in ten to a wave, here as in every level. Ticks
    // 1 and 11 lie in two waves, so whatever else hung on it would show. The board's key and the gems are looked at too.
    const at = (sim: SimState, col: number, tick: number): Seen => look(sim, col, 0, { tick, enemies: [] })
    const flag = (b: Blit): boolean => b.name === 'goal-flag'
    const rest = (seen: Seen): Seen => ({ dabs: seen.dabs, blits: seen.blits.filter((b) => !flag(b)) })
    for (const sim of [clockAt(2, 30), resting]) {
      for (const col of [10, 34, 100, 108, 123]) {
        const now = rest(at(sim, col, 1))
        expect(rest(at(sim, col, 11)), `col ${col}`).toEqual(now)
        sim.frames += 1
        expect(rest(at(sim, col, 1)), `col ${col}`).not.toEqual(now)
      }
    }
    // The goal flag is the known positive: between the same two ticks it does change.
    const waves = (tick: number): unknown[] => at(resting, 123, tick).blits.filter(flag).map((b) => b.img)
    expect(waves(1).length).toBeGreaterThan(0)
    expect(waves(1).some((img, k) => img !== waves(11)[k])).toBe(true)
  })

  it('draws nothing of a place that is off the screen', () => {
    const own = ['clock-door-frame', 'clock-switch', 'track-stop', 'relic-gem']
    const start = look(room(), 12, 0)
    expect(named(start, 'clock-door-frame')).toHaveLength(1)
    expect(named(start, 'track-stop')).toEqual([])
    // The stretch before the slabs has none of them.
    const between = look(room(), 71, 3)
    for (const name of own) expect(named(between, name), name).toEqual([])
    // Nor does the first corridor, seen from far below it.
    expect(named(look(room(), 12, 28), 'clock-door-frame')).toEqual([])
  })
})

describe('only a room that asks gets any of it', () => {
  it('draws the same things plain under a kit that asks for nothing', () => {
    const plain = new WorldPainter(PALETTE, { name: 'prism-hollow' }, sprites)
    // The room's first corridor with a slab's track and a coin in it: a small map, because baking one is slow.
    const rows = LEVEL_ROWS.slice(0, 15).map((row) => row.slice(0, 32))
    rows[13] = `${rows[13].slice(0, 4)}jjj${rows[13].slice(7)}`
    rows[9] = `${rows[9].slice(0, 11)}c${rows[9].slice(12)}`
    rows[7] = `${rows[7].slice(0, 28)}F${rows[7].slice(29)}`
    const map = parseLevel(rows)
    const sim = createSim(map, NO_ASSISTS, simRulesFor(ID))
    const own = look(sim, 12, 0, { map })
    for (const name of ['clock-door-frame', 'clock-switch', 'track-stop', 'relic-gem']) expect(named(own, name).length, name).toBeGreaterThan(0)
    const seen = look(sim, 12, 0, { map }, plain)
    for (const name of ['clock-door-frame', 'clock-door-leaf', 'clock-switch', 'clock-switch-lit', 'track-stop', 'relic-gem']) expect(named(seen, name), name).toEqual([])
    expect(named(seen, 'echo-switch')).toHaveLength(1)
  })

  /** Every other level and test room, by its id. */
  const others: readonly (readonly [string, ArtKit | undefined])[] = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((e) => e.id !== ID).map((e) => [e.id, e.artKit])

  // 3-3 and 3-4 ask for a few of the same things; their own tests hold the lists.
  const SHARED: Readonly<Record<string, readonly (keyof PrismKit)[]>> = {
    'test-reflections': ['gemCoins', 'bareShore'],
    '3-3': ['gemCoins', 'bareShore'],
    'test-keeper': ['bareShore'],
    '3-B': ['bareShore'],
    'test-cathedral': ['clockDoors', 'slabWalls', 'gemCoins', 'shafts', 'bareShore'],
    '3-4': ['clockDoors', 'slabWalls', 'gemCoins', 'shafts', 'bareShore'],
  }

  it('is asked for by this room and by shipped 3-2, in part by 3-3 and 3-4, and by nothing else of all levels and test rooms', () => {
    const asks: (keyof PrismKit)[] = ['clockDoors', 'slabWalls', 'batCrash', 'gemCoins', 'flagPx', 'crystalPanes', 'shafts', 'greatClock', 'bareShore']
    // The Prism Keeper's cave is his and his level's alone.
    for (const [id, kit] of others) expect((kit as PrismKit | undefined)?.keeperCave, `${id} keeperCave`).toBe(id === 'test-keeper' || id === '3-B' ? true : undefined)
    expect(LEVEL_CATALOGUE.length).toBeGreaterThan(5)
    expect(others.some(([id]) => id === 'test-leave-a-light')).toBe(true)
    // Shipped 3-2 is the room as a level: the same kit, every ask of it.
    const shipped = LEVEL_CATALOGUE.find((level) => level.id === '3-2')?.artKit as PrismKit | undefined
    expect(shipped).toEqual(KIT)
    for (const [id, kit] of others) {
      if (id === '3-2') continue
      for (const ask of asks) if (SHARED[id]?.includes(ask) !== true) expect((kit as PrismKit | undefined)?.[ask], `${id} ${ask}`).toBeUndefined()
      expect((kit as PrismKit | undefined)?.board, `${id} board`).not.toBe('door')
    }
    for (const ask of asks) expect(KIT[ask], ask).toBeDefined()
    expect(KIT.board).toBe('door')
  })

  it('says its sign line large, as the caption of its board, and every other level but 3-3, 4-3 and the room says it as before', () => {
    const plain =
      'position:fixed;left:50%;bottom:48px;transform:translateX(-50%);padding:10px 16px;border-radius:8px;' +
      'background:rgba(20,30,40,.92);color:#5dbb63;font:13px ui-monospace,monospace;z-index:10'
    for (const [id, kit] of [...others.filter(([id, kit]) => id !== '3-2' && id !== 'test-reflections' && id !== '3-3' && !(kit?.name === 'tempest-works' && kit.board !== 'stream')), ['a level without a kit', undefined] as const]) expect(signLineStyle(kit), id).toBe(plain)
    // Shipped 3-2 says it as the caption of its board, exactly as the room does.
    expect(signLineStyle(LEVEL_CATALOGUE.find((level) => level.id === '3-2')?.artKit)).toBe(signLineStyle(KIT))
    // The last word on each property is the one that counts.
    const last = new Map(signLineStyle(KIT).split(';').map((p) => p.split(':') as [string, string]))
    expect(Object.fromEntries(last)).toMatchObject({ 'font-size': '18px', bottom: 'auto', top: '0', left: '0', transform: 'none', color: PRISM_PAINT.amberLit })
  })

  it('never lays that line on the board, wherever the camera is and however large the page', () => {
    const col = LEVEL_ROWS[7].indexOf('i')
    const board = doorBoardBox(col * TILE, 8 * TILE)
    const line = { w: 337, h: 43 }
    let under = 0
    for (const page of [{ w: 960, h: 540 }, { w: 720, h: 540 }, { w: 1920, h: 1080 }, { w: 640, h: 360 }]) {
      const scale = page.h / VIEW_H
      for (let x = 0; x <= 60 * TILE; x += 40) {
        for (let y = 0; y <= 20 * TILE; y += 8) {
          const at = captionAt(board, { x, y }, line, page, VIEW_H)
          expect(at.y, `${x},${y}`).toBeGreaterThanOrEqual((board.y + board.h - y) * scale)
          expect(at.x >= 0 && at.x + line.w <= page.w && at.y >= 0, `${x},${y}`).toBe(true)
          if (Math.abs(at.x + line.w / 2 - (board.x + board.w / 2 - x) * scale) < 1) under++
        }
      }
    }
    expect(under).toBeGreaterThan(100)
  })
})
