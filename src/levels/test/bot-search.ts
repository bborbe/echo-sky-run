/**
 * A breadth-first search over every way Pip can move WITHOUT an Echo, with one Chaser-Bot after him.
 * It answers "can the bot be beaten without the lure?" for one room, through the game's own player and
 * enemy steps.
 *
 * It is coarse, not a proof: keys are held `hold` frames at a time, and states closer than a few pixels
 * count as one. "Not found" means no way at that grain; "found" is a real way, frame by frame.
 */
import { createEnemy, STOMP_BOUNCE, stepEnemies, type Enemy, type EnemyField } from '../../game/enemies.ts'
import { METER_MAX, PLAYER_W, TILE } from '../../physics/constants.ts'
import { createPlayer, stepPlayer, type PlayerState } from '../../physics/player.ts'
import type { TileMap } from '../../physics/tilemap.ts'

export interface BotSearch {
  /** Where Pip stands: his left edge's column and the row he stands on, and his height. */
  readonly from: { readonly col: number; readonly row: number; readonly h: number }
  /** The bot's left edge's column and the row it stands on; no bot when absent. */
  readonly bot?: { readonly col: number; readonly row: number }
  readonly goal: (player: PlayerState) => boolean
  /** Hold the run key the whole time, with a full meter from the start. */
  readonly sprint?: boolean
  readonly hold?: number
  readonly maxStates?: number
}

export interface BotSearchResult {
  readonly found: boolean
  /** True when every state was tried: only then does "not found" say anything. */
  readonly exhausted: boolean
  /** Length of the way in frames, 0 when none was found. */
  readonly frames: number
}

interface Node {
  readonly p: PlayerState
  readonly e: Enemy | null
  readonly jumping: boolean
  readonly depth: number
}

export function searchWithoutEcho(map: TileMap, o: BotSearch): BotSearchResult {
  const hold = o.hold ?? 4
  const sprint = o.sprint === true
  const player = createPlayer(o.from.col * TILE, o.from.row * TILE - o.from.h, o.from.h)
  player.grounded = true
  player.meter = sprint ? METER_MAX : 0
  const bot = o.bot === undefined ? null : createEnemy('chaser-bot', o.bot.col * TILE, (o.bot.row - 1) * TILE)
  const key = ({ p, e, jumping }: Node): string =>
    `${Math.round(p.x / 3)},${Math.round(p.y / 4)},${Math.round(p.vx * 2)},${Math.round(p.vy)},${jumping},${p.meter >= METER_MAX},` +
    (e === null ? '' : `${Math.round(e.x / 4)},${e.hp}`)
  const start: Node = { p: player, e: bot, jumping: false, depth: 0 }
  const seen = new Set([key(start)])
  const queue: Node[] = [start]
  const field: EnemyField = { enemies: [], carried: null }
  for (let i = 0; i < queue.length; i++) {
    if (seen.size > (o.maxStates ?? 4_000_000)) return { found: false, exhausted: false, frames: 0 }
    const node = queue[i]
    for (const dir of [-1, 0, 1]) {
      for (const jump of [false, true]) {
        const p = { ...node.p }
        const e = node.e === null ? null : { ...node.e }
        field.enemies = e === null || e.dead ? [] : [e]
        let hit = false
        for (let f = 0; f < hold && !hit; f++) {
          stepPlayer(p, { left: dir < 0, right: dir > 0, jump, jumpPressed: jump && !node.jumping && f === 0, sprint }, map)
          const events = stepEnemies(field, { x: p.x, y: p.y, w: PLAYER_W, h: p.h }, p.vy, map)
          if (events.stomped.length > 0) {
            p.vy = -STOMP_BOUNCE
            p.grounded = false
          }
          hit = events.hit
          if (!hit && o.goal(p)) return { found: true, exhausted: false, frames: (node.depth + 1) * hold }
        }
        if (hit) continue
        const next: Node = { p, e, jumping: jump, depth: node.depth + 1 }
        const k = key(next)
        if (seen.has(k)) continue
        seen.add(k)
        queue.push(next)
      }
    }
  }
  return { found: false, exhausted: true, frames: 0 }
}
