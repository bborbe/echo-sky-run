import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { keeperDomeCenterX, KEEPER_BODY_TOP_Y, KEEPER_DOME_Y, KEEPER_FLOOR_Y } from '../boss/keeper.ts'
import type { KeeperField } from '../boss/keeper-field.ts'
import { KeeperPlayer, type KeeperView } from '../boss/keeper-player.ts'
import { SoundWatcher } from './events.ts'
import { FISTS_EVENTS, type SoundEvent } from './recipes.ts'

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
    domeLit: s.phase !== 'turn' && s.phase !== 'done',
    shardsUp: s.phase === 'search' && s.strikeFrame >= 75 && s.strikeFrame < 83,
    strikeAnnounce: s.phase === 'search' && s.strikeFrame >= 0 && s.strikeFrame < 75,
    hits: s.hitsLanded,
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
  it('a scripted round: the hit twice, and no other sound from him', () => {
    const { sim, field } = makeSim('small', 176)
    const watcher = new SoundWatcher()
    const player = new KeeperPlayer(36, true)
    const heard: SoundEvent[] = []
    let held = 0
    for (let i = 0; i < 600 && !sim.goalReached; i++) {
      const k = player.next(viewOf(sim, field))
      held = k.echoHeld ? held + 1 : 0
      const input: SimInput = { ...k, echoHeldF: held }
      watcher.before(sim, input)
      stepSim(sim, input)
      heard.push(...watcher.after(sim, input))
    }
    expect(sim.goalReached).toBe(true)
    expect(field.state.hitsLanded).toBe(2)
    expect(heard.filter((e) => e === 'fists-hit')).toHaveLength(2)
    for (const e of ['fists-clang', 'fists-clonk', 'fists-wall'] as const) expect(heard.filter((e2) => e2 === e)).toHaveLength(0)
    // Every sound he made is one the game already had.
    const keeperSounds = heard.filter((e) => e === 'fists-hit' || e === 'fists-clang' || e === 'fists-clonk' || e === 'fists-wall')
    for (const e of keeperSounds) expect(FISTS_EVENTS).toContain(e)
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
