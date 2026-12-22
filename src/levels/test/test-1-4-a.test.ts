import { describe, expect, it } from 'vitest'
import { PISTON_EXTEND_PX, pistonCycleT } from '../../game/props.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { METER_MAX, PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { CHECKPOINT, CHECKPOINT_AT_HEIGHT, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { isDecorIndex, meadowGrid } from '../../render/art/meadow.ts'
import { Camera, VIEW_H, logicalViewWidth } from '../../render/camera.ts'
import { proveDoorSealed } from '../../toolkit/door-seal.ts'
import { decodeInputs } from '../replay-format.ts'
import { resolveLevel } from '../resolve.ts'
import { searchWithoutEcho } from './bot-search.ts'
import { BALCONY, BELL, BLOCK, FLAG, GATE, GEAR_ROW, GROUND_ROW, LEVEL_META, LEVEL_ROWS, LIFTS, LOFT, MILL, PEN, PRESS, PRESS_ROW, STEP, SWITCH, TERRACE, TOWER } from './test-1-4-a.level.ts'
import { col, echoOnGear, feet, firstLift, gateRide, go, hopTo, jump, onward, pastPress, pistonAt, reach, rising, until, wait, type Plan } from './test-1-4-a.moves.ts'
import { LATE, MISSED_LIFT, PRESSED, RUN } from './test-1-4-a.runs.ts'

const MAP = parseLevel(LEVEL_ROWS)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
/** Two seconds, the longest an Echo may be needed on the way everybody takes. */
const TWO_SECONDS = 120

function play(code: string, each: (sim: SimState) => void = () => {}): SimState {
  const sim = createSim(MAP)
  for (const input of decodeInputs(code)) {
    stepSim(sim, input)
    each(sim)
  }
  return sim
}

/** Pip standing with his middle at `at`, feet on `row`, `phase` frames into the machines' two seconds. */
function standing(at: number, row: number, h: number = SMALL_H, phase = 0): SimState {
  const sim = createSim(MAP)
  sim.power = h === SUPER_H ? 'super' : 'small'
  sim.player.h = h
  sim.player.x = at * TILE - PLAYER_W / 2
  sim.player.y = row * TILE - h
  sim.player.grounded = true
  sim.frames = phase
  return sim
}

/** Step a plan until it ends, the bell rings or `max` frames are over. */
function follow(sim: SimState, plan: Plan, max = 600, each: () => void = () => {}): SimState {
  for (let f = 0; f < max && !sim.goalReached; f++) {
    const next = plan.next()
    if (next.done === true) break
    stepSim(sim, next.value)
    each()
  }
  return sim
}

const range = (from: number, to: number, step: number): number[] => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)

/** Pip at the `n`th flag, with it and those before it claimed; at the start for 0. */
function atFlag(n: number): SimState {
  const sim = createSim(MAP)
  for (const cp of sim.checkpoints.slice(0, n)) {
    sim.player.x = cp.x
    sim.player.y = cp.y + TILE - sim.player.h
    stepSim(sim, IDLE)
  }
  return sim
}

/** What a 16:9 window shows once the camera has followed `sim` for a while: columns and rows. */
function inView(camera: Camera): { left: number; right: number; top: number; bottom: number } {
  return { left: camera.x / TILE, right: (camera.x + camera.width) / TILE, top: camera.y / TILE, bottom: (camera.y + VIEW_H) / TILE }
}
function newCamera(): Camera {
  const camera = new Camera()
  camera.setViewWidth(logicalViewWidth(960, 540))
  return camera
}
function look(camera: Camera, sim: SimState): void {
  const p = sim.player
  camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded)
}

const unhurt = (sim: SimState, h: number): boolean => sim.deaths === 0 && sim.invuln === 0 && sim.player.h === h
const gateOpen = (sim: SimState): boolean => sim.switches.doors.some((d) => d.open)
const flagAt = (flag: { readonly col: number; readonly row: number }): { x: number; y: number } => ({ x: flag.col * TILE, y: flag.row * TILE })
const SIZES = [['small', SMALL_H], ['Super', SUPER_H]] as const

