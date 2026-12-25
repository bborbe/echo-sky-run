// Room 4 "The bellows duct": the measurements, in order, each runnable again with vitest:
//   npx vitest run --project fast src/levels/test/test-clockmaker-duct.test.ts
// They run on the Clockmaker model's own room 4 (clockmaker.ts, clockmaker-field.ts,
// test-clockmaker.level.ts, test-clockmaker-player.ts) over the real stepSim; the sizes are the
// model's constants, nothing is copied here. Every probe prints its own numbers; the assertions are
// the plan's bars.

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { createClockmakerField, type ClockmakerField } from '../../boss/clockmaker-field.ts'
import { CM4_LEDGE, CM4_SHUTTER, CM4_SLIT, CM_FLOOR_Y, CM_ROOM4 } from '../../boss/clockmaker.ts'
import {
  clockmakerField,
  clockmakerRules,
  key,
  room4EntrancePlan,
  room4InBlowWindow,
  room4Plan,
  room4WayBackInput,
  ROOM4_PLACE_FRAME,
  startClockmakerRoom,
  type Room4RunState,
} from './test-clockmaker-player.ts'
import { CLOCKMAKER_ROOMS } from './test-clockmaker.level.ts'

const DUCT_FLOOR_Y = CM_FLOOR_Y
const DUCT_WALL_X = CM4_SLIT.x + CM4_SLIT.w // 144, the wall face and the duct mouth
const IDLE: SimInput = key(0)

/** The control: a deliberately broken map with a ledge right at the slit (x 144..192, top y 137). */
const CONTROL_LEDGE = { x: DUCT_WALL_X, y: 137, w: 48, h: 8 }

/** A field that is the model's room 4 plus the control ledge as a real solid (the broken map). */
function controlField(): ClockmakerField {
  const base = createClockmakerField(4)
  const field: ClockmakerField = {
    ...base,
    state: base.state,
    get view() {
      return base.view
    },
    barrier: () => base.barrier(),
    startAtPhase: (c: number) => base.startAtPhase(c),
    step: (echoes, props) => base.step(echoes, props),
    hits: (px, py, pw, ph, echoes, props) => base.hits(px, py, pw, ph, echoes, props),
    strike: (px, py, pw, ph, falling, echoes, props) => base.strike(px, py, pw, ph, falling, echoes, props),
    respawn: () => base.respawn(),
    defeated: () => base.defeated(),
    key: () => base.key?.() ?? '',
    status: () => base.status(),
    solidsFor: (player, out) => {
      const baseSolids = base.solidsFor
      if (baseSolids !== undefined) baseSolids.call(base, player, out)
      out.push(CONTROL_LEDGE)
    },
  }
  return field
}

function controlSim(grown: boolean, phase: number): SimState {
  const rules = { ...clockmakerRules(4), boss: controlField() }
  const sim = createSim(parseLevel(CLOCKMAKER_ROOMS[4].rows), NO_ASSISTS, rules)
  ;(sim.boss as ClockmakerField).startAtPhase(phase)
  if (grown) {
    const p = sim.player
    p.h = 26
    p.y = sim.respawn.y + 14 - 26
    sim.power = 'super'
  }
  sim.player.meter = 112
  // On the control ledge at the slit with the ghost in hand (the lamp's ghost, already carried).
  sim.lampGhosts[0] = 'carried'
  sim.lampGhost = 'carried'
  sim.echoesLeft = 1
  sim.player.x = DUCT_WALL_X
  sim.player.y = CONTROL_LEDGE.y - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
  return sim
}

/** Walk left from the flag on the ledge: touch the lamp, drop off the ledge, run to the wall. */
function walkToWall(sim: SimState, cap = 400): number {
  for (let f = 0; f < cap; f++) {
    const p = sim.player
    if (p.grounded && p.x <= DUCT_WALL_X + 0.01 && sim.lampGhost === 'carried' && Math.abs(p.y + p.h - DUCT_FLOOR_Y) < 0.01) return f
    stepSim(sim, key(sim.lampGhost === 'carried' ? -1 : 1))
  }
  return -1
}

