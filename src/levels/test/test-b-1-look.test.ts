// B-1 wears The Thirteenth Hour: the bonus world's look (the snow ground, the navy starry sky, the
// sleeping town behind the play layer) and its music (track thirteenth-hour). The two glass cases have
// a dark inside so the golden Royal Beetle and its spikes stand out; the play elements (the gate, the
// gear, the cable, the lamps) stay readable in the look's palette, in 4:3 and 16:9, small and Super.

import { beforeAll, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, setTier, stepSim } from '../../game/sim.ts'
import { applyRunStart } from '../../game/run-start.ts'
import { levelDrawMeta } from '../../render/draw-meta.ts'
import { artKitFor, type ThirteenthHourKit } from '../art-kit.ts'
import { flagRules } from '../level-rules.ts'
import { findLevel } from '../catalogue.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { TILE } from '../../physics/constants.ts'
import { CROWN_INK, INK, paletteFor, PRISM_PAINT, skyFor, THIRTEENTH_THEME } from '../../render/art/palette.ts'
import { ROYAL_BEETLE_KEYS, ROYAL_BEETLE_SPIKED } from '../../render/art/enemies.ts'
import { ECHO_DOOR_KEYS, ECHO_SWITCH_KEYS } from '../../render/art/props.ts'
import { switchNudged } from '../../game/switches.ts'
import { lampBox, roomLamps } from '../../game/echo-rooms.ts'
import { DARK_CASE_RIM_PX, drawCaseFrame, drawCasePane, type GlassCase } from '../../render/glass-case.ts'
import { Juice } from '../../render/juice.ts'
import { WorldPainter, type WorldState } from '../../render/world.ts'
import { musicTrackFor } from '../../audio/score.ts'
import { GLASS_CASES, LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)
const kit = LEVEL_META.artKit as ThirteenthHourKit
const palette = paletteFor('test-b-1')
const sky = skyFor('test-b-1')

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

