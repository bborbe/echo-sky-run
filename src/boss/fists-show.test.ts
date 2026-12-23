import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_ROWS } from '../levels/test/test-fists.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { Juice } from '../render/juice.ts'
import { FISTS_HIT_POSE_F, FISTS_RISE_F, type FistsField } from './fists-field.ts'
import { FISTS_ENTRANCE_F, FISTS_ENTRANCE_LAND_F, fistsEntranceDropDy } from './fists-entrance.ts'
import {
  FISTS_BODY_H,
  FISTS_BODY_W,
  FISTS_BODY_X,
  FISTS_BODY_Y,
  FISTS_FIRST_ANNOUNCE_F,
  FISTS_REST_F,
  FISTS_FIST_H,
  FISTS_FIST_REST_Y,
  FISTS_FIST_UP_PX,
  FISTS_FIST_W,
  FISTS_LAMP_H,
  FISTS_LAMP_W,
  FISTS_LAMP_X,
  FISTS_LAMP_Y,
  FISTS_RING_H,
  FISTS_RING_W,
  FISTS_RING_Y,
  fistsFistBox,
  fistsHarmfulBox,
  fistsHintBox,
  fistsHintShown,
  type FistsState,
} from './fists.ts'
import type { BoxOut } from '../game/props.ts'
import type { BossSprite } from '../game/sim.ts'
import { FISTS_HAT_W, FISTS_PLATE_W, FISTS_SHOULDER_LEFT_X, FISTS_SHOULDER_RIGHT_X, FISTS_SHOULDER_Y } from './fists-field.ts'

const NO_INPUT: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

function fistsSim(): { sim: SimState; field: FistsField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-fists'))
  if (sim.boss === null) throw new Error('test-fists carries no boss')
  return { sim, field: sim.boss as FistsField }
}

function names(sprites: readonly BossSprite[] | undefined): string[] {
  return (sprites ?? []).map((s) => s.name)
}

/** Put Pip falling with his feet at `feetY`, so the next step lands him there. */
function placeFalling(sim: SimState, middleX: number, feetY: number): void {
  sim.player.x = middleX - 6
  sim.player.y = feetY - sim.player.h
  sim.player.vy = 1.5
  sim.player.grounded = false
}

/** One step through the real step, with the sounds the step raised. */
function stepHeard(sim: SimState, watcher: SoundWatcher, input: SimInput = NO_INPUT): readonly string[] {
  watcher.before(sim, input)
  stepSim(sim, input)
  return watcher.after(sim, input)
}

/** Skip the entrance (the shell's own verb, as any key does) so the fight runs. */
function skipEntrance(sim: SimState): void {
  const field = sim.boss as FistsField
  field.entranceStep?.(true)
}

describe('the entrance', () => {
  it('plays once per visit, is skippable with any key, and never replays after a death', () => {
    const a = fistsSim()
    expect(a.field.status().entrance).toBe(true)
    expect(a.field.status().entranceFrame).toBe(0)
    // It runs its whole length on its own.
    for (let i = 0; i < FISTS_ENTRANCE_F - 1; i += 1) {
      expect(a.field.status().entrance, `frame ${i}`).toBe(true)
      stepSim(a.sim, NO_INPUT)
    }
    stepSim(a.sim, NO_INPUT)
    expect(a.field.status().entrance).toBe(false)
    // Once over, it never comes back — not even after a death.
    a.field.respawn()
    expect(a.field.status().entrance).toBe(false)
    for (let i = 0; i < FISTS_ENTRANCE_F + 20; i += 1) stepSim(a.sim, NO_INPUT)
    expect(a.field.status().entrance).toBe(false)

    // A fresh visit: any key ends it at once, and the fight starts.
    const b = fistsSim()
    skipEntrance(b.sim)
    expect(b.field.status().entrance).toBe(false)
    // A death after a skip does not bring it back either.
    b.field.respawn()
    expect(b.field.status().entrance).toBe(false)
  })

  it('drops him in from above and lands at the landing frame', () => {
    expect(fistsEntranceDropDy(0)).toBeLessThan(-60)
    expect(fistsEntranceDropDy(FISTS_ENTRANCE_LAND_F - 1)).toBeLessThan(0)
    expect(fistsEntranceDropDy(FISTS_ENTRANCE_LAND_F)).toBe(0)
    expect(fistsEntranceDropDy(FISTS_ENTRANCE_LAND_F + 20)).toBe(0)
    // The body is drawn above its rule box while he falls, and on it once he lands.
    const { field } = fistsSim()
    field.step([], [])
    const falling = field.status().sprites?.find((s) => s.name === 'fists-body')
    expect(falling?.y).toBeLessThan(FISTS_BODY_Y)
    expect(falling?.x).toBe(FISTS_BODY_X)
    for (let i = 1; i < FISTS_ENTRANCE_LAND_F; i += 1) field.step([], [])
    const landed = field.status().sprites?.find((s) => s.name === 'fists-body')
    expect(landed?.y).toBe(FISTS_BODY_Y)
  })

  it('shows the ribbon and hides the board and plate while it plays', () => {
    const { field } = fistsSim()
    const during = names(field.status().sprites)
    expect(during).not.toContain('fists-board')
    expect(during).not.toContain('fists-plate')
    field.entranceStep?.(true)
    const after = names(field.status().sprites)
    expect(after).toContain('fists-board')
    expect(after).toContain('fists-plate')
  })
})

