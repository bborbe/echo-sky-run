// What the machines of Tempest Works show, read off the drawn picture and held against the simulation's own clocks.
//
// Node has no canvas, so the test brings one that keeps real pixels: enough of one for rectangles and copies, which is
// all this drawing uses.

import { beforeEach, describe, expect, it } from 'vitest'
import type { Echo } from '../echo/echo.ts'
import { EEL_CALM_F, EEL_PERIOD_F, SAW_CUT_F, SAW_PERIOD_F, eelPhase, findForceZones, sawCutting } from '../game/forces.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { SWITCH_TIMED_DOOR_OPEN_F, TIMED_DOOR_OPEN_F, TIMED_DOOR_PERIOD_F, timedDoorOpen } from '../game/timed-door.ts'
import { LEVEL_ROWS, PLACES } from '../levels/test/test-tempest.level.ts'
import { NO_INPUT } from '../physics/player.ts'
import { TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { INK, TEMPEST_PAINT as P, TEMPEST_TERRAIN as T } from './art/palette.ts'
import { VIEW_H } from './camera.ts'
import { DOOR_LAMPS, PAIR_SIGNS, POST_LAMPS, TempestMachines, doorSays, eelSays, findMachines, sawSays } from './tempest-machines.ts'
import type { WorldState } from './world.ts'

/** What lies behind everything: a colour no machine has. */
const BACK = [40, 0, 40] as const

class Pixels {
  private w = 0
  private h = 0
  private data = new Float32Array(0)
  calls = 0
  private dx = 0
  private dy = 0
  readonly ctx: Record<string, unknown> = {
    translate: (x: number, y: number): void => {
      this.dx += x
      this.dy += y
    },
    fillStyle: '#000000',
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      this.calls++
      const n = parseInt(String(this.ctx.fillStyle).slice(1), 16)
      for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) this.blend(px, py, n >> 16, (n >> 8) & 255, n & 255, Number(this.ctx.globalAlpha))
    },
    drawImage: (img: { px: Pixels }, ...a: number[]): void => {
      this.calls++
      const [sx, sy, w, h, x, y] = a.length === 2 ? [0, 0, img.px.w, img.px.h, a[0], a[1]] : a
      const from = img.px
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          const at = ((sy + j) * from.w + sx + i) * 4
          if (sx + i < from.w && sy + j < from.h && from.data[at + 3] > 0) this.blend(x + i, y + j, from.data[at], from.data[at + 1], from.data[at + 2], from.data[at + 3] * Number(this.ctx.globalAlpha))
        }
      }
    },
  }
  constructor(w: number, h: number) {
    this.size(w, h)
  }
  size(w: number, h: number): void {
    this.w = w
    this.h = h
    this.data = new Float32Array(w * h * 4)
  }
  get wide(): number { return this.w }
  get high(): number { return this.h }
  private blend(ax: number, ay: number, r: number, g: number, b: number, a: number): void {
    const [x, y] = [ax + this.dx, ay + this.dy]
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const at = (y * this.w + x) * 4
    const under = this.data[at + 3]
    const over = a + under * (1 - a)
    ;[r, g, b].forEach((v, i) => (this.data[at + i] = (v * a + this.data[at + i] * under * (1 - a)) / over))
    this.data[at + 3] = over
  }
  /** The colour one sees at a pixel, `#rrggbb`. */
  at(x: number, y: number): string {
    const i = (y * this.w + x) * 4
    const a = this.data[i + 3]
    return `#${[0, 1, 2].map((k) => Math.round(this.data[i + k] * a + BACK[k] * (1 - a)).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => {
      const px = new Pixels(1, 1)
      const size = { w: 1, h: 1 }
      return {
        px,
        get width() { return size.w }, set width(v: number) { px.size((size.w = v), size.h) },
        get height() { return size.h }, set height(v: number) { px.size(size.w, (size.h = v)) },
        getContext: () => px.ctx,
      }
    },
  }
})

const art = { machines: new TempestMachines() }
beforeEach(() => void (art.machines = new TempestMachines()))

function stateOf(sim: SimState, frames: number, still: boolean): WorldState {
  return { map: sim.map, frames, alpha: 1, player: sim.player, echoes: sim.field.echoes, enemies: [], switches: sim.switches, timedDoors: sim.timedDoors, juice: { reducedMotion: still } } as unknown as WorldState
}
/** The machines of a map as they look on `frame`, all of it. */
function look(sim: SimState, frame: number, still = false): Pixels {
  const px = new Pixels(sim.map.cols * TILE, sim.map.rows * TILE)
  art.machines.draw(px.ctx as unknown as CanvasRenderingContext2D, stateOf(sim, frame, still), px.wide, 0, 0)
  return px
}
/** A small map to look at; its goal stands in the last tile of the top row, out of the way. */
const simOf = (rows: readonly string[]): SimState => createSim(parseLevel([`${rows[0].slice(0, -1)}F`, ...rows.slice(1)]), undefined, {})
/** A box of a picture, row by row. */
const cut = (px: Pixels, x: number, y: number, w: number, h: number): string[][] => Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => px.at(x + i, y + j)))

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}
function contrast(a: string, b: string): number {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (hi + 0.05) / (lo + 0.05)
}

/** The most often any spot of a box goes bright within one second, over `frames`. */
function flashes(sim: SimState, box: readonly [number, number, number, number], frames: number, still = false): number {
  const [x, y, w, h] = box
  const before = new Float32Array(w * h).fill(-1)
  const rises: number[][] = Array.from({ length: w * h }, () => [])
  let most = 0
  for (let f = 0; f < frames; f++) {
    const px = look(sim, f, still)
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const at = j * w + i
        const now = luminance(px.at(x + i, y + j))
        // The limit people are held to counts a change of a tenth of full brightness.
        if (before[at] >= 0 && now - before[at] > 0.1) {
          rises[at].push(f)
          while (rises[at][0] <= f - 60) rises[at].shift()
          most = Math.max(most, rises[at].length)
        }
        before[at] = now
      }
    }
  }
  return most
}

const STREAM = ['..........', 'S.........', '}}}}}}}}}}', '}}}}}}}}}}', '##########']
const BACKWARDS = STREAM.map((row) => row.replaceAll('}', '{'))
const POOL = STREAM.map((row) => row.replaceAll('}', '~'))

describe('water', () => {
  /** Where the marks of one water row are, by row of pixels: `rows[y]` the columns that are foam. */
  const marks = (rows: readonly string[], frame: number, still = false): number[][] => {
    const px = look(simOf(rows), frame, still)
    return Array.from({ length: TILE - 3 }, (_, j) => Array.from({ length: 160 }, (_, x) => x).filter((x) => px.at(x, 2 * TILE + 3 + j) === P.foam))
  }
  /** The way the chevrons point: how much further along their middle row reaches than their outer ones. */
  const points = (rows: readonly string[], frame: number, still = false): number => {
    const m = marks(rows, frame, still).filter((row) => row.length > 0)
    expect(m).toHaveLength(7)
    // Tips and arm ends of the same chevron lie within a few pixels of each other.
    let sum = 0
    for (const end of m[0]) for (const mid of m[3]) if (Math.abs(mid - end) <= 3) sum += Math.sign(mid - end)
    return Math.sign(sum)
  }

  it('says which way it flows in a still picture, by shape, and nothing where it stands', () => {
    for (const frame of [0, 7, 40]) for (const still of [false, true]) expect([points(STREAM, frame, still), points(BACKWARDS, frame, still)]).toEqual([1, -1])
    expect(marks(POOL, 0).flat()).toEqual([])
    expect(contrast(P.foam, P.pool)).toBeGreaterThanOrEqual(3)
    expect(contrast(P.foam, P.poolDeep)).toBeGreaterThanOrEqual(3)
  })

  it('carries its marks as fast as it carries an Echo, and holds them still with reduced motion', () => {
    const middle = marks(STREAM, 10)[6]
    expect(marks(STREAM, 11)[6].filter((x) => x > 0 && x < 159)).toEqual(middle.map((x) => x + 1).filter((x) => x < 159))
    expect(marks(BACKWARDS, 11)[6].filter((x) => x > 0 && x < 158)).toEqual(marks(BACKWARDS, 10)[6].map((x) => x - 1).filter((x) => x > 0 && x < 158))
    expect(marks(STREAM, 10, true)).toEqual(marks(STREAM, 57, true))
  })

  it('has one unbroken bright line where air lies on it, and none in the deep or under a lid', () => {
    for (const rows of [STREAM, BACKWARDS, POOL]) {
      for (const frame of [0, 9, 33]) {
        const px = look(simOf(rows), frame)
        for (let x = 0; x < 160; x++) {
          expect(px.at(x, 2 * TILE + 2), `${x} on ${frame}`).toBe(P.waterLit)
          for (let y = 3 * TILE; y < 4 * TILE; y++) expect(px.at(x, y)).not.toBe(P.waterLit)
        }
      }
    }
    const lid = look(simOf(['S...', '####', '}}}}', '####']), 0)
    expect(cut(lid, 0, 2 * TILE, 64, TILE).flat()).not.toContain(P.waterLit)
  })

  it('goes on behind a coin that lies in it', () => {
    const found = findMachines(parseLevel(['S...', '~~c~', '####']))
    expect(found.still).toEqual([{ row: 1, fromCol: 0, toCol: 3, dir: 1, surface: true }])
    expect(findMachines(parseLevel(['S.c.', '####'])).still).toEqual([])
  })
})

describe('the belt', () => {
  const RIGHT = ['S.........', '..........', '>>>>>>>>>>']
  const LEFT = RIGHT.map((row) => row.replaceAll('>', '<'))
  /** The chevrons' columns by row of pixels. */
  const signs = (rows: readonly string[], frame: number, still = false): number[][] => {
    const px = look(simOf(rows), frame, still)
    return Array.from({ length: 9 }, (_, j) => Array.from({ length: 154 }, (_, x) => x + 3).filter((x) => px.at(x, 2 * TILE + 3 + j) === T.panel))
  }
  const points = (rows: readonly string[], frame: number, still = false): number => {
    const m = signs(rows, frame, still)
    let sum = 0
    for (const end of m[0]) for (const mid of m[4]) if (Math.abs(mid - end) <= 4) sum += Math.sign(mid - end)
    return Math.sign(sum)
  }

  it('says which way it runs in a still picture, and runs a pixel for every pixel it carries', () => {
    for (const frame of [0, 5, 30]) for (const still of [false, true]) expect([points(RIGHT, frame, still), points(LEFT, frame, still)]).toEqual([1, -1])
    expect(signs(RIGHT, 9)[4].filter((x) => x > 3)).toEqual(signs(RIGHT, 8)[4].map((x) => x + 1).filter((x) => x < 157))
    expect(signs(RIGHT, 9, true)).toEqual(signs(RIGHT, 48, true))
  })

  it('has the bright line of a floor on top, all along', () => {
    const px = look(simOf(RIGHT), 3)
    for (let x = 0; x < 160; x++) expect(px.at(x, 2 * TILE)).toBe(T.lip)
  })
})

describe('the belt’s pull', () => {
  const ECHO: Echo = { x: 40, y: 20, prevX: 40, prevY: 20, w: 32, h: 4, life: 200 }
  const PULLED: Echo = { ...ECHO, pullY: 72, pullFrom: 40, pullTo: 64 }
  const band = (echo: Echo, frame: number, still = false): Pixels => {
    const px = new Pixels(120, 100)
    art.machines.drawPull(px.ctx as unknown as CanvasRenderingContext2D, echo, { frames: frame, alpha: 1, juice: { reducedMotion: still } } as unknown as WorldState)
    return px
  }
  const NONE = `#${BACK.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase()

  it('fills the free stretch from the belt to the Echo and not a pixel more, and is not there without a pull', () => {
    expect(band(ECHO, 5).calls).toBe(0)
    for (let f = 0; f < 48; f += 5) {
      const px = band(PULLED, f)
      for (let y = 0; y < 100; y++) for (let x = 0; x < 120; x++) expect(px.at(x, y) !== NONE, `${x},${y} on ${f}`).toBe(x >= 40 && x < 64 && y >= 24 && y < 72)
    }
  })

  it('stands where the simulation pulls: beside a post that cuts the line, never across it', () => {
    // The belt's row is full; a solid post stands on it under the Echo's left half.
    const sim = simOf(['S.........', '..........', '..........', '...#......', '>>>>>>>>>>'])
    const echo: Echo = { x: 3 * TILE, y: 2 * TILE, prevX: 3 * TILE, prevY: 2 * TILE, w: 32, h: 4, life: 200 }
    sim.field.echoes.push(echo)
    stepSim(sim, { ...NO_INPUT, echoPressed: false })
    expect(echo.pullY).toBe(4 * TILE)
    const px = new Pixels(160, 5 * TILE)
    art.machines.drawPull(px.ctx as unknown as CanvasRenderingContext2D, echo, stateOf(sim, 9, false))
    const row = 3 * TILE + 8
    const drawn = Array.from({ length: 160 }, (_, x) => x).filter((x) => px.at(x, row) !== NONE)
    expect(drawn.length).toBeGreaterThan(8)
    expect(drawn[0]).toBeGreaterThanOrEqual(4 * TILE)
  })

  it('is no arrow: the same from both sides, in bows that climb', () => {
    const px = band(PULLED, 11)
    for (const row of cut(px, 40, 24, 24, 48)) expect([...row].reverse()).toEqual(row)
    const bows = (f: number): number[] => cut(band(PULLED, f), 52, 24, 1, 48).flatMap(([hex], y) => (hex === P.lampLit ? [y] : []))
    expect(bows(12)).toEqual(bows(11).map((y) => y - 1).filter((y) => y >= 0))
    expect(bows(3).length).toBeGreaterThan(1)
    expect(cut(band(PULLED, 3, true), 40, 24, 24, 48)).toEqual(cut(band(PULLED, 40, true), 40, 24, 24, 48))
  })
})

