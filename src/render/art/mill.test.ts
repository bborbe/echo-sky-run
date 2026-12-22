import { describe, expect, it } from 'vitest'
import { PISTON_CYCLE_F, PISTON_HALF_F } from '../../game/props.ts'
import { STAMP_WARN_F, stampLook } from './mill.ts'

const cycle = Array.from({ length: PISTON_CYCLE_F }, (_, t) => t)

describe("a press's stamp", () => {
  it('is quiet until its warning, 0.4 s before it comes down', () => {
    expect(STAMP_WARN_F).toBe(24)
    for (const t of cycle.filter((t) => t < PISTON_HALF_F - STAMP_WARN_F)) expect(stampLook(t, false), `frame ${t}`).toEqual({ falling: false, lit: false, shake: 0 })
  })

  it('warns with three blinks and shakes on every frame', () => {
    const warning = cycle.slice(PISTON_HALF_F - STAMP_WARN_F, PISTON_HALF_F).map((t) => stampLook(t, false))
    expect(warning.map((look) => (look.lit ? '#' : '.')).join('')).toBe('####....####....####....')
    expect(warning.every((look) => !look.falling && Math.abs(look.shake) === 1)).toBe(true)
    expect(new Set(warning.map((look) => look.shake)).size).toBe(2)
  })

  it('is lit and steady all the way down', () => {
    for (const t of cycle.filter((t) => t >= PISTON_HALF_F)) expect(stampLook(t, false), `frame ${t}`).toEqual({ falling: true, lit: true, shake: 0 })
  })

  it('never shakes with reduced motion, and blinks all the same', () => {
    for (const t of cycle) expect(stampLook(t, true), `frame ${t}`).toEqual({ ...stampLook(t, false), shake: 0 })
  })
})
