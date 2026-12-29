// B-3 "The Clockmaker's Yard": the plain room loads, its sign boards draw, its four gear-gate cables end
// at their gates, and the designer's own route clears the level to the bell, small and Super, with the
// gear and its gate whole in the picture at every press (4:3 and 16:9). Tests only.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim } from '../../game/sim.ts'
import { gateBent, gateCued, switchOf, type GateCue } from '../../game/switches.ts'
import { tileAt, isSolid } from '../../physics/tilemap.ts'
import { paletteFor, PRISM_PAINT } from '../../render/art/palette.ts'
import { drawPlates } from '../../render/plate-draw.ts'
import { LEVEL_META, LEVEL_ROWS, SIGNS } from './test-b-3.level.ts'
import { clear, MAP, RULES, T, mk, steps, Pilot, setSH } from './test-b-3-route.ts'

describe('B-3 loads', () => {
  it('is 171 x 25 with four gears and four gates, the Dream-Eater, five flags and the bell, the Goggles and momentum rules', () => {
    expect(LEVEL_ROWS).toHaveLength(25)
    for (const r of LEVEL_ROWS) expect(r).toHaveLength(171)
    const sim = createSim(MAP, NO_ASSISTS, RULES)
    expect(sim.switches.switches.map((s) => Math.round(s.x / T)).sort((a, b) => a - b)).toEqual([23, 78, 103, 120])
    expect(sim.switches.doors.map((d) => Math.round(d.x / T)).sort((a, b) => a - b)).toEqual([24, 79, 104, 125])
    expect(sim.switches.doors.every((d) => d.w === 16 && d.h === 48)).toBe(true)
    expect(sim.enemies.enemies.filter((e) => e.kind === 'dream-eater')).toHaveLength(1)
    expect(sim.checkpoints.map((c) => Math.round(c.x / T))).toEqual([28, 55, 81, 107, 128])
    expect(LEVEL_ROWS[8]![165]).toBe('F')
    expect(LEVEL_META.goggles).toEqual({ maxEchoes: 2, lifeF: 360 })
    expect(LEVEL_META.echoMomentum).toBe(true)
    expect((LEVEL_META as { echoByRunKey?: boolean }).echoByRunKey).toBeUndefined()
    expect(LEVEL_META.wholeGhostPresses).toBe(true)
    expect(LEVEL_META.wallSignOnGround).toBe(true)
    // Never a belt within four open tiles below a gate: no belt tile within 4 rows under any gate.
    for (const d of sim.switches.doors) {
      const col = Math.round(d.x / T)
      for (let r = Math.round((d.y + d.h) / T); r < Math.round((d.y + d.h) / T) + 4; r++) {
        expect(['>', '<'].includes(tileAt(MAP, col, r)), `gate ${col}: no belt under it at row ${r}`).toBe(false)
      }
    }
  })
})

describe('B-3 signs: beltStands (step 1), moves (step 2) and beltRuns (step 4)', () => {
  it('three boards stand on free tiles with solid floor below, no key', () => {
    expect(SIGNS).toHaveLength(3)
    expect(SIGNS.map((s) => [s.sign.col, s.sign.row, s.picture])).toEqual([
      [3, 12, 'beltStands'],
      [31, 8, 'moves'],
      [86, 11, 'beltRuns'],
    ])
    for (const s of SIGNS) {
      expect(s.key, `sign ${s.sign.col}: no key`).toBeUndefined()
      expect(isSolid(tileAt(MAP, s.sign.col, s.sign.row)), `sign ${s.sign.col}: free tile`).toBe(false)
      expect(isSolid(tileAt(MAP, s.sign.col, s.sign.row + 1)), `sign ${s.sign.col}: floor below`).toBe(true)
    }
  })
})

