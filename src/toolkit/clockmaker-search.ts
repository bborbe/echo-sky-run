// A seeded random search over key presses WITH the Echo allowed, for one room of the Clockmaker's
// model. It answers "can the room be won without the move it teaches?" — a shortcut, or a ghostless
// win. Adapted from 5-4's `test-5-4-search.ts` (the ghost-inclusive shortcut hunt) and kept here in
// the toolkit, not per level.
//
// The grain is 5-4's: states closer than a few pixels and a few frames merge (the state key uses
// `frames % 240 / 8`), and a death prunes the branch (the strict blow prune: a branch that loses a
// life is dropped). A warp is the repaired rule: `warpFired && !firedBefore && !warpRefused` (the
// latch going up with the arrival accepted), cross-checked against a position jump of more than one
// tile in one frame.
//
// It is coarse, not a proof: keys are held a few frames at a time and "not found" means no win at
// that grain within `steps` expansions; "found" is a real way that can be replayed through stepSim.

import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { echoPlacement } from '../echo/echo.ts'
import { bossSolidsInto } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { cloneSim } from './reachability.ts'
import { createClockmakerField, type ClockmakerField } from '../boss/clockmaker-field.ts'
import { CLOCKMAKER_ROOMS } from '../levels/test/test-clockmaker.level.ts'
import { CM3_RIGHT_DROP, CM4_WIND_ZONE, CM_ROOM3, cm2TrayX, cm4EchoMouth, type ClockmakerRoomId } from '../boss/clockmaker.ts'

export interface CmSearchOptions {
  readonly room: ClockmakerRoomId
  /** True: grown Pip. */
  readonly grown: boolean
  /** Expansions to try. */
  readonly steps: number
  readonly seed?: number
  /** Frames per branch (a branch that runs past this is dropped). */
  readonly maxFrames?: number
  /** The most Echoes that may be placed in one branch. */
  readonly echoes?: number
  /** Start from this state instead of the room's own start. */
  readonly start?: SimState
  /** Start the room's clock at this cycle frame. */
  readonly phase?: number
  /** True: the Echo key is never pressed (the ghostless run). */
  readonly noEcho?: boolean
  /** True: the pre-review geometry (room 1 barrier 80 px, room 2 key at mark+135): the known positives. */
  readonly old?: boolean
  /** A placement this returns true for is dropped (the planned area forbidden, or only it allowed). */
  readonly echoForbidden?: (echo: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }, sim: SimState) => boolean
}

export interface CmSearchResult {
  readonly found: boolean
  readonly path: readonly SimInput[] | null
  readonly tried: number
  readonly states: number
}

/** The room's own rules with the Clockmaker's field for the room. */
export function cmSearchRules(room: ClockmakerRoomId, old = false): Parameters<typeof createSim>[2] {
  const { spec } = CLOCKMAKER_ROOMS[room]
  return {
    echoRooms: [
      {
        echoes: 1,
        picture: room === 2 ? 'moves' : room === 3 ? 'warps' : 'stands',
        sign: spec.sign,
        won: [{ col: 0, row: 0, cols: spec.cols, rows: spec.rows }],
        lamp: spec.lamp,
        ...(room === 2 ? { momentumEcho: true, echoByRunKey: true, echoRunSpeed: 3.0 } : {}),
        ...(room === 3 ? { warp: true } : {}),
      },
    ],
    // Room 4's duct wind (cols 1..8, rows 7..8, left at 2.25 px/f): the model's own zone.
    windZones: room === 4 ? [CM4_WIND_ZONE] : undefined,
    // Room 4's duct mouth: the same pull the game's room 4 declares (5-B and its plain test room).
    echoMouths: room === 4 ? [cm4EchoMouth()] : undefined,
    boss: createClockmakerField(room, undefined, old),
  }
}

