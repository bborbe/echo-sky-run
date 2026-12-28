import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { recordSplits } from '../game/splits.ts'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { PLAYER_W, SMALL_H, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { CHECKPOINT_AT_HEIGHT, isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { isDecorIndex, meadowGrid } from '../render/art/meadow.ts'
import { VIEW_H, CAMERA_REST_LINE_Y } from '../render/camera.ts'
import { GATE_CREEP_PX, gateHangs, sluiceGates, type SluiceGate } from '../render/world.ts'
import { proveDoorSealed } from '../toolkit/door-seal.ts'
import { decodeInputs } from './replay-format.ts'
import { ATTIC, CELLAR_ROW, GATE, GRANARY_ROW, LEVEL_META, LEVEL_ROWS, LOFT_ROW, PEN, RACE_ROW, STAIR, STREET_ROW, SWITCH } from './level1-2.level.ts'
import { LEVEL_1_2_PROFILE, LEVEL_1_2_ROUTE, level12RouteInputs } from './level1-2.route.ts'
import { LEVEL_1_2_CASUAL_FRAMES } from './level1-2.times.ts'
import { createRouteDriver } from './scripted-route.ts'

/** One full run as per-frame input: three gates, the shell kicked through the pen, the climb, the race. */
const RUN =
  '20x0,40xw,1xC,26xy,21xw,1xC,26xy,103xw,20x0,24x1,4xw,1x1,5xw,1x1,5xw,1x1,5xw,1x1,3xw,5x0,1x6,24x2,1xg,' +
  '91xw,92x1,1x7,26x3,13x1,1x7,26x3,13x1,8xw,3x0,24xw,2x1,1xw,3x1,5x0,1x6,24x2,1xg,76x1,1x7,25x1,1xw,1x1,' +
  '5xw,1x1,6xw,1x1,5xw,1x1,4xw,98x0,1x6,10x3,13x1,48xw,1x0,83x1,1x7,26x3,21x1,1x7,26x3,57x1,2xw,1x1,5xw,' +
  '1x1,5xw,1x1,5xw,1x1,6xw,3x0,1x6,24x2,1xg,6x0,1x7,26x3,13x1,17xw,3x1,1xw,6x1,1xw,5x1,3x0,1xC,26xy,9xw,' +
  '12x1,2xw,1x1,6xw,3x0,1x7,26x3,9x1,13xw,2x1,1xw,5x1,1xw,2x1,5x0,6xw,1xC,26xy,15xw,2x1,1xw,6x1,1xw,5x1,' +
  '1xw,5x1,1xw,5x1,3x0,1x6,24x2,1xg,153xw'

/**
 * The careful run: over the pen by the planks, and the first race lost. He dawdles until the Echo is
 * almost gone, finds the sluice shut, walks back to the loft and wins the second one.
 */
const LATE =
  '20x0,40xw,1xC,26xy,21xw,1xC,26xy,103xw,20x0,24x1,4xw,1x1,5xw,1x1,5xw,1x1,5xw,1x1,3xw,5x0,1x6,24x2,1xg,' +
  '91xw,92x1,1x7,26x3,13x1,1x7,26x3,13x1,8xw,3x0,24xw,2x1,1xw,3x1,5x0,1x6,24x2,1xg,76x1,1x7,25x1,1xw,1x1,' +
  '5xw,1x1,6xw,1x1,5xw,1x1,4xw,3x0,10x1,1x7,26x3,13x1,1x7,26x3,21x1,1x7,26x3,33x1,10xw,3x0,21xw,3x1,1xw,' +
  '1x1,5x0,1x6,24x2,1xg,6x0,1x7,26x3,13x1,17xw,3x1,1xw,6x1,1xw,5x1,3x0,1xC,26xy,9xw,12x1,2xw,1x1,6xw,3x0,' +
  '1x7,26x3,9x1,13xw,2x1,1xw,5x1,1xw,2x1,5x0,6xw,1xC,26xy,15xw,2x1,1xw,6x1,1xw,5x1,1xw,5x1,1xw,5x1,3x0,' +
  '1x6,24x2,1xg,150x0,101xw,20x0,66x1,3x0,14xw,2x1,1xw,6x1,3x0,1x7,26x3,9x1,7xw,2x0,27xw,5x1,1xw,1x1,5x0,' +
  '1x6,24x2,1xg,153xw'

const MAP = parseLevel(LEVEL_ROWS)
const COLS = MAP.cols

function play(inputs: readonly SimInput[], each: (sim: SimState) => void = () => {}): SimState {
  const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
  for (const input of inputs) {
    stepSim(sim, input)
    each(sim)
  }
  return sim
}

const col = (sim: SimState): number => (sim.player.x + 6) / TILE
const feet = (sim: SimState): number => (sim.player.y + sim.player.h) / TILE
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const gateOpen = (sim: SimState, name: keyof typeof GATE): boolean =>
  sim.switches.doors.some((d) => d.open && d.x === GATE[name].fromCol * TILE)
const raceOpen = (sim: SimState): boolean =>
  sim.switches.doors.some((d) => d.open && d.x === GATE.race.fromCol * TILE)

describe('The Millrace', () => {
  it('is cleared from the start without a death, a hit, a sprint or Nimbus', () => {
    const inputs = decodeInputs(RUN)
    expect(inputs).toHaveLength(LEVEL_1_2_CASUAL_FRAMES)
    expect(inputs.some((input) => input.sprint)).toBe(false)
    let rode = false
    let shrank = false
    let bowled = 0
    let power = 'small'
    let penned = 2
    const sim = play(inputs, (s) => {
      rode ||= s.nimbus.mounted
      shrank ||= power === 'super' && s.power === 'small'
      power = s.power
      const left = s.enemies.enemies.filter((e) => e.kind === 'gear-goomba' && e.y > CELLAR_ROW * TILE - 32).length
      bowled += penned - left
      penned = left
    })
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(rode).toBe(false)
    expect(shrank).toBe(false)
    expect(bowled, 'the turtle’s shell clears the pen').toBe(2)
  })

  it('forgives a lost race: shut out, back up to the loft, and through on the second try', () => {
    let opened = 0
    let was = false
    let shutOut = false
    const sim = play(decodeInputs(LATE), (s) => {
      const open = raceOpen(s)
      if (open && !was && s.field.echoes.length === 0) opened++
      if (!open && feet(s) === RACE_ROW && col(s) < GATE.race.toCol + 2 && col(s) > GATE.race.toCol) shutOut = true
      was = open
    })
    expect(shutOut).toBe(true)
    expect(opened).toBe(2)
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
  })

  it('needs the Echo: the same run without it never reaches the goal', () => {
    expect(play(decodeInputs(RUN).map((input) => ({ ...input, echoPressed: false }))).goalReached).toBe(false)
  })

  describe('needs the Echo from everyone, sprint and Nimbus and all', () => {
    it('hangs every gear too far from its gate for Pip to hold it up for himself', () => {
      // A gate is up while its gear is touched, and a gate he stands in stays up. So without an Echo he would
      // have to touch the gear and the gate at once, or within one frame of each other.
      for (const name of ['granary', 'cellar', 'race'] as const) {
        const gear = SWITCH[name].col * TILE
        const gap = gear >= GATE[name].fromCol * TILE
          ? gear - (GATE[name].toCol + 1) * TILE
          : GATE[name].fromCol * TILE - (gear + TILE)
        expect(gap, name).toBeGreaterThan(PLAYER_W + SPRINT_MAX)
      }
    })

    it('shuts the flag in behind the big sluice, and the way there behind the cellar gate', () => {
      // The solver's own proof, from the geometry: no search, no cap, so it holds for every way of moving.
      expect(proveDoorSealed(MAP, { kind: 'goal' }, LEVEL_1_2_PROFILE.rules)?.reason).toContain('no Echo-free input reaches it')
      const longCellar = { kind: 'rect', x: 26 * TILE, y: 20 * TILE, w: TILE, h: TILE } as const
      expect(proveDoorSealed(MAP, longCellar, LEVEL_1_2_PROFILE.rules)?.reason).toContain('no Echo-free input reaches it')
      // And the shaft behind the first gate, since the attic over it has a wall.
      const shaft = { kind: 'rect', x: 3 * TILE, y: 26 * TILE, w: TILE, h: TILE } as const
      expect(proveDoorSealed(MAP, shaft, LEVEL_1_2_PROFILE.rules)?.reason).toContain('no Echo-free input reaches it')
    })
  })

  describe('claims each flag in its own room only', () => {
    const FLAG = { shaft: { x: 6 * TILE, y: 15 * TILE }, cellar: { x: 29 * TILE, y: 26 * TILE }, loft: { x: 49 * TILE, y: 13 * TILE } }
    const over = (sim: SimState, flag: { x: number }): boolean => sim.player.x + PLAYER_W > flag.x && sim.player.x < flag.x + TILE

    it('marks the two flags whose columns the way crosses on another storey', () => {
      expect(tileAt(MAP, 29, 26)).toBe(CHECKPOINT_AT_HEIGHT)
      expect(tileAt(MAP, 49, 13)).toBe(CHECKPOINT_AT_HEIGHT)
    })

    it('makes a small Pip Super at the cellar flag, the first past the middle, and not at the shaft flag', () => {
      for (const [name, inputs] of [['route', level12RouteInputs()], ['run', decodeInputs(RUN)]] as const) {
        const claimedAs = new Map<number, string>()
        let superAt: { x: number; feet: number } | null = null
        play(inputs, (s) => {
          for (const flag of [FLAG.shaft, FLAG.cellar]) if (s.respawn.x === flag.x) claimedAs.set(flag.x, s.power)
          if (superAt === null && s.power === 'super') superAt = { x: s.player.x, feet: feet(s) }
        })
        expect(claimedAs.get(FLAG.shaft.x), `${name}: after the shaft's flag`).toBe('small')
        expect(claimedAs.get(FLAG.cellar.x), `${name}: after the cellar's flag`).toBe('super')
        // He grew on the flag's own tile: the level has no mushroom.
        expect(superAt!.x + PLAYER_W, name).toBeGreaterThan(FLAG.cellar.x)
        expect(superAt!.x, name).toBeLessThan(FLAG.cellar.x + TILE)
        expect(superAt!.feet, name).toBeGreaterThan(FLAG.cellar.y / TILE)
      }
    })

    it('leaves the loft flag alone while he passes under it in the cellar, and claims it in the loft', () => {
      for (const [name, inputs] of [['route', level12RouteInputs()], ['run', decodeInputs(RUN)], ['late', decodeInputs(LATE)]] as const) {
        let under = 0
        let claimedAt: number | null = null
        play(inputs, (s) => {
          if (claimedAt !== null) return
          if (s.respawn.x === FLAG.loft.x) claimedAt = feet(s)
          else if (over(s, FLAG.loft)) {
            under++
            expect(s.respawn, `${name}: under the loft`).toEqual(FLAG.cellar)
          }
        })
        expect(under, `${name}: he passed below it`).toBeGreaterThan(5)
        expect(claimedAt, name).not.toBeNull()
        expect(claimedAt!, name).toBeLessThanOrEqual(LOFT_ROW)
      }
    })

    it('does not give the cellar flag to a player who goes back to the street and walks over it', () => {
      // Through the first gate, where he claims the shaft's flag, and back under it while the Echo still holds it.
      const back = createRouteDriver([
        ...LEVEL_1_2_ROUTE.slice(0, 4),
        { dir: 'left', x: 108, stop: true, end: 'stop' },
        { dir: 'right', x: 190, jump: true, end: 'grounded' },
        // Up over the Echo to the ledge, and over the kerb.
        { dir: 'right', x: 212, jump: true, end: 'grounded' },
        { dir: 'right', x: 403, jump: true, end: 'grounded' },
        { dir: 'right', x: 30 * TILE, end: 'goal' },
      ])
      const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
      sim.enemies.enemies.length = 0
      let crossed = 0
      for (let f = 0; f < 900; f++) {
        stepSim(sim, back.input(sim))
        if (sim.respawn.x === FLAG.shaft.x && over(sim, FLAG.cellar)) crossed++
      }
      expect(feet(sim)).toBeLessThanOrEqual(STREET_ROW)
      expect(crossed).toBeGreaterThan(5)
      expect(sim.respawn).toEqual(FLAG.shaft)
    })

    it('claims the cellar flag from every jump past it into the pen, however high', () => {
      let jumps = 0
      for (const sprint of [false, true]) {
        for (const h of [SMALL_H, SUPER_H]) {
          for (let x = 26 * TILE; x < 29 * TILE; x += 2) {
            for (const vx of sprint ? [2.25, 3] : [0, 1.25, 2.25]) {
              const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
              sim.enemies.enemies.length = 0
              // The shaft's flag is claimed by now.
              sim.nextCheckpointIndex = 1
              sim.nextCheckpoint = sim.checkpoints[1]!
              const p = sim.player
              sim.power = h === SUPER_H ? 'super' : 'small'
              p.h = h
              p.x = x
              p.y = (x + PLAYER_W > 27 * TILE ? 27 : CELLAR_ROW) * TILE - h
              p.vx = vx
              p.meter = sprint ? 112 : 0
              p.grounded = true
              for (let f = 0; f < 200 && !(f > 5 && p.grounded); f++) stepSim(sim, { ...IDLE, right: true, jump: true, jumpPressed: f === 0, sprint })
              if (p.x < FLAG.cellar.x + TILE) continue
              jumps++
              expect(sim.respawn, `from ${x} at ${vx}, height ${h}, sprint ${sprint}`).toEqual(FLAG.cellar)
            }
          }
        }
      }
      expect(jumps).toBeGreaterThan(100)
    })

    it('puts the first flag where the only way to it is through the first gate', () => {
      // Its column is open air in the shaft only, and the shaft is entered through the gate (`level1-2.gate.test.ts`).
      for (let row = 0; row < MAP.rows; row++) {
        if (!isSolid(tileAt(MAP, 6, row))) expect(row >= 5 && row < CELLAR_ROW, `row ${row}`).toBe(true)
      }
      // Whoever runs left in the attic is stopped by its wall, over the shaft he cannot get into.
      const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
      sim.player.x = 11 * TILE
      sim.player.y = 8 * TILE - sim.player.h
      const start = { ...sim.respawn }
      for (let f = 0; f < 300; f++) stepSim(sim, { ...IDLE, left: true })
      expect(sim.player.x).toBe((ATTIC.wallCol + 1) * TILE)
      expect(sim.respawn).toEqual(start)
    })
  })

  describe('costs a careful child little', () => {
    it('costs only time when the first gate goes wrong, however it goes wrong', () => {
      const underGear = LEVEL_1_2_ROUTE.slice(0, 3)
      const tries: Record<string, (f: number) => Partial<SimInput>> = {
        'no Echo at all': (f) => ({ jump: f < 40, jumpPressed: f === 0 }),
        'an Echo left too low': (f) => ({ jump: f < 40, jumpPressed: f === 0, echoPressed: f === 5 }),
        'an Echo in the gear, and a dawdle until it is gone': (f) => ({ jump: f < 25, jumpPressed: f === 0, echoPressed: f === 25 }),
      }
      for (const [name, attempt] of Object.entries(tries)) {
        const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
        const there = createRouteDriver(underGear)
        for (let f = 0; f < 300; f++) stepSim(sim, there.input(sim))
        let held = false
        let laid = 0
        for (let f = 0; f < 300; f++) {
          stepSim(sim, { ...IDLE, ...attempt(f) })
          laid = Math.max(laid, sim.field.echoes.length)
          // Held by the Echo, not lifted by himself on his way past the gear.
          const p = sim.player
          const gear = SWITCH.granary
          const touches = p.x < (gear.col + 1) * TILE && p.x + PLAYER_W > gear.col * TILE && p.y < (gear.row + 1) * TILE && p.y + p.h > gear.row * TILE
          held ||= gateOpen(sim, 'granary') && !touches
        }
        expect(laid, `${name}: Echoes laid`).toBe(name.startsWith('an Echo') ? 1 : 0)
        expect(held, name).toBe(name.includes('in the gear'))
        expect(gateOpen(sim, 'granary'), `${name}: shut again`).toBe(false)
        // He runs at the shut gate, and is stopped, not hurt.
        for (let f = 0; f < 120; f++) stepSim(sim, { ...IDLE, left: true })
        expect(sim.player.x, name).toBe((GATE.granary.toCol + 1) * TILE)
        expect({ deaths: sim.deaths, power: sim.power }, name).toEqual({ deaths: 0, power: 'small' })

        // The gear is a few steps back, and the rest of the level is as it was.
        const again = createRouteDriver(LEVEL_1_2_ROUTE.slice(2))
        for (let f = 0; f < 3000 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, again.input(sim))
        expect({ won: sim.goalReached, deaths: sim.deaths }, name).toEqual({ won: true, deaths: 0 })
      }
    })

    it('leaves a way on behind the first two gates after their Echo is gone', () => {
      // The driver waits past each gate until the Echo is spent and the gate has shut behind him.
      const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
      sim.enemies.enemies.length = 0
      const driver = createRouteDriver(LEVEL_1_2_ROUTE)
      const waits = { granary: 0, cellar: 0 }
      for (let f = 0; f < 4000 && !sim.goalReached; f++) {
        const p = sim.player
        const past = p.grounded && feet(sim) === 19 ? 'granary' : p.grounded && col(sim) > 26 && feet(sim) === CELLAR_ROW && p.x < 28 * TILE ? 'cellar' : null
        if (past !== null && sim.field.echoes.length > 0) {
          waits[past]++
          stepSim(sim, IDLE)
          continue
        }
        if (past !== null) expect(gateOpen(sim, past)).toBe(false)
        stepSim(sim, driver.input(sim))
      }
      expect(waits.granary).toBeGreaterThan(30)
      expect(waits.cellar).toBeGreaterThan(30)
      expect(sim.goalReached).toBe(true)
    })

    it('never shuts him in under the sluice, however late he starts the race', () => {
      const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
      sim.enemies.enemies.length = 0
      const driver = createRouteDriver(LEVEL_1_2_ROUTE)
      const held = (): boolean => sim.field.echoes.length > 0 && raceOpen(sim)
      for (let f = 0; f < 4000 && !held(); f++) stepSim(sim, driver.input(sim))
      expect(held()).toBe(true)
      const outcomes = { through: 0, shutOut: 0, trapped: [] as string[] }
      // He stands there one frame longer each time, then runs for it and keeps running.
      for (let late = 0; late <= ECHO_LIFE_F + 10; late++) {
        if (late >= ECHO_LIFE_F / 3) {
          for (const sprint of [false, true]) {
            const run = structuredClone(sim)
            for (let f = 0; f < 240 && !run.goalReached; f++) stepSim(run, { ...IDLE, left: true, sprint })
            if (run.goalReached) outcomes.through++
            else if (run.player.x >= (GATE.race.toCol + 1) * TILE) outcomes.shutOut++
            else outcomes.trapped.push(`${sprint ? 'sprint' : 'walk'} after ${late}`)
          }
        }
        stepSim(sim, IDLE)
      }
      expect(outcomes.trapped).toEqual([])
      expect(outcomes.through).toBeGreaterThan(20)
      expect(outcomes.shutOut).toBeGreaterThan(20)
    })

    /** Walk into the walkers from a respawn point without a jump until a life is gone. */
    function die(from: 'spawn' | 'cellar'): { frames: number; farthest: number; back: { col: number; floor: number }; hits: number } {
      const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
      const dir = from === 'spawn' ? -1 : 1
      if (from === 'cellar') {
        for (const cp of sim.checkpoints.slice(0, 2)) {
          sim.player.x = cp.x
          sim.player.y = cp.y + TILE - sim.player.h
          stepSim(sim, IDLE)
        }
      }
      const start = sim.player.x
      let farthest = 0
      let frames = 0
      let hits = 1
      let power = sim.power
      for (; frames < 1200 && sim.deaths === 0; frames++) {
        farthest = Math.max(farthest, Math.abs(sim.player.x - start) / TILE)
        // Over the kerb, and then on and on into them.
        const kerb = from === 'spawn' && sim.player.grounded && col(sim) > 32 && col(sim) < 32.6
        stepSim(sim, { ...IDLE, left: dir < 0, right: dir > 0, jump: kerb, jumpPressed: kerb })
        if (power === 'super' && sim.power === 'small' && sim.deaths === 0) hits++
        power = sim.power
      }
      expect(sim.deaths, from).toBe(1)
      return { frames, farthest, back: { col: sim.player.x / TILE, floor: Math.ceil(feet(sim)) }, hits }
    }

    it('has two spots that can cost a life, each a short walk from the point he comes back to', () => {
      // No pit, no piston, no sail: the only deadly tiles are the walkers of the street and of the pen.
      const deadly = [...'gtbwrpm'].flatMap((ch) =>
        LEVEL_ROWS.flatMap((row, r) => [...row].flatMap((c, i) => (c === ch ? [`${ch}@${i},${r}`] : []))),
      )
      expect(deadly).toEqual(['g@28,12', 'g@31,27', 'g@32,27', 't@41,27'])

      const street = die('spawn')
      expect(street.back).toEqual({ col: 36, floor: STREET_ROW })
      expect(street.farthest).toBeLessThan(10)
      expect(street.frames).toBeLessThan(5 * 60)

      const pen = die('cellar')
      expect(pen.back).toEqual({ col: 29, floor: 27 })
      expect(pen.hits, 'the flag makes him Super, so the first hit costs no life').toBe(2)
      expect(pen.farthest).toBeLessThanOrEqual(PEN.toCol + 1 - 29)
    })
  })

  it('leaves him alone at every point he comes back to, however long he stands there', () => {
    for (const n of [0, 1, 2, 3]) {
      const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
      for (const cp of sim.checkpoints.slice(0, n)) {
        sim.player.x = cp.x
        sim.player.y = cp.y + TILE - sim.player.h
        stepSim(sim, IDLE)
      }
      const { power } = sim
      for (let f = 0; f < 3600; f++) stepSim(sim, IDLE)
      expect({ deaths: sim.deaths, power: sim.power }, `after flag ${n}`).toEqual({ deaths: 0, power })
    }
  })

  it('is one turn round the sluice: no floor is walked again once he has left it', () => {
    const last = new Map<string, number>()
    let f = 0
    let walked = 0
    play(level12RouteInputs(), (s) => {
      f++
      if (!s.player.grounded || s.player.onPlatform) return
      const cell = `${Math.floor(col(s))},${feet(s)}`
      const before = last.get(cell)
      if (before === undefined) walked++
      // Steps back under a gear, to line up, are not a way walked twice.
      else expect(f - before, `${cell} again after ${f - before} frames`).toBeLessThan(5 * 60)
      last.set(cell, f)
    })
    expect(walked).toBeGreaterThan(60)
  })

  it('ties every gate to its own switch', () => {
    for (const name of ['granary', 'cellar', 'race'] as const) {
      const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
      sim.player.x = SWITCH[name].col * TILE + 2
      sim.player.y = SWITCH[name].row * TILE
      stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
      const open = sim.switches.doors.filter((d) => d.open).map((d) => d.x / TILE)
      const { fromCol, toCol } = GATE[name]
      expect(open, name).toEqual(Array.from({ length: toCol - fromCol + 1 }, (_, i) => fromCol + i))
    }
    // The three doors of the sluice are drawn as one leaf, and the other two gates as one each.
    const gates = sluiceGates(createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules).switches.doors)
    expect(gates.map((g) => g.doors.length).sort()).toEqual([1, 1, 3])
  })

  it('lifts the first gate for a moment when he jumps at its gear, and drops it again: from the floor, at a run and off the low step', () => {
    const { stepCol, stepRow } = STAIR
    const jumps = [
      ...[200, 206, 212].map((x) => ['straight up from the floor', x, GRANARY_ROW, 0] as const),
      ...[172, 180, 190].map((x) => ['running right from the floor', x, GRANARY_ROW, 1] as const),
      ...[213, 216, 220].map((x) => ['straight up from the step’s left edge', x, stepRow, 0] as const),
      ...[213, 218, 224].map((x) => ['to the left from the step', x, stepRow, -1] as const),
    ]
    expect(jumps.every(([, x, row]) => row === GRANARY_ROW || x + PLAYER_W > stepCol * TILE)).toBe(true)
    for (const h of [SMALL_H, SUPER_H]) for (const [how, x, row, dir] of jumps) {
      const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
      sim.power = h === SUPER_H ? 'super' : 'small'
      Object.assign(sim.player, { h, x, y: row * TILE - h, grounded: true })
      let lifted = 0
      for (let f = 0; f < 120; f++) {
        stepSim(sim, { ...IDLE, left: dir < 0 && f < 40, right: dir > 0 && f < 40, jump: f < 26, jumpPressed: f === 0 })
        if (gateOpen(sim, 'granary')) lifted++
      }
      expect(lifted, `${how}, x ${x}, ${h} tall`).toBeGreaterThanOrEqual(10)
      expect(gateOpen(sim, 'granary'), `${how}, x ${x}: shut again`).toBe(false)
    }
  })

  it('shows every gate as what it is: shut when shut, up while held, creeping in the Echo’s last second', () => {
    const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
    const gate = sluiceGates(sim.switches.doors).find((g) => g.doors.length === 3) as SluiceGate
    const toe = 0
    const hangsNow = (): number =>
      gateHangs({ switches: sim.switches, player: sim.player, echoes: sim.field.echoes, enemies: sim.enemies.enemies, echoRooms: sim.rules.echoRooms }, gate, toe)
    expect(hangsNow()).toBe(gate.h)
    const { col: c, row } = SWITCH.race
    let before = 0
    for (let life = ECHO_LIFE_F; life > 0; life--) {
      sim.field.echoes = [{ x: c * TILE - 8, y: row * TILE + 4, w: 32, h: 4, life }]
      for (const d of gate.doors) d.open = true
      const hangs = hangsNow()
      if (life > 60) expect(hangs).toBe(toe)
      expect(hangs).toBeGreaterThanOrEqual(before)
      before = hangs
    }
    expect(before).toBeGreaterThan(10)
    expect(gate.h - GATE_CREEP_PX, 'Super Pip still fits under it').toBeGreaterThan(SUPER_H)
  })

  it('gives him room to try the shell: the Goombas are at the far end when the turtle is at the near one', () => {
    const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
    let near = 0
    for (let f = 0; f < 3600; f++) {
      stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
      const turtle = sim.enemies.enemies.find((e) => e.kind === 'steam-turtle')
      if (turtle === undefined || turtle.x > (PEN.fromCol + 1) * TILE) continue
      near++
      for (const e of sim.enemies.enemies) if (e.kind === 'gear-goomba' && e.y > RACE_ROW * TILE) expect(e.x - turtle.x).toBeGreaterThan(6 * TILE)
    }
    expect(near).toBeGreaterThan(0)
  })

  it('keeps the water over his head: no flume or fall comes down to a floor he walks on', () => {
    for (const d of LEVEL_META.artKit.water ?? []) {
      const bottom = d.kind === 'flume' ? d.row + 0.75 : d.toRow
      for (let c = Math.floor(d.col); c < d.col + d.tiles; c++) {
        // Behind a wall it is out of sight.
        if (tileAt(MAP, c, Math.floor(bottom)) === '#') continue
        let floor = Math.ceil(bottom)
        while (floor < MAP.rows && tileAt(MAP, c, floor) !== '#') floor++
        expect(floor - bottom, `${d.kind} at col ${c}`).toBeGreaterThan(1.5)
      }
    }
  })

  describe('leaving the Echo and running', () => {
    const WAY = {
      granary: { floor: GRANARY_ROW, dir: -1 },
      cellar: { floor: CELLAR_ROW - 4, dir: 1 },
      race: { floor: LOFT_ROW, dir: -1 },
    } as const

    /**
     * Jump under a switch, leave an Echo `echo` frames in, stand `wait` frames, then go at no more than
     * `speed`. The frames from the Echo until he is clear of the gate, or null when it shut him out.
     */
    function cross(name: keyof typeof WAY, o: { echo?: number; wait?: number; speed?: number; off?: number; h?: number }): number | null {
      const { echo = 26, wait = 0, speed = 9, off = 0, h = SMALL_H } = o
      const { floor, dir } = WAY[name]
      const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
      sim.enemies.enemies.length = 0
      sim.power = h === SUPER_H ? 'super' : 'small'
      const p = sim.player
      p.h = h
      p.x = (SWITCH[name].col + 0.5) * TILE - 6 + off
      p.y = floor * TILE - h
      p.grounded = true
      for (let f = 0; f < echo + 400; f++) {
        const go = f > echo + wait && p.vx * dir < speed
        stepSim(sim, { left: go && dir < 0, right: go && dir > 0, jump: f <= echo, jumpPressed: f === 0, sprint: false, echoPressed: f === echo })
        const clear = dir < 0 ? p.x + 12 <= GATE[name].fromCol * TILE : p.x >= (GATE[name].toCol + 1) * TILE
        if (clear) return f - echo
      }
      return null
    }

    it('takes any Echo from the top third of the jump, a tile to either side of the switch', () => {
      for (const name of ['granary', 'cellar', 'race'] as const) {
        for (const h of [SMALL_H, SUPER_H]) {
          for (let echo = 15; echo <= 34; echo++) expect(cross(name, { echo, h }), `${name}, Echo after ${echo}`).not.toBeNull()
          // The granary's gear hangs beside a ledge, which lines him up on that side.
          for (const off of [-16, name === 'granary' ? 2 : 16]) expect(cross(name, { off, h }), `${name}, ${off} px off`).not.toBeNull()
        }
      }
    })

    it('leaves clear time to spare in the race', () => {
      // Straight off, he is through with 1.8 s of the Echo's 4 left.
      expect(ECHO_LIFE_F - (cross('race', {}) ?? Infinity)).toBeGreaterThanOrEqual(105)
      // A stroll at half speed after most of a second's thought still makes it, small or grown.
      for (const h of [SMALL_H, SUPER_H]) expect(cross('race', { speed: 1.25, wait: 45, h })).not.toBeNull()
      // And it is a race: a player who waits out the Echo is shut out.
      expect(cross('race', { wait: 150 })).toBeNull()
    })

    it('is easier at the first two gates than at the last', () => {
      const [first, second, last] = [cross('granary', {}), cross('cellar', {}), cross('race', {})].map((f) => f ?? Infinity)
      expect(first).toBeLessThan(second)
      expect(second).toBeLessThan(last)
    })
  })

  it('has no way to the flag but through the sluice', () => {
    // Everything open air connects to, with the gates shut: the flag's chamber is not in it.
    const shut = (c: number, r: number): boolean =>
      Object.values(GATE).some((g) => c >= g.fromCol && c <= g.toCol && r >= g.fromRow && r <= g.toRow)
    const flood = (from: readonly [number, number], blocked: (c: number, r: number) => boolean): Set<string> => {
      const seen = new Set<string>()
      const queue = [from]
      for (let cell = queue.pop(); cell !== undefined; cell = queue.pop()) {
        const [c, r] = cell
        const key = `${c},${r}`
        if (c < 0 || r < 0 || c >= COLS || r >= MAP.rows || seen.has(key) || isSolid(tileAt(MAP, c, r)) || blocked(c, r)) continue
        seen.add(key)
        queue.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1])
      }
      return seen
    }
    const flagRow = LEVEL_ROWS.findIndex((row) => row.includes('F'))
    const chamber = flood([LEVEL_ROWS[flagRow].indexOf('F'), flagRow], shut)
    expect(chamber.size).toBe((GATE.race.fromCol - 24) * 3)
    // And with the gates open it does connect, so the flood is not simply blind.
    expect(flood([LEVEL_ROWS[flagRow].indexOf('F'), flagRow], () => false).has(`${SWITCH.race.col},${SWITCH.race.row}`)).toBe(true)
  })

  it('keeps him off the roofs beside the street, even at a sprint and with an Echo', () => {
    let highest = Infinity
    for (const dir of [-1, 1]) {
      for (const from of dir < 0 ? [24.2, 26.5, 31.5] : [26.5, 31.5, 38]) {
        const floor = tileAt(MAP, Math.floor(from), STREET_ROW - 1) === '#' ? STREET_ROW - 1 : STREET_ROW
        for (const echo of [17, 20, 23, 26, 29, 32]) {
          const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
          sim.enemies.enemies.length = 0
          const p = sim.player
          p.x = from * TILE - 6
          p.y = floor * TILE - p.h
          p.vx = dir * 3
          p.meter = 112
          let again = -1
          for (let f = 0; f < 200; f++) {
            if (f > echo && again < 0 && p.grounded) again = f
            const press = f === 0 || f === again
            stepSim(sim, { left: dir < 0, right: dir > 0, jump: true, jumpPressed: press, sprint: true, echoPressed: f === echo })
            highest = Math.min(highest, feet(sim))
          }
        }
      }
    }
    expect(highest).toBeLessThan(STREET_ROW - 8)
    expect(highest).toBeGreaterThan(0)
  })

  it('lets nobody get stuck: the walkers stay penned, and no drop is without a way on', () => {
    // A minute with nobody in the way: the pen's three are still in it, the street's one in its bed.
    const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
    for (let f = 0; f < 3600; f++) stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
    const cols = sim.enemies.enemies.map((e) => ({ kind: e.kind, from: e.x / TILE, to: (e.x + e.w) / TILE, low: e.y > RACE_ROW * TILE }))
    expect(cols).toHaveLength(4)
    for (const e of cols) {
      expect(e.from).toBeGreaterThanOrEqual(e.low ? PEN.fromCol : 27)
      expect(e.to).toBeLessThanOrEqual(e.low ? PEN.toCol + 1 : 31)
    }
    // No pit anywhere: every column has a floor.
    for (let c = 0; c < COLS; c++) expect(isSolid(tileAt(MAP, c, CELLAR_ROW)), `col ${c}`).toBe(true)
  })

  it('shows the flag, the shut sluice and its switch from the first footstep', () => {
    const start = LEVEL_ROWS.findIndex((row) => row.includes('S'))
    const top = (start + 1) * TILE - CAMERA_REST_LINE_Y
    const viewW = 398
    const left = (LEVEL_ROWS[start].indexOf('S') + 0.5) * TILE - viewW / 2
    for (const [c, r] of [[27, 16], [GATE.race.fromCol, GATE.race.toRow], [SWITCH.race.col, SWITCH.race.row]] as const) {
      expect(c * TILE, `col ${c}`).toBeGreaterThan(left)
      expect((c + 1) * TILE).toBeLessThan(left + viewW)
      expect(r * TILE).toBeGreaterThan(top)
      expect((r + 1) * TILE).toBeLessThan(top + VIEW_H)
    }
  })

  it('times no section as zero when he steps back over the street kerb before going in', () => {
    const [first, second, ...rest] = LEVEL_1_2_ROUTE
    const back = [
      { dir: 'left', x: 330, stop: true, end: 'stop' },
      { dir: 'right', x: 385, jump: true, end: 'grounded' },
      { dir: 'right', x: 530, stop: true, end: 'stop' },
    ] as const
    for (const route of [LEVEL_1_2_ROUTE, [first, second, ...back, first, second, ...rest]]) {
      const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
      const driver = createRouteDriver(route)
      const bounds = LEVEL_META.sectionBounds
      const splits: (number | null)[] = bounds.map(() => null)
      let hops = 0
      for (let f = 0; f < 4000 && !sim.goalReached; f++) {
        const x = sim.player.x
        stepSim(sim, driver.input(sim))
        if (splits[0] === null && x < bounds[1] && sim.player.x >= bounds[1]) hops += 1
        recordSplits(splits, bounds, x, sim.player.x, sim.frames)
      }
      expect(sim.goalReached).toBe(true)
      expect(hops, 'the step back crosses the second bound early').toBe(route === LEVEL_1_2_ROUTE ? 0 : 1)
      const times = [0, ...splits.map((split) => split!), sim.frames]
      for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1], `section ${i}`).toBeGreaterThan(60)
    }
  })

  it('is drawn with the meadow kit, its decoration never inside a solid and always standing on one', () => {
    const kit = LEVEL_META.artKit
    expect(kit.name).toBe('windmill-meadows')
    const grid = meadowGrid(MAP, kit)
    for (let y = 0; y < grid.h; y++) {
      for (let x = 0; x < grid.w; x++) {
        if (!isSolid(tileAt(MAP, Math.floor(x / TILE), Math.floor(y / TILE)))) continue
        if (isDecorIndex(grid.data[y * grid.w + x])) throw new Error(`decoration inside a solid at ${x},${y}`)
      }
    }
    for (const d of kit.decor ?? []) {
      // A room is a house's back wall, not a thing that stands: where it hangs over the pit it needs no floor.
      if (d.kind === 'arch' || d.kind === 'room') continue
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow)), `${d.kind} at ${d.col} has no floor`).toBe(true)
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow - 1)), `${d.kind} at ${d.col} is buried`).toBe(false)
    }
    // Every chain starts at a switch and ends at a gate.
    for (const chain of kit.chains ?? []) {
      const [c, r] = chain.points[0]
      expect(tileAt(MAP, Math.floor(c), r)).toBe('s')
      expect(tileAt(MAP, chain.door.col, chain.door.row)).toBe('D')
    }
  })
})
