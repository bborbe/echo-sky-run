/**
 * The overworld map: each world's path of level nodes, including the ones not built yet.
 *
 * The catalogue is derived from the level modules, so it can only ever list levels that exist. The
 * map is the opposite: it shows the whole world, and a node whose module does not exist yet is a
 * placeholder — drawn "not built yet", never startable. The map is the level-select, so this module
 * owns the node order and the lock/unbuilt decision; the renderer only draws what it decides.
 *
 * A world is a `MapArea`: world 1 with its secret branch, world 2 with its four levels and the Ferrier. The
 * areas are what the world-select screen lists and what a map draw picks between, so adding a world
 * is adding an area rather than growing a single path.
 */
import { CLOCKMAKER_LEVEL_ID, LEVEL_CATALOGUE, findLevel } from './catalogue.ts'
import { LEVEL_2_B_ID } from './level2-B.level.ts'
import { LEVEL_3_B_ID } from './level3-B.level.ts'
import { LEVEL_4_B_ID } from './level4-B.level.ts'
import { LEVEL_BARON_ID } from './levelBaron.level.ts'
import { BONUS_PATH, BONUS_WORLD_SET, WORLD1_PATH, WORLD2_PATH, WORLD3_PATH, WORLD4_PATH, WORLD5_PATH } from './world-paths.ts'
import { CLOCKMAKER_WIN_MIN_SECONDS, hasClearTime, isBaronDefeated, isSkipped, isUnlocked, recordLevelBest, unlockLevel, type LevelCounts, type Save } from '../save/save.ts'
import { findTiles, parseLevel, RELIC_COIN, SECRET_SWITCH } from '../physics/tilemap.ts'
import type { MenuItem } from '../ui/screens.ts'

/** One node's place on the map, as fractions of the layout box. */
export interface MapSpot {
  readonly fx: number
  readonly fy: number
}

/**
 * World 1's node spots, one per entry in `MAP_NODE_IDS` — mockup B, which the operator picked on
 * 2026-11-21. The S-curve climbs from the bottom left to the top left, so the path reads as a journey
 * upward. The fifth spot is the Baron's Clocktower, the path's end, on the left below 1-3 so it
 * clears every other box; the sixth is the secret branch's, in the free top-right corner, so its box
 * clears 1-2's and 1-3's on the right column and 1-1's and 1-4's on the left. `layoutMap` refuses to
 * fall back to a shared spot, because a node drawing on top of another is exactly the silent overlap
 * this list exists to prevent.
 */
const WORLD1_SPOTS: readonly MapSpot[] = [
  { fx: 0.2, fy: 0.8 },
  { fx: 0.63, fy: 0.62 },
  { fx: 0.63, fy: 0.38 },
  { fx: 0.2, fy: 0.19 },
  { fx: 0.2, fy: 0.49 },
  { fx: 0.8, fy: 0.14 },
]

/**
 * World 2's spots: the same climb as world 1's, with the branch corner left empty because world 2 has
 * no branch level — its secret exit is a door inside a level, not a node on the map. The fifth is the
 * Ferrier's berth, on the left below 2-3 as 1-B sits below 1-3.
 */
const WORLD2_SPOTS: readonly MapSpot[] = [
  { fx: 0.2, fy: 0.8 },
  { fx: 0.63, fy: 0.62 },
  { fx: 0.63, fy: 0.38 },
  { fx: 0.2, fy: 0.19 },
  { fx: 0.2, fy: 0.49 },
]

/**
 * World 3's spots: the same climb as World 2's, with no branch node. The fifth is the Prism Keeper's
 * cave, on the left below 3-3 as 1-B sits below 1-3 and the Ferrier's berth below 2-3.
 */
const WORLD3_SPOTS: readonly MapSpot[] = [
  { fx: 0.2, fy: 0.8 },
  { fx: 0.63, fy: 0.62 },
  { fx: 0.63, fy: 0.38 },
  { fx: 0.2, fy: 0.19 },
  { fx: 0.2, fy: 0.49 },
]

/**
 * World 4's spots: the same climb again, with no branch node. The fifth is the Stormwright's rig, on the
 * left below 4-3 as 1-B and 2-B sit below their world's third level.
 */
