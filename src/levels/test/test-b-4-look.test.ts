// B-4 "The Thirteenth Hour": the plain room's drawing-only marks from the review and the player's
// list (points 1, 2, 4 and 6), painted through the real WorldPainter:
//   - the two shoulder lamps of the last hole (cols 137 and 139): dark while the blade is in,
//     blinking in the sparks, bright while it is out;
//   - the four gear-gate cables (72-78, 115-122, 138-143 and 138-145): dim unpressed, lit on the gear;
//   - the Echo's plank outline on the shaft floor (col 92, row 16);
//   - the faint wheel outline of a three-tile blade while it warns (the belt blade at 119-121).
// Every one is declared by the room's drawing metadata only, and no other level declares it.

import { beforeAll, describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { flagRules } from '../level-rules.ts'
import { gateBent, gateCued } from '../../game/switches.ts'
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { TEST_ROOMS } from '../test-rooms.ts'
import { levelDrawMeta } from '../../render/draw-meta.ts'
import { levelMapSource } from '../../render/level-map.ts'
import { previewSourceForRows } from '../../render/preview.ts'
import { INK, PRISM_PAINT } from '../../render/art/palette.ts'
import { PLATE_WIRE_DIM } from '../../render/plate-draw.ts'
import { WorldPainter } from '../../render/world.ts'
import { GATE_CUES, HOLE_LAMPS, LEVEL_META, LEVEL_ROWS, ROOM_PICTURES, SIGNS } from './test-b-4.level.ts'

const rules = flagRules(LEVEL_META as never)

type Rect = { x: number; y: number; w: number; h: number; style: string; alpha: number }

/** A recording 2d context: every filled rect with its ink and alpha at the call. */
function record(state: any, camX: number, camY: number, viewW = 480): Rect[] {
  const rects: Rect[] = []
  const target: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    lineWidth: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      rects.push({ x, y, w, h, style: String(target.fillStyle), alpha: Number(target.globalAlpha) })
    },
    drawImage: (): void => {},
  }
  const ctx = new Proxy(target, {
    get: (o, k) => (k in o ? o[k as string] : (): void => {}),
    set: (o, k, v) => {
      o[k as string] = v
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  new WorldPainter(INK).draw(ctx, viewW, camX, camY, state)
  return rects
}

function drawState(frames: number, extra: { signs?: boolean; roomPictures?: boolean; holeLamps?: boolean; sawOutline?: boolean } = {}): any {
  const source = previewSourceForRows(LEVEL_ROWS, rules, {
    signs: extra.signs === true ? SIGNS : undefined,
    roomPictures: extra.roomPictures === true ? ROOM_PICTURES : undefined,
    holeLamps: extra.holeLamps === true ? HOLE_LAMPS : undefined,
    sawWarningOutline: extra.sawOutline === true,
  })
  return { ...source.state, frames }
}

const inBox = (r: Rect, x: number, y: number, w: number, h: number): boolean => r.x >= x && r.x < x + w && r.y >= y && r.y < y + h

beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => (): void => {}, set: () => true }) }),
  }
})

describe('B-4 drawing metadata: the lamps, the plank outline, the cables and the warning outline are this room\'s alone', () => {
  it('reaches the draw meta, the map preview and the room list; no other level or room declares the lamps, and only B-3 the warning outline', () => {
    const meta = levelDrawMeta('test-b-4')
    expect(meta.holeLamps).toEqual(HOLE_LAMPS)
    expect(meta.sawWarningOutline).toBe(true)
    expect(meta.roomPictures).toEqual(ROOM_PICTURES)
    for (const level of [...LEVEL_CATALOGUE, ...TEST_ROOMS]) {
      if (level.id === 'test-b-4' || level.id === 'B-4') continue
      const m = levelDrawMeta(level.id)
      expect(m.holeLamps, `${level.id} declares no shoulder lamps`).toBeUndefined()
      // B-3 wears the same blade warning outline as B-4; no other level or room declares it.
      if (level.id !== 'test-b-3' && level.id !== 'B-3') expect(m.sawWarningOutline, `${level.id} declares no warning outline`).toBeUndefined()
    }
    const mapSource = levelMapSource('test-b-4')!
    expect(mapSource.state.holeLamps).toEqual(HOLE_LAMPS)
    expect(mapSource.state.sawWarningOutline).toBe(true)
    expect(mapSource.state.roomPictures).toEqual(ROOM_PICTURES)
    expect(mapSource.state.gateCues).toEqual(GATE_CUES)
    const preview = previewSourceForRows(LEVEL_ROWS, rules, { roomPictures: ROOM_PICTURES, holeLamps: HOLE_LAMPS, sawWarningOutline: true })
    expect(preview.state.holeLamps).toEqual(HOLE_LAMPS)
    expect(preview.state.sawWarningOutline).toBe(true)
    expect(preview.state.roomPictures).toEqual(ROOM_PICTURES)
    expect(preview.state.gateCues).toEqual(GATE_CUES)
  })

  it('the four gear-gate pairs are cued and bent; every gate door of the room is cued', () => {
    expect(rules.gateCues).toEqual(GATE_CUES)
    const s = previewSourceForRows(LEVEL_ROWS, rules, {}).state
    expect(s.switches.doors.length).toBe(8)
    for (const door of s.switches.doors) {
      expect(gateCued(s.switches, door, { gateCues: GATE_CUES }), `door at ${door.x / TILE}`).toBe(true)
      expect(gateBent(s.switches, door, { gateCues: GATE_CUES }), `door at ${door.x / TILE} bends`).toBe(true)
    }
  })
})

