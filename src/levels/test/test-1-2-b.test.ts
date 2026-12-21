import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { ECHO_LIFE_F } from '../../echo/echo.ts'
import { SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { isDecorIndex, meadowGrid } from '../../render/art/meadow.ts'
import { VIEW_H, CAMERA_REST_LINE_Y } from '../../render/camera.ts'
import { GATE_CREEP_PX, gateHangs, sluiceGates, type SluiceGate } from '../../render/world.ts'
import { decodeInputs } from '../replay-format.ts'
import { CELLAR_ROW, GATE, GRANARY_ROW, LEVEL_META, LEVEL_ROWS, LOFT_ROW, PEN, RACE_ROW, STREET_ROW, SWITCH } from './test-1-2-b.level.ts'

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
  const sim = createSim(MAP)
  for (const input of inputs) {
    stepSim(sim, input)
    each(sim)
  }
  return sim
}

const col = (sim: SimState): number => (sim.player.x + 6) / TILE
const feet = (sim: SimState): number => (sim.player.y + sim.player.h) / TILE
const raceOpen = (sim: SimState): boolean =>
  sim.switches.doors.some((d) => d.open && d.x === GATE.race.fromCol * TILE)

describe('The Millrace', () => {
  it('is cleared from the start without a death, a hit, a sprint or Nimbus', () => {
    const inputs = decodeInputs(RUN)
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

  it('ties every gate to its own switch', () => {
    for (const name of ['granary', 'cellar', 'race'] as const) {
      const sim = createSim(MAP)
      sim.player.x = SWITCH[name].col * TILE + 2
      sim.player.y = SWITCH[name].row * TILE
      stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
      const open = sim.switches.doors.filter((d) => d.open).map((d) => d.x / TILE)
      const { fromCol, toCol } = GATE[name]
      expect(open, name).toEqual(Array.from({ length: toCol - fromCol + 1 }, (_, i) => fromCol + i))
    }
    // The three doors of the sluice are drawn as one leaf, and the other two gates as one each.
    const gates = sluiceGates(createSim(MAP).switches.doors)
    expect(gates.map((g) => g.doors.length).sort()).toEqual([1, 1, 3])
  })

  describe('the first gear, met by just running on', () => {
    // From the street, at any pace from a stroll up, hands off the jump.
    const arrive = (speed: number): { opened: number; shutAhead: boolean } => {
      const sim = createSim(MAP)
      const p = sim.player
      p.x = 17 * TILE
      p.y = STREET_ROW * TILE - p.h
      p.grounded = true
      let opened = 0
      for (let f = 0; f < 400 && !(p.grounded && feet(sim) === GRANARY_ROW); f++) {
        stepSim(sim, { left: p.vx > -speed, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
        if (sim.switches.doors.some((d) => d.open && d.x === GATE.granary.fromCol * TILE)) opened++
      }
      return { opened, shutAhead: !sim.switches.doors.some((d) => d.open) && p.x > (GATE.granary.toCol + 1) * TILE }
    }

    it('lifts the gate as he brushes past and drops it in front of him', () => {
      for (const speed of [0.6, 1.25, 2.25]) {
        const { opened, shutAhead } = arrive(speed)
        expect(opened, `speed ${speed}`).toBeGreaterThanOrEqual(10)
        expect(shutAhead, `speed ${speed}`).toBe(true)
      }
    })
  })

  it('shows every gate as what it is: shut when shut, up while held, creeping in the Echo’s last second', () => {
    const sim = createSim(MAP)
    const gate = sluiceGates(sim.switches.doors).find((g) => g.doors.length === 3) as SluiceGate
    const toe = 0
    expect(gateHangs({ ...sim, echoes: sim.field.echoes }, gate, toe)).toBe(gate.h)
    const { col: c, row } = SWITCH.race
    let before = 0
    for (let life = ECHO_LIFE_F; life > 0; life--) {
      sim.field.echoes = [{ x: c * TILE - 8, y: row * TILE + 4, w: 32, h: 4, life }]
      for (const d of gate.doors) d.open = true
      const hangs = gateHangs({ ...sim, echoes: sim.field.echoes }, gate, toe)
      if (life > 60) expect(hangs).toBe(toe)
      expect(hangs).toBeGreaterThanOrEqual(before)
      before = hangs
    }
    expect(before).toBeGreaterThan(10)
    expect(gate.h - GATE_CREEP_PX, 'Super Pip still fits under it').toBeGreaterThan(SUPER_H)
  })

  it('gives him room to try the shell: the Goombas are at the far end when the turtle is at the near one', () => {
    const sim = createSim(MAP)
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
      const sim = createSim(MAP)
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
          const sim = createSim(MAP)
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
    const sim = createSim(MAP)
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
