import { describe, expect, it } from 'vitest'
import { EEL_PERIOD_F, FAN_PERIOD_F, SAW_PERIOD_F } from '../../game/forces.ts'
import { findSaws } from '../../game/saw-blade.ts'
import { createSim } from '../../game/sim.ts'
import { METER_MAX, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { BELT, BLOCK_ROW, FLOOD, FLOOR, FOOT, GALLERY, GATE, HALL, LEDGE, LEVEL_ROWS, LIFT, LOCH, PIT, POOL, RIM, SHAFT, STEPS, STREAM, TUBE } from './test-4-4.level.ts'
import { MAP, Pilot, RULES, allPlaces, belt, fan, flood, lift, loch, out, outOfPit, playOn, playRoom, shaft, stair, standing, stream, works } from './test-4-4-player.ts'

// Level 4-4's room, played through the real fixed step. What must not be possible is in `test-4-4.slow.test.ts`.

/** The 3-second rule: from leaving a needed Echo to the last landing, or to the gate. */
const LIMIT_F = 180
const BOTH = [['small', false], ['Super', true]] as const

/** How many neighbouring values from `from` up to `to` work. */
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
  it('loads from its debug id, with a plain Echo and nothing in the rules', () => {
    const resolved = resolveLevel('test-4-4')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-4-4')).toEqual({})
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicCfrsDTZ?'].map((ch) => `${ch}${count(ch)}`).join(' ')).toBe('S1 F1 i1 c3 C4 f2 r0 s1 D1 T1 Z2 ?0')
    expect(findSaws(MAP).map(({ side, fault }) => [side, fault])).toEqual([['floor', null], ['right', null]])
  })

  it.each([['careful, never running', false], ['fast', true]] as const)('is cleared by a %s player, with and without the coins', (_, run) => {
    for (const coins of [false, true]) {
      const p = playRoom({ run, coins })
      expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture, p.sim.relicCoins.collected]).toEqual([true, 0, 0, coins ? 3 : 0])
      expect(p.sim.frames / 60).toBeGreaterThan(45)
      expect(p.sim.frames / 60).toBeLessThan(55)
      if (!coins) for (const { done } of p.echoes) expect(done).toBeLessThanOrEqual(LIMIT_F)
    }
  })

  it('can be finished small: without the flag that makes him Super', () => {
    const p = new Pilot(false, createSim(parseLevel(LEVEL_ROWS.map((row) => row.replace(/[Cf]/g, '.'))), undefined, RULES))
    playOn(p, { run: false, coins: false })
    expect([p.sim.goalReached, p.sim.deaths, p.sim.power]).toEqual([true, 0, 'small'])
  })
})

