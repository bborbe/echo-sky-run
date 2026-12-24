// The board at 4-3's start: the press, the ghost over the belt, and the ride at the belt's speed.
import { describe, expect, it } from 'vitest'
import { BELT_F, beltPicture } from './belt-board.ts'
import type { ArtKit } from '../levels/art-kit.ts'
import { signLineStyle } from '../ui/sign-line.ts'
import { LEVEL_META } from '../levels/test/test-4-3.level.ts'
import { LEVEL_META as ROOM_META } from '../levels/test/test-4-4.level.ts'

describe('the belt board', () => {
  it('has its line of text at the top of the screen, clear of the belt it is about; no other board of the works moves its line', () => {
    const last = (kit: ArtKit): Record<string, string> => Object.fromEntries(signLineStyle(kit).split(';').map((p) => p.split(':')))
    expect(last(LEVEL_META.artKit)).toMatchObject({ top: '20px', bottom: 'auto' })
    expect(last({ name: 'tempest-works' })).toMatchObject({ bottom: '48px' })
    expect(last(ROOM_META.artKit)).toMatchObject({ bottom: '48px', 'font-size': '16px', color: '#fff3d0', border: '1px solid #f0a050' })
  })

  it('is the one at the start of 4-3', () => {
    expect(LEVEL_META.artKit.board).toBe('belt')
  })

  it('shows the ghost from the press on, and carries it along with Pip on it at a pixel a frame', () => {
    const at = Array.from({ length: BELT_F }, (_, f) => beltPicture(f))
    const press = at.findIndex((p) => p.pressed)
    expect(at.findIndex((p) => p.ghost)).toBe(press)
    // He is in the air as he presses, and stands on it before it moves off.
    expect(at[press].up).toBeGreaterThan(0)
    const moves = at.findIndex((p, f) => f > 0 && p.x > at[f - 1].x)
    expect(at.slice(moves).every((p) => p.ghost && p.up === 0)).toBe(true)
    const steps = at.slice(1).map((p, f) => p.x - at[f].x)
    expect(new Set(steps)).toEqual(new Set([0, 1]))
    expect(steps.filter((s) => s === 1).length).toBeGreaterThan(25)
  })

  it('stands still with reduced motion, in the middle of the ride and with the key up', () => {
    const still = beltPicture(null)
    expect([still.ghost, still.pressed, still.up]).toEqual([true, false, 0])
    expect(still.x).toBeGreaterThan(beltPicture(0).x)
  })
})