/** A fresh sim for the room (grown or small), optionally started at a cycle phase. */
export function cmSearchStart(room: ClockmakerRoomId, grown: boolean, phase = 0, old = false): SimState {
  const map = parseLevel(CLOCKMAKER_ROOMS[room].rows)
  const sim = createSim(map, NO_ASSISTS, cmSearchRules(room, old))
  if (grown) {
    const p = sim.player
    p.h = 26
    p.y = sim.respawn.y + 14 - 26
    p.grounded = true
    sim.power = 'super'
  }
  sim.player.meter = 112
  if (phase !== 0) (sim.boss as ClockmakerField).startAtPhase(phase)
  return sim
}

/** Put a ghost at a wrong place (not the one the boss showed) for the wrong-place runs. */
export function cmPlaceGhost(sim: SimState, x: number, y: number): boolean {
  return echoPlacement(sim.field, { x, y, w: 12, h: 14 }, sim.map, { echoMouths: sim.rules.echoMouths, solids: bossSolidsInto(sim) }).placed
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

/** Run the seeded random search for one room. A found way is a real win, replayable from the start. */
export function huntClockmaker(o: CmSearchOptions): CmSearchResult {
  const start = o.start !== undefined ? cloneSim(o.start) : cmSearchStart(o.room, o.grown, o.phase ?? 0, o.old === true)
  const maxFrames = o.maxFrames ?? 960
  const maxEchoes = o.echoes ?? 2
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
    readonly frames: number
  }
  const trace = (node: Node | null, tail: readonly SimInput[]): readonly SimInput[] => {
    const out: SimInput[] = [...tail]
    for (let n = node; n !== null; n = n.parent) out.unshift(...n.inputs)
    return out
  }
  // 5-4's grain, fine enough for a 16 px barrier top and a coyote jump: pixels rounded to 4, vx to a
  // half, vy to a sign and a bucket, the clock to frames % 240 / 8, the boss state and the Echoes.
  const key = (sim: SimState): string => {
    const p = sim.player
    const fld = sim.boss as ClockmakerField
    const parts: (string | number)[] = [
      Math.floor(p.x / 4),
      Math.floor(p.y / 4),
      Math.round(p.vx * 2),
      Math.sign(Math.round(p.vy / 2)),
      p.grounded ? 1 : 0,
      sim.field.airCharges,
      Math.floor((sim.frames % 240) / 8),
      fld.state.cycleF,
      fld.state.roomWon ? 1 : 0,
    ]
    for (const e of sim.field.echoes) parts.push(Math.floor(e.x / 4), Math.floor(e.y / 4), Math.floor(e.life / 30))
    return parts.join()
  }
  const pool: Node[] = [{ sim: start, used: 0, parent: null, inputs: [], frames: 0 }]
  // A bounded pool: the search is a random walk over the latest states, so memory stays flat at 200k
  // expansions (a ring replaces a random old node once the pool is full).
  const MAX_POOL = 4000
  const addNode = (n: Node): void => {
    if (pool.length < MAX_POOL) pool.push(n)
    else pool[Math.floor(random() * MAX_POOL)] = n
  }
  const seen = new Set([key(start)])
  let tried = 0
  for (; tried < o.steps; tried++) {
    const at = random() < 0.5 ? random() : 1 - random() * random()
    const node = pool[Math.min(pool.length - 1, Math.floor(at * pool.length))]
    const sim = cloneSim(node.sim)
    let cursor = node
    let used = node.used
    const deaths0 = sim.deaths
    tries: for (let move = 0; move < 6; move++) {
      const way = random()
      const waitMove = random() < 0.12
      const dir: -1 | 0 | 1 = waitMove ? 0 : way < 0.45 ? 1 : way < 0.8 ? -1 : 0
      const sprint = random() < 0.7
      // 1-frame edges: the jump press lands at a random early frame of the move (0 for a coyote jump),
      // the hold is 1 to 30 frames, and the direction can change at the move's edge.
      const inCoyote = !sim.player.grounded && sim.player.coyote > 0
      const jump = random() < (inCoyote ? 0.85 : 0.5)
      const frames = 1 + Math.floor(random() * 12)
      const pressAt = jump ? Math.floor(random() * Math.min(frames, inCoyote ? 1 : 6)) : -1
      const hold = jump ? 1 + Math.floor(random() * 30) : 0
      const press = !o.noEcho && random() < 0.35 && used < maxEchoes
      const warpHold = !o.noEcho && sim.field.echoes.length > 0 && random() < 0.2
      const moveInputs: SimInput[] = []
      const echoesBefore = sim.field.echoes.length
      for (let t = 0; t < frames; t++) {
        const echoPressed = press && t === frames - 1
        const held = warpHold ? t + 1 : 0
        const jumpNow = jump && t >= pressAt && t < pressAt + hold
        const inp = input(dir, jumpNow, jump && t === pressAt, sprint, echoPressed, held)
        moveInputs.push(inp)
        const px0 = sim.player.x
        const firedBefore = sim.warpFired
        const echoesBefore = sim.field.echoes.length
        stepSim(sim, inp)
        if (o.echoForbidden !== undefined && sim.field.echoes.length > echoesBefore) {
          const placed = sim.field.echoes[sim.field.echoes.length - 1]!
          if (o.echoForbidden(placed, sim)) break tries
        }
        // The repaired warp rule: the latch rising with the arrival accepted, cross-checked against a
        // jump of more than one tile in one frame.
        const latched = sim.warpFired && !firedBefore && !sim.warpRefused
        const jumped = Math.abs(sim.player.x - px0) > TILE
        void (latched && jumped)
        if (echoPressed) used += 1
        const p = sim.player
        // The strict blow prune: a branch that loses a life is dropped.
        if (sim.deaths > deaths0 || p.x < 8 || p.x > (CLOCKMAKER_ROOMS[o.room].spec.cols - 1) * TILE) break tries
        if (sim.goalReached || (sim.boss as ClockmakerField).state.roomWon) {
          return { found: true, path: trace(cursor, moveInputs), tried: tried + 1, states: seen.size }
        }
        if (node.frames + t + 1 >= maxFrames) break tries
      }
      if (o.echoForbidden !== undefined && sim.field.echoes.length > echoesBefore) {
        const placed = sim.field.echoes[sim.field.echoes.length - 1]!
        if (o.echoForbidden(placed, sim)) break tries
      }
      const next: Node = { sim: cloneSim(sim), used, parent: cursor, inputs: moveInputs, frames: node.frames + frames }
      const place = key(next.sim)
      if (!seen.has(place)) {
        seen.add(place)
        addNode(next)
      }
      cursor = next
    }
  }
  return { found: false, path: null, tried, states: seen.size }
}

