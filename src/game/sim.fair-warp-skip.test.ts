import { describe, expect, it } from 'vitest'
import { PLAYER_W } from '../physics/constants.ts'
import { parseLevel, tileAt } from '../physics/tilemap.ts'
import { FAIR_COLS, LEVEL_ROWS } from '../levels/test/test-fair-warp.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { createSim, RESTART_GRACE_F, stepSim, type SimInput, type SimState } from './sim.ts'
import { timedDoorOpen } from './timed-door.ts'

// The fair-warp room's skip-proof sweeps and the restart-vs-twin sweep:
//
//   - the door and the wall cannot be passed with one Echo and no warp (both Echoes used as a
//     ladder do pass the door), and neither gap can be crossed without an Echo — even with run,
//     sprint, a full meter, coyote jumps, going back to earlier parts, or an Echo used as a step;
//   - every state the automatic restart fires on is dead: a twin with the restart disabled cannot
//     reach the room's exit from it in any direction;
//   - the shutter's refused warp and the second gap's Echo crossing behave.

const MAP = parseLevel(LEVEL_ROWS)
const RULES = simRulesFor('test-fair-warp')

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** A sim standing at the start of the room claimed by checkpoint `col` (the state a clear leaves). */
function atRoom(col: number, meter = 0, frame = 0): SimState {
  const sim = createSim(MAP, undefined, RULES)
  const index = sim.checkpoints.findIndex((c) => c.x === col * 16)
  sim.frames = frame
  sim.respawn = { x: sim.checkpoints[index].x, y: sim.checkpoints[index].y }
  sim.checkpoint = sim.checkpoints[index]
  sim.nextCheckpointIndex = Math.min(index + 1, sim.checkpoints.length - 1)
  sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex] ?? null
  sim.player.x = sim.respawn.x
  sim.player.y = sim.respawn.y
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.meter = meter
  sim.echoesLeft = 2
  for (let k = 0; k < 3; k++) stepSim(sim, STILL)
  sim.player.meter = meter
  return sim
}

/**
 * A copy of the sim that shares the immutable parts (map, rules, regions, checkpoints) and copies
 * every mutable one, so a shared start can be replayed for many runs without paying `createSim`
 * again — `createSim` builds the Echo-free regions once and costs about 400 steps.
 */
function cloneSim(sim: SimState): SimState {
  const copy: SimState = {
    ...sim,
    player: { ...sim.player },
    field: { ...sim.field, echoes: sim.field.echoes.map((e) => ({ ...e })) },
    respawn: { ...sim.respawn },
    timedDoors: sim.timedDoors.map((d) => ({ ...d })),
    walls: sim.walls.map((w) => ({ ...w, box: { ...w.box } })),
    switches: {
      switches: sim.switches.switches.map((s) => ({ ...s })),
      doors: sim.switches.doors.map((d) => ({ ...d })),
    },
    solidBoxes: [],
    warpSolids: [],
    platforms: [...sim.platforms],
    nimbus: { ...sim.nimbus },
    powers: structuredClone(sim.powers),
    enemies: structuredClone(sim.enemies),
  }
  return copy
}

/** A copy of the sim with the automatic restart disabled (no regions), for the twin comparison. */
function twin(sim: SimState): SimState {
  const copy = cloneSim(sim)
  ;(copy as { roomRegions: unknown }).roomRegions = null
  return copy
}

const step = (s: SimState, input: Partial<SimInput>): void => stepSim(s, { ...STILL, ...input })
const feet = (s: SimState): number => s.player.y + s.player.h

