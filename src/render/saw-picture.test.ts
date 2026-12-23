// What a saw shows, read off the drawn picture in both styles and held against the rule: the clock that says when it
// hurts, and the circle that says where.
//
// Node has no canvas, so the test brings one that keeps real pixels: single rectangles and copies are all this drawing uses.

import { beforeEach, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { SAW_CUT_F, SAW_PERIOD_F, SAW_WARN_F, applyForcesToPip, findForceZones, sawState } from '../game/forces.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { LEVEL_META } from '../levels/test/test-tempest.level.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { Juice } from './juice.ts'
import { SAW_GRACE_PX, findSaws, sawTouches, type Saw } from '../game/saw-blade.ts'
import { SLOT_DEPTH, SawPictures, TEMPEST_SAW, WARN_REACH, plainSaw, type SawInks } from './saw-picture.ts'
import { WorldPainter } from './world.ts'

class Pixels {
  w = 1
  h = 1
  ink: (string | undefined)[] = []
  readonly ctx = {
    fillStyle: '',
    fillRect: (x: number, y: number, w: number, h: number): void => {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.put(i, j, this.ctx.fillStyle)
    },
    drawImage: (img: { px: Pixels }, x: number, y: number): void => {
      for (let j = 0; j < img.px.h; j++) for (let i = 0; i < img.px.w; i++) this.put(x + i, y + j, img.px.ink[j * img.px.w + i])
    },
  }
  private put(x: number, y: number, ink: string | undefined): void {
    if (ink === undefined) return
    // A picture that reaches out of its own canvas would be cut off in the game.
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) throw new Error(`${x},${y} lies outside`)
    this.ink[y * this.w + x] = ink
  }
  at(x: number, y: number): string | undefined {
    return this.ink[y * this.w + x]
  }
}
const doc = { made: 0 }
beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => {
      doc.made++
      const px = new Pixels()
      return { px, set width(v: number) { px.w = v }, set height(v: number) { px.h = v }, getContext: () => px.ctx }
    },
  }
})

const STYLES: readonly (readonly [string, SawInks])[] = [['Night Shift', TEMPEST_SAW], ['plain', plainSaw(INK)]]
/** A blade of every size a level may use, on each kind of surface. */
const ROOMS: readonly (readonly [string, readonly string[]])[] = [
  ['1 x 1 on a floor', ['S....F', '......', '..z...', '######']],
  ['2 x 1 on a floor', ['S....F', '......', '..zz..', '######']],
  ['3 x 1 on a floor', ['S....F', '......', '..zzz.', '######']],
  ['2 x 2 on a floor', ['S....F', '..zz..', '..zz..', '######']],
  ['3 x 2 on a floor', ['S....F', '.zzz..', '.zzz..', '######']],
  ['3 x 3 on a floor', ['S....F', '.zzz..', '.zzz..', '.zzz..', '######']],
  ['3 x 2 under a ceiling', ['######', '.zzz..', '.zzz..', 'S....F', '######']],
  ['3 x 2 on a left wall', ['S....F', '#zz...', '#zz...', '#zz...', '......']],
  ['3 x 2 on a right wall', ['S....F', '...zz#', '...zz#', '...zz#', '......']],
]
const BIG = ROOMS[4][1]

const show = (map: TileMap, inks: SawInks, pictures = new SawPictures(inks)) => (frame: number, still = false): Pixels => {
  const px = new Pixels()
  ;[px.w, px.h] = [map.cols * TILE, map.rows * TILE]
  pictures.draw(px.ctx as unknown as CanvasRenderingContext2D, map, frame, still, () => true)
  return px
}
/** The painted pixels of a picture in the open, where Pip can be: how far each lies from the surface, and its ink. */
function inTheOpen(px: Pixels, saw: Saw): { x: number; y: number; up: number; ink: string }[] {
  const found: { x: number; y: number; up: number; ink: string }[] = []
  for (let y = 0; y < px.h; y++) {
    for (let x = 0; x < px.w; x++) {
      const ink = px.at(x, y)
      if (ink === undefined) continue
      const up = saw.side === 'floor' ? saw.y + saw.h - 1 - y : saw.side === 'ceiling' ? y - saw.y : saw.side === 'left' ? x - saw.x : saw.x + saw.w - 1 - x
      if (up >= 0) found.push({ x, y, up, ink })
      else expect(-up, 'the slot').toBeLessThanOrEqual(SLOT_DEPTH)
    }
  }
  return found
}
function grey(ink: string | undefined, back: number): number {
  if (ink === undefined) return back
  const n = parseInt(ink.slice(1), 16)
  const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}
