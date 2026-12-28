// B-2 "The Sleeping Fountain", plain room: it loads with its five gear gates, its eater and its gull; its
// three sign boards stand on the floor and draw; the gears' press windows (the tap hop 26 frames, the
// hold-5 hop's two windows, step 5's high jump over the stream); the refusal on the boat says TOUCH THE
// GROUND; every gate is a full-height barrier no body press gets through and no shut-in; and the scripted
// clear reaches the bell small and Super with every gear and gate whole in 4:3 and 16:9 at the press.

import { beforeAll, describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel, tileAt } from '../../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { switchOf } from '../../game/switches.ts'
import { flagRules } from '../level-rules.ts'
import { levelDrawMeta } from '../../render/draw-meta.ts'
import { previewSourceForRows } from '../../render/preview.ts'
import { VIEW_H } from '../../render/camera.ts'
import { INK } from '../../render/art/palette.ts'
import { Juice, NO_CHARGE_TEXT } from '../../render/juice.ts'
import { WorldPainter, type WorldState } from '../../render/world.ts'
import { LEVEL_META, LEVEL_ROWS, SIGNS } from './test-b-2.level.ts'
import { RULES, Pilot, mk, px, setSH, steps } from './test-b-2-route.ts'

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const key = (dir: -1 | 0 | 1, jump = false, press = false, sprint = false): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: press,
  sprint,
  echoPressed: false,
})
const doorAt = (sim: SimState, col: number) => sim.switches.doors.find((d) => d.x === col * TILE)!

// ---------------------------------------------------------------------------------------------------
// 1. Loads
// ---------------------------------------------------------------------------------------------------
describe('B-2 loads', () => {
  it('is 213 x 24 with five gears and five gates, the eater, the gull, six flags and the Goggles rules', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    expect([map.cols, map.rows]).toEqual([213, 24])
    expect(sim.switches.switches.map((s) => s.x / TILE).sort((a, b) => a - b)).toEqual([8, 61, 92, 134, 157])
    expect(sim.switches.doors.map((d) => d.x / TILE).sort((a, b) => a - b)).toEqual([21, 76, 107, 143, 172])
    // Each gate listens to the gear nearest it by column: 21<-8, 76<-61, 107<-92, 143<-134, 172<-157.
    const pairs = sim.switches.doors
      .map((d) => `${switchOf(sim.switches, d)!.x / TILE}->${d.x / TILE}`)
      .sort()
    expect(pairs).toEqual(['134->143', '157->172', '61->76', '8->21', '92->107'])
    expect(sim.enemies.enemies.map((e) => e.kind).sort()).toEqual(['dream-eater', 'hook-gull'])
    const eater = sim.enemies.enemies.find((e) => e.kind === 'dream-eater')!
    expect([eater.x / TILE, eater.y / TILE]).toEqual([159, 11])
    const gull = sim.enemies.enemies.find((e) => e.kind === 'hook-gull')!
    expect([gull.x / TILE, gull.y / TILE]).toEqual([194, 9])
    expect(sim.checkpoints.map((c) => c.x / TILE)).toEqual([29, 56, 85, 117, 147, 178])
    // The first flag past the middle grants Super: 117.
    expect(sim.superCheckpoint?.x).toBe(117 * TILE)
    expect(sim.rules.echoBudget).toBe(2)
    expect(sim.rules.echoLifeF).toBe(360)
    expect(sim.rules.wholeGhostPresses).toBe(true)
    expect(sim.rules.gullGuards).toBe(true)
    expect(sim.rules.wallSignOnGround).toBe(true)
    expect(sim.rules.echoRooms).toBeUndefined()
  })
})

