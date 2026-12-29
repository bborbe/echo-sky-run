// B-2 "The Sleeping Fountain" wears The Thirteenth Hour: the bonus world's look (the snow ground, the
// navy starry sky, the sleeping town behind the play layer, the sleeping fountain at the start) and
// its music (track thirteenth-hour). Gold stays for what is gold in World 5: the goal flag bakes in
// the Crown gold and the gears bake one step lighter (steelLight) so they read on the night sky. The
// streams show their current with arrows (right in '}' water, left in '{' water, step 7's turned
// stream too); the five gear-gate pairs get the cable; the decor stands in open stretches on the
// floor row, never behind a sign, a gear, a gate, a flag or the Dream-Eater, and no decor lantern
// could be taken for something to use.

import { beforeAll, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, setTier, stepSim } from '../../game/sim.ts'
import { levelDrawMeta } from '../../render/draw-meta.ts'
import { gateBent, gateCued, type GateCue } from '../../game/switches.ts'
import { artKitFor, type ThirteenthHourKit } from '../art-kit.ts'
import { decorPaintBoxes } from '../../render/art/thirteenth.ts'
import { findLevel } from '../catalogue.ts'
import { flagRules } from '../level-rules.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { TILE } from '../../physics/constants.ts'
import { CROWN_INK, INK, PRISM_PAINT, paletteFor, skyFor, THIRTEENTH_THEME } from '../../render/art/palette.ts'
import { drawPlates } from '../../render/plate-draw.ts'
import { LEVEL_META as B1_META } from './test-b-1.level.ts'
import { Juice } from '../../render/juice.ts'
import { WorldPainter, type WorldState } from '../../render/world.ts'
import { musicTrackFor } from '../../audio/score.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-2.level.ts'

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)
const kit = LEVEL_META.artKit as ThirteenthHourKit
const palette = paletteFor('test-b-2')
const sky = skyFor('test-b-2')

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const channel = (v: number): number => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}
function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

