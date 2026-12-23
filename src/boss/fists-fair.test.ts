// What makes rounds 2 and 3 of FISTS fair, through the real `stepSim`: he never jumps from one place to
// another, everything that hurts was marked on the floor before, every way out of the clap is open, and
// what the player is shown and hears is true.

import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import type { BoxOut } from '../game/props.ts'
import type { Box } from '../physics/collision.ts'
import { NO_INPUT as NO_KEYS } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_ROWS } from '../levels/test/test-fists.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import type { FistsField } from './fists-field.ts'
import {
  FISTS_BETWEEN_F,
  FISTS_CENTER_X,
  FISTS_ECHO_HOLD_F,
  FISTS_FLOOR_Y,
  FISTS_LAMP_DARK_F,
  FISTS_ROOM_LEFT,
  FISTS_ROOM_RIGHT,
  fistsChargeBox,
  fistsDefeated,
  fistsFistBox,
  fistsHarmfulBox,
  fistsLampLit,
} from './fists.ts'

const NO_INPUT: SimInput = { ...NO_KEYS, echoPressed: false }

function room(roundIndex: number, invincible = false): { sim: SimState; field: FistsField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), invincible ? { ...NO_ASSISTS, invincible: true } : NO_ASSISTS, simRulesFor('test-fists'))
  const field = sim.boss as FistsField
  field.entranceStep?.(true)
  if (roundIndex > 0) field.setPhase?.(roundIndex)
  return { sim, field }
}

function put(sim: SimState, middle: number, feet = FISTS_FLOOR_Y): void {
  const p = sim.player
  p.x = middle - 6
  p.y = feet - p.h
  p.vx = 0
  p.vy = 0
  p.grounded = true
  p.onPlatform = false
}

/** Pip falling with his feet `height` px over the floor, one step from landing there. */
function fall(sim: SimState, middle: number, height: number): void {
  put(sim, middle, FISTS_FLOOR_Y - height)
  sim.player.vy = 1.5
  sim.player.grounded = false
}

function leaveEcho(sim: SimState, middle: number, height: number): void {
  sim.field.echoes.push({ x: middle - 16, y: FISTS_FLOOR_Y - height, w: 32, h: 4, life: 240 })
}

/** Step with Pip held on the floor at `middle` until `done`; returns the frames it took. */
function hold(sim: SimState, middle: number, done: () => boolean, max = 600): number {
  for (let i = 1; i <= max; i += 1) {
    stepSim(sim, NO_INPUT)
    if (done()) return i
    put(sim, middle)
  }
  throw new Error('waited in vain')
}

/** Play random keys: he walks, jumps and leaves Echoes, or none with `echoes` 0. Each key is held for a while, as a player does. */
function randomKeys(seed: number, echoes = 0.02): () => SimInput {
  let a = seed
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  let way = 0
  let jump = false
  let f = 0
  return () => {
    if (f % 15 === 0) way = next()
    f += 1
    const now = next() < 0.9 ? jump : !jump
    const input = { ...NO_INPUT, left: way < 0.4, right: way > 0.6, jump: now, jumpPressed: now && !jump, echoPressed: next() < echoes }
    jump = now
    return input
  }
}

/** The lamp hit that ends a round, from its last opening or, in round 1, from the lit lamp. */
function endRound(sim: SimState, field: FistsField): void {
  const state = field.state
  state.hp = 1
  if (state.round === 2) {
    leaveEcho(sim, 140, 60)
    hold(sim, 40, () => state.stage === 'stuck')
  }
  const before = state.round
  fall(sim, FISTS_CENTER_X, 97)
  stepSim(sim, NO_INPUT)
  expect(state.round).toBe(before + 1)
}