// ---------------------------------------------------------------------------------------------------
// 2. Signs
// ---------------------------------------------------------------------------------------------------
describe('B-2 signs: the sprint while swimming (steps 2 and 7) and the high jump (step 5)', () => {
  it('three boards stand two tiles before flags 29, 117 and 178, each on a free tile with floor below', () => {
    expect(LEVEL_META.signs).toBe(SIGNS)
    expect(SIGNS.map((s) => s.sign)).toEqual([
      { col: 27, row: 13 },
      { col: 115, row: 13 },
      { col: 176, row: 13 },
    ])
    for (const s of SIGNS) {
      expect(tileAt(map, s.sign.col, s.sign.row), `sign tile ${s.sign.col},${s.sign.row}`).toBe('.')
      expect(tileAt(map, s.sign.col, s.sign.row + 1), `floor under ${s.sign.col}`).toBe('#')
    }
    expect(SIGNS.map((s) => s.picture)).toEqual(['swims', 'leaps', 'swims'])
    expect(SIGNS.map((s) => s.key)).toEqual(['run', undefined, 'run'])
  })

  it('reaches the draw meta and the preview state; no live level declares a sign', () => {
    expect(levelDrawMeta('test-b-2').signs).toEqual(SIGNS)
    expect(levelDrawMeta('1-1').signs).toBeUndefined()
    const source = previewSourceForRows(LEVEL_ROWS, RULES, levelDrawMeta('test-b-2').signs)
    expect(source.state.signs).toEqual(SIGNS)
    expect(previewSourceForRows(LEVEL_ROWS, RULES).state.signs).toBeUndefined()
  })

  // A recording 2d context: the filled rects and the drawImage calls (the keycap's glyphs).
  type Rect = { x: number; y: number; w: number; h: number; style: string }
  type Draw = { x: number; y: number }
  function record(state: WorldState, camX: number, camY: number): { rects: Rect[]; draws: Draw[] } {
    const rects: Rect[] = []
    const draws: Draw[] = []
    const target: Record<string, unknown> = {
      fillStyle: '',
      strokeStyle: '',
      globalAlpha: 1,
      lineWidth: 1,
      fillRect: (x: number, y: number, w: number, h: number): void => {
        rects.push({ x, y, w, h, style: String(target.fillStyle) })
      },
      drawImage: (_img: unknown, x: number, y: number): void => {
        draws.push({ x, y })
      },
    }
    const ctx = new Proxy(target, {
      get: (o, k) => (k in o ? o[k as string] : (): void => {}),
      set: (o, k, v) => {
        o[k as string] = v
        return true
      },
    }) as unknown as CanvasRenderingContext2D
    new WorldPainter(INK).draw(ctx, 480, camX, camY, state)
    return { rects, draws }
  }
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => (): void => {}, set: () => true }) }),
    }
  })

  it('the swim board shows the SHIFT keycap alone (five glyphs, not SHIFT+C) and its picture; the leap board the gear', () => {
    const source = previewSourceForRows(LEVEL_ROWS, RULES, SIGNS)
    const base = { ...source.state, runKey: 'SHIFT', echoKey: 'C' } as WorldState
    const paintSign = (col: number): { rects: Rect[]; draws: Draw[] } => {
      const camX = (col - 3) * TILE
      const camY = 3 * TILE
      const p = record({ ...base, signs: SIGNS.filter((s) => s.sign.col === col) }, camX, camY)
      return p
    }
    // The board: outline 44 x 28 (or wider for a wrapped key), top at row 14's ground minus 6 px of post.
    const top = 14 * TILE - 6 - 28
    const cellX = 27 * TILE + TILE / 2
    const swim = paintSign(27)
    const swimBoard = swim.rects.find((q) => q.style === INK.outline && q.h === 28 && q.y === top && Math.abs(q.x + q.w / 2 - cellX) < 80)
    expect(swimBoard, 'the swim sign board is drawn').toBeDefined()
    // The keycap's white face sits on the board's top row; its glyphs are drawn inside the board's
    // keycap row: five of them (S H I F T), not seven (SHIFT+C).
    const cap = swim.rects.find((q) => q.style === '#FFFFFF' && q.y >= top + 1 && q.y <= top + 4)
    expect(cap, 'the keycap face is drawn').toBeDefined()
    const inCap = (d: Draw): boolean => d.y >= top + 1 && d.y <= top + 14 && d.x >= swimBoard!.x && d.x <= swimBoard!.x + swimBoard!.w
    expect(swim.draws.filter(inCap).length, 'SHIFT alone: five glyphs, not SHIFT+C').toBe(5)
    // The leap board (step 5): no keycap face, and the gear's steel hub is drawn.
    const leap = paintSign(115)
    const leapCellX = 115 * TILE + TILE / 2
    const leapBoard = leap.rects.find((q) => q.style === INK.outline && q.h === 28 && q.y === top && Math.abs(q.x + q.w / 2 - leapCellX) < 80)
    expect(leapBoard, 'the leap sign board is drawn').toBeDefined()
    expect(leap.rects.some((q) => q.style === '#FFFFFF'), 'no keycap on the leap sign').toBe(false)
    expect(leap.rects.some((q) => q.style === INK.steel && q.w === 1 && q.h === 2), 'the gear hub is drawn').toBe(true)
    const inLeapCap = (d: Draw): boolean => d.y >= top + 1 && d.y <= top + 14 && d.x >= leapBoard!.x && d.x <= leapBoard!.x + leapBoard!.w
    expect(leap.draws.filter(inLeapCap).length, 'no keycap glyphs on the leap sign').toBe(0)
    // The two pictures are different drawings (neither is the other, and neither is the stream's `drifts`).
    const shape = (p: { rects: Rect[] }): string => p.rects.filter((q) => q.y >= top + 8 && q.y < top + 28).map((q) => `${q.x - cellX},${q.y - top},${q.w},${q.h},${q.style}`).join('|')
    expect(shape(swim)).not.toBe(shape(leap))
    expect(shape(swim).length).toBeGreaterThan(100)
    expect(shape(leap).length).toBeGreaterThan(100)
  })
})

