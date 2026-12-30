/**
 * `make level-check LEVEL=<id>`: one report per level, read against the level's spec.
 *
 * It answers, for the level as shipped:
 *   - structure — does the map parse and match what the spec declares;
 *   - reachability — can the goal be reached at all;
 *   - the no-Echo result — recorded honestly, and checked against what the spec claims;
 *   - each Echo beat — reachable with the Echo, blocked without it;
 *   - each forbidden solution — blocked, or found (a fail);
 *   - the Echo timing margin (rating guide check M) — how much of the Echo's life is left when the
 *     Echo-dependent sequence ends on the found completion.
 *
 * Every line is `pass`, `fail` or `unverified`. `unverified` is not a pass: it means the search could
 * not decide, and it is printed with the cap it hit. Only `fail` fails the run.
 */

import { ECHO_LIFE_F } from '../echo/echo.ts'
import { anyRoomMomentumEcho } from '../game/echo-rooms.ts'
import { createSim, stepSim, type SimInput, type SimRules } from '../game/sim.ts'
import { echoHoldsSwitch, echoPressesSwitch } from '../game/switches.ts'
import {
  CHASER_BOT,
  CHECKPOINT,
  CHECKPOINT_AT_HEIGHT,
  CONVEYOR_LEFT,
  CONVEYOR_RIGHT,
  CRATE_CRAB,
  DOOR,
  ECHO_SWITCH,
  EMPTY,
  FAN_LEFT,
  FAN_RIGHT,
  findTile,
  FLOW_LEFT,
  FLOW_RIGHT,
  GEAR_GOOMBA,
  GOAL,
  GUST_WING,
  HINT_STONE,
  HOOK_GULL,
  HOOK_GULL_ON_NET,
  LATCHED_DOOR,
  NIMBUS,
  GLOW_BAT,
  MIRROR_SLIME,
  ROYAL_CHASER,
  MOVING_WALL,
  ONEWAY,
  parseLevel,
  PENDULUM_PIVOT,
  PENDULUM_PIVOT_IN_WALL,
  PLANK,
  PISTON,
  PISTON_PHASE_1,
  PISTON_PHASE_2,
  PISTON_PHASE_3,
  QUESTION,
  RELIC_COIN,
  RIGGING,
  ROYAL_BEETLE,
  SAW_BLADE,
  SECRET_SWITCH,
  SIGN,
  SOLID,
  SPAWN,
  SPARK_EEL,
  SPIKE_BEETLE,
  STEAM_TURTLE,
  SWITCH_TIMED_DOOR,
  tileAt,
  TIMED_DOOR,
  UPDRAFT,
  WATER,
  WIND_LEFT,
  WIND_RIGHT,
  WINDMILL,
  DREAM_EATER,
} from '../physics/tilemap.ts'
import type { LevelSpec } from './level-spec.ts'
import { difficultyViolations } from './level-spec.ts'
import { replay, solve, stripEnemiesAndItems, type ReachResult, type ReachTarget } from './reachability.ts'

export type CheckStatus = 'pass' | 'fail' | 'unverified'

export interface CheckLine {
  readonly check: string
  readonly status: CheckStatus
  readonly detail: string
}

export interface LevelCheckReport {
  readonly id: string
  readonly name: string
  readonly lines: readonly CheckLine[]
  /** True when no line failed. `unverified` does not fail the run. */
  readonly ok: boolean
}

/**
 * Every tile character a shipped level may use, read from the tilemap's own constants rather than
 * re-listed here: a level that places a prop tile ('m' windmill, 'p' piston) used to read as
 * `unknown tiles m`, which failed the structure check on a level the engine loads fine.
 */