describe('he moves, he never jumps from place to place', () => {
  /** The largest step of his body and of a fist between two drawn frames of random play. */
  function largestSteps(index: number): { body: number; fist: number; rounds: Set<number>; stages: Set<string> } {
    let body = 0
    let fist = 0
    const rounds = new Set<number>()
    const stages = new Set<string>()
    for (let seed = 1; seed <= 4; seed += 1) {
      const { sim, field } = room(index)
      const keys = randomKeys(seed * 101 + index, seed % 2 === 0 ? 0 : 0.02)
      let last: number[] | null = null
      for (let f = 0; f < 2500 && !fistsDefeated(field.state); f += 1) {
        const deaths = sim.deaths
        // Now and then the lamp is hit, so that every change after a hit is in the run as well; in the
        // other runs seldom, so that round 1 gets to its attacks.
        if (fistsLampLit(field.state) && f % (seed % 2 === 0 ? 997 : 97) === 96) {
          const lying = field.state.stage === 'lying'
          fall(sim, field.state.bossX, lying ? 50 : 97)
        }
        stepSim(sim, keys())
        rounds.add(field.state.round)
        stages.add(field.state.stage)
        const now: number[] = []
        for (const s of field.status().sprites ?? []) {
          if (s.name === 'fists-body') now.push(s.x, s.x)
          if (s.name === 'fists-fist') now.push(s.x, s.y)
        }
        // A death starts the round over: there he may stand elsewhere at once.
        if (last !== null && sim.deaths === deaths && !fistsDefeated(field.state)) {
          body = Math.max(body, Math.abs(now[0] - last[0]))
          for (let i = 2; i < 6; i += 1) fist = Math.max(fist, Math.abs(now[i] - last[i]))
        }
        last = now
      }
    }
    return { body, fist, rounds, stages }
  }

  it.each([0, 1, 2])('from round index %i on, over random play with hits', (index) => {
    const steps = largestSteps(index)
    expect(steps.body).toBeLessThanOrEqual(4)
    // The rising fist of round 1 is the fastest: 15.3 px, and 1 for its tremble.
    expect(steps.fist).toBeLessThanOrEqual(16.5)
    // The runs went through what they are about.
    expect(steps.rounds.has(index + 1)).toBe(true)
    if (index === 0) expect(steps.rounds.size).toBe(3)
    if (index === 1) for (const s of ['cover', 'clap-announce', 'clap-close', 'pull', 'stuck', 'loose', 'miss']) expect([...steps.stages]).toContain(s)
    if (index === 2) for (const s of ['ready', 'charge-announce', 'charge', 'crash', 'lying', 'getup']) expect([...steps.stages]).toContain(s)
  })

  it('an opening that runs out on either side brings the fists back the short way', () => {
    for (const middle of [140, 244]) {
      const { sim, field } = room(1)
      const state = field.state
      const wait = middle < FISTS_CENTER_X ? 340 : 40
      leaveEcho(sim, middle, 60)
      hold(sim, wait, () => state.stage === 'stuck')
      const box: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
      hold(sim, wait, () => state.stage === 'loose')
      for (const side of [-1, 1] as const) {
        fistsFistBox(state, side, box)
        expect(Math.abs(box.x + 16 - middle), `fist ${side} of an Echo at ${middle}`).toBeLessThan(80)
      }
    }
  })
})

describe('an Echo while he is busy', () => {
  it('left in his way in the middle of a charge trips him there', () => {
    for (const at of [1, 5, 10, 20]) {
      const { sim, field } = room(2)
      const state = field.state
      put(sim, 60)
      hold(sim, 60, () => state.stage === 'charge-announce')
      hold(sim, 340, () => state.stage === 'charge' && state.stageFrame >= at)
      const from = state.bossX
      leaveEcho(sim, 70, 50)
      hold(sim, 340, () => state.stage !== 'charge')
      expect(state.stage, `charge frame ${at}`).toBe('lying')
      expect(state.bossX).toBeLessThan(from)
    }
  })

  it('waits while he gets up, and then he goes for it from the middle', () => {
    const { sim, field } = room(2)
    const state = field.state
    put(sim, 60)
    hold(sim, 60, () => state.stage === 'charge-announce')
    hold(sim, 340, () => state.stage === 'crash')
    leaveEcho(sim, 100, 50)
    hold(sim, 340, () => state.stage === 'charge-announce')
    expect(state.bossX).toBe(FISTS_CENTER_X)
    hold(sim, 340, () => state.stage !== 'charge-announce' && state.stage !== 'charge')
    expect(state.stage).toBe('lying')
  })

  it('does not call the closing fists back', () => {
    const { sim, field } = room(1)
    const state = field.state
    leaveEcho(sim, 140, 60)
    hold(sim, 340, () => state.stage === 'clap-close')
    leaveEcho(sim, 244, 60)
    hold(sim, 340, () => state.stage !== 'clap-close')
    expect(state.stage).toBe('clap-after')
    hold(sim, 340, () => state.stage === 'stuck')
    expect(state.stuckSide).toBe(-1)
  })
})