const WORLD4_SPOTS: readonly MapSpot[] = [
  { fx: 0.2, fy: 0.8 },
  { fx: 0.63, fy: 0.62 },
  { fx: 0.63, fy: 0.38 },
  { fx: 0.2, fy: 0.19 },
  { fx: 0.2, fy: 0.49 },
]

/**
 * World 5's five spots: the same climb again; the fifth is the Clockmaker's tile 5-B, on the left below
 * 5-3 as 1-B, 2-B and 4-B sit below their world's third level.
 */
const WORLD5_SPOTS: readonly MapSpot[] = [
  { fx: 0.2, fy: 0.8 },
  { fx: 0.63, fy: 0.62 },
  { fx: 0.63, fy: 0.38 },
  { fx: 0.2, fy: 0.19 },
  { fx: 0.2, fy: 0.49 },
]

/** The paths live in `world-paths.ts`, so the catalogue can read them without importing the map. */
export { BONUS_PATH, BONUS_WORLD_SET, WORLD1_PATH, WORLD2_PATH, WORLD3_PATH, WORLD4_PATH, WORLD5_PATH }

/**
 * The secret level's id. It is a branch off 1-3, reached only through that level's secret switch, so
 * it is deliberately **not** on `WORLD1_PATH`: the linear completion path (`nextLevelId`) can never
 * walk onto it, which is what keeps the switch the only producer of its unlock.
 */
export const SECRET_LEVEL_ID = '1-S'

/**
 * The nodes World 1's map draws: the linear path, then the secret branch. The branch is appended
 * rather than interleaved, so `WORLD1_PATH` stays the only list `nextLevelId` walks and the map's
 * drawing order is independent of its progression order.
 */
export const MAP_NODE_IDS: readonly string[] = [...WORLD1_PATH, SECRET_LEVEL_ID]

/**
 * The nodes World 2's map draws: its linear path alone. World 2 has no branch level, so this is the
 * path verbatim — and `map.test.ts` asserts each world's drawn set against its own path, which is
 * what keeps the drawn set and the walkable set from drifting apart.
 */
export const WORLD2_NODE_IDS: readonly string[] = [...WORLD2_PATH]

/** The nodes World 3's map draws: its linear path alone, with no branch level. */
export const WORLD3_NODE_IDS: readonly string[] = [...WORLD3_PATH]

/** The nodes World 4's map draws: its linear path alone, ending at the Stormwright's rig. `4-S` is unlisted. */
export const WORLD4_NODE_IDS: readonly string[] = [...WORLD4_PATH]

/** The nodes World 5's map draws: its linear path alone. A level that is not built yet is drawn as such. */
export const WORLD5_NODE_IDS: readonly string[] = [...WORLD5_PATH]

/**
 * One world's map area: the path its nodes follow, the nodes drawn, where each one sits and how the
 * trail joins them.
 *
 * The worlds are separate areas rather than one long path because the map draws one world at a time
 * and the world-select screen chooses which. Keeping the spot list and the edge list per area is what
 * lets a branch be a branch in world 1 and be absent in world 2 without either world's layout leaking
 * into the other.
 */
export interface MapArea {
  /** The area's id — the number its world-select node carries. */
  readonly world: string
  /** The heading drawn over the area. */
  readonly heading: string
  /** The linear completion path, in play order. `nextLevelId` walks exactly this. */
  readonly path: readonly string[]
  /** The nodes drawn, in drawing order: the path, then any branch appended after it. */
  readonly nodeIds: readonly string[]
  /** One spot per drawn node, as fractions of the layout box. */
  readonly spots: readonly MapSpot[]
  /** The trail's edges. Explicit, so a branch is drawn as a branch and never as the next step. */
  readonly edges: readonly (readonly [string, string])[]
}

/** World 1's area: its path, the secret branch appended, and the trail that joins them. */
export const WORLD1_AREA: MapArea = {
  world: '1',
  heading: 'WORLD 1',
  path: WORLD1_PATH,
  nodeIds: MAP_NODE_IDS,
  spots: WORLD1_SPOTS,
  edges: [
    ...WORLD1_PATH.slice(0, -1).map((id, i) => [id, WORLD1_PATH[i + 1]] as const),
    ['1-3', SECRET_LEVEL_ID] as const,
  ],
}

