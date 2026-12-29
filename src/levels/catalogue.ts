/**
 * The level catalogue: one entry per shipped level, derived from the level modules themselves.
 *
 * Every `*.level.ts` in this folder is a level. The glob's suffix is load-bearing — a bare
 * `./*.ts` would also sweep the test files and helpers that live here, and an eager import of a
 * `.test.ts` drags vitest into the app bundle. A new level is listed the moment its module exists;
 * nothing here is a hand-maintained array.
 */
import type { CargoSpec } from '../game/cargo.ts'
import type { EnemyKind } from '../game/enemies.ts'
import type { MusicTrack } from '../audio/score.ts'
import type { CameraLook } from '../render/camera.ts'
import type { MenuItem } from '../ui/screens.ts'
import type { ArtKit, TileRegion } from './art-kit.ts'
import type { EchoUse } from '../toolkit/level-spec.ts'
import type { ForceKind } from '../game/forces.ts'
import type { GlowWellSpec } from '../game/glow-well.ts'
import type { UpdraftSpec, WindSpec } from '../game/forces.ts'
import type { EchoMouthSpec } from '../echo/echo.ts'
import type { EchoRoomRule, JumpStrip, LevelSign, LureCue } from '../game/echo-rooms.ts'
import type { LaunchStrip, PendulumCell, ThrowStrip } from '../game/pendulum.ts'
import type { GateCue, PlateSpec } from '../game/switches.ts'
import type { GlassCase } from '../render/glass-case.ts'
import type { RoomPicture } from '../render/room-pictures.ts'
import type { HoleLampSpec } from '../render/hole-lamps.ts'
import { BONUS_PATH, BONUS_WORLD_SET, WORLD_PATHS } from './world-paths.ts'

/**
 * The one spot a level is known by — its set piece, in world pixels. The tile view crops its
 * thumbnail around this point instead of the spawn, so a tile shows what the level is about rather
 * than the patch of ground every level opens on. A level declares it beside its rows.
 */
export interface HeroSpot {
  readonly x: number
  readonly y: number
}

/**
 * The design role a level plays in its world — the one field the [[Platformer Level Rating Guide]]
 * criterion 1 keys on ([[Platformer World Design Guide]] § World Structure). A `develop`, `twist`
 * or `exam` level must be Echo-required; an `intro` is scored on cue-and-practice; a `breather` or
 * `secret` may take `n/a`.
 */
export type LevelRole = 'intro' | 'develop' | 'breather' | 'twist' | 'exam' | 'secret'

/** Every allowed role, in the order the design guide lists them. Read by the catalogue test. */
export const LEVEL_ROLES: readonly LevelRole[] = [
  'intro',
  'develop',
  'breather',
  'twist',
  'exam',
  'secret',
]

/**
 * The Echo Goggles: the secret level's reward. More than one live Echo at a time, each lasting longer
 * than the shipped 240 f. A placement past `maxEchoes` replaces the oldest.
 */
export interface EchoGoggles {
  readonly maxEchoes: number
  readonly lifeF: number
}

/**
 * Which boss a level's `boss: true` attaches. A boss level must name one — there is no default fight;
 * `fists` is World 1's Clockwork Baron, `ferry` World 2's Ferrier, `ox` World 4's Stormwright and
 * `clockmaker` the final boss's joined rooms.
 */
export type BossId = 'fists' | 'ferry' | 'keeper' | 'ox' | 'clockmaker'

/** Every boss a level may declare, in the order the worlds introduce them. Read by the catalogue test. */
export const BOSS_IDS: readonly BossId[] = ['fists', 'ferry', 'keeper', 'ox', 'clockmaker']

