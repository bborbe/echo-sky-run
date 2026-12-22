import { baronBodyBox } from '../boss/baron.ts'
import type { BossStatus } from '../game/sim.ts'
import type { BossView } from './world.ts'

/**
 * The single-box `BossView` for a live boss, or undefined when there is none to draw that way. A boss
 * that carries its own `sprites` list draws through `bossSprites` instead; only a boss without one
 * (the Clockwork Baron) uses the arena box, so the drawn body and the weak point agree.
 */
export function bossViewOf(status: BossStatus | null): BossView | undefined {
  if (status === null || status.sprites !== undefined) return undefined
  const box = baronBodyBox(status.phase)
  if (box === null) return undefined
  return {
    ...box,
    phase: status.phase,
    hit: status.invulnFrames > 0,
    recovering: status.window === 'recovery',
  }
}
