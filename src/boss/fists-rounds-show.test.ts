// What rounds 2 and 3 and the fall look and sound like, read off the sprites the real step hands out.

import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import type { BoxOut } from '../game/props.ts'
import { createSim, stepSim, type BossSprite, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-fists.level.ts'
import { createPlayer, stepPlayer } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { animation } from '../render/art/catalogue.ts'
import { flipMask, opaqueAt, opaqueBounds, type Mask } from '../render/art/mask.ts'
import { fistsJuice } from '../render/fists-juice.ts'
import { Juice } from '../render/juice.ts'
import {
  FISTS_BETWEEN_F,
  FISTS_CENTER_X,
  FISTS_FIST_H,
  FISTS_FIST_REST_Y,
  FISTS_FIST_W,
  FISTS_FLOOR_Y,
  FISTS_LAMP_TOP_Y,
  FISTS_LYING_BODY_TOP_Y,
  FISTS_LYING_LAMP_TOP_Y,
  FISTS_OPEN_CLOCK_F,
  FISTS_ROOM_LEFT,
  FISTS_ROOM_RIGHT,
  fistsChargeBox,
  fistsFistBox,
  fistsLampLit,
  fistsSolidTop,
} from './fists.ts'
import type { FistsField } from './fists-field.ts'
import {
  FISTS_ENDING_F,
  createFistsWinner,
  FISTS_FALL_ASLEEP_F,
  FISTS_FALL_BURST_F,
  FISTS_FALL_DROP_F,
  FISTS_FALL_HAT_F,
  FISTS_FALL_HAT_ON_F,
  FISTS_FALL_KEY_F,
  FISTS_FALL_LAND_F,
  FISTS_FALL_LEFT_F,
  FISTS_FALL_RIGHT_F,
  FISTS_FALL_STAND_F,
  FISTS_FALL_WIND_F,
  fistsFallCue,
  fistsLampAt,
  fistsWinner,
} from './fists-fall.ts'
import { FISTS_CHANGE_F, FISTS_POSE, FISTS_RUNNING_OUT_F } from './fists-pose.ts'

const NO_INPUT: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

function room(round: 1 | 2 | 3, onlooker = true): { sim: SimState; field: FistsField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), { ...NO_ASSISTS, invincible: onlooker }, simRulesFor('test-fists'))
  const field = sim.boss as FistsField
  field.setPhase?.(round - 1)
  return { sim, field }
}

function put(sim: SimState, middle: number, feet = FISTS_FLOOR_Y): void {
  sim.player.x = middle - 6
  sim.player.y = feet - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
}

function fall(sim: SimState, middle: number, feet: number): void {
  put(sim, middle, feet)
  sim.player.vy = 1.5
  sim.player.grounded = false
}

function leaveEcho(sim: SimState, middle: number, up = 60): void {
  sim.field.echoes.push({ x: middle - 16, y: FISTS_FLOOR_Y - up, w: 32, h: 4, life: 240 })
}

const sprites = (field: FistsField): readonly BossSprite[] => field.status().sprites ?? []
const find = (field: FistsField, name: string): BossSprite | undefined => sprites(field).find((s) => s.name === name)
const count = (field: FistsField, name: string): number => sprites(field).filter((s) => s.name === name).length

function hold(sim: SimState, middle: number, done: () => boolean, each: () => void = () => {}): number {
  for (let i = 0; i < 1200; i += 1) {
    if (done()) return i
    stepSim(sim, NO_INPUT)
    put(sim, middle)
    each()
  }
  throw new Error('waited in vain')
}

/** Open him with an Echo at `middle`, Pip held at `wait`. */
function open(sim: SimState, field: FistsField, middle = 140, wait = 40): void {
  leaveEcho(sim, middle)
  hold(sim, wait, () => fistsLampLit(field.state))
}

function hit(sim: SimState, field: FistsField): void {
  fall(sim, field.state.bossX, field.state.stage === 'lying' ? 145 : 95)
  stepSim(sim, NO_INPUT)
}

/** The mask a sprite is drawn with, mirrored as it is on screen. */
function maskOf(s: BossSprite): Mask {
  const frames = animation(s.name).frames
  const mask = frames[(s.frame ?? 0) % frames.length]
  return s.flip === true ? flipMask(mask) : mask
}

function paintedNear(s: BossSprite, x: number, y: number, reach: number): boolean {
  const mask = maskOf(s)
  for (let dy = -reach; dy <= reach; dy += 1) {
    for (let dx = -reach; dx <= reach; dx += 1) if (opaqueAt(mask, Math.round(x - s.x) + dx, Math.round(y - s.y) + dy)) return true
  }
  return false
}

/** Small random keys that change now and then, with an Echo or a hit thrown in: every stage comes up. */
function playAbout(round: 2 | 3, seed: number, frames: number, each: (field: FistsField) => void): Set<string> {
  const { sim, field } = room(round)
  const stages = new Set<string>()
  let a = seed
  const random = (): number => (a = (a * 48271) % 2147483647) / 2147483647
  let input = NO_INPUT
  for (let f = 0; f < frames && field.state.round === round; f += 1) {
    if (f % 23 === 0) input = { ...NO_INPUT, left: random() < 0.4, right: random() < 0.5, jump: random() < 0.6, jumpPressed: random() < 0.6 }
    if (sim.field.echoes.length === 0 && random() < 0.006) leaveEcho(sim, 32 + random() * 320, 10 + random() * 60)
    if (fistsLampLit(field.state) && field.state.hp === 2 && random() < 0.01) fall(sim, field.state.bossX, round === 3 ? 145 : 95)
    stepSim(sim, input)
    stages.add(field.state.stage)
    each(field)
  }
  return stages
}

