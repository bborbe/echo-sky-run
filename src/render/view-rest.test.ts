import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_W } from '../echo/echo.ts'
import { SMALL_H } from '../physics/constants.ts'
import { createPlayer } from '../physics/player.ts'
import { viewSettles } from './view-rest.ts'

/** Pip with his feet at y 100: in the air, on ground, or on a one-way top that is no tile. */
function pip(on: 'air' | 'ground' | 'platform') {
  const p = createPlayer(200, 100 - SMALL_H)
  p.h = SMALL_H
  p.grounded = on !== 'air'
  p.onPlatform = on === 'platform'
  return p
}
const echo = (vx: number | undefined, x = 195, y = 100) => ({ x, y, w: ECHO_W, h: ECHO_H, vx })
const deck = { x: 150, y: 100, w: 96, h: 16 }

describe('whether the view settles under Pip', () => {
  it('does on ground and not in the air, whatever Echo is about', () => {
    expect(viewSettles(pip('ground'), [echo(3)])).toBe(true)
    expect(viewSettles(pip('air'), [echo(3)])).toBe(false)
    expect(viewSettles(pip('air'), [])).toBe(false)
  })

  it('does not on an Echo under way, in either direction, and does once it stops', () => {
    expect(viewSettles(pip('platform'), [echo(3)])).toBe(false)
    expect(viewSettles(pip('platform'), [echo(-1.25)])).toBe(false)
    expect(viewSettles(pip('platform'), [echo(0)])).toBe(true)
    // World 1's Echo has no speed at all.
    expect(viewSettles(pip('platform'), [echo(undefined)])).toBe(true)
  })

  it('does on a tread, a rod or a deck, also while an Echo flies elsewhere or level with the deck', () => {
    expect(viewSettles(pip('platform'), [echo(3, 400), echo(3, 195, 60)])).toBe(true)
    expect(viewSettles(pip('platform'), [echo(3)], [deck])).toBe(true)
    expect(viewSettles(pip('platform'), [echo(3)], [{ ...deck, y: 160 }])).toBe(false)
  })

  it('is what every follower of Pip asks, so none measures a view the game does not draw', () => {
    for (const file of ['./renderer.ts', './preview.ts', '../toolkit/autopilot.ts', '../levels/scripted-route.ts']) {
      expect(readFileSync(new URL(file, import.meta.url), 'utf8'), file).toMatch(/camera\.update\([\s\S]{0,300}?viewSettles\(/)
    }
  })
})