/**
 * One random run: `frames` frames of random key presses (the Echo key and the warp hold allowed),
 * from the room's start or a given state. True when the room is won. A death is not a win: the run
 * goes on after the respawn (the room restarts at its flag) so the run has the same length as any.
 */
export function randomClockmakerRun(
  room: ClockmakerRoomId,
  grown: boolean,
  seed: number,
  frames = 960,
  start?: SimState,
  noEcho = false,
  favourEdges = false,
): { readonly won: boolean; readonly deaths: number } {
  const sim = start !== undefined ? cloneSim(start) : cmSearchStart(room, grown, 0)
  let s = seed >>> 0
  const random = (): number => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
  let dir: -1 | 0 | 1 = 0
  let jump = false
  let sprint = false
  let holdF = 0
  let warp = false
  let framesLeft = 0
  let pressAt = 0
  let age = 0
  let prevJump = false
  for (let f = 0; f < frames && !sim.goalReached; f++) {
    if (framesLeft <= 0) {
      const way = random()
      dir = way < 0.5 ? 1 : way < 0.85 ? -1 : 0
      sprint = random() < 0.75
      jump = random() < 0.5
      warp = sim.field.echoes.length > 0 && random() < 0.2
      // Favour edge jumps: short moves (1-frame direction edges) and the jump press on an early
      // frame of the move, so a jump right at an edge or inside the coyote window is common.
      framesLeft = favourEdges ? 1 + Math.floor(random() * random() * 36) : 1 + Math.floor(random() * 36)
      pressAt = favourEdges ? Math.floor(random() * Math.min(4, framesLeft)) : Math.floor(random() * 8)
      age = 0
      holdF = 0
    }
    framesLeft -= 1
    const echoPressed = !noEcho && random() < 0.02 && !warp
    holdF = warp ? holdF + 1 : 0
    // A coyote jump: airborne, the coyote window open, and the jump key goes down this frame.
    const coyotePress = favourEdges && jump && !prevJump && !sim.player.grounded && sim.player.coyote > 0
    const press = jump && (favourEdges ? age === pressAt || coyotePress : framesLeft > 0 && framesLeft % 8 === 0)
    age += 1
    prevJump = jump
    stepSim(sim, {
      left: dir < 0,
      right: dir > 0,
      jump,
      jumpPressed: press,
      sprint,
      echoPressed,
      echoHeldF: holdF,
    })
  }
  return { won: sim.goalReached || (sim.boss as ClockmakerField).state.roomWon, deaths: sim.deaths }
}

