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
  CRATE_CRAB,
  DREAM_EATER,
  findCheckpoints,
  findTile,
  GEAR_GOOMBA,
  GUST_WING,
  HOOK_GULL,
  HOOK_GULL_ON_NET,
  isSolid,
  ONEWAY,
  parseLevel,
  QUESTION,
  PISTON,
  ROYAL_BEETLE,
  ROYAL_CHASER,
  SPAWN,
  SPIKE_BEETLE,
  STEAM_TURTLE,
  tileAt,
  type TileMap,
} from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { runAutopilot, TOOLKIT_VIEWPORT, type Takeoff } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { encounterList, firstLethalBeforeSafe } from '../toolkit/encounters.ts'
import { FUZZ_RUNS, fuzzLevel } from '../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { levelCheck } from '../toolkit/level-check.ts'
import { findPits } from '../toolkit/level.ts'
import { powerUpReport } from '../toolkit/powerup.ts'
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
  [CRATE_CRAB, 'crate-crab'],
  [HOOK_GULL, 'hook-gull'],
  [HOOK_GULL_ON_NET, 'hook-gull'],
  [PISTON, 'piston'],
  [ROYAL_BEETLE, 'royal-beetle'],
  [ROYAL_CHASER, 'royal-chaser'],
])

/** Lethal-capable tiles whose hitbox the art test does not hold to 85–90 %: counted as hazards, listed as unchecked. */
const UNCHECKED_HAZARDS: ReadonlyMap<string, string> = new Map([[DREAM_EATER, 'dream-eater']])

/** Lethal-capable mechanics check L (`encounters.ts`) does not model — their first meeting is unchecked. */
const UNMODELLED_BY_L: ReadonlyMap<string, string> = new Map([
  [SPIKE_BEETLE, 'spike-beetle'],
  [GUST_WING, 'gust-wing'],
  [CHASER_BOT, 'chaser-bot'],
  [CRATE_CRAB, 'crate-crab'],
  [HOOK_GULL, 'hook-gull'],
  [HOOK_GULL_ON_NET, 'hook-gull'],
  [PISTON, 'piston'],
  [ROYAL_BEETLE, 'royal-beetle'],
  [ROYAL_CHASER, 'royal-chaser'],
])

function tileKinds(map: TileMap): Set<string> {
  const kinds = new Set<string>()
  for (let row = 0; row < map.rows; row++) for (let col = 0; col < map.cols; col++) kinds.add(tileAt(map, col, row))
  return kinds
}

/** The names a map's tiles stand for, each once: a gull has a tile of its own in front of a net. */
function namesOn(names: ReadonlyMap<string, string>, kinds: ReadonlySet<string>): string[] {
  return [...new Set([...names].filter(([tile]) => kinds.has(tile)).map(([, name]) => name))]
}

function pitColumns(map: TileMap): Set<number> {
  const cols = new Set<number>()
  for (const pit of findPits(map)) for (let c = pit.firstCol; c <= pit.lastCol; c++) cols.add(c)
  return cols
}

/** Rows a `?` block may sit above standable floor and still be bumped from below — a jump peaks ~4.2 tiles. */
const BUMP_REACH_ROWS = 4

/**
 * `?` blocks no player can bump: the cell under the block is not open, or no standable floor lies within
 * a jump below it. A block like that grants nothing wherever it sits, so it must never read as earned.
 */
export function unreachablePowerUps(map: TileMap): number {
  let count = 0
  for (let col = 0; col < map.cols; col++) {
    for (let row = 0; row < map.rows; row++) {
      if (tileAt(map, col, row) !== QUESTION) continue
      let reachable = false
      for (let r = row + 1; r < map.rows; r++) {
        const ch = tileAt(map, col, r)
        if (isSolid(ch) || ch === ONEWAY || ch === QUESTION) {
          // Floor at row r: the player stands in row r − 1, which must be below the block and close enough.
          reachable = r - 1 > row && r - 1 - row <= BUMP_REACH_ROWS
          break
        }
      }
      if (!reachable) count += 1
    }
  }
  return count
}

