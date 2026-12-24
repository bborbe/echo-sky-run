import { describe, expect, it } from 'vitest'
import { OX_FLOOR_Y, OX_PAUSE_F, createOxState, oxView, type OxState, type OxView } from '../boss/ox.ts'
import { OX_SPAWN_X, oxField, playOx } from '../boss/ox-player.ts'
import { OX_ENDING, OX_ENDING_F, OX_ENDING_SKIP_F } from '../boss/ox-show.ts'
import { drawOx, drawOxLamps, oxPose } from './ox-draw.ts'

interface Dab { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly ink: string }
/** Everything the ox's painters put down for a view, with the generators' own shift taken in. */
function painted(view: OxView, reducedMotion = false): Dab[] {
  const out: Dab[] = []
  let dy = 0
  const target = {
    fillStyle: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillRect: (x: number, y: number, w: number, h: number): void => void out.push({ x, y: y + dy, w, h, ink: target.fillStyle }),
    save() {},
    restore: (): void => void (dy = 0),
    translate: (_: number, y: number): void => void (dy = y),
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {},
  }
  const ctx = target as unknown as CanvasRenderingContext2D
  drawOx(ctx, view, 192, 194, reducedMotion)
  drawOxLamps(ctx, view)
  return out
}
const burning = (view: OxView): number => painted(view).filter((r) => r.ink === '#FFD27A' && r.w === 7 && r.h === 3 && r.y === OX_FLOOR_Y + 3).length

/** The fight won through its real step, at the frame of the sixth hit. */
const won = () => {
  const run = playOx({ x: OX_SPAWN_X, keepSpawn: true, round: 3 })
  expect(run.won).toBe(true)
  return oxField(run.sim)
}

describe('the ending of the ox’s fight', () => {
  it('shows for 4 to 6 seconds after the sixth hit, and changes nothing of the fight', () => {
    const boss = won()
    const before = JSON.stringify(boss.state)
    expect(boss.status().endingFrame).toBe(-1)
    expect(boss.status().ox?.ending).toBeUndefined()
    boss.beginEnding?.()
    let frames = 1
    while (boss.stepEnding?.() === true) frames++
    expect(frames).toBe(OX_ENDING_F)
    expect(frames / 60).toBeGreaterThanOrEqual(4)
    expect(frames / 60).toBeLessThanOrEqual(6)
    expect(JSON.stringify(boss.state)).toBe(before)
  })

  it('goes to its last picture on a key: he sleeps and the way out is open', () => {
    const boss = won()
    boss.beginEnding?.()
    expect(boss.stepEnding?.(true)).toBe(true)
    expect(boss.status().endingFrame).toBe(OX_ENDING_SKIP_F)
    expect(OX_ENDING_SKIP_F).toBeGreaterThanOrEqual(OX_ENDING.door[1])
    expect(OX_ENDING_SKIP_F).toBeGreaterThanOrEqual(OX_ENDING.lie[1])
  })

  it('brings Pip down to the floor, and lets him cheer for the morning', () => {
    const boss = won()
    boss.beginEnding?.()
    let cheers = 0
    let feet = 0
    for (let f = 0; f < OX_ENDING_F; f++) {
      boss.stepEnding?.()
      const pip = boss.endingPip?.()
      feet = pip?.feet ?? 0
      expect(feet).toBeLessThanOrEqual(OX_FLOOR_Y)
      if (pip?.cheers === true) {
        cheers++
        expect(feet).toBe(OX_FLOOR_Y)
      }
    }
    expect(feet).toBe(OX_FLOOR_Y)
    expect(cheers).toBeGreaterThan(60)
  })

  it('puts out all six lamps before the sun is up, and the air stands still', () => {
    const boss = won()
    boss.beginEnding?.()
    const lamps: number[] = []
    for (let f = 1; f < OX_ENDING_F; f++) {
      boss.stepEnding?.()
      const view = boss.status().ox!
      if (f % 10 === 0) lamps.push(burning(view))
      if (f > OX_ENDING.fansDown[1]) expect([view.paint.strength, view.paint.lift], `${f}`).toEqual([0, 0])
    }
    expect(lamps[0]).toBe(6)
    expect(lamps[Math.ceil(OX_ENDING.lampsOut[1] / 10)]).toBe(0)
    for (let i = 1; i < lamps.length; i++) expect(lamps[i]).toBeLessThanOrEqual(lamps[i - 1])
  })

  it('paints every frame of it, with and without big moves, and nothing of him under the floor', () => {
    const boss = won()
    boss.beginEnding?.()
    for (let f = 1; f < OX_ENDING_F; f += 1) {
      boss.stepEnding?.()
      if (f % 7 !== 0) continue
      for (const still of [false, true]) {
        const dabs: Dab[] = []
        const all = painted(boss.status().ox!, still)
        for (const r of all) if (r.h === 1 && r.ink === '#1F5770') dabs.push(r)
        expect(dabs.length, `frame ${f}`).toBeGreaterThan(20)
        expect(Math.max(...dabs.map((r) => r.y)), `frame ${f}`).toBeLessThan(OX_FLOOR_Y)
      }
    }
  })
})

describe('the sign of round 3', () => {
  const pause = (roundsWon: number, pauseF: number): OxState => ({ ...createOxState(), round: roundsWon === 2 ? 2 : 1, roundsWon, pauseF })
  it('he lets go of the lever, pushes back his sleeves and takes hold again, all inside the pause', () => {
    const at = (f: number) => ({ ...oxPose(oxView(pause(2, f))) })
    expect(at(5).bare).toBe(false)
    expect(at(40).hands).not.toBeNull()
    expect(at(40).bare).toBe(true)
    expect(at(OX_PAUSE_F - 1).hands).toBeNull()
    expect(at(OX_PAUSE_F - 1).mood).toBe('stare')
  })

  it('stays on him for round 3, and is not there before', () => {
    expect(oxPose(oxView({ ...createOxState(), round: 3, roundsWon: 2 })).bare).toBe(true)
    for (const round of [1, 2] as const) expect(oxPose(oxView({ ...createOxState(), round })).bare).toBe(false)
    for (let f = 0; f < OX_PAUSE_F; f++) {
      expect(oxPose(oxView(pause(1, f))).hands).toBeNull()
      expect(oxPose(oxView(pause(1, f))).bare).toBe(false)
    }
  })
})
