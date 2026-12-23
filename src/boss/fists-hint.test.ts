import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, stepSim, type BossSprite, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-fists.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import {
  FISTS_CENTER_X,
  FISTS_FLOOR_Y,
  FISTS_HINT_AFTER_F,
  FISTS_HINT_AGAIN_F,
  FISTS_HINT_CLEAR_F,
  FISTS_HINT_OFFSET,
  FISTS_HINT_RING_NEAR_PX,
  FISTS_HINT_Y,
  FISTS_RING_STAY_F,
  FISTS_RING_Y,
  fistsPhase,
  fistsSlamIn,
} from './fists.ts'
import {
  FISTS_ARROW_H,
  FISTS_ARROW_W,
  FISTS_ARROW_X,
  FISTS_ARROW_Y,
  FISTS_BUBBLE_W,
  FISTS_GLOW_H,
  FISTS_GLOW_W,
  FISTS_GLOW_X,
  FISTS_GLOW_Y,
  FISTS_HAT_H,
  FISTS_HAT_W,
  FISTS_HAT_X,
  FISTS_HAT_Y,
  FISTS_LEAP_CLEAR_F,
  FISTS_MARK_Y,
  type FistsField,
} from './fists-field.ts'
import { FISTS_MOVE_STEER_PX, FistsMoves, type FistsPath } from './fists-hint.ts'
import { runFistsNovice } from './fists-novice.ts'

const NO_INPUT: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

const SIDES = [-1, 1] as const
type Side = (typeof SIDES)[number]

/**
 * The room as the game builds it, the entrance over, and Pip standing with his middle at `middle`. An
 * `onlooker` cannot be hurt (the game's own assist), so he can stand still through every attack.
 */
function room(middle: number, onlooker = false): { sim: SimState; field: FistsField } {
  const assists = { ...NO_ASSISTS, invincible: onlooker }
  const sim = createSim(parseLevel(LEVEL_ROWS), assists, simRulesFor('test-fists'))
  const field = sim.boss as FistsField
  field.entranceStep?.(true)
  put(sim, middle)
  return { sim, field }
}

function put(sim: SimState, middle: number, feet = FISTS_FLOOR_Y): void {
  sim.player.x = middle - 6
  sim.player.y = feet - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
}

const spot = (side: Side): number => FISTS_CENTER_X + side * FISTS_HINT_OFFSET
const sprites = (field: FistsField): readonly BossSprite[] => field.status().sprites ?? []
const find = (field: FistsField, name: string): BossSprite | undefined => sprites(field).find((s) => s.name === name)
const hints = (field: FistsField): BossSprite[] =>
  sprites(field).filter((s) => s.name.startsWith('fists-hint') || s.name.startsWith('fists-cap'))
/** The caps shown, each with its frame: 1 is the key that is due. */
const caps = (field: FistsField): string[] =>
  hints(field).filter((s) => s.name.startsWith('fists-cap')).map((s) => `${s.name.slice(10)}:${s.frame}`)

/** Keep Pip standing at `middle` until `done`; fails rather than waiting for ever. */
function standUntil(sim: SimState, middle: number, done: () => boolean): void {
  for (let i = 0; i < 1000; i += 1) {
    if (done()) return
    stepSim(sim, NO_INPUT)
    put(sim, middle)
  }
  throw new Error('waited in vain')
}

function waitForHint(sim: SimState, field: FistsField, middle: number): void {
  standUntil(sim, middle, () => find(field, 'fists-hint-mark') !== undefined)
}

/** The step of a path as the keys a player presses for it. */
function inputAt(path: FistsPath, f: number, middle: number): SimInput {
  const leaping = f >= path.leapAt
  const toRight = FISTS_CENTER_X - middle
  return {
    ...NO_INPUT,
    jump: leaping || (f >= path.jumpAt && f <= path.echoAt),
    jumpPressed: f === path.leapAt || (f === path.jumpAt && path.jumpAt < path.leapAt),
    echoPressed: !leaping && f === path.echoAt,
    right: leaping && toRight > FISTS_MOVE_STEER_PX,
    left: leaping && -toRight > FISTS_MOVE_STEER_PX,
  }
}