describe('part (a) door: one Echo and no warp never reaches checkpoint B', () => {
  it('from the ledge, over the top or on an Echo step: the doorway and the stack above it never let Pip reach checkpoint B', () => {
    let tried = 0
    let won = 0
    const wins: string[] = []
    for (const startX of [64, 76, 92, 108, 116]) {
      for (const meter of [0, 112]) {
        // Shared start: run to the take-off spot and stop there, once per (startX, meter).
        const atStart = createSim(MAP, undefined, RULES)
        atStart.player.meter = meter
        let g = 0
        while (atStart.player.x < startX && g++ < 200) step(atStart, { right: true })
        while (atStart.player.vx !== 0 && g++ < 300) step(atStart, {})
        for (let pd = 6; pd <= 40; pd += 3) {
          for (const sprint of [false, true]) {
            for (const second of [0, 1]) {
              const s = cloneSim(atStart)
              step(s, { jump: true, jumpPressed: true, sprint })
              for (let i = 1; i <= pd; i++) step(s, { jump: true, sprint, echoPressed: i === pd })
              g = 0
              while (!s.player.grounded && g++ < 90) step(s, { jump: s.player.vy < 0, sprint })
              if (s.player.onPlatform) {
                step(s, { right: true, sprint, jump: true, jumpPressed: true })
                for (let q = 0; q < 240; q++) {
                  step(s, { right: true, sprint, jump: s.player.vy < 0 })
                  if (s.respawn.x >= FAIR_COLS.checkpointB * 16 || s.deaths > 0) break
                  if (second === 1 && q === 30 && !s.player.grounded) step(s, { right: true, sprint, echoPressed: true })
                }
              } else {
                step(s, { right: true, sprint, jump: true, jumpPressed: true })
                for (let q = 0; q < 120; q++) step(s, { right: true, sprint, jump: s.player.vy < 0 })
              }
              tried++
              if (s.respawn.x >= FAIR_COLS.checkpointB * 16 || s.player.x + PLAYER_W > FAIR_COLS.checkpointB * 16) {
                won++
                if (wins.length < 3) wins.push(`x0=${startX} pd=${pd} sp=${sprint} m=${meter} second=${second}`)
              }
            }
          }
        }
      }
    }
    expect(won, wins.join('; ')).toBe(0)
    expect(tried).toBeGreaterThan(400)
  })

  it('from the switch floor, the door open: one Echo used as a step never lifts Pip back onto the ledge (both Echoes as a ladder do — the warp is the intended route, not the only one)', () => {
    let tried = 0
    let won = 0
    const wins: string[] = []
    for (const meter of [0, 112]) {
      // Shared start: drop off the ledge onto the switch floor and wait for the switch to open the
      // door — the same for every bx, pd and sprint.
      const opened = atRoom(FAIR_COLS.checkpointA, meter)
      let g = 0
      while (!(opened.player.grounded && feet(opened) > 280) && g++ < 400) {
        step(opened, { left: opened.player.x > 30, right: opened.player.x < 20 })
      }
      const door = opened.timedDoors.find((d) => d.switched === true)!
      g = 0
      while (door.openUntil < 0 && g++ < 120) step(opened, { left: opened.player.x > 40, right: opened.player.x < 30 })
      for (let bx = 17; bx <= 60; bx += 2.5) {
        // Walk to the take-off spot and stop: once per bx, shared by every pd and sprint.
        const atSpot = cloneSim(opened)
        g = 0
        while (Math.abs(atSpot.player.x - bx) > 1 && g++ < 200) {
          step(atSpot, { left: atSpot.player.x > bx, right: atSpot.player.x < bx })
        }
        while (atSpot.player.vx !== 0 && g++ < 60) step(atSpot, {})
        for (let pd = 6; pd <= 44; pd += 3) {
          for (const sprint of [false, true]) {
            const s = cloneSim(atSpot)
            step(s, { jump: true, jumpPressed: true, sprint })
            for (let i = 1; i <= pd; i++) step(s, { jump: true, sprint, echoPressed: i === pd })
            g = 0
            while (!s.player.grounded && g++ < 90) step(s, { jump: s.player.vy < 0, sprint })
            if (s.player.onPlatform) {
              step(s, { right: true, sprint, jump: true, jumpPressed: true })
              for (let q = 0; q < 300; q++) {
                step(s, { right: true, sprint, jump: s.player.vy < 0 })
                if (s.respawn.x >= FAIR_COLS.checkpointB * 16 || s.deaths > 0) break
                if (s.player.grounded && feet(s) <= 112.01 && s.player.x + PLAYER_W > FAIR_COLS.ledgeFirst * 16) break
              }
            }
            tried++
            const onLedge = s.player.grounded && feet(s) <= 112.01 && s.player.x + PLAYER_W > FAIR_COLS.ledgeFirst * 16
            if (onLedge || s.respawn.x >= FAIR_COLS.checkpointB * 16) {
              won++
              if (wins.length < 3) wins.push(`bx=${bx} pd=${pd} sp=${sprint} m=${meter} y=${s.player.y.toFixed(1)} x=${s.player.x.toFixed(1)}`)
            }
          }
        }
      }
    }
    expect(won, wins.join('; ')).toBe(0)
    expect(tried).toBeGreaterThan(500)
  })
})

