/**
 * The test rooms: grey-box rooms that prove a level idea before it is built, loaded from the debug
 * URL `?level=test-<name>` (Platformer World Design Guide § Idea Pool and Test Rooms).
 *
 * A test room is a `.level.ts` module under `./test/`, exporting the same `LEVEL_META` /
 * `LEVEL_ROWS` pair a shipped level exports, so growing a room into a level is a copy and not a
 * rewrite. It is deliberately **not** a shipped level: the catalogue's glob is `./*.level.ts` and
 * does not descend into this folder, and the overworld map is the fixed `MAP_NODE_IDS` list, so a
 * room can never appear in the tile menu or on the map.
 *
 * The id comes from `LEVEL_META.id` and must carry the `test-` prefix; `test-rooms.test.ts` asserts
 * that for every room, so a room cannot ship under an id the debug URL would never reach.
 *
 * `test-piston-gym` is the piston mechanic's regression room: one column per interaction, driven by
 * `src/game/piston-gym.test.ts` through the real step. A change to a piston must keep that room green.
 * `test-windmill-gym` is the windmill's, one station per interaction, driven by
 * `src/game/windmill-gym.test.ts` the same way. A change to the mill must keep that room green.
 * `test-echo-gym` is the Echo's, one station per interaction, driven by
 * `src/game/test-echo-gym.test.ts`. A change to the Echo must keep that room green.
 * `test-momentum-echo` is the world 2 momentum Echo's: the four rules (placement speed kept, the wall
 * stop, the carry, a short run to the goal) on one wide corridor, loaded for the goal's play gate 1.
 * `test-hook-gull` also declares `echoMomentum`: the Hook-Gull only locks on to a moving Echo. Both
 * are read into the sim by `simRulesFor`.
 * `test-crate-crab` is the Crate-Crab's room: a crab on a timber quay beside an Echo-width gap.
 * `test-meadow` is the Windmill Meadows art kit's showcase: the kit's own two screens.
 * `test-harbour` is the Brasswater Harbour art kit's showcase, three screens of dock over open water.
 * `test-cargo` is the moving cargo's: a shuttle, a lift, and a hoist an Echo rides under.
 * `test-riding` is the riding room: a walking and a sprinting launch onto a moving Echo, the change from
 * it to cargo, and a ship only a sprinting Echo catches.
 * `test-rising` is the rising container's: a slow Echo passes under it just as it lifts clear.
 * `test-1-1` is the candidate for the rebuilt level 1-1: the kit on a whole level, there and back.
 */
import type { CargoSpec } from '../game/cargo.ts'
import type { ArtKit } from './art-kit.ts'

export const TEST_ROOM_PREFIX = 'test-'

interface TestRoomModule {
  readonly LEVEL_META: {
    readonly id: string
    readonly name: string
    readonly echoMomentum?: boolean
    readonly echoByRunKey?: boolean
    readonly warp?: boolean
    readonly cargo?: readonly CargoSpec[]
    readonly artKit?: ArtKit
  }
  readonly LEVEL_ROWS: readonly string[]
}

const modules = import.meta.glob<TestRoomModule>('./test/*.level.ts', { eager: true })

export interface TestRoomEntry {
  readonly id: string
  readonly name: string
  readonly rows: readonly string[]
  /**
   * The same opt-in a shipped level declares in `LevelMeta`, carried here because a room's id never
   * reaches `LEVEL_CATALOGUE` — `simRulesFor` reads it from this entry to build the room's sim.
   */
  readonly echoMomentum?: boolean
  /** The run key picks the Echo's speed, as `LevelMeta.echoByRunKey`. */
  readonly echoByRunKey?: boolean
  /** World 3's warp, carried for the same reason as `echoMomentum` above. */
  readonly warp?: boolean
  /** The room's moving cargo, as `LevelMeta.cargo`. */
  readonly cargo?: readonly CargoSpec[]
  /** The art kit the room opts into, as `LevelMeta.artKit`. */
  readonly artKit?: ArtKit
}

/** Every test room, in id order. Derived from the modules themselves, so a new room needs no list. */
export const TEST_ROOMS: readonly TestRoomEntry[] = Object.values(modules)
  .map((module) => ({
    id: module.LEVEL_META.id,
    name: module.LEVEL_META.name,
    rows: module.LEVEL_ROWS,
    ...(module.LEVEL_META.echoMomentum === true ? { echoMomentum: true } : {}),
    ...(module.LEVEL_META.echoByRunKey === true ? { echoByRunKey: true } : {}),
    ...(module.LEVEL_META.warp === true ? { warp: true } : {}),
    ...(module.LEVEL_META.cargo !== undefined ? { cargo: module.LEVEL_META.cargo } : {}),
    ...(module.LEVEL_META.artKit !== undefined ? { artKit: module.LEVEL_META.artKit } : {}),
  }))
  .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))

/** True when `id` belongs to the test-room namespace. */
export function isTestRoomId(id: string): boolean {
  return id.startsWith(TEST_ROOM_PREFIX)
}

/** The test room with that id, or undefined when none exists. */
export function findTestRoom(id: string): TestRoomEntry | undefined {
  return TEST_ROOMS.find((room) => room.id === id)
}
