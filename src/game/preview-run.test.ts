/**
 * The tile view's live preview, tested where a browser cannot be reached: one run at a time, a focus
 * move and a menu exit cancelling the run before it, and the stepped input coming from the shared
 * autopilot decision rather than from a baked array or a frozen still.
 *
 * The single-simulation guarantee is structural — the runner has one slot — so these tests assert
 * the observable it produces (active runs, a run counter that stops advancing) rather than the slot.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { createPreviewRunner } from './preview-run.ts'
import { createSim } from './sim.ts'
import { findLevel } from '../levels/catalogue.ts'
import { OLD_LEVEL_1_4_ROWS } from '../levels/fixtures/old-level1-4.ts'
import { autopilotPlanFor, levelRouteFor, previewBossFightFor } from '../levels/autopilot-routes.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { autopilotDecision } from '../toolkit/autopilot.ts'
import { createRouteDriver, type RouteWaypoint } from '../levels/scripted-route.ts'

// The runner is expected to drive its sim through the shared decision, so a test can replace what
// that returns and see the preview follow. The real implementation stays the default everywhere else.
vi.mock('../toolkit/autopilot.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../toolkit/autopilot.ts')>()
  return { ...actual, autopilotDecision: vi.fn(actual.autopilotDecision) }
})

function level(id: string) {
  const found = findLevel(id)
  if (found === undefined) throw new Error(`no level ${id}`)
  return found
}

const makeRunner = () =>
  createPreviewRunner(autopilotPlanFor, simRulesFor, (id) => levelRouteFor(id)?.driver(), previewBossFightFor)

describe('the live preview runner', () => {
  it('runs the focused level, and a focus move cancels the run before it', () => {
    const runner = makeRunner()

    runner.focus(level('1-1'))
    expect(runner.activeRuns()).toBe(1)
    expect(runner.current()?.levelId).toBe('1-1')

    runner.focus(level('1-2'))

    expect(runner.activeRuns()).toBe(1)
    expect(runner.current()?.levelId).toBe('1-2')
    expect(runner.cancelled).toBe(1)
    expect(runner.started).toBe(2)
  })

  it('never holds two runs across rapid focus movement', () => {
    const runner = makeRunner()
    const ids = ['1-1', '1-2', '1-3', '1-4']

    for (let i = 0; i < 20; i++) {
      runner.focus(level(ids[i % ids.length]!))
      expect(runner.activeRuns()).toBeLessThanOrEqual(1)
    }

    expect(runner.started).toBe(20)
  })

  it('is a no-op when the focused level has not changed', () => {
    const runner = makeRunner()
    runner.focus(level('1-1'))
    const first = runner.current()

    for (let i = 0; i < 5; i++) runner.focus(level('1-1'))

    expect(runner.current()).toBe(first)
    expect(runner.started).toBe(1)
    expect(runner.cancelled).toBe(0)
  })

  it('cancels on leaving the tile view and stops advancing', () => {
    const runner = makeRunner()
    runner.focus(level('1-1'))
    for (let i = 0; i < 10; i++) runner.step()
    const frames = runner.current()!.sim.frames
    expect(frames).toBeGreaterThan(0)

    runner.focus(null)

    expect(runner.activeRuns()).toBe(0)
    expect(runner.current()).toBeNull()
    expect(runner.cancelled).toBe(1)

    // Nothing is left advancing: stepping a cancelled preview cannot resurrect the run.
    runner.step()
    expect(runner.current()).toBeNull()
  })

  it('steps the level through the shared autopilot decision', () => {
    const runner = makeRunner()
    // A level without a route of its own: the old 1-4, under its debug room's id.
    runner.focus({ ...level('1-4'), id: 'test-old-1-4', rows: OLD_LEVEL_1_4_ROWS })
    // A fresh preview has not advanced at all — it is a run, not the cached still.
    expect(runner.current()!.sim.frames).toBe(0)

    // Jump for a few steps. The real decision never presses jump on a fresh spawn standing on
    // flat ground, so a preview that followed a baked input — or that never stepped — stays grounded.
    const spawnY = runner.current()!.sim.player.y
    for (let i = 0; i < 5; i++) {
      vi.mocked(autopilotDecision).mockReturnValueOnce({
        right: true,
        left: false,
        jump: true,
        jumpPressed: true,
        echoPressed: false,
        echoHeld: false,
        echoReason: null,
        echoUsed: false,
      })
      runner.step()
    }

    expect(runner.current()!.sim.frames).toBe(5)
    expect(runner.current()!.sim.player.y).toBeLessThan(spawnY)
  })

  it.each(['1-2', '1-3', '1-4'])('plays %s on its own scripted route, to the flag', (id) => {
    const runner = makeRunner()
    runner.focus(level(id))
    for (let i = 0; i < 5000 && !runner.finished(); i++) runner.step()
    expect(runner.finished()).toBe(true)
    expect(runner.current()!.sim.deaths).toBe(0)
  })

  it('restarts nothing on its own once the run reaches the goal', () => {
    const runner = makeRunner()
    runner.focus(level('1-1'))

    // Drive to the flag through the real decision, as the frame loop would.
    for (let i = 0; i < 5000 && !runner.finished(); i++) runner.step()

    expect(runner.finished()).toBe(true)
    // A finished run is still the one run the view holds; the caller restarts it deliberately.
    expect(runner.activeRuns()).toBe(1)
    expect(runner.started).toBe(1)
  })
})

/** A wall to jump at (the Echo is placed mid-air), a floor, a spawn and a goal. */
const PREVIEW_WARP_ROWS: readonly string[] = [
  '########################',
  '#......................#',
  '#......................#',
  '#......................#',
  '#.....#................#',
  '#S....#.............F..#',
  '########################',
]

