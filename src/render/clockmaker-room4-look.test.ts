// Room 4's picture (version A): the warning line grows, the blow wave is drawn at its true height on
// exactly the 18 frames that hurt and never on the ledge, the three lamps read as shapes, the mouth box
// turns solid gold when C would work, and reduced motion holds the wave still.
import { describe, expect, it } from 'vitest'
import { paintClockmakerRoom4 } from './clockmaker-plain.ts'
import {
  CM4_BLOW_H,
  CM4_LEDGE,
  CM4_MOUTH_ZONE,
  CM4_SLIT,
  CM_FLOOR_Y,
  CM_ROOM4,
  clockmakerHit,
  clockmakerView,
  createClockmakerState,
  stepClockmaker,
  type ClockmakerView,
} from '../boss/clockmaker.ts'
import { Pixels } from './pixel-canvas.ts'

const WALL = CM4_SLIT.x + CM4_SLIT.w
const WAVE_COLORS = ['#f03b2e', '#a82018', '#ffffff']
const WARN_LINE = '#ff9a2e'
const WARN_SPARK = '#ffd34a'
const WARN_RIM = '#2a1e14'
const GOLD = '#ffd34a'
const OUTLINE = '#f7f1c6'
const LAMP_GREEN = '#55d66b'
const LAMP_AMBER = '#c98a2a'
const LAMP_RED = '#ff4438'
const WHITE = '#ffffff'
const LAMP_GLOW = '#fff2a8'

function viewAt(cycleF: number): ClockmakerView {
  const state = createClockmakerState(4)
  for (let f = 0; f < 960 && state.cycleF !== cycleF; f++) stepClockmaker(state, [])
  return clockmakerView(state)
}

function paint(view: ClockmakerView, o: { gold?: boolean; reducedMotion?: boolean; echoes?: { x: number; y: number; w: number; h: number }[]; ghostLife?: number; lampGhost?: 'home' | 'carried' | 'out' } = {}): Pixels {
  return paintClockmakerRoom4({
    view,
    player: { x: 224, y: 50, w: 12, h: 14 },
    echoes: o.echoes ?? [],
    cameraLeft: 0,
    cameraWidth: 432,
    scale: 1,
    gold: o.gold,
    reducedMotion: o.reducedMotion,
    ghostLife: o.ghostLife,
    lampGhost: o.lampGhost,
  })
}

const waveAt = (px: Pixels, x: number, y: number): boolean => WAVE_COLORS.includes(px.at(x, y).toLowerCase())
const at = (px: Pixels, x: number, y: number): string => px.at(Math.round(x), Math.round(y)).toLowerCase()