/** World 2's area: the momentum world's levels, in a straight climb with no branch. */
export const WORLD2_AREA: MapArea = {
  world: '2',
  heading: 'WORLD 2',
  path: WORLD2_PATH,
  nodeIds: WORLD2_NODE_IDS,
  spots: WORLD2_SPOTS,
  edges: WORLD2_PATH.slice(0, -1).map((id, i) => [id, WORLD2_PATH[i + 1]] as const),
}

/** World 3's area: Prism Hollow's four levels and the Prism Keeper, in a straight climb with no branch. */
export const WORLD3_AREA: MapArea = {
  world: '3',
  heading: 'WORLD 3',
  path: WORLD3_PATH,
  nodeIds: WORLD3_NODE_IDS,
  spots: WORLD3_SPOTS,
  edges: WORLD3_PATH.slice(0, -1).map((id, i) => [id, WORLD3_PATH[i + 1]] as const),
}

/** World 4's area: Tempest Works' levels and the Stormwright's rig, in a straight climb with no branch. */
export const WORLD4_AREA: MapArea = {
  world: '4',
  heading: 'WORLD 4',
  path: WORLD4_PATH,
  nodeIds: WORLD4_NODE_IDS,
  spots: WORLD4_SPOTS,
  edges: WORLD4_PATH.slice(0, -1).map((id, i) => [id, WORLD4_PATH[i + 1]] as const),
}

/** World 5's area: the Crown of Hours' four levels and the Clockmaker's tile 5-B, in a straight climb with no branch. */
export const WORLD5_AREA: MapArea = {
  world: '5',
  heading: 'WORLD 5',
  path: WORLD5_PATH,
  nodeIds: WORLD5_NODE_IDS,
  spots: WORLD5_SPOTS,
  edges: WORLD5_PATH.slice(0, -1).map((id, i) => [id, WORLD5_PATH[i + 1]] as const),
}

/** The bonus world's map nodes: its path verbatim. B-3 and B-4 are drawn as not built yet. */
export const BONUS_NODE_IDS: readonly string[] = [...BONUS_PATH]

/**
 * The bonus world's spots: a straight stair climbing the middle of the map, B-1 at the bottom to B-4 at
 * the top — the bell stair up into the sleeping town. Every spot's centre sits at fx 0.45, in the
 * corridor between the two columns Worlds 1 to 5 draw their nodes in (fx 0.2 and 0.63), so the bonus
 * area's spots lie outside the areas of Worlds 1 to 5 and never reuse a world's spot.
 */
const BONUS_SPOTS: readonly MapSpot[] = [
  { fx: 0.45, fy: 0.9 },
  { fx: 0.45, fy: 0.7 },
  { fx: 0.45, fy: 0.5 },
  { fx: 0.45, fy: 0.3 },
]

/**
 * The bonus world's area: The Thirteenth Hour's four levels, B-1 to B-4, in a stair of their own. It is
 * drawn only when the save has unlocked the bonus world (100 % of Worlds 1 to 5), never in place of a
 * world's own area.
 */
export const BONUS_AREA: MapArea = {
  world: 'bonus',
  heading: BONUS_WORLD_SET,
  path: BONUS_PATH,
  nodeIds: BONUS_NODE_IDS,
  spots: BONUS_SPOTS,
  edges: BONUS_PATH.slice(0, -1).map((id, i) => [id, BONUS_PATH[i + 1]] as const),
}

/** Every map area, in world-select order: Worlds 1 to 5, then the bonus world's own area. */
export const MAP_AREAS: readonly MapArea[] = [WORLD1_AREA, WORLD2_AREA, WORLD3_AREA, WORLD4_AREA, WORLD5_AREA, BONUS_AREA]

/** The area whose drawn nodes hold `id`, or undefined for an id no area draws. */
export function areaForLevel(id: string, areas: readonly MapArea[] = MAP_AREAS): MapArea | undefined {
  return areas.find((area) => area.nodeIds.includes(id))
}

