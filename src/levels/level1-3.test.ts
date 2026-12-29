import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { METER_MAX, PLAYER_W, SMALL_H, SUPER_H, TILE } from '../physics/constants.ts'
import { CHASER_BOT, CHECKPOINT, GEAR_GOOMBA, GUST_WING, isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { isDecorIndex, meadowGrid } from '../render/art/meadow.ts'
import { paintGuardedWay } from '../render/art/hatch.ts'
import { MEADOW_PAINT } from '../render/art/palette.ts'
import { wayIsClear } from '../render/world.ts'
import { resolveLevel } from './resolve.ts'
import { decodeInputs } from './replay-format.ts'
import { freshSave, isUnlocked } from '../save/save.ts'
import { recordSplits } from '../game/splits.ts'
import { findPits } from '../toolkit/level.ts'
import { OLD_LEVEL_1_3_ROWS } from './fixtures/old-level1-3.ts'
import { LEVEL_1_3_ROUTE } from './level1-3.route.ts'
import { LEVEL_1_3_CASUAL_FRAMES } from './level1-3.times.ts'
import { SECRET_LEVEL_ID, unlockSecretLevel } from './map.ts'
import { profileRules } from './level-rules.ts'
import { createRouteDriver } from './scripted-route.ts'
import { searchWithoutEcho } from './test/bot-search.ts'
import { ALCOVE, AWNINGS, BAY, CELLAR, COURT, DIP, FLAG, GLASSHOUSE, GUARD, HATCH, HIGH_ROW, LEVEL_META, LEVEL_ROWS, PASSAGE_ROW, PORCH, SQUARE_ROW, TERRACE_ROW, TOWER } from './level1-3.level.ts'
import { FAILED_LURE, LOST_LIFE, RUN } from './level1-3.runs.ts'

const MAP = parseLevel(LEVEL_ROWS)
const RULES = profileRules(LEVEL_META)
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
  const sim = createSim(MAP, undefined, RULES)
  for (const input of decodeInputs(code)) {
    stepSim(sim, input)
    each(sim)
  }
  return sim
}

/** Pip standing with his middle at `at`, feet on `row`. */
function standing(at: number, row: number, h: number = SMALL_H): SimState {
  const sim = createSim(MAP, undefined, RULES)
  sim.power = h === SUPER_H ? 'super' : 'small'
  sim.player.h = h
  sim.player.x = at * TILE - PLAYER_W / 2
  sim.player.y = row * TILE - h
  sim.player.grounded = true
  return sim
}

