// B-1 step 5's first lamp (col 131) gives its ghost 330 frames instead of 240, so a player who rides
// across at the operator's pace — the far lamp reached 216 frames after the first ghost was left, the
// second ghost left 90 frames later — still has both ghosts out at once and gate 157 opens. Every
// other lamp, room and level keeps the shipped life.

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { applyRunStart } from '../../game/run-start.ts'
import { createSim, stepSim, type SimInput } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { roomLampLifeF, roomLamps } from '../../game/echo-rooms.ts'
import { profileRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'
import { playTestB1Moves, playTestB1ToStep5, testB1Step5Moves, TEST_B_1_PROFILE } from './test-b-1.route.ts'

const map = parseLevel(LEVEL_ROWS)
const rules = profileRules(LEVEL_META as never)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** Place one Echo from the lamp Pip starts on: touch the lamp, jump, press Echo mid-air. */
function placeFrom(
  col: number,
  feetRow: number,
  assists = NO_ASSISTS,
  simRules = rules,
): { readonly maxLife: number | undefined; readonly ringLife: number | undefined; readonly lampBefore: string; readonly lampAfter: string } {
  const sim = createSim(map, assists, simRules)
  applyRunStart(sim, map, { x: col * TILE, y: feetRow * TILE - 14 })
  stepSim(sim, IDLE)
  const lampBefore = sim.lampGhosts.join(',')
  for (let i = 0; i < 6; i++) stepSim(sim, { ...IDLE, jump: i < 8, jumpPressed: i === 0 })
  stepSim(sim, { ...IDLE, jump: true, echoPressed: true })
  const echo = sim.field.echoes[sim.field.echoes.length - 1]
  return { maxLife: echo?.maxLife, ringLife: echo?.ringLife, lampBefore, lampAfter: sim.lampGhosts.join(',') }
}

describe('B-1 step 5\'s first lamp gives its ghost 330 frames, every other lamp keeps 240', () => {
  it('the first lamp of step 5 (col 131) gives 330; the far lamp (col 151) and step 4\'s lamp (col 106) give 240', () => {
    const first = placeFrom(131, 14)
    expect(first.lampBefore, 'lamp 131 carried its ghost').toBe('carried,home')
    expect(first.lampAfter, 'lamp 131 went out').toBe('out,home')
    expect(first.maxLife).toBe(330)
    expect(first.ringLife, 'the timer ring follows the lamp\'s own 330').toBe(330)
    const far = placeFrom(151, 14)
    expect(far.lampBefore, 'lamp 151 carried its ghost').toBe('home,carried')
    expect(far.maxLife).toBe(240)
    expect(far.ringLife, 'a normal Echo keeps the shipped ring').toBeUndefined()
    const step4 = placeFrom(106, 14)
    expect(step4.lampBefore, 'lamp 106 carried its ghost').toBe('carried,home')
    expect(step4.maxLife).toBe(240)
    expect(step4.ringLife).toBeUndefined()
  })

  it('the lifetime assist still gives the lamp\'s ghost 360 (never 330), and its ring keeps the shipped measure', () => {
    const long = placeFrom(131, 14, { ...NO_ASSISTS, longEcho: true })
    expect(long.maxLife, 'the assist lengthens the lamp ghost to 360').toBe(360)
    expect(long.ringLife, 'a 360 Echo keeps the shipped ring').toBeUndefined()
  })

  it('a level with its own life (1-S, 360 f) is not shortened by the lamp', () => {
    const own = placeFrom(131, 14, NO_ASSISTS, { ...rules, echoLifeF: 360 })
    expect(own.maxLife).toBe(360)
    expect(own.ringLife).toBeUndefined()
  })

  it('no other room declares a lamp life: only step 5\'s first lamp', () => {
    const rows: string[] = []
    for (let room = 0; room < rules.echoRooms!.length; room++) {
      for (let lamp = 0; lamp < roomLamps(rules.echoRooms, room).length; lamp++) {
        const life = roomLampLifeF(rules.echoRooms, room, lamp)
        if (life !== undefined) rows.push(`${room}:${lamp}=${life}`)
      }
    }
    expect(rows).toEqual(['5:0=330'])
    expect(rules.echoLifeF, 'the level keeps no life of its own').toBeUndefined()
  })
})

describe('B-1 step 5 at the operator\'s pace: far lamp at 216 frames, second ghost 90 later', () => {
  it('gate 157 opens while the first ghost is still out', () => {
    const sim = createSim(map, NO_ASSISTS, TEST_B_1_PROFILE.rules)
    playTestB1ToStep5(sim)
    expect(sim.echoRoom, 'step 5 is the current room').toBe(5)
    const f0 = sim.frames
    let firstEchoF = -1
    let farLampF = -1
    let secondEchoF = -1
    let gateF = -1
    let firstLifeAtSecond = -1
    let firstMaxLife = -1
    let secondMaxLife = -1
    let prevEchoes = 0
    let prevLamp = sim.lampGhosts.join(',')
    let prevGate = false
    playTestB1Moves(sim, testB1Step5Moves(135.1, 69, 7), (s) => {
      const f = s.frames - f0
      if (s.field.echoes.length > prevEchoes) {
        const placed = s.field.echoes[s.field.echoes.length - 1]!
        if (firstEchoF < 0) {
          firstEchoF = f
          firstMaxLife = placed.maxLife ?? 0
        } else if (secondEchoF < 0) {
          secondEchoF = f
          secondMaxLife = placed.maxLife ?? 0
          firstLifeAtSecond = s.field.echoes[0]!.life
        }
      }
      prevEchoes = s.field.echoes.length
      const lamps = s.lampGhosts.join(',')
      if (lamps !== prevLamp) {
        if (farLampF < 0 && s.lampGhosts[1] === 'carried') farLampF = f
        prevLamp = lamps
      }
      const gate = s.switches.doors.find((d) => d.x === 157 * TILE)?.open === true
      if (gate !== prevGate) {
        if (gate && gateF < 0) gateF = f
        prevGate = gate
      }
    })
    expect(firstMaxLife, 'the first ghost lives 330 frames').toBe(330)
    expect(secondMaxLife, 'the far lamp\'s ghost lives 240 frames').toBe(240)
    expect(farLampF - firstEchoF, 'far lamp reached 216 frames after the first ghost was left').toBe(216)
    expect(secondEchoF - farLampF, 'the second ghost left 90 frames later').toBe(90)
    // 306 frames separate the two ghosts: the shipped 240 would have expired long before the second.
    expect(secondEchoF - firstEchoF).toBeGreaterThan(240)
    expect(firstLifeAtSecond, 'the first ghost is still out when the second is left').toBeGreaterThan(0)
    expect(gateF, 'gate 157 opened').toBeGreaterThan(0)
    expect(gateF, 'the gate opened while the first ghost was still out').toBeLessThan(firstEchoF + 330)
    expect(sim.deaths, 'no death on the way').toBe(0)
  })
})
