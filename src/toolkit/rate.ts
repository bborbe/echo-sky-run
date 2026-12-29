/**
 * The level rater: [[Platformer Level Rating Guide]]'s fourteen-criterion scorecard, computed from a
 * level's measurements with no operator input. `make rate LEVEL=<id>`.
 *
 * Split in two so the rules are a unit test:
 *   - measuring (`src/levels/rate-measure.ts`) drives the deterministic simulation and the toolkit
 *     checks, and returns plain numbers;
 *   - scoring (this file) is pure: measurements in, scorecard out.
 *
 * Every score cites its evidence. A criterion that cannot be measured is `n/r` with the reason, never a
 * guessed 3. The two human criteria (9 readability, 12 one question & set piece) are `n/r` unless the
 * operator's readings are passed in — the rater never invents them. An unanchored 1, 2 or 4 is used only
 * where a rule below says so; a cap below the 5-anchor is stated in the evidence.
 *
 * Two verdicts are printed side by side and neither is a lie:
 *   - the guide verdict, over all six gates — `unverified` while gate 9 is `n/r`, which is its normal
 *     state between operator plays;
 *   - the agent verdict, over the five agent gates (1, 2, 3, 4, 7) — the headless loop's keep/stop
 *     signal. It never says `ship`.
 */

export type Score = 0 | 1 | 2 | 3 | 4 | 5
/** `n/r` — not measurable yet (weight dropped); `n/a` — the level lacks the subject by design. */
export type Unscored = 'n/r' | 'n/a'

export interface CriterionResult {
  readonly id: number
  readonly name: string
  readonly weight: number
  readonly gate: boolean
  /** Who owns the score: the agent, an agent proxy (operator may move ±1), or the operator alone. */
  readonly owner: 'agent' | 'proxy' | 'human'
  readonly score: Score | Unscored
  readonly evidence: string
  /**
   * The highest score a level edit can reach with today's instruments — below 5 when the 5-anchor's
   * evidence does not exist yet (a death heatmap, a full no-Echo search) or the level's structure rules it
   * out. The loop targets `w × (ceiling − score)`, so it never spends a turn on a capped criterion.
   */
  readonly ceiling: Score
}

export interface Criterion {
  readonly id: number
  readonly name: string
  readonly weight: number
  readonly gate: boolean
  readonly owner: 'agent' | 'proxy' | 'human'
}

/** The rubric, as the guide tabulates it (total weight 114). */
export const RUBRIC: readonly Criterion[] = [
  { id: 1, name: 'Echo necessity', weight: 10, gate: true, owner: 'agent' },
  { id: 2, name: 'Clearability & robustness', weight: 8, gate: true, owner: 'agent' },
  { id: 3, name: 'Checkpoints & respawn', weight: 8, gate: true, owner: 'agent' },
  { id: 4, name: 'Blind jumps', weight: 8, gate: true, owner: 'agent' },
  { id: 5, name: 'Sequence integrity', weight: 6, gate: false, owner: 'agent' },
  { id: 6, name: 'Teaching before testing', weight: 10, gate: false, owner: 'proxy' },
  { id: 7, name: 'Death explainability', weight: 10, gate: true, owner: 'proxy' },
  { id: 8, name: 'Difficulty curve & breathers', weight: 8, gate: false, owner: 'proxy' },
  { id: 9, name: 'Readability', weight: 10, gate: true, owner: 'human' },
  { id: 10, name: 'Fast route', weight: 8, gate: false, owner: 'agent' },
  { id: 11, name: 'Length & medals', weight: 6, gate: false, owner: 'agent' },
  { id: 12, name: 'One question & a set piece', weight: 8, gate: false, owner: 'human' },
  { id: 13, name: 'Idea density', weight: 8, gate: false, owner: 'agent' },
  { id: 14, name: 'Power-up utility', weight: 6, gate: false, owner: 'agent' },
]

export type CheckStatus = 'pass' | 'fail' | 'unverified'

