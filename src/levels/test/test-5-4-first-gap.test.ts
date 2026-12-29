// The first gap of 5-4's step 1, made fair (2026-12-29): the far bank comes one tile closer, and the
// two recorded tries of the second fresh test player — both clean tries, both just short — land on it.
//
//   * the layout: solid bank at col 41 rows 36..51, the flag still at (44,35), the pit cols 10..40, the
//     room's won box cols 41..43, the look 10 → 44;
//   * the recorded tries (`2026-12-29-5-4`, session log `echo-sky-run-session-64a2e74-3748.json`, the
//     second player's tries 3 and 4: stomps at frames 1455 and 1977) replay on the new layout and land;
//     on the old bank (col 42) the same inputs fall short, the control;
//   * the gap still cannot be crossed without the Echo: the conservative right-edge bound of every
//     launch (wheel, pillar, beetle's bounce) lies at least 54 px short of the bank, and a real launch
//     sweep finds no way onto it — with a control that finds a way onto a nearer bank.
//
// The recorded inputs are the player's own, replayed from the respawn frame through the real `stepSim`:
// the respawn keeps the level's clock (`sim.frames`), so each try starts from a fresh sim at the frame
// the log's respawn fell on (the windmill's angle and the enemies' patrols follow that clock).

import { describe, expect, it } from 'vitest'
import { ROYAL_BEETLE_W, STOMP_BOUNCE } from '../../game/enemies.ts'
import { WINDMILL_RADIUS, WINDMILL_TREAD_W } from '../../game/props.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { CAMERA_LOOK_MARGIN_X, Camera, logicalViewWidth, lookRight, lookTop } from '../../render/camera.ts'
import {
  COYOTE_F,
  GRAVITY_HELD,
  JUMP_V_SPRINT,
  MAX_FALL,
  METER_MAX,
  PLAYER_W,
  SPRINT_MAX,
  TILE,
} from '../../physics/constants.ts'
import { createPlayer, stepPlayer } from '../../physics/player.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { flagRules } from '../level-rules.ts'
import { decodeInputs } from '../replay-format.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_4_COLS as C } from './test-5-4.level.ts'

const rules = flagRules(LEVEL_META as never)
const map = parseLevel(LEVEL_ROWS)
/** The bank's top row: its solid tiles start at y 576 (row 36). */
const BANK_TOP = 36 * TILE

/** The old layout, the control: the one tile the repair adds (col 41, rows 36..51) taken back out. */
const OLD_ROWS = LEVEL_ROWS.map((row, r) => (r < 36 || r > 51 ? row : row.slice(0, C.bank1First) + '.' + row.slice(C.bank1First + 1)))

interface RecordedTry {
  readonly name: string
  /** The first frame of the try: the frame the respawn put Pip back at the spawn. */
  readonly startFrame: number
  /** The frame the beetle was stomped. */
  readonly stompFrame: number
  /** The frame the try landed on the bank on the new layout (null: it never lands, as on the old one). */
  readonly landFrame: number | null
  /** The recorded inputs of the try, from the 2026-12-29-5-4 session log (`encodeInputs` with the hold kept). */
  readonly inputs: string
}

// Both tries are the second fresh player's (`2026-12-29-5-4`): try 3 after the death at frame 1089
// (respawn at 1090) and try 4 after the death at frame 1628 (respawn at 1629). The slices run a few
// frames past the landing (1570, 2095) so a landing stays on the bank.
const RECORDED_TRIES: readonly RecordedTry[] = [
  {
    name: 'try 3 (stomp f1455, 7.33 px short on the old bank)',
    startFrame: 1090,
    stompFrame: 1455,
    landFrame: 1561,
    inputs: '75x0,40x1,31x0,1x7,6x3,10x1,159x0,1x1,1x7,20x3,9x1,10x0,5x1,1xf,29xb,9x0,12x9,1hp,3h9,4x9,1xf,29xb,9x0,1x1,14x9',
  },
  {
    name: 'try 4 (stomp f1977, 14.22 px short on the old bank)',
    startFrame: 1629,
    stompFrame: 1977,
    landFrame: 2087,
    inputs: '63x0,40x1,28x0,1x7,7x3,10x1,154x0,1x6,8x2,13xb,8x9,6x0,5x1,4x9,1xf,27xb,13x0,10x9,1hp,3h9,4x9,1xf,33xb,6x0,1x1,19x9',
  },
]

interface TryReplay {
  readonly sim: SimState
  readonly stompAt: number
  readonly landAt: number
  readonly landX: number
  readonly frames: number
}

