import { describe, expect, it } from 'vitest'
import { EEL_PERIOD_F, FAN_PERIOD_F, SAW_PERIOD_F } from '../../game/forces.ts'
import { createSim } from '../../game/sim.ts'
import { echoHoldsSwitch } from '../../game/switches.ts'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { cargoGrid } from '../../render/art/harbour.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { BAR, BELT, FLOOD, FLOOR, FOOT, GATE, HALL, LEVEL_META, LEVEL_ROWS, LOFT, LOW, PIT, RIM, STREAM, TUBE, YARD } from './test-4-4.level.ts'
import { Pilot, RULES, allPlaces, belt, fan, flood, playOn, playRoom, roof, shaft, standing, stream, works, yard, type Place, type Way } from './test-4-4-player.ts'

// Level 4-4's grey room, played through the real fixed step. What must not be possible is in
// `test-4-4.slow.test.ts`.

/** The 3-second rule: from leaving a needed Echo to the last landing, or to the gate. */
const LIMIT_F = 180
/** No needed press within less than a third of a second. */
const THIRD_F = 20
const CAREFUL: Way = { run: false, coins: false }
const BOTH = [['small', false], ['Super', true]] as const

/** How many frames in a row work, of a clock from `from` to `to` that may run over its end. */
function widest(from: number, to: number, step: number, good: (n: number) => boolean): number {
  let best = 0
  let now = 0
  for (let n = from; n < to; n += step) {
    now = good(n) ? now + step : 0
    best = Math.max(best, now)
  }
  return best
}

describe('test-4-4', () => {
  it('loads from its debug id, with a plain Echo and no rule but its standing bar', () => {
    const resolved = resolveLevel('test-4-4')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-4-4')).toEqual({ cargo: LEVEL_META.cargo })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicCfrwsDTUWZ?'].map((ch) => `${ch}${count(ch)}`).join(' ')).toBe('S1 F1 i1 c3 C5 f1 r1 w1 s1 D1 T1 U1 W1 Z2 ?0')
  })

  it.each([['careful, never running', false], ['fast', true]] as const)('is cleared by a %s player', (_, run) => {
    const p = playRoom({ run, coins: false })
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture]).toEqual([true, 0, 0])
    expect(p.sim.frames / 60).toBeGreaterThan(35)
    expect(p.sim.frames / 60).toBeLessThan(50)
    // Steps 1, 4, 5 and both of step 7; the careful one also leaves one for the bot.
    const needed = p.echoes.filter(({ done }) => done !== null)
    expect(needed).toHaveLength(5)
    for (const { done } of needed) expect(done).toBeLessThanOrEqual(LIMIT_F)
  })

  it('gives all three Relic Coins in one run, and none to who goes straight on', () => {
    const p = playRoom({ run: false, coins: true })
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture, p.sim.relicCoins.collected]).toEqual([true, 0, 0, 3])
    expect(playRoom(CAREFUL).sim.relicCoins.collected).toBe(0)
  })

  it('can be finished small: without the flag that makes him Super', () => {
    const p = new Pilot(false, createSim(parseLevel(LEVEL_ROWS.map((row) => row.replace(/[Cf]/g, '.'))), undefined, RULES))
    playOn(p, CAREFUL)
    expect([p.sim.goalReached, p.sim.deaths, p.sim.power]).toEqual([true, 0, 'small'])
  })
})