/** Everything the scorer reads — plain data, produced by `measureLevel`. */
export interface Measurements {
  readonly id: string
  readonly name: string
  readonly role: string
  /**
   * Check N, the browser e2e. The rater does not run a browser: `true` only when the caller attests a
   * green `make test` at this SHA (`E2E=1`). Without it the guide verdict cannot be `ship`.
   */
  readonly e2e?: boolean
  /** Check A: the autopilot's sprint clear of the populated level. */
  readonly autopilot: { readonly won: boolean; readonly deaths: number; readonly frames: number }
  /** The casual route: the autopilot's no-sprint clear (the critical path as the bot plays it). */
  readonly casual: { readonly won: boolean; readonly frames: number }
  /** Check C, or absent when the level has no golden replay. */
  readonly replay?: { readonly matches: boolean; readonly detail: string }
  /** Check K: fuzz findings (soft-locks, solid overlaps, throws) over `runs` seeded runs. */
  readonly fuzz: { readonly runs: number; readonly findings: number; readonly detail: string }
  /** Check D. `respawnsSafe` — every respawn point has a clear run-up before the next hazard or pit. */
  readonly checkpoints: {
    readonly applicable: boolean
    readonly gapSeconds: readonly number[]
    readonly respawnFrames: number
    readonly respawnsSafe: boolean
    readonly unsafeDetail: string
    /** A respawn point standing on or beside a hazard or pit — a respawn into danger (the 0-anchor). */
    readonly respawnIntoDanger: boolean
  }
  /** Check E. A blind jump is lethal when a pit lies under its arc. */
  readonly blindJumps: { readonly blind: number; readonly lethal: number; readonly unseenFalls: number }
  /** Check H. */
  readonly jitter: { readonly passes: boolean; readonly perturbationReal: boolean }
  /** The pace the jitter runs really played: 'sprint' when the run key was held, 'walk' otherwise. */
  readonly jitterPace?: 'sprint' | 'walk'
  readonly safeSpots: { readonly applicable: boolean; readonly longestSeconds: number }
  /** Check L, plus the lethal-capable mechanics present that check L does not model. */
  readonly encounters: {
    readonly lethalBeforeSafe: number
    readonly unmodelled: readonly string[]
    /** The Echo encounters in level order: safe or lethal. */
    readonly echo: readonly boolean[]
  }
  /** Criterion 7's proxy: hazard kinds present, which lack the art test's 85–90 % hitbox check. */
  readonly hazards: { readonly present: readonly string[]; readonly unchecked: readonly string[]; readonly windupF: number }
  /** Check O. */
  readonly powerUps: {
    readonly dead: number
    readonly marginal: number
    readonly earned: number
    /** `?` blocks with no standable floor within a jump below them — they grant nothing. */
    readonly unreachable: number
  }
  /** Criterion 13, when the level has a segment table. */
  readonly ideas?: {
    readonly distinct: number
    readonly maxUses: number
    readonly longestRepeat: number
    readonly earlyIdeas: number
  }
  /** The reachability solver against the level's spec (criteria 1 and 5), when run. */
  readonly solver?: {
    readonly beatsWithoutEcho: readonly { readonly id: string; readonly status: CheckStatus }[]
    readonly forbidden: readonly { readonly id: string; readonly expect: 'blocked' | 'reachable'; readonly status: CheckStatus }[]
  }
  /** Scripted no-Echo probes (criterion 1), when the level has them. */
  readonly probes?: readonly { readonly source: string; readonly withEcho: boolean; readonly withoutEcho: boolean }[]
  /** Criterion 1 is not rated for this level; the note is its evidence (the slow no-Echo proofs). */
  readonly echoNecessityNote?: string
  readonly fastFrames?: number
  readonly designerFrames?: number
  readonly goldFrames?: number
  /** The operator's readings for the human criteria, when supplied (never invented). */
  readonly human?: { readonly readability?: Score; readonly oneQuestion?: Score }
}

/** Frames per second of the fixed step. */
const FPS = 60
/** Rating guide values. */
const GAP_MAX_S = 45
const GAP_GOOD_S = 30
const RESPAWN_MAX_F = 18
const SAFE_SPOT_GOOD_S = 20
const SAFE_SPOT_MAX_S = 30
export const TELEGRAPH_MIN_F = 18

type Scored = { readonly score: Score | Unscored; readonly evidence: string; readonly ceiling?: Score }

