/**
 * The per-section fun rubric ([[Platformer Level Fun Rubric]]), as a pure module.
 *
 * One casual autopilot run — `sprint: false` — is replayed through the real `stepSim`, and five
 * engagement signals are read off it for the whole level and for every section: the longest
 * no-decision stretch, the time to the first meaningful choice, the new-element cadence, the
 * repeated-beat count and the trapped-entity count. A section FAIL fails the level, so a dead start
 * cannot average away.
 *
 * Nothing here is a per-level constant: every value comes from the level's own tile grid and the
 * run's own frames. The thresholds are the rubric's, and they live in `FUN_THRESHOLDS`.
 *
 * Pure and DOM-free, like the physics it measures. `measureFun` takes the run's inputs when the
 * caller already has them (a golden replay, or a pinned calibration fixture) and otherwise records
 * them from the autopilot.
 */

import type { Enemy } from '../game/enemies.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { claimedThisStep } from '../game/splits.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { isCheckpoint, tileAt } from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { runAutopilot } from './autopilot.ts'
import { findPits, profileMap, type LevelToolkitProfile, type Pit } from './level.ts'

const FPS = 60
/** One screen at the toolkit viewport — the unit the rubric measures travel in. */
export const SCREEN_PX = logicalViewWidth(960, 540)

const LOOKAHEAD = 4 * TILE
const BEHIND = 2 * TILE
const REACH_UP = 5 * TILE
const REACH_DOWN = 2 * TILE
const BEAT_CHAIN_F = 90
const MAX_SECTION_PX = 2 * SCREEN_PX

/** The rubric's constants. They are part of the rubric — change one only by changing the page. */
export const FUN_THRESHOLDS = {
  /** Signal 1: longest no-decision stretch, seconds. */
  noDecisionS: 5.0,
  /** Signal 2: time to the first meaningful choice, seconds, from spawn. */
  firstChoiceLevelS: 3.0,
  /** Signal 2 in a section: a section shorter than this needs no choice. */
  firstChoiceSectionS: 5.0,
  /** Signal 3: new-element cadence, screens. */
  cadenceScreens: 2.0,
  /** Signal 4: repeated beats. */
  repeats: 1,
  /** Signal 5: trapped entities. */
  trapped: 0,
} as const

const ENEMY_LABEL: Readonly<Record<string, string>> = {
  g: 'gear-goomba',
  t: 'steam-turtle',
  b: 'spike-beetle',
  w: 'gust-wing',
  r: 'chaser-bot',
  x: 'crate-crab',
  k: 'hook-gull',
  Y: 'hook-gull',
}
/** Tiles that count as live content for the route-fork rule. */
const LIVE_CONTENT = new Set(['?', 'g', 't', 'b', 'w', 'r', 'x', 'k', 'Y', 's', 'X', 'H', 'n'])
const OPTION_TILE_LABEL: Readonly<Record<string, string>> = {
  X: 'secret-switch',
  H: 'hint-stone',
  n: 'nimbus',
}

type ElementClass = 'threat' | 'gap' | 'option' | 'echo'
type Box = readonly [number, number, number, number]

interface Element {
  readonly id: string
  readonly label: string
  readonly cls: ElementClass
  /** The element's live box, or null when it is gone (a dead enemy). */
  readonly box: () => Box | null
  /** Pits are engaged on the horizontal window alone. */
  readonly anyHeight?: boolean
}

interface Engagement {
  readonly frame: number
  readonly x: number
  readonly label: string
  readonly cls: ElementClass
  readonly id: string
}

/** One signal's measured value, its threshold, and the margin (threshold − value). */
export interface FunSignal {
  readonly value: number
  readonly threshold: number
  readonly margin: number
}

/** Signal 2 also carries whether the scope offered no option at all, and which element answered it. */
export interface FunFirstChoiceSignal extends FunSignal {
  readonly none: boolean
  readonly what?: string
}

/** Signal 5 also carries the ids of the trapped entities it counted. */
export interface FunTrappedSignal extends FunSignal {
  readonly ids: readonly string[]
}

export interface FunSignals {
  readonly noDecision: FunSignal
  readonly firstChoice: FunFirstChoiceSignal
  readonly cadence: FunSignal
  readonly repeats: FunSignal
  readonly trapped: FunTrappedSignal
}

