import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, stepSim, type BossSprite, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-fists.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import {
  FISTS_CENTER_X,
  FISTS_ROUND_START_REST_F,
  FISTS_FLOOR_Y,
  FISTS_HINT_AFTER_F,
  FISTS_NEAR_FIST_OFFSET,
  FISTS_ROOM_LEFT,
  FISTS_ROOM_RIGHT,
  fistsLampLit,
} from './fists.ts'
import type { FistsField } from './fists-field.ts'
import { FISTS_BAIT_CLEAR_F, FISTS_LATER_HINT_F, fistsFleeWay, fistsHarmIn } from './fists-hint-show.ts'
import { FISTS_LYING_SPOT_PX, FISTS_MOVE_STEER_PX, FistsMoves, type FistsPath } from './fists-hint.ts'
import { runFistsLaterNovice } from './fists-novice.ts'

const NO_INPUT: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const SIDES = [-1, 1] as const
const LATER = [2, 3] as const
/** The first frame the hint may show on: the rest before the first attack, and then his 8 seconds alone. */
const DUE_F = FISTS_ROUND_START_REST_F + FISTS_LATER_HINT_F + 1

/** The room in a round, Pip standing at `middle`. An `onlooker` cannot be hurt. */
function room(round: 1 | 2 | 3, middle: number, onlooker = false): { sim: SimState; field: FistsField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), { ...NO_ASSISTS, invincible: onlooker }, simRulesFor('test-fists'))
  const field = sim.boss as FistsField
  field.setPhase?.(round - 1)
  put(sim, middle)
  return { sim, field }
}

function put(sim: SimState, middle: number, feet = FISTS_FLOOR_Y): void {
  sim.player.x = middle - 6
  sim.player.y = feet - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
  sim.player.onPlatform = feet < FISTS_FLOOR_Y
}

const sprites = (field: FistsField): readonly BossSprite[] => field.status().sprites ?? []
const find = (field: FistsField, name: string): BossSprite | undefined => sprites(field).find((s) => s.name === name)
const hints = (field: FistsField): BossSprite[] => sprites(field).filter((s) => /^fists-(hint|cap)/.test(s.name))
/** The caps shown, the lit ones with a star. */
const caps = (field: FistsField): string[] =>
  hints(field).filter((s) => s.name.startsWith('fists-cap')).map((s) => s.name.slice(10) + (s.frame === 1 ? '*' : ''))

/** Hold Pip at `middle` until `done`; fails rather than waiting for ever. */
function hold(sim: SimState, middle: number, done: () => boolean, max = 2000): number {
  for (let i = 0; i < max; i += 1) {
    if (done()) return i
    stepSim(sim, NO_INPUT)
    put(sim, middle)
  }
  throw new Error('waited in vain')
}

/** Leave an Echo with its middle at `middle`. */
function leaveEcho(sim: SimState, middle: number, up: number): void {
  sim.field.echoes.push({ x: middle - 16, y: FISTS_FLOOR_Y - up, w: 32, h: 4, life: 240 })
}

/** Play a path from its step `from` on, as the keys a player presses for it; every step must be the path's. */
function play(sim: SimState, path: FistsPath, from: number, input: (f: number) => SimInput): void {
  for (let f = from; f < path.length; f += 1) {
    stepSim(sim, input(f))
    expect(sim.player.x + 6, `middle on step ${f}`).toBe(path.mid[f])
    expect(sim.player.y + sim.player.h, `feet on step ${f}`).toBe(path.feet[f])
  }
}

function leapKeys(sim: SimState, first: boolean, lampX: number): SimInput {
  const to = lampX - (sim.player.x + 6)
  return { ...NO_INPUT, jump: true, jumpPressed: first, right: to > FISTS_MOVE_STEER_PX, left: -to > FISTS_MOVE_STEER_PX }
}

