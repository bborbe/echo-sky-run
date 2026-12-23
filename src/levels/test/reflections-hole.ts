// How high Pip gets in step 5's open shaft while his ghost lies on the plate: every state he can reach from the
// chamber's floor and from the ghost, on the game's own player step, one frame at a time, with a full meter (so every
// jump is the high one). If he does not get up on the gate's floor here, a ghost on the plate cannot take the slime's
// place: the only other way to the gate is `footBound`'s. With the ghost in the shaft he gets up well enough, but
// then nothing is on the plate. The slime is in its cell in the rock, where he cannot bounce off it.
//
// States are told apart by position and speed in fractions of a pixel (`fine` cells to the pixel). That is a search
// to its end, but not a proof to the last digit.
import { ECHO_H, ECHO_W } from '../../echo/echo.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { createPlayer, stepPlayer, type PlayerState } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { LEVEL_ROWS, REFLECTIONS as C } from './test-reflections.level.ts'

export interface HoleQuery {
  readonly height: number
  /** The ghost's top and its right edge, in px. */
  readonly top: number
  readonly right: number
  /** Cells to the pixel that tell two positions apart. */
  readonly fine: number
}

export interface HoleResult {
  /** The highest his feet get in the shaft, as a y in px. */
  readonly highest: number
  readonly states: number
}

interface State {
  readonly p: PlayerState
  readonly held: boolean
}

export function highestInHole(query: HoleQuery): HoleResult {
  const map = parseLevel(LEVEL_ROWS)
  const h = query.height
  const ghost = { x: query.right - ECHO_W, y: query.top, w: ECHO_W, h: ECHO_H }
  const floorY = C.floor5 * TILE
  const shaftX = C.shaftFirst5 * TILE
  const goal = C.gateFloor5 * TILE

  let front: State[] = []
  const start = (x: number, feet: number, vx: number, onPlatform: boolean): void => {
    front.push({ p: Object.assign(createPlayer(x, feet - h, h), { vx, meter: 112, grounded: true, onPlatform, coyote: 6 }), held: false })
  }
  for (let x = ghost.x - 40; x <= (C.shaftLast5 + 1) * TILE - PLAYER_W; x += 4) for (const vx of [-3, 0, 3]) start(x, floorY, vx, false)
  // The chamber's roof leaves a Super Pip no room on a high one.
  if (query.top - h >= (C.floor5 - 3) * TILE) {
    for (let x = ghost.x - PLAYER_W + 0.5; x < query.right; x += 1) for (const vx of [0, 1.5, 3]) start(x, query.top, vx, true)
  }

  const seen = new Set<string>()
  let highest = Number.POSITIVE_INFINITY
  while (front.length > 0) {
    const next: State[] = []
    for (const s of front) {
      for (const dir of [1, 0, -1]) {
        for (const jump of [true, false]) {
          const p = { ...s.p }
          stepPlayer(p, { left: dir < 0, right: dir > 0, jump, jumpPressed: jump && !s.held, sprint: true }, map, [ghost], undefined, [])
          const feet = p.y + h
          if (p.x < ghost.x - 60) continue
          if (p.x > shaftX - 4 && feet < highest) highest = feet
          if (highest <= goal) return { highest, states: seen.size }
          const key = `${Math.round(p.x * query.fine)},${Math.round(feet * query.fine)},${Math.round(p.vx * 2 * query.fine)},${Math.round(p.vy * 2 * query.fine)},${p.coyote},${p.jumpBuffer},${+p.grounded}${+jump}`
          if (seen.has(key)) continue
          seen.add(key)
          next.push({ p, held: jump })
        }
      }
    }
    front = next
  }
  return { highest, states: seen.size }
}