function c1(m: Measurements): Scored {
  if (m.echoNecessityNote !== undefined) return { score: 'n/r', evidence: m.echoNecessityNote }
  if (m.role === 'breather' || m.role === 'secret') return { score: 'n/a', evidence: `role ${m.role}: movement-only by design` }
  if (m.role === 'intro') {
    // Intro levels are scored on cue-and-practice (guide criterion 1, role rule). The guide gives no
    // intro anchors, so this band is the rater's: a safe Echo encounter first → 5; only lethal ones → 3.
    if (m.encounters.echo.length === 0) return { score: 0, evidence: 'intro: no Echo encounter at all — nothing cues the Echo' }
    return m.encounters.echo[0]
      ? { score: 5, evidence: `intro: first Echo encounter is safe (check L, ${m.encounters.echo.length} Echo encounters)` }
      : { score: 3, evidence: 'intro: the Echo is cued, but its first encounter is lethal — no low-risk try' }
  }
  if (!['develop', 'twist', 'exam'].includes(m.role)) return { score: 0, evidence: `role "${m.role}" missing or unrecognised` }
  const beats = m.solver?.beatsWithoutEcho ?? []
  const failed = beats.filter((b) => b.status === 'fail')
  if (failed.length > 0) return { score: 0, evidence: `solver: a no-Echo run clears beat ${failed.map((b) => b.id).join(', ')}` }
  const bypass = (m.probes ?? []).find((p) => p.withoutEcho)
  if (bypass !== undefined) return { score: 0, evidence: `probe clears without the Echo: ${bypass.source}` }
  // Every beat must be decided: one proven beat never vouches for an undecided one.
  const proven = beats.filter((b) => b.status === 'pass')
  if (proven.length > 0 && proven.length === beats.length) {
    return {
      score: 3,
      ceiling: 3,
      evidence: `solver: no-Echo search finds no clear of ${proven.map((b) => b.id).join(', ')} — Small Pip on a stripped map (3-anchor; 5 needs every tier, stomps, shells)`,
    }
  }
  for (const probe of m.probes ?? []) {
    if (probe.withEcho) return { score: 3, ceiling: 3, evidence: `scripted probe — clears with the Echo, not without: ${probe.source} (one instrument; 3 until a full search covers it)` }
  }
  if (m.solver !== undefined && m.solver.beatsWithoutEcho.length === 0 && (m.probes ?? []).length === 0) {
    return { score: 0, evidence: 'the spec declares no Echo beat and no probe exists — the level has no Echo-required beat' }
  }
  return { score: 'n/r', evidence: 'no decided no-Echo proof: solver inconclusive or not run, and no probe answered' }
}

function c2(m: Measurements): Scored {
  if (!m.autopilot.won || m.autopilot.deaths > 0) return { score: 0, evidence: `required check A red: autopilot won=${m.autopilot.won}, deaths=${m.autopilot.deaths}` }
  if (m.fuzz.findings > 0) return { score: 0, evidence: `fuzz found ${m.fuzz.findings} soft-lock/stuck states: ${m.fuzz.detail}` }
  if (m.replay === undefined) return { score: 'n/r', evidence: `no golden replay (autopilot clear and ${m.fuzz.runs}-run fuzz are clean)` }
  if (!m.replay.matches) return { score: 0, evidence: `golden replay diverges: ${m.replay.detail}` }
  return { score: 5, evidence: `autopilot clear, golden replay frame-exact, ${m.fuzz.runs}-run fuzz clean` }
}