describe('part (b) wall: cannot be passed without the warp', () => {
  it('from the floor left of the wall and from the part (a) ledge, across every wall phase: no jump or Echo step crosses it', { timeout: 30000 }, () => {
    let tried = 0
    let won = 0
    const wins: string[] = []
    const done = (s: SimState): boolean => s.respawn.x >= FAIR_COLS.checkpointC * 16 || s.player.x + PLAYER_W > FAIR_COLS.checkpointC * 16
    for (let phase = 0; phase < 300; phase += 30) {
      for (const sprint of [false, true]) {
        const meter = sprint ? 112 : 0
        // Shared start: stand at checkpoint B on the floor left of the wall.
        const roomStart = atRoom(FAIR_COLS.checkpointB, meter, phase)
        // Shared start per startX: walked to the take-off spot and stopped.
        for (const startX of [500, 520, 536]) {
          const atStart = cloneSim(roomStart)
          let g = 0
          while (atStart.player.x < startX && g++ < 120) step(atStart, { right: true })
          while (atStart.player.vx !== 0 && g++ < 60) step(atStart, {})
          for (let pd = 6; pd <= 40; pd += 3) {
            const s = cloneSim(atStart)
            step(s, { jump: true, jumpPressed: true, sprint })
            for (let i = 1; i <= pd; i++) step(s, { jump: true, sprint, echoPressed: i === pd })
            g = 0
            while (!s.player.grounded && g++ < 90) step(s, { jump: s.player.vy < 0, sprint })
            if (s.player.onPlatform) {
              step(s, { right: true, sprint, jump: true, jumpPressed: true })
              for (let q = 0; q < 300; q++) {
                step(s, { right: true, sprint, jump: s.player.vy < 0 })
                if (s.deaths > 0 || done(s)) break
              }
            }
            tried++
            if (done(s) && s.deaths === 0) {
              won++
              if (wins.length < 3) wins.push(`floor phase=${phase} x0=${startX} pd=${pd} sp=${sprint}`)
            }
          }
        }
        // Shared start: on the part (a) ledge, left of the door, after the drop from checkpoint B.
        const onLedge = cloneSim(roomStart)
        let g = 0
        while (onLedge.player.x < 504 && g++ < 80) step(onLedge, { right: true })
        step(onLedge, { left: true, jump: true, jumpPressed: true })
        g = 0
        while (!(onLedge.player.grounded && feet(onLedge) <= 112.01) && g++ < 120) {
          step(onLedge, { left: true, jump: onLedge.player.vy < 0 })
        }
        if (feet(onLedge) <= 112.01) {
          g = 0
          while (onLedge.player.x > 300 && g++ < 300) step(onLedge, { left: true })
          for (let tx = 440; tx <= 479; tx += 6) {
            // Walk to the take-off column once per tx, shared by both jump timings.
            const atTx = cloneSim(onLedge)
            g = 0
            while (atTx.player.x < tx && g++ < 400) step(atTx, { right: true, sprint })
            for (const jumpAt of [0, 6]) {
              const s = cloneSim(atTx)
              for (let q = 0; q < jumpAt; q++) step(s, { right: true, sprint })
              step(s, { right: true, sprint, jump: true, jumpPressed: true })
              for (let q = 0; q < 300; q++) {
                step(s, { right: true, sprint, jump: s.player.vy < 0 })
                if (s.deaths > 0 || done(s)) break
              }
              tried++
              if (done(s) && s.deaths === 0) {
                won++
                if (wins.length < 3) wins.push(`ledge phase=${phase} tx=${tx} sp=${sprint} ja=${jumpAt}`)
              }
            }
          }
        }
      }
    }
    expect(won, wins.join('; ')).toBe(0)
    expect(tried).toBeGreaterThanOrEqual(900)
  })
})