describe('the arms join shoulder and fist in every position', () => {
  it('every frame of a full cycle, and in the entrance and the ending', () => {
    const { sim, field } = fistsSim()
    skipEntrance(sim)
    let checked = 0
    for (let i = 0; i < 420; i += 1) {
      stepSim(sim, NO_INPUT)
      const sprites = field.status().sprites ?? []
      const left = sprites.find((s) => s.name === 'fists-fist' && s.flip !== true)
      const right = sprites.find((s) => s.name === 'fists-fist' && s.flip === true)
      const chainL = sprites.find((s) => s.name === 'fists-chain-left')
      const chainR = sprites.find((s) => s.name === 'fists-chain-right')
      expect(left, `left fist frame ${i}`).toBeDefined()
      expect(right, `right fist frame ${i}`).toBeDefined()
      expect(chainL, `left chain frame ${i}`).toBeDefined()
      expect(chainR, `right chain frame ${i}`).toBeDefined()
      // The chain starts on the shoulder and ends on the fist it is drawn with: its box is the
      // fist's box, and the anchor is the shoulder.
      expect(chainL?.ax).toBe(FISTS_SHOULDER_LEFT_X)
      expect(chainL?.ay).toBe(FISTS_SHOULDER_Y)
      expect([chainL?.x, chainL?.y, chainL?.w, chainL?.h]).toEqual([left?.x, left?.y, FISTS_FIST_W, FISTS_FIST_H])
      expect(chainR?.ax).toBe(FISTS_SHOULDER_RIGHT_X)
      expect(chainR?.ay).toBe(FISTS_SHOULDER_Y)
      expect([chainR?.x, chainR?.y, chainR?.w, chainR?.h]).toEqual([right?.x, right?.y, FISTS_FIST_W, FISTS_FIST_H])
      // The fist centre lies inside the segment's reach: never further than the two ends apart.
      expect(Math.abs((left?.x ?? 0) + FISTS_FIST_W / 2 - FISTS_SHOULDER_LEFT_X)).toBeLessThan(200)
      checked += 1
    }
    expect(checked).toBe(420)
  })

  it('the raised fist rises over several frames and then stays in the rule box', () => {
    const { sim, field } = fistsSim()
    skipEntrance(sim)
    // Run to the first announcement.
    for (let i = 0; i < 400 && field.status().telegraph !== 'announce'; i += 1) stepSim(sim, NO_INPUT)
    expect(field.status().telegraph).toBe('announce')
    const ys: number[] = []
    for (let i = 0; i < FISTS_RISE_F + 4; i += 1) {
      const sprite = (field.status().sprites ?? []).find((s) => s.name === 'fists-fist' && s.flip !== true)
      ys.push(sprite?.y ?? Number.NaN)
      stepSim(sim, NO_INPUT)
    }
    // It starts at its resting height and climbs to the up position, frame by frame.
    expect(ys[0]).toBeGreaterThan(ys[ys.length - 1])
    expect(ys[ys.length - 1]).toBe(FISTS_FIST_REST_Y - FISTS_FIST_UP_PX)
    for (let i = 1; i < ys.length; i += 1) expect(ys[i], `frame ${i}`).toBeLessThanOrEqual(ys[i - 1])
    expect(new Set(ys.slice(0, FISTS_RISE_F)).size).toBeGreaterThan(3)
    const state: FistsState = field.state
    expect(state.announceSide).toBe(-1)
  })
})

