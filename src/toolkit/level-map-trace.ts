// The trace the map's overlays are drawn from: where the sprint autopilot (or the level's own route) went, where it placed, used
// and lost its Echo, and where the fun rubric cut the level into sections.
//
// It replays the autopilot's own recorded input stream through the real `stepSim` — the same way
// `fun.ts` measures a level — so a drawn path is the path the toolkit proves clears the level, not a
// second, drifting run. Pure and DOM-free; the map's drawing half lives in `src/render/level-map.ts`.

import type { Echo } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { runAutopilot } from './autopilot.ts'
import { measureFun } from './fun.ts'
import { profileMap, type LevelToolkitProfile } from './level.ts'

/** A point in world pixels. `y` is the player's feet, so a path sits on the ground it was walked on. */
export interface MapPoint {
  readonly x: number
  readonly y: number
}

/** Where an Echo entered, was stood on, or left the world. */
export interface EchoMark extends MapPoint {
  readonly kind: 'place' | 'use' | 'expire'
}

/** One section, as the fun rubric cut it. */
export interface SectionMark {
  readonly index: number
  readonly fromCol: number
  readonly toCol: number
}

export interface MapTrace {
  readonly path: readonly MapPoint[]
  readonly echoes: readonly EchoMark[]
  readonly sections: readonly SectionMark[]
}

/** Two boxes overlap — the Echo-use test, the same one the collision code makes. */
function overlaps(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

/**
 * The sprint run's trace. `sprint: true` because the map shows where the level's own best route goes;
 * the casual run belongs to the fun rubric, not to the map. `route` is the input stream of a level the
 * autopilot cannot play (1-1 turns round); the trace is then drawn from it.
 */
export function sprintTrace(profile: LevelToolkitProfile, route?: readonly SimInput[]): MapTrace {
  let inputs = route
  if (inputs === undefined) {
    const record: SimInput[] = []
    runAutopilot(profile, { sprint: true, record })
    inputs = record
  }

  const map = profileMap(profile)
  const sim = createSim(map, undefined, profile.rules)
  const path: MapPoint[] = []
  const echoes: EchoMark[] = []
  const used = new Set<Echo>()
  let previous: readonly Echo[] = []

  for (const input of inputs) {
    stepSim(sim, input)
    const player = sim.player
    path.push({ x: Math.round(player.x), y: Math.round(player.y + player.h) })

    const live = sim.field.echoes
    if (live.length > previous.length) {
      const placed = live[live.length - 1]!
      echoes.push({ x: Math.round(placed.x), y: Math.round(placed.y), kind: 'place' })
    } else if (live.length < previous.length) {
      // The Echo that left the world keeps its last position, so the mark lands where it expired.
      for (const gone of previous) {
        if (!live.includes(gone)) echoes.push({ x: Math.round(gone.x), y: Math.round(gone.y), kind: 'expire' })
      }
    }
    for (const echo of live) {
      if (used.has(echo)) continue
      if (overlaps({ x: player.x, y: player.y, w: PLAYER_W, h: player.h }, echo)) {
        used.add(echo)
        echoes.push({ x: Math.round(echo.x), y: Math.round(echo.y), kind: 'use' })
      }
    }
    previous = [...live]
  }

  const fun = measureFun({ id: profile.id, profile, ...(route === undefined ? {} : { inputs: route }) })
  const edges = fun.edgesCols
  const sections: SectionMark[] = []
  for (let i = 0; i < edges.length - 1; i++) {
    sections.push({ index: i, fromCol: Math.round(edges[i]!), toCol: Math.round(edges[i + 1]!) })
  }

  return { path, echoes, sections }
}