describe('leaving the clap', () => {
  /** Jump at `middle`, leave an Echo on frame `press`, and `reaction` frames later hold one way. */
  function hurtLeaving(middle: number, press: number, reaction: number, way: -1 | 0 | 1, hop: boolean): boolean {
    const { sim, field } = room(1)
    const state = field.state
    put(sim, middle)
    for (let i = 0; i < 5; i += 1) stepSim(sim, NO_INPUT)
    for (let i = 0; i < 200; i += 1) {
      const p = sim.player
      const go = way !== 0 && i >= press + reaction
      const off = go && hop && p.grounded && p.onPlatform
      stepSim(sim, {
        ...NO_INPUT, left: go && way < 0, right: go && way > 0, jump: i < 45 || off, jumpPressed: i === 0 || off, echoPressed: i === press,
      })
      if (state.damageTaken > 0) return true
      if (i > press + 60 && (state.stage === 'miss' || state.stage === 'pull')) return false
    }
    throw new Error('the clap never came')
  }

  it('is safe with 0 to 30 frames of reaction, inward from everywhere and outward where there is room', () => {
    const hurt: string[] = []
    let tries = 0
    for (const side of [-1, 1] as const) {
      for (const off of [160, 144, 128, 112, 96, 80, 64, 52, 40, 24, 8]) {
        for (const press of [8, 14, 25, 36, 42]) {
          for (const reaction of [0, 10, 20, 30]) {
            for (const hop of [false, true]) {
              for (const way of [-1, 1] as const) {
                // Between the ring and a wall nearer than 112 px there is no floor to stand on.
                if (way === side && off > 112) continue
                tries += 1
                if (hurtLeaving(FISTS_CENTER_X + side * off, press, reaction, way, hop)) hurt.push(`${side * off} ${press}+${reaction} ${way} ${hop}`)
              }
            }
          }
        }
      }
    }
    expect(tries).toBe(1520)
    expect(hurt).toEqual([])
  }, 30_000)

  it('and staying on the Echo is not', () => {
    for (const middle of [60, 140, 244, 324]) expect(hurtLeaving(middle, 25, 0, 0, false)).toBe(true)
  })

  it('his body pushes Pip on, away from the ring; the fists on their way to it do not touch him', () => {
    const { sim, field } = room(1)
    const state = field.state
    leaveEcho(sim, 140, 60)
    hold(sim, 340, () => state.stage === 'clap-announce' && state.stageFrame === 40)
    fall(sim, 170, 50)
    stepSim(sim, NO_INPUT)
    expect(state.clonks).toBe(1)
    expect(sim.player.vx).toBeGreaterThan(0)
    hold(sim, 340, () => state.bumpCooldown === 0)
    const box: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
    fistsFistBox(state, -1, box)
    fall(sim, box.x + 16, FISTS_FLOOR_Y - box.y - 6)
    stepSim(sim, NO_INPUT)
    expect(state.stage).toBe('clap-announce')
    expect(state.clonks).toBe(1)
  })

  it('the closing fists push away from the ring a Pip they cannot hurt', () => {
    for (const side of [-1, 1] as const) {
      const { sim, field } = room(1, true)
      const state = field.state
      leaveEcho(sim, 100, 60)
      hold(sim, 340, () => state.stage === 'clap-close')
      const box: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
      fistsFistBox(state, side, box)
      fall(sim, box.x + 16, FISTS_FLOOR_Y - box.y - 6)
      stepSim(sim, NO_INPUT)
      expect(state.clonks).toBe(1)
      expect(Math.sign(sim.player.vx)).toBe(side)
    }
  })
})