export const KNOWN_TILES: ReadonlySet<string> = new Set<string>([
  EMPTY,
  SOLID,
  ONEWAY,
  GOAL,
  SPAWN,
  GEAR_GOOMBA,
  STEAM_TURTLE,
  SPIKE_BEETLE,
  GUST_WING,
  CHASER_BOT,
  CRATE_CRAB,
  HOOK_GULL,
  HOOK_GULL_ON_NET,
  RIGGING,
  QUESTION,
  CHECKPOINT,
  CHECKPOINT_AT_HEIGHT,
  SIGN,
  HINT_STONE,
  NIMBUS,
  ECHO_SWITCH,
  SECRET_SWITCH,
  DOOR,
  LATCHED_DOOR,
  PISTON,
  PISTON_PHASE_2,
  WINDMILL,
  // World 4's force tiles, its timed door and the Relic Coin: the engine reads all of them.
  WIND_RIGHT,
  WIND_LEFT,
  WATER,
  CONVEYOR_RIGHT,
  CONVEYOR_LEFT,
  SAW_BLADE,
  UPDRAFT,
  FAN_RIGHT,
  FAN_LEFT,
  FLOW_RIGHT,
  FLOW_LEFT,
  SPARK_EEL,
  TIMED_DOOR,
  RELIC_COIN,
  // World 5's Royal Chaser (level 5-2): stands on its floor and hunts Pip or the ghost.
  DREAM_EATER,
  ROYAL_CHASER,
  // World 3's Glow-Bat, Mirror-Slime, switch-started door and sweeping slab wall.
  GLOW_BAT,
  MIRROR_SLIME,
  SWITCH_TIMED_DOOR,
  MOVING_WALL,
  PISTON_PHASE_1,
  PISTON_PHASE_3,
  // World 5's Royal Beetle.
  ROYAL_BEETLE,
  // World 5's pendulum pivots (in the air and in a wall) and the one-way plank in an updraft.
  PENDULUM_PIVOT,
  PENDULUM_PIVOT_IN_WALL,
  PLANK,
])

/** The rating guide's check M floor: at least this share of the Echo's life must be left. */
export const ECHO_MARGIN_FLOOR = 0.2

function verdictOf(result: ReachResult): string {
  const counts = `searched ${result.stats.visited} states / ${result.stats.expanded} expanded`
  if (result.verdict !== 'inconclusive') {
    const how = result.stats.engine === 'proof' ? ' (static proof)' : ''
    return result.verdict + how + (result.frames !== null ? ` in ${result.frames} f` : '') + ` — ${counts}`
  }
  return `inconclusive (${result.cap} cap) — ${result.reason ?? ''} — ${counts}`
}

/** One Echo placement found in a replayed completion, and how much life it had left when its sequence ended. */
export interface EchoPlacement {
  readonly placeFrame: number
  /** The frame the sequence this placement serves ended on — see `echoTimingMargin`. */
  readonly endFrame: number
  readonly x: number
  readonly y: number
  /** Frames of life left when that sequence ended — check M's raw reading. */
  readonly remainingLife: number
  /** `remainingLife` as a share of the Echo's full life. */
  readonly margin: number
  /**
   * True when this Echo held a switch while it lived. Its job is done when Pip is clear of the gate, not
   * when it expires, and `echoTimingMargin` cannot see that: a level reads it where it crosses the gate.
   */
  readonly heldSwitch: boolean
}