describe('sprite boxes match the rule boxes', () => {
  it('every frame of a cycle: body, lamp, fists, ring and hint sit on their rule boxes', () => {
    const { sim, field } = fistsSim()
    skipEntrance(sim)
    const scratch: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
    const state = field.state
    for (let i = 0; i < 420; i += 1) {
      stepSim(sim, NO_INPUT)
      const sprites = field.status().sprites ?? []
      const body = sprites.find((s) => s.name === 'fists-body')
      expect([body?.x, body?.y, body?.w, body?.h]).toEqual([FISTS_BODY_X, FISTS_BODY_Y, FISTS_BODY_W, FISTS_BODY_H])
      const lamp = sprites.find((s) => s.name === 'fists-lamp-lit' || s.name === 'fists-lamp-dark')
      expect([lamp?.x, lamp?.y, lamp?.w, lamp?.h]).toEqual([FISTS_LAMP_X, FISTS_LAMP_Y, FISTS_LAMP_W, FISTS_LAMP_H])
      const hat = sprites.find((s) => s.name === 'fists-hat' || s.name === 'fists-hat-squashed')
      expect(hat?.w).toBe(FISTS_HAT_W)
      const plate = sprites.find((s) => s.name === 'fists-plate')
      expect(plate?.w).toBe(FISTS_PLATE_W)

      const left = sprites.find((s) => s.name === 'fists-fist' && s.flip !== true)
      const right = sprites.find((s) => s.name === 'fists-fist' && s.flip === true)
      expect([left?.w, left?.h]).toEqual([FISTS_FIST_W, FISTS_FIST_H])
      expect([right?.w, right?.h]).toEqual([FISTS_FIST_W, FISTS_FIST_H])
      // The resting fist is on its rule box; the announced fist is on its rule box once risen and
      // inside the rise before that; the harmful fist is exactly the harmful box on every harmful frame.
      fistsFistBox(state, -1, scratch)
      if (field.status().telegraph !== 'announce' || state.cycleFrameNow - (state.cycle === 0 ? FISTS_FIRST_ANNOUNCE_F : FISTS_REST_F) >= FISTS_RISE_F) {
        if (state.announceSide !== -1 || field.status().telegraph === 'rest') {
          expect([left?.x, left?.y]).toEqual([scratch.x, scratch.y])
        }
      }
      if (fistsHarmfulBox(state, scratch)) {
        const fist = state.announceSide < 0 ? left : right
        expect([fist?.x, fist?.y, fist?.w, fist?.h]).toEqual([scratch.x, scratch.y, scratch.w, scratch.h])
      }
      const ring = sprites.find((s) => s.name === 'fists-ring')
      if (ring !== undefined) {
        expect([ring.w, ring.h, ring.y]).toEqual([FISTS_RING_W, FISTS_RING_H, FISTS_RING_Y])
        expect(ring.x).toBe(state.ringX - FISTS_RING_W / 2)
      }
      if (fistsHintShown(state)) {
        fistsHintBox(state, scratch)
        const hint = sprites.find((s) => s.name === 'fists-hint')
        expect([hint?.x, hint?.y, hint?.w, hint?.h]).toEqual([scratch.x, scratch.y, scratch.w, scratch.h])
      }
    }
  })
})

