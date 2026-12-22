import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { METER_MAX, PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { CHASER_BOT, GEAR_GOOMBA, GUST_WING, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { isDecorIndex, meadowGrid } from '../../render/art/meadow.ts'
import { resolveLevel } from '../resolve.ts'
import { decodeInputs } from '../replay-format.ts'
import { searchWithoutEcho } from './bot-search.ts'
import { ALCOVE, AWNINGS, CELLAR, COURT, DIP, FLAG, GLASSHOUSE, HATCH, HIGH_ROW, LEVEL_META, LEVEL_ROWS, SQUARE_ROW, TERRACE_ROW, TOWER } from './test-1-3-a.level.ts'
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

  it('forgives a failed lure: the mushroom goes, he tries again and finishes', () => {
    let hits = 0
    let was = 0
    const sim = play(FAILED_LURE, (s) => {
      if (s.invuln > was) hits++
      was = s.invuln
    })
    expect({ won: sim.goalReached, deaths: sim.deaths, hits }).toEqual({ won: true, deaths: 0, hits: 1 })
  })

  it('costs a small Pip one life for a failed lure, and six tiles of way', () => {
    let back: number | null = null
    const sim = play(LOST_LIFE, (s) => {
      if (s.deaths === 1) back ??= s.player.x / TILE
    })
    expect({ won: sim.goalReached, deaths: sim.deaths }).toEqual({ won: true, deaths: 1 })
    expect(back).toBe(FLAG.square.col)
    expect(HATCH.fromCol - back!).toBe(6)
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
      readonly h?: number
      readonly sprint?: boolean
      /** The Echo's life, cut short. */
      readonly life?: number
    }

    /** Walk into the cellar, turn round there, run back and climb out through the hatch to the balcony. */
    function escape(o: Try): { end: 'out' | 'hit' | 'shut'; court: number } {
      const { at, lure, wait = 0, up = 50.2, h = SMALL_H, sprint = false, life } = o
      const sim = standing(46.4, SQUARE_ROW, h)
      if (sprint) sim.player.meter = METER_MAX
      let stage: 'in' | 'echo' | 'wait' | 'back' | 'hatch' | 'balcony' = 'in'
      let t = 0
      let since = 0
      let court = 0
      let held = false
      for (let f = 0; f < 700; f++) {
        const p = sim.player
        const input = { ...IDLE, sprint }
        const jump = (first: boolean): void => {
          input.jump = true
          input.jumpPressed = first
        }
        t++
        if (stage === 'in') {
          if (col(sim) < at - 0.1) input.right = p.vx < (at - col(sim) > 1.2 ? 2.25 : 0.9)
          else input.left = p.vx > 0.1
          if (col(sim) >= at - 0.15 && Math.abs(p.vx) < 0.2 && p.grounded && feet(sim) === CELLAR.floorRow) {
            stage = lure ? 'echo' : 'wait'
            t = 0
          }
        } else if (stage === 'echo') {
          jump(t === 1)
          if (t > 4 && (p.hitCeiling || p.vy >= -0.4)) {
            input.echoPressed = true
            since = f
            stage = 'wait'
            t = 0
          }
        } else if (stage === 'wait' && t > wait) stage = 'back'
        if (stage === 'back') {
          if (col(sim) > up) input.left = true
          else if (p.vx < -0.2) input.right = true
          if (p.grounded && feet(sim) === SQUARE_ROW && col(sim) <= up + 0.4) {
            stage = 'hatch'
            t = 0
            jump(true)
          } else if (p.grounded && feet(sim) === CELLAR.floorRow && col(sim) < CELLAR.beamCol) jump(!held)
        } else if (stage === 'hatch') {
          input.left = col(sim) > 50.55
          input.right = col(sim) < 49.45
          jump(p.grounded)
          if (p.grounded && feet(sim) === COURT.floorRow) {
            court = f - since
            stage = 'balcony'
          }
        } else if (stage === 'balcony') {
          input.right = col(sim) < 49.6
          jump(false)
          if (p.grounded && feet(sim) === AWNINGS[0].row) return { end: 'out', court }
        }
        held = input.jump
        stepSim(sim, input)
        if (input.echoPressed && life !== undefined && sim.field.echoes.length > 0) sim.field.echoes[0].life = life
        if (sim.deaths > 0 || sim.invuln > 0) return { end: 'hit', court }
      }
      return { end: 'shut', court }
    }

    const UPS = [50, 50.2, 50.4, 50.6]
    const range = (from: number, to: number, step: number): number[] =>
      Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)

    it('works from all over the far end of the cellar, and leaves two seconds to think', () => {
      let tries = 0
      for (const h of [SMALL_H, SUPER_H]) {
        for (const at of range(54.4, 56.6, 0.2)) {
          for (const wait of range(0, 120, 20)) {
            for (const up of UPS) {
              tries++
              expect(escape({ at, lure: true, wait, up, h }).end, `Echo at ${at}, wait ${wait}, up at ${up}, height ${h}`).toBe('out')
            }
          }
        }
      }
      expect(tries).toBe(672)
    })

    it('never works without the Echo at a run, whatever the timing', () => {
      let tries = 0
      for (const h of [SMALL_H, SUPER_H]) {
        for (const at of range(53.5, 56.7, 0.4)) {
          for (const wait of range(0, 105, 7)) {
            for (const up of UPS) {
              tries++
              expect(escape({ at, lure: false, wait, up, h }).end, `from ${at}, wait ${wait}, up at ${up}, height ${h}`).toBe('hit')
            }
          }
        }
      }
      expect(tries).toBe(1152)
    })

    it('does not work without the Echo at a sprint either', () => {
      for (const h of [SMALL_H, SUPER_H]) {
        for (const at of range(53.5, 56.7, 0.4)) {
          for (const wait of range(0, 100, 20)) {
            for (const up of UPS) expect(escape({ at, lure: false, wait, up, h, sprint: true }).end, `from ${at}, wait ${wait}`).not.toBe('out')
          }
        }
      }
    })

    it('fits in two seconds without a power-up: he stands in the court by then, and needs the Echo no longer', () => {
      for (const at of range(54.4, 56.6, 0.2)) {
        const tried = escape({ at, lure: true, life: 120 })
        expect(tried.end, `Echo at ${at}`).toBe('out')
        expect(tried.court, `Echo at ${at}`).toBeLessThanOrEqual(120)
      }
    })

    it('makes the bot run: it is at the hatch when he comes and at the far end when he leaves', () => {
      const sim = standing(46.4, SQUARE_ROW)
      for (let f = 0; f < 60; f++) stepSim(sim, IDLE)
      expect(middle(guard(sim))).toBeLessThan(HATCH.toCol + 1)
      play(RUN, (s) => {
        if (s.player.grounded && feet(s) === COURT.floorRow && col(s) > COURT.fromCol && col(s) < CELLAR.fromCol) expect(middle(guard(s))).toBeGreaterThan(54)
      })
    })

    it('is safe to think about: the bot cannot come down, and stands over him where he would climb', () => {
      for (const at of [46.5, 50, 51.5, 54, 56]) {
        const sim = standing(at, at < CELLAR.fromCol ? SQUARE_ROW : CELLAR.floorRow)
        for (let f = 0; f < 1800; f++) stepSim(sim, IDLE)
        expect({ deaths: sim.deaths, invuln: sim.invuln }, `at ${at}`).toEqual({ deaths: 0, invuln: 0 })
        expect(guard(sim).y + guard(sim).h).toBe(COURT.floorRow * TILE)
        if (at < CELLAR.beamCol) expect(Math.abs(middle(guard(sim)) - Math.max(COURT.fromCol + 0.5, at)), `at ${at}`).toBeLessThan(0.2)
      }
    })
  })

  it('keeps the bot running below him most of the way over the court', () => {
    let below = 0
    let over = 0
    play(RUN, (s) => {
      if (s.field.echoes.length > 0 || col(s) < 52 || col(s) > COURT.toCol + 1 || feet(s) > AWNINGS[0].row) return
      over++
      if (Math.abs(middle(guard(s)) - col(s)) < 5) below++
    })
    expect(over).toBeGreaterThan(60)
    expect(below / over).toBeGreaterThan(0.8)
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
        `${CHASER_BOT}@28,17`,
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
      expect(HATCH.fromCol - FLAG.square.col).toBeLessThanOrEqual(6)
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
      ['the square', 42, 22, 46, 22],
      ['the cellar', 52, 23, 49, 22],
      ['the bench', 57, 21, 49, 22],
      ['the awning over the square', 38, 16, 41, 22],
      ['the balcony', 50, 15, 55, 14],
      ['the first awning', 56, 14, 60, 13],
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
        for (const [from, bot] of [[51, 60], [56, 50], [61, 50], [ALCOVE.toCol, 61]] as const) {
          const row = from === ALCOVE.toCol ? ALCOVE.floorRow : COURT.floorRow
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
    expect(guard(sim).x + guard(sim).w).toBeLessThanOrEqual(ALCOVE.fromCol * TILE)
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