/** One scope — the whole level, or one section. */
export interface FunScope {
  readonly f0: number
  readonly f1: number
  readonly s: number
  readonly pass: boolean
  readonly beats: readonly string[]
  readonly sig: FunSignals
  /**
   * The frames `noDecision` is measured between: the scope's entry, every decision inside it, and its
   * exit. `noDecision` is the longest consecutive gap in this list, so a consumer that needs the
   * individual dead-time stretches (the per-build timeline) reads them here rather than re-deriving
   * them and drifting from the signal.
   */
  readonly decisionFrames: readonly number[]
}

/** The rubric's output, in the shape its Handoff section names. */
export interface FunResult {
  readonly id: string
  readonly verdict: 'PASS' | 'FAIL'
  readonly edgesCols: readonly number[]
  readonly level: FunScope
  readonly sections: readonly FunScope[]
  readonly trapped: readonly { readonly id: string; readonly col: number }[]
  readonly events: readonly string[]
}

/** What `measureFun` needs: a level, and optionally the run's inputs. */
export interface FunInput {
  readonly id: string
  readonly profile: LevelToolkitProfile
  /** The level's declared section bounds in px (`LEVEL_META.sectionBounds`), when it has them. */
  readonly declaredBounds?: readonly number[]
  /** The casual run's inputs. Omitted → the autopilot runs and records them. */
  readonly inputs?: readonly SimInput[]
}

/**
 * Section edges in px: `[0, …boundaries, width]`, with every span longer than two screens split
 * into equal parts cut on a tile. Declared bounds win; otherwise pits and checkpoints are used.
 */
export function sectionEdges(
  declared: readonly number[] | undefined,
  pits: readonly Pit[],
  checkpoints: readonly number[],
  widthPx: number,
): number[] {
  const raw =
    declared !== undefined && declared.length > 0
      ? [...declared]
      : [...pits.map((p) => p.firstCol * TILE), ...checkpoints.map((c) => c * TILE)]
  const kept = [...new Set(raw)]
    .sort((a, b) => a - b)
    .filter((x) => x >= 4 * TILE && x <= widthPx - 4 * TILE)
  const merged: number[] = []
  for (const x of kept) {
    if (merged.length === 0 || x - merged[merged.length - 1] >= 4 * TILE) merged.push(x)
  }
  const edges = [0, ...merged, widthPx]
  const out: number[] = [0]
  for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1]
    const z = edges[i]
    const n = Math.ceil((z - a) / MAX_SECTION_PX)
    for (let k = 1; k < n; k++) out.push(a + Math.round(((z - a) * k) / n / TILE) * TILE)
    out.push(z)
  }
  return out
}

interface EnemyTrack {
  readonly col: number
  readonly id: string
  minX: number
  maxX: number
  seen: boolean
}

interface Frame {
  readonly x: number
  readonly feet: number
}

interface Beat {
  readonly frame: number
  readonly x: number
  readonly sig: string
  readonly isNew: boolean
  readonly repeat: boolean
}

interface OpenBeat {
  readonly frame: number
  readonly x: number
  readonly labels: Set<string>
  lastFrame: number
}