describe.each(BOTH)('a late player, %s', (_, tall) => {
  it('step 1: 27 frames of every 90 for the jump, and 20 for the press', () => {
    const at = (call: number, echoAt = 20): boolean => works(standing(5, FOOT, tall), (p) => shaft(p, { call: call % SAW_PERIOD_F, echoAt }))
    expect(widest(45, 45 + SAW_PERIOD_F, 1, (call) => at(call))).toBeGreaterThanOrEqual(26)
    expect(widest(0, 46, 1, (echoAt) => at(84, echoAt))).toBeGreaterThanOrEqual(THIRD_F)
  })

  it('step 2: 60 frames of every 240 to set off from the wall, some of them after the door has opened', () => {
    const at = (call: number): boolean => works(standing(BELT.from + 0.2, LOW, tall), (p) => belt(p, { call: call % 240 }))
    expect(widest(170, 290, 2, at)).toBeGreaterThanOrEqual(60)
    expect(at(244)).toBe(true)
  })

  it('step 5: 80 frames of every 240 for the Echo, and most of a second to lose on the way back to the tube', () => {
    const at = (call: number, late = 0): boolean => works(standing(84.5, FLOOR, tall), (p) => stream(p, { call: call % EEL_PERIOD_F, late }))
    expect(widest(150, 340, 4, (call) => at(call))).toBeGreaterThanOrEqual(80)
    for (const late of [0, 25, 50]) expect(at(20, late), `${late} late`).toBe(true)
  })

  it('step 7: any press works in the roof’s shaft, and 100 frames of every 240 at the flood', () => {
    expect(widest(1, 46, 3, (echoAt) => works(standing(107, HALL, tall), (p) => roof(p, { echoAt })))).toBeGreaterThanOrEqual(45)
    const at = (call: number, late = 0): boolean => works(standing(118.5, RIM, tall), (p) => flood(p, { call: call % EEL_PERIOD_F, late }))
    expect(widest(150, 330, 4, (call) => at(call))).toBeGreaterThanOrEqual(100)
    for (const late of [0, 20, 40]) expect(at(200, late), `${late} late at the bar`).toBe(true)
  })

  it('step 7: a hop of any length over the bar lands on the Echo again', () => {
    for (const hop of [3, 6, 10, 20, 30]) expect(works(standing(118.5, RIM, tall), (p) => flood(p, { hop })), `hop ${hop}`).toBe(true)
  })
})

describe('a late player on the fan', () => {
  // He is always small here: the flag that makes him Super stands behind the pit.
  const at = (call: number, echoAt = 26, off = 85): boolean => works(standing(PIT.from - 4, FLOOR), (p) => fan(p, { call: call % FAN_PERIOD_F, echoAt, off }))

  it('step 4: 70 frames of every 240 to set off, 20 for the press, and 50 to get off', () => {
    expect(widest(120, 360, 5, (call) => at(call))).toBeGreaterThanOrEqual(70)
    for (const call of [180, 200, 215]) expect(widest(8, 42, 1, (echoAt) => at(call, echoAt))).toBeGreaterThanOrEqual(THIRD_F)
    expect(widest(58, 120, 2, (off) => at(200, 26, off))).toBeGreaterThanOrEqual(50)
  })
})

