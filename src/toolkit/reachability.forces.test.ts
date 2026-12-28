/**
 * The exact state key on a level that carries World 4's frame-clocked forces.
 *
 * A fan's blow direction (`fanDirection`) and a Spark-Eel's calm/announcement/shock phase (`eelPhase`)
 * are pure functions of the frame on their own 240-frame cycles. Without their phase in the key, two
 * states on opposite halves of a fan's cycle or in calm and in shock were taken for one, so the search
 * merged a wait with the spot it started from and could drop the way that works. These tests pin the
 * key, the surviving signature and the "only when the level carries one" rule the other levels rely on
 * for their speed.
 */
import { describe, expect, it } from 'vitest'
import { EEL_PERIOD_F, FAN_PERIOD_F } from '../game/forces.ts'
import { createSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { stateKey, survivingSignature } from './reachability.ts'

const FAN_ROOM = ['##########', '#........#', '#S...E..F#', '##########'] as const
const EEL_ROOM = ['##########', '#........#', '#S..Z...F#', '##########'] as const
const PLAIN_ROOM = ['##########', '#........#', '#S......F#', '##########'] as const

function atFrame(rows: readonly string[], frames: number) {
  const sim = createSim(parseLevel(rows))
  sim.frames = frames
  return sim
}

describe('the exact state key keys World 4’s force clocks', () => {
  it('tells a fan blowing right from the same fan blowing left, and repeats after its period', () => {
    const right = stateKey(atFrame(FAN_ROOM, 0))
    const left = stateKey(atFrame(FAN_ROOM, 120))
    expect(right).not.toBe(left)
    expect(stateKey(atFrame(FAN_ROOM, FAN_PERIOD_F))).toBe(right)
    expect(survivingSignature(atFrame(FAN_ROOM, 0))).not.toBe(survivingSignature(atFrame(FAN_ROOM, 120)))
  })

  it('tells a Spark-Eel calm from the same eel in shock, and repeats after its period', () => {
    const calm = stateKey(atFrame(EEL_ROOM, 0))
    const shock = stateKey(atFrame(EEL_ROOM, 200))
    expect(calm).not.toBe(shock)
    expect(stateKey(atFrame(EEL_ROOM, EEL_PERIOD_F))).toBe(calm)
    expect(survivingSignature(atFrame(EEL_ROOM, 0))).not.toBe(survivingSignature(atFrame(EEL_ROOM, 200)))
  })

  it('leaves the frame out of the key on a room with neither clock, so other levels do not slow down', () => {
    expect(stateKey(atFrame(PLAIN_ROOM, 0))).toBe(stateKey(atFrame(PLAIN_ROOM, 1)))
    expect(stateKey(atFrame(PLAIN_ROOM, 0))).toBe(stateKey(atFrame(PLAIN_ROOM, 239)))
  })
})

describe('the surviving signature ignores the refusal and growth feedback', () => {
  it('a shown or pending refusal and the flag bubble never change the surviving signature', () => {
    const sim = atFrame(PLAIN_ROOM, 0)
    const base = survivingSignature(sim)
    const detail = { reason: 'wall' as const, box: { x: 0, y: 0, w: 32, h: 4 }, parts: [{ x: 0, y: 0, w: 8, h: 4 }] }
    sim.echoRefusal = detail
    expect(survivingSignature(sim), 'a shown refusal').toBe(base)
    sim.pendingRefusal = detail
    expect(survivingSignature(sim), 'a pending refusal').toBe(base)
    sim.pendingLimitRefused = true
    expect(survivingSignature(sim), 'a pending supply refusal').toBe(base)
    sim.flagGrew = true
    expect(survivingSignature(sim), 'the flag-growth bubble').toBe(base)
  })
})
