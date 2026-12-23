// The look and the sound of 3-2's room, read off what `WorldPainter` hands the canvas and what the sound
// watcher raises. One painter for the whole file: baking the room is the slow part.
import { beforeAll, describe, expect, it } from 'vitest'
import { CLOCK_LAST, CLOCK_TICKS, roomSoundsOf, SoundWatcher } from '../../audio/events.ts'
import type { SoundEvent } from '../../audio/recipes.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { glowBatCrashed } from '../../game/enemies.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { SWITCH_TIMED_DOOR_OPEN_F } from '../../game/timed-door.ts'
import { MOVING_WALL_PERIOD_F, movingWallX } from '../../game/walls.ts'
import { TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { slabInk } from '../../render/art/closing.ts'
import { paletteFor, PRISM_PAINT, PRISM_TERRAIN } from '../../render/art/palette.ts'
import { prismColours, prismGrid } from '../../render/art/prism.ts'
import { CRASH_F, DOOR_BOARD_W, DOOR_LAST_F, SLAB_TURN_F, tunnelTop } from '../../render/closing-draw.ts'
import { Juice } from '../../render/juice.ts'
import { WarpFx } from '../../render/warp-fx.ts'
import { bakeSprites, WorldPainter, type Sprites, type WorldState } from '../../render/world.ts'
import type { PrismKit } from '../art-kit.ts'
import { simRulesFor } from '../sim-rules.ts'
import { TEST_ROOMS } from '../test-rooms.ts'
import { ClosingTimePlayer } from './closing-time-player.ts'
import { CLOSING as C, FLOOR_ROW, LEVEL_META, LEVEL_ROWS } from './test-closing-time.level.ts'

const ID = 'test-closing-time'
const MAP = parseLevel(LEVEL_ROWS)
const KIT: PrismKit = LEVEL_META.artKit
const PALETTE = paletteFor(ID)
const FLOOR = FLOOR_ROW * TILE
const VIEW_W = 398

interface Dab { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly ink: string; readonly alpha: number }
interface Blit { readonly img: { width: number; height: number }; readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number }
interface Seen { readonly dabs: Dab[]; readonly blits: Blit[] }

const names = new Map<unknown, string>()
function recorder(): { ctx: CanvasRenderingContext2D; seen: Seen } {
  const seen: Seen = { dabs: [], blits: [] }
  const gradient = { addColorStop: (): void => {} }
  const pixels = (w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
  const target: Record<string, unknown> = {
    fillStyle: '', globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      seen.dabs.push({ x, y, w, h, ink: String(target.fillStyle), alpha: Number(target.globalAlpha) })
    },
    drawImage: (img: { width: number; height: number }, ...a: number[]): void => {
      const [x, y, w, h] = a.length > 4 ? a.slice(4) : [a[0], a[1], img.width, img.height]
      seen.blits.push({ img, name: names.get(img) ?? '', x, y, w, h })
    },
    createLinearGradient: () => gradient, createRadialGradient: () => gradient, createImageData: pixels,
  }
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, seen }
}

