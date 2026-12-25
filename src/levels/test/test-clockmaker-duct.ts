// The Clockmaker's room 4 as the bellows duct: a measuring model only, no picture, no room build.
// The geometry and the rules are the plan in /tmp/codex-w5-room4/answer.md with the settled change:
// the flag and the lamp stand on a small ledge above the way, Pip starts there and runs back under it.
//
// Room: 30 x 14 tiles, floor at y 192 from col 9 (x 144) to the right wall; the left end wall is the
// 9-column block x 0..144 with a glazed duct cut into it, a 13 px slit at y 124..137 from x 16 to the
// mouth at x 144. Wind blows left in the duct only (cols 1..8, rows 7..8). The lever spans the slit at
// x 96..112; while a live Echo overlaps it the duct wind stops and the shutter at x 384..400 opens.
// The key is x 416..448, top at y 152 (40 px above the floor). Beats 1 to 3 carry a floor blow each
// (42 f warning, 18 f hit, heights 8, 10, 14 px). The clock never stops. It starts at cycle 462 on
// entry and on a respawn (first blow 60 f later).
//
// The blow sweeps every walkable surface: the floor (top 192) and the ledge (top 64). On the ledge
// the same 8/10/14 px reach applies from the ledge top, so the ledge is no safe standing place.

import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, type BossHook, type BossStatus, type SimInput, type SimState } from '../../game/sim.ts'
import { createPlayer } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { METER_MAX, SUPER_H, TILE } from '../../physics/constants.ts'
import type { Box } from '../../physics/collision.ts'
import {
  CM_BEAT_F,
  CM_BLOW_AT,
  CM_CYCLE_F,
  CM_FLOOR_Y,
  CM_KEY_FROM,
  CM_KEY_TO,
  CM_SHOW_FROM,
  clockmakerBeat,
  clockmakerKeyOpen,
} from '../../boss/clockmaker.ts'

export const DUCT_COLS = 30
export const DUCT_ROWS = 14
export const DUCT_FLOOR_Y = CM_FLOOR_Y
/** The left end wall's face: the duct mouth and the wall Pip jumps against. */
export const DUCT_WALL_X = 9 * TILE
/** The slit in the wall: x 16..144, y 124..137 (13 px high). */
export const DUCT_SLIT: Box = { x: 16, y: 124, w: 128, h: 13 }
/** The wall fillers above and below the slit (real solids; the wall tiles behind them are solid too). */
export const DUCT_TOP_FILLER: Box = { x: 16, y: 112, w: 128, h: 12 }
export const DUCT_BOTTOM_FILLER: Box = { x: 16, y: 137, w: 128, h: 7 }
/** The lever spans the slit at x 96..112. */
export const DUCT_LEVER: Box = { x: 96, y: 124, w: 16, h: 13 }
/** The full-height shutter in front of the key: open while the lever is held. */
export const DUCT_SHUTTER: Box = { x: 384, y: -32, w: 16, h: 224 }
/** The key: x 416..448, top 40 px above the floor. */
export const DUCT_KEY: Box = { x: 416, y: DUCT_FLOOR_Y - 40, w: 32, h: 12 }
export const DUCT_BOSS_X = 28 * TILE + 8
export const DUCT_BODY: Box = { x: DUCT_BOSS_X - 16, y: DUCT_FLOOR_Y - 44, w: 32, h: 44 }
/** The ledge above the way: cols 18..22 (x 288..368), top at row 4 (y 64). */
export const DUCT_LEDGE: Box = { x: 18 * TILE, y: 4 * TILE, w: 5 * TILE, h: TILE }
export const DUCT_SPAWN = { col: 21, row: 3 }
export const DUCT_LAMP = { col: 19, row: 4 }
export const DUCT_SIGN = { col: 22, row: 3 }
/** The duct wind's speed, px/f, left. */
export const DUCT_WIND = 2.25
/** The tin bird's speed in the duct on beat 4, px/f, and its box. */
export const DUCT_BIRD_SPEED = 4
export const DUCT_BIRD_W = 16
export const DUCT_BIRD_H = 12
/** Room 4's clock starts here on entry and on respawn: the first blow lands 60 f later. */
export const DUCT_ENTRY_CYCLE_F = CM_CYCLE_F - (60 - CM_BLOW_AT)
export const DUCT_BLOW_BEATS = [1, 2, 3] as const
/** Each blow's reach above the surface, px: beat 1, 2, 3. */
export const DUCT_BLOW_H = [8, 10, 14] as const

export type DuctLedge = 'normal' | 'at-slit'