/**
 * How a node reads:
 *  - `locked`  — the save does not hold it, so it cannot be started.
 *  - `unbuilt` — the save holds it but no level module exists yet: a placeholder.
 *  - `open`    — held and built, so confirming it starts the level.
 *
 * Locked is checked first: an unheld level reads "locked" even when it is also unbuilt, so a player
 * sees the progression gate rather than a build status they cannot act on.
 */
export type MapNodeState = 'open' | 'locked' | 'unbuilt'

export interface MapNode {
  readonly id: string
  readonly state: MapNodeState
}

/**
 * The map's nodes in drawing order, resolved against the save's unlock state and the catalogue.
 *
 * `area` is the world being drawn — world 1 by default, so every existing caller and test reads the
 * same map it always did. The world-select screen passes the area the player picked.
 */
export function mapNodes(
  isUnlocked: (id: string) => boolean,
  built: (id: string) => boolean = (id) => findLevel(id) !== undefined,
  area: MapArea = WORLD1_AREA,
): readonly MapNode[] {
  return area.nodeIds.map((id) => {
    if (!isUnlocked(id)) return { id, state: 'locked' as const }
    return built(id) ? { id, state: 'open' as const } : { id, state: 'unbuilt' as const }
  })
}

/**
 * The map's rows as menu items, so the shell's existing selection, navigation and `canActivate` gate
 * serve the map unchanged. Every non-open node is `locked`, which is what makes confirming it start
 * nothing — a placeholder is not startable either.
 */
export function mapItems(nodes: readonly MapNode[]): readonly MenuItem[] {
  return nodes.map((node) => ({
    id: 'level' as const,
    label: node.id,
    level: node.id,
    ...(node.state === 'open' ? {} : { locked: true }),
  }))
}

/** The state label the map draws under a node; empty for an open one, whose name is drawn instead. */
export function mapLabel(node: MapNode): string {
  if (node.state === 'unbuilt') return 'NOT BUILT YET'
  if (node.state === 'locked') return 'LOCKED'
  return ''
}

/** The built levels of an area's path, in path order — what the renderer can draw a still for. */
export function builtPathLevels(area: MapArea = WORLD1_AREA): readonly string[] {
  return area.path.filter((id) => findLevel(id) !== undefined)
}

/** Re-exported so a caller can size the map without importing the catalogue too. */
export const MAP_LEVEL_COUNT = LEVEL_CATALOGUE.length

/**
 * The node after `id` on its own world's path, or null at the end or off every path.
 *
 * The area is resolved from `id` rather than fixed to world 1, so clearing 2-1 unlocks 2-2 exactly as
 * clearing 1-1 unlocks 1-2 — one rule for every world, and no world's path can advance another's. An
 * id no area draws (the secret branch) has no successor, which is what keeps the switch the only
 * producer of `1-S`'s unlock.
 */
export function nextLevelId(id: string): string | null {
  const path = areaForLevel(id)?.path ?? WORLD1_PATH
  const i = path.indexOf(id)
  return i >= 0 && i + 1 < path.length ? path[i + 1] : null
}

/**
 * The **built** level after `id` on the path, or undefined when there is none: the path's end, a node
 * with no level module yet, an id off the path, or the secret branch.
 *
 * Read from the catalogue rather than from `nextLevelId` alone so a level that exists only on paper is
 * never offered — the moment its module lands, the level before it starts offering it with no second
 * edit here. This stays inside the world: a world's boss has no successor on its path (`continueLevel`
 * is the one the results screen reads, and it follows `openedBy` across worlds).
 */
export function nextLevel(id: string): string | undefined {
  const next = nextLevelId(id)
  return next !== null && findLevel(next) !== undefined ? next : undefined
}

/**
 * The level `CONTINUE` starts after clearing `id`, or undefined when there is none: what the win opens
 * (`openedBy`), built and gated on the save's own unlock list — the same rule the tile view applies, so
 * a level the save does not hold is never offered. A normal clear opens `nextLevelId`, a world's boss
 * the first level of the next world, so CONTINUE leads on after a boss exactly as after any other level.
 */