function measure(input: FunInput): FunResult {
  const map = profileMap(input.profile)
  const widthPx = map.cols * TILE
  const inputs = input.inputs ?? casualRunInputs(input.profile)

  // The replay must run the SAME rules the run was recorded under. Without this the recorded inputs
  // are played against world 1's static Echo, the player falls at the first momentum gap, and every
  // number below is measured on a run that is not the one the rubric claims to have measured.
  const sim = createSim(map, undefined, input.profile.rules)
  const elements: Element[] = []
  for (const pit of findPits(map)) {
    elements.push({
      id: `pit@${pit.firstCol}`,
      label: 'pit',
      cls: 'gap',
      anyHeight: true,
      box: () => [pit.firstCol * TILE, 0, (pit.lastCol + 1) * TILE, map.rows * TILE],
    })
  }
  const trappedIds = new Set<string>()
  const enemies = new Map<Enemy, EnemyTrack>()
  for (const enemy of sim.enemies.enemies) {
    const col = Math.round(enemy.x / TILE)
    const row = Math.round(enemy.y / TILE)
    const track: EnemyTrack = { col, id: `${enemy.kind}@${col},${row}`, minX: enemy.x, maxX: enemy.x, seen: false }
    enemies.set(enemy, track)
    elements.push({
      id: track.id,
      label: enemy.kind,
      cls: 'threat',
      box: () => (enemy.dead ? null : [enemy.x, enemy.y, enemy.x + enemy.w, enemy.y + enemy.h]),
    })
  }
  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      const ch = tileAt(map, c, r)
      const box = (): Box => [c * TILE, r * TILE, (c + 1) * TILE, (r + 1) * TILE]
      if (ch === 'p') {
        elements.push({
          id: `piston@${c}`,
          label: 'piston',
          cls: 'threat',
          box: () => [c * TILE, 0, (c + 1) * TILE, (r + 1) * TILE],
        })
      } else if (ch === 'm') {
        elements.push({ id: `windmill@${c}`, label: 'windmill', cls: 'threat', box })
      } else if (ch === '?') {
        elements.push({ id: `question@${c},${r}`, label: 'question', cls: 'option', box })
      } else if (ch === 'X' || ch === 'H' || ch === 'n') {
        elements.push({ id: `${ch}@${c}`, label: OPTION_TILE_LABEL[ch], cls: 'option', box })
      } else if (ch === 's' || ch === 'D' || ch === 'd') {
        elements.push({ id: `${ch}@${c},${r}`, label: ch === 's' ? 'echo-switch' : 'door', cls: 'echo', box })
      }
    }
  }

  const frames: Frame[] = []
  const engagements: Engagement[] = []
  const engaged = new Set<string>()
  let previousEchoes = 0
  // A boundary listed in `sectionClaimBounds` starts its section at the flag's claim, not the first x
  // crossing: an at-height flag can be crossed earlier on a storey above (5-3's 3b left-chamber flag on
  // the roof). The claims are read from the same replay.
  const claimBounds = input.profile.sectionClaimBounds ?? []
  const claimFrames = new Map<number, number>()
  for (let f = 0; f < inputs.length; f++) {
    const checkpointBefore = sim.checkpoint
    const checkpointIndexBefore = sim.nextCheckpointIndex
    stepSim(sim, inputs[f])
    if (claimBounds.length > 0) {
      const claim = claimedThisStep({ checkpoint: checkpointBefore, nextCheckpointIndex: checkpointIndexBefore }, sim)
      if (claim !== undefined && claimBounds.includes(claim.x) && !claimFrames.has(claim.x)) claimFrames.set(claim.x, f)
    }
    const p = sim.player
    const lead = p.x + PLAYER_W
    const feet = p.y + p.h
    frames.push({ x: p.x, feet })
    for (const [enemy, track] of enemies) {
      if (!enemy.dead) {
        track.minX = Math.min(track.minX, enemy.x)
        track.maxX = Math.max(track.maxX, enemy.x)
      } else {
        track.maxX = track.minX + 999
      }
      if (Math.abs(enemy.x - p.x) < SCREEN_PX / 2) track.seen = true
    }
    if (sim.field.echoes.length > previousEchoes) {
      engagements.push({ frame: f, x: p.x, label: 'echo-placed', cls: 'echo', id: `echo#${f}` })
    }
    previousEchoes = sim.field.echoes.length
    for (const element of elements) {
      if (engaged.has(element.id)) continue
      const box = element.box()
      if (box === null) continue
      const [x0, y0, x1, y1] = box
      if (!(x0 <= lead + LOOKAHEAD && x1 >= p.x - BEHIND)) continue
      if (element.anyHeight !== true && !(y1 >= feet - REACH_UP && y0 <= feet + REACH_DOWN)) continue
      engaged.add(element.id)
      engagements.push({ frame: f, x: p.x, label: element.label, cls: element.cls, id: element.id })
    }
    if (sim.goalReached) break
  }
  const lastF = frames.length - 1

  // A trapped entity is an enemy that came within half a screen of Pip yet never moved a tile.
  const trapped: { id: string; col: number }[] = []
  for (const track of enemies.values()) {
    if (track.seen && track.maxX - track.minX < TILE) {
      trapped.push({ id: track.id, col: track.col })
      trappedIds.add(track.id)
    }
  }

  // Route forks: a one-way run holding live content, or at least half a screen long. Computed after
  // trapped is known, because a trapped enemy is not live content.
  for (let r = 0; r < map.rows; r++) {
    let c = 0
    while (c < map.cols) {
      if (tileAt(map, c, r) !== '=') {
        c++
        continue
      }
      const c0 = c
      while (c < map.cols && tileAt(map, c, r) === '=') c++
      const c1 = c - 1
      let live = false
      for (let cc = c0; cc <= c1 && !live; cc++) {
        for (let rr = Math.max(0, r - 4); rr < r; rr++) {
          const ch = tileAt(map, cc, rr)
          if (!LIVE_CONTENT.has(ch)) continue
          if (ENEMY_LABEL[ch] !== undefined && trappedIds.has(`${ENEMY_LABEL[ch]}@${cc},${rr}`)) continue
          live = true
          break
        }
      }
      if (!live && (c1 - c0 + 1) * TILE < SCREEN_PX / 2) continue
      for (let f = 0; f <= lastF; f++) {
        const { x, feet } = frames[f]
        if (
          c0 * TILE <= x + PLAYER_W + LOOKAHEAD &&
          (c1 + 1) * TILE >= x - BEHIND &&
          (r + 1) * TILE >= feet - REACH_UP &&
          r * TILE <= feet + REACH_DOWN
        ) {
          engagements.push({ frame: f, x, label: 'route', cls: 'option', id: `route@${c0}-${c1},${r}` })
          break
        }
      }
    }
  }

  const events = engagements.filter((e) => !trappedIds.has(e.id)).sort((a, b) => a.frame - b.frame)

  // Beats: engagements chained while they come within 90 frames of the previous one.
  const openBeats: OpenBeat[] = []
  for (const event of events) {
    const last = openBeats[openBeats.length - 1]
    if (last !== undefined && event.frame - last.lastFrame <= BEAT_CHAIN_F) {
      last.labels.add(event.label)
      last.lastFrame = event.frame
    } else {
      openBeats.push({ frame: event.frame, x: event.x, labels: new Set([event.label]), lastFrame: event.frame })
    }
  }
  const signature = (beat: OpenBeat): string => [...beat.labels].sort().join('+')
  const seenSignatures = new Set<string>()
  const beats: Beat[] = openBeats.map((beat, i) => {
    const sig = signature(beat)
    const isNew = !seenSignatures.has(sig)
    seenSignatures.add(sig)
    const repeat = i > 0 && sig === signature(openBeats[i - 1])
    return { frame: beat.frame, x: beat.x, sig, isNew, repeat }
  })

  const checkpoints: number[] = []
  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      if (isCheckpoint(tileAt(map, c, r))) checkpoints.push(c)
    }
  }
  const edges = sectionEdges(input.declaredBounds, findPits(map), checkpoints, widthPx)
  const entryFrame = (px: number): number => {
    if (px <= 0) return 0
    // A boundary that records on the flag's claim uses the claim frame (the same rule as the game's splits).
    const claimed = claimFrames.get(px)
    if (claimed !== undefined) return claimed
    // A crossing from the left, as the game's own splits count it: 1-2 starts right of its first two bounds.
    for (let f = 1; f <= lastF; f++) if (frames[f - 1].x < px && frames[f].x >= px) return f
    return lastF
  }

  // Staleness is travel since the last new beat; the level start counts as one.
  const newBeatX = [0, ...beats.filter((b) => b.isNew).map((b) => b.x), frames[lastF].x]
  const gaps: [number, number][] = []
  for (let i = 1; i < newBeatX.length; i++) gaps.push([newBeatX[i - 1], newBeatX[i]])

  const scope = (f0: number, f1: number, x0: number, x1: number, level: boolean): FunScope => {
    const inScope = events.filter((e) => e.frame >= f0 && e.frame < f1)
    const decisionFrames = [f0, ...inScope.map((e) => e.frame), f1]
    let longest = 0
    for (let i = 1; i < decisionFrames.length; i++) {
      const span = decisionFrames[i] - decisionFrames[i - 1]
      if (span > longest) longest = span
    }
    const choice = inScope.find((e) => e.cls === 'option')
    const firstChoiceS = choice === undefined ? null : (choice.frame - f0) / FPS
    const firstChoiceValue = firstChoiceS ?? (f1 - f0) / FPS
    // The section's staleness is the peak reached inside it: just before a new beat in it, or at
    // its exit.
    const xEnd = Math.min(x1, frames[lastF].x)
    let cadencePx = 0
    for (const [a, b] of gaps) {
      if (b <= x0 || a >= xEnd) continue
      cadencePx = Math.max(cadencePx, Math.min(b, xEnd) - a)
    }
    const cadence = cadencePx / SCREEN_PX
    const scopeBeats = beats.filter((b) => b.frame >= f0 && b.frame < f1)
    let repeats: number
    if (level) {
      let run = 0
      let best = 0
      for (const beat of beats) {
        run = beat.repeat ? run + 1 : 0
        best = Math.max(best, run)
      }
      repeats = best
    } else {
      repeats = scopeBeats.filter((b) => b.repeat).length
    }
    const scopeTrapped = trapped.filter((t) => level || (t.col * TILE >= x0 && t.col * TILE < x1))
    const firstChoiceThreshold = level ? FUN_THRESHOLDS.firstChoiceLevelS : FUN_THRESHOLDS.firstChoiceSectionS
    const noDecisionS = longest / FPS
    const sig: FunSignals = {
      noDecision: {
        value: noDecisionS,
        threshold: FUN_THRESHOLDS.noDecisionS,
        margin: FUN_THRESHOLDS.noDecisionS - noDecisionS,
      },
      firstChoice: {
        value: firstChoiceValue,
        none: firstChoiceS === null,
        threshold: firstChoiceThreshold,
        margin: firstChoiceThreshold - firstChoiceValue,
        ...(choice === undefined ? {} : { what: choice.id }),
      },
      cadence: {
        value: cadence,
        threshold: FUN_THRESHOLDS.cadenceScreens,
        margin: FUN_THRESHOLDS.cadenceScreens - cadence,
      },
      repeats: {
        value: repeats,
        threshold: FUN_THRESHOLDS.repeats,
        margin: FUN_THRESHOLDS.repeats - repeats,
      },
      trapped: {
        value: scopeTrapped.length,
        threshold: FUN_THRESHOLDS.trapped,
        margin: FUN_THRESHOLDS.trapped - scopeTrapped.length,
        ids: scopeTrapped.map((t) => t.id),
      },
    }
    const pass =
      sig.noDecision.margin >= 0 &&
      sig.firstChoice.margin >= 0 &&
      sig.cadence.margin >= 0 &&
      sig.repeats.margin >= 0 &&
      sig.trapped.margin >= 0
    const result = {
      f0,
      f1,
      s: (f1 - f0) / FPS,
      pass,
      beats: scopeBeats.map((b) => b.sig + (b.repeat ? '(rep)' : '') + (b.isNew ? '*' : '')),
      sig,
      decisionFrames: [...decisionFrames],
    }
    // decisionFrames is internal to the artifact step; keep it OFF the emitted
    // Handoff shape so Object.keys(scope) equals the rubric's Scope fields verbatim.
    Object.defineProperty(result, 'decisionFrames', { enumerable: false })
    return result
  }

  const sections: FunScope[] = []
  for (let i = 0; i + 1 < edges.length; i++) {
    const x0 = edges[i]
    const x1 = edges[i + 1]
    const f0 = entryFrame(x0)
    const f1 = i + 2 < edges.length ? entryFrame(x1) : lastF + 1
    sections.push(scope(f0, f1, x0, x1, false))
  }
  const level = scope(0, lastF + 1, 0, widthPx, true)
  const verdict: 'PASS' | 'FAIL' = level.pass && sections.every((s) => s.pass) ? 'PASS' : 'FAIL'

  return {
    id: input.id,
    verdict,
    edgesCols: edges.map((e) => e / TILE),
    level,
    sections,
    trapped,
    events: events.map((e) => `${(e.frame / FPS).toFixed(2)}s c${(e.x / TILE).toFixed(1)} ${e.cls}:${e.id}`),
  }
}

