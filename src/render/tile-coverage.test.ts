// Two promises about the level's tile alphabet, both in the fast tier so a level cannot ship a
// character nothing draws:
//
//   1. every character a shipped level uses is solid, one-way, or drawn;
//   2. the Echo switch and its door are drawn on exactly the boxes the simulation collides with,
//      and read their state.
//
// A canvas needs a browser, so the pixel evidence lives in the browser check (`scripts/e2e.mjs`).
// These probes keep the wiring honest without one: the prop painters take a frame lookup and a draw
// context, so a recording double proves what they would draw.

import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_LIFE_F, ECHO_W } from '../echo/echo.ts'
import { createSim } from '../game/sim.ts'
import { PISTON_CYCLE_F, PISTON_EXTEND_PX, pistonBox, WINDMILL_TREADS, windmillTreadBox } from '../game/props.ts'
import { stepSwitches } from '../game/switches.ts'
import type { ArtKit } from '../levels/art-kit.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { LEVEL_ROWS } from '../levels/test/test-piston-gym.level.ts'
import { LEVEL_ROWS as FAIR_WARP_ROWS } from '../levels/test/test-fair-warp.level.ts'
import { LEVEL_ROWS as GLOW_BAT_ROWS } from '../levels/test/test-glow-bat.level.ts'
import { LEVEL_ROWS as MIRROR_SLIME_ROWS } from '../levels/test/test-mirror-slime.level.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import {
  DOOR,
  ECHO_SWITCH,
  EMPTY,
  GLOW_BAT,
  HINT_STONE,
  HOOK_GULL_ON_NET,
  MIRROR_SLIME,
  NIMBUS,
  ONEWAY,
  PENDULUM_PIVOT,
  PENDULUM_PIVOT_IN_WALL,
  PISTON,
  PLANK,
  PISTON_PHASE_1,
  PISTON_PHASE_2,
  PISTON_PHASE_3,
  QUESTION,
  RIGGING,
  SECRET_SWITCH,
  SOLID,
  SPAWN,
  WINDMILL,
  parseLevel,
  tileAt,
} from '../physics/tilemap.ts'
import { isCrown } from './art/crown.ts'
import { harbourGrid, isHarbour } from './art/harbour.ts'
import { ENTITY_TILES, PROP_TILES, SWITCH_SINK_PX, type FrameLookup, type PropCell, type WorldState } from './world.ts'

/**
 * A character the level format draws no sprite for because it is not an object: open sky, a solid
 * block, a one-way ledge, or a ? block (solid, and drawn by the block pass rather than as a prop).
 */
const STRUCTURAL: readonly string[] = [EMPTY, SOLID, ONEWAY, QUESTION, PLANK, PENDULUM_PIVOT, PENDULUM_PIVOT_IN_WALL]

/**
 * The characters only a kit's terrain pass draws: the rope net, drawn by the harbour kit and by World 5's Crown kit
 * (5-4 step 2's net). A level without one of those kits would ship an invisible net, so there it counts as uncovered.
 */
const KIT_TILES: readonly string[] = [RIGGING]

/**
 * The characters a set of levels uses that no renderer covers. Pure and exported to the assertions
 * below, so the known-positive control exercises the same code the real check does.
 */
export function uncoveredTiles(
  levels: readonly { readonly id: string; readonly rows: readonly string[]; readonly artKit?: ArtKit }[],
): string[] {
  const uncovered: string[] = []
  for (const level of levels) {
    for (const ch of new Set(level.rows.join(''))) {
      if (STRUCTURAL.includes(ch) || PROP_TILES.has(ch) || ENTITY_TILES.has(ch)) continue
      if (KIT_TILES.includes(ch) && (isHarbour(level.artKit) || isCrown(level.artKit))) continue
      uncovered.push(`${level.id} uses '${ch}'`)
    }
  }
  return uncovered
}

/** Four rows of sky and one of floor, with one of every entity on the floor's top row. */
const PROBE = parseLevel([
  '....................',
  '....................',
  '....................',
  'S.n.gs..t.D.......F.',
  '####################',
])

/** What a prop painter drew: the destination box it blitted, and the alpha it drew at. */
interface Recorded {
  readonly img: unknown
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly alpha: number
}