describe('the arms join shoulder and fist', () => {
  it.each([2, 3] as const)('in every stage of round %i, from a painted shoulder to the fist that is drawn', (round) => {
    const stages = new Set<string>()
    for (const seed of [11, 12, 13]) {
      for (const stage of playAbout(round, seed, 1600, (field) => {
        const all = sprites(field)
        const fists = all.filter((s) => s.name === 'fists-fist')
        expect(fists).toHaveLength(2)
        const him = all.filter((s) => s.name === 'fists-body' || s.name === 'fists-tail')
        for (const [name, fist] of [['fists-chain-left', fists[0]], ['fists-chain-right', fists[1]]] as const) {
          const chain = find(field, name)
          if (chain === undefined) throw new Error(`no ${name} in ${field.state.stage}`)
          expect([chain.x, chain.y, chain.w, chain.h]).toEqual([fist.x, fist.y, FISTS_FIST_W, FISTS_FIST_H])
          const joined = him.some((s) => paintedNear(s, chain.ax ?? 0, chain.ay ?? 0, 3))
          expect(joined, `${name} starts in the air: ${field.state.stage} ${field.state.stageFrame}`).toBe(true)
        }
      })) stages.add(stage)
    }
    const all = round === 2
      ? ['cover', 'clap-announce', 'clap-close', 'clap-after', 'pull', 'stuck', 'loose', 'miss']
      : ['ready', 'charge-announce', 'charge', 'crash', 'lying', 'getup']
    expect([...stages].sort()).toEqual(expect.arrayContaining(all.sort()))
  })
})

describe('what is drawn is where the rules have it', () => {
  it('running he fills the box that hurts and nothing of the box is empty air above him', () => {
    const box: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
    let checked = 0
    for (const middle of [40, 340]) {
      const { sim, field } = room(3)
      hold(sim, middle, () => field.state.stage === 'crash', () => {
        if (!fistsChargeBox(field.state, box)) return
        const body = find(field, 'fists-body') as BossSprite
        const b = opaqueBounds(maskOf(body))
        expect([body.x + b.x, body.y + b.y, b.w, b.h]).toEqual([box.x, box.y, box.w, box.h])
        // The hat goes first.
        expect(body.flip === true).toBe(middle > FISTS_CENTER_X)
        checked += 1
      })
    }
    expect(checked).toBeGreaterThan(60)
  })

  it('lying he is as high as his box, the lamp on its place from the first frame, the fists beside him', () => {
    for (const middle of [140, 244]) {
      const { sim, field } = room(3)
      open(sim, field, middle, FISTS_CENTER_X)
      for (let i = 0; i < FISTS_OPEN_CLOCK_F - 1; i += 1) {
        const state = field.state
        const lamp = find(field, 'fists-lamp-lit')
        expect([lamp?.x, lamp?.y]).toEqual([state.bossX - 6, FISTS_LYING_LAMP_TOP_Y])
        if (i > 12) {
          const body = find(field, 'fists-body') as BossSprite
          const hat = find(field, 'fists-hat') as BossSprite
          const b = opaqueBounds(maskOf(body))
          expect([body.x + b.x, b.w, body.y + b.y + b.h]).toEqual([state.bossX - 28, 56, FISTS_FLOOR_Y])
          expect(Math.abs(hat.y - FISTS_LYING_BODY_TOP_Y)).toBeLessThanOrEqual(1)
          const [left, right] = sprites(field).filter((s) => s.name === 'fists-fist')
          expect(Math.abs(left.x - state.leftX)).toBeLessThanOrEqual(1)
          expect(Math.abs(right.x - state.rightX)).toBeLessThanOrEqual(1)
          expect([left.y, right.y]).toEqual([FISTS_FIST_REST_Y, FISTS_FIST_REST_Y])
        }
        stepSim(sim, NO_INPUT)
        put(sim, FISTS_CENTER_X)
      }
    }
  })

  it('round 2: both fists are on their rule boxes in every stage, and the near one is the step', () => {
    const box: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
    let steps = 0
    for (const seed of [21, 22]) {
      playAbout(2, seed, 1500, (field) => {
        const fists = sprites(field).filter((s) => s.name === 'fists-fist')
        for (const side of [-1, 1] as const) {
          fistsFistBox(field.state, side, box)
          const fist = fists[side < 0 ? 0 : 1]
          // A px of trembling and no more, and none while they hurt.
          const slack = field.state.stage === 'clap-close' || field.state.stage === 'clap-after' ? 0 : 1
          expect(Math.abs(fist.x - box.x)).toBeLessThanOrEqual(slack)
          expect(fist.y).toBe(box.y)
        }
        if (!fistsSolidTop(field.state, box)) return
        steps += 1
        expect(fists.some((s) => Math.abs(s.x - box.x) <= 1 && s.y === box.y)).toBe(true)
        expect(find(field, 'fists-arrow-two')).toBeDefined()
      })
    }
    expect(steps).toBeGreaterThan(200)
  })
})

describe('one hat', () => {
  it('on his head at any time, squashed as long as the hit shows, also while he gets up from it', () => {
    for (const round of [2, 3] as const) {
      const { sim, field } = room(round)
      open(sim, field, 140, 340)
      hit(sim, field)
      const seen = new Set<string>()
      for (let i = 0; i < 40; i += 1) {
        const hats = sprites(field).filter((s) => s.name.startsWith('fists-hat')).map((s) => s.name)
        expect(new Set(hats).size, `round ${round}, ${i} frames after the hit`).toBe(1)
        seen.add(hats[0])
        stepSim(sim, NO_INPUT)
        put(sim, 340)
      }
      expect([...seen]).toEqual(['fists-hat-squashed', 'fists-hat'])
    }
  })
})

describe('the marks on the floor', () => {
  it('the clap is one mark of 96 px, red from end to end, with ways out only where there is one', () => {
    for (const [middle, ways] of [[32, ['right']], [80, ['right']], [140, ['left', 'right']], [244, ['left', 'right']], [352, ['left']]] as const) {
      const { sim, field } = room(2)
      hold(sim, FISTS_CENTER_X, () => field.state.stageFrame > 5)
      leaveEcho(sim, middle)
      hold(sim, FISTS_CENTER_X, () => field.state.stage === 'clap-announce')
      const marks = sprites(field).filter((s) => s.name === 'fists-ring')
      expect(marks.map((s) => s.frame)).toEqual([1, 2, 2])
      const from = Math.max(FISTS_ROOM_LEFT, field.state.targetX - 48)
      const to = Math.min(FISTS_ROOM_RIGHT, field.state.targetX + 48)
      for (let x = from + 4; x < to - 4; x += 1) {
        // Red or a red bar on every column.
        const red = marks.some((s) => x >= s.x && x < s.x + s.w && maskOf(s).some((row) => row[Math.floor(x - s.x)] === 'R'))
        expect(red, `Echo at ${middle}, x ${x}`).toBe(true)
      }
      const away = sprites(field).filter((s) => s.name === 'fists-away')
      expect(away.map((s) => (s.flip === true ? 'right' : 'left')), `Echo at ${middle}`).toEqual(ways)
      for (const s of away) expect(s.x + s.w <= from || s.x >= to).toBe(true)
    }
  })

  it('the charge is marked with arrow heads the way he runs', () => {
    for (const [middle, flip] of [[40, false], [340, true]] as const) {
      const { sim, field } = room(3)
      hold(sim, middle, () => field.state.stage === 'charge-announce')
      const marks = sprites(field).filter((s) => s.name === 'fists-ring')
      expect(marks.length).toBeGreaterThan(5)
      for (const s of marks) expect([s.frame, s.flip === true]).toEqual([3, flip])
    }
  })
})