describe.each(BOTH)('a late player, %s', (_, tall) => {
  it('step 1: more than half of the saw’s clock to start, and half a second for the press', () => {
    const at = (call: number, echoAt = 22): boolean => works(standing(5, FOOT, tall), (p) => shaft(p, { call: call % SAW_PERIOD_F, echoAt }))
    expect(widest(90, 90 + SAW_PERIOD_F, 4, (call) => at(call))).toBeGreaterThanOrEqual(92)
    expect(widest(0, 41, 1, (echoAt) => at(50, echoAt))).toBeGreaterThanOrEqual(30)
  })

  it('step 3: 75 frames of every 240 for the ride on one Echo, and from every other start he gets over on a second one', () => {
    const ride = (call: number, second: boolean | 'if needed', echoAt = 24): Pilot | null => {
      const p = standing(29, FLOOR, tall)
      return works(p, (q) => lift(q, { call: call % FAN_PERIOD_F, second, echoAt })) ? p : null
    }
    expect(widest(100, 230, 5, (call) => ride(call, false) !== null)).toBeGreaterThanOrEqual(75)
    for (let call = 0; call < FAN_PERIOD_F; call += 5) expect(ride(call, 'if needed'), `from ${call}`).not.toBeNull()
    expect(widest(6, 45, 1, (echoAt) => ride(160, false, echoAt) !== null)).toBeGreaterThanOrEqual(20)
    expect(ride(185, false)?.echoes[0].done).toBeLessThanOrEqual(172)
  })

  it('step 4: nearly the whole stream for his Echo, and off it over the last two and a half rows', () => {
    const ride = (how: Parameters<typeof loch>[1]): boolean => works(standing(LOCH.bank + 1, LOCH.level, tall), (p) => loch(p, how))
    expect(widest(LOCH.from, LOCH.from + 3, 0.1, (at) => ride({ at }))).toBeGreaterThanOrEqual(2)
    expect(widest(-4, 0.5, 0.5, (off) => ride({ off }))).toBeGreaterThanOrEqual(2.5)
  })

  it('step 5: the habit works. Off the bank anywhere on its last tile, the Echo in the air, and over on it, from more than half of the starts, also while it already blows his way', () => {
    const at = (call: number, hold: number, edge = -0.4): boolean => works(standing(LOCH.end + 0.5, FLOOR, tall), (p) => fan(p, { call: call % FAN_PERIOD_F, hold, edge }))
    for (const hold of [20, 28, 36]) for (const edge of [-0.8, -0.4, 0, 0.3]) expect(widest(60, 300, 10, (call) => at(call, hold, edge)), `${hold}, ${edge}`).toBeGreaterThanOrEqual(120)
    for (const hold of [28, 32, 36, 40]) for (const call of [0, 10, 20, 30]) expect(at(call, hold), `${call}, ${hold}`).toBe(true)
  })

  it('step 5: nothing hangs over him from the bank to the ledge, wherever he left the Echo', () => {
    for (const hold of [16, 24, 32, 40]) {
      const p = standing(LOCH.end + 0.5, FLOOR, tall)
      const step = p.step.bind(p)
      p.step = (keys) => {
        step(keys)
        expect(p.sim.player.hitCeiling, `pressed after ${hold}`).toBe(false)
      }
      fan(p, { hold })
      expect(p.col).toBeGreaterThan(PIT.end - 1)
    }
  })

  it('step 6: 75 frames of every 240 for the Echo, and the gate stays open for 1.8 s once he is there, 1.2 s after a second lost', () => {
    const at = (call: number, late = 0): boolean => works(standing(96.5, FLOOR, tall), (p) => stream(p, { call: call % EEL_PERIOD_F, late }))
    expect(widest(150, 340, 5, (call) => at(call))).toBeGreaterThanOrEqual(75)
    for (const [late, spare] of [[0, 110], [60, 75]] as const) {
      const p = standing(96.5, FLOOR, tall)
      stream(p, { late })
      expect(p.sim.field.echoes[0].life, `${late} late`).toBeGreaterThanOrEqual(spare)
    }
  })

  it('step 8: 110 frames of every 240 at the flood, and half a second to step down from the block', () => {
    const ride = (how: Parameters<typeof flood>[1]): boolean => works(standing(127.8, RIM, tall), (p) => flood(p, how))
    expect(widest(120, 330, 5, (call) => ride({ call: call % EEL_PERIOD_F }))).toBeGreaterThanOrEqual(110)
    expect(widest(0, 48, 2, (out) => ride({ out }))).toBeGreaterThanOrEqual(30)
    // From just before the shock is over, with most of a second lost at the block.
    for (const late of [0, 30, 50]) expect(ride({ late }), `${late} late`).toBe(true)
  })
})

