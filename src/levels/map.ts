/**
 * The overworld map: each world's path of level nodes, including the ones not built yet.
 *
 * The catalogue is derived from the level modules, so it can only ever list levels that exist. The
 * map is the opposite: it shows the whole world, and a node whose module does not exist yet is a
 * placeholder — drawn "not built yet", never startable. The map is the level-select, so this module
 * owns the node order and the lock/unbuilt decision; the renderer only draws what it decides.
 *
 * A world is a `MapArea`: world 1 with its secret branch, world 2 with its four linear levels. The
 * areas are what the world-select screen lists and what a map draw picks between, so adding a world
 * is adding an area rather than growing a single path.
 */
import { LEVEL_CATALOGUE, findLevel } from './catalogue.ts'
import { LEVEL_BARON_ID } from './levelBaron.level.ts'
import { recordLevelBest, unlockLevel, type LevelCounts, type Save } from '../save/save.ts'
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
 * World 2's four spots: the same climb, with the branch corner left empty because world 2 has no
 * branch level — its secret exit is a door inside a level, not a node on the map.
 */
const WORLD2_SPOTS: readonly MapSpot[] = [
  { fx: 0.2, fy: 0.8 },
  { fx: 0.63, fy: 0.62 },
  { fx: 0.63, fy: 0.38 },
  { fx: 0.2, fy: 0.19 },
]

/** World 1's path, in play order. The map shows these nodes whether or not each one is built. */
export const WORLD1_PATH: readonly string[] = ['1-1', '1-2', '1-3', '1-4', LEVEL_BARON_ID]

/**
 * The secret level's id. It is a branch off 1-3, reached only through that level's secret switch, so
 * it is deliberately **not** on `WORLD1_PATH`: the linear completion path (`nextLevelId`) can never
 * walk onto it, which is what keeps the switch the only producer of its unlock.
 */
export const SECRET_LEVEL_ID = '1-S'

/** World 2's path, in play order — the momentum world's four levels. */
export const WORLD2_PATH: readonly string[] = ['2-1', '2-2', '2-3', '2-4']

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

/** World 2's area: the momentum world's four levels, in a straight climb with no branch. */
export const WORLD2_AREA: MapArea = {
  world: '2',
  heading: 'WORLD 2',
  path: WORLD2_PATH,
  nodeIds: WORLD2_NODE_IDS,
  spots: WORLD2_SPOTS,
  edges: WORLD2_PATH.slice(0, -1).map((id, i) => [id, WORLD2_PATH[i + 1]] as const),
}

/** Every map area, in world-select order. The world-select screen lists exactly this. */
export const MAP_AREAS: readonly MapArea[] = [WORLD1_AREA, WORLD2_AREA]

/** The area whose drawn nodes hold `id`, or undefined for an id no area draws. */
export function areaForLevel(id: string, areas: readonly MapArea[] = MAP_AREAS): MapArea | undefined {
  return areas.find((area) => area.nodeIds.includes(id))
}

/** The area a world-select row opens, or undefined for a world no area declares. */
export function areaForWorld(world: string, areas: readonly MapArea[] = MAP_AREAS): MapArea | undefined {
  return areas.find((area) => area.world === world)
}

/**
 * True when world 1 is finished: every level on `WORLD1_PATH` either has a recorded best time or was
 * skipped with the assist.
 *
 * Derived from the save alone, so the gate cannot drift from what the player actually did. A level
 * that was neither cleared nor skipped keeps world 2 shut — the point of the gate is that world 2 is
 * a reward for finishing world 1, not for opening the page. The secret branch is not part of it:
 * `1-S` is a side door off 1-3, and requiring it would make world 2 depend on a level most players
 * never find.
 */
export function world1Complete(save: Save): boolean {
  return WORLD1_PATH.every(
    (id) => save.bestTimes?.[id] !== undefined || save.skipped?.includes(id) === true,
  )
}

/**
 * The world-select screen's rows: one per area, in `MAP_AREAS` order. World 1 is always open; every
 * later world opens only once world 1 is finished.
 *
 * The gate lives here rather than in the shell for the same reason `mapNodes` does: it is a rule about
 * the save, so it is a unit test, and the renderer only draws what it decides. The row carries its
 * world id the way a tile row carries its level, so the shell resolves which area to open from the
 * selected row rather than from a parallel list.
 */
