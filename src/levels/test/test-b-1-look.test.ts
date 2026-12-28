// B-1 wears The Thirteenth Hour: the bonus world's look (the snow ground, the navy starry sky, the
// sleeping town behind the play layer) and its music (track thirteenth-hour). The two glass cases have
// a dark inside so the golden Royal Beetle and its spikes stand out; the play elements (the gate, the
// gear, the cable, the lamps) stay readable in the look's palette, in 4:3 and 16:9, small and Super.

import { beforeAll, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim } from '../../game/sim.ts'
import { artKitFor, type ThirteenthHourKit } from '../art-kit.ts'
import { flagRules } from '../level-rules.ts'
import { findLevel } from '../catalogue.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { TILE } from '../../physics/constants.ts'
import { INK, paletteFor, PRISM_PAINT, skyFor, THIRTEENTH_THEME } from '../../render/art/palette.ts'
import { ROYAL_BEETLE_KEYS, ROYAL_BEETLE_SPIKED } from '../../render/art/enemies.ts'
import { ECHO_DOOR_KEYS, ECHO_SWITCH_KEYS } from '../../render/art/props.ts'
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
    expect(decor.filter((d) => d.kind === 'lantern').length).toBeGreaterThanOrEqual(5)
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

  it('the frame fills the inside with the deep slate and a thin rim; the pane covers the inside; the beetle is drawn over it', () => {
    const rects: Rect[] = []
    const names: string[] = []
    const ctx = new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        globalAlpha: 1,
        lineWidth: 1,
        fillRect: (x: number, y: number, w: number, h: number): void => {
          rects.push({ x, y, w, h, style: String((ctx as unknown as { fillStyle: string }).fillStyle), alpha: Number((ctx as unknown as { globalAlpha: number }).globalAlpha) })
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
      return orig(n, i, f)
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
    // The dark inside: the deep slate panel exactly the inside box, for both cases.
    for (const c of GLASS_CASES) {
      const x = c.col * TILE + DARK_CASE_RIM_PX
      const y = c.row * TILE + DARK_CASE_RIM_PX
      const w = c.cols * TILE - 2 * DARK_CASE_RIM_PX
      const h = c.rows * TILE - DARK_CASE_RIM_PX
      expect(rects.some((r) => r.style === palette.steelDeep && r.x === x && r.y === y && r.w === w && r.h === h), `case ${c.col}: the dark inside`).toBe(true)
    }
    // The pane: the faint blue over the inside.
    expect(rects.some((r) => r.style === palette.echo && r.alpha === 0.16 && r.x === ix && r.y === iy && r.w === iw && r.h === ih), 'the pane over the inside').toBe(true)
    // The beetle is drawn over the dark inside, spiked (its spikes' light pixels on the dark slate).
    expect(names, 'the spiked beetle is drawn').toContain('royal-beetle-spiked')
    expect(beetle.x).toBeGreaterThanOrEqual(case0.col * TILE)
    expect(beetle.x + beetle.w).toBeLessThanOrEqual((case0.col + case0.cols) * TILE)
  })

  it('the dark inside is the deep slate of the look; the beetle\'s brass and its spikes\' light pixels stand out (≥ 3:1)', () => {
    const inside = palette.steelDeep
    expect(inside).toBe(THIRTEENTH_THEME.ink.steelDeep)
    // The beetle's body (brass, brassLight) and the spikes' light pixels (steelLight) against the inside.
    expect(contrast(palette.brassLight, inside), 'brassLight on the inside').toBeGreaterThanOrEqual(3)
    expect(contrast(palette.brass, inside), 'brass on the inside').toBeGreaterThanOrEqual(3)
    expect(contrast(palette.steelLight, inside), 'steelLight on the inside').toBeGreaterThanOrEqual(3)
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