describe('only the marked floor hurts', () => {
  /** What hurts on this frame, as x ranges clipped to the room. */
  function harm(field: FistsField): [number, number][] {
    const state = field.state
    const box: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
    const out: [number, number][] = []
    const add = (): void => {
      out.push([Math.max(FISTS_ROOM_LEFT, box.x), Math.min(FISTS_ROOM_RIGHT, box.x + box.w)])
    }
    if (fistsHarmfulBox(state, box)) add()
    if (state.round === 2 && (state.stage === 'clap-close' || state.stage === 'clap-after')) {
      for (const side of [-1, 1] as const) {
        fistsFistBox(state, side, box)
        add()
      }
    }
    if (fistsChargeBox(state, box)) add()
    if (state.round === 3 && state.crashHarm) out.push([Math.max(FISTS_ROOM_LEFT, state.bossX - 28), Math.min(FISTS_ROOM_RIGHT, state.bossX + 28)])
    return out
  }

  /** Every pixel column under a mark on this frame. */
  function marked(field: FistsField): Uint8Array {
    const cols = new Uint8Array(384)
    for (const s of field.status().sprites ?? []) if (s.name === 'fists-ring') cols.fill(1, Math.floor(s.x), Math.ceil(s.x + s.w))
    return cols
  }

  // Round 1 and a clap at Pip follow him for 24 frames first; the rest is marked for all 75.
  it.each([[0, 30, 30], [1, 50, 75], [2, 75, 75]] as const)('round index %i: under every harmful box, from long before', (index, atPip, atEcho) => {
    let harmful = 0
    let echoAttacks = 0
    for (let seed = 1; seed <= 4; seed += 1) {
      const { sim, field } = room(index, true)
      const state = field.state
      const keys = randomKeys(seed * 31 + index)
      const seen: Uint8Array[] = []
      let long: number = atPip
      for (let f = 0; f < 2500 && state.round === index + 1; f += 1) {
        stepSim(sim, keys())
        if (state.stage === 'clap-announce') long = state.targetEcho === null ? atPip : atEcho
        for (const [from, to] of harm(field)) {
          harmful += 1
          if (state.targetEcho !== null) echoAttacks += 1
          expect(seen.length).toBeGreaterThanOrEqual(long)
          for (const cols of seen.slice(-long)) {
            for (let x = Math.ceil(from); x < Math.floor(to); x += 1) if (cols[x] === 0) throw new Error(`frame ${f} seed ${seed}: x ${x} hurts unmarked (${from}..${to})`)
          }
        }
        seen.push(marked(field))
        if (seen.length > 80) seen.shift()
      }
    }
    expect(harmful).toBeGreaterThan(100)
    if (index === 1) expect(echoAttacks).toBeGreaterThan(20)
  }, 30_000)
})

