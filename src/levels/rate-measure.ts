/**
 * The measuring half of the level rater: drive the deterministic simulation and the level toolkit's
 * checks for one level, and return plain numbers for `scoreLevel` (`src/toolkit/rate.ts`).
 *
 * Deterministic: every probe goes through `stepSim` with fixed inputs or seeded randomness, so the same
 * tiles give the same measurements on every run.
 */

import { WINDUP_F } from '../game/enemies.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import {
  CHASER_BOT,
  GEAR_GOOMBA,
  GUST_WING,
  parseLevel,
  PISTON,
  SPIKE_BEETLE,
  STEAM_TURTLE,
  tileAt,
  type TileMap,
} from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { runAutopilot, TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport, respawnCols } from '../toolkit/checkpoints.ts'
import { encounterList, firstLethalBeforeSafe } from '../toolkit/encounters.ts'
import { FUZZ_RUNS, fuzzLevel } from '../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { levelCheck } from '../toolkit/level-check.ts'
import { findPits } from '../toolkit/level.ts'
import { hazardColumns, powerUpReport } from '../toolkit/powerup.ts'
import type { CheckStatus, Measurements, Score } from '../toolkit/rate.ts'
import { heightDeltas, ideaReport, longestRepeat } from '../toolkit/variety.ts'
import type { RatingInputs } from './rating-inputs.ts'

/** Tiles of clear run-up a respawn point needs before the next hazard or pit *(rater choice)*. */
export const RESPAWN_RUN_UP_TILES = 3

/** The hazard kinds `src/render/art/art.test.ts` holds to an 85–90 % hitbox. */
const HITBOX_CHECKED: ReadonlyMap<string, string> = new Map([
  [GEAR_GOOMBA, 'gear-goomba'],
  [STEAM_TURTLE, 'steam-turtle'],
  [SPIKE_BEETLE, 'spike-beetle'],
  [GUST_WING, 'gust-wing'],
  [CHASER_BOT, 'chaser-bot'],
  [PISTON, 'piston'],
])

/** Lethal-capable mechanics check L (`encounters.ts`) does not model — their first meeting is unchecked. */
const UNMODELLED_BY_L: ReadonlyMap<string, string> = new Map([
  [SPIKE_BEETLE, 'spike-beetle'],
  [GUST_WING, 'gust-wing'],
  [CHASER_BOT, 'chaser-bot'],
  [PISTON, 'piston'],
])

function tileKinds(map: TileMap): Set<string> {
  const kinds = new Set<string>()
  for (let row = 0; row < map.rows; row++) for (let col = 0; col < map.cols; col++) kinds.add(tileAt(map, col, row))
  return kinds
}

function pitColumns(map: TileMap): Set<number> {
  const cols = new Set<number>()
  for (const pit of findPits(map)) for (let c = pit.firstCol; c <= pit.lastCol; c++) cols.add(c)
  return cols
}

export interface MeasureOptions {
  /** Run the reachability solver (≈ 20 s per level). Default true: gate 1 and criterion 5 read it. */
  readonly solver?: boolean
  readonly human?: { readonly readability?: Score; readonly oneQuestion?: Score }
}