describe('board, plate and bubble follow the round', () => {
  /** The lit lamps, as slot numbers 0 to 5, and the pair the frame lies around. */
  function plate(field: FistsField): { lit: number[]; pair: number } {
    const at = find(field, 'fists-plate') as BossSprite
    const slots = [30, 42, 63, 75, 96, 108]
    const lit = sprites(field).filter((s) => s.name === 'fists-pip-on').map((s) => slots.indexOf(s.x - at.x))
    return { lit, pair: [25, 58, 91].indexOf((find(field, 'fists-plate-frame') as BossSprite).x - at.x) }
  }

  it('a lamp for every hit still to win; the frame moves on between two rounds; a death gives the round its lamps back', () => {
    const { sim, field } = room(1)
    expect(plate(field)).toEqual({ lit: [0, 1, 2, 3, 4, 5], pair: 0 })
    hit(sim, field)
    expect(plate(field)).toEqual({ lit: [1, 2, 3, 4, 5], pair: 0 })
    hold(sim, 40, () => fistsLampLit(field.state))
    expect(find(field, 'fists-board')).toBeDefined()
    hit(sim, field)
    // The second hit: his first pair is dark, the frame on its way.
    expect(plate(field)).toEqual({ lit: [2, 3, 4, 5], pair: 0 })
    const between = new Set<number>()
    hold(sim, 340, () => plate(field).pair === 1, () => between.add((find(field, 'fists-plate-frame') as BossSprite).x))
    expect(between.size).toBeGreaterThan(5)
    expect(find(field, 'fists-board')).toBeUndefined()
    expect(find(field, 'fists-board-2')).toBeDefined()
    hold(sim, 340, () => field.state.roundRest === 0 || field.state.stage !== 'cover' ? field.state.echoHold === 0 : false)
    open(sim, field, 140, 340)
    hit(sim, field)
    expect(plate(field)).toEqual({ lit: [3, 4, 5], pair: 1 })
    field.respawn()
    expect(plate(field)).toEqual({ lit: [2, 3, 4, 5], pair: 1 })
    field.setPhase?.(2)
    expect(plate(field)).toEqual({ lit: [4, 5], pair: 2 })
    expect(find(field, 'fists-board-3')).toBeDefined()
  })

  it.each([[1, 'clonk'], [2, 'clap'], [3, 'charge']] as const)('round %i: a wrong landing shows the missing step (%s), and the clock while the lamp is dark from a hit', (round, name) => {
    const { sim, field } = room(round)
    const land = (): string[] => {
      hold(sim, 40, () => field.state.bumpCooldown === 0)
      fall(sim, field.state.bossX + 22, 150)
      stepSim(sim, NO_INPUT)
      return sprites(field).filter((s) => s.name.startsWith('fists-bubble')).map((s) => s.name)
    }
    expect(land()).toEqual([`fists-bubble-${name}`])
    if (round > 1) open(sim, field, 140, 340)
    hit(sim, field)
    expect(field.state.hp).toBe(1)
    expect(field.state.lampDark).toBeGreaterThan(60)
    expect(land()).toEqual(['fists-bubble-clang'])
    hold(sim, 40, () => field.state.lampDark === 0)
    expect(land()).toEqual([`fists-bubble-${name}`])
  })

  it('round 3: a drop from the Echo onto the lying Baron pushes Pip off and shows no missing step', () => {
    const { sim, field } = room(3, false)
    leaveEcho(sim, 100, 30)
    let clonks = 0
    for (let i = 0; i < 160 && clonks === 0; i += 1) {
      if (sim.field.echoes.length > 0) put(sim, 90, FISTS_FLOOR_Y - 30)
      stepSim(sim, NO_INPUT)
      clonks = field.state.clonks
      expect(sprites(field).filter((s) => s.name.startsWith('fists-bubble'))).toEqual([])
    }
    expect(clonks).toBe(1)
    expect(fistsLampLit(field.state)).toBe(true)
    expect(sim.deaths).toBe(0)
  })

  it('the hit that ends a round leaves the clock up too, in the new round', () => {
    const { sim, field } = room(1)
    field.state.hp = 1
    hit(sim, field)
    expect(field.state.round).toBe(2)
    hold(sim, 40, () => field.state.stageFrame === 20)
    fall(sim, FISTS_CENTER_X + 22, 150)
    stepSim(sim, NO_INPUT)
    expect(find(field, 'fists-bubble-clang')).toBeDefined()
    // A fresh start in a round is dark as well, but no hit was there to wait for.
    const fresh = room(2)
    fall(fresh.sim, FISTS_CENTER_X + 22, 150)
    stepSim(fresh.sim, NO_INPUT)
    expect(fresh.field.state.lampDark).toBeGreaterThan(0)
    expect(find(fresh.field, 'fists-bubble-clap')).toBeDefined()
  })
})

describe('a bubble from before a hit', () => {
  it.each([['a first hit', 0, 1], ['the hit that ends the round', 1, 2]])('is gone with %s', (_name, hitsBefore, roundAfter) => {
    const { sim, field } = room(1)
    for (let n = 0; n < hitsBefore; n += 1) hit(sim, field)
    hold(sim, 40, () => fistsLampLit(field.state))
    fall(sim, FISTS_CENTER_X, 100 + 24)
    stepSim(sim, NO_INPUT)
    expect(find(field, 'fists-bubble-clonk')).toBeDefined()
    hold(sim, 40, () => field.state.bumpCooldown === 0)
    expect(find(field, 'fists-bubble-clonk')).toBeDefined()
    hit(sim, field)
    expect(field.state.round).toBe(roundAfter)
    for (let i = 0; i < 100; i += 1) {
      expect(sprites(field).filter((s) => s.name.startsWith('fists-bubble')), `frame ${i}`).toEqual([])
      put(sim, 40)
      stepSim(sim, NO_INPUT)
    }
  })
})