describe('B-3 gear-gate cables: each gear and its gate cued, the cable bends to the gate and ends on its box', () => {
  it('four pairs, all cued and bent; the painted cable ends on the gate at rest, pressed and on the flash', () => {
    const sim = createSim(MAP, NO_ASSISTS, RULES)
    const cues = LEVEL_META.gateCues as readonly GateCue[]
    expect(cues.map((c) => [c.switchCol, c.gateCol, c.bend === true])).toEqual([
      [23, 24, true],
      [78, 79, true],
      [103, 104, true],
      [120, 125, true],
    ])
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
        paletteFor('test-b-3'),
        () => flashF,
        (d) => gateCued(sim.switches, d, RULES),
        (d) => gateBent(sim.switches, d, RULES),
      )
      return rects
    }
    const palette = paletteFor('test-b-3')
    const cases = [
      { lit: false, flashF: null, ink: PRISM_PAINT.cyanDeep, what: 'at rest' },
      { lit: true, flashF: null, ink: PRISM_PAINT.waterLit, what: 'pressed' },
      { lit: false, flashF: 0, ink: palette.white, what: 'on the flash' },
    ] as const
    for (const c of cues) {
      const sw = sim.switches.switches.find((s) => Math.round(s.x / T) === c.switchCol)!
      const door = sim.switches.doors.find((d) => Math.round(d.x / T) === c.gateCol)!
      expect(switchOf(sim.switches, door), `gate ${c.gateCol} holds the gear at ${c.switchCol}`).toBe(sw)
      expect(gateCued(sim.switches, door, RULES), `gate ${c.gateCol} cued`).toBe(true)
      expect(gateBent(sim.switches, door, RULES), `gate ${c.gateCol} bent`).toBe(true)
      for (const k of cases) {
        const rects = capture(k.lit, k.flashF)
        const cable = rects.filter((r) => r.style === palette.outline || r.style === k.ink)
        const near = cable.filter((r) => r.x <= door.x + door.w && r.x + r.w >= door.x)
        const line = near.filter((r) => r.style === k.ink)
        expect(line.length, `gate ${c.gateCol} ${k.what}: the cable's line in the gate's column`).toBeGreaterThan(0)
        const v = line.find((r) => r.w === 2)!
        expect(v, `gate ${c.gateCol} ${k.what}: the vertical run`).toBeDefined()
        expect(v.x).toBe(door.x + Math.floor(door.w / 2) - 1)
        expect(v.y === door.y + door.h || v.y + v.h === door.y, `gate ${c.gateCol} ${k.what}: the vertical run ends at the gate's edge (y ${v.y}..${v.y + v.h - 1}, gate y ${door.y}..${door.y + door.h - 1})`).toBe(true)
        const outline = near.find((r) => r.style === palette.outline && r.w === 4)!
        expect(outline, `gate ${c.gateCol} ${k.what}: the vertical outline`).toBeDefined()
        expect(outline.y < door.y + door.h && outline.y + outline.h > door.y, `gate ${c.gateCol} ${k.what}: the outline meets the gate's box`).toBe(true)
      }
    }
    // No live level declares a bend: B-1's cue and B-2's 61-76 stay straight (their own tests check them).
    expect(LEVEL_META.gateCues.every((c) => c.bend === true)).toBe(true)
  })
})

describe('B-3 scripted clear: the designer\'s route reaches the bell, small and Super', () => {
  it('small and Super clear in 65.9 s (small 2095, Super 2093 frames, the belt only at col 97), 0 deaths; every gate and its gear whole in the picture at the press, 4:3 and 16:9', () => {
    for (const big of [false, true]) {
      const r = clear(big, 0)
      expect(r.error, `clear ${big ? 'Super' : 'small'}: ${r.error}`).toBeNull()
      expect(r.goalReached, `clear ${big ? 'Super' : 'small'}: the bell`).toBe(true)
      expect(r.deaths, `clear ${big ? 'Super' : 'small'}: deaths`).toBe(0)
      expect(r.frames, `clear ${big ? 'Super' : 'small'}: frames`).toBe(big ? 2093 : 2095)
      expect(r.endPower, `clear ${big ? 'Super' : 'small'}: ends Super`).toBe('super')
      const cuts = r.views.filter((v) => v.includes('CUT'))
      expect(cuts, `clear ${big ? 'Super' : 'small'}: views cut: ${cuts.join(' | ')}`).toEqual([])
      expect(r.views.filter((v) => v.includes('ok')).length).toBe(22)
    }
  })
  it('with 30-frame pauses where he decides, and step 4 on foot over the roof, the level still clears', () => {
    const paused = clear(false, 30)
    expect(paused.error, `paused: ${paused.error}`).toBeNull()
    expect(paused.goalReached).toBe(true)
    const roof = clear(false, 0, [1, 2, 3, 7, 5, 6])
    expect(roof.error, `step 4 on foot: ${roof.error}`).toBeNull()
    expect(roof.goalReached).toBe(true)
  })
})

describe('B-3 step 1 still-Echo window: C pressed at hop frame k works up to the last free frame of the hop', () => {
  it('small 1..21, Super 1..14; the roof cuts the Super hop', () => {
    const window = (big: boolean): number[] => {
      const ok: number[] = []
      for (let k = 1; k <= 24; k++) {
        const q = new Pilot(mk(1, big))
        setSH(0)
        try {
          q.to(8.1 * T)
          let c = false
          for (let i = 0; i < 40; i++) {
            const jump = i < 5
            if (i === k) {
              q.c({ jump, jumpPressed: i === 0 })
              c = true
            } else q.step({ jump, jumpPressed: i === 0 })
            if (i > 5 && q.p.grounded && i >= k) break
          }
          if (!c) continue
          if (q.s.field.echoes.length === 0) continue
          q.until('off', () => q.p.grounded && !q.p.onPlatform && q.x < 5.6 * T, { left: true }, 200)
          q.hopTo(4.6 * T, 24)
          q.hopTo(6.6 * T, 24)
          q.until('saw', () => q.x >= 12.8 * T, { right: true })
          q.hopTo(18.5 * T)
          q.until('gate1', () => q.x > 25.2 * T, { right: true })
          ok.push(k)
        } catch {
          /* not this frame */
        }
      }
      return ok
    }
    const small = window(false)
    const big = window(true)
    expect(small[0]).toBe(1)
    expect(small[small.length - 1]).toBe(21)
    expect(small.length).toBe(21)
    expect(big[0]).toBe(1)
    expect(big[big.length - 1]).toBe(14)
    expect(big.length).toBe(14)
    void steps
  })
})
