// No-Echo ways on the real simulation, for the bonus levels (B-1 and B-2 first):
//
//  1. `standingPlaces`: every place where Pip (small or big) can stand, over a column range.
//  2. `witnessFor`: from one place, a seeded run with the Echo key never pressed on the populated map,
//     ending at the room's own lamp, the exit or a death. After a death the respawn is played for real
//     and the run goes on from it: he stands at the flag ground and reaches the room's lamp or the exit.
//     A lamp of an earlier room is not an endpoint (it proves only the pickup).
//  3. `searchNoEcho`: an exhaustive breadth-first search over the game's legal inputs with the enemies
//     in the state key, for a place without a witness or for a whole step (the step's flag to the
//     next flag or the goal). It is a search over rounded states (Pip's position to 2 px and speed to
//     1 px/f, the meter in 16-point bands, every tracked enemy to 4 px with its own timers) and starts
//     from standing and already moving at walk speed, meter empty and full: the rounding merges the
//     first frames of a walk with standing still. A step's search tracks the step's room's enemies
//     (`roomEnemyFilter`: the enemies spawned inside the room's columns) — the enemies of other rooms
//     are stepped by the real simulation but not in the key, so the room's own enemies (the ones that
//     can stand in Pip's way) are the ones the state space carries. An empty frontier says no way was
//     found in that rounded space; a state cap or a wall-clock limit stops it unfinished, never as an
//     exhausted one.

import { METER_MAX, PLAYER_W, TILE } from '../physics/constants.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { createPlayer } from '../physics/player.ts'
import { findCheckpoints, findTile, isOneWay, isSolid, parseLevel, SPAWN, tileAt, type TileMap } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { lampBox, type EchoRoomRule } from '../game/echo-rooms.ts'
import { cloneSim } from './reachability.ts'
import type { ProfileRules } from './level.ts'

export interface NoEchoWorld {
  readonly map: TileMap
  readonly rules: ProfileRules
  readonly checkpoints: ReturnType<typeof findCheckpoints>
  readonly rooms: readonly EchoRoomRule[]
  /** The room start columns (map cols): the spawn, then each checkpoint's column. */
  readonly starts: readonly number[]
  /** The closed glass cases (tiles): what is shut inside them is out of Pip's reach, not a place to stand. */
  readonly glassCases: readonly { readonly col: number; readonly row: number; readonly cols: number; readonly rows: number }[]
}

export function noEchoWorld(
  rows: readonly string[],
  rules: ProfileRules,
  glassCases: readonly { readonly col: number; readonly row: number; readonly cols: number; readonly rows: number }[] = [],
): NoEchoWorld {
  const map = parseLevel(rows)
  const checkpoints = findCheckpoints(map)
  const rooms = rules.echoRooms ?? []
  // Room 0 starts where the sim puts Pip: the map's own spawn tile (a level without one has no sim).
  const spawn = findTile(map, SPAWN)
  const spawnCol = spawn === null ? 0 : spawn.x / TILE
  return { map, rules, checkpoints, rooms, starts: [spawnCol, ...checkpoints.map((c) => c.x / TILE)], glassCases }
}

/** The room a column belongs to: the last checkpoint at or left of it. */
export function roomAt(world: NoEchoWorld, col: number): number {
  let room = 0
  for (let i = 0; i < world.checkpoints.length; i++) if (world.checkpoints[i]!.x <= col * TILE) room = i + 1
  return Math.min(room, Math.max(0, world.rooms.length - 1))
}

export interface Place {
  readonly col: number
  readonly row: number
  readonly height: 14 | 26
}

/** True for a tile Pip can stand on top of: a solid, a one-way board or a water surface. */
function standable(top: string): boolean {
  return isSolid(top) || isOneWay(top) || top === '}' || top === '{' || top === '~'
}

