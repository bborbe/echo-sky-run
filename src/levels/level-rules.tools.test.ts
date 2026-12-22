/**
 * The tools really play a level under its own rules: each one is run on a level that has a rule, 4-1 and
 * 2-S (the momentum Echo) or 1-S (the Echo Goggles), and its result must be the one only the rule gives.
 */

import { describe, expect, it } from 'vitest'
import { runEpisode } from '../agent/episode.ts'
import { OBSERVATION_SIZE } from '../agent/observation.ts'
import { ACTION_SIZE, paramCount } from '../agent/policy.ts'
import { buildGhostTrace } from '../game/ghost.ts'
import { createPreviewRunner } from '../game/preview-run.ts'
import type { BossHook, SimInput, SimRules } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { findTile, GOAL, parseLevel } from '../physics/tilemap.ts'
import { previewSource } from '../render/preview.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import { respawnToControlFrames } from '../toolkit/checkpoints.ts'
import { proveDoorSealed } from '../toolkit/door-seal.ts'
import { measureFun } from '../toolkit/fun.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { runImperfect, traceInputs } from '../toolkit/imperfect.ts'
import { echoTimingMargin } from '../toolkit/level-check.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { autopilotPlanFor } from './autopilot-routes.ts'
import { findLevel, LEVEL_CATALOGUE, type LevelEntry } from './catalogue.ts'
import { verifyChallenge } from './challenge.ts'
import { LEVEL_1_S_PROFILE } from './level1-S.route.ts'
import { LEVEL_2_S_PROFILE } from './level2-S.route.ts'
import { LEVEL_4_1_REPLAY } from './level4-1.replay.ts'
import { LEVEL_4_1_PROFILE } from './level4-1.route.ts'
import { buildMedalGhostTraces } from './medal-ghosts.ts'
import { enemyFreeRows } from './record.ts'
import { decodeInputs } from './replay-format.ts'
import { simRulesFor } from './sim-rules.ts'

function level(id: string): LevelEntry {
  const found = findLevel(id)
  if (found === undefined) throw new Error(`no level ${id}`)
  return found
}

/** 4-1's recorded clear: it crosses the chasm on a momentum Echo, so a static Echo drops it. */
const MAP_4_1 = parseLevel(enemyFreeRows(level('4-1').rows))
const INPUTS_4_1 = decodeInputs(LEVEL_4_1_REPLAY.inputs)

/** Rules that count the sims built from them: `createSim` reads `boss` once per sim. */
function counted(): { readonly rules: SimRules & { readonly boss?: never }; readonly sims: () => number } {
  let sims = 0
  return {
    rules: {
      get boss(): undefined {
        sims += 1
        return undefined
      },
    },
    sims: () => sims,
  }
}

describe('a recorded run replays under its level’s rules', () => {
  it('ghost', () => {
    const last = buildGhostTrace(MAP_4_1, INPUTS_4_1, simRulesFor('4-1')).frames.at(-1)
    expect(last).toMatchObject({ x: LEVEL_4_1_REPLAY.finish.x, y: LEVEL_4_1_REPLAY.finish.y })
    expect(buildGhostTrace(MAP_4_1, INPUTS_4_1).frames.at(-1)?.x).not.toBe(LEVEL_4_1_REPLAY.finish.x)
  })

  it('shared challenge', () => {
    const challenge = { level: '4-1', frames: LEVEL_4_1_REPLAY.frames, inputs: LEVEL_4_1_REPLAY.inputs }
    expect(verifyChallenge(challenge, MAP_4_1, '4-1')).toEqual({ ok: true })
  })

  it('medal ghosts, each with rules of its own', () => {
    const built: SimRules[] = []
    const traces = buildMedalGhostTraces(MAP_4_1, INPUTS_4_1, () => {
      const rules = simRulesFor('4-1')
      built.push(rules)
      return rules
    })
    // Four tiers, each one a stretch run and a trace run.
    expect(new Set(built).size).toBe(8)
    expect(traces).not.toEqual(buildMedalGhostTraces(MAP_4_1, INPUTS_4_1))
  })

  it('imperfect runner’s trace', () => {
    expect(traceInputs(LEVEL_4_1_PROFILE, INPUTS_4_1, []).won).toBe(true)
    expect(traceInputs({ ...LEVEL_4_1_PROFILE, rules: {} }, INPUTS_4_1, []).won).toBe(false)
  })
})