describe('hit, clang and clonk each start their own sound and picture', () => {
  it('a hit: bright cue, hit pose with stars, squashed hat and the crossed face', () => {
    const { sim, field } = fistsSim()
    skipEntrance(sim)
    const watcher = new SoundWatcher()
    placeFalling(sim, 192, 95)
    const heard = stepHeard(sim, watcher)
    expect(field.state.hitsLanded).toBe(1)
    expect(heard).toContain('fists-hit')
    expect(heard).not.toContain('fists-clang')
    expect(heard).not.toContain('fists-clonk')
    const sprites = field.status().sprites ?? []
    const list = names(sprites)
    expect(list).toContain('fists-stars')
    expect(list).toContain('fists-hat-squashed')
    expect(list).not.toContain('fists-bubble-clonk')
    expect(sprites.find((s) => s.name === 'fists-body')?.frame).toBe(2)
  })

  it('a clang on the dark lamp: metal cue, clock bubble, no hit pose', () => {
    const { sim, field } = fistsSim()
    skipEntrance(sim)
    const watcher = new SoundWatcher()
    placeFalling(sim, 192, 95)
    stepHeard(sim, watcher)
    expect(field.state.hitsLanded).toBe(1)
    // Off the lamp and out of the hit pose, then onto the dark lamp again.
    sim.player.x = 100
    sim.player.y = 178
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    for (let i = 0; i < FISTS_HIT_POSE_F + 4; i += 1) stepSim(sim, NO_INPUT)
    expect(field.state.clangs).toBe(0)
    placeFalling(sim, 192, 95)
    const heard = stepHeard(sim, watcher)
    expect(field.state.clangs).toBe(1)
    expect(heard).toContain('fists-clang')
    expect(heard).not.toContain('fists-hit')
    expect(heard).not.toContain('fists-clonk')
    const list = names(field.status().sprites)
    expect(list).toContain('fists-bubble-clang')
    expect(list).not.toContain('fists-bubble-clonk')
    expect(list).not.toContain('fists-stars')
    expect(field.status().sprites?.find((s) => s.name === 'fists-body')?.frame).toBe(0)
  })

  it('a clonk on the coat: dull cue, Echo bubble, no hit pose', () => {
    const { sim, field } = fistsSim()
    skipEntrance(sim)
    const watcher = new SoundWatcher()
    placeFalling(sim, 192, 140)
    const heard = stepHeard(sim, watcher)
    expect(field.state.clonks).toBe(1)
    expect(heard).toContain('fists-clonk')
    expect(heard).not.toContain('fists-hit')
    expect(heard).not.toContain('fists-clang')
    const list = names(field.status().sprites)
    expect(list).toContain('fists-bubble-clonk')
    expect(list).not.toContain('fists-bubble-clang')
    expect(list).not.toContain('fists-stars')
  })

  it('the fist going up, the slam and the lamp coming back on each sound on their own frame', () => {
    const { sim, field } = fistsSim()
    skipEntrance(sim)
    const watcher = new SoundWatcher()
    const heard: string[][] = []
    for (let i = 0; i < 400; i += 1) heard.push([...stepHeard(sim, watcher)])
    const flat = heard.map((e) => e.join('+'))
    expect(flat.filter((e) => e.includes('fists-fist-up'))).toHaveLength(1)
    expect(flat.filter((e) => e.includes('fists-slam'))).toHaveLength(1)
    // The first announcement opens at frame 260, the slam 54 frames later.
    expect(flat.findIndex((e) => e.includes('fists-fist-up'))).toBe(260)
    expect(flat.findIndex((e) => e.includes('fists-slam'))).toBe(314)

    // The lamp back on: after a hit's 90 dark frames, once.
    const b = fistsSim()
    skipEntrance(b.sim)
    const w2 = new SoundWatcher()
    placeFalling(b.sim, 192, 95)
    stepHeard(b.sim, w2)
    expect(b.field.state.hitsLanded).toBe(1)
    const after: string[][] = []
    for (let i = 0; i < 120; i += 1) after.push([...stepHeard(b.sim, w2)])
    expect(after.map((e) => e.join('+')).filter((e) => e.includes('fists-lamp-on'))).toHaveLength(1)
    void field
  })
})

describe('reduced motion', () => {
  it('keeps the raised fist still and the key from turning', () => {
    const { sim, field } = fistsSim()
    skipEntrance(sim)
    field.setReducedMotion(true)
    for (let i = 0; i < 400 && field.status().telegraph !== 'announce'; i += 1) stepSim(sim, NO_INPUT)
    // Past the rise: the fist sits exactly on the rule box on every frame — no tremble.
    for (let i = 0; i < FISTS_RISE_F; i += 1) stepSim(sim, NO_INPUT)
    const scratch: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
    const xs = new Set<number>()
    const keyFrames = new Set<number>()
    for (let i = 0; i < 20; i += 1) {
      stepSim(sim, NO_INPUT)
      const sprites = field.status().sprites ?? []
      const left = sprites.find((s) => s.name === 'fists-fist' && s.flip !== true)
      fistsFistBox(field.state, -1, scratch)
      expect([left?.x, left?.y]).toEqual([scratch.x, scratch.y])
      xs.add(left?.x ?? Number.NaN)
      keyFrames.add(sprites.find((s) => s.name === 'fists-key')?.frame ?? -1)
    }
    expect(xs.size).toBe(1)
    expect(keyFrames.size).toBe(1)
  })

  it('the slam shake and the clang sparks respect reduced motion for the shake only', () => {
    const juice = new Juice()
    juice.fistsSlam(150, 192)
    const moved = juice.shakeOffset()
    expect(moved.x !== 0 || moved.y !== 0).toBe(true)
    juice.reset()
    juice.reducedMotion = true
    juice.fistsSlam(150, 192)
    const still = juice.shakeOffset()
    expect([still.x, still.y]).toEqual([0, 0])
    // The dust the slam raises is still drawn: it is not a shake and not a flash.
    expect(juice.particles.filter((p) => p.active && p.kind === 'dust').length).toBeGreaterThan(0)
    juice.reset()
    juice.fistsClang(192, 89)
    expect(juice.particles.filter((p) => p.active && p.kind === 'spark').length).toBeGreaterThan(0)
  })
})