export function continueLevel(id: string, unlocked: (levelId: string) => boolean): string | undefined {
  const next = openedBy(id).find((levelId) => findLevel(levelId) !== undefined)
  return next !== undefined && unlocked(next) ? next : undefined
}

/**
 * The levels that open once `id` is cleared or skipped: the next one on its own path, and after a world's
 * boss the first level of the next world: the Baron opens World 2, the Ferrier World 3, the Prism Keeper
 * World 4, the Stormwright World 5. Empty when nothing follows (the Clockmaker's 5-B ends the game).
 *
 * A world's boss has no next level on its own path (`nextLevelId` ends with the world), which is why the
 * results screen's CONTINUE reads this rather than `nextLevel`.
 */
export function openedBy(id: string): readonly string[] {
  if (id === LEVEL_BARON_ID) return [WORLD2_PATH[0]]
  if (id === LEVEL_2_B_ID) return [WORLD3_PATH[0]]
  if (id === LEVEL_3_B_ID) return [WORLD4_PATH[0]]
  if (id === LEVEL_4_B_ID) return [WORLD5_PATH[0]]
  const next = nextLevelId(id)
  return next === null ? [] : [next]
}

/**
 * A save from before the Baron opened World 2, brought up to date: with him beaten or skipped, 2-1 is open.
 * For a while he opened 3-1 and 4-1 too; a save that got either then keeps it, because nothing ever closes
 * a level. Returns the same object when there is nothing to add, so a caller can skip the write.
 */
export function openEarnedWorlds(save: Save): Save {
  const past = isBaronDefeated(save) || hasClearTime(save, LEVEL_BARON_ID) || isSkipped(save, LEVEL_BARON_ID)
  if (!past) return save
  return openedBy(LEVEL_BARON_ID).reduce(unlockLevel, save)
}

/**
 * The save after clearing `levelId` in `seconds`: the level's best time recorded, and what it opens
 * (`openedBy`) unlocked. This is the completion path — the game calls it when the flag is reached, so
 * what it writes is what a reload reads back.
 */
export function completeLevel(save: Save, levelId: string, seconds: number): Save {
  // The Clockmaker's win takes about 40 s; a time under 20 s is a debug start beside his flag, not
  // a win, and is refused here rather than written and dropped again on the next read.
  if (levelId === CLOCKMAKER_LEVEL_ID && seconds < CLOCKMAKER_WIN_MIN_SECONDS) return save
  let next = recordLevelBest(save, levelId, seconds)
  // A cleared level on a world's path is open itself: a link can start any level, so the save can
  // hold the clear of one it never unlocked, and the map must show it selectable without a reload.
  if (areaForLevel(levelId)?.path.includes(levelId) === true) next = unlockLevel(next, levelId)
  for (const id of openedBy(levelId)) next = unlockLevel(next, id)
  return next
}

/**
 * The save with the secret level unlocked — the **only** producer of `1-S`. The secret switch calls
 * it; `completeLevel` cannot, because `1-S` is not on `WORLD1_PATH`. It returns the same object when
 * the save already holds the level, so a caller can skip the write (`if (next !== save)`) exactly as
 * the completion path does, which is what makes a second touch of the switch a no-op.
 */
export function unlockSecretLevel(save: Save): Save {
  return unlockLevel(save, SECRET_LEVEL_ID)
}

/**
 * True once the secret level is open in this save: the first touch of any secret switch has happened.
 * Read through `isUnlocked`, so a save with no unlock list (an old save, which has every level open)
 * counts as knowing the secret level and does not get the SECRET LEVEL FOUND message on every run.
 */
export function secretLevelOpen(save: Save): boolean {
  return isUnlocked(save, SECRET_LEVEL_ID)
}

/** Relic-Coin slots a level holds, the denominator of `◆◆◇`. */
export const RELIC_SLOTS = 3

/** A found Relic Coin's slot — drawn in the coin's gold. */
export const RELIC_FOUND_GLYPH = '◆'
/** A still-missing Relic Coin's slot — drawn as a dim outline. */
export const RELIC_MISSING_GLYPH = '◇'