describe('part (d) gaps: cannot be crossed without an Echo, and the Echo crossing still works', () => {
  const onFarFloor = (s: SimState, farCol: number): boolean =>
    s.player.grounded && s.player.x + PLAYER_W > farCol * 16 && feet(s) <= 48.01 && s.deaths === 0

  it('a full-meter sprint jump, with the body overhang and coyote frames, never reaches the higher far floor of either gap', { timeout: 20000 }, () => {
    let tried = 0
    let won = 0
    for (const gap of [
      { startCol: FAIR_COLS.gapOneFirst - 1, farCol: FAIR_COLS.middleFirst },
      { startCol: FAIR_COLS.gapTwoFirst - 1, farCol: FAIR_COLS.goalSideFirst },
    ]) {
      for (const sprint of [true, false]) {
        // Shared start: the room at checkpoint D; each run sets its own size, spot and speed.
        const room = atRoom(FAIR_COLS.checkpointD, sprint ? 112 : 0)
        for (const h of [14, 26]) {
          for (let off = -3; off <= 2; off += 1.5) {
            const atStart = cloneSim(room)
            atStart.player.h = h
            atStart.power = h === 14 ? 'small' : 'super'
            atStart.player.x = gap.startCol * 16 + off
            atStart.player.y = 9 * 16 - h
            atStart.player.vx = sprint ? 3 : 2.25
            atStart.player.grounded = true
            for (let tk = 0; tk < 70; tk += 4) {
              const s = cloneSim(atStart)
              tried++
              for (let f = 0; f < 220; f++) {
                step(s, { right: true, sprint, jump: f >= tk, jumpPressed: f === tk })
                if (s.deaths > 0 || s.roomRestarts > 0) break
                if (onFarFloor(s, gap.farCol)) {
                  won++
                  break
                }
              }
            }
          }
        }
      }
    }
    expect(won).toBe(0)
    expect(tried).toBeGreaterThan(400)
  })

  it('an Echo placed mid-jump crosses each gap: small Pip, no sprint, a 25-frame pause on the Echo, at least 20 placement frames over every ordinary take-off', { timeout: 30000 }, () => {
    for (const gap of [
      { lipCol: FAIR_COLS.gapOneFirst, farCol: FAIR_COLS.middleFirst },
      { lipCol: FAIR_COLS.gapTwoFirst, farCol: FAIR_COLS.goalSideFirst },
    ]) {
      // Shared start: small Pip on the floor before the gap; the walk to each take-off x is shared
      // by every placement delay.
      const small = atRoom(FAIR_COLS.checkpointD, 0)
      small.power = 'small'
      small.player.h = 14
      small.player.x = gap.lipCol * 16 - 80
      small.player.y = 9 * 16 - 14
      small.player.grounded = true
      for (let tx = gap.lipCol * 16 - 12; tx <= gap.lipCol * 16 + 8; tx += 4) {
        const atTx = cloneSim(small)
        let g = 0
        while (atTx.player.x < tx && g++ < 200) step(atTx, { right: true })
        let window = 0
        for (let pd = 4; pd <= 45; pd++) {
          const s = cloneSim(atTx)
          step(s, { right: true, jump: true, jumpPressed: true })
          // The jump key is released on the placement frame: a player stopping on the Echo.
          for (let i = 1; i <= pd; i++) step(s, { right: true, jump: i < pd, echoPressed: i === pd })
          g = 0
          while (!s.player.grounded && s.deaths === 0 && g++ < 90) step(s, {})
          if (!s.player.onPlatform || s.deaths > 0) continue
          for (let i = 0; i < 25; i++) step(s, {})
          if (!s.player.onPlatform) continue
          const echo = s.field.echoes[s.field.echoes.length - 1]
          g = 0
          while (s.player.x < echo.x + 32 - 3 && s.player.onPlatform && g++ < 60) step(s, { right: true })
          step(s, { right: true, jump: true, jumpPressed: true })
          g = 0
          while (!s.player.grounded && s.deaths === 0 && g++ < 200) step(s, { right: true, jump: s.player.vy < 0 })
          if (onFarFloor(s, gap.farCol)) window++
        }
        expect(window, `gap at col ${gap.lipCol}, take-off x ${tx}`).toBeGreaterThanOrEqual(20)
      }
    }
  })
})