/** Replay one recorded try through the real `stepSim`, from a fresh sim at the try's start frame. */
function replayTry(rows: readonly string[], t: RecordedTry): TryReplay {
  const sim = createSim(parseLevel(rows), undefined, rules)
  sim.frames = t.startFrame - 1
  const inputs: readonly SimInput[] = decodeInputs(t.inputs)
  let stompAt = -1
  let landAt = -1
  let landX = 0
  for (let i = 0; i < inputs.length; i++) {
    stepSim(sim, inputs[i]!)
    const f = t.startFrame + i
    if (sim.stomped.length > 0 && stompAt < 0) stompAt = f
    const p = sim.player
    // Landed: standing on the bank's top row, his box past the bank's left edge.
    if (landAt < 0 && p.grounded && p.y + p.h === BANK_TOP && p.x + PLAYER_W > C.bank1First * TILE) {
      landAt = f
      landX = p.x
    }
  }
  return { sim, stompAt, landAt, landX, frames: inputs.length }
}

describe('the first gap of 5-4: the far bank one tile closer', () => {
  it('is solid at col 41 rows 36..51; the flag stays at (44,35), the pit is cols 10..40, the won box cols 41..43, the look 10 → 44', () => {
    for (let r = 36; r <= 51; r++) {
      expect(tileAt(map, C.bank1First, r), `bank col 41 row ${r}`).toBe('#')
      expect(tileAt(map, C.bank1First - 1, r), `pit col 40 row ${r}`).toBe('.')
      expect(tileAt(map, C.bank1First + 1, r), `bank col 42 row ${r}`).toBe('#')
    }
    expect([C.bank1First, C.bank1Last, C.pit1First, C.pit1Last]).toEqual([41, 46, 10, 40])
    // The flag and everything else stay.
    expect(tileAt(map, C.checkpoint0.col, C.checkpoint0.row)).toBe('C')
    expect([C.checkpoint0.col, C.checkpoint0.row]).toEqual([44, 35])
    expect(tileAt(map, C.pillar, 36)).toBe('#')
    expect(tileAt(map, C.beetle1.col, C.beetle1.row)).toBe('y')
    expect(tileAt(map, C.windmill.col, C.windmill.row)).toBe('m')
    expect(tileAt(map, C.lamp0.col, C.lamp0.row)).toBe('#')
    // The room's won box covers cols 41..43, and the first sign shows the two-picture move.
    expect(LEVEL_META.echoRooms[0]!.won[0]).toEqual({ col: 41, row: 0, cols: 3, rows: 52 })
    expect(LEVEL_META.echoRooms[0]!.picture).toBe('stompStep')
    // Repair 2's look: from the pit's edge (col 10) to the flag's column (44).
    expect(LEVEL_META.looks[0]).toEqual({ fromCol: 10, showCol: 44 })
  })

  it('replays the second player’s two near misses from 2026-12-29 and both land on the new bank', () => {
    for (const t of RECORDED_TRIES) {
      const r = replayTry(LEVEL_ROWS, t)
      expect(r.stompAt, `${t.name}: the stomp frame`).toBe(t.stompFrame)
      expect(r.landAt, `${t.name}: lands on the bank`).toBe(t.landFrame)
      expect(r.sim.deaths, `${t.name}: no death`).toBe(0)
      const p = r.sim.player
      expect(p.grounded, `${t.name}: standing on the bank`).toBe(true)
      expect(p.y + p.h, `${t.name}: feet on the bank’s top row 36`).toBe(BANK_TOP)
      expect(r.landX + PLAYER_W, `${t.name}: his box past the bank’s left edge (col 41)`).toBeGreaterThan(C.bank1First * TILE)
    }
  })

  it('control: on the old bank (col 42) the same inputs miss and fall past the lip', () => {
    for (const t of RECORDED_TRIES) {
      const r = replayTry(OLD_ROWS, t)
      expect(r.stompAt, `${t.name}: the stomp frame is the same`).toBe(t.stompFrame)
      expect(r.landAt, `${t.name}: no landing on the old bank`).toBe(-1)
      expect(r.sim.player.y + r.sim.player.h, `${t.name}: falling below the bank’s top`).toBeGreaterThan(BANK_TOP)
    }
  })

  it('the far bank is in view at the stomp of both recorded tries at 16:9 and 4:3, with Pip and the beetle in view', () => {
    for (const width of [logicalViewWidth(960, 540), logicalViewWidth(640, 480)]) {
      for (const t of RECORDED_TRIES) {
        const sim = createSim(parseLevel(LEVEL_ROWS), undefined, rules)
        sim.frames = t.startFrame - 1
        const cam = new Camera()
        cam.setViewWidth(width)
        cam.reset()
        const inputs: readonly SimInput[] = decodeInputs(t.inputs)
        let firstBankInView = -1
        let atStomp: { x: number; right: number } | null = null
        for (let i = 0; i < inputs.length; i++) {
          stepSim(sim, inputs[i]!)
          const f = t.startFrame + i
          const p = sim.player
          const look = lookRight(LEVEL_META.looks, p.x)
          cam.update(
            p.x,
            p.y + p.h,
            p.h,
            map.cols * TILE,
            map.rows * TILE,
            p.vx,
            p.grounded,
            1,
            undefined,
            look,
            lookTop(LEVEL_META.looks, p.x),
            look === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
          )
          const right = cam.x + width
          if (firstBankInView < 0 && right > C.bank1First * TILE) firstBankInView = f
          if (f === t.stompFrame) atStomp = { x: cam.x, right }
        }
        expect(atStomp, `${t.name} width ${width}: reached the stomp`).not.toBeNull()
        expect(firstBankInView, `${t.name} width ${width}: the bank is in view before the stomp`).toBeGreaterThan(0)
        expect(firstBankInView, `${t.name} width ${width}: not after the stomp`).toBeLessThanOrEqual(t.stompFrame)
        expect(atStomp!.right, `${t.name} width ${width}: the bank’s left edge in view at the stomp`).toBeGreaterThan(C.bank1First * TILE)
        // Pip and the beetle on the pillar stay in view at the stomp.
        expect(atStomp!.x, `${t.name} width ${width}: Pip in view at the stomp`).toBeLessThanOrEqual(C.pillar * TILE)
        expect(atStomp!.right, `${t.name} width ${width}: the beetle in view at the stomp`).toBeGreaterThanOrEqual((C.pillar + 1) * TILE)
      }
    }
  })
})