/**
 * A level's Relic Coins as slots, collected ones filled: 2 of 3 → `◆◆◇`, 1 → `◆◇◇`. `slots`
 * defaults to the map's three and is the level's placed count on a tile; zero slots draws nothing.
 */
export function relicGlyphs(collected: number, slots: number = RELIC_SLOTS): string {
  const count = Math.max(0, Math.floor(slots))
  const filled = Math.max(0, Math.min(count, Math.floor(collected)))
  return RELIC_FOUND_GLYPH.repeat(filled) + RELIC_MISSING_GLYPH.repeat(count - filled)
}

/** The secret-exit door: open once the exit is found, shut while it is still hidden. */
export const SECRET_EXIT_OPEN_GLYPH = '◫'
export const SECRET_EXIT_SHUT_GLYPH = '▯'
/** The found secret level's own tile mark — the star 1-S has always worn. */
export const SECRET_FOUND_GLYPH = '✦'

/**
 * True when a level's rows place a secret switch — the only producer of a secret exit. Takes the
 * level's rows rather than an id so a caller with a catalogue entry (or a synthetic one) can ask
 * without the module needing to be resolvable here.
 *
 * Memoised on the rows array's identity: the map asks this per level on every frame it draws, and
 * parsing a whole tilemap per level per frame is pure waste for an answer that cannot change — a
 * catalogue entry's rows are a stable array. A `WeakMap` keeps the cache from outliving the entry it
 * describes, and a caller that builds fresh rows (a test, a synthetic level) simply misses.
 */
const secretExitCache = new WeakMap<readonly string[], boolean>()

export function levelHasSecretExit(level: { readonly rows: readonly string[] }): boolean {
  const cached = secretExitCache.get(level.rows)
  if (cached !== undefined) return cached
  const has = findTiles(parseLevel(level.rows), SECRET_SWITCH).length > 0
  secretExitCache.set(level.rows, has)
  return has
}

const relicCoinCache = new WeakMap<readonly string[], number>()

/**
 * The Relic Coins a level's own map places — the only producer of a collectable coin. Takes the
 * level's rows for the same reason `levelHasSecretExit` does, and memoises on the rows array's
 * identity for the same reason: the map asks per frame, and a catalogue entry's rows never change.
 */
export function relicCoinsInLevel(level: { readonly rows: readonly string[] }): number {
  const cached = relicCoinCache.get(level.rows)
  if (cached !== undefined) return cached
  const count = findTiles(parseLevel(level.rows), RELIC_COIN).length
  relicCoinCache.set(level.rows, count)
  return count
}

