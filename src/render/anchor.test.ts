import { describe, expect, it } from 'vitest'
import { overlayOrigin, spriteOrigin } from './anchor.ts'

describe('sprite anchoring', () => {
  it('stands the sprite on the hitbox floor: its last row is the floor row', () => {
    const box = { x: 288, y: 176, w: 16, h: 16 }
    const o = spriteOrigin(box, 18, 18)
    expect(o.y + 18).toBe(box.y + box.h)
  })

  it('centres a wider sprite on the hitbox', () => {
    expect(spriteOrigin({ x: 288, y: 176, w: 16, h: 16 }, 18, 18).x).toBe(287)
    expect(spriteOrigin({ x: 100, y: 178, w: 12, h: 14 }, 16, 16).x).toBe(98)
  })

  it('keeps a fractional hitbox on whole pixels without sinking it', () => {
    const o = spriteOrigin({ x: 10.4, y: 167.6, w: 16, h: 24 }, 18, 27)
    expect(Number.isInteger(o.x) && Number.isInteger(o.y)).toBe(true)
    expect(o.y + 27).toBe(Math.round(167.6 + 24))
  })

  it('centres an overlay on the sprite, not on the hitbox floor', () => {
    const box = { x: 288, y: 176, w: 16, h: 16 }
    const sprite = spriteOrigin(box, 18, 18)
    // The 30 px Glow-Bat aura on its 18 px sprite: the aura's centre is the sprite's centre.
    const aura = overlayOrigin(box, 18, 18, 30, 30)
    expect(aura.x + 15).toBe(sprite.x + 9)
    expect(aura.y + 15).toBe(sprite.y + 9)
    expect(aura.y).toBe(sprite.y - 6)
    // Anchoring the aura to the hitbox floor instead (the old placement) put its centre 6 px above.
    expect(spriteOrigin(box, 30, 30).y + 15).toBe(sprite.y + 9 - 6)
    // The 26 px Mirror-Slime aura on the same 18 px sprite.
    const slimeAura = overlayOrigin(box, 18, 18, 26, 26)
    expect(slimeAura.x + 13).toBe(sprite.x + 9)
    expect(slimeAura.y + 13).toBe(sprite.y + 9)
  })
})
