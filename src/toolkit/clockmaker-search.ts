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
import { placeEcho } from '../echo/echo.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { cloneSim } from './reachability.ts'
import { createClockmakerField, type ClockmakerField } from '../boss/clockmaker-field.ts'
import { CLOCKMAKER_ROOMS } from '../levels/test/test-clockmaker.level.ts'
import type { ClockmakerRoomId } from '../boss/clockmaker.ts'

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
}

export interface CmSearchResult {
  readonly found: boolean
  readonly path: readonly SimInput[] | null
  readonly tried: number
  readonly states: number
}

/** The room's own rules with the Clockmaker's field for the room. */
export function cmSearchRules(room: ClockmakerRoomId): Parameters<typeof createSim>[2] {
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
    windZones:
      room === 4
        ? [
            { col: 1, row: 0, cols: 21, rows: 12, dir: -1 as const },
            { col: 22, row: 0, cols: 7, rows: 12, dir: -1 as const },
          ]
        : undefined,
    boss: createClockmakerField(room),
  }
}

/** A fresh sim for the room (grown or small), optionally started at a cycle phase. */
export function cmSearchStart(room: ClockmakerRoomId, grown: boolean, phase = 0): SimState {
  const map = parseLevel(CLOCKMAKER_ROOMS[room].rows)
  const sim = createSim(map, NO_ASSISTS, cmSearchRules(room))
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
  return placeEcho(sim.field, { x, y, w: 12, h: 14 }, sim.map)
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
  const start = o.start !== undefined ? cloneSim(o.start) : cmSearchStart(o.room, o.grown, o.phase ?? 0)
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
  // 5-4's grain: pixels rounded to 6, the clock to frames % 240 / 8, the boss state and the Echoes.
  const key = (sim: SimState): string => {
    const p = sim.player
    const fld = sim.boss as ClockmakerField
    const parts: (string | number)[] = [
      Math.floor(p.x / 6),
      Math.floor(p.y / 6),
      Math.round(p.vx * 1.5),
      Math.sign(Math.round(p.vy / 2)),
      p.grounded ? 1 : 0,
      sim.field.airCharges,
      Math.floor((sim.frames % 240) / 8),
      fld.state.cycleF,
      fld.state.roomWon ? 1 : 0,
    ]
    for (const e of sim.field.echoes) parts.push(Math.floor(e.x / 6), Math.floor(e.y / 6), Math.floor(e.life / 30))
    return parts.join()
  }
  const pool: Node[] = [{ sim: start, used: 0, parent: null, inputs: [], frames: 0 }]
  const seen = new Set([key(start)])
  let tried = 0
  for (; tried < o.steps; tried++) {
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
      const press = !o.noEcho && random() < 0.4 && used < maxEchoes
      const warpHold = !o.noEcho && sim.field.echoes.length > 0 && random() < 0.2
      const frames = 1 + Math.floor(random() * 36)
      const hold = 3 + Math.floor(random() * 40)
      const moveInputs: SimInput[] = []
      for (let t = 0; t < frames; t++) {
        const echoPressed = press && t === frames - 1
        const held = warpHold ? t + 1 : 0
        const inp = input(dir, jump && t < hold, jump && t === 0, sprint, echoPressed, held)
        moveInputs.push(inp)
        const px0 = sim.player.x
        const firedBefore = sim.warpFired
        stepSim(sim, inp)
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
      const next: Node = { sim: cloneSim(sim), used, parent: cursor, inputs: moveInputs, frames: node.frames + frames }
      const place = key(next.sim)
      if (!seen.has(place)) {
        seen.add(place)
        pool.push(next)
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
  for (let f = 0; f < frames && !sim.goalReached; f++) {
    if (framesLeft <= 0) {
      const way = random()
      dir = way < 0.5 ? 1 : way < 0.85 ? -1 : 0
      sprint = random() < 0.75
      jump = random() < 0.5
      warp = sim.field.echoes.length > 0 && random() < 0.2
      framesLeft = 1 + Math.floor(random() * 36)
      holdF = 0
    }
    framesLeft -= 1
    const echoPressed = !noEcho && random() < 0.02 && !warp
    holdF = warp ? holdF + 1 : 0
    stepSim(sim, {
      left: dir < 0,
      right: dir > 0,
      jump,
      jumpPressed: jump && framesLeft > 0 && framesLeft % 8 === 0,
      sprint,
      echoPressed,
      echoHeldF: holdF,
    })
  }
  return { won: sim.goalReached || (sim.boss as ClockmakerField).state.roomWon, deaths: sim.deaths }
}

/** Replay a found path from the room's start and report whether it wins. */
export function replayClockmaker(room: ClockmakerRoomId, grown: boolean, path: readonly SimInput[], phase = 0): boolean {
  const sim = cmSearchStart(room, grown, phase)
  for (const inp of path) stepSim(sim, inp)
  return sim.goalReached || (sim.boss as ClockmakerField).state.roomWon
}