/** A map best time as `42.3 s`, or `1:02.3 s` past a minute — the mockup's shape, not the HUD's. */
export function formatMapTime(seconds: number): string {
  const tenths = Math.floor(seconds * 10)
  const whole = Math.floor(tenths / 10)
  const rest = tenths % 10
  if (whole < 60) return `${whole}.${rest} s`
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}.${rest} s`
}

/**
 * The line drawn under a node: its Relic Coins and best time when it is playable, and otherwise why
 * it is not. A level with no recorded time yet still shows its coins, with `--` where the time goes.
 *
 * `secretExit` is `null` (or omitted) for a level that holds no secret exit, so every other node's
 * line stays byte-identical to what it drew before this dimension existed. A level that *does* hold
 * one carries the door after the time: `◫` open once found, `▯` shut while still hidden.
 */
export function mapNodeMeta(
  node: MapNode,
  relics: number,
  bestSeconds: number | null,
  defeated = false,
  secretExit: boolean | null = null,
  placed: number = RELIC_SLOTS,
): string {
  if (node.state === 'unbuilt') return 'NOT BUILT YET'
  if (node.state === 'locked') return 'LOCKED'
  // The Baron's node reads its own defeat, so the flag the ending sets is visible on the map.
  if (defeated) return 'BARON DEFEATED'
  const time = bestSeconds === null ? '--' : formatMapTime(bestSeconds)
  // The coin slots stand only under a level that places coins, as the tiles show them only there: a
  // level without coins (the bonus levels, World 1's, the bosses) shows its time alone, so a player
  // who collected everything never sees empty slots that look like something missing.
  const slots = Math.max(0, Math.min(RELIC_SLOTS, Math.floor(placed)))
  const base = slots === 0 ? time : `${relicGlyphs(relics, slots)} · ${time}`
  if (secretExit === null) return base
  return `${base} ${secretExit ? SECRET_EXIT_OPEN_GLYPH : SECRET_EXIT_SHUT_GLYPH}`
}

/** What the map reads off a save, keyed by level id: the coins, and the times `bestTimesFor` returns. */
export interface MapCounts {
  readonly relics?: LevelCounts
  readonly bestTimes?: LevelCounts
  /** True once the Baron is beaten — the map's Baron node reads its own defeat from it. */
  readonly baronDefeated?: boolean
}

/** The box the map is laid out in, in logical canvas pixels. */
export interface MapBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** One node as the renderer draws it: its box, its name, and the line under it. */
export interface MapNodeBox {
  readonly id: string
  readonly state: MapNodeState
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly label: string
  readonly meta: string
}

/** A dashed trail segment between two adjacent nodes, drawn centre to centre. */
export interface MapConnector {
  readonly from: string
  readonly to: string
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
}

export interface MapLayout {
  readonly nodes: readonly MapNodeBox[]
  readonly connectors: readonly MapConnector[]
}

/** A node's drawn size: the disc, then its meta line under it. Wide enough for `◆◆◇ · 42.3 s`. */
export const MAP_NODE_W = 72
export const MAP_NODE_H = 24
/** The disc's height — the trail joins disc centres, not box centres. */
export const MAP_DISC_H = 14

/**
 * Lay the nodes out along their area's winding trail and join each of its edges with a connector.
 *
 * The spots and edges come from the area, not from module constants, so world 1 keeps its branch
 * drawn as a branch (1-1→1-2→1-3→1-4, with the secret level hanging off 1-3, never off 1-4) while
 * world 2 draws its own straight climb. `area` defaults to world 1, so every existing caller draws
 * the map it always did. Every node needs its own spot — a missing spot throws rather than drawing
 * two nodes on top of each other.
 *
 * `secretExit` answers "does this node's level hold a secret exit, and has it been found?" — `null`
 * for a level with none, so only the levels that carry one grow a marker.
 */
export function layoutMap(
  nodes: readonly MapNode[],
  counts: MapCounts,
  box: MapBox,
  area: MapArea = WORLD1_AREA,
  secretExit: (id: string) => boolean | null = () => null,
): MapLayout {
  const boxes: MapNodeBox[] = nodes.map((node, i) => {
    const spot = area.spots[i]
    if (spot === undefined) throw new Error(`no layout spot for map node ${i} (${node.id})`)
    const cx = box.x + spot.fx * box.w
    const cy = box.y + spot.fy * box.h
    // The coins the node's own level places: a node with no level module yet (or none at all) places none.
    const level = findLevel(node.id)
    const placed = level === undefined ? 0 : relicCoinsInLevel(level)
    return {
      id: node.id,
      state: node.state,
      x: Math.round(cx - MAP_NODE_W / 2),
      y: Math.round(cy - MAP_NODE_H / 2),
      w: MAP_NODE_W,
      h: MAP_NODE_H,
      label: node.id,
      meta: mapNodeMeta(
        node,
        counts.relics?.[node.id] ?? 0,
        counts.bestTimes?.[node.id] ?? null,
        counts.baronDefeated === true && node.id === LEVEL_BARON_ID,
        secretExit(node.id),
        placed,
      ),
    }
  })
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const connectors: MapConnector[] = []
  for (const [from, to] of area.edges) {
    const a = byId.get(from)
    const b = byId.get(to)
    // A caller may lay out a subset of the map; an edge with an absent end is simply not drawn.
    if (a === undefined || b === undefined) continue
    connectors.push({
      from,
      to,
      x1: a.x + a.w / 2,
      y1: a.y + MAP_DISC_H / 2,
      x2: b.x + b.w / 2,
      y2: b.y + MAP_DISC_H / 2,
    })
  }
  return { nodes: boxes, connectors }
}