/** The control ledge: right at the slit, so a ghost left on it at the flag is already in the duct wind. */
export const DUCT_CONTROL_LEDGE: Box = { x: DUCT_WALL_X, y: 137, w: 48, h: 8 }
export const DUCT_CONTROL_SPAWN = { col: 9, row: 7 }
export const DUCT_CONTROL_LAMP = { col: 10, row: 8 }
export const DUCT_CONTROL_SIGN = { col: 11, row: 7 }

export function ductRows(ledge: DuctLedge = 'normal'): string[] {
  const g = Array.from({ length: DUCT_ROWS }, () => Array.from({ length: DUCT_COLS }, () => '.'))
  for (let r = 0; r < DUCT_ROWS; r++) {
    g[r]![0] = '#'
    g[r]![DUCT_COLS - 1] = '#'
  }
  // The left end wall block: cols 1..8 solid except the duct cavity rows 7 and 8 (the fillers narrow it
  // to the 13 px slit).
  for (let r = 0; r < 7; r++) for (let c = 1; c <= 8; c++) g[r]![c] = '#'
  for (let r = 9; r < DUCT_ROWS; r++) for (let c = 1; c <= 8; c++) g[r]![c] = '#'
  // The floor: rows 12 and 13, cols 9..28.
  for (let c = 9; c <= 28; c++) {
    g[12]![c] = '#'
    g[13]![c] = '#'
  }
  // The goal tile (unused: the room ends on the key stomp).
  g[11]![28] = 'F'
  if (ledge === 'normal') {
    for (let c = 18; c <= 22; c++) g[4]![c] = '#'
    g[DUCT_SPAWN.row]![DUCT_SPAWN.col] = 'S'
    g[DUCT_SIGN.row]![DUCT_SIGN.col] = 'i'
  } else {
    g[DUCT_CONTROL_SPAWN.row]![DUCT_CONTROL_SPAWN.col] = 'S'
    g[DUCT_CONTROL_SIGN.row]![DUCT_CONTROL_SIGN.col] = 'i'
  }
  return g.map((r) => r.join(''))
}

export interface DuctState {
  cycleF: number
  stepped: boolean
  roomWon: boolean
  wonF: number
  leverHeld: boolean
  leverHeldF: number
  windSpeed: number
  birds: { x: number; y: number; alive: boolean }[]
  hitBy: string | null
  /** Every hit landed so far (survives a respawn, for the probes). */
  hitCount: number
  pipX: number
  prevFeet: number
  stompedNow: boolean
}

export interface DuctView {
  readonly cycleF: number
  readonly beat: number
  readonly keyOpen: boolean
  readonly leverHeld: boolean
  readonly shutterOpen: boolean
  readonly windSpeed: number
  readonly roomWon: boolean
  readonly wonF: number
  readonly birds: readonly { x: number; y: number; alive: boolean }[]
}

export interface DuctField extends BossHook {
  readonly state: DuctState
  readonly view: DuctView
  startAtPhase(cycleF: number): void
}

/** The surface a blow sweeps under a player box: the ledge top when he is on or above the ledge, else the floor. */
export function ductSurfaceY(px: number, pw: number, feet: number): number {
  if (px + pw > DUCT_LEDGE.x && px < DUCT_LEDGE.x + DUCT_LEDGE.w && feet <= DUCT_LEDGE.y + DUCT_LEDGE.h) return DUCT_LEDGE.y
  return DUCT_FLOOR_Y
}