export interface LevelMeta {
  readonly id: string
  readonly name: string
  readonly set: string
  /** The level's design role — the rating guide's criterion 1 keys on it. */
  readonly role: LevelRole
  /** The set piece the tile view's thumbnail is framed on. */
  readonly hero: HeroSpot
  /**
   * What the level's sign teaches, when that is not the Echo's platform use. 1-1's sign teaches the
   * mid-air platform (`ECHO_HINT`), which is the wrong lesson in a level whose Echo holds a switch:
   * a player who reads it tries to jump on the Echo and never learns to leave it on the plate.
   */
  readonly hint?: string
  /**
   * True when a shipped kit level's sign also shows its `hint` as the line of text at the bottom of
   * the screen, exactly as a test room that declares its own `hint` does. Absent keeps a kit level's
   * hint on its hint stone alone (2-1 and 2-2 show no line at the sign).
   */
  readonly signText?: boolean
  /** A column: the sign's text is taken down as soon as Pip is this far, instead of after its 6 s. */
  readonly hintGoneAtCol?: number
  /** A column: the sign's text is taken down as soon as Pip is back before it (left of it), instead of after its 6 s. */
  readonly hintGoneBeforeCol?: number
  /** Tiles: the sign's text is taken down as soon as a ghost stands in them, because then it is done. */
  readonly hintGoneAtGhost?: TileRegion
  /** An enemy: the sign's text is taken down as soon as no living one is left, because then it is done. */
  readonly hintGoneAtEnemy?: EnemyKind
  /**
   * The x boundaries the results screen splits the level's run at, in pixels. Declared by the level
   * module itself — 1-1 to 1-4 derive it from their own landmarks — so the results screen reads it
   * from the catalogue and a new level needs no edit to `main.ts`.
   */
  readonly sectionBounds?: readonly number[]
  /** Section bounds that record on the flag's claim rather than the first x crossing (an at-height flag crossed earlier above). */
  readonly sectionClaimBounds?: readonly number[]
  /**
   * Opt the level into the world 2 momentum Echo: a placed Echo keeps Pip's horizontal speed, stops at
   * walls and carries a standing Pip. Absent (the default) keeps the static Echo every world 1 level
   * plays, so the golden replays stay frame-exact.
   */
  readonly echoMomentum?: boolean
  /** The momentum Echo's still threshold (B-3 only): a ghost placed with less own speed than this (px/f) stands still. */
  readonly echoStillBelowPxF?: number
  /**
   * With `echoMomentum`: the run key picks the Echo's speed. Held at the press, the Echo keeps Pip's;
   * not held, it moves at a walk at most. Absent leaves `echoMomentum` as it is.
   */
  readonly echoByRunKey?: boolean
  /**
   * A Hook-Gull hovering at its place guards it: touching it hurts and knocks Pip down, and it cannot be
   * stomped. Absent keeps the hovering gull harmless, as every earlier level has it.
   */
  readonly gullGuards?: boolean
  /**
   * Opt the level into world 3's warp: holding the Echo key returns Pip to the newest live Echo and
   * consumes it. Absent (the default) keeps every world 1 and world 2 level exactly as recorded, so a
   * hold there is still just a held Echo key and their golden replays stay frame-exact.
   */
  readonly warp?: boolean
  /** The level's moving cargo, as `src/game/cargo.ts` declares it. Absent on a level without any. */
  readonly cargo?: readonly CargoSpec[]
  /** One Echo at a time (`SimRules.oneEcho`), so a hold always goes back to the ghost the rope shows. */
  readonly oneEcho?: boolean
  /** The level's glow wells (`SimRules.wells`, `src/game/glow-well.ts`). */
  readonly wells?: readonly GlowWellSpec[]
  /** Updraft areas declared beside the tiles (`SimRules.updrafts`, `src/game/forces.ts`). */
  readonly updrafts?: readonly UpdraftSpec[]
  /** Wind areas declared beside the tiles (`SimRules.windZones`, `src/game/forces.ts`), e.g. the Clockmaker's room 4 duct. */
  readonly windZones?: readonly WindSpec[]
  /** Duct mouths that pull a ghost left near them into the slit (`SimRules.echoMouths`), the Clockmaker's room 4 only. */
  readonly echoMouths?: readonly EchoMouthSpec[]
  /** World 5's smooth bobs (`SimRules.smoothPendulums`, `src/game/pendulum.ts`): throw, no carry. */
  readonly smoothPendulums?: readonly PendulumCell[]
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
  /** Echo switches that share their cell with something else (`SimRules.plates`). */
  readonly plates?: readonly PlateSpec[]
  /**
   * World 5's Echo limit per room: how many Echoes may be placed between two checkpoints. A limited
   * room restarts at once with all Echoes when its supply is spent and no Echo is alive. Absent keeps
   * every other level exactly as it was.
   */
  readonly echoLimit?: number
  /**
   * World 5's Echo supply per room: one entry per room in level order (level start to the first
   * checkpoint, checkpoint to checkpoint, last checkpoint to the goal). Each entry gives the room's
   * Echo count (or null for no limit), its sign's picture, the tile the sign stands on and the tile
   * boxes where the room counts as won. The list must have one entry per room — a level with `n`
   * checkpoints declares `n + 1` entries — and fails loudly at load when it does not. A level must
   * not declare both `echoLimit` and `echoRooms`.
   */
  readonly echoRooms?: readonly EchoRoomRule[]
  /** The whole ghost presses a gear, not its plank alone (`SimRules.wholeGhostPresses`). Absent keeps the plank. */
  readonly wholeGhostPresses?: boolean
  /**
   * Sign boards drawn in the world beside a level's steps without echo rooms (B-2): one picture on a
   * board on a post, with an optional keycap. Drawing only; absent on every live level.
   */
  readonly signs?: readonly LevelSign[]
  /** Closed glass cases (`src/render/glass-case.ts`): what is inside is out of Pip's reach. Drawing only. */
  readonly glassCases?: readonly GlassCase[]
  /** The plain look's pictures beyond the tiles (`src/render/room-pictures.ts`): rings, slime marks, plate wires. Drawing only. */
  readonly roomPictures?: readonly RoomPicture[]
  /** B-4's shoulder lamps: a small lamp on each stone shoulder showing the hole blade's beat. Drawing only. */
  readonly holeLamps?: readonly HoleLampSpec[]
  /** B-4's tall blade warning: a faint outline of the wheel while it warns (only where declared). Drawing only. */
  readonly sawWarningOutline?: boolean
  /** B-4's pale edge on the unlit cables on the night ground (only where declared). Drawing only. */
  readonly cableEdge?: boolean
  /** The Royal Beetle's visible fold (5-4 3b's tunnel): a folded beetle is drawn shaking a few frames. Drawing only. */
  readonly beetleFold?: boolean
  /**
   * The raised Royal Beetle's waiting box is 2 px wider on each side, so a ride at 1 px/f is not
   * pricked from behind the moment Pip's box leaves it. Off by default: World 5 keeps today's values.
   */
  readonly beetleWaitWide?: boolean
  /**
   * Switch-and-gate pairs, by column, that get the plate's cable, one white flash when the gate shuts
   * and the `gate-shut` sound (B-1's gear 171 and gate 178). Declared pairs only.
   */
  readonly gateCues?: readonly GateCue[]
  /**
   * A short puff at a stomped room enemy's place in the half second before the room's enemies come
   * back (B-1 only): opt-in, so live 5-4 keeps its look. Drawing only.
   */
  readonly returnPuff?: boolean
  /** The chaser gaze is lifted only onto a real deck, never into thick rock (5-4 step 2). Drawing only. */
  readonly gazeDeckOnly?: boolean
  /** A bumped switch's shut gate rattles in place (a 1 px shake and a brass bolt) instead of lifting (B-1). Drawing only. */
  readonly doorRattle?: boolean
  /** The cable flashes in the frame the gear is pressed and the gate opens (B-3), not when the gate shuts. Drawing only. */
  readonly gateFlashOnPress?: boolean
  /** A ghost with own speed leaves two or three speed lines behind it (B-3). Drawing only. */
  readonly echoSpeedLines?: boolean
  /**
   * The lamp hint (5-4): after a wasted ghost, the room's lamp holds its ghost again and Pip makes no
   * progress for `LAMP_HINT_F` frames: the lamp is ringed and the shell shows the hint line. Opt-in, so
   * shipped 5-1 and 5-2 keep their look.
   */
  readonly lampHint?: boolean
  /**
   * The line the lamp hint shows from column `fromCol` on, instead of the shell's "walk back and take
   * it" (B-1's far landing, where the walk back to a lamp is impossible and the pit is the retry).
   * Drawing only: the sim never reads it.
   */
  readonly retryHint?: { readonly fromCol: number; readonly text: string }
  /** The column of the flag that grants Super, when it is not the first one past the middle (`SimRules.superFlagCol`). */
  readonly superFlagCol?: number
  /**
   * The Echo Goggles this level grants — a raised Echo budget and a longer lifetime. Absent keeps
   * every other level on the shipped one-Echo-at-a-time, 240 f rules, so the mechanic stays scoped to
   * the level that declares it rather than leaking into 1-1 to 1-4.
   */
  readonly goggles?: EchoGoggles
  /**
   * A refused Echo press on the ground beside a full wall is the wall's doing, not the floor's: the
   * reason is `'wall'`, the wall sign shows and no "jump then C" is raised. Beside a step a jump
   * clears, the ground stays the reason. Absent keeps every other level on the shipped refusal.
   */
  readonly wallSignOnGround?: boolean
  /**
   * A shut Echo gate refuses a new Echo the way a wall does (B-4): a placement whose Echo box overlaps
   * a shut switch door is refused with reason `'wall'`. Placing only. Off by default, so no other
   * level's placement changes.
   */
  readonly shutGateRefusesEcho?: boolean
  /**
   * A latching door that shares its switch with a later door stays open only until the player is
   * fully past that later door (B-4 step 5's gates 143 and 145). Off by default.
   */
  readonly pairedLatch?: boolean
  /**
   * In a one-tile mouth between stone shoulders (a gear hole) a grounded Echo press says NO ROOM and
   * flashes the two ends that stick (B-4). Display only: the placement is refused either way. Off by
   * default, so every other level keeps the shipped refusal.
   */
  readonly gearHoleNoRoom?: boolean
  /**
   * A shut Echo door that stands on a floor pushes a Pip below that floor out of its column to the
   * left (5-4 step 4: the stream under the gate). Off by default, so no other level's doors change.
   */
  readonly shutGatePush?: boolean
  /**
   * The level carries a boss. `simRulesFor` attaches a fresh `BossHook` when this is set, so the boss
   * lives on the level that declares it rather than on an id branch in the loader.
   */
  readonly boss?: boolean
  /**
   * Which boss `boss: true` attaches. Required in practice: `createBossFor` throws for a level with
   * `boss: true` and no `bossId`, so no fight is ever chosen by a silent default.
   */
  readonly bossId?: BossId
  /**
   * The name of the world set piece this level is, when the level is one — the world 2 `2-S` and
   * world 4 `4-S` rooms. Absent on every ordinary level, so a set piece is named in the catalogue
   * rather than inferred from the id.
   */
  readonly setPiece?: string
  /**
   * Opt the level into a world's shared art kit: its palette, terrain edges, painted horizon and the
   * decoration placed here. Absent keeps the level's original look. Art only — the sim never reads it.
   */
  readonly artKit?: ArtKit
  /**
   * Places from which the view looks further to the right: a pit whose far side the plain view does not show. The
   * camera glides over while Pip is there. Absent leaves the plain view everywhere. Picture only — the sim never reads it.
   */
  readonly looks?: readonly CameraLook[]
  /**
   * The music track this level asks for, when it is not the default world-1 loop. Absent keeps every
   * level on the world-1 loop (and 1-B on the boss theme), so a World 3 level opts in here.
   */
  readonly music?: MusicTrack
  /**
   * World 4's combination rule: the earlier Echo uses this level builds on, named from the `EchoUse`
   * vocabulary (`src/toolkit/level-spec.ts`, excluding `'forces'`). `src/levels/world4.test.ts` asserts
   * that neither of the level's scripted routes clears it when a named use, or one of its `forces`, is
   * taken away. That is not a proof that nobody can: the spec's notes name the rare shortcuts.
   */
  readonly combines?: readonly EchoUse[]
  /**
   * The bonus world's Echo combination (SC1): the Echo properties the level is built on, named as the
   * bonus plan page lists them (`two-lamps`, `goggles`, `conveyor`, `water`, `momentum`, `warp`,
   * `saw`). Read by the bonus combination test; the sim never reads it.
   */
  readonly echoes?: readonly string[]
  /**
   * A level in the catalogue that the tile view does not offer — an unfinished world's levels that can
   * still be opened by link (`?level=4-1`) for testing. Absent (the default) lists the level as usual.
   */
  readonly unlisted?: boolean
  /** The world 4 forces this level places (`src/game/forces.ts` `ForceKind`): exactly the ones on its map. */
  readonly forces?: readonly ForceKind[]
}

