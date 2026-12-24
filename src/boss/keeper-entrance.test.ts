import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import {
  keeperDomeCenterX,
  keeperDomeLit,
  keeperShardsUp,
  keeperStrikeAnnounce,
  keeperShutterLeft,
  KEEPER_BODY_TOP_Y,
  KEEPER_BODY_W,
  KEEPER_CAGE_RISE_F,
  KEEPER_FLOOR_Y,
  KEEPER_HOME_BODY_X,
  KEEPER_WALL_H,
  KEEPER_WALL_TOP_Y,
  KEEPER_WALL_W,
} from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import { KeeperPlayer, type KeeperView } from './keeper-player.ts'
import {
  keeperEntranceCue,
  keeperEntranceDone,
  keeperEntranceSink,
  keeperEntranceWallStep,
  KEEPER_ENTRANCE_F,
  KEEPER_ENTRANCE_RISE_F,
  KEEPER_ENTRANCE_SETTLE_F,
  KEEPER_ENTRANCE_SHAKE_F,
  KEEPER_ENTRANCE_WALL_F,
} from './keeper-entrance.ts'
import { BARON_EVENTS, CLOCK_EVENTS, FISTS_EVENTS, WORLD1_EVENTS } from '../audio/recipes.ts'

function makeSim(tier: 'small' | 'super' = 'small', x0 = 254): { sim: SimState; field: KeeperField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  const h = heightOf(tier)
  sim.player = createPlayer(x0, KEEPER_FLOOR_Y - h, h)
  sim.power = tier
  return { sim, field }
}

function viewOf(sim: SimState, field: KeeperField): KeeperView {
  const s = field.state
  const echoes = sim.field.echoes
  return {
    px: sim.player.x, py: sim.player.y, pw: PLAYER_W, ph: sim.player.h, vx: sim.player.vx, vy: sim.player.vy,
    grounded: sim.player.grounded, frames: sim.frames, echoes: echoes.length,
    echoX: echoes.length > 0 ? echoes[echoes.length - 1].x + 16 : -1,
    phase: s.phase, dir: s.dir, bodyX: s.bodyX, wallX: s.wallX, wallOn: s.wallOn, domeX: keeperDomeCenterX(s),
    domeLit: keeperDomeLit(s), shardsUp: keeperShardsUp(s), strikeAnnounce: keeperStrikeAnnounce(s), hits: s.hitsLanded,
    round: s.round, shutterLeft: keeperShutterLeft(s),
    ringX: s.ringX, ringOn: s.ringOn, ghostAge: s.ghostAge, ghostX: s.ghostX, cageCaught: s.cageCaught,
  }
}

function snap(sim: SimState, field: KeeperField) {
  return {
    frames: sim.frames,
    px: sim.player.x,
    py: sim.player.y,
    vx: sim.player.vx,
    vy: sim.player.vy,
    grounded: sim.player.grounded,
    echoes: sim.field.echoes.map((e) => [e.x, e.y, e.life]),
    boss: JSON.stringify(field.state),
    goal: sim.goalReached,
    deaths: sim.deaths,
  }
}

/** Run the entrance to its end with no key pressed. */
function playEntrance(field: KeeperField): void {
  for (let i = 0; i < KEEPER_ENTRANCE_F + 4 && field.status().entrance === true; i++) field.entranceStep?.(false)
}