export interface MeasureOptions {
  /** The caller attests `make test` (unit + browser e2e) is green at this SHA. */
  readonly e2e?: boolean
  /** Run the reachability solver (≈ 20 s per level). Default true: gate 1 and criterion 5 read it. */
  readonly solver?: boolean
  readonly human?: { readonly readability?: Score; readonly oneQuestion?: Score }
}

export function measureLevel(inputs: RatingInputs, options: MeasureOptions = {}): Measurements {
  const { profile } = inputs
  const map = parseLevel(profile.rows)
  const kinds = tileKinds(map)
  const pits = pitColumns(map)

  const { route } = inputs
  const autopilot = route === undefined ? runAutopilot(profile) : route.run()
  // The casual route is the level's own walking-pace plan when it declares one; otherwise the
  // no-sprint clear. A level whose no-sprint run dies declares the plan that survives: reading a dead
  // run's frames as its casual pace would be a measurement of nothing. A level's own route never sprints, so it is its casual clear too.
  const casual =
    inputs.casualRoute !== undefined
      ? inputs.casualRoute()
      : route === undefined
        ? runAutopilot(profile, { sprint: false })
        : autopilot
  const fast = inputs.fastRoute?.()

  // Check E on both routes (the sprint clear and the casual clear) — a blind landing is lethal
  // when a pit or a hazard lies under its arc, between take-off and landing.
  // Hazards are located by cell, not column: a walker on a catwalk or a bot caged on a shelf above the
  // lane is not under a jump on the floor, and must not read as one.
  const hazardCells: { col: number; row: number }[] = []
  const hazardTiles = new Set([...HITBOX_CHECKED.keys(), ...UNCHECKED_HAZARDS.keys()])
  for (let col = 0; col < map.cols; col++) {
    for (let row = 0; row < map.rows; row++) if (hazardTiles.has(tileAt(map, col, row))) hazardCells.push({ col, row })
  }
  /** A pit or a hazard in columns [c0, c1] at or below `topRow` — on the lane, not overhead. */
  const dangerIn = (c0: number, c1: number, topRow: number): boolean => {
    for (let c = c0; c <= c1; c++) if (pits.has(c)) return true
    return hazardCells.some((h) => h.col >= c0 && h.col <= c1 && h.row >= topRow)
  }
  const viewW = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
  // A scripted route that doubles as the casual clear is not counted twice.
  const takeoffs: Takeoff[] = [...autopilot.takeoffs, ...(casual === autopilot ? [] : casual.takeoffs)]
  const blind = blindJumps(takeoffs, viewW)
  const lethal = blind.filter((b) => {
    const takeoff = takeoffs.find((t) => t.frame === b.frame && t.x === b.takeoffX)
    const laneTop = takeoff === undefined ? 0 : Math.floor(Math.min(takeoff.y, takeoff.landingY ?? takeoff.y) / TILE) - 1
    const from = Math.floor(Math.min(b.takeoffX, b.landingX) / TILE)
    const to = Math.floor(Math.max(b.takeoffX, b.landingX) / TILE)
    return dangerIn(from, to, laneTop)
  })
  const unseen = unseenFalls(takeoffs, 224, map.rows * TILE)

  // Check D, plus the run-up half of the 5-anchor: spawn and every checkpoint (not the goal) need
  // clear tiles.
  const cp = checkpointReport(profile, route?.driver)
  // Respawn points (spawn and every checkpoint, not the goal) with the row the player stands in.
  const respawns = [findTile(map, SPAWN), ...findCheckpoints(map)]
    .filter((cell): cell is { x: number; y: number } => cell !== null)
    .map((cell) => ({ col: Math.floor(cell.x / TILE), row: Math.floor(cell.y / TILE) }))
  /** Danger beside the standing cell, on the lane: a hazard no more than two rows above the feet row. */
  const near = (r: { col: number; row: number }, from: number, to: number): boolean => {
    for (let c = r.col + from; c <= r.col + to; c++) if (pits.has(c)) return true
    return hazardCells.some((h) => h.col >= r.col + from && h.col <= r.col + to && h.row >= r.row - 2 && h.row <= r.row + 1)
  }
  const unsafe = respawns.filter((r) => near(r, 0, RESPAWN_RUN_UP_TILES)).map((r) => r.col)
  const danger = respawns.filter((r) => near(r, -1, 1)).map((r) => r.col)

  const jitterSprint = route?.sprint ?? true
  const jitter = jitterClear(profile, route?.driver, jitterSprint)
  const jitterPace: 'sprint' | 'walk' = jitterSprint === false ? 'walk' : jitterSprint === true ? 'sprint' : jitter.sprinted ? 'sprint' : 'walk'
  const spots = safeSpotReport(profile, route?.driver, jitterSprint)
  const fuzz = fuzzLevel(profile.rows, { rulesFor: () => profile.rules })

  const encounters = encounterList(map)
  const echo = encounters.filter((e) => e.mechanic === 'echo').sort((a, b) => a.x - b.x)

  const power = powerUpReport(map, profile.rules)

  let replay: Measurements['replay']
  if (inputs.replay !== undefined) {
    const sim = createSim(parseLevel(inputs.replay.rows), undefined, inputs.profile.rules)
    for (const input of inputs.replay.inputs) stepSim(sim, input)
    const r = inputs.replay
    const p = sim.player
    // The score and death tally are compared too: a replay that clears on the same frame but collects
    // or dies differently is not the recorded run, and reading only the finish state would miss it.
    const matches =
      sim.goalReached &&
      inputs.replay.inputs.length === r.frames &&
      sim.frames === r.frames &&
      p.x === r.finishX &&
      p.y === r.finishY &&
      p.vx === r.finishVx &&
      p.vy === r.finishVy &&
      sim.score === r.score &&
      sim.deaths === r.deaths
    replay = {
      matches,
      detail: `finish frame ${sim.frames} vs ${r.frames}, x ${p.x} vs ${r.finishX}, y ${p.y} vs ${r.finishY}, v (${p.vx}, ${p.vy}) vs (${r.finishVx}, ${r.finishVy}), score ${sim.score} vs ${r.score}, deaths ${sim.deaths} vs ${r.deaths}, goal ${sim.goalReached}`,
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
      const forb = /^forbidden "(.+)" \(expect (blocked|found)\)$/.exec(line.check)
      if (forb !== null) forbidden.push({ id: forb[1], expect: forb[2] === 'found' ? 'reachable' : 'blocked', status: line.status })
    }
    solver = { beatsWithoutEcho, forbidden }
  }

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
      unsafeDetail:
        danger.length > 0
          ? `respawn col ${danger.join(', ')} stands on or beside a hazard or pit`
          : `respawn col ${unsafe.join(', ')} has a hazard, a pit or a wall within ${RESPAWN_RUN_UP_TILES} tiles`,
      respawnIntoDanger: danger.length > 0,
    },
    blindJumps: { blind: blind.length, lethal: lethal.length, unseenFalls: unseen.length },
    jitter: { passes: jitter.passes, perturbationReal: jitter.perturbationReal },
    jitterPace,
    safeSpots: { applicable: spots.applicable, longestSeconds: spots.longestSeconds },
    encounters: {
      lethalBeforeSafe: firstLethalBeforeSafe(encounters).length,
      unmodelled: namesOn(UNMODELLED_BY_L, kinds),
      echo: echo.map((e) => e.safe),
    },
    hazards: {
      present: namesOn(HITBOX_CHECKED, kinds),
      unchecked: namesOn(UNCHECKED_HAZARDS, kinds),
      windupF: WINDUP_F,
    },
    powerUps: {
      dead: power.dead.length,
      marginal: power.marginal.length,
      earned: power.earned.length,
      unreachable: unreachablePowerUps(map),
    },
    ideas,
    solver,
    probes: inputs.echoProbes?.map((p) => ({ source: p.source, ...p.run() })),
    fastFrames: fast?.won ? fast.frames : undefined,
    echoNecessityNote: inputs.echoNecessityNote,
    designerFrames: inputs.designerFrames,
    goldFrames: inputs.goldFrames,
    human: options.human,
    e2e: options.e2e === true,
  }
}
