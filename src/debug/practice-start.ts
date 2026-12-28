/**
 * What the page was asked to start with beyond the level's own start.
 *
 * A run that starts from a debug spawn (`?x=&y=`), an Echo pose (`?echo=`), a frozen page
 * (`?freeze=1`), a fixture scene (`?fixture=`), a boss phase jump (`?phase=`) or a driver playing
 * the level (`?autopilot=`, `?agent=`, `?imperfect=`) is a practice start: it records no best time,
 * medal, unlock, relic, secret switch or Baron defeat, in any level. `?level=` alone, `?ghosts=` and
 * a challenge link are the level's own start and are not practice.
 */
export interface PracticeStart {
  /** `?x=&y=`: Pip starts somewhere other than the level's start. */
  readonly spawn: boolean
  /** `?echo=x,y`: an Echo is placed at load. */
  readonly echoPose: boolean
  /** `?freeze=1`: the simulation is held on the load frame. */
  readonly freeze: boolean
  /** `?fixture=`: a test-only scene is drawn instead of the level. */
  readonly fixture: boolean
  /** `?phase=`: a boss fight starts at a later phase. */
  readonly phase: boolean
  /** `?autopilot=1`: a driver plays the level. */
  readonly autopilot: boolean
  /** `?agent=1`: the learned player plays the level. */
  readonly agent: boolean
  /** `?imperfect=`: the imperfect runner plays the level. */
  readonly imperfect: boolean
}

/** The one rule: a start that is not the level's own start is a practice start. */
export function isPracticeStart(start: PracticeStart): boolean {
  return (
    start.spawn ||
    start.echoPose ||
    start.freeze ||
    start.fixture ||
    start.phase ||
    start.autopilot ||
    start.agent ||
    start.imperfect
  )
}