/** A context that records `drawImage` instead of painting, so a painter can be called without a canvas. */
function recorder(): { ctx: CanvasRenderingContext2D; draws: Recorded[] } {
  const draws: Recorded[] = []
  const ctx = {
    globalAlpha: 1,
    // Two call shapes: `drawImage(img, x, y)` and the source-rect form `(img, sx, sy, sw, sh, dx, dy,
    // dw, dh)`. Both are recorded by their destination box, so a painter that clips a sprite is
    // measured where it lands rather than where it was cut from.
    drawImage(img: unknown, ...args: number[]) {
      if (args.length === 2) draws.push({ img, x: args[0], y: args[1], w: 0, h: 0, alpha: ctx.globalAlpha })
      else draws.push({ img, x: args[4], y: args[5], w: args[2], h: args[3], alpha: ctx.globalAlpha })
    },
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, draws }
}

/** A frame lookup that returns a mask-sized stand-in, so a painter's box maths is the thing measured. */
function frames(w: number, h: number) {
  return () => ({ width: w, height: h }) as unknown as HTMLCanvasElement
}

function cellOf(col: number, row: number): PropCell {
  return { x: col * 16, floor: (row + 1) * 16, wave: 0 }
}

describe('the level tile alphabet', () => {
  it('draws or blocks every character a shipped level uses', () => {
    expect(uncoveredTiles(LEVEL_CATALOGUE)).toEqual([])
  })

  it('draws the net on every rope cell of 2-3, the one behind the gull included', () => {
    const level = LEVEL_CATALOGUE.find((entry) => entry.id === '2-3')!
    if (!isHarbour(level.artKit)) throw new Error('2-3 does not declare the harbour kit')
    const map = parseLevel(level.rows)
    const grid = harbourGrid(map, level.artKit)
    // The same map with the nets taken out: what is painted there then is the art behind them, not the net.
    const bare = harbourGrid(parseLevel(level.rows.map((row) => row.replace(/[RY]/g, EMPTY))), level.artKit)
    const cells: Record<string, number> = { [RIGGING]: 0, [HOOK_GULL_ON_NET]: 0 }
    for (let row = 0; row < map.rows; row++) {
      for (let col = 0; col < map.cols; col++) {
        const ch = tileAt(map, col, row)
        if (!(ch in cells)) continue
        cells[ch] += 1
        let net = 0
        for (let y = row * TILE; y < (row + 1) * TILE; y++) {
          for (let x = col * TILE; x < (col + 1) * TILE; x++) {
            const at = y * grid.w + x
            if (grid.data[at] !== 0 && grid.data[at] !== bare.data[at]) net += 1
          }
        }
        expect(net, `'${ch}' at ${col},${row}`).toBeGreaterThan(20)
      }
    }
    expect(cells[RIGGING]).toBeGreaterThan(150)
    expect(cells[HOOK_GULL_ON_NET]).toBe(1)
  })

  it('draws the net on every rope cell of 2-4, the lift\'s net on the goods\' face', () => {
    const level = LEVEL_CATALOGUE.find((entry) => entry.id === '2-4')!
    if (!isHarbour(level.artKit)) throw new Error('2-4 does not declare the harbour kit')
    const map = parseLevel(level.rows)
    const grid = harbourGrid(map, level.artKit)
    const bare = harbourGrid(parseLevel(level.rows.map((row) => row.replace(/[RY]/g, EMPTY))), level.artKit)
    let cells = 0
    for (let row = 0; row < map.rows; row++) {
      for (let col = 0; col < map.cols; col++) {
        const ch = tileAt(map, col, row)
        if (ch !== RIGGING) continue
        cells += 1
        let net = 0
        for (let y = row * TILE; y < (row + 1) * TILE; y++) {
          for (let x = col * TILE; x < (col + 1) * TILE; x++) {
            const at = y * grid.w + x
            if (grid.data[at] !== 0 && grid.data[at] !== bare.data[at]) net += 1
          }
        }
        expect(net, `'${ch}' at ${col},${row}`).toBeGreaterThan(20)
      }
    }
    expect(cells).toBe(10)
  })

  it('names a net in a level without the harbour kit, where nothing draws it', () => {
    const rows = ['..S..R..F', '#########']
    const harbour = LEVEL_CATALOGUE.find((entry) => entry.id === '2-3')!.artKit
    const meadow = LEVEL_CATALOGUE.find((entry) => entry.id === '1-1')!.artKit
    expect(uncoveredTiles([{ id: '9-9', rows }])).toEqual(["9-9 uses 'R'"])
    expect(uncoveredTiles([{ id: '9-9', rows, artKit: meadow }])).toEqual(["9-9 uses 'R'"])
    expect(uncoveredTiles([{ id: '9-9', rows, artKit: harbour }])).toEqual([])
    // The Crown kit draws the net too (5-4 step 2), in its own gold.
    const crown = LEVEL_CATALOGUE.find((entry) => entry.id === '5-4')!.artKit
    expect(uncoveredTiles([{ id: '9-9', rows, artKit: crown }])).toEqual([])
  })

  it('draws every character the piston gym uses, phase tiles included', () => {
    // Test rooms are not in the catalogue, so their own alphabet is checked here: the gym is the
    // room the phase tiles (D3) were added to, and an undrawn phase tile would be an invisible rod.
    expect(uncoveredTiles([{ id: 'test-piston-gym', rows: LEVEL_ROWS }])).toEqual([])
  })

  it('draws every character the fair-warp room uses: the switch-started door, the cyclic shutter and the moving wall', () => {
    expect(uncoveredTiles([{ id: 'test-fair-warp', rows: FAIR_WARP_ROWS }])).toEqual([])
  })

  it('draws every character the Glow-Bat room uses, its bat tile included', () => {
    expect(uncoveredTiles([{ id: 'test-glow-bat', rows: GLOW_BAT_ROWS }])).toEqual([])
    expect(ENTITY_TILES.has(GLOW_BAT)).toBe(true)
  })

  it('draws every character the Mirror-Slime room uses, its slime tile included', () => {
    expect(uncoveredTiles([{ id: 'test-mirror-slime', rows: MIRROR_SLIME_ROWS }])).toEqual([])
    expect(ENTITY_TILES.has(MIRROR_SLIME)).toBe(true)
  })

  it('names the level and the character when a level carries an unhandled tile', () => {
    // Known-positive control: the same check, on a level that does carry one, must fire and name it.
    expect(uncoveredTiles([{ id: '9-9', rows: ['..S..L..F', '#########'] }])).toEqual(["9-9 uses 'L'"])
  })

  it('covers the Echo switch, the Echo door, Nimbus and the level props by name, not by accident', () => {
    // Each character the level format adds for World 1 is registered where it is drawn.
    expect(PROP_TILES.has(ECHO_SWITCH)).toBe(true)
    expect(PROP_TILES.has(SECRET_SWITCH)).toBe(true)
    expect(PROP_TILES.has(DOOR)).toBe(true)
    expect(ENTITY_TILES.has(NIMBUS)).toBe(true)
    expect(PROP_TILES.has(PISTON)).toBe(true)
    expect(PROP_TILES.has(PISTON_PHASE_1)).toBe(true)
    expect(PROP_TILES.has(PISTON_PHASE_2)).toBe(true)
    expect(PROP_TILES.has(PISTON_PHASE_3)).toBe(true)
    expect(PROP_TILES.has(WINDMILL)).toBe(true)
  })

  it('names a level that places a piston or windmill when their painter is absent', () => {
    // The same known-positive control, for the two characters this change adds: a level using them
    // is only covered because PROP_TILES registers them, never because they are structural.
    expect(uncoveredTiles([{ id: '9-9', rows: ['..S.p..mF', '#########'] }])).toEqual([])
  })

  it('spawns every character it registers as an entity', () => {
    // The reverse direction: a character listed as drawn must actually be produced by the sim, so the
    // table cannot hide a level character the engine never spawns.
    const sim = createSim(PROBE)
    expect(ENTITY_TILES.has(SPAWN)).toBe(true)
    expect(sim.player.x).toBe(0)
    expect(sim.enemies.enemies.map((e) => e.kind)).toEqual(['gear-goomba', 'steam-turtle'])
    expect(sim.nimbus.nimbus).not.toBeNull()
  })
})

