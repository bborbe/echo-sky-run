import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { PISTON_EXTEND_PX, pistonCycleT } from '../game/props.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { ghostPresses } from '../game/switches.ts'
import { METER_MAX, PLAYER_W, SMALL_H, SUPER_H, TILE } from '../physics/constants.ts'
import { CHECKPOINT, CHECKPOINT_AT_HEIGHT, DOOR_TILES_H, isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { isDecorIndex, meadowGrid } from '../render/art/meadow.ts'
import { Camera, VIEW_H, logicalViewWidth, lookInAir, lookRight, lookTop, lookTopDown } from '../render/camera.ts'
import { proveDoorSealed } from '../toolkit/door-seal.ts'
import { decodeInputs } from './replay-format.ts'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import { levelHasSecretExit } from './map.ts'
import { resolveLevel } from './resolve.ts'
import { recordSplits } from '../game/splits.ts'
import { createRouteDriver } from './scripted-route.ts'
import { TEST_ROOMS } from './test-rooms.ts'
import { LEVEL_1_4_PROFILE, LEVEL_1_4_ROUTE } from './level1-4.route.ts'
import { LEVEL_1_4_CASUAL_FRAMES } from './level1-4.times.ts'
import { OLD_LEVEL_1_4_ROWS } from './fixtures/old-level1-4.ts'
import { searchWithoutEcho } from './test/bot-search.ts'
import { BALCONY, BELL, BLOCK, FLAG, GATE, GEAR_ROW, GHOST, GROUND_ROW, LANDING_ROW, LEVEL_META, LEVEL_ROWS, LIFTS, LOFT, MILL, PEN, PRESS, PRESS_ROW, STEP, SWITCH, TERRACE, TOWER } from './level1-4.level.ts'
import { backOverGhost, col, echoOnGear, feet, firstLift, gateRide, go, hopTo, jump, onward, pastPress, pistonAt, reach, rising, until, upFromBlock, wait, type Plan } from './level1-4.moves.ts'
import { LATE, MISSED_LIFT, PRESSED, RUN } from './level1-4.runs.ts'

const MAP = parseLevel(LEVEL_ROWS)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
/** Two seconds, the longest an Echo may be needed on the way everybody takes. */
const TWO_SECONDS = 120

function play(code: string, each: (sim: SimState) => void = () => {}): SimState {
  const sim = createSim(MAP, undefined, LEVEL_1_4_PROFILE.rules)
  for (const input of decodeInputs(code)) {
    stepSim(sim, input)
    each(sim)
  }
  return sim
}

/** Pip standing with his middle at `at`, feet on `row`, `phase` frames into the machines' two seconds. */
function standing(at: number, row: number, h: number = SMALL_H, phase = 0): SimState {
  const sim = createSim(MAP, undefined, LEVEL_1_4_PROFILE.rules)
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
  const sim = createSim(MAP, undefined, LEVEL_1_4_PROFILE.rules)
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
function newCamera(width = 960): Camera {
  const camera = new Camera()
  camera.setViewWidth(logicalViewWidth(width, 540))
  return camera
}
function look(camera: Camera, sim: SimState): void {
  const p = sim.player
  camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded, 1, undefined, lookRight(LEVEL_META.looks, p.x, p.y), lookTop(LEVEL_META.looks, p.x, p.y), undefined, lookTopDown(LEVEL_META.looks, p.x, p.y), lookInAir(LEVEL_META.looks, p.x, p.y))
}

const unhurt = (sim: SimState, h: number): boolean => sim.deaths === 0 && sim.invuln === 0 && sim.player.h === h
/** The doors of the gate at the last lift, or of the ghost's shutter, are open. */
const doorsOpen = (sim: SimState, at: number): boolean => {
  const doors = sim.switches.doors.filter((d) => (at === GHOST.shutter.col) === (d.x === GHOST.shutter.col * TILE))
  return doors.length > 0 && doors.every((d) => d.open)
}
const gateOpen = (sim: SimState): boolean => doorsOpen(sim, GATE.fromCol)
const shutterOpen = (sim: SimState): boolean => doorsOpen(sim, GHOST.shutter.col)
/** The top of the shutter's doorway: the highest of the door's tiles that the level's rows leave open. */
const doorwayTop = Array.from({ length: DOOR_TILES_H }, (_, i) => GHOST.shutter.row - i).filter((row) => LEVEL_ROWS[row][GHOST.shutter.col] !== '#').at(-1)!
const flagAt = (flag: { readonly col: number; readonly row: number }): { x: number; y: number } => ({ x: flag.col * TILE, y: flag.row * TILE })
const SIZES = [['small', SMALL_H], ['Super', SUPER_H]] as const

describe('The Red Mill', () => {
  it('is the level 1-4, and the old layout stays in its debug room', () => {
    expect(resolveLevel('1-4')).toMatchObject({ kind: 'level', id: '1-4', rows: LEVEL_ROWS })
    expect(resolveLevel('test-old-1-4')).toEqual({ kind: 'test', id: 'test-old-1-4', rows: OLD_LEVEL_1_4_ROWS })
    expect(resolveLevel('test-1-4-a').kind, 'the room it was tried out in is gone').toBe('unknown')
  })

  it('is cleared from the start without a death, a hit or a sprint', () => {
    expect(decodeInputs(RUN)).toHaveLength(LEVEL_1_4_CASUAL_FRAMES)
    expect(decodeInputs(RUN).some((input) => input.sprint)).toBe(false)
    let hits = 0
    const sim = play(RUN, (s) => {
      if (s.invuln > 0) hits++
    })
    expect({ won: sim.goalReached, deaths: sim.deaths, hits }).toEqual({ won: true, deaths: 0, hits: 0 })
    expect(sim.frames / 60).toBeLessThan(45)
  })

  it('needs the Echo: the same run without it never gets past the press storey', () => {
    const sim = createSim(MAP, undefined, LEVEL_1_4_PROFILE.rules)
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
      const sim = createSim(MAP, undefined, LEVEL_1_4_PROFILE.rules)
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
        for (const [half, from, to] of [['left', at - 0.75, at + 0.25], ['right', at + 0.5, at + 1.5]] as const) it(`hurts nobody, wherever and whenever he walks onto it, jumps on it or stands about (the ${which} one, ${name}, from its ${half} half)`, () => {
          const hurt: string[] = []
          for (const x of range(from, to, 0.25)) {
            for (const phase of range(0, 110, 10)) {
              for (const hop of [0, 1, 17, 41]) {
                const sim = standing(x, row, h, phase)
                for (let f = 0; f < 130; f++) stepSim(sim, { ...IDLE, right: f < 20, jump: hop > 0 && f % hop < 12, jumpPressed: hop > 0 && f % hop === 0 })
                if (!unhurt(sim, h)) hurt.push(`from ${x}, phase ${phase}, hop ${hop}`)
              }
            }
          }
          expect(hurt).toEqual([])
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

  describe('the ghost’s storey', () => {
    /** Pip on its floor, his middle at `at`. */
    const below = (at: number, h: number): SimState => standing(at, LANDING_ROW, h)
    const onLedge = (sim: SimState): boolean => sim.player.grounded && feet(sim) === GHOST.ledge.row && col(sim) > GHOST.shutter.col + 0.4

    it('is needed on the way: the run that knows it leaves its first Echo there, and climbs over it', () => {
      let first: number | null = null
      play(RUN, (s) => {
        if (s.field.echoes.length > 0) first ??= feet(s)
      })
      expect(first).toBeGreaterThan(GHOST.block.row)
      expect(first).toBeLessThan(LANDING_ROW)
    })

    for (const [who, h] of SIZES) {
      it(`carries him over with a second to think at each stop (${who})`, () => {
        for (const dawdle of [0, 15, 30, 45]) {
          const sim = below(50, h)
          follow(sim, backOverGhost(sim, dawdle), 600)
          expect(onLedge(sim), `${dawdle} frames at each stop`).toBe(true)
        }
      })

      it(`takes the Echo wherever he touches the gear, also where running left stops him (${who})`, () => {
        const stop = below(52, h)
        for (let f = 0; f < 120; f++) stepSim(stop, { ...IDLE, left: true })
        // Where the step stops him, and where a player stood whose three Echoes were all refused by a wall beside the gear.
        const spots = [stop.player.x, 736, 741, 745.5]
        expect(stop.player.x).toBe(736)
        for (const x of [...spots, ...Array.from({ length: 27 }, (_, i) => 741 + i)]) {
          let touches = 0
          for (let press = 8; press <= 40; press++) {
            const sim = below(50, h)
            sim.player.x = x
            for (let f = 0; f < press; f++) stepSim(sim, { ...IDLE, jump: f < 26, jumpPressed: f === 0 })
            expect(sim.player.grounded, `in the air from x ${x} on frame ${press}`).toBe(false)
            stepSim(sim, { ...IDLE, jump: press < 26, echoPressed: true })
            expect(sim.field.echoes, `from x ${x}, C on frame ${press}`).toHaveLength(1)
            const [echo] = sim.field.echoes
            if (echo && echo.y < (GHOST.gear.row + 1) * TILE && echo.y + echo.h > GHOST.gear.row * TILE && echo.x < (GHOST.gear.col + 1) * TILE && echo.x + echo.w > GHOST.gear.col * TILE) touches++
          }
          expect(touches, `frames that lay it on the gear from x ${x}`).toBeGreaterThan(15)
        }
      })

      for (const [how, dir] of [['back', -1], ['straight up', 0], ['forward', 1]] as const) it(`takes the Echo in a jump from the low step too, wherever and whenever the ghost would press the gear (${who}, ${how})`, () => {
        const gear = below(50, h).switches.switches.find((s) => s.x === GHOST.gear.col * TILE && s.y === GHOST.gear.row * TILE)!
        const step = GHOST.niche.toRow + 1
        let presses = 0
        const refused: string[] = []
        for (let x = GHOST.niche.fromCol * TILE; x < (GHOST.niche.toCol + 1) * TILE; x += 2) for (let press = 2; press <= 44; press++) {
          const sim = below(50, h)
          Object.assign(sim.player, { x, y: step * TILE - h })
          for (let f = 0; f < press; f++) stepSim(sim, { ...IDLE, left: dir < 0, right: dir > 0, jump: f < 26, jumpPressed: f === 0 })
          const p = sim.player
          if (p.grounded || !ghostPresses(gear, { x: p.x + PLAYER_W / 2 - 16, y: p.y + h, w: 32, h: 4, ghostH: h })) continue
          presses++
          stepSim(sim, { ...IDLE, left: dir < 0, right: dir > 0, jump: press < 26, echoPressed: true })
          if (sim.field.echoes.length === 0) refused.push(`x ${x}, ${dir}, C on frame ${press}: ${sim.echoRefusal?.reason}`)
        }
        expect(refused).toEqual([])
        // Back towards the wall he hardly comes near the gear. Measured: one press, from the step's right edge.
        if (dir < 0) {
          expect(presses).toBeGreaterThanOrEqual(1)
          expect(presses).toBeLessThan(20)
        } else expect(presses).toBeGreaterThan(20)
      })

      // One test for each speed he starts at, and the control on its own: together they are too slow for one test on GitHub.
      describe(`from the low step beside the gear without an Echo: out at a sprint and back on to the block (${who})`, () => {
        // How many tries end on the block.
        const onBlock = (rows: readonly string[], top: number, vx: number): number => {
          const map = parseLevel(rows)
          let up = 0
          for (let x = GHOST.niche.fromCol * TILE; x <= 748; x += 3) for (const wait of [0, 4, 10]) for (let turn = 1; turn <= 30; turn += 2) {
            const sim = createSim(map, undefined, LEVEL_1_4_PROFILE.rules)
            sim.power = h === SUPER_H ? 'super' : 'small'
            const floor = x < (GHOST.niche.toCol + 1) * TILE ? GHOST.niche.toRow + 1 : LANDING_ROW
            Object.assign(sim.player, { h, x, y: floor * TILE - h, vx, meter: METER_MAX, grounded: true })
            for (let f = 0; f < 80; f++) {
              stepSim(sim, { ...IDLE, right: f < wait + turn, left: f >= wait + turn, sprint: true, jump: f >= wait && f < wait + 40, jumpPressed: f === wait })
              if (!sim.player.grounded || f < wait + 4) continue
              if (feet(sim) <= top) up++
              break
            }
          }
          return up
        }
        // The block itself, two rows of it, hung `rows` lower.
        const lower = (rows: number): readonly string[] => {
          const { fromCol, toCol, row } = GHOST.block
          const bottom = GHOST.niche.fromRow - 1
          return LEVEL_ROWS.map((line, r) => (r >= row && r <= bottom + rows ? `${line.slice(0, fromCol)}${r < row + rows ? '..' : '##'}${line.slice(toCol + 1)}` : line))
        }
        for (const vx of [-3, -2.25, 0, 2.25, 3]) {
          it(`falls short at a start speed of ${vx}`, () => {
            expect(onBlock(LEVEL_ROWS, GHOST.block.row, vx)).toBe(0)
          })
        }
        // The controls. A start to the right has none: it carries him away from the block, however low that is.
        for (const [vx, rows] of [[-3, 2], [-2.25, 2], [0, 1]] as const) {
          it(`would get there with the block ${rows} lower, at a start speed of ${vx}`, () => {
            expect(onBlock(lower(rows), GHOST.block.row + rows, vx)).toBeGreaterThan(20)
          })
        }
      })

      for (const pace of ['stand', 'run'] as const) it(`does not get him on to the ledge straight up from the Echo, ${pace === 'stand' ? 'standing' : 'running'} (${who})`, () => {
        // How many tries end on the ledge, from an Echo laid at every height that takes the gear, or `higher` px over that.
        // A full sprint meter is not asked for: a skilled player who builds one up first can still get there, and that is fine.
        const onto = (rows: readonly string[], higher = 0): number => {
          const map = parseLevel(rows)
          let up = 0
          for (let x = 740; x <= 764; x += 4) for (let y = GHOST.gear.row * TILE - 3; y < (GHOST.gear.row + 1) * TILE; y += 3) for (const steps of [0, 4, 8]) for (const hold of [26, 34]) {
            const sim = createSim(map, undefined, LEVEL_1_4_PROFILE.rules)
            sim.power = h === SUPER_H ? 'super' : 'small'
            Object.assign(sim.player, { h, x, y: y - higher - h, grounded: true })
            sim.field.echoes.push({ x: x + PLAYER_W / 2 - 16, y: y - higher, w: 32, h: 4, life: 200 })
            for (let f = -steps; f < 80; f++) {
              // On the spot he turns to the ledge once he is over it; with a run he holds right all the way.
              const right = sim.player.x < 790 && (pace !== 'stand' ? true : f > 0 && feet(sim) < GHOST.ledge.row + 1.25)
              stepSim(sim, { ...IDLE, right, jump: f >= 0 && f < hold, jumpPressed: f === 0 })
              if (f < 5 || !sim.player.grounded) continue
              if (feet(sim) <= GHOST.ledge.row && col(sim) > GHOST.shutter.col) up++
              break
            }
          }
          return up
        }
        // The shutter open, as the Echo holds it.
        const open = LEVEL_ROWS.map((line, r) => (r === GHOST.shutter.row ? `${line.slice(0, GHOST.shutter.col)}.${line.slice(GHOST.shutter.col + 1)}` : line))
        expect(onto(open)).toBe(0)
        expect(onto(open, 2 * TILE), 'the control: from two tiles higher').toBeGreaterThan(20)
      })

      it(`works with the key let go early: sixteen frames of holding are enough for the jump back (${who})`, () => {
        for (const from of [45, 45.3, 45.6]) {
          const sim = below(47.2, h)
          follow(sim, jump(sim, { echo: 24 }))
          expect(sim.field.echoes).toHaveLength(1)
          follow(sim, jump(sim, { to: GHOST.block.toCol + 0.4 }))
          follow(sim, go(sim, from))
          follow(sim, jump(sim, { to: GHOST.shutter.col + 1.6, hold: 16 }))
          follow(sim, go(sim, GHOST.shutter.col + 1.6), 60)
          expect(onLedge(sim), `from ${from}`).toBe(true)
        }
      })

      it(`keeps him below without an Echo, by the real shutter: no try gets past it, and with the shutter gone many do (${who})`, () => {
        const past = (rows: readonly string[], held: boolean): number => {
          const map = parseLevel(rows)
          let through = 0
          // From the block too, where only the Echo takes him: the shutter alone has to hold there.
          for (const [from, row] of [[47, LANDING_ROW], [51, LANDING_ROW], [45, GHOST.block.row], [45.6, GHOST.block.row]] as const) {
            for (const sprint of [false, true]) for (const every of [24, 41, 60]) for (const hold of [14, 24, 40]) {
              const sim = createSim(map, undefined, LEVEL_1_4_PROFILE.rules)
              sim.power = h === SUPER_H ? 'super' : 'small'
              Object.assign(sim.player, { h, x: from * TILE - PLAYER_W / 2, y: row * TILE - h, grounded: true, meter: sprint ? METER_MAX : 0 })
              for (let f = 0; f < 240; f++) {
                if (held && sim.field.echoes.length === 0) sim.field.echoes.push({ x: GHOST.gear.col * TILE - 8, y: GHOST.gear.row * TILE, w: 32, h: 4, life: ECHO_LIFE_F })
                stepSim(sim, { ...IDLE, right: true, sprint, jump: f % every < hold, jumpPressed: f % every === 0 })
                if (sim.player.x >= (GHOST.shutter.col + 1) * TILE && feet(sim) <= GHOST.ledge.row) {
                  through++
                  break
                }
              }
            }
          }
          return through
        }
        expect(past(LEVEL_ROWS, false)).toBe(0)
        // The controls: an Echo in the gear opens the same shutter, and without the shutter in the map the same tries pass.
        expect(past(LEVEL_ROWS, true)).toBeGreaterThan(5)
        const open = LEVEL_ROWS.map((line, r) => (r === GHOST.shutter.row ? `${line.slice(0, GHOST.shutter.col)}.${line.slice(GHOST.shutter.col + 1)}` : line))
        expect(past(open, false)).toBeGreaterThan(5)
      })

      it(`shows the whole shutter before he presses C, however fast he comes (${who})`, () => {
        for (const width of [960, 720]) for (const vx of [1.25, 2.25, 3]) {
          const sim = below(55.5, h)
          const camera = newCamera(width)
          for (let f = 0; f < 120; f++) look(camera, sim)
          let seen = 0
          for (let f = 0; f < 200 && col(sim) > GHOST.gear.col + 0.9; f++) {
            stepSim(sim, { ...IDLE, left: Math.abs(sim.player.vx) < vx, sprint: vx === 3 })
            look(camera, sim)
            const view = inView(camera)
            const whole = view.top <= doorwayTop && view.bottom >= GHOST.ledge.row && view.left <= GHOST.shutter.col && view.right >= GHOST.shutter.col + 1
            seen = whole ? seen + 1 : 0
          }
          // Under the gear, with the whole jump still before him.
          expect(seen, `${width} wide, pace ${vx}`).toBeGreaterThan(10)
        }
      })
    }

    for (const [who, h] of SIZES) {
      /** Up on the moving first lift and on to the landing, `phase` frames into its two seconds. */
      const arrive = (phase: number, each: (sim: SimState) => void = () => {}): SimState => {
        const sim = standing(LIFTS.first.col + 1, GROUND_ROW, h, phase)
        const step = (): void => each(sim)
        // At some moments the lift is already on its way down as he jumps: then he rides it again.
        for (let ride = 0; ride < 3 && feet(sim) > BLOCK.row; ride++) follow(sim, firstLift(sim), 600, step)
        follow(sim, upFromBlock(sim), 300, step)
        expect(feet(sim), `phase ${phase}`).toBe(LANDING_ROW)
        return sim
      }

      it(`is not passed without an Echo by whoever comes up on the moving lift, and is with one (${who})`, () => {
        const past = (sim: SimState): boolean => feet(sim) <= GHOST.block.row && sim.player.grounded
        let tries = 0
        for (const phase of range(0, 105, 15)) {
          for (const sprint of [false, true]) for (const every of [28, 45]) for (const hold of [16, 40]) {
            const sim = arrive(phase)
            sim.player.meter = sprint ? METER_MAX : 0
            tries++
            let got = false
            // To the gear and its block, and back under the ledge and the planks, jumping all the way.
            for (let f = 0; f < 360 && !got; f++) {
              const left = f % 240 < 120
              stepSim(sim, { ...IDLE, left, right: !left, sprint, jump: f % every < hold, jumpPressed: f % every === 0 })
              got = past(sim)
            }
            expect(got, `phase ${phase}, sprint ${sprint}, a jump every ${every} frames, held ${hold}`).toBe(false)
          }
          // The control: the same arrival, and one Echo at the gear.
          const sim = arrive(phase)
          follow(sim, backOverGhost(sim), 600)
          expect(onLedge(sim), `phase ${phase}, with an Echo`).toBe(true)
        }
        expect(tries).toBe(64)
      })

      // Nothing scripted: he rides the lift's head, at eight moments from just over the planks to the top and down again, and
      // hops by a fixed beat, right until he is up in the storey, then left and right through it, with three lengths of way.
      // Twice more he starts on the planks, the head still under them. The control is the same beat with a plank beside the
      // gear, halfway up to the block. With an Echo there: the test before this one.
      for (const sprint of [false, true]) for (const control of [false, true]) it(`${control ? 'the control: is passed over a plank' : 'is not passed without an Echo'} by hopping on from the moving lift by a beat (${who}, ${sprint ? 'sprint' : 'run'})`, () => {
        const plank = parseLevel(LEVEL_ROWS.map((line, r) => (r === GHOST.gear.row ? `${line.slice(0, GHOST.gear.col + 1)}===${line.slice(GHOST.gear.col + 4)}` : line)))
        let riding = 0
        const hopping = (map: TileMap): { arrived: number; past: number; tries: number } => {
          const out = { arrived: 0, past: 0, tries: 0 }
          for (const phase of [0, 105, ...range(22, 99, 11)]) for (const every of [29, 45]) for (const hold of [16, 40]) for (const turn of [60, 90, 120]) {
            const sim = standing(LIFTS.first.col + 1, GROUND_ROW, h, phase)
            sim.player.meter = sprint ? METER_MAX : 0
            Object.assign(sim, { map })
            // The head's top, from the bottom of the lift's pit cell up; under the planks he stands on those.
            const head = (): number => GROUND_ROW + 1 - reach(sim, LIFTS.first.col) / TILE
            if (head() < GROUND_ROW) {
              sim.player.y = head() * TILE - h
              const before = feet(sim)
              stepSim(sim, IDLE)
              expect(feet(sim), `phase ${phase}: the lift carries him`).toBeCloseTo(head(), 5)
              expect(Math.abs(feet(sim) - before), `phase ${phase}: he moves with it`).toBeGreaterThan(0.01)
              expect(sim.player.grounded, `phase ${phase}: he stands on it`).toBe(true)
              riding++
            }
            out.tries++
            let up = -1
            for (let f = 0; f < 700; f++) {
              if (up < 0 && sim.player.grounded && feet(sim) <= LANDING_ROW) up = f
              const left = up >= 0 && (f - up) % (2 * turn) < turn
              // Up to the storey he stays over the lift, its block and the planks.
              const right = up >= 0 ? !left : col(sim) < 55.4
              stepSim(sim, { ...IDLE, left, right, sprint, jump: f % every < hold, jumpPressed: f % every === 0 })
              if (feet(sim) <= GHOST.block.row && sim.player.grounded) {
                out.past++
                break
              }
            }
            if (up >= 0) out.arrived++
          }
          return out
        }
        const { arrived, past, tries } = hopping(control ? plank : MAP)
        expect(riding, 'tries that begin on the moving head').toBe(8 * 12)
        expect(arrived, `of ${tries} get into the storey`).toBeGreaterThan(10)
        if (control) expect(past).toBeGreaterThan(5)
        else expect(past).toBe(0)
      })

      // At a run, with the sprint key and no speed yet, and at a real full sprint.
      const paces = [['running', false, 0], ['holding sprint', true, 0], ['at a full sprint', true, METER_MAX]] as const
      /** From the landing to under the gear: how many frames in a row, up to the last, show shutter, gear and block whole. */
      const seenOnTheWay = (sim: SimState, camera: Camera, sprint: boolean, meter: number): number => {
        const sees = (c0: number, c1: number, r0: number, r1: number): boolean => {
          const view = inView(camera)
          return view.left <= c0 && view.right >= c1 && view.top <= r0 && view.bottom >= r1
        }
        sim.player.meter = meter
        let seen = 0
        for (let f = 0; f < 200 && col(sim) > GHOST.gear.col + 0.7; f++) {
          stepSim(sim, { ...IDLE, left: sprint || Math.abs(sim.player.vx) < 2.25, sprint })
          look(camera, sim)
          const all =
            sees(GHOST.shutter.col, GHOST.shutter.col + 1, doorwayTop, GHOST.ledge.row) &&
            sees(GHOST.gear.col, GHOST.gear.col + 1, GHOST.gear.row, GHOST.gear.row + 1) &&
            sees(GHOST.block.fromCol, GHOST.block.toCol + 1, GHOST.block.row, LANDING_ROW)
          seen = all ? seen + 1 : 0
        }
        return seen
      }

      it(`has shutter, gear and block wholly in the picture before he is under the gear, straight off the lift (${who})`, () => {
        for (const width of [960, 720]) for (const [pace, sprint, meter] of paces) {
          const camera = newCamera(width)
          const sim = arrive(0, (now) => look(camera, now))
          // The jump to the gear takes 24 frames more before he presses C. A full meter straight off the lift is the worst
          // case and hardly to be had there: the last jumps up to the landing are made standing. Measured: 8 frames.
          expect(seenOnTheWay(sim, camera, sprint, meter), `${width} wide, ${pace}`).toBeGreaterThanOrEqual(meter > 0 ? 8 : 15)
        }
      })

      it(`has them again when he comes back: from under the gear to the lift and in once more (${who})`, () => {
        for (const width of [960, 720]) for (const [pace, sprint, meter] of paces) {
          const camera = newCamera(width)
          const sim = arrive(0, (now) => look(camera, now))
          seenOnTheWay(sim, camera, false, 0)
          for (let f = 0; f < 200 && col(sim) < 55.5; f++) {
            stepSim(sim, { ...IDLE, right: true })
            look(camera, sim)
          }
          expect(col(sim)).toBeGreaterThanOrEqual(55.5)
          expect(seenOnTheWay(sim, camera, sprint, meter), `${width} wide, ${pace}`).toBeGreaterThanOrEqual(15)
        }
      })

      it(`and after a life lost: from the hall's flag up by the lift with the same camera (${who})`, () => {
        for (const width of [960, 720]) {
          const camera = newCamera(width)
          const sim = atFlag(2)
          // Somewhere else first, so that the view has to come back, and then a life is gone.
          for (let f = 0; f < 60; f++) look(camera, sim)
          const deaths = sim.deaths
          for (let f = 0; f < 60 && sim.deaths === deaths; f++) {
            sim.player.y = MAP.rows * TILE + 40
            stepSim(sim, IDLE)
          }
          expect(sim.deaths).toBe(deaths + 1)
          camera.resetShift()
          expect(Math.abs(col(sim) - FLAG.hall.col)).toBeLessThan(1.5)
          sim.power = h === SUPER_H ? 'super' : 'small'
          Object.assign(sim.player, { y: sim.player.y + sim.player.h - h, h })
          const step = (): void => look(camera, sim)
          follow(sim, go(sim, LIFTS.first.col - 3), 600, step)
          follow(sim, hopTo(sim, LIFTS.first.col + 1), 600, step)
          for (let ride = 0; ride < 4 && feet(sim) > BLOCK.row; ride++) follow(sim, firstLift(sim), 600, step)
          follow(sim, upFromBlock(sim), 300, step)
          expect(feet(sim)).toBe(LANDING_ROW)
          // Once more from the same moment at a full sprint, the worst case, as straight off the lift.
          const again = structuredClone(sim)
          const other = newCamera(width)
          Object.assign(other, camera)
          expect(seenOnTheWay(sim, camera, false, 0), `${width} wide`).toBeGreaterThanOrEqual(15)
          expect(seenOnTheWay(again, other, true, METER_MAX), `${width} wide, at a full sprint`).toBeGreaterThanOrEqual(8)
        }
      })
    }

    it('is the only gate with wall over a part of its box, in every level and every room: all others are drawn as they were', () => {
      const covered: string[] = []
      let doors = 0
      for (const level of [...LEVEL_CATALOGUE, ...TEST_ROOMS]) level.rows.forEach((line, r) => [...line].forEach((tile, c) => {
        if (tile !== 'D') return
        doors++
        for (let up = 1; up < DOOR_TILES_H; up++) if (level.rows[r - up]?.[c] === '#') covered.push(`${level.id} ${c},${r - up}`)
      }))
      expect(doors).toBeGreaterThan(20)
      expect(covered).toEqual([`1-4 ${GHOST.shutter.col},${GHOST.shutter.row - 2}`])
    })

    it('never comes down on him: he stands in the doorway as long as he likes', () => {
      for (const [who, h] of SIZES) for (const x of range(GHOST.shutter.col - 0.3, GHOST.shutter.col + 1.3, 0.2)) {
        const sim = standing(x, GHOST.ledge.row, h)
        sim.field.echoes.push({ x: GHOST.gear.col * TILE - 8, y: GHOST.gear.row * TILE, w: 32, h: 4, life: 20 })
        let shutOnHim = false
        for (let f = 0; f < 60; f++) {
          stepSim(sim, IDLE)
          const p = sim.player
          shutOnHim ||= !shutterOpen(sim) && p.x + PLAYER_W > GHOST.shutter.col * TILE && p.x < (GHOST.shutter.col + 1) * TILE && feet(sim) <= GHOST.ledge.row && feet(sim) > GHOST.shutter.row - 2
        }
        expect(shutOnHim, `${who} at ${x}`).toBe(false)
        expect(sim.deaths).toBe(0)
      }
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
      const sim = createSim(MAP, undefined, LEVEL_1_4_PROFILE.rules)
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

    it.each(SIZES)('does not work without the Echo, sprint and all, whatever the timing (%s)', (_, h) => {
      let highest = Infinity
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
      expect(proveDoorSealed(MAP, { kind: 'goal' }, LEVEL_1_4_PROFILE.rules)?.reason).toContain('no Echo-free input reaches it')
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

    it.each(SIZES)('is not to be had without the lift on one Echo: hardly ever does a spring from the Echo on the gear reach the gate (%s)', (_, h) => {
      let tries = 0
      let through = 0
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
      expect(tries).toBe(594)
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
      const sim = createSim(MAP, undefined, LEVEL_1_4_PROFILE.rules)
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
      expect(createSim(MAP, undefined, LEVEL_1_4_PROFILE.rules).superCheckpoint?.x).toBe(FLAG.press.col * TILE)
    })
  })

  describe('leaves nobody stuck', () => {
    /** From each spot he can end up on, by jumps alone, to the next one on the way. */
    const WAYS: readonly (readonly [string, number, number, number, number])[] = [
      ['the turtle’s bed, ahead', 25, GROUND_ROW, 27, GROUND_ROW - 1],
      ['the turtle’s bed, back', 19, GROUND_ROW, 17, GROUND_ROW - 3],
      ['the loft’s alcove', LOFT.fromCol + 1, LOFT.row, LOFT.kerbs[0], LOFT.row - 1],
      ['the beetle’s bed', LOFT.kerbs[1] - 1, LOFT.row, LOFT.kerbs[1], LOFT.row - 1],
      ['the loft’s edge', LOFT.toCol, LOFT.row, 51, GROUND_ROW],
      ['the block', 55, BLOCK.row, 55, LANDING_ROW + 3],
      ['the plank', 55, LANDING_ROW + 3, 54, LANDING_ROW],
      ['the ghost’s block, down', GHOST.block.fromCol, GHOST.block.row, 47, LANDING_ROW],
      ['the ledge behind the shutter', 50, GHOST.ledge.row, 54, GHOST.planks.row],
      ['the planks over it', 55, GHOST.planks.row, 54, PRESS_ROW],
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
      ['the ghost’s storey', 50, LANDING_ROW],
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

    it('has no way back over the mill with two Echoes either: its wall goes on over the picture', () => {
      /** Jump, Echo, down, up on it, jump, second Echo, and left off that one. How many of the tries get past the wall. */
      const over = (map: typeof MAP): number => {
        let past = 0
        for (const [, h] of SIZES) {
          for (const at of [60.5]) {
            for (const first of range(32, 36, 1)) {
              for (const second of range(13, 25, 3)) {
                const sim = createSim(map, undefined, LEVEL_1_4_PROFILE.rules)
                Object.assign(sim.player, { h, x: at * TILE - PLAYER_W / 2, y: TERRACE.row * TILE - h, grounded: true })
                sim.power = h === SUPER_H ? 'super' : 'small'
                let stage: 'jump' | 'down' | 'up' | 'off' = 'jump'
                let from = 0
                for (let f = 0; f < 420 && col(sim) > GATE.fromCol + 0.5; f++) {
                  const p = sim.player
                  const step: { -readonly [K in keyof SimInput]: SimInput[K] } = { ...IDLE }
                  const echo = sim.field.echoes[0]
                  const landed = p.grounded && !p.onPlatform
                  if (stage === 'down' && landed) stage = 'up'
                  if (stage === 'up' && p.grounded && p.onPlatform) {
                    stage = 'off'
                    from = f
                  }
                  if (stage === 'jump') {
                    Object.assign(step, { jump: true, jumpPressed: f === 0, echoPressed: f === first })
                    if (f === first) stage = 'down'
                  } else if (stage === 'down') step.right = true
                  else if (stage === 'up') {
                    if (echo === undefined) break
                    const away = (echo.x + 16) / TILE - col(sim)
                    const hop = landed && Math.abs(away) < 3
                    Object.assign(step, { right: away > 0.2, left: away < -0.2, jump: hop || !p.grounded, jumpPressed: hop })
                  } else Object.assign(step, { left: true, sprint: true, jump: f > from, jumpPressed: f === from + 1, echoPressed: f === from + second })
                  stepSim(sim, step)
                }
                if (col(sim) <= GATE.fromCol + 0.5) past++
              }
            }
          }
        }
        return past
      }
      expect(over(MAP), 'of 50 tries').toBe(0)
      // The control: a top row that ends there, as a ? block does, and the same tries get him over.
      expect(over(parseLevel([LEVEL_ROWS[0]!.replaceAll('#', '?'), ...LEVEL_ROWS.slice(1)]))).toBeGreaterThan(0)
    })

    it('has no way over the mill or the bell tower with one Echo at a full sprint', () => {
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

  it('teaches the press: nobody gets to the gear but under both presses, and the clean run rides all three lifts', () => {
    const ridden = new Set<number>()
    const watch = (sim: SimState): void => {
      const lift = Object.values(LIFTS).find(({ col: at }) => col(sim) > at && col(sim) < at + 2)
      if (lift !== undefined && sim.player.onPlatform && feet(sim) < lift.row) ridden.add(lift.col)
    }
    play(RUN, watch)
    expect([...ridden]).toEqual([LIFTS.first.col, LIFTS.second.col, LIFTS.last.col])
    // An Echo or two can stand in for a lift. Nothing stands in for a press: shut the room under either, and no
    // open cell leads from the start to the gear any more.
    const reaches = (shut: number | null): boolean => {
      const open = (c: number, r: number): boolean =>
        c >= 0 && c < MAP.cols && r >= 0 && r < MAP.rows && !isSolid(tileAt(MAP, c, r)) && !(c === GATE.fromCol && r >= GATE.fromRow && r <= GATE.toRow) &&
        !(c === shut && r > PRESS.frame.toRow && r < PRESS_ROW)
      const todo = [[3, GROUND_ROW - 1]]
      const seen = new Set<string>()
      for (const [c, r] of todo) {
        if (!open(c!, r!) || seen.has(`${c},${r}`)) continue
        seen.add(`${c},${r}`)
        todo.push([c! + 1, r!], [c! - 1, r!], [c!, r! + 1], [c!, r! - 1])
      }
      return seen.has(`${SWITCH.col},${SWITCH.row}`)
    }
    expect(reaches(null)).toBe(true)
    for (const at of PRESS.cols) expect(reaches(at), `past the press at col ${at}`).toBe(false)
    // With the pistons gone the same way ends on the hall's floor. That the block is out of reach from there is
    // swept in "the first lift".
    const still = createSim(MAP, undefined, LEVEL_1_4_PROFILE.rules)
    still.props.props = []
    const driver = createRouteDriver(LEVEL_1_4_ROUTE)
    for (let f = 0; f < 3000; f++) stepSim(still, driver.input(still))
    expect(still.goalReached).toBe(false)
    expect(feet(still)).toBe(GROUND_ROW)
  })

  describe('claims each flag on its own storey only', () => {
    it('leaves the flag before the presses alone from everywhere in the hall, and the hall’s from the storey over it', () => {
      const claimed: string[] = []
      let passed = 0
      for (const [flags, flag, from, to, row] of [[2, FLAG.press, 48, 53.5, GROUND_ROW], [1, FLAG.hall, 36.5, 40, PRESS_ROW]] as const) {
        for (const [who, h] of SIZES) {
          for (const at of range(from, to, 0.5)) {
            for (const dir of [-1, 0, 1]) {
              for (const echo of [-1, 12, 24, 36]) {
                const sim = atFlag(flags)
                Object.assign(sim.player, { h, x: at * TILE - PLAYER_W / 2, y: row * TILE - h, vx: 3 * dir, vy: 0, meter: METER_MAX, grounded: true })
                sim.power = h === SUPER_H ? 'super' : 'small'
                const before = sim.respawn.x
                for (let f = 0; f < 120; f++) {
                  stepSim(sim, { ...IDLE, left: dir < 0, right: dir > 0, sprint: true, jump: true, jumpPressed: f % 40 === 0, echoPressed: f === echo })
                  if (Math.abs(col(sim) - flag.col - 0.5) < 0.5) passed++
                }
                if (sim.respawn.x !== before) claimed.push(`flag ${flag.col} from ${at}, ${who}, dir ${dir}, Echo ${echo}`)
              }
            }
          }
        }
      }
      expect(claimed).toEqual([])
      expect(passed).toBeGreaterThan(1000)
    })

    it('has no other floor over the two outside, and a solid one under each flag', () => {
      for (const flag of Object.values(FLAG)) expect(isSolid(tileAt(MAP, flag.col, flag.row + 1)), `under ${flag.col}`).toBe(true)
      for (const flag of [FLAG.field, FLAG.terrace]) {
        for (let r = 0; r <= flag.row; r++) expect(isSolid(tileAt(MAP, flag.col, r)), `col ${flag.col}, row ${r}`).toBe(false)
      }
    })

    it('claims each from every jump past it, however high', () => {
      const wrong: string[] = []
      let over = 0
      for (const [flags, flag, from, row, dir] of [
        [0, FLAG.field, 9, GROUND_ROW - 1, 1], [0, FLAG.field, 13, GROUND_ROW - 2, 1], [1, FLAG.hall, 34.5, GROUND_ROW, 1], [2, FLAG.press, 55.5, PRESS_ROW, -1], [3, FLAG.terrace, 57.6, TERRACE.row, 1],
      ] as const) {
        for (const [who, h] of SIZES) {
          for (const vx of [0, 1.25, 2.25, 3]) {
            for (const echo of [-1, ...range(4, 40, 4)]) {
              const sim = atFlag(flags)
              Object.assign(sim.player, { h, x: from * TILE - PLAYER_W / 2, y: row * TILE - h, vx: vx * dir, vy: 0, meter: vx === 3 ? METER_MAX : 0, grounded: true })
              sim.power = h === SUPER_H ? 'super' : 'small'
              let past = false
              for (let f = 0; f < 150 && !(past && Math.abs(col(sim) - flag.col - 0.5) > 1); f++) {
                stepSim(sim, { ...IDLE, left: dir < 0, right: dir > 0, sprint: vx === 3, jump: true, jumpPressed: f === 0, echoPressed: f === echo })
                past ||= Math.abs(col(sim) - flag.col - 0.5) < 0.5
              }
              if (past) over++
              if (past && sim.respawn.x !== flag.col * TILE) wrong.push(`flag ${flag.col} from ${from} at ${vx}, ${who}, Echo ${echo}`)
            }
          }
        }
      }
      expect(wrong).toEqual([])
      expect(over).toBeGreaterThan(300)
    })
  })

  /** True when his box is in a solid tile. */
  function inside(sim: SimState): boolean {
    const p = sim.player
    for (const x of [p.x, p.x + PLAYER_W - 0.01]) for (const y of [p.y, p.y + p.h - 0.01]) if (isSolid(tileAt(MAP, Math.floor(x / TILE), Math.floor(y / TILE)))) return true
    return false
  }
  /** Every floor he can come to rest on inside. From each there is a way on: "leaves nobody stuck". */
  const FLOORS: readonly (readonly [string, number, number, number])[] = [
    ['the turtle’s bed', PEN.fromCol, PEN.toCol, GROUND_ROW], ['before the door', 27, 35, GROUND_ROW], ['the kerb in the field', 27, 29, GROUND_ROW - 1], ['the hall', 36, 53, GROUND_ROW], ['the millstones', 43, 46, GROUND_ROW - 1],
    ['the loft', LOFT.fromCol, LOFT.toCol, LOFT.row], ['the loft’s kerbs', 44, 48, LOFT.row - 1], ['the loft’s wall', 40, 40, LOFT.row - 2],
    ['the block', BLOCK.fromCol, BLOCK.toCol, BLOCK.row], ['the plank', 55, 56, LANDING_ROW + 3],
    ['the ghost’s storey', GHOST.block.toCol + 1, GHOST.toCol, LANDING_ROW], ['the ghost’s block', GHOST.block.fromCol, GHOST.block.toCol, GHOST.block.row], ['the low step under it', GHOST.niche.fromCol, GHOST.niche.toCol, GHOST.niche.toRow + 1],
    ['the ledge behind the shutter', GHOST.ledge.fromCol, GHOST.ledge.toCol, GHOST.ledge.row], ['the planks over it', GHOST.planks.fromCol, GHOST.planks.toCol, GHOST.planks.row], ['the press storey', 36, 56, PRESS_ROW],
    ['the step', STEP.fromCol, STEP.toCol, STEP.row], ['the gear storey', 44, 56, GEAR_ROW], ['the gateway and the terrace', GATE.fromCol, TERRACE.toCol, TERRACE.row],
    ['the balcony', BALCONY.fromCol, BALCONY.toCol, BALCONY.row],
  ]
  function atRest(sim: SimState): boolean {
    const over = (c0: number, c1: number): boolean => sim.player.x + PLAYER_W > c0 * TILE && sim.player.x < (c1 + 1) * TILE
    if (FLOORS.some(([, c0, c1, row]) => feet(sim) === row && over(c0, c1))) return true
    // Or on a piston's head, somewhere in its stroke.
    if (Object.values(LIFTS).some((lift) => over(lift.col, lift.col + 1) && feet(sim) <= lift.row && feet(sim) >= lift.row - 2)) return true
    return PRESS.cols.some((at) => over(at, at + 1) && sim.player.grounded && feet(sim) < PRESS_ROW)
  }

  describe('is never shut in by an Echo', () => {
    const STOREYS = [
      { name: 'in the hall', flags: 2, from: 37, to: 53.5, row: (at: number): number => (at > 42.6 && at < 47.4 ? GROUND_ROW - 1 : GROUND_ROW) },
      { name: 'in the ghost’s storey', flags: 2, from: GHOST.block.toCol + 1.6, to: 56.4, row: (): number => LANDING_ROW },
      { name: 'on the ledge behind the shutter', flags: 3, from: GHOST.ledge.fromCol + 0.6, to: 56.4, row: (): number => GHOST.ledge.row },
      { name: 'on the press storey', flags: 3, from: 36.6, to: 56.4, row: (): number => PRESS_ROW },
      { name: 'on the gear storey', flags: 3, from: 44.4, to: 56.4, row: (): number => GEAR_ROW },
    ] as const
    // A jump from every tile, for every other Echo half a tile on, with the Echo at every one of its first 44 frames, then on, back or straight
    // down, then no key until the Echo is gone. The pistons' clock moves on seven frames from try to try, so all
    // its moments come up, but not each with every Echo. A try ends with a life lost.
    for (const storey of STOREYS) {
      for (const [who, h] of SIZES) {
        for (const [pace, vx] of [['standing', 0], ['walking', 2.25], ['walking back', -2.25], ['sprinting', 3], ['sprinting back', -3]] as const) {
          for (const third of [0, 1, 2]) {
            it(`${storey.name}, ${who}, ${pace}, Echo in every third frame from ${third + 1}`, () => {
              const faults: string[] = []
              let tries = 0
              for (let start = storey.from; start + 0.5 <= storey.to; start++) {
                for (let echo = third + 1; echo <= 44; echo += 3) {
                  const at = start + (echo % 2) / 2
                  const then = (tries % 3) - 1
                  tries++
                  const sprint = Math.abs(vx) === 3
                  const sim = atFlag(storey.flags)
                  const back = sim.respawn.x
                  sim.enemies.enemies.length = 0
                  Object.assign(sim.player, { h, x: at * TILE - PLAYER_W / 2, y: storey.row(at) * TILE - h, vx, vy: 0, meter: sprint ? METER_MAX : 0, grounded: true })
                  sim.power = h === SUPER_H ? 'super' : 'small'
                  sim.frames = (tries * 7) % 120
                  let stuck = false
                  const step = (input: SimInput): void => {
                    if (sim.deaths > 0) return
                    stepSim(sim, input)
                    stuck ||= inside(sim)
                  }
                  for (let f = 0; f <= echo; f++) step({ ...IDLE, right: vx > 0, left: vx < 0, sprint, jump: true, jumpPressed: f === 0, echoPressed: f === echo })
                  for (let f = 0; f < 60; f++) step({ ...IDLE, right: then > 0, left: then < 0, sprint, jump: f < 30 })
                  for (let f = 0; f < ECHO_LIFE_F || (f < 2 * ECHO_LIFE_F && !sim.player.grounded); f++) step(IDLE)
                  const what = `${at}, Echo ${echo}, then ${then}`
                  if (stuck) faults.push(`${what}: inside a solid`)
                  if (sim.deaths > 0 ? sim.player.x !== back : !atRest(sim)) faults.push(`${what}: at ${col(sim)}, ${feet(sim)} after ${sim.deaths} deaths`)
                }
              }
              expect(faults).toEqual([])
              expect(tries).toBeGreaterThan(storey.to - storey.from > 9.9 ? 150 : 100)
            })
          }
        }
      }
    }

    // At rest is not yet on his way. In the ghost's storey and on its ledge the try goes on: only an Echo that was
    // really left and has faded counts, and from where he then stands, or starts again, he gets up to the presses.
    for (const [place, from, row] of [['the ghost’s storey', GHOST.block.toCol + 1.6, LANDING_ROW], ['the ledge behind the shutter', GHOST.ledge.fromCol + 0.6, GHOST.ledge.row]] as const) {
      for (const [who, h] of SIZES) for (const vx of [0, 2.25, -2.25, 3, -3]) for (const third of [0, 1, 2]) {
        it(`gets on to the presses from ${place} after an Echo that has faded (${who}, speed ${vx}, Echo in every third frame from ${third + 1})`, () => {
          const faults: string[] = []
          let faded = 0
          for (let start = from; start + 0.5 <= 56.4; start += 2) for (let echo = third + 1; echo <= 44; echo += 3) {
            const at = start + (echo % 2) / 2
            const then = (echo % 3) - 1
            const sprint = Math.abs(vx) === 3
            const sim = atFlag(2)
            Object.assign(sim.player, { h, x: at * TILE - PLAYER_W / 2, y: row * TILE - h, vx, vy: 0, meter: sprint ? METER_MAX : 0, grounded: true })
            sim.power = h === SUPER_H ? 'super' : 'small'
            for (let f = 0; f <= echo; f++) stepSim(sim, { ...IDLE, right: vx > 0, left: vx < 0, sprint, jump: true, jumpPressed: f === 0, echoPressed: f === echo })
            if (sim.field.echoes.length === 0) continue
            for (let f = 0; f < 60; f++) stepSim(sim, { ...IDLE, right: then > 0, left: then < 0, sprint, jump: f < 30 })
            for (let f = 0; f < 2 * ECHO_LIFE_F && (sim.field.echoes.length > 0 || !sim.player.grounded); f++) stepSim(sim, IDLE)
            expect(sim.field.echoes, `${at}, Echo ${echo}: it has really gone`).toHaveLength(0)
            faded++
            const rest = `${col(sim).toFixed(1)}, ${feet(sim)}`
            const next = onward(sim)
            // The whole way round again, from the floor by the gear, is the longest. Measured: 528 frames.
            for (let f = 0; f < 560 && !(sim.player.grounded && feet(sim) === PRESS_ROW); f++) stepSim(sim, next.next().value ?? IDLE)
            if (!(sim.player.grounded && feet(sim) === PRESS_ROW)) faults.push(`${at}, Echo ${echo}, then ${then}: rests at ${rest}, ends at ${col(sim).toFixed(1)}, ${feet(sim)}`)
          }
          expect(faults).toEqual([])
          expect(faded).toBeGreaterThanOrEqual(20)
        })
      }
    }

    it.each(SIZES.flatMap(([who, h]) => [GHOST.niche.fromCol, GHOST.niche.toCol].map((at) => [who, at, h] as const)))('nor on the low step under the ghost’s block: from anywhere on it he goes on to the presses, after an Echo or without one (%s, column %s)', (_, at, h) => {
      const faults: string[] = []
      let left = 0
      for (let x = at * TILE; x < (at + 1) * TILE; x++) for (let echo = 0; echo <= 40; echo += 4) {
        const sim = atFlag(2)
        Object.assign(sim.player, { h, x, y: (GHOST.niche.toRow + 1) * TILE - h, vx: 0, vy: 0, grounded: true })
        sim.power = h === SUPER_H ? 'super' : 'small'
        for (let f = 0; f <= echo; f++) stepSim(sim, { ...IDLE, jump: echo > 0, jumpPressed: echo > 0 && f === 0, echoPressed: echo > 0 && f === echo })
        if (sim.field.echoes.length > 0) left++
        for (let f = 0; f < 2 * ECHO_LIFE_F && (sim.field.echoes.length > 0 || !sim.player.grounded); f++) stepSim(sim, IDLE)
        const next = onward(sim)
        for (let f = 0; f < 560 && !(sim.player.grounded && feet(sim) === PRESS_ROW); f++) stepSim(sim, next.next().value ?? IDLE)
        if (!(sim.player.grounded && feet(sim) === PRESS_ROW)) faults.push(`x ${x}, Echo ${echo}: ends at ${col(sim).toFixed(1)}, ${feet(sim)}`)
      }
      expect(faults).toEqual([])
      expect(left).toBeGreaterThan(10)
    })

    it.each(SIZES.flatMap(([who, h]) => [-2.25, 0, 2.25].flatMap((vx) => [1, 21].map((from) => [who, vx, from, h] as const))))('nor by the gate, at whatever frame it comes down on him or before him (%s, at %s, Echo with %s or up to 19 more frames left)', (_, vx, from, h) => {
      const faults: string[] = []
      let shut = 0
      for (const x of range(56.5, 59.5, 0.25)) {
        for (let life = from; life < from + 20; life++) {
          const sim = standing(x, x < GATE.fromCol + 0.4 ? TERRACE.row - 0.5 : TERRACE.row, h)
          sim.player.vx = vx
          sim.field.echoes.push({ x: SWITCH.col * TILE, y: SWITCH.row * TILE + 4, w: 32, h: 4, life })
          for (let f = 0; f < 60; f++) {
            stepSim(sim, { ...IDLE, left: vx < 0, right: vx > 0 })
            if (gateOpen(sim)) continue
            shut++
            const p = sim.player
            if (p.x + PLAYER_W > GATE.fromCol * TILE && p.x < (GATE.toCol + 1) * TILE && feet(sim) > GATE.fromRow && p.y < TERRACE.row * TILE) faults.push(`from ${x} at ${vx}, ${life} frames left: shut on him`)
          }
          // Wherever that left him, one of the two ways is open.
          const wasIn = col(sim)
          for (let f = 0; f < 60; f++) stepSim(sim, { ...IDLE, right: true })
          const out = col(sim) > TERRACE.fromCol
          for (let f = 0; f < 120; f++) stepSim(sim, { ...IDLE, left: true })
          const down = feet(sim) > TERRACE.row
          if (sim.deaths > 0 || !(out || down)) faults.push(`from ${x} at ${vx}, ${life} frames left: ${wasIn}`)
        }
      }
      expect(faults).toEqual([])
      expect(shut, 'the gate did come down').toBeGreaterThan(250)
    })
  })

  describe('lets him through a press, back out, or takes one life, at every frame of its two seconds', () => {
    // From the right he walks or runs at it blindly, or stops under it for a second; once with the rod free and
    // once with an Echo in its stroke that holds it at a quarter, half and three quarters of its way.
    for (const at of PRESS.cols) {
      for (const [who, h] of SIZES) {
        for (const held of [undefined, 12, 24, 36]) {
          it(`the one at col ${at}, ${who}, ${held === undefined ? 'the rod free' : `held ${held} px out`}`, () => {
            const faults: string[] = []
            const ends = { through: 0, life: 0 }
            for (let start = 0; start < 120; start++) {
              for (const [sprint, stop] of [[false, false], [true, false], [false, true]] as const) {
                const sim = atFlag(3)
                Object.assign(sim.player, { h, x: (at + 2.6) * TILE - PLAYER_W / 2, y: PRESS_ROW * TILE - h, vx: 0, vy: 0, meter: sprint ? METER_MAX : 0, grounded: true })
                sim.power = h === SUPER_H ? 'super' : 'small'
                sim.frames = start
                const rod = pistonAt(sim, at)
                if (held !== undefined) sim.field.echoes.push({ x: at * TILE, y: rod.y - held - 4, w: 32, h: 4, life: ECHO_LIFE_F })
                let stuck = false
                let waited = 0
                for (let f = 0; f < 400 && sim.deaths === 0 && col(sim) > at - 0.6; f++) {
                  const wait = stop && col(sim) < at + 1.2 && waited < 60
                  if (wait) waited++
                  stepSim(sim, { ...IDLE, left: !wait, sprint })
                  stuck ||= inside(sim)
                }
                const back = sim.deaths === 1 && sim.player.x === FLAG.press.col * TILE
                const through = sim.deaths === 0 && col(sim) <= at - 0.6
                if (back) ends.life++
                if (through) ends.through++
                if (stuck || !(back || through)) faults.push(`frame ${start}, sprint ${sprint}, stop ${stop}: at ${col(sim)}, ${feet(sim)}, inside ${stuck}`)
              }
            }
            expect(faults).toEqual([])
            expect(ends.through).toBeGreaterThan(100)
          })
        }
      }
    }
  })

  it('ends no section early or at zero: not by steps back at the door, at the block or on the press storey', () => {
    const times = (route: Parameters<typeof createRouteDriver>[0]): { splits: (number | null)[]; frames: number } => {
      const sim = createSim(MAP, undefined, LEVEL_1_4_PROFILE.rules)
      const driver = createRouteDriver(route)
      const bounds = LEVEL_META.sectionBounds
      const splits: (number | null)[] = bounds.map(() => null)
      for (let f = 0; f < 4000 && !sim.goalReached && sim.deaths === 0; f++) {
        const x = sim.player.x
        stepSim(sim, driver.input(sim))
        recordSplits(splits, bounds, x, sim.player.x, sim.frames)
        if (feet(sim) > LANDING_ROW + 3 && col(sim) < BLOCK.fromCol) expect(splits[1], 'still in the hall').toBeNull()
        if (feet(sim) >= GEAR_ROW) expect(splits[2], 'still inside').toBeNull()
      }
      expect(sim.goalReached).toBe(true)
      return { splits, frames: sim.frames }
    }
    const to = (x: number): (typeof LEVEL_1_4_ROUTE)[number] => ({ dir: 'right', x: x * TILE, stop: true, end: 'stop' })
    const hall = LEVEL_1_4_ROUTE.findIndex((move) => move.x === 670)
    const landing = LEVEL_1_4_ROUTE.findIndex((move) => move.dir === 'left')
    const routes = {
      straight: LEVEL_1_4_ROUTE,
      'in and out of the door': [...LEVEL_1_4_ROUTE.slice(0, hall), to(35.5), to(31), to(35.5), to(31), ...LEVEL_1_4_ROUTE.slice(hall)],
      'to and fro on the landing': [...LEVEL_1_4_ROUTE.slice(0, landing), to(52.6), to(55.5), to(52.6), to(55.5), ...LEVEL_1_4_ROUTE.slice(landing)],
    }
    for (const [name, route] of Object.entries(routes)) {
      const { splits, frames } = times(route)
      const marks = [0, ...splits, frames]
      for (let i = 1; i < marks.length; i++) expect(marks[i]! - marks[i - 1]!, `${name}, section ${i}`).toBeGreaterThan(60)
    }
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
    // It is the world's second way to 1-S. What the shell does with it (`main.ts`) is tested in `completion.test.ts`.
    expect(tileAt(MAP, LOFT.fromCol, LOFT.row - 1)).toBe('X')
    expect(levelHasSecretExit(LEVEL_CATALOGUE.find((level) => level.id === '1-4')!)).toBe(true)
  })

  it('has a mushroom before the mill that stays where it falls, and gives it to whoever hits the block', () => {
    const sim = standing(14.5, GROUND_ROW - 2)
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
    // Each chain runs from its gear to its gate, and the last gate lights the way it opens.
    const chains = kit.chains ?? []
    expect(chains).toHaveLength(2)
    for (const chain of chains) {
      expect(tileAt(MAP, Math.floor(chain.points[0][0]), chain.points[0][1])).toBe('s')
      expect(tileAt(MAP, chain.door.col, chain.door.row)).toBe('D')
    }
    expect(kit.gateGuide?.door).toEqual(chains[1].door)
  })
})