describe('what the boards and bubbles say', () => {
  /** The boxes of one colour's connected pieces, each piece 2 × 2 px: the dots of a jump. */
  function dotsUnder(name: string, xs: readonly [number, number]): { x: number; y: number }[] {
    const m = animation(name).frames[0]
    const out: { x: number; y: number }[] = []
    for (let y = 1; y < m.length - 2; y += 1) {
      for (let x = xs[0]; x <= xs[1]; x += 1) {
        const at = (dx: number, dy: number): boolean => m[y + dy][x + dx] === 'R'
        if (at(0, 0) && at(1, 1) && at(1, 0) && at(0, 1) && !at(-1, 0) && !at(2, 0) && !at(0, -1) && !at(0, 2)) out.push({ x, y })
      }
    }
    return out
  }
  /** The row of the Echo's platform in the first picture: its longest bright cyan run. */
  function platformRow(name: string, xs: readonly [number, number]): number {
    const m = animation(name).frames[0]
    return m.findIndex((row) => /r{6}/.test(row.slice(xs[0], xs[1] + 1)))
  }

  it.each([
    ['fists-board', [3, 56], 4], ['fists-board-2', [3, 56], 4], ['fists-board-3', [3, 56], 4],
    ['fists-bubble-clap', [7, 48], 2], ['fists-bubble-charge', [7, 48], 3],
  ] as const)('%s: the dots of a jump lead from the floor up to the Echo', (name, xs, least) => {
    const row = platformRow(name, xs)
    expect(row).toBeGreaterThan(0)
    const dots = dotsUnder(name, xs).filter((d) => d.y > row)
    expect(dots.length).toBeGreaterThanOrEqual(least)
    expect(new Set(dots.map((d) => d.x)).size).toBe(1)
  })

  it('round 2: the fists are as high as the Echo between them, well off the floor', () => {
    const m = animation('fists-board-2').frames[0]
    const row = platformRow('fists-board-2', [3, 56])
    // The left fist's outline in its first column.
    const fist = m.map((line, y) => (line[4] === 'o' ? y : -1)).filter((y) => y > 3 && y < 66)
    expect(Math.min(...fist)).toBeLessThan(row)
    expect(Math.max(...fist)).toBeGreaterThan(row)
    expect(66 - Math.max(...fist)).toBeGreaterThan(15)
  })

  it('the clock bubble: the dark lamp first and the lit one last, on both sides of him', () => {
    for (const middle of [-22, 22]) {
      const { sim, field } = room(1)
      hit(sim, field)
      hold(sim, 40, () => field.state.bumpCooldown === 0)
      fall(sim, FISTS_CENTER_X + middle, 150)
      stepSim(sim, NO_INPUT)
      const bubble = find(field, 'fists-bubble-clang') as BossSprite
      expect(bubble.flip === true).toBe(middle > 0)
      const m = maskOf(bubble)
      const columns = (ch: string): number[] => m.flatMap((row) => [...row].map((c, x) => (c === ch ? x : -1)).filter((x) => x >= 0))
      const mid = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length
      const [dark, clock, lit] = [mid(columns('k')), mid(columns('c')), mid(columns('a'))]
      expect(dark).toBeLessThan(clock - 8)
      expect(clock).toBeLessThan(lit - 8)
    }
  })
})

describe('a bubble beside an Echo', () => {
  it('goes up until ghost and timer ring are clear of its picture, and stays down without one there', () => {
    for (const side of [-1, 1] as const) {
      for (const [up, clear] of [[62, false], [56, false], [40, true], [20, true]] as const) {
        const { sim, field } = room(1)
        // Pip strikes his coat on one side, the Echo hangs on the other, where the bubble comes up.
        leaveEcho(sim, FISTS_CENTER_X - side * 52, up)
        fall(sim, FISTS_CENTER_X + side * 22, 150)
        stepSim(sim, NO_INPUT)
        const bubble = find(field, 'fists-bubble-clonk') as BossSprite
        const ringTop = FISTS_FLOOR_Y - up - 31
        expect(bubble.y + 28, `Echo ${up} px up`).toBeLessThanOrEqual(ringTop)
        expect(bubble.y === FISTS_FLOOR_Y - 108).toBe(clear)
        const other = room(1)
        leaveEcho(other.sim, FISTS_CENTER_X + side * 100, up)
        fall(other.sim, FISTS_CENTER_X + side * 22, 150)
        stepSim(other.sim, NO_INPUT)
        expect(find(other.field, 'fists-bubble-clonk')?.y).toBe(FISTS_FLOOR_Y - 108)
      }
    }
  })
})

describe('the board behind him', () => {
  it('fades while he lies in front of it, and comes back; on the other side it stays', () => {
    for (const [middle, wait, fades] of [[330, 40, true], [70, 340, false]] as const) {
      const { sim, field } = room(3)
      const alpha = (): number => find(field, 'fists-board-3')?.alpha ?? 1
      expect(alpha()).toBe(1)
      open(sim, field, middle, wait)
      let steps = 0
      let before = alpha()
      hold(sim, wait, () => field.state.stageFrame > 15, () => {
        expect(Math.abs(alpha() - before)).toBeLessThan(0.1)
        before = alpha()
        steps += 1
      })
      expect(steps).toBeGreaterThan(10)
      if (fades) expect(alpha()).toBeLessThan(0.3)
      else expect(alpha()).toBe(1)
      hold(sim, wait, () => field.state.stage === 'ready')
      hold(sim, wait, () => alpha() === 1)
      expect(field.state.stage).toBe('ready')
    }
  })
})