describe('the steps', () => {
  it('step 1: at the wrong moment the blades cut the Echo, and he is back on the floor, unhurt', () => {
    for (const call of [10, 25, 40, 55]) {
      const p = standing(5, FOOT)
      expect(works(p, (q) => shaft(q, { call }))).toBe(false)
      p.wait(120)
      expect([p.sim.deaths, p.row, p.sim.field.echoes.length]).toEqual([0, FOOT - 1, 0])
    }
  })

  it('step 2: the first door shuts on the frame the second one opens', () => {
    const p = standing(21, LOFT)
    const doorAt = (col: number): boolean => {
      const door = p.sim.timedDoors.find((d) => d.x === col * TILE)!
      const cycle = (p.sim.frames + door.phase) % 240
      return cycle < 60
    }
    p.until('the first door', () => doorAt(BELT.first))
    p.until('its end', () => !doorAt(BELT.first))
    expect(doorAt(BELT.door)).toBe(true)
  })

  it('step 2: who lets go falls into the pit, who walks against the belt stays, and who stands on an Echo is carried to the brink and can go through from there', () => {
    const idle = standing(BELT.from + 1, LOW)
    expect(() => idle.until('the pit', () => false, () => ({}), 400)).toThrow('died')
    const against = standing(BELT.from + 3, LOW)
    for (let f = 0; f < 600; f++) against.step({ left: true })
    expect(against.sim.deaths).toBe(0)
    expect(against.col).toBeLessThan(BELT.from + 0.3)
    const p = standing(BELT.from + 2, LOW)
    p.until('the clock', () => p.sim.frames % 240 === 90, () => p.steer(BELT.from + 1))
    p.jump(BELT.from + 2, { hold: 8, echoAt: 10 })
    expect(p.sim.player.onPlatform).toBe(true)
    p.wait(120)
    expect(p.echoCol).toBe(BELT.end)
    expect([p.sim.deaths, p.sim.player.onPlatform]).toEqual([0, true])
    p.until('the door', () => p.sim.frames % 240 === 10)
    p.until('through the door', () => p.onSolid && p.col > BELT.door + 1, () => ({ right: true }), 60)
  })

  it('step 3: an Echo over the belt travels back and takes the bot along', () => {
    const p = standing(YARD.in + 7, FLOOR)
    p.jump(YARD.in + 9, { hold: 16, echoAt: 16 })
    const from = p.echoCol
    p.wait(20)
    expect(p.echoCol).toBeLessThan(from - 1)
    for (const tall of [false, true]) {
      for (const run of [false, true]) {
        for (let wait = 0; wait < 120; wait += 40) {
          const q = standing(39.5, FLOOR, tall, run)
          q.wait(wait)
          expect(works(q, (r) => yard(r, { decoy: !run }))).toBe(true)
        }
      }
    }
  })

  it('step 4: who stays on the Echo is brought back to the bank and can try again', () => {
    const p = standing(PIT.from - 4, FLOOR)
    p.until('the fan', () => p.sim.frames % FAN_PERIOD_F === 225)
    p.pass(PIT.from - 0.6)
    p.jump(PIT.from + 4, { hold: 14, echoAt: 20 })
    p.until('the way back', () => p.sim.frames % FAN_PERIOD_F === 200, () => p.steer(p.echoCol + 0.6))
    for (let n = 0; n < 4 && !p.onSolid; n++) p.jump(PIT.from - 2)
    expect([p.onSolid, p.sim.deaths]).toEqual([true, 0])
    fan(p)
    expect(p.col).toBeGreaterThan(PIT.end)
  })

  it('step 5: the gate is open only while the Echo lies on the switch', () => {
    const p = standing(84.5, FLOOR)
    const step = p.step.bind(p)
    let open = 0
    p.step = (keys) => {
      step(keys)
      const [door] = p.sim.switches.doors
      if (!door.open) return
      open += 1
      const inside = p.sim.player.x < door.x + door.w && p.sim.player.x + 12 > door.x
      expect(inside || echoHoldsSwitch(p.sim.switches, p.sim.field.echoes)).toBe(true)
    }
    stream(p, { call: 20 })
    expect(open).toBeGreaterThan(0)
    expect(works(standing(84.5, FLOOR), (q) => stream(q, { call: 20, late: 130 }))).toBe(false)
  })

  it('step 5: who floats up the tube too early finds the way down again', () => {
    const p = standing(84.5, FLOOR)
    p.until('up', () => p.onSolid && p.row === HALL, () => (p.row < HALL + 1.2 ? { right: true } : p.steer(TUBE.from + 0.6)))
    for (let f = 0; f < 60; f++) p.step({ right: true })
    expect(p.col).toBeLessThan(GATE)
    stream(p, { call: 20 })
    expect([p.row, p.col > GATE, p.sim.deaths]).toEqual([HALL, true, 0])
  })

  it('step 5: who swims below the hall does not claim its flag', () => {
    const p = standing(STREAM.end - 1.5, FLOOR)
    p.wait(30)
    expect(p.sim.respawn.x).toBeLessThan(TUBE.from * TILE)
  })

  it('step 7: the bar stops who swims, in any size, and the Echo waits under who stands at it', () => {
    for (const [, tall] of BOTH) {
      const swimmer = standing(FLOOD.from + 0.5, RIM, tall)
      for (let f = 0; f < 700; f++) swimmer.step({ right: true, jump: f % 40 < 20, jumpPressed: f % 40 === 0 })
      expect([swimmer.sim.deaths, swimmer.sim.player.x + 12]).toEqual([0, FLOOD.bar * TILE])
      const rider = standing(FLOOD.from + 0.8, RIM + 0.1, tall)
      rider.echo()
      rider.wait(60)
      const { echoCol } = rider
      rider.wait(40)
      expect(rider.echoCol).toBe(echoCol)
    }
  })

  it('step 7: a fall into the flood behind the bar ends in the pit within a few seconds, and brings him back to the rim', () => {
    const p = new Pilot()
    p.run = true
    const flags: number[] = []
    playOn(p, { run: true, coins: false }, (what) => {
      flags.push(p.sim.respawn.x / TILE)
      if (what !== '7a roof') return
      const q = new Pilot(true, cloneSim(p.sim))
      q.pass(118)
      q.sim.player.x = (FLOOD.bar + 1.2) * TILE
      expect(() => q.until('the pit', () => false, () => ({}), 300)).toThrow('died')
      expect(q.col).toBe(117)
      q.wait(10)
      expect(works(q, (r) => flood(r))).toBe(true)
    })
    // The flags he comes back to: after each step the one before the next.
    expect(flags).toEqual([3, 21, 39, 65, 82, 95, 117, 117])
  })
})