function c3(m: Measurements): Scored {
  const cp = m.checkpoints
  if (!cp.applicable) return { score: 'n/r', evidence: 'the walked route never finished — gaps cannot be judged' }
  const longest = Math.max(...cp.gapSeconds)
  const gaps = cp.gapSeconds.map((s) => s.toFixed(1)).join(' / ')
  if (cp.respawnIntoDanger) return { score: 0, evidence: `respawn into danger: ${cp.unsafeDetail}` }
  if (longest > GAP_MAX_S || cp.respawnFrames > RESPAWN_MAX_F) {
    return { score: 0, evidence: `gaps ${gaps} s est. (max ${GAP_MAX_S}), respawn ${cp.respawnFrames} f (max ${RESPAWN_MAX_F})` }
  }
  const sum = cp.gapSeconds.reduce((a, b) => a + b, 0)
  if (longest <= GAP_GOOD_S && cp.respawnsSafe) {
    return { score: 5, evidence: `gaps ${gaps} s est. ≤ ${GAP_GOOD_S}, respawn ${cp.respawnFrames} f, every respawn has a run-up` }
  }
  // The engine honours every `C` tile, so a long route is scored on its real gaps; a gap still over
  // 30 s is a level edit (one more respawn point inside it), not an instrument limit.
  return {
    score: 3,
    evidence:
      `gaps ${gaps} s est. ≤ ${GAP_MAX_S}, respawn ${cp.respawnFrames} f` +
      (cp.respawnsSafe ? '' : `; ${cp.unsafeDetail}`) +
      (longest > GAP_GOOD_S
        ? `; longest gap ${longest.toFixed(1)} s of ${sum.toFixed(1)} s > ${GAP_GOOD_S} — a respawn point inside it would reach 5`
        : ''),
  }
}

function c4(m: Measurements): Scored {
  const b = m.blindJumps
  if (b.lethal > 0) {
    return {
      score: 0,
      evidence: `${b.lethal} landing(s) off-screen at take-off over a pit or a lane hazard (hazards read at their spawn tiles; sprint and casual routes)`,
    }
  }
  if (b.blind > 0 || b.unseenFalls > 0) return { score: 3, evidence: `${b.blind} blind landing(s) over safe ground, ${b.unseenFalls} long fall(s) showing < 5 tiles below` }
  return { score: 5, evidence: 'no blind landing on the critical path; every long fall shows ≥ 5 tiles' }
}

function c5(m: Measurements): Scored {
  const forbidden = m.solver?.forbidden
  if (forbidden === undefined) return { score: 'n/r', evidence: 'no spec or solver not run — check F absent' }
  if (forbidden.length === 0) return { score: 'n/r', evidence: 'the spec lists no forbidden solution to search' }
  const failed = forbidden.filter((f) => f.status === 'fail')
  if (failed.length > 0) return { score: 0, evidence: `forbidden solution found: ${failed.map((f) => f.id).join(', ')}` }
  if (forbidden.some((f) => f.status === 'unverified')) return { score: 'n/r', evidence: 'solver inconclusive on a forbidden solution' }
  const listed = forbidden.filter((f) => f.expect === 'reachable')
  if (listed.length > 0) return { score: 3, evidence: `skips exist, each listed as intended: ${listed.map((f) => f.id).join(', ')}` }
  // The 5-anchor is a skip *search*; named forbidden routes are not one, so they cap at 3.
  return {
    score: 3,
    ceiling: 3,
    evidence: `every named forbidden solution blocked (${forbidden.map((f) => f.id).join(', ')}); capped at 3 — named routes, not an Echo skip search`,
  }
}

function c6(m: Measurements): Scored {
  const e = m.encounters
  if (e.lethalBeforeSafe > 0) return { score: 0, evidence: `${e.lethalBeforeSafe} mechanic(s) met lethally before safely (check L)` }
  if (e.unmodelled.length > 0) {
    return { score: 'n/r', evidence: `check L does not model ${e.unmodelled.join(', ')} — their first encounters are unchecked` }
  }
  return { score: 3, ceiling: 3, evidence: 'every modelled mechanic is met safely first (check L); capped at 3 — the 20/40/20/20 phase shares are not measured' }
}

function c7(m: Measurements): Scored {
  const h = m.hazards
  if (h.windupF < TELEGRAPH_MIN_F) return { score: 0, evidence: `telegraph ${h.windupF} f < ${TELEGRAPH_MIN_F} f` }
  // A pit/hazard label is not a replay frame showing the cause on screen, so the proxy supports the
  // 3-anchor at most; the operator's ±1 (or a per-death replay check) is what reaches 5.
  const base = 'proxy: the sim names every death\'s cause (pit or hazard, `SimState.lastDeath`) — not a replay frame showing it'
  if (h.unchecked.length > 0) return { score: 3, ceiling: 3, evidence: `${base}; ${h.unchecked.join(', ')} carry no 85–90 % hitbox check` }
  return {
    score: 3,
    ceiling: 3,
    evidence: `${base}; hazards ${h.present.join(', ') || 'none'} held to 85–90 % hitboxes by art.test; telegraph ${h.windupF} f; capped at 3 until death-site visibility is checked`,
  }
}