describe('the ways the figure goes in rounds 2 and 3 are real ones', () => {
  it.each([[2, -1], [2, 1], [3, -1], [3, 1]] as const)('round %i, side %i: the bait opens him and hurts nobody, and the second half is a hit', (round, side) => {
    const moves = new FistsMoves()
    const bait = moves.bait(side, round)
    const { sim, field } = room(round, bait.mid[0])
    const state = field.state
    play(sim, bait, 0, (f) => ({
      ...NO_INPUT,
      jump: f >= bait.jumpAt && f <= bait.echoAt,
      jumpPressed: f === bait.jumpAt,
      echoPressed: f === bait.echoAt,
      left: round === 2 && f > bait.echoAt && side < 0,
      right: round === 2 && f > bait.echoAt && side > 0,
    }))
    expect(sim.field.echoes).toHaveLength(1)
    // There he stands, in round 3 on his Echo, and nothing reaches him.
    expect(sim.player.onPlatform).toBe(round === 3)
    for (let i = 0; i < 200 && !fistsLampLit(state); i += 1) stepSim(sim, NO_INPUT)
    expect(fistsLampLit(state)).toBe(true)
    expect(state.damageTaken).toBe(0)
    expect(sim.deaths).toBe(0)

    if (round === 2) {
      const climb = moves.climb(side)
      put(sim, FISTS_CENTER_X + side * FISTS_NEAR_FIST_OFFSET)
      play(sim, climb, climb.jumpAt, (f) =>
        f >= climb.leapAt ? leapKeys(sim, f === climb.leapAt, FISTS_CENTER_X) : { ...NO_INPUT, jump: f < climb.jumpAt + 24, jumpPressed: f === climb.jumpAt },
      )
    } else {
      expect(moves.aimLying(state.bossX, side)).toBe(true)
      put(sim, state.bossX + side * FISTS_LYING_SPOT_PX)
      play(sim, moves.own, 0, (f) => leapKeys(sim, f === 0, state.bossX))
    }
    // The path's last step is the hit, not one before.
    expect(state.hitsLanded).toBe((round - 1) * 2 + 1)
    expect(state.damageTaken).toBe(0)
  })

  it('round 3: wherever he can fall, there is a side to jump from, and that jump lands', () => {
    const moves = new FistsMoves()
    let checked = 0
    for (let echoAt = 32; echoAt <= 352; echoAt += 8) {
      const { sim, field } = room(3, echoAt < FISTS_CENTER_X ? 330 : 50, true)
      leaveEcho(sim, echoAt, 50)
      hold(sim, sim.player.x + 6, () => fistsLampLit(field.state))
      for (const side of SIDES) {
        const from = field.state.bossX + side * FISTS_LYING_SPOT_PX
        if (from < FISTS_ROOM_LEFT + 8 || from > FISTS_ROOM_RIGHT - 8) continue
        expect(moves.aimLying(field.state.bossX, side), `Echo at ${echoAt}, side ${side}`).toBe(true)
        checked += 1
      }
    }
    expect(checked).toBeGreaterThan(60)
  })
})