export function createDuctField(ledge: DuctLedge = 'normal', from?: DuctState): DuctField {
  const state: DuctState =
    from === undefined
      ? {
          cycleF: DUCT_ENTRY_CYCLE_F,
          stepped: false,
          roomWon: false,
          wonF: -1,
          leverHeld: false,
          leverHeldF: 0,
          windSpeed: 0,
          birds: [],
          hitBy: null,
          hitCount: 0,
          pipX: (ledge === 'normal' ? DUCT_SPAWN.col : DUCT_CONTROL_SPAWN.col) * TILE,
          prevFeet: Number.NaN,
          stompedNow: false,
        }
      : { ...from, birds: from.birds.map((b) => ({ ...b })) }
  const controlLedge = ledge === 'at-slit'
  let feetNow = Number.NaN
  let feetBefore = Number.NaN
  const wind = {
    windPipSpeed: (): number => (state.leverHeld ? 0 : DUCT_WIND),
    windEchoSpeed: (): number => (state.leverHeld ? 0 : DUCT_WIND),
  }
  const field: DuctField = {
    state,
    get view(): DuctView {
      return {
        cycleF: state.cycleF,
        beat: clockmakerBeat(state.cycleF),
        keyOpen: !state.roomWon && clockmakerKeyOpen(state.cycleF),
        leverHeld: !state.roomWon && state.leverHeld,
        shutterOpen: !state.roomWon && state.leverHeld,
        windSpeed: state.roomWon ? 0 : state.windSpeed,
        roomWon: state.roomWon,
        wonF: state.wonF,
        birds: state.birds,
      }
    },
    startAtPhase(cycleF: number): void {
      state.cycleF = ((cycleF % CM_CYCLE_F) + CM_CYCLE_F) % CM_CYCLE_F
      state.stepped = true
    },
    forceControl: wind,
    sealsGoal: true,
    step(echoes): void {
      state.hitBy = null
      state.stompedNow = false
      // The lever is held while a live Echo overlaps it (a ghost on its last frame does not hold).
      let held = false
      if (!state.roomWon) {
        for (const e of echoes) {
          if (e.life !== undefined && e.life <= 1) continue
          if (e.x + e.w > DUCT_LEVER.x && e.x < DUCT_LEVER.x + DUCT_LEVER.w && e.y + e.h > DUCT_LEVER.y && e.y < DUCT_LEVER.y + DUCT_LEVER.h) {
            held = true
            break
          }
        }
      }
      state.leverHeld = held
      state.leverHeldF = held ? state.leverHeldF + 1 : 0
      // The clock never stops.
      if (!state.stepped) state.stepped = true
      else state.cycleF = (state.cycleF + 1) % CM_CYCLE_F
      state.windSpeed = state.roomWon || held ? 0 : DUCT_WIND
      // Beat 4's show: a tin bird is fed into the duct mouth at 180, flies left at 4 px/f and taps the
      // lever; it hangs there to the end of the beat. It never holds the lever and never hurts.
      if (state.cycleF === CM_SHOW_FROM) {
        state.birds.length = 0
        state.birds.push({ x: DUCT_WALL_X, y: 125, alive: true })
      }
      if (state.cycleF >= CM_SHOW_FROM && state.cycleF < CM_KEY_FROM) {
        for (const b of state.birds) {
          if (!b.alive) continue
          if (b.x > DUCT_LEVER.x + DUCT_LEVER.w - 16) b.x -= DUCT_BIRD_SPEED
          if (b.x < 16) b.alive = false
        }
      } else if (state.birds.length > 0) {
        state.birds.length = 0
      }
    },
    hits(px, py, pw, ph): boolean {
      feetBefore = feetNow
      feetNow = py + ph
      state.pipX = px
      state.prevFeet = feetBefore
      const feet = py + ph
      const beat = clockmakerBeat(state.cycleF)
      let hit: string | null = null
      // His body hurts by touch on beats 1 to 4.
      if (beat <= 4 && px + pw > DUCT_BODY.x && px < DUCT_BODY.x + DUCT_BODY.w && feet > DUCT_BODY.y && py < DUCT_BODY.y + DUCT_BODY.h) hit = 'body'
      if (hit === null && beat >= 1 && beat <= 3) {
        const inBeat = state.cycleF % CM_BEAT_F
        if (inBeat >= CM_BLOW_AT) {
          const h = DUCT_BLOW_H[beat - 1]!
          const surface = ductSurfaceY(px, pw, feet)
          if (feet > surface - h) hit = 'blow'
        }
      }
      state.hitBy = hit
      if (hit !== null) state.hitCount += 1
      return hit !== null
    },
    strike(px, py, pw, ph, falling): boolean {
      if (state.roomWon || !clockmakerKeyOpen(state.cycleF)) return false
      if (!falling) return false
      const feet = py + ph
      if (!(feetBefore <= DUCT_KEY.y + 4 && feet >= DUCT_KEY.y)) return false
      if (!(px + pw > DUCT_KEY.x && px < DUCT_KEY.x + DUCT_KEY.w)) return false
      state.roomWon = true
      state.wonF = state.cycleF
      state.stompedNow = true
      state.leverHeld = false
      state.leverHeldF = 0
      return true
    },
    respawn(): void {
      state.cycleF = DUCT_ENTRY_CYCLE_F
      state.stepped = false
      state.roomWon = false
      state.wonF = -1
      state.leverHeld = false
      state.leverHeldF = 0
      state.windSpeed = 0
      state.birds.length = 0
      // hitBy is left as the step's own result: a respawn on a hit frame still reports the hit.
      state.stompedNow = false
      state.pipX = (ledge === 'normal' ? DUCT_SPAWN.col : DUCT_CONTROL_SPAWN.col) * TILE
      feetNow = Number.NaN
      feetBefore = Number.NaN
    },
    solidsFor(_player, out: Box[]): void {
      out.push(DUCT_TOP_FILLER)
      out.push(DUCT_BOTTOM_FILLER)
      if (controlLedge) out.push(DUCT_CONTROL_LEDGE)
      if (!state.leverHeld) out.push(DUCT_SHUTTER)
    },
    defeated(): boolean {
      return state.roomWon
    },
    copy(): BossHook {
      return createDuctField(ledge, state)
    },
    key(): string {
      const s = state
      return [s.cycleF, s.stepped ? 1 : 0, s.roomWon ? 1 : 0, s.wonF, s.leverHeld ? 1 : 0, s.leverHeldF, s.windSpeed, s.birds.map((b) => Math.round(b.x)).join(',')].join(':')
    },
    status(): BossStatus {
      return {
        phase: state.roomWon ? 1 : 0,
        hp: state.roomWon ? 0 : 1,
        telegraph: null,
        frames: state.cycleF,
        hitsLanded: state.roomWon ? 1 : 0,
        damageTaken: 0,
        intro: false,
        invulnFrames: 0,
        window: null,
        sprites: [],
        ownHitSound: true,
      }
    },
  }
  return field
}