/** Every place in the column range where Pip of `height` can stand (the box clear, not inside a shut door). */
export function standingPlaces(world: NoEchoWorld, firstCol: number, lastCol: number): Place[] {
  const { map } = world
  const spots: Place[] = []
  for (let col = Math.max(0, firstCol); col <= Math.min(map.cols - 1, lastCol); col++) {
    for (let row = 1; row < map.rows; row++) {
      const top = tileAt(map, col, row)
      if (!standable(top)) continue
      const above = tileAt(map, col, row - 1)
      if (isSolid(above) || isOneWay(above)) continue
      const x = col * TILE + (TILE - PLAYER_W) / 2
      for (const height of [14, 26] as const) {
        const y = row * TILE - height
        if (y < 0) continue
        const body = { x, y, w: PLAYER_W, h: height }
        if (overlapsSolid(body, map)) continue
        // Inside a closed glass case: out of Pip's reach, not a place he can stand in play.
        if (world.glassCases.some((c) => body.x < (c.col + c.cols) * TILE && body.x + body.w > c.col * TILE && body.y < (c.row + c.rows) * TILE && body.y + body.h > c.row * TILE)) continue
        spots.push({ col, row, height })
      }
    }
  }
  return spots
}

/** A sim placed on a standing place in `room`: the room's Echo supply, the populated map's enemies. */
export function startAtPlace(world: NoEchoWorld, place: Place, room: number): SimState {
  const sim = createSim(world.map, undefined, world.rules)
  const roomRule = world.rooms[room]
  sim.echoRoom = room
  sim.echoesLeft = roomRule?.echoes ?? 0
  sim.restartHold = 0
  sim.echoLampFlashF = 0
  sim.echoRelightF = -1
  const start = room === 0 ? sim.respawn : (world.checkpoints[room - 1] ?? sim.respawn)
  sim.respawn = { x: start.x, y: start.y }
  sim.nextCheckpoint = world.checkpoints[room] ?? world.checkpoints[world.checkpoints.length - 1] ?? null
  sim.nextCheckpointIndex = room < world.checkpoints.length ? room : Math.max(0, world.checkpoints.length - 1)
  sim.checkpoint = room === 0 ? (world.checkpoints[0] ?? null) : (world.checkpoints[room - 1] ?? null)
  const x = place.col * TILE + (TILE - PLAYER_W) / 2
  const y = place.row * TILE - place.height
  const p = createPlayer(x, y, place.height)
  p.grounded = !('}{~'.includes(tileAt(world.map, place.col, place.row)))
  sim.player = p
  sim.power = place.height === 26 ? 'super' : 'small'
  return sim
}

/** The room's exit reached: the next flag claimed (or the goal for the last room). */
function exitReached(world: NoEchoWorld, sim: SimState, room: number): boolean {
  if (room >= world.rooms.length - 1) return sim.goalReached
  return sim.echoRoom > room
}

/**
 * True when Pip's box touches a lamp of the room he is in (the sim's own touch rule). A lamp of an
 * earlier room is not an endpoint: picking its ghost up proves only the pickup, not a way on from there.
 */
export function touchesRoomLamp(world: NoEchoWorld, sim: SimState): boolean {
  const p = sim.player
  const rule = world.rooms[sim.echoRoom]
  if (rule === undefined) return false
  const lamps = rule.lamps ?? (rule.lamp !== undefined ? [rule.lamp] : [])
  for (const lamp of lamps) {
    const box = lampBox(lamp)
    if (p.x + PLAYER_W > box.x && p.x < box.x + box.w && p.y + p.h > box.y && p.y < box.y + box.h) return true
  }
  return false
}

export interface WitnessResult {
  readonly place: Place
  readonly room: number
  /** A run was found: it ends at a lamp, at the exit, or in a death followed by the respawn reaching the exit. */
  readonly witnessed: boolean
  readonly via: 'lamp' | 'exit' | 'death' | null
  readonly frames: number
}

/** A small deterministic PRNG (LCG) so a witness run is reproducible. */
function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/**
 * A seeded witness run from one place: the Echo key never pressed, on the populated map. It ends at a
 * lamp, at the exit or in a death. After a death the respawn is played for real and the run goes on:
 * it must stand at the flag ground and then reach a lamp or the exit.
 */
