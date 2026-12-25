// The plain look's pendulum picture, drawn with a recording context so every mark is a fact:
//   - the worn strip stays on the floor on both passes, with the launch arrow bright only while the
//     rightward pass can still strike a standing Pip on it;
//   - the guide lights stand on the ledge's wall and the lip is marked at the near top corner;
//   - the bob wears an arrow in its travel direction;
//   - a carrier bob marks both drop points, lighting the one a carried ghost is headed for;
//   - the pendulum room's sign is the two-panel picture (ball throws the fox up; fox on the ghost beside the ledge),
//     and 4b's sign keeps only the second half (ball, one arrow, Chaser) with the lure shown in the room.

import { beforeAll, describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_W } from '../echo/echo.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { pendulumDropPoints } from '../game/pendulum.ts'
import { flagRules } from '../levels/level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from '../levels/test/test-5-3.level.ts'
import { LEVEL_META as LEVEL_META_54, LEVEL_ROWS as LEVEL_ROWS_54 } from '../levels/test/test-5-4.level.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK, type InkName } from './art/palette.ts'
import { Juice } from './juice.ts'
import { pictureArrow } from './picture-arrow.ts'
import { WorldPainter, type WorldState } from './world.ts'

interface Fill {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly ink: InkName
  readonly alpha: number
}
interface Arc {
  readonly x: number
  readonly y: number
  readonly r: number
  readonly ink: InkName
  readonly stroke: InkName
  readonly alpha: number
}

let fills: Fill[] = []
let arcs: Arc[] = []