function c8(m: Measurements): Scored {
  if (!m.jitter.passes && m.jitter.perturbationReal) return { score: 0, evidence: 'a critical-path section fails under ±3 f jump jitter' }
  if (!m.jitter.perturbationReal || !m.safeSpots.applicable) return { score: 'n/r', evidence: 'jitter delays did not change the run, or the route never finished' }
  const s = m.safeSpots.longestSeconds
  if (s > SAFE_SPOT_MAX_S) return { score: 0, evidence: `no safe spot for ${s.toFixed(1)} s (> ${SAFE_SPOT_MAX_S})` }
  const pace = m.jitterPace ?? 'sprint'
  if (s > SAFE_SPOT_GOOD_S) return { score: 2, ceiling: 3, evidence: `jitter clean at a ${pace}; longest stretch without a safe spot ${s.toFixed(1)} s (between ${SAFE_SPOT_GOOD_S} and ${SAFE_SPOT_MAX_S})` }
  return { score: 3, ceiling: 3, evidence: `jitter clean at a ${pace}; safe spot every ≤ ${s.toFixed(1)} s; capped at 3 — no death heatmap yet` }
}

function c10(m: Measurements): Scored {
  if (m.fastFrames === undefined) return { score: 'n/r', evidence: 'no designed fast route (check J)' }
  // The time base is the designer run (guide § Prerequisites). The no-sprint autopilot is a bot, and a
  // bot-vs-bot margin reads a few percent on every level — a phantom defect the loop would chase.
  if (m.designerFrames === undefined) {
    return { score: 'n/r', evidence: `no designer run to time the fast route against (fast route ${m.fastFrames} f, casual ${m.casual.frames} f)` }
  }
  const base = m.designerFrames
  const gain = (base - m.fastFrames) / base
  const pct = `${(gain * 100).toFixed(0)} % faster (${m.fastFrames} f vs designer run ${base} f)`
  if (gain >= 0.4) return { score: 5, evidence: pct }
  if (gain >= 0.2) return { score: 3, evidence: pct }
  if (gain >= 0.15) return { score: 2, evidence: pct }
  if (gain >= 0.1) return { score: 1, evidence: pct }
  return { score: 0, evidence: pct }
}

function c11(m: Measurements): Scored {
  if (m.designerFrames === undefined) return { score: 'n/r', evidence: 'no designer run recorded — the autopilot\'s time describes the bot' }
  const s = m.designerFrames / FPS
  let score: Score = s < 45 || s > 150 ? 0 : s < 60 || s > 120 ? 3 : 5
  let evidence = `designer run ${s.toFixed(1)} s (an operator recording — a layout change needs a re-record, so the loop cannot raise this)`
  if (m.goldFrames !== undefined) {
    const want = m.designerFrames * 1.1
    const off = Math.abs(m.goldFrames - want) / want
    if (off > 0.02) {
      score = Math.max(0, score - 1) as Score
      evidence += `; gold ${m.goldFrames} f is not designer × 1.1 (${want.toFixed(0)} f ± 2 %) → −1`
    } else evidence += `; gold ${m.goldFrames} f = designer × 1.1`
  }
  return { score, evidence, ceiling: score }
}

function c13(m: Measurements): Scored {
  const i = m.ideas
  if (i === undefined) return { score: 'n/r', evidence: 'no authored segment table to read ideas from' }
  const read = `${i.distinct} distinct ideas, most-used ${i.maxUses}×, longest identical height-delta run ${i.longestRepeat}, ${i.earlyIdeas} early ideas`
  if (i.distinct <= 1) return { score: 0, evidence: read }
  if (i.distinct >= 4 && i.maxUses <= 2 && i.longestRepeat <= 2 && i.earlyIdeas >= 2) return { score: 5, evidence: read }
  return { score: 3, evidence: read }
}

function c14(m: Measurements): Scored {
  const p = m.powerUps
  const n = p.dead + p.marginal + p.earned
  if (n === 0) return { score: 'n/r', evidence: 'no power-up in the level' }
  const read = `${p.earned} earned, ${p.marginal} marginal, ${p.dead} dead, ${p.unreachable} unreachable (check O)`
  if (p.dead > 0 || p.unreachable > 0) return { score: 0, evidence: read }
  if (p.marginal > 0) return { score: 3, evidence: read }
  return { score: 5, evidence: read }
}