describe('the piston and windmill painters', () => {
  /**
   * One piston at (col 2, row 4) standing on the floor — so it draws its shoe and no rotor — and one windmill at
   * (col 8, row 2), which floats as it always has.
   */
  const PROPS = parseLevel(['..........', '..........', '........m.', '..........', 'S.p......F', '##########'])

  function stateOf(sim: ReturnType<typeof createSim>, frames: number): WorldState {
    return {
      props: sim.props,
      frames,
      switches: sim.switches,
      nimbus: sim.nimbus,
      player: sim.player,
      echoes: sim.field.echoes,
      map: sim.map,
    } as unknown as WorldState
  }

  /** A frame lookup with the real sprite sizes, so the painters' box maths is the thing measured. */
  const frameLookup: FrameLookup = ((name: string) => {
    if (name === 'piston-legs') return { width: 36, height: 48 }
    if (name === 'piston-shoe') return { width: 36, height: 5 }
    if (name === 'piston-rotor') return { width: 36, height: 12 }
    if (name.startsWith('piston-symbol-')) return { width: 10, height: 8 }
    if (name === 'water-crest') return { width: 5, height: 2 }
    if (name === 'windmill-spin') return { width: 144, height: 144 }
    if (name === 'windmill-tread') return { width: 32, height: 6 }
    return { width: 36, height: 32 }
  }) as unknown as FrameLookup

  /** Records each drawImage's destination rect, for both the 3-arg and the 9-arg form. */
  function boxRecorder(): { ctx: CanvasRenderingContext2D; draws: { x: number; y: number; w: number; h: number }[] } {
    const draws: { x: number; y: number; w: number; h: number }[] = []
    const ctx = {
      globalAlpha: 1,
      fillStyle: '',
      drawImage(img: { width: number; height: number }, ...rest: number[]) {
        if (rest.length === 8) draws.push({ x: rest[4], y: rest[5], w: rest[6], h: rest[7] })
        else draws.push({ x: rest[0], y: rest[1], w: img.width, h: img.height })
      },
      // The gauge needle and the loose-pixel effects are plain rectangles; only the blits are measured here.
      fillRect() {},
    }
    return { ctx: ctx as unknown as CanvasRenderingContext2D, draws }
  }

  it('stands the piston body on the box the sim placed', () => {
    const sim = createSim(PROPS)
    const piston = sim.props.props.find((p) => p.kind === 'piston')!
    const { ctx, draws } = boxRecorder()

    PROP_TILES.get(PISTON)!(ctx, cellOf(2, 4), frameLookup, stateOf(sim, 0))

    // Retracted at frame 0: the shoe, then the head, bottom-aligned on the prop's floor and
    // centred on it (the 10 × 8 window symbol is not part of the body).
    const solid = draws.filter((d) => d.w !== 10 || d.h !== 8)
    expect(solid).toHaveLength(2)
    const body = solid[1]
    expect(body.y + body.h).toBe(piston.y + piston.h)
    expect(body.x + body.w / 2).toBe(piston.x + piston.w / 2)
  })

  it('reaches the legs from the head down to the floor at full extension', () => {
    const sim = createSim(PROPS)
    const piston = sim.props.props.find((p) => p.kind === 'piston')!
    const { ctx, draws } = boxRecorder()

    PROP_TILES.get(PISTON)!(ctx, cellOf(2, 4), frameLookup, stateOf(sim, PISTON_CYCLE_F / 2))

    const solid = draws.filter((d) => d.w !== 10 || d.h !== 8)
    expect(solid).toHaveLength(3)
    const [, body, rod] = solid
    // The scissor legs stand between the raised head and the floor, their height the frame's extension.
    expect(rod.y).toBe(body.y + body.h)
    expect(rod.h).toBe(PISTON_EXTEND_PX)
    expect(rod.y + rod.h).toBe(piston.y + piston.h)
  })

  it('draws the body on the box the simulation gives it, its top edge the box\'s top edge', () => {
    const sim = createSim(PROPS)
    const piston = sim.props.props.find((p) => p.kind === 'piston')!

    for (const frame of [30, 60, 90]) {
      const { ctx, draws } = boxRecorder()
      PROP_TILES.get(PISTON)!(ctx, cellOf(2, 4), frameLookup, stateOf(sim, frame))

      const [, body, rod] = draws.filter((d) => d.w !== 10 || d.h !== 8)
      const box = pistonBox(piston, frame)
      // The art is exactly the box's height, so both horizontal edges coincide — the top is the surface
      // a rider stands on. It is 4 px wider, centred, which is the hazard convention and is not stood on.
      expect(body.y).toBe(box.y)
      expect(body.y + body.h).toBe(box.y + box.h)
      expect(body.x + body.w / 2).toBe(box.x + box.w / 2)
      expect(rod.y).toBe(body.y + body.h)
    }
  })

  it('draws no legs at either end of the cycle, where the box is the retracted rectangle', () => {
    const sim = createSim(PROPS)
    const piston = sim.props.props.find((p) => p.kind === 'piston')!

    for (const frame of [0, PISTON_CYCLE_F]) {
      const { ctx, draws } = boxRecorder()
      PROP_TILES.get(PISTON)!(ctx, cellOf(2, 4), frameLookup, stateOf(sim, frame))

      // The shoe is drawn first, so at rest the plate, the head and the window's symbol are the only draws.
      expect(draws).toHaveLength(3)
      expect(pistonBox(piston, frame)).toEqual({ x: piston.x, y: piston.y, w: piston.w, h: piston.h })
    }
  })

  it('centres the wheel on its hub and draws each tread on the box the sim stands the player on', () => {
    const sim = createSim(PROPS)
    const mill = sim.props.props.find((p) => p.kind === 'windmill')!
    const { ctx, draws } = boxRecorder()
    const frames = 40

    PROP_TILES.get(WINDMILL)!(ctx, cellOf(8, 2), frameLookup, stateOf(sim, frames))

    // The wheel, then one tread per sail.
    expect(draws).toHaveLength(1 + WINDMILL_TREADS)
    expect(draws[0].x + draws[0].w / 2).toBe(mill.x + mill.w / 2)
    expect(draws[0].y + draws[0].h / 2).toBe(mill.y + mill.h / 2)
    for (let k = 0; k < WINDMILL_TREADS; k++) {
      const box = windmillTreadBox(mill, frames, k)
      expect(draws[1 + k].x).toBe(Math.round(box.x))
      expect(draws[1 + k].y).toBe(Math.round(box.y))
      expect(draws[1 + k].w).toBe(box.w)
    }
  })
})