describe('the way the figure goes', () => {
  it.each(SIDES)('is a run of the real sim, step for step, and its last step is a hit (side %i)', (side) => {
    const path = new FistsMoves().onSide(side)
    const { sim, field } = room(spot(side))
    stepSim(sim, NO_INPUT)
    expect(path.length).toBeGreaterThan(80)
    for (let f = 0; f < path.length; f += 1) {
      expect(field.state.hitsLanded, `step ${f}`).toBe(0)
      stepSim(sim, inputAt(path, f, sim.player.x + 6))
      expect(sim.player.x + 6, `middle on step ${f}`).toBe(path.mid[f])
      expect(sim.player.y + sim.player.h, `feet on step ${f}`).toBe(path.feet[f])
      if (f === path.echoAt) expect(sim.field.echoes).toHaveLength(1)
    }
    expect(field.state.hitsLanded).toBe(1)
    expect(sim.deaths).toBe(0)
    // The dashed platform hangs where that Echo really was.
    expect(Math.abs(sim.field.echoes[0].y - FISTS_HINT_Y)).toBeLessThan(1)
    expect(sim.field.echoes[0].x).toBe(spot(side) - 16)
  })

  it.each(SIDES)('from an Echo the player left himself, it is a real run too, wherever that Echo is (side %i)', (side) => {
    const moves = new FistsMoves()
    let ways = 0
    for (const off of [38, 46, 52, 60, 68]) {
      for (const up of [40, 52, 63]) {
        const x = FISTS_CENTER_X + side * off - 16
        const y = FISTS_FLOOR_Y - up
        expect(moves.aimFrom(x, y), `${off} px beside, ${up} px up`).toBe(true)
        const { sim, field } = room(x + 16)
        sim.field.echoes.push({ x, y, w: 32, h: 4, life: 240 })
        put(sim, x + 16, y)
        sim.player.onPlatform = true
        for (let f = 0; f < moves.own.length; f += 1) {
          stepSim(sim, inputAt(moves.own, f, sim.player.x + 6))
          expect(sim.player.x + 6).toBe(moves.own.mid[f])
          expect(sim.player.y + sim.player.h).toBe(moves.own.feet[f])
        }
        expect(field.state.hitsLanded).toBe(1)
        ways += 1
      }
    }
    expect(ways).toBe(15)
  })

  it('knows an Echo that leads nowhere: too low, or too far from him', () => {
    const moves = new FistsMoves()
    expect(moves.aimFrom(spot(-1) - 16, FISTS_FLOOR_Y - 24)).toBe(false)
    expect(moves.own.length).toBe(0)
    expect(moves.aimFrom(FISTS_CENTER_X - 96 - 16, FISTS_FLOOR_Y - 63)).toBe(false)
    expect(moves.aimFrom(spot(-1) - 16, FISTS_FLOOR_Y - 63)).toBe(true)
  })
})