describe('1-4 A, The Red Mill', () => {
  it('loads from its debug id, and leaves the real 1-4 alone', () => {
    expect(resolveLevel('test-1-4-a')).toEqual({ kind: 'test', id: 'test-1-4-a', rows: LEVEL_ROWS })
    expect(resolveLevel('1-4')).not.toMatchObject({ rows: LEVEL_ROWS })
  })

  it('is cleared from the start without a death, a hit or a sprint', () => {
    expect(decodeInputs(RUN).some((input) => input.sprint)).toBe(false)
    let hits = 0
    const sim = play(RUN, (s) => {
      if (s.invuln > 0) hits++
    })
    expect({ won: sim.goalReached, deaths: sim.deaths, hits }).toEqual({ won: true, deaths: 0, hits: 0 })
    expect(sim.frames / 60).toBeLessThan(45)
  })

  it('needs the Echo: the same run without it never gets past the press storey', () => {
    const sim = createSim(MAP)
    for (const input of decodeInputs(RUN)) stepSim(sim, { ...input, echoPressed: false })
    expect(sim.goalReached).toBe(false)
    expect(feet(sim)).toBeGreaterThan(STEP.row)
  })

  it('forgives a failed first piston: he comes down with it, tries again and finishes with every life', () => {
    let lifted = false
    let backs = 0
    const sim = play(MISSED_LIFT, (s) => {
      if (Math.abs(col(s) - LIFTS.first.col - 1) > 2 || feet(s) < BLOCK.row) return
      if (s.player.grounded && feet(s) < GROUND_ROW - 0.5) lifted = true
      if (lifted && s.player.grounded && feet(s) >= GROUND_ROW) {
        backs++
        lifted = false
      }
    })
    expect(backs).toBeGreaterThanOrEqual(1)
    expect({ won: sim.goalReached, deaths: sim.deaths, power: sim.power }).toEqual({ won: true, deaths: 0, power: 'super' })
    expect(sim.frames - play(RUN).frames, 'it costs him seconds, no more').toBeLessThan(6 * 60)
  })

  it('forgives a missed gate: it shuts before he is up, he stands on the lift again, and the next ride works', () => {
    let opened = 0
    let was = false
    let shutOut = false
    const sim = play(LATE, (s) => {
      const open = gateOpen(s)
      if (open && !was) opened++
      was = open
      if (!open && opened > 0 && col(s) > LIFTS.last.col && col(s) < GATE.fromCol && feet(s) <= GEAR_ROW) shutOut = true
    })
    expect(shutOut).toBe(true)
    expect({ won: sim.goalReached, deaths: sim.deaths }).toEqual({ won: true, deaths: 0 })
    expect(opened).toBeGreaterThanOrEqual(2)
  })

  it('costs him his size at the first mistake under a press and a life at the second, and puts him back three steps before it', () => {
    let back: number | null = null
    let hits = 0
    let was = 0
    const sim = play(PRESSED, (s) => {
      if (s.invuln > was) hits++
      was = s.invuln
      if (s.deaths === 1) back ??= s.player.x / TILE
    })
    expect({ won: sim.goalReached, deaths: sim.deaths, hits }).toEqual({ won: true, deaths: 1, hits: 1 })
    expect(back).toBe(FLAG.press.col)
    expect(FLAG.press.col - (PRESS.cols[0] + 1)).toBeLessThanOrEqual(3)
  })

  describe('a lift', () => {
    it('never gets its underside over its planks, so nobody can be under it', () => {
      const sim = createSim(MAP)
      for (const { col: at, row } of Object.values(LIFTS)) {
        const rod = pistonAt(sim, at)
        expect(rod.y + rod.h - PISTON_EXTEND_PX).toBe(row * TILE)
        expect(rod.clearance, 'nothing over it to press him against').toBe(PISTON_EXTEND_PX)
        expect(tileAt(MAP, at, row)).toBe('=')
        expect(tileAt(MAP, at + 1, row)).toBe('=')
      }
    })

    // One test for each lift and size: together they would come too near the time limit on a slow machine.
    for (const [which, { col: at, row }] of Object.entries(LIFTS)) {
      for (const [name, h] of SIZES) {
        it(`hurts nobody, wherever and whenever he walks onto it, jumps on it or stands about (the ${which} one, ${name})`, () => {
          for (const x of range(at - 0.75, at + 1.5, 0.25)) {
            for (const phase of range(0, 110, 10)) {
              for (const hop of [0, 1, 17, 41]) {
                const sim = standing(x, row, h, phase)
                for (let f = 0; f < 130; f++) stepSim(sim, { ...IDLE, right: f < 20, jump: hop > 0 && f % hop < 12, jumpPressed: hop > 0 && f % hop === 0 })
                expect(unhurt(sim, h), `from ${x}, phase ${phase}, hop ${hop}`).toBe(true)
              }
            }
          }
        })
      }
    }
  })

  describe('the first lift', () => {
    it('is met by walking on: its planks lie in the way, and it lifts him by itself', () => {
      for (const phase of range(0, 110, 10)) {
        const sim = standing(48, GROUND_ROW, SMALL_H, phase)
        let highest = GROUND_ROW
        for (let f = 0; f < 240; f++) {
          stepSim(sim, { ...IDLE, right: true })
          highest = Math.min(highest, feet(sim))
        }
        expect(highest, `phase ${phase}`).toBe(GROUND_ROW - 2)
      }
    })

    it('is what gets him up: a jump from the floor falls short, a jump off its head does not', () => {
      expect(GROUND_ROW - BLOCK.row).toBe(5)
      for (const x of range(49, 51.5, 0.25)) {
        const sim = standing(x, GROUND_ROW)
        follow(sim, jump(sim, { to: BLOCK.fromCol + 1 }))
        expect(feet(sim), `from ${x}`).toBeGreaterThan(BLOCK.row)
      }
      let ways = 0
      for (const [, h] of SIZES) {
        for (const out of range(34, 46, 2)) {
          for (const x of [52.5, 53, 53.5]) {
            const sim = standing(x, GROUND_ROW, h)
            follow(sim, until(() => rising(sim, LIFTS.first.col) && reach(sim, LIFTS.first.col) >= out))
            follow(sim, jump(sim, { to: BLOCK.fromCol + 1 }))
            expect(feet(sim), `off the head at ${out} px, from ${x}, height ${h}`).toBe(BLOCK.row)
            ways++
          }
        }
      }
      expect(ways).toBe(42)
    })
  })

  describe('the presses', () => {
    const [first, second] = PRESS.cols
    const PASSES = [
      ['the first', first, first + 2.5, first - 1.5],
      ['the second', second, second + 3.5, second - 1.5],
    ] as const

    it.each(PASSES)('lets him under %s from the start of its rise until its top, and a big Pip until just before it', (_, at, from, to) => {
      for (const [h, last] of [[SMALL_H, 60], [SUPER_H, 44]] as const) {
        for (const t of range(0, last, 1)) {
          const sim = standing(from, PRESS_ROW, h)
          follow(sim, until(() => pistonCycleT(pistonAt(sim, at), sim.frames) === t))
          follow(sim, go(sim, to))
          expect({ deaths: sim.deaths, invuln: sim.invuln, there: Math.abs(col(sim) - to) < 0.2 }, `height ${h}, off at ${t}`).toEqual({ deaths: 0, invuln: 0, there: true })
        }
      }
    })

    it('is a danger that must be watched: whoever stands under it when it comes down is hit', () => {
      for (const at of PRESS.cols) {
        for (const x of range(at + 0.25, at + 1.75, 0.25)) {
          const sim = standing(x, PRESS_ROW)
          follow(sim, wait(300))
          expect(sim.deaths, `under ${at}, at ${x}`).toBe(1)
        }
      }
    })

    it('warns him: it takes over half a second from the top until it touches a small Pip, and two thirds of its way it is over his head', () => {
      for (const at of PRESS.cols) {
        const sim = standing(at + 1, PRESS_ROW)
        follow(sim, until(() => rising(sim, at) && reach(sim, at) > 40))
        let top = 0
        for (let f = 0; f < 200 && sim.deaths === 0; f++) {
          stepSim(sim, IDLE)
          if (reach(sim, at) === PISTON_EXTEND_PX) top = sim.frames
        }
        expect(sim.deaths).toBe(1)
        expect(sim.frames - top).toBeGreaterThan(36)
      }
    })

    it('leaves him alone beside them for as long as he likes: at the flag, between the two, and behind them', () => {
      for (const [, h] of SIZES) {
        for (const x of [FLAG.press.col + 0.4, first + 2.4, first - 0.4, second + 3.5, second + 2.4, second - 0.4]) {
          const sim = standing(x, PRESS_ROW, h)
          for (let f = 0; f < 1200; f++) stepSim(sim, { ...IDLE, jump: f % 40 < 20, jumpPressed: f % 40 === 0 })
          expect({ deaths: sim.deaths, invuln: sim.invuln }, `at ${x}, height ${h}`).toEqual({ deaths: 0, invuln: 0 })
        }
      }
    })

    it('runs the two half a turn apart, so the second one is a second look and not the same dash', () => {
      const sim = createSim(MAP)
      expect(Math.abs(pistonAt(sim, first).phase - pistonAt(sim, second).phase)).toBe(60)
      expect(first - (second + 2), 'room to stand between them').toBeGreaterThanOrEqual(3)
    })
  })

  it('shows both presses, their plates and the room between them from the flag, for as long as he likes', () => {
    const sim = atFlag(3)
    const camera = newCamera()
    for (let f = 0; f < 240; f++) {
      stepSim(sim, IDLE)
      look(camera, sim)
    }
    const view = inView(camera)
    expect(view.left).toBeLessThan(PRESS.cols[1] - 1)
    expect(view.right).toBeGreaterThan(FLAG.press.col + 1)
    expect(view.top).toBeLessThan(PRESS.frame.toRow + 1)
    expect(view.bottom).toBeGreaterThan(PRESS_ROW + 1)
    expect(sim.deaths).toBe(0)
  })

  it('draws every press as a stamp and no lift as one', () => {
    const stamps = LEVEL_META.artKit.stamps ?? []
    expect(stamps.map((s) => s.col)).toEqual([...PRESS.cols])
    for (const s of stamps) {
      expect('pPqQ').toContain(tileAt(MAP, s.col, s.row))
      expect(isSolid(tileAt(MAP, s.col, s.frameRow - 1)) && !isSolid(tileAt(MAP, s.col, s.frameRow)), 'its ram comes out of the frame').toBe(true)
    }
  })

  describe('the second lift', () => {
    const at = LIFTS.second.col
    /** Ride until the head is `out` px out, jump, leave an Echo after `echo`, spring from it to the step. */
    function climb(x: number, out: number, echo: number | undefined, h: number): { up: boolean; took: number } {
      const sim = standing(x, PRESS_ROW, h)
      follow(sim, until(() => rising(sim, at) && reach(sim, at) >= out))
      follow(sim, jump(sim, { echo, to: echo === undefined ? STEP.fromCol + 0.8 : undefined }))
      const from = sim.frames
      if (sim.field.echoes.length > 0) follow(sim, jump(sim, { to: STEP.fromCol + 0.8 }))
      return { up: feet(sim) <= STEP.row && sim.player.grounded, took: sim.frames - from }
    }

    it('takes him up with an Echo from anywhere near the top of the jump, within two seconds', () => {
      let ways = 0
      for (const [, h] of SIZES) {
        for (const x of [at + 0.5, at + 1, at + 1.5]) {
          for (const out of range(36, 46, 2)) {
            for (const echo of range(18, 32, 2)) {
              const { up, took } = climb(x, out, echo, h)
              expect(up, `from ${x}, head ${out} px out, Echo after ${echo}, height ${h}`).toBe(true)
              // The Echo came down to the landing on it at the latest ten frames before `from`.
              expect(took + 10).toBeLessThan(TWO_SECONDS)
              ways++
            }
          }
        }
      }
      expect(ways).toBe(288)
    })

    it('does not work without the Echo, sprint and all, whatever the timing', () => {
      let highest = Infinity
      for (const [, h] of SIZES) {
        for (const phase of range(0, 116, 4)) {
          for (const x of range(37, 41, 1)) {
            for (const right of [false, true]) {
              const sim = standing(x, PRESS_ROW, h, phase)
              sim.player.meter = METER_MAX
              for (let f = 0; f < 240; f++) {
                const t = f % 120
                stepSim(sim, { ...IDLE, right: right && t > 5, sprint: true, jump: t < 50, jumpPressed: t === 0 })
                highest = Math.min(highest, feet(sim))
              }
            }
          }
        }
      }
      expect(highest).toBeGreaterThan(STEP.row)
    })
  })

  describe('the gate ride', () => {
    interface Ride {
      readonly h?: number
      /** Frames he stands on his Echo or beside it first. */
      readonly dawdle?: number
      /** Where he stands on the lift. */
      readonly x?: number
      readonly echo?: number
      /** Takes the Echo away again as soon as it is out. */
      readonly gone?: boolean
    }
    /** Frames from the Echo until he stands in the gateway, or null when it shut him out. */
    function ride(phase: number, o: Ride = {}): number | null {
      const sim = standing(SWITCH.col + 0.5, GEAR_ROW, o.h, phase)
      follow(sim, echoOnGear(sim, undefined, o.echo))
      const from = sim.frames
      if (o.gone === true) sim.field.echoes.length = 0
      follow(sim, wait(o.dawdle ?? 0))
      follow(sim, gateRide(sim, o.x))
      expect(sim.deaths).toBe(0)
      if (feet(sim) > TERRACE.row) return null
      const took = sim.frames - from
      follow(sim, go(sim, TERRACE.fromCol + 1))
      expect(feet(sim), 'and he walks out onto the terrace').toBe(TERRACE.row)
      return took
    }
    const PHASES = range(0, 118, 2)

    for (const [name, h] of SIZES) {
      it(`works at every moment of the lift's two seconds, from anywhere on its head (${name})`, () => {
        for (const x of [undefined, 55.5, 56, 56.5]) {
          for (const phase of PHASES) expect(ride(phase, { h, x }), `phase ${phase}, at ${x}`).not.toBeNull()
        }
      })
    }

    it('still works after half a second on the Echo, and with an Echo left early or late in the jump', () => {
      for (const phase of PHASES) {
        expect(ride(phase, { dawdle: 30 }), `phase ${phase}, half a second late`).not.toBeNull()
        for (const echo of [18, 32]) expect(ride(phase, { echo }), `phase ${phase}, Echo after ${echo}`).not.toBeNull()
      }
    })

    it('shows gear, lift and gate in one picture when the Echo takes the gear', () => {
      const camera = newCamera()
      let seen = 0
      play(RUN, (s) => {
        look(camera, s)
        if (!gateOpen(s) || (s.field.echoes.at(-1)?.life ?? 0) < 210) return
        seen++
        const view = inView(camera)
        expect(view.left).toBeLessThan(SWITCH.col)
        expect(view.right).toBeGreaterThan(GATE.toCol + 1)
        expect(view.top).toBeLessThanOrEqual(GATE.fromRow)
        expect(view.bottom, 'the planks he boards from').toBeGreaterThan(GEAR_ROW)
      })
      expect(seen).toBeGreaterThan(20)
    })

    it('never works without the Echo', () => {
      for (const [, h] of SIZES) for (const phase of PHASES) expect(ride(phase, { h, gone: true }), `phase ${phase}`).toBeNull()
      // And not for anybody, however he moves: the gear and the gate are too far apart to touch at once.
      expect(proveDoorSealed(MAP, { kind: 'goal' })?.reason).toContain('no Echo-free input reaches it')
      expect(GATE.fromCol * TILE - (SWITCH.col + 1) * TILE).toBeGreaterThan(PLAYER_W + 3)
    })

    it('fits in two seconds for a player who watches the lift before he leaves the Echo', () => {
      const times = PHASES.map((phase) => ride(phase)!)
      const good = times.filter((t) => t <= TWO_SECONDS).length
      // One time in four he need not even look.
      expect(good / times.length).toBeGreaterThan(0.2)
      expect(Math.min(...times)).toBeLessThanOrEqual(100)
      // The worst moment to leave it still makes it before the Echo's four seconds are over.
      expect(Math.max(...times)).toBeLessThan(230)
    })

    it('is not to be had without the lift: hardly ever does a spring from the Echo on the gear reach the gate', () => {
      let tries = 0
      let through = 0
      for (const [, h] of SIZES) {
        for (const x of [-0.7, 0, 0.5]) {
          for (const echo of range(14, 34, 4)) {
            for (const late of range(2, 34, 1)) {
              tries++
              const sim = standing(SWITCH.col + 0.5 + x, GEAR_ROW, h)
              // The lift stands still: what gets him up is the Echo or nothing.
              sim.props.props = []
              for (let f = 0; f < echo + 110; f++) {
                const t = f - echo
                stepSim(sim, { ...IDLE, right: t > 0, jump: t <= 0 || t >= late, jumpPressed: f === 0 || t === late, echoPressed: t === 0 })
              }
              if (feet(sim) <= TERRACE.row && col(sim) > GATE.fromCol) through++
            }
          }
        }
      }
      expect(tries).toBe(1188)
      expect(through / tries).toBeLessThan(0.02)
    })
  })

  describe('the bell', () => {
    /** A jump under it, an Echo after `echo` frames, a spring. The frames from the Echo to the bell, or null. */
    function ring(x: number, echo: number, h: number): number | null {
      const sim = standing(x, BALCONY.row, h)
      let from = 0
      const plan = function* (): Plan {
        yield* jump(sim, { echo })
        if (sim.field.echoes.length > 0) yield* jump(sim, { to: BELL.col + 0.5 })
      }
      follow(sim, plan(), 400, () => {
        if (from === 0 && sim.field.echoes.length > 0) from = sim.frames
      })
      return sim.goalReached ? sim.frames - from : null
    }

    it('rings from any Echo left in the upper half of a jump, a tile to either side of it, within two seconds', () => {
      for (const [, h] of SIZES) {
        for (const x of range(BELL.col - 0.5, BELL.col + 1.5, 0.25)) {
          for (const echo of range(12, 34, 1)) {
            const took = ring(x, echo, h)
            expect(took, `from ${x}, Echo after ${echo}, height ${h}`).not.toBeNull()
            expect(took!).toBeLessThan(TWO_SECONDS)
          }
        }
      }
    })

    for (const [name, h] of SIZES) {
      const places = [['terrace', TERRACE.row, TERRACE.fromCol + 0.4, TERRACE.toCol + 1.35], ['balcony', BALCONY.row, BALCONY.fromCol + 0.4, BALCONY.toCol + 0.6]] as const
      it.each(places)(`cannot be reached without one, sprint and all, from the %s (${name})`, (_, row, from, to) => {
        let tries = 0
        for (const x of range(from, to, 0.125)) {
          for (const vx of [-3, 0, 3]) {
            for (const dir of [-1, 0, 1]) {
              const sim = standing(x, row, h)
              sim.player.meter = METER_MAX
              sim.player.vx = vx
              for (let f = 0; f < 75; f++) stepSim(sim, { ...IDLE, left: dir < 0, right: dir > 0, sprint: true, jump: true, jumpPressed: f === 0 })
              expect(sim.goalReached, `from ${x} on ${row} at ${vx}, dir ${dir}`).toBe(false)
              tries++
            }
          }
        }
        expect(tries).toBeGreaterThan(250)
      })
    }

    it('is in view with its whole roof from the moment he stands on the balcony', () => {
      const cot = (LEVEL_META.artKit.decor ?? []).find((d) => d.kind === 'belfry')!
      const camera = newCamera()
      let looks = 0
      play(RUN, (s) => {
        look(camera, s)
        if (!s.player.grounded || s.player.onPlatform || col(s) < BALCONY.fromCol + 1 || feet(s) !== BALCONY.row || looks++ < 30) return
        const view = inView(camera)
        expect(cot.floorRow - cot.height / TILE, 'the ridge').toBeGreaterThanOrEqual(view.top)
        expect(cot.col).toBeGreaterThan(view.left)
        expect(cot.col + cot.tiles).toBeLessThan(view.right)
      })
      expect(looks).toBeGreaterThan(60)
    })

    it('hangs over a broad and level balcony, where nothing hurries him', () => {
      expect(BALCONY.toCol - BALCONY.fromCol).toBeGreaterThanOrEqual(12)
      for (let c = TERRACE.fromCol; c <= BALCONY.toCol; c++) {
        expect(isSolid(tileAt(MAP, c, c <= TERRACE.toCol ? TERRACE.row : BALCONY.row)), `col ${c}`).toBe(true)
      }
      for (const x of [TERRACE.fromCol + 1, BALCONY.fromCol + 3, BELL.col]) {
        const sim = standing(x, x < BALCONY.fromCol ? TERRACE.row : BALCONY.row)
        for (let f = 0; f < 3600; f++) stepSim(sim, IDLE)
        expect(unhurt(sim, SMALL_H) && !sim.goalReached).toBe(true)
      }
    })
  })

  describe('costs a child little', () => {
    it('has a turtle in the field, two presses and a beetle off the way, no pit, and nothing else that hurts', () => {
      const deadly = [...'gtbwrpPqQm'].flatMap((ch) => LEVEL_ROWS.flatMap((row, r) => [...row].flatMap((c, i) => (c === ch ? [`${ch}@${i},${r}`] : []))))
      const lifts = Object.values(LIFTS).map(({ col: c, row }) => `p@${c},${row + 2}`)
      expect(deadly.filter((d) => !lifts.includes(d)).sort()).toEqual([`b@46,${LOFT.row - 1}`, `p@${PRESS.cols[0]},${PRESS_ROW - 1}`, `q@${PRESS.cols[1]},${PRESS_ROW - 1}`, `t@24,${GROUND_ROW - 1}`])
      for (let c = 0; c < MAP.cols; c++) expect(isSolid(tileAt(MAP, c, MAP.rows - 1)), `col ${c}`).toBe(true)
    })

    it('puts him back beside the turtle’s bed when it gets him, not at the start', () => {
      const sim = atFlag(1)
      let farthest = 0
      for (let f = 0; f < 1200 && sim.deaths === 0; f++) {
        farthest = Math.max(farthest, col(sim))
        const kerb = sim.player.grounded && col(sim) < PEN.fromCol
        stepSim(sim, { ...IDLE, right: true, jump: kerb, jumpPressed: kerb })
        if (col(sim) > PEN.toCol) sim.player.x = PEN.fromCol * TILE + 4
      }
      expect(sim.deaths).toBe(1)
      expect(sim.player.x / TILE).toBe(FLAG.field.col)
      expect(farthest - FLAG.field.col).toBeLessThanOrEqual(11)
      expect(PEN.toCol - FLAG.field.col).toBeLessThanOrEqual(10)
    })

    it('keeps the turtle in its bed and the beetle in its own, off the way', () => {
      const sim = createSim(MAP)
      for (let f = 0; f < 3600; f++) {
        stepSim(sim, IDLE)
        for (const e of sim.enemies.enemies) {
          const [from, to] = e.kind === 'steam-turtle' ? [PEN.fromCol, PEN.toCol + 1] : [LOFT.kerbs[0] + 1, LOFT.kerbs[1]]
          expect(e.x).toBeGreaterThanOrEqual(from * TILE)
          expect(e.x + e.w).toBeLessThanOrEqual(to * TILE)
        }
      }
    })

    it('claims its four flags in the order he comes to them, and leaves him alone at each', () => {
      for (const code of [RUN, LATE, PRESSED]) {
        const claimed: number[] = []
        play(code, (s) => {
          const at = s.respawn.x / TILE
          if (claimed.at(-1) !== at) claimed.push(at)
        })
        expect(claimed).toEqual([3, FLAG.field.col, FLAG.hall.col, FLAG.press.col, FLAG.terrace.col])
      }
      expect(tileAt(MAP, FLAG.hall.col, FLAG.hall.row)).toBe(CHECKPOINT_AT_HEIGHT)
      expect(tileAt(MAP, FLAG.press.col, FLAG.press.row)).toBe(CHECKPOINT_AT_HEIGHT)
      expect(tileAt(MAP, FLAG.terrace.col, FLAG.terrace.row)).toBe(CHECKPOINT)
      for (const n of [0, 1, 2, 3, 4]) {
        const sim = atFlag(n)
        for (let f = 0; f < 3600; f++) stepSim(sim, IDLE)
        expect({ deaths: sim.deaths, invuln: sim.invuln }, `after flag ${n}`).toEqual({ deaths: 0, invuln: 0 })
      }
    })

    it('does not give him the press flag while he runs about below it, and makes him Super there', () => {
      const sim = atFlag(2)
      expect(sim.respawn).toEqual(flagAt(FLAG.hall))
      let under = 0
      follow(sim, firstLift(sim), 900, () => {
        if (Math.abs(col(sim) - FLAG.press.col - 0.5) < 0.5) under++
        expect(sim.respawn).toEqual(flagAt(FLAG.hall))
      })
      expect(under).toBeGreaterThan(5)
      expect(createSim(MAP).superCheckpoint?.x).toBe(FLAG.press.col * TILE)
    })
  })

  describe('leaves nobody stuck', () => {
    /** From each spot he can end up on, by jumps alone, to the next one on the way. */
    const WAYS: readonly (readonly [string, number, number, number, number])[] = [
      ['the turtle’s bed, ahead', 25, GROUND_ROW, 27, 36],
      ['the turtle’s bed, back', 19, GROUND_ROW, 17, 34],
      ['the loft’s alcove', LOFT.fromCol + 1, LOFT.row, LOFT.kerbs[0], LOFT.row - 1],
      ['the beetle’s bed', LOFT.kerbs[1] - 1, LOFT.row, LOFT.kerbs[1], LOFT.row - 1],
      ['the loft’s edge', LOFT.toCol, LOFT.row, 51, GROUND_ROW],
      ['the block', 55, BLOCK.row, 55, 29],
      ['the plank', 55, 29, 54, PRESS_ROW],
      ['the step', STEP.fromCol, STEP.row, 45, GEAR_ROW],
      ['the balcony, back', 64, BALCONY.row, TERRACE.toCol, TERRACE.row],
    ]
    it.each(WAYS)('has a way on from %s', (_, fromCol, fromRow, toCol, toRow) => {
      const right = toCol >= fromCol
      const result = searchWithoutEcho(MAP, {
        from: { col: fromCol, row: fromRow, h: SUPER_H },
        goal: (p) => p.grounded && p.y + p.h === toRow * TILE && (right ? p.x >= toCol * TILE - 8 : p.x <= (toCol + 1) * TILE),
        maxStates: 300_000,
      })
      expect(result.found).toBe(true)
    })

    /** A player who presses keys at random for a while, and one who knows the way after him. */
    function lost(seed: number, at: number, row: number): SimState {
      let a = seed * 7919 + 13
      const random = (): number => {
        a = (Math.imul(a, 1103515245) + 12345) & 0x7fffffff
        return a / 0x7fffffff
      }
      const sim = standing(at, row, seed % 2 === 0 ? SMALL_H : SUPER_H, seed * 11)
      let keys: SimInput = IDLE
      for (let f = 0; f < 900 && !sim.goalReached; f++) {
        const turn = f % 12 === 0
        if (turn) {
          const way = random()
          const up = random() < 0.5
          keys = { left: way < 0.45, right: way > 0.55, jump: up, jumpPressed: up, sprint: random() < 0.4, echoPressed: random() < 0.25 }
        }
        stepSim(sim, turn ? keys : { ...keys, jumpPressed: false, echoPressed: false })
      }
      return follow(sim, onward(sim), 5400)
    }
    const STARTS = [
      ['the fields', 5, GROUND_ROW],
      ['the hall', 40, GROUND_ROW],
      ['the loft', 45, LOFT.row],
      ['the press storey', 55, PRESS_ROW],
      ['the second lift', 39, PRESS_ROW],
      ['the gear storey', 50, GEAR_ROW],
      ['the terrace', 60, TERRACE.row],
    ] as const
    it.each(STARTS)('has a way to the bell from wherever fifteen seconds of random keys leave him, from %s', (_, at, row) => {
      for (let seed = 0; seed < 12; seed++) {
        const sim = lost(seed, at, row)
        expect(sim.goalReached, `seed ${seed}: he is at ${col(sim).toFixed(1)}, ${feet(sim).toFixed(1)}`).toBe(true)
      }
    })

    it('has no way over the mill or the bell tower, sprint and Echo and all', () => {
      for (const [row, from, dir] of [[TERRACE.row, TERRACE.fromCol + 1, -1], [TERRACE.row, TERRACE.toCol, -1], [BALCONY.row, BALCONY.toCol - 5, 1], [BALCONY.row, BALCONY.toCol, 1]] as const) {
        for (const echo of range(14, 40, 2)) {
          for (const turn of [0, 12]) {
            const sim = standing(from, row)
            sim.player.meter = METER_MAX
            let again = -1
            for (let f = 0; f < 160 && !sim.goalReached; f++) {
              if (f > echo && again < 0 && sim.player.grounded) again = f
              const ahead = f >= turn
              stepSim(sim, { ...IDLE, left: dir < 0 && ahead, right: dir > 0 && ahead, sprint: true, jump: true, jumpPressed: f === 0 || f === again, echoPressed: f === echo })
              expect(col(sim)).toBeGreaterThan(MILL.toCol - 1)
              expect(col(sim)).toBeLessThan(TOWER.fromCol)
            }
          }
        }
      }
    })
  })

  it('has a reward off the way: a switch behind the beetle’s bed in the sack loft, and the clean run passes it by', () => {
    const sim = standing(BLOCK.fromCol + 1.6, BLOCK.row)
    follow(sim, jump(sim, { to: LOFT.toCol - 0.2 }))
    expect(feet(sim)).toBe(LOFT.row)
    follow(sim, jump(sim, { to: LOFT.kerbs[1] + 0.5, hold: 14 }))
    // Off the kerb, over the beetle, and out of its bed on the far side.
    const beetle = sim.enemies.enemies.find((e) => e.kind === 'spike-beetle')!
    follow(sim, until(() => beetle.vx > 0 && beetle.x > (LOFT.kerbs[1] - 2) * TILE))
    follow(sim, jump(sim, { to: LOFT.fromCol }))
    follow(sim, hopTo(sim, LOFT.fromCol + 0.5), 200)
    expect(sim.secretSwitchTouched).toBe(true)
    expect(unhurt(sim, SMALL_H)).toBe(true)
    expect(play(RUN).secretSwitchTouched).toBe(false)
  })

  it('has a mushroom before the mill that stays where it falls, and gives it to whoever hits the block', () => {
    const sim = standing(14.5, 35)
    follow(sim, jump(sim, { hold: 30 }))
    expect(sim.powers.mushrooms).toHaveLength(1)
    follow(sim, wait(300))
    expect(sim.powers.mushrooms.length === 0 || sim.powers.mushrooms[0].x < PEN.fromCol * TILE).toBe(true)
  })

  it('walks through the presses by looking at them alone', () => {
    for (const phase of range(0, 110, 10)) {
      const sim = standing(FLAG.press.col + 0.4, PRESS_ROW, SMALL_H, phase)
      follow(sim, pastPress(sim, PRESS.cols[0], PRESS.cols[0] - 1.5))
      follow(sim, pastPress(sim, PRESS.cols[1], PRESS.cols[1] - 1.5))
      expect(sim.deaths, `phase ${phase}`).toBe(0)
      expect(col(sim)).toBeLessThan(PRESS.cols[1])
    }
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
      if (d.kind === 'arch' || d.kind === 'room' || d.kind === 'porch') continue
      const under = tileAt(MAP, Math.floor(d.col), d.floorRow)
      expect(isSolid(under) || under === '=', `${d.kind} at ${d.col} has no floor`).toBe(true)
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow - 1)), `${d.kind} at ${d.col} is buried`).toBe(false)
    }
    // The chain runs from the gear to the gate, and the gate lights the way it opens.
    const [chain] = kit.chains ?? []
    expect(tileAt(MAP, Math.floor(chain.points[0][0]), chain.points[0][1])).toBe('s')
    expect(tileAt(MAP, chain.door.col, chain.door.row)).toBe('D')
    expect(kit.gateGuide?.door).toEqual(chain.door)
  })
})