describe('the automatic restart never fires on a state that could still be won', () => {
  it('compares every restarted state with a restart-disabled twin, in all directions: the twin never reaches the room exit', { timeout: 30000 }, () => {
    let restarts = 0
    let premature = 0
    const examples: string[] = []
    const rooms = [
      { col: FAIR_COLS.checkpointA, exitCol: FAIR_COLS.checkpointB },
      { col: FAIR_COLS.checkpointB, exitCol: FAIR_COLS.checkpointC },
      { col: FAIR_COLS.checkpointC, exitCol: FAIR_COLS.checkpointD },
      { col: FAIR_COLS.checkpointD, exitCol: FAIR_COLS.goal },
    ]
    for (const room of rooms) {
      for (const meter of [0, 112]) {
        const roomStart = atRoom(room.col, meter)
        for (const script of ['right', 'left', 'right-left', 'jump-place', 'warp'] as const) {
          for (let variant = 0; variant < 4; variant++) {
            const s = cloneSim(roomStart)
            let phase = 0
            for (let f = 0; f < 700; f++) {
              let input: SimInput = STILL
              const t = f + variant * 7
              if (script === 'right') input = { ...STILL, right: true, sprint: variant % 2 === 0, jump: t % 40 < 25, jumpPressed: t % 40 === 0 }
              if (script === 'left') input = { ...STILL, left: true, sprint: variant % 2 === 0, jump: t % 50 < 20, jumpPressed: t % 50 === 0 }
              if (script === 'right-left') input = { ...STILL, [t % 120 < 70 ? 'right' : 'left']: true, sprint: variant % 2 === 0, jump: t % 37 < 22, jumpPressed: t % 37 === 0 }
              if (script === 'jump-place') {
                input = { ...STILL, right: t % 90 < 40, left: t % 90 >= 70, sprint: variant % 2 === 0, jump: t % 60 < 30, jumpPressed: t % 60 === 0 }
                if (t % 60 === 12) input = { ...input, echoPressed: true }
              }
              if (script === 'warp') {
                input = { ...STILL, right: t % 150 < 60, left: t % 150 >= 110, sprint: variant % 2 === 0, jump: t % 70 < 35, jumpPressed: t % 70 === 0 }
                const hold = t % 70
                if (hold >= 50 && hold < 62) input = { ...input, echoPressed: hold === 50, echoHeldF: hold - 49 }
                if (t % 70 === 5) input = { ...input, echoPressed: true }
              }
              // The restart can only fire with the supply spent and no live Echo, so the state
              // before the step is copied only on those frames.
              const before = s.echoesLeft <= 0 && s.field.echoes.length === 0 ? twin(s) : null
              stepSim(s, input)
              if (s.roomRestarts > phase) {
                phase = s.roomRestarts
                restarts++
                const t0 = twin(before!)
                const beforeRespawnX = before!.respawn.x
                ;(t0 as { roomRegions: unknown }).roomRegions = null
                let wins = false
                for (const dir of ['right', 'left', 'none'] as const) {
                  for (const jumpAt of [0, 12, 30]) {
                    for (const sprint of [false, true]) {
                      const c = twin(t0)
                      const deaths0 = c.deaths
                      for (let q = 0; q < 600 && !wins; q++) {
                        stepSim(c, {
                          ...STILL,
                          right: dir === 'right',
                          left: dir === 'left',
                          sprint,
                          jump: q >= jumpAt && c.player.vy < 0,
                          jumpPressed: q === jumpAt,
                        })
                        if (c.deaths > deaths0) break
                        if (c.respawn.x > beforeRespawnX || c.goalReached || c.player.x + PLAYER_W > room.exitCol * 16) wins = true
                      }
                      if (wins) break
                    }
                    if (wins) break
                  }
                  if (wins) break
                }
                if (wins) {
                  premature++
                  if (examples.length < 3) examples.push(`room=${room.col} m=${meter} script=${script} v=${variant} f=${s.frames}`)
                }
                break
              }
            }
          }
        }
      }
    }
    expect(restarts, 'the sweep must actually trigger restarts').toBeGreaterThan(20)
    expect(premature, examples.join('; ')).toBe(0)
  })

  it('does not restart on a warp arrival that can still finish (coyote jump after the warp)', () => {
    let tried = 0
    let restarted = 0
    let premature = 0
    for (let phase = 0; phase < 300; phase += 30) {
      for (const x0 of [500, 510, 520]) {
        for (const pd of [10, 16, 22]) {
          const s = atRoom(FAIR_COLS.checkpointB, 0, phase)
          s.echoesLeft = 1
          let g = 0
          while (s.player.x < x0 && g++ < 120) step(s, { right: true })
          while (s.player.vx !== 0 && g++ < 60) step(s, {})
          step(s, { jump: true, jumpPressed: true })
          for (let i = 1; i <= pd; i++) step(s, { jump: true, echoPressed: i === pd })
          g = 0
          while (!(s.player.grounded && !s.player.onPlatform) && g++ < 120 && s.deaths === 0) step(s, { left: true })
          if (s.field.echoes.length === 0) continue
          while (s.player.vx !== 0 && g++ < 60) step(s, {})
          for (let i = 1; i <= 12; i++) step(s, { echoPressed: i === 1, echoHeldF: i })
          tried++
          const before = twin(s)
          const t = twin(s)
          ;(t as { roomRegions: unknown }).roomRegions = null
          const play = (c: SimState): 'restart' | 'win' | 'none' => {
            for (let q = 0; q < 200; q++) {
              step(c, { right: true, sprint: true, jump: q < 2 || c.player.vy < 0, jumpPressed: q === 0 })
              if (c.roomRestarts > 0) return 'restart'
              if (c.respawn.x >= FAIR_COLS.checkpointC * 16) return 'win'
            }
            return 'none'
          }
          const a = play(s)
          const b = play(t)
          if (a === 'restart') {
            restarted++
            // The twin, restart disabled, must not win from the same state either.
            if (b === 'win') premature++
          }
          void before
        }
      }
    }
    expect(tried).toBeGreaterThan(50)
    expect(restarted).toBeGreaterThan(0)
    expect(premature).toBe(0)
  })
})