describe('the saw', () => {
  const ROWS = ['S........', '....z....', '....z....', '....z....', '#########']
  const X = 4 * TILE
  /** How far the drawing of one tile reaches to either side, in px from the tile's edge. */
  const spare = (px: Pixels, row: number): number => {
    const box = cut(px, X, row * TILE, TILE, TILE)
    const cols = box[0].map((_, i) => box.some((r) => r[i] !== '#280028'))
    return cols.indexOf(true)
  }

  it('fills its tiles from edge to edge exactly while it cuts, with a hard bright edge', () => {
    const sim = simOf(ROWS)
    const zones = findForceZones(sim.map).filter((z) => z.kind === 'saw-blade')
    for (let f = 0; f < SAW_PERIOD_F; f++) {
      const px = look(sim, f)
      for (let row = 1; row <= 3; row++) {
        const cuts = zones.some((z) => sawCutting(z, f))
        expect(spare(px, row) === 0, `frame ${f}, row ${row}`).toBe(cuts)
        const teeth = cut(px, X, row * TILE, TILE, TILE).flat().filter((hex) => hex === T.panelLit).length
        expect(teeth > 12, `teeth on ${f}`).toBe(cuts)
      }
    }
  })

  it('says it is coming for twenty frames: a lamp and the tips of its teeth', () => {
    const sim = simOf(ROWS)
    for (let f = SAW_CUT_F; f < SAW_PERIOD_F; f++) {
      const px = look(sim, f)
      const warns = f >= SAW_PERIOD_F - 20
      expect(sawSays(f)).toBe(warns ? 'warning' : 'in')
      expect(cut(px, X + 5, TILE + 4, 6, 4).flat().includes(T.hazard), `lamp on ${f}`).toBe(warns)
      expect(cut(px, X, 2 * TILE, 4, TILE).flat().includes(T.trimLit), `tips on ${f}`).toBe(warns)
    }
  })

  it('leaves its slot in sight while the blade is in', () => {
    const px = look(simOf(ROWS), SAW_CUT_F + 5)
    for (let y = 2 * TILE; y < 3 * TILE; y++) expect([px.at(X + 7, y), px.at(X + 8, y)]).toEqual([T.hole, T.hole])
    expect(cut(px, X, TILE, TILE, 4).flat()).toContain(T.hazard)
  })
})

