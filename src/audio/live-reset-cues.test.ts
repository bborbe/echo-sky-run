// Deaths and room resets in live levels: the doors after a death and the plain door click stay exactly
// as master had them (master c709c381), and only a cued gate (B-1's wide plates and its declared gear
// pair) is silenced when a reset shuts it. The expected doors and sounds below were read off master's
// code, not computed here: they are the contract these repairs must not move.

import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { applyRunStart } from '../game/run-start.ts'
import { flagRules } from '../levels/level-rules.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import { SoundWatcher } from './events.ts'
import type { SoundEvent } from './recipes.ts'
import { LEVEL_META as M42, LEVEL_ROWS as R42 } from '../levels/level4-2.level.ts'
import { LEVEL_META as M54, LEVEL_ROWS as R54 } from '../levels/level5-4.level.ts'
import { LEVEL_META as MB1, LEVEL_ROWS as RB1 } from '../levels/test/test-b-1.level.ts'

const TILE = 16
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const openCols = (sim: SimState): string => sim.switches.doors.filter((d) => d.open).map((d) => d.x / TILE).join('|')

interface Run {
  readonly doors: string[]
  readonly sounds: SoundEvent[][]
  readonly deaths: number[]
}

function runFrames(sim: SimState, watcher: SoundWatcher, frames: number): Run {
  const doors: string[] = []
  const sounds: SoundEvent[][] = []
  const deaths: number[] = []
  for (let i = 0; i < frames; i++) {
    watcher.before(sim, IDLE)
    stepSim(sim, IDLE)
    sounds.push([...watcher.after(sim, IDLE)])
    doors.push(openCols(sim))
    deaths.push(sim.deaths)
  }
  return { doors, sounds, deaths }
}

function floorRow(rows: readonly string[], col: number, from: number): number {
  for (let r = from; r < rows.length; r++) if (rows[r]![col] !== '.' && rows[r]![col] !== ' ') return r
  return -1
}

/** A pit death through the real step: below the map the respawn puts Pip back at his last checkpoint. */
function fallOut(sim: SimState): void {
  sim.player.y = sim.map.rows * TILE + 10
}

