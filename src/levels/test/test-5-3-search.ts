/**
 * A seeded random search over key presses WITH the Echo allowed, for one room of `test-5-3` "THE
 * PENDULUM". It answers "can the room be cleared without the move it teaches?" — a shortcut.
 *
 * Every room's exit is reached by exactly one intended move: the Echo warp (rooms 0, 1, 4, 5, 7) or
 * the pendulum blow (rooms 2, 3, 6). A branch that performs that move is pruned (`avoid`), so a
 * found state is a real way through the room, frame by frame, that never used it. `avoid` is watched
 * on every frame as an event: a warp is the frame the warp latch fires and is not refused (a held key
 * after a refused warp is no warp), and a blow is the frame the 40-frame cooldown is set by the bob
 * rather than by a warp, so an airborne nudge counts as a blow too.
 *
 * It is coarse, not a proof: keys are held a few frames at a time and states closer than a few pixels
 * count as one. "Not found" means no way at that grain within `steps` expansions; "found" is a real
 * way that can be replayed through `stepSim`.
 */
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { roomLamps, roomStartSupply, type EchoRoomRule } from '../../game/echo-rooms.ts'
import { PENDULUM_BLOW_GAP_F } from '../../game/pendulum.ts'
import { METER_MAX, SUPER_H, TILE } from '../../physics/constants.ts'
import { createPlayer } from '../../physics/player.ts'
import { findCheckpoints, parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import type { ProfileRules } from '../../toolkit/level.ts'

export interface ShortcutHunt {
  /** The level's rows. */
  readonly rows: readonly string[]
  /** The level's rules (must carry `echoRooms`). */
  readonly rules: ProfileRules
  /** The room index, 0..7. */
  readonly room: number
  /** True: grown Pip (26 px tall); false: small (14 px). */
  readonly grown?: boolean
  /** True when the room is cleared: its flag claimed (or, for room 7, the goal reached). */
  readonly goal: (sim: SimState) => boolean
  /** The intended move the search must never perform: the Echo warp or any pendulum blow (a standing throw or an airborne nudge). */
  readonly avoid: 'warp' | 'blow'
  /** Columns the search may stand in: [first, last]. */
  readonly bounds: readonly [number, number]
  /** Expansions to try. */
  readonly steps: number
  readonly seed?: number
  /** The most Echoes that may be placed in one branch. */
  readonly echoes?: number
  /** Start from this state instead of the room's own entry state. */
  readonly start?: SimState
}

export interface ShortcutResult {
  /** The state that reached the goal without the intended move, or null. */
  readonly found: SimState | null
  /** The frame-by-frame inputs of the found way, replayable through `stepSim` from the room start. */
  readonly path: readonly SimInput[] | null
  /** Expansions tried. */
  readonly tried: number
  /** Distinct states kept. */
  readonly states: number
}

/** The room's entry state: the flag of the room before (or the spawn for room 0), lamps home. */
export function startRoom(rows: readonly string[], rules: ProfileRules, room: number, grown: boolean): SimState {
  const map = parseLevel(rows)
  const sim = createSim(map, NO_ASSISTS, rules)
  const cps = findCheckpoints(map)
  const rooms = rules.echoRooms as readonly EchoRoomRule[] | undefined
  sim.echoRoom = room
  sim.echoesLeft = roomStartSupply(rooms, room)
  const lamps = roomLamps(rooms, room)
  sim.lampGhost = 'home'
  sim.lampGhosts.length = lamps.length
  sim.lampClears.length = lamps.length
  sim.lampEchoes.length = lamps.length
  for (let i = 0; i < lamps.length; i++) {
    sim.lampGhosts[i] = 'home'
    sim.lampClears[i] = true
    sim.lampEchoes[i] = null
  }
  sim.lampClear = true
  const exit = cps[room]
  sim.nextCheckpoint = exit ?? null
  sim.nextCheckpointIndex = exit !== undefined ? room : Math.max(0, cps.length - 1)
  const prev = room === 0 ? sim.respawn : cps[room - 1]
  if (room > 0 && prev !== undefined) {
    sim.respawn = { x: prev.x, y: prev.y }
    sim.checkpoint = prev
    sim.player = createPlayer(prev.x, prev.y, grown ? SUPER_H : 14)
    sim.power = grown ? 'super' : 'small'
  } else if (grown) {
    const p = createPlayer(sim.player.x, sim.player.y + sim.player.h - SUPER_H, SUPER_H)
    p.grounded = true
    sim.player = p
    sim.power = 'super'
  }
  sim.player.meter = METER_MAX
  sim.restartHold = 0
  sim.echoLampFlashF = 0
  sim.echoRelightF = -1
  return sim
}

/** Run the shortcut search for one room. */
export function huntShortcut(o: ShortcutHunt): ShortcutResult {
  const rules = o.rules
  const start = o.start !== undefined ? cloneSim(o.start) : startRoom(o.rows, rules, o.room, o.grown === true)
  const minX = o.bounds[0] * TILE - 8
  const maxX = (o.bounds[1] + 1) * TILE + 8
  const maxEchoes = o.echoes ?? Infinity
  let seed = (o.seed ?? 12345) >>> 0
  const random = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
  interface Node {
    readonly sim: SimState
    readonly used: number
    readonly parent: Node | null
    readonly inputs: readonly SimInput[]
  }
  const trace = (node: Node | null, tail: readonly SimInput[]): readonly SimInput[] => {
    const out: SimInput[] = [...tail]
    for (let n = node; n !== null; n = n.parent) out.unshift(...n.inputs)
    return out
  }
  const key = (sim: SimState): string => {
    const p = sim.player
    const parts: (string | number)[] = [
      Math.floor(p.x / 6),
      Math.floor(p.y / 6),
      Math.round(p.vx * 1.5),
      Math.sign(Math.round(p.vy / 2)),
      p.grounded ? 1 : 0,
      sim.field.airCharges,
      sim.echoesLeft,
      sim.lampGhost,
      Math.floor((sim.frames % 160) / 8),
    ]
    for (const e of sim.field.echoes) parts.push(Math.floor(e.x / 6), Math.floor(e.y / 6), Math.floor(e.life / 30), e.pendulumSide ?? 0)
    for (const e of sim.enemies.enemies) if (!e.dead) parts.push(e.kind === 'royal-chaser' ? Math.floor(e.x / 6) : -1, e.chaserState === 'home' ? 0 : 1)
    return parts.join()
  }
  const input = (dir: -1 | 0 | 1, jump: boolean, pressed: boolean, sprint: boolean, echo: boolean, held: number): SimInput => ({
    left: dir < 0,
    right: dir > 0,
    jump,
    jumpPressed: pressed,
    sprint,
    echoPressed: echo,
    echoHeldF: held,
  })
  const pool: Node[] = [{ sim: start, used: 0, parent: null, inputs: [] }]
  const seen = new Set([key(start)])
  let tried = 0
  for (; tried < o.steps; ) {
    tried += 1
    const at = random() < 0.5 ? random() : 1 - random() * random()
    const node = pool[Math.min(pool.length - 1, Math.floor(at * pool.length))]
    const sim = cloneSim(node.sim)
    let cursor = node
    let used = node.used
    const deaths0 = sim.deaths
    tries: for (let move = 0; move < 4; move++) {
      const way = random()
      const dir: -1 | 0 | 1 = way < 0.5 ? 1 : way < 0.85 ? -1 : 0
      const sprint = random() < 0.75
      const jump = random() < 0.5
      const press = random() < 0.4 && used < maxEchoes
      const warpHold = sim.field.echoes.length > 0 && random() < 0.2
      const frames = 1 + Math.floor(random() * 36)
      const hold = 3 + Math.floor(random() * 40)
      const moveInputs: SimInput[] = []
      for (let t = 0; t < frames; t++) {
        const echoPressed = press && t === frames - 1
        const held = warpHold ? t + 1 : 0
        const inp = input(dir, jump && t < hold, jump && t === 0, sprint, echoPressed, held)
        moveInputs.push(inp)
        const firedBefore = sim.warpFired
        stepSim(sim, inp)
        if (echoPressed) used += 1
        const p = sim.player
        if (sim.deaths > deaths0 || p.x < minX || p.x > maxX) break tries
        const warped = !sim.warpRefused && sim.warpFired && (!firedBefore || echoPressed)
        if (o.avoid === 'warp' && warped) break tries
        // A blow sets the 40-frame cooldown on the frame it lands (a warp sets the same 40; that is not a blow).
        if (o.avoid === 'blow' && sim.blowCooldownF === PENDULUM_BLOW_GAP_F && !warped) break tries
        if (o.goal(sim)) return { found: sim, path: trace(cursor, moveInputs), tried, states: seen.size }
      }
      const next: Node = { sim: cloneSim(sim), used, parent: cursor, inputs: moveInputs }
      const place = key(next.sim)
      if (!seen.has(place)) {
        seen.add(place)
        pool.push(next)
      }
      cursor = next
    }
  }
  return { found: null, path: null, tried, states: seen.size }
}

/** The 5-3 room whose exit is reached with the pendulum blow rather than a warp. */
export const ROOM_AVOID: readonly ('warp' | 'blow')[] = ['warp', 'warp', 'blow', 'blow', 'warp', 'warp', 'blow', 'warp']

/** Columns the search may stand in, per room. */
export const ROOM_BOUNDS: readonly (readonly [number, number])[] = [
  [0, 30],
  [25, 47],
  [44, 72],
  [70, 96],
  [71, 111],
  [109, 130],
  [124, 163],
  [159, 211],
]

/** The room's exit: its flag claimed, or for room 7 the goal. */
export function roomGoal(room: number): (sim: SimState) => boolean {
  return room === 7 ? (sim) => sim.goalReached : (sim) => sim.echoRoom > room
}