function human(score: Score | undefined, what: string): Scored {
  return score === undefined
    ? { score: 'n/r', evidence: `operator-only — ${what}; never carried across a geometry change` }
    : { score, evidence: `operator reading supplied (${what})` }
}

const RULES: Readonly<Record<number, (m: Measurements) => Scored>> = {
  1: c1,
  2: c2,
  3: c3,
  4: c4,
  5: c5,
  6: c6,
  7: c7,
  8: c8,
  9: (m) => human(m.human?.readability, 'blur-test readability'),
  10: c10,
  11: c11,
  12: (m) => human(m.human?.oneQuestion, 'idea and set piece after one play'),
  13: c13,
  14: c14,
}

export type GuideVerdict = 'ship' | 'no-ship' | 'unverified'
/** The headless loop's signal over the five agent gates. Never `ship`: gate 9 is the operator's. */
export type AgentVerdict = 'meets-bar' | 'below-bar' | 'unverified' | 'no-ship'

export interface Scorecard {
  readonly id: string
  readonly name: string
  readonly role: string
  readonly required: { readonly autopilot: boolean; readonly e2e: boolean }
  readonly criteria: readonly CriterionResult[]
  /** Σ weight of the scored criteria. */
  readonly ratedWeight: number
  /** `round(Σ(w·s/5) / Σw_rated × 100)`. */
  readonly total: number
  readonly guideVerdict: GuideVerdict
  readonly agentVerdict: AgentVerdict
  /**
   * The scored agent criterion with the largest `w × (ceiling − s)` — the loop's constraint. Null when
   * every agent criterion sits at its ceiling: what remains is toolkit or operator work, not a level edit.
   */
  readonly nextChange: { readonly id: number; readonly name: string; readonly loss: number } | null
}

/** The bar a level's total must reach to ship ([[Echo Sky Run - Improve a Level]] § Stop Condition). */
export const SHIP_BAR = 75

export function scoreLevel(m: Measurements): Scorecard {
  const criteria: CriterionResult[] = RUBRIC.map((c) => {
    const r = RULES[c.id](m)
    return { ...c, score: r.score, evidence: r.evidence, ceiling: r.ceiling ?? 5 }
  })
  const scored = criteria.filter((c): c is CriterionResult & { score: Score } => typeof c.score === 'number')
  const ratedWeight = scored.reduce((sum, c) => sum + c.weight, 0)
  const points = scored.reduce((sum, c) => sum + (c.weight * c.score) / 5, 0)
  const total = ratedWeight === 0 ? 0 : Math.round((points / ratedWeight) * 100)
  const autopilot = m.autopilot.won && m.autopilot.deaths === 0

  const gates = criteria.filter((c) => c.gate)
  const verdictOver = (set: readonly CriterionResult[]): 'zero' | 'nr' | 'ok' =>
    !autopilot || set.some((c) => c.score === 0) ? 'zero' : set.some((c) => c.score === 'n/r') ? 'nr' : 'ok'
  const guide = verdictOver(gates)
  const agent = verdictOver(gates.filter((c) => c.owner !== 'human'))
  // `ship` also needs required check N, which only a green `make test` attests.
  const guideVerdict: GuideVerdict = guide === 'zero' ? 'no-ship' : guide === 'nr' || m.e2e !== true ? 'unverified' : 'ship'
  const agentVerdict: AgentVerdict =
    agent === 'zero' ? 'no-ship' : agent === 'nr' ? 'unverified' : total >= SHIP_BAR ? 'meets-bar' : 'below-bar'

  const ranked = scored
    .filter((c) => c.owner !== 'human')
    .map((c) => ({ id: c.id, name: c.name, loss: c.weight * (Math.max(c.score, c.ceiling) - c.score) }))
    .filter((c) => c.loss > 0)
    .sort((a, b) => b.loss - a.loss || a.id - b.id)

  return {
    id: m.id,
    name: m.name,
    role: m.role,
    required: { autopilot, e2e: m.e2e === true },
    criteria,
    ratedWeight,
    total,
    guideVerdict,
    agentVerdict,
    nextChange: ranked[0] ?? null,
  }
}