// ---------------------------------------------------------------------------------------------------
// 3. Gear press windows (frames after the jump start where C places a ghost that opens the gate)
// ---------------------------------------------------------------------------------------------------
function gearWindow(gearCol: number, gateCol: number, floor: number, hold: number, big: boolean): number[] {
  const good: number[] = []
  for (let t = 0; t < 60; t++) {
    const s = mk(gearCol, big) as any
    if (gearCol === 134) s.field.echoes.push({ x: gearCol * TILE - 16, y: 220, w: 32, h: 4, life: 400 })
    s.player.x = gearCol * TILE + 2
    s.player.y = floor - s.player.h
    s.player.vx = 0
    s.player.grounded = true
    s.player.meter = 0
    for (let i = 0; i < 8; i++) stepSim(s, IDLE)
    for (let i = 0; i < t; i++) stepSim(s, { ...IDLE, jump: i < hold, jumpPressed: i === 0 })
    stepSim(s, { ...IDLE, jump: t < hold, echoPressed: true })
    if (s.echoPlacedThisStep && s.switches.doors.find((d: any) => d.x === gateCol * TILE).open) good.push(t)
  }
  return good
}
const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i)

describe('B-2 gear press windows: a tap hop gives 26 frames; the hold-5 hop has two windows of 9', () => {
  it('gears 8 and 61: the tap hop opens for frames 1..26; the hold-5 hop only in 1..9 and 22..30 (small and Super)', () => {
    for (const [g, d] of [[8, 21], [61, 76]] as const) {
      for (const big of [false, true]) {
        expect(gearWindow(g, d, 224, 1, big), `gear ${g} tap ${big ? 'Super' : 'small'}`).toEqual(range(1, 26))
        expect(gearWindow(g, d, 224, 5, big), `gear ${g} hold 5 ${big ? 'Super' : 'small'}`).toEqual([...range(1, 9), ...range(22, 30)])
      }
    }
  })

  it('the hold-5 hop hits in each of its two windows: press at 5 and at 26 open; at 15 (the gap) it places nothing', () => {
    for (const [g, d] of [[8, 21], [61, 76]] as const) {
      for (const big of [false, true]) {
        for (const t of [5, 26]) {
          const s = mk(g, big) as any
          s.player.x = g * TILE + 2
          s.player.y = 224 - s.player.h
          s.player.vx = 0
          s.player.grounded = true
          s.player.meter = 0
          for (let i = 0; i < 8; i++) stepSim(s, IDLE)
          for (let i = 0; i < t; i++) stepSim(s, { ...IDLE, jump: i < 5, jumpPressed: i === 0 })
          stepSim(s, { ...IDLE, jump: t < 5, echoPressed: true })
          expect(s.echoPlacedThisStep, `gear ${g} hold 5, press at ${t} (${big ? 'Super' : 'small'})`).toBe(true)
          expect(s.switches.doors.find((x: any) => x.x === d * TILE).open, `gate ${d} opens at ${t}`).toBe(true)
        }
        // Between the windows: a press at frame 15 misses the gear (the gate stays shut).
        const s = mk(g, big) as any
        s.player.x = g * TILE + 2
        s.player.y = 224 - s.player.h
        s.player.vx = 0
        s.player.grounded = true
        s.player.meter = 0
        for (let i = 0; i < 8; i++) stepSim(s, IDLE)
        for (let i = 0; i < 15; i++) stepSim(s, { ...IDLE, jump: i < 5, jumpPressed: i === 0 })
        stepSim(s, { ...IDLE, jump: false, echoPressed: true })
        expect(s.switches.doors.find((x: any) => x.x === d * TILE).open, `gear ${g} press at 15 misses the gear`).toBe(false)
      }
    }
  })

  it('gear 92 (roofed): tap 26 small and 15 Super; hold 5 gives 21 small and 14 Super', () => {
    expect(gearWindow(92, 107, 224, 1, false)).toEqual(range(1, 26))
    expect(gearWindow(92, 107, 224, 1, true)).toEqual(range(1, 15))
    expect(gearWindow(92, 107, 224, 5, false)).toEqual(range(1, 21))
    expect(gearWindow(92, 107, 224, 5, true)).toEqual(range(1, 14))
  })

  it('gear 134 (step 5, over the stream): a tap places nothing for small Pip; the high jump (hold 14) opens for 12..28', () => {
    expect(gearWindow(134, 143, 220, 1, false), 'small tap: no window').toEqual([])
    expect(gearWindow(134, 143, 220, 1, true), 'Super tap: 6 frames at 4..9').toEqual(range(4, 9))
    expect(gearWindow(134, 143, 220, 14, false)).toEqual([...range(7, 9), ...range(12, 28)])
    expect(gearWindow(134, 143, 220, 14, true)).toEqual([...range(3, 9), ...range(12, 28)])
  })

  it('gear 157 (step 6, on the deck): the tap hop opens for 1..26 (small and Super)', () => {
    for (const big of [false, true]) expect(gearWindow(157, 172, 192, 1, big)).toEqual(range(1, 26))
  })
})