describe('room 4 picture: the warning line grows, then the blow wave at its true height', () => {
  it('the warning is a bright orange line with a dark rim and a small spark at its tip: half-grown at 20, full at 41, gone at 42', () => {
    const w20 = paint(viewAt(20))
    expect(at(w20, 300, CM_FLOOR_Y - 2), 'half-grown bright core').toBe(WARN_LINE)
    expect(at(w20, 300, CM_FLOOR_Y - 5), 'dark rim above the core').toBe(WARN_RIM)
    expect(at(w20, 300, CM_FLOOR_Y - 1), 'dark rim below the core').toBe(WARN_RIM)
    expect(at(w20, 280, CM_FLOOR_Y - 4), 'the growing tip is a bright spark').toBe(WARN_SPARK)
    expect(at(w20, 278, CM_FLOOR_Y - 5), 'the spark has a dark rim').toBe(WARN_RIM)
    expect(at(w20, 160, CM_FLOOR_Y - 2), 'not yet at the wall').not.toBe(WARN_LINE)
    expect(at(paint(viewAt(41)), 160, CM_FLOOR_Y - 2), 'full line at the wall').toBe(WARN_LINE)
    expect(at(paint(viewAt(42)), 160, CM_FLOOR_Y - 2), 'the warning is gone when the blow lands').not.toBe(WARN_LINE)
  })

  it('the wave is drawn at its true height on every hurting frame 42..59 and never before, and the ledge stays clear', () => {
    for (let c = 0; c <= 59; c++) {
      const view = viewAt(c)
      const px = paint(view)
      const hurting = c >= 42
      expect(waveAt(px, 250, CM_FLOOR_Y - 3), `cycle ${c}: wave drawn at the floor`).toBe(hurting)
      if (hurting) {
        const h = CM4_BLOW_H[0]!
        expect(waveAt(px, 250, CM_FLOOR_Y - h + 3), `cycle ${c}: true height ${h}`).toBe(true)
        expect(waveAt(px, 250, CM_FLOOR_Y - h - 1), `cycle ${c}: nothing above the true height`).toBe(false)
        expect(waveAt(px, 150, CM_FLOOR_Y - 3), `cycle ${c}: reaches the wall`).toBe(true)
        expect(waveAt(px, 410, CM_FLOOR_Y - 3), `cycle ${c}: reaches the right wall`).toBe(true)
      }
    }
    // The drawn frame is exactly the hurting frame of the model's own rule (a grounded Pip on the floor).
    const state = createClockmakerState(4)
    for (let c = 0; c < 60; c++) {
      while (state.cycleF !== c) stepClockmaker(state, [])
      const hurts = clockmakerHit(state, 250, CM_FLOOR_Y - 14, 12, 14, true) === 'blow'
      expect(hurts, `model hurts at ${c}`).toBe(c >= 42)
    }
    // The ledge is spared: no wave colour anywhere on or just above the ledge.
    const blow = paint(viewAt(42))
    for (const [x, y] of [[CM4_LEDGE.x + 2, CM4_LEDGE.y - 1], [CM4_LEDGE.x + 20, CM4_LEDGE.y - 2], [CM4_LEDGE.x + 40, CM4_LEDGE.y - 1]] as const) {
      expect(waveAt(blow, x, y), `ledge ${x},${y} clear`).toBe(false)
    }
    expect(CM4_LEDGE.y, 'the ledge is above the floor wave').toBeLessThan(CM_FLOOR_Y - 20)
  })

  it('the second and third blows reach their own heights (10 and 14 px)', () => {
    for (const [c, h] of [
      [102, CM4_BLOW_H[1]!],
      [162, CM4_BLOW_H[2]!],
    ] as const) {
      const px = paint(viewAt(c))
      expect(waveAt(px, 250, CM_FLOOR_Y - h + 3), `cycle ${c}: true height ${h}`).toBe(true)
      expect(waveAt(px, 250, CM_FLOOR_Y - h - 1), `cycle ${c}: above height ${h}`).toBe(false)
    }
  })
})

describe('room 4 picture: the three lamps over the red column', () => {
  const lampPixel = (px: Pixels, i: number): string => at(px, 339 + i * 5, 7)

  it('lit at 0, one out per blow (50, 110, 170), all green in the calm (200), red one by one in the last 60 frames (430, 450, 470)', () => {
    expect([0, 1, 2].map((i) => lampPixel(paint(viewAt(0)), i))).toEqual([LAMP_GLOW, LAMP_GLOW, LAMP_GLOW])
    expect([0, 1, 2].map((i) => lampPixel(paint(viewAt(50)), i))).toEqual(['#5a4a32', LAMP_GLOW, LAMP_GLOW])
    expect([0, 1, 2].map((i) => lampPixel(paint(viewAt(110)), i))).toEqual(['#5a4a32', '#5a4a32', LAMP_GLOW])
    expect([0, 1, 2].map((i) => lampPixel(paint(viewAt(170)), i))).toEqual(['#5a4a32', '#5a4a32', '#5a4a32'])
    expect([0, 1, 2].map((i) => lampPixel(paint(viewAt(200)), i))).toEqual([LAMP_GLOW, LAMP_GLOW, LAMP_GLOW])
    // Red lamps carry a white exclamation bar: the warning is not told by colour alone.
    for (const c of [430, 450, 470]) {
      const px = paint(viewAt(c))
      const reds = [0, 1, 2].filter((i) => at(px, 338 + i * 5, 6) === LAMP_RED)
      expect(reds.length, `cycle ${c}: red lamps`).toBe(c === 430 ? 1 : c === 450 ? 2 : 3)
      for (const i of reds) expect(at(px, 338 + i * 5 + 2, 6), `cycle ${c}: exclamation mark`).toBe(WHITE)
    }
    // The lit (amber) and green lamps differ in shape too: the out lamp is hollow dark.
    expect(at(paint(viewAt(0)), 339, 7), 'attack lamp glow').toBe(LAMP_GLOW)
    expect(at(paint(viewAt(0)), 340, 6), 'attack lamp amber body').toBe(LAMP_AMBER)
    expect(at(paint(viewAt(200)), 340, 6), 'calm lamp green body').toBe(LAMP_GREEN)
  })
})