describe('after his charge has caught Pip', () => {
  it.each([false, true])('he goes up in a cloud and is in the middle in another, reduced motion %s, and nobody waits for it', (reduced) => {
    const { sim, field } = room(3, false)
    field.setReducedMotion(reduced)
    let from = 0
    for (let i = 0; i < 400 && sim.deaths === 0; i += 1) {
      from = field.state.bossX
      if (sim.deaths === 0) put(sim, 60)
      expect(count(field, 'fists-cloud')).toBe(0)
      stepSim(sim, NO_INPUT)
    }
    expect(sim.deaths).toBe(1)
    expect(field.state.bossX).toBe(FISTS_CENTER_X)
    const clouds = sprites(field).filter((s) => s.name === 'fists-cloud')
    const middles = clouds.map((s) => s.x + s.w / 2)
    expect(Math.abs(middles[0] - from)).toBeLessThanOrEqual(4)
    expect(middles.slice(1)).toEqual([FISTS_CENTER_X, FISTS_CENTER_X, FISTS_CENTER_X])
    // The one he comes in hides him from the shoes to the lamp.
    const him = clouds.slice(1)
    expect(Math.min(...him.map((s) => s.y))).toBeLessThan(FISTS_LAMP_TOP_Y)
    expect(Math.max(...him.map((s) => s.y + s.h))).toBe(FISTS_FLOOR_Y)
    const rest = field.state.roundRest
    let shown = 0
    const looks = new Set<number>()
    for (let i = 0; i < 60; i += 1) {
      if (count(field, 'fists-cloud') > 0) {
        shown += 1
        looks.add(find(field, 'fists-cloud')?.frame ?? 0)
      }
      stepSim(sim, NO_INPUT)
    }
    expect(shown).toBe(24)
    expect(looks.size).toBe(reduced ? 1 : 3)
    expect(field.state.roundRest).toBe(rest - 60)
  })

  it('no cloud for a death while he stands in the middle', () => {
    const { sim, field } = room(2, false)
    hold(sim, 60, () => field.state.stage === 'clap-announce')
    field.respawn()
    stepSim(sim, NO_INPUT)
    expect(count(field, 'fists-cloud')).toBe(0)
  })
})

describe('an opening shows that it runs out', () => {
  it.each([[2, 'echo-timer-ring'], [3, 'fists-star']] as const)('round %i: less and less of it (%s), and the fists tremble in the last second', (round, name) => {
    const { sim, field } = room(round)
    open(sim, field)
    const left = (): number => (round === 2 ? (find(field, name)?.frame ?? 0) : count(field, name))
    let last = left()
    expect(last).toBe(round === 2 ? 8 : 4)
    const calm = new Set<number>()
    const trembling = new Set<number>()
    for (let i = 1; i < FISTS_OPEN_CLOCK_F; i += 1) {
      stepSim(sim, NO_INPUT)
      put(sim, 340)
      expect(left()).toBeLessThanOrEqual(last)
      last = left()
      const x = sprites(field).find((s) => s.name === 'fists-fist')?.x ?? 0
      if (i >= FISTS_OPEN_CLOCK_F - FISTS_RUNNING_OUT_F) trembling.add(x)
      else if (i > 12) calm.add(x)
    }
    expect(last).toBe(1)
    expect(calm.size).toBe(1)
    expect(trembling.size).toBe(2)
  })
})

describe('the lamp in the last second of an opening', () => {
  it.each([[2, false], [2, true], [3, false], [3, true]] as const)('round %i, reduced motion %s: it flickers, or goes low once', (round, reduced) => {
    const { sim, field } = room(round)
    field.setReducedMotion(reduced)
    open(sim, field)
    const looks: string[] = []
    for (let i = 0; i < FISTS_OPEN_CLOCK_F; i += 1) {
      const lamp = find(field, 'fists-lamp-lit') as BossSprite
      const glow = find(field, 'fists-lamp-glow') !== undefined
      expect(glow).toBe(lamp.frame === 0)
      looks.push(glow ? 'lit' : 'low')
      // It is a hit all the time, so the arrow over it stays.
      expect(find(field, 'fists-arrow-two')).toBeDefined()
      stepSim(sim, NO_INPUT)
      put(sim, 340)
    }
    const from = FISTS_OPEN_CLOCK_F - FISTS_RUNNING_OUT_F
    expect(new Set(looks.slice(0, from))).toEqual(new Set(['lit']))
    const changes = looks.filter((look, i) => i > 0 && look !== looks[i - 1]).length
    if (reduced) expect(changes).toBe(1)
    else expect(changes).toBeGreaterThanOrEqual(6)
  })
})

describe('he changes between two rounds', () => {
  it('angry, steaming, the key flying round, and calm again before he attacks', () => {
    const { sim, field } = room(1)
    field.state.hp = 1
    const turns = (frames: number): number => {
      let n = 0
      let before = find(field, 'fists-key')?.frame
      for (let i = 0; i < frames; i += 1) {
        stepSim(sim, NO_INPUT)
        put(sim, 40)
        const now = find(field, 'fists-key')?.frame
        if (now !== before) n += 1
        before = now
      }
      return n
    }
    const usual = turns(60)
    hit(sim, field)
    expect(turns(20)).toBeGreaterThan(usual)
    let steam = 0
    for (let i = 20; i < FISTS_CHANGE_F; i += 1) {
      stepSim(sim, NO_INPUT)
      put(sim, 40)
      if (count(field, 'fists-steam') > 0) steam += 1
      if (i < FISTS_CHANGE_F - 2) expect(find(field, 'fists-body')?.frame).toBe(FISTS_POSE.attack)
    }
    expect(steam).toBeGreaterThan(30)
    expect(count(field, 'fists-steam')).toBe(0)
    expect(find(field, 'fists-body')?.frame).toBe(FISTS_POSE.normal)
    expect(field.state.roundRest).toBeGreaterThan(30)
    expect(FISTS_CHANGE_F).toBeGreaterThan(FISTS_BETWEEN_F)
  })
})

