import { describe, expect, it } from 'vitest'
import { EEL_ANNOUNCE_F, EEL_CALM_F, FAN_CLOCK, SAW_PERIOD_F, SAW_WARN_F, eelPhase, fanDirection, sawState } from '../game/forces.ts'
import { HarbourWatch } from '../game/harbour-watch.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { artKitFor, type HarbourKit } from '../levels/art-kit.ts'
import { LEVEL_ROWS as ROWS_4_1 } from '../levels/level4-1.level.ts'
import { LEVEL_ROWS as ROWS_4_3 } from '../levels/level4-3.level.ts'
import { LEVEL_ROWS as ROWS_4_4 } from '../levels/level4-4.level.ts'
import { LEVEL_ROWS as ROWS_2_4, PRACTICE, DOCK_ROW } from '../levels/level2-4.level.ts'
import { GROUND as GROUND_4_1 } from '../levels/test/test-4-1.level.ts'
import { CORRIDOR as CORRIDOR_4_3 } from '../levels/test/test-4-3.level.ts'
import { FLOOD, FLOOR as FLOOR_4_4, GALLERY, RIM } from '../levels/test/test-4-4.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { roomSoundsOf, SoundWatcher } from './events.ts'
import type { SoundEvent } from './recipes.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** A level's sim and its watcher, with the level's own look so its machines speak. */
function room(rows: readonly string[], level: string): { sim: SimState; watcher: SoundWatcher } {
  const sim = createSim(parseLevel(rows), undefined, simRulesFor(level))
  const watcher = new SoundWatcher()
  watcher.room = roomSoundsOf(artKitFor(level))
  return { sim, watcher }
}

/** Stand Pip at a spot, as the debug spawn URL does. */
function stand(sim: SimState, col: number, row: number): void {
  sim.player.x = col * TILE
  sim.player.y = row * TILE - sim.player.h
}

/** Drive the sim through the watcher for `steps` fixed steps and collect what each step raised. */
function play(sim: SimState, watcher: SoundWatcher, steps: number, script: (step: number, sim: SimState) => SimInput = () => IDLE): SoundEvent[][] {
  const heard: SoundEvent[][] = []
  for (let i = 0; i < steps; i++) {
    const input = script(i, sim)
    watcher.before(sim, input)
    stepSim(sim, input)
    heard.push([...watcher.after(sim, input)])
  }
  return heard
}

const framesWith = (heard: SoundEvent[][], e: SoundEvent): number[] => heard.flatMap((events, i) => (events.includes(e) ? [i + 1] : []))
const count = (heard: SoundEvent[][], e: SoundEvent): number => framesWith(heard, e).length