export interface LevelEntry extends LevelMeta {
  /** The level's tile rows, in the format `parseLevel` reads. */
  readonly rows: readonly string[]
}

interface LevelModule {
  readonly LEVEL_META: LevelMeta
  readonly LEVEL_ROWS: readonly string[]
}

// `eager` because the catalogue is read synchronously by the map and the tile view; the suffix is
// load-bearing (see the header), so a test file can never be swept into the bundle.
const modules = import.meta.glob<LevelModule>('./*.level.ts', { eager: true })

/** Every shipped level, in id order. */
export const LEVEL_CATALOGUE: readonly LevelEntry[] = Object.values(modules)
  .map((module) => ({ ...module.LEVEL_META, rows: module.LEVEL_ROWS }))
  .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))

export function findLevel(id: string, levels: readonly LevelEntry[] = LEVEL_CATALOGUE): LevelEntry | undefined {
  return levels.find((level) => level.id === id)
}

/** The set `id` belongs to, or undefined when the catalogue does not hold it. */
export function levelSet(id: string, levels: readonly LevelEntry[] = LEVEL_CATALOGUE): string | undefined {
  return findLevel(id, levels)?.set
}

/**
 * True when `id` is the last level of its own set in the catalogue — the level whose clear finishes
 * that world. The results screen reads it to give a world's last level the ending and a world-clear
 * heading; every other clear keeps the normal results screen.
 *
 * A world ends on its EXAM when it has one (1-B, 2-B, 3-B, 4-B), whatever sorts last in the set: world 2's set
 * piece `2-S` sorts after `2-B`, so an id-order read fired the ending on the wrong level. A world with
 * no exam ends on the last level of its own path (`WORLD_PATHS`), and only once that whole path is
 * built: a level that is only the last one built so far does not end its world. World 3's path is whole
 * with 3-B, its exam. A `levels` list that holds none of a world's path, or a
 * world without a declared path, keeps the last-linear-level rule.
 *
 * A `secret` level never counts, because a world ends on its last linear level: the secret branch
 * (`1-S`) is a side door, and clearing it must not read as finishing the world.
 */