interface PlaceResult {
  accepted: boolean
  echoX: number
  echoY: number
  inSlit: boolean
  overhang: number
  leverHeldAt: number
  shutterOpen: boolean
  framesToHold: number
}

/** Jump at the wall from frame 0, press the Echo at frame `placeFrame`, then wait for the lever. */
function tryPlace(grown: boolean, sprint: boolean, placeFrame: number): PlaceResult {
  const sim = startClockmakerRoom(4, grown, 180)
  walkToWall(sim)
  let placedAt = -1
  let echoX = 0
  let echoY = 0
  let leverAt = -1
  for (let f = 0; f < 200; f++) {
    const jumping = f < 45
    const input: SimInput = key(-1, jumping, f === 0, sprint, f === placeFrame)
    stepSim(sim, input)
    if (placedAt < 0 && sim.field.echoes.length > 0) {
      placedAt = f
      echoX = sim.field.echoes[0]!.prevX ?? sim.field.echoes[0]!.x
      echoY = sim.field.echoes[0]!.prevY ?? sim.field.echoes[0]!.y
    }
    if (leverAt < 0 && clockmakerField(sim).view.leverHeld) leverAt = f
  }
  const view = clockmakerField(sim).view
  return {
    accepted: placedAt >= 0,
    echoX,
    echoY,
    inSlit: echoY >= CM4_SLIT.y && echoY + 4 <= CM4_SLIT.y + CM4_SLIT.h,
    overhang: DUCT_WALL_X - echoX,
    leverHeldAt: leverAt,
    shutterOpen: view.shutter?.open === true,
    framesToHold: placedAt >= 0 && leverAt >= 0 ? leverAt - placedAt : -1,
  }
}

describe('step 1: placing the ghost 10 px into the slit, the duct wind carries it to the lever', () => {
  it('lists the jump frames that work, small and big, normal and sprint jump', () => {
    for (const grown of [false, true]) {
      for (const sprint of [false, true]) {
        const working: number[] = []
        const accepted: number[] = []
        for (let j = 0; j < 60; j++) {
          const r = tryPlace(grown, sprint, j)
          if (r.accepted) accepted.push(j)
          if (r.accepted && r.inSlit && r.overhang === 10 && r.leverHeldAt >= 0 && r.shutterOpen) working.push(j)
        }
        const runs: string[] = []
        let start = -1
        for (let i = 0; i < working.length; i++) {
          if (start < 0) start = working[i]!
          const next = working[i + 1]
          if (next === undefined || next !== working[i]! + 1) {
            runs.push(start === working[i] ? `${start}` : `${start}..${working[i]}`)
            start = -1
          }
        }
        console.log(`STEP 1 ${grown ? 'big' : 'small'} ${sprint ? 'sprint' : 'normal'} jump: accepted ${accepted.length} frames, working ${working.length} frames: ${runs.join(', ')}`)
        expect(working.length, `${grown ? 'big' : 'small'} ${sprint ? 'sprint' : 'normal'} jump places in the slit and the wind carries it to the lever`).toBeGreaterThan(0)
      }
    }
  })
})

/** Put the player standing at x on the given surface top (192 floor, 64 ledge), grown or small. */
function standAt(sim: SimState, x: number, surface: number): void {
  const p = sim.player
  p.x = x
  p.y = surface - p.h
  p.vx = 0
  p.vy = 0
  p.grounded = true
  p.onPlatform = false
  p.meter = 112
}

interface DodgeResult {
  readonly runs: [number, number][]
  readonly best: number
  readonly bestLead: number
  readonly safe: number[]
}

