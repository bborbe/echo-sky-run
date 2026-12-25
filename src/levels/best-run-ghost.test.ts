import { describe, expect, it } from 'vitest'
import { ghostFrameAt } from '../game/ghost.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import {
  bestRunFor,
  bestTimeFor,
  freshSave,
  loadSave,
  MAX_BEST_RUN_FRAMES,
  recordBestRun,
  recordLevelBest,
  storeSave,
} from '../save/save.ts'
import { BEST_GHOST_LABEL, bestRunTrace, onlyRequestedGhosts, validateStoredRun } from './best-run-ghost.ts'
import { LEVEL_1_1_ROWS, LEVEL_META } from './level1-1.level.ts'
import { level11FastRouteInputs, level11RouteInputs } from './level1-1.route.ts'
import { profileRules } from './level-rules.ts'
import { enemyFreeRows } from './record.ts'
import { decodeInputs, encodeInputs } from './replay-format.ts'

const MAP = parseLevel(LEVEL_1_1_ROWS)
const ENEMY_FREE_MAP = parseLevel(enemyFreeRows(LEVEL_1_1_ROWS))
const RULES = profileRules(LEVEL_META)
const INPUTS = level11FastRouteInputs()
const ENCODED = encodeInputs(INPUTS, RULES.warp === true)
const FRAMES = INPUTS.length
const SECONDS = FRAMES / 60
const SLOW_INPUTS = level11RouteInputs()
const SLOW_ENCODED = encodeInputs(SLOW_INPUTS, RULES.warp === true)
const SLOW_SECONDS = SLOW_INPUTS.length / 60

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  }
}

/** A save after a clear that beats the stored best, round-tripped through storage like a reload. */
function storedBestSave(seconds = SECONDS, encoded = ENCODED) {
  const storage = memoryStorage()
  const saved = recordLevelBest(recordBestRun(freshSave(), '1-1', seconds, encoded), '1-1', seconds)
  storeSave(storage, saved)
  return loadSave(storage)
}

describe('the stored best run replays frame-exactly (golden)', () => {
  it('replays the stored inputs to the stored best time, and the ghost trace follows every frame', () => {
    const loaded = storedBestSave()
    const stored = bestRunFor(loaded, '1-1')
    expect(stored).toBe(ENCODED)
    expect(bestTimeFor(loaded, '1-1')).toBe(SECONDS)

    // The baseline is the simulation's own step over the original inputs, never the trace builder
    // and never the decoded save: if encoding changes the path while keeping the finish tick, the
    // ghost must still disagree with the original run. Tick 0 is the spawn before any input.
    const sim = createSim(MAP, undefined, RULES)
    const baseline: { x: number; y: number }[] = [{ x: sim.player.x, y: sim.player.y }]
    for (const input of INPUTS) {
      stepSim(sim, input)
      baseline.push({ x: sim.player.x, y: sim.player.y })
    }
    expect(sim.goalReached).toBe(true)
    expect(sim.frames).toBe(FRAMES)
    expect(sim.frames / 60).toBe(bestTimeFor(loaded, '1-1'))
    expect(baseline).toHaveLength(FRAMES + 1)

    const trace = bestRunTrace(loaded, '1-1', MAP, RULES)
    expect(trace).not.toBeNull()
    expect(trace!.frames).toHaveLength(FRAMES)
    expect(trace!.spawn).toEqual({ x: baseline[0].x, y: baseline[0].y, facing: 1 })
    for (let tick = 0; tick <= FRAMES; tick++) {
      const at = ghostFrameAt(trace!, tick)
      expect(at, `tick ${tick}`).not.toBeNull()
      expect(at!.x, `tick ${tick} x`).toBe(baseline[tick].x)
      expect(at!.y, `tick ${tick} y`).toBe(baseline[tick].y)
    }
    expect(ghostFrameAt(trace!, FRAMES + 60)).toEqual(trace!.frames[FRAMES - 1])
    expect(BEST_GHOST_LABEL).toBe('BEST')
  })

  it('replays the stored altered inputs as their own trace, not the original run', () => {
    const loaded = storedBestSave()
    const stored = decodeInputs(bestRunFor(loaded, '1-1')!)
    const altered = stored.map((input, index) =>
      index >= 300 && index < 310 ? { ...input, right: false } : input,
    )
    const alteredSave = storedBestSave(SECONDS, encodeInputs(altered))
    const alteredTrace = bestRunTrace(alteredSave, '1-1', MAP, RULES)
    expect(alteredTrace).not.toBeNull()
    const sim = createSim(MAP, undefined, RULES)
    const baseline: { x: number; y: number }[] = [{ x: sim.player.x, y: sim.player.y }]
    for (const input of altered) {
      stepSim(sim, input)
      baseline.push({ x: sim.player.x, y: sim.player.y })
    }
    expect(alteredTrace!.frames).toHaveLength(altered.length)
    for (let tick = 1; tick <= altered.length; tick++) {
      const at = ghostFrameAt(alteredTrace!, tick)!
      expect(at.x, `tick ${tick} x`).toBe(baseline[tick].x)
      expect(at.y, `tick ${tick} y`).toBe(baseline[tick].y)
    }
    const originalTrace = bestRunTrace(loaded, '1-1', MAP, RULES)!
    expect(
      alteredTrace!.frames.some(
        (frame, index) => frame.x !== originalTrace.frames[index].x || frame.y !== originalTrace.frames[index].y,
      ),
    ).toBe(true)
  })

  it('rejects inputs that reach the flag before the claimed finish', () => {
    const idle = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    const padded = [...INPUTS, ...Array.from({ length: 5 }, () => idle)]
    const save = storedBestSave(padded.length / 60, encodeInputs(padded))
    expect(bestRunTrace(save, '1-1', MAP, RULES)).toBeNull()
  })

  it('releases without BEST for a huge malformed replay', () => {
    expect(validateStoredRun('100000000x0', 100_000_000 / 60, MAP, RULES)).toBeNull()
  })

  it('shows no ghost when the stored inputs do not finish at the stored best time', () => {
    const cut = INPUTS.slice(0, 700)
    const cutSave = storedBestSave(cut.length / 60, encodeInputs(cut))
    expect(bestRunTrace(cutSave, '1-1', MAP, RULES)).toBeNull()

    const shortSave = storedBestSave(1 / 60, '1x0')
    expect(bestRunTrace(shortSave, '1-1', MAP, RULES)).toBeNull()

    const offBy = storedBestSave(SECONDS + 0.001, ENCODED)
    expect(bestRunTrace(offBy, '1-1', MAP, RULES)).toBeNull()
  })
})

