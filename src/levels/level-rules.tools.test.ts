/**
 * The tools really play a level under its own rules: each one is run on a level that has a rule, 2-2 and
 * 2-S (the momentum Echo) or 1-S (the Echo Goggles), and its result must be the one only the rule gives.
 */

import { describe, expect, it, vi } from 'vitest'
import { runEpisode } from '../agent/episode.ts'
import { OBSERVATION_SIZE } from '../agent/observation.ts'
import { ACTION_SIZE, paramCount } from '../agent/policy.ts'
import { buildGhostTrace } from '../game/ghost.ts'
import { createPreviewRunner } from '../game/preview-run.ts'
import { createSim, type BossHook, type SimInput, type SimRules } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { CHECKPOINT, findTile, findTiles, GOAL, parseLevel } from '../physics/tilemap.ts'
import { levelMapSource } from '../render/level-map.ts'
import { previewSource } from '../render/preview.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import { checkpointGaps, checkpointReport, respawnToControlFrames } from '../toolkit/checkpoints.ts'
import { proveDoorSealed } from '../toolkit/door-seal.ts'
import { measureFun } from '../toolkit/fun.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { runImperfect, traceInputs } from '../toolkit/imperfect.ts'
import { echoTimingMargin } from '../toolkit/level-check.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { solve } from '../toolkit/reachability.ts'
import { autopilotPlanFor, levelRouteFor, previewBossFightFor } from './autopilot-routes.ts'
import { findLevel, LEVEL_CATALOGUE, type LevelEntry } from './catalogue.ts'
import { verifyChallenge } from './challenge.ts'
import { createLevel11RouteDriver, LEVEL_1_1_PROFILE } from './level1-1.route.ts'
import { LEVEL_1_S_PROFILE } from './level1-S.route.ts'
import { LEVEL_2_2_REPLAY } from './level2-2.replay.ts'
import { LEVEL_2_2_PROFILE } from './level2-2.route.ts'
import { LEVEL_2_S_PROFILE } from './level2-S.route.ts'
import { buildMedalGhostTraces } from './medal-ghosts.ts'
import { measureLevel } from './rate-measure.ts'
import { RATING_INPUTS } from './rating-inputs.ts'
import { enemyFreeRows } from './record.ts'
import { decodeInputs } from './replay-format.ts'
import { simRulesFor } from './sim-rules.ts'

// The rating runs the fuzz check itself; the spy shows the rules it hands over. It stays the real check.
vi.mock('../toolkit/fuzz.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../toolkit/fuzz.ts')>()
  return { ...actual, fuzzLevel: vi.fn(actual.fuzzLevel) }
})

// The spy shows what every sim was built with; it stays the real `createSim`.
vi.mock('../game/sim.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../game/sim.ts')>()
  return { ...actual, createSim: vi.fn(actual.createSim) }
})

function level(id: string): LevelEntry {
  const found = findLevel(id)
  if (found === undefined) throw new Error(`no level ${id}`)
  return found
}

/** 2-2's recorded clear: it glides under the great stack on a momentum Echo, so a static Echo drops it. */
const MAP_2_2 = parseLevel(enemyFreeRows(level('2-2').rows))
const INPUTS_2_2 = decodeInputs(LEVEL_2_2_REPLAY.inputs)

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
    const last = buildGhostTrace(MAP_2_2, INPUTS_2_2, simRulesFor('2-2')).frames.at(-1)
    expect(last).toMatchObject({ x: LEVEL_2_2_REPLAY.finish.x, y: LEVEL_2_2_REPLAY.finish.y })
    expect(buildGhostTrace(MAP_2_2, INPUTS_2_2, {}).frames.at(-1)?.x).not.toBe(LEVEL_2_2_REPLAY.finish.x)
  })

  it('shared challenge', () => {
    const challenge = { level: '2-2', frames: LEVEL_2_2_REPLAY.frames, inputs: LEVEL_2_2_REPLAY.inputs }
    expect(verifyChallenge(challenge, MAP_2_2, '2-2')).toEqual({ ok: true })
  })

  it('medal ghosts, each with rules of its own', () => {
    const built: SimRules[] = []
    const traces = buildMedalGhostTraces(MAP_2_2, INPUTS_2_2, () => {
      const rules = simRulesFor('2-2')
      built.push(rules)
      return rules
    })
    // Four tiers, each one a stretch run and a trace run.
    expect(new Set(built).size).toBe(8)
    expect(traces).not.toEqual(buildMedalGhostTraces(MAP_2_2, INPUTS_2_2, () => ({})))
  })

  it('imperfect runner’s trace', () => {
    expect(traceInputs(LEVEL_2_2_PROFILE, INPUTS_2_2, []).won).toBe(true)
    expect(traceInputs({ ...LEVEL_2_2_PROFILE, rules: {} }, INPUTS_2_2, []).won).toBe(false)
  })
})