describe('B-2 wears the bonus world\'s look and its music', () => {
  it('declares The Thirteenth Hour kit and the thirteenth-hour track', () => {
    expect(LEVEL_META.artKit.name).toBe('thirteenth-hour')
    expect(artKitFor('test-b-2')?.name).toBe('thirteenth-hour')
    expect(LEVEL_META.music).toBe('thirteenth-hour')
    expect(musicTrackFor('test-b-2', LEVEL_META.music)).toBe('thirteenth-hour')
  })

  it('draws with the look\'s palette and sky: the navy night, the snow lip, the slate brass', () => {
    expect(palette.outline).toBe(THIRTEENTH_THEME.ink.outline)
    expect(palette.brass).toBe(THIRTEENTH_THEME.ink.brass)
    expect(palette.steelDeep).toBe(THIRTEENTH_THEME.ink.steelDeep)
    expect(sky.top).toBe(THIRTEENTH_THEME.sky.top)
    expect(sky.horizon).toBe(THIRTEENTH_THEME.sky.horizon)
    // No live level's look moves: 1-1 keeps the meadow look and its outline.
    expect(findLevel('1-1')?.artKit?.name).toBe('windmill-meadows')
    expect(paletteFor('1-1').outline).toBe(INK.outline)
    expect(paletteFor('1-1').brass).not.toBe(THIRTEENTH_THEME.ink.brass)
  })

  it('the decor stands in open stretches on the floor row 14, never behind a sign, a gear, a gate, a flag or the Dream-Eater, and no decor lantern', () => {
    const decor = kit.decor ?? []
    expect(decor.filter((d) => d.kind === 'belltower')).toHaveLength(1)
    expect(decor.filter((d) => d.kind === 'fountain')).toHaveLength(1)
    expect(decor.filter((d) => d.kind === 'house')).toHaveLength(4)
    expect(decor.filter((d) => d.kind === 'snowpine').length).toBeGreaterThanOrEqual(5)
    // No decor lantern: the only lamps a player sees are the ghost lamps.
    expect(decor.filter((d) => d.kind === 'lantern')).toHaveLength(0)
    // The play markers' painted boxes: the sign boards (44 px wide, 28 tall, bottom 6 px above the
    // floor), the gears, flags and the bell (16 x 16 at their tile), the gates (16 x 48), the deck
    // tiles and the Dream-Eater (its box on the deck).
    const sim = createSim(map, NO_ASSISTS, rules)
    // A marker's painted box; a flag's (16 x 48) carries its transparent top-right corner (its first four
    // rows end at x + 11), which a house's roof overhang may touch (houses 57 and 86 against flags 56 and 85).
    const markers: { name: string; x0: number; y0: number; x1: number; y1: number; corner?: { x0: number; y0: number; x1: number; y1: number } }[] = []
    for (const sg of LEVEL_META.signs ?? []) {
      const cx = sg.sign.col * TILE + TILE / 2
      const bottom = (sg.sign.row + 1) * TILE - 6
      markers.push({ name: `sign ${sg.sign.col}`, x0: cx - 22, y0: bottom - 28, x1: cx + 22, y1: bottom })
    }
    for (const sw of sim.switches.switches) markers.push({ name: `gear ${Math.round(sw.x / TILE)}`, x0: sw.x, y0: sw.y, x1: sw.x + sw.w, y1: sw.y + sw.h })
    for (const d of sim.switches.doors) markers.push({ name: `gate ${Math.round(d.x / TILE)}`, x0: d.x, y0: d.y, x1: d.x + d.w, y1: d.y + d.h })
    LEVEL_ROWS.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const ch = row[c]!
        if (ch === 'C' || ch === 'F') {
          const top = (r + 1) * TILE - 48
          markers.push({
            name: `${ch} ${c},${r}`,
            x0: c * TILE,
            y0: top,
            x1: c * TILE + TILE,
            y1: (r + 1) * TILE,
            corner: { x0: c * TILE + 12, y0: top, x1: c * TILE + TILE, y1: top + 4 },
          })
        }
        if (ch === 'S') markers.push({ name: `${ch} ${c},${r}`, x0: c * TILE, y0: r * TILE, x1: c * TILE + TILE, y1: r * TILE + TILE })
        if (ch === '=') markers.push({ name: `deck ${c},${r}`, x0: c * TILE, y0: r * TILE, x1: c * TILE + TILE, y1: r * TILE + TILE })
      }
    })
    for (const e of sim.enemies.enemies) if (e.kind === 'dream-eater') markers.push({ name: 'Dream-Eater', x0: e.x, y0: e.y, x1: e.x + e.w, y1: e.y + e.h })
    for (const d of decor) {
      const cols = d.kind === 'house' || d.kind === 'belltower' || d.kind === 'fountain' ? d.tiles : 1
      const need = Math.ceil(d.height / TILE)
      for (let c = d.col; c < d.col + cols; c++) {
        expect(tileAt(map, c, d.floorRow), `${d.kind} col ${c}: the floor row ${d.floorRow}`).toBe('#')
        for (let r = d.floorRow - need; r < d.floorRow; r++) {
          expect(tileAt(map, c, r), `${d.kind} col ${c} row ${r}: open air`).toBe('.')
          expect(isSolid(tileAt(map, c, r)), `${d.kind} col ${c} row ${r}: not solid`).toBe(false)
        }
      }
      // The painted footprint (the snowpine's boughs reach up to 65 px, the roofs overhang 4 px each
      // side) never overlaps a play marker's painted box.
      for (const box of decorPaintBoxes(d)) {
        for (const m of markers) {
          const ox0 = Math.max(box.x0, m.x0)
          const ox1 = Math.min(box.x1, m.x1)
          const oy0 = Math.max(box.y0, m.y0)
          const oy1 = Math.min(box.y1, m.y1)
          if (ox0 >= ox1 || oy0 >= oy1) continue
          const inCorner = m.corner !== undefined && ox0 >= m.corner.x0 && ox1 <= m.corner.x1 && oy0 >= m.corner.y0 && oy1 <= m.corner.y1
          expect(inCorner, `${d.kind} at col ${d.col} (painted x ${box.x0}..${box.x1 - 1}, y ${box.y0}..${box.y1 - 1}) overlaps ${m.name} (x ${m.x0}..${m.x1 - 1}, y ${m.y0}..${m.y1 - 1})${m.corner !== undefined ? ' — only its transparent top-right corner is allowed' : ''}`).toBe(true)
        }
      }
    }
  })

  it('the sleeping fountain that gives the level its name: one, in the open stretch at the start, drawing only', () => {
    const fountains = (kit.decor ?? []).filter((d) => d.kind === 'fountain')
    expect(fountains).toHaveLength(1)
    const f = fountains[0] as { kind: string; col: number; tiles: number; floorRow: number }
    expect(f.col).toBe(11)
    expect(f.floorRow).toBe(14)
    // Before the first gate (21) and the first gear (8) is left of it: an open stretch, drawing only.
    const firstGate = Math.min(...createSim(map, NO_ASSISTS, rules).switches.doors.map((d) => Math.round(d.x / TILE)))
    expect(f.col + f.tiles).toBeLessThan(firstGate)
    for (let c = f.col; c < f.col + f.tiles; c++) {
      for (let r = 0; r < 14; r++) expect(['.', '#', '}'].includes(tileAt(map, c, r)), `fountain col ${c} row ${r}: no play tile`).toBe(true)
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// The World 5 gold: the pixels really baked for B-2
// ---------------------------------------------------------------------------------------------------
describe('The Thirteenth Hour\'s look keeps the World 5 gold: the pixels the painter bakes for B-2', () => {
  type Fake = { width: number; height: number; pixels: Map<string, string>; getContext: () => CanvasRenderingContext2D }
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => {
        const pixels = new Map<string, string>()
        const st = { fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1 }
        const target: Record<string, unknown> = {
          fillRect: (x: number, y: number, w: number, h: number): void => {
            if (w === 1 && h === 1) pixels.set(`${x},${y}`, String(st.fillStyle))
          },
          createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
          getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
          createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
          createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
        }
        const ctx = new Proxy(target, {
          get: (o, k) =>
            k === 'fillStyle' ? st.fillStyle : k === 'strokeStyle' ? st.strokeStyle : k === 'globalAlpha' ? st.globalAlpha : k === 'lineWidth' ? st.lineWidth : k in o ? o[k as string] : (): void => {},
          set: (_o, k, v) => {
            if (k === 'fillStyle') st.fillStyle = String(v)
            else if (k === 'strokeStyle') st.strokeStyle = String(v)
            else if (k === 'globalAlpha') st.globalAlpha = Number(v)
            else if (k === 'lineWidth') st.lineWidth = Number(v)
            return true
          },
        }) as unknown as CanvasRenderingContext2D
        const fake: Fake = { width: 0, height: 0, pixels, getContext: () => ctx }
        return fake
      },
    }
  })
  const atlasOf = (painter: WorldPainter): Map<string, { right: HTMLCanvasElement[] }> =>
    (painter as unknown as { atlas: Map<string, { right: HTMLCanvasElement[] }> }).atlas
  const coloursOf = (canvas: HTMLCanvasElement | Fake): Set<string> => new Set(((canvas as unknown) as Fake).pixels.values())

  it('the goal flag bakes in the World 5 gold and the gear one step lighter (steelLight), both readable on the night sky', () => {
    const atlas = atlasOf(new WorldPainter(palette, kit))
    const golds = [CROWN_INK.brass, CROWN_INK.brassLight, CROWN_INK.brassDark]
    const flag = atlas.get('goal-flag')!.right[0]! as unknown as Fake
    const flagColours = coloursOf(flag)
    expect(flag.pixels.size, 'goal-flag has pixels').toBeGreaterThan(10)
    expect(golds.some((g) => flagColours.has(g)), `goal-flag wears the World 5 gold: ${[...flagColours].join(' ')}`).toBe(true)
    expect(flagColours.has(THIRTEENTH_THEME.ink.brass!), 'goal-flag is not the look\'s slate brass').toBe(false)
    const gear = atlas.get('echo-switch')!.right[0]! as unknown as Fake
    const gearColours = coloursOf(gear)
    expect(gearColours.has(palette.steelLight), 'the lighter gear body and rim').toBe(true)
    expect(gearColours.has(palette.steelMid), 'not the slate steelMid').toBe(false)
    expect(gearColours.has(palette.steelPale), 'the pale inner rim').toBe(true)
    // Readable on the night sky: the gold flag and the lighter gear.
    expect(contrast(palette.steelLight, sky.mid), 'steelLight on the night sky').toBeGreaterThanOrEqual(3)
    expect(contrast(CROWN_INK.brass, sky.mid), 'the gold on the night sky').toBeGreaterThanOrEqual(3)
  })

  it('a live look bakes them in its own palette, unchanged: the plain goal flag is still the plain gold', () => {
    const atlas = atlasOf(new WorldPainter(INK))
    const colours = coloursOf(atlas.get('goal-flag')!.right[0]!)
    expect(colours.has(INK.brass), 'the plain goal flag keeps the plain gold').toBe(true)
    expect(colours.has(CROWN_INK.brass), 'not the World 5 gold').toBe(false)
    const gear = coloursOf(atlas.get('echo-switch')!.right[0]!)
    expect(gear.has(INK.steelMid), 'the plain gear keeps its steelMid').toBe(true)
  })
})