/**
 * The conservative right-edge bound of a no-Echo launch: the furthest right Pip's box can be while his
 * feet can still land on the bank's top (y 576). It grants everything the physics can give: full sprint
 * every frame, the held-jump gravity while falling too (the real fall is faster), and COYOTE_F frames of
 * coyote time at full speed for a launch off the wheel or the pillar.
 */
function rightEdgeBound(rightEdge: number, feetY: number, vy0: number, coyoteF: number): number {
  let feet = feetY
  let right = rightEdge
  let vy = 0
  for (let f = 0; f < coyoteF; f++) {
    vy = Math.min(vy + GRAVITY_HELD, MAX_FALL)
    feet += vy
    right += SPRINT_MAX
  }
  vy = vy0
  let best = -Infinity
  for (let f = 0; f < 400; f++) {
    vy = Math.min(vy + GRAVITY_HELD, MAX_FALL)
    feet += vy
    right += SPRINT_MAX
    if (feet <= BANK_TOP) best = Math.max(best, right)
    else if (vy > 0) break
  }
  return best
}

/** The no-Echo launches: the wheel's highest tread and furthest-right edge granted at once, the pillar lip, the beetle's bounce. */
function noEchoBounds(): { readonly wheel: number; readonly pillar: number; readonly beetle: number } {
  const hubX = C.windmill.col * TILE + TILE / 2
  const hubY = C.windmill.row * TILE + TILE / 2
  const wheel = rightEdgeBound(hubX + WINDMILL_RADIUS + WINDMILL_TREAD_W / 2, hubY - WINDMILL_RADIUS, -JUMP_V_SPRINT, COYOTE_F)
  const pillar = rightEdgeBound((C.pillar + 1) * TILE, BANK_TOP, -JUMP_V_SPRINT, COYOTE_F)
  const beetle = rightEdgeBound(C.beetle1.col * TILE + ROYAL_BEETLE_W, C.beetle1.row * TILE, -STOMP_BOUNCE, 0)
  return { wheel, pillar, beetle }
}

/** The same rows with the bank starting at `bankCol` (cols 25..46 cleared, the bank set from `bankCol`), for the control. */
function rowsWithBank(bankCol: number): readonly string[] {
  return LEVEL_ROWS.map((row, r) => {
    if (r < 36 || r > 51) return row
    const cells = row.split('')
    for (let c = C.pillar + 1; c <= C.bank1Last; c++) cells[c] = c >= bankCol ? '#' : '.'
    return cells.join('')
  })
}

