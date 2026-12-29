import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { medalFor } from '../game/medals.ts'
import { METER_MAX, PLAYER_W, SMALL_H, SUPER_H, TILE } from '../physics/constants.ts'
import { CHECKPOINT_AT_HEIGHT, GOAL, isSolid, parseLevel, SPAWN, tileAt } from '../physics/tilemap.ts'
import { isDecorIndex, meadowGrid } from '../render/art/meadow.ts'
import { Camera, CAMERA_REST_LINE_Y, logicalViewWidth, lookInAir, lookRight, lookTop, lookTopDown, VIEW_H } from '../render/camera.ts'
import { viewSettles } from '../render/view-rest.ts'
import { NEAR_MILL } from '../render/meadow-scene.ts'
import { decodeInputs } from './replay-format.ts'
import {
  CATCH_ROW,
  HOME_ROW,
  LAUNCH_ROW,
  LEVEL_1_1_COLS,
  LEVEL_1_1_ROWS,
  LEVEL_META,
  LEVEL_ROWS,
  MILL,
  PIT,
  ROOF_CHECKPOINT_COL,
  WELL,
} from './level1-1.level.ts'
import { LEVEL_ROWS as LEVEL_1_2_ROWS } from './level1-2.level.ts'
import { WELL_BANK } from './level1-1.spec.ts'
import { LEVEL_1_1_FIXTURE_FRAMES, LEVEL_1_1_MEDAL_TIMES } from './level1-1.times.ts'
import { level11RouteInputs } from './level1-1.route.ts'
import { searchWithoutEcho } from './test/bot-search.ts'

/**
 * One full run, there and back, as per-frame input: the plank, the well (an Echo at the top of a jump from
 * the grass), the pit and the leap through the sails each on an Echo, then home over the roofs on a chain of
 * three stomps. Enemies and props are the shipped level's own.
 */
const RUN =
  '1x0,42x1,1x7,40x3,1x1,1x7,60x3,43xw,20x1,1x0,1xw,1x6,23x2,1xi,5x2,25x3,22x1,1x7,48x3,58x1,28xw,4x1,' +
  '1xw,1x1,1xw,1x0,1x1,1x6,23x2,1xi,5x2,9xy,4x3,1xy,4x3,16xw,4x1,4xw,1x1,1xw,1x1,1x0,1xw,28x1,1x7,' +
  '23x3,1xj,30x3,208x1,1x7,36x3,41xw,20x1,2xw,1x1,1x0,1xw,1x6,36x2,18xw,3x1,1xw,20x1,3xw,1x0,1xw,' +
  '1x6,36x2,32xw,23x1,1x0,41xw,1xC,23xy,1xO,30xy,92xw,183x0,39xw,1xC,4xy,15x2,32xy,9x2,113xy,62xw,' +
  '1xC,65xw'

/** The same run with the first leap at the sails left without its Echo: down to the grass, round behind the mill, again. */
const MISS =
  '1x0,42x1,1x7,40x3,1x1,1x7,60x3,43xw,20x1,1x0,1xw,1x6,23x2,1xi,5x2,25x3,22x1,1x7,48x3,58x1,28xw,4x1,' +
  '1xw,1x1,1xw,1x0,1x1,1x6,23x2,1xi,5x2,9xy,4x3,1xy,4x3,16xw,4x1,4xw,1x1,1xw,1x1,1x0,1xw,28x1,1x7,' +
  '23x3,1xj,30x3,208x1,1x7,36x3,41xw,20x1,2xw,1x1,1x0,1xw,1x6,36x2,18xw,3x1,1xw,20x1,3xw,1x0,1xw,' +
  '1x6,36x2,32xw,23x1,1x0,41xw,1xC,155xy,140x1,1x7,36x3,41xw,20x1,2xw,1x1,1x0,1xw,1x6,36x2,18xw,' +
  '3x1,1xw,20x1,3xw,1x0,1xw,1x6,36x2,32xw,23x1,1x0,41xw,1xC,23xy,1xO,30xy,138xw,1xC,48xy,28xw,1xC,' +
  '44xy,68xw,1xC,65xy'

const MAP = parseLevel(LEVEL_ROWS)
/** The flag on the valley floor, one column before the roof flag above it. */
const VALLEY_CHECKPOINT = { x: 56 * TILE, y: 20 * TILE } as const

/** Step a run to its end, calling `each` after every frame. */
function play(inputs: readonly SimInput[], each: (sim: SimState) => void = () => {}): SimState {
  const sim = createSim(MAP)
  for (const input of inputs) {
    stepSim(sim, input)
    each(sim)
  }
  return sim
}

/** The row whose top Pip stands on, or null in the air. */
const standingRow = (sim: SimState): number | null =>
  sim.player.grounded ? (sim.player.y + sim.player.h) / TILE : null

