// Room 4 "The bellows duct": the measurements, in order, each runnable again with vitest:
//   npx vitest run --project fast src/levels/test/test-clockmaker-duct.test.ts
// The model is test-clockmaker-duct.ts over the real stepSim; no file outside these new test files
// is changed. Every probe prints its own numbers; the assertions are the plan's bars.

import { describe, expect, it } from 'vitest'
import { stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { DUCT_CONTROL_LEDGE, DUCT_CONTROL_SPAWN, DUCT_FLOOR_Y, DUCT_LEDGE, DUCT_SHUTTER, DUCT_SLIT, DUCT_SPAWN, DUCT_WALL_X, ductField, framesToNextBlow, IDLE, inBlowWindow, key, startDuctRoom, type DuctLedge } from './test-clockmaker-duct.ts'
import { TILE } from '../../physics/constants.ts'

/** Walk left from the flag on the ledge: touch the lamp, drop off the ledge, run to the wall. */
function walkToWall(sim: SimState, cap = 400): number {
  for (let f = 0; f < cap; f++) {
    const p = sim.player
    if (p.grounded && p.x <= DUCT_WALL_X + 0.01 && sim.lampGhost === 'carried' && Math.abs(p.y + p.h - DUCT_FLOOR_Y) < 0.01) return f
    stepSim(sim, key(-1))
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
  const sim = startDuctRoom({ grown, phase: 180 })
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
    if (leverAt < 0 && ductField(sim).view.leverHeld) leverAt = f
  }
  const view = ductField(sim).view
  return {
    accepted: placedAt >= 0,
    echoX,
    echoY,
    inSlit: echoY >= DUCT_SLIT.y && echoY + 4 <= DUCT_SLIT.y + DUCT_SLIT.h,
    overhang: DUCT_WALL_X - echoX,
    leverHeldAt: leverAt,
    shutterOpen: view.shutterOpen,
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
    const sim = startDuctRoom({ grown, phase: (beat - 1) * 60 - 1 })
    standAt(sim, x, surface)
    if (leverHeld) sim.field.echoes.push({ x: 111.5, y: 124, w: 32, h: 4, life: 240 })
    const jumpFrame = 42 - lead
    let hit = false
    for (let f = 0; f < 70; f++) {
      const input: SimInput = f >= jumpFrame ? key(0, true, f === jumpFrame) : IDLE
      stepSim(sim, input)
      const cf = ductField(sim).view.cycleF
      if (cf >= (beat - 1) * 60 + 42 && cf < (beat - 1) * 60 + 60 && ductField(sim).state.hitBy === 'blow') hit = true
    }
    if (!hit) safe.push(lead)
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

/** Every place Pip can stand, sampled every 8 px: the floor 144..428 and the ledge 288..360. */
function standPlaces(): { x: number; surface: number; where: string }[] {
  const out: { x: number; surface: number; where: string }[] = []
  for (let x = DUCT_WALL_X; x <= 428; x += 8) {
    if (x > DUCT_SHUTTER.x && x < DUCT_SHUTTER.x + DUCT_SHUTTER.w - 1) continue // inside the shut shutter
    out.push({ x, surface: DUCT_FLOOR_Y, where: 'floor' })
  }
  for (let x = DUCT_LEDGE.x; x < DUCT_LEDGE.x + DUCT_LEDGE.w - 4; x += 8) out.push({ x, surface: DUCT_LEDGE.y, where: 'ledge' })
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
  })

  it('also covers the two floor spots inside the shutter, with the lever held (shutter open)', () => {
    for (const grown of [false, true]) {
      for (const x of [384, 392]) {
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
        const sim = startDuctRoom({ grown, phase: 0 })
        standAt(sim, place.x, place.surface)
        let firstHit = -1
        for (let f = 0; f < 960 && firstHit < 0; f++) {
          stepSim(sim, IDLE)
          if (ductField(sim).state.hitBy !== null) firstHit = f + 1
        }
        if (firstHit < 0) bad.push(`${grown ? 'big' : 'small'} ${place.where} x=${place.x}`)
      }
    }
    console.log(`STEP 5 safe-for-two-cycles: ${bad.length === 0 ? 'every place is hit within 2 cycles' : bad.join('; ')}`)
    expect(bad).toEqual([])
  })

  it('first hit is not before 60 frames after entry, nor after a restart', () => {
    for (const grown of [false, true]) {
      const sim = startDuctRoom({ grown })
      let entryHit = -1
      for (let f = 0; f < 200 && entryHit < 0; f++) {
        stepSim(sim, IDLE)
        if (ductField(sim).state.hitBy !== null) entryHit = f + 1
      }
      console.log(`STEP 5 first hit after entry (${grown ? 'big' : 'small'}): frame ${entryHit}`)
      expect(entryHit, 'first hit after entry').toBeGreaterThanOrEqual(60)
    }
    // A restart: small dies on the first hit and respawns at the flag; the next hit comes >= 60 f later.
    const sim = startDuctRoom({})
    let deathF = -1
    let restartHit = -1
    for (let f = 0; f < 400; f++) {
      const before = sim.deaths
      stepSim(sim, IDLE)
      if (deathF < 0 && sim.deaths > before) {
        deathF = f
        continue
      }
      if (deathF >= 0 && ductField(sim).state.hitBy !== null) {
        restartHit = f - deathF
        break
      }
    }
    console.log(`STEP 5 first hit after restart: frame ${restartHit} after the death`)
    expect(restartHit, 'first hit after a restart').toBeGreaterThanOrEqual(60)
  })
})