const PREVIEW_WARP_ROUTE: readonly RouteWaypoint[] = [
  { dir: 'right', x: 64, jump: true, echo: true, end: 'grounded' },
  { dir: 'none', echoHold: true, end: 'held' },
  { dir: 'right', x: 20 * 16, end: 'goal' },
]

describe('the preview hides the goal of a level whose boss hides it', () => {
  it('reads hideGoal off the level rules before keeping or dropping the boss: 1-B and 2-B hide it, 4-B keeps its own', () => {
    const runner = makeRunner()
    for (const [id, hidden] of [['1-B', true], ['2-B', true], ['4-B', false]] as const) {
      runner.focus(level(id))
      expect(runner.current()?.hideGoal, id).toBe(hidden)
    }
    // 1-B keeps its boss to play the fight; 2-B and 4-B still run with no boss in them.
    runner.focus(level('1-B'))
    expect(runner.current()?.sim.boss).not.toBeNull()
    for (const id of ['2-B', '4-B']) {
      runner.focus(level(id))
      expect(runner.current()?.sim.boss, id).toBeNull()
    }
  })
})

describe("1-B's live preview plays the fight against the Baron", () => {
  it('keeps the boss and wins through the real step: six hits, the goal reached, no death', () => {
    const runner = makeRunner()
    runner.focus(level('1-B'))
    const run = runner.current()!
    expect(run.sim.boss).not.toBeNull()
    let frames = 0
    for (; frames < 4000 && !runner.finished(); frames++) runner.step()
    expect(runner.finished()).toBe(true)
    expect(run.sim.goalReached).toBe(true)
    expect(run.sim.boss!.defeated()).toBe(true)
    expect(run.sim.boss!.status().hitsLanded).toBe(6)
    expect(run.sim.boss!.status().damageTaken).toBe(0)
    expect(run.sim.deaths).toBe(0)
    expect(frames).toBeLessThan(4000)
  })

  it('keeps the plain arena while 1-B is locked, and fights once it is open', () => {
    const runner = makeRunner()
    runner.focus(level('1-B'), false)
    expect(runner.current()?.sim.boss).toBeNull()
    for (let i = 0; i < 120; i++) runner.step()
    expect(runner.current()?.sim.boss).toBeNull()
    // The same tile, open: the boss is kept and the fight starts at his entrance.
    runner.focus(level('1-1'))
    runner.focus(level('1-B'), true)
    expect(runner.current()?.sim.boss).not.toBeNull()
    expect(runner.current()?.sim.boss?.status().entrance).toBe(true)
    expect(runner.current()?.sim.boss?.status().hitsLanded).toBe(0)
  })

  it('loops by itself: the shell restarts a finished fight at the entrance with no hit taken', () => {
    const runner = makeRunner()
    runner.focus(level('1-B'))
    for (let i = 0; i < 4000 && !runner.finished(); i++) runner.step()
    expect(runner.finished()).toBe(true)
    // The shell's own restart after a finished preview (main.ts).
    runner.focus(null)
    runner.focus(level('1-B'))
    const fresh = runner.current()!
    expect(runner.finished()).toBe(false)
    expect(fresh.sim.frames).toBe(0)
    expect(fresh.sim.boss).not.toBeNull()
    expect(fresh.sim.boss!.status().entrance).toBe(true)
    expect(fresh.sim.boss!.status().hitsLanded).toBe(0)
    expect(fresh.sim.boss!.status().damageTaken).toBe(0)
    expect(fresh.sim.deaths).toBe(0)
  })

  it('starts the fight again cleanly when focus leaves 1-B and comes back', () => {
    const runner = makeRunner()
    runner.focus(level('1-B'))
    for (let i = 0; i < 200; i++) runner.step()
    expect(runner.current()!.sim.frames).toBe(200)
    runner.focus(level('1-1'))
    expect(runner.current()?.levelId).toBe('1-1')
    expect(runner.current()?.sim.boss).toBeNull()
    runner.focus(level('1-B'))
    const fresh = runner.current()!
    expect(fresh.sim.frames).toBe(0)
    expect(fresh.sim.boss).not.toBeNull()
    expect(fresh.sim.boss!.status().hitsLanded).toBe(0)
    expect(fresh.sim.boss!.status().entrance).toBe(true)
    expect(fresh.sim.deaths).toBe(0)
  })

  it("shares no boss object with the game's own 1-B fight: starting 1-B begins at the entrance with no hit taken", () => {
    const runner = makeRunner()
    runner.focus(level('1-B'))
    const preview = runner.current()!
    for (let i = 0; i < 4000 && !runner.finished(); i++) runner.step()
    expect(preview.sim.goalReached).toBe(true)
    expect(preview.sim.boss!.defeated()).toBe(true)
    expect(preview.sim.boss!.status().hitsLanded).toBe(6)

    // Starting 1-B builds its own sim and its own boss, the way the shell does when the tile starts.
    const game = createSim(parseLevel(level('1-B').rows), undefined, simRulesFor('1-B'))
    expect(game.boss).not.toBeNull()
    expect(game.boss).not.toBe(preview.sim.boss)
    expect(game.boss!.status().entrance).toBe(true)
    expect(game.boss!.status().hitsLanded).toBe(0)
    expect(game.boss!.status().hp).toBeGreaterThan(0)
    expect(game.boss!.defeated()).toBe(false)
    expect(game.goalReached).toBe(false)
  })
})

