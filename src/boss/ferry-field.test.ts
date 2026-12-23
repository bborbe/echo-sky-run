import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { createFerryField, type FerryField } from './ferry-field.ts'
import {
  FERRY_BARREL_WARN_F, FERRY_BERTH_COLS, FERRY_CAST_OFF_PX, FERRY_CRATE_CRASH_F, FERRY_CRATE_FALL_F, FERRY_CRATE_WARN_F, FERRY_DECK_Y, FERRY_FIRST_F, FERRY_FLAG_COLS,
  FERRY_FLIGHT_F, FERRY_LAMP_PX,
  FERRY_WALL_COLS, ferryAttack, ferryCrateBox, ferryLampLit, ferryPhase,
} from './ferry.ts'
import { FERRY_CRATE_LANDS_F } from './ferry-show.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { CARGO_INDEX, FERRIER_ROOM, LEVEL_META, LEVEL_ROWS } from '../levels/test/test-ferrier.level.ts'
import { arriveAt, carefulFrom, carefulPlayer, cross, FERRIER_MAP, ferrierSim, IDLE, playRoom, takeOffs, type Crossing } from '../levels/test/test-ferrier.runs.ts'
import { PLAYER_W, RUN_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { Camera, VIEW_H } from '../render/camera.ts'
import { viewSettles } from '../render/view-rest.ts'
import { cloneSim, stateKey } from '../toolkit/reachability.ts'

// The fight on its own room, by key presses through the real step.

const ferryOf = (sim: SimState) => sim.cargo.cargo[CARGO_INDEX.ferry]
const fightOf = (sim: SimState) => (sim.boss as FerryField).state
const step = (sim: SimState, input: Partial<SimInput> = {}): void => stepSim(sim, { ...IDLE, ...input })
const flagX = (round: number): number => FERRY_FLAG_COLS[round] * TILE
const berthX = (round: number): number => FERRY_BERTH_COLS[round] * TILE

/** The camera of a 16:9 window, moved along as the renderer does. */
function follow(camera: Camera, sim: SimState): void {
  const p = sim.player
  camera.update(p.x, p.y, p.h, FERRIER_MAP.cols * TILE, FERRIER_MAP.rows * TILE, p.vx, viewSettles(p, sim.field.echoes, sim.cargo.cargo), 1, sim.boss?.keepsInView, sim.boss?.status().viewRight)
}
function camera(width = 398): Camera {
  const c = new Camera()
  c.setViewWidth(width)
  return c
}

describe('a careful player', () => {
  it('wins from the spawn without a scratch, twice the same, and his keys alone give the same run', () => {
    const one = playRoom()
    const two = playRoom()
    expect([one.sim.goalReached, one.sim.deaths, fightOf(one.sim).damageTaken, fightOf(one.sim).hitsLanded]).toEqual([true, 0, 0, 3])
    expect(two.inputs).toEqual(one.inputs)
    const again = createSim(FERRIER_MAP, undefined, simRulesFor(LEVEL_META.id))
    for (const input of one.inputs) stepSim(again, input)
    expect([again.goalReached, again.frames, again.player.x, again.player.y]).toEqual([true, one.sim.frames, one.sim.player.x, one.sim.player.y])
  })

  it('never lands the third hit, nor the second, when his Echoes stand still', () => {
    for (const round of [0, 1, 2] as const) {
      const { sim } = playRoom(round, { standing: true, limit: 3000 })
      expect([sim.goalReached, fightOf(sim).hitsLanded]).toEqual([false, Math.max(1, round)])
      expect(sim.deaths).toBeGreaterThan(2)
    }
  })

  it('sees the stern all the way, and everything thrown from its first frame on', () => {
    const cam = camera()
    let chased = 0
    let warned = 0
    let highest = Infinity
    const box = { x: 0, y: 0, w: 0, h: 0 }
    playRoom(0, {
      each: (sim) => {
        follow(cam, sim)
        const p = sim.player
        const ferry = ferryOf(sim)
        const fight = fightOf(sim)
        highest = Math.min(highest, p.y - cam.y)
        if (fight.round === 2 && ferry.sailed > 0) {
          chased += 1
          expect(ferry.x, `stern on frame ${sim.frames}`).toBeLessThan(cam.x + 398)
          expect(ferry.x + ferry.w).toBeGreaterThan(cam.x)
          expect(ferry.y).toBeLessThan(cam.y + VIEW_H)
        }
        if (ferryPhase(fight) !== 'warn') return
        warned += 1
        if (ferryAttack(fight) === 'crate') {
          ferryCrateBox(fight, box)
          expect(box.x + box.w).toBeLessThan(cam.x + 398)
          expect(box.y).toBeGreaterThan(cam.y)
        } else expect(fight.x + 144).toBeLessThan(cam.x + 398)
      },
    })
    expect(chased).toBeGreaterThan(200)
    expect(warned).toBeGreaterThan(90)
    expect(highest).toBeGreaterThan(8)
  })
})

describe('the view on his deck', () => {
  it('shows all of him, Pip and the crate wherever Pip waits at the stern, at 16:9 and at 4:3', () => {
    const box = { x: 0, y: 0, w: 0, h: 0 }
    for (const width of [398, 299]) {
      for (const round of [0, 1, 2] as const) {
        for (const at of [0, 24, 50]) {
          const sim = ferrierSim(round, { x: berthX(round) + at })
          const cam = camera(width)
          let seen = 0
          for (let f = 0; f < 240; f++) {
            step(sim)
            const before = cam.x
            follow(cam, sim)
            // It glides over at 4 px a frame at most, and in round 3 she drifts half a px more.
            if (f > 0) expect(Math.abs(cam.x - before), `frame ${f}`).toBeLessThanOrEqual(4.5)
            if (f < 60) continue
            const name = `${width} round ${round + 1} at ${at}, frame ${f}`
            // His face and both ears, Pip whole with some room behind him.
            expect(ferryOf(sim).x + 248, name).toBeLessThanOrEqual(cam.x + width)
            expect(ferryOf(sim).x + 185, name).toBeGreaterThan(cam.x)
            expect(sim.player.x - cam.x, name).toBeGreaterThanOrEqual(24)
            if (!ferryCrateBox(fightOf(sim), box)) continue
            seen += 1
            expect(box.x, name).toBeGreaterThan(cam.x)
            expect(box.x + box.w, name).toBeLessThan(cam.x + width)
          }
          if (round !== 1) expect(seen).toBeGreaterThan(40)
        }
      }
    }
  })

  it('comes back to Pip, without a jump, when the burst has blown him off', () => {
    const cam = camera()
    const plain = camera()
    let last = 0
    let checked = 0
    playRoom(0, {
      limit: 900,
      each: (sim) => {
        follow(cam, sim)
        const p = sim.player
        plain.update(p.x, p.y, p.h, FERRIER_MAP.cols * TILE, FERRIER_MAP.rows * TILE, p.vx, viewSettles(p, sim.field.echoes, sim.cargo.cargo), 1, sim.boss?.keepsInView)
        // The view is Pip's own, moved over by an amount that only ever glides.
        const over = cam.x - plain.x
        expect(over).toBeGreaterThanOrEqual(0)
        expect(Math.abs(over - last), `frame ${sim.frames}`).toBeLessThanOrEqual(4.001)
        last = over
        if (sim.frames < 620 || sim.frames > 900) return
        checked += 1
        expect(cam.x).toBeCloseTo(plain.x, 6)
      },
    })
    expect(checked).toBeGreaterThan(200)
  })
})

describe('waiting', () => {
  it('costs nothing in 600 frames on each pier, at its very edge, on the container and at the stern', () => {
    const placesOf = (sim: SimState, load: boolean): number[][] =>
      sim.cargo.cargo.filter((_, i) => load || i !== CARGO_INDEX.load).map((c) => [c.x, c.y])
    const places: [string, SimState, boolean][] = [
      ['quay', ferrierSim(0), false],
      ['container', ferrierSim(0, { x: 22 * TILE }), true],
      ['pier B', ferrierSim(1), false],
      ['the edge of pier B', ferrierSim(1, { x: 78 * TILE - 1 }), false],
      ['pier C', ferrierSim(2), false],
      ['the edge of pier C', ferrierSim(2, { x: 128 * TILE - 1 }), false],
      ...([0, 1, 2] as const).map((round): [string, SimState, boolean] => [`stern ${round}`, ferrierSim(round, { x: berthX(round) + 20 }), true]),
    ]
    for (const [name, sim, moves] of places) {
      step(sim)
      // In round 3 he has the load's mark behind him: it hangs open, far out of the picture.
      const load = !name.endsWith('C')
      const settled = placesOf(sim, load)
      for (let f = 0; f < 600; f++) step(sim)
      expect([sim.deaths, sim.invuln, fightOf(sim).damageTaken], name).toEqual([0, 0, 0])
      // A pier is a place to look from: the ferry and the load wait with him.
      if (!moves) expect(placesOf(sim, load), name).toEqual(settled)
    }
  })

  it('at the end of her voyage she lies still and the fight goes on', () => {
    const sim = ferrierSim(2, { x: berthX(2) + 20 })
    for (let f = 0; f < 1600; f++) step(sim)
    expect(ferryOf(sim).sailed).toBe(640)
    const x = ferryOf(sim).x
    step(sim)
    expect([ferryOf(sim).x, sim.deaths, sim.cargoRiding]).toEqual([x, 0, CARGO_INDEX.ferry])
    const player = carefulPlayer(sim)
    for (let f = 0; f < 900 && !sim.goalReached; f++) stepSim(sim, player())
    expect(sim.goalReached).toBe(true)
  })
})

describe('the boiler', () => {
  /** Run from the stern and jump at a deck px; what the first jump comes to. */
  function jumpAt(round: 0 | 2, at: number, hold: number, sprint: boolean): { hit: boolean; back: number; clonks: number } {
    const sim = ferrierSim(round, { x: berthX(round) + 20 })
    const deck = (): number => sim.player.x - ferryOf(sim).x
    const before = Math.max(round, 0)
    let jumped = -1
    for (let f = 0; f < 300; f++) {
      // In the chase the lamp is dark until one whole attack has passed: wait it out at the stern, where
      // nothing reaches, before the jump is tried on the lit lamp.
      const dark = round === 2 && !fightOf(sim).armed
      if (!dark && fightOf(sim).attackF < 0) fightOf(sim).waitF = 99
      if (dark) step(sim, { ...IDLE, left: deck() > 22, right: deck() < 18 })
      else {
        if (jumped < 0 && f > 5 && deck() >= at) jumped = f
        step(sim, { right: true, sprint, jump: jumped >= 0 && f - jumped < hold, jumpPressed: f === jumped })
      }
      if (fightOf(sim).round > before) return { hit: true, back: deck(), clonks: fightOf(sim).clonks }
      if (jumped >= 0 && f > jumped + 3 && sim.player.grounded) break
    }
    return { hit: false, back: deck(), clonks: fightOf(sim).clonks }
  }

  it('takes every jump that gets as high as its top, from half the deck, and pushes nobody', () => {
    for (const round of [0, 2] as const) {
      for (const sprint of [false, true]) {
        for (let at = 100; at <= 131; at++) {
          const { hit, clonks } = jumpAt(round, at, 24, sprint)
          expect([hit, clonks], `round ${round + 1}, jump at ${at}`).toEqual([true, 0])
        }
      }
    }
  })

  it('needs a stomp from above: a hop too low for it, and any run against it, ends at its foot', () => {
    for (const round of [0, 2] as const) {
      for (let at = 100; at <= 131; at += 3) {
        const { hit, back, clonks } = jumpAt(round, at, 1, false)
        expect([hit, clonks]).toEqual([false, 0])
        // Never back under the crate, which comes down on px 72 to 120.
        expect(back).toBeGreaterThanOrEqual(100)
      }
    }
  })

  it('is a safe wall: whoever leans on it through every attack of a round is neither moved nor hurt', () => {
    for (const round of [0, 1, 2] as const) {
      const sim = ferrierSim(round, { x: berthX(round) + 125 })
      for (let f = 0; f < 700; f++) {
        step(sim, { right: true })
        if (f > 60) expect(sim.player.x - ferryOf(sim).x, `round ${round + 1}, frame ${f}`).toBe(132)
      }
      expect([sim.deaths, fightOf(sim).damageTaken, fightOf(sim).clonks]).toEqual([0, 0, 0])
    }
  })
})

describe('a crate on its way down', () => {
  it('shows its dust and shake on the frame it lands, not on the frame it lets go', () => {
    const sim = ferrierSim(0)
    step(sim)
    sim.player.x = fightOf(sim).x + 20
    sim.player.y = FERRY_DECK_Y - sim.player.h
    const seen: [number, string | null][] = []
    for (let f = 0; f < 400; f++) {
      step(sim)
      const s = fightOf(sim)
      if (ferryAttack(s) !== 'crate' || s.attackF < FERRY_CRATE_WARN_F || s.attackF > FERRY_CRATE_LANDS_F + 2) continue
      seen.push([s.attackF, sim.boss!.status().telegraph])
    }
    const first = seen.filter(([af]) => af <= FERRY_CRATE_LANDS_F + 2).slice(0, FERRY_CRATE_LANDS_F + 3 - FERRY_CRATE_WARN_F)
    expect(first.length).toBe(FERRY_CRATE_LANDS_F + 3 - FERRY_CRATE_WARN_F)
    for (const [af, telegraph] of first) expect(telegraph, `frame ${af}`).toBe(af >= FERRY_CRATE_LANDS_F ? 'slam' : null)
  })
})

describe('the ferry in the chase', () => {
  it('casts off when he jumps, is slower than a running Echo on every frame, and comes home when he turns back', () => {
    const won = cross({ round: 2, echo: 'fast', sprint: true, full: false, tall: false, late: 4, hold: 40, echoAt: 26, hopAt: 40, steer: true })
    expect(won).not.toBeNull()
    const sim = ferrierSim(2, { x: 2040 })
    let fastest = 0
    const turnBack = (): void => {
      for (let f = 0; f < 12; f++) step(sim, { right: true, jump: true, jumpPressed: f === 0 })
      for (let f = 0; f < 45; f++) {
        step(sim, { left: true, jump: true })
        fastest = Math.max(fastest, ferryOf(sim).x - ferryOf(sim).prevX)
      }
    }
    step(sim)
    turnBack()
    expect(fastest).toBe(2)
    expect(fastest).toBeLessThan(RUN_MAX)
    for (let f = 0; f < 60; f++) step(sim)
    expect([sim.deaths, ferryOf(sim).x]).toEqual([0, berthX(2)])
  })

  it('casts off at full speed again after Pip was aboard and jumped back to the pier, and a standing Echo does not get across', () => {
    // Aboard in the chase, she slows to her boarded speed; Pip goes back to the pier and she comes home.
    const sim = ferrierSim(2, { standing: true, x: berthX(2) + 40 })
    step(sim)
    for (let f = 0; f < 30; f++) step(sim)
    expect(ferryOf(sim).boarded).toBe(true)
    expect(ferryOf(sim).sailed).toBeGreaterThan(0)
    sim.player.x = flagX(2) + 2
    sim.player.y = FERRY_DECK_Y - sim.player.h
    for (let f = 0; f < 400 && ferryOf(sim).sailed > 0; f++) step(sim)
    expect([ferryOf(sim).sailed, ferryOf(sim).boarded]).toEqual([0, false])
    // The next cast-off starts at her first stretch's full speed, not her boarded drift.
    sim.player.x = (FERRIER_ROOM.pierC[1] + 1) * TILE - 20
    sim.player.y = FERRY_DECK_Y - sim.player.h
    let first = -1
    for (let f = 0; f < 60; f++) {
      const before = ferryOf(sim).x
      step(sim, { right: true, sprint: true, jump: true, jumpPressed: f === 0 })
      const dx = ferryOf(sim).x - before
      if (dx > 0) { first = dx; break }
    }
    expect(first).toBe(2)
    // A standing Echo, which the chase leaves behind, does not reach her deck.
    const won = cross({ round: 2, echo: 'standing', sprint: true, full: false, tall: false, late: 4, hold: 40, echoAt: 26, hopAt: 40, steer: true }, 480, undefined, sim)
    expect(won).toBeNull()
  })
})

describe('a frozen still before the first step', () => {
  it('shows the ferry in the round Pip spawns in, in the evening of round 3', () => {
    const sim = ferrierSim(2, { x: 1810 })
    sim.boss?.prime?.(sim.cargo, sim.player.x)
    const st = sim.boss!.status()
    expect([st.dusk, st.hp]).toEqual([1, 1])
    expect(ferryOf(sim).x).toBe(berthX(2))
    expect(st.sprites?.some((s) => s.name === 'ferry-hull' && s.x === berthX(2))).toBe(true)
  })
})

describe('the chase’s lamp', () => {
  it('starts the first attack at once when he comes aboard in her cast-off, and keeps the usual wait once she has sailed past it', () => {
    const early = ferrierSim(2, { x: berthX(2) + 20 })
    while (!fightOf(early).cameAboard) step(early)
    expect([fightOf(early).cameAboard, fightOf(early).attackF, ferryPhase(fightOf(early))]).toEqual([true, 0, 'warn'])
    // A fast Echo rides her deck to her boiler and drops him there late: the first warning waits its 30 frames.
    const late = arriveAt({ round: 2, echo: 'fast', sprint: true, full: false, tall: false, late: 0, hold: 16, echoAt: 8, hopAt: 36, steer: false })
    expect(late).not.toBeNull()
    const sim = late!.sim
    let f = 0
    while (!fightOf(sim).cameAboard && f < 400) {
      step(sim, IDLE)
      f += 1
    }
    expect(ferryOf(sim).sailed).toBeGreaterThanOrEqual(FERRY_CAST_OFF_PX)
    expect(fightOf(sim).attackF).toBe(-1)
    // The boarding frame is the first of the usual 30: the warning starts on the 30th.
    for (let i = 1; i < FERRY_FIRST_F - 1; i++) {
      step(sim, IDLE)
      expect(fightOf(sim).attackF, `frame ${i}`).toBe(-1)
    }
    step(sim, IDLE)
    expect([fightOf(sim).attackF, ferryPhase(fightOf(sim))]).toEqual([0, 'warn'])
  })

  it('keeps the lamp dark until the first attack’s danger is over, then lights it and its chevron', () => {
    const sim = ferrierSim(2, { x: berthX(2) + 20 })
    const names = (): string[] => (sim.boss?.status().sprites ?? []).map((s) => s.name)
    while (!fightOf(sim).cameAboard) step(sim, IDLE)
    let dark = 0
    while (ferryPhase(fightOf(sim)) === 'warn' || ferryPhase(fightOf(sim)) === 'live') {
      expect(ferryLampLit(fightOf(sim)), `frame ${sim.frames}`).toBe(false)
      expect(names()).toEqual(expect.arrayContaining(['fists-lamp-dark']))
      expect(names()).not.toContain('fists-arrow')
      expect(names()).not.toContain('fists-lamp-lit')
      dark += 1
      step(sim, IDLE)
    }
    expect(dark).toBe(FERRY_CRATE_WARN_F + FERRY_CRATE_FALL_F + FERRY_CRATE_CRASH_F)
    expect(ferryLampLit(fightOf(sim))).toBe(true)
    expect(names()).toEqual(expect.arrayContaining(['fists-lamp-lit', 'fists-arrow']))
    expect(names()).not.toContain('fists-lamp-dark')
  })

  it('keys and copies the lamp readiness and the fact he came aboard', () => {
    const sim = ferrierSim(2, { x: berthX(2) + 20 })
    while (!fightOf(sim).cameAboard) step(sim)
    expect([fightOf(sim).cameAboard, fightOf(sim).armed, fightOf(sim).attackF]).toEqual([true, false, 0])
    const copy = cloneSim(sim)
    expect(stateKey(copy)).toBe(stateKey(sim))
    fightOf(copy).armed = true
    expect(stateKey(copy)).not.toBe(stateKey(sim))
    fightOf(copy).armed = false
    fightOf(copy).cameAboard = false
    expect(stateKey(copy)).not.toBe(stateKey(sim))
    // The copy fights on alone to the win.
    const alone = cloneSim(sim)
    const player = carefulPlayer(alone)
    for (let f = 0; f < 900 && !alone.goalReached; f++) stepSim(alone, player())
    expect([alone.goalReached, alone.deaths, fightOf(alone).damageTaken]).toEqual([true, 0, 0])
  })

  it('after a death starts the rule again: the lamp is dark until a whole attack in the new try', () => {
    const sim = ferrierSim(2, { x: berthX(2) + 20 })
    for (let f = 0; f < 400 && !ferryLampLit(fightOf(sim)); f++) step(sim, IDLE)
    expect(fightOf(sim).armed).toBe(true)
    sim.player.x = ferryOf(sim).x - 40
    sim.cargoRiding = -1
    sim.player.y = 999
    step(sim)
    expect([sim.deaths, fightOf(sim).round, fightOf(sim).armed, fightOf(sim).cameAboard]).toEqual([1, 2, false, false])
  })
})

describe('the chase from every arrival a fast Echo can give', () => {
  // The leave moment (late, hopAt), the jump height (hold) and Pip's size, in a short sweep; the whole one is slow.
  const SHORT: Crossing[] = []
  for (const tall of [false, true]) for (const late of [0, 8]) for (const hold of [16, 40]) for (const echoAt of [14, 38]) for (const hopAt of [0, 120, 190]) {
    SHORT.push({ round: 2, echo: 'fast', sprint: true, full: false, tall, late, hold, echoAt, hopAt, steer: false })
  }

  it('one who does nothing after arriving is hit fairly after the full warning or safe, and never wins by it', () => {
    let arrivals = 0
    for (const p of SHORT) {
      const a = arriveAt(p)
      if (a === null) continue
      arrivals += 1
      const sim = a.sim
      const name = `${JSON.stringify(p)} at frame ${a.frame}`
      let warnStart = -1
      let warnKind: string | null = null
      let hurtWarn = -1
      let hurtKind: string | null = null
      let died = false
      for (let f = 0; f < 420; f++) {
        const before = fightOf(sim).damageTaken
        step(sim, IDLE)
        const s = fightOf(sim)
        if (s.attackF === 0) {
          warnStart = sim.frames
          warnKind = ferryAttack(s)
        }
        if (s.damageTaken > before && hurtWarn < 0) {
          hurtWarn = warnStart < 0 ? -1 : sim.frames - warnStart
          hurtKind = warnKind
        }
        if (sim.deaths > 0) {
          died = true
          break
        }
        if (s.hitsLanded > 2) break
      }
      expect(fightOf(sim).hitsLanded, name).toBe(2)
      if (died) {
        expect(hurtWarn, name).toBeGreaterThanOrEqual(hurtKind === 'barrel' ? FERRY_BARREL_WARN_F : FERRY_CRATE_WARN_F)
        expect(sim.lastDeath, name).toBe('hazard')
      }
    }
    expect(arrivals).toBeGreaterThan(15)
  })

  it('a careful player from any arrival survives and still wins', () => {
    for (const p of SHORT) {
      const a = arriveAt(p)
      if (a === null) continue
      const sim = a.sim
      const play = carefulFrom(sim)
      for (let f = 0; f < 1500 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, play())
      expect([sim.goalReached, sim.deaths], `${JSON.stringify(p)} at frame ${a.frame}`).toEqual([true, 0])
    }
  })
})

describe('the steam flight', () => {
  it('carries him to the flag in 90 frames, takes his Echoes and Nimbus, and the ferry follows in about 180', () => {
    for (const round of [0, 1] as const) {
      const sim = ferrierSim(round, { x: berthX(round) + FERRY_LAMP_PX - 6 })
      sim.player.y = FERRY_DECK_Y - 90
      sim.nimbus.mounted = round === 0
      do step(sim)
      while (fightOf(sim).hitsLanded === round)
      sim.field.echoes.push({ x: 0, y: 0, w: 32, h: 4, life: 99 })
      const under = round === 0 ? 176 : 184
      for (let f = 1; f <= under; f++) {
        // Every key at once does nothing until he stands.
        step(sim, f <= FERRY_FLIGHT_F ? { left: true, jump: true, jumpPressed: true, sprint: true, echoPressed: true } : {})
        expect(sim.nimbus.mounted).toBe(false)
        if (f <= FERRY_FLIGHT_F) expect(sim.field.echoes).toHaveLength(0)
        expect(ferryOf(sim).passing, `frame ${f}`).toBe(f < under)
      }
      expect([sim.player.x, sim.player.y + sim.player.h, sim.player.grounded]).toEqual([flagX(round + 1) + 2, FERRY_DECK_Y, true])
      expect([sim.respawn.x, ferryOf(sim).x, sim.deaths]).toEqual([flagX(round + 1), berthX(round + 1), 0])
      expect(sim.power).toBe(round === 1 ? 'super' : 'small')
    }
  })
})

describe('a death', () => {
  it('at any moment of any round leads to that round’s flag, with everything back in its place', () => {
    let seen = 0
    playRoom(0, {
      each: (run) => {
        if (run.frames % 7 !== 0 || run.goalReached) return
        const sim = cloneSim(run)
        const round = fightOf(sim).round
        const flying = fightOf(sim).flightF >= 0
        // Beside the ferry, or the drop past her lamp would count as a stomp.
        if (!flying) sim.player.x = ferryOf(sim).x - 40
        sim.cargoRiding = -1
        sim.player.y = 999
        step(sim)
        if (flying) {
          // The steam has him: nothing can kill him.
          expect(sim.deaths).toBe(run.deaths)
          return
        }
        seen += 1
        expect(sim.deaths).toBe(run.deaths + 1)
        const spawn = round === 0 && run.respawn.x < flagX(0) ? run.respawn.x : flagX(round)
        expect([sim.player.x, fightOf(sim).round, ferryOf(sim).x, ferryOf(sim).passing, ferryOf(sim).sailed]).toEqual([spawn, round, berthX(round), false, 0])
        expect(sim.cargo.cargo[CARGO_INDEX.load].y).toBe(14 * TILE)
        expect(sim.cargo.cargo[CARGO_INDEX.container].x).toBe(20 * TILE)
        expect(ferryAttack(fightOf(sim))).toBeNull()
      },
    })
    expect(seen).toBeGreaterThan(200)
  })

  it('in every round leaves a fight he can still win', () => {
    for (const round of [0, 1, 2] as const) {
      const sim = ferrierSim(round)
      step(sim)
      for (let f = 0; f < 900 && sim.deaths === 0; f++) step(sim, { right: true })
      expect(sim.deaths).toBe(1)
      const player = carefulPlayer(sim)
      for (let f = 0; f < 3000 && !sim.goalReached; f++) stepSim(sim, player())
      expect([sim.goalReached, sim.deaths]).toEqual([true, 1])
    }
  })

  it('by a crate takes a small Pip back and costs a Super one his size', () => {
    for (const tall of [false, true]) {
      const sim = ferrierSim(0, { x: berthX(0) + 90, tall })
      for (let f = 0; f < 100; f++) step(sim)
      expect([sim.deaths, sim.power, fightOf(sim).damageTaken > 0]).toEqual([tall ? 0 : 1, 'small', true])
    }
  })
})

describe('no way round', () => {
  it('the goal does not end the level before the third stomp', () => {
    const sim = ferrierSim(2)
    step(sim)
    sim.player.x = sim.goal.x - 4
    sim.player.y = sim.goal.y
    step(sim)
    expect(sim.goalReached).toBe(false)
  })

  it('walls up to the top of the map close every round, and no jump off any number of Echoes gets over them', () => {
    for (const round of [0, 1] as const) {
      for (const col of [FERRY_WALL_COLS[round], FERRY_WALL_COLS[round] + 1]) {
        for (let row = 0; row <= 20; row++) expect(LEVEL_ROWS[row][col]).toBe('#')
      }
      const sim = ferrierSim(round, { x: berthX(round) + 40 })
      for (let f = 0; f < 900; f++) {
        const t = f % 46
        step(sim, { right: f % 300 > 60, jump: t < 24, jumpPressed: t === 0, echoPressed: t === 22 })
        if (fightOf(sim).round > round) break
        expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(FERRY_WALL_COLS[round] * TILE)
      }
    }
  })
})

describe('the field', () => {
  it('starts in the round whose stage he is put in', () => {
    for (const round of [0, 1, 2] as const) {
      const sim = ferrierSim(round)
      step(sim)
      expect([fightOf(sim).round, ferryOf(sim).x]).toEqual([round, berthX(round)])
    }
  })

  it('is copied and keyed with the sim: the copy fights on alone and comes to the same end', () => {
    const { inputs } = playRoom(2)
    const sim = ferrierSim(2)
    for (const input of inputs.slice(0, 250)) stepSim(sim, input)
    const copy = cloneSim(sim)
    expect(copy.boss).not.toBe(sim.boss)
    const before = stateKey(sim)
    expect(stateKey(copy)).toBe(before)
    for (const input of inputs.slice(250)) stepSim(copy, input)
    expect(copy.goalReached).toBe(true)
    expect([stateKey(sim), sim.goalReached]).toEqual([before, false])
    const other = cloneSim(sim)
    fightOf(other).waitF -= 1
    expect(stateKey(other)).not.toBe(before)
    for (const input of inputs.slice(250)) stepSim(sim, input)
    expect(sim.goalReached).toBe(true)
  })

  it('ties her up in round 3 with a line that never lies as high as a deck, and only until she casts off', () => {
    const line = (sim: SimState) => sim.boss?.status().sprites?.find((s) => s.name === 'ferry-line')
    for (const round of [0, 1, 2] as const) {
      const sim = ferrierSim(round)
      step(sim)
      expect(line(sim) !== undefined).toBe(round === 2)
      if (round < 2) continue
      expect(line(sim)?.y).toBeGreaterThan(FERRY_DECK_Y)
      ferryOf(sim).sailed = 2
      sim.player.x = 2060
      step(sim)
      expect(line(sim)).toBeUndefined()
    }
  })

  it('says what is thrown on its first frame, and allocates no new list per frame', () => {
    const sim = ferrierSim(0, { x: berthX(0) + 20 })
    const names = (): string[] => (sim.boss?.status().sprites ?? []).map((s) => s.name)
    const list = sim.boss?.status().sprites
    while (ferryPhase(fightOf(sim)) !== 'warn') {
      expect(names()).not.toContain('ferry-crate')
      step(sim)
    }
    expect(names()).toEqual(expect.arrayContaining(['ferry-crate', 'ferry-shadow']))
    expect(sim.boss?.status().telegraph).toBe('announce')
    expect(sim.boss?.status().sprites).toBe(list)
  })

  it('refuses a level without a ferry', () => {
    const sim = createSim(FERRIER_MAP, undefined, { boss: createFerryField() })
    expect(() => step(sim)).toThrow(/ship with berths/)
  })
})

describe('the two crossings, in short (the whole sweeps are in test-ferrier.slow.test.ts)', () => {
  it.each([1, 2] as const)('round %i + 1: from the middle of the take-offs a hop window of 24 frames and more', (round) => {
    const good = takeOffs({ round, echo: round === 1 ? 'slow' : 'fast', sprint: round === 2, tall: false }, 180, 12).filter((t) => t.windowF >= 24)
    expect(good.length).toBeGreaterThanOrEqual(16)
  })

  it('keeps Pip and her stern in the picture on every good crossing of round 3', () => {
    for (const late of [0, 8]) {
      for (const echoAt of [10, 22, 34]) {
        for (const hopAt of [16, 40]) {
          const cam = camera()
          let frames = 0
          const won = cross({ round: 2, echo: 'fast', sprint: true, full: false, tall: true, late, hold: 40, echoAt, hopAt, steer: true }, 460, (sim) => {
            follow(cam, sim)
            if (ferryOf(sim).sailed === 0) return
            frames += 1
            expect(ferryOf(sim).x).toBeLessThan(cam.x + 398)
            expect(ferryOf(sim).y).toBeLessThan(cam.y + VIEW_H)
            expect(sim.player.y).toBeGreaterThan(cam.y + 8)
          })
          if (won !== null) expect(frames).toBeGreaterThan(60)
        }
      }
    }
  })

  it('lifts the load in the picture of whoever rides towards it', () => {
    const cam = camera()
    const load = FERRIER_ROOM.loadCol * TILE
    let lifting = 0
    playRoom(1, {
      limit: 500,
      each: (sim) => {
        follow(cam, sim)
        if (sim.cargo.cargo[CARGO_INDEX.load].callState !== 1) return
        lifting += 1
        expect(load + 24).toBeLessThan(cam.x + 398)
      },
    })
    expect(lifting).toBe(39)
  })
})

it('a Super Pip fits under the hall and the lifted load', () => {
  expect(FERRY_DECK_Y - (FERRIER_ROOM.hall.toRow + 1) * TILE).toBeGreaterThan(SUPER_H + 32)
})