/** Sweep jump leads (frames before the hit window opens) for one blow from one standing place. */
function sweepDodge(grown: boolean, x: number, surface: number, beat: 1 | 2 | 3, leverHeld = false): DodgeResult {
  const safe: number[] = []
  for (let lead = 1; lead <= 42; lead++) {
    const sim = startClockmakerRoom(4, grown, (beat - 1) * 60 - 1)
    standAt(sim, x, surface)
    if (leverHeld) sim.field.echoes.push({ x: 111.5, y: 124, w: 32, h: 4, life: 240 })
    const jumpFrame = 42 - lead
    const hits0 = clockmakerField(sim).state.hitCount
    for (let f = 0; f < 70; f++) {
      const input: SimInput = f >= jumpFrame ? key(0, true, f === jumpFrame) : IDLE
      stepSim(sim, input)
    }
    if (clockmakerField(sim).state.hitCount === hits0) safe.push(lead)
  }
  const runs: [number, number][] = []
  for (const l of safe) {
    const last = runs[runs.length - 1]
    if (last !== undefined && l === last[1] + 1) last[1] = l
    else runs.push([l, l])
  }
  let best = -1
  let bestLead = -1
  for (const [lo, hi] of runs) {
    for (let l = lo; l <= hi; l++) {
      const m = Math.min(l - lo, hi - l)
      if (m > best) {
        best = m
        bestLead = l
      }
    }
  }
  return { runs, best, bestLead, safe }
}

/** Every place Pip can stand, sampled every 8 px: the floor from the wall to the boss's body, and the ledge. */
function standPlaces(): { x: number; surface: number; where: string }[] {
  const out: { x: number; surface: number; where: string }[] = []
  const bodyLeft = CM_ROOM4.bossX - 16
  for (let x = DUCT_WALL_X; x <= bodyLeft - 12; x += 8) {
    if (x > CM4_SHUTTER.x && x < CM4_SHUTTER.x + CM4_SHUTTER.w - 1) continue // inside the shut shutter
    out.push({ x, surface: DUCT_FLOOR_Y, where: 'floor' })
  }
  for (let x = CM4_LEDGE.x; x < CM4_LEDGE.x + CM4_LEDGE.w - 4; x += 8) out.push({ x, surface: CM4_LEDGE.y, where: 'ledge' })
  return out
}

describe('step 5: every blow dodgeable from every place (8 px, ledge too), no safe place for two cycles, first hit >= 60', () => {
  it('sweeps the jump lead for every blow from every standing place, small and big', () => {
    let worst = 99
    let worstAt = ''
    let count = 0
    const table: string[] = []
    for (const grown of [false, true]) {
      for (const place of standPlaces()) {
        for (const beat of [1, 2, 3] as const) {
          const r = sweepDodge(grown, place.x, place.surface, beat)
          count += 1
          const runs = r.runs.map(([a, b]) => `${a}..${b}`).join(',')
          if (r.best < 8) table.push(`FAIL ${grown ? 'big' : 'small'} ${place.where} x=${place.x} beat ${beat}: safe leads ${runs || 'none'} margin ${r.best}`)
          if (r.best < worst) {
            worst = r.best
            worstAt = `${grown ? 'big' : 'small'} ${place.where} x=${place.x} beat ${beat} leads ${runs}`
          }
        }
      }
    }
    console.log(`STEP 5 dodge: ${count} place/size/blow cases, worst margin ${worst} frames at ${worstAt}`)
    for (const line of table.slice(0, 20)) console.log(line)
    expect(worst, 'every place and blow has a lead with at least 8 frames to spare').toBeGreaterThanOrEqual(8)
  }, 60000)

  it('also covers the two floor spots inside the shutter, with the lever held (shutter open)', () => {
    for (const grown of [false, true]) {
      for (const x of [CM4_SHUTTER.x + 8, CM4_SHUTTER.x + 16]) {
        for (const beat of [1, 2, 3] as const) {
          const r = sweepDodge(grown, x, DUCT_FLOOR_Y, beat, true)
          const runs = r.runs.map(([a, b]) => `${a}..${b}`).join(',')
          console.log(`STEP 5 dodge (shutter open) ${grown ? 'big' : 'small'} x=${x} beat ${beat}: leads ${runs} margin ${r.best}`)
          expect(r.best, `${grown ? 'big' : 'small'} x=${x} beat ${beat}`).toBeGreaterThanOrEqual(8)
        }
      }
    }
  })

  it('no place is safe for two cycles (ledge included), small and big', () => {
    const bad: string[] = []
    for (const grown of [false, true]) {
      for (const place of standPlaces()) {
        const sim = startClockmakerRoom(4, grown, 0)
        standAt(sim, place.x, place.surface)
        let firstHit = -1
        for (let f = 0; f < 960 && firstHit < 0; f++) {
          stepSim(sim, IDLE)
          if (clockmakerField(sim).state.hitCount > 0) firstHit = f + 1
        }
        if (firstHit < 0) bad.push(`${grown ? 'big' : 'small'} ${place.where} x=${place.x}`)
      }
    }
    console.log(`STEP 5 safe-for-two-cycles: ${bad.length === 0 ? 'every place is hit within 2 cycles' : bad.join('; ')}`)
    expect(bad).toEqual([])
  })

  it('first hit is not before 60 frames after entry, nor after a restart', () => {
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(4, grown)
      let entryHit = -1
      for (let f = 0; f < 200 && entryHit < 0; f++) {
        stepSim(sim, IDLE)
        if (clockmakerField(sim).state.hitCount > 0) entryHit = f + 1
      }
      console.log(`STEP 5 first hit after entry (${grown ? 'big' : 'small'}): frame ${entryHit}`)
      expect(entryHit, 'first hit after entry').toBeGreaterThanOrEqual(60)
    }
    // A restart: small dies on the first hit and respawns at the flag; the next hit comes >= 60 f later.
    const sim = startClockmakerRoom(4, false)
    let deathF = -1
    let restartHit = -1
    for (let f = 0; f < 400; f++) {
      const before = sim.deaths
      const hitsBefore = clockmakerField(sim).state.hitCount
      stepSim(sim, IDLE)
      if (deathF < 0 && sim.deaths > before) {
        deathF = f
        continue
      }
      if (deathF >= 0 && clockmakerField(sim).state.hitCount > hitsBefore) {
        restartHit = f - deathF
        break
      }
    }
    console.log(`STEP 5 first hit after restart: frame ${restartHit} after the death`)
    expect(restartHit, 'first hit after a restart').toBeGreaterThanOrEqual(60)
  })
})

