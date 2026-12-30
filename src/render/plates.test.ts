// A switch placed by its cell (`SimRules.plates`): one switch, drawn once as a flat plate as wide as what it presses
// with, and nothing at all without the rule.
import { beforeEach, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, stepSim, type SimRules, type SimState } from '../game/sim.ts'
import { gateCued, type Door } from '../game/switches.ts'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK, PRISM_PAINT } from './art/palette.ts'
import { Juice } from './juice.ts'
import { drawPlates, PLATE_CABLE_FLASH_F, PLATE_DOWN_PX, PLATE_UP_PX, PLATE_WIRE_DIM } from './plate-draw.ts'
import { WorldPainter } from './world.ts'

const ROWS = ['....................', '....................', '....................', '....................', '.S....s..M.....D..F.', '####################']
const MAP = parseLevel(ROWS)
const STILL = { ...NO_INPUT, echoPressed: false }
const sim = (rules: SimRules = {}): SimState => createSim(MAP, NO_ASSISTS, rules)
const cells = (s: SimState): number[] => s.switches.switches.map((sw) => sw.x / TILE)

/** A context that notes where sprites are drawn; everything else does nothing. */
function recorder(): { ctx: CanvasRenderingContext2D; at: [number, number][] } {
  const at: [number, number][] = []
  const target: Record<string, unknown> = {
    fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1,
    drawImage: (_: unknown, ...n: number[]): void => { at.push(n.length > 4 ? [n[4], n[5]] : [n[0], n[1]]) },
  }
  return { ctx: new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D, at }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => recorder().ctx }),
  }
})

let painter: WorldPainter | null = null
/** How often something is drawn at the top-left corner of a cell of the plates' row. */
function drawnAt(s: SimState, col: number): number {
  const { ctx, at } = recorder()
  painter ??= new WorldPainter()
  painter.draw(ctx, 320, 0, 0, {
    map: s.map, player: s.player, prevX: s.player.x, prevY: s.player.y, echoes: [], enemies: [], mushrooms: [],
    switches: s.switches, nimbus: s.nimbus, props: s.props, frames: 0, usedBlocks: s.usedBlocks, tick: 0, alpha: 1,
    power: s.power, invuln: 0, checkpointClaimed: false, respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
  })
  return at.filter(([x, y]) => x === col * TILE && y === 4 * TILE).length
}

