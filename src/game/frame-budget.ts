/**
 * The frame-time budget: what a frame costs, and whether a window of frames holds a limit.
 *
 * Two numbers describe a frame. Its **work** is the time the game itself spends in it: the fixed
 * steps plus the drawing calls. Its **gap** is the time since the frame before it, which is what a
 * player sees, and which also counts everything else the machine does meanwhile. On a shared GitHub
 * runner the gap says more about the runner than about the game, so only the work is judged there;
 * `make frame-check` judges both on the operator's laptop.
 */

/** The p99 of a window has to be below `ms`. */
export type FrameLimit = { ms: number; label: string }

/** A frame while the game runs. */
export const PLAY_FRAME_LIMIT: FrameLimit = { ms: 18, label: 'under 18 ms' }
/**
 * A menu frame is the cheapest the game draws, so it holds one whole 60 Hz frame. The browser rounds
 * that frame to 16.7 or 16.8 ms, so 16.8 itself has to pass.
 */
export const MENU_FRAME_LIMIT: FrameLimit = { ms: 16.8 + 1e-6, label: 'at most 16.8 ms' }

/** The frames a reading covers, about two seconds at 60 Hz. */
export const FRAME_WINDOW = 120
/** Fewer samples than this is no reading. */
export const MIN_FRAME_SAMPLES = 60
/** A long stall is clamped: a tab switch is not a frame. */
const FRAME_CLAMP_MS = 250

export type FrameSummary = { samples: number; meanMs: number; p99Ms: number; maxMs: number }

/** The gap's own numbers at the top level, the game's work beside them. */
export type FrameTimings = FrameSummary & { work: FrameSummary }

/** The most recent `FRAME_WINDOW` durations. */
export class FrameWindow {
  private readonly times: number[] = []

  push(ms: number): void {
    this.times.push(Math.min(ms, FRAME_CLAMP_MS))
    if (this.times.length > FRAME_WINDOW) this.times.shift()
  }

  reset(): void {
    this.times.length = 0
  }

  summary(): FrameSummary {
    const samples = this.times.length
    if (samples === 0) return { samples: 0, meanMs: 0, p99Ms: 0, maxMs: 0 }
    const sorted = [...this.times].sort((a, b) => a - b)
    return {
      samples,
      meanMs: this.times.reduce((sum, ms) => sum + ms, 0) / samples,
      p99Ms: sorted[Math.min(samples - 1, Math.floor(samples * 0.99))],
      maxMs: sorted[samples - 1],
    }
  }
}

/** True when a window holds enough frames and its p99 is under the limit. */
export function holdsLimit(summary: FrameSummary, limit: FrameLimit): boolean {
  return summary.samples >= MIN_FRAME_SAMPLES && summary.p99Ms < limit.ms
}