describe('B-1 wears the bonus world\'s look and its music', () => {
  it('declares The Thirteenth Hour kit and the thirteenth-hour track', () => {
    expect(LEVEL_META.artKit.name).toBe('thirteenth-hour')
    expect(artKitFor('test-b-1')?.name).toBe('thirteenth-hour')
    expect(LEVEL_META.music).toBe('thirteenth-hour')
    expect(musicTrackFor('test-b-1', LEVEL_META.music)).toBe('thirteenth-hour')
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

  it('the sleeping town stands on the floor row 14 in the open air, behind the play layer', () => {
    const decor = kit.decor ?? []
    expect(decor.filter((d) => d.kind === 'belltower')).toHaveLength(1)
    expect(decor.filter((d) => d.kind === 'house')).toHaveLength(5)
    expect(decor.filter((d) => d.kind === 'snowpine').length).toBeGreaterThanOrEqual(5)
    // No decor lantern: the only lamps a player sees are the ghost lamps, so the ghost in its glass reads as the lamp.
    expect(decor.filter((d) => d.kind === 'lantern')).toHaveLength(0)
    for (const d of decor) {
      const cols = d.kind === 'house' || d.kind === 'belltower' ? d.tiles : 1
      const need = Math.ceil(d.height / TILE)
      for (let c = d.col; c < d.col + cols; c++) {
        expect(tileAt(map, c, d.floorRow), `${d.kind} col ${c}: the floor row ${d.floorRow}`).toBe('#')
        for (let r = d.floorRow - need; r < d.floorRow; r++) {
          expect(isSolid(tileAt(map, c, r)), `${d.kind} col ${c} row ${r}: open air`).toBe(false)
        }
      }
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// The dark glass case
// ---------------------------------------------------------------------------------------------------
type Rect = { x: number; y: number; w: number; h: number; style: string; alpha: number }

describe('B-1\'s glass cases: a dark inside, so the Royal Beetle and its spikes stand out', () => {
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

  it('both cases declare the dark inside; no live level does', () => {
    expect(GLASS_CASES).toHaveLength(2)
    for (const c of GLASS_CASES) {
      expect(c.framed).toBe(true)
      expect(c.dark, `case at col ${c.col}`).toBe(true)
    }
    for (const id of ['5-1', '5-2', '5-3', '5-4']) {
      for (const c of findLevel(id)?.glassCases ?? []) expect(c.dark, `${id} case at col ${c.col}`).toBeUndefined()
    }
  })

  it('the draw order is dark backing, plate, beetle, pane (the plate is not covered)', () => {
    const rects: Rect[] = []
    const names: string[] = []
    const order: string[] = []
    const beetleFrames = new Set<HTMLCanvasElement>()
    const ctx = new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        globalAlpha: 1,
        lineWidth: 1,
        fillRect: (x: number, y: number, w: number, h: number): void => {
          const style = String((ctx as unknown as { fillStyle: string }).fillStyle)
          const alpha = Number((ctx as unknown as { globalAlpha: number }).globalAlpha)
          rects.push({ x, y, w, h, style, alpha })
          // The dark backing: the outline fill of the whole case box.
          for (const c of GLASS_CASES) {
            if (style === palette.outline && x === c.col * TILE && y === c.row * TILE && w === c.cols * TILE && h === c.rows * TILE) order.push(`backing${c.col}`)
            // The plate's slab: the plain plate's own pad at the case's plate cell (col 118, row 15, two tiles).
            if ((style === PRISM_PAINT.water || style === PRISM_PAINT.cyan || style === PRISM_PAINT.waterLit || style === PRISM_PAINT.cyanLit) && x === 118 * TILE + 1 && w === 2 * TILE - 2) order.push('plate')
          }
          // The pane: the faint blue over the inside.
          if (style === palette.echo && alpha === 0.16) order.push('pane')
        },
        drawImage: (img: unknown): void => {
          if (beetleFrames.has(img as HTMLCanvasElement)) order.push('beetle')
        },
        createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
        createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
      },
      { get: (o, key) => (key in o ? (o as Record<string | symbol, unknown>)[key] : (): void => {}), set: (o, k, v) => ((o as Record<string | symbol, unknown>)[k] = v, true) },
    ) as unknown as CanvasRenderingContext2D
    const sim = createSim(map, NO_ASSISTS, rules)
    const beetle = sim.enemies.enemies.find(
      (e) => e.kind === 'royal-beetle' && e.x >= GLASS_CASES[0]!.col * TILE && e.x < (GLASS_CASES[0]!.col + GLASS_CASES[0]!.cols) * TILE,
    )!
    expect(beetle, 'B-1 has a Royal Beetle in its first glass case').toBeDefined()
    const painter = new WorldPainter(palette, kit)
    const raw = painter as unknown as { frame: (n: string, i: number, f?: number) => HTMLCanvasElement }
    const orig = raw.frame.bind(painter)
    raw.frame = (n: string, i: number, f?: number): HTMLCanvasElement => {
      names.push(n)
      const canvas = orig(n, i, f)
      if (n === 'royal-beetle-spiked') beetleFrames.add(canvas)
      return canvas
    }
    const case0 = GLASS_CASES[0]!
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
      frames: 10,
      usedBlocks: sim.usedBlocks,
      tick: 10,
      alpha: 1,
      power: sim.power,
      invuln: 0,
      checkpointClaimed: false,
      respawnX: 0,
      pose: 'idle',
      poseFrame: 0,
      facing: 1,
      juice: new Juice(),
      glassCases: GLASS_CASES,
    }
    // The spiked state the sim itself reaches when the room's lamps are out (beetle-fold.test.ts sets it).
    beetle.royalState = 'spiked'
    rects.length = 0
    names.length = 0
    painter.draw(ctx, 398, case0.col * TILE - 190, case0.row * TILE - 120, state)
    const ix = case0.col * TILE + DARK_CASE_RIM_PX
    const iy = case0.row * TILE + DARK_CASE_RIM_PX
    const iw = case0.cols * TILE - 2 * DARK_CASE_RIM_PX
    const ih = case0.rows * TILE - DARK_CASE_RIM_PX
    // The dark inside: the outline panel exactly the inside box, for both cases.
    for (const c of GLASS_CASES) {
      const x = c.col * TILE + DARK_CASE_RIM_PX
      const y = c.row * TILE + DARK_CASE_RIM_PX
      const w = c.cols * TILE - 2 * DARK_CASE_RIM_PX
      const h = c.rows * TILE - DARK_CASE_RIM_PX
      expect(rects.some((r) => r.style === palette.outline && r.x === x && r.y === y && r.w === w && r.h === h), `case ${c.col}: the dark inside`).toBe(true)
    }
    // The pane: the faint blue over the inside, and no bright streak crossing the beetle.
    expect(rects.some((r) => r.style === palette.echo && r.alpha === 0.16 && r.x === ix && r.y === iy && r.w === iw && r.h === ih), 'the pane over the inside').toBe(true)
    expect(rects.some((r) => r.style === palette.echoRim && r.alpha === 0.4 && r.x >= ix && r.x + r.w <= ix + iw && r.y >= iy && r.y <= iy + ih), 'no pane streak over the beetle').toBe(false)
    expect(names, 'the spiked beetle is drawn').toContain('royal-beetle-spiked')
    expect(beetle.x).toBeGreaterThanOrEqual(case0.col * TILE)
    expect(beetle.x + beetle.w).toBeLessThanOrEqual((case0.col + case0.cols) * TILE)
    // The order, as the frame draws them: the dark backing first, then the plate (drawProps), then the
    // beetle, then the pane (drawn last, over the beetle).
    const first = (what: string): number => {
      const i = order.indexOf(what)
      expect(i, `${what} is drawn (order: ${order.join(' ')}`).toBeGreaterThanOrEqual(0)
      return i
    }
    const backing = first('backing118')
    const plate = first('plate')
    const beetleAt = first('beetle')
    const pane = first('pane')
    expect(backing, 'dark backing before the plate').toBeLessThan(plate)
    expect(plate, 'the plate before the beetle').toBeLessThan(beetleAt)
    expect(beetleAt, 'the beetle before the pane').toBeLessThan(pane)
  })

  it('control: 5-1\'s real framed case and palette keep their live order (frame after the plate, no dark backing)', () => {
    const meta = findLevel('5-1')!
    const crown = paletteFor('5-1')
    const rows = meta.rows
    const sim = createSim(parseLevel(rows), NO_ASSISTS, flagRules(meta as never))
    const cases = meta.glassCases ?? []
    const framed = cases.find((c) => c.framed === true)
    expect(framed, '5-1 has a framed cage').toBeDefined()
    const order: string[] = []
    const rects: Rect[] = []
    const ctx = new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        globalAlpha: 1,
        lineWidth: 1,
        fillRect: (x: number, y: number, w: number, h: number): void => {
          const style = String((ctx as unknown as { fillStyle: string }).fillStyle)
          const alpha = Number((ctx as unknown as { globalAlpha: number }).globalAlpha)
          rects.push({ x, y, w, h, style, alpha })
          if (style === crown.brass && w === TILE - 2 && (x === framed!.col * TILE + 1 || x === (framed!.col + framed!.cols - 1) * TILE + 1)) order.push('frame')
        },
        createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
        createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
      },
      { get: (o, key) => (key in o ? (o as Record<string | symbol, unknown>)[key] : (): void => {}), set: (o, k, v) => ((o as Record<string | symbol, unknown>)[k] = v, true) },
    ) as unknown as CanvasRenderingContext2D
    const painter = new WorldPainter(crown, artKitFor('5-1'))
    // 5-1's caged switch is a gear tile inside the cage, drawn by the Crown's own switch painter during
    // the props pass; the cage's frame is drawn after the props (the live order).
    const crownArt = (painter as unknown as { crown: { machines: { drawSwitch: (...a: unknown[]) => void } } }).crown
    const drawSwitch = crownArt.machines.drawSwitch.bind(crownArt.machines)
    crownArt.machines.drawSwitch = (...a: unknown[]): void => {
      const x = Number(a[1])
      if (x >= framed!.col * TILE && x < (framed!.col + framed!.cols) * TILE) order.push('switch')
      drawSwitch(...a)
    }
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
      frames: 10,
      usedBlocks: sim.usedBlocks,
      tick: 10,
      alpha: 1,
      power: sim.power,
      invuln: 0,
      checkpointClaimed: false,
      respawnX: 0,
      pose: 'idle',
      poseFrame: 0,
      facing: 1,
      juice: new Juice(),
      glassCases: cases,
    }
    painter.draw(ctx, 398, framed!.col * TILE - 190, framed!.row * TILE - 120, state)
    const plate = order.indexOf('switch')
    const frame = order.indexOf('frame')
    expect(plate, `5-1's caged switch is drawn (${order.join(' ')})`).toBeGreaterThanOrEqual(0)
    expect(frame, `5-1's case frame is drawn (${order.join(' ')})`).toBeGreaterThanOrEqual(0)
    expect(plate, '5-1: the switch first, the frame over it, as on master').toBeLessThan(frame)
    // No dark backing: nothing fills the whole cage box with the outline ink.
    expect(
      rects.some((r) => r.style === crown.outline && r.x === framed!.col * TILE && r.y === framed!.row * TILE && r.w === framed!.cols * TILE && r.h === framed!.rows * TILE),
      'no dark backing on 5-1\'s cage',
    ).toBe(false)
  })

  it('the dark inside is the look\'s outline ink; the World 5 gold beetle and its spikes\' light pixels stand out (≥ 3:1)', () => {
    const inside = palette.outline
    expect(inside).toBe(THIRTEENTH_THEME.ink.outline)
    // The beetle is drawn in the World 5 (Crown) golds in this look: brass, brassLight, brassDark, steelLight.
    expect(contrast(CROWN_INK.brassLight, inside), 'brassLight on the inside').toBeGreaterThanOrEqual(3)
    expect(contrast(CROWN_INK.brass, inside), 'brass on the inside').toBeGreaterThanOrEqual(3)
    expect(contrast(CROWN_INK.brassDark, inside), 'brassDark on the inside').toBeGreaterThanOrEqual(3)
    expect(contrast(CROWN_INK.steelLight, inside), 'steelLight (the spikes) on the inside').toBeGreaterThanOrEqual(3)
    // The spiked sprite really carries those inks: steelLight 'S' and steelDeep 's' on the spikes' outline 'o'.
    const spiked = ROYAL_BEETLE_SPIKED.join('')
    expect(ROYAL_BEETLE_KEYS.S).toBe('steelLight')
    expect(ROYAL_BEETLE_KEYS.s).toBe('steelDeep')
    expect(spiked.includes('S')).toBe(true)
    expect(spiked.split('').filter((ch) => ch === 'S').length).toBeGreaterThanOrEqual(10)
  })

  it('a case without the dark inside (5-1\'s cage) keeps its brass frame and no dark fill', () => {
    const rects: Rect[] = []
    const ctx = {
      fillStyle: '',
      strokeStyle: '',
      globalAlpha: 1,
      lineWidth: 1,
      fillRect: (x: number, y: number, w: number, h: number): void => {
        rects.push({ x, y, w, h, style: String(ctx.fillStyle), alpha: Number(ctx.globalAlpha) })
      },
    } as unknown as CanvasRenderingContext2D
    const live: GlassCase = { col: 10, row: 4, cols: 4, rows: 3, framed: true }
    drawCaseFrame(ctx, live, palette)
    drawCasePane(ctx, live, palette)
    expect(rects.some((r) => r.style === palette.steelDeep), 'no dark fill on a live case').toBe(false)
    // The old frame: a 16 px brass bar at the box's left edge.
    expect(rects.some((r) => r.style === palette.brass && r.x === 10 * TILE + 1 && r.w === TILE - 2), 'the brass bar').toBe(true)
  })
})

// ---------------------------------------------------------------------------------------------------
// Readability of the play elements in the look's palette
// ---------------------------------------------------------------------------------------------------
describe('the play elements stay readable in The Thirteenth Hour\'s palette', () => {
  it('the gate and the gear: their light bands and glass against every sky colour of the look (≥ 3:1)', () => {
    // The echo-door and echo-switch sprites' light inks: steelPale (the rim), echo (the lit bands), copper.
    expect(ECHO_DOOR_KEYS.S).toBe('steelPale')
    expect(ECHO_DOOR_KEYS.e).toBe('echo')
    expect(ECHO_SWITCH_KEYS.S).toBe('steelPale')
    expect(ECHO_SWITCH_KEYS.e).toBe('echo')
    for (const colour of Object.values(sky)) {
      expect(contrast(palette.steelPale, colour), `steelPale on sky ${colour}`).toBeGreaterThanOrEqual(3)
      expect(contrast(palette.echo, colour), `echo on sky ${colour}`).toBeGreaterThanOrEqual(3)
    }
    // Their steel body and dark edge against the snow ground they stand in.
    expect(contrast(palette.steelMid, palette.grassLip), 'steelMid on the snow lip').toBeGreaterThanOrEqual(3)
    expect(contrast(palette.outline, palette.grassLip), 'outline on the snow lip').toBeGreaterThanOrEqual(3)
  })

  it('the gear\'s brass and the lamps\' glass stand out against the snow and the sky (≥ 3:1)', () => {
    // The brass a held gear and the case frame wear.
    expect(contrast(palette.brass, palette.grassLip), 'brass on the snow lip').toBeGreaterThanOrEqual(3)
    expect(contrast(palette.brass, sky.mid), 'brass on the night sky').toBeGreaterThanOrEqual(3)
    expect(contrast(palette.brassLight, sky.mid), 'brassLight on the night sky').toBeGreaterThanOrEqual(3)
    // The ghost lamps' glass: lit amber and dark slate against the night sky and the snow.
    expect(contrast(palette.lampGlass, sky.mid), 'lit glass on the night sky').toBeGreaterThanOrEqual(3)
    expect(contrast(palette.lampGlassLit, sky.mid), 'bright lit glass on the night sky').toBeGreaterThanOrEqual(3)
    expect(contrast(palette.lampGlassDark, sky.top), 'dark glass on the top sky').toBeGreaterThanOrEqual(3)
    expect(contrast(palette.lampGlassDark, palette.grassLip), 'dark glass on the snow lip').toBeGreaterThanOrEqual(3)
  })

  it('the cued gate\'s cable: its dark edge on the snow and its lit line on the night sky (≥ 3:1)', () => {
    // The cable is PRISM_PAINT.waterLit inside a 4 px palette.outline edge: on the snow the edge carries
    // it, on the night sky the lit line does.
    expect(contrast(palette.outline, palette.grassLip), 'the cable\'s edge on the snow lip').toBeGreaterThanOrEqual(3)
    for (const colour of Object.values(sky)) {
      expect(contrast(PRISM_PAINT.waterLit, colour), `lit cable on sky ${colour}`).toBeGreaterThanOrEqual(3)
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// The World 5 gold: the pixels really baked for B-1
// ---------------------------------------------------------------------------------------------------
describe('The Thirteenth Hour\'s look keeps the World 5 gold: the pixels the painter bakes for B-1', () => {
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

  it('the Royal Beetle in the case (spiked) and on the floor (walk), the Royal Chaser and the goal flag bake in the World 5 gold', () => {
    const painter = new WorldPainter(palette, kit)
    const atlas = atlasOf(painter)
    const golds = [CROWN_INK.brass, CROWN_INK.brassLight, CROWN_INK.brassDark]
    for (const name of ['royal-beetle-spiked', 'royal-beetle-walk', 'royal-beetle-shake', 'royal-chaser-stand', 'royal-chaser-roll', 'goal-flag']) {
      const frame = atlas.get(name)!.right[0]! as unknown as Fake
      const colours = coloursOf(frame)
      expect(frame.pixels.size, `${name} has pixels`).toBeGreaterThan(10)
      expect(golds.some((g) => colours.has(g)), `${name} wears the World 5 gold: ${[...colours].join(' ')}`).toBe(true)
      expect(colours.has(THIRTEENTH_THEME.ink.brass!), `${name} is not the look's slate brass`).toBe(false)
    }
  })

  it('the gears bake one step lighter in the look: the echo switch wears steelLight, not the slate steelMid', () => {
    const atlas = atlasOf(new WorldPainter(palette, kit))
    const colours = coloursOf(atlas.get('echo-switch')!.right[0]!)
    expect(colours.has(palette.steelLight), 'the lighter gear body and rim').toBe(true)
    expect(colours.has(palette.steelMid), 'not the slate steelMid').toBe(false)
    expect(colours.has(palette.steelPale), 'the pale inner rim').toBe(true)
    expect(contrast(palette.steelLight, sky.mid), 'steelLight on the night sky').toBeGreaterThanOrEqual(3)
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
// The ghost lamps: the ghost in its glass, not a lantern
// ---------------------------------------------------------------------------------------------------
describe('The Thirteenth Hour\'s ghost lamps are the plain lamp: the ghost in its glass in Echo cyan, dark when out', () => {
  type Arc = { x: number; y: number; r: number; style: string; alpha: number; op: 'fill' | 'stroke' }
  type Painted = { arcs: Arc[]; rects: Rect[]; draws: number; cx: number; headY: number }
  // One painter for the whole describe: its atlas is baked once (a bake is ~300 ms).
  let shared: WorldPainter | null = null
  const lampPainter = (): WorldPainter => (shared ??= new WorldPainter(palette, kit))
  function paintLamp(
    ghost: 'home' | 'out' | 'carried',
    o: { room?: number; ghosts?: readonly ('home' | 'out' | 'carried')[]; fly?: { fromX: number; fromY: number; toX: number; toY: number; t: number } } = {},
  ): Painted {
    const arcs: Arc[] = []
    const rects: Rect[] = []
    let draws = 0
    const st = { fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1 }
    let lastArc: { x: number; y: number; r: number } | null = null
    const target: Record<string, unknown> = {
      fillRect: (x: number, y: number, w: number, h: number): void => {
        rects.push({ x, y, w, h, style: String(st.fillStyle), alpha: Number(st.globalAlpha) })
      },
      drawImage: (): void => {
        draws++
      },
      beginPath: (): void => {
        lastArc = null
      },
      arc: (x: number, y: number, r: number): void => {
        lastArc = { x, y, r }
      },
      fill: (): void => {
        if (lastArc !== null) arcs.push({ ...lastArc, style: String(st.fillStyle), alpha: Number(st.globalAlpha), op: 'fill' })
      },
      stroke: (): void => {
        if (lastArc !== null) arcs.push({ ...lastArc, style: String(st.strokeStyle), alpha: Number(st.globalAlpha), op: 'stroke' })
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
    const sim = createSim(map, NO_ASSISTS, rules)
    const rooms = sim.rules.echoRooms!
    const room = o.room ?? 0
    const lamp = roomLamps(rooms, room)[0]!
    const box = lampBox(lamp)
    const cx = box.x + TILE / 2
    const headY = box.y + box.h - 24
    // Everything drawn inside the view this test frames (a room's other lamp included).
    const near = (x: number, y: number): boolean => x >= box.x - 190 - 20 && x <= box.x - 190 + 398 + 20 && y >= box.y - 160 - 20 && y <= box.y - 160 + 224 + 20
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
      frames: 10,
      usedBlocks: sim.usedBlocks,
      tick: 10,
      alpha: 1,
      power: sim.power,
      invuln: 0,
      checkpointClaimed: false,
      respawnX: 0,
      pose: 'idle',
      poseFrame: 0,
      facing: 1,
      juice: new Juice(),
      echoRooms: rooms,
      echoRoom: room,
      lampGhosts: o.ghosts ?? [ghost],
      lampGhost: ghost,
      lampHint: false,
      lampFly: o.fly,
    }
    lampPainter().draw(ctx, 398, box.x - 190, box.y - 160, state)
    // Only the room 0 lamp's own head: the lamps of the later rooms (lit) draw elsewhere in the level.
    return { arcs: arcs.filter((a) => near(a.x, a.y)), rects: rects.filter((r) => near(r.x, r.y)), draws, cx, headY }
  }
  /** The 1 px pixels drawn inside the glass head's ghost box (the ghost itself). */
  const ghostPixels = (p: Painted, style: string): number =>
    p.rects.filter((r) => r.w === 1 && r.h === 1 && r.style === style && r.x >= p.cx - 5 && r.x <= p.cx + 6 && r.y >= p.headY - 5 && r.y <= p.headY + 5).length

  it('home: the glass is Echo cyan with the ghost in it and a cyan glow; never an amber lantern', () => {
    const home = paintLamp('home')
    expect(home.arcs.some((a) => a.op === 'fill' && a.r === 7 && a.style === palette.echoDeep), 'the lit glass (Echo cyan)').toBe(true)
    expect(home.arcs.some((a) => a.op === 'stroke' && a.r === 7 && a.style === palette.echoRim), 'the bright rim').toBe(true)
    expect(home.arcs.some((a) => a.op === 'fill' && a.r === 11 && a.style === palette.echo && a.alpha === 0.22), 'the cyan glow').toBe(true)
    expect(home.arcs.some((a) => a.style === palette.lampGlass || a.style === palette.lampGlassLit), 'no amber lantern glass').toBe(false)
    expect(ghostPixels(home, palette.echo), 'the ghost itself is drawn in the glass (Echo cyan)').toBeGreaterThan(10)
  })

  it('out: the glass is dark with the empty outline; carried: the spent outline; no cyan glow', () => {
    const out = paintLamp('out')
    expect(out.arcs.some((a) => a.op === 'fill' && a.r === 7 && a.style === palette.panel), 'the dark glass').toBe(true)
    expect(out.arcs.some((a) => a.op === 'stroke' && a.r === 7 && a.style === palette.steelDeep), 'the empty outline').toBe(true)
    expect(out.arcs.some((a) => a.op === 'fill' && a.r === 11), 'no cyan glow').toBe(false)
    expect(out.arcs.some((a) => a.style === palette.echoDeep), 'no lit glass').toBe(false)
    expect(ghostPixels(out, palette.echo), 'the empty outline (the recall ghost)').toBeGreaterThan(0)
    expect(ghostPixels(out, palette.echoEdge), 'no full ghost when out').toBe(0)
    const carried = paintLamp('carried')
    expect(carried.arcs.some((a) => a.op === 'fill' && a.r === 7 && a.style === palette.panel), 'the dark glass').toBe(true)
    expect(carried.arcs.some((a) => a.op === 'fill' && a.r === 11), 'no cyan glow').toBe(false)
    expect(ghostPixels(carried, palette.echoDeep), 'the spent outline').toBeGreaterThan(0)
  })

  it('a returning ghost darkens only the lamp it flies to: the other lamp of the room stays lit', () => {
    // Room 4 of B-1 has two lamps: (106,14) and (114,8). A ghost returns to (114,8): as in the live game
    // both lamps are at home while the flight is in the air, and the flight to (114,8) keeps that lamp
    // dark until it lands; the other lamp stays lit.
    const rooms = createSim(map, NO_ASSISTS, rules).rules.echoRooms!
    const lamps = roomLamps(rooms, 4)
    expect(lamps).toHaveLength(2)
    const head = (j: number): { cx: number; headY: number } => {
      const b = lampBox(lamps[j]!)
      return { cx: b.x + TILE / 2, headY: b.y + b.h - 24 }
    }
    const h0 = head(0)
    const h1 = head(1)
    const painted = paintLamp('home', { room: 4, ghosts: ['home', 'home'], fly: { fromX: h1.cx, fromY: h1.headY, toX: h1.cx, toY: h1.headY, t: 0.5 } })
    const at = (a: { x: number; y: number }, h: { cx: number; headY: number }): boolean => Math.abs(a.x - h.cx) < 1 && Math.abs(a.y - h.headY) < 1
    const arcsAt = (h: { cx: number; headY: number }): Arc[] => painted.arcs.filter((a) => at(a, h))
    const lamp0 = arcsAt(h0)
    const lamp1 = arcsAt(h1)
    // Lamp 0 (its ghost at home): lit glass, bright rim, cyan glow, the ghost in it.
    expect(lamp0.some((a) => a.op === 'fill' && a.r === 7 && a.style === palette.echoDeep), 'lamp 0 stays lit').toBe(true)
    expect(lamp0.some((a) => a.op === 'stroke' && a.r === 7 && a.style === palette.echoRim), 'lamp 0 bright rim').toBe(true)
    expect(lamp0.some((a) => a.op === 'fill' && a.r === 11 && a.style === palette.echo), 'lamp 0 cyan glow').toBe(true)
    // Lamp 1 (the ghost flying home to it): dark glass, no glow while the ghost is still in the air.
    expect(lamp1.some((a) => a.op === 'fill' && a.r === 7 && a.style === palette.panel), 'lamp 1 dark while the ghost flies to it').toBe(true)
    expect(lamp1.some((a) => a.op === 'fill' && a.r === 11), 'lamp 1 no glow yet').toBe(false)
  })
})

// ---------------------------------------------------------------------------------------------------
// The bumped gate rattles in place (B-1 only)
// ---------------------------------------------------------------------------------------------------
describe('B-1\'s bumped gate rattles in place instead of lifting; a level without doorRattle still lifts', () => {
  it('with the Royal Beetle bumping the plate under the glass case, gate 123 shakes 1 px and wears the brass bolt, not lifted', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    const door = sim.switches.doors.find((d) => d.x === 123 * TILE)!
    const sw = sim.switches.switches.find((s) => s.x === 118 * TILE)!
    // Walk the sim until the beetle under the case bumps the plate (the sim's own nudged state).
    let nudged = false
    for (let f = 0; f < 120 && !nudged; f++) {
      stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
      nudged = switchNudged(sw, sim.enemies.enemies)
    }
    expect(nudged, 'the cased Royal Beetle bumps the plate').toBe(true)
    expect(door.open, 'the gate stays shut').toBe(false)
    const painter = new WorldPainter(palette, kit)
    const drawn = (rattle: boolean | undefined): { x: number; y: number; bolt: boolean } => {
      const draws: { x: number; y: number; w: number; h: number }[] = []
      let bolt = false
      const st = { fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1 }
      const ctx = new Proxy(
        {
          fillRect: (_x: number, _y: number, w: number, h: number): void => {
            if (w === 8 && h === 6 && String(st.fillStyle) === palette.brass) bolt = true
          },
          drawImage: (img: unknown, x: number, y: number): void => {
            const c = img as { width?: number; height?: number }
            draws.push({ x, y, w: Number(c?.width ?? 0), h: Number(c?.height ?? 0) })
          },
        },
        {
          get: (o, k) =>
            k === 'fillStyle'
              ? st.fillStyle
              : k === 'strokeStyle'
                ? st.strokeStyle
                : k === 'globalAlpha'
                  ? st.globalAlpha
                  : k === 'lineWidth'
                    ? st.lineWidth
                    : k in o
                      ? (o as Record<string, unknown>)[k as string]
                      : (): void => {},
          set: (_o, k, v) => {
            if (k === 'fillStyle') st.fillStyle = String(v)
            else if (k === 'strokeStyle') st.strokeStyle = String(v)
            return true
          },
        },
      ) as unknown as CanvasRenderingContext2D
      const state = {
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
        frames: 10,
        usedBlocks: sim.usedBlocks,
        tick: 10,
        alpha: 1,
        power: sim.power,
        invuln: 0,
        checkpointClaimed: false,
        respawnX: 0,
        pose: 'idle',
        poseFrame: 0,
        facing: 1,
        juice: new Juice(),
        doorRattle: rattle,
      } as unknown as WorldState
      painter.draw(ctx, 398, door.x - 190, door.y - 120, state)
      // The echo-door sprite is 16 x 48: its own drawImage near the gate's box.
      const doorDraw = draws.find((d) => d.w === 16 && d.h === 48 && Math.abs(d.x - door.x) <= 2 && Math.abs(d.y - door.y) <= 6)
      expect(doorDraw, 'the door is drawn').toBeDefined()
      return { x: doorDraw!.x, y: doorDraw!.y, bolt }
    }
    const rattled = drawn(true)
    expect(Math.abs(rattled.x - door.x), 'a 1 px shake either side, never a lift').toBe(1)
    expect(rattled.y, 'the leaf stands on the floor (not lifted)').toBe(door.y)
    expect(rattled.bolt, 'the brass bolt at its foot').toBe(true)
    const lifted = drawn(undefined)
    expect(lifted.y, 'a level without doorRattle lifts the shut leaf (DOOR_NUDGE_PX)').toBe(door.y - 4)
    expect(lifted.bolt).toBe(false)
  })
})

describe('B-1\'s gate cable flashes in the frame the gear is pressed and the gate opens (gateFlashOnPress)', () => {
  it('declares gateFlashOnPress; gear 171 opens gate 178 and the door records the frame it opened, no shut frame', () => {
    expect(levelDrawMeta('test-b-1').gateFlashOnPress).toBe(true)
    const sim = createSim(map, NO_ASSISTS, rules) as any
    applyRunStart(sim, map, { x: 171 * TILE, y: 15 * TILE - 14 })
    setTier(sim, 'super')
    const door = sim.switches.doors.find((d: any) => d.x === 178 * TILE)
    expect(door, 'gate 178').toBeDefined()
    expect(door.openF, 'no open frame before the press').toBeUndefined()
    const idle = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    for (let i = 0; i < 20 && !door.open; i++) stepSim(sim, idle)
    expect(door.open, 'the gate opens on the gear').toBe(true)
    expect(typeof door.openF, 'the open frame is recorded').toBe('number')
    expect(door.openF, 'the open frame is at most the current frame').toBeLessThanOrEqual(sim.frames)
    expect(door.shutF, 'no shut frame yet').toBeUndefined()
  })
})
