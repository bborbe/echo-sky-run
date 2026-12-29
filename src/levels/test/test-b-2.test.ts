// B-2 "The Sleeping Fountain", plain room: it loads with its five gear gates and its eater; its two sign
// boards stand on the floor and draw; the gears' press windows (the tap hop 26 frames, the hold-5 hop's
// two windows, step 5's high jump over the stream on the real boat); the refusal on the boat says TOUCH
// THE GROUND; every gate is a full-height barrier no body press gets through — a body press and the run
// for the gate in one run never crosses — and no shut-in, behind the gate or on the approach side after
// the Echo is gone; and the scripted clear reaches the bell small and Super with every gear and gate
// whole in 4:3 and 16:9 at the cast that leaves the gear held by an Echo.

import { beforeAll, describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel, tileAt } from '../../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { ghostPressesSwitch, switchOf, switchPressed } from '../../game/switches.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { findTestRoom } from '../test-rooms.ts'
import { levelDrawMeta } from '../../render/draw-meta.ts'
import { levelMapSource } from '../../render/level-map.ts'
import { previewSource, previewSourceForRows } from '../../render/preview.ts'
import { VIEW_H } from '../../render/camera.ts'
import { INK } from '../../render/art/palette.ts'
import { Juice, NO_CHARGE_TEXT } from '../../render/juice.ts'
import { WorldPainter, type WorldState } from '../../render/world.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { LEVEL_META, LEVEL_ROWS, SIGNS } from './test-b-2.level.ts'
import { LEVEL_META as B3_META } from './test-b-3.level.ts'
import { LEVEL_META as B4_META } from './test-b-4.level.ts'
import { RULES, Pilot, boatFlush, mk, overDeck, px, setSH, steps } from './test-b-2-route.ts'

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
/** Pip's box, and whether it overlaps a switch (his own body's press). */
const box = (p: { x: number; y: number; h: number }): { x: number; y: number; w: number; h: number } => ({ x: p.x, y: p.y, w: PLAYER_W, h: p.h })
const bodyPresses = (sim: SimState, col: number): boolean => {
  const door = doorAt(sim, col)
  return switchPressed(switchOf(sim.switches, door)!, box(sim.player), [], [], false)
}

// ---------------------------------------------------------------------------------------------------
// 1. Loads
// ---------------------------------------------------------------------------------------------------
describe('B-2 loads', () => {
  it('is 213 x 24 with five gears and five gates, the eater, six flags and the Goggles rules', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    expect([map.cols, map.rows]).toEqual([213, 24])
    expect(sim.switches.switches.map((s) => s.x / TILE).sort((a, b) => a - b)).toEqual([8, 61, 92, 134, 157])
    expect(sim.switches.doors.map((d) => d.x / TILE).sort((a, b) => a - b)).toEqual([21, 76, 107, 143, 172])
    // Each gate listens to the gear nearest it by column: 21<-8, 76<-61, 107<-92, 143<-134, 172<-157.
    const pairs = sim.switches.doors
      .map((d) => `${switchOf(sim.switches, d)!.x / TILE}->${d.x / TILE}`)
      .sort()
    expect(pairs).toEqual(['134->143', '157->172', '61->76', '8->21', '92->107'])
    expect(sim.enemies.enemies.map((e) => e.kind).sort()).toEqual(['dream-eater'])
    const eater = sim.enemies.enemies.find((e) => e.kind === 'dream-eater')!
    expect([eater.x / TILE, eater.y / TILE]).toEqual([159, 11])
    expect(sim.checkpoints.map((c) => c.x / TILE)).toEqual([29, 56, 85, 117, 147, 178])
    // The first flag past the middle grants Super: 117.
    expect(sim.superCheckpoint?.x).toBe(117 * TILE)
    expect(sim.rules.echoBudget).toBe(2)
    expect(sim.rules.echoLifeF).toBe(360)
    expect(sim.rules.wholeGhostPresses).toBe(true)
    expect(sim.rules.gullGuards).toBeUndefined()
    expect(sim.rules.wallSignOnGround).toBe(true)
    expect(sim.rules.echoRooms).toBeUndefined()
  })
})