interface WayBackResult {
  placedAt: number
  won: boolean
  wonCycleF: number
  stompF: number
  framesFromPlace: number
  echoAliveAtStomp: boolean
  leverHeldBeforeStomp: boolean
  lampRecalled: boolean
  deaths: number
  hits: number
  blowsAt: string[]
}

/** Walk to the wall, jump and place at ROOM4_PLACE_FRAME of the jump, then run the way back. */
function runWayBack(o: { grown: boolean; cycleAtJump: number }): WayBackResult {
  const sim = startClockmakerRoom(4, o.grown, 180)
  walkToWall(sim)
  clockmakerField(sim).startAtPhase(o.cycleAtJump)
  const st: Room4RunState = { jumpAt: -1, holdUntil: -1, jumpDir: 0, kind: 'none' }
  let placedAt = -1
  let lampRecalled = false
  let leverHeldBeforeStomp = false
  let echoAliveAtStomp = false
  let prevLeverHeld = false
  let prevInWindow = false
  let hits = 0
  let stompF = -1
  const blowsAt: string[] = []
  let f = 0
  for (; f < 600 && !sim.goalReached; f++) {
    let input: SimInput
    if (placedAt < 0) {
      input = key(-1, f < 45, f === 0, false, f === ROOM4_PLACE_FRAME)
    } else {
      input = room4WayBackInput(sim, f, st)
    }
    stepSim(sim, input)
    const v = clockmakerField(sim).view
    if (placedAt < 0 && sim.field.echoes.length > 0) {
      placedAt = f
      if (sim.lampGhost !== 'out') throw new Error('lamp not out after placing')
    }
    if (placedAt >= 0) {
      if (sim.lampGhost === 'carried' && v.wonF < 0) lampRecalled = true
      if (v.leverHeld) prevLeverHeld = true
      const nowInWindow = room4InBlowWindow(v.cycleF)
      if (nowInWindow && !prevInWindow) blowsAt.push(`${clockmakerField(sim).state.hitBy ?? 'dodged'}@${f}(cyc${v.cycleF},x${sim.player.x.toFixed(0)})`)
      prevInWindow = nowInWindow
      if (clockmakerField(sim).state.hitBy !== null) {
        hits += 1
        blowsAt.push(`${clockmakerField(sim).state.hitBy}@${f}(cyc${v.cycleF},x${sim.player.x.toFixed(0)})`)
      }
    }
    if (sim.goalReached) {
      stompF = f
      echoAliveAtStomp = sim.field.echoes.length > 0 && (sim.field.echoes[0]?.life ?? 0) > 0
      leverHeldBeforeStomp = prevLeverHeld
      break
    }
  }
  return {
    placedAt,
    won: sim.goalReached,
    wonCycleF: clockmakerField(sim).state.wonF,
    stompF,
    framesFromPlace: sim.goalReached ? f - placedAt : -1,
    echoAliveAtStomp,
    leverHeldBeforeStomp,
    lampRecalled,
    deaths: sim.deaths,
    hits,
    blowsAt,
  }
}

