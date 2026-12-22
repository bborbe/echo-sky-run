import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { METER_MAX, PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { CHASER_BOT, GEAR_GOOMBA, GUST_WING, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { isDecorIndex, meadowGrid } from '../../render/art/meadow.ts'
import { wayIsClear } from '../../render/world.ts'
import { resolveLevel } from '../resolve.ts'
import { decodeInputs } from '../replay-format.ts'
import { searchWithoutEcho } from './bot-search.ts'
import { ALCOVE, AWNINGS, BAY, CELLAR, COURT, DIP, FLAG, GLASSHOUSE, HATCH, HIGH_ROW, LEVEL_META, LEVEL_ROWS, PASSAGE_ROW, PORCH, SQUARE_ROW, TERRACE_ROW, TOWER } from './test-1-3-a.level.ts'
import { FAILED_LURE, LOST_LIFE, RUN } from './test-1-3-a.runs.ts'

const MAP = parseLevel(LEVEL_ROWS)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** Pip's middle in tiles, and the row his feet are on. */
const col = (sim: SimState): number => (sim.player.x + PLAYER_W / 2) / TILE
const feet = (sim: SimState): number => (sim.player.y + sim.player.h) / TILE
type Bot = SimState['enemies']['enemies'][number]
const middle = (bot: Bot): number => (bot.x + bot.w / 2) / TILE
const bots = (sim: SimState): Bot[] => sim.enemies.enemies.filter((e) => e.kind === 'chaser-bot')
const caged = (sim: SimState): Bot => bots(sim).find((b) => b.x < TOWER.fromCol * TILE)!
const guard = (sim: SimState): Bot => bots(sim).find((b) => b.x > TOWER.fromCol * TILE)!

function play(code: string, each: (sim: SimState) => void = () => {}): SimState {
  const sim = createSim(MAP)
  for (const input of decodeInputs(code)) {
    stepSim(sim, input)
    each(sim)
  }
  return sim
}

/** Pip standing with his middle at `at`, feet on `row`. */
function standing(at: number, row: number, h: number = SMALL_H): SimState {
  const sim = createSim(MAP)
  sim.power = h === SUPER_H ? 'super' : 'small'
  sim.player.h = h
  sim.player.x = at * TILE - PLAYER_W / 2
  sim.player.y = row * TILE - h
  sim.player.grounded = true
  return sim
}

describe('1-3 A, Rooftop Ruse', () => {
  it('loads from its debug id, and leaves the real 1-3 alone', () => {
    expect(resolveLevel('test-1-3-a')).toEqual({ kind: 'test', id: 'test-1-3-a', rows: LEVEL_ROWS })
    expect(resolveLevel('1-3')).not.toMatchObject({ rows: LEVEL_ROWS })
  })

  it('is cleared from the start without a death, a hit or a sprint', () => {
    expect(decodeInputs(RUN).some((input) => input.sprint)).toBe(false)
    let hits = 0
    const sim = play(RUN, (s) => {
      if (s.invuln > 0) hits++
    })
    expect({ won: sim.goalReached, deaths: sim.deaths, hits }).toEqual({ won: true, deaths: 0, hits: 0 })
  })

  it('needs the Echo: the same run without it never gets past the glasshouse', () => {
    const sim = createSim(MAP)
    for (const input of decodeInputs(RUN)) stepSim(sim, { ...input, echoPressed: false })
    expect(sim.goalReached).toBe(false)
    expect(col(sim)).toBeLessThan(GLASSHOUSE.fromCol)
  })

  it('forgives a failed lure: the mushroom pays for it, and he finishes', () => {
    let hits = 0
    let was = 0
    const sim = play(FAILED_LURE, (s) => {
      if (s.invuln > was) hits++
      was = s.invuln
    })
    expect({ won: sim.goalReached, deaths: sim.deaths, hits }).toEqual({ won: true, deaths: 0, hits: 1 })
  })

  it('costs a small Pip one life for a failed lure, and five tiles of way', () => {
    let back: number | null = null
    const sim = play(LOST_LIFE, (s) => {
      if (s.deaths === 1) back ??= s.player.x / TILE
    })
    expect({ won: sim.goalReached, deaths: sim.deaths }).toEqual({ won: true, deaths: 1 })
    expect(back).toBe(FLAG.square.col)
    expect(HATCH.fromCol - back!).toBe(5)
  })

  describe('the glasshouse', () => {
    it('keeps the bot in and Pip out', () => {
      const { fromCol, toCol, roofRow, floorRow } = GLASSHOUSE
      for (let c = fromCol; c <= toCol; c++) {
        expect(isSolid(tileAt(MAP, c, roofRow))).toBe(true)
        expect(isSolid(tileAt(MAP, c, floorRow))).toBe(true)
      }
      for (let r = roofRow; r <= floorRow; r++) {
        expect(isSolid(tileAt(MAP, fromCol, r))).toBe(true)
        expect(isSolid(tileAt(MAP, toCol, r))).toBe(true)
      }
    })

    it('shows it: the bot is with the Echo while Pip walks off over its head, then runs after him', () => {
      let walked = 0
      let after = false
      const sim = play(RUN, (s) => {
        if (!s.player.grounded || feet(s) !== GLASSHOUSE.roofRow || col(s) > GLASSHOUSE.toCol + 1) return
        const near = middle(caged(s)) < GLASSHOUSE.fromCol + 2
        if (s.field.echoes.length > 0 && col(s) > GLASSHOUSE.fromCol + 3 && near) walked++
      })
      expect(walked).toBeGreaterThan(45)
      expect(sim.goalReached).toBe(true)
      expect(caged(createSim(MAP)).x / TILE - GLASSHOUSE.fromCol, 'it has a run to the wall').toBeGreaterThanOrEqual(3)
      // He waits on the glass until the Echo is gone.
      const waiting = standing(24.5, TERRACE_ROW)
      for (let f = 0; f < 60; f++) stepSim(waiting, IDLE)
      waiting.field.echoes.push({ x: 24.5 * TILE - 16, y: 14 * TILE, w: 32, h: 4, life: 200 })
      waiting.player.x = 29 * TILE
      waiting.player.y = GLASSHOUSE.roofRow * TILE - SMALL_H
      for (let f = 0; f < 400; f++) {
        stepSim(waiting, IDLE)
        if (f === 190) expect(middle(caged(waiting))).toBeLessThan(GLASSHOUSE.fromCol + 2)
        after ||= Math.abs(middle(caged(waiting)) - col(waiting)) < 0.2
      }
      expect(after).toBe(true)
    })

    it('holds the bot with an Echo from any spot near the wall, small or Super', () => {
      for (const h of [SMALL_H, SUPER_H]) {
        for (let at = 24; at <= 25; at += 0.25) {
          for (const echoAt of [8, 14, 20, 26]) {
            const sim = standing(at, TERRACE_ROW, h)
            for (let f = 0; f < 60; f++) stepSim(sim, IDLE)
            for (let f = 0; f <= echoAt; f++) stepSim(sim, { ...IDLE, jump: true, jumpPressed: f === 0, echoPressed: f === echoAt })
            expect(sim.field.echoes.length, `at ${at}, after ${echoAt}`).toBe(1)
            // Pip is on the glass now, half way over.
            sim.player.x = 30 * TILE
            sim.player.y = GLASSHOUSE.roofRow * TILE - h
            for (let f = 0; f < 120; f++) stepSim(sim, IDLE)
            expect(middle(caged(sim)), `at ${at}, after ${echoAt}, height ${h}`).toBeLessThan(GLASSHOUSE.fromCol + 2)
          }
        }
      }
    })
  })

  describe('the lure', () => {
    interface Try {
      /** Where in the cellar he turns round, and whether he leaves an Echo there. */
      readonly at: number
      readonly lure: boolean
      /** Frames he stands there first, or after the Echo is out. */
      readonly wait?: number
      /** Where under the hatch he jumps. */
      readonly up?: number
      /** Lines himself up under the hatch before he jumps, instead of jumping on as he lands. */
      readonly careful?: boolean
      readonly h?: number
      readonly sprint?: boolean
      /** The Echo's life, cut short. */
      readonly life?: number
    }
    interface Outcome {
      readonly end: 'out' | 'hit' | 'refused' | 'late'
      /** Frames from the Echo until he stands in the court. */
      readonly court: number
      /** The chevrons were lit when he set off for the hatch. */
      readonly lit: boolean
    }
    const WAY = LEVEL_META.artKit.guardedWay!

    /** Walk into the cellar, turn round there, run back, climb out through the hatch and on to the balcony. */
    function escape(o: Try): Outcome {
      const { at, lure, wait = 0, up = 50, careful = false, h = SMALL_H, sprint = false, life } = o
      const sim = standing(46.4, PASSAGE_ROW, h)
      if (sprint) sim.player.meter = METER_MAX
      let stage: 'in' | 'echo' | 'wait' | 'back' | 'court' = 'in'
      let t = 0
      let since = 0
      let court = 0
      let lit = false
      let held = false
      let fromStep = false
      for (let f = 0; f < 900; f++) {
        const p = sim.player
        const input = { ...IDLE, sprint }
        t++
        const hop = (): void => {
          if (p.grounded && !held) input.jump = input.jumpPressed = true
          else if (!p.grounded && held) input.jump = true
        }
        // Run to `x`, brake in time; true when he stands there.
        const steer = (x: number): boolean => {
          const d = x - col(sim)
          if (Math.abs(d) < 0.12 && Math.abs(p.vx) < 0.35) return true
          const braking = p.vx * d > 0 && Math.abs(d) <= (p.vx * p.vx) / (2 * 0.09375) / TILE + 0.03
          input.right = braking ? d < 0 : d > 0
          input.left = !input.right
          return false
        }
        if (stage === 'in') {
          if (steer(at) && p.grounded) {
            stage = lure ? 'echo' : 'wait'
            t = 0
          } else if ((input.right && p.grounded && p.vx === 0 && t > 20) || (!p.grounded && held)) hop()
        } else if (stage === 'echo') {
          if (since > 0) {
            if (sim.field.echoes.length === 0) return { end: 'refused', court, lit }
            stage = 'wait'
            t = 0
          } else {
            input.jump = true
            input.jumpPressed = t === 1
            if (t > 4 && (p.hitCeiling || p.vy >= -0.4)) {
              input.echoPressed = true
              since = f
            }
          }
        }
        if (stage === 'wait' && t > wait) stage = 'back'
        if (stage === 'back') {
          const onStep = p.grounded && !p.onPlatform && feet(sim) === PASSAGE_ROW && col(sim) < CELLAR.fromCol + 0.4
          if (p.grounded && feet(sim) === COURT.floorRow && col(sim) < CELLAR.fromCol + 0.2) {
            stage = 'court'
            court = f - since
          } else if (onStep) {
            if (steer(up) || (!careful && col(sim) < 50.6)) hop()
          } else if (!p.grounded) {
            if (fromStep) steer(up)
            else input.left = col(sim) > up
            hop()
          } else {
            input.left = true
            if (col(sim) < CELLAR.fromCol + 1 && feet(sim) > PASSAGE_ROW) hop()
          }
          if (input.jumpPressed) fromStep = onStep
          if (col(sim) < CELLAR.fromCol + 1.5 && col(sim) > CELLAR.fromCol) lit ||= wayIsClear(WAY, sim.enemies.enemies, sim.field.echoes)
        }
        if (stage === 'court') {
          if (p.grounded && feet(sim) === AWNINGS[0].row) return { end: 'out', court, lit }
          if (p.grounded) {
            input.right = true
            if (col(sim) >= PORCH.toCol + 1.6) hop()
          } else {
            steer(PORCH.toCol + 2.4)
            hop()
          }
        }
        held = input.jump
        stepSim(sim, input)
        if (input.echoPressed && life !== undefined && sim.field.echoes.length > 0) sim.field.echoes[0].life = life
        if (sim.deaths > 0 || sim.invuln > 0) return { end: 'hit', court, lit }
      }
      return { end: 'late', court, lit }
    }

    const UPS = [49.5, 49.8, 50.1, 50.4]
    const range = (from: number, to: number, step: number): number[] =>
      Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)
    /** The painted bay, and the bench beside it, where he may stand as well. */
    const SPOTS = range(BAY.from, BAY.to + 0.75, 0.25)

    it('works all over the painted bay, with up to two seconds to think', () => {
      let tries = 0
      for (const h of [SMALL_H, SUPER_H]) {
        for (const at of SPOTS) {
          for (const wait of range(0, 120, 20)) {
            for (const up of UPS) {
              tries++
              expect(escape({ at, lure: true, wait, up, h }), `Echo at ${at}, wait ${wait}, up at ${up}, height ${h}`).toMatchObject({ end: 'out', lit: true })
            }
          }
        }
      }
      expect(tries).toBe(952)
    })

    it('works for a player who lines himself up under the hatch, after a second and a half', () => {
      for (const h of [SMALL_H, SUPER_H]) {
        for (const at of SPOTS) {
          for (const wait of [0, 45, 90]) {
            for (const up of UPS) expect(escape({ at, lure: true, wait, up, h, careful: true }).end, `Echo at ${at}, wait ${wait}, up at ${up}, height ${h}`).toBe('out')
          }
        }
      }
    })

    it('shows him red chevrons only when the way is free: whenever they are lit he gets through', () => {
      let dark = 0
      for (const h of [SMALL_H, SUPER_H]) {
        for (const at of range(51.75, 58.75, 0.25)) {
          for (const wait of [0, 60, 120]) {
            const tried = escape({ at, lure: true, wait, h })
            if (tried.lit) expect(tried.end, `Echo at ${at}, wait ${wait}, height ${h}`).toBe('out')
            else dark++
            if (at < BAY.from - 0.4) expect(tried.lit, `Echo at ${at}`).toBe(false)
          }
        }
      }
      expect(dark).toBeGreaterThan(30)
      // And without an Echo they stay dark, wherever he stands.
      for (const at of [47, 50, 53, 56, 58.5]) {
        const sim = standing(at, at < CELLAR.fromCol ? PASSAGE_ROW : at > CELLAR.benchCol ? CELLAR.floorRow - 2 : CELLAR.floorRow)
        for (let f = 0; f < 400; f++) {
          stepSim(sim, IDLE)
          expect(wayIsClear(WAY, sim.enemies.enemies, sim.field.echoes)).toBe(false)
        }
      }
    })

    // Four tests of 1120 tries each: 4480 in one run into the time limit on a slow machine.
    for (const [who, h] of [['small', SMALL_H], ['Super', SUPER_H]] as const) {
      for (const careful of [false, true]) {
        it(`never works without the Echo at a run, whatever the timing (${who}${careful ? ', lined up first' : ''})`, () => {
          let tries = 0
          for (const at of range(52, 58.75, 0.25)) {
            for (const wait of range(0, 90, 10)) {
              for (const up of UPS) {
                tries++
                expect(escape({ at, lure: false, wait, up, h, careful }).end, `from ${at}, wait ${wait}, up at ${up}, height ${h}`).toBe('hit')
              }
            }
          }
          expect(tries).toBe(1120)
        })
      }
    }

    it('leaves a full sprint without the Echo as an expert way: it works now and then for small Pip, never for Super', () => {
      const out: Record<number, number> = { [SMALL_H]: 0, [SUPER_H]: 0 }
      let tries = 0
      for (const h of [SMALL_H, SUPER_H]) {
        for (const at of range(52, 58.75, 0.25)) {
          for (const wait of range(0, 90, 10)) {
            for (const up of UPS) {
              tries++
              if (escape({ at, lure: false, wait, up, h, sprint: true }).end === 'out') out[h]++
            }
          }
        }
      }
      expect(out[SUPER_H]).toBe(0)
      expect(out[SMALL_H] / (tries / 2)).toBeLessThan(0.05)
    })

    it('fits in two seconds without a power-up: he stands in the court by then, and needs the Echo no longer', () => {
      for (const at of range(BAY.from, BAY.to, 0.25)) {
        const tried = escape({ at, lure: true, life: 120 })
        expect(tried.end, `Echo at ${at}`).toBe('out')
        expect(tried.court, `Echo at ${at}`).toBeLessThanOrEqual(120)
      }
    })

    it('makes the bot run: from the hatch, when he comes, to the far end of its floor', () => {
      const sim = standing(46.4, PASSAGE_ROW)
      for (let f = 0; f < 60; f++) stepSim(sim, IDLE)
      expect(middle(guard(sim))).toBeLessThan(HATCH.toCol + 1)
      play(RUN, (s) => {
        if (s.player.grounded && feet(s) === COURT.floorRow && col(s) > COURT.fromCol && col(s) < CELLAR.fromCol) {
          expect(middle(guard(s)) - HATCH.toCol).toBeGreaterThan(5.5)
        }
      })
    })

    it('is safe to think about: the bot cannot come down, and stands over him where he would climb', () => {
      for (const at of [46.5, 50, 51.7, 54, 56]) {
        const sim = standing(at, at < CELLAR.fromCol ? PASSAGE_ROW : CELLAR.floorRow)
        for (let f = 0; f < 1800; f++) stepSim(sim, IDLE)
        expect({ deaths: sim.deaths, invuln: sim.invuln }, `at ${at}`).toEqual({ deaths: 0, invuln: 0 })
        expect(guard(sim).y + guard(sim).h).toBe(COURT.floorRow * TILE)
        if (at < CELLAR.fromCol + 1) expect(Math.abs(middle(guard(sim)) - Math.max(COURT.fromCol + 0.5, at)), `at ${at}`).toBeLessThan(0.2)
      }
    })

    it('needs no full jump at the hatch: the court is three up, and nothing on the way to it asks for a jump under the bot', () => {
      expect(PASSAGE_ROW - COURT.floorRow).toBe(3)
      // The step up from the square is taken at the tower's near side, well before the hatch opens overhead.
      for (const h of [SMALL_H, SUPER_H]) {
        for (let from = 40; from <= 44.5; from += 0.25) {
          const sim = standing(from, SQUARE_ROW, h)
          sim.player.vx = 2.25
          for (let f = 0; f < 200 && col(sim) < CELLAR.fromCol + 1.5; f++) stepSim(sim, { ...IDLE, right: true, jump: f < 30, jumpPressed: f === 0 })
          expect({ deaths: sim.deaths, invuln: sim.invuln }, `jump from ${from}, height ${h}`).toEqual({ deaths: 0, invuln: 0 })
        }
      }
    })
  })

  it('has the bot running below him while he climbs, as far as its floor goes', () => {
    const sim = standing(AWNINGS[0].fromCol + 1.5, AWNINGS[0].row)
    for (let f = 0; f < 120; f++) stepSim(sim, IDLE)
    expect(Math.abs(middle(guard(sim)) - col(sim))).toBeLessThan(0.2)
    sim.player.x = (AWNINGS[1].fromCol + 0.25) * TILE
    sim.player.y = AWNINGS[1].row * TILE - sim.player.h
    for (let f = 0; f < 120; f++) stepSim(sim, IDLE)
    expect(guard(sim).x + guard(sim).w).toBeGreaterThan(COURT.stepCol * TILE - 3)
    expect({ deaths: sim.deaths, invuln: sim.invuln }).toEqual({ deaths: 0, invuln: 0 })
  })

  it('has no Gust-Wing in the chase: it never leaves the dip', () => {
    const sim = createSim(MAP)
    const wing = sim.enemies.enemies.find((e) => e.kind === 'gust-wing')!
    for (let f = 0; f < 3600; f++) {
      stepSim(sim, IDLE)
      expect(wing.x).toBeGreaterThanOrEqual(DIP.fromCol * TILE)
      expect(wing.x + wing.w).toBeLessThanOrEqual((DIP.toCol + 1) * TILE)
    }
  })

  describe('costs a child little', () => {
    it('has five enemies and no pit, and nothing else that hurts', () => {
      const deadly = [...'gtbwrpPqQm'].flatMap((ch) => LEVEL_ROWS.flatMap((row, r) => [...row].flatMap((c, i) => (c === ch ? [`${ch}@${i},${r}`] : []))))
      expect(deadly).toEqual([
        `${GEAR_GOOMBA}@17,16`,
        `${GUST_WING}@80,11`,
        `${CHASER_BOT}@29,17`,
        `${CHASER_BOT}@50,17`,
      ])
      // Whatever he falls into has a floor he can reach the way on from.
      for (let c = 1; c < MAP.cols - 1; c++) {
        const floor = LEVEL_ROWS.some((_, r) => tileAt(MAP, c, r) === '#' || tileAt(MAP, c, r) === '=')
        expect(floor, `col ${c}`).toBe(true)
      }
    })

    it('puts a flag before the court and one before the dip, and leaves him alone at each', () => {
      for (const [n, flag] of [[0, null], [1, FLAG.square], [2, FLAG.roof]] as const) {
        const sim = createSim(MAP)
        for (const cp of sim.checkpoints.slice(0, n)) {
          sim.player.x = cp.x
          sim.player.y = cp.y + TILE - sim.player.h
          stepSim(sim, IDLE)
        }
        if (flag !== null) expect(sim.respawn).toEqual({ x: flag.col * TILE, y: flag.row * TILE })
        for (let f = 0; f < 3600; f++) stepSim(sim, IDLE)
        expect({ deaths: sim.deaths, invuln: sim.invuln }, `flag ${n}`).toEqual({ deaths: 0, invuln: 0 })
      }
      expect(HATCH.fromCol - FLAG.square.col).toBeLessThanOrEqual(5)
      expect(DIP.fromCol - FLAG.roof.col).toBeLessThanOrEqual(4)
      // The second flag makes him Super, so the wing's first touch is free.
      expect(createSim(MAP).superCheckpoint?.x).toBe(FLAG.roof.col * TILE)
    })

    it('claims both flags in the clean run, in order', () => {
      const claimed: number[] = []
      play(RUN, (s) => {
        const at = s.respawn.x / TILE
        if (claimed.at(-1) !== at) claimed.push(at)
      })
      expect(claimed).toEqual([3, FLAG.square.col, FLAG.roof.col])
    })
  })

  describe('leaves nobody stuck', () => {
    /** From each surface he can end up on, by jumps alone, to the next one on the way. */
    const WAYS: readonly (readonly [string, number, number, number, number])[] = [
      ['the awning in the lane', 10, 19, 12, 17],
      ['the pen', 17, 17, 21, 18],
      ['the square', 42, 22, 46, 21],
      ['the cellar', 52, 23, 49, 21],
      ['the bench', 58, 21, 49, 21],
      ['the awning over the square', 38, 16, 41, 22],
      ['the balcony', 51, 15, 56, 14],
      ['the first awning', 57, 14, 60, 13],
      ['the last awning', 61, 13, 64, HIGH_ROW],
      ['the dip', 79, 14, 83, 12],
      ['the plank in the dip', 83, 12, 86, HIGH_ROW],
      ['the last house', 87, HIGH_ROW, 92, 8],
    ]
    it.each(WAYS)('has a way on from %s', (_, fromCol, fromRow, toCol, toRow) => {
      const right = toCol > fromCol
      const result = searchWithoutEcho(MAP, {
        from: { col: fromCol, row: fromRow, h: SUPER_H },
        goal: (p) => p.grounded && p.y + p.h === toRow * TILE && (right ? p.x >= toCol * TILE - 8 : p.x <= (toCol + 1) * TILE),
        maxStates: 300_000,
      })
      expect(result.found).toBe(true)
    })

    it('lets him out of the court again from anywhere in it, with the bot after him', () => {
      for (const h of [SMALL_H, SUPER_H]) {
        for (const [from, bot] of [[51, 56], [55, 50], [60, 56], [ALCOVE.toCol, 56]] as const) {
          const row = from >= COURT.stepCol ? ALCOVE.floorRow : COURT.floorRow
          const result = searchWithoutEcho(MAP, {
            from: { col: from, row, h },
            bot: { col: bot, row: COURT.floorRow },
            goal: (p) => p.grounded && p.y + p.h <= AWNINGS[0].row * TILE,
            maxStates: 300_000,
          })
          expect(result.found, `from ${from}, height ${h}`).toBe(true)
        }
      }
    })

    it('gives no way round the clock tower, sprint and Echo and all', () => {
      let highest = Infinity
      for (const [from, row] of [[34, GLASSHOUSE.roofRow], [30, GLASSHOUSE.roofRow], [40, SQUARE_ROW], [38, 16]] as const) {
        for (const echo of [14, 18, 22, 26, 30, 34]) {
          const sim = standing(from, row)
          sim.player.vx = 3
          sim.player.meter = METER_MAX
          let again = -1
          for (let f = 0; f < 200; f++) {
            if (f > echo && again < 0 && sim.player.grounded) again = f
            stepSim(sim, { ...IDLE, right: true, sprint: true, jump: true, jumpPressed: f === 0 || f === again, echoPressed: f === echo })
            highest = Math.min(highest, feet(sim))
          }
          expect(col(sim), `from ${from} with an Echo after ${echo}`).toBeLessThan(COURT.toCol)
          if (sim.player.y < COURT.floorRow * TILE) expect(col(sim)).toBeLessThan(TOWER.fromCol)
        }
      }
      expect(highest).toBeGreaterThan(1)
    })
  })

  it('has a reward off the way: a switch in an alcove of the court, where the bot cannot follow', () => {
    expect(tileAt(MAP, ALCOVE.toCol, ALCOVE.floorRow - 1)).toBe('X')
    const sim = standing(ALCOVE.toCol - 0.5, ALCOVE.floorRow)
    for (let f = 0; f < 60; f++) stepSim(sim, { ...IDLE, right: true })
    expect(sim.secretSwitchTouched).toBe(true)
    for (let f = 0; f < 1200; f++) stepSim(sim, IDLE)
    expect({ deaths: sim.deaths, invuln: sim.invuln }).toEqual({ deaths: 0, invuln: 0 })
    expect(guard(sim).x + guard(sim).w).toBeLessThanOrEqual(COURT.stepCol * TILE)
    // The clean run passes it by.
    expect(play(RUN).secretSwitchTouched).toBe(false)
  })

  it('is drawn with the meadow kit, its decoration never inside a solid', () => {
    const kit = LEVEL_META.artKit
    expect(kit.name).toBe('windmill-meadows')
    const grid = meadowGrid(MAP, { ...kit, clocks: [] })
    for (let y = 0; y < grid.h; y++) {
      for (let x = 0; x < grid.w; x++) {
        if (!isSolid(tileAt(MAP, Math.floor(x / TILE), Math.floor(y / TILE)))) continue
        if (isDecorIndex(grid.data[y * grid.w + x])) throw new Error(`decoration inside a solid at ${x},${y}`)
      }
    }
    for (const d of kit.decor ?? []) {
      if (d.kind === 'arch' || d.kind === 'room') continue
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow)), `${d.kind} at ${d.col} has no floor`).toBe(true)
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow - 1)), `${d.kind} at ${d.col} is buried`).toBe(false)
    }
    // Cloth hangs only where there is something to stand on.
    for (const a of kit.awnings ?? []) for (let c = a.fromCol; c <= a.toCol; c++) expect(tileAt(MAP, c, a.row)).toBe('=')
  })
})
