// Whether anybody gets past step 4's guard without a ghost: every state he can reach from every standing place below
// its lane, on the game's own player and enemy steps, one frame at a time, with a full meter (so every jump is the
// high one). The guard starts where it has walked to over him, wherever that is; from there on it does what it does
// in the game, so luring it to one end and running back is one of the ways searched. So is getting on top of it.
//
// States are told apart by 3 px, half a pixel per frame and four frames of the guard's walk. That is a search to its
// end, but not a proof to the last digit, so it also takes a slower guard: the room has to hold with some to spare.
import { createEnemy, createEnemyField, stepEnemies, WINDUP_F } from '../../game/enemies.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { createPlayer, stepPlayer, type PlayerState } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { LEVEL_ROWS, REFLECTIONS as C } from './test-reflections.level.ts'

export interface BayQuery {
  readonly height: number
  /** The guard's speed as a share of the game's. */
  readonly speed?: number
  /** Other rows than the room's, for the controls. */
  readonly rows?: readonly string[]
}

export interface BayResult {
  readonly way: 'past' | 'on top' | null
  readonly states: number
  /** Contacts that would have cost him a hit: those ways end there. */
  readonly hits: number
}

interface State {
  readonly p: PlayerState
  readonly held: boolean
  readonly botX: number
  readonly windup: number
}

export function wayPastGuard({ height: h, speed = 1, rows = LEVEL_ROWS }: BayQuery): BayResult {
  const map = parseLevel(rows)
  const field = createEnemyField()
  const bot = createEnemy('chaser-bot', 0, 0)
  const laneY = C.laneRow4 * TILE
  const from = (C.ledgeFirst - 4) * TILE
  const rock = (x: number, row: number): boolean => rows[row][Math.floor(x / TILE)] === '#' || rows[row][Math.floor((x + PLAYER_W - 0.01) / TILE)] === '#'

  let front: State[] = []
  for (let x = from; x <= (C.out4 - 1) * TILE + 4; x += 4) {
    for (let floor = C.laneRow4 + 2; floor <= C.floor4; floor++) {
      const headRow = Math.floor((floor * TILE - h) / TILE)
      let free = rock(x, floor)
      for (let r = headRow; r < floor; r++) free &&= !rock(x, r)
      if (!free) continue
      const botX = Math.min(Math.max(x + PLAYER_W / 2 - bot.w / 2, C.laneFirst * TILE), (C.out4 - 1) * TILE)
      for (const vx of [-3, 0, 3]) {
        front.push({ p: Object.assign(createPlayer(x, floor * TILE - h, h), { vx, meter: 112, grounded: true, coyote: 6 }), held: false, botX, windup: WINDUP_F })
      }
    }
  }

  const seen = new Set<string>()
  let hits = 0
  while (front.length > 0) {
    const next: State[] = []
    for (const s of front) {
      for (const dir of [1, 0, -1]) {
        for (const jump of [true, false]) {
          const p = { ...s.p }
          Object.assign(bot, { x: s.botX, y: laneY - bot.h, vx: 0, vy: 0, windup: s.windup, hp: 2, dead: false })
          field.enemies.length = 0
          field.enemies.push(bot)
          stepPlayer(p, { left: dir < 0, right: dir > 0, jump, jumpPressed: jump && !s.held, sprint: true }, map, [], undefined, [])
          const events = stepEnemies(field, { x: p.x, y: p.y, w: PLAYER_W, h }, p.vy, map, [])
          if (events.hit) {
            hits++
            continue
          }
          if (events.stomped.length > 0) return { way: 'on top', states: seen.size, hits }
          if (p.x > C.out4 * TILE - 10 && p.y + h <= laneY) return { way: 'past', states: seen.size, hits }
          if (p.x < from - 3 * TILE) continue
          const botX = s.botX + (bot.x - s.botX) * speed
          const key = `${Math.round(p.x / 3)},${Math.round((p.y + h) / 3)},${Math.round(p.vx)},${Math.round(p.vy)},${p.coyote >> 1},${p.jumpBuffer >> 1},${+p.grounded}${+jump},${Math.round(botX / 5)}`
          if (seen.has(key)) continue
          seen.add(key)
          next.push({ p, held: jump, botX, windup: bot.windup })
        }
      }
    }
    front = next
  }
  return { way: null, states: seen.size, hits }
}
