// The Drift Relay: World 2's set piece, from the game description § 4.
//
// Four beats, each one a gap crossed only by riding a moving Echo. The beats are data — id, the gap's
// span, and the speed the crossing is played at — so the level rows, the autopilot and the tests all
// read one table. A beat that is not in this table cannot be built, which is what makes an id a
// promise rather than a label.

/** The four beats, in the order the room plays them. */
export type SetpieceBeatId = 'beat-ferry' | 'beat-relay' | 'beat-launch' | 'beat-slow-ferry'

export interface SetpieceBeat {
  readonly id: SetpieceBeatId
  /** The gap's first column edge and its far edge, in level px. */
  readonly gapFrom: number
  readonly gapTo: number
  /**
   * Whether the crossing is played with the sprint key held. The beats that are not are the point:
   * a short run-up cannot rebuild sprint, and the slow ferry needs a walk-speed placement so the
   * Echo puts Pip down on the ledge instead of carrying him past it.
   */
  readonly sprint: boolean
}

/** Where the first deck ends and each beat's gap begins. One table, read by everything below. */
export const SETPIECE_START_DECK_PX = 208
/** The landing between two beats: wide enough to land on, too short to rebuild sprint. */
export const SETPIECE_LEDGE_PX = 160
/** The last deck, long enough to stop on. */
export const SETPIECE_END_DECK_PX = 160

function buildBeats(): readonly SetpieceBeat[] {
  const beats: SetpieceBeat[] = []
  let x = SETPIECE_START_DECK_PX
  // 320 px is twice the measured sprint-jump reach (128–192 px), so no jump crosses any of these.
  const spans: readonly (readonly [SetpieceBeatId, number, boolean])[] = [
    ['beat-ferry', 320, true],
    ['beat-relay', 320, false],
    ['beat-launch', 256, true],
    ['beat-slow-ferry', 208, false],
  ]
  for (const [id, span, sprint] of spans) {
    beats.push({ id, gapFrom: x, gapTo: x + span, sprint })
    x += span + SETPIECE_LEDGE_PX
  }
  return beats
}

/** The four beats, in order, with their spans resolved. */
export const SETPIECE_BEATS: readonly SetpieceBeat[] = buildBeats()

/** The room's full width: the start deck, every beat and ledge, and the end deck. */
export const SETPIECE_WIDTH_PX =
  SETPIECE_START_DECK_PX +
  SETPIECE_BEATS.reduce((sum, beat) => sum + (beat.gapTo - beat.gapFrom) + SETPIECE_LEDGE_PX, 0) +
  SETPIECE_END_DECK_PX

/** The beat for an id, or undefined when the id is not a beat. */
export function findSetpieceBeat(id: SetpieceBeatId): SetpieceBeat | undefined {
  return SETPIECE_BEATS.find((beat) => beat.id === id)
}

/** The beat whose gap contains `x`, or null when `x` is on a deck or ledge. */
export function setpieceBeatAt(x: number): SetpieceBeat | null {
  for (const beat of SETPIECE_BEATS) {
    if (x >= beat.gapFrom && x <= beat.gapTo) return beat
  }
  return null
}
