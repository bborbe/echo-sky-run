import { sizeOf, type EnemyKind } from '../game/enemies.ts'
import { PISTON_CYCLE_F, PISTON_H, WINDMILL_H } from '../game/props.ts'
import { TIMED_DOOR_PERIOD_F } from '../game/timed-door.ts'
import { TILE } from './constants.ts'

/** Level tiles are one character each, so a level is a list of equal-length strings. */
export const EMPTY = '.'
export const SOLID = '#'
export const ONEWAY = '='
export const GOAL = 'F'
export const SPAWN = 'S'
/** A Gear-Goomba spawns in this cell, standing on the cell's floor. */
export const GEAR_GOOMBA = 'g'
/** A Steam-Turtle spawns in this cell, standing on the cell's floor. */
export const STEAM_TURTLE = 't'
/** A Spike-Beetle spawns in this cell, standing on the cell's floor. */
export const SPIKE_BEETLE = 'b'
/** A Gust-Wing hovers from this cell's floor anchor, flying its own sine path. */
export const GUST_WING = 'w'
/** A Chaser-Bot spawns in this cell, standing on the cell's floor. */
export const CHASER_BOT = 'r'
/** A Crate-Crab spawns in this cell, standing on the cell's floor. */
export const CRATE_CRAB = 'x'
/** A Hook-Gull hovers from this cell's floor anchor, flying its own lock-and-dive path. */
export const HOOK_GULL = 'k'
/**
 * A Hook-Gull hovering in front of a rope net: the cell is a net cell (`isRigging`) and the gull's place. With
 * plain `k` the net would have a hole where the gull was written.
 */
export const HOOK_GULL_ON_NET = 'Y'
/** A Glow-Bat spawns in this cell, feet-anchored like every enemy: the cell's bottom edge is the line it hangs from. */
export const GLOW_BAT = 'G'
/** A Mirror-Slime rests on this cell's floor until a warp moves it. */
export const MIRROR_SLIME = 'M'
/** A Royal Beetle patrols this cell's floor: an ordinary walker while a lamp burns, spiked when none does. */
export const ROYAL_BEETLE = 'y'
/** A Royal Chaser stands on this cell's floor and hunts Pip, or the ghost while it is out (level 5-2). */
export const ROYAL_CHASER = 'u'
/** A Dream-Eater patrols this cell's floor and eats a low Echo it senses (The Thirteenth Hour). */
export const DREAM_EATER = 'v'
/** A ? block: solid until hit from below, then it releases its contents. */
export const QUESTION = '?'
/** World 5's pendulum pivot in the air: not solid, and the pendulum hangs from the cell's centre. */
export const PENDULUM_PIVOT = 'o'
/** World 5's pendulum pivot inside a wall: the cell stays solid, and the pendulum hangs from its centre. */
export const PENDULUM_PIVOT_IN_WALL = 'O'
/**
 * A one-way plank inside an updraft (5-3 § 6 point 4): the same one-way top as `=`, in a cell a level's
 * `updrafts` rule gives the wind to, so the wind has no hole where the plank is.
 */
export const PLANK = 'a'
/** The midpoint checkpoint flag. */
export const CHECKPOINT = 'C'
/**
 * A checkpoint that claims when Pip passes its column on its own floor or anywhere above it, not from a
 * route underneath, and under a roof not from the storey above it. It looks the same as `C`. For a level
 * whose way crosses a flag's column on another storey (1-1 goes out under its roofs and comes home over
 * them, 1-2 winds through four storeys); every other level keeps `C`, which claims at any height.
 */
export const CHECKPOINT_AT_HEIGHT = 'f'
/** A tutorial sign. Walking past it shows its hint, once. */
export const SIGN = 'i'
/**
 * A hint stone: a stone with a `?` floating one tile above it. Jumping into the `?` shows the level's
 * one-line hint while Pip stays near it — a feature introduced by playing with it rather than by
 * walking past a sign. `H` is unused by every other tile, so a level can place one without colliding.
 */