function context(): CanvasRenderingContext2D {
  let fill = ''
  let stroke = ''
  let alpha = 1
  const byHex = new Map<string, InkName>(Object.entries(INK).map(([k, v]) => [v, k as InkName]))
  const ink = (): InkName => byHex.get(fill.toUpperCase()) ?? ('outline' as InkName)
  const strokeInk = (): InkName => byHex.get(stroke.toUpperCase()) ?? ('outline' as InkName)
  const target: Record<string, unknown> = {
    get fillStyle() {
      return fill
    },
    set fillStyle(v: string) {
      fill = String(v)
    },
    get strokeStyle() {
      return stroke
    },
    set strokeStyle(v: string) {
      stroke = String(v)
    },
    get globalAlpha() {
      return alpha
    },
    set globalAlpha(v: number) {
      alpha = v
    },
    fillRect: (x: number, y: number, w: number, h: number): void => {
      fills.push({ x, y, w, h, ink: ink(), alpha })
    },
    beginPath: (): void => {},
    arc: (x: number, y: number, r: number): void => {
      arcs.push({ x, y, r, ink: ink(), stroke: strokeInk(), alpha })
    },
    fill: (): void => {},
    stroke: (): void => {},
    moveTo: (): void => {},
    lineTo: (): void => {},
    createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  }
  return new Proxy(target, { get: (o, key) => (key in o ? o[key as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
}

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)
const map54 = parseLevel(LEVEL_ROWS_54)
const rules54 = flagRules(LEVEL_META_54 as never)
let painter: WorldPainter | null = null

function paint(frames: number, camX: number, camY: number, echoes: readonly object[] = []): void {
  fills = []
  arcs = []
  const sim: SimState = createSim(map, NO_ASSISTS, rules)
  const state: WorldState = {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: echoes as never,
    enemies: [],
    mushrooms: [],
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames,
    usedBlocks: sim.usedBlocks,
    tick: 0,
    alpha: 1,
    power: sim.power,
    invuln: 0,
    checkpointClaimed: false,
    respawnX: 0,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    juice: new Juice(),
    echoRooms: sim.rules.echoRooms,
    echoRoom: 0,
    pendulums: sim.pendulums,
    throwStrips: LEVEL_META.throwStrips,
  }
  ;(painter ??= new WorldPainter(INK)).draw(context(), 398, camX, camY, state)
}

/** Paint the 5-4 room: the step 2 jump picture, the miss mark, the lamp hint, the room and the lamp ghost's state by hand. */
function paint54(
  frames: number,
  camX: number,
  camY: number,
  o: {
    echoRoom?: number
    lampGhost?: 'home' | 'carried' | 'out'
    echoMiss?: { x: number; y: number; t: number }
    lampHint?: boolean
    refusal?: { cue: number; text: string }
    enemies?: readonly import('../game/enemies.ts').Enemy[]
    gazeDeckOnly?: boolean
  } = {},
): void {
  fills = []
  arcs = []
  const sim: SimState = createSim(map54, NO_ASSISTS, rules54)
  const juice = new Juice()
  if (o.refusal !== undefined) {
    juice.refusedCue = o.refusal.cue
    juice.refusedText = o.refusal.text
  }
  const state: WorldState = {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: [],
    enemies: o.enemies ?? [],
    mushrooms: [],
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames,
    usedBlocks: sim.usedBlocks,
    tick: 0,
    alpha: 1,
    power: sim.power,
    invuln: 0,
    checkpointClaimed: false,
    respawnX: 0,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    juice,
    echoRooms: sim.rules.echoRooms,
    echoRoom: o.echoRoom ?? 1,
    lampGhost: o.lampGhost ?? 'carried',
    jumpStrips: LEVEL_META_54.jumpStrips,
    launchStrips: LEVEL_META_54.launchStrips,
    echoMiss: o.echoMiss,
    lampHint: o.lampHint,
    gazeDeckOnly: o.gazeDeckOnly,
  }
  ;(painter ??= new WorldPainter(INK)).draw(context(), 398, camX, camY, state)
}

const fillsOf = (ink: InkName, x0: number, x1: number, y0: number, y1: number): Fill[] =>
  fills.filter((f) => f.ink === ink && f.x >= x0 && f.x + f.w <= x1 + 1 && f.y >= y0 && f.y + f.h <= y1 + 1)

describe('the plain look of the pendulum', () => {
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
    }
  })

  it('keeps the worn strip on cols 54-57 on both passes, with the one launch arrow lit only while the rightward pass can strike the strip', () => {
    for (const frame of [40, 100]) {
      paint(frame, 800, 560)
      // The strip: a bright brass band on the floor top (y 768), the four tiles of cols 54-57.
      const band = fills.filter((f) => f.ink === 'brassLight' && f.y === 48 * TILE - 3 && f.x === 54 * TILE && f.w === 4 * TILE)
      expect(band, `frame ${frame}: the permanent 4-tile strip`).toHaveLength(1)
      // One arrow in the middle of the strip (10 x 10 px, about the fox's size): bright when launchable, dim otherwise.
      const lit = [...fillsOf('white', 888, 904, 746, 764), ...fillsOf('echoRim', 888, 904, 746, 764)]
      const dim = fillsOf('steelLight', 888, 904, 746, 764)
      if (frame === 40) {
        expect(lit.length, 'frame 40: the rightward pass lights the launch arrow').toBeGreaterThan(20)
        expect(dim.length, 'frame 40: the dim arrow is painted over').toBe(0)
      } else {
        expect(lit.length, 'frame 100: the return pass leaves the launch arrow dim').toBe(0)
        expect(dim.length, 'frame 100: the dim arrow is still drawn').toBeGreaterThan(20)
      }
    }
  })

  it('keeps test-5-3\'s own throw arrow exactly as on master: 37 px in a 10 x 10 box at (891, 750), not the thicker 5-4 arrow', () => {
    // The old throw arrow: head 28 px (white when lit), shaft 9 px (echoRim), a shadow under each (outline),
    // its box the 10 x 10 at (891, 750). The 5-4 arrow (16 x 16 at (888, 747)) would add 81 px and lift
    // the head to row 749; none of that may appear on 5-3's strip.
    paint(40, 800, 560)
    const box = (ink: InkName): Fill[] => fillsOf(ink, 891, 902, 750, 761)
    expect(box('white').length, 'frame 40: the lit head, 28 px').toBe(28)
    expect(box('echoRim').length, 'frame 40: the lit shaft, 9 px').toBe(9)
    expect(box('outline').length, 'frame 40: one shadow per arrow px, 37').toBe(37)
    expect(fills.filter((f) => f.x === 897 && f.y === 749).length, 'no 5-4 arrow px above the old box').toBe(0)
    expect(fills.filter((f) => f.x === 888 && f.y === 762).length, 'no 5-4 arrow px below the old box').toBe(0)
    expect(fills.filter((f) => f.x === 903 && f.y === 747).length, 'no 5-4 arrow px right of the old box').toBe(0)
    paint(100, 800, 560)
    expect(box('steelLight').length, 'frame 100: the dim arrow, 37 px').toBe(37)
    expect(box('white').length, 'frame 100: no lit head').toBe(0)
    expect(box('echoRim').length, 'frame 100: no lit shaft').toBe(0)
  })

  it('marks the lip at col 65 row 37 and stands three guide lights on its wall at rows 40, 43, 46', () => {
    paint(0, 800, 560)
    const lx = 65 * TILE
    const ly = 37 * TILE
    expect(fillsOf('white', lx, lx + 3 * TILE, ly - 2, ly - 1).length, 'the lip top edge').toBeGreaterThan(0)
    expect(fillsOf('echoRim', lx, lx + 2, ly, ly + 3 * TILE).length, 'the lip left face').toBeGreaterThan(0)
    for (const row of [40, 43, 46]) {
      const light = arcs.filter((a) => a.ink === 'echoRim' && a.r === 3 && Math.abs(a.x - (lx + 6)) < 0.01 && Math.abs(a.y - (row * TILE + 8)) < 0.01)
      expect(light, `guide light at row ${row}`).toHaveLength(1)
    }
  })

  it('draws the two-panel throw sign at room 2: the ball throws the fox up, then the fox on the ghost beside the ledge', () => {
    const sign = { col: 45, row: 47 }
    const boardW = 44
    const boardH = 42
    const left = sign.col * TILE + TILE / 2 - boardW / 2
    const top = (sign.row + 1) * TILE - 6 - boardH
    paint(0, left - 40, top - 20)
    expect(fills.some((f) => f.ink === 'outline' && f.x === left && f.y === top && f.w === boardW && f.h === boardH), `sign at ${sign.col},${sign.row}`).toBe(true)
    const px = left + (boardW - 24) / 2
    const py = top + 15
    // Top panel: the brass ball (a bright disc with a dark outline) and the fox above-right.
    expect(arcs.some((a) => a.ink === 'brassLight' && a.r === 3.4 && a.x === px + 6.5 && a.y === py + 7.5), `ball at ${sign.col},${sign.row}`).toBe(true)
    // Bottom panel: the Echo's platform, the fox on it and the solid ledge with its bright lip.
    expect(fills.some((f) => f.ink === 'echoEdge' && f.x === px + 1 && f.y === py + 20 && f.w === 12 && f.h === 3), `platform at ${sign.col},${sign.row}`).toBe(true)
    expect(fills.some((f) => f.ink === 'white' && f.x === px + 19 && f.y === py + 14 && f.w === 2 && f.h === 2), `ledge lip at ${sign.col},${sign.row}`).toBe(true)
  })

  it('draws 4b\'s lure sign: the second half only — the ball, one right arrow, the Chaser', () => {
    const sign = { col: 123, row: 37 }
    const boardW = 56
    const boardH = 51
    const left = sign.col * TILE + TILE / 2 - boardW / 2
    const top = (sign.row + 1) * TILE - 6 - boardH
    paint(0, left - 40, top - 20)
    expect(fills.some((f) => f.ink === 'outline' && f.x === left && f.y === top && f.w === boardW && f.h === boardH), `sign at ${sign.col},${sign.row}`).toBe(true)
    const px = left + (boardW - 52) / 2
    const py = top + 15
    // The pendulum's iron ball, the one right arrow, and the Royal Chaser at the right.
    expect(arcs.some((a) => a.ink === 'steelLight' && a.r === 5.5 && a.x === px + 8 && a.y === py + 15), 'the pendulum ball').toBe(true)
    expect(fills.some((f) => f.ink === 'echoRim' && f.x === px + 15 && f.y === py + 14 && f.w === 8 && f.h === 2), 'the right arrow shaft').toBe(true)
    expect(fills.some((f) => f.ink === 'echoRim' && f.x === px + 29 && f.y === py + 14 && f.w === 1 && f.h === 2), 'the right arrow tip').toBe(true)
    expect(fills.some((f) => f.ink === 'outline' && f.x === px + 31 && f.y === py + 18 && f.w === 20 && f.h === 10), 'the Chaser').toBe(true)
    expect(fills.some((f) => f.ink === 'capRed' && f.x === px + 36 && f.y === py + 21 && f.w === 2 && f.h === 2), 'the Chaser eye').toBe(true)
  })

  it('points the bob arrow the way it is going, and no badge rides on the smooth bob', () => {
    // Step 3's bob at its lowest (frame 40): centre (904, 744).
    paint(40, 800, 560)
    const right = fillsOf('white', 900, 908, 740, 748)
    expect(right.length, 'frame 40: the arrow points right').toBeGreaterThan(0)
    // A right-pointing arrow fills more on the right of the centre than the left.
    expect(right.some((f) => f.x + f.w >= 907), 'the right arrow reaches right of centre').toBe(true)
    // Nothing above the bob: the smooth bob carries no crossed-out hook badge.
    expect(fillsOf('capRed', 890, 918, 700, 730).length, 'no red badge above the bob').toBe(0)
    expect(fillsOf('panel', 890, 918, 700, 730).length, 'no dark plate above the bob').toBe(0)
    paint(120, 800, 560)
    const left = fillsOf('white', 900, 908, 740, 748)
    expect(left.length, 'frame 120: the arrow points left').toBeGreaterThan(0)
    expect(left.some((f) => f.x <= 902), 'the left arrow reaches left of centre').toBe(true)
  })

  it('marks both drop points of a carrier bob and lights the one the carried ghost is headed for; the smooth bob marks none', () => {
    // Step 1's bob: pivot (232, 584). Both drop points are clear of solid tiles.
    const drops = pendulumDropPoints({ x: 232, y: 584 })
    paint(0, 0, 560)
    const dim = (drop: { x: number; y: number }): Fill[] => fillsOf('echoRim', drop.x - 2, drop.x + ECHO_W + 2, drop.y - 4, drop.y + ECHO_H + 5)
    expect(dim(drops.left).length, 'step 1: the left drop pad').toBeGreaterThan(0)
    expect(dim(drops.right).length, 'step 1: the right drop pad').toBeGreaterThan(0)
    expect(fillsOf('white', drops.left.x, drops.left.x + ECHO_W, drops.left.y - 6, drops.left.y + 8).length, 'no drop lit without a ghost').toBe(0)
    // A ghost picked up right of the pivot hangs left (-1) and is headed for the left drop.
    const carried = { x: drops.left.x, y: drops.left.y, w: ECHO_W, h: ECHO_H, life: 200, pendulumSide: -1, pendulumPivotX: 232, pendulumPivotY: 584, pendulumReleaseAt: 0, pendulumTaken: true }
    paint(0, 0, 560, [carried])
    expect(fillsOf('white', drops.left.x, drops.left.x + ECHO_W, drops.left.y - 6, drops.left.y + 8).length, 'the selected left drop lights').toBeGreaterThan(3)
    expect(fillsOf('white', drops.right.x, drops.right.x + ECHO_W, drops.right.y - 6, drops.right.y + 8).length, 'the other drop stays dim').toBe(0)
    // Step 3's smooth bob marks no drop points at all.
    const smooth = pendulumDropPoints({ x: 904, y: 616 })
    paint(0, 740, 660)
    expect(fillsOf('echoRim', smooth.left.x - 2, smooth.left.x + ECHO_W + 2, smooth.left.y - 4, smooth.left.y + ECHO_H + 5).length, 'smooth bob: no left drop pad').toBe(0)
    expect(fillsOf('echoRim', smooth.right.x - 2, smooth.right.x + ECHO_W + 2, smooth.right.y - 4, smooth.right.y + ECHO_H + 5).length, 'smooth bob: no right drop pad').toBe(0)
  })

  it('draws the smooth bob passing through a ghost: a bright ring round the ghost it is crossing', () => {
    // Step 3's bob at its lowest (frame 40) overlaps a ghost left at (888, 728).
    const ghost = { x: 888, y: 728, w: ECHO_W, h: ECHO_H, life: 200 }
    paint(40, 800, 560, [ghost])
    expect(arcs.some((a) => a.stroke === 'echoRim' && a.r === 19 && Math.abs(a.x - (888 + ECHO_W / 2)) < 0.01 && Math.abs(a.y - (728 + ECHO_H / 2)) < 0.01), 'the pass-through ring').toBe(true)
  })

  it('draws 4b the same way: strip cols 139-141, lip at col 145 row 34, guide lights at rows 37, 40, 43, and no drop pad (both drops blocked)', () => {
    paint(40, 2100, 520)
    expect(fills.filter((f) => f.ink === 'brassLight' && f.y === 44 * TILE - 3 && f.x === 139 * TILE && f.w === 3 * TILE), 'the 3-tile strip').toHaveLength(1)
    const lx = 145 * TILE
    expect(fillsOf('white', lx, lx + 3 * TILE, 34 * TILE - 2, 34 * TILE - 1).length, '4b lip top').toBeGreaterThan(0)
    for (const row of [37, 40, 43]) {
      expect(arcs.filter((a) => a.ink === 'echoRim' && a.r === 3 && Math.abs(a.x - (lx + 6)) < 0.01 && Math.abs(a.y - (row * TILE + 8)) < 0.01), `4b guide light at row ${row}`).toHaveLength(1)
    }
    // 4b's left drop overlaps the deck at col 133 row 39 and its right drop lies inside the ledge wall: no pads.
    const drops = pendulumDropPoints({ x: 140 * TILE + 8, y: 34 * TILE + 8 })
    paint(0, 2080, 520)
    expect(fillsOf('echoRim', drops.left.x - 2, drops.left.x + ECHO_W + 2, drops.left.y - 4, drops.left.y + ECHO_H + 5).length, '4b left drop blocked').toBe(0)
    expect(fillsOf('echoRim', drops.right.x - 2, drops.right.x + ECHO_W + 2, drops.right.y - 4, drops.right.y + ECHO_H + 5).length, '4b right drop inside the wall').toBe(0)
  })
})

