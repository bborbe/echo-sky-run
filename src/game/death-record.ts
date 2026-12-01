/**
 * The opt-in death recorder: an in-memory buffer of death events, for the death heatmap.
 *
 * Pure and DOM-free. It serialises to a string; the shell alone turns that string into a
 * downloadable file. Nothing here reads the network, and nothing here runs unless the shell asked
 * for it — `createDeathRecorder(false)` returns `null` without allocating, so a default build
 * carries no buffer at all.
 *
 * The event is captured at the death site, not read back after the step: `respawnPlayer` moves Pip
 * to the checkpoint in place, so a post-step read would record the respawn point instead of the
 * spot the player died on.
 */

/** How a death happened. `src/game/sim.ts` distinguishes no finer, so neither does this. */
export type DeathCause = 'pit' | 'hazard'

export interface DeathEvent {
  /** The level the death happened on, e.g. `1-2`. */
  readonly level: string
  /** Pip's x on the last frame before the killing step — the spot the player saw. */
  readonly x: number
  /** Pip's y on the last frame before the killing step. */
  readonly y: number
  readonly cause: DeathCause
  /** Fixed steps since the run began, so two deaths in one run keep their order. */
  readonly frame: number
}

export interface DeathRecorder {
  readonly events: readonly DeathEvent[]
  record(event: DeathEvent): void
  /** The buffer as the exported file's text. */
  serialise(): string
}

/** The exported file's `format` tag, so a reader can refuse a file it does not understand. */
export const DEATH_RECORD_FORMAT = 'echo-sky-run-deaths'

/** The exported file's schema version, bumped when the event shape changes. */
export const DEATH_RECORD_VERSION = 1

/**
 * A recorder, or `null` when recording is off. The `null` is the point: the caller holds no buffer
 * to feed, so the per-step path has one null-check and allocates nothing.
 */
export function createDeathRecorder(enabled: boolean): DeathRecorder | null {
  if (!enabled) return null

  const events: DeathEvent[] = []

  return {
    events,
    record(event: DeathEvent): void {
      events.push(event)
    },
    serialise(): string {
      return JSON.stringify(
        { format: DEATH_RECORD_FORMAT, version: DEATH_RECORD_VERSION, events },
        null,
        2,
      )
    },
  }
}