describe('the Prism Keeper’s entrance', () => {
  it('opens with a fresh fight, holds it for about 100 frames, and runs its steps: floor shake, rising, settling, wall, ribbon', () => {
    const { sim, field } = makeSim()
    const st = field.status()
    expect(st.entrance).toBe(true)
    expect(st.entranceFrame).toBe(0)
    expect(st.ribbon).toBe('keeper-ribbon')
    expect(st.keeperLook?.entrance).toBe(0)
    // The fight is held: its own state does not advance while the entrance plays.
    expect(field.state.frames).toBe(0)
    expect(sim.frames).toBe(0)
    const seen = { body: 0, shake: 0, rise: 0, settle: 0, wallSteps: new Set<number>(), wall: 0, ribbon: 0 }
    for (let i = 0; i < KEEPER_ENTRANCE_F + 4 && field.status().entrance === true; i++) {
      field.entranceStep?.(false)
      const after = field.status()
      if (after.entrance !== true) break
      const f = after.entranceFrame ?? -1
      const sprites = after.sprites ?? []
      if (sprites.some((s) => s.name === 'keeper-body')) seen.body += 1
      expect(after.ribbon).toBe('keeper-ribbon')
      if (f < KEEPER_ENTRANCE_SHAKE_F) seen.shake += 1
      else if (f < KEEPER_ENTRANCE_RISE_F) seen.rise += 1
      else if (f < KEEPER_ENTRANCE_SETTLE_F) seen.settle += 1
      const wall = sprites.find((s) => s.name === 'keeper-wall')
      const cage = sprites.find((s) => s.name.startsWith('keeper-cage-wall'))
      if (f < KEEPER_ENTRANCE_SETTLE_F) {
        expect(wall, `frame ${f}`).toBeUndefined()
        expect(cage, `frame ${f}`).toBeUndefined()
      } else if (keeperEntranceWallStep(f) < KEEPER_CAGE_RISE_F) {
        expect(wall, `frame ${f}`).toBeUndefined()
        expect(cage, `frame ${f}`).toBeDefined()
        const step = Number(cage!.name.split('-').pop())
        expect(step).toBe(keeperEntranceWallStep(f))
        seen.wallSteps.add(step)
        expect(cage).toMatchObject({ x: KEEPER_HOME_BODY_X - KEEPER_WALL_W, w: KEEPER_WALL_W })
      } else {
        expect(cage, `frame ${f}`).toBeUndefined()
        expect(wall, `frame ${f}`).toMatchObject({
          x: KEEPER_HOME_BODY_X - KEEPER_WALL_W,
          y: KEEPER_WALL_TOP_Y,
          w: KEEPER_WALL_W,
          h: KEEPER_WALL_H,
        })
        seen.wall += 1
      }
      if (f >= KEEPER_ENTRANCE_SETTLE_F) seen.ribbon += 1
      // Nothing of the fight's marks, lamps or target ring is drawn during the entrance.
      expect(sprites.some((s) => s.name === 'keeper-dome-target' || s.name === 'keeper-dome-arrow' || s.name.startsWith('keeper-lamp'))).toBe(false)
      expect(after.keeperLook?.entrance).toBe(f)
      expect(field.state.frames).toBe(0)
    }
    expect(seen.body).toBeGreaterThan(90)
    expect(seen.shake).toBe(29)
    expect(seen.rise).toBe(15)
    expect(seen.settle).toBe(15)
    // The wall rises in the cage walls' own steps 1..11; the twelfth step is its full height, the wall itself.
    expect([...seen.wallSteps].sort((a, b) => a - b)).toEqual(Array.from({ length: KEEPER_CAGE_RISE_F - 1 }, (_, i) => i + 1))
    expect(seen.wall).toBe(KEEPER_ENTRANCE_F - (KEEPER_ENTRANCE_SETTLE_F + KEEPER_CAGE_RISE_F - 1))
    expect(seen.ribbon).toBe(36)
    // Over: the fight starts on its own first frame, the push-announce, with no entrance left.
    const end = field.status()
    expect(end.entrance).toBe(false)
    expect(end.entranceFrame).toBe(0)
    expect(end.ribbon).toBeUndefined()
    expect(end.keeperLook?.entrance).toBe(-1)
    expect(end.sprites?.some((s) => s.name === 'keeper-lamp-plate')).toBe(true)
  })

  it('the rise, the sink and the wall step have the numbers they say', () => {
    expect(keeperEntranceDone(KEEPER_ENTRANCE_F - 1)).toBe(false)
    expect(keeperEntranceDone(KEEPER_ENTRANCE_F)).toBe(true)
    expect(keeperEntranceSink(0)).toBe(104)
    expect(keeperEntranceSink(KEEPER_ENTRANCE_SHAKE_F)).toBe(104)
    expect(keeperEntranceSink(KEEPER_ENTRANCE_RISE_F - 1)).toBeLessThan(104)
    expect(keeperEntranceSink(KEEPER_ENTRANCE_RISE_F)).toBe(0)
    expect(keeperEntranceWallStep(KEEPER_ENTRANCE_SETTLE_F - 1)).toBe(0)
    expect(keeperEntranceWallStep(KEEPER_ENTRANCE_SETTLE_F)).toBe(1)
    // 71 is the first frame the wall is at full height: one frame earlier it is still rising.
    expect(KEEPER_ENTRANCE_WALL_F).toBe(KEEPER_ENTRANCE_SETTLE_F + KEEPER_CAGE_RISE_F - 1)
    expect(keeperEntranceWallStep(KEEPER_ENTRANCE_WALL_F)).toBe(KEEPER_CAGE_RISE_F)
    expect(keeperEntranceWallStep(KEEPER_ENTRANCE_WALL_F - 1)).toBeLessThan(KEEPER_CAGE_RISE_F)
  })

  it('any key skips it, once per visit, never after a death and never with the ?phase= links', () => {
    const a = makeSim()
    expect(a.field.status().entrance).toBe(true)
    a.field.entranceStep?.(true)
    expect(a.field.status().entrance).toBe(false)
    // A death: respawn closes it for good, and the fight starts at once.
    a.field.respawn()
    expect(a.field.status().entrance).toBe(false)
    // A new visit: a fresh fight opens with it again.
    const b = makeSim()
    expect(b.field.status().entrance).toBe(true)
    // The ?phase= links start the fight at once.
    for (const phase of [0, 1, 2]) {
      const c = makeSim()
      expect(c.field.status().entrance).toBe(true)
      c.field.setPhase?.(phase)
      expect(c.field.status().entrance, `phase ${phase + 1}`).toBe(false)
    }
    // A copy of a fight under way has no entrance.
    const d = makeSim()
    playEntrance(d.field)
    expect(d.field.status().entrance).toBe(false)
    const copy = d.field.clone()
    expect(copy.status().entrance).toBe(false)
  })

  it('whoever steps the fight without the shell plays without the entrance', () => {
    const { sim, field } = makeSim()
    expect(field.status().entrance).toBe(true)
    stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
    expect(field.status().entrance).toBe(false)
    expect(field.state.frames).toBe(1)
    expect(field.state.phase).toBe('push-announce')
  })

  it('the fight after the entrance is frame for frame the fight without it', () => {
    const withEntrance = makeSim()
    playEntrance(withEntrance.field)
    expect(withEntrance.field.status().entrance).toBe(false)
    const without = makeSim()
    without.field.entranceStep?.(true)
    expect(without.field.status().entrance).toBe(false)
    const pa = new KeeperPlayer(36, true)
    const pb = new KeeperPlayer(36, true)
    let heldA = 0
    let heldB = 0
    let frames = 0
    for (let i = 0; i < 6000 && !withEntrance.sim.goalReached; i++) {
      const ka = pa.next(viewOf(withEntrance.sim, withEntrance.field))
      const kb = pb.next(viewOf(without.sim, without.field))
      expect(kb, `keys frame ${i}`).toEqual(ka)
      heldA = ka.echoHeld ? heldA + 1 : 0
      heldB = kb.echoHeld ? heldB + 1 : 0
      stepSim(withEntrance.sim, { ...ka, echoHeldF: heldA })
      stepSim(without.sim, { ...kb, echoHeldF: heldB })
      frames += 1
      expect(snap(without.sim, without.field), `frame ${i}`).toEqual(snap(withEntrance.sim, withEntrance.field))
    }
    expect(withEntrance.sim.goalReached).toBe(true)
    expect(without.sim.goalReached).toBe(true)
    expect(frames).toBeGreaterThan(2000)
    expect(withEntrance.field.state.hitsLanded).toBe(6)
    expect(withEntrance.sim.deaths).toBe(0)
  })

  it('its sounds are the game’s existing ones, at the frames they happen', () => {
    const existing = new Set<string>([...FISTS_EVENTS, ...BARON_EVENTS, ...WORLD1_EVENTS, ...CLOCK_EVENTS])
    const heard: { frame: number; cue: string }[] = []
    for (let f = 0; f < KEEPER_ENTRANCE_F; f++) {
      const cue = keeperEntranceCue(f)
      if (cue !== null) {
        expect(existing.has(cue), cue).toBe(true)
        heard.push({ frame: f, cue })
      }
    }
    expect(heard).toEqual([
      { frame: 1, cue: 'fists-wall' },
      { frame: KEEPER_ENTRANCE_SHAKE_F, cue: 'fists-slam' },
      { frame: KEEPER_ENTRANCE_RISE_F, cue: 'fists-step' },
      { frame: KEEPER_ENTRANCE_SETTLE_F, cue: 'slab-turn' },
      { frame: KEEPER_ENTRANCE_SETTLE_F + 12, cue: 'fists-change' },
    ])
    // The body is drawn at his home place, rising from the floor.
    expect(KEEPER_BODY_TOP_Y + 88).toBe(KEEPER_FLOOR_Y)
    expect(KEEPER_BODY_W).toBe(56)
  })
})