describe('round 3, close up', () => {
  it('a jump over the lowered head meets nothing, from both sides and at every distance', () => {
    let cleared = 0
    for (const start of [40, 60, 80, 100, 120, 264, 284, 304, 324, 344]) {
      let here = 0
      for (let at = 60; at <= 100; at += 1) {
        for (const way of [0, 1]) {
          const { sim, field } = room(2)
          const state = field.state
          put(sim, start)
          hold(sim, start, () => state.stage === 'charge-announce')
          const toHim = state.chargeDir < 0 ? 1 : -1
          for (let i = 0; i < 160 && state.stage !== 'crash' && state.damageTaken === 0; i += 1) {
            const on = way === 1 && i >= at
            stepSim(sim, { ...NO_INPUT, jump: i >= at, jumpPressed: i === at, right: on && toHim > 0, left: on && toHim < 0 })
            if (state.stage === 'charge' && state.damageTaken === 0) expect(state.clonks, `from ${start}, jump at ${at}`).toBe(0)
            if (state.clonks > 0) break
          }
          if (state.stage === 'crash' && state.damageTaken === 0 && state.clonks === 0) here += 1
        }
      }
      expect(here, `clean jumps from ${start}`).toBeGreaterThanOrEqual(5)
      cleared += here
    }
    expect(cleared).toBeGreaterThan(150)
  }, 30_000)

  it('his dark lamp clangs over himself, not in the empty middle of the room, and not while he runs', () => {
    const drop = (stage: 'crash' | 'charge', over: 'middle' | 'him'): number => {
      const { sim, field } = room(2, true)
      const state = field.state
      hold(sim, 40, () => state.stage === stage && Math.abs(state.bossX - FISTS_CENTER_X) > 60)
      fall(sim, over === 'him' ? state.bossX : FISTS_CENTER_X, 104)
      stepSim(sim, NO_INPUT)
      return state.clangs
    }
    expect(drop('crash', 'middle')).toBe(0)
    expect(drop('crash', 'him')).toBe(1)
    expect(drop('charge', 'middle')).toBe(0)
    expect(drop('charge', 'him')).toBe(0)
  })

  it('while he leans and crouches for the charge, the lamp clangs where it is drawn and the air over it does nothing', () => {
    for (const frame of [10, 40, 70]) {
      const { sim, field } = room(2, true)
      const state = field.state
      hold(sim, 40, () => state.stage === 'charge-announce' && state.stageFrame === frame)
      const drawn = field.status().sprites?.find((s) => s.name === 'fists-lamp-dark')?.y ?? Number.NaN
      expect(FISTS_FLOOR_Y - drawn, `frame ${frame}`).toBeLessThan(103)
      // His feet stay over the lamp after the next step, then they come down into it.
      fall(sim, state.bossX, FISTS_FLOOR_Y - drawn + 4)
      stepSim(sim, NO_INPUT)
      expect([state.clangs, state.clonks], `over the lamp, frame ${frame}`).toEqual([0, 0])
      stepSim(sim, NO_INPUT)
      stepSim(sim, NO_INPUT)
      expect([state.clangs, state.clonks], `on the lamp, frame ${frame}`).toEqual([1, 0])
    }
  })

  it('the frame he trips on still hurts, the next no longer', () => {
    // His front reaches x 100 on the frame he meets the Echo there; before, it stood at 104.
    const { sim, field } = room(2, true)
    const state = field.state
    leaveEcho(sim, 100, 60)
    hold(sim, 97, () => state.stage === 'lying')
    expect(state.damageTaken).toBe(1)
    for (let i = 0; i < 20; i += 1) {
      put(sim, state.bossX)
      stepSim(sim, NO_INPUT)
    }
    expect(state.damageTaken).toBe(1)
  })
})

describe('the step at the hat', () => {
  it('is the near fist alone, 52 px over the floor; Pip falls past the far fist and the Echo', () => {
    for (const side of [-1, 1] as const) {
      const lands = (off: number): number => {
        const { sim, field } = room(1)
        leaveEcho(sim, FISTS_CENTER_X + side * 52, 60)
        hold(sim, FISTS_CENTER_X - side * 150, () => field.state.stage === 'stuck')
        fall(sim, FISTS_CENTER_X + side * off, 62)
        for (let i = 0; i < 80 && !sim.player.grounded; i += 1) stepSim(sim, NO_INPUT)
        return FISTS_FLOOR_Y - sim.player.y - sim.player.h
      }
      expect(lands(46)).toBe(52)
      expect(lands(78)).toBe(0)
      expect(lands(110)).toBe(0)
    }
  })

  it('stands for 240 frames and not one more, with the caught Echo drawn all the time', () => {
    const { sim, field } = room(1)
    const state = field.state
    leaveEcho(sim, 140, 60)
    hold(sim, 40, () => state.stage === 'clap-after')
    const tops: Box[] = []
    let stood = 0
    for (let i = 0; i < 400; i += 1) {
      tops.length = 0
      field.solidTops?.(tops)
      const drawn = (field.status().sprites ?? []).some((s) => s.name === 'echo-platform')
      if (tops.length > 0) stood += 1
      if (tops.length > 0 || state.stage === 'clap-after' || state.stage === 'pull') expect(drawn, `frame ${i} ${state.stage}`).toBe(true)
      else expect(drawn).toBe(false)
      stepSim(sim, NO_INPUT)
      put(sim, 40)
    }
    expect(stood).toBe(240)
    expect(fistsLampLit(state)).toBe(false)
  })
})