describe('World 4 machines speak when they act', () => {
  it('hears the saw warning 45 frames before the blade is out, and only within earshot', () => {
    // 4-3's corridor saw, from the floor beside it.
    const { sim, watcher } = room(ROWS_4_3, '4-3')
    stand(sim, 40, CORRIDOR_4_3)
    const heard = play(sim, watcher, SAW_PERIOD_F + 10)
    const at = framesWith(heard, 'saw-warn')
    expect(at).toEqual([SAW_PERIOD_F - SAW_WARN_F])
    const frame = at[0]!
    // The sound starts on the warning's first frame, and the blade is out SAW_WARN_F frames later.
    expect(sawState(frame)).toBe('warning')
    expect(sawState(frame - 1)).toBe('in')
    expect(sawState(frame + SAW_WARN_F)).toBe('out')
    expect(sawState(frame + SAW_WARN_F - 1)).not.toBe('out')
    // Far from the blade (the spawn, more than a screen away) it is silent.
    const far = room(ROWS_4_3, '4-3')
    expect(count(play(far.sim, far.watcher, SAW_PERIOD_F + 10), 'saw-warn')).toBe(0)
  })

  it('hears the Spark-Eel warning on the first frame of its announcement, 45 frames before the shock', () => {
    // 4-4's stream eel, heard from the gallery beside it.
    const { sim, watcher } = room(ROWS_4_4, '4-4')
    stand(sim, 84, GALLERY)
    const heard = play(sim, watcher, 240)
    expect(framesWith(heard, 'eel-warn')).toEqual([EEL_CALM_F])
    expect(eelPhase(EEL_CALM_F)).toBe('announcement')
    expect(eelPhase(EEL_CALM_F - 1)).toBe('calm')
    expect(eelPhase(EEL_CALM_F + EEL_ANNOUNCE_F)).toBe('shock')
    // The spawn is far from the eel: nothing to hear.
    const far = room(ROWS_4_4, '4-4')
    expect(count(play(far.sim, far.watcher, 240), 'eel-warn')).toBe(0)
  })

  it('hears the fan on the first frame of each blow, once per frame, and only within earshot', () => {
    // 4-1's hall fan, from the hall floor beneath it.
    const { sim, watcher } = room(ROWS_4_1, '4-1')
    stand(sim, 70, GROUND_4_1)
    const heard = play(sim, watcher, 200)
    expect(framesWith(heard, 'fan-blow')).toEqual([FAN_CLOCK.blowF + FAN_CLOCK.stillF])
    expect(fanDirection(120, 1, FAN_CLOCK)).not.toBe(0)
    expect(fanDirection(119, 1, FAN_CLOCK)).toBe(0)
    const far = room(ROWS_4_1, '4-1')
    expect(count(play(far.sim, far.watcher, 200), 'fan-blow')).toBe(0)
  })

  it('hears the belt when it first carries Pip, once per ride', () => {
    // 4-4's step-2 belt, from the belt's own top.
    const { sim, watcher } = room(ROWS_4_4, '4-4')
    stand(sim, 25, FLOOR_4_4)
    const x0 = sim.player.x
    const heard = play(sim, watcher, 30)
    expect(framesWith(heard, 'belt-run')).toEqual([1])
    // The belt carried him left: the machine was acting on the frame the sound began.
    expect(sim.player.x).toBeLessThan(x0 - 20)
    // Standing on the floor beside the belt is silent.
    const off = room(ROWS_4_4, '4-4')
    expect(count(play(off.sim, off.watcher, 30), 'belt-run')).toBe(0)
  })

  it('hears the updraft when it first lifts Pip, and not while he stands under it', () => {
    // 4-1's low updraft: Pip in the air inside the shaft.
    const { sim, watcher } = room(ROWS_4_1, '4-1')
    sim.player.x = 11 * TILE
    sim.player.y = (GROUND_4_1 - 6) * TILE
    expect(sim.player.grounded).toBe(false)
    const heard = play(sim, watcher, 2)
    expect(framesWith(heard, 'updraft-rise')).toEqual([1])
    // Grounded under the same shaft the updraft lifts nothing, so it is silent.
    const under = room(ROWS_4_1, '4-1')
    stand(under.sim, 11, GROUND_4_1)
    expect(count(play(under.sim, under.watcher, 10), 'updraft-rise')).toBe(0)
  })

  it('hears the thunder on the frame Pip enters the storm stretch, once per ride', () => {
    // 4-4's rim, just left of the flood: walking right into the storm's columns.
    const { sim, watcher } = room(ROWS_4_4, '4-4')
    stand(sim, 115, RIM)
    const heard = play(sim, watcher, 80, () => ({ ...IDLE, right: true }))
    const at = framesWith(heard, 'thunder')
    expect(at).toHaveLength(1)
    const frame = at[0]!
    // On the frame before, Pip was left of the stretch; on the frame itself he is inside it.
    const inside = (f: number): boolean => {
      // Replay to the frame to read the spot: the step is deterministic.
      const s = createSim(parseLevel(ROWS_4_4), undefined, simRulesFor('4-4'))
      stand(s, 115, RIM)
      for (let i = 0; i < f; i++) stepSim(s, { ...IDLE, right: true })
      return s.player.x >= FLOOD.from * TILE && s.player.x <= FLOOD.end * TILE
    }
    expect(inside(frame)).toBe(true)
    expect(inside(frame - 1)).toBe(false)
    // Standing still inside the stretch after the flash raises no second thunder.
    expect(count(heard.slice(frame), 'thunder')).toBe(0)
  })
})

describe('2-4’s ships’ whistle is heard', () => {
  it('blows on the frame the tender gets ready, again every 150 frames, and as she casts off', () => {
    const sim = createSim(parseLevel(ROWS_2_4), undefined, simRulesFor('2-4'))
    const kit = artKitFor('2-4')
    expect(kit?.name).toBe('brasswater-harbour')
    const watch = new HarbourWatch(kit as HarbourKit, sim)
    // On the dock just before the tender's mark.
    const mark = PRACTICE.dockEnd + 1
    sim.player.x = mark * TILE - 9 * TILE + 4
    sim.player.y = DOCK_ROW * TILE - sim.player.h
    let first = -1
    for (let i = 0; i < 200; i++) {
      stepSim(sim, IDLE)
      watch.step(sim)
      if (watch.whistled && first < 0) first = sim.frames
    }
    expect(first).toBeGreaterThan(0)
    expect(sim.frames - first).toBeGreaterThanOrEqual(150)
    // Cast-off: Pip over the last whole column, the ship sails, and she whistles once more.
    sim.player.x = mark * TILE + 2
    let castOff = false
    for (let i = 0; i < 30 && !castOff; i++) {
      stepSim(sim, IDLE)
      watch.step(sim)
      if (watch.whistled && sim.cargo.cargo.some((c) => c.spec.look === 'ship' && c.sailed > 0)) castOff = true
    }
    expect(castOff).toBe(true)
    // A level without ships (1-1) never whistles.
    const flat = createSim(parseLevel(ROWS_2_4), undefined, simRulesFor('2-4'))
    const quiet = new HarbourWatch({}, flat)
    for (let i = 0; i < 20; i++) {
      stepSim(flat, IDLE)
      quiet.step(flat)
      expect(quiet.whistled).toBe(false)
    }
    expect(PLAYER_W).toBeGreaterThan(0)
  })
})