// ---------------------------------------------------------------------------------------------------
// The streams: water with its current arrows
// ---------------------------------------------------------------------------------------------------
describe('the streams show their current in the look: arrows in the water, right for \'}\' and left for \'{\'', () => {
  type Rect = { x: number; y: number; w: number; h: number; style: string; alpha: number }
  beforeAll(() => {
    const silent = new Proxy(
      {
        createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
        createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
      },
      { get: (o, key) => (key in o ? (o as Record<string | symbol, unknown>)[key] : (): void => {}) },
    )
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => silent }),
    }
  })
  let shared: WorldPainter | null = null
  const painter = (): WorldPainter => (shared ??= new WorldPainter(palette, kit))

  /** Paint one frame of the world around col `col`, row 14-15, and collect the rects the water cell's arrows draw. */
  function arrows(col: number, row: number, frames: number): { cream: Rect[]; water: Rect | undefined; rim: Rect | undefined } {
    const rects: Rect[] = []
    const ctx = new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        globalAlpha: 1,
        lineWidth: 1,
        fillRect: (x: number, y: number, w: number, h: number): void => {
          rects.push({
            x,
            y,
            w,
            h,
            style: String((ctx as unknown as { fillStyle: string }).fillStyle),
            alpha: Number((ctx as unknown as { globalAlpha: number }).globalAlpha),
          })
        },
        createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
        createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
      },
      { get: (o, key) => (key in o ? (o as Record<string | symbol, unknown>)[key] : (): void => {}), set: (o, k, v) => ((o as Record<string | symbol, unknown>)[k] = v, true) },
    ) as unknown as CanvasRenderingContext2D
    const sim = createSim(map, NO_ASSISTS, rules)
    const state: WorldState = {
      map: sim.map,
      player: sim.player,
      prevX: sim.player.x,
      prevY: sim.player.y,
      echoes: [],
      enemies: sim.enemies.enemies,
      mushrooms: [],
      switches: sim.switches,
      nimbus: sim.nimbus,
      props: sim.props,
      frames,
      usedBlocks: sim.usedBlocks,
      tick: frames,
      alpha: 1,
      power: sim.power,
      invuln: 0,
      checkpointClaimed: false,
      respawnX: 0,
      pose: 'idle',
      poseFrame: 0,
      facing: 1,
      juice: new Juice(),
      glassCases: [],
      signs: LEVEL_META.signs,
    } as unknown as WorldState
    const camX = col * TILE - 200
    const camY = row * TILE - 120
    painter().draw(ctx, 960, camX, camY, state)
    const x0 = col * TILE
    const y0 = row * TILE
    const inCell = (r: Rect): boolean => r.x >= x0 && r.x + r.w <= x0 + TILE && r.y >= y0 && r.y + r.h <= y0 + TILE
    // The arrow heads are the bright cream rects (alpha 0.9); the faint tail rects (0.54, 0.27) are not counted.
    const cream = rects.filter((r) => inCell(r) && r.style === palette.cream && r.alpha === 0.9)
    const water = rects.find((r) => r.x === x0 && r.y === y0 && r.w === TILE && r.h === TILE && r.style === palette.echo && r.alpha === 0.4)
    const rim = rects.find((r) => r.x === x0 && r.y === y0 && r.w === TILE && r.h === 1 && r.style === palette.echoRim)
    return { cream, water, rim }
  }
  /** The arrow head's column: the tallest cream rect (the head's 5 px column). */
  const tip = (rects: readonly Rect[]): number => {
    const tall = Math.max(...rects.map((r) => r.h))
    return rects.find((r) => r.h === tall)!.x
  }

  it('a \'}\' stream cell (step 2, col 40, row 14) is water with arrows that move right', () => {
    expect(tileAt(map, 40, 14)).toBe('}')
    const a = arrows(40, 14, 10)
    const b = arrows(40, 14, 11)
    expect(a.water, 'the water fill: echo at 0.4 over the cell').toBeDefined()
    expect(a.rim, 'the top rim').toBeDefined()
    expect(a.cream.length, 'arrow pixels in the cell').toBeGreaterThan(0)
    expect(tip(b.cream), 'the arrow head moves one pixel right with the frame').toBe(tip(a.cream) + 1)
  })

  it('step 7\'s turned stream cell (col 184, row 14) is water with arrows that move left', () => {
    expect(tileAt(map, 184, 14)).toBe('{')
    const a = arrows(184, 14, 10)
    const b = arrows(184, 14, 11)
    expect(a.water, 'the water fill: echo at 0.4 over the cell').toBeDefined()
    expect(a.rim, 'the top rim').toBeDefined()
    expect(a.cream.length, 'arrow pixels in the cell').toBeGreaterThan(0)
    expect(tip(b.cream), 'the arrow head moves one pixel left with the frame').toBe(tip(a.cream) - 1)
  })
})