describe('when the hint of a later round shows', () => {
  it.each(LATER)('round %i: not before he has had 8 seconds from the first attack on, and then soon', (round) => {
    const { sim, field } = room(round, 60, true)
    for (let f = 1; f < DUE_F; f += 1) {
      stepSim(sim, NO_INPUT)
      put(sim, 60)
      expect(hints(field), `frame ${f}`).toEqual([])
    }
    const waited = hold(sim, 60, () => hints(field).length > 0)
    expect(waited).toBeLessThan(120)
  })

  it.each(LATER)('round %i: a death does not start the 8 seconds over, a hit does', (round) => {
    const { sim, field } = room(round, 60, true)
    hold(sim, 60, () => hints(field).length > 0)
    field.respawn()
    expect(hints(field)).toEqual([])
    const quiet = hold(sim, 60, () => hints(field).length > 0)
    expect(quiet).toBeGreaterThanOrEqual(FISTS_HINT_AFTER_F - 1)
    expect(quiet).toBeLessThan(FISTS_HINT_AFTER_F + 120)
    // A hit: he knows the move.
    leaveEcho(sim, 140, 60)
    hold(sim, 340, () => fistsLampLit(field.state))
    sim.player.x = field.state.bossX - 6
    sim.player.y = (round === 2 ? 95 : 145) - sim.player.h
    sim.player.vy = 1.5
    sim.player.grounded = false
    stepSim(sim, NO_INPUT)
    expect(field.state.hp).toBe(1)
    expect(hints(field)).toEqual([])
    expect(hold(sim, 60, () => hints(field).length > 0)).toBeGreaterThanOrEqual(FISTS_LATER_HINT_F)
  })

  it('round 1 keeps its own: no picture of a later round in it, and its first showing is on fight frame 90, also beside the mark', () => {
    const { sim, field } = room(1, FISTS_CENTER_X - 52, true)
    const first = hold(sim, FISTS_CENTER_X - 52, () => {
      expect(find(field, 'fists-cap-left')).toBeUndefined()
      expect(find(field, 'fists-cap-right')).toBeUndefined()
      return find(field, 'fists-hint-mark') !== undefined
    })
    expect(first).toBe(90)
    expect(field.state.frames).toBe(90)
  })
})