export function witnessFor(world: NoEchoWorld, place: Place, room: number, tries = 14, frames = 700): WitnessResult {
  for (let t = 0; t < tries; t++) {
    const sim = startAtPlace(world, place, room)
    const rnd = rng(place.col * 7919 + place.row * 104729 + place.height * 31 + t * 101)
    const d0 = sim.deaths
    let dir: 1 | -1 | 0 = t % 2 === 0 ? 1 : -1
    let jh = 0
    let died = false
    let atFlag = false
    for (let f = 0; f < frames; f++) {
      if (rnd() < 0.02) dir = rnd() < 0.8 ? dir : dir === 1 ? -1 : 1
      let pr = false
      if (jh > 0) jh--
      else if (rnd() < 0.06) {
        jh = 40
        pr = true
      }
      stepSim(sim, { left: dir < 0, right: dir > 0, jump: jh > 0, jumpPressed: pr, sprint: true, echoPressed: false })
      if (sim.deaths > d0 && !died) died = true
      if (died) {
        // The respawn is real: the sim put him back at the room's flag. He must stand at the flag
        // ground and then reach a lamp or the exit.
        const p = sim.player
        if (p.grounded && Math.abs(p.x - sim.respawn.x) <= 24) atFlag = true
        if (atFlag && (touchesRoomLamp(world, sim) || exitReached(world, sim, room))) {
          return { place, room, witnessed: true, via: 'death', frames: f + 1 }
        }
        continue
      }
      if (touchesRoomLamp(world, sim)) return { place, room, witnessed: true, via: 'lamp', frames: f + 1 }
      if (exitReached(world, sim, room)) return { place, room, witnessed: true, via: 'exit', frames: f + 1 }
    }
  }
  return { place, room, witnessed: false, via: null, frames: 0 }
}

export interface SearchNoEchoOptions {
  /** The start states (standing and already moving at walk speed, meter empty and full). */
  readonly starts: readonly SimState[]
  /** True when the state reaches the target. */
  readonly target: (sim: SimState) => boolean
  readonly maxStates?: number
  /** Wall-clock limit in ms (monotonic). */
  readonly maxMs?: number
  readonly maxFrames?: number
  /**
   * Which enemies the state key tracks (default all). The step searches track the step's room's
   * enemies (see roomEnemyFilter): enemies of other rooms are stepped by the real simulation but not
   * in the key, so the search stays in the room it proves and its state space stays reachable.
   */
  readonly keyEnemies?: EnemyFilter
  /**
   * Follow a death (or room restart) through the respawn the sim performs, as the seeded witness runs do:
   * the state after the step is the respawned one and the search goes on from it. Off by default: a step
   * search stops at a death.
   */
  readonly followDeaths?: boolean
  /**
   * How many frames one move holds its input (default 1: every frame is a step): a number or a list of
   * durations offered at every expansion (B-2: 1, 2 and 6, so taps and releases off the 6-frame grid
   * exist). A held move presses jump on its first frame only. Water's slow drift against a stream (a
   * fraction of a pixel a frame) never crosses a 2 px state bucket in one frame, so a water step
   * searches with the longer holds too.
   */
  readonly holdFrames?: number | readonly number[]
  /**
   * Whether the state key carries the meter (in 16-point bands; default true). A search that drops it
   * merges states whose only difference is the sprint meter: coarser, fewer states.
   */
  readonly keyMeter?: boolean
  /**
   * Keep the sprint meter full for the whole search (more than the game allows, so the search can only
   * find more ways): the seeds start full and every successor gets a full meter. The meter then adds no
   * state dimension and every sprint choice is charged.
   */
  readonly fullMeter?: boolean
  /** Keep the way to the found target (the moves from a seed), for a control that inspects its inputs. */
  readonly trace?: boolean
}

export interface SearchNoEchoResult {
  readonly found: boolean
  /** The frontier emptied without reaching the target: no way found in the rounded state space. */
  readonly exhausted: boolean
  /** Set when the search stopped unfinished: the state cap, the time limit or the frame limit. */
  readonly unfinished: 'states' | 'time' | 'frames' | null
  readonly states: number
  readonly frames: number
  readonly seconds: number
  /** Never kept: a run of thousands of states would hold a sim each (the memory); a found target is traced again. */
  readonly run: null
  /** The moves from a seed to the found target when `trace` was set (else null). */
  readonly path: readonly { readonly hold: number; readonly input: SimInput }[] | null
}

/** Which enemies a search's state key tracks. */
export type EnemyFilter = (e: { readonly baseX: number }) => boolean

/** The enemies of one room: their spawn column inside the room's columns (its flag to the next flag, or the map's end). */
export function roomEnemyFilter(world: NoEchoWorld, room: number): EnemyFilter {
  const first = (world.starts[room] ?? 0) * TILE
  const last = (world.starts[room + 1] ?? world.map.cols) * TILE
  return (e) => e.baseX >= first && e.baseX < last
}