describe('step 2: way back from the wall to the key under the ledge and lamp, ghost lives 240 f', () => {
  it('small and big run from the wall to the key without touching the lamp, ghost still holding', () => {
    for (const grown of [false, true]) {
      const r = runWayBack({ grown, cycleAtJump: 216 })
      console.log(`STEP 2 ${grown ? 'big' : 'small'} way back: placed f=${r.placedAt}, stomped f=${r.stompF} (cycle ${r.wonCycleF}), ${r.framesFromPlace} f after placing, echo alive ${r.echoAliveAtStomp}, lever held ${r.leverHeldBeforeStomp}, lamp recalled ${r.lampRecalled}, deaths ${r.deaths}, hits ${r.hits}, events ${r.blowsAt.join(' ') || 'none'}`)
      expect(r.won, `${grown ? 'big' : 'small'} wins on the way back`).toBe(true)
      expect(r.lampRecalled, 'lamp never touched on the way back').toBe(false)
      expect(r.deaths).toBe(0)
      expect(r.hits).toBe(0)
      expect(r.echoAliveAtStomp, 'the ghost is alive at the stomp').toBe(true)
      expect(r.leverHeldBeforeStomp, 'the lever is held up to the stomp').toBe(true)
      expect(r.framesFromPlace, 'ghost life 240 frames').toBeLessThan(240)
    }
  })

  it('also wins when a floor blow lands right under the ledge and lamp and he jumps over it there', () => {
    for (const grown of [false, true]) {
      let found: { cycleAtJump: number; r: WayBackResult; underAt: string } | null = null
      for (let c0 = 0; c0 < 480 && found === null; c0 += 8) {
        const r = runWayBack({ grown, cycleAtJump: c0 })
        if (!r.won || r.deaths > 0 || r.hits > 0 || r.framesFromPlace >= 240 || !r.echoAliveAtStomp) continue
        const under = r.blowsAt.find((e) => {
          const m = /x(\d+)/.exec(e)
          if (m === null) return false
          const x = Number(m[1])
          return x >= CM4_LEDGE.x && x <= CM4_LEDGE.x + CM4_LEDGE.w
        })
        if (under !== undefined) found = { cycleAtJump: c0, r, underAt: under }
      }
      if (found === null) {
        console.log(`STEP 2 blow-under-ledge ${grown ? 'big' : 'small'}: no cycle found`)
        expect(found, 'a blow lands under the ledge in some start cycle').not.toBeNull()
      } else {
        const r = found.r
        console.log(`STEP 2 blow-under-ledge ${grown ? 'big' : 'small'}: jump at cycle ${found.cycleAtJump}, blow ${found.underAt}, won ${r.won} cycle ${r.wonCycleF}, ${r.framesFromPlace} f after placing, lamp recalled ${r.lampRecalled}, deaths ${r.deaths}, hits ${r.hits}, all events: ${r.blowsAt.join(' ') || 'none'}`)
        expect(r.won).toBe(true)
        expect(r.lampRecalled).toBe(false)
        expect(r.deaths).toBe(0)
        expect(r.hits).toBe(0)
        expect(r.framesFromPlace).toBeLessThan(240)
      }
    }
  })
})

