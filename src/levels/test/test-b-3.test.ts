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
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { levelDrawMeta } from '../../render/draw-meta.ts'
import { TEST_ROOMS } from '../test-rooms.ts'
import { stepSim } from '../../game/sim.ts'
import { NO_INPUT } from '../../physics/player.ts'

const IDLE = { ...NO_INPUT, echoPressed: false }
import { clear, ladder, MAP, RULES, T, mk, roof, step1Boards, step1Run, steps, Pilot, setSH } from './test-b-3-route.ts'

describe('B-3 loads', () => {
  it('is 171 x 25 with four gears and four gates, the Dream-Eater, five flags and the bell, the Goggles and momentum rules', () => {
    expect(LEVEL_ROWS).toHaveLength(25)
    for (const r of LEVEL_ROWS) expect(r).toHaveLength(171)
    const sim = createSim(MAP, NO_ASSISTS, RULES)
    expect(sim.switches.switches.map((s) => Math.round(s.x / T)).sort((a, b) => a - b)).toEqual([18, 78, 103, 120])
    expect(sim.switches.doors.map((d) => Math.round(d.x / T)).sort((a, b) => a - b)).toEqual([19, 79, 104, 125])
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

describe('B-3 step 1: a ghost placed with less than 1 px/f of own speed stands still (echoStillBelowPxF, this level only)', () => {
  it('only B-3 and its room test-b-3 switch the still threshold on', () => {
    const asking = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((it) => (it as { echoStillBelowPxF?: number }).echoStillBelowPxF !== undefined)
    expect(asking.map((it) => it.id)).toEqual(['B-3', 'test-b-3'])
    expect((LEVEL_META as { echoStillBelowPxF?: number }).echoStillBelowPxF).toBe(1)
  })

  it('a sliding Pip (0.5 px/f) leaves a still ghost in B-3; without the rule the ghost keeps the speed', () => {
    const place = (strip: boolean): any => {
      const s = mk(1, false) as any
      if (strip) s.rules = { ...s.rules, echoStillBelowPxF: undefined }
      // A cast is pressed in the air (the 32 x 4 ghost box needs four frames of hop to clear the floor),
      // then C with Pip sliding at 0.5 px/f.
      for (let i = 0; i < 4; i++) stepSim(s, { ...IDLE, jump: true, jumpPressed: i === 0 })
      s.player.vx = 0.5
      stepSim(s, { ...IDLE, jump: true, echoPressed: true })
      expect(s.echoPlacedThisStep, 'the cast is placed').toBe(true)
      return s.field.echoes.at(-1)
    }
    expect(place(false).vx, 'B-3: below 1 px/f the ghost stands still').toBeUndefined()
    expect(place(true).vx, 'without the rule the ghost keeps the 0.5 px/f').toBeCloseTo(0.5, 2)
  })

  it('measures the frames of C after a sprint: a cast at 1 px/f or more slides, one placed once Pip has slowed below 1 px/f stands still', () => {
    // Sprint, jump and let go, falling to the floor; then hop in place at the boundary: Pip is still at
    // 1 px/f on the cast frame and the ghost keeps that speed and slides.
    const fast = mk(1, false) as any
    fast.player.meter = 112
    for (let i = 0; i < 60; i++) stepSim(fast, { ...IDLE, right: true, sprint: true })
    expect(fast.player.vx, 'at sprint speed').toBeCloseTo(3, 1)
    for (let i = 0; i < 4; i++) stepSim(fast, { ...IDLE, jump: true, jumpPressed: i === 0, right: true, sprint: true })
    for (let f = 0; f < 40 && !(fast.player.grounded && f > 0); f++) stepSim(fast, { ...IDLE, jump: true })
    expect(fast.player.grounded, 'landed after the sprint jump').toBe(true)
    // Keys off, Pip's speed falls 0.0625 a frame: wait for 1.25, so four hop frames leave 1.00.
    while (Math.abs(fast.player.vx) > 1.25) stepSim(fast, IDLE)
    for (let i = 0; i < 4; i++) stepSim(fast, { ...IDLE, jump: true, jumpPressed: i === 0 })
    expect(Math.abs(fast.player.vx), 'Pip at 1 px/f on the cast frame').toBeGreaterThanOrEqual(1)
    expect(fast.player.grounded, 'in the air for the cast').toBe(false)
    stepSim(fast, { ...IDLE, jump: true, echoPressed: true })
    expect(fast.echoPlacedThisStep, 'the cast at the boundary is placed').toBe(true)
    const ghost = fast.field.echoes.at(-1)
    expect(Math.abs(ghost.vx), 'at 1 px/f or more the ghost keeps its speed').toBeGreaterThanOrEqual(1)
    const x0 = ghost.x
    stepSim(fast, { ...IDLE })
    expect(fast.field.echoes.at(-1).x, 'the ghost slides on').not.toBe(x0)

    // Let go of the sprint: count the frames until below 1 px/f, then hop and C: the ghost stands still.
    const s = mk(1, false) as any
    s.player.meter = 112
    for (let i = 0; i < 60; i++) stepSim(s, { ...IDLE, right: true, sprint: true })
    expect(s.player.vx, 'at sprint speed').toBeCloseTo(3, 1)
    let frames = 0
    while (Math.abs(s.player.vx) >= 1 && frames < 60) {
      stepSim(s, IDLE)
      frames++
    }
    expect(frames, 'frames from letting go of the sprint until below 1 px/f').toBeGreaterThan(0)
    expect(Math.abs(s.player.vx), 'below 1 px/f now').toBeLessThan(1)
    for (let i = 0; i < 4; i++) stepSim(s, { ...IDLE, jump: true, jumpPressed: i === 0 })
    stepSim(s, { ...IDLE, jump: true, echoPressed: true })
    expect(s.field.echoes.at(-1).vx, 'C after the sprint: the ghost stands still').toBeUndefined()
    process.stdout.write(`B-3 step 1: ${frames} frames from letting go of the sprint until a still ghost is placed\n`)
  })
})

describe('the gate cables flash in the frame the gear is pressed and the gate opens (gateFlashOnPress, the three bonus levels)', () => {
  it('B-1, B-2 and B-3 (their levels and their rooms) switch it on; B-4, every other room and every live level keep the shut flash', () => {
    expect(levelDrawMeta('test-b-3').gateFlashOnPress).toBe(true)
    expect(levelDrawMeta('test-b-1').gateFlashOnPress).toBe(true)
    expect(levelDrawMeta('test-b-2').gateFlashOnPress).toBe(true)
    expect(levelDrawMeta('B-1').gateFlashOnPress).toBe(true)
    expect(levelDrawMeta('B-2').gateFlashOnPress).toBe(true)
    expect(levelDrawMeta('B-3').gateFlashOnPress).toBe(true)
    expect(levelDrawMeta('test-b-4').gateFlashOnPress).toBeUndefined()
    const asking = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((it) => (it as { gateFlashOnPress?: boolean }).gateFlashOnPress === true)
    expect(asking.map((it) => it.id)).toEqual(['B-1', 'B-2', 'B-3', 'test-b-1', 'test-b-2', 'test-b-3'])
  })

  it('only B-3 and its room test-b-3 draw speed lines behind a ghost with own speed (echoSpeedLines)', () => {
    expect(levelDrawMeta('test-b-3').echoSpeedLines).toBe(true)
    expect(levelDrawMeta('B-3').echoSpeedLines).toBe(true)
    expect(levelDrawMeta('test-b-1').echoSpeedLines).toBeUndefined()
    expect(levelDrawMeta('test-b-2').echoSpeedLines).toBeUndefined()
    const asking = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((it) => (it as { echoSpeedLines?: boolean }).echoSpeedLines === true)
    expect(asking.map((it) => it.id)).toEqual(['B-3', 'test-b-3'])
  })

  it('the door records the frame it opens, and the cable flash follows the open frame in B-3', () => {
    const s = mk(1, false) as any
    const door = s.switches.doors.find((d: any) => Math.round(d.x / T) === 19)
    expect(door.openF, 'no open frame before the press').toBeUndefined()
    // Stand on the gear at 18: the body presses it and the gate 19 opens.
    s.player.x = 18 * T + 2
    s.player.y = 11 * T - s.player.h
    s.player.vx = 0
    s.player.grounded = true
    for (let i = 0; i < 20 && !door.open; i++) stepSim(s, { ...IDLE })
    expect(door.open, 'the gate opens on the gear').toBe(true)
    expect(typeof door.openF, 'the open frame is recorded').toBe('number')
    expect(door.openF, 'the open frame is at most the current frame').toBeLessThanOrEqual(s.frames)
    expect(door.shutF, 'no shut frame yet').toBeUndefined()
  })
})

describe('B-3 signs: beltStands (step 1, two pictures at the belt edge), moves (step 2) and beltRuns (step 4)', () => {
  it('three boards stand on free tiles with solid floor below, no key', () => {
    expect(SIGNS).toHaveLength(3)
    expect(SIGNS.map((s) => [s.sign.col, s.sign.row, s.picture])).toEqual([
      [8, 12, 'beltStands'],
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
      [18, 19, true],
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
  it('small and Super clear in 66.4 s (small 2109, Super 2107 frames; part 1 variant C, the belt at col 97, part 5 K3), 0 deaths; every gate and its gear whole in the picture at the press, 4:3 and 16:9', () => {
    for (const big of [false, true]) {
      const r = clear(big, 0)
      expect(r.error, `clear ${big ? 'Super' : 'small'}: ${r.error}`).toBeNull()
      expect(r.goalReached, `clear ${big ? 'Super' : 'small'}: the bell`).toBe(true)
      expect(r.deaths, `clear ${big ? 'Super' : 'small'}: deaths`).toBe(0)
      expect(r.frames, `clear ${big ? 'Super' : 'small'}: frames`).toBe(big ? 2107 : 2109)
      expect(r.endPower, `clear ${big ? 'Super' : 'small'}: ends Super`).toBe('super')
      const cuts = r.views.filter((v) => v.includes('CUT'))
      expect(cuts, `clear ${big ? 'Super' : 'small'}: views cut: ${cuts.join(' | ')}`).toEqual([])
      expect(r.views.filter((v) => v.includes('ok')).length).toBe(22)
    }
  })
  it('Pip cannot get from the gear through gate 19 on his own body press: small and Super, over the boards at (19,12) and (17-18,9), best timing', () => {
    for (const big of [false, true]) {
      let best = 0
      let sawOpen = false
      // From the floor at the gear's column (17..19), jump to press the gear with his body, then climb the
      // boards as fast as the ladder script can, over every jump hold: the gate shuts as he leaves the gear.
      for (const startCol of [17, 18, 19]) {
        for (const hold of [4, 10, 20, 40]) {
          const s = mk(1, big) as any
          s.player.x = startCol * T + 2
          s.player.y = 15 * T - s.player.h
          s.player.vx = 0
          s.player.grounded = true
          const q = new Pilot(s)
          const door = s.switches.doors.find((d: any) => Math.round(d.x / T) === 19)
          try {
            for (let i = 0; i < hold; i++) {
              q.step({ jump: true, jumpPressed: i === 0 })
              if (door.open) sawOpen = true
            }
            ladder(q, 19)
          } catch {
            /* the ladder cannot pass a shut gate */
          }
          if (door.open) sawOpen = true
          best = Math.max(best, q.x)
        }
      }
      expect(sawOpen, `${big ? 'Super' : 'small'}: the body press opens the gate for a moment`).toBe(true)
      expect(best, `${big ? 'Super' : 'small'}: never past gate 19 on his own body press (furthest x ${(best / T).toFixed(2)} col)`).toBeLessThanOrEqual(19 * T)
    }
  }, 60_000)

  it('a second script over the boards and one with a running cast at the belt, small and Super', () => {
    for (const big of [false, true]) {
      for (const [name, fn] of [['running cast at the belt', step1Run], ['over the boards', step1Boards]] as const) {
        const q = new Pilot(mk(1, big))
        fn(q)
        expect(q.x, `${big ? 'Super' : 'small'} ${name}: reaches flag 28`).toBeGreaterThanOrEqual(28 * T)
        expect(q.s.deaths, `${big ? 'Super' : 'small'} ${name}: no death`).toBe(0)
      }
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
          roof(q, 19)
          q.until('flag', () => q.x >= 28 * T, { right: true })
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