// ---------------------------------------------------------------------------------------------------
// 4. The refusal on the boat: TOUCH THE GROUND
// ---------------------------------------------------------------------------------------------------
describe('B-2 step 5: pressing C on the boat with the charge spent says TOUCH THE GROUND', () => {
  it('the boat placed by the route leaves no charge; a press is refused as charge and the bubble says TOUCH THE GROUND', () => {
    // The route's own step 5 up to the boat: boatFlush walks into the stream, leaves the boat and boards it.
    setSH(35)
    const q = new Pilot(mk(117), false)
    q.to(px(77.8))
    q.until('in water', () => q.x >= px(79) + 14, () => ({ right: true }))
    q.until('settle', () => q.feet >= 14 * TILE - 0.6, {}, 60)
    q.c()
    q.until('aboard', () => q.p.grounded && q.p.onPlatform, {}, 40)
    const sim = q.s
    expect(sim.field.airCharges, 'the boat cost the one charge').toBe(0)
    expect(sim.player.onPlatform, 'standing on the boat').toBe(true)
    stepSim(sim, { ...IDLE, echoPressed: true })
    expect(sim.echoPlacedThisStep, 'the press places nothing').toBe(false)
    expect(sim.echoRefusal?.reason, 'the placement says why: no charge').toBe('charge')
    // The bubble the shell shows for that reason.
    const juice = new Juice()
    const box = { x: sim.player.x, y: sim.player.y, w: sim.player.w, h: sim.player.h }
    juice.tick()
    juice.observe({
      inputDir: 0,
      grounded: sim.player.grounded,
      wasGrounded: sim.player.grounded,
      prevVy: 0,
      vx: sim.player.vx,
      vy: sim.player.vy,
      player: box,
      stomps: [],
      died: false,
      deathBox: box,
      deathSuper: false,
      bigHit: false,
      baronHit: false,
      echoPlaced: null,
      echoRefused: true,
      echoRefusal: sim.echoRefusal?.reason ?? null,
      echoPressed: true,
      blockHit: null,
      pose: 'idle',
      poseFrame: 0,
      facing: 1,
      superForm: false,
    })
    expect(juice.refusedCue, 'the refusal bubble is up').toBeGreaterThan(0)
    expect(juice.refusedText).toBe(NO_CHARGE_TEXT)
    expect(NO_CHARGE_TEXT).toBe('TOUCH THE GROUND')
  })
})

