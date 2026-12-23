// The shake, dust and sparks of FISTS, read off the fight's status before and after a step. The poses and
// signs are the boss's own sprites (`fists-field.ts`); this is only what flies about and shakes. Reduced
// motion takes the shake out in `Juice.shakeOffset`.

import { FISTS_CENTER_X, FISTS_CHARGE_W, FISTS_FLOOR_Y, FISTS_LAMP_Y } from '../boss/fists.ts'
import type { BossStatus } from '../game/sim.ts'
import type { Juice } from './juice.ts'

/** Raise what the step from `before` to `after` calls for. Any other boss (no `clangs`) raises nothing. */
export function fistsJuice(juice: Juice, before: BossStatus, after: BossStatus): void {
  if (after.clangs === undefined) return
  const x = after.cueX ?? after.bossX ?? FISTS_CENTER_X
  if (after.clangs > (before.clangs ?? 0)) {
    // Where the lamp is drawn: he leans and crouches before the charge.
    let y = after.cueY ?? FISTS_LAMP_Y
    for (const s of after.sprites ?? []) if (s.name === 'fists-lamp-dark') y = s.y
    juice.fistsClang(x, y)
  }
  if ((after.clonks ?? 0) > (before.clonks ?? 0)) juice.fistsClonk(x, after.cueY ?? FISTS_FLOOR_Y - (after.telegraph === 'lying' ? 30 : 60))
  // A foot down, in the run-up and on the run: dust behind it.
  if ((after.steps ?? 0) > (before.steps ?? 0)) juice.fistsStep(x, FISTS_FLOOR_Y)
  if (after.telegraph === before.telegraph) return
  if (after.telegraph === 'slam') {
    let ringX = after.cueX ?? FISTS_CENTER_X
    for (const s of after.sprites ?? []) if (s.name === 'fists-ring') ringX = s.x + s.w / 2
    juice.fistsSlam(ringX, after.cueY ?? FISTS_FLOOR_Y)
  } else if (after.telegraph === 'clap-after') juice.fistsThud()
  else if (after.telegraph === 'lying' || after.telegraph === 'crash') {
    // Flat on the floor, or against the wall: dust to both sides of him.
    juice.fistsLand(x - FISTS_CHARGE_W / 2, x + FISTS_CHARGE_W / 2, FISTS_FLOOR_Y)
  }
}