export function isLastLevelOfWorld(id: string, levels: readonly LevelEntry[] = LEVEL_CATALOGUE): boolean {
  const set = levelSet(id, levels)
  if (set === undefined) return false
  const group = groupBySet(levels).find((entry) => entry.set === set)
  const linear = group?.levels.filter((level) => level.role !== 'secret') ?? []
  // A world ends on its EXAM, not on whatever sorts last (see above).
  const exam = linear.find((level) => level.role === 'exam')
  if (exam !== undefined) return exam.id === id
  const path = WORLD_PATHS[set]
  if (path !== undefined && path.every((pathId) => findLevel(pathId, levels) !== undefined)) {
    return path[path.length - 1] === id
  }
  if (path !== undefined && path.some((pathId) => findLevel(pathId, levels) !== undefined)) {
    // The world's path still has unbuilt levels: there is no last level yet.
    return false
  }
  return linear.length > 0 && linear[linear.length - 1].id === id
}

/**
 * The Clockmaker's level id: his own tile after 5-4, named as World 4's boss tile is (4-B). It is the
 * one place his win is named. 5-4, The Eleventh Hour, is a normal level and keeps its results screen.
 */
export const CLOCKMAKER_LEVEL_ID = '5-B'

/** What a clear opens: the normal results screen, the ending when the level finishes its world, or The Clockmaker's own ending. */
export type ClearOutcome = 'results' | 'ending' | 'clockmaker-ending'