export const HINT_STONE = 'H'
/** Nimbus, the companion mount, waits in this cell. */
export const NIMBUS = 'n'
/** An Echo switch (the blue gear) sits in this cell. */
export const ECHO_SWITCH = 's'
/**
 * A secret switch sits in this cell. It is a one-shot trigger, not the Echo switch: touching it does
 * not hold a door, it unlocks the secret level on the map. `X` is unused by every other tile, so a
 * level author can place it without colliding with an entity character.
 */
export const SECRET_SWITCH = 'X'
/**
 * An Echo door's bottom tile. The door is three tiles tall (the art is 16×48), so it extends two
 * tiles above the cell it is written in — the same feet-anchored convention `findEnemySpawns` uses.
 */
export const DOOR = 'D'
/**
 * An Echo door that also latches open once the player is past it: the same 3-tile door as `D`, but
 * after the switch that holds it releases, it stays open while the player stands on its far side and
 * closes only once the player is fully clear of it again. This makes a reward pocket behind a door
 * escapable without a reset — see `Door.latches` in `src/game/switches.ts`.
 */
export const LATCHED_DOOR = 'd'
/** The door spans three tiles; `DOOR_H` in `src/game/switches.ts` is the same 48 px. */
export const DOOR_TILES_H = 3
/**
 * A piston stands in this cell, feet-anchored like the enemies: the cell's bottom is the floor it is
 * bolted to, so a 32 px piston straddles the cell above the one it is written in.
 */
export const PISTON = 'p'
/**
 * Piston phase tiles (D3, decided 2026-12-06). A level writes one character per piston; the plain
 * `p` starts at phase 0 and each further tile starts a quarter cycle (30 f) later, so a row can be
 * staggered without a second level format. `P` and `q`/`Q` are otherwise unused characters.
 */
export const PISTON_PHASE_1 = 'P'
export const PISTON_PHASE_2 = 'q'
export const PISTON_PHASE_3 = 'Q'
/** Every piston tile and the phase it starts, in the order `findPistonSpawns` reads them. */
export const PISTON_PHASE_TILES: readonly (readonly [string, number])[] = [
  [PISTON, 0],
  [PISTON_PHASE_1, PISTON_CYCLE_F / 4],
  [PISTON_PHASE_2, PISTON_CYCLE_F / 2],
  [PISTON_PHASE_3, (PISTON_CYCLE_F * 3) / 4],
]
/** A windmill's hub is this cell: the wheel turns about its centre and its treads travel four tiles out. */
export const WINDMILL = 'm'
/**
 * A rope-net rigging tile: not solid, not a one-way top. Holding up while the player's box touches it
 * grabs on; adjacent `R` cells form one net that can be climbed up, down and sideways. `R` is unused
 * by every other tile.
 */
export const RIGGING = 'R'

/**
 * World 4's force tiles. A zone is a run of one character in a row: wind pushes along `dir`, water
 * floats up, flowing water (`}` right, `{` left) floats up and carries along its current, a conveyor
 * is a solid belt that carries what stands on it, a saw blade cuts for a quarter of its cycle, an updraft
 * lifts every Echo and an airborne Pip, a fan blows along its cycle (`E` starts to the right, `e` to
 * the left), and a Spark-Eel (`Z`) shocks the stream around it on its own clock. None but a conveyor
 * is solid. `src/game/forces.ts` reads them.
 */
export const WIND_RIGHT = 'A'
export const WIND_LEFT = 'B'
export const WATER = '~'
/** Flowing water: still water with a current that flows right. */
export const FLOW_RIGHT = '}'
/** Flowing water: still water with a current that flows left. */
export const FLOW_LEFT = '{'
/** A Spark-Eel: a hazard in a stream. Its own cell is flowing water in the direction of its neighbour. */
export const SPARK_EEL = 'Z'
export const CONVEYOR_RIGHT = '>'
export const CONVEYOR_LEFT = '<'
export const SAW_BLADE = 'z'
export const UPDRAFT = '^'
/** A fan that starts blowing to the right. */
export const FAN_RIGHT = 'E'
/** A fan that starts blowing to the left — the same clock, mirrored. */
export const FAN_LEFT = 'e'
/**
 * A timed door's bottom tile, feet-anchored like an Echo door: it is three tiles tall, so it reaches
 * two tiles above the cell it is written in. `src/game/timed-door.ts` owns its cycle.
 */