describe('the picture arrows are one clear drawing: a thick shaft and a wide head', () => {
  it('the right arrow is a 16 x 12 arrow: a 4-px shaft (7 px long) and a head 12 px tall at its base, 9 px long', () => {
    const right = pictureArrow('right')
    expect([right.w, right.h]).toEqual([16, 12])
    const shaft = right.cells.filter(([, , head]) => !head)
    const head = right.cells.filter(([, , head]) => head)
    // Shaft: rows 4..7, columns 0..6.
    expect([...new Set(shaft.map(([, y]) => y))].sort((a, b) => a - b)).toEqual([4, 5, 6, 7])
    expect([Math.min(...shaft.map(([x]) => x)), Math.max(...shaft.map(([x]) => x))]).toEqual([0, 6])
    // Head: 12 px tall at its base (column 7, rows 0..11), tapering to the tip at column 15.
    expect(head.filter(([x]) => x === 7).map(([, y]) => y).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    expect(Math.max(...head.map(([x]) => x))).toBe(15)
    expect(head.filter(([x]) => x === 15).map(([, y]) => y)).toEqual([5, 6])
    // The left arrow is the same drawing mirrored.
    const left = pictureArrow('left')
    expect(left.cells.length).toBe(right.cells.length)
    expect(left.cells.some(([x, y, h]) => x === 0 && y === 5 && h)).toBe(true)
    expect(left.cells.some(([x, y, h]) => x === 15 && y === 5 && !h)).toBe(true)
  })

  it('the up-right arrow is a 16 x 16 arrow: a 4-px diagonal shaft and a wide head (12 px base) at the top-right', () => {
    const up = pictureArrow('up-right')
    expect([up.w, up.h]).toEqual([16, 16])
    const shaft = up.cells.filter(([, , head]) => !head)
    const head = up.cells.filter(([, , head]) => head)
    // The shaft's bottom row is 4 px wide (columns 0..3), running up the diagonal to the head's base.
    expect(shaft.filter(([, y]) => y === 15).map(([x]) => x).sort((a, b) => a - b)).toEqual([0, 1, 2, 3])
    // The head's base line (x - y = -1) is 9 cells, about 12 px long, from (3,4) to (11,12); the tip is (15,0).
    expect(head.filter(([x, y]) => x - y === -1).length).toBeGreaterThanOrEqual(9)
    expect(head.some(([x, y]) => x === 15 && y === 0)).toBe(true)
    expect(head.length).toBeGreaterThan(shaft.length)
  })
})

describe('the plain look of 5-4 step 2’s jump picture', () => {
  const X0 = 47 * TILE
  const W = 7 * TILE
  const FLOOR = 36 * TILE
  // The arrow's box: 16 x 12 centred on the strip (x 800..815) and 5 px above the floor (y 559..570).
  const ARROW = [800, 816, 556, 572] as const

  it('keeps the worn strip on cols 47-53 and lights the right arrow only while Pip is in the room with the ghost in hand', () => {
    paint54(0, 700, 400, { echoRoom: 1, lampGhost: 'carried' })
    // The strip: a bright brass band on the floor top (y 576), the seven tiles of cols 47-53.
    const band = fills.filter((f) => f.ink === 'brassLight' && f.y === FLOOR - 3 && f.x === X0 && f.w === W)
    expect(band, 'the permanent 7-tile strip').toHaveLength(1)
    // The arrow: white head and echoRim shaft, bright with the ghost in hand in room 1.
    const lit = [...fillsOf('white', ...ARROW), ...fillsOf('echoRim', ...ARROW)]
    expect(lit.length, 'ghost in hand in room 1: the arrow is bright').toBeGreaterThan(20)
    expect(fillsOf('steelLight', ...ARROW).length, 'ghost in hand: no dim arrow').toBe(0)
    // The head is on the right: bright cells reach the arrow's right end.
    expect(lit.some((f) => f.x + f.w >= 815), 'the arrow points right').toBe(true)
    // Dim otherwise: the lamp's ghost still home, the ghost out, or Pip in another room.
    for (const [echoRoom, lampGhost] of [[1, 'home'], [1, 'out'], [0, 'carried']] as const) {
      paint54(0, 700, 400, { echoRoom, lampGhost })
      expect(fillsOf('white', ...ARROW).length + fillsOf('echoRim', ...ARROW).length, `room ${echoRoom}, lamp ${lampGhost}: no bright arrow`).toBe(0)
      expect(fillsOf('steelLight', ...ARROW).length, `room ${echoRoom}, lamp ${lampGhost}: the dim arrow is drawn`).toBeGreaterThan(20)
      // The strip stays on the floor either way.
      expect(fills.filter((f) => f.ink === 'brassLight' && f.y === FLOOR - 3 && f.x === X0 && f.w === W), 'the strip stays').toHaveLength(1)
    }
  })
})

describe('the plain look of the lamp hint', () => {
  it('draws a bright pulsing ring round the lit lamp of the current room while the hint applies, and none otherwise', () => {
    // The lamp at col 49 row 36: its glass head sits at (792, 552) at frame 0 (bob 0); the hint's ring has radius 13.
    const ring = (): boolean => arcs.some((a) => a.stroke === 'echoRim' && a.r === 13 && Math.abs(a.x - 792) < 0.01 && Math.abs(a.y - 552) < 0.01)
    paint54(0, 700, 400, { echoRoom: 1, lampGhost: 'home', lampHint: true })
    expect(ring(), 'the hint ring round the lamp').toBe(true)
    paint54(0, 700, 400, { echoRoom: 1, lampGhost: 'home', lampHint: false })
    expect(ring(), 'no ring without the hint').toBe(false)
    // The ring pulses: its alpha differs over the frames (unless reduced motion).
    paint54(0, 700, 400, { echoRoom: 1, lampGhost: 'home', lampHint: true })
    const a0 = arcs.find((a) => a.stroke === 'echoRim' && a.r === 13)!
    paint54(2, 700, 400, { echoRoom: 1, lampGhost: 'home', lampHint: true })
    const a2 = arcs.find((a) => a.stroke === 'echoRim' && a.r === 13)!
    expect(a0.alpha).not.toBe(a2.alpha)
  })
})

describe('the plain look of the crown launch mark (step 5)', () => {
  it('keeps the worn strip on cols 179..181 and lights its right arrow only in the 32 f after the strike at the left end', () => {
    const x0 = 179 * TILE
    const w = 3 * TILE
    const floorY = 17 * TILE
    const lit = (): number => [...fillsOf('white', x0 + 4, x0 + w - 4, floorY - 22, floorY - 4), ...fillsOf('echoRim', x0 + 4, x0 + w - 4, floorY - 22, floorY - 4)].length
    const dim = (): number => fillsOf('steelLight', x0 + 4, x0 + w - 4, floorY - 22, floorY - 4).length
    for (const frame of [0, 16, 32]) {
      paint54(frame, 2700, 100)
      const band = fills.filter((f) => f.ink === 'brassLight' && f.y === floorY - 3 && f.x === x0 && f.w === w)
      expect(band, `frame ${frame}: the permanent 3-tile strip`).toHaveLength(1)
      expect(lit(), `frame ${frame}: the arrow is lit in the window`).toBeGreaterThan(20)
      expect(dim(), `frame ${frame}: the dim arrow is painted over`).toBe(0)
    }
    for (const frame of [33, 40, 100, 159]) {
      paint54(frame, 2700, 100)
      expect(lit(), `frame ${frame}: the arrow is dim outside the window`).toBe(0)
      expect(dim(), `frame ${frame}: the dim arrow is still drawn`).toBeGreaterThan(20)
    }
  })
})

describe('the plain look of the refusal bubble', () => {
  it('paints the slime-only plate refusal ONLY THE SLIME over Pip while its cue is up, and nothing without it', () => {
    const refuse = (): Fill[] => fills.filter((f) => f.ink === 'refuse')
    paint54(0, 700, 400, { echoRoom: 2, refusal: { cue: 72, text: 'ONLY THE SLIME' } })
    expect(refuse().length, 'the bubble border is painted').toBeGreaterThan(0)
    expect(refuse()[0]!.w, 'the bubble is as wide as the text').toBeGreaterThan(40)
    paint54(0, 700, 400, { echoRoom: 2 })
    expect(refuse().length, 'no bubble without a cue').toBe(0)
  })
})

describe('the plain look of 5-4 step 2’s miss mark', () => {
  // Where the ghost was when the Chaser caught Pip: the low moving ghost at (880, 552).
  const MISS = { x: 880, y: 552 }

  it('lifts the chaser gaze only onto a deck: under thick rock the eyes stay over his head, not inside the rock', () => {
    // The step 2 chaser sits in the hall under the room 2 bank's rock (cols 65..75, rows 28..33 at col 68:
    // six solid tiles). Its gaze must stay in the hall's air just over his head (y 552..555), not be lifted
    // into the rock (the old lift put it at y 507, four tiles under the bank's surface).
    const sim = createSim(map54, NO_ASSISTS, rules54)
    const chaser = sim.enemies.enemies.find((e) => e.kind === 'royal-chaser' && e.x < 1100)!
    expect(chaser, 'the step 2 chaser').toBeDefined()
    expect([chaser.x, chaser.y]).toEqual([976, 556])
    const cx = chaser.x + chaser.w / 2
    // The hall in view: cols 50..74, rows 22..36. With 5-4's deck-only lift the eyes stay over his head.
    paint54(0, 800, 360, { enemies: [chaser], gazeDeckOnly: true })
    const eyes = fills.filter((f) => f.ink === 'capRed' && f.x >= cx - 8 && f.x <= cx + 8 && f.y >= chaser.y - 8 && f.y <= chaser.y + 4)
    expect(eyes.length, 'the gaze in the hall air over his head').toBe(2)
    expect(eyes.every((f) => f.y === chaser.y - 4), 'gaze y = his top - 4').toBe(true)
    expect(fills.filter((f) => f.ink === 'capRed' && f.x >= cx - 8 && f.x <= cx + 8 && f.y >= 490 && f.y <= 530).length, 'no eyes inside the rock').toBe(0)
    // Without the opt-in (every other level): master's lift, two tiles up the rock as before.
    paint54(0, 800, 360, { enemies: [chaser] })
    const old = fills.filter((f) => f.ink === 'capRed' && f.x >= cx - 8 && f.x <= cx + 8 && f.y >= 490 && f.y <= 530)
    expect(old.map((f) => f.y), 'master lift: y = (topRow - 2) * 16 - 5 = 507').toEqual([507, 507])
  })

  it('culls the 5-4 strips and the miss mark by the view: a camera far from them draws none of their pixels', () => {
    // The opening room's view (cols 0..24, rows 25..39): the jump strip (cols 47..53), the crown's launch
    // strip (cols 179..181) and the miss mark at (880, 552) all lie outside it.
    paint54(0, 0, 400)
    expect(fills.filter((f) => f.ink === 'brassLight' && f.x === 47 * TILE && f.y === 36 * TILE - 3).length, 'the jump strip off screen').toBe(0)
    expect(fills.filter((f) => f.ink === 'brassLight' && f.x === 179 * TILE && f.y === 17 * TILE - 3).length, 'the launch strip off screen').toBe(0)
    expect(fills.filter((f) => f.ink === 'white' && f.y >= 17 * TILE - 20 && f.y <= 17 * TILE && f.x >= 179 * TILE && f.x <= 182 * TILE).length, 'no launch arrow off screen').toBe(0)
    paint54(0, 0, 0, { echoMiss: { x: 880, y: 552, t: 0.1 } })
    expect(fills.filter((f) => f.ink === 'echo' && f.x >= 880 && f.x <= 912 && f.y >= 536 && f.y <= 552).length, 'the miss mark off screen').toBe(0)
    expect(arcs.filter((a) => a.stroke === 'echoRim' && a.r === 17).length, 'no miss ring off screen').toBe(0)
    // The same strips and the mark in view draw as before.
    paint54(0, 740, 400)
    expect(fills.filter((f) => f.ink === 'brassLight' && f.x === 47 * TILE && f.y === 36 * TILE - 3).length, 'the jump strip in view').toBe(1)
    paint54(0, 2800, 120)
    expect(fills.filter((f) => f.ink === 'brassLight' && f.x === 179 * TILE && f.y === 17 * TILE - 3).length, 'the launch strip in view').toBe(1)
    paint54(0, 700, 400, { echoMiss: { x: 880, y: 552, t: 0.1 } })
    expect(fills.filter((f) => f.ink === 'echo' && f.x >= 880 && f.x <= 912 && f.y >= 536 && f.y <= 552).length, 'the miss mark in view').toBeGreaterThan(0)
  })

  it('draws the ghost outline, its dashed platform and a ring where the ghost was, holding bright then fading', () => {
    paint54(0, 700, 400, { echoMiss: { ...MISS, t: 0.1 } })
    // The ghost outline (11 x 10) floating over the spot, in the Echo's light blue.
    const ghost = fillsOf('echo', MISS.x, MISS.x + 32, MISS.y - 16, MISS.y)
    expect(ghost.length, 'the ghost outline over the spot').toBeGreaterThan(20)
    // The dashed platform: four bright 4-px dashes along the top (y 551) and four along the bottom (y 556) of the 32 x 4 box.
    const top = fillsOf('echoRim', MISS.x, MISS.x + 32, MISS.y - 2, MISS.y)
    const bottom = fillsOf('echoRim', MISS.x, MISS.x + 32, MISS.y + 3, MISS.y + 5)
    expect(top.map((f) => [f.x, f.w, f.h])).toEqual([[880, 4, 1], [888, 4, 1], [896, 4, 1], [904, 4, 1]])
    expect(bottom.map((f) => [f.x, f.w, f.h])).toEqual([[880, 4, 1], [888, 4, 1], [896, 4, 1], [904, 4, 1]])
    // The bright ring round the mark: radius 17 round (896, 546).
    expect(
      arcs.some((a) => a.stroke === 'echoRim' && a.r === 17 && Math.abs(a.x - (MISS.x + 16)) < 0.01 && Math.abs(a.y - (MISS.y - 6)) < 0.01),
      'the ring round the mark',
    ).toBe(true)
    // Bright early, faded late, gone at t = 1.
    const early = ghost.map((f) => f.alpha)
    expect(Math.max(...early), 'bright at the start').toBe(1)
    paint54(0, 700, 400, { echoMiss: { ...MISS, t: 0.9 } })
    const late = fillsOf('echo', MISS.x, MISS.x + 32, MISS.y - 16, MISS.y)
    expect(late.length, 'still drawn late').toBe(ghost.length)
    expect(Math.max(...late.map((f) => f.alpha)), 'faded late').toBeLessThan(0.4)
    paint54(0, 700, 400, { echoMiss: { ...MISS, t: 1 } })
    expect(fillsOf('echo', MISS.x, MISS.x + 32, MISS.y - 16, MISS.y).length, 'gone at t = 1').toBe(0)
    expect(arcs.some((a) => a.r === 17), 'no ring at t = 1').toBe(false)
  })
})