/** One frame of each state. */
const [OUT, IN, WARN] = [10, SAW_CUT_F + 10, SAW_PERIOD_F - 10]

describe.each(STYLES)('the saw in %s', { timeout: 60_000 }, (_, inks) => {
  it.each(ROOMS)('%s: in, nothing stands in the open; warning, only a low rim that is not the bright one', (_name, rows) => {
    const map = parseLevel(rows)
    const [saw] = findSaws(map)
    expect(saw.fault).toBeNull()
    const at = show(map, inks)
    for (let f = SAW_CUT_F; f < SAW_PERIOD_F - SAW_WARN_F; f++) expect(inTheOpen(at(f), saw)).toEqual([])
    for (let f = SAW_PERIOD_F - SAW_WARN_F; f < SAW_PERIOD_F; f++) {
      const open = inTheOpen(at(f), saw)
      expect(open.length).toBeGreaterThan(20)
      expect(Math.max(...open.map((p) => p.up))).toBeLessThan(WARN_REACH)
      expect(open.map((p) => p.ink)).toContain(inks.warn)
      expect(open.map((p) => p.ink)).not.toContain(inks.tooth)
    }
  })

  it.each(ROOMS)('%s: what hurts is drawn, and what is drawn hurts but for two pixels', (_name, rows) => {
    const map = parseLevel(rows)
    const [saw] = findSaws(map)
    const at = show(map, inks)
    const wrong: string[] = []
    for (let f = 0; f < SAW_CUT_F; f++) {
      const open = inTheOpen(at(f), saw)
      const drawn = new Set(open.map((p) => p.y * 1000 + p.x))
      for (let y = saw.y; y < saw.y + saw.h; y++) {
        for (let x = saw.x; x < saw.x + saw.w; x++) {
          if (sawTouches(saw, { x: x + 0.5, y: y + 0.5, w: 0, h: 0 }) && !drawn.has(y * 1000 + x)) wrong.push(`${x},${y} hurts and is not drawn on ${f}`)
        }
      }
      for (const p of open) {
        if (p.x < saw.x || p.x >= saw.x + saw.w || p.y < saw.y || p.y >= saw.y + saw.h) wrong.push(`${p.x},${p.y} is out of its cells on ${f}`)
        // From the middle of the pixel: the drawn circle, and half a pixel for its grid.
        if (Math.hypot(p.x + 0.5 - saw.cx, p.y + 0.5 - saw.cy) > saw.r - SAW_GRACE_PX + 2.5) wrong.push(`${p.x},${p.y} is drawn and harmless on ${f}`)
      }
      expect(open.some((p) => p.ink === inks.tooth)).toBe(true)
    }
    expect(wrong).toEqual([])
  })

  it.each(ROOMS)('%s: the rule hits Pip where he touches the drawn blade, and nowhere else, from every side', (_name, rows) => {
    const map = parseLevel(rows)
    const [saw] = findSaws(map)
    const zones = findForceZones(map)
    const px = show(map, inks)(OUT)
    const drawn = inTheOpen(px, saw)
    /** Whether the blade's pixels reach into a box by more than `deep` px. */
    const covers = (x: number, y: number, w: number, h: number, deep: number): boolean =>
      drawn.some((p) => p.x + 1 > x + deep && p.x < x + w - deep && p.y + 1 > y + deep && p.y < y + h - deep)
    const wrong: string[] = []
    for (let y = saw.y - 16; y <= saw.y + saw.h + 2; y++) {
      for (let x = saw.x - 14; x <= saw.x + saw.w + 2; x++) {
        // Only where he can be: in front of the surface, not in it.
        if (saw.side === 'floor' ? y + 14 > saw.y + saw.h : saw.side === 'ceiling' ? y < saw.y : saw.side === 'left' ? x < saw.x : x + PLAYER_W > saw.x + saw.w) continue
        const { hit } = applyForcesToPip({ x, y, vx: 0, vy: 0, h: 14, grounded: false }, zones, map, OUT)
        if (hit && !covers(x, y, PLAYER_W, 14, 0)) wrong.push(`${x},${y} hit by nothing`)
        // Two pixels of tolerance, and one for the grid of pixels.
        if (!hit && covers(x, y, PLAYER_W, 14, SAW_GRACE_PX + 1)) wrong.push(`${x},${y} not hit in the blade`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('shows the state of the rule on every frame of the clock, as a real step has it', () => {
    const map = parseLevel(BIG)
    const [saw] = findSaws(map)
    const sim = createSim(map, { ...NO_ASSISTS, invincible: true })
    const at = show(map, inks)
    const seen = new Set<string>()
    for (let f = 0; f < 2 * SAW_PERIOD_F; f++) {
      Object.assign(sim.player, { x: saw.cx - 6, y: saw.y + saw.h - 16, vy: 0 })
      stepSim(sim, { ...NO_INPUT, echoPressed: false })
      for (const still of [false, true]) {
        const height = Math.max(-1, ...inTheOpen(at(sim.frames, still), saw).map((p) => p.up))
        const shown = height < 0 ? 'in' : height < WARN_REACH ? 'warning' : 'out'
        expect(shown, `frame ${sim.frames}`).toBe(sawState(sim.frames))
        expect(shown === 'out', `frame ${sim.frames}`).toBe(sim.forceHit)
        seen.add(shown)
      }
    }
    expect(seen.size).toBe(3)
  })

  it('has three shapes that differ without colour, on a dark and on a bright ground', () => {
    const map = parseLevel(BIG)
    const [saw] = findSaws(map)
    const at = show(map, inks)
    const cells = (saw.w * saw.h) as number
    const cover = [IN, WARN, OUT].map((f) => inTheOpen(at(f), saw).length / cells)
    expect(cover[0]).toBe(0)
    expect(cover[1]).toBeGreaterThan(0.03)
    expect(cover[1]).toBeLessThan(0.2)
    expect(cover[2]).toBeGreaterThan(0.7)
    for (const back of [0.03, 0.6]) {
      const greys = [IN, WARN, OUT].map((f) => {
        const px = at(f)
        return Array.from({ length: px.w * px.h }, (_v, i) => grey(px.ink[i], back))
      })
      for (const [a, b, least] of [[0, 1, 100], [1, 2, 600], [0, 2, 600]] as const) {
        // Pixels whose lightness is clearly another one.
        const other = greys[a].filter((v, i) => (Math.max(v, greys[b][i]) + 0.05) / (Math.min(v, greys[b][i]) + 0.05) >= 1.5).length
        expect(other, `${a} against ${b} on ${back}`).toBeGreaterThan(least)
      }
    }
  })

  it('turns while it is out and shivers while it warns, and stands still in each with reduced motion', () => {
    const at = show(parseLevel(BIG), inks)
    const pictures = (still: boolean, from: number, to: number): number =>
      new Set(Array.from({ length: to - from }, (_v, i) => at(from + i, still).ink.map((v) => v ?? '.').join())).size
    expect(pictures(false, 0, SAW_CUT_F)).toBeGreaterThan(10)
    expect(pictures(false, SAW_PERIOD_F - SAW_WARN_F, SAW_PERIOD_F)).toBe(2)
    expect([pictures(true, 0, SAW_CUT_F), pictures(true, SAW_CUT_F, SAW_PERIOD_F - SAW_WARN_F), pictures(true, SAW_PERIOD_F - SAW_WARN_F, SAW_PERIOD_F)]).toEqual([1, 1, 1])
    expect(pictures(true, 0, SAW_PERIOD_F)).toBe(3)
  })

  it.each([0.03, 0.6])('lights no spot up more than three times in a second, on a ground of %s', (back) => {
    for (const rows of [ROOMS[0][1], BIG]) {
      const at = show(parseLevel(rows), inks)
      const rises = new Map<number, number[]>()
      let before = Array.from(at(0).ink, (v) => grey(v, back))
      const size = at(0).w * at(0).h
      for (let f = 1; f < 2 * SAW_PERIOD_F; f++) {
        const px = at(f)
        const now = Array.from({ length: size }, (_v, i) => grey(px.ink[i], back))
        for (let i = 0; i < size; i++) {
          // The limit people are held to counts a change of a tenth of full brightness.
          if (now[i] - (before[i] ?? back) <= 0.1) continue
          const last = (rises.get(i) ?? []).filter((r) => r > f - 60)
          last.push(f)
          rises.set(i, last)
          if (last.length > 3) throw new Error(`pixel ${i % at(0).w},${Math.floor(i / at(0).w)} lights up ${last.length} times by ${f}`)
        }
        before = now
      }
    }
  })

  it('paints all its pictures with the map, and none in the middle of play', () => {
    const at = show(parseLevel(BIG), inks)
    at(0)
    doc.made = 0
    for (let f = 1; f < SAW_PERIOD_F; f++) at(f)
    expect(doc.made).toBe(0)
  })
})

it('has the same shapes in both styles', () => {
  const map = parseLevel(BIG)
  for (const f of [IN, WARN, OUT]) {
    const [night, plain] = STYLES.map(([, inks]) => show(map, inks)(f))
    expect(Array.from({ length: night.w * night.h }, (_, i) => night.ink[i] !== undefined)).toEqual(Array.from({ length: plain.w * plain.h }, (_, i) => plain.ink[i] !== undefined))
  }
})

it.each([['a plain level', undefined], ['a Tempest Works level', LEVEL_META.artKit]] as const)('is in the whole picture of %s', (_, kit) => {
  const sim = createSim(parseLevel(BIG))
  const [saw] = findSaws(sim.map)
  const drawn: number[][] = []
  const target: Record<string, unknown> = {
    drawImage: (img: { px?: Pixels }, x: number, y: number): void => {
      if (img.px !== undefined && img.px.w === saw.long && img.px.h === saw.out + SLOT_DEPTH) drawn.push([x, y])
    },
  }
  const ctx = new Proxy(target, { get: (o, key) => (key in o ? o[key as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
  // Every other picture of the painter goes to a canvas that keeps nothing.
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => {
      const px = new Pixels()
      const image = (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
      const own = { fillStyle: '', fillRect: (): void => {}, createImageData: image, getImageData: (_x: number, _y: number, w: number, h: number): unknown => image(w, h) }
      return { px, set width(v: number) { px.w = v }, get width() { return px.w }, set height(v: number) { px.h = v }, get height() { return px.h }, getContext: () => new Proxy(own, { get: (o, key) => (key in o ? o[key as 'fillStyle'] : (): void => {}) }) }
    },
  }
  new WorldPainter(INK, kit).draw(ctx, 96, 0, 0, {
    map: sim.map, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: [], enemies: [], mushrooms: [], switches: sim.switches,
    nimbus: sim.nimbus, props: sim.props, frames: OUT, usedBlocks: sim.usedBlocks, tick: OUT, alpha: 1, power: sim.power, invuln: 0,
    checkpointClaimed: false, respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
  })
  expect(drawn).toEqual([[saw.x, saw.y]])
})
