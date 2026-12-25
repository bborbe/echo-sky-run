// The miss mark's own state (5-4 step 2): after the Chaser catches Pip (or the room restarts), where
// the ghost was — the ghost that was out at that moment, or where the last one faded in this room —
// shown for ECHO_MISS_F frames so the player sees where the ghost was when it was needed. A new room
// clears it; a new ghost placed leaves the mark to fade. The fade spot is consumed by the catch that
// shows it, so a later catch with no ghost out never redisplays a previous attempt's spot.
// Kept out of the DOM shell (`main.ts`) so the state machine is a unit test.

/** Frames the miss mark stays after the Chaser catches Pip (3 s), then it is gone. */
export const ECHO_MISS_F = 180

export interface EchoMissMark {
  readonly x: number
  readonly y: number
  readonly frames: number
}

export interface EchoMissState {
  echoMiss: EchoMissMark | null
  /** Where the last ghost faded in the current room, for a catch after the fade. */
  ghostFade: { x: number; y: number } | null
}

/** What one fixed step did to the room, as the miss mark reads it. */
export interface EchoMissStep {
  /** The step claimed a new room's flag: the mark and the fade spot belong to the old room. */
  readonly roomChanged: boolean
  /** Pip died or a limited room restarted this step. */
  readonly diedOrRestarted: boolean
  /** The room declares the miss mark (`echoRooms[room].missMark`): other rooms keep their look. */
  readonly missMark: boolean
  /** The newest ghost before the step, or undefined when none was out. */
  readonly ghostBefore: { readonly x: number; readonly y: number } | undefined
  /** True when a ghost is out after the step. */
  readonly ghostOutAfter: boolean
}

export function stepEchoMiss(state: EchoMissState, step: EchoMissStep): void {
  if (step.roomChanged) {
    state.echoMiss = null
    state.ghostFade = null
    return
  }
  if (step.diedOrRestarted) {
    if (step.missMark) {
      const at = step.ghostBefore !== undefined ? step.ghostBefore : state.ghostFade
      if (at !== null) state.echoMiss = { x: at.x, y: at.y, frames: 0 }
    }
    // The fade spot is consumed by this catch: a later catch with no ghost out must not redisplay it.
    state.ghostFade = null
    return
  }
  if (step.ghostBefore !== undefined && !step.ghostOutAfter) state.ghostFade = { x: step.ghostBefore.x, y: step.ghostBefore.y }
  else if (step.ghostOutAfter) state.ghostFade = null
  if (state.echoMiss !== null) {
    const frames = state.echoMiss.frames + 1
    state.echoMiss = frames >= ECHO_MISS_F ? null : { x: state.echoMiss.x, y: state.echoMiss.y, frames }
  }
}
