// Whether anybody gets through step 2's tunnel, or on top of a slime in it, while the slimes are at home: every state
// he can reach from the pit's floor and from a ghost at any height in it, on the game's own player and enemy steps, with
// a full meter. States are told apart by a grid (`fine`), so it is a search to its end, not a proof to the last digit.
// The slimes have seen him from the start, which is how they are for whoever is in the pit; that nobody
// is quick enough to be past them before they are a danger is `reflections-proofs.test.ts`'s part.
import { createEnemy, createEnemyField, stepEnemies, WINDUP_F } from '../../game/enemies.ts'
import { ECHO_H, ECHO_W } from '../../echo/echo.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { createPlayer, stepPlayer, type PlayerState } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import type { Box } from '../../physics/collision.ts'
import { LEVEL_ROWS, REFLECTIONS as C } from './test-reflections.level.ts'

export interface TunnelResult {
  readonly way: 'through' | 'on top' | null
  /** The furthest right his right edge gets, in px. */
  readonly furthest: number
  readonly states: number
  readonly hits: number
}

interface State {
  readonly p: PlayerState
  readonly held: boolean
  readonly ghosts: readonly Box[]
}

/**
 * `apart`: px between the places he starts from, on the floor and on a ghost. `fine`: how finely two states are told
 * apart, 1 being 3 px and 1 px/f, 2 half of that with every frame of grace and buffer counted, and so on.
 */
export function wayThroughTunnel(h: number, apart: number, homes: readonly { readonly col: number; readonly row: number }[] = C.slimes2, fine = 1): TunnelResult {
  const map = parseLevel(LEVEL_ROWS)
  const field = createEnemyField()
  const slimes = homes.map((home) => createEnemy('mirror-slime', home.col * TILE, home.row * TILE))
  const floor = C.floor2 * TILE
  let front: State[] = []
  for (let x = C.roomFirst * TILE; x <= C.tunnelFirst * TILE - PLAYER_W; x += apart) {
    for (let up = 0; up <= 64; up += apart) {
      const ghost = { x: x - (ECHO_W - PLAYER_W) / 2, y: floor - up, w: ECHO_W, h: ECHO_H }
      if (up > 0 && (ghost.x < C.roomFirst * TILE || ghost.x + ghost.w > C.tunnelFirst * TILE)) continue
      for (const vx of [0, 3]) {
        front.push({ p: Object.assign(createPlayer(x, floor - up - h, h), { vx, meter: 112, grounded: true, onPlatform: up > 0, coyote: 6 }), held: false, ghosts: up > 0 ? [ghost] : [] })
      }
    }
  }
  const seen = new Set<string>()
  let hits = 0
  let furthest = 0
  while (front.length > 0) {
    const next: State[] = []
    for (const s of front) {
      for (const dir of [1, 0, -1]) {
        for (const jump of [true, false]) {
          const p = { ...s.p }
          field.enemies.length = 0
          for (const e of slimes) {
            Object.assign(e, { slimeState: 'rest', slimeTimer: 0, windup: WINDUP_F, x: e.baseX, y: e.baseY, vy: 0 })
            field.enemies.push(e)
          }
          stepPlayer(p, { left: dir < 0, right: dir > 0, jump, jumpPressed: jump && !s.held, sprint: true }, map, s.ghosts, undefined, [])
          const events = stepEnemies(field, { x: p.x, y: p.y, w: PLAYER_W, h }, p.vy, map, s.ghosts)
          if (events.hit) {
            hits++
            continue
          }
          furthest = Math.max(furthest, p.x + PLAYER_W)
          if (events.stomped.length > 0) return { way: 'on top', furthest, states: seen.size, hits }
          if (p.x > (C.tunnelLast + 1) * TILE) return { way: 'through', furthest, states: seen.size, hits }
          if (p.x < C.roomFirst * TILE - 2 * TILE) continue
          const grace = fine > 1 ? 0 : 1
          const key = `${Math.round((p.x * fine) / 3)},${Math.round(((p.y + h) * fine) / 3)},${Math.round(p.vx * fine)},${Math.round(p.vy * fine)},${p.coyote >> grace},${p.jumpBuffer >> grace},${+p.grounded}${+jump},${s.ghosts.length > 0 ? `${s.ghosts[0].x}/${s.ghosts[0].y}` : ''}`
          if (seen.has(key)) continue
          seen.add(key)
          next.push({ p, held: jump, ghosts: s.ghosts })
        }
      }
    }
    front = next
  }
  return { way: null, furthest, states: seen.size, hits }
}