/** The rounded state key: position to 2 px and speed to 1 px/f, the meter in 16-point bands (unless dropped), every tracked enemy to 4 px with its own timers. */
export function noEchoKey(sim: SimState, keyEnemies?: EnemyFilter, keyMeter = true): string {
  const p = sim.player
  let es = ''
  for (const e of sim.enemies.enemies as any[]) {
    if (keyEnemies !== undefined && !keyEnemies(e)) continue
    // chaserWay is a float that follows Pip's exact x; the key keeps only what the game reads from it:
    // its speed at 1 px/f (vx, the same value) and whether he moved at all (the plate rule).
    es += `|${e.kind},${Math.round(e.x / 4)},${Math.round(e.y / 4)},${Math.round(e.vx)},${e.dead ? 1 : 0},${e.royalState ?? ''},${(e.chaserWay ?? 0) === 0 ? 0 : 1},${e.eaterDir ?? ''},${e.eaterRing ?? 0},${Math.round((e.eaterTimer ?? 0) / 4)},${e.lock ?? 0},${e.dive ?? 0}`
  }
  // The open bit of every door: a closed and an open gate are different states for Pip.
  let doors = ''
  for (const d of sim.switches.doors) doors += d.open ? '1' : '0'
  const meter = keyMeter ? Math.floor(p.meter / 16) : 0
  return `${Math.round(p.x / 2)},${Math.round(p.y / 2)},${Math.round(p.vx)},${Math.round(p.vy)},${p.grounded ? 1 : 0}${p.coyote > 0 ? 1 : 0}${p.jumpBuffer > 0 ? 1 : 0},${p.h},${meter},${sim.invuln > 0 ? 1 : 0},${doors}${es}`
}

/** The input alphabet the search expands: the chaser lane's (walk, full jump, sprint), no Echo key. */
function moves(sim: SimState): SimInput[] {
  const p = sim.player
  const can = p.grounded || p.coyote > 0
  const presses: readonly (readonly [boolean, boolean])[] = can
    ? [
        [false, false],
        [true, true],
      ]
    : [
        [false, false],
        [true, false],
        [true, true],
      ]
  const out: SimInput[] = []
  for (const dir of [1, 0, -1] as const) {
    for (const [jumpHeld, pressed] of presses) {
      for (const sprint of [false, true]) {
        out.push({ left: dir < 0, right: dir > 0, jump: jumpHeld, jumpPressed: pressed, sprint, echoPressed: false })
      }
    }
  }
  return out
}