const PLACE_FRAME = 23
const DODGE_LEAD = 14
const KEY_STAND_X = 420

/** Steering toward a target x: right while the braking distance still stops short of it, else brake. */
function approachDir(p: SimState['player'], target: number): -1 | 0 | 1 {
  const brake = (p.vx * p.vx) / (2 * 0.09375)
  if (p.x + (p.vx > 0 ? brake : 0) < target - 1) return 1
  if (p.x - (p.vx < 0 ? brake : 0) > target + 1) return -1
  return Math.abs(p.vx) > 0.25 ? (p.vx > 0 ? -1 : 1) : 0
}

export interface WayBackState {
  jumpAt: number
  holdUntil: number
  jumpKind: 'none' | 'dodge' | 'key'
}

/** One frame of the way back: run right to the key spot, dodge floor blows, jump onto the key. */
function wayBackInput(sim: SimState, f: number, st: WayBackState): SimInput {
  const p = sim.player
  const v = ductField(sim).view
  const feet = p.y + p.h
  const surface = feet > DUCT_LEDGE.y + DUCT_LEDGE.h ? DUCT_FLOOR_Y : ductField(sim) !== null ? (p.x + 12 > DUCT_LEDGE.x && p.x < DUCT_LEDGE.x + DUCT_LEDGE.w && feet <= DUCT_LEDGE.y + DUCT_LEDGE.h ? DUCT_LEDGE.y : DUCT_FLOOR_Y) : DUCT_FLOOR_Y
  const grounded = p.grounded && Math.abs(feet - surface) < 0.01
  const d = framesToNextBlow(v.cycleF)
  const atKey = Math.abs(p.x - KEY_STAND_X) < 4
  const keyJump = grounded && v.keyOpen && atKey
  const dodge = grounded && d > 0 && d <= DODGE_LEAD && !keyJump
  const dir = keyJump ? 0 : approachDir(p, KEY_STAND_X)
  if (keyJump || dodge) {
    st.jumpAt = f
    st.holdUntil = f + 30
    st.jumpKind = keyJump ? 'key' : 'dodge'
    // The key jump is a normal jump (short airtime: it lands on the key inside the 240-420 window).
    return key(dir, true, true, !keyJump)
  }
  if (f < st.holdUntil) return key(dir, true, false, st.jumpKind === 'dodge')
  return key(dir, false, false, true)
}

interface WayBackResult {
  placedAt: number
  won: boolean
  wonAt: number
  stompF: number
  framesFromPlace: number
  echoAliveAtStomp: boolean
  leverHeldBeforeStomp: boolean
  lampRecalled: boolean
  deaths: number
  hits: number
  blowsAt: string[]
  wonCycleF: number
}