describe('the shutter and the second gap: refused warps and Echo crossings', () => {
  it('sweeps the shutter phase: the warp is refused while shut (NO ROOM, Echo kept), never restarts with a live Echo, and passes while open', () => {
    let refused = 0
    let passed = 0
    for (let phase = 0; phase < 240; phase += 10) {
      // 1036 and 1044 stand before the door (1044 with the platform touching it); 1050 stands in the
      // doorway itself, which only an open door allows, then steps back out.
      for (const standX of [1036, 1044, 1050]) {
        const s = atRoom(FAIR_COLS.checkpointC, 0)
        s.echoesLeft = 1
        const inDoorway = standX > 1044
        let g = 0
        while (s.player.x < Math.min(standX, 1040) && g++ < 200) step(s, { right: true })
        while (s.player.vx !== 0 && g++ < 260) step(s, {})
        if (inDoorway) {
          while (s.frames % 240 !== 0) step(s, {})
          while (s.player.x < standX - 2 && g++ < 400) step(s, { right: true })
          while (s.player.vx !== 0 && g++ < 460) step(s, {})
        } else {
          while (s.player.x < standX && g++ < 400) step(s, { right: true })
          while (s.player.vx !== 0 && g++ < 460) step(s, {})
          while (s.frames % 240 < 150 || s.frames % 240 >= 158) step(s, {})
        }
        step(s, { jump: true, jumpPressed: true })
        for (let i = 1; i <= 7; i++) step(s, { jump: true, echoPressed: i === 7 })
        g = 0
        while (!s.player.grounded && g++ < 90) step(s, { jump: s.player.vy < 0 })
        if (inDoorway) while (s.player.x > 1036 && g++ < 200) step(s, { left: true })
        while (s.frames % 240 !== phase) step(s, {})
        const shutter = s.timedDoors.find((d) => !d.switched)!
        const openAtFire = timedDoorOpen(shutter, s.frames + 12)
        const echo = s.field.echoes[0]
        // Pip's own spot (the middle 12 px of the platform) is what the door can refuse.
        const inDoor = echo !== undefined && echo.x + 10 < shutter.x + shutter.w && echo.x + 22 > shutter.x
        // An Echo with 12 frames or fewer left is gone before the hold fires.
        const echoAlive = echo !== undefined && echo.life > 12
        for (let i = 1; i <= 12; i++) step(s, { echoPressed: i === 1, echoHeldF: i })
        if (s.warpRefused) {
          refused++
          if (echoAlive) {
            // The Echo was alive at the hold: the shutter refused it (shut at the fire, Echo kept).
            expect(inDoor).toBe(true)
            expect(openAtFire).toBe(false)
          }
          for (let q = 0; q < 30; q++) step(s, {})
          expect(s.roomRestarts).toBe(0)
          // The next open window takes the warp through while the Echo is still alive.
          for (let q = 0; q < 240 && !(s.frames % 240 >= 4 && s.frames % 240 < 8); q++) step(s, {})
          if (s.field.echoes.length > 0) {
            for (let i = 1; i <= 12; i++) step(s, { echoPressed: i === 1, echoHeldF: i })
            expect(s.warpRefused).toBe(false)
            passed++
          }
        } else {
          if (inDoor) expect(openAtFire).toBe(true)
          passed++
        }
      }
    }
    expect(refused).toBeGreaterThan(10)
    expect(passed).toBeGreaterThan(10)
  })

  it('sweeps the second gap with an Echo: crosses with the last Echo, or dies and restarts — never a premature restart', () => {
    let crossed = 0
    let died = 0
    let premature = 0
    for (let pd = 12; pd <= 44; pd += 2) {
      for (const sprint of [false, true]) {
        const s = atRoom(FAIR_COLS.checkpointD, 112)
        s.echoesLeft = 1
        s.player.x = FAIR_COLS.gapTwoFirst * 16 - 13
        s.player.y = 9 * 16 - s.player.h
        s.player.vx = sprint ? 3 : 2.25
        s.player.grounded = true
        step(s, { right: true, sprint, jump: true, jumpPressed: true })
        for (let i = 1; i <= pd; i++) step(s, { right: true, sprint, jump: i < pd, echoPressed: i === pd })
        let g = 0
        while (!s.player.grounded && !s.deaths && g++ < 90) step(s, {})
        if (!s.player.onPlatform) {
          for (let q = 0; q < 200 && s.deaths === 0 && s.roomRestarts === 0; q++) step(s, { right: true })
          if (s.deaths > 0) died++
          else if (s.roomRestarts > 0) premature++
          continue
        }
        // Pause 25 frames on the Echo, then jump from its right end.
        for (let q = 0; q < 25 && s.deaths === 0; q++) step(s, {})
        const echo = s.field.echoes[s.field.echoes.length - 1]
        g = 0
        while (s.player.x < echo.x + 32 - 3 && s.player.onPlatform && g++ < 60) step(s, { right: true, sprint })
        step(s, { right: true, sprint, jump: true, jumpPressed: true })
        let restarted = false
        for (let q = 0; q < 140; q++) {
          step(s, { right: true, sprint, jump: s.player.vy < 0 })
          if (s.roomRestarts > 0) {
            restarted = true
            break
          }
          if (s.player.grounded) break
        }
        if (restarted) premature++
        else if (s.player.grounded && s.player.x + PLAYER_W > FAIR_COLS.goalSideFirst * 16 && feet(s) <= 48.01) crossed++
        else if (s.deaths > 0) died++
      }
    }
    expect(crossed).toBeGreaterThanOrEqual(20)
    expect(premature).toBe(0)
  })
})