describe('the preview fight touches neither the save nor the sound', () => {
  it('the preview runner and the FISTS preview driver import no save and no audio module', () => {
    const previewRun = readFileSync(fileURLToPath(new URL('./preview-run.ts', import.meta.url)), 'utf8')
    const fists = readFileSync(fileURLToPath(new URL('../boss/fists.autopilot.ts', import.meta.url)), 'utf8')
    // Positive control: both read the pure sim, so the probes below read real sources.
    expect(previewRun).toMatch(/from '\.\/sim\.ts'/)
    expect(fists).toMatch(/from '\.\.\/game\/sim\.ts'/)
    for (const [name, source] of [
      ['preview-run.ts', previewRun],
      ['fists.autopilot.ts', fists],
    ] as const) {
      expect(source, name).not.toMatch(/from '[^']*\/(save|audio)\//)
      expect(source, name).not.toMatch(/\bstoreSave\b|\baudio\.play\b|\bcommitProgress\b|\brecordBaronDefeated\b/)
    }
  })
})

describe('the live preview holds the Echo key on a warp level', () => {
  it.each(['route', 'plan'])('warps back to the Echo through its %s driver', (mode) => {
    const base = level('1-4')
    const warpLevel = { ...base, id: 'test-preview-warp', rows: PREVIEW_WARP_ROWS }
    const runner = createPreviewRunner(
      () => (mode === 'plan' ? { place: 4 * 16, holdAtX: [10 * 16] } : null),
      () => ({ warp: true }),
      mode === 'route' ? () => createRouteDriver(PREVIEW_WARP_ROUTE) : undefined,
    )
    runner.focus(warpLevel)
    let warps = 0
    for (let i = 0; i < 600 && !runner.finished(); i++) {
      const before = runner.current()!.sim.field.echoes.length
      runner.step()
      if (runner.current()!.sim.field.echoes.length < before) warps += 1
    }
    expect(runner.finished(), mode).toBe(true)
    expect(warps, mode).toBe(1)
  })

  it('does not finish a room it cannot reach: the closed-door room stops short of the goal', () => {
    const base = level('1-4')
    const closed = { ...base, id: 'test-preview-closed', rows: ['#######', '#.....#', '#S.D.F#', '#######'] }
    const runner = createPreviewRunner(
      () => null,
      () => ({}),
      () => createRouteDriver([{ dir: 'right', x: 5 * 16, end: 'goal' }]),
    )
    runner.focus(closed)
    for (let i = 0; i < 200; i++) runner.step()
    expect(runner.finished()).toBe(false)
    expect(runner.current()!.sim.player.x).toBeLessThan(3 * 16)
  })
})