/**
 * The screen a clear of `levelId` opens. The Clockmaker's own level opens his own ending — one clear
 * case, by the level id — and World 1's last level keeps its `ending` screen for the Clockwork Baron.
 * Every other level keeps its results, with the time and the medal; the last one of a world names the
 * world there.
 */
export function clearOutcome(levelId: string, levels: readonly LevelEntry[] = LEVEL_CATALOGUE): ClearOutcome {
  if (levelId === CLOCKMAKER_LEVEL_ID) return 'clockmaker-ending'
  return levelSet(levelId, levels) === 'WORLD 1' && isLastLevelOfWorld(levelId, levels) ? 'ending' : 'results'
}

/** One set's levels, in catalogue order. */
export interface LevelSet {
  readonly set: string
  readonly levels: readonly LevelEntry[]
}

/** The catalogue grouped by set, sets in the order they first appear. */
export function groupBySet(levels: readonly LevelEntry[] = LEVEL_CATALOGUE): readonly LevelSet[] {
  const order: string[] = []
  const bySet = new Map<string, LevelEntry[]>()
  for (const level of levels) {
    const list = bySet.get(level.set)
    if (list) {
      list.push(level)
    } else {
      bySet.set(level.set, [level])
      order.push(level.set)
    }
  }
  return order.map((set) => ({ set, levels: bySet.get(set) ?? [] }))
}