export const TIMED_DOOR = 'T'
/**
 * A Relic Coin: one of the three collectible coins a level places (game description § 5). One tile
 * square, collected once on contact and kept across a death. `c` is unused by every other tile.
 */
export const RELIC_COIN = 'c'
/**
 * Timed door phase tiles, the same convention as the pistons: the plain `T` starts at phase 0 and
 * each further tile starts a quarter of the door's cycle (`60` f) later, so a row can be staggered
 * without a second level format. `U`, `V` and `W` are otherwise unused characters.
 */
export const TIMED_DOOR_PHASE_1 = 'U'
export const TIMED_DOOR_PHASE_2 = 'V'
export const TIMED_DOOR_PHASE_3 = 'W'
/** Every timed door tile and the phase it starts, in the order `findTimedDoorSpawns` reads them. */
export const TIMED_DOOR_PHASE_TILES: readonly (readonly [string, number])[] = [
  [TIMED_DOOR, 0],
  [TIMED_DOOR_PHASE_1, TIMED_DOOR_PERIOD_F / 4],
  [TIMED_DOOR_PHASE_2, TIMED_DOOR_PERIOD_F / 2],
  [TIMED_DOOR_PHASE_3, (TIMED_DOOR_PERIOD_F * 3) / 4],
]
/**
 * A switch-started timed door's bottom tile, feet-anchored like a timed door: the same 16×48 box,
 * but it stays shut until its nearest Echo switch is touched by Pip, then opens for
 * `SWITCH_TIMED_DOOR_OPEN_F` frames (`src/game/timed-door.ts`). `K` is unused by every other tile.
 */
export const SWITCH_TIMED_DOOR = 'K'
/**
 * A moving wall's track: a run of these cells in one row is a horizontal track the wall sweeps
 * along (`src/game/walls.ts`). `j` is unused by every other tile.
 */
export const MOVING_WALL = 'j'

export interface TileMap {
  readonly cols: number
  readonly rows: number
  readonly tiles: readonly string[]
}

/** Parse level rows into a map, padding short rows with EMPTY so the grid stays rectangular. */
export function parseLevel(rows: readonly string[]): TileMap {
  if (rows.length === 0) return { cols: 0, rows: 0, tiles: [] }
  const cols = rows.reduce((n, r) => Math.max(n, r.length), 0)
  return { cols, rows: rows.length, tiles: rows.map((r) => r.padEnd(cols, EMPTY)) }
}

/**
 * The tile at a grid cell. Outside the map is EMPTY: the world has open edges, not walls. The one exception
 * is over a SOLID top tile: a wall drawn up to the map's top edge goes on above it, so nobody gets over it
 * where the camera cannot follow. Only `#` does that; a ? block or a belt in the top row ends there.
 *
 * What draws a map still wants an edge on such a wall, so it looks at the row number before it asks for the
 * cell above (`tiles.ts`, `harbour.ts`, `meadow.ts` and `prism.ts` in `src/render/art/`).
 */
export function tileAt(map: TileMap, col: number, row: number): string {
  if (row < 0 && col >= 0 && col < map.cols && map.rows > 0) return map.tiles[0][col] === SOLID ? SOLID : EMPTY
  if (col < 0 || col >= map.cols || row < 0 || row >= map.rows) return EMPTY
  return map.tiles[row][col]
}

/**
 * A solid tile blocks from every side. A ? block is solid until it is emptied from below. A conveyor
 * is solid too: a belt is a floor, and `src/game/forces.ts` carries whoever stands on it.
 */
export function isSolid(ch: string): boolean {
  return ch === SOLID || ch === QUESTION || ch === CONVEYOR_RIGHT || ch === CONVEYOR_LEFT || ch === PENDULUM_PIVOT_IN_WALL
}