describe('the restart with Echoes still left: only a floor too deep for all of them', () => {
  it('standing on any floor of any room with one or two Echoes, only the switch floor with one restarts', () => {
    const rooms = [FAIR_COLS.checkpointA, FAIR_COLS.checkpointB, FAIR_COLS.checkpointC, FAIR_COLS.checkpointD]
    const restarted = new Set<string>()
    let stood = 0
    for (const [index, col] of rooms.entries()) {
      const room = atRoom(col)
      // Every floor from this room's checkpoint to the next one (part (a): the switch floor too).
      const first = index === 0 ? 0 : col
      const last = rooms[index + 1] ?? MAP.cols - 1
      for (const echoes of [1, 2]) {
        for (let c = first; c <= last; c++) {
          for (let row = 1; row < MAP.rows; row++) {
            if (tileAt(MAP, c, row) !== '#' || tileAt(MAP, c, row - 1) === '#') continue
            const s = cloneSim(room)
            s.echoesLeft = echoes
            Object.assign(s.player, { x: c * 16 + 2, y: row * 16 - s.player.h, vx: 0, vy: 0 })
            for (let f = 0; f < RESTART_GRACE_F * 2 && s.roomRestarts === 0; f++) step(s, {})
            stood++
            if (s.roomRestarts > 0) restarted.add(`room ${col}, ${echoes} left, floor row ${row}`)
          }
        }
      }
    }
    expect([...restarted]).toEqual([`room ${FAIR_COLS.checkpointA}, 1 left, floor row ${MAP.rows - 1}`])
    expect(stood).toBeGreaterThan(250)
  })
})