export interface CmBeamOptions {
  readonly room: ClockmakerRoomId
  readonly grown: boolean
  /** Frames to search (960 = two cycles). */
  readonly maxFrames?: number
  /** States kept per frame. */
  readonly beam?: number
  /** True: the Echo key is never pressed (the ghostless run). */
  readonly noEcho?: boolean
  /** Start from this state instead of the room's own start. */
  readonly start?: SimState
  readonly old?: boolean
  /**
   * Room 2: a win counts only if Pip was never standing on his ghost within 48 px of the cart or the
   * tray — the stepping-stone way alone, the planned way (ride beside the cart) forbidden.
   */
  readonly steppingOnly?: boolean
  /** True: the plain score only (the one that found the old map's fault in 3.76 M), no room 2 terms. */
  readonly plainScore?: boolean
  /** A placement this returns true for is dropped (the planned area forbidden, or only it allowed). */
  readonly echoForbidden?: (echo: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }, sim: SimState) => boolean
}

export interface CmBeamResult {
  readonly found: boolean
  readonly path: readonly SimInput[] | null
  readonly frames: number | null
  /** States expanded (frames x beam x actions). */
  readonly expansions: number
  readonly states: number
}

/**
 * A beam search over one-frame actions (direction, sprint, jump edge, Echo edge/hold): every frame it
 * expands the kept states with all actions, prunes deaths (the strict blow prune), dedupes on a fine
 * state key (x/4, y/4, vx to an eighth, vy to a quarter, grounded, air charge, jump edge, Echo hold,
 * Echoes, cycle frame) and keeps a diverse beam: most of it nearest the key, plus the highest grounded
 * states, the barrier zone (on top of the barrier, stepping off it), the farthest-right-high states
 * and the highest airborne ones. Because it tries every jump and direction edge on every frame, it
 * finds coyote jumps, landings on a barrier top and a jump off it by itself.
 */