describe('the Spark-Eel', () => {
  const ROWS = ['S............', '}}}}}}}}}}}}}', '}}}}}}Z}}}}}}', '#############']
  const FROM = 4 * TILE
  const TO = 9 * TILE
  const CALM = 60
  const WARN = EEL_CALM_F + 4
  const SHOCK = 200

  it('has three pictures that nobody mixes up, without colour and with reduced motion', () => {
    const sim = simOf(ROWS)
    const grey = (f: number): number[] => cut(look(sim, f, true), FROM, TILE + 3, TO - FROM, 2 * TILE - 3).flat().map(luminance)
    const [calm, warn, shock] = [CALM, WARN, SHOCK].map(grey)
    const differ = (a: number[], b: number[]): number => a.filter((v, i) => Math.abs(v - b[i]) > 0.08).length / a.length
    for (const [a, b] of [[calm, warn], [warn, shock], [calm, shock]]) expect(differ(a, b)).toBeGreaterThan(0.12)
    const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length
    expect(mean(shock)).toBeGreaterThan(mean(warn) * 1.8)
    expect(mean(warn)).toBeGreaterThan(mean(calm) * 1.2)
    // Orange warns, white is electric, and neither is there while it dozes.
    const inks = (f: number): Set<string> => new Set(cut(look(sim, f), FROM + 6, 2 * TILE, TO - FROM - 12, TILE).flat())
    expect([inks(SHOCK).has('#FFFFFF'), inks(CALM).has('#FFFFFF')]).toEqual([true, false])
  })

  it('follows the simulation’s clock, and its stretch is plain to see on every frame: five tiles between two posts', () => {
    const sim = simOf(ROWS)
    const stretch = findForceZones(sim.map).find((z) => z.kind === 'spark-eel')!.stretch!
    expect([Math.min(...stretch.map((c) => c.x)), Math.max(...stretch.map((c) => c.x)) + TILE]).toEqual([FROM, TO])
    for (let f = 0; f < EEL_PERIOD_F; f += 3) {
      expect(eelSays(f, false).phase).toBe(eelPhase(f))
      const px = look(sim, f)
      const lamp = (x: number): string => px.at(x, 3 * TILE - 6)
      expect(lamp(FROM + 2), `post on ${f}`).toBe(lamp(TO - 3))
      expect(px.at(FROM - 3, 3 * TILE - 8), 'the water beside it is lighter').not.toBe(px.at(FROM + 8, 3 * TILE - 8))
    }
  })

  it('fills the lamps of its posts while it is calm', () => {
    const lamps = Array.from({ length: EEL_CALM_F }, (_, f) => eelSays(f, false).lamps)
    expect([lamps[0], lamps.at(-1), eelSays(EEL_CALM_F, false).lamps]).toEqual([0, POST_LAMPS - 1, POST_LAMPS])
    for (let f = 1; f < lamps.length; f++) expect([0, 1]).toContain(lamps[f] - lamps[f - 1])
  })

  it('never flashes more than three times in a second, holds the shock steady, and does not blink with reduced motion', () => {
    const sim = simOf(ROWS)
    expect(flashes(sim, [FROM + 8, TILE + 4, 40, 24], EEL_PERIOD_F + 60)).toBeLessThanOrEqual(3)
    const bright = Array.from({ length: 45 }, (_, i) => eelSays(EEL_CALM_F + i, false).bright)
    expect(bright[0]).toBe(true)
    expect(bright).toContain(false)
    expect(Array.from({ length: 45 }, (_, i) => eelSays(EEL_CALM_F + i, true).bright)).not.toContain(false)
    const white = (f: number, still: boolean): number => cut(look(sim, f, still), FROM, TILE, TO - FROM, 2 * TILE).flat().filter((hex) => hex === '#FFFFFF').length
    const first = white(195, false)
    for (let f = 196; f < EEL_PERIOD_F; f += 4) expect(white(f, false)).toBe(first)
    for (const [a, b] of [[CALM, CALM + 9], [WARN, WARN + 20], [SHOCK, SHOCK + 20]]) expect(cut(look(sim, a, true), FROM + 6, TILE, TO - FROM - 12, 2 * TILE)).toEqual(cut(look(sim, b, true), FROM + 6, TILE, TO - FROM - 12, 2 * TILE))
  })
})

