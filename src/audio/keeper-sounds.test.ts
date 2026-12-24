import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { keeperDomeCenterX, keeperDomeLit, keeperShutterLeft, KEEPER_BODY_TOP_Y, KEEPER_DIAL_X, KEEPER_DIAL_Y, KEEPER_DOME_Y, KEEPER_FLOOR_Y, KEEPER_SHUTTER_OPEN_F } from '../boss/keeper.ts'
import type { KeeperField } from '../boss/keeper-field.ts'
import { KeeperPlayer, type KeeperView } from '../boss/keeper-player.ts'
import { SoundWatcher } from './events.ts'
import { BARON_EVENTS, CLOCK_EVENTS, FISTS_EVENTS, WORLD1_EVENTS, type SoundEvent } from './recipes.ts'

// The Prism Keeper sounds with the sounds the game already has: the hit, the clang on the dark dome,
// the clonk on his head, arms or armour, and the Baron's wall boom for the knock on his wall. Nothing
// new is added and nothing repeats: each plays once per counter it follows.

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 }

function viewOf(sim: SimState, field: KeeperField): KeeperView {
  const s = field.state
  const echoes = sim.field.echoes
  return {
    px: sim.player.x,
    py: sim.player.y,
    pw: 12,
    ph: sim.player.h,
    vx: sim.player.vx,
    vy: sim.player.vy,
    grounded: sim.player.grounded,
    frames: sim.frames,
    echoes: echoes.length,
    echoX: echoes.length > 0 ? echoes[echoes.length - 1].x + 16 : -1,
    phase: s.phase,
    dir: s.dir,
    bodyX: s.bodyX,
    wallX: s.wallX,
    wallOn: s.wallOn,
    domeX: keeperDomeCenterX(s),
    domeLit: keeperDomeLit(s),
    shardsUp: s.phase === 'search' && s.strikeFrame >= 75 && s.strikeFrame < 83,
    strikeAnnounce: s.phase === 'search' && s.strikeFrame >= 0 && s.strikeFrame < 75,
    hits: s.hitsLanded,
    round: s.round,
    shutterLeft: keeperShutterLeft(s),
    ringX: s.ringX,
    ringOn: s.ringOn,
    ghostAge: s.ghostAge,
    ghostX: s.ghostX,
    cageCaught: s.cageCaught,
  }
}

function makeSim(tier: 'small' | 'super' = 'small', x0 = 176) {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  sim.player.x = x0
  sim.player.y = KEEPER_FLOOR_Y - sim.player.h
  sim.power = tier
  return { sim, field }
}