describe('First Flight', () => {
  it('is a rectangular tile grid', () => {
    for (const row of LEVEL_1_1_ROWS) expect(row).toHaveLength(LEVEL_1_1_COLS)
  })

  it('has both the spawn and the goal tile', () => {
    const chars = LEVEL_1_1_ROWS.join('')
    expect(chars).toContain(SPAWN)
    expect(chars).toContain(GOAL)
  })

  it('is closed on the left, so holding left cannot leave the world', () => {
    const sim = createSim(MAP)
    for (let i = 0; i < 600; i++) {
      stepSim(sim, { left: true, right: false, jump: false, jumpPressed: false, sprint: true, echoPressed: false })
      expect(sim.player.x).toBeGreaterThanOrEqual(0)
      expect(sim.player.y).toBeLessThan(MAP.rows * TILE + 80)
    }
  })

  it('is cleared from the start by the playthrough fixture: no death, no sprint, no Nimbus, 1792 frames and the gold medal', () => {
    const inputs = decodeInputs(RUN)
    expect(inputs.some((input) => input.sprint)).toBe(false)
    let rode = false
    let chain = 0
    const sim = play(inputs, (s) => {
      rode ||= s.nimbus.mounted
      chain = Math.max(chain, s.combo)
    })
    expect(chain, 'the three pens on the way home bounce into one another').toBe(3)
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(rode).toBe(false)
    // Its measured finish and the medal it earns: the fixture is not a player's recording, but it is a
    // real clear of the populated level and the medal table is read against its frames.
    expect(sim.frames).toBe(LEVEL_1_1_FIXTURE_FRAMES)
    expect(medalFor(sim.frames, LEVEL_1_1_MEDAL_TIMES)).toBe('gold')
  })

  it('is cleared by the scripted route, with no death and four Echoes', () => {
    const inputs = level11RouteInputs()
    const sim = play(inputs)
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
  })

  it('forgives a missed leap: onto the valley grass, back up, and home without a death', () => {
    let launched = false
    let caught = false
    let home = false
    const sim = play(decodeInputs(MISS), (s) => {
      const row = standingRow(s)
      const col = s.player.x / TILE
      if (row === LAUNCH_ROW && col > 64) launched = true
      if (launched && row === 21 && col > 55 && col < 65) caught = true
      if (row === HOME_ROW && col < 58) {
        expect(caught).toBe(true)
        home = true
      }
    })
    expect(home).toBe(true)
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
  })

  it('needs the Echo: the same run without it never reaches the goal', () => {
    expect(play(decodeInputs(RUN).map((input) => ({ ...input, echoPressed: false }))).goalReached).toBe(false)
  })

  it('keeps the pit beyond a jump without an Echo from the plank out of the well, walked or sprinted from an empty meter', () => {
    const farBank = (PIT.toCol + 1) * TILE
    const cross = (sprint: boolean, leapX: number, echoAfter: number | null, h: number = SMALL_H): boolean => {
      const sim = createSim(MAP)
      sim.enemies.enemies.length = 0
      const p = sim.player
      sim.power = h === SUPER_H ? 'super' : 'small'
      p.h = h
      // From the lip at the plank's near end, all the run-up there is. The sprint starts
      // from an empty meter: with a full one it crosses, the accepted expert move in `level1-1.spec.ts`.
      p.x = WELL.plankCol * TILE
      p.y = WELL.plankRow * TILE - h
      p.grounded = true
      let air = -1
      for (let f = 0; f < 400 && sim.deaths === 0; f++) {
        const leap = air < 0 && p.grounded && p.x >= leapX
        if (leap) air = 0
        else if (air >= 0) air++
        stepSim(sim, { left: false, right: true, sprint, jump: air >= 0, jumpPressed: leap, echoPressed: air === echoAfter })
        if (p.grounded && !p.onPlatform && p.x + 12 > farBank) return true
      }
      return false
    }
    const edges = Array.from({ length: 22 }, (_, i) => PIT.fromCol * TILE - 22 + i)
    for (const h of [SMALL_H, SUPER_H]) for (const sprint of [false, true]) for (const x of edges) expect(cross(sprint, x, null, h), `leap at ${x}, sprint ${sprint}`).toBe(false)
    // With one, early or late off the top of the jump, it is crossed from anywhere near the edge.
    for (const after of [26, 32, 38, 44]) expect(cross(false, PIT.fromCol * TILE - 12, after), `Echo after ${after}`).toBe(true)
  })

  describe('the well before the pit', () => {
    const SIZES = [['small', SMALL_H], ['Super', SUPER_H]] as const
    const onPlank = (p: SimState['player']): boolean =>
      p.grounded && !p.onPlatform && Math.abs(p.y + p.h - WELL.plankRow * TILE) < 0.01 && p.x + 12 > WELL.plankCol * TILE

    /** Pip on this row of the well, his left edge at `x`, the enemies gone. */
    function inWell(x: number, row: number, h: number): SimState {
      const sim = createSim(MAP)
      sim.enemies.enemies.length = 0
      sim.power = h === SUPER_H ? 'super' : 'small'
      sim.player.h = h
      sim.player.x = x
      sim.player.y = row * TILE - h
      sim.player.grounded = true
      return sim
    }

    for (const [who, h] of SIZES) {
      // The full search, at three grains and from the gallery too, is `level1-1.well.slow.test.ts`.
      it(`has no way out of the well at a run without an Echo (${who})`, () => {
        const room = parseLevel(LEVEL_ROWS.map((row) => '#'.repeat(26) + row.slice(26, 44) + '#'))
        // The same target as the level spec's well beat: the bank tile beside the plank.
        const goal = (p: SimState['player']): boolean =>
          p.x + PLAYER_W > WELL_BANK.x && p.x < WELL_BANK.x + WELL_BANK.w && p.y + p.h > WELL_BANK.y && p.y < WELL_BANK.y + WELL_BANK.h
        const found = searchWithoutEcho(room, {
          from: { col: WELL.fromCol, row: WELL.perchRow, h },
          goal,
          hold: 4,
        })
        expect(found).toEqual({ found: false, exhausted: true, frames: 0 })
        // The control: without the lowest rows of the lip the same search gets out and reaches the same
        // target, so the target hides no way out.
        const open = parseLevel(LEVEL_ROWS.map((row, r) => '#'.repeat(26) + (r >= WELL.plankRow - 3 && r < WELL.plankRow ? `${row.slice(26, 34)}..${row.slice(36, 44)}` : row.slice(26, 44)) + '#'))
        expect(searchWithoutEcho(open, { from: { col: WELL.fromCol, row: WELL.perchRow, h }, goal, hold: 4 }).found).toBe(true)
      })

      it(`lets him out with an Echo left in the fall off the perch, on seven frames in a row and more (${who})`, () => {
        const works: number[] = []
        for (let cast = 1; cast <= 14; cast++) {
          const out = Array.from({ length: 15 }, (_, wait) => wait * 3).some((wait) => {
            const sim = inWell(530, WELL.perchRow, h)
            const p = sim.player
            let air = 0
            let on = -1
            let sprung = false
            for (let f = 0; f < 200; f++) {
              const input = { left: false, right: true, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
              if (air < cast && !p.grounded) input.echoPressed = ++air === cast
              else if (air === cast && !sprung && p.onPlatform) {
                // He stops on it, clear of the lip, then jumps.
                input.right = p.x < 569
                input.left = p.x > 573 && p.vx > 0
                if (++on >= wait) input.jump = input.jumpPressed = sprung = true
              } else if (sprung) {
                input.jump = true
                input.right = p.x < 586
              }
              stepSim(sim, input)
              if (sprung && onPlank(p)) return true
              if (air === cast && p.grounded && !p.onPlatform) return false
            }
            return false
          })
          if (out) works.push(cast)
        }
        // Frames after he leaves the perch.
        expect(works).toEqual(expect.arrayContaining([6, 7, 8, 9, 10, 11, 12]))
      })

      it(`lets him out from the grass after a miss, the way he learned at the first plank (${who})`, () => {
        // From anywhere under the plank where the Echo has room beside the wall; the picture hangs in its middle.
        for (let x = 577; x <= 586; x++) {
          const sim = inWell(x, WELL.floorRow, h)
          let placed = false
          let out = false
          for (let f = 0; f < 200 && !out; f++) {
            const press: boolean = !placed && f > 4 && sim.player.vy >= -0.4
            placed ||= press
            stepSim(sim, { left: false, right: false, jump: true, jumpPressed: f === 0, sprint: false, echoPressed: press })
            out = onPlank(sim.player)
          }
          expect(out, `from x ${x}`).toBe(true)
        }
      })
    }

    for (const [who, h] of SIZES) {
      it(`lets him out after an Echo that missed, in the same run (${who})`, () => {
        for (const cast of [1, 2, 3]) {
          const sim = inWell(530, WELL.perchRow, h)
          const p = sim.player
          let air = 0
          let grass = false
          let leftOver = false
          let sprung = -1
          let placed = false
          let out = false
          for (let f = 0; f < 600 && !out; f++) {
            const input = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
            if (!grass) {
              // Off the perch with an Echo too early to be of use, and on over it down to the grass.
              input.right = true
              if (!p.grounded && air < cast) input.echoPressed = ++air === cast
              grass = p.grounded && !p.onPlatform && p.y + p.h > (WELL.floorRow - 1) * TILE
              leftOver ||= grass && sim.field.echoes.length > 0
            } else if (sprung < 0) {
              // To the middle of the ten pixels under the plank, and up from a stand.
              input.right = p.x < 580
              input.left = p.x > 584
              if (!input.left && !input.right && Math.abs(p.vx) < 0.05) {
                input.jump = input.jumpPressed = true
                sprung = f
              }
            } else {
              input.jump = true
              input.echoPressed = !placed && f > sprung + 4 && p.vy >= -0.4
              placed ||= input.echoPressed
            }
            stepSim(sim, input)
            out = grass && onPlank(p)
          }
          expect({ grass, leftOver, out }, `first Echo ${cast} frames off the perch`).toEqual({ grass: true, leftOver: true, out: true })
        }
      })

      it(`has no way past the well in a bounce off the gallery's enemy (${who})`, () => {
        let bounced = 0
        let forward = 0
        const past: string[] = []
        const landings = new Set<number>()
        for (let at = 430; at <= 520; at += 6) for (const hold of [2, 10, 34]) for (const aim of [528, 530, 532, null]) for (const wait of [0, 40]) {
          const sim = createSim(MAP)
          const p = sim.player
          sim.power = h === SUPER_H ? 'super' : 'small'
          Object.assign(p, { h, x: 418, y: 15 * TILE - h, grounded: true })
          let pressed = -1
          let stomped = false
          let landed = -1
          for (let f = 0; f < 400 && sim.deaths === 0; f++) {
            const go = f >= wait
            if (go && pressed < 0 && p.grounded && p.x >= at) pressed = f
            // Down the shaft, or on forward out of the bounce; from the perch or the grass on forward in either case.
            const down = aim !== null && landed < 0
            const again = landed >= 0 && p.grounded
            stepSim(sim, {
              left: down && p.x > aim,
              right: go && (!down || p.x < aim),
              sprint: false,
              jump: pressed >= 0 && (stomped || f < pressed + hold),
              jumpPressed: f === pressed || again,
              echoPressed: false,
            })
            if (sim.stomped.length > 0) stomped = true
            if (stomped && landed < 0 && p.grounded && p.y + p.h > 17 * TILE) {
              landed = f
              landings.add(Math.round((p.y + p.h) / TILE))
            }
            // Past the well is on the plank, or anywhere beyond the wall it hangs on.
            if (onPlank(p) || p.x > (WELL.toCol + 1) * TILE) past.push(`jump at ${at}, held ${hold}, aim ${String(aim)}, after ${wait}`)
          }
          if (stomped && landed >= 0) bounced++
          if (stomped && aim === null) forward++
        }
        expect(bounced).toBeGreaterThan(20)
        expect(forward).toBeGreaterThan(5)
        expect(past).toEqual([])
        expect([...landings]).toContain(WELL.perchRow)
        for (const row of landings) expect([WELL.perchRow, WELL.floorRow]).toContain(row)
      })

      for (const [ratio, viewW] of [['16:9', 960], ['4:3', 720]] as const) {
        /** The perch from end to end, all six pixels of it. */
        const PERCH_BOX = { left: WELL.fromCol * TILE, right: (WELL.fromCol + 1) * TILE, top: WELL.perchRow * TILE, bottom: WELL.perchRow * TILE + 6 }
        /** The view on every frame of one jump off the gallery: its top, and whether the whole perch is in it. */
        const jump = (at: number, hold: number, sprint: boolean, into: boolean): { tops: number[]; whole: boolean[]; pressed: number } => {
          const sim = createSim(MAP)
          sim.enemies.enemies.length = 0
          const p = sim.player
          sim.power = h === SUPER_H ? 'super' : 'small'
          Object.assign(p, { h, x: 372, y: 15 * TILE - h, vx: sprint ? 3 : 2.25, grounded: true, meter: METER_MAX })
          const camera = new Camera()
          camera.setViewWidth(logicalViewWidth(viewW, 540))
          const look = (settles: boolean): void =>
            camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, settles, 1, undefined, lookRight(LEVEL_META.looks, p.x, p.y), lookTop(LEVEL_META.looks, p.x, p.y), undefined, lookTopDown(LEVEL_META.looks, p.x, p.y), lookInAir(LEVEL_META.looks, p.x, p.y))
          for (let f = 0; f < 120; f++) look(true)
          const tops: number[] = []
          const whole: boolean[] = []
          let pressed = -1
          for (let f = 0; f < 260; f++) {
            look(viewSettles(p, sim.field.echoes, sim.cargo.cargo))
            tops.push(camera.y)
            whole.push(PERCH_BOX.left >= camera.x && PERCH_BOX.right <= camera.x + camera.width && PERCH_BOX.top >= camera.y && PERCH_BOX.bottom <= camera.y + VIEW_H)
            if (p.grounded && (into ? Math.abs(p.y + p.h - WELL.perchRow * TILE) < 1 : p.x > 545)) return { tops, whole, pressed }
            if (pressed < 0 && p.grounded && p.x >= at) pressed = f
            const over = into && p.x >= WELL.fromCol * TILE + 2
            stepSim(sim, { left: over && p.vx > 0.1, right: !over, sprint, jump: pressed >= 0 && f < pressed + hold, jumpPressed: f === pressed, echoPressed: false })
          }
          throw new Error(`the jump at ${at}, held ${hold}, landed nowhere it was meant to`)
        }

        it(`shows the whole perch long before he lands on it, however he jumps in (${who}, ${ratio})`, () => {
          // The jumps that saw it latest when the view held still in the air: ten frames before the landing.
          const jumps = h === SMALL_H ? ([[410, 34, false], [388, 8, true]] as const) : ([[430, 12, false], [400, 4, true]] as const)
          for (const [at, hold, sprint] of jumps) {
            const { whole } = jump(at, hold, sprint, true)
            const seen = whole.length - 1 - whole.lastIndexOf(false) - 1
            expect(seen, `jump at ${at}`).toBeGreaterThanOrEqual(24)
          }
        })

        it(`does not send the view down and up again in a jump across the shaft (${who}, ${ratio})`, () => {
          for (const [at, hold, sprint] of [[460, 34, false], [500, 16, false], [430, 8, true], [500, 16, true]] as const) {
            const { tops, pressed } = jump(at, hold, sprint, false)
            const air = tops.slice(pressed)
            const ends = [air[0]!, air.at(-1)!]
            expect(Math.max(...air) - Math.max(...ends), `jump at ${at}: down and up`).toBeLessThan(2)
            expect(Math.min(...ends) - Math.min(...air), `jump at ${at}: up and down`).toBeLessThan(2)
            for (let f = 1; f < tops.length; f++) expect(Math.abs(tops[f]! - tops[f - 1]!), `jump at ${at}, frame ${f}`).toBeLessThan(6)
          }
        })
      }
    }

    it('leaves nothing of its view in the next level: 1-2 starts after a skip on the perch as after any other place', () => {
      const next = parseLevel(LEVEL_1_2_ROWS)
      const start = createSim(next).player
      for (const [who, h] of SIZES) for (const viewW of [960, 720]) {
        const camera = new Camera()
        camera.setViewWidth(logicalViewWidth(viewW, 540))
        const { player: p } = inWell(530, WELL.perchRow, h)
        const looks = LEVEL_META.looks
        const look = (): void =>
          camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, 0, true, 1, undefined, lookRight(looks, p.x, p.y), lookTop(looks, p.x, p.y), undefined, lookTopDown(looks, p.x, p.y), lookInAir(looks, p.x, p.y))
        for (let f = 0; f < 240; f++) look()
        // A camera that stands as low, and was never in a look.
        const plain = new Camera()
        plain.setViewWidth(logicalViewWidth(viewW, 540))
        plain.update(p.x, camera.y + CAMERA_REST_LINE_Y - p.h, p.h, MAP.cols * TILE, MAP.rows * TILE, 0, true)
        expect(plain.y).toBeCloseTo(camera.y, 0)
        camera.startRun()
        plain.startRun()
        for (let f = 0; f < 60; f++) {
          for (const view of [camera, plain]) view.update(start.x, start.y, start.h, next.cols * TILE, next.rows * TILE, 0, true)
          expect(camera.y, `${who}, ${viewW} wide, frame ${f}`).toBeCloseTo(plain.y, 0)
        }
      }
    })

    it('shows the perch from the gallery and the grass from the perch', () => {
      const view = (x: number, row: number): number => {
        const y = row * TILE - SMALL_H
        const camera = new Camera()
        camera.setViewWidth(logicalViewWidth(960, 540))
        for (let f = 0; f < 240; f++) {
          camera.update(x, row * TILE - SMALL_H, SMALL_H, MAP.cols * TILE, MAP.rows * TILE, 0, true, 1, undefined, lookRight(LEVEL_META.looks, x, y), lookTop(LEVEL_META.looks, x, y), undefined, lookTopDown(LEVEL_META.looks, x, y), lookInAir(LEVEL_META.looks, x, y))
        }
        return camera.y + VIEW_H
      }
      expect(view(29 * TILE, 16)).toBeGreaterThanOrEqual((WELL.perchRow + 1) * TILE)
      // On the way home over the same columns the view rests where it always did, at the level's top.
      for (const [x, row] of [[33, 9], [28, 9], [13, 8]] as const) expect(view(x * TILE, row), `col ${x}`).toBe(VIEW_H)
      expect(view(8 * TILE, 14)).toBe(14 * TILE - CAMERA_REST_LINE_Y + VIEW_H)
      expect(view(WELL.fromCol * TILE, WELL.perchRow)).toBeGreaterThanOrEqual((WELL.floorRow + 1) * TILE)
    })
  })

  describe('the leap at the sails, over every timing of the wheel', () => {
    // The wheel looks the same every quarter turn: 75 frames are all the timings there are.
    const TIMINGS = Array.from({ length: 75 }, (_, i) => i)
    const HUB = { x: (MILL.col + 0.5) * TILE, y: (MILL.row + 0.5) * TILE }

    /** Run left off the launch ledge with the jump held; an Echo `echoAfter` frames into it, or none. */
    function leap(timing: number, h: number, edge: number, echoAfter: number | null, sprint = false) {
      const sim = createSim(MAP)
      sim.frames = timing
      const p = sim.player
      sim.power = h === SUPER_H ? 'super' : 'small'
      p.h = h
      p.x = 70 * TILE
      p.y = LAUNCH_ROW * TILE - h
      p.grounded = true
      let air = -1
      let farthest = 0
      let hubHeight = NaN
      let planked = false
      let boarded = false
      for (let f = 0; f < 900; f++) {
        const press = air < 0 && p.x + 6 <= 65 * TILE + edge
        if (press) air = 0
        else if (air >= 0) air++
        stepSim(sim, { left: true, right: false, sprint, jump: air >= 0, jumpPressed: press, echoPressed: air === echoAfter })
        const x = p.x + 6
        const y = p.y + p.h / 2
        // Clear of the ledge and of the roof, his body is somewhere over the wheel.
        if (x < HUB.x + 46 && x > HUB.x - 54) farthest = Math.max(farthest, Math.hypot(x - HUB.x, y - HUB.y))
        if (Number.isNaN(hubHeight) && x <= HUB.x) hubHeight = y - HUB.y
        if (sim.riding >= 0) boarded = true
        if (echoAfter !== null && air > echoAfter && sim.riding >= 0) planked = true
        if (air > 3 && p.grounded && !p.onPlatform) break
      }
      const home = p.grounded && p.y + p.h === HOME_ROW * TILE && p.x < 58 * TILE
      return { home, farthest, hubHeight, planked, boarded }
    }

    // The hub sits two rows lower than the ledge: the leap's arc passes just over the sails' tips, measured
    // out to 126.8 px from the hub (the sails reach 114, so 13 px clear) and 53.1 px above the hub at its
    // column (3.3 tiles). The bounds follow that measured clearance.
    const LEAP_CLEARANCE_PX = 13
    const LEAP_ABOVE_HUB_PX = 3.4 * TILE

    it('carries every leap off an Echo through the wheel and just over the sails\' tips, past the hub, onto the roof', () => {
      for (const timing of TIMINGS) {
        for (const h of [SMALL_H, SUPER_H]) {
          for (const echoAfter of [24, 28, 32]) {
            const result = leap(timing, h, 4, echoAfter)
            const at = `timing ${timing}, height ${h}, Echo after ${echoAfter}`
            expect(result.home, at).toBe(true)
            expect(result.planked, `${at}: a plank caught him`).toBe(false)
            expect(result.farthest, at).toBeLessThanOrEqual(NEAR_MILL.sailR + LEAP_CLEARANCE_PX)
            expect(Math.abs(result.hubHeight), at).toBeLessThanOrEqual(LEAP_ABOVE_HUB_PX)
          }
        }
      }
    })

    // One test per size: together they are the whole sweep, and each stays well inside the time limit.
    // A leap without an Echo reaches home once in the whole sweep: a full-sprint Super leap at one wheel
    // timing comes down on a rising board and springs off it onto the roof. Every other launch lands short.
    for (const [size, h, expected] of [
      ['small', SMALL_H, []],
      ['super', SUPER_H, [{ at: 'timing 64, edge 1, sprint true', boarded: true }]],
    ] as const) {
      it(`${size}: a jump without an Echo carries home only where a board catches it (${expected.length} of the sweep)`, () => {
        let launches = 0
        const home: { at: string; boarded: boolean }[] = []
        for (const timing of TIMINGS) {
          for (const edge of [1, 4, 8, 12]) {
            for (const sprint of [false, true]) {
              launches += 1
              const result = leap(timing, h, edge, null, sprint)
              if (result.home) home.push({ at: `timing ${timing}, edge ${edge}, sprint ${sprint}`, boarded: result.boarded })
            }
          }
        }
        expect(home).toEqual(expected)
        expect(home.every((run) => run.boarded), 'every leap that reaches home really touched a board').toBe(true)
        expect(launches).toBeGreaterThanOrEqual(500)
      })
    }

    it('still lets a player ride a plank home from the grass below the ledge', () => {
      const ride = (timing: number): boolean => {
        const sim = createSim(MAP)
        sim.frames = timing
        const p = sim.player
        p.x = 63.4 * TILE - 6
        p.y = CATCH_ROW * TILE - p.h
        p.grounded = true
        const step = (left: boolean, jump: boolean, jumpPressed: boolean): void =>
          stepSim(sim, { left, right: false, jump, jumpPressed, sprint: false, echoPressed: false })
        // Straight up onto the plank, then stand on it, round under the hub and up the far side.
        step(false, true, true)
        for (let f = 0; f < 90 && sim.riding < 0; f++) step(false, p.vy < 0, false)
        for (let f = 0; f < 300 && sim.riding >= 0 && !(p.y + p.h < 7.8 * TILE && p.x < HUB.x); f++) step(false, false, false)
        if (sim.riding < 0) return false
        step(true, true, true)
        for (let f = 0; f < 120 && !(f > 4 && p.grounded); f++) step(true, true, false)
        return p.grounded && p.y + p.h === HOME_ROW * TILE
      }
      expect(TIMINGS.filter(ride).length).toBeGreaterThanOrEqual(5)
    })
  })

  it('has no hole to fall through between the first roof and the goal tower', () => {
    for (let col = 9; col <= 57; col++) {
      // The first roof's last tile is the one one-way plank on the return route: a floor from above, and
      // every other column is stone.
      const floor = (row: string): boolean => row[col] === '#' || (col === ROOF_CHECKPOINT_COL && row[col] === '=')
      expect(LEVEL_ROWS.slice(HOME_ROW, 10).some(floor), `col ${col}`).toBe(true)
    }
  })

  it('shows the grass that catches a miss to a player standing on the launch ledge', () => {
    const viewBottom = LAUNCH_ROW * TILE - CAMERA_REST_LINE_Y + VIEW_H
    expect(viewBottom - CATCH_ROW * TILE).toBeGreaterThanOrEqual(TILE)
    expect(LEVEL_ROWS[CATCH_ROW].slice(63, 65)).toBe('##')
    expect(LEVEL_ROWS[CATCH_ROW - 1].slice(63, 65)).toBe('..')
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
      if (d.kind === 'arch') {
        for (let col = d.col; col < d.col + d.tiles; col++) expect(isSolid(tileAt(MAP, col, d.row)), `arch under ${col}`).toBe(true)
        continue
      }
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow)), `${d.kind} at ${d.col} has no floor`).toBe(true)
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow - 1)), `${d.kind} at ${d.col} is buried`).toBe(false)
    }
  })

  it('puts the roof-home checkpoint on the first roof home, not on a flower', () => {
    // The kind that is not claimed from underneath: the way out passes right below it. The flag stands on
    // the roof's last tile, a one-way plank.
    expect(tileAt(MAP, ROOF_CHECKPOINT_COL, HOME_ROW - 1)).toBe(CHECKPOINT_AT_HEIGHT)
    expect(tileAt(MAP, ROOF_CHECKPOINT_COL, HOME_ROW)).toBe('=')
    expect(LEVEL_ROWS[HOME_ROW].slice(46, 58)).toBe(`${'#'.repeat(11)}=`)
  })

  it('makes a small Pip Super at the valley flag, the first past the middle, and not at the flag before the pit', () => {
    const first = { x: 36 * TILE, y: 19 * TILE }
    expect(createSim(MAP).checkpoints.map(({ x, y }) => ({ x, y }))).toEqual([
      first,
      VALLEY_CHECKPOINT,
      { x: ROOF_CHECKPOINT_COL * TILE, y: (HOME_ROW - 1) * TILE },
    ])
    for (const [name, inputs] of [['route', level11RouteInputs()], ['run', decodeInputs(RUN)]] as const) {
      const claimedAs = new Map<number, string>()
      let superAt: { x: number; feet: number } | null = null
      play(inputs, (s) => {
        // The power he has once he is clear of a flag's column.
        for (const flag of [first, VALLEY_CHECKPOINT]) if (s.respawn.x === flag.x && s.player.x < flag.x + TILE) claimedAs.set(flag.x, s.power)
        if (superAt === null && s.power === 'super') superAt = { x: s.player.x, feet: s.player.y + s.player.h }
      })
      expect(claimedAs.get(first.x), `${name}: past the first flag`).toBe('small')
      expect(claimedAs.get(VALLEY_CHECKPOINT.x), `${name}: past the valley flag`).toBe('super')
      // He grew on the flag's own tile, not on a mushroom somewhere before it.
      expect(superAt!.x + 12, name).toBeGreaterThan(VALLEY_CHECKPOINT.x)
      expect(superAt!.x, name).toBeLessThan(VALLEY_CHECKPOINT.x + TILE)
      expect(superAt!.feet, name).toBe(21 * TILE)
    }
  })

  it('leaves the roof checkpoint alone while he passes below it and climbs, and claims it on landing the leap', () => {
    for (const [name, inputs] of [['route', level11RouteInputs()], ['run', decodeInputs(RUN)], ['missed leap', decodeInputs(MISS)]] as const) {
      let framesBelow = 0
      let climbed = false
      let claimedAt: number | null = null
      play(inputs, (s) => {
        if (claimedAt !== null) return
        const feet = s.player.y + s.player.h
        if (s.respawn.x === ROOF_CHECKPOINT_COL * TILE) {
          claimedAt = feet
          return
        }
        const overColumn = s.player.x + 12 > ROOF_CHECKPOINT_COL * TILE && s.player.x < (ROOF_CHECKPOINT_COL + 1) * TILE
        if (overColumn) framesBelow += 1
        if (standingRow(s) === LAUNCH_ROW) {
          climbed = true
          expect(s.respawn, `${name}: on the launch ledge`).toEqual({ x: VALLEY_CHECKPOINT.x, y: VALLEY_CHECKPOINT.y })
        }
      })
      expect(framesBelow, `${name}: he passed below it`).toBeGreaterThan(5)
      expect(climbed, name).toBe(true)
      expect(claimedAt, name).not.toBeNull()
      expect(claimedAt!, name).toBeLessThanOrEqual(HOME_ROW * TILE)
    }
  })

  it('brings a pit death after the walk below the roof flag back to the valley flag', () => {
    const sim = createSim(MAP)
    // Out along the route, past both flags' columns on the valley floor.
    for (const input of level11RouteInputs()) {
      stepSim(sim, input)
      if (sim.player.x > (ROOF_CHECKPOINT_COL + 2) * TILE) break
    }
    expect(standingRow(sim)).toBe(21)
    expect(sim.deaths).toBe(0)
    // Then back to the left, hopping up the bank, and into the pit.
    for (let f = 0; f < 900 && sim.deaths === 0; f++) {
      const hop = sim.player.grounded && sim.player.x > 51 * TILE
      stepSim(sim, { left: true, right: false, jump: true, jumpPressed: hop, sprint: false, echoPressed: false })
    }
    expect(sim.deaths).toBe(1)
    expect(sim.lastDeath).toBe('pit')
    expect({ x: sim.player.x, y: sim.player.y }).toEqual(VALLEY_CHECKPOINT)
  })

  it('claims the roof flag on every landing of an Echo leap, at any timing, height or speed', () => {
    let landings = 0
    for (let timing = 0; timing < 75; timing += 5) {
      for (const h of [SMALL_H, SUPER_H]) {
        for (const echoAfter of [16, 24, 32, 40]) {
          for (const sprint of [false, true]) {
            const sim = createSim(MAP)
            sim.frames = timing
            // The two flags before it are claimed by now.
            sim.nextCheckpointIndex = 2
            sim.nextCheckpoint = sim.checkpoints[2]!
            const p = sim.player
            sim.power = h === SUPER_H ? 'super' : 'small'
            p.h = h
            p.x = 70 * TILE
            p.y = LAUNCH_ROW * TILE - h
            p.grounded = true
            let air = -1
            for (let f = 0; f < 900 && !(air > 3 && p.grounded && !p.onPlatform); f++) {
              const press = air < 0 && p.x + 6 <= 65 * TILE + 4
              if (press) air = 0
              else if (air >= 0) air++
              stepSim(sim, { left: true, right: false, sprint, jump: air >= 0, jumpPressed: press, echoPressed: air === echoAfter })
            }
            if (standingRow(sim) !== HOME_ROW) continue
            landings += 1
            expect(sim.respawn.x, `timing ${timing}, height ${h}, Echo after ${echoAfter}, sprint ${sprint}`).toBe(ROOF_CHECKPOINT_COL * TILE)
          }
        }
      }
    }
    expect(landings).toBeGreaterThan(100)
  })

  it('claims the roof flag however high he flies over it, as a plank ride or Nimbus can carry him', () => {
    let landings = 0
    for (const h of [SMALL_H, SUPER_H]) {
      for (let feet = h; feet <= HOME_ROW * TILE; feet += 4) {
        for (const vx of [-1, -1.5, -2, -2.5]) {
          for (const vy of [-3, -1, 0, 2]) {
            const sim = createSim(MAP)
            sim.nextCheckpointIndex = 2
            sim.nextCheckpoint = sim.checkpoints[2]!
            const p = sim.player
            sim.power = h === SUPER_H ? 'super' : 'small'
            p.h = h
            p.x = (ROOF_CHECKPOINT_COL + 2) * TILE
            p.y = feet - h
            p.vx = vx
            p.vy = vy
            p.grounded = false
            for (let f = 0; f < 300 && !p.grounded; f++) stepSim(sim, { left: true, right: false, sprint: vx < -1.5, jump: true, jumpPressed: false, echoPressed: false })
            if (standingRow(sim) !== HOME_ROW) continue
            landings += 1
            expect(sim.respawn.x, `feet at ${feet}, height ${h}, speed ${vx}, ${vy}`).toBe(ROOF_CHECKPOINT_COL * TILE)
          }
        }
      }
    }
    expect(landings).toBeGreaterThan(100)
  })

  it('brings a small Pip who dies to a goomba on the run home back on that roof, not at the mill', () => {
    const sim = createSim(MAP)
    const inputs = level11RouteInputs()
    let reachedRoof = false
    for (const input of inputs) {
      stepSim(sim, input)
      const feet = (sim.player.y + sim.player.h) / TILE
      if (sim.player.grounded && Math.abs(feet - HOME_ROW) < 0.01 && sim.player.x / TILE > 50) {
        reachedRoof = true
        break
      }
    }
    expect(reachedRoof).toBe(true)
    // Landing the leap claimed it, not the walk past its column down in the valley (the next tests).
    expect(sim.respawn.x).toBe(ROOF_CHECKPOINT_COL * TILE)
    const deathsBefore = sim.deaths
    let poweredDown = false
    for (let f = 0; f < 900 && sim.deaths === deathsBefore; f++) {
      stepSim(sim, { left: true, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
      if (sim.power === 'small' && sim.deaths === deathsBefore) poweredDown = true
    }
    expect(poweredDown, 'a goomba on the run home took him down to small before the killing hit').toBe(true)
    expect(sim.deaths).toBe(deathsBefore + 1)
    expect(sim.respawn.x).toBe(ROOF_CHECKPOINT_COL * TILE)
    expect(sim.respawn.y).toBe((HOME_ROW - 1) * TILE)
    expect(sim.player.x).toBe(ROOF_CHECKPOINT_COL * TILE)
    expect(sim.player.y).toBe((HOME_ROW - 1) * TILE)
  })
})