let sprites: Sprites
let painter: WorldPainter
beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => recorder().ctx }),
  }
  sprites = bakeSprites(PALETTE)
  for (const [name, baked] of sprites.atlas) for (const img of [...baked.right, ...baked.left]) names.set(img, name)
  painter = new WorldPainter(PALETTE, KIT, sprites)
  look(room(), 12, 0)
})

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

  it('sends light up over the floor from the one, and none out of the other', () => {
    const art = (col: number, cols: number): Blit[] => look(room(), col, 6).blits.filter((b) => b.name === '' && b.x === col * TILE && b.w === cols * TILE && b.h > 60)
    const [lit] = art(hole.fromCol, 1)
    const [dark] = art(drop.fromCol, 3)
    expect(lit.y).toBeLessThan(FLOOR - 10)
    expect(dark.y).toBe(FLOOR)
    // Motes wander up out of the light; crumbs fall into the dark from its rims.
    const specks = (col: number, ink: string, frames: number): number[] => {
      const sim = room()
      sim.frames = frames
      return look(sim, col, 6).dabs.filter((d) => d.ink === ink && d.w === 2 && d.h === 2 && d.alpha < 1 && Math.abs(d.x - col * TILE) < 40).map((d) => d.y)
    }
    const drift = (col: number, ink: string): number => specks(col, ink, 1003)[0] - specks(col, ink, 1000)[0]
    expect(drift(hole.fromCol, PRISM_PAINT.amberLit)).toBeLessThan(0)
    expect(drift(drop.fromCol + 1, PRISM_PAINT.agate)).toBeGreaterThan(0)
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
    // At rest all twelve glimmer.
    expect(burning(-1)).toBe(12)
  })

  it('hangs in the open gallery, from rock', () => {
    // The links of its two chains, by column: each starts right under solid rock.
    const links = look(room(), 123, 0).dabs.filter((d) => d.w === 2 && d.h === 4 && d.ink === PRISM_PAINT.chain && d.y < box.y)
    const tops = new Map<number, number>()
    for (const d of links) tops.set(d.x, Math.min(d.y, tops.get(d.x) ?? Infinity))
    expect(tops.size).toBe(2)
    for (const [x, y] of tops) {
      expect(isSolid(tileAt(MAP, Math.floor(x / TILE), y / TILE - 1)), `chain at ${x}`).toBe(true)
      expect(isSolid(tileAt(MAP, Math.floor(x / TILE), y / TILE)), `chain at ${x}`).toBe(false)
    }
  })
})