/** A one-way tile blocks only a fall from above; it is ignored when rising or moving sideways. */
export function isOneWay(ch: string): boolean {
  return ch === ONEWAY || ch === PLANK
}

/** A rigging tile: climbable, never solid. */
export function isRigging(ch: string): boolean {
  return ch === RIGGING || ch === HOOK_GULL_ON_NET
}

/** The top-left corner of the first tile matching a character, or null when the level has none. */
export function findTile(map: TileMap, ch: string): { x: number; y: number } | null {
  for (let row = 0; row < map.rows; row++) {
    const col = map.tiles[row].indexOf(ch)
    if (col >= 0) return { x: col * TILE, y: row * TILE }
  }
  return null
}

/** Every cell matching a character, in row-major order. */
export function findTiles(map: TileMap, ch: string): { x: number; y: number }[] {
  const found: { x: number; y: number }[] = []
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (map.tiles[row][col] === ch) found.push({ x: col * TILE, y: row * TILE })
    }
  }
  return found
}

/** A checkpoint tile of either kind. */
export function isCheckpoint(ch: string): boolean {
  return ch === CHECKPOINT || ch === CHECKPOINT_AT_HEIGHT
}

/** A respawn flag: its cell, and whether claiming it needs Pip at the flag's height. */
export interface CheckpointCell {
  readonly x: number
  readonly y: number
  readonly atHeight: boolean
  /** The underside of the first solid tile over an `atHeight` flag, or -Infinity under the open sky. */
  readonly ceiling: number
}

/** The underside of the first solid tile over a cell, or -Infinity when only sky is above it. */
function ceilingOver(map: TileMap, cell: { readonly x: number; readonly y: number }): number {
  const col = Math.floor(cell.x / TILE)
  for (let row = Math.floor(cell.y / TILE) - 1; row >= 0; row--) {
    if (isSolid(tileAt(map, col, row))) return (row + 1) * TILE
  }
  return Number.NEGATIVE_INFINITY
}

/** Every checkpoint of either kind, left to right: the order the engine claims them in. */
export function findCheckpoints(map: TileMap): CheckpointCell[] {
  return [
    ...findTiles(map, CHECKPOINT).map((cell) => ({ ...cell, atHeight: false, ceiling: Number.NEGATIVE_INFINITY })),
    ...findTiles(map, CHECKPOINT_AT_HEIGHT).map((cell) => ({ ...cell, atHeight: true, ceiling: ceilingOver(map, cell) })),
  ].sort((a, b) => a.x - b.x)
}

/** The feet-anchored spawn cells of one enemy character, its height taken from `sizeOf(kind)`. */
function findEnemyKindSpawns(map: TileMap, ch: string, kind: EnemyKind): { x: number; y: number }[] {
  const h = sizeOf(kind).h
  const spawns: { x: number; y: number }[] = []
  for (const cell of findTiles(map, ch)) spawns.push({ x: cell.x, y: cell.y + TILE - h })
  return spawns
}

/**
 * Where the level's enemies stand. An enemy is anchored by its feet: the bottom of its spawn cell is
 * the floor it stands on, so a two-tile-tall turtle straddles the cell above the one it is written in
 * without the author having to offset it. Every `EnemyKind` has a tile character, and each height
 * comes from `sizeOf` rather than a hand-kept ternary, so a new kind needs no edit here.
 */
const enemySpawnsByMap = new WeakMap<TileMap, { kind: EnemyKind; x: number; y: number }[]>()