describe('B-4 shoulder lamps at cols 137 and 139: bright while out, dark while in, blinking in the sparks', () => {
  const lampBoxes = [
    { x: 137 * TILE + 1, y: 16 * TILE - 11, w: 12, h: 12 },
    { x: 139 * TILE + 1, y: 16 * TILE - 11, w: 12, h: 12 },
  ]
  const inLamps = (rects: Rect[], style: string): number =>
    rects.filter((r) => r.style === style && lampBoxes.some((b) => inBox(r, b.x, b.y, b.w, b.h))).length

  it('frame 10 (blade out): both lamps bright; frame 80 (blade in): both dark; frames 135 and 141 (sparks): blinking, one bright and one dark', () => {
    const camX = 130 * TILE
    const camY = 128
    const out = record(drawState(10, { holeLamps: true }), camX, camY)
    expect(inLamps(out, INK.white), 'out: white light on both lamps').toBeGreaterThanOrEqual(2)
    expect(inLamps(out, INK.amber), 'out: amber light on both lamps').toBeGreaterThanOrEqual(2)
    const inside = record(drawState(80, { holeLamps: true }), camX, camY)
    expect(inLamps(inside, INK.white), 'in: no white light').toBe(0)
    expect(inLamps(inside, INK.amber), 'in: no amber light').toBe(0)
    expect(inLamps(inside, INK.steelDeep), 'in: the glass is dark').toBeGreaterThanOrEqual(2)
    const blinkOn = record(drawState(135, { holeLamps: true }), camX, camY)
    const blinkOff = record(drawState(141, { holeLamps: true }), camX, camY)
    expect(inLamps(blinkOn, INK.white), 'frame 135: lit blink').toBeGreaterThanOrEqual(2)
    expect(inLamps(blinkOff, INK.white), 'frame 141: dark blink').toBe(0)
    expect(inLamps(blinkOff, INK.steelDeep), 'frame 141: dark glass').toBeGreaterThanOrEqual(2)
  })

  it('reduced motion holds the sparks steady (frame 141 stays lit), and a state without holeLamps draws no lamp', () => {
    const state = drawState(141, { holeLamps: true })
    state.juice.reducedMotion = true
    const steady = record(state, 130 * TILE, 128)
    expect(inLamps(steady, INK.white), 'reduced motion: steady warning light').toBeGreaterThanOrEqual(2)
    const none = record(drawState(10), 130 * TILE, 128)
    expect(inLamps(none, INK.white), 'no lamps declared: none drawn').toBe(0)
    expect(inLamps(none, INK.steelDeep), 'no lamps declared: no dark lamp').toBe(0)
  })
})

describe('B-4 shaft floor mark: the Echo\'s plank outline lies on the floor at col 92, row 16', () => {
  it('drawn in the Echo\'s pale blue on the shaft floor; absent when the room declares no roomPictures', () => {
    const camX = 80 * TILE
    const camY = 128
    const rects = record(drawState(0, { roomPictures: true }), camX, camY)
    const mark = rects.filter((r) => (r.style === INK.echoEdge || r.style === INK.echo) && r.x >= 1462 && r.x <= 1498 && r.y >= 250 && r.y <= 258)
    expect(mark.filter((r) => r.style === INK.echoEdge).length, 'the dark edge dashes').toBeGreaterThan(4)
    expect(mark.filter((r) => r.style === INK.echo).length, 'the pale blue dashes').toBeGreaterThan(4)
    // The outline is 32 px wide: its ends reach 1464 and 1495.
    expect(Math.min(...mark.map((r) => r.x))).toBeLessThanOrEqual(1464)
    expect(Math.max(...mark.map((r) => r.x + r.w))).toBeGreaterThanOrEqual(1496)
    const none = record(drawState(0), camX, camY)
    expect(none.filter((r) => (r.style === INK.echoEdge || r.style === INK.echo) && r.x >= 1462 && r.x <= 1498 && r.y >= 250 && r.y <= 258)).toEqual([])
  })
})