describe('what the player is told is true', () => {
  it.each([[1, 'clap-echo'], [2, 'charge-echo']] as const)('round index %i: the clock only while the lamp is dark from a hit, then the missing step', (index, step) => {
    const { sim, field } = room(index)
    const state = field.state
    leaveEcho(sim, 140, 60)
    hold(sim, 340, () => fistsLampLit(state))
    fall(sim, state.bossX, index === 1 ? 97 : 50)
    stepSim(sim, NO_INPUT)
    expect(state.hp).toBe(1)
    const told = (after: number): string | null => {
      hold(sim, 40, () => state.lampDark <= FISTS_LAMP_DARK_F - after && state.bumpCooldown === 0)
      fall(sim, state.bossX + 10, 60)
      stepSim(sim, NO_INPUT)
      return state.lastBump
    }
    expect(told(60)).toBe('lamp-dark')
    expect(told(FISTS_LAMP_DARK_F)).toBe(step)
  })

  it('the lamp sounds when it comes on: in round 1 after its dark time, later with an opening', () => {
    for (const index of [0, 1, 2]) {
      const { sim, field } = room(index, true)
      const state = field.state
      const watcher = new SoundWatcher()
      if (index === 0) state.lampDark = FISTS_LAMP_DARK_F
      const on: number[] = []
      const lit: number[] = []
      for (let i = 0; i < 400; i += 1) {
        if (index > 0 && i === 130) leaveEcho(sim, 140, 60)
        const before = fistsLampLit(state)
        watcher.before(sim, NO_INPUT)
        stepSim(sim, NO_INPUT)
        if (watcher.after(sim, NO_INPUT).includes('fists-lamp-on')) on.push(i)
        if (!before && fistsLampLit(state)) lit.push(i)
        put(sim, 340)
      }
      expect(lit, `round index ${index}`).toHaveLength(1)
      expect(on).toEqual(lit)
    }
  })
})

describe('an Echo left right after the change to a new round', () => {
  it('is looked at 90 frames after the change, and still opens him, also at the walls', () => {
    for (const index of [0, 1]) {
      for (const middle of [32, 140, 244, 352]) {
        for (const wait of [0, 15, 60]) {
          const { sim, field } = room(index)
          const state = field.state
          endRound(sim, field)
          const away = middle < FISTS_CENTER_X ? 340 : 40
          for (let i = 0; i < wait; i += 1) {
            stepSim(sim, NO_INPUT)
            put(sim, away)
          }
          leaveEcho(sim, middle, 50)
          const quiet = hold(sim, away, () => state.stage === 'clap-announce' || state.stage === 'charge-announce')
          expect(wait + quiet, 'the hold').toBe(FISTS_BETWEEN_F + FISTS_ECHO_HOLD_F)
          const announced = hold(sim, away, () => state.stage === 'clap-close' || state.stage === 'charge')
          expect(announced).toBe(75)
          hold(sim, away, () => state.stage === 'miss' || state.stage === 'crash' || fistsLampLit(state))
          expect(fistsLampLit(state), `round ${state.round}, Echo at ${middle} after ${wait}`).toBe(true)
        }
      }
    }
  })
})