/** Walk to the wall, jump and place at PLACE_FRAME of the jump, then run the way back. */
function runWayBack(o: { grown: boolean; cycleAtJump: number }): WayBackResult {
  const sim = startDuctRoom({ grown: o.grown, phase: 180 })
  walkToWall(sim)
  ductField(sim).startAtPhase(o.cycleAtJump)
  const st: WayBackState = { jumpAt: -1, holdUntil: -1, jumpKind: 'none' }
  let placedAt = -1
  let lampRecalled = false
  let leverHeldBeforeStomp = false
  let echoAliveAtStomp = false
  let prevLeverHeld = false
  let prevInWindow = false
  const blowsAt: string[] = []
  let stompF = -1
  let f = 0
  for (; f < 600 && !sim.goalReached; f++) {
    let input: SimInput
    if (placedAt < 0) {
      input = key(-1, f < 45, f === 0, false, f === PLACE_FRAME)
    } else {
      input = wayBackInput(sim, f, st)
    }
    const deathsBefore = sim.deaths
    stepSim(sim, input)
    const v = ductField(sim).view
    if (placedAt < 0 && sim.field.echoes.length > 0) {
      placedAt = f
      if (sim.lampGhost !== 'out') throw new Error('lamp not out after placing')
    }
    if (placedAt >= 0) {
      if (sim.lampGhost === 'carried' && v.wonF < 0) lampRecalled = true
      if (v.leverHeld) prevLeverHeld = true
      const nowInWindow = inBlowWindow(v.cycleF)
      if (nowInWindow && !prevInWindow) blowsAt.push(`${ductField(sim).state.hitBy ?? 'dodged'}@${f}(cyc${v.cycleF},x${sim.player.x.toFixed(0)})`)
      prevInWindow = nowInWindow
      if (sim.deaths > deathsBefore) blowsAt.push(`death@${f}`)
      if (ductField(sim).state.hitBy !== null) blowsAt.push(`${ductField(sim).state.hitBy}@${f}(cyc${v.cycleF},x${sim.player.x.toFixed(0)})`)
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
    wonAt: ductField(sim).state.wonF,
    wonCycleF: ductField(sim).state.wonF,
    stompF,
    framesFromPlace: sim.goalReached ? f - placedAt : -1,
    echoAliveAtStomp,
    leverHeldBeforeStomp,
    lampRecalled,
    deaths: sim.deaths,
    hits: ductField(sim).state.hitCount,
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
      // Find a start cycle at the jump whose way back meets a blow hit while he is under the ledge.
      let found: { cycleAtJump: number; r: WayBackResult; underAt: string } | null = null
      for (let c0 = 0; c0 < 480 && found === null; c0 += 8) {
        const r = runWayBack({ grown, cycleAtJump: c0 })
        if (!r.won || r.deaths > 0 || r.hits > 0 || r.framesFromPlace >= 240 || !r.echoAliveAtStomp) continue
          const under = r.blowsAt.find((e) => {
          const m = /x(\d+)/.exec(e)
          if (m === null) return false
          const x = Number(m[1])
          return x >= DUCT_LEDGE.x && x <= DUCT_LEDGE.x + DUCT_LEDGE.w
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

type EntrancePlace = { kind: 'jumpAtFlag' | 'jumpAtLamp' | 'jumpOff' | 'jumpOffRight'; frame: number } | { kind: 'walkOff'; frame: number }

/** The entrance player: take the lamp, leave the ghost at the entrance, then try to win from there. */
function runEntrance(o: { grown: boolean; phase: number; ledge: DuctLedge; place: EntrancePlace }): { placed: boolean; leverHeld: boolean; won: boolean } {
  const sim = startDuctRoom({ grown: o.grown, phase: o.phase, ledge: o.ledge })
  const control = o.ledge === 'at-slit'
  const flagX = (control ? DUCT_CONTROL_SPAWN.col : DUCT_SPAWN.col) * TILE
  const ledgeX = control ? DUCT_CONTROL_LEDGE.x : DUCT_LEDGE.x
  const ledgeRight = control ? DUCT_CONTROL_LEDGE.x + DUCT_CONTROL_LEDGE.w : DUCT_LEDGE.x + DUCT_LEDGE.w
  const ledgeTop = control ? DUCT_CONTROL_LEDGE.y : DUCT_LEDGE.y
  const st: WayBackState = { jumpAt: -1, holdUntil: -1, jumpKind: 'none' }
  let mode: 'toLamp' | 'toSpot' | 'jump' | 'walkOff' | 'run' = 'toLamp'
  let jumpAt = -1
  let jumpDir: -1 | 0 | 1 = 0
  let leftLedgeAt = -1
  let placedAt = -1
  let placedBoxInWind = false
  let leverHeld = false
  let framesAfterPlace = 0
  for (let f = 0; f < 1600 && !sim.goalReached; f++) {
    const p = sim.player
    const feet = p.y + p.h
    const onLedge = p.grounded && Math.abs(feet - ledgeTop) < 0.01 && p.x + 12 > ledgeX && p.x < ledgeRight
    let input: SimInput = IDLE
    if (mode === 'toLamp') {
      input = key(control ? 1 : -1)
      if (sim.lampGhost === 'carried') {
        if (o.place.kind === 'jumpAtLamp') {
          mode = 'jump'
          jumpAt = f
          jumpDir = 0
          input = key(0, true, true)
        } else if (o.place.kind === 'jumpAtFlag') {
          mode = 'toSpot'
        } else if (o.place.kind === 'walkOff') {
          mode = 'walkOff'
        } else {
          mode = 'toSpot'
        }
      }
    } else if (mode === 'toSpot') {
      const spot =
        o.place.kind === 'jumpAtFlag'
          ? flagX
          : o.place.kind === 'jumpOff'
            ? ledgeX + 1
            : o.place.kind === 'jumpOffRight'
              ? ledgeRight - 13
              : flagX
      if (Math.abs(p.x - spot) <= 1.5 && onLedge) {
        mode = 'jump'
        jumpAt = f
        jumpDir = o.place.kind === 'jumpOff' ? -1 : o.place.kind === 'jumpOffRight' ? 1 : 0
        input = key(jumpDir, true, true)
      } else {
        input = key(p.x < spot ? 1 : -1)
      }
    } else if (mode === 'jump') {
      if (f - jumpAt === o.place.frame) {
        input = key(jumpDir, true, false, false, true)
        mode = 'run'
      } else {
        input = key(jumpDir, true)
      }
    } else if (mode === 'walkOff') {
      if (leftLedgeAt < 0 && !onLedge && p.x < ledgeX) leftLedgeAt = f
      if (leftLedgeAt >= 0 && f - leftLedgeAt === o.place.frame) {
        input = key(-1, false, false, false, true)
        mode = 'run'
      } else {
        input = key(-1)
      }
    } else {
      input = wayBackInput(sim, f, st)
      framesAfterPlace += 1
    }
    stepSim(sim, input)
    if (placedAt < 0 && sim.deaths > 0) break // died before leaving the entrance ghost: no ghost to judge
    if (placedAt < 0 && sim.field.echoes.length > 0) {
      placedAt = f
      const e = sim.field.echoes[0]!
      placedBoxInWind = e.x + e.w > 16 && e.x < DUCT_WALL_X && e.y + e.h > 112 && e.y < 144
    }
    if (placedAt >= 0) {
      if (ductField(sim).view.leverHeld) leverHeld = true
      // A ghost outside the duct wind zone never moves: it can never reach the lever.
      if (!leverHeld && !placedBoxInWind && framesAfterPlace > 2) break
      if (!leverHeld && placedBoxInWind && framesAfterPlace > 120) break
      if (leverHeld && framesAfterPlace > 1300) break
    }
  }
  return { placed: placedAt >= 0, leverHeld, won: sim.goalReached }
}

function entranceCases(): EntrancePlace[] {
  const cases: EntrancePlace[] = []
  for (let j = 0; j <= 45; j++) cases.push({ kind: 'jumpAtFlag', frame: j })
  for (let j = 0; j <= 45; j++) cases.push({ kind: 'jumpAtLamp', frame: j })
  for (let k = 0; k <= 40; k++) cases.push({ kind: 'walkOff', frame: k })
  for (let j = 0; j <= 45; j++) cases.push({ kind: 'jumpOff', frame: j })
  for (let j = 0; j <= 45; j++) cases.push({ kind: 'jumpOffRight', frame: j })
  return cases
}

describe('step 3: entrance ghost (flag, lamp, walking off, jumping off every frame; 180 start frames; small and big): 0 wins', () => {
  it('control first: with the ledge right at the slit the probe reports wins (48 start phases, both sizes)', () => {
    for (const grown of [false, true]) {
      let wins = 0
      let placed = 0
      let held = 0
      let runs = 0
      for (let phase = 0; phase < 48; phase++) {
        for (const kind of ['jumpAtFlag', 'jumpAtLamp'] as const) {
          for (let j = 0; j <= 45; j++) {
            const r = runEntrance({ grown, phase, ledge: 'at-slit', place: { kind, frame: j } })
            runs += 1
            if (r.placed) placed += 1
            if (r.leverHeld) held += 1
            if (r.won) wins += 1
          }
        }
      }
      console.log(`STEP 3 control (ledge right at the slit, ${grown ? 'big' : 'small'}): ${runs} runs, placed ${placed}, lever held ${held}, WINS ${wins}`)
      expect(wins, `control: the probe must report wins when the ledge is at the slit (${grown ? 'big' : 'small'})`).toBeGreaterThan(0)
    }
  }, 300000)

  for (const grown of [false, true]) {
    it(`the real ledge, ${grown ? 'big' : 'small'}: 0 wins across 180 start frames, flag, lamp, walking off and every jump-off frame`, () => {
      const cases = entranceCases()
      let wins = 0
      let runs = 0
      let placed = 0
      let held = 0
      const winCases: string[] = []
      for (let phase = 0; phase < 180; phase++) {
        for (const place of cases) {
          const r = runEntrance({ grown, phase, ledge: 'normal', place })
          runs += 1
          if (r.placed) placed += 1
          if (r.leverHeld) held += 1
          if (r.won) {
            wins += 1
            if (winCases.length < 10) winCases.push(`phase ${phase} ${place.kind} ${place.frame}`)
          }
        }
      }
      console.log(`STEP 3 real ledge (${grown ? 'big' : 'small'}): ${runs} runs, placed ${placed}, lever held ${held}, WINS ${wins}${winCases.length > 0 ? ' (' + winCases.join(', ') + ')' : ''}`)
      expect(wins, `entrance ghost must never win (${grown ? 'big' : 'small'})`).toBe(0)
    }, 300000)
  }
})

const ACT_CYCLE = 216 // 0.6 s (36 f) after the show starts at cycle 180

interface FullRoomState {
  mode: 'toLamp' | 'toWall' | 'wait' | 'jumpPlace' | 'run'
  jumpAt: number
  holdUntil: number
  jumpDir: -1 | 0 | 1
  kind: 'none' | 'full' | 'key' | 'dodge'
}

/** The whole room from the flag with key presses only: lamp, drop off the ledge, wall, watch the
 * show, act 0.6 s late (cycle 216), place at PLACE_FRAME of the jump, then the way back. */
function fullRoomInput(sim: SimState, f: number, st: FullRoomState): SimInput {
  const p = sim.player
  const v = ductField(sim).view
  const feet = p.y + p.h
  const onLedge = p.grounded && Math.abs(feet - DUCT_LEDGE.y) < 0.01 && p.x + 12 > DUCT_LEDGE.x && p.x < DUCT_LEDGE.x + DUCT_LEDGE.w
  const onFloor = p.grounded && Math.abs(feet - DUCT_FLOOR_Y) < 0.01
  const inJump = f < st.holdUntil
  const d = framesToNextBlow(v.cycleF)
  const startJump = (dir: -1 | 0 | 1, kind: FullRoomState['kind'], hold: number): SimInput => {
    st.holdUntil = f + hold
    st.kind = kind
    st.jumpDir = dir
    return key(dir, true, true)
  }
  // On the ledge, walking left off the edge and falling can carry him over a whole blow window.
  const walkOffCovers = (): boolean => {
    if (d <= 0) return false
    const tLeave = Math.max(0, (p.x - (DUCT_LEDGE.x - 12)) / 2.25)
    return d >= tLeave + 1 && d + 18 <= tLeave + 36
  }
  if (st.mode === 'toLamp') {
    if (sim.lampGhost === 'carried') st.mode = 'toWall'
    else if (inJump) return key(st.jumpDir, true)
    else if (onLedge && d > 0 && d <= DODGE_LEAD && !walkOffCovers()) return startJump(0, 'full', 30)
    else return key(-1)
  }
  if (st.mode === 'toWall') {
    if (onFloor && p.x <= DUCT_WALL_X + 0.01) {
      st.mode = 'wait'
      st.holdUntil = -1
    } else if (inJump) return key(st.jumpDir, true)
    else if ((onLedge || onFloor) && d > 0 && d <= DODGE_LEAD && !(onLedge && walkOffCovers())) return startJump(onLedge ? 0 : -1, 'full', 30)
    else return key(-1)
  }
  if (st.mode === 'wait') {
    if (inJump) return key(st.jumpDir, true)
    if (d > 0 && d <= DODGE_LEAD) return startJump(0, 'full', 30)
    if (v.cycleF === ACT_CYCLE) {
      st.mode = 'jumpPlace'
      st.jumpAt = f
      return startJump(-1, 'full', 45)
    }
    return IDLE
  }
  if (st.mode === 'jumpPlace') {
    if (f - st.jumpAt === PLACE_FRAME) {
      st.mode = 'run'
      st.holdUntil = -1
      return key(-1, true, false, false, true)
    }
    return key(-1, true)
  }
  const atKey = Math.abs(p.x - KEY_STAND_X) < 4
  const keyJump = p.grounded && v.keyOpen && atKey
  const dodge = p.grounded && d > 0 && d <= DODGE_LEAD && !keyJump
  const dir = keyJump ? 0 : approachDir(p, KEY_STAND_X)
  if (keyJump || dodge) return startJump(dir, keyJump ? 'key' : 'dodge', 30)
  if (inJump) return key(dir, true, false, st.kind === 'dodge')
  return key(dir, false, false, true)
}

function runFullRoom(grown: boolean, phase: number): { won: boolean; wonCycleF: number; placedAt: number; placedCycle: number; frames: number; deaths: number; hits: number; fromPlace: number } {
  const sim = startDuctRoom({ grown, phase })
  const st: FullRoomState = { mode: 'toLamp', jumpAt: -1, holdUntil: -1, jumpDir: 0, kind: 'none' }
  let placedAt = -1
  let placedCycle = -1
  let f = 0
  for (; f < 2400 && !sim.goalReached; f++) {
    stepSim(sim, fullRoomInput(sim, f, st))
    if (placedAt < 0 && sim.field.echoes.length > 0) {
      placedAt = f
      placedCycle = ductField(sim).view.cycleF
    }
    if (sim.deaths > 0) break
  }
  return {
    won: sim.goalReached,
    wonCycleF: ductField(sim).state.wonF,
    placedAt,
    placedCycle,
    frames: f,
    deaths: sim.deaths,
    hits: ductField(sim).state.hitCount,
    fromPlace: sim.goalReached ? f - placedAt : -1,
  }
}

describe('step 4: the whole room from the flag, 10 start phases 48 f apart, acting 0.6 s late', () => {
  it('wins at least 8 of 10 phases, small and big, and the placing window is at least 12 frames in a row', () => {
    for (const grown of [false, true]) {
      let wins = 0
      let clean = 0
      const lines: string[] = []
      for (let i = 0; i < 10; i++) {
        const phase = 48 * i
        const r = runFullRoom(grown, phase)
        if (r.won) wins += 1
        if (r.won && r.deaths === 0 && r.hits === 0) clean += 1
        lines.push(`phase ${phase}: won ${r.won} at cycle ${r.wonCycleF}, placed at f ${r.placedAt} (cycle ${r.placedCycle}), ${r.frames} f, deaths ${r.deaths}, hits ${r.hits}, ${r.fromPlace} f after placing`)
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