describe('B-4 cables: each gear lights a cable to its gate (72-78, 115-122, 138-143 and 138-145)', () => {
  const cases: { name: string; gear: { col: number; row: number }; gate: number; camX: number; camY: number; horizontal: [number, number, number] }[] = [
    { name: '72->78', gear: { col: 72, row: 17 }, gate: 78, camX: 1100, camY: 120, horizontal: [1168, 279, 89] },
    { name: '115->122', gear: { col: 115, row: 22 }, gate: 122, camX: 1820, camY: 150, horizontal: [1856, 359, 105] },
    { name: '138->143', gear: { col: 138, row: 17 }, gate: 143, camX: 2190, camY: 120, horizontal: [2224, 279, 73] },
    { name: '138->145', gear: { col: 138, row: 17 }, gate: 145, camX: 2190, camY: 120, horizontal: [2224, 279, 105] },
  ]
  it.each(cases)('$name: dim with no one on the gear, lit while he stands on it; the run ends at the gate column', ({ name, gear, gate, camX, camY, horizontal }) => {
    const [hx, hy, hw] = horizontal
    const dim = record(drawState(0), camX, camY)
    const dimRun = dim.find((r) => r.style === PRISM_PAINT.cyanDeep && r.x === hx && r.y === hy && r.w === hw && r.h === 2)
    expect(dimRun, `${name}: the dim cable run`).toBeDefined()
    expect(dimRun!.alpha).toBeCloseTo(PLATE_WIRE_DIM, 5)
    // The bent cable turns at the gate's centre column and reaches the gate's edge (vertical 2 px line).
    const cx = gate * TILE + TILE / 2
    expect(dim.some((r) => r.style === PRISM_PAINT.cyanDeep && r.x === cx - 1 && r.w === 2), `${name}: the vertical run on the gate`).toBe(true)
    // Stand on the gear: the cable lights.
    const litState = drawState(0)
    litState.player.x = gear.col * TILE + 2
    litState.player.y = (gear.row + 1) * TILE - litState.player.h
    litState.player.grounded = true
    const lit = record(litState, camX, camY)
    const litRun = lit.find((r) => r.style === PRISM_PAINT.waterLit && r.x === hx && r.y === hy && r.w === hw && r.h === 2)
    expect(litRun, `${name}: the lit cable run`).toBeDefined()
    expect(litRun!.alpha).toBe(1)
    expect(lit.some((r) => r.style === PRISM_PAINT.waterLit && r.x === cx - 1 && r.w === 2), `${name}: the lit vertical run`).toBe(true)
  })
})

describe('B-4 tall blade warning outline: the three-tile wheel\'s faint circle in the sparks (point 6)', () => {
  it('the belt blade at 119-121 draws its wheel outline in the warning frames only; the small blade at 138 draws none; without the flag none', () => {
    const camX = 110 * TILE
    const camY = 120
    const box = { x: 119 * TILE, y: 13 * TILE, w: 48, h: 48 }
    const outlineDots = (rects: Rect[]): number =>
      rects.filter((r) => r.style === INK.amber && r.w === 2 && r.h === 2 && inBox(r, box.x - 1, box.y - 1, box.w + 2, box.h + 2)).length
    const outlineRims = (rects: Rect[]): number =>
      rects.filter((r) => r.style === INK.outline && r.w === 4 && r.h === 4 && inBox(r, box.x - 3, box.y - 3, box.w + 6, box.h + 6)).length
    const warning = record(drawState(140, { sawOutline: true }), camX, camY)
    expect(outlineDots(warning), 'warning: the two-pixel wheel outline is drawn').toBeGreaterThan(20)
    expect(outlineRims(warning), 'warning: every dot has its darker rim').toBe(outlineDots(warning))
    const out = record(drawState(10, { sawOutline: true }), camX, camY)
    expect(outlineDots(out), 'out: no warning outline').toBe(0)
    const inside = record(drawState(80, { sawOutline: true }), camX, camY)
    expect(outlineDots(inside), 'in: no warning outline').toBe(0)
    const off = record(drawState(140), camX, camY)
    expect(outlineDots(off), 'without the flag: no outline').toBe(0)
    // The one-tile blade at 138,17 is not outlined.
    const small = record(drawState(140, { sawOutline: true }), 2180, 200)
    const smallBox = { x: 138 * TILE, y: 17 * TILE, w: 16, h: 16 }
    expect(small.filter((r) => r.style === INK.amber && r.w === 2 && r.h === 2 && inBox(r, smallBox.x - 1, smallBox.y - 1, 18, 18)).length, 'small blade: no outline').toBe(0)
  })
})
