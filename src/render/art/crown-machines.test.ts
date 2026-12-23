import { describe, expect, it } from 'vitest'
import { hatchTiles } from '../crown-machines.ts'
import { lampAt, SHOW_F } from '../crown-shown.ts'
import { CROWN_INKS, FACE, GATE, GATE_H, GATE_JAMB, GATE_OPEN, GATE_W, flagMask, goalMask, hatch, lampMask, switchMask } from './crown-machines.ts'
import type { Mask } from './mask.ts'
import { CROWN_TERRAIN, INK } from './palette.ts'

const grey = (ch: string): number => {
  if (ch === '.') return 190
  const n = parseInt(CROWN_INKS[ch].slice(1), 16)
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)
}
/** How many pixels differ plainly without colour; the sky behind an open pixel is a middle grey. */
const apart = (a: Mask, b: Mask): number => a.reduce((n, row, y) => n + [...row].filter((ch, x) => Math.abs(grey(ch) - grey(b[y][x])) > 45).length, 0)
const letters = (mask: Mask): Set<string> => new Set(mask.join('').replace(/\./g, ''))

describe('the machines of the Crown', () => {
  const all: readonly (readonly [string, Mask])[] = [
    ['gate', GATE], ['open gate', GATE_OPEN], ['hatch', hatch(3, false)], ['open hatch', hatch(3, true)], ['switch', switchMask(false)], ['pressed switch', switchMask(true)],
    ['lit lamp', lampMask('lit')], ['dark lamp', lampMask('dark')], ['flash', lampMask('flash')], ['flag', flagMask(false)], ['claimed flag', flagMask(true)], ['goal', goalMask(0)],
  ]

  it.each(all)('%s: every row as long as the others, every letter with an ink', (_, mask) => {
    expect(new Set(mask.map((row) => row.length)).size).toBe(1)
    for (const ch of letters(mask)) expect(CROWN_INKS[ch], ch).toMatch(/^#[0-9A-F]{6}$/i)
  })

  it('gives the ghost’s light blue to what is his, and to nothing else', () => {
    const blue = (mask: Mask): boolean => ['R', 'e', 'k'].some((ch) => letters(mask).has(ch))
    expect(all.filter(([, mask]) => !blue(mask)).map(([name]) => name)).toEqual(['dark lamp', 'flag', 'claimed flag', 'goal'])
    expect([CROWN_INKS.e, CROWN_INKS.R, CROWN_INKS.k]).toEqual([INK.echo, INK.echoRim, INK.echoDeep])
  })

  it('shows each state by shape, plain also in grey', () => {
    expect(apart(GATE, GATE_OPEN)).toBeGreaterThan(300)
    expect(apart(hatch(3, false), hatch(3, true))).toBeGreaterThan(500)
    expect(apart(switchMask(false), switchMask(true))).toBeGreaterThan(50)
    expect(apart(lampMask('lit'), lampMask('dark'))).toBeGreaterThan(90)
    expect(apart(flagMask(false), flagMask(true))).toBeGreaterThan(250)
  })

  it('draws a gate exactly on its box, and leaves its doorway free when it is open', () => {
    for (const mask of [GATE, GATE_OPEN]) expect([mask[0].length, mask.length]).toEqual([GATE_W, GATE_H])
    expect(GATE.join('')).not.toContain('.')
    for (const row of GATE_OPEN) expect(row.slice(GATE_JAMB, GATE_W - GATE_JAMB)).toBe('.'.repeat(GATE_W - GATE_JAMB * 2))
  })

  it('makes a shut hatch a floor with the ground’s own bright line, and an open one a free shaft', () => {
    for (const tiles of [2, 3]) {
      const shut = hatch(tiles, false)
      expect([shut[0].length, shut.length]).toEqual([tiles * 16, GATE_H])
      expect(CROWN_INKS.I).toBe(CROWN_TERRAIN.lip)
      for (const y of [1, 2]) expect([...shut[y]].filter((ch) => ch === 'I').length).toBeGreaterThanOrEqual(tiles * 16 - 4)
      for (const row of hatch(tiles, true)) expect(row.slice(5, -5)).toBe('.'.repeat(tiles * 16 - 10))
    }
  })

  it('counts gates side by side as one hatch, drawn from its first, and a lone gate as a gate', () => {
    const door = (x: number, y = 0): { x: number; y: number; open: boolean } => ({ x, y, open: false })
    const doors = [door(16), door(32), door(48), door(96), door(64, 48)]
    expect(doors.map((d) => hatchTiles(doors, d))).toEqual([3, 0, 0, 1, 1])
  })

  it('takes the ghost out of a shown lamp and brings him home, once in every showing', () => {
    const kinds = (look: 'taken' | 'coming'): string[] => {
      const seen: string[] = []
      for (let f = 0; f < SHOW_F; f++) {
        const { kind } = lampAt(look, f, 0, 0)
        if (seen.at(-1) !== kind) seen.push(kind)
      }
      return seen
    }
    expect(kinds('taken')).toEqual(['taken', 'dark', 'lit'])
    expect(kinds('coming')).toEqual(['coming', 'lit', 'dark'])
    expect(new Set(FACE.map((row) => row.length)).size).toBe(1)
  })
})