export function ductRules(ledge: DuctLedge = 'normal'): Parameters<typeof createSim>[2] {
  const lamp = ledge === 'normal' ? DUCT_LAMP : DUCT_CONTROL_LAMP
  const sign = ledge === 'normal' ? DUCT_SIGN : DUCT_CONTROL_SIGN
  return {
    echoRooms: [
      {
        echoes: 1,
        picture: 'stands',
        sign,
        won: [{ col: 0, row: 0, cols: DUCT_COLS, rows: DUCT_ROWS }],
        lamp,
      },
    ],
    // The duct wind: leftward over columns 1..8 (x 16..144), rows 7..8 (y 112..144).
    windZones: [{ col: 1, row: 7, cols: 8, rows: 2, dir: -1 as const }],
    boss: createDuctField(ledge),
  }
}

export function ductMap(ledge: DuctLedge = 'normal') {
  return parseLevel(ductRows(ledge))
}

/** Start the room at its flag (on the ledge), optionally at a cycle phase and/or grown. */
export function startDuctRoom(o: { grown?: boolean; phase?: number; ledge?: DuctLedge } = {}): SimState {
  const ledge = o.ledge ?? 'normal'
  const sim = createSim(ductMap(ledge), NO_ASSISTS, ductRules(ledge))
  if (o.phase !== undefined) (sim.boss as DuctField).startAtPhase(o.phase)
  if (o.grown === true) {
    const p = createPlayer(sim.player.x, sim.player.y + sim.player.h - SUPER_H, SUPER_H)
    p.grounded = true
    sim.player = p
    sim.power = 'super'
  }
  sim.player.meter = METER_MAX
  return sim
}

export function ductField(sim: SimState): DuctField {
  return sim.boss as DuctField
}

export const key = (dir: -1 | 0 | 1, jump = false, pressed = false, sprint = false, echo = false): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: pressed,
  sprint,
  echoPressed: echo,
  echoHeldF: 0,
})

export const IDLE: SimInput = key(0)

/** Feet height above the floor, px. */
export function feetHeight(sim: SimState): number {
  return DUCT_FLOOR_Y - (sim.player.y + sim.player.h)
}

/** Cycle frames of the three blow hit windows, in order: [42,60), [102,120), [162,180). */
export const DUCT_BLOW_HITS = [42, 102, 162] as const

/** Frames from the next blow hit start (cycle frame) to now, 0..479; 0 while inside a hit window. */
export function framesToNextBlow(cycleF: number): number {
  const f = ((cycleF % CM_CYCLE_F) + CM_CYCLE_F) % CM_CYCLE_F
  if (DUCT_BLOW_HITS.some((hit) => f >= hit && f < hit + 18)) return 0
  for (const hit of DUCT_BLOW_HITS) {
    const d = (((hit - f) % CM_CYCLE_F) + CM_CYCLE_F) % CM_CYCLE_F
    if (d < 60) return d
  }
  return 480
}

/** True while the clock is inside a blow's hit window. */
export function inBlowWindow(cycleF: number): boolean {
  const f = ((cycleF % CM_CYCLE_F) + CM_CYCLE_F) % CM_CYCLE_F
  return DUCT_BLOW_HITS.some((hit) => f >= hit && f < hit + 18)
}

export { CM_KEY_FROM, CM_KEY_TO, CM_SHOW_FROM, clockmakerKeyOpen }
