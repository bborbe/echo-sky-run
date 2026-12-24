import { describe, expect, it } from 'vitest'
import { oxView } from '../boss/ox.ts'
import { OX_SPAWN_X, oxField, oxSim, playOx } from '../boss/ox-player.ts'
import { OX_ENTRANCE_F } from '../boss/ox-show.ts'
import { stepSim, type SimInput } from '../game/sim.ts'
import { drawOx, drawOxLamps } from './ox-draw.ts'

/** The room as the shell holds it: the entrance plays, `skipAt` frames in a key ends it. Returns the frames it took. */
function enter(boss: ReturnType<typeof oxField>, skipAt = Infinity): number {
  let frames = 0
  while (boss.status().entrance === true) {
    expect(boss.status().entranceFrame).toBe(frames)
    boss.entranceStep?.(frames >= skipAt)
    frames++
  }
  return frames
}

describe('the ox’s entrance', () => {
  it('plays for 2.5 to 3.5 seconds with his name, and a key ends it at once', () => {
    const boss = oxField(oxSim({ keepSpawn: true }))
    expect(boss.status().ribbon).toBe('ox-ribbon')
    const frames = enter(boss)
    expect(frames).toBe(OX_ENTRANCE_F)
    expect(frames / 60).toBeGreaterThanOrEqual(2.5)
    expect(frames / 60).toBeLessThanOrEqual(3.5)
    expect(enter(oxField(oxSim({ keepSpawn: true })), 20)).toBe(21)
  })

  it.each([['seen to its end', Infinity], ['skipped', 40]] as const)('%s: the whole fight after it is the fight without it, frame for frame', (_, skipAt) => {
    const record: SimInput[] = []
    expect(playOx({ x: OX_SPAWN_X, keepSpawn: true, fight: true, limit: 9000, record }).won).toBe(true)
    const plain = oxSim({ keepSpawn: true })
    const entered = oxSim({ keepSpawn: true })
    enter(oxField(entered), skipAt)
    expect(oxField(entered).key()).toBe(oxField(plain).key())
    record.forEach((input, f) => {
      stepSim(plain, input)
      stepSim(entered, input)
      if (JSON.stringify([entered.player, oxField(entered).status()]) !== JSON.stringify([plain.player, oxField(plain).status()])) throw new Error(`differs at frame ${f}`)
    })
    expect(oxField(entered).defeated()).toBe(true)
    expect(entered.frames).toBe(plain.frames)
  })

  it('ends on round 1’s own first view', () => {
    const boss = oxField(oxSim({ keepSpawn: true }))
    for (let f = 0; f < OX_ENTRANCE_F - 1; f++) boss.entranceStep?.(false)
    const last = boss.status().ox!
    const first = oxView(boss.state)
    expect(last.lever).toBeCloseTo(first.lever, 6)
    expect([last.open, last.glow, last.arrow]).toEqual([first.open, first.glow, first.arrow])
    expect(last.paint.travel).toBeCloseTo(first.paint.travel, 1)
    expect(last.paint.strength).toBeCloseTo(first.paint.strength, 1)
  })

  it('is not there in a later round, after a death, or in a copied fight', () => {
    for (const round of [2, 3] as const) expect(oxField(oxSim({ keepSpawn: true, round })).status().entrance).toBe(false)
    const boss = oxField(oxSim({ keepSpawn: true }))
    expect(boss.copy?.().status().entrance).toBe(false)
    boss.respawn()
    expect(boss.status().entrance).toBe(false)
  })

  it('paints every frame of it, with and without big moves', () => {
    const boss = oxField(oxSim({ keepSpawn: true }))
    let drawn = 0
    const ctx = {
      fillStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over', fillRect: () => void drawn++, save() {}, restore() {}, translate() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {},
    } as unknown as CanvasRenderingContext2D
    for (let f = 0; boss.status().entrance === true; f++) {
      if (f % 9 === 0) {
        for (const still of [false, true]) {
          drawn = 0
          drawOx(ctx, boss.status().ox!, 182, 200, still)
          drawOxLamps(ctx, boss.status().ox!)
          expect(drawn, `frame ${f}`).toBeGreaterThan(500)
        }
      }
      boss.entranceStep?.(false)
    }
  })
})