describe('switches, gates and timed doors', () => {
  const ROWS = ['S.................', '..................', '..................', '..s...D....s...K.T', '##################']

  /** The sign on a plate whose upper left corner is at (x, y), as rows of marks. */
  const sign = (px: Pixels, x: number, y: number): string[] => cut(px, x + 2, y + 2, 7, 7).map((row) => row.map((hex) => (hex === T.hole ? '#' : '.')).join(''))

  it('gives a switch and its door the same sign, and the next pair another', () => {
    const px = look(simOf(ROWS), 0)
    const [first, gate] = [sign(px, 2 * TILE + 3, 3 * TILE - 26), sign(px, 6 * TILE + 3, TILE + 18)]
    const [second, shutter] = [sign(px, 11 * TILE + 3, 3 * TILE - 26), sign(px, 15 * TILE + 3, TILE + 18)]
    expect(first).toEqual([...PAIR_SIGNS[0]])
    expect(gate).toEqual(first)
    expect(second).toEqual([...PAIR_SIGNS[1]])
    expect(shutter).toEqual(second)
    // By shape alone: any two differ in a good part of their pixels.
    PAIR_SIGNS.forEach((a, i) => PAIR_SIGNS.slice(i + 1).forEach((b) => {
      expect([...a.join('')].filter((ch, k) => ch !== b.join('')[k]).length).toBeGreaterThanOrEqual(8)
    }))
  })

  it('lights both signs while the switch is held, and clears the way through the gate', () => {
    const sim = simOf(ROWS)
    const free = (): boolean => cut(look(sim, 0), 6 * TILE + 5, TILE + 12, 6, 34).flat().every((hex) => hex === '#280028')
    expect(free()).toBe(false)
    sim.player.x = 2 * TILE
    sim.player.y = 3 * TILE
    stepSim(sim, { ...NO_INPUT, echoPressed: false })
    expect(sim.switches.doors[0].open).toBe(true)
    expect(free()).toBe(true)
    const px = look(sim, 0)
    expect([px.at(2 * TILE + 4, 3 * TILE - 25), px.at(6 * TILE + 4, TILE + 1)]).toEqual([INK.echo, INK.echo])
  })

  /** The lamps lit in a door's left jamb, from the floor up, and their colour. */
  const jamb = (px: Pixels, x: number): string[] => {
    const inks: string[] = []
    for (let y = 4 * TILE - 1; y >= TILE; y--) {
      const hex = px.at(x + 1, y)
      if (hex !== T.hole && hex !== T.bodyDeep && (y === 4 * TILE - 1 || px.at(x + 1, y + 1) !== hex)) inks.push(hex)
    }
    return inks
  }

  it('counts down in its jambs how long a timed door stays open, the last two lamps in orange', () => {
    const sim = simOf(ROWS)
    const door = sim.timedDoors.find((d) => d.switched !== true)!
    let before = DOOR_LAMPS
    for (let f = 0; f < TIMED_DOOR_PERIOD_F; f++) {
      const open = timedDoorOpen(door, f)
      const px = look(sim, f)
      const lit = jamb(px, door.x)
      const { lamps } = doorSays(door, f)
      expect(doorSays(door, f).open).toBe(open)
      expect(lit, `frame ${f}`).toHaveLength(lamps)
      // Open, one sees through it; shut, not.
      expect(px.at(door.x + 8, door.y + 30) === '#280028', `way on ${f}`).toBe(open)
      if (!open) continue
      expect(lamps).toBeLessThanOrEqual(before)
      expect(lamps).toBe(Math.ceil(((TIMED_DOOR_OPEN_F - f) / TIMED_DOOR_OPEN_F) * DOOR_LAMPS))
      expect(new Set(lit)).toEqual(new Set([lamps <= 2 ? T.hazard : T.glassLit]))
      before = lamps
    }
    expect(before).toBe(1)
  })

  it('counts a switch-started door down from the touch, and shows no lamp while it is shut', () => {
    const sim = simOf(ROWS)
    const door = sim.timedDoors.find((d) => d.switched === true)!
    expect(jamb(look(sim, 0), door.x)).toEqual([])
    door.openUntil = 100 + SWITCH_TIMED_DOOR_OPEN_F
    expect(jamb(look(sim, 100), door.x)).toHaveLength(DOOR_LAMPS)
    expect(jamb(look(sim, 100 + SWITCH_TIMED_DOOR_OPEN_F - 1), door.x)).toEqual([T.hazard])
    expect(jamb(look(sim, 100 + SWITCH_TIMED_DOOR_OPEN_F), door.x)).toEqual([])
  })
})