describe('every event of rounds 2 and 3 has its own sound and picture', () => {
  /** The sounds of `frames` steps, and per sound the pictures that were up on its frame. */
  function listen(sim: SimState, field: FistsField, frames: number, middle: number, before: (f: number) => void = () => {}): [string, number, string[]][] {
    const watcher = new SoundWatcher()
    const out: [string, number, string[]][] = []
    for (let f = 0; f < frames; f += 1) {
      before(f)
      watcher.before(sim, NO_INPUT)
      stepSim(sim, NO_INPUT)
      for (const sound of watcher.after(sim, NO_INPUT)) {
        if (sound.startsWith('fists')) out.push([sound, f, sprites(field).map((s) => s.name)])
      }
      put(sim, middle)
    }
    return out
  }
  const once = (heard: [string, number, string[]][], sound: string): [string, number, string[]] => {
    const found = heard.filter(([s]) => s === sound)
    expect(found, sound).toHaveLength(1)
    return found[0]
  }

  it('round 2: up, the clap, stuck, the lamp, loose — in this order, each once', () => {
    const { sim, field } = room(2)
    const heard = listen(sim, field, 360, 340, (f) => {
      if (f === 5) leaveEcho(sim, 140)
    })
    expect(heard.map(([s]) => s)).toEqual(['fists-fist-up', 'fists-clap', 'fists-stuck', 'fists-lamp-on', 'fists-loose'])
    expect(once(heard, 'fists-clap')[2]).toContain('fists-bang')
    expect(once(heard, 'fists-loose')[2]).toContain('fists-bang')
    expect(once(heard, 'fists-lamp-on')[2]).toContain('fists-arrow-two')
  })

  it('round 2: a second Echo that starts the announcement over is heard, each time', () => {
    const { sim, field } = room(2)
    const heard = listen(sim, field, 200, 340, (f) => {
      if (f === 5) leaveEcho(sim, 140)
      if (f === 60) leaveEcho(sim, 76)
    })
    expect(heard.filter(([s]) => s === 'fists-fist-up').map(([, f]) => f)).toEqual([5, 60])
    expect(once(heard, 'fists-clap')[1]).toBeGreaterThan(60 + 75)
  })

  it('round 3: his steps come closer and closer, then the trip, or the wall', () => {
    const { sim, field } = room(3)
    const tripped = listen(sim, field, 200, 340, (f) => {
      if (f === 5) leaveEcho(sim, 60)
    })
    const steps = tripped.filter(([s]) => s === 'fists-step').map(([, f]) => f)
    expect(steps.length).toBeGreaterThan(8)
    const gaps = steps.slice(1).map((f, i) => f - steps[i])
    for (let i = 1; i < gaps.length; i += 1) expect(gaps[i], `gap ${i} of ${gaps}`).toBeLessThanOrEqual(gaps[i - 1] + 1)
    expect(gaps[0]).toBeGreaterThan(3 * gaps[gaps.length - 1])
    expect(once(tripped, 'fists-trip')[2]).toContain('fists-bang')
    expect(tripped.map(([s]) => s)).not.toContain('fists-wall')
    const other = room(3)
    const missed = listen(other.sim, other.field, 240, 40)
    expect(once(missed, 'fists-wall')[2]).toContain('fists-bang')
    expect(missed.map(([s]) => s)).not.toContain('fists-trip')
  })

  it('the change of round sounds once, with the hit, and not after the last one', () => {
    for (const round of [1, 2, 3] as const) {
      const { sim, field } = room(round)
      if (round > 1) open(sim, field, 140, 340)
      field.state.hp = 1
      const heard = listen(sim, field, 30, 340, (f) => {
        if (f === 0) fall(sim, field.state.bossX, round === 3 ? 145 : 95)
      }).map(([s]) => s)
      expect(heard).toContain('fists-hit')
      expect(heard.filter((s) => s === 'fists-change')).toHaveLength(round === 3 ? 0 : 1)
    }
  })

  it('raises dust and a shake for the clap, the trip and the wall, the shake not under reduced motion', () => {
    for (const reduced of [false, true]) {
      for (const [round, stage] of [[2, 'clap-after'], [3, 'lying'], [3, 'crash']] as const) {
        const { sim, field } = room(round)
        const juice = new Juice()
        juice.reducedMotion = reduced
        if (stage !== 'crash') leaveEcho(sim, 140)
        let before = { ...field.status() }
        const middle = stage === 'crash' ? 40 : 340
        for (let i = 0; i < 400 && field.state.stage !== stage; i += 1) {
          before = { ...field.status() }
          juice.reset()
          stepSim(sim, NO_INPUT)
          put(sim, middle)
        }
        fistsJuice(juice, before, field.status())
        const shake = juice.shakeOffset()
        expect(shake.x !== 0 || shake.y !== 0, `${stage}, reduced ${reduced}`).toBe(!reduced)
        if (round === 3) expect(juice.particles.filter((p) => p.active).length).toBeGreaterThan(3)
      }
    }
  })
})