describe('a scripted run plays under its level’s rules', () => {
  it('level map trace: 2-S’s path reaches the flag', () => {
    const goal = findTile(parseLevel(LEVEL_2_S_PROFILE.rows), GOAL)!
    expect(sprintTrace(LEVEL_2_S_PROFILE).path.at(-1)!.x + PLAYER_W).toBeGreaterThan(goal.x)
  })

  it('fun rubric: 2-S’s casual run reaches the last section, from the profile alone', () => {
    const last = measureFun({ id: '2-S', profile: LEVEL_2_S_PROFILE }).sections.at(-1)!
    expect(last.f1).toBeGreaterThan(last.f0)
  })

  it('imperfect runner', () => {
    const own = runImperfect(LEVEL_4_1_PROFILE, { seed: 1 })
    const recorded: SimInput[] = []
    runImperfect(LEVEL_4_1_PROFILE, { seed: 1, record: recorded })
    // The run it reports is the run its inputs give under the level's rules, and not under none.
    expect(traceInputs(LEVEL_4_1_PROFILE, recorded, []).won).toBe(own.won)
    expect(runImperfect({ ...LEVEL_4_1_PROFILE, rules: {} }, { seed: 1 }).inputHash).not.toBe(own.inputHash)
  })

  it('Echo timing margin: the Echo Goggles’ 360 f life is the budget', () => {
    const inputs: SimInput[] = []
    runAutopilot(LEVEL_1_S_PROFILE, { record: inputs })
    const placed = echoTimingMargin(parseLevel(LEVEL_1_S_PROFILE.rows), inputs, true, LEVEL_1_S_PROFILE.rules)
    expect(placed).toHaveLength(2)
    for (const p of placed) {
      expect(p.remainingLife).toBe(360 - (p.endFrame - p.placeFrame))
      expect(p.margin).toBe(p.remainingLife / 360)
    }
  })
})

describe('a preview shows the level under its rules', () => {
  it('still: the opening sim carries every level’s own rules', () => {
    expect(previewSource(level('1-S')).sim.rules).toEqual({ echoBudget: 2, echoLifeF: 360 })
    expect(previewSource(level('4-1')).sim.rules).toEqual({ momentumEcho: true })
  })

  it('live: 4-1’s preview crosses the chasm', () => {
    const runner = createPreviewRunner(autopilotPlanFor, simRulesFor)
    runner.focus(level('4-1'))
    for (let i = 0; i < 1000 && !runner.finished(); i++) runner.step()
    expect(runner.finished()).toBe(true)
    expect(runner.current()!.sim.deaths).toBe(0)
  })

  it('live: every level keeps its flags, and no preview has a boss', () => {
    for (const entry of LEVEL_CATALOGUE) {
      const runner = createPreviewRunner(autopilotPlanFor, simRulesFor)
      runner.focus(entry)
      const { boss: _boss, ...flags } = simRulesFor(entry.id)
      expect(runner.current()!.sim.rules, entry.id).toEqual(flags)
      expect(runner.current()!.sim.boss, entry.id).toBeNull()
    }
  })
})

describe('a tool with no visible effect of its own still gets the rules', () => {
  it('training episode, respawn check and door seal', () => {
    const { rules, sims } = counted()
    const map = parseLevel(level('1-1').rows)
    const cfg = { inputSize: OBSERVATION_SIZE, hiddenSize: 1, outputSize: ACTION_SIZE, maxFrames: 1 }
    runEpisode(new Float64Array(paramCount(cfg.inputSize, cfg.hiddenSize, cfg.outputSize)), map, cfg, rules)
    expect(sims()).toBeGreaterThan(0)

    const afterEpisode = sims()
    respawnToControlFrames(map, undefined, rules)
    expect(sims()).toBeGreaterThan(afterEpisode)

    const afterRespawn = sims()
    proveDoorSealed(map, { kind: 'rect', x: 0, y: 0, w: TILE, h: TILE }, rules)
    expect(sims()).toBeGreaterThan(afterRespawn)
  })

  it('fuzz: every run of a boss level fights a boss of its own', () => {
    const fights: (BossHook | undefined)[] = []
    const findings = fuzzLevel(level('1-B').rows, {
      runs: 3,
      frames: 60,
      rulesFor: () => {
        const rules = simRulesFor('1-B')
        fights.push(rules.boss)
        return rules
      },
    })
    expect(findings).toEqual([])
    expect(fights).toHaveLength(3)
    expect(new Set(fights).size).toBe(3)
    for (const fight of fights) expect(fight?.status().frames).toBeGreaterThan(0)
  })
})