describe('no flashing', () => {
  it.each([
    ['a stream and its skin', STREAM, [16, 2 * TILE, 48, 20]],
    ['a belt', ['S.........', '..........', '>>>>>>>>>>'], [16, 2 * TILE, 40, TILE]],
    ['a saw', ['S....', '..z..', '..z..', '#####'], [2 * TILE, TILE, TILE, 2 * TILE]],
  ] as const)('%s: no spot goes bright more than three times in a second', (_, rows, box) => {
    expect(flashes(simOf(rows), box, 200)).toBeLessThanOrEqual(3)
  })
})

describe('the showcase room', () => {
  const MAP: TileMap = parseLevel(LEVEL_ROWS)

  it('has every machine once, and draws only what is in view', () => {
    const found = findMachines(MAP)
    expect([found.eels.length, new Set(found.belts.map((b) => b.dir)).size, found.saws.length]).toEqual([1, 2, 3])
    const sim = createSim(MAP, undefined, {})
    let most = 0
    for (let cam = 0; cam <= MAP.cols * TILE - 398; cam += 100) {
      const px = new Pixels(MAP.cols * TILE, MAP.rows * TILE)
      art.machines.draw(px.ctx as unknown as CanvasRenderingContext2D, stateOf(sim, 200, false), 398, cam, MAP.rows * TILE - VIEW_H)
      if (cam > 0) most = Math.max(most, px.calls)
    }
    expect(most).toBeLessThan(160)
  })

  it('paints all its pictures when the room starts, and none in the middle of play', () => {
    const sim = createSim(MAP, undefined, {})
    look(sim, 0)
    const doc = (globalThis as unknown as { document: { createElement: () => unknown } }).document
    const create = doc.createElement
    let made = 0
    doc.createElement = () => {
      made++
      return create()
    }
    for (let f = 1; f < EEL_PERIOD_F * 2; f += 7) look(sim, f)
    for (const door of sim.timedDoors) if (door.switched === true) door.openUntil = 900
    sim.switches.doors[0].open = true
    look(sim, 800)
    expect(made).toBe(0)
  })

  it('can be walked to the flag by small Pip with one Echo, in half a minute without a stop to look', () => {
    const sim = createSim(MAP, undefined, {})
    const col = (): number => sim.player.x / TILE
    const step = (keys: Partial<typeof NO_INPUT & { echoPressed: boolean }>): void => stepSim(sim, { ...NO_INPUT, echoPressed: false, ...keys })
    const until = (what: string, done: () => boolean, keys: (t: number) => Partial<typeof NO_INPUT & { echoPressed: boolean }>): void => {
      for (let t = 0; !done(); t++) {
        if (t > 900) throw new Error(`${what}: still at ${col().toFixed(1)}`)
        step(keys(t))
      }
    }
    const walk = (to: number): void => until(`walk to ${to}`, () => col() >= to, () => ({ right: true }))
    const jumpTo = (to: number): void => until(`jump to ${to}`, () => col() >= to && sim.player.grounded, (t) => ({ right: true, jump: t < 30, jumpPressed: t === 0 }))
    walk(57)
    jumpTo(60)
    walk(PLACES.saw - 3)
    until('the saw', () => sim.frames % SAW_PERIOD_F === SAW_CUT_F, () => ({}))
    walk(PLACES.hold - 2.5)
    until('stand', () => sim.player.vx === 0, () => ({}))
    until('the Echo', () => sim.field.echoes.length > 0, (t) => ({ jump: t < 3, jumpPressed: t === 0, echoPressed: t === 3 }))
    step({})
    expect(sim.switches.doors[0].open).toBe(true)
    walk(PLACES.timed - 3)
    until('the timed door', () => sim.frames % TIMED_DOOR_PERIOD_F === 0, () => ({}))
    walk(PLACES.shutter + 2)
    until('the flag', () => sim.goalReached, () => ({ right: true }))
    expect(sim.deaths).toBe(0)
    expect(sim.frames / 60).toBeLessThan(30)
    expect(sim.frames / 60).toBeGreaterThan(20)
    expect(isSolid(tileAt(MAP, PLACES.saw, 17))).toBe(false)
  })
})