export function findEnemySpawns(map: TileMap): { kind: EnemyKind; x: number; y: number }[] {
  // The tiles of a map never change after parse, so the spawns are the map's own: a room restart or a
  // death asks again every time (a no-Echo search dies thousands of times), and the scan is the cost.
  const cached = enemySpawnsByMap.get(map)
  if (cached !== undefined) return cached
  const spawns: { kind: EnemyKind; x: number; y: number }[] = []
  for (const [ch, kind] of [
    [GEAR_GOOMBA, 'gear-goomba'],
    [STEAM_TURTLE, 'steam-turtle'],
    [SPIKE_BEETLE, 'spike-beetle'],
    [GUST_WING, 'gust-wing'],
    [CHASER_BOT, 'chaser-bot'],
    [CRATE_CRAB, 'crate-crab'],
    [HOOK_GULL, 'hook-gull'],
    [HOOK_GULL_ON_NET, 'hook-gull'],
    [GLOW_BAT, 'glow-bat'],
    [MIRROR_SLIME, 'mirror-slime'],
    [ROYAL_BEETLE, 'royal-beetle'],
    [ROYAL_CHASER, 'royal-chaser'],
    [DREAM_EATER, 'dream-eater'],
  ] as const) {
    for (const cell of findEnemyKindSpawns(map, ch, kind)) spawns.push({ kind, ...cell })
  }
  enemySpawnsByMap.set(map, spawns)
  return spawns
}

/** Where the level's Spike-Beetles stand, feet-anchored to their cell's floor. */
export function findSpikeBeetleSpawns(map: TileMap): { x: number; y: number }[] {
  return findEnemyKindSpawns(map, SPIKE_BEETLE, 'spike-beetle')
}

/** Where the level's Gust-Wings hover from, feet-anchored to their cell's floor as their path centre. */
export function findGustWingSpawns(map: TileMap): { x: number; y: number }[] {
  return findEnemyKindSpawns(map, GUST_WING, 'gust-wing')
}

/** Where the level's Chaser-Bots stand, feet-anchored to their cell's floor. */
export function findChaserBotSpawns(map: TileMap): { x: number; y: number }[] {
  return findEnemyKindSpawns(map, CHASER_BOT, 'chaser-bot')
}

/** Where the level's Glow-Bats hover from, feet-anchored to their cell's bottom like every enemy. */
export function findGlowBatSpawns(map: TileMap): { x: number; y: number }[] {
  return findEnemyKindSpawns(map, GLOW_BAT, 'glow-bat')
}

/** Where the level's Mirror-Slimes rest, feet-anchored to their cell's floor. */
export function findMirrorSlimeSpawns(map: TileMap): { x: number; y: number }[] {
  return findEnemyKindSpawns(map, MIRROR_SLIME, 'mirror-slime')
}

/** Where the level's Royal Beetles patrol, feet-anchored to their cell's floor. */
export function findRoyalBeetleSpawns(map: TileMap): { x: number; y: number }[] {
  return findEnemyKindSpawns(map, ROYAL_BEETLE, 'royal-beetle')
}

/** Where the level's Royal Chasers stand, feet-anchored to their cell's floor. */
export function findRoyalChaserSpawns(map: TileMap): { x: number; y: number }[] {
  return findEnemyKindSpawns(map, ROYAL_CHASER, 'royal-chaser')
}

/** The feet-anchored spawn cells of one prop character, its height taken from the prop module. */
function findPropKindSpawns(map: TileMap, ch: string, h: number): { x: number; y: number }[] {
  const spawns: { x: number; y: number }[] = []
  for (const cell of findTiles(map, ch)) spawns.push({ x: cell.x, y: cell.y + TILE - h })
  return spawns
}

/**
 * Where the level's pistons stand, feet-anchored to their cell's floor, each with the phase its own
 * tile starts. One piston per character, so a staggered row is written `p` / `q` side by side.
 */
export function findPistonSpawns(map: TileMap): { x: number; y: number; phase: number }[] {
  const spawns: { x: number; y: number; phase: number }[] = []
  for (const [ch, phase] of PISTON_PHASE_TILES) {
    for (const cell of findPropKindSpawns(map, ch, PISTON_H)) spawns.push({ ...cell, phase })
  }
  return spawns
}

/** Where the level's windmills stand, feet-anchored to their cell's floor. */
export function findWindmillSpawns(map: TileMap): { x: number; y: number }[] {
  return findPropKindSpawns(map, WINDMILL, WINDMILL_H)
}

/** Where the level's Nimbus waits. It is one tile square, so the cell's top-left is its top-left —
 * which is also its feet anchored to the cell's floor.
 */
