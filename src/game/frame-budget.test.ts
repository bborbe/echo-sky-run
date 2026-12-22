import { describe, expect, it } from 'vitest'
import {
  FRAME_WINDOW,
  FrameWindow,
  holdsLimit,
  MENU_FRAME_LIMIT,
  MIN_FRAME_SAMPLES,
  PLAY_FRAME_LIMIT,
} from './frame-budget.ts'

function windowOf(...times: number[]): FrameWindow {
  const window = new FrameWindow()
  for (const ms of times) window.push(ms)
  return window
}
const steady = (ms: number, count = FRAME_WINDOW) => Array.from({ length: count }, () => ms)

describe('frame budget', () => {
  it.each([
    { limit: PLAY_FRAME_LIMIT, holds: 17.9, breaks: 18 },
    { limit: MENU_FRAME_LIMIT, holds: 16.8, breaks: 16.9 },
  ])('$limit.label: passes a steady $holds ms and fails $breaks ms', ({ limit, holds, breaks }) => {
    expect(holdsLimit(windowOf(...steady(holds)).summary(), limit)).toBe(true)
    expect(holdsLimit(windowOf(...steady(breaks)).summary(), limit)).toBe(false)
  })

  it('forgives one slow frame in a full window and fails two', () => {
    const fast = steady(2, FRAME_WINDOW)
    expect(holdsLimit(windowOf(...fast.slice(1), 40).summary(), PLAY_FRAME_LIMIT)).toBe(true)
    expect(holdsLimit(windowOf(...fast.slice(2), 40, 40).summary(), PLAY_FRAME_LIMIT)).toBe(false)
  })

  it('does not pass a window with too few frames', () => {
    expect(holdsLimit(new FrameWindow().summary(), PLAY_FRAME_LIMIT)).toBe(false)
    expect(holdsLimit(windowOf(...steady(2, MIN_FRAME_SAMPLES - 1)).summary(), PLAY_FRAME_LIMIT)).toBe(false)
    expect(holdsLimit(windowOf(...steady(2, MIN_FRAME_SAMPLES)).summary(), PLAY_FRAME_LIMIT)).toBe(true)
  })

  it('drops the oldest frames, clamps a stall and empties on reset', () => {
    const window = windowOf(9000, ...steady(4, FRAME_WINDOW - 1))
    expect(window.summary()).toMatchObject({ samples: FRAME_WINDOW, maxMs: 250 })
    window.push(4)
    expect(window.summary()).toEqual({ samples: FRAME_WINDOW, meanMs: 4, p99Ms: 4, maxMs: 4 })
    window.reset()
    expect(window.summary().samples).toBe(0)
  })
})