describe('a scripted run plays under its level’s rules', () => {
  it('level map trace: 2-S’s path reaches the flag', () => {
    const goal = findTile(parseLevel(LEVEL_2_S_PROFILE.rows), GOAL)!
    expect(sprintTrace(LEVEL_2_S_PROFILE).path.at(-1)!.x + PLAYER_W).toBeGreaterThan(goal.x)
  })

  it('fun rubric: 2-S’s casual run plays through every section', () => {
    // Without the rule the run falls at the first gap, and the sections behind it stay empty.
    const fun = measureFun({ id: '2-S', profile: LEVEL_2_S_PROFILE })
    expect(fun.sections.map((s) => s.f1 - s.f0).filter((frames) => frames <= 1)).toEqual([])
    expect(fun.sections).toHaveLength(6)
  })

  it('imperfect runner', () => {
    const own = runImperfect(LEVEL_2_2_PROFILE, { seed: 1 })
    const recorded: SimInput[] = []
    runImperfect(LEVEL_2_2_PROFILE, { seed: 1, record: recorded })
    // The run it reports is the run its inputs give under the level's rules, and not under none.
    expect(traceInputs(LEVEL_2_2_PROFILE, recorded, []).won).toBe(own.won)
    expect(runImperfect({ ...LEVEL_2_2_PROFILE, rules: {} }, { seed: 1 }).inputHash).not.toBe(own.inputHash)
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
    // The boss-less rules 2-2 declares: the momentum Echo, the run key's say in its speed, and its cargo.
    expect(LEVEL_2_2_PROFILE.rules).toMatchObject({ momentumEcho: true, echoByRunKey: true })
    expect(previewSource(level('2-2')).sim.rules).toEqual(LEVEL_2_2_PROFILE.rules)
  })

  it('live: 2-2’s preview glides under the great stack, and does not without the rules', () => {
    const plain = createPreviewRunner(autopilotPlanFor, (id) => ({ ...simRulesFor(id), momentumEcho: false }), (id) => levelRouteFor(id)?.driver())
    plain.focus(level('2-2'))
    for (let i = 0; i < 4000 && !plain.finished(); i++) plain.step()
    expect(plain.finished()).toBe(false)

    const runner = createPreviewRunner(autopilotPlanFor, simRulesFor, (id) => levelRouteFor(id)?.driver())
    runner.focus(level('2-2'))
    for (let i = 0; i < 4000 && !runner.finished(); i++) runner.step()
    expect(runner.finished()).toBe(true)
    expect(runner.current()!.sim.deaths).toBe(0)
  })

  it("live: every level keeps its flags, and only 1-B's preview keeps its boss", () => {
    for (const entry of LEVEL_CATALOGUE) {
      const runner = createPreviewRunner(autopilotPlanFor, simRulesFor, undefined, previewBossFightFor)
      runner.focus(entry)
      const { boss: _ruleBoss, ...flags } = simRulesFor(entry.id)
      const { boss: _simBoss, ...kept } = runner.current()!.sim.rules
      expect(kept, entry.id).toEqual(flags)
      if (entry.id === '1-B') expect(runner.current()!.sim.boss, entry.id).not.toBeNull()
      else expect(runner.current()!.sim.boss, entry.id).toBeNull()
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

describe('the rules reach the sims a tool builds inside', () => {
  it('level map: the painted state is the level’s or the room’s own', () => {
    expect(levelMapSource('1-S')?.sim.rules).toEqual({ echoBudget: 2, echoLifeF: 360 })
    expect(levelMapSource('test-momentum-echo')?.sim.rules).toEqual({ momentumEcho: true })
    expect(levelMapSource('no-such-level')).toBeNull()
  })

  it('checkpoint report: the route and the respawn check at every point', () => {
    const { rules, sims } = counted()
    checkpointReport({ ...LEVEL_1_S_PROFILE, rules })
    const map = parseLevel(LEVEL_1_S_PROFILE.rows)
    expect(sims()).toBe(1 + 1 + findTiles(map, CHECKPOINT).length)

    // A level that turns round walks its own scripted route, in a sim of its own.
    const scripted = counted()
    checkpointGaps({ ...LEVEL_1_1_PROFILE, rules: scripted.rules }, createLevel11RouteDriver)
    expect(scripted.sims()).toBe(1)
  })

  it('reachability: the search and the door proof behind it', () => {
    const rules = { oneEcho: true } as const
    const sealed = ['##########', '#....D...#', '#s.......#', '#S......F#', '##########']
    vi.mocked(createSim).mockClear()
    solve({ rows: sealed, target: { kind: 'goal' }, echo: false, strip: true, caps: { maxStates: 1 }, rules })
    // The search's sim and the door proof's, and nothing built without the level's rules.
    expect(vi.mocked(createSim).mock.calls.map((call) => call[2])).toEqual([rules, rules])
    for (const call of vi.mocked(createSim).mock.calls) expect(call[2]).toBe(rules)
  })

  it('level rating: the fuzz check gets the profile’s rules', () => {
    vi.mocked(fuzzLevel).mockReturnValueOnce([])
    measureLevel(RATING_INPUTS.find((r) => r.id === '2-2')!, { solver: false })
    expect(vi.mocked(fuzzLevel).mock.lastCall?.[1].rulesFor()).toEqual(LEVEL_2_2_PROFILE.rules)
  })
})
