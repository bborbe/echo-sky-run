/**
 * A seeded random search over key presses WITH the Echo allowed, for one room of `test-5-4` "THE
 * ELEVENTH HOUR". It answers "can the room be cleared without the move it teaches?" — a shortcut.
 * Adapted from `test-5-3-search.ts` (the ghost-inclusive shortcut hunt for 5-3).
 *
 * Every room is reached by its own move, and a branch that performs it is pruned (`avoid`), so a
 * found state is a real way through the room, frame by frame, that never used it:
 *
 *   room 0 step 1 the wheel     the ghost as a step: Pip stands on an Echo
 *   room 1 step 2 after him     the moving ghost draws the Chaser: a Chaser is after a ghost
 *   room 2 step 3 two leaps     the warp: a warp fires (and is not refused)
 *   room 3 the stair            no Echo at all (the stair is climbed), so nothing to avoid
 *   room 4 3b the deck          the warp: a warp fires (and is not refused)
 *   room 5 step 4 be there first the ghost drifts in the stream onto the switch: an Echo presses it
 *   room 6 step 5 the crown     the ghost as a spring step: Pip stands on an Echo
 *
 * `avoid` is checked on every frame, because a warp and a press are per-moment facts, not lifetime
 * ones. It is coarse, not a proof: keys are held a few frames at a time and states closer than a few
 * pixels count as one. "Not found" means no way at that grain within `steps` expansions; "found" is a
 * real way that can be replayed through `stepSim`.
 */
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { roomLamps, roomStartSupply, type EchoRoomRule } from '../../game/echo-rooms.ts'
import { switchOf, switchPressed } from '../../game/switches.ts'
import { EPS, METER_MAX, PLAYER_W, SUPER_H, TILE } from '../../physics/constants.ts'
import { createPlayer } from '../../physics/player.ts'
import { findCheckpoints, parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import type { ProfileRules } from '../../toolkit/level.ts'

export interface ShortcutHunt {
  /** The level's rows. */
  readonly rows: readonly string[]
  /** The level's rules (must carry `echoRooms`). */
  readonly rules: ProfileRules
  /** The room index, 0..6. */
  readonly room: number
  /** True: grown Pip (26 px tall); false: small (14 px). */
  readonly grown?: boolean
  /** True when the room is cleared: its flag claimed (or, for the last room, the goal reached). */
  readonly goal: (sim: SimState) => boolean
  /**
   * True on a frame whose step performed the room's intended move: the branch is pruned. `ctx.warped`
   * is true only on the frame a warp really fired and arrived (the latch edge, not refused): a held
   * Echo key after a refused warp is not a warp (the latch stays set until the key is released).
   */
  readonly avoid: (sim: SimState, ctx: StepCtx) => boolean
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

/** What one step did that the room's `avoid` may ask about. */
export interface StepCtx {
  /** A warp fired and arrived on this frame: the hold crossed `WARP_HOLD_F` and the arrival was accepted. */
  readonly warped: boolean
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
      Math.floor((sim.frames % 240) / 8),
    ]
    for (const e of sim.field.echoes) parts.push(Math.floor(e.x / 6), Math.floor(e.y / 6), Math.floor(e.life / 30))
    for (const e of sim.enemies.enemies) {
      if (e.dead) continue
      if (e.kind === 'royal-chaser') parts.push(Math.floor(e.x / 6), e.chaserState === 'home' ? 0 : 1, e.chaserPrey === 'ghost' ? 1 : 0)
      else if (e.kind === 'mirror-slime') parts.push(Math.floor(e.x / 6), Math.floor(e.y / 6), e.slimeState ?? '')
      else if (e.kind === 'royal-beetle') parts.push(Math.floor(e.x / 6), e.royalState ?? '')
    }
    for (const d of sim.switches.doors) parts.push(d.open ? 1 : 0)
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
  const ctx: { warped: boolean } = { warped: false }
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
        // A real warp is the frame the latch goes up with the arrival accepted; the latch stays up
        // while the key is held, and a refused warp resets `warpRefused` on the next frame, so
        // `warpFired && !warpRefused` alone would count a held key after a refusal as a warp.
        ctx.warped = sim.warpFired && !firedBefore && !sim.warpRefused
        if (echoPressed) used += 1
        const p = sim.player
        if (sim.deaths > deaths0 || p.x < minX || p.x > maxX) break tries
        if (o.avoid(sim, ctx)) break tries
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

/** True when Pip stands on an Echo's plank (feet on its top): the ghost as a step (rooms 0 and 6). */
export function standsOnEcho(sim: SimState): boolean {
  const p = sim.player
  if (!p.grounded) return false
  for (const e of sim.field.echoes) {
    if (Math.abs(p.y + p.h - e.y) <= 0.5 && p.x + PLAYER_W > e.x + EPS && p.x < e.x + e.w - EPS) return true
  }
  return false
}

/** True when a Royal Chaser is after a ghost: the moving ghost draws him (room 1). */
export function chaserAfterGhost(sim: SimState): boolean {
  for (const e of sim.enemies.enemies) if (e.kind === 'royal-chaser' && e.chaserPrey === 'ghost') return true
  return false
}

/** True when a warp really fired and arrived on this frame: the warp is the room's move (rooms 2 and 4). */
export function warped(_sim: SimState, ctx: StepCtx): boolean {
  return ctx.warped
}

/** The gate of step 4: its door box at col 163 rows 18..20, and the switch nearest it (the one at (160,23)). */
const GATE_4 = { x: 163 * TILE, y: 18 * TILE, w: TILE, h: 48 }
/** A box that overlaps nothing, for asking whether an Echo alone presses a switch. */
const NO_PLAYER = { x: 0, y: 0, w: 0, h: 0 }

/** True when an Echo presses the switch of step 4's gate: the ghost drifting in the stream is that room's move. */
export function echoPressesGateSwitch(sim: SimState): boolean {
  const sw = switchOf(sim.switches, GATE_4)
  if (sw === null) return false
  return switchPressed(sw, NO_PLAYER, sim.field.echoes, [], true)
}

/** The intended move each room's search must never perform (room 3 has none: the stair needs no Echo). */
export const ROOM_AVOID: readonly ((sim: SimState, ctx: StepCtx) => boolean)[] = [
  standsOnEcho,
  chaserAfterGhost,
  warped,
  () => false,
  warped,
  echoPressesGateSwitch,
  standsOnEcho,
]

/** Columns the search may stand in, per room. */
export const ROOM_BOUNDS: readonly (readonly [number, number])[] = [
  [0, 47], // step 1: the wheel and the pit up to the far bank
  [42, 70], // step 2: the chamber, the doorway, the hall, the net and the deck flag
  [65, 104], // step 3: the shelf, the ring, the plate, the gate and the stair's first step
  [102, 108], // the stair up to 3b's landing
  [104, 144], // 3b: the deck, the lane, the step, the tunnel and the exit
  [140, 175], // step 4: the bank, the stream, the walk, the gate and the terrace
  [170, 198], // step 5: the terrace, the pit and the crown
]

/** The room's exit: its flag claimed, or for the last room the goal. */
export function roomGoal(room: number): (sim: SimState) => boolean {
  return room === 6 ? (sim) => sim.goalReached : (sim) => sim.echoRoom > room
}
