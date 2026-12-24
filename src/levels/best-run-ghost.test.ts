import { describe, expect, it } from 'vitest'
import { buildGhostTrace, ghostFrameAt } from '../game/ghost.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import {
  bestRunFor,
  bestTimeFor,
  freshSave,
  loadSave,
  recordBestRun,
  recordLevelBest,
  storeSave,
} from '../save/save.ts'
import { BEST_GHOST_LABEL, bestRunTrace, onlyRequestedGhosts } from './best-run-ghost.ts'
import { LEVEL_1_1_ROWS, LEVEL_META } from './level1-1.level.ts'
import { level11FastRouteInputs } from './level1-1.route.ts'
import { profileRules } from './level-rules.ts'
import { decodeInputs, encodeInputs } from './replay-format.ts'

const MAP = parseLevel(LEVEL_1_1_ROWS)
const RULES = profileRules(LEVEL_META)
const INPUTS = level11FastRouteInputs()
const ENCODED = encodeInputs(INPUTS, RULES.warp === true)
const FRAMES = INPUTS.length
const SECONDS = FRAMES / 60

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

    // The baseline is the simulation's own step, never the trace builder: the ghost must agree with
    // the replayed run, not with itself.
    const sim = createSim(MAP, undefined, RULES)
    const baseline: { x: number; y: number }[] = []
    for (const input of decodeInputs(stored!)) {
      stepSim(sim, input)
      baseline.push({ x: sim.player.x, y: sim.player.y })
    }
    expect(sim.goalReached).toBe(true)
    expect(sim.frames).toBe(FRAMES)
    expect(sim.frames / 60).toBe(bestTimeFor(loaded, '1-1'))
    expect(baseline).toHaveLength(FRAMES)

    const trace = bestRunTrace(loaded, '1-1', MAP, RULES)
    expect(trace).not.toBeNull()
    expect(trace!.frames).toHaveLength(FRAMES)
    for (let frame = 0; frame < FRAMES; frame++) {
      expect(trace!.frames[frame].x, `frame ${frame + 1} x`).toBe(baseline[frame].x)
      expect(trace!.frames[frame].y, `frame ${frame + 1} y`).toBe(baseline[frame].y)
      expect(ghostFrameAt(trace!, frame)).toBe(trace!.frames[frame])
    }
    expect(ghostFrameAt(trace!, FRAMES + 60)).toBe(trace!.frames[FRAMES - 1])
    expect(BEST_GHOST_LABEL).toBe('BEST')
  })

  it('rejects a different run of the same length, so only the stored inputs produce the trace', () => {
    const loaded = storedBestSave()
    const stored = decodeInputs(bestRunFor(loaded, '1-1')!)
    const altered = stored.map((input, index) =>
      index >= 300 && index < 310 ? { ...input, right: false } : input,
    )
    const good = bestRunTrace(loaded, '1-1', MAP, RULES)!
    const other = buildGhostTrace(MAP, altered, RULES)
    expect(other.frames).toHaveLength(good.frames.length)
    expect(other.frames.some((frame, index) => frame.x !== good.frames[index].x || frame.y !== good.frames[index].y)).toBe(true)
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
    expect(recordBestRun(first, '1-1', SECONDS + 5, '1x1')).toBe(first)
    expect(bestRunTrace(first, '1-1', MAP, RULES)!.frames).toEqual(firstTrace.frames)

    const fasterEncoded = encodeInputs(INPUTS.slice(0, 700))
    const faster = recordBestRun(first, '1-1', SECONDS - 1, fasterEncoded)
    expect(bestRunFor(faster, '1-1')).toBe(fasterEncoded)
    const fasterTrace = bestRunTrace(faster, '1-1', MAP, RULES)
    expect(fasterTrace).not.toBeNull()
    expect(fasterTrace!.frames).toHaveLength(700)
  })

  it('starts the ghost at frame 0 on a restart, and holds the last frame past the end', () => {
    const trace = bestRunTrace(storedBestSave(), '1-1', MAP, RULES)!
    const restart = createSim(MAP, undefined, RULES)
    expect(restart.frames).toBe(0)
    expect(ghostFrameAt(trace, restart.frames)).toBe(trace.frames[0])
    expect(ghostFrameAt(trace, FRAMES + 30)).toBe(trace.frames[FRAMES - 1])
  })

  it('turns the BEST ghost off on a page that asks for its own ghosts', () => {
    expect(onlyRequestedGhosts('?ghosts=gold')).toBe(true)
    expect(onlyRequestedGhosts('?ghost=1')).toBe(true)
    expect(onlyRequestedGhosts('?challenge=1-1~100~1x1')).toBe(true)
    expect(onlyRequestedGhosts('?level=1-1')).toBe(false)
    expect(onlyRequestedGhosts('')).toBe(false)
  })
})
