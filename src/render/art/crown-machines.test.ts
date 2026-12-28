import { beforeAll, describe, expect, it } from 'vitest'
import { createDoor, createSwitch, createSwitchField, stepSwitches } from '../../game/switches.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { CROWN_SWITCH_NUDGE_PX, CrownMachines, hatchTiles, liveLamp, type LampsNow } from '../crown-machines.ts'
import { lampAt, SHOW_F } from '../crown-shown.ts'
import { NOTHING, Pixels, installPixelCanvas } from '../pixel-canvas.ts'
import { CLOCK_GATE, CLOCK_GATE_OPEN, CLOCK_LIGHT_H, CROWN_INKS, FACE, GATE, GATE_H, GATE_JAMB, GATE_OPEN, GATE_W, PLATE_HANG_PX, PLATE_PUSHED_PX, clockSwitchMask, containerMask, flagMask, goalMask, hatch, lampMask, plateMask, switchMask } from './crown-machines.ts'
import { SLING_H } from './harbour.ts'
import type { Mask } from './mask.ts'
import { CROWN_TERRAIN, INK } from './palette.ts'

const grey = (ch: string): number => {
  if (ch === '.') return 190
  const n = parseInt(CROWN_INKS[ch].slice(1), 16)
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)
}
/** How many pixels differ plainly without colour; the sky behind an open pixel is a middle grey. */
const apart = (a: Mask, b: Mask): number => a.reduce((n, row, y) => n + [...row].filter((ch, x) => Math.abs(grey(ch) - grey(b[y][x])) > 45).length, 0)
const letters = (mask: Mask): Set<string> => new Set(mask.join('').replace(/\./g, ''))

