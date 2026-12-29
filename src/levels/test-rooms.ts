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
 * `test-rigging` is the rope-net rigging's room: a low net, a tall net to an airship deck and a jump
 * from that deck onto a second net across the water gap.
 * `test-glow-bat` is world 3's Glow-Bat beside the warp: a bat to watch dive safely, then a bat
 * whose dive a warp back must wait out. It declares `warp`, like `test-warp`.
 * `test-mirror-slime` is world 3's Mirror-Slime beside the warp: a slime to watch leap to the spot
 * Pip warped away from, then a plate held by a slime after Pip warps off it. It declares `warp`.
 * `test-meadow` is the Windmill Meadows art kit's showcase: the kit's own two screens.
 * `test-warp-well` is the warp's own room: three treasures to drop to and warp back from. It declares
 * `warp`, `oneEcho` and its glow wells.
 * `test-leave-a-light` is level 3-1's plain room, "Leave a Light": four wells, two of them with glow seeds,
 * and its own sign text. It declares `warp`, `oneEcho` and its glow wells.
 * `test-closing-time` is level 3-2's plain room, "Closing Time": three switch-started doors, the warp at two
 * of them, a Glow-Bat, and a moving wall only the warp gets past. It declares `warp` and `oneEcho`.
 * `test-reflections` is level 3-3's plain room, "Reflections": five steps with five Mirror-Slimes, two plates with
 * their gates and a Chaser-Bot. It declares `warp`, `oneEcho`, one glow well and its plates by their cells.
 * `test-cathedral` is level 3-4's plain room, "Shattered Cathedral": two pistons, a moving wall with a Mirror-Slime
 * behind it, two Glow-Bats at one door, and a last switch-started door. It declares `warp` and `oneEcho`.
 * `test-harbour` is the Brasswater Harbour art kit's showcase, three screens of dock over open water.
 * `test-cargo` is the moving cargo's: a shuttle, a lift, and a hoist an Echo rides under.
 * `test-riding` is the riding room: a walking and a sprinting launch onto a moving Echo, the change from
 * it to cargo, and a ship only a sprinting Echo catches.
 * `test-rising` is the rising container's: a slow Echo passes under it just as it lifts clear.
 * `test-current` is world 4's flowing water and Spark-Eel: a stream right to an Echo switch and its
 * door, a stream with one eel, and a stream left with a pier in the middle.
 * `test-harbour-joined` is where nets and cargo meet: deck to net, net to deck, a lift beside a net and an
 * Echo ride to a net.
 * `test-2-1` is level 2-1's layout, plain: the pier, the dry dock, the first open water and the long ride.
 * `test-2-2` is level 2-2's layout, plain: lifts, cargo to ride and to walk under, and a slow Echo under a rising stack.
 * `test-2-3` is level 2-3's layout, plain: nets, a guarding Hook-Gull lured by a moving Echo, and the airship.
 * `test-4-2` is level 4-2's layout, plain: streams that carry an Echo to a switch, three eels, and a fan over a pit.
 * `test-ferrier` is level 2-B's room, the Ferrier's three rounds: ride a container, glide on a slow Echo,
 * chase on a fast one.
 * `test-keeper` is level 3-B's room, the Prism Keeper's three rounds: the wall, the cage, the clock.
 * `test-2-4` is level 2-4's layout, plain: World 2's exam, from a departing tender to a fast Echo, a container and the last ship.
 * `test-4-1` is level 4-1's layout: updrafts that lift an Echo with Pip on it, and a fan that reverses. It wears the
 * Tempest Works kit, whose halls it shows; `test-tempest-roof` shows the same kit outside, on the roofs, and
 * `test-tempest` every machine of World 4 in it, on one short walk.
 * `test-crown` is World 5's art kit, Crown of Hours, on one walk longer than any of its levels.
 * `test-4-3` is level 4-3's layout in the same kit: belts, saws, a piston, and an Echo that a belt pulls on below a block.
 * `test-4-4` is level 4-4's layout in the same kit: World 4's exam, its forces in pairs, and a ride down the flood.
 * `test-prism-hollow` is the Prism Hollow art kit's showcase, three screens with World 3's music and enemies.
 * `test-5-1` is level 5-1's plain room, "BORROWED TIME": layout A "Four lamps" grown to seven rooms in one map, each
 * with one ghost in its lamp: the ledge, the bait, the beetle's tunnel, the glass case, two jumps, the shell and the gallery.
 * `test-5-4` is level 5-4's plain room, "THE ELEVENTH HOUR".
 * `test-5-2` is level 5-2's plain room, "MINUTE HAND", all seven rooms: step 1 (the Royal Chaser under the
 * grating opens the gate when he stands on the plate), step 1b (a slow ghost carries Pip over the pit while the
 * Chaser crawls along under it), step 2 (two containers over the pit and 5-1's beetle tunnel), step 2b (a lift
 * called by the Chaser's weight sinks him for good, and the ghost is the step to the exit ledge), step 3 (a fast
 * ghost carried to the wall under the gull, then used as a stair), step 3b (a plate that hangs in the air holds
 * the gate behind the beetle's tunnel) and step 4 (the moment: two rooms, the ride across the clock face and the
 * throw back for the Chaser, the second keeping the first room's Chaser awake), joined as the 5-2 page says.
 */
import type { MusicTrack } from '../audio/score.ts'
import type { EnemyKind } from '../game/enemies.ts'
import type { LaunchStrip, ThrowStrip } from '../game/pendulum.ts'
import type { JumpStrip } from '../game/echo-rooms.ts'
import type { CameraLook } from '../render/camera.ts'
import type { ArtKit, TileRegion } from './art-kit.ts'
import type { RuleMeta } from './level-rules.ts'
import type { GlassCase } from '../render/glass-case.ts'
import type { LevelSign, LureCue } from '../game/echo-rooms.ts'
import type { RoomPicture } from '../render/room-pictures.ts'
import type { HoleLampSpec } from '../render/hole-lamps.ts'

export const TEST_ROOM_PREFIX = 'test-'

/** What a room's `LEVEL_META` may say: its name, its look and every rule a shipped level can declare. */
interface TestRoomMeta extends RuleMeta {
  readonly name: string
  /** The art kit the room opts into, as `LevelMeta.artKit`. */
  readonly artKit?: ArtKit
  /** The music track the room asks for, as `LevelMeta.music`. */
  readonly music?: MusicTrack
  /** Sign boards drawn in the world without echo rooms, as `LevelMeta.signs`. Drawing only. */
  readonly signs?: readonly LevelSign[]
  /** Closed glass cases (`src/render/glass-case.ts`): what is inside is out of Pip's reach. Drawing only. */
  readonly glassCases?: readonly GlassCase[]
  /** Plain-look pictures beyond the tiles (`src/render/room-pictures.ts`): floor rings, slime marks, plate wires. Drawing only. */
  readonly roomPictures?: readonly RoomPicture[]
  /** B-4's shoulder lamps: a small lamp on each stone shoulder showing the hole blade's beat. Drawing only. */
  readonly holeLamps?: readonly HoleLampSpec[]
  /** B-4's tall blade warning: a faint outline of the wheel while it warns. Drawing only. */
  readonly sawWarningOutline?: boolean
  /** B-4's pale edge on the unlit cables on the night ground. Drawing only. */
  readonly cableEdge?: boolean
  /** Tile regions drawn as a bright frame: an opening that must read as a passage. Drawing only. */
  readonly openings?: readonly TileRegion[]
  /** The throw picture's marks beside each pivot (`ThrowStrip`): strip, lip and guide lights. Drawing only. */
  readonly throwStrips?: readonly ThrowStrip[]
  /** An in-room lure cue: a faint ghost outline at the Echo's stand spot and the Chaser's look-up mark. Drawing only. */
  readonly lureCue?: LureCue
  /** The crown's launch mark (5-4 step 5): the worn strip and arrow that light while the run can start. Drawing only. */
  readonly launchStrips?: readonly LaunchStrip[]
  /** The jump picture's marks for a moving-Echo room (`JumpStrip`): the worn strip and its arrow. Drawing only. */
  readonly jumpStrips?: readonly JumpStrip[]
  /** The Royal Beetle's visible fold (5-4 3b's tunnel): a folded beetle is drawn shaking a few frames. Drawing only. */
  readonly beetleFold?: boolean
  /** The chaser gaze is lifted only onto a real deck, never into thick rock (5-4 step 2). Drawing only. */
  readonly gazeDeckOnly?: boolean
  /** A bumped switch's shut gate rattles in place instead of lifting (B-1), as `LevelMeta.doorRattle`. Drawing only. */
  readonly doorRattle?: boolean
  /** The cable flashes in the frame the gear is pressed and the gate opens (B-3), not when the gate shuts. Drawing only. */
  readonly gateFlashOnPress?: boolean
  /** A ghost with own speed leaves two or three speed lines behind it (B-3). Drawing only. */
  readonly echoSpeedLines?: boolean
  /** B-1's return puff: a short puff where a stomped room enemy comes back, in the last half second of the last Echo. Drawing only. */
  readonly returnPuff?: boolean
  /** The lamp hint's line from a column on (B-1's far landing): shown instead of the shell's walk-back line. Drawing only. */
  readonly retryHint?: { readonly fromCol: number; readonly text: string }
  /**
   * The room's own hint line, as `LevelMeta.hint`: what its hint stone shows, and shown once when Pip walks past
   * its `i` sign.
   */
  readonly hint?: string
  /** A column: the sign's text is taken down as soon as Pip is this far, instead of after its 6 s. */
  readonly hintGoneAtCol?: number
  /** A column: the sign's text is taken down as soon as Pip is back before it (left of it), instead of after its 6 s. */
  readonly hintGoneBeforeCol?: number
  /** Tiles: the sign's text is taken down as soon as a ghost stands in them, because then it is done. */
  readonly hintGoneAtGhost?: TileRegion
  /** An enemy: the sign's text is taken down as soon as no living one is left, because then it is done. */
  readonly hintGoneAtEnemy?: EnemyKind
  /** Places from which the view looks further to the right, as `LevelMeta.looks`. */
  readonly looks?: readonly CameraLook[]
  /** The room's Echo combination (SC1): the Echo properties it is built on, as `LevelMeta.echoes`; descriptive only. */
  readonly echoes?: readonly string[]
}

export interface TestRoomModule {
  readonly LEVEL_META: TestRoomMeta
  readonly LEVEL_ROWS: readonly string[]
}

const modules = import.meta.glob<TestRoomModule>('./test/*.level.ts', { eager: true })

/**
 * A room as the loader sees it. A room's id never reaches `LEVEL_CATALOGUE`, so `simRulesFor` reads the
 * rules it declares from this entry.
 */
export interface TestRoomEntry extends TestRoomMeta {
  readonly rows: readonly string[]
}

/**
 * The entry of one room. It keeps the whole `LEVEL_META`, as the catalogue does: a field copied by name
 * is a field a room can declare and silently lose.
 */
export function testRoomEntry(module: TestRoomModule): TestRoomEntry {
  return { ...module.LEVEL_META, rows: module.LEVEL_ROWS }
}

/** Every test room, in id order. Derived from the modules themselves, so a new room needs no list. */
export const TEST_ROOMS: readonly TestRoomEntry[] = Object.values(modules)
  .map(testRoomEntry)
  .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))

/** True when `id` belongs to the test-room namespace. */
export function isTestRoomId(id: string): boolean {
  return id.startsWith(TEST_ROOM_PREFIX)
}

/** The test room with that id, or undefined when none exists. */
export function findTestRoom(id: string): TestRoomEntry | undefined {
  return TEST_ROOMS.find((room) => room.id === id)
}