describe('a death or a room reset in a live level keeps master\'s doors and sounds', () => {
  it('live 4-2: a death with gate 71 held open by an Echo on gear 69 — open on the death step, shut with echo-door on the next', () => {
    const map = parseLevel(R42)
    const sim = createSim(map, undefined, flagRules(M42 as never))
    const f = floorRow(R42, 69, 15)
    applyRunStart(sim, map, { x: 69 * TILE, y: f * TILE - 14 })
    for (let i = 0; i < 5; i++) stepSim(sim, IDLE)
    const sw = sim.switches.switches.find((s) => s.x === 69 * TILE)!
    sim.field.echoes.push({ x: sw.x, y: sw.y + sw.h - 4, w: 32, h: 4, life: 200 })
    const watcher = new SoundWatcher()
    const opened = runFrames(sim, watcher, 6)
    expect(opened.doors).toEqual(['71', '71', '71', '71', '71', '71'])
    expect(opened.sounds).toEqual([['echo-door'], [], [], [], [], []])
    fallOut(sim)
    const died = runFrames(sim, watcher, 6)
    expect(died.deaths).toEqual([1, 1, 1, 1, 1, 1])
    expect(died.doors).toEqual(['71', '', '', '', '', ''])
    expect(died.sounds).toEqual([['death'], ['echo-door'], [], [], [], []])
  })

  it('live 5-4 room 5: the room reset (the Echo fades, the lamp relights, the enemies return) — shut with echo-door on the fading step', () => {
    const map = parseLevel(R54)
    const sim = createSim(map, undefined, flagRules(M54 as never))
    const col = Math.round(sim.checkpoints[4]!.x / TILE)
    const f = floorRow(R54, col + 2, 0)
    applyRunStart(sim, map, { x: (col + 2) * TILE, y: f * TILE - 14 })
    for (let i = 0; i < 5; i++) stepSim(sim, IDLE)
    expect(sim.echoRoom).toBe(5)
    expect(sim.echoesLeft).toBe(0)
    sim.lampGhost = 'out'
    if (sim.lampGhosts.length > 0) sim.lampGhosts[0] = 'out'
    const sw = sim.switches.switches.find((s) => s.x === 160 * TILE)!
    sim.field.echoes.push({ x: sw.x, y: sw.y + sw.h - 4, w: 32, h: 4, life: 8 })
    const watcher = new SoundWatcher()
    const run = runFrames(sim, watcher, 16)
    expect(run.doors).toEqual(['163', '163', '163', '163', '163', '163', '163', '', '', '', '', '', '', '', '', ''])
    expect(run.sounds).toEqual([['echo-door'], [], [], [], [], [], [], ['echo-expire', 'echo-door'], [], [], [], [], [], [], [], []])
    expect(sim.lampGhosts).toEqual(['home'])
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.deaths).toBe(0)
  })

  it('a gear gate that is not cued keeps master\'s click on a death (mini room: gear 5 holds gate 12)', () => {
    const room = parseLevel(['....................', '....................', '....................', '....................', '.S...s......D.....F.', '####################'])
    const sim = createSim(room, undefined, {})
    applyRunStart(sim, room, { x: 2 * TILE, y: 5 * TILE - 14 })
    for (let i = 0; i < 5; i++) stepSim(sim, IDLE)
    const sw = sim.switches.switches.find((s) => s.x === 5 * TILE)!
    sim.field.echoes.push({ x: sw.x, y: sw.y + sw.h - 4, w: 32, h: 4, life: 200 })
    const watcher = new SoundWatcher()
    const opened = runFrames(sim, watcher, 6)
    expect(opened.doors).toEqual(['12', '12', '12', '12', '12', '12'])
    expect(opened.sounds).toEqual([['echo-door'], [], [], [], [], []])
    fallOut(sim)
    const died = runFrames(sim, watcher, 6)
    expect(died.deaths).toEqual([1, 1, 1, 1, 1, 1])
    expect(died.doors).toEqual(['12', '', '', '', '', ''])
    expect(died.sounds).toEqual([['death'], ['echo-door'], [], [], [], []])
  })

  it('a clone of a post-death state keeps the pending reset step: the clone shuts the gate silently too', () => {
    // The Echo on gear 171 holds gate 178; a pit death sets the pending reset step on the switch field.
    // A search clone of that state must shut the gate without a cue, as the original does.
    const map = parseLevel(RB1)
    const sim = createSim(map, undefined, flagRules(MB1 as never))
    sim.echoRoom = 6
    applyRunStart(sim, map, { x: 168 * TILE, y: 15 * TILE - 14 })
    for (let i = 0; i < 5; i++) stepSim(sim, IDLE)
    const gear = sim.switches.switches.find((sw) => sw.x === 171 * TILE && sw.plate !== true)!
    sim.field.echoes.push({ x: gear.x, y: gear.y + gear.h - 4, w: 32, h: 4, life: 200 })
    stepSim(sim, IDLE)
    expect(sim.switches.doors.find((d) => d.x === 178 * TILE)!.open).toBe(true)
    fallOut(sim)
    stepSim(sim, IDLE)
    expect(sim.deaths).toBe(1)
    expect(sim.switches.resetStep, 'the death left the reset step pending').toBe(true)
    const copy = cloneSim(sim)
    expect(copy.switches.resetStep, 'the clone carries the pending reset step').toBe(true)
    for (const [name, state] of [['original', sim], ['clone', copy]] as const) {
      const watcher = new SoundWatcher()
      watcher.before(state, IDLE)
      stepSim(state, IDLE)
      const heard = [...watcher.after(state, IDLE)]
      const gate = state.switches.doors.find((d) => d.x === 178 * TILE)!
      expect(heard, `${name}: silent on the reset step`).toEqual([])
      expect(gate.open, `${name}: the gate shuts on the reset step`).toBe(false)
      expect(gate.shutF, `${name}: no shut frame on the reset step`).toBeUndefined()
    }
  })

  it('B-1: a cued gate (gear 171 / gate 178) closed by a reset is silent — no click, no gate-shut, no flash state', () => {
    // An Echo on the gear holds gate 178 open; a death resets the room: master would click echo-door on
    // the step the gate shuts (as it does for every non-cued gear above); the cued gate is silent instead.
    const map = parseLevel(RB1)
    const sim = createSim(map, undefined, flagRules(MB1 as never))
    sim.echoRoom = 6
    // In the trough, left of the gear: his own body does not press it (the Echo does).
    applyRunStart(sim, map, { x: 168 * TILE, y: 15 * TILE - 14 })
    for (let i = 0; i < 5; i++) stepSim(sim, IDLE)
    const gear = sim.switches.switches.find((sw) => sw.x === 171 * TILE && sw.plate !== true)!
    sim.field.echoes.push({ x: gear.x, y: gear.y + gear.h - 4, w: 32, h: 4, life: 200 })
    const watcher = new SoundWatcher()
    const opened = runFrames(sim, watcher, 4)
    expect(opened.doors).toEqual(['178', '178', '178', '178'])
    expect(opened.sounds).toEqual([['echo-door'], [], [], []])
    fallOut(sim)
    const died = runFrames(sim, watcher, 6)
    expect(died.deaths).toEqual([1, 1, 1, 1, 1, 1])
    expect(died.doors).toEqual(['178', '', '', '', '', ''])
    expect(died.sounds).toEqual([['death'], [], [], [], [], []])
    const gate178 = sim.switches.doors.find((d) => d.x === 178 * TILE)!
    expect(gate178.shutF, 'no flash state from the reset').toBeUndefined()
  })
})