describe('the NO ECHOES cue', () => {
  it('shows only when no Echo is alive: holding C to warp to the last Echo is silent and the warp works', () => {
    const s = atRoom(FAIR_COLS.checkpointC, 0)
    s.echoesLeft = 0
    s.field.echoes.push({ x: s.player.x + 30, y: 130, w: 32, h: 4, life: 240 })
    step(s, { echoPressed: true, echoHeldF: 1 })
    expect(s.echoLimitBlocked).toBe(true)
    expect(s.echoLimitRefused).toBe(false)
    expect(s.field.echoes.length).toBe(1)
    for (let i = 2; i <= 12; i++) step(s, { echoHeldF: i })
    expect(s.warpRefused).toBe(false)
    expect(s.field.echoes.length).toBe(0)
    expect(s.echoLimitRefused).toBe(false)
  })

  it('shows when the supply is spent and nothing is alive, and part (c) still never restarts', () => {
    const s = atRoom(FAIR_COLS.checkpointC, 0)
    s.echoesLeft = 0
    step(s, { echoPressed: true, echoHeldF: 1 })
    expect(s.echoLimitBlocked).toBe(true)
    expect(s.echoLimitRefused).toBe(true)
    expect(s.roomRestarts).toBe(0)
    for (let i = 0; i < RESTART_GRACE_F + 5; i++) step(s, {})
    expect(s.roomRestarts).toBe(0)
  })
})