/** What a level's save-backed progress adds to its tile: its Relic Coins and secret exit, if any. */
export interface TileProgress {
  readonly relics: { readonly found: number; readonly total: number }
  /** True found, false still hidden, null when the level holds no secret switch. */
  readonly secretExit: boolean | null
}

/**
 * One menu row per level: the id is the tile's label, and the row carries the level to start.
 * `unlocked` decides the lock flag — a level it rejects is drawn dimmed and cannot start. It
 * defaults to "everything open", so a caller with no unlock state still gets a playable menu.
 * `progress`, when given, adds each level's coins and secret-exit state to its tile; a level with
 * neither gets no extra fields, so its tile draws nothing instead of an empty tally.
 */
export function tileItems(
  levels: readonly LevelEntry[] = LEVEL_CATALOGUE,
  unlocked: (levelId: string) => boolean = () => true,
  progress?: (level: LevelEntry) => TileProgress,
): readonly MenuItem[] {
  return levels.map((level) => {
    const state = progress?.(level)
    const coins = state !== undefined && state.relics.total > 0 ? { found: state.relics.found, total: state.relics.total } : undefined
    const secretExit = state?.secretExit ?? undefined
    return {
      id: 'level' as const,
      label: level.id,
      level: level.id,
      ...(level.role === 'secret' ? { secret: true } : {}),
      ...(coins !== undefined ? { coins } : {}),
      ...(secretExit !== undefined ? { secretExit } : {}),
      ...(unlocked(level.id) ? {} : { locked: true }),
    }
  })
}

/** One set's rows on the tile view: its heading and the tiles drawn under it. */
export interface TileGroup {
  readonly set: string
  readonly items: readonly MenuItem[]
  /**
   * The group's own look, when it is not the shared brass one: the bonus world's row is drawn in The
   * Thirteenth Hour's snow, night and lamps. Absent on every world's row.
   */
  readonly look?: 'thirteenth-hour'
}

/**
 * The bonus world's tile-view group: the four tiles B-1 to B-4, in The Thirteenth Hour's own look.
 * B-1 and B-2 are real levels (startable); B-3 and B-4 have no level module yet, so they are
 * placeholder tiles — locked, and drawn NOT BUILT YET — that can be focused but never started. The
 * group is only ever shown once the bonus world is unlocked (see `tileGroupsWithCompletion`); it is
 * not part of `tileGroups`'s shipped rows, so before the unlock the grid is exactly as it was.
 */