/**
 * The casual run's input stream — the one run the rubric is measured on. Exported so the per-build
 * artifact step replays exactly this run in the browser instead of recording a second one: two runs
 * would drift, and the strip's frames would no longer be the frames `noDecision` was measured on.
 */
export function casualRunInputs(profile: LevelToolkitProfile): readonly SimInput[] {
  const recorded: SimInput[] = []
  runAutopilot(profile, { sprint: false, record: recorded })
  return recorded
}

/** Measures one level against the fun rubric. */
export function measureFun(input: FunInput): FunResult {
  return measure(input)
}

/** Measures several levels, in order. */
export function measureFunTable(inputs: readonly FunInput[]): FunResult[] {
  return inputs.map(measure)
}

/** A FAIL is named by its scope, signal, value and margin — the first failing section is the flag. */
export function funFailures(result: FunResult): string[] {
  const out: string[] = []
  const scopes: readonly (readonly [string, FunScope])[] = [
    ['level', result.level],
    ...result.sections.map((s, i) => [`S${i}`, s] as const),
  ]
  for (const [name, scope] of scopes) {
    for (const [signal, value] of Object.entries(scope.sig)) {
      if (value.margin < 0) out.push(`${name} ${signal} ${value.value.toFixed(2)} (margin ${value.margin.toFixed(2)})`)
    }
  }
  return out
}

/** The first failing section in level order, or null. */
export function flaggedSection(result: FunResult): number | null {
  const index = result.sections.findIndex((s) => !s.pass)
  return index === -1 ? null : index
}