describe('the hint follows what the player has done', () => {
  it.each(SIDES)('jump key on the mark, Echo key in the air, then the leap from his own Echo (side %i)', (side) => {
    const far = side < 0 ? 40 : 340
    const { sim, field } = room(far, true)
    waitForHint(sim, field, far)
    const mark = find(field, 'fists-hint-mark')
    expect((mark?.x ?? 0) + (mark?.w ?? 0) / 2).toBe(spot(side))
    // From far away it shows the whole move: each key lights in turn.
    const lit: string[] = []
    for (let i = 0; i < 160; i += 1) {
      const now = caps(field).find((c) => c.endsWith(':1'))
      if (now !== undefined && lit.at(-1) !== now) lit.push(now)
      stepSim(sim, NO_INPUT)
      put(sim, far)
      if (lit.length === 3) break
    }
    expect(lit).toEqual(['jump:1', 'echo:1', 'leap:1'])

    // On the mark, with time enough: the jump key and nothing else is due, and stays due.
    const near = room(far, true)
    standUntil(near.sim, far, () => fistsPhase(near.field.state) === 'lie')
    put(near.sim, spot(side))
    for (let i = 0; i < 40; i += 1) {
      stepSim(near.sim, NO_INPUT)
      expect(caps(near.field)).toEqual(['jump:1', 'echo:0', 'leap:0'])
    }
    // In the air: only the Echo key.
    for (let i = 0; i < 20; i += 1) stepSim(near.sim, { ...NO_INPUT, jump: true, jumpPressed: i === 0 })
    expect(caps(near.field)).toEqual(['echo:1'])
    // He left one: not from the beginning again, but the way on from exactly there.
    stepSim(near.sim, { ...NO_INPUT, jump: true, echoPressed: true })
    expect(near.sim.field.echoes).toHaveLength(1)
    expect(caps(near.field).map((c) => c.split(':')[0])).toEqual(['leap'])
    expect(find(near.field, 'fists-hint-mark')).toBeUndefined()
    for (let i = 0; i < 40 && !near.sim.player.onPlatform; i += 1) stepSim(near.sim, NO_INPUT)
    expect(near.sim.player.onPlatform).toBe(true)
    expect(caps(near.field)).toEqual(['leap:1'])
    const cap = find(near.field, 'fists-cap-leap')
    // The way to him: right from the left side, left from the right one.
    expect(cap?.flip === true).toBe(side > 0)
  })

  it('starts over when his Echo leads nowhere, or has gone', () => {
    const { sim, field } = room(40, true)
    standUntil(sim, 40, () => fistsPhase(field.state) === 'lie')
    put(sim, spot(-1))
    // Left on the way up at once: far too low.
    for (let i = 0; i < 4; i += 1) stepSim(sim, { ...NO_INPUT, jump: true, jumpPressed: i === 0, echoPressed: i === 3 })
    expect(sim.field.echoes).toHaveLength(1)
    expect(caps(field).map((c) => c.split(':')[0])).toEqual(['jump', 'echo', 'leap'])
    // A good one is offered until it is about to go.
    sim.field.echoes.length = 0
    sim.field.echoes.push({ x: spot(-1) - 16, y: 130, w: 32, h: 4, life: 240 })
    put(sim, spot(-1), 130)
    stepSim(sim, NO_INPUT)
    expect(caps(field)).toEqual(['leap:1'])
    sim.field.echoes[0].life = 20
    stepSim(sim, NO_INPUT)
    expect(caps(field)).not.toEqual(['leap:1'])
  })
})