describe('the fall', () => {
  function won(echoAt = 140): FistsField {
    const { sim, field } = room(3)
    open(sim, field, echoAt, echoAt < FISTS_CENTER_X ? 340 : 40)
    field.state.hp = 1
    hit(sim, field)
    expect(field.state.hp).toBe(0)
    expect(sim.goalReached).toBe(true)
    field.beginEnding?.()
    return field
  }
  /** Step the fall on to a frame of it. */
  function to(field: FistsField, frame: number): void {
    while ((field.status().endingFrame ?? 0) < frame) field.stepEnding?.()
  }
  const chain = (field: FistsField, name: string): number => {
    const c = find(field, name) as BossSprite
    return Math.hypot(c.x + c.w / 2 - (c.ax ?? 0), c.y + c.h / 2 - (c.ay ?? 0))
  }

  it('fists first, then one sleeve and the other, then he winds down, and last the hat over his face', () => {
    const field = won()
    expect(find(field, 'fists-body')?.frame).toBe(FISTS_POSE.lyingHit)
    to(field, FISTS_FALL_STAND_F + 2)
    const up = sprites(field).filter((s) => s.name === 'fists-fist').map((s) => s.y)
    for (const y of up) expect(y).toBeLessThan(FISTS_FIST_REST_Y)
    // Off: the fists lie on the floor and the arms are short ends.
    to(field, FISTS_FALL_LAND_F)
    for (const s of sprites(field).filter((q) => q.name === 'fists-fist')) expect(s.y).toBe(FISTS_FIST_REST_Y)
    expect(FISTS_FALL_DROP_F).toBeLessThan(FISTS_FALL_LEFT_F)
    for (const name of ['fists-chain-left', 'fists-chain-right']) expect(chain(field, name)).toBeLessThan(25)
    to(field, FISTS_FALL_LEFT_F)
    expect(find(field, 'fists-body')?.frame).toBe(FISTS_POSE.lookLeft)
    const raised = (name: string): number => (find(field, name)?.y ?? 0) - (find(field, name)?.ay ?? 0)
    expect(raised('fists-chain-left')).toBeLessThan(raised('fists-chain-right'))
    to(field, FISTS_FALL_RIGHT_F)
    expect(find(field, 'fists-body')?.frame).toBe(FISTS_POSE.lookRight)
    expect(raised('fists-chain-right')).toBeLessThan(raised('fists-chain-left'))
    to(field, FISTS_FALL_ASLEEP_F)
    expect(find(field, 'fists-body')?.frame).toBe(FISTS_POSE.asleep)
    to(field, FISTS_FALL_HAT_F)
    const before = find(field, 'fists-hat')?.y ?? 0
    to(field, FISTS_FALL_HAT_ON_F)
    const hat = find(field, 'fists-hat') as BossSprite
    expect(hat.y - before).toBeGreaterThan(10)
    // Over his eyes: they are 7 to 9 rows under the brim of a hat that sits where it belongs.
    expect(hat.y + hat.h).toBeGreaterThan(before + hat.h + 9)
    expect(find(field, 'fists-lamp-dark')).toBeDefined()
    expect(find(field, 'fists-lamp-lit')).toBeUndefined()
  })

  it('his works go off: the lamp pops, springs, gears and stars fly and come to rest, the plate goes out in a row', () => {
    for (const middle of [60, 140, 244, 330]) {
      const field = won(middle)
      const lamps = (): number[] => {
        const at = find(field, 'fists-plate') as BossSprite
        return sprites(field).filter((s) => s.name === 'fists-pip-on').map((s) => s.x - at.x)
      }
      to(field, FISTS_FALL_BURST_F - 1)
      expect(lamps()).toEqual([])
      for (const name of ['fists-spring', 'fists-gear', 'fists-star']) expect(count(field, name)).toBe(0)
      const hatLamp = find(field, 'fists-lamp-dark') as BossSprite
      to(field, FISTS_FALL_BURST_F)
      const all = [30, 42, 63, 75, 96, 108]
      expect(lamps()).toEqual(all)
      expect(find(field, 'fists-bang')).toBeDefined()
      const gone: number[] = []
      let top = Number.POSITIVE_INFINITY
      let burning = 0
      let left = lamps()
      let before = new Map<number, BossSprite>()
      while ((field.status().endingFrame ?? 0) < FISTS_FALL_ASLEEP_F) {
        const flying = sprites(field).filter((s) => /^fists-(spring|gear|star)$/.test(s.name) || (s.name.startsWith('fists-lamp') && s.name !== 'fists-lamp-glow'))
        for (const s of flying) {
          expect(s.x, s.name).toBeGreaterThanOrEqual(FISTS_ROOM_LEFT)
          expect(s.x + s.w, s.name).toBeLessThanOrEqual(FISTS_ROOM_RIGHT)
          expect(s.y + s.h, s.name).toBeLessThanOrEqual(FISTS_FLOOR_Y)
        }
        // Nothing jumps: the springs and gears keep their order in the list.
        const now = new Map(flying.filter((s) => s.name !== 'fists-star').map((s, i) => [i, { ...s }]))
        for (const [i, s] of now) {
          const was = before.get(i)
          if (was !== undefined) expect(Math.hypot(s.x - was.x, s.y - was.y), `${s.name} ${i}`).toBeLessThan(12)
        }
        before = now
        const lamp = find(field, 'fists-lamp-lit')
        if (lamp !== undefined) {
          burning += 1
          top = Math.min(top, lamp.y)
        }
        const lit = lamps()
        if (lit.length < left.length) gone.push(...left.filter((x) => !lit.includes(x)))
        left = lit
        field.stepEnding?.()
      }
      expect(top).toBeLessThan(hatLamp.y - 30)
      expect(burning).toBeGreaterThan(40)
      // From the left to the right, one at a time.
      expect(gone).toEqual(all)
      // At the end three springs beside the one on the hat, four gears and the dark lamp lie on the floor.
      const lie = (name: string): number => sprites(field).filter((s) => s.name === name && s.y + s.h === FISTS_FLOOR_Y).length
      expect([lie('fists-spring'), lie('fists-gear'), lie('fists-lamp-dark'), lie('fists-star')]).toEqual([3, 4, 1, 0])
      expect(count(field, 'fists-spring')).toBe(4)
    }
  })

  it('under reduced motion the same story in still pictures: nothing shakes, and what flies changes its place once', () => {
    const field = won()
    field.setReducedMotion(true)
    const places = new Set<string>()
    const bodies = new Set<number>()
    to(field, FISTS_FALL_BURST_F - 1)
    const hat = find(field, 'fists-hat')?.y
    to(field, FISTS_FALL_BURST_F + 8)
    expect(find(field, 'fists-hat')?.y).toBe(hat)
    while ((field.status().endingFrame ?? 0) < FISTS_ENDING_F - 1) {
      field.stepEnding?.()
      bodies.add(find(field, 'fists-body')?.x ?? Number.NaN)
      if ((field.status().endingFrame ?? 0) < FISTS_FALL_BURST_F) continue
      places.add(sprites(field).filter((s) => s.name === 'fists-gear' || s.name.startsWith('fists-lamp')).map((s) => [s.name, s.x, s.y, s.frame].join(' ')).join())
    }
    expect(bodies.size).toBe(1)
    expect(places.size).toBe(2)
    // With motion he shakes before it, and there are many places.
    const moving = won()
    const shaken = new Set<number>()
    while ((moving.status().endingFrame ?? 0) < FISTS_FALL_BURST_F) {
      moving.stepEnding?.()
      shaken.add(find(moving, 'fists-body')?.x ?? Number.NaN)
    }
    expect(shaken.size).toBe(3)
  })

  it('Pip steps aside to the side with room, looks at him, and hops when he goes off; with reduced motion he raises his arms', () => {
    const map = parseLevel(LEVEL_ROWS)
    for (const reduced of [false, true]) {
      for (const bossX of [60, 160, 192, 324]) {
        const pip = createPlayer(bossX - 6, 120, 14)
        const winner = createFistsWinner()
        let hops = 0
        let cheered = 0
        for (let f = 1; f < FISTS_ENDING_F; f += 1) {
          fistsWinner(f, bossX, pip.x + 6, pip.vx, pip.grounded, reduced, winner)
          if (winner.input.jumpPressed) hops += 1
          if (winner.cheers) cheered += 1
          stepPlayer(pip, winner.input, map)
          if (f < FISTS_FALL_BURST_F) expect([hops, cheered]).toEqual([0, 0])
          if (f < FISTS_FALL_BURST_F - 5) continue
          expect(Math.abs(Math.abs(pip.x + 6 - bossX) - 84), `Baron at ${bossX}, frame ${f}`).toBeLessThan(6)
          expect(winner.look).toBe(pip.x + 6 < bossX ? 1 : -1)
        }
        if (reduced) expect(hops).toBe(0)
        else expect(hops).toBeGreaterThanOrEqual(4)
        expect(cheered > 0).toBe(reduced)
        // The lamp does not come down on him.
        const lamp = { x: 0, y: 0, rests: false }
        fistsLampAt(200, bossX, 12, lamp)
        expect(Math.abs(lamp.x - pip.x)).toBeGreaterThan(60)
        expect(pip.grounded).toBe(true)
      }
    }
  })

  it('has its four sounds in order, lasts under five seconds and then is over', () => {
    const field = won()
    const heard: string[] = []
    let steps = 0
    while (field.stepEnding?.()) {
      steps += 1
      const cue = fistsFallCue(field.status().endingFrame ?? -1)
      if (cue !== null) heard.push(cue)
    }
    expect(heard).toEqual(['fists-drop', 'fists-win', 'fists-defeat', 'fists-hat-fall'])
    expect(steps).toBe(FISTS_ENDING_F - 1)
    expect(steps).toBeLessThan(300)
    expect(FISTS_FALL_WIND_F).toBeLessThan(FISTS_FALL_HAT_ON_F)
  })

  it('a key takes it to the burst, a second one to its end; one held over from the winning jump does nothing, nor one in the burst', () => {
    const field = won()
    field.stepEnding?.(true)
    expect(field.status().endingFrame).toBe(1)
    to(field, FISTS_FALL_KEY_F)
    expect(field.stepEnding?.(true)).toBe(true)
    expect(field.status().endingFrame).toBe(FISTS_FALL_BURST_F)
    expect(field.stepEnding?.(true)).toBe(true)
    expect(field.status().endingFrame).toBe(FISTS_FALL_BURST_F + 1)
    to(field, FISTS_FALL_BURST_F + FISTS_FALL_KEY_F)
    expect(field.stepEnding?.(true)).toBe(false)
  })

  it('keeps the plate dark but for the burst, shows no mark, no hint and no bubble, and turns the key slower and slower', () => {
    const field = won()
    const changes: number[] = []
    let before = find(field, 'fists-key')?.frame
    while (field.stepEnding?.()) {
      const names = sprites(field).map((s) => s.name)
      expect(names.filter((n) => /^fists-(ring|hint|cap|bubble|arrow)/.test(n))).toEqual([])
      const f = field.status().endingFrame ?? 0
      if (f < FISTS_FALL_BURST_F || f >= FISTS_FALL_WIND_F) expect(names).not.toContain('fists-pip-on')
      const now = find(field, 'fists-key')?.frame
      if (now !== before) changes.push(field.status().endingFrame ?? 0)
      before = now
    }
    expect(changes.filter((f) => f > FISTS_FALL_HAT_F)).toEqual([])
    expect(changes.filter((f) => f > FISTS_FALL_STAND_F && f < FISTS_FALL_WIND_F).length).toBeGreaterThan(5)
  })
})