/** The keep-or-revert decision for one loop turn ([[Echo Sky Run - Improve a Level]] § Verify). */
export interface LoopDecision {
  readonly keep: boolean
  readonly reasons: readonly string[]
}

/**
 * Keep the change only when the total did not drop, no gate that was above 0 fell to 0, and the targeted
 * criterion's score rose (or, with no target, the total rose). Anything else is a revert.
 */
export function decideTurn(before: Scorecard, after: Scorecard, target?: number): LoopDecision {
  const reasons: string[] = []
  let keep = true
  if (!after.required.autopilot) {
    keep = false
    reasons.push('required check A (autopilot clear) is red')
  }
  if (after.total < before.total) {
    keep = false
    reasons.push(`total dropped ${before.total} → ${after.total}`)
  }
  // A criterion that was scored and is now n/r leaves the denominator — that can raise the total while
  // hiding a regression, so it is a revert whatever else rose.
  for (const b of before.criteria) {
    const a = after.criteria.find((c) => c.id === b.id)
    if (a !== undefined && typeof b.score === 'number' && typeof a.score !== 'number') {
      keep = false
      reasons.push(`criterion ${b.id} (${b.name}) went from ${b.score} to ${a.score}`)
    }
  }
  for (const b of before.criteria.filter((c) => c.gate)) {
    const a = after.criteria.find((c) => c.id === b.id)
    if (a !== undefined && a.score === 0 && b.score !== 0) {
      keep = false
      reasons.push(`gate ${b.id} (${b.name}) fell to 0`)
    }
  }
  const scoreOf = (card: Scorecard, id: number): number => {
    const c = card.criteria.find((x) => x.id === id)
    return c === undefined || typeof c.score !== 'number' ? -1 : c.score
  }
  if (target !== undefined) {
    const was = scoreOf(before, target)
    const now = scoreOf(after, target)
    if (now <= was) {
      keep = false
      reasons.push(`targeted criterion ${target} did not rise (${was < 0 ? 'n/r' : was} → ${now < 0 ? 'n/r' : now})`)
    } else reasons.push(`targeted criterion ${target} rose ${was < 0 ? 'n/r' : was} → ${now}`)
  } else if (after.total <= before.total) {
    keep = false
    reasons.push(`total did not rise (${before.total} → ${after.total})`)
  }
  if (keep) reasons.push(`total ${before.total} → ${after.total}`)
  return { keep, reasons }
}

/** The scorecard in the guide's template shape. */
export function renderScorecard(card: Scorecard, sha: string, date: string): string {
  const out: string[] = []
  out.push(`Level: ${card.id} ${card.name} · role: ${card.role} · SHA: ${sha} · date: ${date} · viewport 960×540`)
  out.push(`Required: autopilot clear ${card.required.autopilot ? 'pass' : 'FAIL'} · browser e2e: ${card.required.e2e ? 'attested green (make test)' : 'not attested — run make test, then pass E2E=1'}`)
  out.push('')
  out.push('| # | Criterion (w) | Owner | Score | Ceiling | Evidence |')
  out.push('|---|---|---|---|---|---|')
  for (const c of card.criteria) {
    const ceiling = typeof c.score === 'number' ? String(c.ceiling) : '—'
    out.push(`| ${c.id} | ${c.name} (${c.weight})${c.gate ? ' — gate' : ''} | ${c.owner} | ${c.score} | ${ceiling} | ${c.evidence} |`)
  }
  out.push('')
  out.push(`Total (rescaled over ${card.ratedWeight} rated weight): ${card.total}`)
  out.push(`Guide verdict: ${card.guideVerdict} · agent verdict: ${card.agentVerdict} (bar ${SHIP_BAR}, agent gates 1 2 3 4 7)`)
  out.push(
    card.nextChange === null
      ? 'Next change: none — every scored agent criterion is at its ceiling; what remains is toolkit or operator work (see n/r rows and capped evidence)'
      : `Next change: criterion ${card.nextChange.id} ${card.nextChange.name} (w × (ceiling − score) = ${card.nextChange.loss})`,
  )
  return out.join('\n')
}
