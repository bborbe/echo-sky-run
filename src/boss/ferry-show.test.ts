import { describe, expect, it } from 'vitest'
import { stepSim, type BossSprite, type SimState } from '../game/sim.ts'
import { ferrierSim, IDLE, playRoom } from '../levels/test/test-ferrier.runs.ts'
import type { FerryField } from './ferry-field.ts'
import { FERRY_DECK_Y } from './ferry.ts'
import { FERRY_AGROUND_F, FERRY_ENDING_F, FERRY_ENTRANCE_F, FERRY_MOOD_FRAME } from './ferry-show.ts'

// The entrance and the ending, held and stepped as the shell does it (`advance` in `main.ts`).

const bossOf = (sim: SimState): FerryField => sim.boss as FerryField
const find = (sim: SimState, name: string): BossSprite | undefined => bossOf(sim).status().sprites?.find((s) => s.name === name)

describe('the entrance', () => {
  it('shows him for 96 frames with his ribbon and a toot, and hands the view back to Pip', () => {
    const sim = ferrierSim(0)
    const boss = bossOf(sim)
    const shares: number[] = []
    let toots = 0
    while (boss.status().entrance === true) {
      const s = boss.status()
      expect([s.ribbon, s.viewAt]).toEqual(['ferry-ribbon', boss.state.x + 150])
      shares.push(s.viewShare ?? 0)
      if (find(sim, 'ferry-toot') !== undefined) {
        toots += 1
        expect(find(sim, 'ferry-whistle')).toBeDefined()
        expect(find(sim, 'ferry-house')?.frame).toBe(FERRY_MOOD_FRAME.strain)
      }
      boss.entranceStep?.(false)
    }
    expect(shares).toHaveLength(FERRY_ENTRANCE_F)
    expect(shares.slice(0, 60).every((share) => share === 1)).toBe(true)
    // Back to Pip in one glide, never forth again, and there when the fight starts.
    for (let i = 1; i < shares.length; i++) expect(shares[i]).toBeLessThanOrEqual(shares[i - 1])
    expect(shares.at(-1)).toBeLessThan(0.02)
    expect(boss.status().viewShare).toBe(0)
    expect(toots).toBe(32)
    // The fight has not moved: it was held all the while.
    expect(boss.state.frames).toBe(0)
  })

  it('ends at once on a key, and the view glides back while Pip may already run', () => {
    const sim = ferrierSim(0)
    const boss = bossOf(sim)
    for (let f = 0; f < 20; f++) boss.entranceStep?.(false)
    boss.entranceStep?.(true)
    expect([boss.status().entrance, boss.status().viewShare]).toEqual([false, 1])
    let frames = 0
    while ((boss.status().viewShare ?? 0) > 0) {
      stepSim(sim, { ...IDLE, right: true })
      frames += 1
    }
    expect(frames).toBeLessThanOrEqual(15)
  })

  it('never comes back: not after a death, and not by another call', () => {
    const sim = ferrierSim(0)
    const boss = bossOf(sim)
    boss.entranceStep?.(false)
    boss.respawn?.()
    expect([boss.status().entrance, boss.status().viewShare]).toEqual([false, 0])
    boss.entranceStep?.(false)
    expect(boss.status().entrance).toBe(false)
  })

  it('changes nothing in the fight: the same keys after it give the same run', () => {
    const { sim, inputs } = playRoom()
    const again = ferrierSim(0, { x: 32 })
    while (bossOf(again).status().entrance === true) bossOf(again).entranceStep?.(false)
    for (const input of inputs) stepSim(again, input)
    expect([again.goalReached, again.frames, again.player]).toEqual([true, sim.frames, sim.player])
    expect(bossOf(again).state).toEqual(bossOf(sim).state)
  })
})

describe('the ending', () => {
  const won = (): SimState => playRoom(2).sim

  it('bursts, strands him, drops the cap over his eyes and hoists the white flag, in about 100 frames', () => {
    const sim = won()
    const boss = bossOf(sim)
    const before = JSON.stringify(boss.state)
    boss.beginEnding?.()
    const seen: string[] = []
    const x0 = boss.state.x
    let hull = -Infinity
    let frames = 0
    let more = true
    while (more) {
      const mood = Object.keys(FERRY_MOOD_FRAME)[find(sim, 'ferry-house')?.frame ?? 0]
      const now = [mood, find(sim, 'ferry-surrender') === undefined ? '' : 'flag'].join(' ').trim()
      if (seen.at(-1) !== now) seen.push(now)
      const x = find(sim, 'ferry-hull')?.x ?? 0
      expect(x).toBeGreaterThanOrEqual(hull)
      hull = x
      more = boss.stepEnding?.(false) === true
      frames += 1
    }
    expect(frames).toBe(FERRY_ENDING_F)
    expect(seen).toEqual(['hit', 'beaten', 'beaten flag'])
    expect(hull - x0).toBe(26)
    const [house, cap] = [find(sim, 'ferry-house'), find(sim, 'ferry-cap')]
    expect((cap?.y ?? 0) - (house?.y ?? 0)).toBe(17)
    expect(find(sim, 'ferry-bank')).toBeDefined()
    // Only a show: the finished fight is as it was.
    expect(JSON.stringify(boss.state)).toBe(before)
  })

  it('throws Pip to the stern without a jump in his way, where he cheers on the deck', () => {
    const sim = won()
    const boss = bossOf(sim)
    boss.beginEnding?.()
    let last = { ...(boss.endingPip?.() ?? { x: 0, feet: 0, cheers: false }) }
    expect(Math.hypot(last.x - sim.player.x, last.feet - sim.player.y - sim.player.h)).toBeLessThan(8)
    let cheers = 0
    for (let f = 1; f <= FERRY_ENDING_F; f++) {
      boss.stepEnding?.(false)
      const at = { ...(boss.endingPip?.() ?? last) }
      expect(Math.hypot(at.x - last.x, at.feet - last.feet), `frame ${f}`).toBeLessThan(9)
      if (f >= FERRY_AGROUND_F) {
        expect(at.feet).toBeLessThanOrEqual(FERRY_DECK_Y)
        expect(at.x - (find(sim, 'ferry-hull')?.x ?? 0)).toBeCloseTo(34, 6)
      }
      if (at.cheers) cheers += 1
      last = at
    }
    expect(cheers).toBeGreaterThan(20)
    boss.setReducedMotion?.(true)
    expect([boss.endingPip?.()?.feet, boss.endingPip?.()?.cheers]).toEqual([FERRY_DECK_Y, true])
  })

  it('is shortened by a new key, but not by the one of the winning jump', () => {
    const boss = bossOf(won())
    boss.beginEnding?.()
    expect(boss.stepEnding?.(true)).toBe(true)
    expect(boss.status().endingFrame).toBe(1)
    for (let f = 0; f < 24; f++) boss.stepEnding?.(false)
    expect(boss.stepEnding?.(true)).toBe(true)
    expect(boss.status().endingFrame).toBe(FERRY_AGROUND_F)
    expect(boss.stepEnding?.(true)).toBe(false)
  })
})