export function measureLevel(inputs: RatingInputs, options: MeasureOptions = {}): Measurements {
  const { profile } = inputs
  const map = parseLevel(profile.rows)
  const kinds = tileKinds(map)
  const pits = pitColumns(map)

  const autopilot = runAutopilot(profile)
  const casual = runAutopilot(profile, { sprint: false })

  // Check E — a blind landing is lethal when a pit lies between take-off and landing.
  const viewW = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
  const blind = blindJumps(autopilot.takeoffs, viewW)
  const lethal = blind.filter((b) => {
    const from = Math.floor(Math.min(b.takeoffX, b.landingX) / TILE)
    const to = Math.floor(Math.max(b.takeoffX, b.landingX) / TILE)
    for (let c = from; c <= to; c++) if (pits.has(c)) return true
    return false
  })
  const unseen = unseenFalls(autopilot.takeoffs, 224, map.rows * TILE)

  // Check D, plus the run-up half of the 5-anchor: spawn and checkpoint (not the goal) need clear tiles.
  const cp = checkpointReport(profile)
  const hazards = new Set(hazardColumns(map))
  const respawns = respawnCols(map).slice(0, -1)
  const unsafe = respawns.filter((col) => {
    for (let c = col; c <= col + RESPAWN_RUN_UP_TILES; c++) if (pits.has(c) || hazards.has(c)) return true
    return false
  })

  const jitter = jitterClear(profile)
  const spots = safeSpotReport(profile)
  const fuzz = fuzzLevel(profile.rows)

  const encounters = encounterList(map)
  const echo = encounters.filter((e) => e.mechanic === 'echo').sort((a, b) => a.x - b.x)

  const power = powerUpReport(map)

  let replay: Measurements['replay']
  if (inputs.replay !== undefined) {
    const sim = createSim(parseLevel(inputs.replay.rows))
    for (const input of inputs.replay.inputs) stepSim(sim, input)
    const r = inputs.replay
    const matches = sim.goalReached && sim.frames === r.frames && sim.player.x === r.finishX && sim.player.y === r.finishY
    replay = {
      matches,
      detail: `finish frame ${sim.frames} vs ${r.frames}, x ${sim.player.x} vs ${r.finishX}, goal ${sim.goalReached}`,
    }
  }

  let ideas: Measurements['ideas']
  if (inputs.ideas !== undefined) {
    const report = ideaReport(inputs.ideas.segments, inputs.ideas.firstThirdEndCol, inputs.ideas.openerLabel)
    ideas = {
      distinct: report.distinct.length,
      maxUses: Math.max(...Object.values(report.counts)),
      longestRepeat: longestRepeat(heightDeltas(inputs.ideas.ground)),
      earlyIdeas: report.earlyLabels.length,
    }
  }

  let solver: Measurements['solver']
  if ((options.solver ?? true) && inputs.spec !== undefined) {
    const report = levelCheck(inputs.spec)
    const beatsWithoutEcho: { id: string; status: CheckStatus }[] = []
    const forbidden: { id: string; expect: 'blocked' | 'reachable'; status: CheckStatus }[] = []
    for (const line of report.lines) {
      const beat = /^beat "(.+)" without Echo$/.exec(line.check)
      if (beat !== null) beatsWithoutEcho.push({ id: beat[1], status: line.status })
      const forb = /^forbidden "(.+)" \(expect (blocked|reachable)\)$/.exec(line.check)
      if (forb !== null) forbidden.push({ id: forb[1], expect: forb[2] as 'blocked' | 'reachable', status: line.status })
    }
    solver = { beatsWithoutEcho, forbidden }
  }

  const fast = inputs.fastRoute?.()

  return {
    id: inputs.id,
    name: inputs.name,
    role: inputs.role,
    autopilot: { won: autopilot.won, deaths: autopilot.deaths, frames: autopilot.frames },
    casual: { won: casual.won, frames: casual.frames },
    replay,
    fuzz: {
      runs: FUZZ_RUNS,
      findings: fuzz.length,
      detail: fuzz.slice(0, 3).map((f) => `seed ${f.seed} frame ${f.frame} ${f.kind}`).join('; '),
    },
    checkpoints: {
      applicable: cp.applicable,
      gapSeconds: cp.gaps.map((g) => g.seconds),
      respawnFrames: cp.respawnToControlFrames,
      respawnsSafe: unsafe.length === 0,
      unsafeDetail: `respawn col ${unsafe.join(', ')} has a hazard or pit within ${RESPAWN_RUN_UP_TILES} tiles`,
    },
    blindJumps: { blind: blind.length, lethal: lethal.length, unseenFalls: unseen.length },
    jitter: { passes: jitter.passes, perturbationReal: jitter.perturbationReal },
    safeSpots: { applicable: spots.applicable, longestSeconds: spots.longestSeconds },
    encounters: {
      lethalBeforeSafe: firstLethalBeforeSafe(encounters).length,
      unmodelled: [...UNMODELLED_BY_L].filter(([tile]) => kinds.has(tile)).map(([, name]) => name),
      echo: echo.map((e) => e.safe),
    },
    hazards: {
      present: [...HITBOX_CHECKED].filter(([tile]) => kinds.has(tile)).map(([, name]) => name),
      unchecked: [],
      windupF: WINDUP_F,
    },
    powerUps: { dead: power.dead.length, marginal: power.marginal.length, earned: power.earned.length },
    ideas,
    solver,
    probes: inputs.echoProbes?.map((p) => ({ source: p.source, ...p.run() })),
    fastFrames: fast?.won ? fast.frames : undefined,
    designerFrames: inputs.designerFrames,
    goldFrames: inputs.goldFrames,
    human: options.human,
  }
}