describe('Rooftop Ruse', () => {
  it('is the level 1-3, and the old layout stays in its debug room', () => {
    expect(resolveLevel('1-3')).toMatchObject({ kind: 'level', id: '1-3', rows: LEVEL_ROWS })
    expect(resolveLevel('test-old-1-3')).toEqual({ kind: 'test', id: 'test-old-1-3', rows: OLD_LEVEL_1_3_ROWS })
    expect(resolveLevel('test-1-3-a').kind, 'the room it was tried out in is gone').toBe('unknown')
  })

  it('is cleared from the start without a death, a hit or a sprint', () => {
    expect(decodeInputs(RUN)).toHaveLength(LEVEL_1_3_CASUAL_FRAMES)
    expect(decodeInputs(RUN).some((input) => input.sprint)).toBe(false)
    let hits = 0
    const sim = play(RUN, (s) => {
      if (s.invuln > 0) hits++
    })
    expect({ won: sim.goalReached, deaths: sim.deaths, hits }).toEqual({ won: true, deaths: 0, hits: 0 })
  })

  it('needs the Echo: the same run without it never gets past the glasshouse', () => {
    const sim = createSim(MAP, undefined, RULES)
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
    expect(back).toBe(FLAG.tower.col)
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
      expect(caged(createSim(MAP, undefined, RULES)).x / TILE - GLASSHOUSE.fromCol, 'it has a run to the wall').toBeGreaterThanOrEqual(3)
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

  describe('the guarded roof', () => {
    const roofGuard = (sim: SimState): Bot | undefined => bots(sim).find((b) => b.x > GUARD.trench.fromCol * TILE - TILE && b.x < TOWER.fromCol * TILE)
    const SIZES = [['small', SMALL_H], ['Super', SUPER_H]] as const

    interface Crossing {
      readonly h: number
      /** Where his middle is when he jumps, and how fast he goes. */
      readonly at: number
      readonly vx?: number
      /** The frame of the jump he presses C on; no Echo when absent. */
      readonly echoAt?: number
      /** Frames he stands there first: where the bot is. */
      readonly wait?: number
    }
    /** Jump off the awning towards the far roof and hold right: past the shutter, hit, or neither. */
    function crossing(o: Crossing): 'through' | 'stomped' | 'hit' | 'no way' {
      const sim = standing(o.at, GUARD.cloth.row, o.h)
      for (let f = 0; f < (o.wait ?? 0); f++) stepSim(sim, IDLE)
      sim.player.vx = o.vx ?? 0
      let held = false
      for (let f = 0; f < 420; f++) {
        const jump = f < 30 || (f > 50 && sim.player.vx === 0 && f % 40 < 20)
        stepSim(sim, { ...IDLE, right: true, jump, jumpPressed: jump && !held, echoPressed: f === o.echoAt })
        held = jump
        if (sim.deaths > 0 || sim.invuln > 0) return 'hit'
        if (sim.player.x > (GUARD.shutter.col + 1) * TILE) return bots(sim).some((b) => b.hp < 2) ? 'stomped' : 'through'
      }
      return 'no way'
    }
    const STARTS = [48.6, 49, 49.4, 49.8].map((at) => at + 1)

    for (const [who, h] of SIZES) {
      it(`opens for a jump off the awning with C in it, standing or running, wherever the bot is (${who})`, () => {
        // Standing, he may press from anywhere on the last tile and a half. Running, the Echo flies on with him past
        // the gear: the later he jumps the shorter the time, so its last half tile is left out here.
        for (const [vx, starts, atLeast] of [[0, STARTS, 12], [2.25, STARTS.slice(0, 3), 5]] as const) for (const at of starts) {
          const works = (echoAt: number): boolean => [30, 75, 120].every((wait) => crossing({ h, at, vx, echoAt, wait }) === 'through')
          let frames = 0
          while (works(14 + frames)) frames++
          expect(frames, `from ${at}, speed ${vx}: frames in a row from the 14th of the jump`).toBeGreaterThanOrEqual(atLeast)
        }
      })

      it(`does not open without an Echo (${who})`, () => {
        for (const at of STARTS) for (const vx of [0, 2.25, 3]) for (let wait = 0; wait < 120; wait += 5) {
          expect(crossing({ h, at, vx, wait }), `from ${at}, speed ${vx}, after ${wait}`).not.toMatch(/through|stomped/)
        }
      })
    }

    it('lets a small Pip who misses at a run try again within four seconds, or starts him at the flag on the square when the guard gets him', () => {
      // Off the last half tile of the awning at a run, C too late or never, the guard at any moment of his way down.
      // About one miss in ten costs a hit: on the roof before the shut shutter, or on the trench's floor.
      const wrong: string[] = []
      const ends = { back: 0, hit: 0 }
      for (const at of [50.5, 50.7, 50.95]) for (let wait = 0; wait <= 90; wait += 10) for (const echoAt of [-1, 20, 24, 28, 36]) for (const stays of [0, 60]) {
        const sim = standing(at, GUARD.cloth.row)
        const p = sim.player
        for (let f = 0; f < wait; f++) stepSim(sim, IDLE)
        p.x = at * TILE - PLAYER_W / 2
        p.vx = 2.25
        // He has been at the flag on the square: that is where he starts again.
        sim.respawn = { x: FLAG.square.col * TILE, y: FLAG.square.row * TILE }
        let back = -1
        let end = ''
        let held = false
        for (let f = 0; f < 4 * 60 && end === ''; f++) {
          if (back < 0 && f > 4 + stays && p.grounded) back = f
          const hop = back >= 0 && (f - back) % 36 < 22
          stepSim(sim, { ...IDLE, right: back < 0, left: back >= 0, jump: back < 0 ? f < 30 : hop, jumpPressed: f === 0 || (hop && !held && p.grounded), echoPressed: f === echoAt })
          held = hop && (held || !p.grounded)
          if (sim.deaths > 0) end = 'hit'
          else if (sim.field.echoes.length > 0 && Math.abs(col(sim) - GUARD.gear.col - 0.5) > 1.4 && sim.switches.doors.some((door) => door.open)) end = 'open'
          else if (back >= 0 && feet(sim) <= GUARD.cloth.row + 0.01 && col(sim) <= GUARD.cloth.toCol + 0.95) end = 'back'
        }
        if (end === 'back') ends.back++
        else if (end === 'hit') {
          ends.hit++
          for (let f = 0; f < 90; f++) stepSim(sim, IDLE)
          if (sim.deaths !== 1 || sim.player.x !== FLAG.square.col * TILE) wrong.push(`from ${at}, after ${wait}, C ${echoAt}: starts again at ${col(sim)}, ${sim.deaths} lives`)
        } else if (end !== 'open') wrong.push(`from ${at}, after ${wait}, C ${echoAt}, stays ${stays}: not back in time`)
      }
      expect(wrong).toEqual([])
      expect(ends.back).toBeGreaterThan(150)
      expect(ends.hit).toBeLessThan(ends.back / 4)
    })

    it('lures the bot off its roof with the same Echo, into the trench', () => {
      // Out of its sight: nearer it comes down to him by itself.
      const sim = standing(49.4, GUARD.cloth.row)
      for (let f = 0; f < 60; f++) stepSim(sim, IDLE)
      expect(roofGuard(sim)!.y + roofGuard(sim)!.h).toBe(GUARD.roof.row * TILE)
      // He leaves the Echo at the gear and stays on it.
      for (let f = 0; f < 150; f++) stepSim(sim, { ...IDLE, right: f < 20, left: f >= 20 && sim.player.vx > 0.1, jump: f < 20, jumpPressed: f === 0, echoPressed: f === 20 })
      expect(sim.deaths).toBe(0)
      expect(roofGuard(sim)!.y + roofGuard(sim)!.h).toBe(GUARD.trench.floorRow * TILE)
    })

    it('keeps the guard from the flag behind the shutter: he can stand there, and on the step, as long as he likes', () => {
      // Bots walk through a shut shutter. Without the step the guard cost him a life at the flag every half second.
      for (const h of [SMALL_H, SUPER_H]) for (const [at, row] of [[FLAG.tower.col + 0.4, SQUARE_ROW], [GUARD.step.col + 0.5, GUARD.step.row]] as const) for (const open of [false, true]) {
        const sim = standing(at, row, h)
        for (let f = 0; f < 3600; f++) {
          if (open && sim.field.echoes.length === 0) sim.field.echoes.push({ x: GUARD.gear.col * TILE - 8, prevX: GUARD.gear.col * TILE - 8, y: GUARD.gear.row * TILE + 4, w: 32, h: 4, life: ECHO_LIFE_F, maxLife: ECHO_LIFE_F })
          stepSim(sim, IDLE)
        }
        expect({ deaths: sim.deaths, invuln: sim.invuln, guard: roofGuard(sim)!.x + 16 <= GUARD.step.col * TILE }, `height ${h}, col ${at}, shutter open ${open}`).toEqual({ deaths: 0, invuln: 0, guard: true })
      }
    })

    it('lets him over the step with one tap from well before it, small and Super', () => {
      for (const h of [SMALL_H, SUPER_H]) for (let press = 55.2; press <= 56.5; press += 0.1) {
        const sim = standing(53, GUARD.roof.row, h)
        sim.enemies.enemies.length = 0
        sim.player.vx = 2.25
        sim.field.echoes.push({ x: GUARD.gear.col * TILE - 8, prevX: GUARD.gear.col * TILE - 8, y: GUARD.gear.row * TILE + 4, w: 32, h: 4, life: ECHO_LIFE_F, maxLife: ECHO_LIFE_F })
        let pressed = -1
        for (let f = 0; f < 120 && col(sim) < GUARD.step.col + 1; f++) {
          if (pressed < 0 && col(sim) >= press) pressed = f
          stepSim(sim, { ...IDLE, right: true, jump: pressed >= 0 && f < pressed + 8, jumpPressed: f === pressed })
        }
        expect(col(sim), `height ${h}, jump at ${press.toFixed(1)}`).toBeGreaterThanOrEqual(GUARD.step.col + 1)
      }
    })

    it('keeps him out by the real shutter alone, the guard gone: no try without an Echo gets past it, and without the shutter many do', () => {
      const past = (rows: readonly string[], echoInGear: boolean): number => {
        const map = parseLevel(rows)
        let through = 0
        for (const h of [SMALL_H, SUPER_H]) for (const sprint of [false, true]) for (const [from, row] of [[45, SQUARE_ROW], [48, GUARD.cloth.row], [50.4, GUARD.cloth.row], [54, GUARD.roof.row]] as const) {
          for (const every of [24, 37, 52]) for (const hold of [12, 30]) {
            const sim = createSim(map, undefined, RULES)
            sim.enemies.enemies.length = 0
            sim.power = h === SUPER_H ? 'super' : 'small'
            Object.assign(sim.player, { h, x: from * TILE - PLAYER_W / 2, y: row * TILE - h, grounded: true, meter: sprint ? METER_MAX : 0 })
            for (let f = 0; f < 300; f++) {
              if (echoInGear && sim.field.echoes.length === 0) sim.field.echoes.push({ x: GUARD.gear.col * TILE - 8, prevX: GUARD.gear.col * TILE - 8, y: GUARD.gear.row * TILE + 4, w: 32, h: 4, life: ECHO_LIFE_F, maxLife: ECHO_LIFE_F })
              stepSim(sim, { ...IDLE, right: true, sprint, jump: f % every < hold, jumpPressed: f % every === 0 })
              if (sim.player.x > (GUARD.shutter.col + 1) * TILE) {
                through++
                break
              }
            }
          }
        }
        return through
      }
      expect(past(LEVEL_ROWS, false)).toBe(0)
      // The controls: an Echo in the gear opens the same shutter, and with no shutter in the map the same tries pass.
      expect(past(LEVEL_ROWS, true)).toBeGreaterThan(30)
      expect(past(LEVEL_ROWS.map((row) => row.replaceAll('D', '.')), false)).toBeGreaterThan(30)
    })

    it('has no way over the wall above the shutter, and none under it', () => {
      for (let r = 0; r < MAP.rows; r++) if (r <= GUARD.shutter.row - 3 || r > GUARD.shutter.row) expect(isSolid(tileAt(MAP, GUARD.shutter.col, r)), `row ${r}`).toBe(true)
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
      /** The frame of the jump the Echo is left at; at the top of the jump when absent. */
      readonly echoAt?: number
      /** Called after every step, with whether the way's sound rang on it. */
      readonly each?: (sim: SimState, rang: boolean) => void
    }
    interface Outcome {
      readonly end: 'out' | 'hit' | 'refused' | 'late'
      /** Frames from the Echo until he stands in the court. */
      readonly court: number
      /** The chevrons were lit when he set off for the hatch. */
      readonly lit: boolean
      /** They were lit on the frame he jumped for the hatch. */
      readonly litJump: boolean
    }
    const WAY = LEVEL_META.artKit.guardedWay!

    /** Walk into the cellar, turn round there, run back, climb out through the hatch and on to the balcony. */
    function escape(o: Try): Outcome {
      const { at, lure, wait = 0, up = 64, careful = false, h = SMALL_H, sprint = false, life, echoAt, each } = o
      const ears = each === undefined ? null : new SoundWatcher()
      if (ears !== null) ears.way = WAY
      const sim = standing(60.4, PASSAGE_ROW, h)
      if (sprint) sim.player.meter = METER_MAX
      let stage: 'in' | 'echo' | 'wait' | 'back' | 'court' = 'in'
      let t = 0
      let since = 0
      let court = 0
      let lit = false
      let litJump = false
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
            if (sim.field.echoes.length === 0) return { end: 'refused', court, lit, litJump }
            stage = 'wait'
            t = 0
          } else {
            input.jump = true
            input.jumpPressed = t === 1
            if (echoAt === undefined ? t > 4 && (p.hitCeiling || p.vy >= -0.4) : t === echoAt) {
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
            if (steer(up) || (!careful && col(sim) < 64.6)) hop()
          } else if (!p.grounded) {
            if (fromStep) steer(up)
            else input.left = col(sim) > up
            hop()
          } else {
            input.left = true
            if (col(sim) < CELLAR.fromCol + 1 && feet(sim) > PASSAGE_ROW) hop()
          }
          if (input.jumpPressed) {
            fromStep = onStep
            if (onStep) litJump = wayIsClear(WAY, sim.enemies.enemies, sim.field.echoes, sim.player)
          }
          if (col(sim) < CELLAR.fromCol + 1.5 && col(sim) > CELLAR.fromCol) lit ||= wayIsClear(WAY, sim.enemies.enemies, sim.field.echoes, sim.player)
        }
        if (stage === 'court') {
          if (p.grounded && feet(sim) === AWNINGS[0].row) return { end: 'out', court, lit, litJump }
          if (p.grounded) {
            input.right = true
            if (col(sim) >= PORCH.toCol + 1.6) hop()
          } else {
            steer(PORCH.toCol + 2.4)
            hop()
          }
        }
        held = input.jump
        ears?.before(sim, input)
        stepSim(sim, input)
        if (ears !== null) each?.(sim, ears.after(sim, input).includes('way-clear'))
        if (input.echoPressed && life !== undefined && sim.field.echoes.length > 0) sim.field.echoes[0].life = life
        if (sim.deaths > 0 || sim.invuln > 0) return { end: 'hit', court, lit, litJump }
      }
      return { end: 'late', court, lit, litJump }
    }

    const UPS = [63.5, 63.8, 64.1, 64.4]
    const range = (from: number, to: number, step: number): number[] =>
      Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)
    /** The painted bay, and the bench beside it, where he may stand as well. */
    const SPOTS = range(BAY.from, BAY.to + 0.75, 0.25)

    /** Pip's two sizes: the long sweeps are one test each, or they come near the time limit on a slow machine. */
    const SIZES = [['small', SMALL_H], ['Super', SUPER_H]] as const

    for (const [who, h] of SIZES) {
      it(`works from every spot of the painted bay for an Echo left at the top of the jump, with up to two seconds to think (${who})`, () => {
        const faults: string[] = []
        let tries = 0
        for (const at of SPOTS) {
          for (const wait of range(0, 120, 20)) {
            for (const up of UPS) {
              tries++
              const { end, lit } = escape({ at, lure: true, wait, up, h })
              if (end !== 'out' || !lit) faults.push(`Echo at ${at}, wait ${wait}, up at ${up}: ${end}, lit ${lit}`)
            }
          }
        }
        expect(faults).toEqual([])
        expect(tries).toBe(476)
      })

      it(`works for a player who lines himself up under the hatch, after a second and a half (${who})`, () => {
        const faults: string[] = []
        for (const at of SPOTS) {
          for (const wait of [0, 45, 90]) {
            for (const up of UPS) {
              const { end } = escape({ at, lure: true, wait, up, h, careful: true })
              if (end !== 'out') faults.push(`Echo at ${at}, wait ${wait}, up at ${up}: ${end}`)
            }
          }
        }
        expect(faults).toEqual([])
      })
    }

    // An Echo left low, late or near the hatch may not hold the bot. That is what the chevrons are for: they
    // stay dark, and a climb is safe if they are lit as he jumps. Lit earlier, on his way back, is no promise.
    for (const [who, h] of SIZES) {
      for (const [pace, style] of [['at a run', {}], ['lined up first', { careful: true }], ['at a sprint', { sprint: true }]] as const) {
        // Every fourth frame each: together they are too long for one test.
        for (const first of [3, 4, 5, 6]) {
          it(`lets no climb begun under lit chevrons fail, at whatever frame of the jump the Echo was left (${who}, ${pace}, frames from ${first})`, () => {
            const faults: string[] = []
            let lit = 0
            let darkAndHit = 0
            for (const at of range(BAY.from, BAY.to, 0.25)) {
              for (let echoAt = first; echoAt <= 34; echoAt += 4) {
                for (const wait of [0, 80, 160]) {
                  const { end, litJump } = escape({ at, lure: true, wait, h, echoAt, ...style })
                  if (litJump) lit++
                  if (litJump && end !== 'out') faults.push(`Echo at ${at} on frame ${echoAt}, wait ${wait}: ${end}`)
                  if (!litJump && end === 'hit') darkAndHit++
                }
              }
            }
            expect(faults).toEqual([])
            // Both kinds came up: climbs under lit chevrons, and Echoes that failed under dark ones.
            expect(lit).toBeGreaterThan(37)
            expect(darkAndHit).toBeGreaterThan(12)
          })
        }
      }
    }

    /** What is painted red on the wall behind the hatch, and on the wall the trail runs along. */
    function red(clear: boolean, frames: number): { chevrons: number; trail: number } {
      const count = { chevrons: 0, trail: 0 }
      const along = WAY.trail.floorRow * TILE - TILE
      paintGuardedWay((_x, y, _w, _h, colour) => {
        if (colour === MEADOW_PAINT.poppy) count[y >= along ? 'trail' : 'chevrons']++
      }, WAY, clear, frames)
      return count
    }

    it('shows him red chevrons only when the way is free: whenever they are lit he gets through', () => {
      let dark = 0
      let rings = 0
      for (const h of [SMALL_H, SUPER_H]) {
        for (const at of range(65.75, 72.75, 0.25)) {
          for (const wait of [0, 60, 120]) {
            let was = false
            let rung = false
            const each = (sim: SimState, rang: boolean): void => {
              // The trail turns round with the chevrons, and the sound rings on the frame they first light up.
              const clear = wayIsClear(WAY, sim.enemies.enemies, sim.field.echoes, sim.player)
              if (rang !== (clear && !was && !rung)) throw new Error(`Echo at ${at}, wait ${wait}, height ${h}, frame ${sim.frames}: rang ${rang}, clear ${clear}`)
              if (clear !== was) {
                const { chevrons, trail } = red(clear, sim.frames)
                expect({ chevrons: chevrons > 0, trail: trail > 0 }).toEqual({ chevrons: clear, trail: clear })
              }
              if (rang) rings++
              rung ||= rang
              was = clear
            }
            const tried = escape({ at, lure: true, wait, h, each })
            if (tried.lit) expect(tried.end, `Echo at ${at}, wait ${wait}, height ${h}`).toBe('out')
            else dark++
            if (at < BAY.from - 0.4) expect(tried.lit, `Echo at ${at}`).toBe(false)
          }
        }
      }
      expect(dark).toBeGreaterThan(30)
      expect(rings).toBeGreaterThan(30)
      expect(red(false, 0)).toEqual({ chevrons: 0, trail: 0 })
      // And without an Echo they stay dark, wherever he stands.
      for (const at of [61, 64, 67, 70, 72.5]) {
        const sim = standing(at, at < CELLAR.fromCol ? PASSAGE_ROW : at > CELLAR.benchCol ? CELLAR.floorRow - 2 : CELLAR.floorRow)
        const ears = new SoundWatcher()
        ears.way = WAY
        for (let f = 0; f < 400; f++) {
          ears.before(sim, IDLE)
          stepSim(sim, IDLE)
          expect(ears.after(sim, IDLE)).not.toContain('way-clear')
          expect(wayIsClear(WAY, sim.enemies.enemies, sim.field.echoes, sim.player)).toBe(false)
        }
      }
    })

    /** Runs `inputs` with the shell's ears on: every frame's shown state, and the frames the chime rang on. */
    function listen(sim: SimState, inputs: readonly SimInput[], ears = new SoundWatcher()): { shown: boolean[]; rings: number[] } {
      ears.way = WAY
      const shown: boolean[] = []
      const rings: number[] = []
      for (const [f, input] of inputs.entries()) {
        ears.before(sim, input)
        stepSim(sim, input)
        if (ears.after(sim, input).includes('way-clear')) rings.push(f)
        shown.push(wayIsClear(WAY, sim.enemies.enemies, sim.field.echoes, sim.player))
      }
      return { shown, rings }
    }
    const idle = (frames: number): SimInput[] => Array.from({ length: frames }, () => IDLE)
    const jump = (echoAt: number): SimInput[] => Array.from({ length: echoAt + 1 }, (_, f) => ({ ...IDLE, jump: true, jumpPressed: f === 0, echoPressed: f === echoAt }))

    for (const [who, h] of SIZES) {
      it(`shows one steady state while he and the Echo stand still, and rings at most once (${who})`, () => {
        const faults: string[] = []
        let lit = 0
        let dark = 0
        const check = (what: string, before: SimInput[], sim: SimState, echoAt: number): void => {
          const start = before.length + echoAt + 1
          const { shown, rings } = listen(sim, [...before, ...jump(echoAt), ...idle(190)])
          // Refused: he had landed again, or touched the bench.
          if (sim.field.echoes.length !== 1) return
          // The bot is there, and he has landed, after a second and a half; the Echo has its last second still to come.
          const still = shown.slice(start + 90)
          if (new Set(still).size !== 1) faults.push(`${what}: ${still.filter((now, i) => i > 0 && now !== still[i - 1]).length} changes at rest`)
          if (rings.length > 1) faults.push(`${what}: ${rings.length} chimes`)
          if (still[0]) lit++
          else dark++
        }
        // Round the limit in steps under a third of a pixel, with the Echo left low, high and on the way down.
        for (let at = 67.9; at <= 68.7; at += 0.02) {
          for (const echoAt of [8, 14, 20, 30]) check(`at ${at.toFixed(2)}, Echo on frame ${echoAt}`, idle(60), standing(at, CELLAR.floorRow, h), echoAt)
        }
        // And walked there from the passage.
        for (let right = 24; right <= 51; right++) {
          for (const echoAt of [8, 14, 20]) {
            const walk = [...idle(60), ...Array.from({ length: right }, () => ({ ...IDLE, right: true })), ...idle(30)]
            check(`${right} frames right, Echo on frame ${echoAt}`, walk, standing(63.5, PASSAGE_ROW, h), echoAt)
          }
        }
        expect(faults).toEqual([])
        expect(lit).toBeGreaterThan(30)
        expect(dark).toBeGreaterThan(30)
      })

      // Four tests that take every fourth waiting time each: together they are too long for one.
      for (const part of [0, 1, 2, 3]) {
        it(`is truly free at the limit: no climb begun under lit chevrons fails for an Echo left within a third of a tile of it (${who}, part ${part + 1} of 4)`, () => {
          const faults: string[] = []
          let lit = 0
          for (let n = 0; n <= 16; n++) {
            const at = 68.1 + n * 0.04
            for (const echoAt of [6, 8, 11, 14, 17, 20, 26]) {
              for (const wait of [0, 48, 96, 144].map((frames) => frames + 12 * part)) {
                const { end, litJump } = escape({ at, lure: true, wait, h, echoAt })
                if (litJump) lit++
                if (litJump && end !== 'out') faults.push(`Echo at ${at.toFixed(2)} on frame ${echoAt}, wait ${wait}: ${end}`)
              }
            }
          }
          expect(faults).toEqual([])
          expect(lit).toBeGreaterThan(10)
        })
      }
    }

    it('rings once for each Echo, however early he runs back, and again for a new one', () => {
      const faults: string[] = []
      let rung = 0
      for (const at of range(BAY.from, BAY.to, 0.125)) {
        for (const echoAt of [6, 10, 14, 18, 22]) {
          for (const wait of [0, 10, 20, 30, 40]) {
            let rings = 0
            escape({ at, lure: true, wait, echoAt, each: (_sim, rang) => void (rings += Number(rang)) })
            if (rings > 1) faults.push(`Echo at ${at} on frame ${echoAt}, wait ${wait}: ${rings} chimes`)
            rung += rings
          }
        }
      }
      expect(faults).toEqual([])
      expect(rung).toBeGreaterThan(50)
      // The same ears, after a restart: and in one life, a second Echo once the first is gone.
      const ears = new SoundWatcher()
      const twice = [...idle(60), ...jump(14), ...idle(300), ...jump(14), ...idle(100)]
      for (let run = 0; run < 2; run++) expect(listen(standing(70, CELLAR.floorRow), twice, ears).rings).toHaveLength(2)
      // Several hundred short runs: about 5 s on a busy GitHub machine, right at the default limit.
    }, 20_000)

    it('stays lit from the lure until he is up, without a break, on the recorded run', () => {
      const { shown } = listen(createSim(MAP, undefined, RULES), decodeInputs(RUN))
      const changes = shown.flatMap((now, i) => (now !== (shown[i - 1] ?? false) ? [i] : []))
      expect(changes).toHaveLength(2)
      expect(changes[1] - changes[0]).toBeGreaterThan(90)
    })

    it('is steady too when he stands on the Echo and the bot is after him instead', () => {
      for (const [who, h] of SIZES) {
        const states = new Set<boolean>()
        for (let at = 67.9; at <= 68.7; at += 0.02) {
          const sim = standing(at, CELLAR.floorRow - 1.5, h)
          sim.field.echoes.push({ x: 69 * TILE - 16, prevX: 69 * TILE - 16, y: (CELLAR.floorRow - 1.5) * TILE, w: 32, h: 4, life: ECHO_LIFE_F, maxLife: ECHO_LIFE_F })
          const { shown, rings } = listen(sim, idle(190))
          const still = new Set(shown.slice(100))
          expect(still.size, `${who} at ${at.toFixed(2)}`).toBe(1)
          expect(rings.length, `${who} at ${at.toFixed(2)}`).toBeLessThan(2)
          for (const now of still) states.add(now)
        }
        expect(states.size, 'both kinds came up').toBe(2)
      }
    })

    it('does not ring for a guard that is gone', () => {
      const sim = standing(67, COURT.floorRow)
      sim.enemies.enemies = [guard(sim)]
      const bot = guard(sim)
      bot.hp = 1
      // Out from under the porch.
      bot.x = 67 * TILE
      sim.player.x = bot.x
      sim.player.y = bot.y - sim.player.h - 6
      sim.player.vy = 2
      sim.player.grounded = false
      const { rings } = listen(sim, idle(120))
      expect(bots(sim), 'stomped').toEqual([])
      expect(rings).toEqual([])
    })

    it('does not take the bot of the glasshouse for the guard once that one is gone', () => {
      // A stomped guard stays gone after a death, and from the flag on the square he can walk back to the glass.
      const sim = standing(30, GLASSHOUSE.roofRow)
      sim.enemies.enemies = [caged(sim)]
      const { shown, rings } = listen(sim, [...idle(60), ...jump(14), ...idle(120)])
      expect(sim.field.echoes, 'the Echo is there').toHaveLength(1)
      expect(Math.abs(middle(caged(sim)) - 30), 'and the bot under it').toBeLessThan(1)
      expect(rings).toEqual([])
      expect(shown).not.toContain(true)
    })

    it('rings once for the whole escape, and never in a level without a guarded way', () => {
      for (const way of [WAY, undefined]) {
        const sim = createSim(MAP, undefined, RULES)
        const ears = new SoundWatcher()
        ears.way = way
        let rings = 0
        for (const input of decodeInputs(RUN)) {
          ears.before(sim, input)
          stepSim(sim, input)
          if (ears.after(sim, input).includes('way-clear')) rings++
        }
        expect(rings).toBe(way === undefined ? 0 : 1)
      }
    })

    /** The ways out at a full sprint without an Echo for small Pip, of 280 tries in each quarter of the cellar. */
    const SPRINT_WAYS = [0, 0, 30, 0]

    /** Every start in the cellar, wait and take-off, without an Echo; the ways it ended, counted. */
    function withoutEcho(from: number, to: number, o: Pick<Try, 'h' | 'careful' | 'sprint'>): Record<Outcome['end'], number> {
      const ends = { out: 0, hit: 0, refused: 0, late: 0 }
      for (const at of range(from, to, 0.25)) {
        for (const wait of range(0, 90, 10)) {
          for (const up of UPS) ends[escape({ at, lure: false, wait, up, ...o }).end]++
        }
      }
      return ends
    }

    for (const [who, h] of SIZES) {
      for (const [half, from, to] of [['near', 66, 69.25], ['far', 69.5, 72.75]] as const) {
        for (const careful of [false, true]) {
          it(`never works without the Echo at a run, whatever the timing (${who}, ${half} half${careful ? ', lined up first' : ''})`, () => {
            expect(withoutEcho(from, to, { h, careful })).toEqual({ out: 0, hit: 560, refused: 0, late: 0 })
          })
        }
      }

      // The 1,120 tries in four parts by where he starts, 280 each: in one test they are too slow for GitHub. Each part
      // knows its own number of ways out, so that all of them together can be held to under one in twenty.
      const ways = h === SUPER_H ? [0, 0, 0, 0] : SPRINT_WAYS
      for (const [part, from] of [66, 67.75, 69.5, 71.25].entries()) {
        it(`leaves a full sprint without the Echo as an expert way: now and then for small Pip, never for Super (${who}, from ${from} to ${from + 1.5})`, () => {
          const { out, hit, refused, late } = withoutEcho(from, from + 1.5, { h, sprint: true })
          expect(out + hit + refused + late).toBe(280)
          expect(out).toBe(ways[part])
          expect(ways.reduce((a, b) => a + b), 'all four parts').toBeLessThan(h === SUPER_H ? 1 : 1120 / 20)
        })
      }
    }

    it('fits in two seconds without a power-up: he stands in the court by then, and needs the Echo no longer', () => {
      for (const at of range(BAY.from, BAY.to, 0.25)) {
        const tried = escape({ at, lure: true, life: 120 })
        expect(tried.end, `Echo at ${at}`).toBe('out')
        expect(tried.court, `Echo at ${at}`).toBeLessThanOrEqual(120)
      }
    })

    it('makes the bot run: from the hatch, when he comes, to the far end of its floor', () => {
      const sim = standing(60.4, PASSAGE_ROW)
      for (let f = 0; f < 60; f++) stepSim(sim, IDLE)
      expect(middle(guard(sim))).toBeLessThan(HATCH.toCol + 1)
      play(RUN, (s) => {
        if (s.player.grounded && feet(s) === COURT.floorRow && col(s) > COURT.fromCol && col(s) < CELLAR.fromCol) {
          expect(middle(guard(s)) - HATCH.toCol).toBeGreaterThan(5.5)
        }
      })
    })

    it('is safe to think about: the bot cannot come down, and stands over him where he would climb', () => {
      for (const at of [60.5, 64, 65.7, 68, 70]) {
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
    const sim = createSim(MAP, undefined, RULES)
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
        `${GUST_WING}@94,11`,
        `${CHASER_BOT}@29,17`,
        `${CHASER_BOT}@64,17`,
        `${CHASER_BOT}@55,19`,
      ])
      expect(findPits(MAP)).toEqual([])
    })

    it('has no way out of the level at all: the open air round him ends at walls and floors, over the top as well', () => {
      const out: string[] = []
      const seen = new Set<string>()
      const queue: [number, number][] = [[3, 17]]
      for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
        const [c, r] = next
        // A row over the map stands for the whole sky: it looks the same however high he gets.
        if (r < -1 || seen.has(`${c},${r}`) || isSolid(tileAt(MAP, c, r))) continue
        seen.add(`${c},${r}`)
        if (c < 0 || c >= MAP.cols || r >= MAP.rows) {
          out.push(`${c},${r}`)
          continue
        }
        queue.push([c - 1, r], [c + 1, r], [c, r - 1])
        // Cloth holds whoever falls on it.
        if (tileAt(MAP, c, r + 1) !== '=') queue.push([c, r + 1])
      }
      expect(out).toEqual([])
      // It got everywhere he can be: the sky, the court, the cellar and the flag.
      for (const cell of ['20,-1', '94,-1', `69,${COURT.floorRow - 1}`, `69,${CELLAR.floorRow - 1}`, '108,7']) expect(seen.has(cell), cell).toBe(true)
    })

    it('holds him in the lane when he just runs on: the cloth ends at a wall, not under the next roof', () => {
      for (const h of [SMALL_H, SUPER_H]) {
        for (const sprint of [false, true]) {
          const sim = standing(4, 18, h)
          for (let f = 0; f < 400; f++) stepSim(sim, { ...IDLE, right: true, sprint })
          expect({ deaths: sim.deaths, feet: feet(sim) }, `height ${h}, sprint ${sprint}`).toEqual({ deaths: 0, feet: 19 })
        }
      }
    })

    it('puts a flag before the guarded roof, one before the court and one before the dip, and leaves him alone at each', () => {
      for (const [n, flag] of [[0, null], [1, FLAG.square], [2, FLAG.tower], [3, FLAG.roof]] as const) {
        const sim = createSim(MAP, undefined, RULES)
        for (const cp of sim.checkpoints.slice(0, n)) {
          sim.player.x = cp.x
          sim.player.y = cp.y + TILE - sim.player.h
          stepSim(sim, IDLE)
        }
        if (flag !== null) expect(sim.respawn).toEqual({ x: flag.col * TILE, y: flag.row * TILE })
        for (let f = 0; f < 3600; f++) stepSim(sim, IDLE)
        expect({ deaths: sim.deaths, invuln: sim.invuln }, `flag ${n}`).toEqual({ deaths: 0, invuln: 0 })
      }
      expect(GUARD.cloth.fromCol - FLAG.square.col).toBeLessThanOrEqual(5)
      expect(HATCH.fromCol - FLAG.tower.col).toBeLessThanOrEqual(5)
      expect(DIP.fromCol - FLAG.roof.col).toBeLessThanOrEqual(4)
      // The last flag makes him Super, so the wing's first touch is free.
      expect(createSim(MAP, undefined, RULES).superCheckpoint?.x).toBe(FLAG.roof.col * TILE)
    })

    it('claims the flags in the clean run, in order', () => {
      const claimed: number[] = []
      play(RUN, (s) => {
        const at = s.respawn.x / TILE
        if (claimed.at(-1) !== at) claimed.push(at)
      })
      expect(claimed).toEqual([3, FLAG.square.col, FLAG.tower.col, FLAG.roof.col])
    })
  })

  /**
   * Up the clock tower's near side on two Echoes: jump and leave one, drop, jump up on to it, jump from there
   * and leave the second at the top, bounce off that. Reports the highest his feet got and whether he stood
   * over the tower or came past it.
   */
  function twoEchoes(o: { from: number; row: number; h: number; vx: number; first: number; second: number }): { feet: number; past: boolean } {
    const sim = standing(o.from, o.row, o.h)
    sim.player.vx = o.vx
    sim.player.meter = o.vx === 3 ? METER_MAX : 0
    let stage: 'jump' | 'drop' | 'up' | 'on' = 'jump'
    let on = 0
    let held = false
    let highest = Infinity
    let past = false
    for (let f = 0; f < 420 && sim.deaths === 0; f++) {
      const p = sim.player
      const input = { ...IDLE, sprint: o.vx === 3 }
      if (stage === 'jump') {
        input.jump = true
        input.jumpPressed = f === 0
        input.right = o.vx > 0
        input.echoPressed = f === o.first
        if (f === o.first) stage = 'drop'
      } else if (stage === 'drop') {
        input.left = true
        if (p.grounded && !p.onPlatform) stage = 'up'
      } else if (stage === 'up') {
        const echo = sim.field.echoes[0]
        if (echo === undefined) break
        const d = (echo.x + echo.w / 2) / TILE - col(sim)
        input.right = d > 0.2
        input.left = d < -0.2
        if (p.grounded && !p.onPlatform && Math.abs(d) < 3.5 && !held) input.jump = input.jumpPressed = true
        else input.jump = held && !p.grounded
        if (p.grounded && p.onPlatform) {
          stage = 'on'
          on = f
        }
      }
      if (stage === 'on') {
        const t = f - on
        input.left = false
        input.right = input.sprint = true
        input.jump = t > 0
        input.jumpPressed = t === 1
        input.echoPressed = t === o.second
      }
      held = input.jump
      stepSim(sim, input)
      highest = Math.min(highest, feet(sim))
      past ||= feet(sim) < COURT.floorRow && col(sim) > TOWER.fromCol
    }
    return { feet: highest, past }
  }

  describe('leaves nobody stuck', () => {
    /** From each surface he can end up on, by jumps alone, to the next one on the way. */
    const WAYS: readonly (readonly [string, number, number, number, number])[] = [
      ['the awning in the lane', 10, 19, 12, 17],
      ['the pen', 17, 17, 21, 18],
      ['the square', 42, 22, 48, GUARD.cloth.row],
      ['the trench', 52, GUARD.trench.floorRow, 48, GUARD.cloth.row],
      ['the roof before the shutter', 54, GUARD.roof.row, 48, GUARD.cloth.row],
      ['the step behind the shutter', GUARD.step.col, GUARD.step.row, 60, 21],
      ['the flag before the tower', FLAG.tower.col, SQUARE_ROW, 60, 21],
      ['the cellar', 66, 23, 63, 21],
      ['the bench', 72, 21, 63, 21],
      ['the awning over the square', 38, 16, 41, 22],
      ['the balcony', 65, 15, 70, 14],
      ['the first awning', 71, 14, 74, 13],
      ['the last awning', 75, 13, 78, HIGH_ROW],
      ['the dip', 93, 14, 97, 12],
      ['the plank in the dip', 97, 12, 100, HIGH_ROW],
      ['the last house', 101, HIGH_ROW, 106, 8],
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
        for (const [from, bot] of [[65, 70], [69, 64], [74, 70], [ALCOVE.toCol, 70]] as const) {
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

    it('does not let one Echo carry him near the top of the clock tower, or past it', () => {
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

    // Up on one Echo, a second one from there, and he is as high as the tower. It goes on above the map.
    for (const [who, h] of [['small', SMALL_H], ['Super', SUPER_H]] as const) {
      it(`gives no way over the clock tower with two Echoes either, though they carry him above its top (${who})`, () => {
        const over: string[] = []
        let above = 0
        for (const [from, row] of [[33, GLASSHOUSE.roofRow], [34.5, GLASSHOUSE.roofRow], [38, 16], [38.8, 16]] as const) {
          for (const vx of [0, 2.25, 3]) {
            for (const first of [18, 22, 26, 30]) {
              for (const second of [16, 20, 24, 28, 32]) {
                const top = twoEchoes({ from, row, h, vx, first, second })
                if (top.feet < 0) above++
                if (top.past) over.push(`from ${from}, speed ${vx}, Echoes after ${first} and ${second}`)
              }
            }
          }
        }
        expect(over).toEqual([])
        expect(above, 'tries that got higher than the map').toBeGreaterThan(0)
      })
    }

    for (const [who, h] of [['small', SMALL_H], ['Super', SUPER_H]] as const) {
      it(`gives no way out over the wall behind the flag, whatever he jumps from (${who})`, () => {
        const out: string[] = []
        let above = 0
        for (const [from, row] of [[100.5, HIGH_ROW], [102, HIGH_ROW], [105, 8], [106, 8]] as const) {
          for (const vx of [0, 2.25, 3]) {
            for (let echo = 8; echo <= 34; echo += 2) {
              for (const wait of [0, 20, 40]) {
                const sim = standing(from, row, h)
                sim.player.vx = vx
                sim.player.meter = vx === 3 ? METER_MAX : 0
                let highest = Infinity
                let farthest = 0
                for (let f = 0; f < 300 && !sim.goalReached && sim.deaths === 0; f++) {
                  const right = f >= wait || (vx > 0 && wait === 0)
                  stepSim(sim, { ...IDLE, right, sprint: vx === 3, jump: true, jumpPressed: f === 0, echoPressed: f === echo })
                  highest = Math.min(highest, feet(sim))
                  farthest = Math.max(farthest, col(sim))
                }
                if (highest < 0) above++
                if (farthest > MAP.cols - 1 || sim.deaths > 0) out.push(`from ${from}, height ${h}, speed ${vx}, Echo after ${echo}, wait ${wait}`)
              }
            }
          }
        }
        expect(out).toEqual([])
        expect(above, 'tries that got higher than the map').toBeGreaterThan(25)
      })
    }
  })

  /** Claims the first `n` flags in place, as a run that has come this far. */
  function flagged(n: number): SimState {
    const sim = createSim(MAP, undefined, RULES)
    for (const cp of sim.checkpoints.slice(0, n)) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
    }
    return sim
  }

  describe('claims each flag on its own storey only', () => {
    it('has nothing open under a flag, and no other floor over it', () => {
      for (const flag of [FLAG.square, FLAG.tower, FLAG.roof]) {
        expect(tileAt(MAP, flag.col, flag.row)).toBe(CHECKPOINT)
        for (let r = 0; r <= flag.row; r++) expect(isSolid(tileAt(MAP, flag.col, r)), `col ${flag.col}, row ${r}`).toBe(false)
        expect(isSolid(tileAt(MAP, flag.col, flag.row + 1))).toBe(true)
      }
      // Under the roof flag is the hollow house, shut on every side.
      for (let c = FLAG.roof.col - 3; c <= FLAG.roof.col + 3; c++) expect(isSolid(tileAt(MAP, c, HIGH_ROW))).toBe(true)
      for (let c = COURT.toCol + 1; c <= FLAG.roof.col + 3; c++) expect(isSolid(tileAt(MAP, c, HIGH_ROW + 4)), `col ${c}`).toBe(true)
    })

    it('leaves the roof flag alone from the court, the alcove and the cellar, however hard he runs and jumps there', () => {
      const claimed: string[] = []
      for (const [name, from, row] of [['cellar', 68, CELLAR.floorRow], ['court', 67, COURT.floorRow], ['step', 72, ALCOVE.floorRow], ['alcove', ALCOVE.toCol, ALCOVE.floorRow]] as const) {
        for (const h of [SMALL_H, SUPER_H]) {
          for (const sprint of [false, true]) {
            for (const every of [1000, 40]) {
              const sim = flagged(2)
              sim.enemies.enemies.length = 0
              sim.player.h = h
              sim.power = h === SUPER_H ? 'super' : 'small'
              sim.player.x = from * TILE
              sim.player.y = row * TILE - h
              for (let f = 0; f < 240; f++) {
                stepSim(sim, { ...IDLE, right: true, sprint, jump: f % every < 20 && f >= every, jumpPressed: f % every === 0 && f >= every })
                if (feet(sim) > HIGH_ROW && sim.respawn.x !== FLAG.tower.col * TILE) claimed.push(`${name}, height ${h}, sprint ${sprint}`)
              }
            }
          }
        }
      }
      expect(claimed).toEqual([])
    })

    it('claims each flag from every jump over it, however high, and he always comes down beside it', () => {
      const wrong: string[] = []
      let over = 0
      for (const [n, flag, row, starts] of [
        [0, FLAG.square, SQUARE_ROW, [[30, GLASSHOUSE.roofRow], [34, GLASSHOUSE.roofRow], [38, 16], [40, SQUARE_ROW], [42, SQUARE_ROW]]],
        [2, FLAG.roof, HIGH_ROW, [[75, AWNINGS[2].row], [77, HIGH_ROW], [79, HIGH_ROW]]],
      ] as const) {
        for (const [from, fromRow] of starts) {
          for (const h of [SMALL_H, SUPER_H]) {
            for (const vx of [0, 1.25, 2.25, 3]) {
              for (const echo of [-1, 16, 26]) {
                const sim = flagged(n)
                sim.enemies.enemies.length = 0
                Object.assign(sim.player, { h, x: from * TILE, y: fromRow * TILE - h, vx, meter: vx === 3 ? METER_MAX : 0, grounded: true })
                sim.power = h === SUPER_H ? 'super' : 'small'
                for (let f = 0; f < 200 && !(f > 60 && sim.player.grounded && !sim.player.onPlatform); f++) {
                  stepSim(sim, { ...IDLE, right: true, sprint: vx === 3, jump: true, jumpPressed: f === 0, echoPressed: f === echo })
                }
                const far = sim.player.x + PLAYER_W > flag.col * TILE
                if (far) over++
                if ((sim.respawn.x === flag.col * TILE) !== far) wrong.push(`${from} at ${vx}, Echo ${echo}, height ${h}`)
                if (n === 0 && far && col(sim) > TOWER.fromCol && feet(sim) < row - 1) wrong.push(`${from} at ${vx}: past the tower at row ${feet(sim)}`)
              }
            }
          }
        }
      }
      expect(wrong).toEqual([])
      expect(over).toBeGreaterThan(100)
    })
  })

  describe('is never shut in by an Echo, whatever the timing', () => {
    /**
     * Every floor he can come to rest on. From each there is a way on or back: the glasshouse and terrace by
     * the first Echo, the others by the searches in "leaves nobody stuck".
     */
    const FLOORS: readonly (readonly [string, number, number, number])[] = [
      ['the first roof', 1, 8, 18], ['the cloth in the lane', 9, 11, 19], ['the kerbs', 12, 19, 16], ['the pen', 13, 18, 17],
      ['the ? block', 16, 16, 13], ['the terrace', 20, 25, TERRACE_ROW], ['the glass', GLASSHOUSE.fromCol, GLASSHOUSE.toCol, GLASSHOUSE.roofRow],
      ['the awning over the square', 37, 39, 16], ['the square', 36, 44, SQUARE_ROW],
      ['the step behind the shutter', GUARD.step.col, GUARD.step.col, GUARD.step.row], ['the flag before the tower', FLAG.tower.col, FLAG.tower.col, SQUARE_ROW], ['the way under the tower', TOWER.fromCol, HATCH.toCol, PASSAGE_ROW],
      ['the cellar', CELLAR.fromCol, CELLAR.toCol, CELLAR.floorRow], ['the bench', CELLAR.benchCol, CELLAR.toCol, CELLAR.floorRow - 2],
      ['the court', COURT.fromCol, COURT.stepCol - 1, COURT.floorRow], ['the step in the court', COURT.stepCol, ALCOVE.toCol, ALCOVE.floorRow],
      ['the balcony', PORCH.fromCol, AWNINGS[0].toCol, PORCH.row],
    ]
    const PLACES = [
      { name: 'at the glasshouse', flags: 0, from: 23, to: 25.5, row: (): number => TERRACE_ROW },
      {
        name: 'under the court', flags: 2, from: 60.5, to: 72.75,
        row: (at: number): number => (at < CELLAR.fromCol + 0.6 ? PASSAGE_ROW : at > CELLAR.benchCol - 0.4 ? CELLAR.floorRow - 2 : CELLAR.floorRow),
      },
    ] as const

    /** On to the right, a hop every 40 frames but none up through the hatch, until he stands under it. */
    function reachesTheHatch(sim: SimState, limit: number): boolean {
      for (let f = 0; f < limit; f++) {
        const hop = col(sim) < TOWER.toCol - 0.2
        stepSim(sim, { ...IDLE, right: true, jump: hop && f % 40 < 20, jumpPressed: hop && f % 40 === 0 })
        if (col(sim) >= HATCH.fromCol + 0.9 && feet(sim) > COURT.floorRow + 0.5) return true
      }
      return false
    }
    /** Frames he may take from there: with his Echo gone, and from its end when it still hangs in the way. Measured: 96 and 108. */
    const TO_THE_HATCH = { free: 110, afterEcho: 120 } as const
    /** From inside the passage under the tower it is shorter. Measured: 47 and 82. */
    const OUT_OF_THE_PASSAGE = { free: 80, afterEcho: 90 } as const
    const toTheHatch = (sim: SimState, limit: { readonly free: number; readonly afterEcho: number } = TO_THE_HATCH): number => {
      const live = sim.field.echoes[0]
      return live === undefined ? limit.free : live.life + limit.afterEcho
    }

    it('gets from the step and from the new flag to the hatch, whatever Echo he leaves there', () => {
      const shut: string[] = []
      let withEcho = 0
      for (const [who, h] of [['small', SMALL_H], ['Super', SUPER_H]] as const) {
        for (const [place, at, row] of [['the step', GUARD.step.col + 0.5, GUARD.step.row], ['the flag', FLAG.tower.col + 0.4, SQUARE_ROW]] as const) {
          for (const dir of [-1, 0, 1]) for (const sprint of [false, true]) for (const echo of [2, 4, 8, 12, 18, 24, 30]) for (const wait of [0, 20, ECHO_LIFE_F]) {
            const sim = flagged(2)
            sim.power = h === SUPER_H ? 'super' : 'small'
            Object.assign(sim.player, { h, x: at * TILE - PLAYER_W / 2, y: row * TILE - h, vx: 0, grounded: true })
            for (let f = 0; f <= echo; f++) stepSim(sim, { ...IDLE, left: dir < 0, right: dir > 0, sprint, jump: true, jumpPressed: f === 0, echoPressed: f === echo })
            for (let f = 0; f < wait || (f < 2 * ECHO_LIFE_F && (!sim.player.grounded || Math.abs(sim.player.vx) > 0.05)); f++) stepSim(sim, IDLE)
            if (sim.field.echoes.length > 0) withEcho++
            if (!reachesTheHatch(sim, toTheHatch(sim)) || sim.deaths > 0) shut.push(`${who} from ${place}, dir ${dir}, sprint ${sprint}, Echo ${echo}, wait ${wait}: at ${col(sim)}, ${sim.deaths} lives`)
          }
        }
      }
      expect(shut).toEqual([])
      expect(withEcho).toBeGreaterThan(100)
    })

    it('starts a small Pip who climbs into the court’s bot at the new flag, from where he gets to the hatch again', () => {
      const sim = flagged(2)
      sim.power = 'small'
      sim.player.h = SMALL_H
      expect(reachesTheHatch(sim, TO_THE_HATCH.free)).toBe(true)
      for (let f = 0; f < 300 && sim.deaths === 0; f++) stepSim(sim, { ...IDLE, right: col(sim) < HATCH.toCol - 0.1, left: col(sim) > HATCH.toCol + 0.1, jump: f % 50 < 30, jumpPressed: f % 50 === 0 })
      expect(sim.deaths).toBe(1)
      for (let f = 0; f < 120; f++) stepSim(sim, IDLE)
      expect(sim.player.x).toBe(FLAG.tower.col * TILE)
      expect(sim.field.echoes).toEqual([])
      expect(reachesTheHatch(sim, TO_THE_HATCH.free)).toBe(true)
      expect(sim.deaths).toBe(1)
    })

    // Under the tower his Echo can hang in the passage itself. Wherever he comes to rest from the new flag to the
    // tower's far side, he gets to the hatch: at once when the Echo is gone, and with it still there at the latest
    // when it fades.
    for (const [who, h] of [['small', SMALL_H], ['Super', SUPER_H]] as const) {
      for (const vx of [0, 1.25, 2.25, -2.25, 3, -3]) for (const faded of [true, false]) for (const part of [0, 1]) {
        // Every second quarter tile each: together they are too long for one test.
        it(`gets away from the flag, the step and the passage under the tower, his Echo ${faded ? 'faded' : 'still there'} (${who}, speed ${vx}, part ${part + 1} of 2)`, () => {
          const shut: string[] = []
          const rests = { flag: 0, passage: 0, rightOfEcho: 0 }
          for (const then of [-1, 0, 1]) for (let at = 60.5 + part * 0.25; at <= 72.75; at += 0.5) for (const echo of [4, 8, 12, 18, 24, 30]) {
            const sprint = Math.abs(vx) === 3
            const sim = flagged(2)
            Object.assign(sim.player, { h, x: at * TILE - PLAYER_W / 2, y: PLACES[1].row(at) * TILE - h, vx, meter: sprint ? METER_MAX : 0, grounded: true })
            sim.power = h === SUPER_H ? 'super' : 'small'
            for (let f = 0; f <= echo; f++) stepSim(sim, { ...IDLE, right: vx > 0, left: vx < 0, sprint, jump: true, jumpPressed: f === 0, echoPressed: f === echo })
            for (let f = 0; f < 60; f++) stepSim(sim, { ...IDLE, right: then > 0, left: then < 0, sprint, jump: f < 30 })
            for (let f = 0; f < (faded ? ECHO_LIFE_F : 20) || (f < 2 * ECHO_LIFE_F && (!sim.player.grounded || Math.abs(sim.player.vx) > 0.05)); f++) stepSim(sim, IDLE)
            const from = col(sim)
            // On the hatch's planks he is up in the court already: that has its own test, with the bot after him.
            if (from < GUARD.step.col || from >= HATCH.toCol + 1 || feet(sim) > SQUARE_ROW || feet(sim) <= COURT.floorRow) continue
            const live = sim.field.echoes[0]
            const inPassage = from >= TOWER.fromCol
            if (inPassage) rests.passage++
            else rests.flag++
            if (inPassage && live !== undefined && from * TILE > live.x + live.w / 2) rests.rightOfEcho++
            if (!reachesTheHatch(sim, toTheHatch(sim, inPassage ? OUT_OF_THE_PASSAGE : TO_THE_HATCH))) shut.push(`${at}, then ${then}, Echo ${echo}: rests at ${from.toFixed(2)}, ${feet(sim)}`)
          }
          expect(shut).toEqual([])
          expect(rests.flag).toBeGreaterThan(10)
          expect(rests.passage).toBeGreaterThan(5)
          if (!faded) expect(rests.rightOfEcho).toBeGreaterThan(0)
        })
      }
    }

    // A jump with an Echo anywhere in it, from every quarter tile, then on, back or straight down, and a wait
    // until the Echo is gone. One test per place, size, pace and way on, so none comes near the time limit.
    for (const place of PLACES) {
      for (const [who, h] of [['small', SMALL_H], ['Super', SUPER_H]] as const) {
        for (const [pace, vx] of [['standing', 0], ['strolling', 1.25], ['walking', 2.25], ['walking back', -2.25], ['sprinting', 3], ['sprinting back', -3]] as const) {
          for (const [next, then] of [['back', -1], ['straight down', 0], ['on', 1]] as const) {
            it(`${place.name}, ${who}, ${pace}, then ${next}`, () => {
              const faults: string[] = []
              let tries = 0
              for (let at: number = place.from; at <= place.to; at += 0.25) {
                for (const echo of [4, 8, 12, 18, 24, 30]) {
                  tries++
                  const sprint = Math.abs(vx) === 3
                  const sim = flagged(place.flags)
                  Object.assign(sim.player, { h, x: at * TILE - PLAYER_W / 2, y: place.row(at) * TILE - h, vx, meter: sprint ? METER_MAX : 0, grounded: true })
                  sim.power = h === SUPER_H ? 'super' : 'small'
                  let inside = false
                  const step = (input: SimInput): void => {
                    stepSim(sim, input)
                    const p = sim.player
                    for (const x of [p.x, p.x + PLAYER_W - 0.01]) for (const y of [p.y, p.y + p.h - 0.01]) inside ||= isSolid(tileAt(MAP, Math.floor(x / TILE), Math.floor(y / TILE)))
                  }
                  for (let f = 0; f <= echo; f++) step({ ...IDLE, right: vx > 0, left: vx < 0, sprint, jump: true, jumpPressed: f === 0, echoPressed: f === echo })
                  for (let f = 0; f < 60; f++) step({ ...IDLE, right: then > 0, left: then < 0, sprint, jump: f < 30 })
                  for (let f = 0; f < ECHO_LIFE_F || (f < 2 * ECHO_LIFE_F && !sim.player.grounded); f++) step(IDLE)
                  const what = `${at} at ${vx}, Echo ${echo}`
                  if (inside) faults.push(`${what}: inside a solid`)
                  if (sim.deaths > 1) faults.push(`${what}: ${sim.deaths} lives`)
                  if (sim.deaths === 1 && sim.respawn.x !== (place.flags === 0 ? 3 : FLAG.tower.col) * TILE) faults.push(`${what}: back at the wrong place`)
                  if (!FLOORS.some(([, c0, c1, row]) => feet(sim) === row && sim.player.x + PLAYER_W > c0 * TILE && sim.player.x < (c1 + 1) * TILE)) faults.push(`${what}: at rest at ${col(sim)}, ${feet(sim)}`)
                }
              }
              expect(faults).toEqual([])
              expect(tries).toBeGreaterThan(60)
            })
          }
        }
      }
    }
  })

  it('ends no section early or at zero: not by a look into the alcove, nor by steps back over a bound', () => {
    const times = (route: Parameters<typeof createRouteDriver>[0]): { splits: number[]; frames: number; alcove: boolean } => {
      const sim = createSim(MAP, undefined, RULES)
      const driver = createRouteDriver(route)
      const bounds = LEVEL_META.sectionBounds
      const splits: (number | null)[] = bounds.map(() => null)
      let alcove = false
      for (let f = 0; f < 4000 && !sim.goalReached && sim.deaths === 0; f++) {
        const x = sim.player.x
        stepSim(sim, driver.input(sim))
        recordSplits(splits, bounds, x, sim.player.x, sim.frames)
        if (sim.secretSwitchTouched && !alcove) {
          alcove = true
          expect(splits[2], 'still in the court').toBeNull()
        }
      }
      expect(sim.goalReached).toBe(true)
      return { splits: splits.map((split) => split!), frames: sim.frames, alcove }
    }
    const at = LEVEL_1_3_ROUTE.findIndex((move) => move.x === 930)
    const up = LEVEL_1_3_ROUTE.findIndex((move) => move.x === 1146)
    const routes = {
      straight: LEVEL_1_3_ROUTE,
      // Under the tower and out of it again, twice, before he goes on.
      'steps back': [
        ...LEVEL_1_3_ROUTE.slice(0, at + 1),
        ...[1, 2].flatMap(() => [{ dir: 'right', x: 969, stop: true, end: 'stop' }, { dir: 'left', x: 929, stop: true, end: 'stop' }, { dir: 'right', x: 930, jump: true, end: 'grounded' }] as const),
        ...LEVEL_1_3_ROUTE.slice(at + 1),
      ],
      // Off the first awning to the switch, out, and up again by the step and the awnings.
      'by the alcove': [
        ...LEVEL_1_3_ROUTE.slice(0, up),
        { dir: 'right', x: 1264, stop: true, end: 'stop' },
        { dir: 'left', x: 1209, jump: true, end: 'grounded' },
        ...LEVEL_1_3_ROUTE.slice(up),
      ],
    } as const
    for (const [name, route] of Object.entries(routes)) {
      const { splits, frames, alcove } = times(route)
      expect(alcove, name).toBe(name === 'by the alcove')
      const marks = [0, ...splits, frames]
      for (let i = 1; i < marks.length; i++) expect(marks[i]! - marks[i - 1]!, `${name}, section ${i}`).toBeGreaterThan(60)
    }
  })

  it('has a reward off the way: a switch in an alcove of the court, where the bot cannot follow', () => {
    expect(tileAt(MAP, ALCOVE.toCol, ALCOVE.floorRow - 1)).toBe('X')
    const sim = standing(ALCOVE.toCol - 0.5, ALCOVE.floorRow)
    for (let f = 0; f < 60; f++) stepSim(sim, { ...IDLE, right: true })
    expect(sim.secretSwitchTouched).toBe(true)
    for (let f = 0; f < 1200; f++) stepSim(sim, IDLE)
    expect({ deaths: sim.deaths, invuln: sim.invuln }).toEqual({ deaths: 0, invuln: 0 })
    expect(guard(sim).x + guard(sim).w).toBeLessThanOrEqual(COURT.stepCol * TILE)
    // What the shell does with it (`main.ts`): the switch opens 1-S.
    expect(isUnlocked(freshSave(), SECRET_LEVEL_ID)).toBe(false)
    expect(isUnlocked(unlockSecretLevel(freshSave()), SECRET_LEVEL_ID)).toBe(true)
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