describe('reduced motion in rounds 2 and 3', () => {
  it('he does not bounce after the trip, as he does without it', () => {
    for (const reduced of [false, true]) {
      const { sim, field } = room(3)
      field.setReducedMotion(reduced)
      open(sim, field, 140, 340)
      const heights = new Set<number>()
      for (let i = 0; i < 20; i += 1) {
        heights.add(find(field, 'fists-body')?.y ?? Number.NaN)
        stepSim(sim, NO_INPUT)
        put(sim, 340)
      }
      if (reduced) expect([...heights]).toEqual([FISTS_FLOOR_Y - 95])
      else expect(heights.size).toBeGreaterThan(3)
    }
  })

  it('nothing shakes, trembles, spins or puffs, and every sign that is needed stays', () => {
    for (const round of [2, 3] as const) {
      const { sim, field } = room(round)
      field.setReducedMotion(true)
      const seen = new Set<string>()
      const keys = new Set<number>()
      let stage = ''
      let stagePlaces = new Set<string>()
      const check = (): void => {
        const state = field.state
        for (const s of sprites(field)) seen.add(s.name)
        expect(find(field, 'fists-body')?.x).toBe(state.bossX - 28)
        const key = find(field, 'fists-key')?.frame
        if (state.stage !== 'charge' && state.stage !== 'lying' && state.stage !== 'crash') keys.add(key ?? -1)
        if (state.stage !== stage) stagePlaces = new Set()
        stage = state.stage
        if ((stage === 'stuck' || stage === 'lying') && state.stageFrame > 12) {
          stagePlaces.add(sprites(field).filter((s) => s.name === 'fists-fist').map((s) => s.x).join())
          expect(stagePlaces.size).toBe(1)
        }
      }
      // Once he misses, once he is opened.
      hold(sim, 40, () => field.state.stage === (round === 2 ? 'miss' : 'crash'), check)
      hold(sim, 40, () => field.state.stage === (round === 2 ? 'cover' : 'ready'), check)
      leaveEcho(sim, 140)
      hold(sim, 340, () => fistsLampLit(field.state), check)
      hold(sim, 340, () => !fistsLampLit(field.state), check)
      expect([...keys]).toEqual([0])
      const needed = round === 2
        ? ['fists-ring', 'fists-away', 'fists-arrow-one', 'fists-arrow-two', 'echo-timer-ring', 'echo-platform', 'fists-lamp-lit']
        : ['fists-ring', 'fists-arrow-two', 'fists-star', 'fists-lamp-lit', 'fists-tail']
      for (const name of needed) expect(seen, `round ${round}`).toContain(name)
    }
  })
})
