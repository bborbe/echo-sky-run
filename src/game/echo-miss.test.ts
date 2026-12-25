// The miss mark's state machine: the mark shows where the ghost was when the Chaser caught Pip — the
// ghost out at the catch, or where the last one faded in this room. The fade spot is consumed by the
// catch that shows it: a later catch with no ghost out never redisplays a previous attempt's spot.

import { describe, expect, it } from 'vitest'
import { ECHO_MISS_F, stepEchoMiss, type EchoMissState, type EchoMissStep } from './echo-miss.ts'

const fresh = (): EchoMissState => ({ echoMiss: null, ghostFade: null })
const calm: EchoMissStep = { roomChanged: false, diedOrRestarted: false, missMark: true, ghostBefore: undefined, ghostOutAfter: false }
const catchWith = (o: Partial<EchoMissStep> = {}): EchoMissStep => ({ ...calm, diedOrRestarted: true, ...o })

describe('the miss mark state', () => {
  it('remembers where the last ghost faded, and shows it at the catch when no ghost is out', () => {
    const s = fresh()
    stepEchoMiss(s, { ...calm, ghostBefore: { x: 100, y: 50 }, ghostOutAfter: false })
    expect(s.ghostFade).toEqual({ x: 100, y: 50 })
    expect(s.echoMiss).toBeNull()
    stepEchoMiss(s, catchWith())
    expect(s.echoMiss).toEqual({ x: 100, y: 50, frames: 0 })
  })

  it('consumes the fade spot on the catch: a second catch with no ghost out shows no mark', () => {
    const s = fresh()
    stepEchoMiss(s, { ...calm, ghostBefore: { x: 100, y: 50 }, ghostOutAfter: false })
    stepEchoMiss(s, catchWith())
    expect(s.echoMiss).toEqual({ x: 100, y: 50, frames: 0 })
    expect(s.ghostFade, 'consumed').toBeNull()
    // The mark fades over ECHO_MISS_F frames.
    for (let f = 0; f < ECHO_MISS_F - 1; f++) stepEchoMiss(s, calm)
    expect(s.echoMiss?.frames).toBe(ECHO_MISS_F - 1)
    stepEchoMiss(s, calm)
    expect(s.echoMiss, 'gone after ECHO_MISS_F frames').toBeNull()
    // A second catch without a ghost out (the previous attempt's fade spot is gone): no mark.
    stepEchoMiss(s, catchWith())
    expect(s.echoMiss, 'the old fade spot is not shown again').toBeNull()
  })

  it('a catch with a ghost out marks the ghost’s own spot, not the old fade spot', () => {
    const s = fresh()
    stepEchoMiss(s, { ...calm, ghostBefore: { x: 100, y: 50 }, ghostOutAfter: false })
    stepEchoMiss(s, catchWith({ ghostBefore: { x: 200, y: 60 } }))
    expect(s.echoMiss).toEqual({ x: 200, y: 60, frames: 0 })
    expect(s.ghostFade).toBeNull()
  })

  it('a new room clears the mark and the fade spot; a room without the miss mark keeps no mark', () => {
    const s = fresh()
    stepEchoMiss(s, { ...calm, ghostBefore: { x: 100, y: 50 }, ghostOutAfter: false })
    stepEchoMiss(s, catchWith())
    stepEchoMiss(s, { ...calm, roomChanged: true })
    expect(s.echoMiss).toBeNull()
    expect(s.ghostFade).toBeNull()
    const t = fresh()
    stepEchoMiss(t, { ...calm, ghostBefore: { x: 100, y: 50 }, ghostOutAfter: false })
    stepEchoMiss(t, catchWith({ missMark: false }))
    expect(t.echoMiss, 'no mark in a room that does not declare it').toBeNull()
    expect(t.ghostFade, 'the stale fade spot is dropped on the death all the same').toBeNull()
  })

  it('a new ghost placed leaves the mark to fade and drops the fade spot', () => {
    const s = fresh()
    stepEchoMiss(s, { ...calm, ghostBefore: { x: 100, y: 50 }, ghostOutAfter: false })
    stepEchoMiss(s, catchWith())
    stepEchoMiss(s, { ...calm, ghostOutAfter: true })
    expect(s.ghostFade).toBeNull()
    expect(s.echoMiss?.frames).toBe(1)
  })
})
