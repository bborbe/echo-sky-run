/**
 * The live preview behind the tile view: one autopilot-driven run of the focused level, stepped by
 * the menu's own frame loop instead of by the game's.
 *
 * It owns at most one run. Focusing a different level cancels the run before it and starts the new
 * one; focusing nothing — leaving the tile view — cancels it. That is the whole single-simulation
 * guarantee: there is no second slot for a run to leak into, so rapid focus movement can never
 * leave two levels advancing off-screen.
 *
 * Pure: no DOM, no canvas, no clock. The caller decides when to step and paints the state it gets.
 */

import { createAutopilotDriver, type AutopilotDriver, type EchoPlan } from '../autopilot-driver.ts'
import type { LevelEntry } from '../levels/catalogue.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { createSim, stepSim, type BossHook, type SimRules, type SimState } from './sim.ts'

/**
 * The scripted fight a live preview plays on a boss level, built over the preview's own sim and the
 * boss hook the level's rules attached. A level without one keeps the bossless preview: its boss is
 * dropped and its room plays without the fight.
 */
export type PreviewBossFight = (sim: SimState, boss: BossHook) => AutopilotDriver

/** One live run: the level it plays, its own sim, and the driver deciding its input. */
export interface PreviewRun {
  readonly levelId: string
  readonly map: TileMap
  readonly sim: SimState
  readonly driver: AutopilotDriver
  /** The player position one step back, so the renderer can interpolate as it does for the game. */
  prevX: number
  prevY: number
  /** True when the level's boss hides the goal pole (1-B): read off the rules before the boss is kept or dropped. */
  readonly hideGoal: boolean
}

export interface PreviewRunner {
  /**
   * Reconcile to the level the menu is focused on. A different level cancels the run before it and
   * starts this one; `null` (focus left the tile view) cancels. Same level is a no-op, so calling it
   * every frame costs nothing.
   *
   * `unlocked` is the tile's lock state from the save: a locked boss level keeps the plain arena (no
   * boss, no fight), so the level selection never shows how a boss is beaten before the level is
   * open. Every other level ignores it.
   */
  focus(level: LevelEntry | null, unlocked?: boolean): void
  /** Advance the live run one fixed step. A no-op with no run, and frozen once the run finishes. */
  step(): void
  /** The run that is live right now, or null when the tile view holds none. */
  current(): PreviewRun | null
  /** How many runs are advancing — 0 or 1, never more. The single-simulation invariant. */
  activeRuns(): number
  /** True once the live run reached the goal; the caller may restart it for a looping preview. */
  finished(): boolean
  /** Runs started, and runs cancelled by a focus move or a menu exit. */
  readonly started: number
  readonly cancelled: number
}

/**
 * `planFor` names where each level's run places its Echo — the same list the level's toolkit profile
 * declares. A level with no plan runs with the Echo unplaced.
 *
 * `rulesFor` gives a level's own sim rules (`simRulesFor`); it is passed in so `src/game` does not import
 * the level modules. The preview takes every rule but the boss, because the autopilot cannot fight, so
 * a level with a boss plays its room without the fight: 2-B's preview never finishes (the autopilot has
 * no Echo plan for it), and 3-B/4-B/5-B play their arenas without their boss. A level whose
 * `bossFightFor` returns a scripted fight keeps its boss and plays that fight instead (1-B's Baron),
 * once the tile is unlocked; while it is locked it plays the plain arena as before. What the boss did
 * carry is read off the rules before the boss is kept or dropped: `hideGoal` keeps the goal pole out of
 * the preview on a level whose boss hides it.
 */
export function createPreviewRunner(
  planFor: (levelId: string) => EchoPlan,
  rulesFor: (levelId: string) => SimRules,
  driverFor?: (levelId: string) => AutopilotDriver | undefined,
  bossFightFor?: (levelId: string) => PreviewBossFight | undefined,
): PreviewRunner {
  let run: PreviewRun | null = null
  let done = false
  let started = 0
  let cancelled = 0

  function cancel(): void {
    if (run === null) return
    run = null
    done = false
    cancelled += 1
  }

  return {
    focus(level: LevelEntry | null, unlocked = true): void {
      if (level === null) {
        cancel()
        return
      }
      if (run !== null && run.levelId === level.id) return
      cancel()
      const map = parseLevel(level.rows)
      const rules = rulesFor(level.id)
      const fight = unlocked ? bossFightFor?.(level.id) : undefined
      const sim = createSim(map, undefined, fight === undefined ? { ...rules, boss: undefined } : rules)
      run = {
        levelId: level.id,
        map,
        sim,
        driver:
          fight !== undefined && rules.boss !== undefined
            ? fight(sim, rules.boss)
            : (driverFor?.(level.id) ?? createAutopilotDriver(planFor(level.id))),
        prevX: sim.player.x,
        prevY: sim.player.y,
        hideGoal: rules.boss?.hidesGoal === true,
      }
      done = false
      started += 1
    },
    step(): void {
      if (run === null || done) return
      run.prevX = run.sim.player.x
      run.prevY = run.sim.player.y
      stepSim(run.sim, run.driver.input(run.sim))
      if (run.sim.goalReached) done = true
    },
    current(): PreviewRun | null {
      return run
    },
    activeRuns(): number {
      return run === null ? 0 : 1
    },
    finished(): boolean {
      return done
    },
    get started(): number {
      return started
    },
    get cancelled(): number {
      return cancelled
    },
  }
}