/**
 * Replay a completion and measure, for each Echo it places, how much of the Echo's life is left when the
 * sequence that placement serves ends. Check M reads that as "frames from placement to the
 * Echo-dependent sequence's end on the intended route, against the Echo lifetime".
 *
 * `segmentAtLanding` says whether this completion runs past several sequences (a goal completion) or
 * is one sequence itself (a completion that stops at a beat target).
 *
 * **The sequence a placement serves** is the stretch of the completion Pip depends on that Echo for:
 *
 * - A completion that stops at a **beat target** is itself the sequence: its placements are measured to
 *   the finish, because the target is the sequence's end on the intended route (1-2's door-alcove:
 *   65 → 135, 71 %).
 * - A **goal** completion runs past many sequences. There each placement's sequence ends at the first
 *   frame after it on which Pip stands on the level's own ground (a tile or a solid, not an Echo or a
 *   prop's one-way top), holds one of its nets, or stands on a ship's deck: from that frame the level carries him and the
 *   Echo's remaining life is slack. A container's deck does not count: it is a step on the way, and he leaves it again.
 *   Measuring every placement to the goal flag instead is what made 1-3 read 0 %, because its first
 *   placement is long expired by the end of a 1703-frame run.
 * - A goal completion that places **one** Echo has one sequence — the run itself — so its reading stays
 *   placement → finish (1-1: 316 → 427, 54 %). There is no chain to split.
 * - An Echo that holds a switch is still doing work while it overlaps the plate — the door shuts the
 *   frame it expires — so a landing does not end its sequence, and it runs to the completion instead.
 * - A sequence with no such landing after it runs to the completion (a final Echo that carries Pip to
 *   the goal flag).
 *
 * So a level that places N Echoes reports N readings, and an Echo that expires before its own sequence
 * ends reports a zero margin — the failure the check exists to catch.
 *
 * **Which completion check M reads** (`echoMarginLine`) is the level's own Echo-dependent sequence: the goal route when
 * the spec declares the goal needs the Echo (`goalNeedsEcho`), otherwise a beat completion, whose
 * inputs stop on the frame its target is reached (1-2's door-alcove: 65 → 135, 71 %). Preferring the
 * goal unconditionally made 1-2 read its replayable goal completion (one Echo at 221, flag at 1809 —
 * 0 %); preferring a beat unconditionally made 1-3, whose twelve Echoes climb to the goal, read 0 % on
 * a beat that ends long before the climb. The two rules are complementary, so both are applied.
 */
export function echoTimingMargin(
  map: ReturnType<typeof parseLevel>,
  inputs: readonly SimInput[],
  segmentAtLanding: boolean,
  rules: SimRules,
): EchoPlacement[] {
  const sim = createSim(map, undefined, rules)
  const life = rules.echoLifeF ?? ECHO_LIFE_F
  // Each placement carries its own life: a lamp room may give one ghost a longer life (B-1 step 5's
  // first lamp, 330 f), and its margin must be read over that life, not over the level's own.
  const placements: { placeFrame: number; x: number; y: number; firstLanding: number; heldSwitch: boolean; life: number }[] = []
  const byEcho = new Map<object, number>()
  let frame = 0
  for (const input of inputs) {
    stepSim(sim, input)
    frame += 1
    for (const echo of sim.field.echoes) {
      const known = byEcho.get(echo)
      if (known !== undefined) {
        if (!placements[known]!.heldSwitch && echoPressesSwitch(sim.switches, echo)) placements[known]!.heldSwitch = true
        continue
      }
      byEcho.set(echo, placements.length)
      placements.push({ placeFrame: frame, x: echo.x, y: echo.y, firstLanding: -1, heldSwitch: echoPressesSwitch(sim.switches, echo), life: echo.maxLife ?? life })
    }
    const player = sim.player
    const onShip = sim.cargoRiding >= 0 && sim.cargo?.cargo[sim.cargoRiding]?.spec.look === 'ship'
    const onOwnGround = (player.grounded && !player.onPlatform) || player.climb || onShip
    if (onOwnGround && !echoHoldsSwitch(sim.switches, sim.field.echoes)) {
      for (const placement of placements) {
        if (placement.firstLanding < 0 && frame > placement.placeFrame) placement.firstLanding = frame
      }
    }
  }
  const finish = frame
  const chained = segmentAtLanding && placements.length > 1
  return placements.map((p) => {
    const endFrame = chained && p.firstLanding >= 0 ? p.firstLanding : finish
    const remaining = Math.max(0, p.life - (endFrame - p.placeFrame))
    return { placeFrame: p.placeFrame, endFrame, x: p.x, y: p.y, remainingLife: remaining, margin: remaining / p.life, heldSwitch: p.heldSwitch }
  })
}