describe('when the hint shows', () => {
  it('is gone during the entrance, while the lamp is dark, after the win, and comes back after a death', () => {
    // The entrance: even with the wait for the hint long over.
    const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-fists'))
    const entering = sim.boss as FistsField
    for (let i = 0; i < 94; i += 1) {
      stepSim(sim, NO_INPUT)
      expect(entering.status().entrance).toBe(true)
      expect(hints(entering), `entrance step ${i}`).toHaveLength(0)
    }
    expect(entering.state.sinceHit).toBeGreaterThanOrEqual(FISTS_HINT_AFTER_F)

    const a = room(40, true)
    waitForHint(a.sim, a.field, 40)
    // A hit: gone at once, for as long as the lamp is dark, and longer than before the first hit.
    put(a.sim, FISTS_CENTER_X, 93)
    a.sim.player.vy = 1
    a.sim.player.grounded = false
    stepSim(a.sim, NO_INPUT)
    expect(a.field.state.hitsLanded).toBe(1)
    let quiet = 0
    for (let i = 0; i < 700 && hints(a.field).length === 0; i += 1) {
      stepSim(a.sim, NO_INPUT)
      put(a.sim, 40)
      quiet += 1
    }
    expect(quiet).toBeGreaterThanOrEqual(90 + FISTS_HINT_AGAIN_F - 1)
    expect(quiet).toBeLessThan(700)
    // A death: a moment alone, then the hint again.
    a.field.respawn()
    stepSim(a.sim, NO_INPUT)
    expect(hints(a.field)).toHaveLength(0)
    waitForHint(a.sim, a.field, 40)
    expect(a.field.state.sinceHit).toBe(FISTS_HINT_AFTER_F)
    // The win and its ending.
    a.field.state.hp = 0
    a.field.beginEnding?.()
    expect(hints(a.field)).toHaveLength(0)
  })

  it('never sends Pip under a fist: no mark while a slam is due on it, wherever he stands', () => {
    let withheld = 0
    let shown = 0
    for (let middle = 24; middle <= 360; middle += 8) {
      const { sim, field } = room(middle, true)
      for (let f = 0; f < 600; f += 1) {
        stepSim(sim, NO_INPUT)
        put(sim, middle)
        const mark = find(field, 'fists-hint-mark')
        const state = field.state
        const phase = fistsPhase(state)
        const struck = phase === 'slam' || phase === 'floor' || (phase === 'announce' && fistsSlamIn(state) <= FISTS_RING_STAY_F)
        const at = spot(middle < FISTS_CENTER_X ? -1 : 1)
        if (struck && Math.abs(state.ringX - at) < FISTS_HINT_RING_NEAR_PX) {
          expect(mark, `Pip at ${middle}, frame ${f}`).toBeUndefined()
          withheld += 1
        } else if (mark !== undefined) shown += 1
      }
    }
    // Both happen, or the check above says nothing.
    expect(withheld).toBeGreaterThan(500)
    expect(shown).toBeGreaterThan(5000)
  })

  it('stops inviting a Pip on the mark in time for him to be off it, and offers the leap while it still saves him', () => {
    for (let late = 0; late <= 30; late += 6) {
      const { sim, field } = room(240)
      // He steps onto the mark in the pause between two attacks and jumps `late` frames after the last invitation.
      standUntil(sim, 240, () => fistsPhase(field.state) === 'announce' && fistsSlamIn(field.state) <= FISTS_RING_STAY_F)
      standUntil(sim, 40, () => field.state.cycle === 1)
      put(sim, spot(-1))
      stepSim(sim, NO_INPUT)
      expect(find(field, 'fists-hint-mark')).toBeDefined()
      standUntil(sim, spot(-1), () => find(field, 'fists-hint-mark') === undefined)
      expect(fistsSlamIn(field.state)).toBe(FISTS_HINT_CLEAR_F - 1)
      for (let i = 0; i < late; i += 1) stepSim(sim, NO_INPUT)
      const path = new FistsMoves().left
      let first = true
      for (let f = path.jumpAt; f < path.landAt; f += 1) stepSim(sim, inputAt(path, f, sim.player.x + 6))
      for (let i = 0; i < 80 && field.state.hitsLanded === 0; i += 1) {
        const middle = sim.player.x + 6
        stepSim(sim, { ...NO_INPUT, jump: true, jumpPressed: first, right: middle < FISTS_CENTER_X - 10, left: middle > FISTS_CENTER_X + 10 })
        first = false
      }
      expect(field.state.hitsLanded, `${late} frames late`).toBe(1)
      expect(sim.deaths, `${late} frames late`).toBe(0)
    }
  })

  it('gets its figure onto the lamp in every showing, wherever in the room Pip waits', () => {
    let cutShort = 0
    for (let middle = 24; middle <= 360; middle += 4) {
      const { sim, field } = room(middle, true)
      let on = false
      let reached = false
      let first = -1
      let showings = 0
      for (let f = 1; f <= 1500; f += 1) {
        stepSim(sim, NO_INPUT)
        put(sim, middle)
        const shown = find(field, 'fists-hint-mark') !== undefined
        if (on && !shown) {
          expect(reached, `Pip at ${middle}, the showing that ends on frame ${f}`).toBe(true)
          reached = false
          cutShort += 1
        }
        if (shown && !on) showings += 1
        on = shown
        const figure = find(field, 'fists-hint-pip')
        // On the lamp: his middle within its 20 px and his feet in its band.
        if (figure === undefined) continue
        const feet = figure.y + figure.h - 1
        if (Math.abs(figure.x + figure.w / 2 - FISTS_CENTER_X) <= 20 && feet >= 89 && feet <= 97) {
          reached = true
          if (first < 0) first = f
        }
      }
      expect(showings, `Pip at ${middle}`).toBeGreaterThan(0)
      expect(first, `Pip at ${middle}`).toBeGreaterThan(0)
      expect(first, `Pip at ${middle}`).toBeLessThan(900)
    }
    // Some showings do end before a slam, or the check above says nothing.
    expect(cutShort).toBeGreaterThan(100)
  })

  it('has shown the whole move once before the first slam falls, wherever Pip waits, also after a death', () => {
    for (let middle = 24; middle <= 360; middle += 8) {
      const { sim, field } = room(middle, true)
      for (const start of ['fight', 'death'] as const) {
        if (start === 'death') field.respawn()
        let up = -1
        let landed = -1
        let slam = -1
        for (let f = 1; f <= 400 && slam < 0; f += 1) {
          stepSim(sim, NO_INPUT)
          put(sim, middle)
          const figure = find(field, 'fists-hint-pip')
          if (figure !== undefined) {
            if (up < 0) up = f
            const feet = figure.y + figure.h - 1
            if (landed < 0 && Math.abs(figure.x + figure.w / 2 - FISTS_CENTER_X) <= 20 && feet >= 89 && feet <= 97) landed = f
          }
          if (fistsPhase(field.state) === 'slam') slam = f
        }
        expect(up, `Pip at ${middle}, ${start}`).toBe(FISTS_HINT_AFTER_F)
        expect(landed, `Pip at ${middle}, ${start}`).toBeGreaterThan(up)
        // And there is time left to walk to the mark and do it.
        expect(slam - landed, `Pip at ${middle}, ${start}`).toBeGreaterThan(60)
      }
    }
  })

  it('leaves the ring on top: it is drawn after the hint, and the mark is below its rows', () => {
    const { sim, field } = room(40, true)
    let together = 0
    for (let f = 0; f < 600; f += 1) {
      stepSim(sim, NO_INPUT)
      put(sim, 40)
      const names = sprites(field).map((s) => s.name)
      const ring = names.indexOf('fists-ring')
      if (ring < 0 || hints(field).length === 0) continue
      together += 1
      expect(ring).toBeGreaterThan(Math.max(...names.map((n, i) => (/^fists-(hint|cap)/.test(n) ? i : -1))))
    }
    expect(together).toBeGreaterThan(50)
    expect(FISTS_MARK_Y).toBeGreaterThanOrEqual(FISTS_RING_Y + 8)
  })
})