// ---------------------------------------------------------------------------------------------------
// 5. Gates: full-height barriers, no body press gets through, no shut-in
// ---------------------------------------------------------------------------------------------------
describe('B-2 gates: no pass by body, jump or around; no shut-in behind any gate', () => {
  it('every gate is 16 x 48 px, not latched, in a wall with a lintel to the top of the map and the floor below', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    for (const door of sim.switches.doors) {
      const col = door.x / TILE
      const top = door.y / TILE
      expect([door.w, door.h], `gate ${col}`).toEqual([TILE, 48])
      expect(door.latches, `gate ${col} is not latched`).toBe(false)
      // The door's box is three tiles: the two open tiles of its wall and the D tile it stands on.
      expect(tileAt(map, col, top + 2), `gate ${col} stands on its D tile`).toBe('D')
      for (let r = top; r < top + 2; r++) expect(tileAt(map, col, r), `gate ${col} door row ${r}`).toBe('.')
      // The wall the door stands in: solid from the D tile down to the floor, and the lintel solid from the
      // door's top to the map's top: a full-height barrier with the door in it.
      for (let r = top + 3; r <= 14; r++) expect(tileAt(map, col, r), `gate ${col} wall row ${r}`).toBe('#')
      for (let r = 0; r < top; r++) expect(tileAt(map, col, r), `gate ${col} lintel row ${r}`).toBe('#')
    }
  })

  it('no body press gets through: the gear is more than a player width from its gate; walking or jumping into each gate stays out', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    for (const door of sim.switches.doors) {
      const sw = switchOf(sim.switches, door)!
      const gap = door.x >= sw.x + sw.w ? door.x - (sw.x + sw.w) : sw.x - (door.x + door.w)
      expect(gap, `gear ${sw.x / TILE} -> gate ${door.x / TILE}`).toBeGreaterThan(PLAYER_W)
    }
    // Sprinting and jumping into each gate from its left, with no ghost: never past the gate, gate shut.
    // The approaches are the ground (or ledge) a player can reach without a ghost: the ledge left of
    // gate 21, the floor left of 76, 107's floor (blocked at the 6-tile wall col 100), 143's floor, and
    // the bank left of 172's stream and pit.
    const approaches: [number, number, number][] = [[19, 8, 21], [72, 14, 76], [96, 14, 107], [139, 14, 143], [149, 14, 172]]
    for (const [col, row, gate] of approaches) {
      for (const big of [false, true]) {
        const s = mk(col, big, row)
        let maxX = s.player.x
        for (let f = 0; f < 300 && s.deaths === 0; f++) {
          stepSim(s, key(1, f % 50 < 40, f % 50 === 0, true))
          maxX = Math.max(maxX, s.player.x)
        }
        expect(maxX + PLAYER_W, `gate ${gate} ${big ? 'Super' : 'small'}: blocked`).toBeLessThanOrEqual(gate * TILE)
        expect(doorAt(s, gate).open, `gate ${gate} stays shut`).toBe(false)
      }
    }
  })

  it('a body press opens the gate only while he stands in the gear, and the gate shuts when he leaves', () => {
    // Gears 8, 61, 92 and 157: a Super standing on the gear presses it; a small hop presses it; the gate shuts on leaving.
    for (const [gear, gate, floor] of [[8, 21, 224], [61, 76, 224], [92, 107, 224], [157, 172, 192]] as const) {
      const s = mk(gear, true) as any
      s.player.x = gear * TILE + 2
      s.player.y = floor - s.player.h
      s.player.vx = 0
      s.player.grounded = true
      for (let i = 0; i < 4; i++) stepSim(s, IDLE)
      expect(doorAt(s, gate).open, `gear ${gear} Super standing opens gate ${gate}`).toBe(true)
      for (let i = 0; i < 40; i++) stepSim(s, { ...IDLE, left: true })
      expect(doorAt(s, gate).open, `gate ${gate} shuts once he leaves gear ${gear}`).toBe(false)
    }
    // Gear 134 is over the stream: standing on the boat under it does not press it; a small hop up does.
    for (const big of [false, true]) {
      const s = mk(134, big) as any
      s.field.echoes.push({ x: 134 * TILE - 16, y: 220, w: 32, h: 4, life: 400 })
      s.player.x = 134 * TILE + 2
      s.player.y = 220 - s.player.h
      s.player.vx = 0
      s.player.grounded = true
      for (let i = 0; i < 4; i++) stepSim(s, IDLE)
      expect(doorAt(s, 143).open, `gear 134 ${big ? 'Super' : 'small'} standing on the boat does not press it`).toBe(false)
      let opened = false
      for (let f = 0; f < 50; f++) {
        stepSim(s, { ...IDLE, jump: f < 14, jumpPressed: f === 0 })
        if (doorAt(s, 143).open) opened = true
      }
      expect(opened, `gear 134 ${big ? 'Super' : 'small'}: a jump up presses it`).toBe(true)
      expect(doorAt(s, 143).open, 'gate 143 shut again once he is back on the boat').toBe(false)
    }
  })

  it('no shut-in: from behind each gate with no ghost he walks out to the next flag, and the gate blocks the way back', () => {
    // Behind each gate, the place a player stands once through it: the ledge (gate 21), the floor
    // (76, 143), the wall top (107), the block top (172), each with no ghost.
    const cases: [number, number, number, number][] = [
      [21, 22, 8, 29],
      [76, 77, 14, 85],
      [107, 108, 5, 117],
      [143, 144, 14, 147],
      [172, 173, 7, 178],
    ]
    for (const [gate, col, row, flag] of cases) {
      for (const big of [false, true]) {
        const s = mk(col, big, row)
        expect(tileAt(map, col, row - 1), `behind gate ${gate} at ${col},${row - 1} is open`).toBe('.')
        expect(tileAt(map, col, row), `behind gate ${gate} stands on solid`).toBe('#')
        // Walk right: out to the next flag.
        for (let f = 0; f < 400 && s.player.x < flag * TILE; f++) stepSim(s, key(1))
        expect(s.player.x, `gate ${gate} ${big ? 'Super' : 'small'}: out past the next flag ${flag}`).toBeGreaterThanOrEqual(flag * TILE)
        expect(s.deaths, 'no death').toBe(0)
        // Back: blocked at the gate's right edge.
        const b = mk(col, big, row)
        for (let f = 0; f < 200; f++) stepSim(b, key(-1, f % 60 < 40, f % 60 === 0))
        expect(b.player.x, `gate ${gate}: blocked going back`).toBeGreaterThanOrEqual(col * TILE - 1)
        expect(doorAt(b, gate).open, `gate ${gate} stays shut`).toBe(false)
      }
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 6. The eater wait: the eater stays in the 4:3 picture while Pip waits on the bank (up to 280 frames)
// ---------------------------------------------------------------------------------------------------
describe('B-2 step 6: the eater stays in the picture while Pip waits on the bank', () => {
  it('from every bank tile (design cols 107..112) the whole eater is in the 4:3 view for its whole patrol, small and Super', () => {
    setSH(35)
    for (const big of [false, true]) {
      for (const c of [107, 108, 110, 112]) {
        const q = new Pilot(mk(147, big), big)
        q.pause = 0
        const P = q.p
        P.x = (c + 40) * TILE
        P.y = 14 * TILE - P.h
        P.vx = 0
        P.grounded = true
        for (let i = 0; i < 90; i++) q.step()
        let worst = 0
        let seen = 0
        for (let i = 0; i < 500; i++) {
          q.step()
          const e = q.s.enemies.enemies.find((z: any) => z.kind === 'dream-eater')
          if (!e) continue
          seen++
          const cam = q.cams[0]!
          worst = Math.max(worst, cam.x - e.x, e.x + e.w - cam.x - cam.width, cam.y - e.y, e.y + e.h - cam.y - VIEW_H)
        }
        expect(seen, 'the eater is on its deck').toBeGreaterThan(0)
        expect(worst, `bank col ${c} ${big ? 'Super' : 'small'}: the 4:3 view cuts the eater`).toBeLessThanOrEqual(0)
      }
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 6. The scripted clear: small (mixed) and Super, gear and gate whole in 4:3 and 16:9 at each press
// ---------------------------------------------------------------------------------------------------
describe('B-2 scripted clear: the route reaches the bell small and Super', () => {
  function clear(big: boolean): { q: Pilot; frames: number; openings: { gear: number; gate: number; views: string[] }[] } {
    const q = new Pilot(mk(undefined, big), big)
    q.pause = 0
    const was = q.s.switches.doors.map(() => false)
    const openings: { gear: number; gate: number; views: string[] }[] = []
    q.onStep = () => {
      q.s.switches.doors.forEach((d: any, i: number) => {
        if (d.open && !was[i]) {
          const g = switchOf(q.s.switches, d)!
          const gx0 = Math.min(g.x, d.x)
          const gx1 = Math.max(g.x + g.w, d.x + d.w)
          const gy0 = Math.min(d.y, g.y)
          const gy1 = Math.max(d.y + d.h, g.y + g.h)
          const views = q.cams.map((c) => {
            const out = Math.max(0, c.x - gx0, gx1 - c.x - c.width, c.y - gy0, gy1 - c.y - VIEW_H)
            return `${c.width === 299 ? '4:3' : '16:9'}: ${out > 0 ? 'CUT ' + out.toFixed(1) : 'whole'}`
          })
          openings.push({ gear: g.x / TILE, gate: d.x / TILE, views })
          was[i] = true
        }
      })
    }
    for (const k of '1234567') steps[k]!(q)
    return { q, frames: q.s.frames, openings }
  }

  it('small Pip (becoming Super at flag 117) clears in 84.0 s; Super clears in 92.8 s; both within 60-95 s', () => {
    const small = clear(false)
    expect(small.q.s.goalReached, 'small: the bell').toBe(true)
    expect(small.q.s.deaths, 'small: no death').toBe(0)
    expect(small.frames).toBe(2669)
    expect((small.frames / 60) * 1.889).toBeCloseTo(84.0, 1)
    const sup = clear(true)
    expect(sup.q.s.goalReached, 'Super: the bell').toBe(true)
    expect(sup.q.s.deaths, 'Super: no death').toBe(0)
    expect(sup.frames).toBe(2949)
    expect((sup.frames / 60) * 1.889).toBeCloseTo(92.8, 1)
    for (const c of [small, sup]) {
      const s = (c.frames / 60) * 1.889
      expect(s, 'the normal clear is between 60 and 95 s').toBeGreaterThanOrEqual(60)
      expect(s).toBeLessThanOrEqual(95)
    }
  })

  it('at each of the five presses the gear and its gate are whole in the picture, 4:3 and 16:9, small and Super', () => {
    for (const big of [false, true]) {
      const { openings } = clear(big)
      expect(openings.map((o) => `${o.gear}->${o.gate}`), `the five presses (${big ? 'Super' : 'small'})`).toEqual([
        '8->21',
        '61->76',
        '92->107',
        '134->143',
        '157->172',
      ])
      for (const o of openings) {
        expect(o.views, `gear ${o.gear} -> gate ${o.gate} (${big ? 'Super' : 'small'})`).toEqual(['4:3: whole', '16:9: whole'])
      }
    }
  })
})