/** The structure check: the map parses, matches the spec's shape, has a spawn and a goal, uses only known tiles. */
function structureLine(spec: LevelSpec): CheckLine {
  const map = parseLevel(spec.rows)
  const problems: string[] = []
  if (map.cols !== spec.structure.cols) problems.push(`cols ${map.cols} ≠ declared ${spec.structure.cols}`)
  if (map.rows !== spec.structure.rows) problems.push(`rows ${map.rows} ≠ declared ${spec.structure.rows}`)
  if (findTile(map, SPAWN) === null) problems.push('no spawn tile')
  if (findTile(map, GOAL) === null) problems.push('no goal tile')
  const unknown = new Set<string>()
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const ch = tileAt(map, col, row)
      if (!KNOWN_TILES.has(ch)) unknown.add(ch)
    }
  }
  if (unknown.size > 0) problems.push(`unknown tiles ${[...unknown].join(' ')}`)
  return problems.length === 0
    ? { check: 'structure', status: 'pass', detail: `${map.cols}×${map.rows}, spawn + goal, ${KNOWN_TILES.size} tile kinds` }
    : { check: 'structure', status: 'fail', detail: problems.join('; ') }
}

/** A way to a target: the search's own, or the level's scripted route. */
export interface Completion {
  readonly label: string
  readonly kind: 'goal' | 'beat'
  readonly inputs: readonly SimInput[]
}

/** The worst of a completion's margins, and the text that names them all. */
function readMargins(label: string, placements: readonly EchoPlacement[]) {
  const worst = placements.reduce((a, b) => (a.margin <= b.margin ? a : b))
  const readings = placements.map((p) => `f${p.placeFrame}→f${p.endFrame} ${(p.margin * 100).toFixed(0)}%`).join(', ')
  const text =
    placements.length === 1
      ? `${label}, placed at frame ${worst.placeFrame}, finish at frame ${worst.endFrame}`
      : `${label}, ${placements.length} Echoes: ${readings}`
  return { worst, text }
}

/**
 * Check M: one margin per Echo placement, each to the end of the sequence that placement serves (see
 * `echoTimingMargin`), on the completion that carries the level's Echo-dependent sequence. That is the goal
 * route when the spec declares the goal needs the Echo, otherwise a beat completion — whose inputs stop on its
 * target's frame. A level with no matching completion falls back to any completion that places an Echo, so it
 * stays readable rather than unverified.
 *
 * With a momentum Echo the search's own path says nothing about the level: it stays on one Echo until that is
 * gone, because the Echo carries it on. There the level's own route is measured, and it has to reach the goal.
 * What the search's path would read is told beside it and decides nothing.
 */
