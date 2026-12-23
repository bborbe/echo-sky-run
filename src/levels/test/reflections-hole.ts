// How high Pip gets in the hole over step 5's chamber while his ghost lies on the plate: every state he can reach
// from the chamber's floor and from the ghost, on the game's own player and enemy steps, one frame at a time, with
// a full meter (so every jump is the high one) and the slime at home to bounce off. If he cannot get over the rim
// here, a ghost on the plate cannot take the slime's place: the only other way to the gate is `footBound`'s.
//
// States are told apart by position and speed in fractions of a pixel (`fine` cells to the pixel). That is a search
// to its end, but not a proof to the last digit.
import { createEnemy, createEnemyField, stepEnemies, STOMP_BOUNCE } from '../../game/enemies.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { createPlayer, stepPlayer, type PlayerState } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { ECHO_H, ECHO_W } from '../../echo/echo.ts'
import { LEVEL_ROWS, REFLECTIONS as C } from './test-reflections.level.ts'

export interface HoleQuery {
  readonly height: number
  /** The ghost's top and its right edge, in px. */
  readonly top: number
  readonly right: number
  /** Cells to the pixel that tell two positions apart. */
  readonly fine: number
  /** Other rows than the room's, for the controls. */
  readonly rows?: readonly string[]
}

export interface HoleResult {
  /** The highest his feet get in the hole, as a y in px. */
  readonly highest: number
  readonly states: number
  /** Contacts that would have cost him a hit: those ways end there. */
  readonly hits: number
}

interface State {
  readonly p: PlayerState
  readonly held: boolean
  readonly windup: number
}

export function highestInHole(query: HoleQuery): HoleResult {
  const map = parseLevel(query.rows ?? LEVEL_ROWS)
  const h = query.height
  const ghost = { x: query.right - ECHO_W, y: query.top, w: ECHO_W, h: ECHO_H }
  const floorY = C.floor4 * TILE
  const holeX = C.hole5 * TILE
  const field = createEnemyField()
  const slime = createEnemy('mirror-slime', C.slime5 * TILE, floorY - TILE)

  let front: State[] = []
  const start = (x: number, feet: number, vx: number, onPlatform: boolean): void => {
    front.push({ p: Object.assign(createPlayer(x, feet - h, h), { vx, meter: 112, grounded: true, onPlatform, coyote: 6 }), held: false, windup: 18 })
  }
  for (let x = ghost.x - 20; x <= holeX + 4; x += 2) for (const vx of [0, 1.5, 3]) start(x, floorY, vx, false)
  for (let x = ghost.x - PLAYER_W + 0.5; x < query.right; x += 1) for (const vx of [0, 1.5, 3]) start(x, query.top, vx, true)

  const seen = new Set<string>()
  let highest = Number.POSITIVE_INFINITY
  let hits = 0
  while (front.length > 0) {
    const next: State[] = []
    for (const s of front) {
      for (const dir of [1, 0, -1]) {
        for (const jump of [true, false]) {
          const p = { ...s.p }
          Object.assign(slime, { slimeState: 'rest', slimeTimer: 0, windup: s.windup, y: floorY - TILE })
          field.enemies.length = 0
          field.enemies.push(slime)
          stepPlayer(p, { left: dir < 0, right: dir > 0, jump, jumpPressed: jump && !s.held, sprint: true }, map, [ghost], undefined, [])
          const events = stepEnemies(field, { x: p.x, y: p.y, w: PLAYER_W, h }, p.vy, map, [ghost])
          if (events.stomped.length > 0) {
            p.vy = -STOMP_BOUNCE
            p.grounded = false
          }
          if (events.hit) {
            hits++
            continue
          }
          const feet = p.y + h
          if (p.x < ghost.x - 32 || p.x > (C.slime5 + 2) * TILE) continue
          if (p.x > holeX - 4 && feet < highest) highest = feet
          if (highest <= C.rim5.row * TILE) return { highest, states: seen.size, hits }
          const key = `${Math.round(p.x * query.fine)},${Math.round(feet * query.fine)},${Math.round(p.vx * 2 * query.fine)},${Math.round(p.vy * query.fine)},${p.coyote},${p.jumpBuffer},${+p.grounded}${+jump}${+(slime.slimeState === 'rest')}`
          if (seen.has(key)) continue
          seen.add(key)
          next.push({ p, held: jump, windup: slime.windup })
        }
      }
    }
    front = next
  }
  return { highest, states: seen.size, hits }
}