describe('the hint of a later round follows what the player has done', () => {
  it.each([[2, -1], [2, 1], [3, -1], [3, 1]] as const)('round %i, side %i: jump, Echo, away, then the way onto him', (round, side) => {
    const { sim, field } = room(round, FISTS_CENTER_X + side * 52, true)
    const state = field.state
    const spot = FISTS_CENTER_X + side * 52
    const out = side < 0 ? 'left' : 'right'
    const toHim = side < 0 ? 'right' : 'left'
    // On the mark with time enough: the jump and nothing else.
    const keys = round === 2 ? ['jump*', 'echo', out] : ['jump*', 'echo']
    hold(sim, spot, () => caps(field).length === keys.length)
    expect(caps(field)).toEqual(keys)
    const mark = find(field, 'fists-hint-mark')
    expect((mark?.x ?? 0) + (mark?.w ?? 0) / 2).toBe(spot)
    for (let i = 0; i < 20; i += 1) stepSim(sim, { ...NO_INPUT, jump: true, jumpPressed: i === 0 })
    expect(caps(field)).toEqual(['echo*'])
    stepSim(sim, { ...NO_INPUT, jump: true, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)
    stepSim(sim, NO_INPUT)
    if (round === 2) {
      // In the clap: in the air only the way; on the floor the jump key and the way together, until he is out.
      expect(caps(field)).toEqual([`${out}*`])
      expect(find(field, 'fists-hint-mark')).toBeUndefined()
      let paired = 0
      for (let i = 0; i < 70; i += 1) {
        stepSim(sim, { ...NO_INPUT, left: side < 0, right: side > 0 })
        if (sim.player.grounded && fistsFleeWay(state, sim.player.x + 6, sim.player.y + sim.player.h) !== 0) {
          expect(caps(field), `step ${i}`).toEqual(['run*'])
          paired += 1
        }
      }
      expect(paired).toBeGreaterThan(0)
      expect(caps(field)).toEqual([])
      expect(fistsFleeWay(state, sim.player.x + 6, FISTS_FLOOR_Y)).toBe(0)
      hold(sim, sim.player.x + 6, () => fistsLampLit(state))
    } else {
      // Down onto the Echo, and there he is told to wait, by the clock and by no key, until he is open.
      let waited = 0
      const before = state.damageTaken
      for (let i = 0; i < 200 && !fistsLampLit(state); i += 1) {
        expect(caps(field), `step ${i}`).toEqual([])
        if (find(field, 'fists-hint-wait') !== undefined) waited += 1
        else expect(sim.player.onPlatform && i > 0 && state.stage === 'charge').toBe(false)
        stepSim(sim, NO_INPUT)
      }
      expect(waited).toBeGreaterThan(60)
      expect(state.damageTaken).toBe(before)
      expect(fistsLampLit(state)).toBe(true)
    }
    if (round === 2) {
      const under = FISTS_CENTER_X + side * FISTS_NEAR_FIST_OFFSET
      put(sim, under)
      stepSim(sim, NO_INPUT)
      expect(caps(field)).toEqual(['jump*', 'leap'])
      expect(find(field, 'fists-arrow-one')).toBeDefined()
      put(sim, under, 140)
      stepSim(sim, NO_INPUT)
      // On the near fist: only the leap, and no arrow asking him up any more.
      expect(caps(field)).toEqual(['jump', 'leap*'])
      expect(find(field, 'fists-arrow-one')).toBeUndefined()
    } else {
      put(sim, state.bossX + side * FISTS_LYING_SPOT_PX)
      stepSim(sim, NO_INPUT)
      expect(caps(field)).toEqual(['leap*'])
      const at = find(field, 'fists-hint-mark')
      expect((at?.x ?? 0) + (at?.w ?? 0) / 2).toBe(state.bossX + side * FISTS_LYING_SPOT_PX)
    }
    // The way in the leap's cap is the way to him.
    expect(find(field, 'fists-cap-leap')?.flip === true).toBe(toHim === 'left')
  })

  it.each(LATER)('round %i: the Echo key on the floor leaves nothing, and shows the jump at once, then the Echo key in the air', (round) => {
    const press = (sim: SimState): void => stepSim(sim, { ...NO_INPUT, echoPressed: true })
    const { sim, field } = room(round, 100, true)
    for (let i = 0; i < 10; i += 1) stepSim(sim, NO_INPUT)
    expect(hints(field)).toEqual([])
    press(sim)
    expect(sim.field.echoes).toHaveLength(0)
    expect(caps(field)).toEqual(['jump*'])
    // It is over his own head, where the Echo would be.
    const cap = find(field, 'fists-cap-jump') as BossSprite
    expect(Math.abs(cap.x + cap.w - 100)).toBeLessThan(10)
    for (let i = 0; i < 12; i += 1) stepSim(sim, { ...NO_INPUT, jump: true, jumpPressed: i === 0 })
    expect(caps(field)).toEqual(['echo*'])
    stepSim(sim, { ...NO_INPUT, jump: true, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)
    expect(caps(field)).not.toContain('jump*')

    // Against a wall no Echo fits: the way off it. In the last moment before he is struck: the way out.
    const wall = room(round, 22, true)
    stepSim(wall.sim, NO_INPUT)
    press(wall.sim)
    expect(caps(wall.field)).toEqual(['right*'])
    const late = room(round, 100, true)
    hold(late.sim, 100, () => late.field.state.stage.endsWith('announce') && late.field.state.stageFrame > 50)
    press(late.sim)
    expect(caps(late.field)).toEqual([round === 2 ? 'run*' : 'jump*'])
    if (round === 2) {
      // Out of the closing fists the pair, the jump key beside the way; the walk off a wall stays the way alone.
      expect(find(late.field, 'fists-cap-run')?.flip).toBe(true)
      expect(find(wall.field, 'fists-cap-run')).toBeUndefined()
    }
  })

  it('in round 1, whose hint is up long before, the Echo key on the floor changes nothing', () => {
    const { sim, field } = room(1, 100, true)
    stepSim(sim, { ...NO_INPUT, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(0)
    expect(hints(field)).toEqual([])
  })

  it('never asks for an Echo against a wall, where the game refuses one', () => {
    for (const round of LATER) {
      for (const [middle, off] of [[22, 'right'], [362, 'left']] as const) {
        const { sim, field } = room(round, middle, true)
        let asked = 0
        for (let f = 0; f < 1500; f += 1) {
          // Hopping on the spot, so that he is in the air half the time.
          stepSim(sim, { ...NO_INPUT, jump: true, jumpPressed: sim.player.grounded })
          const lit = caps(field).filter((c) => c.endsWith('*'))
          if (sim.player.grounded || hints(field).length === 0 || find(field, 'fists-hint-mark') !== undefined) continue
          expect(lit, `round ${round}, Pip at ${middle}, frame ${f}`).toEqual([`${off}*`])
          asked += 1
        }
        expect(asked).toBeGreaterThan(100)
      }
    }
  })
})

describe('the way out it shows is one', () => {
  it('leaves a Pip alone who stands on the very edge of a low Echo, where the charge cannot hurt him', () => {
    const { sim, field } = room(3, 96)
    hold(sim, 96, () => field.state.stage === 'charge-announce')
    leaveEcho(sim, 96, 20)
    stepSim(sim, NO_INPUT)
    expect(field.state.targetEcho).not.toBeNull()
    for (const off of [-21, -17, 0, 17, 21]) {
      expect(fistsFleeWay(field.state, 96 + off, FISTS_FLOOR_Y - 20), `${off} px off its middle`).toBe(0)
    }
    // A step further towards the Baron he is off it, and has to go.
    expect(fistsFleeWay(field.state, 96 + 23, FISTS_FLOOR_Y - 20)).not.toBe(0)
  })

  it('round 2: from anywhere in the clap, 25 frames late, along the lit key — also next to a wall', () => {
    let fled = 0
    for (let echoAt = 32; echoAt <= 352; echoAt += 16) {
      for (let off = -44; off <= 44; off += 11) {
        const middle = echoAt + off
        if (middle < FISTS_ROOM_LEFT + 6 || middle > FISTS_ROOM_RIGHT - 6) continue
        const { sim, field } = room(2, 192, true)
        hold(sim, 192, () => field.state.stage === 'cover' && field.state.roundRest === 0 || field.state.frames > 100)
        leaveEcho(sim, echoAt, 60)
        put(sim, middle)
        for (let i = 0; i < 25; i += 1) stepSim(sim, NO_INPUT)
        for (let i = 0; i < 70; i += 1) {
          const way = fistsFleeWay(field.state, sim.player.x + 6, sim.player.y + sim.player.h)
          if (way !== 0) fled += 1
          stepSim(sim, { ...NO_INPUT, left: way < 0, right: way > 0 })
        }
        expect(field.state.damageTaken, `Echo at ${echoAt}, Pip at ${middle}`).toBe(0)
        expect(['pull', 'stuck']).toContain(field.state.stage)
      }
    }
    expect(fled).toBeGreaterThan(1000)
  })

  it('round 2: between the closing fists the jump key and the way are drawn together, and only the jump with the way leaves', () => {
    // The report's spot: Pip on the floor under the Echo he left low above him; the clap closes at his
    // height, and the lone ">" walked him right into the closing fist.
    const out = (keys: 'walk' | 'jump'): number => {
      const { sim, field } = room(2, 192, true)
      // The 8 seconds alone pass, so the hint is due; then the Echo low above him and the clap at it,
      // 10 frames before it closes — too late to walk out, the moment the report's player acted on the ">".
      hold(sim, 192, () => hints(field).length > 0, 4000)
      leaveEcho(sim, 192, 20)
      hold(sim, 192, () => field.state.stage === 'clap-announce' && field.state.stageFrame >= 65 && fistsFleeWay(field.state, sim.player.x + 6, FISTS_FLOOR_Y) !== 0, 400)
      expect(sim.field.echoes).toHaveLength(1)
      const before = field.state.damageTaken
      const way = fistsFleeWay(field.state, sim.player.x + 6, FISTS_FLOOR_Y)
      expect(way).not.toBe(0)
      // The pair is drawn — the way's cap over him and the jump cap beside it — and no lone direction cap.
      expect(caps(field)).toEqual(['run*'])
      expect(find(field, 'fists-cap-run')?.flip === true).toBe(way < 0)
      expect(find(field, 'fists-cap-left')).toBeUndefined()
      expect(find(field, 'fists-cap-right')).toBeUndefined()
      for (let i = 0; i < 30; i += 1) {
        const step = fistsFleeWay(field.state, sim.player.x + 6, sim.player.y + sim.player.h)
        stepSim(sim, {
          ...NO_INPUT,
          left: step < 0,
          right: step > 0,
          jump: keys === 'jump',
          jumpPressed: keys === 'jump' && i === 0,
        })
      }
      return field.state.damageTaken - before
    }
    expect(out('jump')).toBe(0)
    expect(out('walk')).toBeGreaterThan(0)
  })

  it('round 3: from the Echo he has just left, wherever that is', () => {
    let fled = 0
    for (let echoAt = 32; echoAt <= 352; echoAt += 8) {
      const { sim, field } = room(3, 192, true)
      hold(sim, 192, () => field.state.frames > 100)
      leaveEcho(sim, echoAt, 60)
      put(sim, echoAt)
      for (let i = 0; i < 25; i += 1) stepSim(sim, NO_INPUT)
      for (let i = 0; i < 160 && !fistsLampLit(field.state); i += 1) {
        const way = fistsFleeWay(field.state, sim.player.x + 6, sim.player.y + sim.player.h)
        if (way !== 0) fled += 1
        stepSim(sim, { ...NO_INPUT, left: way < 0, right: way > 0 })
      }
      expect(field.state.damageTaken, `Echo at ${echoAt}`).toBe(0)
      expect(fistsLampLit(field.state)).toBe(true)
    }
    expect(fled).toBeGreaterThan(100)
  })

  it.each([0, 25])('round 3: from anywhere on the floor, wherever the Echo is, %i frames late', (late) => {
    const hurt: string[] = []
    let tries = 0
    for (let echoAt = 32; echoAt <= 352; echoAt += 16) {
      for (let middle = 22; middle <= 362; middle += 10) {
        const { sim, field } = room(3, middle, true)
        leaveEcho(sim, echoAt, 60)
        for (let i = 0; i < 160 && !fistsLampLit(field.state); i += 1) {
          const way = i < late ? 0 : fistsFleeWay(field.state, sim.player.x + 6, sim.player.y + sim.player.h)
          stepSim(sim, { ...NO_INPUT, left: way < 0, right: way > 0 })
        }
        expect(fistsLampLit(field.state)).toBe(true)
        tries += 1
        if (field.state.damageTaken > 0) hurt.push(`Echo ${echoAt}, Pip ${middle}`)
      }
    }
    expect(tries).toBe(21 * 35)
    expect(hurt).toEqual([])
  }, 30_000)

  it.each([-1, 1] as const)('round 3, side %i: a low Echo left beside his middle does not end with no key and a hit', (side) => {
    for (const [off, steer] of [[22, 18], [16, 12]] as const) {
      const start = FISTS_CENTER_X + side * off
      const { sim, field } = room(3, start, true)
      hold(sim, start, () => hints(field).length > 0)
      const before = field.state.damageTaken
      let told = 0
      let stood = 0
      for (let i = 0; i < 260 && !fistsLampLit(field.state); i += 1) {
        // A short hop towards him, the Echo on the way up; from then on only the lit way.
        const out = i > 30 && caps(field).includes(side < 0 ? 'left*' : 'right*')
        if (out) told += 1
        if (i > 30 && find(field, 'fists-hint-wait') !== undefined) stood += 1
        const to = i < steer ? -side : out ? side : 0
        stepSim(sim, { ...NO_INPUT, jump: i < 12, jumpPressed: i === 0, echoPressed: i === 8, left: to < 0, right: to > 0 })
      }
      expect(fistsLampLit(field.state)).toBe(true)
      // He is told a way, or he stands on the Echo, where he needs none.
      expect(told + stood, `from ${start}`).toBeGreaterThan(0)
      expect(field.state.damageTaken, `from ${start}`).toBe(before)
    }
  })

  it('round 3: on an Echo that goes before he gets there, he is sent away, not told to wait', () => {
    for (const [life, sign] of [[240, 'wait'], [60, 'way']] as const) {
      const { sim, field } = room(3, 100, true)
      hold(sim, 100, () => hints(field).length > 0)
      hold(sim, 100, () => field.state.stage === 'ready')
      leaveEcho(sim, 100, 30)
      sim.field.echoes[0].life = life
      put(sim, 100, FISTS_FLOOR_Y - 30)
      for (let i = 0; i < 10; i += 1) stepSim(sim, NO_INPUT)
      expect(sim.player.onPlatform).toBe(true)
      expect(find(field, 'fists-hint-wait') !== undefined, `life ${life}`).toBe(sign === 'wait')
      expect(caps(field).length, `life ${life}`).toBe(sign === 'wait' ? 0 : 1)
    }
  })

  it('invites nobody onto a mark that is struck before he can have left the Echo', () => {
    let shown = 0
    for (const round of LATER) {
      for (let middle = 24; middle <= 360; middle += 24) {
        const { sim, field } = room(round, middle, true)
        const spot = FISTS_CENTER_X + (middle < FISTS_CENTER_X ? -52 : 52)
        for (let f = 0; f < 1500; f += 1) {
          stepSim(sim, NO_INPUT)
          put(sim, middle)
          if (find(field, 'fists-hint-mark') === undefined) continue
          shown += 1
          const over = sprites(field).some((s) => s.name === 'fists-ring' && s.x < spot + 6 && s.x + s.w > spot - 6)
          if (over) expect(fistsHarmIn(field.state), `round ${round}, Pip at ${middle}, frame ${f}`).toBeGreaterThanOrEqual(FISTS_BAIT_CLEAR_F)
        }
      }
    }
    expect(shown).toBeGreaterThan(3000)
  })
})

describe('reduced motion', () => {
  it.each(LATER)('round %i: still pictures, all keys plain, nothing left out', (round) => {
    const { sim, field } = room(round, 60, true)
    field.setReducedMotion(true)
    hold(sim, 60, () => find(field, 'fists-hint-mark') !== undefined)
    // The pale card behind it gives way in round 3 while he walks past with his face there; the signs stay.
    const signs = (): string => JSON.stringify(hints(field).filter((h) => round === 2 || h.name !== 'fists-hint-card'))
    const still = signs()
    let same = 0
    for (let i = 0; i < 200; i += 1) {
      stepSim(sim, NO_INPUT)
      put(sim, 60)
      if (find(field, 'fists-hint-mark') === undefined) continue
      expect(signs(), `step ${i}`).toBe(still)
      same += 1
    }
    expect(same).toBeGreaterThan(50)
    const shown: BossSprite[] = JSON.parse(still)
    const names = shown.map((s) => s.name)
    expect(names.filter((n) => n === 'fists-hint-pip')).toHaveLength(2)
    // Round 2: away from the Echo. Round 3: the second figure stands on it, under the clock.
    expect(names).toContain(round === 2 ? 'fists-hint-echo' : 'fists-hint-wait')
    expect(names.filter((n) => n.startsWith('fists-cap'))).toEqual(['fists-cap-jump', 'fists-cap-echo', ...(round === 2 ? ['fists-cap-left'] : [])])
    for (const s of shown) if (s.name.startsWith('fists-cap')) expect(s.frame).toBe(2)
  })
})

describe('a player who knows only what the hint shows', () => {
  const starts = LATER.flatMap((round) => [32, 100, 270, 340].map((startX) => [round, startX] as const))
  it.each(starts)('round %i, from %i: lands a hit within 15 seconds of its coming up in at least nine runs of ten, and does not die of it', (round, startX) => {
    let hits = 0
    let deaths = 0
    for (let seed = 1; seed <= 20; seed += 1) {
      const run = runFistsLaterNovice(round, { seed, dodges: seed % 2 === 0, startX })
      expect(run.hintFrame).toBeGreaterThan(DUE_F)
      if (run.hitAfter > 0) hits += 1
      deaths += run.deaths
    }
    expect(hits).toBeGreaterThanOrEqual(18)
    expect(deaths).toBeLessThanOrEqual(2)
  })
})