describe('the picture', () => {
  it('shows him the flag before he leaves the Echo in the flood, and the bar is drawn', () => {
    const p = standing(118, RIM)
    p.until('the water', () => p.col > FLOOD.from + 1, () => ({ right: true }))
    p.wait(20)
    expect((FLOOD.far + 3) * TILE).toBeLessThan(p.camera.x + logicalViewWidth(1920, 1080) + 1)
    const { w, h, data } = cargoGrid(LEVEL_META.cargo[0])
    expect(w).toBe(BAR.cols * TILE)
    const body = data.slice(w * (h - TILE * BAR.rows))
    expect(body.filter((ink) => ink !== 0).length).toBeGreaterThan(body.length * 0.9)
  })

  it('step 2: shows both doors from the belt', () => {
    const p = standing(BELT.from + 0.2, LOW)
    for (let f = 0; f < 200; f++) p.step({ left: true })
    const { x, y } = p.camera
    expect(BELT.first * TILE).toBeGreaterThan(x)
    expect((BELT.door + 1) * TILE).toBeLessThan(x + 398)
    // At least the lower two tiles of the first door.
    expect((LOFT - 2) * TILE).toBeGreaterThanOrEqual(y)
  })
})

describe('the places to stand', () => {
  const places = allPlaces()

  it('leaves at least nine free rows over each of them', () => {
    const top = Math.min(...places.filter(({ water }) => !water).map(({ row }) => row), BAR.row)
    expect(top).toBe(BAR.row)
    expect(top).toBeGreaterThanOrEqual(9)
  })

  // Every one of them is tried in the slow file.
  it('leads from a sample of them to the flag', () => {
    const some = places.filter(({ col, row }: Place) => (col * 3 + row) % 11 === 0 && !(row === FLOOR && col > YARD.in && col < YARD.out) && !(row >= RIM && row < HALL - 8 && col > FLOOD.bar && col < FLOOD.end))
    expect(some.length).toBeGreaterThan(15)
    for (const { col, row, water } of some) {
      const p = standing(col + 0.1, water ? row + 0.2 : row, col % 2 === 0)
      playOn(p, CAREFUL)
      expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
    }
  })
})