describe('a showing that is cut off by the next fist', () => {
  it('does not start again for a moment after a hop on the mark without an Echo', () => {
    let hops = 0
    for (let at = 400; at <= 445; at += 1) {
      const { sim, field } = room(spot(-1), true)
      let on = 0
      let reached = false
      const wasOver: number[] = []
      for (let f = 1; f <= 700; f += 1) {
        stepSim(sim, { ...NO_INPUT, jump: f >= at && f < at + 20, jumpPressed: f === at })
        if (f < at) put(sim, spot(-1))
        const figure = find(field, 'fists-hint-pip')
        if (f <= at) continue
        // From the hop on: every time the figure comes up, it gets onto the lamp before it goes.
        if (figure === undefined) {
          if (on > 0 && !reached) wasOver.push(on)
          on = 0
          reached = false
          continue
        }
        on += 1
        const feet = figure.y + figure.h - 1
        if (Math.abs(figure.x + figure.w / 2 - FISTS_CENTER_X) <= 20 && feet >= 89 && feet <= 97) reached = true
      }
      expect(wasOver, `hop on frame ${at}: showings cut short, in frames`).toEqual([])
      hops += 1
    }
    expect(hops).toBe(46)
  })

  it('offers the leap with its key until 25 frames before the slam, and not after', () => {
    const { sim, field } = room(240, true)
    standUntil(sim, 40, () => fistsPhase(field.state) === 'announce')
    sim.field.echoes.push({ x: spot(-1) - 16, y: 130, w: 32, h: 4, life: 240 })
    let offered = 0
    for (let i = 0; i < 60 && fistsPhase(field.state) === 'announce'; i += 1) {
      put(sim, spot(-1), 130)
      sim.player.onPlatform = true
      stepSim(sim, NO_INPUT)
      if (fistsPhase(field.state) !== 'announce') break
      const leap = caps(field).includes('leap:1')
      expect(leap, `${fistsSlamIn(field.state)} frames before the slam`).toBe(fistsSlamIn(field.state) >= FISTS_LEAP_CLEAR_F)
      if (leap) offered += 1
    }
    expect(offered).toBeGreaterThan(20)
  })
})