describe('a whole clear, seen and heard', () => {
  const heard: { event: SoundEvent; frame: number }[] = []
  let crash: { sim: SimState; seen: Seen } | null = null
  let diving: Seen | null = null
  const starts: number[] = []
  const starsOf = (seen: Seen, x: number): number => seen.dabs.filter((d) => d.ink === PALETTE.brassLight && d.w === 2 && d.h === 2 && Math.abs(d.x - x) < 24).length

  beforeAll(() => {
    const sim = room()
    const ears = new SoundWatcher()
    ears.room = roomSoundsOf(KIT)
    const player = new ClosingTimePlayer()
    const bat = sim.enemies.enemies.find((e) => e.baseX === C.lookBat * TILE)!
    let until = -1
    while (!sim.goalReached && sim.frames < 3600) {
      const input = player.input(sim)
      ears.before(sim, input)
      stepSim(sim, input)
      for (const event of ears.after(sim, input)) heard.push({ event, frame: sim.frames })
      const shut = Math.max(...sim.timedDoors.map((d) => d.openUntil))
      if (shut > until) starts.push(sim.frames)
      until = shut
      if (diving === null && bat.batState === 'dive') diving = look(sim, 54, 5)
      if (crash === null && glowBatCrashed(bat) && bat.batTimer === 3) crash = { sim: { ...sim, enemies: { ...sim.enemies, enemies: [{ ...bat }] } }, seen: look(sim, 54, 5) }
    }
    expect(sim.goalReached).toBe(true)
  })
  const framesOf = (event: SoundEvent): number[] => heard.filter((h) => h.event === event).map((h) => h.frame)

  it('shows the first bat crash into the crystal wall, which lights up and holds', () => {
    expect(crash).not.toBeNull()
    const wx = C.lookWall * TILE
    const lit = (seen: Seen): Dab[] => seen.dabs.filter((d) => d.ink === PRISM_TERRAIN.lip && d.x === wx + 1 && d.w === TILE - 2)
    expect(lit(crash!.seen).length).toBeGreaterThan(3)
    expect(starsOf(crash!.seen, (C.lookWall + 1) * TILE + 8)).toBe(3)
    // The burst: a white star on the wall's face, and splinters off it into the cave.
    const burst = crash!.seen.dabs.filter((d) => d.w === 3 && d.h === 3 && d.x > wx + TILE - 4 && d.x < wx + 3 * TILE)
    expect(burst.filter((d) => d.ink === PALETTE.white).length).toBeGreaterThan(4)
    expect(burst.filter((d) => d.ink === PRISM_TERRAIN.lip || d.ink === PRISM_TERRAIN.slabLit).length).toBe(6)
    expect(lit(diving!)).toEqual([])
    expect(starsOf(diving!, (C.lookWall + 1) * TILE + 8)).toBe(0)
    // It ages with the bat's own pause: drawn again it is the same, and later it is over.
    expect(look(crash!.sim, 54, 5).dabs).toEqual(look(crash!.sim, 54, 5, { tick: 9 }).dabs)
    crash!.sim.enemies.enemies[0].batTimer = CRASH_F
    expect(lit(look(crash!.sim, 54, 5))).toEqual([])
  })

  it('makes that wall of the crystal every slab is cut from, rock like the rest on all its tiles', () => {
    // Cut out of the room, so that only a small grid is baked.
    const map = parseLevel(LEVEL_ROWS.slice(0, 20).map((row) => row.slice(C.shaftFirst, C.caveLast)))
    const col = C.lookWall - C.shaftFirst
    const [wall] = KIT.crystalRock!
    const grid = prismGrid(map, { name: 'prism-hollow', crystalRock: [{ ...wall, fromCol: col, toCol: col }] })
    const colours = prismColours(PALETTE)
    const slabInks = new Set<string>([PRISM_TERRAIN.slab, PRISM_TERRAIN.slabLit, PRISM_TERRAIN.crust, PRISM_TERRAIN.crustDark])
    const share = (c: number, row: number): number => {
      let n = 0
      for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (slabInks.has(colours[grid.data[(row * TILE + y) * grid.w + c * TILE + x]])) n++
      return n / (TILE * TILE)
    }
    for (let row = wall.fromRow; row <= wall.toRow; row++) {
      expect(isSolid(tileAt(MAP, C.lookWall, row)), `row ${row}`).toBe(true)
      expect(share(col, row), `row ${row}`).toBeGreaterThan(0.6)
    }
    expect(share(col, wall.toRow + 2)).toBeLessThan(0.3)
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
    const flag = named(look(room(), C.checkpoint4, 4), 'checkpoint-open').filter((b) => b.x === C.checkpoint4 * TILE)
    const step = (FLOOR_ROW - 3) * TILE + 6
    expect(Math.min(...flag.map((b) => b.y)) - step).toBeGreaterThanOrEqual(10)
    expect(Math.max(...flag.map((b) => b.y + b.h))).toBe(FLOOR)
    const slings = KIT.decor!.filter((d) => d.kind === 'sling').map((d) => `${d.col},${d.row}`)
    expect(slings).toContain(`${C.checkpoint4},${FLOOR_ROW - 3}`)
    expect(slings).toContain(`${C.ledgeFace - 2},${FLOOR_ROW - 5}`)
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

  it('ages by the run’s own steps, so a pause holds it and a faster screen shows the same', () => {
    // A door running out under the great clock, and the slab. Enemies beat by the screen's own count, as everywhere.
    const sim = clockAt(2, 30)
    const at = (col: number, tick: number): Seen => look(sim, col, 3, { tick, enemies: [] })
    for (const col of [100, 123]) {
      const now = at(col, 1)
      expect(at(col, 9)).toEqual(now)
      // The step after it is another picture, so the comparison can tell.
      sim.frames += 1
      expect(at(col, 9)).not.toEqual(now)
    }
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

  it('is asked for by this room alone', () => {
    const asks: (keyof PrismKit)[] = ['clockDoors', 'slabWalls', 'batCrash', 'gemCoins', 'flagPx', 'crystalRock', 'shafts', 'greatClock', 'bareShore']
    for (const entry of TEST_ROOMS) {
      const kit = entry.artKit
      if (entry.id === ID || kit?.name !== 'prism-hollow') continue
      for (const ask of asks) expect(kit[ask], `${entry.id} ${ask}`).toBeUndefined()
    }
    expect(roomSoundsOf(undefined)).toEqual({})
  })
})