export function bonusTileGroup(): TileGroup {
  return {
    set: BONUS_WORLD_SET,
    look: 'thirteenth-hour',
    items: BONUS_PATH.map((id) =>
      findLevel(id) === undefined
        ? { id: 'level' as const, label: id, level: id, locked: true, unbuilt: true }
        : { id: 'level' as const, label: id, level: id },
    ),
  }
}

/**
 * The tile view's rows, grouped under their set headings, with `unlocked` deciding each tile's lock
 * flag. A function, not a constant, on purpose: clearing a level writes an unlock mid-session, so the
 * grid has to be resolved against the current save on every read — the same hazard `mapNodes` solves
 * for the overworld by being called per frame rather than once at load. `progress` adds the save's
 * per-level counts, read the same way on every call.
 */
export function tileGroups(
  unlocked: (levelId: string) => boolean = () => true,
  progress?: (level: LevelEntry) => TileProgress,
): readonly TileGroup[] {
  // A `secret` level is a tile only once the save has unlocked it — the switch was found — so the
  // level selection names no secret before the find, and shows it in its world's row after it. The
  // unlock is the same read the lock flag uses (`isUnlocked` in the shell), so there is one rule and
  // no second "found" state to drift; an untracked save keeps every level open, the secret included.
  // An `unlisted` level is an unfinished world's level, reachable by link but not offered on the map.
  // The bonus world's row is its own gate: it is appended by `tileGroupsWithCompletion` only once the
  // save has unlocked it, never by the catalogue's default rows.
  return groupBySet()
    .filter((group) => group.set !== BONUS_WORLD_SET)
    .map((group) => ({
      set: group.set,
      items: tileItems(
        group.levels.filter((level) => level.unlisted !== true && (level.role !== 'secret' || unlocked(level.id))),
        unlocked,
        progress,
      ),
    }))
    .filter((group) => group.items.length > 0)
}

/**
 * Test-only rows for the tile view's scrolling check, reached only through `?tileRows=<n>`: a row that
 * is not a world at all, so it never collides with the real BONUS WORLD row the unlock adds. Their
 * tiles carry the first shipped level's id, so each one previews and starts a real level; nothing here
 * adds a catalogue entry or touches the shipped list. `extra` is how many more rows the check wants.
 */
const TEST_TILE_ROWS: readonly { readonly set: string; readonly labels: readonly string[] }[] = [
  { set: 'TEST ROW', labels: ['B-1', 'B-2'] },
]

export function testTileGroups(extra: number, unlocked: (levelId: string) => boolean = () => true): readonly TileGroup[] {
  if (extra <= 0) return []
  return TEST_TILE_ROWS.slice(0, Math.min(extra, TEST_TILE_ROWS.length)).map((row) => ({
    set: row.set,
    items: row.labels.map((label) => ({
      id: 'level' as const,
      label,
      level: '1-1',
      ...(unlocked('1-1') ? {} : { locked: true }),
    })),
  }))
}

/** The index of `levelId` in `items`, or 0 when it is absent — the focus to restore on return. */
export function tileIndexFor(items: readonly MenuItem[], levelId: string | null): number {
  const index = levelId === null ? -1 : items.findIndex((item) => item.level === levelId)
  return index < 0 ? 0 : index
}

/**
 * Where the tile list opens when the player has no focused level yet: the newest open level that has
 * a tile, taken as the last entry of the save's `unlockedLevels` that matches one. A found secret
 * level has a tile, so it opens there; an old save with no list, or a list whose entries are all
 * unlisted or unknown, opens on the first tile.
 */
export function newestOpenTileIndex(
  items: readonly MenuItem[],
  unlockedLevels: readonly string[] | undefined,
): number {
  if (unlockedLevels === undefined) return 0
  for (let i = unlockedLevels.length - 1; i >= 0; i--) {
    const index = items.findIndex((item) => item.level === unlockedLevels[i])
    if (index >= 0) return index
  }
  return 0
}