describe('the machines of the Crown', () => {
  const all: readonly (readonly [string, Mask])[] = [
    ['gate', GATE], ['open gate', GATE_OPEN], ['hatch', hatch(3, false)], ['open hatch', hatch(3, true)], ['switch', switchMask(false)], ['bumped switch', switchMask(false, true)], ['clock gate', CLOCK_GATE], ['open clock gate', CLOCK_GATE_OPEN], ['pressed switch', switchMask(true)],
    ['lit lamp', lampMask('lit')], ['dark lamp', lampMask('dark')], ['flash', lampMask('flash')], ['flag', flagMask(false)], ['claimed flag', flagMask(true)], ['goal', goalMask(0)],
    ['free plate', plateMask(false, 64)], ['held plate', plateMask(true, 64)], ['timber container', containerMask(5, 2, 'timber')], ['teal container', containerMask(5, 2, 'teal')],
  ]

  it.each(all)('%s: every row as long as the others, every letter with an ink', (_, mask) => {
    expect(new Set(mask.map((row) => row.length)).size).toBe(1)
    for (const ch of letters(mask)) expect(CROWN_INKS[ch], ch).toMatch(/^#[0-9A-F]{6}$/i)
  })

  it('gives the ghost’s light blue to what is his, and to nothing else', () => {
    const blue = (mask: Mask): boolean => ['R', 'e', 'k'].some((ch) => letters(mask).has(ch))
    expect(all.filter(([, mask]) => !blue(mask)).map(([name]) => name)).toEqual(['clock gate', 'open clock gate', 'dark lamp', 'flag', 'claimed flag', 'goal', 'free plate', 'timber container', 'teal container'])
    expect([CROWN_INKS.e, CROWN_INKS.R, CROWN_INKS.k]).toEqual([INK.echo, INK.echoRim, INK.echoDeep])
  })

  it('hangs the plate on its rods and tells the two containers apart', () => {
    const [free, held] = [plateMask(false, 64), plateMask(true, 64)]
    expect([free[0].length, free.length]).toEqual([64, PLATE_HANG_PX + 2])
    expect([held[0].length, held.length]).toEqual([64, PLATE_PUSHED_PX + 2])
    expect(free.join('')).not.toContain('e')
    expect(held.join('')).toContain('e')
    const [a, b] = [containerMask(5, 2, 'timber'), containerMask(5, 2, 'teal')]
    expect([a[0].length, a.length]).toEqual([80, SLING_H + 32])
    expect([b[0].length, b.length]).toEqual([80, SLING_H + 32])
    expect(apart(a, b)).toBeGreaterThan(200)
    // The sling hangs above the chest: the chest starts at SLING_H.
    for (const c of [a, b]) {
      expect(c.slice(0, SLING_H).join('')).not.toContain('B')
      expect(c[SLING_H]).toBe('o'.repeat(80))
      expect(c[SLING_H + 1]!.slice(2, -2)).toMatch(/^[GIig]+$/)
    }
  })

  it('shows each state by shape, plain also in grey', () => {
    expect(apart(GATE, GATE_OPEN)).toBeGreaterThan(300)
    expect(apart(hatch(3, false), hatch(3, true))).toBeGreaterThan(500)
    expect(apart(switchMask(false), switchMask(true))).toBeGreaterThan(50)
    expect(apart(CLOCK_GATE, CLOCK_GATE_OPEN)).toBeGreaterThan(300)
    // A gate Pip starts himself must not be taken for one that a ghost holds.
    expect(apart(CLOCK_GATE, GATE)).toBeGreaterThan(60)
    expect(apart(lampMask('lit'), lampMask('dark'))).toBeGreaterThan(90)
    expect(apart(flagMask(false), flagMask(true))).toBeGreaterThan(250)
  })

  it('draws a gate exactly on its box, and leaves its doorway free when it is open', () => {
    for (const mask of [GATE, GATE_OPEN, CLOCK_GATE, CLOCK_GATE_OPEN]) expect([mask[0].length, mask.length]).toEqual([GATE_W, GATE_H])
    expect(GATE.join('')).not.toContain('.')
    expect(CLOCK_GATE.join('')).not.toContain('.')
    for (const row of [...GATE_OPEN, ...CLOCK_GATE_OPEN]) expect(row.slice(GATE_JAMB, GATE_W - GATE_JAMB)).toBe('.'.repeat(GATE_W - GATE_JAMB * 2))
  })

  it('makes a shut hatch a floor with the ground’s own bright line, solid over its whole box, and an open one a free shaft', () => {
    for (const tiles of [2, 3]) {
      const shut = hatch(tiles, false)
      expect([shut[0].length, shut.length]).toEqual([tiles * 16, GATE_H])
      expect(CROWN_INKS.I).toBe(CROWN_TERRAIN.lip)
      for (const y of [1, 2]) expect([...shut[y]].filter((ch) => ch === 'I').length).toBeGreaterThanOrEqual(tiles * 16 - 4)
      // Nothing shows through it, from its top to its foot: the leaves on top, the lacquer and its gold rim under them.
      expect(shut.join('')).not.toContain('.')
      for (let y = 16; y < GATE_H - 4; y++) expect([...shut[y]].filter((ch) => 'BbpKP'.includes(ch)).length, `y ${y}`).toBeGreaterThan(0)
      expect(shut[GATE_H - 4].slice(4, -4)).toBe('D'.repeat(tiles * 16 - 8))
      expect(shut[GATE_H - 1]).toBe('o'.repeat(tiles * 16))
      expect(shut[GATE_H - 2].slice(4, -4)).toBe('g'.repeat(tiles * 16 - 8))
      for (const row of hatch(tiles, true)) expect(row.slice(5, -5)).toBe('.'.repeat(tiles * 16 - 10))
    }
  })

  it('counts gates side by side with open air above as one hatch, drawn from its first, and a lone gate as a gate', () => {
    const door = (x: number, y = 0, open = false): { x: number; y: number; open: boolean } => ({ x, y, open })
    const map = parseLevel(['..........', '..........', '#...#.....', '#...#.....', '#DDD#.....', '##########'])
    const doors = [door(16, 32), door(32, 32), door(48, 32), door(96, 32), door(64, 48)]
    expect(doors.map((d) => hatchTiles(map, doors, d))).toEqual([3, 0, 0, 1, 1])
  })

  it('draws a hatch that reaches from wall to wall as one hatch', () => {
    const door = (x: number): { x: number; y: number; open: boolean } => ({ x, y: 16, open: false })
    const map = parseLevel(['#...#', '#...#', '#...#', '#DDD#', '#####'])
    const doors = [door(16), door(32), door(48)]
    expect(doors.map((d) => hatchTiles(map, doors, d))).toEqual([3, 0, 0])
  })

  it('draws a hatch between two one-way boards as one hatch', () => {
    const door = (x: number): { x: number; y: number; open: boolean } => ({ x, y: 16, open: false })
    const map = parseLevel(['.....', '=...=', '=...=', '=DDD=', '#####'])
    const doors = [door(16), door(32), door(48)]
    expect(doors.map((d) => hatchTiles(map, doors, d))).toEqual([3, 0, 0])
  })

  it('draws the hatch of the longer 5-1 as one hatch, its gallery beside and the chamber open below', () => {
    // The tiles of test-5-1 around the gallery hatch (cols 201..203, door row 14): the gallery floor to the left, the
    // nook and chamber roof to the right, open air above the doors and open chamber below them.
    const rows = Array.from({ length: 18 }, (_, r) => {
      const row = Array.from({ length: 8 }, () => '.')
      if (r <= 14) for (let c = 6; c < 8; c++) row[c] = '#'
      if (r >= 12 && r <= 17) row[0] = '#'
      if (r >= 12 && r <= 14) for (let c = 4; c < 6; c++) row[c] = '#'
      if (r === 14) for (let c = 1; c <= 3; c++) row[c] = 'D'
      return row.join('')
    })
    const map = parseLevel(rows)
    const doors = [16, 32, 48].map((x) => ({ x, y: 192, open: false }))
    expect(doors.map((d) => hatchTiles(map, doors, d))).toEqual([3, 0, 0])
  })

  it('leaves upright gates side by side as gates, also beside a three-tile step', () => {
    const door = (x: number, y: number): { x: number; y: number; open: boolean } => ({ x, y, open: false })
    const map = parseLevel(['......', '.##...', '...##.', '...##.', '.DD##.', '######'])
    const doors = [door(16, 32), door(32, 32)]
    expect(doors.map((d) => hatchTiles(map, doors, d))).toEqual([1, 1])
  })

  it('takes a hatch’s open state door by door', () => {
    const shut = hatch(2, false)
    const open = hatch(2, true)
    const mixed = hatch(2, [true, false])
    for (let y = 0; y < GATE_H; y++) {
      expect(mixed[y].slice(0, 16), `left ${y}`).toBe(open[y].slice(0, 16))
      expect(mixed[y].slice(16), `right ${y}`).toBe(shut[y].slice(16))
    }
    expect(mixed).not.toEqual(shut)
    expect(mixed).not.toEqual(open)
  })

  describe('drawn on the boxes', () => {
    beforeAll(installPixelCanvas)
    type Drawn = { readonly img: HTMLCanvasElement & { px: Pixels }; readonly x: number; readonly y: number }
    const draw = (map: ReturnType<typeof parseLevel>, doors: readonly { x: number; y: number; open: boolean }[], door: { x: number; y: number; open: boolean }): Drawn[] => {
      const seen: Drawn[] = []
      const ctx = { drawImage: (img: Drawn['img'], x: number, y: number) => void seen.push({ img, x, y }) } as unknown as CanvasRenderingContext2D
      new CrownMachines().drawDoor(ctx, map, doors, door)
      return seen
    }

    it('draws a hatch in each door’s own state', () => {
      const map = parseLevel(['.....', '#...#', '#...#', '#DDD#', '#####'])
      const doors = [{ x: 16, y: 16, open: true }, { x: 32, y: 16, open: false }]
      const [one] = draw(map, doors, doors[0])
      expect([one.x, one.y, one.img.width]).toEqual([16, 16, 32])
      // The open door's tile is free sky; the shut door's still has its leaf.
      expect(one.img.px.at(8, 8)).toBe(NOTHING)
      expect(one.img.px.at(24, 8)).not.toBe(NOTHING)
    })

    it('draws two upright gates side by side as two gates', () => {
      const map = parseLevel(['......', '.##...', '......', '......', '.DD...'])
      const doors = [{ x: 16, y: 32, open: false }, { x: 32, y: 32, open: false }]
      for (const door of doors) {
        const [one] = draw(map, doors, door)
        expect([one.x, one.y, one.img.width]).toEqual([door.x, 32, GATE_W])
      }
    })
  })

  describe('what the game tells them', () => {
    beforeAll(installPixelCanvas)
    const record = (paint: (machines: CrownMachines, ctx: CanvasRenderingContext2D) => void): { images: { img: HTMLCanvasElement & { px: Pixels }; at: number[] }[]; bars: number[][] } => {
      const images: { img: HTMLCanvasElement & { px: Pixels }; at: number[] }[] = []
      const bars: number[][] = []
      const ctx = { fillStyle: '', globalAlpha: 1, drawImage: (img: HTMLCanvasElement & { px: Pixels }, ...at: number[]) => void images.push({ img, at }), fillRect: (...box: number[]) => void bars.push(box) }
      paint(new CrownMachines(), ctx as unknown as CanvasRenderingContext2D)
      return { images, bars }
    }

    it('jolts a bumped switch, which stays unpressed, and leaves a pressed one where it is', () => {
      const [free, bumped, pressed, both] = ([[false, false], [false, true], [true, false], [true, true]] as const).map(([p, b]) => record((m, ctx) => m.drawSwitch(ctx, 32, 48, p, b)).images[0])
      expect(bumped.at).toEqual([free.at[0], free.at[1] - CROWN_SWITCH_NUDGE_PX])
      expect(both.at).toEqual(pressed.at)
      // The glass in the middle is what says pressed, and a bump leaves it alone.
      for (const [x, y] of [[9, 9], [11, 9], [9, 11]]) expect(bumped.img.px.at(x, y)).toBe(free.img.px.at(x, y))
      expect(bumped.img.px.at(13, 9)).not.toBe(pressed.img.px.at(13, 9))
      expect(switchMask(false, true)).not.toEqual(switchMask(false))
    })

    it('rattles a bumped gate in place with a brass bolt at its foot, never lifts it, and does nothing to an open one', () => {
      const map = parseLevel(['....', '.#..', '....', '....', '.D..', '####'])
      const gate = (open: boolean, bumped: boolean, clock = 0): { at: number[]; bars: number[][] } => {
        const r = record((m, ctx) => m.drawDoor(ctx, map, [{ x: 16, y: 32, open }], { x: 16, y: 32, open }, bumped, 0, clock))
        return { at: r.images[0].at, bars: r.bars }
      }
      // The rattle: 1 px either side, every two frames, on the whole gate — no lift, no source crop, no gap under it.
      expect(gate(false, true).at).toEqual([16 + 1, 32])
      expect(gate(false, true, 1).at).toEqual([16 + 1, 32])
      expect(gate(false, true, 2).at).toEqual([16 - 1, 32])
      expect(gate(false, true, 3).at).toEqual([16 - 1, 32])
      expect(gate(false, true, 4).at).toEqual([16 + 1, 32])
      // The whole gate image is drawn, its foot on the floor's line: nothing shows under it.
      const rattle = record((m, ctx) => m.drawDoor(ctx, map, [{ x: 16, y: 32, open: false }], { x: 16, y: 32, open: false }, true))
      expect(rattle.images[0].img.height).toBe(GATE_H)
      expect(rattle.images[0].img.px.at(8, GATE_H - 1)).not.toBe(NOTHING)
      // The bolt sits at the foot of the gate: dark rim, gold body, dark keyhole.
      expect(rattle.bars).toContainEqual([20, 32 + 40, 8, 1])
      expect(rattle.bars).toContainEqual([20, 32 + 41, 8, 6])
      expect(rattle.bars).toContainEqual([20, 32 + 47, 8, 1])
      // A gate that is not bumped, and an open one however bumped, stand exactly where they are with no bolt.
      expect(gate(false, false)).toEqual({ at: [16, 32], bars: [] })
      expect(gate(true, true)).toEqual({ at: [16, 32], bars: [] })
    })

    it('hangs the latching door’s brass hook above it: open and empty unless the door is really latched', () => {
      const map = parseLevel(['....', '.#..', '....', '....', '.D..', '####'])
      const door = (open: boolean, latched: boolean): { at: number[]; bars: number[][] } => {
        const d = { x: 16, y: 32, open, latches: true, latched }
        const r = record((m, ctx) => m.drawDoor(ctx, map, [d], d))
        return { at: r.images[0].at, bars: r.bars }
      }
      const shut = door(false, false)
      const latched = door(true, true)
      // A door held open by its switch or by Pip in the doorway (open, not latched): the hook stays open — it
      // must not promise the door will stay up.
      const heldOpen = door(true, false)
      // The bracket on the wall above the doorway, at the door's own column.
      for (const d of [shut, latched, heldOpen]) {
        expect(d.bars).toContainEqual([15, 32 - 22, 18, 7])
        expect(d.bars).toContainEqual([16, 32 - 21, 16, 5])
        expect(d.bars).toContainEqual([22, 32 - 16, 5, 12])
      }
      // Open hook: two prongs apart, nothing between them (shut, and held open without a latch).
      for (const openHook of [shut, heldOpen]) {
        expect(openHook.bars).toContainEqual([17, 32 - 8, 5, 11])
        expect(openHook.bars).toContainEqual([27, 32 - 8, 5, 11])
        expect(openHook.bars).not.toContainEqual([15, 32 - 8, 18, 13])
      }
      // Latched: one closed jaw around the raised leaf, in the gate's own colours.
      expect(latched.bars).toContainEqual([15, 32 - 8, 18, 13])
      expect(latched.bars).not.toContainEqual([17, 32 - 8, 5, 11])
      expect(latched.bars).toContainEqual([19, 32 - 5, 10, 7])
      expect(latched.bars).toContainEqual([20, 32 - 4, 8, 5])
      // A plain door carries no hook.
      const plain = record((m, ctx) => m.drawDoor(ctx, map, [{ x: 16, y: 32, open: false }], { x: 16, y: 32, open: false }))
      expect(plain.bars).toEqual([])
    })

    it('drives the hook from the real switch and latch: pressed opens, past the door latches, back left clears', () => {
      // The real switch field: a latching door and its switch beside it.
      const map = parseLevel(['....', '.#..', '....', '....', '.D..', '####'])
      const field = createSwitchField()
      const sw = createSwitch(16, 8)
      const d = createDoor(16, 32, 16, 48, true)
      field.switches.push(sw)
      field.doors.push(d)
      const hookBars = (): number[][] => record((m, ctx) => m.drawDoor(ctx, map, field.doors, d)).bars
      const closedHook = (bars: number[][]): boolean => bars.some((b) => b[0] === 15 && b[1] === 32 - 8 && b[2] === 18 && b[3] === 13)
      // Shut, Pip left of the door: the hook is open.
      stepSwitches(field, { x: 0, y: 32, w: 12, h: 14 }, [])
      expect([d.open, d.latched]).toEqual([false, false])
      expect(closedHook(hookBars())).toBe(false)
      // Pip on the switch: the door opens but is not latched yet; the hook stays open.
      stepSwitches(field, { x: 16, y: 8, w: 12, h: 14 }, [])
      expect([d.open, d.latched]).toEqual([true, false])
      expect(closedHook(hookBars())).toBe(false)
      // Past the door's right edge, off the switch: the door latches open and the hook closes on the leaf.
      stepSwitches(field, { x: 40, y: 32, w: 12, h: 14 }, [])
      expect([d.open, d.latched]).toEqual([true, true])
      expect(closedHook(hookBars())).toBe(true)
      // Back clear of the door's left edge: the latch clears and the hook opens again.
      stepSwitches(field, { x: 0, y: 32, w: 12, h: 14 }, [])
      expect([d.open, d.latched]).toEqual([false, false])
      expect(closedHook(hookBars())).toBe(false)
    })

    it('wears the clock face on the clock gate’s gear: the same wheel with an ivory dial and the hands', () => {
      const face = clockSwitchMask(false)
      const wheel = switchMask(false)
      expect(face.map((row) => row.length)).toEqual(wheel.map((row) => row.length))
      expect(face).not.toEqual(wheel)
      // The dial is ivory (I/i) where the ghost's wheel has its blue glass (e/k): the face reads as a clock.
      expect(face[8]![11], 'the clock dial at (11,8)').toBe('i')
      expect(wheel[8]![11], 'the ghost wheel’s glass at (11,8)').toBe('k')
      expect(face.join('')).toContain('I')
      expect(wheel.join('')).not.toContain('I')
      expect(clockSwitchMask(true)).not.toEqual(face)
      expect(clockSwitchMask(false, true)).not.toEqual(face)
      // The draw uses the clock mask for a clock switch, and the plain wheel for every other.
      const [plain, clock] = [false, true].map((c) => record((m, ctx) => m.drawSwitch(ctx, 32, 48, false, false, c)).images[0].img)
      expect(clock.px.at(11, 8)).not.toBe(plain.px.at(11, 8))
    })

    it('lets the light in a clock gate sink with its time, to the foot of the slot', () => {
      const light = (left: number): number[][] => record((m, ctx) => m.drawClockGate(ctx, 16, 32, left)).bars
      expect(light(0)).toEqual([])
      const [full, half, last] = [1, 0.5, 0.001].map((left) => light(left)[0][3])
      expect([full, half, last]).toEqual([CLOCK_LIGHT_H, CLOCK_LIGHT_H / 2, 1])
      for (const left of [1, 0.5, 0.001]) for (const [, y, , h] of light(left)) expect(y + h).toBe(32 + GATE_H - 3)
      expect(light(1).map(([x]) => x)).toEqual([17, 16 + GATE_W - 2])
    })

    it('draws a Crown plate on its cell, its pad by its state, and a Crown container under its sling', () => {
      const sw = { x: 32, y: 48, w: 64, h: 16, plate: true, hangs: true }
      const field = { switches: [sw], doors: [] }
      const pad = (lit: boolean): { at: number[]; img: HTMLCanvasElement & { px: Pixels } } => {
        const seen: { at: number[]; img: HTMLCanvasElement & { px: Pixels } }[] = []
        const ctx = { fillStyle: '', globalAlpha: 1, drawImage: (img: HTMLCanvasElement & { px: Pixels }, ...at: number[]) => void seen.push({ at, img }), fillRect: () => {} }
        new CrownMachines().drawPlate(ctx as unknown as CanvasRenderingContext2D, field as never, sw as never, lit)
        return seen[0]!
      }
      const [free, held] = [pad(false), pad(true)]
      expect(free.at).toEqual([32, 47])
      expect(held.at).toEqual([32, 47])
      expect(free.img.height).toBe(PLATE_HANG_PX + 2)
      expect(held.img.height).toBe(PLATE_PUSHED_PX + 2)
      const cont: { at: number[]; img: HTMLCanvasElement & { px: Pixels } }[] = []
      const ctx = { drawImage: (img: HTMLCanvasElement & { px: Pixels }, ...at: number[]) => void cont.push({ at, img }) }
      new CrownMachines().drawContainer(ctx as unknown as CanvasRenderingContext2D, 80, 200, 5, 2, 'teal')
      expect(cont[0]!.at).toEqual([80, 200 - SLING_H])
      expect([cont[0]!.img.width, cont[0]!.img.height]).toEqual([80, SLING_H + 32])
    })

    it('shows on every lamp where the one ghost is', () => {
      const now = (over: Partial<LampsNow>): LampsNow => ({ room: 1, ghost: 'home', still: false, ...over })
      const kinds = (n: LampsNow): string[] => [0, 1, 2].map((i) => liveLamp(i, n).kind)
      expect(kinds(now({}))).toEqual(['lit', 'lit', 'lit'])
      expect(kinds(now({ ghost: 'carried' }))).toEqual(['dark', 'dark', 'lit'])
      expect(kinds(now({ ghost: 'out' }))).toEqual(['dark', 'recall', 'lit'])
      const fly = { fromX: 10, fromY: 20, t: 0.5 }
      expect(kinds(now({ fly }))).toEqual(['lit', 'coming', 'lit'])
      expect(liveLamp(1, now({ fly }))).toEqual({ kind: 'coming', t: 0.5, x: 10, y: 20 })
      const take = { room: 0, t: 0.25, toX: 5, toY: 6 }
      expect(kinds(now({ ghost: 'carried', take }))).toEqual(['taken', 'dark', 'lit'])
      expect(liveLamp(0, now({ ghost: 'carried', take }))).toEqual({ kind: 'taken', t: 0.25, x: 5, y: 6 })
      // Placed at once, he is out and no longer on his way to Pip; reduced motion has no flights at all.
      expect(kinds(now({ ghost: 'out', take }))).toEqual(['dark', 'recall', 'lit'])
      expect(kinds(now({ fly, still: true }))).toEqual(['lit', 'lit', 'lit'])
      expect(kinds(now({ ghost: 'carried', take, still: true }))).toEqual(['dark', 'dark', 'lit'])
    })
  })

  it('takes the ghost out of a shown lamp and brings him home, once in every showing', () => {
    const kinds = (look: 'taken' | 'coming'): string[] => {
      const seen: string[] = []
      for (let f = 0; f < SHOW_F; f++) {
        const { kind } = lampAt(look, f, 0, 0)
        if (seen.at(-1) !== kind) seen.push(kind)
      }
      return seen
    }
    expect(kinds('taken')).toEqual(['taken', 'dark', 'lit'])
    expect(kinds('coming')).toEqual(['coming', 'lit', 'dark'])
    expect(new Set(FACE.map((row) => row.length)).size).toBe(1)
    // Reduced motion holds each at its resting state, never mid-flight, whatever the clock says.
    for (const clock of [0, 1, 50, 100]) {
      expect(lampAt('taken', clock, 0, 0, true), `taken ${clock}`).toEqual({ kind: 'lit' })
      expect(lampAt('coming', clock, 0, 0, true), `coming ${clock}`).toEqual({ kind: 'dark' })
      expect(lampAt('lit', clock, 0, 0, true)).toEqual({ kind: 'lit' })
      expect(lampAt('dark', clock, 0, 0, true)).toEqual({ kind: 'dark' })
    }
  })
})