describe('the bubble', () => {
  it.each(SIDES)('stays clear of hat, lamp and arrow, on the side Pip is not on, its tail at him (Pip side %i)', (side) => {
    const { sim, field } = room(FISTS_CENTER_X + side * 24)
    for (let i = 0; i < 60 && field.state.clonks === 0; i += 1) stepSim(sim, { ...NO_INPUT, jump: true, jumpPressed: i === 0 })
    const bubble = find(field, 'fists-bubble-clonk')
    if (bubble === undefined) throw new Error('no bubble after a clonk')
    for (const [name, x, y, w, h] of [
      ['hat', FISTS_HAT_X, FISTS_HAT_Y, FISTS_HAT_W, FISTS_HAT_H],
      ['lamp and glow', FISTS_GLOW_X, FISTS_GLOW_Y, FISTS_GLOW_W, FISTS_GLOW_H],
      ['arrow', FISTS_ARROW_X, FISTS_ARROW_Y, FISTS_ARROW_W, FISTS_ARROW_H],
    ] as const) {
      const over = bubble.x < x + w && bubble.x + bubble.w > x && bubble.y < y + h && bubble.y + bubble.h > y
      expect(over, name).toBe(false)
    }
    // The tail's tip is the end of the picture next to him: a few px from the brim, level with his face.
    const tip = side < 0 ? bubble.x : bubble.x + FISTS_BUBBLE_W
    expect(Math.abs(tip - FISTS_CENTER_X)).toBeLessThan(26)
    expect(Math.sign(bubble.x + bubble.w / 2 - FISTS_CENTER_X)).toBe(-side)
    expect(bubble.flip === true).toBe(side > 0)
  })
})

describe('reduced motion', () => {
  it('shows the steps as still pictures: figure at both ends, the Echo, all keys plain', () => {
    const { sim, field } = room(40, true)
    field.setReducedMotion(true)
    waitForHint(sim, field, 40)
    const still = JSON.stringify(hints(field))
    for (let i = 0; i < 200; i += 1) {
      stepSim(sim, NO_INPUT)
      put(sim, 40)
      expect(JSON.stringify(hints(field)), `step ${i}`).toBe(still)
    }
    const names = hints(field).map((s) => s.name)
    expect(names.filter((n) => n === 'fists-hint-pip')).toHaveLength(2)
    expect(names).toContain('fists-hint-echo')
    expect(names).toContain('fists-hint-mark')
    expect(caps(field)).toEqual(['jump:2', 'echo:2', 'leap:2'])
    // With motion the same wait shows more than one picture.
    const moving = room(40, true)
    waitForHint(moving.sim, moving.field, 40)
    const seen = new Set<string>()
    for (let i = 0; i < 100; i += 1) {
      stepSim(moving.sim, NO_INPUT)
      put(moving.sim, 40)
      seen.add(JSON.stringify(hints(moving.field)))
    }
    expect(seen.size).toBeGreaterThan(20)
  })
})

describe('a player who knows only what the hint shows', () => {
  it('lands the first hit within 15 seconds in at least nine runs of ten, from either side', () => {
    for (const startX of [undefined, 340]) {
      for (const dodges of [false, true]) {
        let hits = 0
        for (let seed = 1; seed <= 60; seed += 1) if (runFistsNovice({ seed, dodges, startX }).firstHitFrame > 0) hits += 1
        expect(hits, `start ${startX ?? 'spawn'}, dodges ${dodges}`).toBeGreaterThanOrEqual(54)
      }
    }
  })
})