/** Search without the Echo key from the start states to the target. */
export function searchNoEcho(options: SearchNoEchoOptions): SearchNoEchoResult {
  const startedAt = performance.now()
  const maxStates = options.maxStates ?? 120_000
  const maxMs = options.maxMs
  const maxFrames = options.maxFrames ?? 400
  const deadline = maxMs === undefined ? undefined : startedAt + maxMs
  const keyEnemies = options.keyEnemies
  const keyMeter = options.keyMeter !== false
  const followDeaths = options.followDeaths === true
  const fullMeter = options.fullMeter === true
  const rawHolds = options.holdFrames === undefined ? [1] : Array.isArray(options.holdFrames) ? options.holdFrames : [options.holdFrames]
  const holds = rawHolds.map((h) => Math.max(1, Math.floor(h)))
  const trace = options.trace === true
  const parents = trace ? new Map<string, { prev: string | null; hold: number; input: SimInput }>() : null
  const seen = new Set<string>()
  let layer: SimState[] = []
  for (const start of options.starts) {
    if (fullMeter) start.player.meter = METER_MAX
    const id = noEchoKey(start, keyEnemies, keyMeter)
    if (seen.has(id)) continue
    seen.add(id)
    parents?.set(id, { prev: null, hold: 0, input: { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false } })
    layer.push(start)
  }
  let frames = 0
  let unfinished: SearchNoEchoResult['unfinished'] = null
  const wayTo = (key: string): { hold: number; input: SimInput }[] => {
    const path: { hold: number; input: SimInput }[] = []
    let k: string | null = key
    // Bounded: the parent map has one entry per seen key, so a chain longer than it can only be a cycle.
    const bound = parents === null ? 0 : parents.size
    for (let steps = 0; k !== null && parents !== null && steps <= bound; steps++) {
      const node = parents.get(k)
      if (node === undefined || node.prev === null) break
      path.push({ hold: node.hold, input: node.input })
      k = node.prev
    }
    return path.reverse()
  }
  const result = (found: boolean, exhausted: boolean, path: readonly { hold: number; input: SimInput }[] | null = null): SearchNoEchoResult => ({
    found,
    exhausted,
    unfinished,
    states: seen.size,
    frames,
    seconds: (performance.now() - startedAt) / 1000,
    run: null,
    path,
  })
  while (layer.length > 0) {
    if (frames >= maxFrames) {
      unfinished = 'frames'
      break
    }
    if (deadline !== undefined && performance.now() >= deadline) {
      unfinished = 'time'
      break
    }
    if (seen.size > maxStates) {
      unfinished = 'states'
      break
    }
    frames++
    const next: SimState[] = []
    for (const sim of layer) {
      if (deadline !== undefined && performance.now() >= deadline) {
        unfinished = 'time'
        break
      }
      const fromKey = parents === null ? '' : noEchoKey(sim, keyEnemies, keyMeter)
      for (const input of moves(sim)) {
        for (const hold of holds) {
          const c = cloneSim(sim)
          stepSim(c, input)
          if (hold > 1) {
            const held = { ...input, jumpPressed: false }
            for (let h = 1; h < hold; h++) stepSim(c, held)
          }
          if (fullMeter) c.player.meter = METER_MAX
          // The target is asked first: a death can be the target (a way out to the respawn), while a
          // search for the next flag never names it.
          if (options.target(c)) {
            if (parents !== null) {
              // The hit's key may already be known — even its own predecessor's key, when the last move
              // stays inside one rounded bucket. The parents of a known key are never overwritten: the
              // way is the chain to the state expanded here plus the hit's own move.
              return result(true, false, [...wayTo(fromKey), { hold, input }])
            }
            return result(true, false)
          }
          if ((c.deaths > 0 || c.roomRestarts > 0) && !followDeaths) continue
          const id = noEchoKey(c, keyEnemies, keyMeter)
          if (seen.has(id)) continue
          seen.add(id)
          parents?.set(id, { prev: fromKey, hold, input })
          next.push(c)
          if (seen.size > maxStates) {
            unfinished = 'states'
            break
          }
        }
        if (unfinished !== null) break
      }
      if (unfinished !== null) break
    }
    layer = next
  }
  // A deadline that expired in the last layer stops the search unfinished, never as an empty frontier.
  if (unfinished === null && layer.length === 0 && deadline !== undefined && performance.now() >= deadline) unfinished = 'time'
  return result(false, unfinished === null && layer.length === 0)
}

/** The starts a step's search begins from: standing at the flag, small and big, and already moving at walk speed, meter empty and full. */
export function startsAtFlag(world: NoEchoWorld, room: number, big: boolean, shiftSuperSeed = false): SimState[] {
  const col = world.starts[room] ?? 0
  const height = big ? 26 : 14
  // The flag's row: the floor under the flag column (the topmost standable tile at or below the flag's
  // own row; the spawn, room 0, has no flag and scans from row 10). A flag standing high on a wall
  // (B-3's flags at rows 8 and 11) would otherwise seed Pip inside the solid below it.
  const flag = room > 0 ? world.checkpoints[room - 1] : undefined
  const from = flag === undefined ? 10 : Math.floor(flag.y / TILE)
  let row = 14
  for (let r = from; r < world.map.rows; r++) {
    if (standable(tileAt(world.map, col, r))) {
      row = r
      break
    }
  }
  // A small seed on the Super flag claims it in its first step and is Super: with `shiftSuperSeed`
  // (B-3 step 5) it stands two tiles right of the flag instead, small.
  let col2 = col
  if (shiftSuperSeed && !big) {
    const probe = startAtPlace(world, { col, row, height }, room) as any
    stepSim(probe, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
    if (probe.power === 'super') col2 = col + 2
  }
  const out: SimState[] = []
  for (const vx of [-2.25, 0, 2.25]) {
    for (const meter of [0, METER_MAX]) {
      const sim = startAtPlace(world, { col: col2, row, height }, room)
      sim.player.vx = vx
      sim.player.meter = meter
      out.push(sim)
    }
  }
  return out
}