describe('the steps', () => {
  it('step 1: while the saw is out it cuts the Echo and never him, wherever he runs in; he drops back to the floor', () => {
    let cut = 0
    for (const tall of [false, true]) {
      for (const stop of [13.8, 14.1, 14.3]) {
        for (let call = 120; call < 180; call += 12) {
          const p = standing(5, FOOT, tall)
          if (works(p, (q) => shaft(q, { call, at: stop }))) continue
          cut += 1
          p.wait(150)
          expect([p.sim.deaths, p.sim.power, p.onSolid, p.row]).toEqual([0, tall ? 'super' : 'small', true, FOOT + 1])
        }
      }
    }
    expect(cut).toBeGreaterThan(15)
  })

  it('step 2: he can wait at the door, which hurts nobody and lets him through when it opens', () => {
    const p = standing(SHAFT.end + 2, FLOOR)
    for (let f = 0; f < 200; f++) p.step({ right: true })
    p.until('it is shut', () => p.sim.frames % 240 === 100, () => ({ right: true }))
    expect(p.sim.deaths).toBe(0)
    const q = standing(BELT.from + 1, FLOOR)
    q.until('it is shut', () => q.sim.frames % 240 === 100, () => ({ right: true }))
    expect(q.col).toBeGreaterThan(BELT.door - 1)
    q.wait(150)
    expect([q.sim.deaths, q.col < BELT.from]).toEqual([0, true])
    belt(q)
    expect(q.sim.deaths).toBe(0)
  })

  it('step 3: a fall costs no life, and from the floor below he gets up again', () => {
    for (const tall of [false, true]) {
      for (const col of [LIFT.from + 0.5, LIFT.gap + 0.2, LIFT.belt - 0.8]) {
        const p = standing(col, FLOOR + 1, tall)
        p.wait(40)
        expect([p.row, p.sim.deaths]).toEqual([LIFT.low, 0])
        const from = p.sim.frames
        if (p.col > LIFT.wall - 0.8) p.walkTo(LIFT.from + 1.4)
        p.jump(LIFT.from - 1.2, { hold: 40 })
        expect(p.row).toBe(FLOOR)
        expect(p.sim.frames - from).toBeLessThan(200)
      }
    }
  })

  it('step 3: the ride ends at a flag, so who runs into the saw comes back on the ledge', () => {
    for (const tall of [false, true]) {
      const p = standing(29, FLOOR, tall)
      lift(p)
      expect(p.sim.respawn.x).toBe(LIFT.ledge * TILE)
      const before = p.sim.deaths
      for (let f = 0; f < 600 && p.sim.deaths === before; f++) p.step(p.steer(LIFT.saw + 0.6))
      p.wait(240)
      if (!tall) expect(p.sim.deaths).toBe(1)
      expect([p.row, p.col < LIFT.saw]).toEqual([LEDGE, p.sim.deaths > 0])
    }
  })

  it('step 3: from the bank he sees the updraft, the wind, its panel and the belt', () => {
    const p = standing(LIFT.from - 5, FLOOR)
    p.walkTo(LIFT.from - 1.4)
    p.wait(60)
    const { x, y } = p.camera
    expect((LIFT.belt + 1) * TILE).toBeLessThan(x + logicalViewWidth(1920, 1080))
    expect((LIFT.top - 1) * TILE).toBeGreaterThan(y)
  })

  it('step 4: who swims under the wall without an Echo stands on the dry tiles, and gets up from there', () => {
    for (const tall of [false, true]) {
      const p = standing(LOCH.bank + 1, LOCH.level, tall)
      p.until('the dry tiles', () => p.onSolid && p.col >= LOCH.beach, () => ({ right: true }), 300)
      loch(p)
      expect([p.row, p.sim.deaths]).toEqual([FLOOR, 0])
    }
  })

  it('step 5: a fall costs two to three seconds: up one step to the bank he came from', () => {
    for (const tall of [false, true]) {
      for (const col of [PIT.from + 2.5, PIT.from + 5, PIT.end - 1.5]) {
        const p = standing(col, FLOOR + 1, tall)
        const from = p.sim.frames
        outOfPit(p)
        expect([p.row, p.sim.deaths]).toEqual([FLOOR, 0])
        expect(p.sim.frames - from).toBeLessThan(180)
      }
    }
  })

  it('step 6: as he comes to the flag he sees the gate, the switch and the water where he leaves his Echo', () => {
    const p = standing(PIT.wall - 1, FLOOR)
    p.pass(97.4)
    const { x, y } = p.camera
    expect(GATE * TILE).toBeGreaterThan(x)
    expect((STREAM.button + 1) * TILE).toBeLessThan(x + logicalViewWidth(1920, 1080))
    expect((GALLERY - 3) * TILE).toBeGreaterThan(y)
  })

  it('step 6: the flag makes him Super, and so the wall keeps him out of the eel’s water, swimming or on his Echo', () => {
    const p = standing(PIT.wall - 1, FLOOR)
    p.pass(100)
    expect(p.sim.power).toBe('super')
    for (let f = 0; f < 700; f++) p.step({ right: true, jump: f % 50 < 25, jumpPressed: f % 50 === 0, echoPressed: f === 120 })
    expect([p.sim.deaths, p.sim.power, p.sim.player.x + 12]).toEqual([0, 'super', STREAM.wall * TILE])
  })

  it('step 6: who is in the stream does not claim the hall’s flag', () => {
    const p = standing(STREAM.end - 1.5, POOL)
    p.wait(30)
    expect(p.sim.respawn.x).toBeLessThan(STREAM.from * TILE)
  })

  it('step 6: a plain jump from the bank lands on the gallery, small and Super, from anywhere, held long or tapped', () => {
    let tries = 0
    let there = 0
    for (const tall of [false, true]) {
      for (const run of [false, true]) {
        for (let col = 102; col <= 103.2; col += 0.2) {
          for (const hold of [8, 14, 30]) {
            for (const lead of [0, 12]) {
              const p = standing(col, POOL, tall, run)
              if (run) p.sim.player.meter = METER_MAX
              for (let t = 0; t < lead; t++) p.step({ left: true, sprint: run })
              const t0 = p.sim.frames
              p.until('down', () => p.sim.frames > t0 + 4 && p.onSolid, () => ({ left: true, sprint: run, jump: p.sim.frames < t0 + hold, jumpPressed: p.sim.frames === t0 }), 90)
              tries += 1
              if (p.row === GALLERY) there += 1
            }
          }
        }
      }
    }
    expect(there / tries).toBeGreaterThan(0.9)
  })

  it('in steps 3 to 5, and from the stream’s bank on, big Pip has a full jump of air wherever nothing is meant to stop him', () => {
    // Meant to stop him: below the chimney's wall, the low way in with the flag, the front of the gate, the wall before the eel, the canopy and
    // the roof over the flood, and the way back below it.
    const meant = (col: number, row: number): boolean => row === FLOOR || (row === GALLERY && col === GATE + 1) || (row >= BLOCK_ROW && col >= STEPS.rim + 2)
    for (const { col, row, water } of allPlaces()) {
      if (water || col < LIFT.from - 5 || (col >= PIT.wall && col < STREAM.edge) || (col >= STREAM.edge && meant(col, row)) || (col === LIFT.wall && row === LIFT.low) || (col < LOCH.end && row > LOCH.level)) continue
      let clear = 0
      while (clear < 6 && !isSolid(tileAt(MAP, col, row - 1 - clear))) clear += 1
      expect(clear, `over ${col},${row}`).toBe(6)
    }
  })

  it('steps 7 and 8: up behind the gate and out to the rim with jumps alone, small and Super', () => {
    for (const tall of [false, true]) {
      for (const col of [97, 97.6, 98.2]) {
        const p = standing(col, GALLERY, tall)
        stair(p)
        expect(p.row).toBe(HALL)
      }
      const q = standing(STEPS.from - 6, HALL, tall)
      out(q)
      expect([q.row, q.echoes.length]).toEqual([RIM, 0])
    }
  })

  it('step 8: at the block his Echo waits below him, slides on as he hops, and who falls into the leap floats up at the rim again', () => {
    for (const tall of [false, true]) {
      const p = standing(FLOOD.from + 0.6, RIM + 0.1, tall)
      p.echo()
      for (let f = 0; f < 60; f++) p.step({ right: true })
      const { echoCol } = p
      for (let f = 0; f < 40; f++) p.step({ right: true })
      expect([p.echoCol, p.sim.player.onPlatform]).toEqual([echoCol, true])
      p.jump(FLOOD.block + 0.3, { hold: 16 })
      expect(p.row).toBe(BLOCK_ROW)
      expect(p.echoCol).toBeGreaterThan(echoCol + 1)
      const q = standing(FLOOD.end + 1, RIM, tall)
      q.until('the rim', () => q.onSolid && q.row <= RIM, () => (q.row < RIM + 0.8 ? { left: true } : q.steer(TUBE.from + 0.6)), 700)
      expect([q.col < TUBE.from, q.sim.deaths]).toEqual([true, 0])
    }
  })

  it('step 8: from the flood he sees the flag before he leaves the Echo', () => {
    const p = standing(TUBE.from - 1, RIM)
    p.until('the water', () => p.col > FLOOD.from, () => ({ right: true }))
    p.wait(20)
    expect((FLOOD.far + 2) * TILE).toBeLessThan(p.camera.x + logicalViewWidth(1920, 1080))
  })
})

describe('the places to stand', () => {
  const places = allPlaces()

  it('leaves at least nine free rows over each of them', () => {
    expect(Math.min(...places.filter(({ water }) => !water).map(({ row }) => row))).toBeGreaterThanOrEqual(9)
  })

  // Every one of them is tried in the slow file.
  it('leads from a sample of them, and from inside every water, to the flag', () => {
    const some = places.filter(({ col, row }) => (col * 3 + row) % 9 === 0)
    expect(some.filter(({ water }) => water).length).toBeGreaterThan(5)
    for (const { col, row, water } of some) {
      const p = standing(col + 0.1, water ? row + 0.2 : row, col % 2 === 0)
      playOn(p, { run: false, coins: false })
      expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
    }
  })
})