export function echoMarginLine(spec: LevelSpec, completions: readonly Completion[]): CheckLine {
  const check = 'Echo timing margin (check M)'
  const life = spec.rules.echoLifeF ?? ECHO_LIFE_F
  const preferredKind: 'goal' | 'beat' = spec.goalNeedsEcho ? 'goal' : 'beat'
  const map = parseLevel(spec.rows)
  const measured = completions
    .map((completion) => ({ completion, placements: echoTimingMargin(map, completion.inputs, completion.kind === 'goal', spec.rules) }))
    .filter((entry) => entry.placements.length > 0)
  const chosen = measured.find((entry) => entry.completion.kind === preferredKind) ?? measured[0]
  const searched = chosen === undefined ? null : readMargins(chosen.completion.label, chosen.placements)

  if (anyRoomMomentumEcho(spec.rules.echoRooms, spec.rules.momentumEcho) && spec.route !== undefined) {
    const stripped = parseLevel(stripEnemiesAndItems(spec.rows))
    const inputs = spec.route()
    if (!replay(stripped, inputs, { kind: 'goal' }, spec.rules).won) {
      return { check, status: 'fail', detail: "the level's own route does not reach the goal, so its margins say nothing" }
    }
    const placements = echoTimingMargin(stripped, inputs, true, spec.rules)
    if (placements.length === 0) return { check, status: 'unverified', detail: "the level's own route places no Echo, so there is no margin to read" }
    // An Echo that holds a switch is still doing work until it expires, so `echoTimingMargin` reads it as
    // 0 % on any route that runs on past its gate. Its job is done when Pip is clear of the gate, which the
    // level's own tests read (as 1-2's and 1-4's do); the margin here is over the Echoes that are steps.
    const steps = placements.filter((p) => !p.heldSwitch)
    const holders = placements.length - steps.length
    if (steps.length === 0) {
      return { check, status: 'unverified', detail: "the level's own route places only switch-holding Echoes, whose time is read where the gate is crossed" }
    }
    const own = readMargins("the level's own route", steps)
    const beside = searched === null ? '' : `; no verdict: the search's path would read ${(searched.worst.margin * 100).toFixed(0)}%, ${searched.text}`
    const held = holders === 0 ? '' : holders === 1 ? '; 1 Echo holds a switch and is timed at the gate' : `; ${holders} Echoes hold a switch and are timed at the gate`
    return {
      check,
      status: own.worst.margin >= ECHO_MARGIN_FLOOR ? 'pass' : 'fail',
      detail:
        `${(own.worst.margin * 100).toFixed(0)}% of ${life} f left at the end of the Echo-dependent sequence ` +
        `(floor ${ECHO_MARGIN_FLOOR * 100}%; ${own.text})${held}${beside}`,
    }
  }

  if (searched === null) {
    return { check, status: 'unverified', detail: 'no completion that places an Echo was found, so there is no margin to read' }
  }
  return {
    check,
    status: searched.worst.margin >= ECHO_MARGIN_FLOOR ? 'pass' : 'fail',
    detail:
      `${(searched.worst.margin * 100).toFixed(0)}% of ${life} f left at the end of the Echo-dependent sequence ` +
      `(floor ${ECHO_MARGIN_FLOOR * 100}%; ${searched.text})`,
  }
}

/** Build the full report for one level. */
export function levelCheck(
  spec: LevelSpec,
  caps: { readonly maxStates?: number; readonly maxFrames?: number } = { maxStates: spec.maxStates },
): LevelCheckReport {
  const lines: CheckLine[] = [structureLine(spec)]

  const goal: ReachTarget = { kind: 'goal' }
  /**
   * Every completion found with the Echo, in check order — check M reads the first that places one.
   * `kind` records whether the inputs stop at the goal flag or at a beat target: a beat target is the
   * end of the sequence it declares, while the goal completion runs past several sequences.
   */
  const completions: Completion[] = []
  const withEcho = solve({ rows: spec.rows, target: goal, echo: true, strip: true, caps, rules: spec.rules })
  if (withEcho.inputs !== null) completions.push({ label: 'goal', kind: 'goal', inputs: withEcho.inputs })
  const noEcho = solve({ rows: spec.rows, target: goal, echo: false, strip: true, caps, rules: spec.rules })
  // A completion that never presses the Echo key is also one where the key was allowed, so it settles
  // this question when the larger search with the Echo ran into its cap.
  const settledByNoEcho = withEcho.verdict === 'inconclusive' && noEcho.verdict === 'reachable'
  // So is the level's own route, once it has been replayed to the flag here.
  const route =
    withEcho.verdict === 'inconclusive' && !settledByNoEcho && spec.route !== undefined
      ? replay(parseLevel(stripEnemiesAndItems(spec.rows)), spec.route(), goal, spec.rules)
      : null
  const settledByRoute = route?.won === true
  lines.push({
    check: 'reachable (goal, Echo)',
    status:
      withEcho.verdict === 'reachable' || settledByNoEcho || settledByRoute
        ? 'pass'
        : withEcho.verdict === 'unreachable'
          ? 'fail'
          : 'unverified',
    detail: settledByNoEcho
      ? `the search with the Echo hit its cap, but the no-Echo completion below reaches the goal in ${noEcho.frames} f`
      : settledByRoute
        ? `the search hit its cap; the level's own scripted route, replayed, reaches the goal in ${route.frames} f`
        : verdictOf(withEcho),
  })

  const goalExpectation = spec.goalNeedsEcho ? 'unreachable' : 'reachable'
  const goalMatches = noEcho.verdict === goalExpectation
  lines.push({
    check: `no-Echo goal (spec: ${goalExpectation})`,
    status: noEcho.verdict === 'inconclusive' ? 'unverified' : goalMatches ? 'pass' : 'fail',
    detail: verdictOf(noEcho),
  })

  for (const beat of spec.beats) {
    const beatWith = solve({ rows: spec.rows, target: beat.target, echo: true, strip: true, caps, via: beat.via, rules: spec.rules })
    if (beatWith.inputs !== null) completions.push({ label: `beat ${beat.id}`, kind: 'beat', inputs: beatWith.inputs })
    lines.push({
      check: `beat "${beat.id}" with Echo`,
      status: beatWith.verdict === 'reachable' ? 'pass' : beatWith.verdict === 'unreachable' ? 'fail' : 'unverified',
      detail: verdictOf(beatWith),
    })
    const beatWithout = solve({ rows: spec.rows, target: beat.target, echo: false, strip: true, caps, via: beat.via, rules: spec.rules })
    lines.push({
      check: `beat "${beat.id}" without Echo`,
      status:
        beatWithout.verdict === 'unreachable'
          ? 'pass'
          : beatWithout.verdict === 'reachable'
            ? 'fail'
            : 'unverified',
      detail: verdictOf(beatWithout),
    })
  }

  for (const forbidden of spec.forbiddenSolutions) {
    const result = solve({ rows: spec.rows, target: forbidden.target, echo: forbidden.echo, strip: true, caps, rules: spec.rules })
    const status: CheckStatus =
      result.verdict === 'inconclusive'
        ? 'unverified'
        : forbidden.expect === 'blocked'
          ? result.verdict === 'unreachable'
            ? 'pass'
            : 'fail'
          : result.verdict === 'reachable'
            ? 'pass'
            : 'fail'
    lines.push({
      check: `forbidden "${forbidden.id}" (expect ${forbidden.expect})`,
      status,
      detail: verdictOf(result),
    })
  }

  lines.push(echoMarginLine(spec, completions))

  return {
    id: spec.id,
    name: spec.name,
    lines,
    ok: lines.every((line) => line.status !== 'fail'),
  }
}