// ---------------------------------------------------------------------------------------------------
// 2. Signs
// ---------------------------------------------------------------------------------------------------
describe('B-2 signs: the high jump (step 5), the ghost over the stone (step 6) and the fall over the pit (step 7)', () => {
  it('three boards stand two tiles before flags 117 and 178 and at step 6 col 150, each on a free tile with floor below, no key', () => {
    expect(SIGNS.map((s) => s.sign)).toEqual([
      { col: 115, row: 13 },
      { col: 150, row: 13 },
      { col: 176, row: 13 },
    ])
    for (const s of SIGNS) {
      expect(tileAt(map, s.sign.col, s.sign.row), `sign tile ${s.sign.col},${s.sign.row}`).toBe('.')
      expect(tileAt(map, s.sign.col, s.sign.row + 1), `floor under ${s.sign.col}`).toBe('#')
    }
    expect(SIGNS.map((s) => s.picture)).toEqual(['leaps', 'overstone', 'falls'])
    expect(SIGNS.map((s) => s.key)).toEqual([undefined, undefined, undefined])
  })

  it('step 6\'s board stands between flag 147 and the stream at 153, clear of the flag and of gate 143', () => {
    const cell = 150 * TILE + TILE / 2
    const left = cell - 22
    const right = cell + 22
    expect(left, 'clear of gate 143').toBeGreaterThan((143 + 1) * TILE)
    expect(left, 'clear of flag 147').toBeGreaterThan((147 + 1) * TILE)
    expect(right, 'the board ends before the stream at 153').toBeLessThan(153 * TILE)
    expect(tileAt(map, 150, 14), 'floor under the post').toBe('#')
    expect(tileAt(map, 150, 13), 'open air at the board').toBe('.')
    expect(tileAt(map, 151, 13), 'open air at the board').toBe('.')
  })

  it('reaches the draw meta, the map and the preview; B-2, B-3 and B-4 are the live levels with signs, and no other declares one', () => {
    expect(levelDrawMeta('test-b-2').signs).toEqual(SIGNS)
    // B-2 The Sleeping Fountain is the accepted room as a real level, so it declares the same three
    // sign boards; B-3 and B-4 declare their own rooms'; no other live level declares any sign.
    expect(levelDrawMeta('B-2').signs).toEqual(SIGNS)
    expect(levelDrawMeta('B-3').signs).toEqual(B3_META.signs)
    expect(levelDrawMeta('B-4').signs).toEqual(B4_META.signs)
    for (const level of LEVEL_CATALOGUE) {
      if (level.id === 'B-2' || level.id === 'B-3' || level.id === 'B-4') continue
      expect(levelDrawMeta(level.id).signs, `${level.id} declares no sign`).toBeUndefined()
    }
    const mapSource = levelMapSource('test-b-2')
    expect(mapSource?.state.signs).toEqual(SIGNS)
    const room = findTestRoom('test-b-2')!
    expect(previewSource(room as never).state.signs).toEqual(SIGNS)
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

  it('the leap board shows the gear and no keycap; the falls board the whole move (stream, ghost, far bank, two Pips) and no keycap; neither is another picture', () => {
    const source = previewSourceForRows(LEVEL_ROWS, RULES, { signs: SIGNS })
    const base = { ...source.state, runKey: 'SHIFT', echoKey: 'C' } as WorldState
    const paint = (col: number, signs: typeof SIGNS): { rects: Rect[]; draws: Draw[] } => {
      const camX = (col - 3) * TILE
      const camY = 3 * TILE
      return record({ ...base, signs: signs.filter((s) => s.sign.col === col) }, camX, camY)
    }
    const paintSign = (col: number): { rects: Rect[]; draws: Draw[] } => paint(col, SIGNS)
    // The board: outline 44 x 28, top at row 14's ground minus 6 px of post.
    const top = 14 * TILE - 6 - 28
    const boardAt = (p: { rects: Rect[] }, col: number): Rect | undefined =>
      p.rects.find((q) => q.style === INK.outline && q.h === 28 && q.y === top && Math.abs(q.x + q.w / 2 - (col * TILE + TILE / 2)) < 80)
    const inCap = (d: Draw, b: Rect): boolean => d.y >= top + 1 && d.y <= top + 14 && d.x >= b.x && d.x <= b.x + b.w

    // The leap board (step 5): no keycap face, no keycap glyphs, and the gear's steel hub is drawn.
    const leap = paintSign(115)
    const leapBoard = boardAt(leap, 115)
    expect(leapBoard, 'the leap sign board is drawn').toBeDefined()
    // A keycap face is a white rect wider and taller than a pixel (the falls picture's white marks are 1 x 1).
    expect(leap.rects.some((q) => q.style === '#FFFFFF' && q.w > 1 && q.h > 1), 'no keycap on the leap sign').toBe(false)
    expect(leap.rects.some((q) => q.style === INK.steel && q.w === 1 && q.h === 2), 'the gear hub is drawn').toBe(true)
    expect(leap.draws.filter((d) => inCap(d, leapBoard!)).length, 'no keycap glyphs on the leap sign').toBe(0)

    // The falls board (step 7): no keycap, the picture fills the board (36 x 20 px at left+4, top+4).
    const falls = paintSign(176)
    const fallsBoard = boardAt(falls, 176)
    expect(fallsBoard, 'the falls sign board is drawn').toBeDefined()
    expect(falls.rects.some((q) => q.style === '#FFFFFF' && q.w > 1 && q.h > 1), 'no keycap on the falls sign').toBe(false)
    expect(falls.draws.filter((d) => inCap(d, fallsBoard!)).length, 'no keycap glyphs on the falls sign').toBe(0)
    const fx = fallsBoard!.x + 4
    const fy = top + 4
    const has = (p: { rects: Rect[] }, style: string, x: number, y: number, w: number, h: number): boolean =>
      p.rects.some((q) => q.style === style && q.x === x && q.y === y && q.w === w && q.h === h)
    // The stream on its bed at the brink, the white arrow in the water pointing left.
    expect(has(falls, INK.echoDeep, fx, fy + 8, 11, 5), 'the stream').toBe(true)
    expect(has(falls, INK.echoRim, fx + 2, fy + 10, 5, 1), 'the stream arrow shaft').toBe(true)
    expect(has(falls, INK.echoRim, fx + 3, fy + 9, 1, 3), 'the stream arrow head').toBe(true)
    // The ghost platform low in the gap, the far bank with its grass top.
    expect(has(falls, INK.echo, fx + 14, fy + 17, 10, 2), 'the ghost platform').toBe(true)
    expect(has(falls, INK.echoEdge, fx + 13, fy + 17, 12, 3), 'the ghost rim').toBe(true)
    expect(has(falls, INK.grass, fx + 31, fy + 8, 5, 1), 'the far bank grass').toBe(true)
    expect(has(falls, INK.earthLight, fx + 31, fy + 9, 5, 11), 'the far bank body').toBe(true)
    // Two mini Pips: on the stream at (4,1) and on the ghost at (16,10).
    expect(has(falls, INK.fur, fx + 5, fy + 3, 4, 4), 'Pip on the stream').toBe(true)
    expect(has(falls, INK.fur, fx + 17, fy + 12, 4, 4), 'Pip on the ghost').toBe(true)
    // The dotted line: 14 white marks inside the 36 x 20 picture.
    const dots = falls.rects.filter((q) => q.style === INK.white && q.w === 1 && q.h === 1 && q.x >= fx && q.x < fx + 36 && q.y >= fy && q.y < fy + 20)
    expect(dots.length, 'the dotted line over the edge and up to the far bank').toBe(14)

    // The overstone board (step 6): no keycap, the stream across the bottom, the first ghost platform
    // on it at the left end, faint ghost platforms along the way, the stone in the water, the last
    // ghost platform beyond it, one white arrow to the right above it.
    const over = paintSign(150)
    const overBoard = boardAt(over, 150)
    expect(overBoard, 'the overstone sign board is drawn').toBeDefined()
    expect(over.rects.some((q) => q.style === '#FFFFFF' && q.w > 1 && q.h > 1), 'no keycap on the overstone sign').toBe(false)
    expect(over.draws.filter((d) => inCap(d, overBoard!)).length, 'no keycap glyphs on the overstone sign').toBe(0)
    const ox = overBoard!.x + 4
    const oy = top + 4
    expect(has(over, INK.echoDeep, ox, oy + 9, 36, 5), 'the stream across the bottom').toBe(true)
    expect(has(over, INK.echoRim, ox, oy + 9, 36, 1), 'the water surface').toBe(true)
    expect(has(over, INK.earthLight, ox, oy + 14, 36, 6), 'the stream bed').toBe(true)
    expect(has(over, INK.echoEdge, ox + 2, oy + 8, 10, 3), 'the first ghost platform at the left end').toBe(true)
    expect(has(over, INK.echo, ox + 3, oy + 8, 8, 2), 'the first ghost platform body').toBe(true)
    expect(has(over, INK.echoRim, ox + 3, oy + 8, 8, 1), 'the first ghost platform rim').toBe(true)
    for (const [x, w] of [[13, 3], [16, 1], [23, 3], [25, 1]] as const) {
      expect(has(over, INK.echoRim, ox + x, oy + 7, w, 1), `a faint ghost platform at ${x}`).toBe(true)
    }
    expect(has(over, INK.outline, ox + 17, oy + 3, 6, 10), 'the stone outline').toBe(true)
    expect(has(over, INK.earth, ox + 18, oy + 4, 4, 8), 'the stone body').toBe(true)
    expect(has(over, INK.earthLight, ox + 18, oy + 4, 4, 2), 'the stone top light').toBe(true)
    expect(has(over, INK.earthPale, ox + 18, oy + 4, 2, 1), 'the stone highlight').toBe(true)
    expect(has(over, INK.echoEdge, ox + 26, oy + 8, 9, 3), 'the last ghost platform beyond the stone').toBe(true)
    expect(has(over, INK.echo, ox + 27, oy + 8, 7, 2), 'the last ghost platform body').toBe(true)
    expect(has(over, INK.echoRim, ox + 27, oy + 8, 7, 1), 'the last ghost platform rim').toBe(true)
    expect(has(over, INK.white, ox + 24, oy + 2, 7, 1), 'the white arrow shaft').toBe(true)
    expect(has(over, INK.white, ox + 31, oy + 1, 1, 1), 'the arrow head top').toBe(true)
    expect(has(over, INK.white, ox + 32, oy + 2, 1, 1), 'the arrow head point').toBe(true)
    expect(has(over, INK.white, ox + 31, oy + 3, 1, 1), 'the arrow head bottom').toBe(true)
    // No mini Pip on this board: the ghost platforms and the stone tell it.
    expect(has(over, INK.fur, ox + 5, oy + 3, 4, 4), 'no Pip on the overstone board').toBe(false)

    // The pictures are different drawings: the falls board is not the leap board, the stream's
    // drifts board or the crates board, and the leap board is not drifts either; the overstone board
    // is none of them.
    const shape = (p: { rects: Rect[] }, b: Rect): string =>
      p.rects
        .filter((q) => q.y >= b.y + 8 && q.y < b.y + 28 && q.x >= b.x && q.x < b.x + b.w)
        .map((q) => `${q.x - b.x},${q.y - b.y},${q.w},${q.h},${q.style}`)
        .join('|')
    const drifts = paint(176, [{ sign: { col: 176, row: 13 }, picture: 'drifts' }])
    const crates = paint(176, [{ sign: { col: 176, row: 13 }, picture: 'crates' }])
    expect(shape(falls, fallsBoard!).length).toBeGreaterThan(100)
    expect(shape(leap, leapBoard!).length).toBeGreaterThan(100)
    expect(shape(falls, fallsBoard!)).not.toBe(shape(leap, leapBoard!))
    expect(shape(falls, fallsBoard!)).not.toBe(shape(drifts, boardAt(drifts, 176)!))
    expect(shape(falls, fallsBoard!)).not.toBe(shape(crates, boardAt(crates, 176)!))
    expect(shape(leap, leapBoard!)).not.toBe(shape(drifts, boardAt(drifts, 176)!))
    expect(shape(over, overBoard!).length).toBeGreaterThan(100)
    expect(shape(over, overBoard!)).not.toBe(shape(leap, leapBoard!))
    expect(shape(over, overBoard!)).not.toBe(shape(falls, fallsBoard!))
    expect(shape(over, overBoard!)).not.toBe(shape(drifts, boardAt(drifts, 176)!))
    expect(shape(over, overBoard!)).not.toBe(shape(crates, boardAt(crates, 176)!))
  })
})

// ---------------------------------------------------------------------------------------------------
// 3. Gear press windows (frames after the jump start where C places a ghost that holds the gate with
//    Pip clear of the gear)
// ---------------------------------------------------------------------------------------------------
const overlapsSwitch = (p: { x: number; y: number; h: number }, sw: { x: number; y: number; w: number; h: number }): boolean =>
  p.x + PLAYER_W > sw.x && p.x < sw.x + sw.w && p.y + p.h > sw.y && p.y < sw.y + sw.h

/** Pip steps left clear of the gear; the gate must still be open, held by the Echo (not by his body). */
function castHoldsGate(s: any, gateCol: number): boolean {
  const door = s.switches.doors.find((d: any) => d.x === gateCol * TILE)
  const sw = switchOf(s.switches, door)!
  for (let i = 0; i < 90; i++) {
    if (s.player.grounded && !overlapsSwitch(s.player, sw)) break
    stepSim(s, { ...IDLE, left: true })
  }
  return (
    door.open === true &&
    ghostPressesSwitch(sw, s.field.echoes) &&
    !overlapsSwitch(s.player, sw) &&
    !switchPressed(sw, box(s.player), [], [], false)
  )
}

function gearWindow(gearCol: number, gateCol: number, floor: number, hold: number, big: boolean): number[] {
  const good: number[] = []
  for (let t = 0; t < 60; t++) {
    const s = mk(gearCol, big) as any
    // The gear's own window: the Dream-Eater on step 6's deck is another rule (it bumps Pip beside the
    // deck gear 157 during the hop; the route stomps it first).
    s.enemies.enemies = []
    s.player.x = gearCol * TILE + 2
    s.player.y = floor - s.player.h
    s.player.vx = 0
    s.player.grounded = true
    s.player.meter = 0
    for (let i = 0; i < 8; i++) stepSim(s, IDLE)
    for (let i = 0; i < t; i++) stepSim(s, { ...IDLE, jump: i < hold, jumpPressed: i === 0 })
    stepSim(s, { ...IDLE, jump: t < hold, echoPressed: true })
    if (!s.echoPlacedThisStep) continue
    if (castHoldsGate(s, gateCol)) good.push(t)
  }
  return good
}
const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i)

/** The real boat under gear 134 (step 5): the route's own boat, deck and ride, Super from flag 117. */
function boatAtGear(): any {
  setSH(35)
  const q = new Pilot(mk(117), false)
  q.pause = 0
  q.to(px(77.8))
  boatFlush(q, 79)
  overDeck(q, 81, 83)
  const g = px(94)
  q.until('under gear', () => q.x >= g - 26, {}, 300)
  return q.s
}
function gearWindow134(hold: number): number[] {
  const base = boatAtGear()
  const g = px(94)
  const good: number[] = []
  for (let t = 0; t < 60; t++) {
    const s = cloneSim(base) as any
    for (let i = 0; i < t; i++) stepSim(s, { ...IDLE, right: s.player.x < g - 6, jump: i < hold, jumpPressed: i === 0 })
    stepSim(s, { ...IDLE, right: s.player.x < g - 6, jump: t < hold, echoPressed: true })
    if (!s.echoPlacedThisStep) continue
    if (castHoldsGate(s, 143)) good.push(t)
  }
  return good
}

describe('B-2 gear press windows: a tap hop gives 26 frames; the hold-5 hop has two windows of 9', () => {
  it('gears 8 and 61: the tap hop opens for frames 1..26; the hold-5 hop only in 1..9 and 22..30 (small and Super)', () => {
    for (const [g, d] of [[8, 21], [61, 76]] as const) {
      for (const big of [false, true]) {
        expect(gearWindow(g, d, 224, 1, big), `gear ${g} tap ${big ? 'Super' : 'small'}`).toEqual(range(1, 26))
        expect(gearWindow(g, d, 224, 5, big), `gear ${g} hold 5 ${big ? 'Super' : 'small'}`).toEqual([...range(1, 9), ...range(22, 30)])
      }
    }
  })

  it('the hold-5 hop hits in each of its two windows with Pip moved clear; at 15 it places an Echo that misses the gear', () => {
    for (const [g, d] of [[8, 21], [61, 76]] as const) {
      for (const big of [false, true]) {
        for (const t of [5, 26]) {
          const s = mk(g, big) as any
          s.enemies.enemies = []
          s.player.x = g * TILE + 2
          s.player.y = 224 - s.player.h
          s.player.vx = 0
          s.player.grounded = true
          s.player.meter = 0
          for (let i = 0; i < 8; i++) stepSim(s, IDLE)
          for (let i = 0; i < t; i++) stepSim(s, { ...IDLE, jump: i < 5, jumpPressed: i === 0 })
          stepSim(s, { ...IDLE, jump: t < 5, echoPressed: true })
          expect(s.echoPlacedThisStep, `gear ${g} hold 5, press at ${t} (${big ? 'Super' : 'small'})`).toBe(true)
          expect(castHoldsGate(s, d), `gear ${g} hold 5, press at ${t} (${big ? 'Super' : 'small'}): the Echo holds gate ${d} with Pip clear`).toBe(true)
        }
        // Between the windows: the press at frame 15 places an Echo that misses the gear (the gate stays shut).
        const s = mk(g, big) as any
        s.enemies.enemies = []
        s.player.x = g * TILE + 2
        s.player.y = 224 - s.player.h
        s.player.vx = 0
        s.player.grounded = true
        s.player.meter = 0
        for (let i = 0; i < 8; i++) stepSim(s, IDLE)
        for (let i = 0; i < 15; i++) stepSim(s, { ...IDLE, jump: i < 5, jumpPressed: i === 0 })
        stepSim(s, { ...IDLE, jump: false, echoPressed: true })
        expect(s.echoPlacedThisStep, `gear ${g} press at 15 (${big ? 'Super' : 'small'}): places an Echo`).toBe(true)
        expect(castHoldsGate(s, d), `gear ${g} press at 15 (${big ? 'Super' : 'small'}): places an Echo that misses the gear`).toBe(false)
        expect(doorAt(s, d).open, `gate ${d} stays shut after the press at 15`).toBe(false)
      }
    }
  })

  it('gear 92 (roofed): tap 26 small and 15 Super; hold 5 gives 21 small and 14 Super', () => {
    expect(gearWindow(92, 107, 224, 1, false)).toEqual(range(1, 26))
    expect(gearWindow(92, 107, 224, 1, true)).toEqual(range(1, 15))
    expect(gearWindow(92, 107, 224, 5, false)).toEqual(range(1, 21))
    expect(gearWindow(92, 107, 224, 5, true)).toEqual(range(1, 14))
  })

  it('gear 134 (step 5, over the stream, on the real boat; Super from flag 117): the tap hop opens for 11..22; the high jump (hold 14) for 11..28', () => {
    expect(gearWindow134(1), 'tap hop from the boat').toEqual(range(11, 22))
    expect(gearWindow134(14), 'high jump from the boat').toEqual(range(11, 28))
  })

  it('gear 157 (step 6, on the deck): the tap hop opens for 1..26; the hold-5 hop 1..9 and 22..30 (small and Super)', () => {
    for (const big of [false, true]) {
      expect(gearWindow(157, 172, 192, 1, big), `gear 157 tap ${big ? 'Super' : 'small'}`).toEqual(range(1, 26))
      expect(gearWindow(157, 172, 192, 5, big), `gear 157 hold 5 ${big ? 'Super' : 'small'}`).toEqual([...range(1, 9), ...range(22, 30)])
    }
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
    const b = box(sim.player)
    juice.tick()
    juice.observe({
      inputDir: 0,
      grounded: sim.player.grounded,
      wasGrounded: sim.player.grounded,
      prevVy: 0,
      vx: sim.player.vx,
      vy: sim.player.vy,
      player: b,
      stomps: [],
      died: false,
      deathBox: b,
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
describe('B-2 gates: no pass by body, jump or around; no shut-in behind any gate or on the approach side after the Echo is gone', () => {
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

  it('the gear is more than a player width from its gate', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    for (const door of sim.switches.doors) {
      const sw = switchOf(sim.switches, door)!
      const gap = door.x >= sw.x + sw.w ? door.x - (sw.x + sw.w) : sw.x - (door.x + door.w)
      expect(gap, `gear ${sw.x / TILE} -> gate ${door.x / TILE}`).toBeGreaterThan(PLAYER_W)
    }
  })

  it('body presses the gear and runs for the gate in one run: the gate opens at the press, and the run never crosses it (small and Super)', () => {
    // Each gear, both sizes: Pip's own body presses the gear (standing on it, or hopping into it where
    // standing does not reach), the gate opens on that press, then he runs right for the gate in the same
    // run. He never gets past the gate's column and the gate is shut once he has left the gear.
    const floorCases: [number, number, number][] = [
      [8, 21, 224],
      [61, 76, 224],
      [92, 107, 224],
      [157, 172, 192],
    ]
    for (const [gear, gate, floor] of floorCases) {
      for (const big of [false, true]) {
        const s = mk(gear, big) as any
        s.enemies.enemies = []
        s.player.x = gear * TILE + 2
        s.player.y = floor - s.player.h
        s.player.vx = 0
        s.player.grounded = true
        s.player.meter = 0
        for (let i = 0; i < 8; i++) stepSim(s, IDLE)
        let pressed = bodyPresses(s, gate)
        // The roofed gear 92 for small Pip is out of reach standing: he hops into it.
        for (let f = 0; f < 40 && !pressed; f++) {
          stepSim(s, { ...IDLE, jump: true, jumpPressed: f === 0 })
          pressed = bodyPresses(s, gate)
        }
        expect(pressed, `gear ${gear} ${big ? 'Super' : 'small'}: his body presses the gear`).toBe(true)
        expect(doorAt(s, gate).open, `gate ${gate} opens on the body press`).toBe(true)
        let maxX = s.player.x
        for (let f = 0; f < 300 && s.deaths === 0; f++) {
          stepSim(s, { ...IDLE, right: true, sprint: true, jump: f % 50 < 40, jumpPressed: f % 50 === 0 })
          maxX = Math.max(maxX, s.player.x)
        }
        expect(maxX + PLAYER_W, `gate ${gate} ${big ? 'Super' : 'small'}: the body press and the run never cross the gate`).toBeLessThanOrEqual(gate * TILE)
        expect(doorAt(s, gate).open, `gate ${gate} ${big ? 'Super' : 'small'}: shut once he left the gear`).toBe(false)
      }
    }
    // Gear 134 is over the stream: the body presses it at the top of the hop from the real boat, then he
    // runs right off the boat; the gate 143 stays out of reach and shut.
    setSH(35)
    const q = new Pilot(mk(117), false)
    q.pause = 0
    q.to(px(77.8))
    boatFlush(q, 79)
    overDeck(q, 81, 83)
    const g = px(94)
    q.until('under gear', () => q.x >= g - 26, {}, 300)
    let pressed134 = false
    let f134 = 0
    q.until(
      'body press',
      () => {
        pressed134 = bodyPresses(q.s, 143)
        return pressed134
      },
      (i: number) => ({ right: q.x < g - 6, jump: true, jumpPressed: i === 0 }),
      60,
    )
    expect(pressed134, 'gear 134: his body presses the gear at the top of the hop').toBe(true)
    expect(doorAt(q.s, 143).open, 'gate 143 opens on the body press').toBe(true)
    let maxX134 = q.x
    for (let f = 0; f < 300 && q.s.deaths === 0; f++) {
      q.step({ right: true, sprint: true })
      maxX134 = Math.max(maxX134, q.x)
      f134++
    }
    expect(maxX134 + PLAYER_W, 'gate 143: the body press and the run never cross the gate').toBeLessThanOrEqual(143 * TILE)
    expect(doorAt(q.s, 143).open, 'gate 143 shut once he left the gear').toBe(false)
    void f134
  })

  it('a body press opens the gate only while he stands in the gear, and the gate shuts when he leaves', () => {
    // Gears 8, 61, 92 and 157: a Super standing on the gear presses it; a small hop presses it; the gate shuts on leaving.
    for (const [gear, gate, floor] of [[8, 21, 224], [61, 76, 224], [92, 107, 224], [157, 172, 192]] as const) {
      const s = mk(gear, true) as any
      s.enemies.enemies = []
      s.player.x = gear * TILE + 2
      s.player.y = floor - s.player.h
      s.player.vx = 0
      s.player.grounded = true
      for (let i = 0; i < 4; i++) stepSim(s, IDLE)
      expect(doorAt(s, gate).open, `gear ${gear} Super standing opens gate ${gate}`).toBe(true)
      for (let i = 0; i < 40; i++) stepSim(s, { ...IDLE, left: true })
      expect(doorAt(s, gate).open, `gate ${gate} shuts once he leaves gear ${gear}`).toBe(false)
    }
    // Gear 134 is over the stream: standing on the boat under it does not press it; a hop up does.
    setSH(35)
    const q = new Pilot(mk(117), false)
    q.pause = 0
    q.to(px(77.8))
    boatFlush(q, 79)
    overDeck(q, 81, 83)
    const g = px(94)
    q.until('under gear', () => q.x >= g - 26, {}, 300)
    expect(doorAt(q.s, 143).open, 'gear 134: standing on the boat under it does not press it').toBe(false)
    let opened = false
    q.until(
      'hop presses',
      () => {
        if (doorAt(q.s, 143).open) opened = true
        return opened
      },
      (i: number) => ({ right: q.x < g - 6, jump: true, jumpPressed: i === 0 }),
      50,
    )
    expect(opened, 'gear 134: a hop up presses it').toBe(true)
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

  it('no shut-in on the approach side after the Echo is gone: a real cast opens each gate, the Echo expires, then he walks back to the previous flag and the gate blocks the way forward', () => {
    // Each gate's own approach: the gear pressed by a real cast (a hop and C), the Echo left to expire
    // (the gate shuts), then from that reachable state, small Pip: holding right never crosses the gate
    // and the gate stays shut; holding left reaches the step's own flag (the way out is open).
    const castOnFloor = (gear: number, floor: number): any => {
      const s = mk(gear, false) as any
      s.enemies.enemies = []
      s.player.x = gear * TILE + 2
      s.player.y = floor - s.player.h
      s.player.vx = 0
      s.player.grounded = true
      s.player.meter = 0
      for (let i = 0; i < 8; i++) stepSim(s, IDLE)
      for (let i = 0; i < 5; i++) stepSim(s, { ...IDLE, jump: i < 1, jumpPressed: i === 0 })
      stepSim(s, { ...IDLE, jump: false, echoPressed: true })
      return s
    }
    const castOnBoat = (): any => {
      setSH(35)
      const q = new Pilot(mk(117), false)
      q.pause = 0
      q.to(px(77.8))
      boatFlush(q, 79)
      overDeck(q, 81, 83)
      const g = px(94)
      q.until('under gear', () => q.x >= g - 26, {}, 300)
      let k = 0
      q.until('hop4', () => k++ >= 14, (i: number) => ({ right: q.x < g - 6, jump: true, jumpPressed: i === 0 }))
      q.c({ jump: true })
      return q.s
    }
    const cases: [string, number, number, () => any][] = [
      ['gate 21', 21, 3, () => castOnFloor(8, 224)],
      ['gate 76', 76, 56, () => castOnFloor(61, 224)],
      ['gate 107', 107, 85, () => castOnFloor(92, 224)],
      ['gate 143', 143, 117, () => castOnBoat()],
      ['gate 172', 172, 147, () => castOnFloor(157, 192)],
    ]
    for (const [name, gate, prevFlag, make] of cases) {
      const s = make() as any
      expect(s.echoPlacedThisStep, `${name}: the cast placed an Echo`).toBe(true)
      expect(doorAt(s, gate).open, `${name}: the Echo holds the gate open`).toBe(true)
      let frames = 0
      while (s.field.echoes.length > 0 && frames < 600) {
        stepSim(s, IDLE)
        frames++
      }
      expect(s.field.echoes.length, `${name}: the Echo expired`).toBe(0)
      expect(s.deaths, `${name}: nobody died while the Echo ran out`).toBe(0)
      // He drops to his floor (or the water, under gear 134) from the vanished Echo that stood under his
      // feet at the cast: a few frames settle him, then his body is clear of the gear.
      for (let i = 0; i < 30; i++) stepSim(s, IDLE)
      expect(bodyPresses(s, gate), `${name}: his body is clear of the gear`).toBe(false)
      expect(doorAt(s, gate).open, `${name}: the gate shut with the Echo gone`).toBe(false)
      // Forward: the gate blocks him, never crossed, shut at the end.
      const right = cloneSim(s) as any
      let maxX = right.player.x
      for (let i = 0; i < 300 && right.deaths === 0; i++) {
        stepSim(right, { ...IDLE, right: true, sprint: true })
        maxX = Math.max(maxX, right.player.x)
      }
      expect(maxX + PLAYER_W, `${name}: the gate blocks the way forward`).toBeLessThanOrEqual(gate * TILE)
      expect(doorAt(right, gate).open, `${name}: the gate stays shut`).toBe(false)
      // Back: the way out is open to the step's own flag.
      const left = cloneSim(s) as any
      let minX = left.player.x
      for (let i = 0; i < 400 && left.deaths === 0; i++) {
        stepSim(left, { ...IDLE, left: true })
        minX = Math.min(minX, left.player.x)
      }
      expect(left.deaths, `${name}: no death on the way back`).toBe(0)
      expect(minX, `${name}: he walks back to the step's flag ${prevFlag}`).toBeLessThanOrEqual(prevFlag * TILE)
    }
  })

  it('no shut-in after a replaced or an eaten Echo: the gate shuts with the Echo gone and the way back is open', () => {
    // Replaced: three casts on the goggles' two-Echo budget (the third evicts the oldest): the first
    // holds gate 76 from gear 61; the second and third are placed away from the gear, and the third
    // evicts the first, so the gate shuts. Eaten: an Echo cast low over gear 157 (gate 172) holds it
    // until the Dream-Eater on the deck closes its ring and eats it (the Echo was gone in 29 frames,
    // not at its 360-frame expiry). From each state, small Pip: nobody died; holding right never
    // crosses the gate and the gate stays shut; holding left reaches the step's flag.
    const check = (name: string, s: any, gate: number, prevFlag: number): void => {
      for (let i = 0; i < 30; i++) stepSim(s, IDLE)
      expect(s.deaths, `${name}: nobody died`).toBe(0)
      expect(bodyPresses(s, gate), `${name}: his body is clear of the gear`).toBe(false)
      expect(doorAt(s, gate).open, `${name}: the gate shut with the Echo gone`).toBe(false)
      const right = cloneSim(s) as any
      let maxX = right.player.x
      for (let i = 0; i < 300 && right.deaths === 0; i++) {
        stepSim(right, { ...IDLE, right: true, sprint: true })
        maxX = Math.max(maxX, right.player.x)
      }
      expect(maxX + PLAYER_W, `${name}: the gate blocks the way forward`).toBeLessThanOrEqual(gate * TILE)
      expect(doorAt(right, gate).open, `${name}: the gate stays shut`).toBe(false)
      const left = cloneSim(s) as any
      let minX = left.player.x
      for (let i = 0; i < 400 && left.deaths === 0; i++) {
        stepSim(left, { ...IDLE, left: true })
        minX = Math.min(minX, left.player.x)
      }
      expect(left.deaths, `${name}: no death on the way back`).toBe(0)
      expect(minX, `${name}: he walks back to the step's flag ${prevFlag}`).toBeLessThanOrEqual(prevFlag * TILE)
    }
    // Replaced (gear 61 -> gate 76): the first Echo on the gear, then two casts away from it.
    {
      const s = mk(61, false) as any
      s.enemies.enemies = []
      s.player.x = 61 * TILE + 2
      s.player.y = 224 - s.player.h
      s.player.vx = 0
      s.player.grounded = true
      s.player.meter = 0
      for (let i = 0; i < 8; i++) stepSim(s, IDLE)
      const hopCast = (): void => {
        for (let i = 0; i < 5; i++) stepSim(s, { ...IDLE, jump: i < 1, jumpPressed: i === 0 })
        stepSim(s, { ...IDLE, jump: false, echoPressed: true })
      }
      const settleLeft = (x: number): void => {
        for (let i = 0; i < 200 && !(s.player.grounded && s.field.airCharges > 0 && s.player.x <= x); i++) stepSim(s, { ...IDLE, left: true })
      }
      hopCast()
      expect(doorAt(s, 76).open, 'replaced: the first Echo holds gate 76').toBe(true)
      settleLeft(59 * TILE)
      hopCast()
      expect(s.field.echoes.length, 'replaced: two Echoes live after the second cast').toBe(2)
      expect(doorAt(s, 76).open, 'replaced: gate 76 still open while the first Echo lives').toBe(true)
      settleLeft(56.5 * TILE)
      hopCast()
      expect(s.field.echoes.length, 'replaced: the third cast evicted the oldest (two live)').toBe(2)
      expect(doorAt(s, 76).open, 'replaced: gate 76 shuts when the oldest Echo is evicted').toBe(false)
      check('replaced Echo', s, 76, 56)
    }
    // Eaten (gear 157 -> gate 172): the Echo cast low over the gear is eaten by the Dream-Eater.
    {
      const s = mk(147, false) as any
      s.player.x = 157 * TILE + 2
      s.player.y = 192 - s.player.h
      s.player.vx = 0
      s.player.grounded = true
      s.player.meter = 0
      for (let i = 0; i < 8; i++) stepSim(s, IDLE)
      for (let i = 0; i < 4; i++) stepSim(s, { ...IDLE, jump: i < 1, jumpPressed: i === 0 })
      stepSim(s, { ...IDLE, jump: false, echoPressed: true })
      expect(s.echoPlacedThisStep, 'eaten: the cast placed an Echo').toBe(true)
      expect(doorAt(s, 172).open, 'eaten: the Echo holds gate 172').toBe(true)
      let f = 0
      for (; f < 400 && s.field.echoes.length > 0; f++) stepSim(s, { ...IDLE, left: f < 20 })
      expect(s.field.echoes.length, 'eaten: the Echo is gone').toBe(0)
      expect(f, `eaten: the Echo was eaten, not expired (${f} frames)`).toBeLessThan(200)
      expect(s.deaths, 'eaten: nobody died').toBe(0)
      expect(doorAt(s, 172).open, 'eaten: gate 172 shuts when the Echo is eaten').toBe(false)
      // He walks left off the deck, into the stream and ashore on the bank (142-152), clear of the
      // eater on the deck; then the same checks from there.
      for (let i = 0; i < 400 && !(s.player.grounded && s.player.x + PLAYER_W <= 153 * TILE); i++) stepSim(s, { ...IDLE, left: true })
      expect(s.player.x + PLAYER_W, 'eaten: ashore on the bank left of the stream').toBeLessThanOrEqual(153 * TILE)
      check('eaten Echo', s, 172, 147)
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 5b. Step 6's sign board: whole in 960x540 and 640x480 when Pip stands at the flag
// ---------------------------------------------------------------------------------------------------
describe('B-2 step 6 sign: the overstone board is whole in the picture at the flag', () => {
  it('standing at flag 147, the board at col 150 is whole in 960x540 (16:9) and 640x480 (4:3), small and Super', () => {
    setSH(35)
    for (const big of [false, true]) {
      const q = new Pilot(mk(147, big), big)
      q.pause = 0
      for (let i = 0; i < 90; i++) q.step()
      const cell = 150 * TILE + TILE / 2
      const left = cell - 22
      const right = cell + 22
      const top = 14 * TILE - 6 - 28
      const bottom = top + 28 + 6
      for (const cam of q.cams) {
        const name = cam.width === 299 ? '4:3' : '16:9'
        expect(cam.x, `${name} ${big ? 'Super' : 'small'}: board left in view`).toBeLessThanOrEqual(left)
        expect(cam.x + cam.width, `${name} ${big ? 'Super' : 'small'}: board right in view`).toBeGreaterThanOrEqual(right)
        expect(cam.y, `${name} ${big ? 'Super' : 'small'}: board top in view`).toBeLessThanOrEqual(top)
        expect(cam.y + VIEW_H, `${name} ${big ? 'Super' : 'small'}: board post in view`).toBeGreaterThanOrEqual(bottom)
      }
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 6. The eater wait: the eater stays in the 4:3 picture while Pip waits on the bank (up to 280 frames)
// ---------------------------------------------------------------------------------------------------
describe('B-2 step 6: the eater stays in the picture while Pip waits on the bank', () => {
  it('from every bank tile (cols 147..152) the whole eater is in the 4:3 view in every frame of its patrol, small and Super', () => {
    setSH(35)
    for (const big of [false, true]) {
      for (let c = 147; c <= 152; c++) {
        const q = new Pilot(mk(147, big), big)
        q.pause = 0
        const P = q.p
        P.x = c * TILE
        P.y = 14 * TILE - P.h
        P.vx = 0
        P.grounded = true
        for (let i = 0; i < 90; i++) q.step()
        let worst = 0
        for (let i = 0; i < 500; i++) {
          q.step()
          const e = q.s.enemies.enemies.find((z: any) => z.kind === 'dream-eater')
          expect(e, `bank col ${c} ${big ? 'Super' : 'small'} frame ${i}: the eater is on its deck`).toBeDefined()
          const cam = q.cams[0]!
          worst = Math.max(worst, cam.x - e.x, e.x + e.w - cam.x - cam.width, cam.y - e.y, e.y + e.h - cam.y - VIEW_H)
        }
        expect(worst, `bank col ${c} ${big ? 'Super' : 'small'}: the 4:3 view cuts the eater`).toBeLessThanOrEqual(0)
      }
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 7. The scripted clear: small (mixed) and Super, gear and gate whole in 4:3 and 16:9 at each cast
// ---------------------------------------------------------------------------------------------------
describe('B-2 scripted clear: the route reaches the bell small and Super', () => {
  function clear(big: boolean): { q: Pilot; frames: number; openings: { gear: number; gate: number; views: string[] }[] } {
    const q = new Pilot(mk(undefined, big), big)
    q.pause = 0
    const was = q.s.switches.doors.map(() => false)
    const openings: { gear: number; gate: number; views: string[] }[] = []
    q.onStep = () => {
      q.s.switches.doors.forEach((d: any, i: number) => {
        // The opening an Echo makes: the gate open and held by an Echo on its gear, not by Pip's body.
        const sw = switchOf(q.s.switches, d)!
        if (d.open && ghostPressesSwitch(sw, q.s.field.echoes) && !was[i]) {
          const g = sw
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
    expect(small.frames).toBe(2668)
    expect((small.frames / 60) * 1.889).toBeCloseTo(84.0, 1)
    const sup = clear(true)
    expect(sup.q.s.goalReached, 'Super: the bell').toBe(true)
    expect(sup.q.s.deaths, 'Super: no death').toBe(0)
    expect(sup.frames).toBe(2948)
    expect((sup.frames / 60) * 1.889).toBeCloseTo(92.8, 1)
    for (const c of [small, sup]) {
      const s = (c.frames / 60) * 1.889
      expect(s, 'the normal clear is between 60 and 95 s').toBeGreaterThanOrEqual(60)
      expect(s).toBeLessThanOrEqual(95)
    }
  })

  it('at each of the five casts that leave the gear held by an Echo the gear and its gate are whole in the picture, 4:3 and 16:9, small and Super', () => {
    for (const big of [false, true]) {
      const { openings } = clear(big)
      expect(openings.map((o) => `${o.gear}->${o.gate}`), `the five Echo openings (${big ? 'Super' : 'small'})`).toEqual([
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