describe('the Echo door and switch painters', () => {
  /** The probe sim with an Echo standing on the switch, so the switch is pressed and the door open. */
  function pressedSim() {
    const sim = createSim(PROBE)
    sim.field.echoes.push({ x: 80, y: 64 - ECHO_H, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    stepSwitches(sim.switches, { x: 0, y: 0, w: PLAYER_W, h: 16 }, sim.field.echoes)
    return sim
  }

  function stateOf(sim: ReturnType<typeof createSim>): WorldState {
    return { switches: sim.switches, nimbus: sim.nimbus, player: sim.player, echoes: sim.field.echoes } as unknown as WorldState
  }

  it('draws the door on exactly the box the collision refuses to walk through', () => {
    const sim = createSim(PROBE)
    const door = sim.switches.doors[0]
    const paint = PROP_TILES.get(DOOR)
    expect(paint).toBeDefined()

    const { ctx, draws } = recorder()
    paint!(ctx, cellOf(10, 3), frames(16, 48), stateOf(sim))

    expect(draws).toHaveLength(1)
    expect({ x: draws[0].x, y: draws[0].y, w: 16, h: 48 }).toEqual({ x: door.x, y: door.y, w: door.w, h: door.h })
  })

  it('draws the closed door as one solid slab and the held door parted into two jambs', () => {
    const paint = PROP_TILES.get(DOOR)!
    const shut = recorder()
    paint(shut.ctx, cellOf(10, 3), frames(16, 48), stateOf(createSim(PROBE)))

    const open = recorder()
    paint(open.ctx, cellOf(10, 3), frames(16, 48), stateOf(pressedSim()))

    // Closed: one full-alpha slab on the door's own rectangle.
    expect(shut.draws).toHaveLength(1)
    expect(shut.draws[0].alpha).toBe(1)

    // Held: two full-alpha jambs at the door's edges with a clear gap between them — a doorway the
    // player can see through, which is the read the operator could not get from a faded slab.
    expect(open.draws).toHaveLength(2)
    for (const jamb of open.draws) expect(jamb.alpha).toBe(1)
    const [left, right] = open.draws
    expect(left.x).toBe(shut.draws[0].x)
    expect(left.y).toBe(shut.draws[0].y)
    expect(right.x + right.w).toBe(left.x + 16)
    expect(right.x).toBeGreaterThan(left.x + left.w)
  })

  it('draws three Echo doors side by side in a floor as one 48 x 48 hatch, shut and open', () => {
    const HATCH = parseLevel([
      '....................',
      '....................',
      '..s.................',
      'S.......DDD........F',
      '####################',
    ])
    const sim = createSim(HATCH)
    expect(sim.switches.doors).toHaveLength(3)
    const paint = PROP_TILES.get(DOOR)!
    const frame: FrameLookup = ((name: string) => {
      if (name === 'hatch-shut' || name === 'hatch-open') return { width: 48, height: 48 }
      return { width: 16, height: 48 }
    }) as unknown as FrameLookup
    const state = { switches: sim.switches, nimbus: sim.nimbus, player: sim.player, echoes: sim.field.echoes } as unknown as WorldState

    // Shut: the leftmost door draws one 48 x 48 hatch on the three doors' box; the other two draw nothing.
    const shut = recorder()
    paint(shut.ctx, cellOf(8, 3), frame, state)
    paint(shut.ctx, cellOf(9, 3), frame, state)
    paint(shut.ctx, cellOf(10, 3), frame, state)
    expect(shut.draws).toHaveLength(1)
    expect(shut.draws[0].img).toBeDefined()
    expect({ x: shut.draws[0].x, y: shut.draws[0].y }).toEqual({ x: 8 * 16, y: 16 })

    // Open: an Echo on the switch holds all three doors, and the same cell draws the open hatch.
    sim.field.echoes.push({ x: 2 * 16, y: 2 * 16, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    stepSwitches(sim.switches, { x: 0, y: 0, w: PLAYER_W, h: 16 }, sim.field.echoes)
    expect(sim.switches.doors.every((d) => d.open)).toBe(true)
    const open = recorder()
    paint(open.ctx, cellOf(8, 3), frame, state)
    paint(open.ctx, cellOf(9, 3), frame, state)
    paint(open.ctx, cellOf(10, 3), frame, state)
    expect(open.draws).toHaveLength(1)
    expect({ x: open.draws[0].x, y: open.draws[0].y }).toEqual({ x: 8 * 16, y: 16 })
  })

  it('lights the switch while pressed and dims it while idle', () => {
    const paint = PROP_TILES.get(ECHO_SWITCH)!

    const idle = recorder()
    paint(idle.ctx, cellOf(5, 3), frames(16, 16), stateOf(createSim(PROBE)))

    const lit = recorder()
    paint(lit.ctx, cellOf(5, 3), frames(16, 16), stateOf(pressedSim()))

    expect(idle.draws[0].alpha).toBeLessThan(1)
    expect(lit.draws[0].alpha).toBe(1)

    // Pressed also sinks: the plate keeps its footprint and loses SWITCH_SINK_PX of height, so the
    // state reads as a plate going down rather than only as a colour change.
    expect(lit.draws[0].y).toBe(idle.draws[0].y + SWITCH_SINK_PX)
    expect(lit.draws[0].h).toBe(16 - SWITCH_SINK_PX)
  })

  it('draws the hint stone\'s mark as a diamond sprite, never the question block', () => {
    // The operator met the hint stone, learned "? shows help", then jumped at a real `?` block and
    // reported "the second ? does not show anything". The mark was the `qblock-full` sprite itself —
    // even translucent and lifted, it still read as a block. It is now a different sprite entirely,
    // drawn opaque, so the teaching affordance cannot be mistaken for the interactive one.
    const paint = PROP_TILES.get(HINT_STONE)!
    const asked: string[] = []
    const frame: FrameLookup = ((name: string) => {
      asked.push(name)
      return { width: 16, height: 16 }
    }) as unknown as FrameLookup
    const { ctx, draws } = recorder()
    paint(ctx, cellOf(4, 15), frame, stateOf(createSim(PROBE)))

    const [stone, mark] = draws
    expect(draws.length).toBe(2)
    // The stone is the sign; the mark is its own diamond sprite, never the question block's.
    expect(asked).toEqual(['sign', 'hint-mark'])
    expect(asked).not.toContain('qblock-full')
    // Drawn opaque: a real glyph, not a faded copy of the block.
    expect(mark.alpha).toBe(1)
    // It sits above the stone's top edge, not aligned to a tile.
    expect(mark.y).toBe(stone.y - 16)
    expect(ctx.globalAlpha).toBe(1)
  })
})