/** Render the report as markdown — the shape `make level-check` prints. */
export function renderReport(report: LevelCheckReport, spec: LevelSpec): string {
  const out: string[] = []
  out.push(`# level-check ${report.id} — ${report.name}`)
  out.push('')
  out.push(`**Question:** ${spec.primaryProblem}`)
  out.push(`**Echo role:** ${spec.echoRole} · **uses:** ${spec.echoUses.join(', ')}`)
  const d = spec.difficulty
  out.push(
    `**Difficulty (design estimate):** precision ${d.precision} · timing ${d.timing} · movement ${d.movement} · ` +
      `echo planning ${d.echoPlanning} · spatial ${d.spatialReasoning} · enemy pressure ${d.enemyPressure}`,
  )
  out.push('')
  out.push('| check | result | detail |')
  out.push('|---|---|---|')
  for (const line of report.lines) {
    out.push(`| ${line.check} | ${line.status.toUpperCase()} | ${line.detail} |`)
  }
  if (spec.notes.length > 0) {
    out.push('')
    out.push('**Notes**')
    for (const note of spec.notes) out.push(`- ${note}`)
  }
  out.push('')
  const decided = report.lines.filter((line) => line.status !== 'unverified').length
  const unverified = report.lines.length - decided
  out.push(`**RESULT: ${report.ok ? 'PASS' : 'FAIL'} — ${decided} decided, ${unverified} unverified**`)
  return out.join('\n')
}

/** A world rule check: the spec's difficulty profile against its predecessor's. */
export function renderWorldRule(previous: LevelSpec, next: LevelSpec): string {
  const violations = difficultyViolations(previous.difficulty, next.difficulty)
  return violations.length === 0
    ? `world rule ${previous.id}→${next.id}: PASS`
    : `world rule ${previous.id}→${next.id}: FAIL — ${violations.join('; ')}`
}
