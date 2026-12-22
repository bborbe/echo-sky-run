import { describe, expect, it } from 'vitest'
import {
  FRAME_WINDOW,
  FrameWindow,
  holdsLimit,
  MENU_FRAME_LIMIT_MS,
  MIN_FRAME_SAMPLES,
  PLAY_FRAME_LIMIT_MS,
} from './frame-budget.ts'

function windowOf(...times: number[]): FrameWindow {
  const window = new FrameWindow()
  for (const ms of times) window.push(ms)
  return window
}
const steady = (ms: number, count = FRAME_WINDOW) => Array.from({ length: count }, () => ms)

describe('frame budget', () => {
  it('keeps the two limits: 18 ms in play, 16.8 ms in a menu', () => {
    expect(PLAY_FRAME_LIMIT_MS).toBe(18)
    expect(MENU_FRAME_LIMIT_MS).toBe(16.8)
  })

  it.each([PLAY_FRAME_LIMIT_MS, MENU_FRAME_LIMIT_MS])('fails a delay above %d ms and passes one below', (limit) => {
    expect(holdsLimit(windowOf(...steady(limit - 0.1)).summary(), limit)).toBe(true)
    expect(holdsLimit(windowOf(...steady(limit)).summary(), limit)).toBe(false)
    expect(holdsLimit(windowOf(...steady(limit + 0.1)).summary(), limit)).toBe(false)
  })

  it('forgives one slow frame in a full window and fails two', () => {
    const fast = steady(2, FRAME_WINDOW)
    expect(holdsLimit(windowOf(...fast.slice(1), 40).summary(), PLAY_FRAME_LIMIT_MS)).toBe(true)
    expect(holdsLimit(windowOf(...fast.slice(2), 40, 40).summary(), PLAY_FRAME_LIMIT_MS)).toBe(false)
  })

  it('does not pass a window with too few frames', () => {
    expect(holdsLimit(new FrameWindow().summary(), PLAY_FRAME_LIMIT_MS)).toBe(false)
    expect(holdsLimit(windowOf(...steady(2, MIN_FRAME_SAMPLES - 1)).summary(), PLAY_FRAME_LIMIT_MS)).toBe(false)
    expect(holdsLimit(windowOf(...steady(2, MIN_FRAME_SAMPLES)).summary(), PLAY_FRAME_LIMIT_MS)).toBe(true)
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