/** The walk-off entrance placement: take the lamp, walk off the ledge, place k frames after leaving. */
function walkOffPlan(frame: number): (sim: SimState, f: number) => SimInput {
  const run: Room4RunState = { jumpAt: -1, holdUntil: -1, jumpDir: 0, kind: 'none' }
  let leftAt = -1
  let placed = false
  return (sim, f) => {
    const p = sim.player
    const onLedge = p.grounded && Math.abs(p.y + p.h - CM4_LEDGE.y) < 0.01 && p.x + 12 > CM4_LEDGE.x && p.x < CM4_LEDGE.x + CM4_LEDGE.w
    if (placed) return room4WayBackInput(sim, f, run)
    if (leftAt < 0 && !onLedge && p.x < CM4_LEDGE.x && sim.lampGhost === 'carried') leftAt = f
    if (leftAt >= 0 && f - leftAt === frame) {
      placed = true
      return key(-1, false, false, false, true)
    }
    return key(-1)
  }
}

/** Run one entrance placement on the model's room and judge it: did the ghost open the shutter, did he win? */
function runEntranceModel(o: { grown: boolean; phase: number; plan: (sim: SimState, f: number) => SimInput }): { placed: boolean; leverHeld: boolean; won: boolean } {
  const sim = startClockmakerRoom(4, o.grown, o.phase)
  let placedAt = -1
  let placedBoxInWind = false
  let leverHeld = false
  let framesAfterPlace = 0
  for (let f = 0; f < 1600 && !sim.goalReached; f++) {
    stepSim(sim, o.plan(sim, f))
    if (placedAt < 0 && sim.deaths > 0) break // died before leaving the entrance ghost: no ghost to judge
    if (placedAt < 0 && sim.field.echoes.length > 0) {
      placedAt = f
      const e = sim.field.echoes[0]!
      placedBoxInWind = e.x + e.w > 16 && e.x < DUCT_WALL_X && e.y + e.h > 112 && e.y < 144
    }
    if (placedAt >= 0) {
      framesAfterPlace += 1
      if (clockmakerField(sim).view.leverHeld) leverHeld = true
      // A ghost outside the duct wind zone never moves: it can never reach the lever.
      if (!leverHeld && !placedBoxInWind && framesAfterPlace > 2) break
      if (!leverHeld && placedBoxInWind && framesAfterPlace > 120) break
      if (leverHeld && framesAfterPlace > 1300) break
    }
  }
  return { placed: placedAt >= 0, leverHeld, won: sim.goalReached }
}

/** The control: the ledge right at the slit, the ghost in hand; jump at the flag and place at jump frame j. */
function runControlEntrance(grown: boolean, phase: number, jumpFrame: number): boolean {
  const sim = controlSim(grown, phase)
  const run: Room4RunState = { jumpAt: -1, holdUntil: -1, jumpDir: 0, kind: 'none' }
  let placedAt = -1
  for (let f = 0; f < 1600 && !sim.goalReached; f++) {
    let input: SimInput
    if (placedAt < 0) {
      if (f <= jumpFrame) input = key(0, true, f === 0, false, f === jumpFrame)
      else input = key(0, true)
    } else input = room4WayBackInput(sim, f, run)
    stepSim(sim, input)
    if (placedAt < 0 && sim.field.echoes.length > 0) placedAt = f
  }
  return sim.goalReached
}

describe('step 3: entrance ghost (flag, lamp, walking off, jumping off every frame; 180 start frames; small and big): 0 wins', () => {
  it('control first: with a ledge right at the slit the probe reports wins (48 start phases, both sizes)', () => {
    for (const grown of [false, true]) {
      let wins = 0
      let runs = 0
      for (let phase = 0; phase < 48; phase++) {
        for (let j = 0; j <= 45; j++) {
          runs += 1
          if (runControlEntrance(grown, phase, j)) wins += 1
        }
      }
      console.log(`STEP 3 control (ledge right at the slit, ${grown ? 'big' : 'small'}): ${runs} runs, WINS ${wins}`)
      expect(wins, `control: the probe must report wins when the ledge is at the slit (${grown ? 'big' : 'small'})`).toBeGreaterThan(0)
    }
  }, 300000)

  for (const grown of [false, true]) {
    it(`the real ledge, ${grown ? 'big' : 'small'}: 0 wins across 180 start frames, flag, lamp, walking off and every jump-off frame`, () => {
      let wins = 0
      let runs = 0
      let placed = 0
      let held = 0
      const winCases: string[] = []
      const judge = (phase: number, name: string, plan: (sim: SimState, f: number) => SimInput): void => {
        const r = runEntranceModel({ grown, phase, plan })
        runs += 1
        if (r.placed) placed += 1
        if (r.leverHeld) held += 1
        if (r.won) {
          wins += 1
          if (winCases.length < 10) winCases.push(`phase ${phase} ${name}`)
        }
      }
      for (let phase = 0; phase < 180; phase++) {
        for (const placeAt of ['flag', 'lamp', 'ledge-edge'] as const) {
          for (let j = 0; j <= 45; j++) {
            judge(phase, `${placeAt} jump ${j}`, room4EntrancePlan({ placeAt, jumpFrame: j, dodges: false }))
          }
        }
        for (let k = 0; k <= 30; k++) judge(phase, `walk-off ${k}`, walkOffPlan(k))
      }
      console.log(`STEP 3 real ledge (${grown ? 'big' : 'small'}): ${runs} runs, placed ${placed}, lever held ${held}, WINS ${wins}${winCases.length > 0 ? ' (' + winCases.join(', ') + ')' : ''}`)
      expect(wins, `entrance ghost must never win (${grown ? 'big' : 'small'})`).toBe(0)
    }, 600000)
  }
})

