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
 * It is the one room that declares `echoMomentum`, which `simRulesFor` reads into the sim.
 * `test-glow-bat` is world 3's Glow-Bat beside the warp: a bat to watch dive safely, then a bat
 * whose dive a warp back must wait out. It declares `warp`, like `test-warp`.
 * `test-mirror-slime` is world 3's Mirror-Slime beside the warp: a slime to watch leap to the spot
 * Pip warped away from, then a plate held by a slime after Pip warps off it. It declares `warp`.
 * `test-meadow` is the Windmill Meadows art kit's showcase: the kit's own two screens.
 * `test-warp-well` is the warp's own room: three treasures to drop to and warp back from. It declares
 * `warp`, `oneEcho` and its glow wells.
 * `test-harbour` is the Brasswater Harbour art kit's showcase, three screens of dock over open water.
 * `test-prism-hollow` is the Prism Hollow art kit's showcase, three screens with World 3's music and enemies.
 */
import type { MusicTrack } from '../audio/score.ts'
import type { GlowWellSpec } from '../game/glow-well.ts'
import type { ArtKit } from './art-kit.ts'

export const TEST_ROOM_PREFIX = 'test-'

interface TestRoomModule {
  readonly LEVEL_META: {
    readonly id: string
    readonly name: string
    readonly echoMomentum?: boolean
    readonly warp?: boolean
    readonly echoLimit?: number
    readonly oneEcho?: boolean
    readonly wells?: readonly GlowWellSpec[]
    readonly artKit?: ArtKit
    readonly music?: MusicTrack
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
  /** World 3's warp, carried for the same reason as `echoMomentum` above. */
  readonly warp?: boolean
  /** World 5's Echo limit per room, carried for the same reason as `echoMomentum` above. */
  readonly echoLimit?: number
  /** One Echo at a time (`SimRules.oneEcho`), so a hold always goes back to the ghost the rope shows. */
  readonly oneEcho?: boolean
  /** The room's glow wells (`SimRules.wells`). */
  readonly wells?: readonly GlowWellSpec[]  /** The art kit the room opts into, as `LevelMeta.artKit`. */
  readonly artKit?: ArtKit
  /** The music track the room asks for, as `LevelMeta.music`. */
  readonly music?: MusicTrack
}

/** Every test room, in id order. Derived from the modules themselves, so a new room needs no list. */
export const TEST_ROOMS: readonly TestRoomEntry[] = Object.values(modules)
  .map((module) => ({
    id: module.LEVEL_META.id,
    name: module.LEVEL_META.name,
    rows: module.LEVEL_ROWS,
    ...(module.LEVEL_META.echoMomentum === true ? { echoMomentum: true } : {}),
    ...(module.LEVEL_META.warp === true ? { warp: true } : {}),
    ...(module.LEVEL_META.echoLimit !== undefined ? { echoLimit: module.LEVEL_META.echoLimit } : {}),
    ...(module.LEVEL_META.oneEcho === true ? { oneEcho: true } : {}),
    ...(module.LEVEL_META.wells !== undefined ? { wells: module.LEVEL_META.wells } : {}),    ...(module.LEVEL_META.artKit !== undefined ? { artKit: module.LEVEL_META.artKit } : {}),
    ...(module.LEVEL_META.music !== undefined ? { music: module.LEVEL_META.music } : {}),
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
