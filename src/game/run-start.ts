/**
 * How a run's simulation starts: the resolved values of a debug link (`?x=&y=`, `?echo=`, `?phase=`,
 * `?freeze=1`, `?fixture=`). The browser shell applies them to a new sim and the session log records
 * them on the run, so the rebuild command starts the replay from the same state — a log recorded
 * from a debug link rebuilds exactly like one from a plain play.
 *
 * Pure and DOM-free: both `src/main.ts` and the rebuild command call `applyRunStart`.
 */
import type { SimState } from './sim.ts'
import type { TileMap } from '../physics/tilemap.ts'
import { placeEcho } from '../echo/echo.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { echoRoomAtColumn, roomLamps, roomStartSupply } from './echo-rooms.ts'

export interface RunStart {
  /** `?x=&y=`: the spot Pip and the respawn start on. */
  readonly x?: number
  readonly y?: number
  /** `?echo=x,y`: an Echo standing at this spot at frame 0. */
  readonly echoX?: number
  readonly echoY?: number
  /** `?phase=<n>`: the boss phase the fight starts in (1-based on the URL). */
  readonly phase?: number
  /** `?freeze=1`: the boss is primed for the spawn's round, as a frozen still needs it. */
  readonly frozen?: boolean
  /** `?fixture=`: the debug sprite fixture scene's fixed spot. */
  readonly fixture?: boolean
}

/** True when the start names anything at all; an empty start is the level's own default. */
export function hasRunStart(start: RunStart | undefined): start is RunStart {
  return (
    start !== undefined &&
    (start.x !== undefined ||
      start.y !== undefined ||
      start.echoX !== undefined ||
      start.echoY !== undefined ||
      start.phase !== undefined ||
      start.frozen === true ||
      start.fixture === true)
  )
}

/** Apply a run's start to a freshly created sim, in the order the shell's `newSim` applies it. */
export function applyRunStart(sim: SimState, map: TileMap, start: RunStart | undefined): void {
  if (start === undefined) return
  if (start.x !== undefined && start.y !== undefined) {
    sim.player.x = start.x
    sim.player.y = start.y
    sim.respawn = { x: start.x, y: start.y }
    // A debug start in a later room plays by that room's Echo supply: every flag at or left of the
    // spawn counts as passed, and the room and its supply follow it.
    if (sim.rules.echoRooms !== undefined) {
      sim.echoRoom = echoRoomAtColumn(sim.rules.echoRooms, sim.checkpoints, start.x)
      sim.echoesLeft = roomStartSupply(sim.rules.echoRooms, sim.echoRoom)
      sim.lampGhosts = roomLamps(sim.rules.echoRooms, sim.echoRoom).map(() => 'home')
      sim.lampClears = sim.lampGhosts.map(() => true)
      sim.lampEchoes = sim.lampGhosts.map(() => null)
      sim.lampGhost = 'home'
      sim.lampClear = true
      sim.nextCheckpointIndex = Math.min(sim.echoRoom, sim.checkpoints.length - 1)
      sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex] ?? null
      sim.checkpoint = sim.echoRoom > 0 ? (sim.checkpoints[sim.echoRoom - 1] ?? null) : (sim.checkpoints[0] ?? null)
    }
    // An entrance that takes the view away from Pip is not for a debug URL that puts him somewhere.
    if (sim.boss?.status().viewAt !== undefined) sim.boss.entranceStep?.(true)
  }
  // A frozen still never takes a step, so the fight is placed in the spawn's round before it is drawn.
  if (start.frozen === true) sim.boss?.prime?.(sim.cargo, sim.player.x)
  if (start.echoX !== undefined && start.echoY !== undefined) {
    // A box whose feet are at the spot: placeEcho puts the platform's top exactly there.
    placeEcho(sim.field, { x: start.echoX, y: start.echoY - sim.player.h, w: PLAYER_W, h: sim.player.h }, map)
    sim.field.airCharges = 1
  }
  if (start.fixture === true) {
    // Frame the fixture scene the same way every time: Pip on the left, the sprites filling the view.
    sim.player.x = 300
    sim.player.y = 178
    sim.respawn = { x: 300, y: 178 }
  }
  if (start.phase !== undefined && sim.boss?.setPhase !== undefined) sim.boss.setPhase(start.phase - 1)
}