export function findNimbusSpawns(map: TileMap): { x: number; y: number }[] {
  return findTiles(map, NIMBUS)
}

/** Where the level's hint stones stand. One tile square, so the cell's top-left is the stone. */
export function findHintStoneSpawns(map: TileMap): { x: number; y: number }[] {
  return findTiles(map, HINT_STONE)
}

/** Where the level's Echo switches sit. One tile square, so the cell's top-left is the switch. */
export function findSwitchSpawns(map: TileMap): { x: number; y: number }[] {
  return findTiles(map, ECHO_SWITCH)
}

/**
 * Where the level's pendulums hang from: every `o` (in the air) and `O` (in a wall) cell, left to
 * right. The pivot is the centre of the cell.
 */
export function findPendulumSpawns(map: TileMap): { col: number; row: number; x: number; y: number }[] {
  const found: { col: number; row: number; x: number; y: number }[] = []
  for (const ch of [PENDULUM_PIVOT, PENDULUM_PIVOT_IN_WALL]) {
    for (const cell of findTiles(map, ch)) {
      found.push({ col: cell.x / TILE, row: cell.y / TILE, x: cell.x + TILE / 2, y: cell.y + TILE / 2 })
    }
  }
  return found.sort((a, b) => a.x - b.x || a.y - b.y)
}

/**
 * Where the level's secret switches sit. One tile square, so the cell's top-left is the switch, the
 * same convention `findSwitchSpawns` uses. A level places at most one; the sim latches the first
 * touch and the shell turns it into the secret level's unlock.
 */
export function findSecretSwitchSpawns(map: TileMap): { x: number; y: number }[] {
  return findTiles(map, SECRET_SWITCH)
}

/**
 * Where the level's Echo doors stand. Anchored by their feet like `findEnemySpawns`: the cell the
 * author wrote is the door's bottom tile, so a 3-tile door reaches two tiles above it.
 */
export function findDoorSpawns(map: TileMap): { x: number; y: number }[] {
  const spawns: { x: number; y: number }[] = []
  for (const cell of findTiles(map, DOOR)) {
    spawns.push({ x: cell.x, y: cell.y + TILE - DOOR_TILES_H * TILE })
  }
  return spawns
}

/**
 * Where the level's latching Echo doors stand. Same feet-anchored 3-tile box as `findDoorSpawns`;
 * the only difference is the `latches` flag `createSim` reads to enable the occupancy latch.
 */
export function findLatchedDoorSpawns(map: TileMap): { x: number; y: number }[] {
  const spawns: { x: number; y: number }[] = []
  for (const cell of findTiles(map, LATCHED_DOOR)) {
    spawns.push({ x: cell.x, y: cell.y + TILE - DOOR_TILES_H * TILE })
  }
  return spawns
}

/**
 * Where the level's timed doors stand. Same feet-anchored 3-tile box as `findDoorSpawns`; the
 * difference is the cycle `src/game/timed-door.ts` reads, not the geometry.
 */
export function findTimedDoorSpawns(map: TileMap): { x: number; y: number; phase: number }[] {
  const spawns: { x: number; y: number; phase: number }[] = []
  for (const [ch, phase] of TIMED_DOOR_PHASE_TILES) {
    for (const cell of findTiles(map, ch)) {
      spawns.push({ x: cell.x, y: cell.y + TILE - DOOR_TILES_H * TILE, phase })
    }
  }
  return spawns
}

/** Where the level's switch-started timed doors stand — the same feet-anchored 3-tile box as `T`. */
export function findSwitchTimedDoorSpawns(map: TileMap): { x: number; y: number }[] {
  return findTiles(map, SWITCH_TIMED_DOOR).map((cell) => ({
    x: cell.x,
    y: cell.y + TILE - DOOR_TILES_H * TILE,
  }))
}

/** Where the level's Relic Coins sit. One tile square, so the cell's top-left is the coin. */
export function findRelicCoinSpawns(map: TileMap): { x: number; y: number }[] {
  return findTiles(map, RELIC_COIN)
}