describe('the five-minute best-run limit', () => {
  const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
  const paddedWalk = (totalFrames: number) => [
    ...Array.from({ length: totalFrames - SLOW_INPUTS.length }, () => IDLE),
    ...SLOW_INPUTS,
  ]

  it('shows a best run just under the limit and none just over it, keeping the over-limit best time', () => {
    const under = paddedWalk(MAX_BEST_RUN_FRAMES - 1)
    const underSave = storedBestSave(under.length / 60, encodeInputs(under))
    expect(underSave.bestRuns).toBeDefined()
    const underTrace = bestRunTrace(underSave, '1-1', ENEMY_FREE_MAP, RULES)
    expect(underTrace).not.toBeNull()
    expect(underTrace!.frames).toHaveLength(under.length)

    const atLimit = paddedWalk(MAX_BEST_RUN_FRAMES)
    const atLimitSave = storedBestSave(atLimit.length / 60, encodeInputs(atLimit))
    expect(bestRunTrace(atLimitSave, '1-1', ENEMY_FREE_MAP, RULES)).not.toBeNull()

    const over = paddedWalk(MAX_BEST_RUN_FRAMES + 1)
    const overSave = storedBestSave(over.length / 60, encodeInputs(over))
    expect(overSave.bestRuns).toBeUndefined()
    expect(bestTimeFor(overSave, '1-1')).toBe(over.length / 60)
    expect(bestRunTrace(overSave, '1-1', ENEMY_FREE_MAP, RULES)).toBeNull()
  })
})

describe('which best-run ghost shows', () => {
  it('shows no ghost on a first visit with no best run', () => {
    expect(bestRunFor(freshSave(), '1-1')).toBeNull()
    expect(bestRunTrace(freshSave(), '1-1', MAP, RULES)).toBeNull()
  })

  it('keeps the old ghost on a slower clear and replaces it on a faster one', () => {
    const first = storedBestSave()
    const firstTrace = bestRunTrace(first, '1-1', MAP, RULES)!
    expect(recordBestRun(first, '1-1', SLOW_SECONDS, SLOW_ENCODED)).toBe(first)
    expect(bestRunTrace(first, '1-1', MAP, RULES)!.frames).toEqual(firstTrace.frames)

    const slow = storedBestSave(SLOW_SECONDS, SLOW_ENCODED)
    const faster = recordLevelBest(recordBestRun(slow, '1-1', SECONDS, ENCODED), '1-1', SECONDS)
    expect(bestRunFor(faster, '1-1')).toBe(ENCODED)
    const fasterTrace = bestRunTrace(faster, '1-1', MAP, RULES)
    expect(fasterTrace).not.toBeNull()
    expect(fasterTrace!.frames).toHaveLength(FRAMES)
  })

  it('starts the ghost at the spawn on a restart, and holds the last frame past the end', () => {
    const trace = bestRunTrace(storedBestSave(), '1-1', MAP, RULES)!
    const restart = createSim(MAP, undefined, RULES)
    expect(restart.frames).toBe(0)
    expect(ghostFrameAt(trace, restart.frames)).toEqual(trace.spawn)
    expect(ghostFrameAt(trace, restart.frames)).toEqual({
      x: restart.player.x,
      y: restart.player.y,
      facing: 1,
    })
    expect(ghostFrameAt(trace, FRAMES + 30)).toEqual(trace.frames[FRAMES - 1])
  })

  it('turns the BEST ghost off on a page that asks for its own ghosts', () => {
    expect(onlyRequestedGhosts('?ghosts=gold')).toBe(true)
    expect(onlyRequestedGhosts('?challenge=1-1~100~1x1')).toBe(true)
    expect(onlyRequestedGhosts('?ghost=1')).toBe(false)
    expect(onlyRequestedGhosts('?ghost=0')).toBe(false)
    expect(onlyRequestedGhosts('?level=1-1')).toBe(false)
    expect(onlyRequestedGhosts('')).toBe(false)
  })
})