describe('a switch placed by its cell', () => {
  it('is not there without the rule, and changes nothing then', () => {
    expect(cells(sim())).toEqual([6])
    expect(cells(sim({ plates: [] }))).toEqual([6])
    expect(drawnAt(sim(), 9)).toBe(0)
  })

  it('stands beside the tiles\' own, and one in a cell that has an `s`, or named twice, is one switch', () => {
    expect(cells(sim({ plates: [{ col: 9, row: 4 }] }))).toEqual([6, 9])
    expect(cells(sim({ plates: [{ col: 6, row: 4 }, { col: 9, row: 4 }, { col: 9, row: 4 }] }))).toEqual([6, 9])
  })

  it('is pressed by the Mirror-Slime at home on it, and holds the gate next to it', () => {
    for (const [rules, open] of [[{ plates: [{ col: 9, row: 4 }] }, true], [{}, false]] as const) {
      const s = sim(rules)
      stepSim(s, STILL)
      expect(s.switches.doors[0].open).toBe(open)
    }
  })

  it('presses over all its tiles, and one that covers an `s` is not a second switch', () => {
    const s = sim({ plates: [{ col: 8, row: 4, tiles: 3 }] })
    expect(s.switches.switches[1]).toMatchObject({ x: 8 * TILE, w: 3 * TILE })
    expect(cells(sim({ plates: [{ col: 5, row: 4, tiles: 3 }] }))).toEqual([6])
  })

  it('leaves the picture of an `s` alone, also when it names the same cell', () => {
    expect(drawnAt(sim({ plates: [{ col: 6, row: 4 }] }), 6)).toBe(1)
    expect(drawnAt(sim(), 6)).toBe(1)
    // Its own is no sprite.
    expect(drawnAt(sim({ plates: [{ col: 9, row: 4 }] }), 9)).toBe(0)
  })

  type Box = { x: number; y: number; w: number; h: number; alpha: number; color: string }
  /** Every filled box the plates of `s` draw. */
  function boxes(
    s: SimState,
    pressed: boolean,
    opts?: { flashSince?: (door: Door) => number | null; cabled?: (door: Door) => boolean },
  ): Box[] {
    const out: Box[] = []
    const ctx = { fillStyle: '', globalAlpha: 1, fillRect(x: number, y: number, w: number, h: number): void { out.push({ x, y, w, h, alpha: this.globalAlpha, color: this.fillStyle }) } }
    drawPlates(ctx as unknown as CanvasRenderingContext2D, s.switches, () => pressed, INK, opts?.flashSince, opts?.cabled)
    return out
  }

  /** Paint one frame of `s` through the painter (the shell's own path) and return every filled box. */
  function paint(s: SimState, rules: SimRules, gateFlashOnPress = false): Box[] {
    const out: Box[] = []
    const target: Record<string, unknown> = {
      fillStyle: '',
      strokeStyle: '',
      globalAlpha: 1,
      fillRect(x: number, y: number, w: number, h: number): void { out.push({ x, y, w, h, alpha: Number(target.globalAlpha), color: String(target.fillStyle) }) },
      createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
      createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
      createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    }
    const ctx = new Proxy(target, { get: (o, key) => (key in o ? o[key as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
    painter ??= new WorldPainter()
    painter.draw(ctx, 400, 0, 0, {
      map: s.map, player: s.player, prevX: s.player.x, prevY: s.player.y, echoes: s.field.echoes, enemies: s.enemies.enemies, mushrooms: [],
      switches: s.switches, nimbus: s.nimbus, props: s.props, frames: s.frames, usedBlocks: s.usedBlocks, tick: 0, alpha: 1,
      power: s.power, invuln: 0, checkpointClaimed: false, respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
      gateCues: rules.gateCues,
      gateFlashOnPress,
    })
    return out
  }

  it('is drawn once, from end to end of what it presses with, lower under a weight', () => {
    const s = sim({ plates: [{ col: 8, row: 4, tiles: 3 }, { col: 8, row: 4, tiles: 3 }] })
    for (const [pressed, h] of [[false, PLATE_UP_PX], [true, PLATE_DOWN_PX]] as const) {
      const drawn = boxes(s, pressed).filter((b) => b.x >= 8 * TILE && b.x <= 8 * TILE + 1)
      expect(drawn).toHaveLength(3)
      expect(drawn[0]).toMatchObject({ x: 8 * TILE, w: 3 * TILE, y: 5 * TILE - h - 1 })
    }
    expect(boxes(sim(), true)).toEqual([])
  })

  it('has a wire to a gate right under it, dim until it is pressed', () => {
    const rows = ['.S....M......F.', '#########.#####', '....#####.#####', '....#####.#####', '....#####.#####', '....#####D#####', '###############']
    const s = createSim(parseLevel(rows), NO_ASSISTS, { plates: [{ col: 8, row: 0, tiles: 3 }] })
    const gate = s.switches.doors[0]
    const wire = (pressed: boolean) => boxes(s, pressed).filter((b) => b.x > gate.x && b.w < TILE)
    expect(wire(false).map((b) => [b.y, b.y + b.h, b.alpha])).toEqual([[TILE, gate.y, PLATE_WIRE_DIM], [TILE, gate.y, PLATE_WIRE_DIM]])
    expect(wire(true).every((b) => b.alpha === 1)).toBe(true)
  })

  it('runs a cable to a gate elsewhere at the plate\'s row: dim, lit when pressed, and only for a cued (wide) plate', () => {
    const s = sim({ plates: [{ col: 9, row: 4, tiles: 2 }] })
    const sw = s.switches.switches[1]
    const gate = s.switches.doors[0]
    const x0 = sw.x + sw.w
    const w = gate.x - x0
    const y = sw.y + Math.floor(sw.h / 2)
    const cabled = (door: Door) => gateCued(s.switches, door, {})
    const cable = (pressed: boolean) => boxes(s, pressed, { cabled }).filter((b) => (b.x === x0 && b.w === w) || (b.x === x0 - 1 && b.w === w + 2))
    expect(cable(false).map((b) => [b.y, b.h, b.alpha, b.color])).toEqual([[y - 2, 4, PLATE_WIRE_DIM, INK.outline], [y - 1, 2, PLATE_WIRE_DIM, PRISM_PAINT.cyanDeep]])
    expect(cable(true).every((b) => b.alpha === 1)).toBe(true)
    expect(cable(true)[1].color).toBe(PRISM_PAINT.waterLit)
    // A plate whose gate stands under it draws no cable: the vertical wire is all there is.
    const rows = ['.S....M......F.', '#########.#####', '....#####.#####', '....#####.#####', '....#####.#####', '....#####D#####', '###############']
    const under = createSim(parseLevel(rows), NO_ASSISTS, { plates: [{ col: 8, row: 0, tiles: 3 }] })
    expect(boxes(under, false).filter((b) => b.w >= 8 && b.w < TILE)).toEqual([])
    // A one-tile plate is not cued: no cable, as before (plain test-5-2 keeps its look).
    const narrow = sim({ plates: [{ col: 9, row: 4 }] })
    expect(boxes(narrow, false, { cabled: (door) => gateCued(narrow.switches, door, {}) }).filter((b) => b.x >= 9 * TILE && b.w > TILE)).toEqual([])
  })

  it('a wide plate shutting flashes its cable white for 14 frames, from the run\'s own shut frame, then dim', () => {
    // Open floor: a two-tile plate at cols 5-6, its gate at col 12. Walking onto the plate opens the gate;
    // walking off it shuts it and the sim records the frame on the door (`shutF`).
    const room = parseLevel([
      '....................',
      '....................',
      '....................',
      '....................',
      '.S..........D.....F.',
      '####################',
    ])
    const rules: SimRules = { plates: [{ col: 5, row: 4, tiles: 2 }] }
    const s = createSim(room, NO_ASSISTS, rules)
    const door = s.switches.doors[0]
    const sw = s.switches.switches.find((x) => x.plate === true)!
    const x0 = sw.x + sw.w
    const w = door.x - x0
    const cable = (b: Box[]) => b.filter((r) => (r.x === x0 && r.w === w) || (r.x === x0 - 1 && r.w === w + 2))
    const step = (dir: -1 | 0 | 1) => stepSim(s, { ...STILL, left: dir < 0, right: dir > 0 })
    for (let f = 0; f < 300 && s.player.x < 5 * TILE; f++) step(1)
    expect(door.open, 'on the plate the gate opens').toBe(true)
    expect(door.shutF, 'no shut recorded while open').toBeUndefined()
    // lit while pressed
    expect(cable(paint(s, rules)).filter((b) => b.alpha === 1).length).toBeGreaterThanOrEqual(2)
    for (let f = 0; f < 300 && door.shutF === undefined; f++) step(1)
    expect(door.open, 'off the plate the gate shuts').toBe(false)
    expect(door.shutF, 'the sim recorded the shut frame').toBe(s.frames)
    // The frame it shut and through PLATE_CABLE_FLASH_F: white and bright; the next frame: dim again.
    for (let f = 0; f <= PLATE_CABLE_FLASH_F; f++) {
      if (f > 0) step(0)
      const flash = cable(paint(s, rules))
      expect(flash.every((b) => b.alpha === 1), `frame +${f} bright`).toBe(true)
      expect(flash.filter((b) => b.color === INK.white), `frame +${f} white`).toHaveLength(2)
      expect(flash.filter((b) => b.color === INK.white && b.h === 4), `frame +${f} full height`).toHaveLength(1)
    }
    step(0)
    const after = cable(paint(s, rules))
    expect(after.map((b) => b.alpha), 'dark again after the flash').toEqual([PLATE_WIRE_DIM, PLATE_WIRE_DIM])
    expect(after[1]!.color).toBe(PRISM_PAINT.cyanDeep)
  })

  it('a declared gear-and-gate pair gets the same cable and flash; an undeclared gear gets none', () => {
    const room = parseLevel([
      '....................',
      '....................',
      '....................',
      '....................',
      '.S...s......D.....F.',
      '####################',
    ])
    const s = createSim(room, NO_ASSISTS, { gateCues: [{ switchCol: 5, gateCol: 12 }] })
    const door = s.switches.doors[0]
    const sw = s.switches.switches.find((x) => x.plate !== true && x.x === 5 * TILE)!
    const x0 = sw.x + sw.w
    const w = door.x - x0
    const cable = (b: Box[]) => b.filter((r) => (r.x === x0 && r.w === w) || (r.x === x0 - 1 && r.w === w + 2))
    const step = (dir: -1 | 0 | 1) => stepSim(s, { ...STILL, left: dir < 0, right: dir > 0 })
    for (let f = 0; f < 300 && s.player.x < 5 * TILE; f++) step(1)
    expect(door.open, 'the gear opens the gate').toBe(true)
    expect(cable(paint(s, { gateCues: [{ switchCol: 5, gateCol: 12 }] })).length, 'cable drawn while lit').toBeGreaterThanOrEqual(2)
    for (let f = 0; f < 300 && door.shutF === undefined; f++) step(1)
    expect(door.open, 'off the gear the gate shuts').toBe(false)
    expect(door.shutF, 'shut recorded').toBe(s.frames)
    const flash = cable(paint(s, { gateCues: [{ switchCol: 5, gateCol: 12 }] }))
    expect(flash.filter((b) => b.color === INK.white)).toHaveLength(2)
    // The same gear without the declaration: no cable at all.
    expect(cable(paint(s, {})), 'no declared pair, no cable').toEqual([])
  })

  it('a death with the gate open resets it without a flash: open on the death step, shut on the next, no shut frame, cable dim', () => {
    // The plate at cols 5-6, the pit at cols 8-10, the gate at 12. An Echo on the plate holds the gate
    // open while Pip walks into the pit (the plate fixture alone shut it before he fell). The pit death
    // runs after stepSwitches: the gate is still open on the death step, the switch step after it shuts
    // the gate with the reset — no shut frame, no flash, cable dim.
    const room = parseLevel([
      '....................',
      '....................',
      '....................',
      '....................',
      '.S..........D.....F.',
      '########...#########',
    ])
    const rules: SimRules = { plates: [{ col: 5, row: 4, tiles: 2 }] }
    const s = createSim(room, NO_ASSISTS, rules)
    const door = s.switches.doors[0]
    const sw = s.switches.switches.find((x) => x.plate === true)!
    const x0 = sw.x + sw.w
    const w = door.x - x0
    const cable = (b: Box[]) => b.filter((r) => (r.x === x0 && r.w === w) || (r.x === x0 - 1 && r.w === w + 2))
    s.field.echoes.push({ x: sw.x, y: sw.y + sw.h - 4, w: 32, h: 4, life: 300 })
    stepSim(s, STILL)
    expect(door.open, 'the Echo holds the gate open').toBe(true)
    for (let f = 0; f < 300 && s.deaths === 0; f++) stepSim(s, { ...STILL, right: true })
    expect(s.deaths, 'fell into the pit').toBe(1)
    expect(s.lastDeath, 'a pit death').toBe('pit')
    expect(door.open, 'still open on the death step (the pit death follows the switch step)').toBe(true)
    expect(door.shutF, 'no shut frame on the death step').toBeUndefined()
    stepSim(s, STILL)
    expect(door.open, 'shut on the switch step after the death').toBe(false)
    expect(door.shutF, 'no shut frame from the reset').toBeUndefined()
    const after = cable(paint(s, rules))
    expect(after.map((b) => b.alpha), 'dim, no flash').toEqual([PLATE_WIRE_DIM, PLATE_WIRE_DIM])
    expect(after.filter((b) => b.color === INK.white)).toEqual([])
  })

  it('a respawn clears the open frame too: a death inside the flash window leaves no cable flash on the respawned screen', () => {
    // The gear at col 5 opens the gate at 12; the Dream-Eater beside it kills Pip on the next frame, inside
    // the cable's flash window (PLATE_CABLE_FLASH_F 14). The respawn resets the gate (it shuts on the next
    // switch step) and the cable's flash state with it: the door's open frame is cleared, so the shut
    // gate's cable does not flash on the respawned screen.
    const room = parseLevel([
      '....................',
      '....................',
      '....................',
      '.S..sv......D.....F.',
      '####################',
    ])
    const rules: SimRules = { gateCues: [{ switchCol: 5, gateCol: 12 }] }
    const s = createSim(room, NO_ASSISTS, rules)
    const door = s.switches.doors[0]
    let openedAt: number | null = null
    for (let f = 0; f < 300 && s.deaths === 0; f++) {
      stepSim(s, { ...STILL, right: true })
      if (openedAt === null && door.openF !== undefined) openedAt = door.openF
    }
    expect(s.deaths, 'the eater kills him beside the gear').toBe(1)
    expect(openedAt, 'the gate opened before the death').not.toBeNull()
    expect(s.frames - openedAt!, 'the death is inside the flash window').toBeLessThanOrEqual(PLATE_CABLE_FLASH_F)
    expect(door.openF, 'the respawn cleared the open frame').toBeUndefined()
    expect(door.shutF, 'no shut frame from the reset').toBeUndefined()
    // On the respawned screen the cable is dim: no white flash.
    const after = paint(s, rules, true)
    expect(after.filter((b) => b.color === INK.white), 'no flash on the respawned screen').toEqual([])
  })

  it('gateFlashOnPress paints the flash from the open frame (openF), not from a shut: white at age 0, none at age 15', () => {
    // A level that declares gateFlashOnPress (B-1 to B-3): the cable's one flash follows the frame the
    // gear was pressed and the gate opened (door.openF). Through the painter: white at the open frame
    // and through PLATE_CABLE_FLASH_F frames, none at age 15; without the declaration the open frame
    // draws no white (the level flashes on the shut instead).
    const room = parseLevel([
      '....................',
      '....................',
      '....................',
      '.S...s......D.....F.',
      '####################',
    ])
    const rules: SimRules = { gateCues: [{ switchCol: 5, gateCol: 12 }] }
    const s = createSim(room, NO_ASSISTS, rules)
    const door = s.switches.doors[0]
    for (let f = 0; f < 300 && door.openF === undefined; f++) stepSim(s, { ...STILL, right: true })
    expect(door.open, 'the gear opens the gate').toBe(true)
    expect(typeof door.openF, 'the open frame is recorded').toBe('number')
    expect(door.shutF, 'no shut frame while the gate is open').toBeUndefined()
    const openF = door.openF!
    const white = (frames: number, declared: boolean): number => {
      s.frames = frames
      return paint(s, rules, declared).filter((b) => b.color === INK.white).length
    }
    expect(white(openF, true), 'age 0: the cable flashes white from the open frame').toBeGreaterThan(0)
    expect(white(openF + PLATE_CABLE_FLASH_F, true), 'age 14: still the flash').toBeGreaterThan(0)
    expect(white(openF + PLATE_CABLE_FLASH_F + 1, true), 'age 15: no flash').toBe(0)
    expect(white(openF, false), 'gateFlashOnPress off: the open frame draws no white').toBe(0)
  })
})