interface Launch {
  readonly x: number
  readonly feet: number
  readonly vy: number
  readonly jumpAt: number
}

/** Does this launch (full sprint, jump held, Echo key never pressed) land on a solid top at row 36 past the pillar? */
function launchLands(rows: readonly string[], st: Launch): boolean {
  const launchMap = parseLevel(rows)
  const s = createPlayer(st.x, st.feet - 14, 14)
  s.vx = SPRINT_MAX
  s.meter = METER_MAX
  s.grounded = st.vy === 0
  s.vy = st.vy
  for (let f = 0; f < 240; f++) {
    stepPlayer(s, { left: false, right: true, jump: f >= st.jumpAt, jumpPressed: f === st.jumpAt, sprint: true }, launchMap)
    if (s.grounded && s.y + s.h === BANK_TOP && s.x + PLAYER_W > (C.pillar + 1) * TILE) {
      const col = Math.floor((s.x + PLAYER_W - 0.01) / TILE)
      return isSolid(tileAt(launchMap, col, 36))
    }
    if (s.y + s.h > 700) return false
  }
  return false
}

/** The no-Echo launch sweep: pillar lip, wheel top and beetle bounce, each jumped at every coyote frame. */
function noEchoLaunches(): readonly Launch[] {
  const out: Launch[] = []
  for (let k = 0; k <= COYOTE_F; k++) out.push({ x: (C.pillar + 1) * TILE - PLAYER_W, feet: BANK_TOP, vy: 0, jumpAt: k })
  const hubX = C.windmill.col * TILE + TILE / 2
  const hubY = C.windmill.row * TILE + TILE / 2
  const topY = hubY - WINDMILL_RADIUS
  // The highest tread's box is x hubX ± TREAD_W/2 at the wheel's top; the second start grants its furthest-right edge.
  for (let k = 0; k <= COYOTE_F; k++) out.push({ x: hubX + WINDMILL_TREAD_W / 2 - PLAYER_W, feet: topY, vy: 0, jumpAt: k })
  out.push({ x: hubX + WINDMILL_RADIUS + WINDMILL_TREAD_W / 2 - PLAYER_W, feet: topY, vy: 0, jumpAt: 0 })
  out.push({ x: C.beetle1.col * TILE + ROYAL_BEETLE_W - PLAYER_W, feet: C.beetle1.row * TILE, vy: -STOMP_BOUNCE, jumpAt: 0 })
  return out
}

describe('the gap still cannot be crossed without the Echo', () => {
  it('the conservative right-edge bound of every launch stops at least 54 px short of the bank', () => {
    const b = noEchoBounds()
    const strongest = Math.max(b.wheel, b.pillar, b.beetle)
    const bankLeft = C.bank1First * TILE
    // Measured 2026-12-29: wheel 571, pillar 601, beetle 553 px (the repair's own bound: 574 / 602 / 552).
    expect(b.pillar).toBeGreaterThan(b.wheel)
    expect(b.wheel).toBeGreaterThan(b.beetle)
    expect(bankLeft - strongest, 'the bank lies at least 54 px beyond the strongest bound').toBeGreaterThanOrEqual(54)
    // The closest bank the repair considered (col 40, x 640) leaves at least 38 px beyond the strongest bound.
    expect((C.bank1First - 1) * TILE - strongest).toBeGreaterThanOrEqual(38)
    // And the bank's left edge is solid from its top row down, so a bound below it cannot land.
    expect(tileAt(map, C.bank1First, 36)).toBe('#')
    expect(tileAt(map, C.bank1First, 51)).toBe('#')
  })

  it('the launch sweep finds no way onto the bank, and a control finds a way onto a nearer bank', () => {
    const launches = noEchoLaunches()
    expect(launches.length).toBeGreaterThan(10)
    // The real bank at col 41: no launch lands.
    expect(launches.filter((l) => launchLands(LEVEL_ROWS, l)), 'no no-Echo launch lands on the bank').toEqual([])
    // The control: a bank one tile nearer than the old one (col 35, x 560) is reached by the pillar launch.
    const control = launches.filter((l) => launchLands(rowsWithBank(35), l))
    expect(control.length, 'a nearer bank is reached — the sweep can find a way').toBeGreaterThan(0)
    // The old bank (col 42) is not reached either.
    expect(launches.filter((l) => launchLands(rowsWithBank(C.bank1First + 1), l))).toEqual([])
  })
})