describe('the Prism Keeper’s sounds', () => {
  it('a scripted fight: six hits, the round 2 and 3 cues once per event, and every sound one the game already had', () => {
    const { sim, field } = makeSim('small', 176)
    const watcher = new SoundWatcher()
    const player = new KeeperPlayer(36, true)
    const heard: SoundEvent[] = []
    let held = 0
    for (let i = 0; i < 5000 && !sim.goalReached; i++) {
      const k = player.next(viewOf(sim, field))
      held = k.echoHeld ? held + 1 : 0
      const input: SimInput = { ...k, echoHeldF: held }
      watcher.before(sim, input)
      stepSim(sim, input)
      heard.push(...watcher.after(sim, input))
    }
    expect(sim.goalReached).toBe(true)
    expect(field.state.hitsLanded).toBe(6)
    expect(heard.filter((e) => e === 'fists-hit')).toHaveLength(6)
    const count = (e: SoundEvent): number => heard.filter((x) => x === e).length
    // Each wrong landing and knock sounds once per counter; a clang may come from the hit's throw
    // dropping Pip back on the dark dome.
    expect(count('fists-clang')).toBe(field.state.clangs)
    expect(count('fists-clonk')).toBe(field.state.clonks)
    expect(count('fists-wall')).toBe(field.state.knocks + field.state.wallStops)
    expect(count('fists-stuck')).toBe(0)
    // Round 2's cage, in the sounds the game already has: the ring's telegraph, the walls' step, the
    // hammer's wind-up, the hammer stuck in the empty cage (the lamp coming on, good for Pip), the
    // hammer on Pip (the heavy slam, bad) and the change into round 2 — once per event.
    expect(count('baron-telegraph')).toBe(field.state.ringsStarted + field.state.clockAnnounces)
    expect(count('fists-step')).toBe(field.state.cagesStarted)
    expect(count('fists-fist-up')).toBe(field.state.hammersStarted)
    expect(count('fists-lamp-on')).toBe(field.state.stucks)
    expect(count('fists-slam')).toBe(field.state.bursts)
    expect(field.state.stucks).toBeGreaterThan(0)
    expect(field.state.bursts).toBe(0)
    expect(count('fists-change')).toBe(field.state.roundsStarted)
    expect(count('baron-telegraph')).toBeGreaterThanOrEqual(2)
    // Round 3's clock, once per event: the dial rung a door opening, the shutter closing the timed
    // door's own shut.
    expect(count('echo-door')).toBe(field.state.dialRings)
    expect(count('door-shut')).toBe(field.state.shutterCloses)
    expect(field.state.dialRings).toBeGreaterThanOrEqual(2)
    // Every sound he made is one the game already had, and nothing new was added.
    const existing = new Set<string>([...FISTS_EVENTS, ...BARON_EVENTS, ...WORLD1_EVENTS, ...CLOCK_EVENTS])
    const keeperSounds: SoundEvent[] = [
      'fists-hit',
      'fists-clang',
      'fists-clonk',
      'fists-wall',
      'baron-telegraph',
      'fists-step',
      'fists-fist-up',
      'fists-slam',
      'fists-lamp-on',
      'fists-stuck',
      'fists-change',
      'echo-door',
      'door-shut',
      'clock-tick',
    ]
    for (const e of keeperSounds) expect(existing.has(e), e).toBe(true)
    const onlyHis = heard.filter((e) => keeperSounds.includes(e))
    expect(onlyHis.length).toBeGreaterThan(0)
  })

  it('standing in round 2 is not silent: the ring, the lesson cage closing fast, the hammer, the free blow, then the ring again', () => {
    const { sim, field } = makeSim('small', 176)
    const watcher = new SoundWatcher()
    const heard: SoundEvent[] = []
    const run = (n: number, input: SimInput): void => {
      for (let i = 0; i < n; i++) {
        watcher.before(sim, input)
        stepSim(sim, input)
        heard.push(...watcher.after(sim, input))
      }
    }
    run(30, STILL)
    field.setPhase?.(1)
    const from = heard.length
    run(300, STILL)
    const r2 = heard.slice(from)
    expect(r2).toContain('baron-telegraph')
    expect(r2).toContain('fists-step')
    expect(r2).toContain('fists-fist-up')
    // The hammer falls on Pip: the heavy slam, never the lamp's reward.
    expect(r2).toContain('fists-slam')
    expect(r2).not.toContain('fists-lamp-on')
    expect(sim.deaths).toBe(0)
    expect(field.state.bursts).toBe(1)
    expect(field.state.cageBlows).toBe(1)
    expect(field.state.phase).toBe('ring-follow')
    expect(field.state.ringOn).toBe(true)
  })

  it('standing in the corner: the wall knock once on the first push, then the death on the shards', () => {
    const { sim, field } = makeSim('small', 176)
    const watcher = new SoundWatcher()
    const heard: SoundEvent[] = []
    for (let i = 0; i < 1200 && sim.deaths === 0; i++) {
      watcher.before(sim, STILL)
      stepSim(sim, STILL)
      heard.push(...watcher.after(sim, STILL))
    }
    expect(field.state.knocks).toBe(1)
    expect(heard.filter((e) => e === 'fists-wall')).toHaveLength(1)
    expect(heard.filter((e) => e === 'death')).toHaveLength(1)
    expect(heard.filter((e) => e === 'fists-hit' || e === 'fists-clang' || e === 'fists-clonk')).toHaveLength(0)
  })

  it('the open shutter ticks once a second while it is open, and the dial’s own door and shut stay as they were', () => {
    const { sim, field } = makeSim('small', 176)
    field.setPhase?.(2)
    const watcher = new SoundWatcher()
    const heard: SoundEvent[] = []
    // Pip on the dial for one step: the dial rings and the shutter opens for 240 frames.
    sim.player.x = KEEPER_DIAL_X + 2
    sim.player.y = KEEPER_DIAL_Y - 2
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    watcher.before(sim, STILL)
    stepSim(sim, STILL)
    heard.push(...watcher.after(sim, STILL))
    expect(field.state.dialRings).toBe(1)
    expect(heard).toContain('echo-door')
    expect(heard).not.toContain('clock-tick')
    // Off the dial: the shutter runs its 240 frames and ticks once a second while it is open.
    sim.player.x = 200
    sim.player.y = KEEPER_FLOOR_Y - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    for (let i = 0; i < KEEPER_SHUTTER_OPEN_F + 2; i++) {
      watcher.before(sim, STILL)
      stepSim(sim, STILL)
      heard.push(...watcher.after(sim, STILL))
    }
    expect(heard.filter((e) => e === 'clock-tick')).toHaveLength(3)
    expect(heard.filter((e) => e === 'door-shut')).toHaveLength(1)
    expect(field.state.shutterCloses).toBe(1)
    expect(heard.filter((e) => e === 'echo-door')).toHaveLength(1)
  })

  it('clang on the dark dome and clonk on his head, arms or armour, each once', () => {
    const { sim, field } = makeSim('small', 176)
    const watcher = new SoundWatcher()
    const player = new KeeperPlayer(36, true)
    let held = 0
    // Land the first hit: the turn starts, the dome dark.
    for (let i = 0; i < 600 && field.state.hitsLanded === 0; i++) {
      const k = player.next(viewOf(sim, field))
      held = k.echoHeld ? held + 1 : 0
      const input: SimInput = { ...k, echoHeldF: held }
      watcher.before(sim, input)
      stepSim(sim, input)
      watcher.after(sim, input)
    }
    expect(field.state.phase).toBe('turn')
    // Drop Pip onto the dark dome.
    const dome = keeperDomeCenterX(field.state)
    sim.player.x = dome - 6
    sim.player.y = KEEPER_DOME_Y - 30
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    const heard: SoundEvent[] = []
    for (let i = 0; i < 24; i++) {
      watcher.before(sim, STILL)
      stepSim(sim, STILL)
      heard.push(...watcher.after(sim, STILL))
    }
    expect(field.state.clangs).toBe(1)
    expect(heard.filter((e) => e === 'fists-clang')).toHaveLength(1)
    expect(heard.filter((e) => e === 'fists-hit')).toHaveLength(0)
    // A clonk on the front of his top: the head, arms or armour.
    // The front of his top: clear of the dome's band (dir +1: dome 76..112, body 80..136).
    sim.player.x = field.state.bodyX + 40
    sim.player.y = KEEPER_BODY_TOP_Y - 30
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    const clonk: SoundEvent[] = []
    for (let i = 0; i < 24; i++) {
      watcher.before(sim, STILL)
      stepSim(sim, STILL)
      clonk.push(...watcher.after(sim, STILL))
    }
    expect(field.state.clonks).toBeGreaterThanOrEqual(1)
    expect(clonk.filter((e) => e === 'fists-clonk')).toHaveLength(1)
  })
})