// ---------------------------------------------------------------------------------------------------
// The gear-gate cables
// ---------------------------------------------------------------------------------------------------
describe('the five gear-gate pairs are cued: each declared pair is a gear and its gate, and only those five', () => {
  it('gateCued is true for the five declared pairs and false for every other door', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    const cues = LEVEL_META.gateCues
    expect(cues).toHaveLength(5)
    const sim2 = createSim(map, NO_ASSISTS, flagRules({ ...LEVEL_META, gateCues: undefined } as never))
    for (const c of cues) {
      const sw = sim.switches.switches.find((s) => Math.round(s.x / TILE) === c.switchCol)
      const door = sim.switches.doors.find((d) => Math.round(d.x / TILE) === c.gateCol)
      expect(sw, `gear at ${c.switchCol}`).toBeDefined()
      expect(door, `gate at ${c.gateCol}`).toBeDefined()
      expect(gateCued(sim.switches, door!, rules), `the cable from gear ${c.switchCol} to gate ${c.gateCol}`).toBe(true)
      const doorNoCue = sim2.switches.doors.find((d) => Math.round(d.x / TILE) === c.gateCol)!
      expect(gateCued(sim2.switches, doorNoCue, flagRules({ ...LEVEL_META, gateCues: undefined } as never)), `gate ${c.gateCol} without the cue`).toBe(false)
    }
  })

  it('the painted cable ends on the gate\'s box: 61-76 runs straight into its side, the other four bend along the wall to the gate\'s edge, at rest, pressed and on the flash', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    type Rect = { x: number; y: number; w: number; h: number; style: string; alpha: number }
    const capture = (lit: boolean, flashF: number | null): Rect[] => {
      const rects: Rect[] = []
      const ctx = new Proxy(
        {
          fillStyle: '',
          strokeStyle: '',
          globalAlpha: 1,
          lineWidth: 1,
          fillRect: (x: number, y: number, w: number, h: number): void => {
            rects.push({ x, y, w, h, style: String((ctx as unknown as { fillStyle: string }).fillStyle), alpha: Number((ctx as unknown as { globalAlpha: number }).globalAlpha) })
          },
        },
        { get: (o, key) => (key in o ? (o as Record<string | symbol, unknown>)[key] : (): void => {}), set: (o, k, v) => ((o as Record<string | symbol, unknown>)[k] = v, true) },
      ) as unknown as CanvasRenderingContext2D
      drawPlates(
        ctx,
        sim.switches,
        () => lit,
        palette,
        () => flashF,
        (d) => gateCued(sim.switches, d, rules),
        (d) => gateBent(sim.switches, d, rules),
      )
      return rects
    }
    const cases = [
      { lit: false, flashF: null, ink: PRISM_PAINT.cyanDeep, what: 'at rest' },
      { lit: true, flashF: null, ink: PRISM_PAINT.waterLit, what: 'pressed' },
      { lit: false, flashF: 0, ink: palette.white, what: 'on the flash' },
    ] as const
    const cues = LEVEL_META.gateCues as readonly GateCue[]
    for (const c of cues) {
      const door = sim.switches.doors.find((d) => Math.round(d.x / TILE) === c.gateCol)!
      const bent = gateBent(sim.switches, door, rules)
      expect(bent, `gate ${c.gateCol} bends: ${c.bend === true}`).toBe(c.bend === true)
      for (const k of cases) {
        const rects = capture(k.lit, k.flashF)
        const cable = rects.filter((r) => r.style === palette.outline || r.style === k.ink)
        const inCol = cable.filter((r) => r.x <= door.x + door.w && r.x + r.w >= door.x)
        const line = inCol.filter((r) => r.style === k.ink)
        expect(line.length, `gate ${c.gateCol} ${k.what}: the cable's line in the gate's column`).toBeGreaterThan(0)
        if (bent) {
          // The vertical run: 2 px wide on the gate's centre column, its lit end exactly on the gate's edge.
          const v = line.find((r) => r.w === 2)!
          expect(v, `gate ${c.gateCol} ${k.what}: the vertical run`).toBeDefined()
          expect(v.x).toBe(door.x + Math.floor(door.w / 2) - 1)
          const endsAtEdge = v.y === door.y + door.h || v.y + v.h === door.y
          expect(endsAtEdge, `gate ${c.gateCol} ${k.what}: the vertical run ends at the gate's edge (y ${v.y}..${v.y + v.h - 1}, gate y ${door.y}..${door.y + door.h - 1})`).toBe(true)
          // The outline closes the end: it overlaps the gate's box.
          const outline = inCol.find((r) => r.style === palette.outline && r.w === 4)!
          expect(outline, `gate ${c.gateCol} ${k.what}: the vertical outline`).toBeDefined()
          expect(outline.y < door.y + door.h && outline.y + outline.h > door.y, `gate ${c.gateCol} ${k.what}: the outline meets the gate's box`).toBe(true)
        } else {
          // Straight: the horizontal run ends on the gate's side, its row inside the gate's box.
          const h = line.find((r) => r.h === 2)!
          expect(h, `gate ${c.gateCol} ${k.what}: the straight run`).toBeDefined()
          expect(h.x + h.w === door.x || h.x === door.x + door.w, `gate ${c.gateCol} ${k.what}: the run ends on the gate's side (x ${h.x}..${h.x + h.w - 1}, gate x ${door.x}..${door.x + door.w - 1})`).toBe(true)
          expect(h.y >= door.y && h.y + h.h <= door.y + door.h, `gate ${c.gateCol} ${k.what}: the run's row inside the gate's box`).toBe(true)
        }
      }
    }
    // No live level or B-1 changes: their cues declare no bend, and their cables stay straight.
    const b1 = (B1_META.gateCues ?? []) as readonly GateCue[]
    expect(b1).toHaveLength(1)
    expect(b1.every((q) => q.bend === undefined), 'B-1 declares no bent cable').toBe(true)
    for (const id of ['5-1', '5-2', '5-3', '5-4']) expect(findLevel(id)?.gateCues ?? []).toHaveLength(0)
  })
})

describe('B-2\'s gate cables flash in the frame the gear is pressed and the gate opens (gateFlashOnPress)', () => {
  it('declares gateFlashOnPress; gear 8 opens gate 21 and the door records the frame it opened, no shut frame', () => {
    expect(levelDrawMeta('test-b-2').gateFlashOnPress).toBe(true)
    const sim = createSim(map, NO_ASSISTS, rules) as any
    sim.enemies.enemies = []
    sim.player.x = 8 * TILE + 2
    sim.player.y = 224 - sim.player.h
    sim.player.vx = 0
    sim.player.grounded = true
    setTier(sim, 'super')
    const door = sim.switches.doors.find((d: any) => d.x === 21 * TILE)
    expect(door, 'gate 21').toBeDefined()
    expect(door.openF, 'no open frame before the press').toBeUndefined()
    const idle = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    for (let i = 0; i < 8 && !door.open; i++) stepSim(sim, idle)
    expect(door.open, 'the gate opens on the gear').toBe(true)
    expect(typeof door.openF, 'the open frame is recorded').toBe('number')
    expect(door.openF, 'the open frame is at most the current frame').toBeLessThanOrEqual(sim.frames)
    expect(door.shutF, 'no shut frame yet').toBeUndefined()
  })
})