export function worldSelectItems(save: Save): readonly MenuItem[] {
  const complete = world1Complete(save)
  return MAP_AREAS.map((area) => ({
    id: 'world' as const,
    label: area.heading,
    world: area.world,
    ...(area.world === '1' || complete ? {} : { locked: true }),
  }))
}

/**
 * How a node reads:
 *  - `unbuilt` — no level module exists yet: a placeholder. Checked first, because a level that was
 *    never built cannot be earned, so calling it "locked" would promise an unlock that can never come.
 *    World 2's nodes read this way until their modules land.
 *  - `locked`  — built, but the save does not hold it, so it cannot be started.
 *  - `open`    — held and built, so confirming it starts the level.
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
    if (!built(id)) return { id, state: 'unbuilt' as const }
    return isUnlocked(id) ? { id, state: 'open' as const } : { id, state: 'locked' as const }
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
 * with no level module yet (1-4 today), an id off the path, or the secret branch.
 *
 * This is the results screen's successor, and it is read from the catalogue rather than from
 * `nextLevelId` alone so a level that exists only on paper is never offered as a continue target —
 * the moment 1-4's module lands, 1-3 starts offering it with no second edit here.
 */
export function nextLevel(id: string): string | undefined {
  const next = nextLevelId(id)
  return next !== null && findLevel(next) !== undefined ? next : undefined
}

/**
 * The level `CONTINUE` starts after clearing `id`, or undefined when there is none: `nextLevel`,
 * gated on the save's own unlock list — the same rule the tile view applies, so a successor the save
 * does not hold is never offered. A normal clear unlocks exactly `nextLevelId` (`completeLevel`), so
 * the gate only bites on a save that cleared a level out of order.
 */
export function continueLevel(id: string, unlocked: (levelId: string) => boolean): string | undefined {
  const next = nextLevel(id)
  return next !== undefined && unlocked(next) ? next : undefined
}

/**
 * The save after clearing `levelId` in `seconds`: the level's best time recorded, and the next node
 * on the path unlocked. This is the completion path — the game calls it when the flag is reached, so
 * what it writes is what a reload reads back.
 */
export function completeLevel(save: Save, levelId: string, seconds: number): Save {
  const withBest = recordLevelBest(save, levelId, seconds)
  const after = nextLevelId(levelId)
  return after === null ? withBest : unlockLevel(withBest, after)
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

/** Relic-Coin slots a level holds, the denominator of `◆◆◇`. */
export const RELIC_SLOTS = 3

/** A level's Relic Coins as three slots, collected ones filled: 2 → `◆◆◇`, 1 → `◆◇◇`. */
export function relicGlyphs(collected: number): string {
  const filled = Math.max(0, Math.min(RELIC_SLOTS, Math.floor(collected)))
  return '◆'.repeat(filled) + '◇'.repeat(RELIC_SLOTS - filled)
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
 */
export function mapNodeMeta(node: MapNode, relics: number, bestSeconds: number | null, defeated = false): string {
  if (node.state === 'unbuilt') return 'NOT BUILT YET'
  if (node.state === 'locked') return 'LOCKED'
  // The Baron's node reads its own defeat, so the flag the ending sets is visible on the map.
  if (defeated) return 'BARON DEFEATED'
  const time = bestSeconds === null ? '--' : formatMapTime(bestSeconds)
  return `${relicGlyphs(relics)} · ${time}`
}

/** What the map reads off a save: the per-level coins and best times, both keyed by level id. */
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
 */
export function layoutMap(
  nodes: readonly MapNode[],
  counts: MapCounts,
  box: MapBox,
  area: MapArea = WORLD1_AREA,
): MapLayout {
  const boxes: MapNodeBox[] = nodes.map((node, i) => {
    const spot = area.spots[i]
    if (spot === undefined) throw new Error(`no layout spot for map node ${i} (${node.id})`)
    const cx = box.x + spot.fx * box.w
    const cy = box.y + spot.fy * box.h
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