describe('step 4: the whole room from the flag, 10 start phases 48 f apart, acting 0.6 s late', () => {
  it('wins at least 8 of 10 phases, small and big, and the placing window is at least 12 frames in a row', () => {
    for (const grown of [false, true]) {
      let wins = 0
      let clean = 0
      const lines: string[] = []
      for (let i = 0; i < 10; i++) {
        const phase = 48 * i
        const sim = startClockmakerRoom(4, grown, phase)
        // Phase 0 is a real start phase of the sweep (startClockmakerRoom's 0 means the room's entry
        // cycle 462), so set the clock explicitly for every phase.
        ;(sim.boss as ClockmakerField).startAtPhase(phase)
        const plan = room4Plan({ actAt: 216 })
        let placedAt = -1
        let placedCycle = -1
        let hits = 0
        let f = 0
        for (; f < 2400 && !sim.goalReached && sim.deaths === 0; f++) {
          stepSim(sim, plan(sim, f))
          if (placedAt < 0 && sim.field.echoes.length > 0) {
            placedAt = f
            placedCycle = clockmakerField(sim).view.cycleF
          }
          if (clockmakerField(sim).state.hitBy !== null) hits += 1
        }
        const won = sim.goalReached
        const wonCycleF = clockmakerField(sim).state.wonF
        if (won) wins += 1
        if (won && sim.deaths === 0 && hits === 0) clean += 1
        lines.push(`phase ${phase}: won ${won} at cycle ${wonCycleF}, placed at f ${placedAt} (cycle ${placedCycle}), ${f} f, deaths ${sim.deaths}, hit frames ${hits}, ${won ? f - placedAt : -1} f after placing`)
      }
      console.log(`STEP 4 ${grown ? 'big' : 'small'}: wins ${wins}/10, clean (no death, no hit) ${clean}/10`)
      for (const l of lines) console.log('  ' + l)
      expect(wins, `whole room wins >= 8 of 10 (${grown ? 'big' : 'small'})`).toBeGreaterThanOrEqual(8)
    }
  })

  it('placing window: the normal jump against the wall works on at least 12 frames in a row, small and big', () => {
    for (const grown of [false, true]) {
      const working: number[] = []
      for (let j = 0; j < 60; j++) {
        const r = tryPlace(grown, false, j)
        if (r.accepted && r.inSlit && r.overhang === 10 && r.leverHeldAt >= 0 && r.shutterOpen) working.push(j)
      }
      let best = 0
      let runLen = 0
      for (let i = 0; i < working.length; i++) {
        runLen = i > 0 && working[i] === working[i - 1]! + 1 ? runLen + 1 : 1
        if (runLen > best) best = runLen
      }
      console.log(`STEP 4 placing window (${grown ? 'big' : 'small'}): ${working.length} frames, longest run ${best} (${working[0]}..${working[working.length - 1]})`)
      expect(best, `placing window in a row (${grown ? 'big' : 'small'})`).toBeGreaterThanOrEqual(12)
    }
  })
})