describe('room 4 picture: the mouth box, gold when C would work, and reduced motion', () => {
  it('the outline is the real mouth zone; it turns solid gold when C would work', () => {
    expect(CM_ROOM4.mark).toEqual(CM4_MOUTH_ZONE)
    expect(CM4_MOUTH_ZONE).toEqual({ x: 112, y: 108, w: 56, h: 41 })
    const cyan = paint(viewAt(180))
    const gold = paint(viewAt(180), { gold: true })
    const top = CM4_MOUTH_ZONE.y
    expect(at(cyan, CM4_MOUTH_ZONE.x + 20, top), 'cyan dashed outline').toBe(OUTLINE)
    expect(at(cyan, CM4_MOUTH_ZONE.x + 20, top + 1), 'cyan outline is one pixel').not.toBe(OUTLINE)
    expect(at(gold, CM4_MOUTH_ZONE.x + 20, top), 'gold outline').toBe(GOLD)
    expect(at(gold, CM4_MOUTH_ZONE.x + 20, top + 1), 'gold outline is a solid 2 px frame').toBe(GOLD)
  })

  it('reduced motion holds the blow wave still; the moving dashes are off', () => {
    const dashY = CM_FLOOR_Y - CM4_BLOW_H[0]! + 3
    expect(at(paint(viewAt(42), { reducedMotion: true }), WALL + 6, dashY), 'steady dash at 42').toBe(WHITE)
    expect(at(paint(viewAt(43), { reducedMotion: true }), WALL + 6, dashY), 'steady dash at 43').toBe(WHITE)
    expect(at(paint(viewAt(42)), WALL + 6, dashY), 'moving dash at 42').toBe(WHITE)
    expect(at(paint(viewAt(43)), WALL + 6, dashY), 'the dash moved on at 43').not.toBe(WHITE)
  })

  it('the lamp pulses with an arrow until it is fetched, and holds still under reduced motion', () => {
    const home = paint(viewAt(100), { lampGhost: 'home' })
    const carried = paint(viewAt(100), { lampGhost: 'carried' })
    const lampX = CM_ROOM4.lamp.col * 16 + 8
    const lampY = (CM_ROOM4.lamp.row - 2) * 16 + 24
    expect(at(home, lampX, lampY - 10), 'the pulse ring is drawn round the home lamp').toBe(OUTLINE)
    expect(at(carried, lampX, lampY - 10), 'no ring once the ghost is carried').not.toBe(OUTLINE)
    expect(at(paint(viewAt(100), { lampGhost: 'home', reducedMotion: true }), lampX, lampY - 10), 'the ring holds still at 100').toBe(OUTLINE)
    expect(at(paint(viewAt(101), { lampGhost: 'home', reducedMotion: true }), lampX, lampY - 10), 'the ring holds still at 101').toBe(OUTLINE)
  })
})