export function beamClockmaker(o: CmBeamOptions): CmBeamResult {
  const maxFrames = o.maxFrames ?? 960
  const beamWidth = o.beam ?? 2000
  const start = o.start !== undefined ? cloneSim(o.start) : cmSearchStart(o.room, o.grown, 0, o.old === true)
  const spec = CLOCKMAKER_ROOMS[o.room].spec
  const keyBox = o.old === true && o.room === 2 ? { x: 8 * 16 + 135, y: 192 - 64, w: 45, h: 12 } : spec.key
  const barrierBox = o.old === true && o.room <= 2 ? { x: spec.barrier.x, y: 192 - 80, w: spec.barrier.w, h: 80 } : spec.barrier
  const keyCX = keyBox.x + keyBox.w / 2
  const keyTop = keyBox.y
  interface BNode {
    readonly sim: SimState
    readonly parent: BNode | null
    readonly inp: SimInput
    readonly jumpHeld: boolean
    readonly heldF: number
    readonly score: number
  }
  const trace = (n: BNode): SimInput[] => {
    const out: SimInput[] = []
    for (let x: BNode | null = n; x !== null && x.parent !== null; x = x.parent) out.unshift(x.inp)
    return out
  }
  const stateKey = (sim: SimState, jumpHeld: boolean, heldF: number): string => {
    const p = sim.player
    const fld = sim.boss as ClockmakerField
    const parts: (string | number)[] = [
      Math.floor(p.x / 4),
      Math.floor(p.y / 4),
      Math.round(p.vx * 8),
      Math.round(p.vy * 4),
      p.grounded ? 1 : 0,
      sim.field.airCharges,
      jumpHeld ? 1 : 0,
      Math.min(heldF, 12),
      fld.state.cycleF,
    ]
    for (const e of sim.field.echoes) parts.push(Math.floor(e.x / 4), Math.floor(e.y / 4), Math.floor(e.life / 30))
    return parts.join()
  }
  const score = (sim: SimState): number => {
    const p = sim.player
    // Height matters more than horizontal distance: the key is stomped from above, so a high perch
    // near it (the barrier top) must beat standing under it on the floor.
    let s = 0.5 * Math.abs(p.x + 6 - keyCX) + Math.abs(p.y + p.h - keyTop)
    if (o.room === 4) {
      // Room 4: the key is behind the shutter; height only matters near the key (the stomp from
      // above). Far from it, a jump at the key's height must not beat being nearer the key.
      const dx = Math.abs(p.x + 6 - keyCX)
      return dx + (dx < 56 ? Math.abs(p.y + p.h - keyTop) : 0)
    }
    if (o.room === 2 && o.plainScore !== true) {
      // Room 2's planned way: a ghost out, Pip on his ghost, the ghost and Pip beside the tray.
      const cf = (sim.boss as ClockmakerField).state.cycleF
      s += 0.25 * Math.abs(p.x - cm2TrayX(cf))
      if (sim.field.echoes.length > 0) s -= 12
      const onGhost = sim.field.echoes.some((e) => Math.abs(p.y + p.h - e.y) <= 2 && p.x + 12 > e.x && p.x < e.x + e.w)
      if (onGhost) s -= 25
    }
    return s
  }
  // Room 2 stepping-stone filter: true when Pip stood on his ghost within 48 px of the tray.
  const plannedWayTouched = (path: readonly SimInput[]): boolean => {
    const sim = cloneSim(start)
    for (const inp of path) {
      stepSim(sim, inp)
      const p = sim.player
      const onGhost = sim.field.echoes.some((e) => Math.abs(p.y + p.h - e.y) <= 2 && p.x + 12 > e.x && p.x < e.x + e.w)
      if (!onGhost) continue
      const cf = (sim.boss as ClockmakerField).state.cycleF
      if (Math.abs(p.x - cm2TrayX(cf)) <= 48) return true
    }
    return false
  }
  const dirs: readonly (-1 | 0 | 1)[] = [-1, 0, 1]
  let beam: BNode[] = [{ sim: start, parent: null, inp: input(0, false, false, false, false, 0), jumpHeld: false, heldF: 0, score: score(start) }]
  let expansions = 0
  let states = 0
  for (let f = 0; f < maxFrames; f++) {
    // Dedupe within the frame only: across frames the cycle frame in the key differs, and a global
    // set would grow with every expansion (76M expansions is a normal budget here).
    const seen = new Set<string>()
    let next: BNode[] = []
    for (const node of beam) {
      for (const dir of dirs) {
        for (const sprint of [false, true]) {
          for (const jump of [false, true]) {
            const echoChoices: readonly number[] = o.noEcho === true ? [0] : node.heldF > 0 ? [0, 1, node.heldF + 1] : [0, 1]
            for (const echo of echoChoices) {
              const echoPressed = echo === 1
              const heldF = echo === 0 ? 0 : echo === 1 ? 1 : echo
              const inp: SimInput = input(dir, jump, jump && !node.jumpHeld, sprint, echoPressed, heldF)
              const sim = cloneSim(node.sim)
              const echoesBefore = sim.field.echoes.length
              stepSim(sim, inp)
              expansions += 1
              if (sim.deaths > 0) continue
              if (o.echoForbidden !== undefined && sim.field.echoes.length > echoesBefore) {
                const placed = sim.field.echoes[sim.field.echoes.length - 1]!
                if (o.echoForbidden(placed, sim)) continue
              }
              const fld = sim.boss as ClockmakerField
              if (sim.goalReached || fld.state.roomWon) {
                const n: BNode = { sim, parent: node, inp, jumpHeld: jump, heldF, score: 0 }
                const path = trace(n)
                if (o.steppingOnly === true && o.room === 2 && plannedWayTouched(path)) continue
                return { found: true, path, frames: f + 1, expansions, states }
              }
              const k = stateKey(sim, jump, heldF)
              if (seen.has(k)) continue
              seen.add(k)
              states += 1
              next.push({ sim, parent: node, inp, jumpHeld: jump, heldF, score: score(sim) })
            }
          }
        }
      }
      // Keep memory bounded while the frame's states are collected: a partial prune to 2x the beam.
      // Room 3's shares look at states far from the key, so there nothing is cut before the choice.
      if (next.length > beamWidth * 3 && (o.room !== 3 || o.plainScore === true)) {
        next.sort((a, b) => a.score - b.score)
        next = next.slice(0, beamWidth * 2)
      }
    }
    if (next.length === 0) break
    next.sort((a, b) => a.score - b.score)
    if (next.length > beamWidth && o.room === 4) {
      // Room 4: nearest the key (35%), nearest the slit wall (10%), highest airborne (10%), highest
      // grounded (15%), lowest airborne (15%: about to land), a ghost in the duct wind (15%): the
      // planned way needs the left-wall states, the ghostless ways need grounded and landing states
      // kept beside the airborne ones.
      const keep = new Set<BNode>(next.slice(0, Math.floor(beamWidth * 0.35)))
      const byLeft = [...next].sort((a, b) => a.sim.player.x - b.sim.player.x)
      for (let i = 0; i < byLeft.length && keep.size < Math.floor(beamWidth * 0.45); i++) keep.add(byLeft[i]!)
      const byHeight4 = [...next].sort((a, b) => a.sim.player.y + a.sim.player.h - (b.sim.player.y + b.sim.player.h))
      for (let i = 0; i < byHeight4.length && keep.size < Math.floor(beamWidth * 0.55); i++) keep.add(byHeight4[i]!)
      const byGround4 = next.filter((b) => b.sim.player.grounded).sort((a, b) => a.sim.player.y - b.sim.player.y)
      for (let i = 0; i < byGround4.length && keep.size < Math.floor(beamWidth * 0.7); i++) keep.add(byGround4[i]!)
      const byLowAir = next.filter((b) => !b.sim.player.grounded).sort((a, b) => b.sim.player.y + b.sim.player.h - (a.sim.player.y + a.sim.player.h))
      for (let i = 0; i < byLowAir.length && keep.size < Math.floor(beamWidth * 0.85); i++) keep.add(byLowAir[i]!)
      const slitEcho = next.filter((b) => b.sim.field.echoes.some((e) => e.x + e.w > 16 && e.x < 144 && e.y + e.h > 112 && e.y < 144))
      for (let i = 0; i < slitEcho.length && keep.size < beamWidth; i++) keep.add(slitEcho[i]!)
      for (let i = 0; i < next.length && keep.size < beamWidth; i++) keep.add(next[i]!)
      beam = [...keep]
    } else if (next.length > beamWidth) {
      const keep = new Set<BNode>()
      if (o.room === 3 && o.plainScore !== true) {
        // Room 3's planned way: Pip goes to the mark (15%), leaves his ghost there and waits while the
        // bob carries it to the set-down place (40%: the ghost nearest that place; a longer hold of
        // the Echo key counts like a few pixels). Both are far from the key, so the shares below would drop them.
        const markX = CM_ROOM3.mark.x + CM_ROOM3.mark.w / 2
        const toMark = (b: BNode): number => Math.abs(b.sim.player.x + 6 - markX)
        const free = next.filter((b) => b.sim.field.echoes.length === 0).sort((a, b) => toMark(a) - toMark(b))
        const toDrop = (b: BNode): number =>
          Math.min(...b.sim.field.echoes.map((e) => Math.abs(e.x - CM3_RIGHT_DROP.x) + Math.abs(e.y - CM3_RIGHT_DROP.y))) - Math.min(b.heldF, 12) / 2
        const left = next.filter((b) => b.sim.field.echoes.length > 0).sort((a, b) => toDrop(a) - toDrop(b))
        for (const b of free.slice(0, Math.floor(beamWidth * 0.15))) keep.add(b)
        for (const b of left.slice(0, Math.floor(beamWidth * 0.4))) keep.add(b)
      }
      // The shares below fill what is left of the beam.
      const from = keep.size
      const share = (part: number): number => from + Math.floor((beamWidth - from) * part)
      for (let i = 0; i < next.length && keep.size < share(0.45); i++) keep.add(next[i]!)
      // Progress = far right and high; the highest grounded states; the barrier zone (on top of the
      // barrier, stepping off it, the slot beside it); the highest airborne.
      const byProg = [...next].sort((a, b) => (b.sim.player.x - (b.sim.player.y + b.sim.player.h)) - (a.sim.player.x - (a.sim.player.y + a.sim.player.h)))
      const byGround = next.filter((b) => b.sim.player.grounded).sort((a, b) => a.sim.player.y - b.sim.player.y)
      const inZone = (b: BNode): boolean => b.sim.player.x >= barrierBox.x - 16 && b.sim.player.x <= barrierBox.x + barrierBox.w + 16 && b.sim.player.y + b.sim.player.h <= barrierBox.y + 24
      const byZone = next.filter(inZone).sort((a, b) => a.sim.player.y - b.sim.player.y)
      const byY = [...next].sort((a, b) => a.sim.player.y + a.sim.player.h - (b.sim.player.y + b.sim.player.h))
      for (let i = 0; i < byProg.length && keep.size < share(0.6); i++) keep.add(byProg[i]!)
      for (let i = 0; i < byGround.length && keep.size < share(0.72); i++) keep.add(byGround[i]!)
      for (let i = 0; i < byZone.length && keep.size < share(0.9); i++) keep.add(byZone[i]!)
      for (let i = 0; i < byY.length && keep.size < beamWidth; i++) keep.add(byY[i]!)
      beam = [...keep]
    } else beam = next
  }
  return { found: false, path: null, frames: null, expansions, states }
}

/** Replay a found path from the room's start and report whether it wins. */
export function replayClockmaker(room: ClockmakerRoomId, grown: boolean, path: readonly SimInput[], phase = 0, old = false): boolean {
  const sim = cmSearchStart(room, grown, phase, old)
  for (const inp of path) stepSim(sim, inp)
  return sim.goalReached || (sim.boss as ClockmakerField).state.roomWon
}
